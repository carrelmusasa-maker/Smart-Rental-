// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title RentalDepositEscrow
 * @dev Genuine security-deposit smart contract escrow for Smart Rental.
 * Security deposits remain locked throughout the tenancy and are NEVER released
 * to the landlord upon move-in. Distribution occurs only via mutually approved
 * end-of-tenancy settlement or authorized administrator dispute arbitration,
 * using a pull-payment withdrawal pattern with reentrancy protection.
 */
contract RentalDepositEscrow {
    enum EscrowState {
        AWAITING_FUNDING,   // 0: Agreement created, waiting for approved tenant deposit
        FUNDED,             // 1: Exact ETH deposit locked; awaiting dual move-in confirmation
        ACTIVE_TENANCY,     // 2: Both parties confirmed move-in; deposit stays locked for tenancy
        SETTLEMENT_PENDING, // 3: Tenancy ended / early termination; awaiting mutual settlement
        DISPUTED,           // 4: Formal dispute raised; normal settlement frozen
        SETTLED,            // 5: Mutually agreed settlement credited for pull-payment withdrawal
        RESOLVED,           // 6: Administrator arbitrated dispute and credited parties
        CANCELLED           // 7: Cancelled before activation or refunded on failed move-in
    }

    struct SettlementProposal {
        uint256 landlordAmount;
        uint256 tenantAmount;
        string evidenceCid;
        bytes32 proposalHash;
        bool tenantApproved;
        bool landlordApproved;
        bool exists;
        uint256 proposedAt;
    }

    struct EscrowAgreement {
        string escrowId;
        string listingId;
        address payable landlord;
        address payable tenant;
        address administrator;
        uint256 depositAmount;
        uint256 fundedAmount;
        uint256 tenancyStart;
        uint256 tenancyEnd;
        uint256 moveInDeadline;
        bytes32 agreementHash;
        string leaseTermsCid;
        EscrowState state;
        uint256 createdAt;
        uint256 fundedAt;
        uint256 resolvedAt;
        bool tenantConfirmedMoveIn;
        bool landlordConfirmedMoveIn;
        bool tenantApprovedEarlyTerm;
        bool landlordApprovedEarlyTerm;
        uint256 landlordWithdrawable;
        uint256 tenantWithdrawable;
        bool payoutCompleted;
        string disputeEvidenceCid;
        bytes32 resolutionReasonHash;
    }

    mapping(string => EscrowAgreement) private _agreements;
    mapping(string => SettlementProposal) private _proposals;
    uint256 public totalEscrows;

    // Mutex lock for reentrancy safety (checks-effects-interactions)
    uint256 private _status;
    uint256 private constant _NOT_ENTERED = 1;
    uint256 private constant _ENTERED = 2;

    event EscrowCreated(
        string indexed escrowId,
        string indexed listingId,
        address indexed landlord,
        address tenant,
        uint256 depositAmount,
        bytes32 agreementHash
    );
    event EscrowFunded(string indexed escrowId, address indexed tenant, uint256 amount);
    event MoveInConfirmed(string indexed escrowId, address indexed confirmer, bool isTenant);
    event TenancyActivated(string indexed escrowId, uint256 activatedAt);
    event EarlyTerminationApproved(string indexed escrowId, address indexed approver);
    event SettlementInitiated(string indexed escrowId, address indexed initiatedBy);
    event SettlementProposed(
        string indexed escrowId,
        address indexed proposedBy,
        uint256 landlordAmount,
        uint256 tenantAmount,
        bytes32 proposalHash
    );
    event SettlementApproved(string indexed escrowId, address indexed approver, bytes32 proposalHash);
    event DisputeRaised(string indexed escrowId, address indexed raisedBy, string evidenceCid);
    event DisputeEvidenceReferenced(string indexed escrowId, address indexed submittedBy, string evidenceCid);
    event DisputeResolved(
        string indexed escrowId,
        address indexed administrator,
        uint256 landlordShare,
        uint256 tenantShare,
        bytes32 reasonHash
    );
    event PayoutCredited(string indexed escrowId, uint256 landlordCredit, uint256 tenantCredit);
    event Withdrawn(string indexed escrowId, address indexed recipient, uint256 amount);
    event EscrowCancelled(string indexed escrowId, address indexed cancelledBy, string reason);

    error ReentrancyGuardReentrantCall();
    error EscrowAlreadyExists(string escrowId);
    error EscrowNotFound(string escrowId);
    error InvalidState(EscrowState current);
    error Unauthorized(address caller);
    error InvalidAddress();
    error InvalidAmount(uint256 provided, uint256 expected);
    error ProposalNotFound(string escrowId);
    error ProposalMismatch(bytes32 expected, bytes32 provided);
    error NothingToWithdraw();
    error DeadlineNotReached();
    error InvalidSchedule();
    error AlreadyConfirmed();
    error TransferFailed();

    modifier nonReentrant() {
        if (_status == _ENTERED) revert ReentrancyGuardReentrantCall();
        _status = _ENTERED;
        _;
        _status = _NOT_ENTERED;
    }

    constructor() {
        _status = _NOT_ENTERED;
    }

    /**
     * @notice Landlord initiates an escrow agreement for an approved tenant
     */
    function createEscrow(
        string calldata escrowId,
        string calldata listingId,
        address payable tenant,
        address administrator,
        uint256 depositAmount,
        uint256 tenancyStart,
        uint256 tenancyEnd,
        uint256 moveInDeadline,
        bytes32 agreementHash,
        string calldata leaseTermsCid
    ) external {
        if (_agreements[escrowId].createdAt != 0) revert EscrowAlreadyExists(escrowId);
        if (tenant == address(0) || administrator == address(0)) revert InvalidAddress();
        if (tenant == msg.sender || administrator == msg.sender || administrator == tenant) {
            revert InvalidAddress();
        }
        if (depositAmount == 0) revert InvalidAmount(0, 1);
        if (tenancyEnd <= tenancyStart || moveInDeadline > tenancyEnd) {
            revert InvalidSchedule();
        }

        _agreements[escrowId] = EscrowAgreement({
            escrowId: escrowId,
            listingId: listingId,
            landlord: payable(msg.sender),
            tenant: tenant,
            administrator: administrator,
            depositAmount: depositAmount,
            fundedAmount: 0,
            tenancyStart: tenancyStart,
            tenancyEnd: tenancyEnd,
            moveInDeadline: moveInDeadline,
            agreementHash: agreementHash,
            leaseTermsCid: leaseTermsCid,
            state: EscrowState.AWAITING_FUNDING,
            createdAt: block.timestamp,
            fundedAt: 0,
            resolvedAt: 0,
            tenantConfirmedMoveIn: false,
            landlordConfirmedMoveIn: false,
            tenantApprovedEarlyTerm: false,
            landlordApprovedEarlyTerm: false,
            landlordWithdrawable: 0,
            tenantWithdrawable: 0,
            payoutCompleted: false,
            disputeEvidenceCid: "",
            resolutionReasonHash: bytes32(0)
        });

        totalEscrows += 1;

        emit EscrowCreated(escrowId, listingId, msg.sender, tenant, depositAmount, agreementHash);
    }

    /**
     * @notice Only the approved tenant can fund the exact security deposit
     */
    function fundEscrow(string calldata escrowId) external payable nonReentrant {
        EscrowAgreement storage agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        if (agreement.state != EscrowState.AWAITING_FUNDING) revert InvalidState(agreement.state);
        if (msg.sender != agreement.tenant) revert Unauthorized(msg.sender);
        if (msg.value != agreement.depositAmount) {
            revert InvalidAmount(msg.value, agreement.depositAmount);
        }

        agreement.fundedAmount = msg.value;
        agreement.state = EscrowState.FUNDED;
        agreement.fundedAt = block.timestamp;

        emit EscrowFunded(escrowId, msg.sender, msg.value);
    }

    /**
     * @notice Cancel an unfunded escrow before tenant deposit
     */
    function cancelUnfundedEscrow(string calldata escrowId, string calldata reason) external {
        EscrowAgreement storage agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        if (agreement.state != EscrowState.AWAITING_FUNDING) revert InvalidState(agreement.state);
        if (msg.sender != agreement.landlord && msg.sender != agreement.tenant) {
            revert Unauthorized(msg.sender);
        }

        agreement.state = EscrowState.CANCELLED;
        agreement.resolvedAt = block.timestamp;
        agreement.payoutCompleted = true;

        emit EscrowCancelled(escrowId, msg.sender, reason);
    }

    /**
     * @notice Both tenant and landlord must confirm move-in to activate tenancy.
     * The security deposit remains strictly locked in the contract.
     */
    function confirmMoveIn(string calldata escrowId) external {
        EscrowAgreement storage agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        if (agreement.state != EscrowState.FUNDED) revert InvalidState(agreement.state);
        if (msg.sender != agreement.tenant && msg.sender != agreement.landlord) {
            revert Unauthorized(msg.sender);
        }

        if (msg.sender == agreement.tenant) {
            if (agreement.tenantConfirmedMoveIn) revert AlreadyConfirmed();
            agreement.tenantConfirmedMoveIn = true;
            emit MoveInConfirmed(escrowId, msg.sender, true);
        } else {
            if (agreement.landlordConfirmedMoveIn) revert AlreadyConfirmed();
            agreement.landlordConfirmedMoveIn = true;
            emit MoveInConfirmed(escrowId, msg.sender, false);
        }

        if (agreement.tenantConfirmedMoveIn && agreement.landlordConfirmedMoveIn) {
            agreement.state = EscrowState.ACTIVE_TENANCY;
            emit TenancyActivated(escrowId, block.timestamp);
        }
    }

    /**
     * @notice Controlled cancellation if move-in deadline expires without both confirmations
     */
    function cancelExpiredMoveIn(string calldata escrowId) external {
        EscrowAgreement storage agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        if (agreement.state != EscrowState.FUNDED) revert InvalidState(agreement.state);
        if (msg.sender != agreement.tenant && msg.sender != agreement.landlord) {
            revert Unauthorized(msg.sender);
        }
        if (block.timestamp < agreement.moveInDeadline) revert DeadlineNotReached();

        agreement.state = EscrowState.CANCELLED;
        agreement.resolvedAt = block.timestamp;
        agreement.tenantWithdrawable = agreement.fundedAmount;

        emit EscrowCancelled(escrowId, msg.sender, "Move-in confirmation deadline expired");
        emit PayoutCredited(escrowId, 0, agreement.fundedAmount);
    }

    /**
     * @notice Mutually approved early termination during ACTIVE_TENANCY moves escrow to SETTLEMENT_PENDING
     */
    function approveEarlyTermination(string calldata escrowId) external {
        EscrowAgreement storage agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        if (agreement.state != EscrowState.ACTIVE_TENANCY) revert InvalidState(agreement.state);
        if (msg.sender != agreement.tenant && msg.sender != agreement.landlord) {
            revert Unauthorized(msg.sender);
        }

        if (msg.sender == agreement.tenant) {
            if (agreement.tenantApprovedEarlyTerm) revert AlreadyConfirmed();
            agreement.tenantApprovedEarlyTerm = true;
        } else {
            if (agreement.landlordApprovedEarlyTerm) revert AlreadyConfirmed();
            agreement.landlordApprovedEarlyTerm = true;
        }

        emit EarlyTerminationApproved(escrowId, msg.sender);

        if (agreement.tenantApprovedEarlyTerm && agreement.landlordApprovedEarlyTerm) {
            agreement.state = EscrowState.SETTLEMENT_PENDING;
            emit SettlementInitiated(escrowId, msg.sender);
        }
    }

    /**
     * @notice Initiate end-of-tenancy move-out settlement
     */
    function initiateSettlement(string calldata escrowId) external {
        EscrowAgreement storage agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        if (agreement.state != EscrowState.ACTIVE_TENANCY) revert InvalidState(agreement.state);
        if (msg.sender != agreement.tenant && msg.sender != agreement.landlord) {
            revert Unauthorized(msg.sender);
        }
        if (block.timestamp < agreement.tenancyEnd && !(agreement.tenantApprovedEarlyTerm && agreement.landlordApprovedEarlyTerm)) {
            revert DeadlineNotReached();
        }

        agreement.state = EscrowState.SETTLEMENT_PENDING;
        emit SettlementInitiated(escrowId, msg.sender);
    }

    /**
     * @notice Propose a settlement breakdown; resets both approvals to prevent silent swaps
     */
    function proposeSettlement(
        string calldata escrowId,
        uint256 landlordAmount,
        uint256 tenantAmount,
        string calldata evidenceCid
    ) external {
        EscrowAgreement storage agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        if (agreement.state != EscrowState.SETTLEMENT_PENDING) revert InvalidState(agreement.state);
        if (msg.sender != agreement.tenant && msg.sender != agreement.landlord) {
            revert Unauthorized(msg.sender);
        }
        if (landlordAmount + tenantAmount != agreement.fundedAmount) {
            revert InvalidAmount(landlordAmount + tenantAmount, agreement.fundedAmount);
        }

        bytes32 pHash = keccak256(
            abi.encodePacked(escrowId, landlordAmount, tenantAmount, evidenceCid, block.timestamp)
        );

        _proposals[escrowId] = SettlementProposal({
            landlordAmount: landlordAmount,
            tenantAmount: tenantAmount,
            evidenceCid: evidenceCid,
            proposalHash: pHash,
            tenantApproved: msg.sender == agreement.tenant,
            landlordApproved: msg.sender == agreement.landlord,
            exists: true,
            proposedAt: block.timestamp
        });

        emit SettlementProposed(escrowId, msg.sender, landlordAmount, tenantAmount, pHash);
    }

    /**
     * @notice Approve the exact active settlement proposal by its proposalHash
     */
    function approveSettlement(string calldata escrowId, bytes32 expectedProposalHash) external {
        EscrowAgreement storage agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        if (agreement.state != EscrowState.SETTLEMENT_PENDING) revert InvalidState(agreement.state);
        if (msg.sender != agreement.tenant && msg.sender != agreement.landlord) {
            revert Unauthorized(msg.sender);
        }

        SettlementProposal storage proposal = _proposals[escrowId];
        if (!proposal.exists) revert ProposalNotFound(escrowId);
        if (proposal.proposalHash != expectedProposalHash) {
            revert ProposalMismatch(proposal.proposalHash, expectedProposalHash);
        }

        if (msg.sender == agreement.tenant) {
            proposal.tenantApproved = true;
        } else {
            proposal.landlordApproved = true;
        }

        emit SettlementApproved(escrowId, msg.sender, expectedProposalHash);

        if (proposal.tenantApproved && proposal.landlordApproved) {
            agreement.state = EscrowState.SETTLED;
            agreement.resolvedAt = block.timestamp;
            agreement.landlordWithdrawable = proposal.landlordAmount;
            agreement.tenantWithdrawable = proposal.tenantAmount;
            emit PayoutCredited(escrowId, proposal.landlordAmount, proposal.tenantAmount);
        }
    }

    /**
     * @notice Either tenant or landlord can raise a dispute, freezing normal settlement
     */
    function raiseDispute(string calldata escrowId, string calldata evidenceCid) external {
        EscrowAgreement storage agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        if (
            agreement.state != EscrowState.FUNDED &&
            agreement.state != EscrowState.ACTIVE_TENANCY &&
            agreement.state != EscrowState.SETTLEMENT_PENDING
        ) {
            revert InvalidState(agreement.state);
        }
        if (msg.sender != agreement.tenant && msg.sender != agreement.landlord) {
            revert Unauthorized(msg.sender);
        }

        agreement.state = EscrowState.DISPUTED;
        agreement.disputeEvidenceCid = evidenceCid;

        emit DisputeRaised(escrowId, msg.sender, evidenceCid);
        emit DisputeEvidenceReferenced(escrowId, msg.sender, evidenceCid);
    }

    /**
     * @notice Only the designated administrator can arbitrate a DISPUTED escrow
     * Administrator can never credit funds to themselves.
     */
    function resolveDispute(
        string calldata escrowId,
        uint256 landlordShare,
        uint256 tenantShare,
        bytes32 reasonHash
    ) external {
        EscrowAgreement storage agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        if (agreement.state != EscrowState.DISPUTED) revert InvalidState(agreement.state);
        if (msg.sender != agreement.administrator) revert Unauthorized(msg.sender);
        if (landlordShare + tenantShare != agreement.fundedAmount) {
            revert InvalidAmount(landlordShare + tenantShare, agreement.fundedAmount);
        }

        agreement.state = EscrowState.RESOLVED;
        agreement.resolvedAt = block.timestamp;
        agreement.landlordWithdrawable = landlordShare;
        agreement.tenantWithdrawable = tenantShare;
        agreement.resolutionReasonHash = reasonHash;

        emit DisputeResolved(escrowId, msg.sender, landlordShare, tenantShare, reasonHash);
        emit PayoutCredited(escrowId, landlordShare, tenantShare);
    }

    /**
     * @notice Pull-payment withdrawal: tenant or landlord withdraws ONLY their own credit
     */
    function withdraw(string calldata escrowId) external nonReentrant {
        EscrowAgreement storage agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        if (
            agreement.state != EscrowState.SETTLED &&
            agreement.state != EscrowState.RESOLVED &&
            agreement.state != EscrowState.CANCELLED
        ) {
            revert InvalidState(agreement.state);
        }

        uint256 amount = 0;
        if (msg.sender == agreement.landlord) {
            amount = agreement.landlordWithdrawable;
            if (amount == 0) revert NothingToWithdraw();
            agreement.landlordWithdrawable = 0;
        } else if (msg.sender == agreement.tenant) {
            amount = agreement.tenantWithdrawable;
            if (amount == 0) revert NothingToWithdraw();
            agreement.tenantWithdrawable = 0;
        } else {
            revert Unauthorized(msg.sender);
        }

        if (agreement.landlordWithdrawable == 0 && agreement.tenantWithdrawable == 0) {
            agreement.payoutCompleted = true;
        }

        emit Withdrawn(escrowId, msg.sender, amount);

        (bool success, ) = payable(msg.sender).call{value: amount}("");
        if (!success) revert TransferFailed();
    }

    function getEscrow(string calldata escrowId) external view returns (EscrowAgreement memory) {
        EscrowAgreement memory agreement = _agreements[escrowId];
        if (agreement.createdAt == 0) revert EscrowNotFound(escrowId);
        return agreement;
    }

    function getSettlementProposal(string calldata escrowId) external view returns (SettlementProposal memory) {
        return _proposals[escrowId];
    }
}
