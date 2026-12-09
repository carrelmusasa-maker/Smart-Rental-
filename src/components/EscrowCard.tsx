import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  AlertOctagon,
  UserCheck,
  Lock,
  ShieldAlert,
  FileText,
  Upload,
  Wallet,
  Scale,
  Calendar,
  XCircle,
  ClipboardCheck
} from 'lucide-react';
import { ethers } from 'ethers';
import { EscrowAgreement, EscrowStateName } from '../types/property';
import { SEPOLIA_EXPLORER_BASE, WalletState } from '../services/blockchain';
import { buildAuthHeaders, useAuthToken } from '../context/AuthContext';

function formatExactEthDisplay(wei: bigint): string {
  const formatted = ethers.formatEther(wei);
  if (!formatted.includes('.')) return formatted;
  return formatted.replace(/\.?0+$/, '') || '0';
}

export type EscrowAction =
  | { type: 'fund'; escrow: EscrowAgreement }
  | { type: 'confirm_move_in'; escrow: EscrowAgreement }
  | { type: 'cancel'; escrow: EscrowAgreement; reason: string }
  | { type: 'early_termination'; escrow: EscrowAgreement }
  | {
      type: 'inspection';
      escrow: EscrowAgreement;
      conditionSummary: string;
      damageClaimedUsd?: number;
      evidenceCids: string[];
      comment: string;
      initiateSettlement: boolean;
    }
  | {
      type: 'propose_settlement';
      escrow: EscrowAgreement;
      landlordAmountWei: string;
      tenantAmountWei: string;
      explanation: string;
      evidenceCids: string[];
    }
  | { type: 'approve_settlement'; escrow: EscrowAgreement; proposalHash: string }
  | {
      type: 'raise_dispute';
      escrow: EscrowAgreement;
      reason: string;
      explanation: string;
      evidenceCids: string[];
    }
  | {
      type: 'resolve_dispute';
      escrow: EscrowAgreement;
      landlordAllocationWei: string;
      tenantAllocationWei: string;
      decisionReason: string;
    }
  | { type: 'withdraw'; escrow: EscrowAgreement };

interface EscrowCardProps {
  escrow: EscrowAgreement;
  currentRole: 'tenant' | 'landlord' | 'admin';
  wallet: WalletState;
  onEscrowAction: (action: EscrowAction) => Promise<void>;
}

const STATE_EXPLANATIONS: Record<EscrowStateName, string> = {
  AWAITING_FUNDING:
    'Awaiting Deposit — Approved tenant must connect their wallet and fund the exact Sepolia ETH security deposit.',
  FUNDED:
    'Funded & Locked — Security deposit is locked in the contract. Both Tenant and Landlord must confirm move-in.',
  ACTIVE_TENANCY:
    'Active Tenancy — Security deposit remains safely locked in the smart contract throughout the lease.',
  SETTLEMENT_PENDING:
    'Settlement Pending — Waiting for both parties to approve the exact end-of-tenancy deposit distribution.',
  DISPUTED:
    'Disputed — The deposit remains locked while the administrator reviews evidence and arbitrates the case.',
  SETTLED:
    'Settlement Finalized — Mutual agreement recorded; each party can withdraw their authorized balance.',
  RESOLVED:
    'Arbitrated — Administrator decision recorded; authorized payouts are ready for withdrawal.',
  CANCELLED:
    'Cancelled — Unfunded escrow closed or expired move-in deposit credited back to the tenant.'
};

