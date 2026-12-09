import { ethers } from 'ethers';
import {
  EscrowAgreement,
  EscrowStateName,
  PropertyListing,
  EscrowDisputeRecord,
  SettlementProposal
} from '../src/types/property.ts';
import {
  RENTAL_ESCROW_ADDRESS,
  PLATFORM_ADMIN_WALLET,
  computeAgreementHash,
  computeSettlementProposalHash,
  computeHashFromText,
  weiToEthString,
  usdToIllustrativeWeiString,
  generateTxHash
} from '../src/services/blockchain.ts';

export type ActorRole = 'tenant' | 'landlord' | 'admin';

export interface AuditLogEntry {
  id: string;
  action: string;
  timestamp: string;
  user: string;
  actor_address: string;
  target_id: string;
  details: string;
}

export class EscrowRuleError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function getStateCode(state: EscrowStateName): 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  switch (state) {
    case 'AWAITING_FUNDING':
      return 0;
    case 'FUNDED':
      return 1;
    case 'ACTIVE_TENANCY':
      return 2;
    case 'SETTLEMENT_PENDING':
      return 3;
    case 'DISPUTED':
      return 4;
    case 'SETTLED':
      return 5;
    case 'RESOLVED':
      return 6;
    case 'CANCELLED':
      return 7;
  }
}

import type { PersistenceStore } from './persistence.ts';

export class EscrowEngine {
  escrows: EscrowAgreement[];
  auditLogs: AuditLogEntry[];
  processedTxHashes: Set<string>;
  private store?: PersistenceStore;

  constructor(
    initialEscrows: EscrowAgreement[] = [],
    initialAuditLogs: AuditLogEntry[] = [],
    store?: PersistenceStore
  ) {
    this.store = store;
    if (store) {
      this.escrows = store.loadEscrows();
      this.auditLogs = store.loadAuditLogs();
      this.processedTxHashes = new Set<string>(store.loadProcessedTxHashes());
    } else {
      this.escrows = initialEscrows.map((e) => structuredClone(e));
      this.auditLogs = initialAuditLogs.map((l) => structuredClone(l));
      this.processedTxHashes = new Set<string>();
      for (const esc of this.escrows) {
        for (const tx of esc.transactions) {
          if (tx.tx_hash) this.processedTxHashes.add(tx.tx_hash.toLowerCase());
        }
      }
    }
  }

  private persistEscrow(escrow: EscrowAgreement) {
    this.store?.upsertEscrow(escrow);
  }

  private recordTxIdempotency(txHash?: string, escrowId = 'pending'): string {
    const finalTx = (txHash || generateTxHash()).trim();
    const key = finalTx.toLowerCase();
    if (txHash && this.processedTxHashes.has(key)) {
      throw new EscrowRuleError(409, `Duplicate blockchain transaction ${finalTx} already processed.`);
    }
    this.processedTxHashes.add(key);
    this.store?.recordTxHash(key, escrowId);
    return finalTx;
  }

