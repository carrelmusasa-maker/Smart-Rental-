import React, { useState } from 'react';
import {
  Heart,
  FileText,
  Lock,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  LayoutDashboard,
  ChevronRight,
  XCircle,
  ExternalLink
} from 'lucide-react';
import { PropertyListing, EscrowAgreement, RentalApplication } from '../types/property';
import { PropertyCard } from '../components/PropertyCard';
import { EscrowAction, EscrowCard } from '../components/EscrowCard';
import { WalletState } from '../services/blockchain';
import { AuthSession } from './LoginView';

interface TenantDashboardViewProps {
  session: AuthSession;
  savedProperties: PropertyListing[];
  applications: RentalApplication[];
  escrows: EscrowAgreement[];
  wallet: WalletState;
  onSelectProperty: (id: string) => void;
  onNavigateToSearch: () => void;
  onEscrowAction: (action: EscrowAction) => Promise<void>;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
}

type TenantTab = 'overview' | 'escrows' | 'saved' | 'applications';

export const TenantDashboardView: React.FC<TenantDashboardViewProps> = ({
  session,
  savedProperties,
  applications,
  escrows,
  wallet,
  onSelectProperty,
  onNavigateToSearch,
  onEscrowAction,
  onToggleFavorite
}) => {
  const [activeTab, setActiveTab] = useState<TenantTab>('overview');

  const lockedStates = new Set(['FUNDED', 'ACTIVE_TENANCY', 'SETTLEMENT_PENDING', 'DISPUTED']);
  const fundedEscrows = escrows.filter((e) => lockedStates.has(e.state));
  const totalLockedDepositUsd = fundedEscrows.reduce((sum, e) => sum + e.deposit_amount_usd, 0);

  const getAppStatusBadge = (status: RentalApplication['status']) => {
    switch (status) {
      case 'approved':
        return (
          <span className="px-3 py-1 bg-emerald-50 text-[#123B32] text-xs font-bold rounded-xl border border-[#218C68]/30 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#218C68]" />
            <span>Approved — Awaiting Landlord Escrow Terms</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="px-3 py-1 bg-rose-50 text-rose-800 text-xs font-bold rounded-xl border border-rose-200 flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5 text-rose-600" />
            <span>Declined by Landlord</span>
          </span>
        );
      case 'escrow_initiated':
        return (
          <span className="px-3 py-1 bg-[#123B32] text-white text-xs font-bold rounded-xl flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#D9A441]" />
            <span>Escrow Agreement Ready</span>
          </span>
        );
      default:
        return (
          <span className="px-3 py-1 bg-amber-50 text-amber-800 text-xs font-bold rounded-xl border border-amber-200 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            <span>Pending Landlord Review</span>
          </span>
        );
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Banner & Welcome Bar */}
      <div className="bg-white rounded-3xl border border-[#E4E9E4] p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#123B32] flex items-center justify-center text-[#D9A441] shadow-sm border border-[#218C68]/30 font-bold text-lg font-mono">
            {session.initials}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#218C68] uppercase tracking-wider font-mono">
                Verified Tenant Account
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#D9A441]"></span>
              <span className="text-xs font-mono text-[#78817C]">
                {wallet.address ? `${wallet.address.substring(0, 6)}...${wallet.address.substring(wallet.address.length - 4)}` : 'Wallet Disconnected'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#123B32] tracking-tight">
              Welcome back, {session.name.split(' ')[0]}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onNavigateToSearch}
            className="px-4 py-2.5 bg-[#123B32] hover:bg-[#0D2B24] text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-sm transition-all border border-[#218C68]/30 active:scale-98"
          >
            <span>Explore Verified Rentals</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#D9A441]" />
          </button>
        </div>
      </div>

      {/* Main Workspace with Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 bg-white rounded-3xl border border-[#E4E9E4] p-4 shadow-xs space-y-6">
          <div>
            <span className="text-[10px] uppercase font-bold text-[#78817C] px-3 tracking-wider font-mono">
              Tenant Portal
            </span>
            <nav className="mt-2 space-y-1">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'overview'
                    ? 'bg-[#123B32] text-white shadow-xs'
                    : 'text-[#202824] hover:bg-[#F8F7F2]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <LayoutDashboard className={`w-4 h-4 ${activeTab === 'overview' ? 'text-[#D9A441]' : 'text-[#78817C]'}`} />
                  <span>Overview</span>
                </div>
                <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'overview' ? 'text-white' : 'text-[#78817C]'}`} />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('escrows')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'escrows'
                    ? 'bg-[#123B32] text-white shadow-xs'
                    : 'text-[#202824] hover:bg-[#F8F7F2]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Lock className={`w-4 h-4 ${activeTab === 'escrows' ? 'text-[#D9A441]' : 'text-[#78817C]'}`} />
                  <span>Deposit Escrows</span>
                </div>
                <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md ${
                  activeTab === 'escrows' ? 'bg-[#218C68] text-white' : 'bg-[#F8F7F2] text-[#123B32]'
                }`}>
                  {escrows.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('saved')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'saved'
                    ? 'bg-[#123B32] text-white shadow-xs'
                    : 'text-[#202824] hover:bg-[#F8F7F2]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Heart className={`w-4 h-4 ${activeTab === 'saved' ? 'text-[#D9A441]' : 'text-[#78817C]'}`} />
                  <span>Saved Shortlist</span>
                </div>
                <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md ${
                  activeTab === 'saved' ? 'bg-[#218C68] text-white' : 'bg-[#F8F7F2] text-[#123B32]'
                }`}>
                  {savedProperties.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('applications')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'applications'
                    ? 'bg-[#123B32] text-white shadow-xs'
                    : 'text-[#202824] hover:bg-[#F8F7F2]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <FileText className={`w-4 h-4 ${activeTab === 'applications' ? 'text-[#D9A441]' : 'text-[#78817C]'}`} />
                  <span>My Enquiries</span>
                </div>
                <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md ${
                  activeTab === 'applications' ? 'bg-[#218C68] text-white' : 'bg-[#F8F7F2] text-[#123B32]'
                }`}>
                  {applications.length}
                </span>
              </button>
            </nav>
          </div>

          {/* Tenant Escrow Protection Guarantee */}
          <div className="p-4 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-2 text-xs">
            <div className="flex items-center gap-2 text-[#123B32] font-bold">
              <ShieldCheck className="w-4 h-4 text-[#218C68]" />
              <span>100% Lease-Long Protection</span>
            </div>
            <p className="text-[11px] text-[#78817C] leading-relaxed">
              Your security deposit remains locked in the smart contract throughout your entire tenancy and cannot be drawn by the landlord at move-in. Distributions occur solely via mutual move-out settlement or administrator arbitration.
            </p>
          </div>
        </aside>

        {/* Main Content Workspace */}
        <div className="lg:col-span-9 space-y-8">
          {/* Key Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2">
              <div className="flex items-center justify-between text-[#78817C]">
                <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Protected Deposit</span>
                <Lock className="w-4 h-4 text-[#218C68]" />
              </div>
              <div className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
                ${totalLockedDepositUsd.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
                <span className="text-[#218C68] font-bold">Sepolia Escrow</span>
                <span>Locked across active lease</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2">
              <div className="flex items-center justify-between text-[#78817C]">
                <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Saved Shortlist</span>
                <Heart className="w-4 h-4 text-[#D9A441]" />
              </div>
              <div className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
                {savedProperties.length}
              </div>
              <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
                <span className="text-[#218C68] font-bold">Ready</span>
                <span>For viewing or application</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2">
              <div className="flex items-center justify-between text-[#78817C]">
                <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Active Enquiries</span>
                <FileText className="w-4 h-4 text-[#123B32]" />
              </div>
              <div className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
                {applications.length}
              </div>
              <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
                <span className="text-[#218C68] font-bold">Tracked</span>
                <span>Application status updates</span>
              </div>
            </div>
          </div>

          {/* Section: Active Escrows */}
          {(activeTab === 'overview' || activeTab === 'escrows') && (
            <section className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-[#E4E9E4] pb-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
                    My Security Deposit Escrows
                  </h2>
                  <p className="text-xs text-[#78817C] mt-0.5">
                    Pay your initial deposit, confirm move-in handover, review move-out settlement proposals, or withdraw your finalized refund.
                  </p>
                </div>
              </div>

              {escrows.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#78817C] bg-[#F8F7F2] rounded-2xl border border-dashed border-[#E4E9E4] p-6">
                  No escrow agreements currently linked to your tenant profile.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {escrows.map((escrow) => (
                    <EscrowCard
                      key={escrow.id}
                      escrow={escrow}
                      currentRole="tenant"
                      wallet={wallet}
                      onEscrowAction={onEscrowAction}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Section: Saved Properties */}
          {(activeTab === 'overview' || activeTab === 'saved') && (
            <section className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-[#E4E9E4] pb-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
                    Shortlisted Properties
                  </h2>
                  <p className="text-xs text-[#78817C] mt-0.5">
                    Properties you have saved for inspection, location comparison, or application.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onNavigateToSearch}
                  className="text-xs font-bold text-[#218C68] hover:text-[#123B32] flex items-center gap-1"
                >
                  <span>Search More</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {savedProperties.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#78817C] bg-[#F8F7F2] rounded-2xl border border-dashed border-[#E4E9E4] p-6 space-y-3">
                  <p>You have not bookmarked any properties yet. Browse rentals to save items to your shortlist.</p>
                  <button
                    type="button"
                    onClick={onNavigateToSearch}
                    className="px-4 py-2 bg-[#123B32] text-white font-bold rounded-xl text-xs hover:bg-[#0D2B24]"
                  >
                    Browse Properties
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {savedProperties.map((prop) => (
                    <PropertyCard
                      key={prop.id}
                      property={prop}
                      isFavorited={true}
                      onSelect={onSelectProperty}
                      onToggleFavorite={onToggleFavorite}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Section: Applications Submitted */}
          {(activeTab === 'overview' || activeTab === 'applications') && (
            <section className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-5">
              <div className="border-b border-[#E4E9E4] pb-4">
                <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
                  Submitted Rental Applications
                </h2>
                <p className="text-xs text-[#78817C] mt-0.5">
                  Track your tenancy applications. Once a landlord initializes the escrow agreement, fund it under Deposit Escrows.
                </p>
              </div>

              {applications.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#78817C] bg-[#F8F7F2] rounded-2xl border border-dashed border-[#E4E9E4]">
                  You have not submitted any rental applications yet.
                </div>
              ) : (
                <div className="divide-y divide-[#E4E9E4]">
                  {applications.map((app) => (
                    <div key={app.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onSelectProperty(app.listing_id)}
                            className="font-bold text-[#123B32] hover:text-[#218C68] text-sm flex items-center gap-1"
                          >
                            <span>{app.listing_title || app.listing_id}</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                          <span className="text-[#E4E9E4]">·</span>
                          <span className="text-xs text-[#78817C] font-mono">{app.created_at?.substring(0, 10)}</span>
                        </div>
                        <p className="text-xs text-[#78817C]">
                          Move-in Date: <strong className="text-[#202824]">{app.proposed_move_in}</strong> · Occupants: <strong className="text-[#202824]">{app.occupants}</strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 self-end sm:self-auto flex-wrap">
                        {getAppStatusBadge(app.status)}

                        {app.status === 'escrow_initiated' && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('escrows')}
                            className="px-3.5 py-1.5 bg-[#123B32] hover:bg-[#0D2B24] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition-colors"
                          >
                            <Lock className="w-3.5 h-3.5 text-[#D9A441]" />
                            <span>View Escrow</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