export const EscrowCard: React.FC<EscrowCardProps> = ({
  escrow,
  currentRole,
  wallet,
  onEscrowAction
}) => {
  const authToken = useAuthToken();
  const [processing, setProcessing] = useState(false);
  const [activeModal, setActiveModal] = useState<
    null | 'inspection' | 'propose' | 'dispute' | 'arbitrate'
  >(null);

  // Inspection Modal State
  const [condSummary, setCondSummary] = useState(
    'Property inspected at move-out; clean condition verified.'
  );
  const [damageUsd, setDamageUsd] = useState('0');
  const [inspComment, setInspComment] = useState('');
  const [inspInitiateSettlement, setInspInitiateSettlement] = useState(true);
  const [uploadedCid, setUploadedCid] = useState<string>('');
  const [uploadingIpfs, setUploadingIpfs] = useState(false);

  // Settlement Proposal State (exact ETH string -> converted to Wei with ethers.parseEther)
  const totalDepositWei = BigInt(escrow.deposit_amount_wei || '0');
  const [landlordDeductionEth, setLandlordDeductionEth] = useState<string>('0');
  const [proposalExplanation, setProposalExplanation] = useState<string>('');

  // Dispute State
  const [disputeReason, setDisputeReason] = useState<string>('');
  const [disputeExplanation, setDisputeExplanation] = useState<string>('');

  // Arbitration State
  const [arbLandlordEth, setArbLandlordEth] = useState<string>('0');
  const [arbReason, setArbReason] = useState<string>('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [cardError, setCardError] = useState<string | null>(null);

  const openModal = (modal: 'inspection' | 'propose' | 'dispute' | 'arbitrate') => {
    setModalError(null);
    setCardError(null);
    setUploadedCid('');
    setActiveModal(modal);
  };

  const runAction = async (action: EscrowAction) => {
    setProcessing(true);
    setModalError(null);
    setCardError(null);
    try {
      await onEscrowAction(action);
      setActiveModal(null);
    } catch (err: any) {
      const msg = err?.shortMessage || err?.message || 'Escrow operation failed.';
      if (activeModal) {
        setModalError(msg);
      } else {
        setCardError(msg);
      }
    } finally {
      setProcessing(false);
    }
  };

  const handlePinEvidence = async (filename: string) => {
    setUploadingIpfs(true);
    setModalError(null);
    try {
      const res = await fetch('/api/ipfs/upload', {
        method: 'POST',
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          filename,
          fileType: 'application/octet-stream',
          sizeBytes: 420000
        })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.data?.cid) {
        setUploadedCid(json.data.cid);
      } else {
        setModalError(json?.error || 'Failed to pin evidence file to IPFS.');
      }
    } catch (err: any) {
      console.error(err);
      setModalError(err?.message || 'Failed to pin evidence file to IPFS.');
    } finally {
      setUploadingIpfs(false);
    }
  };

  const computeSplitWei = (ethInput: string): { landlordWei: bigint; tenantWei: bigint; valid: boolean } => {
    try {
      const trimmed = ethInput.trim() || '0';
      const landlordWei = ethers.parseEther(trimmed);
      if (landlordWei < 0n || landlordWei > totalDepositWei) {
        return { landlordWei: 0n, tenantWei: totalDepositWei, valid: false };
      }
      return { landlordWei, tenantWei: totalDepositWei - landlordWei, valid: true };
    } catch {
      return { landlordWei: 0n, tenantWei: totalDepositWei, valid: false };
    }
  };

  const proposalSplit = computeSplitWei(landlordDeductionEth);
  const arbSplit = computeSplitWei(arbLandlordEth);

  const getStateBadge = (state: EscrowStateName) => {
    switch (state) {
      case 'AWAITING_FUNDING':
        return (
          <span className="bg-amber-50 text-amber-800 text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1.5 border border-amber-200">
            <Clock className="w-3.5 h-3.5 text-amber-600" /> Awaiting Deposit
          </span>
        );
      case 'FUNDED':
        return (
          <span className="bg-amber-50 text-[#123B32] text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1.5 border border-amber-300">
            <Lock className="w-3.5 h-3.5 text-amber-700" /> Funded · Confirm Move-In
          </span>
        );
      case 'ACTIVE_TENANCY':
        return (
          <span className="bg-emerald-50 text-[#123B32] text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1.5 border border-[#218C68]/30">
            <Lock className="w-3.5 h-3.5 text-[#218C68]" /> Active Tenancy · Deposit Locked
          </span>
        );
      case 'SETTLEMENT_PENDING':
        return (
          <span className="bg-emerald-50 text-[#123B32] text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1.5 border border-[#218C68]/40">
            <UserCheck className="w-3.5 h-3.5 text-[#D9A441]" /> Settlement Pending
          </span>
        );
      case 'DISPUTED':
        return (
          <span className="bg-rose-50 text-rose-800 text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1.5 border border-rose-200">
            <AlertOctagon className="w-3.5 h-3.5 text-rose-600" /> Disputed · Frozen
          </span>
        );
      case 'SETTLED':
        return (
          <span className="bg-emerald-100/80 text-[#123B32] text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1.5 border border-[#218C68]/40">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#218C68]" />{' '}
            {escrow.payouts.payout_completed ? 'Completed' : 'Settled · Ready to Withdraw'}
          </span>
        );
      case 'RESOLVED':
        return (
          <span className="bg-[#123B32] text-white text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5 text-[#D9A441]" />{' '}
            {escrow.payouts.payout_completed ? 'Arbitrated & Completed' : 'Arbitrated · Ready to Withdraw'}
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="bg-[#F8F7F2] text-[#78817C] text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1.5 border border-[#E4E9E4]">
            <XCircle className="w-3.5 h-3.5" /> Cancelled
          </span>
        );
    }
  };

  const myProposalApproved =
    escrow.settlement_proposal &&
    ((currentRole === 'tenant' && escrow.settlement_proposal.tenant_approved) ||
      (currentRole === 'landlord' && escrow.settlement_proposal.landlord_approved));

  const myWithdrawableWei =
    currentRole === 'tenant'
      ? BigInt(escrow.payouts.tenant_withdrawable_wei || '0')
      : currentRole === 'landlord'
      ? BigInt(escrow.payouts.landlord_withdrawable_wei || '0')
      : 0n;

  const myWithdrawableEth =
    currentRole === 'tenant'
      ? escrow.payouts.tenant_withdrawable_eth
      : currentRole === 'landlord'
      ? escrow.payouts.landlord_withdrawable_eth
      : '0.0';

  return (
    <div className="bg-white rounded-3xl border border-[#E4E9E4] shadow-xs overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow">
      {/* Top Header & Human-Friendly Status Explanation */}
      <div className="p-5 sm:p-6 border-b border-[#E4E9E4] space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-[#78817C]">{escrow.id}</span>
            <span className="text-[#E4E9E4]">·</span>
            <span className="text-xs font-bold text-[#123B32]">Security Deposit Escrow</span>
          </div>
          <div>{getStateBadge(escrow.state)}</div>
        </div>

        <div className="flex items-start gap-4">
          <img
            src={escrow.property_thumbnail}
            alt={escrow.listing_title}
            className="w-20 h-16 object-cover rounded-xl border border-[#E4E9E4] shrink-0"
          />
          <div className="min-w-0 space-y-1">
            <h4 className="font-bold text-[#202824] text-sm truncate">{escrow.listing_title}</h4>
            <p className="text-[11px] text-[#78817C] truncate">{escrow.property_address}</p>
            <div className="text-[11px] text-[#78817C] flex flex-wrap items-center gap-2">
              <span>
                Landlord: <strong className="text-[#202824]">{escrow.landlord_name}</strong>
              </span>
              <span>·</span>
              <span>
                Tenant: <strong className="text-[#202824]">{escrow.tenant_name}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Clear Human-Friendly State Banner */}
        <div className="p-3 rounded-xl bg-[#F8F7F2] border border-[#E4E9E4] text-[11px] text-[#202824] leading-relaxed">
          {STATE_EXPLANATIONS[escrow.state]}
        </div>
      </div>

      {/* Agreement Terms, Confirmations, Proposals, Disputes, & Tx Log */}
      <div className="p-5 sm:p-6 bg-[#F8F7F2]/60 space-y-4 text-xs">
        {/* Financial & Tenancy Dates Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <span className="text-[10px] uppercase font-bold text-[#78817C] block mb-0.5 font-mono">
              Security Deposit
            </span>
            <div className="font-mono font-extrabold text-[#123B32] text-sm">
              {escrow.deposit_amount_eth} SEP ETH
            </div>
            <div className="text-[10px] text-[#78817C]">
              (${escrow.deposit_amount_usd.toLocaleString()} USD illustrative)
            </div>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-[#78817C] block mb-0.5 font-mono">
              Monthly Rent
            </span>
            <div className="font-mono font-bold text-[#202824] text-sm">
              ${escrow.monthly_rent_usd.toLocaleString()}/mo
            </div>
            <div className="text-[10px] text-[#218C68] font-medium">Held separately</div>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-[#78817C] block mb-0.5 font-mono">
              Tenancy Period
            </span>
            <div className="font-mono text-[#202824] text-[11px] font-semibold flex items-center gap-1">
              <Calendar className="w-3 h-3 text-[#218C68]" />
              <span>{escrow.agreement.tenancy_start_date}</span>
            </div>
            <div className="font-mono text-[#78817C] text-[10px]">
              to {escrow.agreement.tenancy_end_date}
            </div>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-[#78817C] block mb-0.5 font-mono">
              Contract & Terms
            </span>
            <div className="font-mono text-[#202824] text-[11px] flex items-center gap-1 font-semibold">
              <span>{escrow.contract_address.slice(0, 8)}...</span>
              <a
                href={`${SEPOLIA_EXPLORER_BASE}/address/${escrow.contract_address}`}
                target="_blank"
                rel="noreferrer"
                className="text-[#218C68] hover:text-[#123B32]"
                title="View Escrow Contract on Sepolia Etherscan"
              >
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="text-[10px] font-mono text-[#78817C] truncate">
              Hash: {escrow.agreement.agreement_hash.slice(0, 10)}...
            </div>
          </div>
        </div>

        {/* Dual Move-In Confirmation Status Strip */}
        {escrow.state !== 'AWAITING_FUNDING' && escrow.state !== 'CANCELLED' && (
          <div className="p-3 bg-white rounded-2xl border border-[#E4E9E4] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[#123B32] font-mono uppercase text-[10px]">
              Move-In Handover Consensus:
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-2.5 py-0.5 rounded-lg font-semibold border ${
                  escrow.move_in.tenant_confirmed
                    ? 'bg-emerald-50 text-[#123B32] border-[#218C68]/30'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                Tenant: {escrow.move_in.tenant_confirmed ? 'Confirmed' : 'Pending'}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-lg font-semibold border ${
                  escrow.move_in.landlord_confirmed
                    ? 'bg-emerald-50 text-[#123B32] border-[#218C68]/30'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                Landlord: {escrow.move_in.landlord_confirmed ? 'Confirmed' : 'Pending'}
              </span>
            </div>
          </div>
        )}

        {/* Active Settlement Proposal Breakdown */}
        {escrow.settlement_proposal && (
          <div className="p-3.5 bg-white rounded-2xl border border-[#218C68]/30 space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider font-mono text-[#123B32]">
                Active Settlement Breakdown ({escrow.settlement_proposal.proposal_id})
              </span>
              <span className="text-[10px] font-mono text-[#78817C]">
                Hash: {escrow.settlement_proposal.proposal_hash.slice(0, 10)}...
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-[#F8F7F2] p-2.5 rounded-xl border border-[#E4E9E4]">
              <div>
                <span className="text-[10px] text-[#78817C] block">Original Deposit</span>
                <span className="font-mono font-bold text-[#123B32]">
                  {escrow.deposit_amount_eth} ETH
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#78817C] block">Landlord Deduction</span>
                <span className="font-mono font-bold text-amber-800">
                  {escrow.settlement_proposal.landlord_amount_eth} ETH
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#78817C] block">Tenant Refund</span>
                <span className="font-mono font-bold text-[#218C68]">
                  {escrow.settlement_proposal.tenant_amount_eth} ETH
                </span>
              </div>
            </div>

            <p className="text-[11px] text-[#202824]">
              <strong>Reason:</strong> {escrow.settlement_proposal.explanation}
            </p>

            {escrow.settlement_proposal.evidence_cids.length > 0 && (
              <div className="text-[10px] font-mono text-[#218C68] truncate">
                Evidence IPFS: {escrow.settlement_proposal.evidence_cids.join(', ')}
              </div>
            )}

            <div className="flex items-center gap-2 text-[11px] pt-1">
              <span
                className={`px-2 py-0.5 rounded-md font-semibold ${
                  escrow.settlement_proposal.tenant_approved
                    ? 'bg-emerald-50 text-[#123B32]'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                Tenant: {escrow.settlement_proposal.tenant_approved ? 'Approved' : 'Pending'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md font-semibold ${
                  escrow.settlement_proposal.landlord_approved
                    ? 'bg-emerald-50 text-[#123B32]'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                Landlord: {escrow.settlement_proposal.landlord_approved ? 'Approved' : 'Pending'}
              </span>
            </div>
          </div>
        )}

        {/* Move-Out Inspections Summary */}
        {escrow.inspections.length > 0 && (
          <div className="p-3 bg-white rounded-2xl border border-[#E4E9E4] space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider font-mono text-[#78817C] flex items-center gap-1">
              <ClipboardCheck className="w-3.5 h-3.5 text-[#218C68]" />
              <span>Move-Out Inspection Records ({escrow.inspections.length})</span>
            </span>
            {escrow.inspections.slice(-2).map((insp, idx) => (
              <div key={idx} className="text-[11px] text-[#202824] border-t border-[#E4E9E4] pt-1.5">
                <span className="font-bold capitalize">{insp.submitted_by_role}:</span>{' '}
                <span>{insp.condition_summary}</span>
                {insp.evidence_cids.length > 0 && (
                  <span className="block font-mono text-[10px] text-[#218C68]">
                    IPFS: {insp.evidence_cids.join(', ')}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Dispute & Arbitration Details */}
        {escrow.dispute && (
          <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-2xl space-y-1.5 text-[11px] text-rose-900">
            <div className="flex items-center justify-between font-bold">
              <span className="flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                <span>
                  Dispute ({escrow.dispute.status === 'resolved' ? 'Resolved by Admin' : 'Active Arbitration'})
                </span>
              </span>
              <span className="font-mono text-[10px] uppercase">
                Raised by {escrow.dispute.raised_by_role}
              </span>
            </div>
            <div>
              <strong>Summary:</strong> {escrow.dispute.reason}
            </div>
            {escrow.dispute.tenant_explanation && (
              <div>
                <strong>Tenant Statement:</strong> {escrow.dispute.tenant_explanation}
              </div>
            )}
            {escrow.dispute.landlord_explanation && (
              <div>
                <strong>Landlord Statement:</strong> {escrow.dispute.landlord_explanation}
              </div>
            )}
            {escrow.dispute.evidence_cids.length > 0 && (
              <div className="font-mono text-[10px]">
                Evidence CIDs: {escrow.dispute.evidence_cids.join(', ')}
              </div>
            )}
            {escrow.dispute.status === 'resolved' && (
              <div className="mt-2 p-2.5 bg-white rounded-xl border border-rose-200 text-[#123B32] space-y-1">
                <div className="font-bold">
                  Arbitration Ref: {escrow.dispute.decision_reference}
                </div>
                <div>{escrow.dispute.decision_reason}</div>
                <div className="font-mono text-[10px] text-[#218C68]">
                  Landlord Credit: {escrow.dispute.landlord_allocation_eth} ETH · Tenant Refund:{' '}
                  {escrow.dispute.tenant_allocation_eth} ETH
                </div>
              </div>
            )}
          </div>
        )}

        {/* Pull-Payment Accounting Summary */}
        {(escrow.state === 'SETTLED' || escrow.state === 'RESOLVED' || escrow.state === 'CANCELLED') && (
          <div className="p-3.5 bg-white rounded-2xl border border-[#218C68]/30 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider font-mono text-[#123B32]">
              Pull-Payment Withdrawal Accounting
            </span>
            <div className="grid grid-cols-2 gap-3 text-[11px]">
              <div className="p-2.5 rounded-xl bg-[#F8F7F2] border border-[#E4E9E4]">
                <span className="text-[#78817C] block">Tenant Refund Credit</span>
                <span className="font-mono font-bold text-[#123B32]">
                  {escrow.payouts.tenant_withdrawn
                    ? 'Withdrawn'
                    : `${escrow.payouts.tenant_withdrawable_eth} SEP ETH`}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F8F7F2] border border-[#E4E9E4]">
                <span className="text-[#78817C] block">Landlord Deduction Credit</span>
                <span className="font-mono font-bold text-[#123B32]">
                  {escrow.payouts.landlord_withdrawn
                    ? 'Withdrawn'
                    : `${escrow.payouts.landlord_withdrawable_eth} SEP ETH`}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Transaction Log */}
        {escrow.transactions.length > 0 && (
          <div className="pt-2 border-t border-[#E4E9E4]">
            <span className="text-[10px] uppercase font-bold text-[#78817C] block mb-2 font-mono">
              Verified Escrow Audit & Transaction Trail
            </span>
            <div className="space-y-1.5 max-h-28 overflow-y-auto">
              {escrow.transactions.map((tx, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between text-[11px] bg-white p-2 rounded-xl border border-[#E4E9E4] font-mono"
                >
                  <div className="truncate mr-2 font-sans font-medium text-[#202824]">
                    {tx.action}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-[#218C68]">
                    <span>{tx.tx_hash.slice(0, 10)}...</span>
                    <a
                      href={`${SEPOLIA_EXPLORER_BASE}/tx/${tx.tx_hash}`}
                      target="_blank"
                      rel="noreferrer"
                      title="Inspect on Sepolia Etherscan"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Inline Card Error Banner for direct card actions */}
      {cardError && (
        <div className="mx-5 sm:mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-700 flex items-center justify-between gap-2">
          <span>{cardError}</span>
          <button
            type="button"
            onClick={() => setCardError(null)}
            className="text-rose-800 font-bold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Strictly Role-Scoped Action Footer */}
      <div className="p-5 sm:p-6 border-t border-[#E4E9E4] flex flex-wrap items-center justify-between gap-3">
        <div className="text-[11px] text-[#78817C]">
          Network:{' '}
          <strong className="text-[#123B32]">
            {wallet.providerType === 'metamask' ? 'MetaMask Sepolia' : 'Sepolia Academic Node'}
          </strong>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* 1. AWAITING_FUNDING */}
          {escrow.state === 'AWAITING_FUNDING' && currentRole === 'tenant' && (
            <>
              <button
                type="button"
                disabled={processing}
                onClick={() =>
                  runAction({
                    type: 'cancel',
                    escrow,
                    reason: 'Tenant declined unfunded escrow terms'
                  })
                }
                className="px-3 py-2 text-xs border border-[#E4E9E4] text-[#78817C] hover:bg-[#F8F7F2] rounded-xl font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => runAction({ type: 'fund', escrow })}
                className="px-4 py-2.5 bg-[#123B32] hover:bg-[#0D2B24] text-white text-xs font-bold rounded-xl flex items-center gap-2 shadow-sm disabled:opacity-60"
              >
                {processing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wallet className="w-3.5 h-3.5 text-[#D9A441]" />
                )}
                <span>PAY SECURITY DEPOSIT ({escrow.deposit_amount_eth} SEP ETH)</span>
              </button>
            </>
          )}

          {escrow.state === 'AWAITING_FUNDING' && currentRole === 'landlord' && (
            <button
              type="button"
              disabled={processing}
              onClick={() =>
                runAction({
                  type: 'cancel',
                  escrow,
                  reason: 'Landlord cancelled unfunded escrow agreement'
                })
              }
              className="px-3.5 py-2 text-xs border border-[#E4E9E4] text-[#78817C] hover:bg-[#F8F7F2] rounded-xl font-semibold"
            >
              Cancel Unfunded Escrow
            </button>
          )}

          {/* 2. FUNDED (Dual Move-In Confirmation — ZERO landlord deposit withdrawal!) */}
          {escrow.state === 'FUNDED' && (currentRole === 'tenant' || currentRole === 'landlord') && (
            <>
              {((currentRole === 'tenant' && !escrow.move_in.tenant_confirmed) ||
                (currentRole === 'landlord' && !escrow.move_in.landlord_confirmed)) && (
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => runAction({ type: 'confirm_move_in', escrow })}
                  className="px-4 py-2 bg-[#218C68] hover:bg-[#1A7355] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {currentRole === 'tenant'
                      ? 'Confirm Move-In Inspection'
                      : 'Confirm Key Handover & Move-In'}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={processing}
                onClick={() => openModal('dispute')}
                className="px-3 py-2 text-xs text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl font-semibold"
              >
                Raise Dispute
              </button>

              {currentRole === 'tenant' && (
                <button
                  type="button"
                  disabled={processing}
                  onClick={() =>
                    runAction({
                      type: 'cancel',
                      escrow,
                      reason: 'Move-in confirmation deadline expired'
                    })
                  }
                  className="px-3 py-2 text-xs border border-[#E4E9E4] text-[#78817C] hover:bg-[#F8F7F2] rounded-xl font-semibold"
                  title="Refund if move-in deadline elapsed without dual confirmation"
                >
                  Cancel Expired Move-In
                </button>
              )}
            </>
          )}

          {/* 3. ACTIVE_TENANCY (Deposit stays strictly locked!) */}
          {escrow.state === 'ACTIVE_TENANCY' &&
            (currentRole === 'tenant' || currentRole === 'landlord') && (
              <>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => openModal('inspection')}
                  className="px-3.5 py-2 bg-[#123B32] hover:bg-[#0D2B24] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs"
                >
                  <ClipboardCheck className="w-3.5 h-3.5 text-[#D9A441]" />
                  <span>Move-Out Inspection & Settle</span>
                </button>

                {!((currentRole === 'tenant' && escrow.early_termination.tenant_approved) ||
                  (currentRole === 'landlord' && escrow.early_termination.landlord_approved)) && (
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => runAction({ type: 'early_termination', escrow })}
                    className="px-3 py-2 text-xs border border-[#E4E9E4] text-[#202824] hover:bg-[#F8F7F2] rounded-xl font-semibold"
                  >
                    Approve Early Termination
                  </button>
                )}

                <button
                  type="button"
                  disabled={processing}
                  onClick={() => openModal('dispute')}
                  className="px-3 py-2 text-xs text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl font-semibold"
                >
                  Raise Dispute
                </button>
              </>
            )}

          {/* 4. SETTLEMENT_PENDING */}
          {escrow.state === 'SETTLEMENT_PENDING' &&
            (currentRole === 'tenant' || currentRole === 'landlord') && (
              <>
                {escrow.settlement_proposal && !myProposalApproved && (
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() =>
                      runAction({
                        type: 'approve_settlement',
                        escrow,
                        proposalHash: escrow.settlement_proposal!.proposal_hash
                      })
                    }
                    className="px-4 py-2 bg-[#218C68] hover:bg-[#1A7355] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Exact Proposal</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={processing}
                  onClick={() => {
                    setLandlordDeductionEth(
                      escrow.settlement_proposal?.landlord_amount_eth || '0'
                    );
                    setProposalExplanation('');
                    openModal('propose');
                  }}
                  className="px-3.5 py-2 bg-[#123B32] hover:bg-[#0D2B24] text-white text-xs font-bold rounded-xl"
                >
                  {escrow.settlement_proposal ? 'Counter-Propose Split' : 'Propose Settlement'}
                </button>

                <button
                  type="button"
                  disabled={processing}
                  onClick={() => openModal('dispute')}
                  className="px-3 py-2 text-xs text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl font-semibold"
                >
                  Raise Dispute
                </button>
              </>
            )}

          {/* 5. DISPUTED */}
          {escrow.state === 'DISPUTED' && (currentRole === 'tenant' || currentRole === 'landlord') && (
            <button
              type="button"
              disabled={processing}
              onClick={() => openModal('dispute')}
              className="px-3.5 py-2 text-xs bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-xl font-bold"
            >
              Submit Evidence / Explanation
            </button>
          )}

          {escrow.state === 'DISPUTED' && currentRole === 'admin' && (
            <button
              type="button"
              disabled={processing}
              onClick={() => {
                setArbLandlordEth('0');
                setArbReason('');
                openModal('arbitrate');
              }}
              className="px-4 py-2.5 bg-[#123B32] hover:bg-[#0D2B24] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm"
            >
              <Scale className="w-3.5 h-3.5 text-[#D9A441]" />
              <span>Open Arbitration Interface</span>
            </button>
          )}

          {/* 6. SETTLED / RESOLVED / CANCELLED — Pull-Payment Withdrawal (Never Admin!) */}
          {(escrow.state === 'SETTLED' ||
            escrow.state === 'RESOLVED' ||
            escrow.state === 'CANCELLED') &&
            (currentRole === 'tenant' || currentRole === 'landlord') &&
            myWithdrawableWei > 0n && (
              <button
                type="button"
                disabled={processing}
                onClick={() => runAction({ type: 'withdraw', escrow })}
                className="px-4 py-2.5 bg-[#123B32] hover:bg-[#0D2B24] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm"
              >
                <Wallet className="w-3.5 h-3.5 text-[#D9A441]" />
                <span>Withdraw Authorized Payout ({myWithdrawableEth} SEP ETH)</span>
              </button>
            )}

          {currentRole === 'admin' && escrow.state !== 'DISPUTED' && (
            <span className="text-[11px] font-mono text-[#78817C] bg-[#F8F7F2] px-3 py-1.5 rounded-xl border border-[#E4E9E4]">
              Non-Custodial Read-Only
            </span>
          )}
        </div>
      </div>

      {/* MODAL 1: Move-Out Inspection */}
      {activeModal === 'inspection' && (
        <div className="fixed inset-0 z-50 bg-[#123B32]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#E4E9E4] text-xs">
            <h4 className="font-bold text-[#123B32] text-sm flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#218C68]" />
              <span>Move-Out Inspection Report</span>
            </h4>
            {modalError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl">
                {modalError}
              </div>
            )}
            <div>
              <label className="block text-[10px] font-bold text-[#78817C] uppercase mb-1 font-mono">
                Property Condition Summary
              </label>
              <textarea
                rows={2}
                value={condSummary}
                onChange={(e) => setCondSummary(e.target.value)}
                className="w-full p-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-[#202824]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-[#78817C] uppercase mb-1 font-mono">
                  Claimed Damage (USD)
                </label>
                <input
                  type="number"
                  min="0"
                  value={damageUsd}
                  onChange={(e) => setDamageUsd(e.target.value)}
                  className="w-full p-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-[#202824]"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={uploadingIpfs}
                  onClick={() => handlePinEvidence(`Inspection_${escrow.id}.pdf`)}
                  className="w-full py-2.5 px-3 bg-[#F8F7F2] hover:bg-[#E4E9E4]/60 border border-[#E4E9E4] rounded-xl font-bold text-[#123B32] flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5 text-[#218C68]" />
                  <span>{uploadingIpfs ? 'Pinning...' : 'Pin Photos to IPFS'}</span>
                </button>
              </div>
            </div>
            {uploadedCid && (
              <div className="p-2 bg-emerald-50 border border-[#218C68]/30 rounded-xl font-mono text-[10px] text-[#123B32] truncate">
                Pinned CID: {uploadedCid}
              </div>
            )}
            <label className="flex items-center gap-2 text-[#202824] font-medium">
              <input
                type="checkbox"
                checked={inspInitiateSettlement}
                onChange={(e) => setInspInitiateSettlement(e.target.checked)}
              />
              <span>Initiate End-of-Tenancy Settlement stage now</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-3.5 py-2 border border-[#E4E9E4] rounded-xl text-[#78817C] font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() =>
                  runAction({
                    type: 'inspection',
                    escrow,
                    conditionSummary: condSummary,
                    damageClaimedUsd: Number(damageUsd || 0),
                    evidenceCids: uploadedCid ? [uploadedCid] : [],
                    comment: inspComment || condSummary,
                    initiateSettlement: inspInitiateSettlement
                  })
                }
                className="px-4 py-2 bg-[#123B32] text-white font-bold rounded-xl"
              >
                {processing ? 'Saving...' : 'Submit Inspection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Propose / Counter-Propose Settlement */}
      {activeModal === 'propose' && (
        <div className="fixed inset-0 z-50 bg-[#123B32]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#E4E9E4] text-xs">
            <h4 className="font-bold text-[#123B32] text-sm">
              Propose End-of-Tenancy Settlement
            </h4>
            <p className="text-[11px] text-[#78817C]">
              Total Deposit: <strong className="text-[#123B32]">{escrow.deposit_amount_eth} SEP ETH</strong>.
              Landlord Deduction + Tenant Refund must equal 100% of the deposit. Submitting a new proposal resets both approvals.
            </p>
            {modalError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl">
                {modalError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-[#78817C] uppercase mb-1 font-mono">
                  Landlord Deduction (ETH)
                </label>
                <input
                  type="text"
                  value={landlordDeductionEth}
                  onChange={(e) => setLandlordDeductionEth(e.target.value)}
                  className="w-full p-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl font-mono text-[#202824]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#78817C] uppercase mb-1 font-mono">
                  Tenant Refund (Auto ETH)
                </label>
                <div className="w-full p-2.5 bg-emerald-50 border border-[#218C68]/30 rounded-xl font-mono font-bold text-[#123B32]">
                  {proposalSplit.valid ? formatExactEthDisplay(proposalSplit.tenantWei) : 'Invalid'}
                </div>
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[#78817C] uppercase mb-1 font-mono">
                Deduction / Settlement Explanation
              </label>
              <textarea
                rows={2}
                value={proposalExplanation}
                onChange={(e) => setProposalExplanation(e.target.value)}
                placeholder="Explain full refund or itemized repair/utility deduction..."
                className="w-full p-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-[#202824]"
              />
            </div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={uploadingIpfs}
                onClick={() => handlePinEvidence(`Settlement_Evidence_${escrow.id}.pdf`)}
                className="px-3 py-1.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl font-bold text-[#123B32] flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-[#218C68]" />
                <span>{uploadingIpfs ? 'Pinning...' : 'Attach Evidence CID'}</span>
              </button>
              {uploadedCid && <span className="font-mono text-[10px] text-[#218C68]">{uploadedCid.slice(0, 14)}...</span>}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-3.5 py-2 border border-[#E4E9E4] rounded-xl text-[#78817C] font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing || !proposalSplit.valid}
                onClick={() =>
                  runAction({
                    type: 'propose_settlement',
                    escrow,
                    landlordAmountWei: proposalSplit.landlordWei.toString(),
                    tenantAmountWei: proposalSplit.tenantWei.toString(),
                    explanation: proposalExplanation || 'Mutual end-of-tenancy settlement',
                    evidenceCids: uploadedCid ? [uploadedCid] : []
                  })
                }
                className="px-4 py-2 bg-[#123B32] text-white font-bold rounded-xl disabled:opacity-50"
              >
                {processing ? 'Submitting...' : 'Submit Proposal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Raise Dispute / Add Evidence */}
      {activeModal === 'dispute' && (
        <div className="fixed inset-0 z-50 bg-[#123B32]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#E4E9E4] text-xs">
            <h4 className="font-bold text-[#202824] text-sm flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 text-rose-600" />
              <span>
                {escrow.state === 'DISPUTED'
                  ? 'Submit Dispute Evidence & Explanation'
                  : 'Raise Formal Escrow Dispute'}
              </span>
            </h4>
            <p className="text-[11px] text-[#78817C]">
              Normal settlement is frozen while disputed. Funds remain locked until an authorized Platform Administrator arbitrates.
            </p>
            {modalError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl">
                {modalError}
              </div>
            )}
            {escrow.state !== 'DISPUTED' && (
              <div>
                <label className="block text-[10px] font-bold text-[#78817C] uppercase mb-1 font-mono">
                  Dispute Reason
                </label>
                <input
                  type="text"
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder="e.g., Disputed damage deduction or unconfirmed move-in"
                  className="w-full p-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-[#202824]"
                />
              </div>
            )}
            <div>
              <label className="block text-[10px] font-bold text-[#78817C] uppercase mb-1 font-mono">
                Detailed Explanation
              </label>
              <textarea
                rows={3}
                value={disputeExplanation}
                onChange={(e) => setDisputeExplanation(e.target.value)}
                placeholder="Provide factual timeline and inspection evidence notes..."
                className="w-full p-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-[#202824]"
              />
            </div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={uploadingIpfs}
                onClick={() => handlePinEvidence(`Dispute_Evidence_${escrow.id}.pdf`)}
                className="px-3 py-1.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl font-bold text-[#123B32] flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-[#218C68]" />
                <span>{uploadingIpfs ? 'Pinning...' : 'Pin Evidence to IPFS'}</span>
              </button>
              {uploadedCid && <span className="font-mono text-[10px] text-[#218C68]">{uploadedCid.slice(0, 14)}...</span>}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-3.5 py-2 border border-[#E4E9E4] rounded-xl text-[#78817C] font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() =>
                  runAction({
                    type: 'raise_dispute',
                    escrow,
                    reason: disputeReason || 'Formal security deposit dispute',
                    explanation: disputeExplanation || disputeReason || 'Formal dispute submitted',
                    evidenceCids: uploadedCid ? [uploadedCid] : []
                  })
                }
                className="px-4 py-2 bg-rose-600 text-white font-bold rounded-xl hover:bg-rose-700"
              >
                {processing ? 'Submitting...' : 'Submit Dispute'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Administrator Arbitration Interface */}
      {activeModal === 'arbitrate' && currentRole === 'admin' && (
        <div className="fixed inset-0 z-50 bg-[#123B32]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-[#E4E9E4] text-xs max-h-[90vh] overflow-y-auto">
            <h4 className="font-bold text-[#123B32] text-sm flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#D9A441]" />
              <span>Administrator Dispute Arbitration ({escrow.id})</span>
            </h4>

            <div className="p-3 bg-[#F8F7F2] rounded-xl border border-[#E4E9E4] space-y-1.5 text-[11px]">
              <div>
                <strong>Original Deposit:</strong> {escrow.deposit_amount_eth} SEP ETH ($
                {escrow.deposit_amount_usd})
              </div>
              <div>
                <strong>Agreement Conditions:</strong> {escrow.agreement.deduction_conditions}
              </div>
              <div>
                <strong>Tenant Explanation:</strong>{' '}
                {escrow.dispute?.tenant_explanation || 'None submitted'}
              </div>
              <div>
                <strong>Landlord Explanation:</strong>{' '}
                {escrow.dispute?.landlord_explanation || 'None submitted'}
              </div>
              {escrow.dispute?.evidence_cids && escrow.dispute.evidence_cids.length > 0 && (
                <div className="font-mono text-[10px] text-[#218C68]">
                  Evidence CIDs: {escrow.dispute.evidence_cids.join(', ')}
                </div>
              )}
            </div>

            {modalError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl">
                {modalError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-[#78817C] uppercase mb-1 font-mono">
                  Landlord Allocation (ETH)
                </label>
                <input
                  type="text"
                  value={arbLandlordEth}
                  onChange={(e) => setArbLandlordEth(e.target.value)}
                  className="w-full p-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl font-mono text-[#202824]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#78817C] uppercase mb-1 font-mono">
                  Tenant Refund (Auto ETH)
                </label>
                <div className="w-full p-2.5 bg-emerald-50 border border-[#218C68]/30 rounded-xl font-mono font-bold text-[#123B32]">
                  {arbSplit.valid ? formatExactEthDisplay(arbSplit.tenantWei) : 'Invalid'}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-[#78817C] uppercase mb-1 font-mono">
                Arbitration Resolution Explanation
              </label>
              <textarea
                rows={3}
                value={arbReason}
                onChange={(e) => setArbReason(e.target.value)}
                placeholder="Document findings from move-in/move-out reports and evidence..."
                className="w-full p-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-[#202824]"
              />
            </div>

            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[10px] text-amber-900 flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>
                Non-custodial safeguard: funds are credited directly to Landlord and Tenant pull-payment balances. Administrators cannot withdraw funds.
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-3.5 py-2 border border-[#E4E9E4] rounded-xl text-[#78817C] font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing || !arbSplit.valid}
                onClick={() =>
                  runAction({
                    type: 'resolve_dispute',
                    escrow,
                    landlordAllocationWei: arbSplit.landlordWei.toString(),
                    tenantAllocationWei: arbSplit.tenantWei.toString(),
                    decisionReason:
                      arbReason || 'Administrator arbitrated deposit allocation based on inspection evidence'
                  })
                }
                className="px-4 py-2 bg-[#123B32] text-white font-bold rounded-xl disabled:opacity-50"
              >
                {processing ? 'Submitting...' : 'Submit Arbitration Resolution'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