  private addAudit(
    action: string,
    user: string,
    actorAddress: string,
    targetId: string,
    details: string
  ) {
    const entry: AuditLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      action,
      timestamp: new Date().toISOString(),
      user,
      actor_address: actorAddress,
      target_id: targetId,
      details
    };
    this.auditLogs.unshift(entry);
    this.store?.insertAuditLog(entry);
  }

  private assertEscrowAccess(escrow: EscrowAgreement, role?: ActorRole, wallet?: string) {
    if (!role || role === 'admin') return;
    if (role === 'tenant' && wallet) {
      if (escrow.tenant_wallet.toLowerCase() !== wallet.toLowerCase()) {
        throw new EscrowRuleError(403, 'Access denied: escrow belongs to another tenant.');
      }
    }
    if (role === 'landlord' && wallet) {
      if (escrow.landlord_wallet.toLowerCase() !== wallet.toLowerCase()) {
        throw new EscrowRuleError(403, 'Access denied: escrow belongs to another landlord.');
      }
    }
  }

  listEscrows(role?: ActorRole, wallet?: string): EscrowAgreement[] {
    if (!role || role === 'admin' || !wallet) {
      return this.escrows;
    }
    const w = wallet.toLowerCase();
    if (role === 'tenant') {
      return this.escrows.filter((e) => e.tenant_wallet.toLowerCase() === w);
    }
    if (role === 'landlord') {
      return this.escrows.filter((e) => e.landlord_wallet.toLowerCase() === w);
    }
    return this.escrows;
  }

  getEscrowById(escrowId: string, role?: ActorRole, wallet?: string): EscrowAgreement {
    const escrow = this.escrows.find((e) => e.id === escrowId);
    if (!escrow) {
      throw new EscrowRuleError(404, 'Escrow agreement not found.');
    }
    this.assertEscrowAccess(escrow, role, wallet);
    return escrow;
  }

  createEscrow(params: {
    escrowId?: string;
    actorRole: ActorRole;
    actorAddress: string;
    listing: PropertyListing;
    tenantName: string;
    tenantWallet: string;
    tenantEmail: string;
    tenancyStartDate?: string;
    tenancyEndDate?: string;
    moveInDeadline?: string;
    deductionConditions?: string;
    depositAmountUsd?: number;
    depositAmountWei?: string;
    txHash?: string;
    blockNumber?: number;
    verificationMode?: 'metamask_sepolia' | 'academic_testnet';
  }): EscrowAgreement {
    if (params.actorRole !== 'landlord') {
      throw new EscrowRuleError(403, 'Only landlords can initiate rental security deposit escrows.');
    }

    const landlordWallet = params.actorAddress || params.listing.landlord_address;
    const tenantWallet = params.tenantWallet?.trim();
    if (!tenantWallet || !ethers.isAddress(tenantWallet) || tenantWallet === ethers.ZeroAddress) {
      throw new EscrowRuleError(400, 'A valid non-zero tenant Ethereum wallet address is required.');
    }
    if (tenantWallet.toLowerCase() === landlordWallet.toLowerCase()) {
      throw new EscrowRuleError(400, 'Tenant wallet must be distinct from the landlord wallet.');
    }
    if (tenantWallet.toLowerCase() === PLATFORM_ADMIN_WALLET.toLowerCase()) {
      throw new EscrowRuleError(400, 'Administrator wallet cannot be assigned as a tenant.');
    }

    const depositUsd = Number(params.depositAmountUsd ?? params.listing.deposit_amount);
    if (isNaN(depositUsd) || depositUsd <= 0) {
      throw new EscrowRuleError(400, 'Security deposit must be greater than zero.');
    }

    const depositWei = params.depositAmountWei
      ? BigInt(params.depositAmountWei).toString()
      : usdToIllustrativeWeiString(depositUsd);

    if (BigInt(depositWei) <= 0n) {
      throw new EscrowRuleError(400, 'Deposit amount in wei must be strictly positive.');
    }

    const startDate = params.tenancyStartDate || '2026-05-01';
    const endDate = params.tenancyEndDate || '2027-04-30';
    if (new Date(endDate).getTime() <= new Date(startDate).getTime()) {
      throw new EscrowRuleError(400, 'Tenancy end date must be after the tenancy start date.');
    }

    const moveInDeadline = params.moveInDeadline || '2026-05-07';
    const deductionConditions =
      params.deductionConditions?.trim() ||
      'Security deposit remains locked for the full tenancy. Deductions at move-out require itemized evidence and mutual approval or administrator arbitration.';

    const docCid = params.listing.ipfs_cid || `bafybeilease${Math.random().toString(36).slice(2, 10)}`;
    const agreementHash = computeAgreementHash({
      listingId: params.listing.id,
      landlordWallet,
      tenantWallet,
      depositAmountWei: depositWei,
      tenancyStartDate: startDate,
      tenancyEndDate: endDate,
      agreementDocumentCid: docCid,
      deductionConditions
    });

    const requestedEscrowId = params.escrowId?.trim();
    const escrowId =
      requestedEscrowId ||
      `ESC-${new Date().getFullYear()}-${String(this.escrows.length + 1).padStart(3, '0')}`;
    if (this.escrows.some((e) => e.id === escrowId)) {
      throw new EscrowRuleError(409, `Escrow identifier ${escrowId} already exists.`);
    }

    const txHash = this.recordTxIdempotency(params.txHash, escrowId);
    const depositEth = weiToEthString(depositWei);

    const newEscrow: EscrowAgreement = {
      id: escrowId,
      listing_id: params.listing.id,
      listing_title: params.listing.title,
      property_address: `${params.listing.address || params.listing.suburb}, ${params.listing.city}`,
      property_thumbnail: params.listing.images[0] || '',
      landlord_name: params.listing.landlord_name,
      landlord_wallet: landlordWallet,
      tenant_name: params.tenantName || 'Verified Tenant',
      tenant_wallet: tenantWallet,
      tenant_email: params.tenantEmail || 'tenant@smartrental.co.zw',
      administrator_wallet: PLATFORM_ADMIN_WALLET,
      monthly_rent_usd: params.listing.price,
      deposit_amount_usd: depositUsd,
      deposit_amount_eth: depositEth,
      deposit_amount_wei: depositWei,
      currency: 'USD',
      state: 'AWAITING_FUNDING',
      state_code: 0,
      blockchain_network: 'Ethereum Sepolia Testnet',
      contract_address: RENTAL_ESCROW_ADDRESS,
      terms_cid: docCid,
      agreement: {
        agreement_id: `AGR-${new Date().getFullYear()}-${String(this.escrows.length + 1).padStart(3, '0')}`,
        listing_id: params.listing.id,
        monthly_rent_usd: params.listing.price,
        security_deposit_usd: depositUsd,
        security_deposit_eth: depositEth,
        deposit_amount_wei: depositWei,
        tenancy_start_date: startDate,
        tenancy_end_date: endDate,
        move_in_deadline: moveInDeadline,
        deduction_conditions: deductionConditions,
        agreement_document_cid: docCid,
        agreement_hash: agreementHash,
        terms_locked: false
      },
      move_in: {
        tenant_confirmed: false,
        landlord_confirmed: false
      },
      early_termination: {
        tenant_approved: false,
        landlord_approved: false
      },
      inspections: [],
      settlement_proposal: null,
      dispute: null,
      payouts: {
        landlord_withdrawable_wei: '0',
        tenant_withdrawable_wei: '0',
        landlord_withdrawable_eth: '0.0',
        tenant_withdrawable_eth: '0.0',
        landlord_withdrawn: false,
        tenant_withdrawn: false,
        payout_completed: false
      },
      created_at: new Date().toISOString(),
      transactions: [
        {
          action: 'Escrow Agreement Created',
          tx_hash: txHash,
          timestamp: new Date().toISOString(),
          initiated_by: landlordWallet,
          actor_role: 'landlord',
          block_number: params.blockNumber || 5825000,
          verification_mode: params.verificationMode || 'academic_testnet',
          details: `Created for ${params.listing.id} (${depositEth} SEP ETH deposit; agreement hash ${agreementHash.slice(0, 12)}...)`
        }
      ]
    };

    this.escrows.unshift(newEscrow);
    this.persistEscrow(newEscrow);
    this.addAudit(
      'ESCROW_CREATED',
      params.listing.landlord_name,
      landlordWallet,
      newEscrow.id,
      `Escrow initialized for ${params.listing.id} (${depositEth} SEP ETH / $${depositUsd} USD illustrative)`
    );

    return newEscrow;
  }

  fundEscrow(params: {
    escrowId: string;
    actorRole: ActorRole;
    actorAddress: string;
    amountWei: string;
    txHash?: string;
    blockNumber?: number;
    verificationMode?: 'metamask_sepolia' | 'academic_testnet';
    verifiedOnChain?: boolean;
  }): EscrowAgreement {
    if (params.actorRole !== 'tenant') {
      throw new EscrowRuleError(403, 'Only the approved tenant can fund the security deposit escrow.');
    }
    const escrow = this.getEscrowById(params.escrowId);
    if (escrow.state !== 'AWAITING_FUNDING') {
      throw new EscrowRuleError(400, `Cannot fund escrow in ${escrow.state} state.`);
    }
    if (params.actorAddress.toLowerCase() !== escrow.tenant_wallet.toLowerCase()) {
      throw new EscrowRuleError(403, 'Connected wallet does not match the approved tenant wallet on this agreement.');
    }
    if (BigInt(params.amountWei) !== BigInt(escrow.deposit_amount_wei)) {
      throw new EscrowRuleError(
        400,
        `Exact deposit of ${escrow.deposit_amount_eth} SEP ETH (${escrow.deposit_amount_wei} wei) is required.`
      );
    }

    const txHash = this.recordTxIdempotency(params.txHash, escrow.id);

    escrow.state = 'FUNDED';
    escrow.state_code = getStateCode('FUNDED');
    escrow.funded_at = new Date().toISOString();
    escrow.funding_tx_hash = txHash;
    escrow.last_verified_block = params.blockNumber || 5825050;
    escrow.agreement.terms_locked = true;

    escrow.transactions.push({
      action: 'Tenant Funded Security Deposit',
      tx_hash: txHash,
      timestamp: escrow.funded_at,
      initiated_by: params.actorAddress,
      actor_role: 'tenant',
      block_number: escrow.last_verified_block,
      amount_wei: escrow.deposit_amount_wei,
      verified_on_chain: params.verifiedOnChain ?? true,
      verification_mode: params.verificationMode || 'academic_testnet',
      details: `${escrow.deposit_amount_eth} SEP ETH locked in smart contract; material terms locked`
    });

    this.persistEscrow(escrow);
    this.addAudit(
      'ESCROW_FUNDED',
      escrow.tenant_name,
      params.actorAddress,
      escrow.id,
      `${escrow.deposit_amount_eth} SEP ETH locked by tenant (${params.verificationMode || 'academic_testnet'})`
    );

    return escrow;
  }

  confirmMoveIn(params: {
    escrowId: string;
    actorRole: ActorRole;
    actorAddress: string;
    txHash?: string;
    blockNumber?: number;
    verificationMode?: 'metamask_sepolia' | 'academic_testnet';
  }): EscrowAgreement {
    if (params.actorRole !== 'tenant' && params.actorRole !== 'landlord') {
      throw new EscrowRuleError(403, 'Only the tenant or landlord can confirm move-in.');
    }
    const escrow = this.getEscrowById(params.escrowId);
    if (escrow.state !== 'FUNDED') {
      throw new EscrowRuleError(400, 'Move-in confirmation requires the escrow to be FUNDED first.');
    }

    const expectedWallet =
      params.actorRole === 'tenant' ? escrow.tenant_wallet : escrow.landlord_wallet;
    if (params.actorAddress.toLowerCase() !== expectedWallet.toLowerCase()) {
      throw new EscrowRuleError(403, 'Caller wallet does not match the agreement party wallet.');
    }

    const txHash = this.recordTxIdempotency(params.txHash, escrow.id);
    const now = new Date().toISOString();

    if (params.actorRole === 'tenant') {
      if (escrow.move_in.tenant_confirmed) {
        throw new EscrowRuleError(400, 'Tenant move-in has already been confirmed.');
      }
      escrow.move_in.tenant_confirmed = true;
      escrow.move_in.tenant_confirmed_at = now;
      escrow.move_in.tenant_tx_hash = txHash;
    } else {
      if (escrow.move_in.landlord_confirmed) {
        throw new EscrowRuleError(400, 'Landlord move-in has already been confirmed.');
      }
      escrow.move_in.landlord_confirmed = true;
      escrow.move_in.landlord_confirmed_at = now;
      escrow.move_in.landlord_tx_hash = txHash;
    }

    escrow.transactions.push({
      action: `${params.actorRole === 'tenant' ? 'Tenant' : 'Landlord'} Confirmed Move-In`,
      tx_hash: txHash,
      timestamp: now,
      initiated_by: params.actorAddress,
      actor_role: params.actorRole,
      block_number: params.blockNumber || 5825090,
      verification_mode: params.verificationMode || 'academic_testnet',
      details: 'Move-in inspection & key handover signed; deposit remains locked'
    });

    if (escrow.move_in.tenant_confirmed && escrow.move_in.landlord_confirmed) {
      escrow.state = 'ACTIVE_TENANCY';
      escrow.state_code = getStateCode('ACTIVE_TENANCY');
      escrow.activated_at = now;
      escrow.transactions.push({
        action: 'Tenancy Activated — Security Deposit Locked',
        tx_hash: txHash,
        timestamp: now,
        initiated_by: params.actorAddress,
        actor_role: params.actorRole,
        block_number: params.blockNumber || 5825090,
        verification_mode: params.verificationMode || 'academic_testnet',
        details: 'Both parties confirmed move-in. Deposit remains locked until end-of-tenancy settlement.'
      });
      this.addAudit(
        'TENANCY_ACTIVATED',
        'Dual Consensus',
        params.actorAddress,
        escrow.id,
        'Both Tenant and Landlord confirmed move-in; security deposit remains locked in escrow'
      );
    } else {
      this.addAudit(
        'MOVE_IN_CONFIRMED',
        params.actorRole === 'tenant' ? escrow.tenant_name : escrow.landlord_name,
        params.actorAddress,
        escrow.id,
        `${params.actorRole} confirmed move-in; awaiting counterparty confirmation`
      );
    }

    this.persistEscrow(escrow);
    return escrow;
  }

  cancelEscrow(params: {
    escrowId: string;
    actorRole: ActorRole;
    actorAddress: string;
    reason?: string;
    nowMsOverride?: number;
    txHash?: string;
  }): EscrowAgreement {
    if (params.actorRole !== 'tenant' && params.actorRole !== 'landlord') {
      throw new EscrowRuleError(403, 'Only tenant or landlord may cancel an eligible escrow.');
    }
    const escrow = this.getEscrowById(params.escrowId);
    const expectedWallet =
      params.actorRole === 'tenant' ? escrow.tenant_wallet : escrow.landlord_wallet;
    if (params.actorAddress.toLowerCase() !== expectedWallet.toLowerCase()) {
      throw new EscrowRuleError(403, 'Caller wallet is not a party to this escrow.');
    }

    const now = new Date().toISOString();

    if (escrow.state === 'AWAITING_FUNDING') {
      const txHash = this.recordTxIdempotency(params.txHash, escrow.id);
      escrow.state = 'CANCELLED';
      escrow.state_code = getStateCode('CANCELLED');
      escrow.cancelled_at = now;
      escrow.payouts.payout_completed = true;
      escrow.transactions.push({
        action: 'Unfunded Escrow Cancelled',
        tx_hash: txHash,
        timestamp: now,
        initiated_by: params.actorAddress,
        actor_role: params.actorRole,
        details: params.reason || 'Cancelled prior to tenant funding'
      });
      this.persistEscrow(escrow);
      this.addAudit(
        'ESCROW_CANCELLED',
        params.actorRole,
        params.actorAddress,
        escrow.id,
        params.reason || 'Unfunded agreement cancelled'
      );
      return escrow;
    }

    if (escrow.state === 'FUNDED') {
      const referenceNowMs =
        typeof params.nowMsOverride === 'number' ? params.nowMsOverride : Date.now();
      const deadlineMs = new Date(`${escrow.agreement.move_in_deadline}T23:59:59Z`).getTime();
      const deadlinePassed = referenceNowMs >= deadlineMs;
      if (!deadlinePassed) {
        throw new EscrowRuleError(
          400,
          `Move-in confirmation deadline (${escrow.agreement.move_in_deadline}) has not yet passed; raise a dispute instead if move-in failed.`
        );
      }

      const txHash = this.recordTxIdempotency(params.txHash, escrow.id);
      escrow.state = 'CANCELLED';
      escrow.state_code = getStateCode('CANCELLED');
      escrow.cancelled_at = now;
      escrow.payouts.tenant_withdrawable_wei = escrow.deposit_amount_wei;
      escrow.payouts.tenant_withdrawable_eth = escrow.deposit_amount_eth;
      escrow.payouts.landlord_withdrawable_wei = '0';
      escrow.payouts.landlord_withdrawable_eth = '0.0';

      escrow.transactions.push({
        action: 'Move-In Deadline Expired — Tenant Refund Credited',
        tx_hash: txHash,
        timestamp: now,
        initiated_by: params.actorAddress,
        actor_role: params.actorRole,
        details: 'Full deposit credited back to tenant for pull-payment withdrawal'
      });
      this.persistEscrow(escrow);
      this.addAudit(
        'ESCROW_CANCELLED_REFUND',
        params.actorRole,
        params.actorAddress,
        escrow.id,
        'Move-in deadline expired; full deposit credited to tenant'
      );
      return escrow;
    }

    throw new EscrowRuleError(400, `Escrow cannot be cancelled in ${escrow.state} state.`);
  }

  approveEarlyTermination(params: {
    escrowId: string;
    actorRole: ActorRole;
    actorAddress: string;
    txHash?: string;
  }): EscrowAgreement {
    if (params.actorRole !== 'tenant' && params.actorRole !== 'landlord') {
      throw new EscrowRuleError(403, 'Only tenant or landlord can approve early termination.');
    }
    const escrow = this.getEscrowById(params.escrowId);
    if (escrow.state !== 'ACTIVE_TENANCY') {
      throw new EscrowRuleError(400, 'Early termination applies only during ACTIVE_TENANCY.');
    }
    const expectedWallet =
      params.actorRole === 'tenant' ? escrow.tenant_wallet : escrow.landlord_wallet;
    if (params.actorAddress.toLowerCase() !== expectedWallet.toLowerCase()) {
      throw new EscrowRuleError(403, 'Caller wallet is not authorized for this escrow.');
    }

    const txHash = this.recordTxIdempotency(params.txHash, escrow.id);
    const now = new Date().toISOString();

    if (params.actorRole === 'tenant') {
      escrow.early_termination.tenant_approved = true;
    } else {
      escrow.early_termination.landlord_approved = true;
    }

    escrow.transactions.push({
      action: `${params.actorRole === 'tenant' ? 'Tenant' : 'Landlord'} Approved Early Termination`,
      tx_hash: txHash,
      timestamp: now,
      initiated_by: params.actorAddress,
      actor_role: params.actorRole,
      details: 'Mutual early termination consent recorded'
    });

    if (escrow.early_termination.tenant_approved && escrow.early_termination.landlord_approved) {
      escrow.early_termination.approved_at = now;
      escrow.state = 'SETTLEMENT_PENDING';
      escrow.state_code = getStateCode('SETTLEMENT_PENDING');
      escrow.transactions.push({
        action: 'Settlement Initiated via Mutual Early Termination',
        tx_hash: txHash,
        timestamp: now,
        initiated_by: params.actorAddress,
        actor_role: params.actorRole,
        details: 'Escrow moved to SETTLEMENT_PENDING for move-out inspection and distribution proposal'
      });
      this.addAudit(
        'EARLY_TERMINATION_APPROVED',
        'Dual Consensus',
        params.actorAddress,
        escrow.id,
        'Both parties approved early termination; moved to SETTLEMENT_PENDING'
      );
    }

    this.persistEscrow(escrow);
    return escrow;
  }

  submitInspection(params: {
    escrowId: string;
    actorRole: ActorRole;
    actorAddress: string;
    conditionSummary: string;
    damageClaimedUsd?: number;
    evidenceCids?: string[];
    comment?: string;
    initiateSettlement?: boolean;
    txHash?: string;
  }): EscrowAgreement {
    if (params.actorRole !== 'tenant' && params.actorRole !== 'landlord') {
      throw new EscrowRuleError(403, 'Only tenant or landlord can submit move-out inspection records.');
    }
    const escrow = this.getEscrowById(params.escrowId);
    if (escrow.state !== 'ACTIVE_TENANCY' && escrow.state !== 'SETTLEMENT_PENDING') {
      throw new EscrowRuleError(
        400,
        'Move-out inspections can only be logged during ACTIVE_TENANCY or SETTLEMENT_PENDING.'
      );
    }

    const expectedWallet =
      params.actorRole === 'tenant' ? escrow.tenant_wallet : escrow.landlord_wallet;
    if (params.actorAddress.toLowerCase() !== expectedWallet.toLowerCase()) {
      throw new EscrowRuleError(403, 'Caller wallet is not authorized to submit inspection for this escrow.');
    }

    const now = new Date().toISOString();
    const cids = params.evidenceCids && params.evidenceCids.length > 0 ? params.evidenceCids : [];
    const evidenceHash = computeHashFromText(
      `${escrow.id}|${params.conditionSummary}|${cids.join(',')}|${now}`
    );

    escrow.inspections.push({
      submitted_by_role: params.actorRole,
      submitted_at: now,
      condition_summary: params.conditionSummary.trim(),
      damage_claimed_usd: params.damageClaimedUsd,
      evidence_cids: cids,
      evidence_hash: evidenceHash,
      tenant_comment: params.actorRole === 'tenant' ? params.comment : undefined,
      landlord_comment: params.actorRole === 'landlord' ? params.comment : undefined
    });

    if (params.initiateSettlement && escrow.state === 'ACTIVE_TENANCY') {
      const txHash = this.recordTxIdempotency(params.txHash, escrow.id);
      escrow.state = 'SETTLEMENT_PENDING';
      escrow.state_code = getStateCode('SETTLEMENT_PENDING');
      escrow.transactions.push({
        action: 'Move-Out Inspection & Settlement Initiated',
        tx_hash: txHash,
        timestamp: now,
        initiated_by: params.actorAddress,
        actor_role: params.actorRole,
        details: `Inspection recorded (hash ${evidenceHash.slice(0, 12)}...)`
      });
    }

    this.persistEscrow(escrow);
    this.addAudit(
      'MOVEOUT_INSPECTION_RECORDED',
      params.actorRole,
      params.actorAddress,
      escrow.id,
      `Inspection submitted: ${params.conditionSummary.slice(0, 80)}`
    );

    return escrow;
  }

  proposeSettlement(params: {
    escrowId: string;
    actorRole: ActorRole;
    actorAddress: string;
    landlordAmountWei: string;
    tenantAmountWei: string;
    explanation: string;
    evidenceCids?: string[];
    proposalHashOverride?: string;
    txHash?: string;
    blockNumber?: number;
    verificationMode?: 'metamask_sepolia' | 'academic_testnet';
  }): EscrowAgreement {
    if (params.actorRole !== 'tenant' && params.actorRole !== 'landlord') {
      throw new EscrowRuleError(403, 'Only tenant or landlord can propose a deposit settlement.');
    }
    const escrow = this.getEscrowById(params.escrowId);
    if (escrow.state !== 'ACTIVE_TENANCY' && escrow.state !== 'SETTLEMENT_PENDING') {
      throw new EscrowRuleError(
        400,
        `Cannot propose settlement while escrow is in ${escrow.state} state.`
      );
    }

    const expectedWallet =
      params.actorRole === 'tenant' ? escrow.tenant_wallet : escrow.landlord_wallet;
    if (params.actorAddress.toLowerCase() !== expectedWallet.toLowerCase()) {
      throw new EscrowRuleError(403, 'Caller wallet is not authorized for this escrow.');
    }

    const landlordWei = BigInt(params.landlordAmountWei);
    const tenantWei = BigInt(params.tenantAmountWei);
    const totalWei = BigInt(escrow.deposit_amount_wei);

    if (landlordWei < 0n || tenantWei < 0n) {
      throw new EscrowRuleError(400, 'Settlement allocations cannot be negative.');
    }
    if (landlordWei + tenantWei !== totalWei) {
      throw new EscrowRuleError(
        400,
        `Landlord share + Tenant share must equal exact original deposit (${escrow.deposit_amount_wei} wei).`
      );
    }

    const txHash = this.recordTxIdempotency(params.txHash, escrow.id);
    const now = new Date().toISOString();
    const evidenceCids = params.evidenceCids || [];
    const proposalHash =
      params.proposalHashOverride ||
      computeSettlementProposalHash({
        escrowId: escrow.id,
        landlordAmountWei: landlordWei.toString(),
        tenantAmountWei: tenantWei.toString(),
        evidenceCids,
        explanation: params.explanation,
        proposedAt: now
      });

    const landlordEth = weiToEthString(landlordWei);
    const tenantEth = weiToEthString(tenantWei);
    const landlordUsd = Number(
      ((landlordWei * BigInt(escrow.deposit_amount_usd)) / totalWei).toString()
    );
    const tenantUsd = escrow.deposit_amount_usd - landlordUsd;

    // Changing/submitting a proposal resets approvals so neither party can silently swap numbers
    const proposal: SettlementProposal = {
      proposal_id: `PROP-${Date.now().toString().slice(-6)}`,
      proposal_hash: proposalHash,
      proposed_by: params.actorRole,
      proposed_by_wallet: params.actorAddress,
      original_deposit_wei: totalWei.toString(),
      landlord_amount_wei: landlordWei.toString(),
      tenant_amount_wei: tenantWei.toString(),
      landlord_amount_eth: landlordEth,
      tenant_amount_eth: tenantEth,
      landlord_amount_usd: landlordUsd,
      tenant_amount_usd: tenantUsd,
      explanation: params.explanation.trim() || 'End-of-tenancy settlement proposal',
      evidence_cids: evidenceCids,
      tenant_approved: params.actorRole === 'tenant',
      landlord_approved: params.actorRole === 'landlord',
      tenant_approved_at: params.actorRole === 'tenant' ? now : undefined,
      landlord_approved_at: params.actorRole === 'landlord' ? now : undefined,
      status: 'pending_approvals',
      proposed_at: now
    };

    escrow.state = 'SETTLEMENT_PENDING';
    escrow.state_code = getStateCode('SETTLEMENT_PENDING');
    escrow.settlement_proposal = proposal;

    escrow.transactions.push({
      action: 'Settlement Proposal Submitted',
      tx_hash: txHash,
      timestamp: now,
      initiated_by: params.actorAddress,
      actor_role: params.actorRole,
      block_number: params.blockNumber || 5825150,
      verification_mode: params.verificationMode || 'academic_testnet',
      details: `Proposed Landlord: ${landlordEth} SEP ETH / Tenant Refund: ${tenantEth} SEP ETH (approvals reset)`
    });

    this.persistEscrow(escrow);
    this.addAudit(
      'SETTLEMENT_PROPOSED',
      params.actorRole,
      params.actorAddress,
      escrow.id,
      `Proposed split — Landlord ${landlordEth} ETH ($${landlordUsd}), Tenant ${tenantEth} ETH ($${tenantUsd})`
    );

    return escrow;
  }

  approveSettlement(params: {
    escrowId: string;
    actorRole: ActorRole;
    actorAddress: string;
    proposalHash: string;
    txHash?: string;
    blockNumber?: number;
    verificationMode?: 'metamask_sepolia' | 'academic_testnet';
  }): EscrowAgreement {
    if (params.actorRole !== 'tenant' && params.actorRole !== 'landlord') {
      throw new EscrowRuleError(403, 'Only tenant or landlord can approve a settlement proposal.');
    }
    const escrow = this.getEscrowById(params.escrowId);
    if (escrow.state !== 'SETTLEMENT_PENDING') {
      throw new EscrowRuleError(400, `Settlement cannot be approved in ${escrow.state} state.`);
    }
    const proposal = escrow.settlement_proposal;
    if (!proposal || proposal.status === 'frozen_by_dispute') {
      throw new EscrowRuleError(400, 'No active settlement proposal exists to approve.');
    }
    if (proposal.proposal_hash.toLowerCase() !== params.proposalHash.toLowerCase()) {
      throw new EscrowRuleError(
        409,
        'Settlement proposal changed after review. Please refresh and approve the latest proposal.'
      );
    }

    const expectedWallet =
      params.actorRole === 'tenant' ? escrow.tenant_wallet : escrow.landlord_wallet;
    if (params.actorAddress.toLowerCase() !== expectedWallet.toLowerCase()) {
      throw new EscrowRuleError(403, 'Caller wallet is not authorized for this escrow.');
    }

    const txHash = this.recordTxIdempotency(params.txHash, escrow.id);
    const now = new Date().toISOString();

    if (params.actorRole === 'tenant') {
      proposal.tenant_approved = true;
      proposal.tenant_approved_at = now;
    } else {
      proposal.landlord_approved = true;
      proposal.landlord_approved_at = now;
    }

    escrow.transactions.push({
      action: `${params.actorRole === 'tenant' ? 'Tenant' : 'Landlord'} Approved Settlement Proposal`,
      tx_hash: txHash,
      timestamp: now,
      initiated_by: params.actorAddress,
      actor_role: params.actorRole,
      block_number: params.blockNumber || 5825180,
      verification_mode: params.verificationMode || 'academic_testnet',
      details: `Approved proposal hash ${proposal.proposal_hash.slice(0, 12)}...`
    });

    if (proposal.tenant_approved && proposal.landlord_approved) {
      proposal.status = 'approved';
      escrow.state = 'SETTLED';
      escrow.state_code = getStateCode('SETTLED');
      escrow.settled_at = now;

      escrow.payouts = {
        landlord_withdrawable_wei: proposal.landlord_amount_wei,
        tenant_withdrawable_wei: proposal.tenant_amount_wei,
        landlord_withdrawable_eth: proposal.landlord_amount_eth,
        tenant_withdrawable_eth: proposal.tenant_amount_eth,
        landlord_withdrawn: BigInt(proposal.landlord_amount_wei) === 0n,
        tenant_withdrawn: BigInt(proposal.tenant_amount_wei) === 0n,
        payout_completed: false
      };

      escrow.transactions.push({
        action: 'Mutual Settlement Finalized — Pull Payouts Credited',
        tx_hash: txHash,
        timestamp: now,
        initiated_by: params.actorAddress,
        actor_role: params.actorRole,
        block_number: params.blockNumber || 5825180,
        verification_mode: params.verificationMode || 'academic_testnet',
        details: `Credited Landlord ${proposal.landlord_amount_eth} SEP ETH & Tenant ${proposal.tenant_amount_eth} SEP ETH for withdrawal`
      });

      this.persistEscrow(escrow);
      this.addAudit(
        'ESCROW_SETTLED',
        'Dual Consensus',
        params.actorAddress,
        escrow.id,
        `Mutual settlement finalized: Landlord ${proposal.landlord_amount_eth} ETH, Tenant ${proposal.tenant_amount_eth} ETH`
      );
    } else {
      this.persistEscrow(escrow);
      this.addAudit(
        'SETTLEMENT_APPROVED_PARTIAL',
        params.actorRole,
        params.actorAddress,
        escrow.id,
        `${params.actorRole} approved settlement; awaiting counterparty approval`
      );
    }

    return escrow;
  }

  raiseDispute(params: {
    escrowId: string;
    actorRole: ActorRole;
    actorAddress: string;
    reason: string;
    explanation?: string;
    evidenceCids?: string[];
    txHash?: string;
    blockNumber?: number;
    verificationMode?: 'metamask_sepolia' | 'academic_testnet';
  }): EscrowAgreement {
    if (params.actorRole !== 'tenant' && params.actorRole !== 'landlord') {
      throw new EscrowRuleError(403, 'Administrators arbitrate disputes rather than raising them.');
    }
    const escrow = this.getEscrowById(params.escrowId);
    if (
      escrow.state !== 'FUNDED' &&
      escrow.state !== 'ACTIVE_TENANCY' &&
      escrow.state !== 'SETTLEMENT_PENDING' &&
      escrow.state !== 'DISPUTED'
    ) {
      throw new EscrowRuleError(400, `Cannot raise or update dispute in ${escrow.state} state.`);
    }

    const expectedWallet =
      params.actorRole === 'tenant' ? escrow.tenant_wallet : escrow.landlord_wallet;
    if (params.actorAddress.toLowerCase() !== expectedWallet.toLowerCase()) {
      throw new EscrowRuleError(403, 'Caller wallet is not authorized for this escrow.');
    }

    const now = new Date().toISOString();
    const newCids = params.evidenceCids || [];

    // Allow the counterparty to append counter-explanation/evidence while DISPUTED
    if (escrow.state === 'DISPUTED' && escrow.dispute) {
      if (params.actorRole === 'tenant') {
        escrow.dispute.tenant_explanation = params.explanation || params.reason;
      } else {
        escrow.dispute.landlord_explanation = params.explanation || params.reason;
      }
      escrow.dispute.evidence_cids = Array.from(new Set([...escrow.dispute.evidence_cids, ...newCids]));
      this.persistEscrow(escrow);
      this.addAudit(
        'DISPUTE_EVIDENCE_ADDED',
        params.actorRole,
        params.actorAddress,
        escrow.id,
        `${params.actorRole} submitted dispute evidence/explanation`
      );
      return escrow;
    }

    const txHash = this.recordTxIdempotency(params.txHash, escrow.id);

    if (escrow.settlement_proposal) {
      escrow.settlement_proposal.status = 'frozen_by_dispute';
    }

    const dispute: EscrowDisputeRecord = {
      raised_by_role: params.actorRole,
      raised_by_wallet: params.actorAddress,
      reason: params.reason.trim() || 'Deposit settlement disagreement',
      tenant_explanation:
        params.actorRole === 'tenant' ? params.explanation || params.reason : undefined,
      landlord_explanation:
        params.actorRole === 'landlord' ? params.explanation || params.reason : undefined,
      evidence_cids: newCids,
      raised_at: now,
      status: 'open'
    };

    escrow.state = 'DISPUTED';
    escrow.state_code = getStateCode('DISPUTED');
    escrow.dispute = dispute;

    escrow.transactions.push({
      action: 'Formal Dispute Raised — Funds Frozen',
      tx_hash: txHash,
      timestamp: now,
      initiated_by: params.actorAddress,
      actor_role: params.actorRole,
      block_number: params.blockNumber || 5825210,
      verification_mode: params.verificationMode || 'academic_testnet',
      details: `${dispute.reason} (normal settlement frozen pending administrator arbitration)`
    });

    this.persistEscrow(escrow);
    this.addAudit(
      'ESCROW_DISPUTED',
      params.actorRole,
      params.actorAddress,
      escrow.id,
      `Dispute raised by ${params.actorRole}: ${dispute.reason}`
    );

    return escrow;
  }

  resolveDispute(params: {
    escrowId: string;
    actorRole: ActorRole;
    actorAddress: string;
    landlordAllocationWei: string;
    tenantAllocationWei: string;
    decisionReason: string;
    txHash?: string;
    blockNumber?: number;
    verificationMode?: 'metamask_sepolia' | 'academic_testnet';
  }): EscrowAgreement {
    if (params.actorRole !== 'admin') {
      throw new EscrowRuleError(403, 'Only an authorized Administrator can arbitrate a disputed escrow.');
    }
    const escrow = this.getEscrowById(params.escrowId);
    if (escrow.state !== 'DISPUTED' || !escrow.dispute || escrow.dispute.status === 'resolved') {
      throw new EscrowRuleError(400, 'Only an active DISPUTED escrow can be arbitrated.');
    }
    if (
      params.actorAddress.toLowerCase() === escrow.tenant_wallet.toLowerCase() ||
      params.actorAddress.toLowerCase() === escrow.landlord_wallet.toLowerCase()
    ) {
      throw new EscrowRuleError(403, 'Administrator arbitrator cannot be the tenant or landlord.');
    }

    const landlordWei = BigInt(params.landlordAllocationWei);
    const tenantWei = BigInt(params.tenantAllocationWei);
    const totalWei = BigInt(escrow.deposit_amount_wei);

    if (landlordWei < 0n || tenantWei < 0n) {
      throw new EscrowRuleError(400, 'Arbitration allocations cannot be negative.');
    }
    if (landlordWei + tenantWei !== totalWei) {
      throw new EscrowRuleError(
        400,
        `Arbitrated allocations must equal original deposit (${escrow.deposit_amount_wei} wei).`
      );
    }

    const txHash = this.recordTxIdempotency(params.txHash, escrow.id);
    const now = new Date().toISOString();
    const reasonText = params.decisionReason.trim() || 'Administrator arbitration decision';
    const reasonHash = computeHashFromText(`${escrow.id}|${reasonText}|${now}`);
    const landlordEth = weiToEthString(landlordWei);
    const tenantEth = weiToEthString(tenantWei);

    escrow.state = 'RESOLVED';
    escrow.state_code = getStateCode('RESOLVED');
    escrow.resolved_at = now;

    escrow.dispute = {
      ...escrow.dispute,
      status: 'resolved',
      administrator_wallet: params.actorAddress,
      decision_reference: `ARB-${escrow.id}-${Date.now().toString().slice(-4)}`,
      decision_reason: reasonText,
      decision_reason_hash: reasonHash,
      landlord_allocation_wei: landlordWei.toString(),
      tenant_allocation_wei: tenantWei.toString(),
      landlord_allocation_eth: landlordEth,
      tenant_allocation_eth: tenantEth,
      resolution_tx_hash: txHash,
      resolved_at: now
    };

    escrow.payouts = {
      landlord_withdrawable_wei: landlordWei.toString(),
      tenant_withdrawable_wei: tenantWei.toString(),
      landlord_withdrawable_eth: landlordEth,
      tenant_withdrawable_eth: tenantEth,
      landlord_withdrawn: landlordWei === 0n,
      tenant_withdrawn: tenantWei === 0n,
      payout_completed: false
    };

    escrow.transactions.push({
      action: 'Administrator Arbitrated Dispute — Payouts Credited',
      tx_hash: txHash,
      timestamp: now,
      initiated_by: params.actorAddress,
      actor_role: 'admin',
      block_number: params.blockNumber || 5825260,
      verification_mode: params.verificationMode || 'academic_testnet',
      details: `Allocated Landlord: ${landlordEth} SEP ETH / Tenant Refund: ${tenantEth} SEP ETH (Reason hash ${reasonHash.slice(0, 12)}...)`
    });

    this.persistEscrow(escrow);
    this.addAudit(
      'DISPUTE_RESOLVED',
      'Administrator',
      params.actorAddress,
      escrow.id,
      `Arbitration finalized: Landlord ${landlordEth} ETH, Tenant ${tenantEth} ETH — ${reasonText}`
    );

    return escrow;
  }

  withdrawPayout(params: {
    escrowId: string;
    actorRole: ActorRole;
    actorAddress: string;
    txHash?: string;
    blockNumber?: number;
    verificationMode?: 'metamask_sepolia' | 'academic_testnet';
  }): EscrowAgreement {
    if (params.actorRole === 'admin') {
      throw new EscrowRuleError(
        403,
        'Security rule violation: Administrators can never withdraw escrow funds to their own wallet.'
      );
    }
    const escrow = this.getEscrowById(params.escrowId);
    if (escrow.state !== 'SETTLED' && escrow.state !== 'RESOLVED' && escrow.state !== 'CANCELLED') {
      throw new EscrowRuleError(
        400,
        `Withdrawals are prohibited while escrow is in ${escrow.state} state.`
      );
    }

    const expectedWallet =
      params.actorRole === 'tenant' ? escrow.tenant_wallet : escrow.landlord_wallet;
    if (params.actorAddress.toLowerCase() !== expectedWallet.toLowerCase()) {
      throw new EscrowRuleError(403, 'Users cannot withdraw another party’s authorized credit.');
    }

    let amountWei = '0';
    let amountEth = '0.0';
    if (params.actorRole === 'tenant') {
      amountWei = escrow.payouts.tenant_withdrawable_wei;
      amountEth = escrow.payouts.tenant_withdrawable_eth;
      if (escrow.payouts.tenant_withdrawn || BigInt(amountWei) <= 0n) {
        throw new EscrowRuleError(400, 'No tenant payout balance available to withdraw.');
      }
    } else {
      amountWei = escrow.payouts.landlord_withdrawable_wei;
      amountEth = escrow.payouts.landlord_withdrawable_eth;
      if (escrow.payouts.landlord_withdrawn || BigInt(amountWei) <= 0n) {
        throw new EscrowRuleError(400, 'No landlord payout balance available to withdraw.');
      }
    }

    const txHash = this.recordTxIdempotency(params.txHash, escrow.id);
    const now = new Date().toISOString();

    // Checks-effects-interactions: zero withdrawable credit immediately
    if (params.actorRole === 'tenant') {
      escrow.payouts.tenant_withdrawable_wei = '0';
      escrow.payouts.tenant_withdrawable_eth = '0.0';
      escrow.payouts.tenant_withdrawn = true;
      escrow.payouts.tenant_withdraw_tx_hash = txHash;
    } else {
      escrow.payouts.landlord_withdrawable_wei = '0';
      escrow.payouts.landlord_withdrawable_eth = '0.0';
      escrow.payouts.landlord_withdrawn = true;
      escrow.payouts.landlord_withdraw_tx_hash = txHash;
    }

    if (
      BigInt(escrow.payouts.tenant_withdrawable_wei) === 0n &&
      BigInt(escrow.payouts.landlord_withdrawable_wei) === 0n
    ) {
      escrow.payouts.payout_completed = true;
    }

    escrow.transactions.push({
      action: `${params.actorRole === 'tenant' ? 'Tenant' : 'Landlord'} Withdrew Authorized Payout`,
      tx_hash: txHash,
      timestamp: now,
      initiated_by: params.actorAddress,
      actor_role: params.actorRole,
      block_number: params.blockNumber || 5825300,
      amount_wei: amountWei,
      verified_on_chain: true,
      verification_mode: params.verificationMode || 'academic_testnet',
      details: `Withdrew ${amountEth} SEP ETH via pull-payment pattern`
    });

    this.persistEscrow(escrow);
    this.addAudit(
      'PAYOUT_WITHDRAWN',
      params.actorRole,
      params.actorAddress,
      escrow.id,
      `${params.actorRole} withdrew ${amountEth} SEP ETH (payout completed: ${escrow.payouts.payout_completed})`
    );

    return escrow;
  }
}
