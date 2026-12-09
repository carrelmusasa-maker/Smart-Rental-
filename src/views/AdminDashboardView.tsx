import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Home,
  Lock,
  Activity,
  ExternalLink,
  RefreshCw,
  Search,
  Flag,
  CheckCircle2,
  Eye
} from 'lucide-react';
import { PropertyListing, EscrowAgreement, ListingStatus } from '../types/property';
import { SEPOLIA_EXPLORER_BASE, PROPERTY_REGISTRY_ADDRESS, RENTAL_ESCROW_ADDRESS, WalletState, computeListingContentHash } from '../services/blockchain';
import { EscrowAction, EscrowCard } from '../components/EscrowCard';
import { buildAuthHeaders, useAuthToken } from '../context/AuthContext';

interface AdminDashboardViewProps {
  properties: PropertyListing[];
  escrows: EscrowAgreement[];
  wallet: WalletState;
  onSelectProperty: (id: string) => void;
  onModerateProperty: (propertyId: string, status: ListingStatus) => Promise<void>;
  onEscrowAction: (action: EscrowAction) => Promise<void>;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  properties,
  escrows,
  wallet,
  onSelectProperty,
  onModerateProperty,
  onEscrowAction
}) => {
  const authToken = useAuthToken();
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [moderatingId, setModeratingId] = useState<string | null>(null);

  const fetchAuditLogs = useCallback(() => {
    if (!authToken) {
      setLoadingLogs(false);
      return;
    }
    setLoadingLogs(true);
    fetch('/api/audit', { headers: buildAuthHeaders(authToken) })
      .then((res) => res.json())
      .then((data) => {
        if (data.data) setAuditLogs(data.data);
      })
      .catch((e) => console.error(e))
      .finally(() => setLoadingLogs(false));
  }, [authToken]);

  useEffect(() => {
    fetchAuditLogs();
  }, [fetchAuditLogs, properties.length, escrows.length]);

  const lockedStates = new Set(['FUNDED', 'ACTIVE_TENANCY', 'SETTLEMENT_PENDING', 'DISPUTED']);
  const totalEscrowUsd = escrows
    .filter((e) => lockedStates.has(e.state))
    .reduce((sum, e) => sum + e.deposit_amount_usd, 0);
  const registeredCount = properties.filter((p) => p.blockchain_status === 'registered').length;
  const disputedEscrows = escrows.filter((e) => e.state === 'DISPUTED');
  const otherEscrows = escrows.filter((e) => e.state !== 'DISPUTED');
  const disputeCount = disputedEscrows.length;

  const fundedCount = escrows.filter((e) => e.state === 'FUNDED').length;
  const activeTenancyCount = escrows.filter((e) => e.state === 'ACTIVE_TENANCY').length;
  const settlementPendingCount = escrows.filter((e) => e.state === 'SETTLEMENT_PENDING').length;
  const completedCount = escrows.filter((e) => e.state === 'SETTLED' || e.state === 'RESOLVED').length;

  const filteredLogs = auditLogs.filter((log) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    const detailsStr = typeof log.details === 'string' ? log.details : JSON.stringify(log.details || '');
    return (
      log.action?.toLowerCase().includes(q) ||
      detailsStr.toLowerCase().includes(q) ||
      log.actor_address?.toLowerCase().includes(q) ||
      log.target_id?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl border border-[#E4E9E4] p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#123B32] flex items-center justify-center text-[#D9A441] shadow-sm border border-[#218C68]/30">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#218C68] uppercase tracking-wider font-mono">
                System Administration & Governance
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#D9A441]"></span>
              <span className="text-xs font-mono text-[#78817C]">Sepolia Public Node</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#123B32] tracking-tight">
              Platform Integrity & Smart Contract Console
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs bg-[#F8F7F2] border border-[#E4E9E4] px-3.5 py-2 rounded-xl text-[#78817C] font-mono">
          <span>Boundary:</span>
          <span className="font-bold text-[#123B32]">Non-Custodial Governance</span>
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2">
          <div className="flex items-center justify-between text-[#78817C]">
            <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Total Listings</span>
            <Home className="w-4 h-4 text-[#123B32]" />
          </div>
          <div className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
            {properties.length}
          </div>
          <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
            <span className="text-[#218C68] font-bold">{registeredCount} Anchored</span>
            <span>on Sepolia</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2">
          <div className="flex items-center justify-between text-[#78817C]">
            <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Escrow Agreements</span>
            <Lock className="w-4 h-4 text-[#218C68]" />
          </div>
          <div className="text-3xl font-extrabold text-[#218C68] font-mono tabular-nums">
            {escrows.length}
          </div>
          <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
            <span className="text-[#218C68] font-bold font-mono">100%</span>
            <span>Non-custodial smart contracts</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2">
          <div className="flex items-center justify-between text-[#78817C]">
            <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Escrow Custody</span>
            <Activity className="w-4 h-4 text-[#D9A441]" />
          </div>
          <div className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
            ${totalEscrowUsd.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
            <span className="text-[#218C68] font-bold">Sepolia Contract</span>
            <span>Locked security deposits</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2">
          <div className="flex items-center justify-between text-[#78817C]">
            <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Active Disputes</span>
            <AlertTriangle className={`w-4 h-4 ${disputeCount > 0 ? 'text-rose-500' : 'text-[#218C68]'}`} />
          </div>
          <div className={`text-3xl font-extrabold font-mono tabular-nums ${disputeCount > 0 ? 'text-rose-600' : 'text-[#218C68]'}`}>
            {disputeCount}
          </div>
          <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
            <span className={disputeCount === 0 ? 'text-[#218C68] font-bold' : 'text-rose-600 font-bold'}>
              {disputeCount === 0 ? 'Clean Record' : 'Requires Arbitration'}
            </span>
          </div>
        </div>
      </div>

      {/* Platform Escrow Lifecycle Overview */}
      <div className="bg-white rounded-3xl border border-[#E4E9E4] p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#78817C] font-mono">
            Platform Escrow Breakdown (Non-Custodial)
          </span>
          <span className="text-[11px] font-mono text-[#218C68] font-bold">Admin cannot withdraw user funds</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-mono">
          <div className="p-3 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4]">
            <div className="text-[10px] text-[#78817C]">Total Escrows</div>
            <div className="text-lg font-extrabold text-[#123B32]">{escrows.length}</div>
          </div>
          <div className="p-3 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4]">
            <div className="text-[10px] text-[#78817C]">Funded (Move-In)</div>
            <div className="text-lg font-extrabold text-[#123B32]">{fundedCount}</div>
          </div>
          <div className="p-3 rounded-2xl bg-emerald-50/70 border border-[#218C68]/30">
            <div className="text-[10px] text-[#218C68]">Active Tenancies</div>
            <div className="text-lg font-extrabold text-[#123B32]">{activeTenancyCount}</div>
          </div>
          <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200">
            <div className="text-[10px] text-amber-800">Pending Settlements</div>
            <div className="text-lg font-extrabold text-amber-900">{settlementPendingCount}</div>
          </div>
          <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-200">
            <div className="text-[10px] text-rose-700">Disputed</div>
            <div className="text-lg font-extrabold text-rose-700">{disputeCount}</div>
          </div>
          <div className="p-3 rounded-2xl bg-[#123B32] text-white">
            <div className="text-[10px] text-[#D9A441]">Completed</div>
            <div className="text-lg font-extrabold text-white">{completedCount}</div>
          </div>
        </div>
      </div>

      {/* Dispute Arbitration Queue (Admin Exclusive Action) */}
      <div className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-[#E4E9E4] pb-3">
          <div>
            <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
              Escrow Dispute Arbitration Queue
            </h2>
            <p className="text-xs text-[#78817C] mt-0.5">
              Only Platform Administrators can arbitrate DISPUTED escrows by allocating exact wei payouts between landlord and tenant.
            </p>
          </div>
          <span className={`text-xs font-mono font-bold px-3 py-1 rounded-xl border ${
            disputeCount > 0
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-emerald-50 text-[#123B32] border-[#218C68]/30'
          }`}>
            {disputeCount} Disputed
          </span>
        </div>

        {disputedEscrows.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#78817C] bg-[#F8F7F2] rounded-2xl border border-dashed border-[#E4E9E4]">
            No active escrow disputes requiring administrator arbitration.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {disputedEscrows.map((escrow) => (
              <EscrowCard
                key={escrow.id}
                escrow={escrow}
                currentRole="admin"
                wallet={wallet}
                onEscrowAction={onEscrowAction}
              />
            ))}
          </div>
        )}
      </div>

      {/* Platform Escrows Read-Only Oversight */}
      {otherEscrows.length > 0 && (
        <div className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[#E4E9E4] pb-3">
            <div>
              <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
                Platform Escrows (Read-Only Oversight)
              </h2>
              <p className="text-xs text-[#78817C] mt-0.5">
                Audit-only visibility across non-disputed agreements. Administrators have zero transfer or settlement control outside formal disputes.
              </p>
            </div>
            <span className="text-xs font-mono font-bold px-3 py-1 rounded-xl bg-[#F8F7F2] border border-[#E4E9E4] text-[#123B32]">
              {otherEscrows.length} Agreements
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {otherEscrows.map((escrow) => (
              <EscrowCard
                key={escrow.id}
                escrow={escrow}
                currentRole="admin"
                wallet={wallet}
                onEscrowAction={onEscrowAction}
              />
            ))}
          </div>
        </div>
      )}

      {/* Property Listing Integrity & Moderation */}
      <div className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-[#E4E9E4] pb-3">
          <div>
            <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
              Property Listing Integrity & Moderation
            </h2>
            <p className="text-xs text-[#78817C] mt-0.5">
              Audit Keccak-256 content hashes against on-chain anchors and flag suspicious or tampered listings.
            </p>
          </div>
        </div>

        <div className="divide-y divide-[#E4E9E4]">
          {properties.map((p) => {
            const { hash: liveHash } = computeListingContentHash({
              listingId: p.id,
              title: p.title,
              landlordAddress: p.landlord_address,
              latitude: p.latitude,
              longitude: p.longitude,
              priceMonthly: p.price,
              currency: p.currency,
              depositAmount: p.deposit_amount,
              bedrooms: p.bedrooms,
              bathrooms: p.bathrooms,
              ipfsCid: p.ipfs_cid
            });
            const isHashVerified =
              p.blockchain_status === 'registered' &&
              (!p.on_chain_content_hash || p.on_chain_content_hash.toLowerCase() === liveHash.toLowerCase());

            return (
              <div key={p.id} className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-[#78817C]">{p.id}</span>
                    <span className="font-bold text-sm text-[#202824]">{p.title}</span>
                    {p.status === 'flagged' ? (
                      <span className="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[10px] font-bold">
                        Flagged / Suspended
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-emerald-50 text-[#123B32] border border-[#218C68]/30 rounded-lg text-[10px] font-bold">
                        Active Published
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#78817C] font-mono">
                    Landlord: {p.landlord_name} · Hash Match: {isHashVerified ? 'Verified' : p.blockchain_status}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectProperty(p.id)}
                    className="px-3 py-1.5 bg-[#F8F7F2] hover:bg-white border border-[#E4E9E4] rounded-xl text-xs font-bold text-[#202824] flex items-center gap-1.5 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#78817C]" />
                    <span>Inspect</span>
                  </button>

                  {p.status === 'flagged' ? (
                    <button
                      type="button"
                      disabled={moderatingId === p.id}
                      onClick={async () => {
                        setModeratingId(p.id);
                        try {
                          await onModerateProperty(p.id, 'published');
                        } finally {
                          setModeratingId(null);
                        }
                      }}
                      className="px-3.5 py-1.5 bg-[#218C68] hover:bg-[#1A7355] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Restore Listing</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={moderatingId === p.id}
                      onClick={async () => {
                        setModeratingId(p.id);
                        try {
                          await onModerateProperty(p.id, 'flagged');
                        } finally {
                          setModeratingId(null);
                        }
                      }}
                      className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Flag Listing</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Deployed Smart Contracts Section */}
      <div className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-[#E4E9E4] pb-3">
          <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
            Deployed Smart Contracts (Ethereum Sepolia Testnet)
          </h2>
          <span className="text-xs font-mono text-[#218C68] font-bold bg-emerald-50 px-2.5 py-1 rounded-xl border border-[#218C68]/30">
            Chain ID: 11155111
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 bg-[#F8F7F2] rounded-2xl border border-[#E4E9E4] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#123B32] font-mono">PropertyRegistry.sol</span>
              <a
                href={`${SEPOLIA_EXPLORER_BASE}/address/${PROPERTY_REGISTRY_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-[#218C68] hover:text-[#123B32] flex items-center gap-1 font-bold font-mono"
              >
                <span>View on Etherscan</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <p className="text-[11px] text-[#78817C]">
              Stores Keccak-256 content hashes of verified rental listings, preventing unauthorized alterations to prices or coordinates.
            </p>
            <div className="font-mono text-xs text-[#202824] break-all p-2 bg-white rounded-xl border border-[#E4E9E4]">
              {PROPERTY_REGISTRY_ADDRESS}
            </div>
          </div>

          <div className="p-4 bg-[#F8F7F2] rounded-2xl border border-[#E4E9E4] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#123B32] font-mono">RentalDepositEscrow.sol</span>
              <a
                href={`${SEPOLIA_EXPLORER_BASE}/address/${RENTAL_ESCROW_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-[#218C68] hover:text-[#123B32] flex items-center gap-1 font-bold font-mono"
              >
                <span>View on Etherscan</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <p className="text-[11px] text-[#78817C]">
              Enforces finite state machine and dual consensus for deposit locks, physical inspection releases, and arbitration refunds.
            </p>
            <div className="font-mono text-xs text-[#202824] break-all p-2 bg-white rounded-xl border border-[#E4E9E4]">
              {RENTAL_ESCROW_ADDRESS}
            </div>
          </div>
        </div>
      </div>

      {/* Real-Time Audit Log & Transaction Trace */}
      <div className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E9E4] pb-4">
          <div>
            <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
              Cryptographic Audit Log & Event Telemetry
            </h2>
            <p className="text-xs text-[#78817C] mt-0.5">
              Live record of on-chain registrations, escrow state transitions, and moderation actions.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-[#78817C] absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter audit events..."
                className="pl-9 pr-3.5 py-1.5 text-xs bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#123B32] text-[#202824] w-48 sm:w-60"
              />
            </div>

            <button
              type="button"
              onClick={fetchAuditLogs}
              className="px-3 py-1.5 bg-[#F8F7F2] hover:bg-white border border-[#E4E9E4] rounded-xl text-xs font-bold text-[#123B32] flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#218C68] ${loadingLogs ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {loadingLogs ? (
          <div className="py-8 text-center text-xs text-[#78817C]">Loading audit event telemetry...</div>
        ) : filteredLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#78817C]">No audit events matching criteria.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E9E4] text-[#78817C] font-mono text-[11px]">
                  <th className="pb-3 font-bold">Timestamp</th>
                  <th className="pb-3 font-bold">Action Type</th>
                  <th className="pb-3 font-bold">Target ID</th>
                  <th className="pb-3 font-bold">Actor Wallet</th>
                  <th className="pb-3 font-bold">Cryptographic Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E9E4]">
                {filteredLogs.map((log) => {
                  const detailsDisplay =
                    typeof log.details === 'string'
                      ? log.details
                      : log.details
                      ? JSON.stringify(log.details)
                      : '—';
                  return (
                    <tr key={log.id} className="hover:bg-[#F8F7F2]/50 transition-colors">
                      <td className="py-3 font-mono text-[#78817C] text-[11px] whitespace-nowrap pr-3">
                        {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : 'Recent'}
                      </td>
                      <td className="py-3 font-bold text-[#123B32] whitespace-nowrap pr-3">
                        {log.action}
                      </td>
                      <td className="py-3 font-mono text-[#202824] whitespace-nowrap pr-3">
                        {log.target_id || 'System'}
                      </td>
                      <td className="py-3 font-mono text-[11px] text-[#78817C] whitespace-nowrap pr-3">
                        {log.actor_address ? `${log.actor_address.substring(0, 10)}...` : 'System Engine'}
                      </td>
                      <td className="py-3 text-[#78817C] text-[11px] max-w-md truncate font-mono">
                        {detailsDisplay}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
