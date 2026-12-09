import React, { useState } from 'react';
import {
  Lock,
  Plus,
  CheckCircle2,
  Scale,
  X
} from 'lucide-react';
import { ethers } from 'ethers';
import { EscrowAgreement, PropertyListing } from '../types/property';
import { EscrowAction, EscrowCard } from '../components/EscrowCard';
import { WalletState } from '../services/blockchain';
import { DEMO_PROFILES } from './LoginView';

function defaultFutureDate(daysFromToday: number): string {
  return new Date(Date.now() + daysFromToday * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export interface CreateEscrowFormPayload {
  property: PropertyListing;
  tenantName: string;
  tenantEmail: string;
  tenantWallet: string;
  tenancyStartDate: string;
  tenancyEndDate: string;
  deductionConditions: string;
}

interface EscrowDashboardViewProps {
  escrows: EscrowAgreement[];
  properties: PropertyListing[];
  currentRole: 'tenant' | 'landlord' | 'admin';
  wallet: WalletState;
  onEscrowAction: (action: EscrowAction) => Promise<void>;
  onCreateEscrow?: (payload: CreateEscrowFormPayload) => Promise<void>;
}

export const EscrowDashboardView: React.FC<EscrowDashboardViewProps> = ({
  escrows,
  properties,
  currentRole,
  wallet,
  onEscrowAction,
  onCreateEscrow
}) => {
  const landlordOwnedProperties =
    currentRole === 'landlord'
      ? properties.filter(
          (p) => !wallet.address || p.landlord_address.toLowerCase() === wallet.address.toLowerCase()
        )
      : properties;

  const [filterState, setFilterState] = useState<string>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedListingId, setSelectedListingId] = useState(landlordOwnedProperties[0]?.id || '');
  const [tenantName, setTenantName] = useState(DEMO_PROFILES.tenant.name);
  const [tenantEmail, setTenantEmail] = useState(DEMO_PROFILES.tenant.email);
  const [tenantWallet, setTenantWallet] = useState(DEMO_PROFILES.tenant.walletAddress);
  const [tenancyStartDate, setTenancyStartDate] = useState(() => defaultFutureDate(1));
  const [tenancyEndDate, setTenancyEndDate] = useState(() => defaultFutureDate(366));
  const [deductionConditions, setDeductionConditions] = useState(
    'Unpaid rent arrears, verified structural damage beyond normal wear and tear, or unpaid utility arrears evidenced at move-out inspection.'
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const filteredEscrows = escrows.filter((e) => {
    if (filterState === 'all') return true;
    return e.state === filterState;
  });

  const lockedStates = new Set(['FUNDED', 'ACTIVE_TENANCY', 'SETTLEMENT_PENDING', 'DISPUTED']);
  const totalLockedDepositUsd = escrows
    .filter((e) => lockedStates.has(e.state))
    .reduce((sum, e) => sum + e.deposit_amount_usd, 0);

  const activeTenancyOrSettlementCount = escrows.filter(
    (e) => e.state === 'ACTIVE_TENANCY' || e.state === 'SETTLEMENT_PENDING' || e.state === 'DISPUTED'
  ).length;
  const settledCount = escrows.filter((e) => e.state === 'SETTLED' || e.state === 'RESOLVED').length;

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const targetProp = landlordOwnedProperties.find((p) => p.id === selectedListingId) || landlordOwnedProperties[0];
    if (!targetProp || !onCreateEscrow) {
      setFormError('No owned property listing selected.');
      return;
    }
    const cleanWallet = tenantWallet.trim();
    if (!ethers.isAddress(cleanWallet) || cleanWallet === ethers.ZeroAddress) {
      setFormError('Please enter a valid non-zero Ethereum wallet address for the tenant.');
      return;
    }
    if (!tenancyStartDate || !tenancyEndDate || tenancyEndDate <= tenancyStartDate) {
      setFormError('Tenancy end date must be after the tenancy start date.');
      return;
    }
    if (deductionConditions.trim().length < 10) {
      setFormError('Please specify clear allowable deduction conditions (at least 10 characters).');
      return;
    }
    setCreating(true);
    try {
      await onCreateEscrow({
        property: targetProp,
        tenantName: tenantName.trim(),
        tenantEmail: tenantEmail.trim(),
        tenantWallet: cleanWallet,
        tenancyStartDate,
        tenancyEndDate,
        deductionConditions: deductionConditions.trim()
      });
      setShowCreateModal(false);
    } catch (err: any) {
      setFormError(err?.shortMessage || err?.message || 'Failed to initialize escrow agreement.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Refined Header */}
      <div className="bg-white rounded-3xl border border-[#E4E9E4] p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#123B32] flex items-center justify-center text-[#D9A441] shadow-sm border border-[#218C68]/30">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#218C68] uppercase tracking-wider font-mono">
                {currentRole === 'admin'
                  ? 'Administrator Dispute Arbitration & Oversight'
                  : currentRole === 'landlord'
                  ? 'Landlord Deposit Escrow Management'
                  : 'Tenant Rental Deposit Escrow'}
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#D9A441]"></span>
              <span className="text-xs font-mono text-[#78817C]">Ethereum Sepolia</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#123B32] tracking-tight">
              Security Deposit Escrow Console
            </h1>
          </div>
        </div>

        {currentRole === 'landlord' && onCreateEscrow && (
          <button
            type="button"
            onClick={() => {
              setSelectedListingId(landlordOwnedProperties[0]?.id || '');
              setFormError(null);
              setShowCreateModal(true);
            }}
            className="px-4 py-2.5 bg-[#123B32] hover:bg-[#0D2B24] text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-sm transition-all border border-[#218C68]/30"
          >
            <Plus className="w-4 h-4 text-[#D9A441]" />
            <span>Create Deposit Escrow</span>
          </button>
        )}
      </div>

      {/* Escrow State Machine Visual Lifecycle Banner */}
      <div className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="text-[11px] uppercase font-bold text-[#78817C] tracking-wider font-mono">
            Genuine Rental Security Deposit Lifecycle (RentalDepositEscrow.sol)
          </span>
          <span className="text-xs font-mono text-[#218C68] font-bold">
            Locked Across Lease · Released Only at End-of-Tenancy Settlement
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 text-xs font-mono">
          <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-1">
            <div className="text-[10px] text-amber-700 font-bold">01 · AWAITING_FUNDING</div>
            <div className="font-bold text-amber-900">Terms Created</div>
            <div className="text-[10px] text-amber-700">Tenant deposits exact ETH</div>
          </div>

          <div className="p-3 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-1">
            <div className="text-[10px] text-[#78817C] font-bold">02 · FUNDED</div>
            <div className="font-bold text-[#202824]">Move-In Consensus</div>
            <div className="text-[10px] text-[#78817C]">Both parties confirm move-in</div>
          </div>

          <div className="p-3 rounded-2xl bg-emerald-50/70 border border-[#218C68]/30 space-y-1">
            <div className="text-[10px] text-[#218C68] font-bold">03 · ACTIVE_TENANCY</div>
            <div className="font-bold text-[#123B32]">Locked for Lease</div>
            <div className="text-[10px] text-[#78817C]">Zero move-in payout</div>
          </div>

          <div className="p-3 rounded-2xl bg-emerald-50/90 border border-[#218C68]/40 space-y-1">
            <div className="text-[10px] text-[#218C68] font-bold">04 · SETTLEMENT</div>
            <div className="font-bold text-[#123B32]">Move-Out Split</div>
            <div className="text-[10px] text-[#78817C]">Mutual sign-off or Dispute</div>
          </div>

          <div className="p-3 rounded-2xl bg-[#123B32] text-white space-y-1 col-span-2 sm:col-span-1">
            <div className="text-[10px] text-[#D9A441] font-bold">05 · WITHDRAWAL</div>
            <div className="font-bold text-white">Pull Payments</div>
            <div className="text-[10px] text-emerald-200">Settled / Admin Resolved</div>
          </div>
        </div>
      </div>

      {/* KPI Overview Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2">
          <div className="flex items-center justify-between text-[#78817C]">
            <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Protected Deposit Funds</span>
            <Lock className="w-4 h-4 text-[#218C68]" />
          </div>
          <div className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
            ${totalLockedDepositUsd.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
            <span className="text-[#218C68] font-bold">Locked in Escrow</span>
            <span>Across funded & active leases</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2">
          <div className="flex items-center justify-between text-[#78817C]">
            <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Active Leases & Settlements</span>
            <Scale className="w-4 h-4 text-[#D9A441]" />
          </div>
          <div className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
            {activeTenancyOrSettlementCount}
          </div>
          <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
            <span className="text-[#D9A441] font-bold">Protected</span>
            <span>Active tenancy, settlement, or dispute</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2">
          <div className="flex items-center justify-between text-[#78817C]">
            <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Finalized Settlements</span>
            <CheckCircle2 className="w-4 h-4 text-[#123B32]" />
          </div>
          <div className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
            {settledCount}
          </div>
          <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
            <span className="text-[#218C68] font-bold">Pull-Payment Ready</span>
            <span>Settled or Admin Arbitrated</span>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {[
          { id: 'all', label: 'All Agreements' },
          { id: 'AWAITING_FUNDING', label: 'Awaiting Funding' },
          { id: 'FUNDED', label: 'Funded (Move-In)' },
          { id: 'ACTIVE_TENANCY', label: 'Active Tenancy' },
          { id: 'SETTLEMENT_PENDING', label: 'Settlement Pending' },
          { id: 'DISPUTED', label: 'Disputed' },
          { id: 'SETTLED', label: 'Settled' },
          { id: 'RESOLVED', label: 'Arbitrated' }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterState(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
              filterState === tab.id
                ? 'bg-[#123B32] text-white border-[#123B32] shadow-xs'
                : 'bg-white text-[#202824] border-[#E4E9E4] hover:bg-[#F8F7F2]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Escrow Agreements Grid */}
      {filteredEscrows.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-dashed border-[#E4E9E4] space-y-2">
          <p className="text-sm font-bold text-[#202824]">No escrow agreements match this filter.</p>
          <p className="text-xs text-[#78817C]">Switch filter tabs or wait for an approved rental application escrow.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredEscrows.map((escrow) => (
            <EscrowCard
              key={escrow.id}
              escrow={escrow}
              currentRole={currentRole}
              wallet={wallet}
              onEscrowAction={onEscrowAction}
            />
          ))}
        </div>
      )}

      {/* Landlord Create Escrow Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-[#123B32]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-[#E4E9E4] overflow-hidden max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-[#E4E9E4] flex items-center justify-between bg-[#F8F7F2]/80">
              <h3 className="font-bold text-[#123B32] text-sm">Initialize Security Deposit Escrow Terms</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-[#78817C] hover:text-[#202824] rounded-xl"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 font-semibold">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-[10px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
                  Property Listing (Your Portfolio)
                </label>
                {landlordOwnedProperties.length === 0 ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px]">
                    No properties are currently owned by your active wallet address. Create a property listing first.
                  </div>
                ) : (
                  <select
                    value={selectedListingId}
                    onChange={(e) => setSelectedListingId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824]"
                  >
                    {landlordOwnedProperties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id} · {p.title} (${p.deposit_amount} deposit)
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
                    Tenant Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={tenantName}
                    onChange={(e) => setTenantName(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
                    Tenant Email
                  </label>
                  <input
                    type="email"
                    required
                    value={tenantEmail}
                    onChange={(e) => setTenantEmail(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
                  Tenant Ethereum Wallet Address
                </label>
                <input
                  type="text"
                  required
                  value={tenantWallet}
                  onChange={(e) => setTenantWallet(e.target.value)}
                  placeholder="0x..."
                  className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs font-mono text-[#202824]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
                    Tenancy Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={tenancyStartDate}
                    onChange={(e) => setTenancyStartDate(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
                    Tenancy End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={tenancyEndDate}
                    onChange={(e) => setTenancyEndDate(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
                  Allowable Deduction Conditions (Hashed On-Chain)
                </label>
                <textarea
                  rows={2}
                  required
                  value={deductionConditions}
                  onChange={(e) => setDeductionConditions(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border border-[#E4E9E4] rounded-xl text-[#78817C] font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 bg-[#123B32] hover:bg-[#0D2B24] text-white font-bold rounded-xl"
                >
                  {creating ? 'Creating...' : 'Create Escrow Agreement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
