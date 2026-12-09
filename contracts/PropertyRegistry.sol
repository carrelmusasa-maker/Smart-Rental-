// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title PropertyRegistry
 * @dev Anchors fraud-resistant listing hashes and provenance metadata on-chain.
 * Part of the ImbaTrust decoupled blockchain real estate architecture.
 */
contract PropertyRegistry {
    struct ListingRecord {
        string listingId;
        address creator;
        bytes32 contentHash;
        string ipfsCid;
        uint256 registeredAt;
        uint256 updatedAt;
        bool isActive;
    }

    // Mapping from listingId string to ListingRecord
    mapping(string => ListingRecord) private _listings;
    
    // Total count of registered listings
    uint256 public totalListings;

    // Events for transparent audit trail
    event ListingRegistered(
        string indexed listingId,
        address indexed creator,
        bytes32 contentHash,
        string ipfsCid,
        uint256 timestamp
    );

    event ListingUpdated(
        string indexed listingId,
        address indexed creator,
        bytes32 newContentHash,
        string newIpfsCid,
        uint256 timestamp
    );

    event ListingRevoked(
        string indexed listingId,
        address indexed creator,
        uint256 timestamp
    );

    error ListingAlreadyExists(string listingId);
    error ListingNotFound(string listingId);
    error Unauthorized(address caller);
    error InvalidHash();

    modifier onlyCreator(string memory listingId) {
        if (_listings[listingId].creator != msg.sender) {
            revert Unauthorized(msg.sender);
        }
        _;
    }

    /**
     * @notice Register a newly minted property listing with its canonical content hash
     * @param listingId Unique platform listing identifier
     * @param contentHash Deterministic keccak256 hash of listing fields
     * @param ipfsCid IPFS CID containing off-chain imagery and verified documents
     */
    function registerListing(
        string calldata listingId,
        bytes32 contentHash,
        string calldata ipfsCid
    ) external {
        if (contentHash == bytes32(0)) revert InvalidHash();
        if (_listings[listingId].registeredAt != 0) {
            revert ListingAlreadyExists(listingId);
        }

        _listings[listingId] = ListingRecord({
            listingId: listingId,
            creator: msg.sender,
            contentHash: contentHash,
            ipfsCid: ipfsCid,
            registeredAt: block.timestamp,
            updatedAt: block.timestamp,
            isActive: true
        });

        totalListings += 1;

        emit ListingRegistered(listingId, msg.sender, contentHash, ipfsCid, block.timestamp);
    }

    /**
     * @notice Update a listing's content hash when details or terms are modified
     */
    function updateListing(
        string calldata listingId,
        bytes32 newContentHash,
        string calldata newIpfsCid
    ) external onlyCreator(listingId) {
        if (newContentHash == bytes32(0)) revert InvalidHash();
        ListingRecord storage record = _listings[listingId];
        if (!record.isActive) revert ListingNotFound(listingId);

        record.contentHash = newContentHash;
        record.ipfsCid = newIpfsCid;
        record.updatedAt = block.timestamp;

        emit ListingUpdated(listingId, msg.sender, newContentHash, newIpfsCid, block.timestamp);
    }

    /**
     * @notice Revoke or deactivate a listing (e.g. rented out, withdrawn, or flagged)
     */
    function revokeListing(string calldata listingId) external onlyCreator(listingId) {
        ListingRecord storage record = _listings[listingId];
        if (!record.isActive) revert ListingNotFound(listingId);

        record.isActive = false;
        record.updatedAt = block.timestamp;

        emit ListingRevoked(listingId, msg.sender, block.timestamp);
    }

    /**
     * @notice Read complete registration record
     */
    function getListing(string calldata listingId) external view returns (ListingRecord memory) {
        ListingRecord memory record = _listings[listingId];
        if (record.registeredAt == 0) revert ListingNotFound(listingId);
        return record;
    }

    /**
     * @notice Cryptographically verify whether supplied listing data matches the on-chain anchor
     * @param listingId Unique platform listing identifier
     * @param currentComputedHash Current deterministic hash calculated from stored listing state
     */
    function verifyListing(
        string calldata listingId,
        bytes32 currentComputedHash
    ) external view returns (
        bool isRegistered,
        bool isMatch,
        bool isActive,
        uint256 registeredAt,
        uint256 updatedAt,
        address creator,
        string memory ipfsCid
    ) {
        ListingRecord memory record = _listings[listingId];
        if (record.registeredAt == 0) {
            return (false, false, false, 0, 0, address(0), "");
        }

        bool matchResult = (record.contentHash == currentComputedHash);
        return (
            true,
            matchResult,
            record.isActive,
            record.registeredAt,
            record.updatedAt,
            record.creator,
            record.ipfsCid
        );
    }
}
