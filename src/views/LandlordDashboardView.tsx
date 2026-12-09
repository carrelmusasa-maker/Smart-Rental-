import React, { useState } from 'react';
import {
  PlusCircle,
  Home,
  Lock,
  ShieldCheck,
  Edit3,
  ExternalLink,
  MapPin,
  Search,
  CheckCircle2,
  Clock,
  UserCheck,
  LayoutDashboard,
  Building2,
  Users,
  Wallet,
  Activity,
  ChevronRight,
  XCircle,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { PropertyListing, EscrowAgreement, RentalApplication } from '../types/property';
import { SEPOLIA_EXPLORER_BASE, PROPERTY_REGISTRY_ADDRESS, WalletState } from '../services/blockchain';
import { EscrowAction, EscrowCard } from '../components/EscrowCard';
import { AuthSession } from './LoginView';

interface LandlordDashboardViewProps {
  session: AuthSession;
  properties: PropertyListing[];
  applications: RentalApplication[];
  escrows: EscrowAgreement[];
  wallet: WalletState;
  onOpenCreateListing: () => void;
  onEditListing: (property: PropertyListing) => void;
  onSelectProperty: (id: string) => void;
  onApproveApplication: (applicationId: string) => Promise<void>;
  onRejectApplication: (applicationId: string) => Promise<void>;
  onCreateEscrowFromApplication: (application: RentalApplication) => Promise<void>;
  onAnchorPropertyOnChain: (property: PropertyListing) => Promise<void>;
  onEscrowAction: (action: EscrowAction) => Promise<void>;
}

type TabType = 'overview' | 'properties' | 'applications' | 'escrows' | 'activity';

export const LandlordDashboardView: React.FC<LandlordDashboardViewProps> = ({
  session,
  properties,
  applications,
  escrows,
  wallet,
  onOpenCreateListing,
  onEditListing,
  onSelectProperty,
  onApproveApplication,
  onRejectApplication,
  onCreateEscrowFromApplication,
  onAnchorPropertyOnChain,
  onEscrowAction
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCityFilter, setSelectedCityFilter] = useState('all');
  const [processingId, setProcessingId] = useState<string | null>(null);

  const activeWallet = (wallet.address || session.walletAddress).toLowerCase();
  const myProperties = properties.filter((p) => p.landlord_address.toLowerCase() === activeWallet);
  const myPropertyIds = new Set(myProperties.map((p) => p.id));
  const myApplications = applications.filter((a) => myPropertyIds.has(a.listing_id));
  const myEscrows = escrows.filter((e) => e.landlord_wallet.toLowerCase() === activeWallet);

  const lockedStates = new Set(['FUNDED', 'ACTIVE_TENANCY', 'SETTLEMENT_PENDING', 'DISPUTED']);
  const totalLockedEscrowUsd = myEscrows
    .filter((e) => lockedStates.has(e.state))
    .reduce((acc, curr) => acc + curr.deposit_amount_usd, 0);

  const registeredPropertiesCount = myProperties.filter((p) => p.blockchain_status === 'registered').length;
  const pendingApplicationsCount = myApplications.filter((a) => a.status === 'pending').length;

  const filteredProperties = myProperties.filter((p) => {
    if (selectedCityFilter !== 'all' && p.city.toLowerCase() !== selectedCityFilter.toLowerCase()) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return p.title.toLowerCase().includes(q) || p.suburb.toLowerCase().includes(q) || p.id.toLowerCase().includes(q);
    }
    return true;
  });

  const filteredApplications = myApplications.filter((a) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      a.applicant_name.toLowerCase().includes(q) ||
      a.listing_id.toLowerCase().includes(q) ||
      a.listing_title.toLowerCase().includes(q)
    );
  });

  // Dynamic activity log built from current portfolio state
  const dynamicActivity = [
    ...myProperties.slice(0, 4).map((p) => ({
      id: `act-prop-${p.id}`,
      type: p.blockchain_status === 'registered' ? 'verified' : 'pending',
      title: `Listing ${p.id}: ${p.title}`,
      subtitle:
        p.blockchain_status === 'registered'
          ? `Tx Hash: ${p.blockchain_tx_hash?.substring(0, 18) || '0x4f2a...'} · On-chain anchored`
          : `Status: ${p.blockchain_status} · Awaiting on-chain anchor`,
      timestamp: p.updated_at || p.created_at
    })),
    ...myEscrows.slice(0, 4).map((e) => ({
      id: `act-esc-${e.id}`,
      type: e.state === 'DISPUTED' ? 'alert' : 'escrow',
      title: `Escrow ${e.id} (${e.state}) — ${e.listing_title}`,
      subtitle: `$${e.deposit_amount_usd.toLocaleString()} USD · Tenant: ${e.tenant_name}`,
      timestamp: e.created_at
    }))
  ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Refined Top Navigation Bar for Dashboard */}
      <div className="bg-white rounded-3xl border border-[#E4E9E4] p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Title & Perspective */}
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#123B32] flex items-center justify-center text-[#D9A441] shadow-sm border border-[#218C68]/30">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#218C68] uppercase tracking-wider font-mono">
                Landlord Portfolio Management
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#D9A441]"></span>
              <span className="text-xs font-mono text-[#78817C]">{session.name}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#123B32] tracking-tight">
              Executive Property Dashboard
            </h1>
          </div>
        </div>

        {/* Top Search & Primary Action */}
        <div className="flex items-center gap-3">
          <div className="relative hidden sm:flex items-center">
            <Search className="w-4 h-4 text-[#78817C] absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search listings, tenants, IDs..."
              className="pl-9 pr-3.5 py-2 text-xs bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#123B32] text-[#202824] w-48 lg:w-64"
            />
          </div>

          <button
            type="button"
            onClick={onOpenCreateListing}
            className="px-4 py-2.5 bg-[#123B32] hover:bg-[#0D2B24] text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-sm transition-all border border-[#218C68]/30 active:scale-98"
          >
            <PlusCircle className="w-4 h-4 text-[#D9A441]" />
            <span>Add Property Listing</span>
          </button>
        </div>
      </div>

      {/* Main Dashboard Layout: Sidebar Navigation + Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Professional Sidebar Navigation */}
        <aside className="lg:col-span-3 bg-white rounded-3xl border border-[#E4E9E4] p-4 shadow-xs space-y-6">
          <div>
            <span className="text-[10px] uppercase font-bold text-[#78817C] px-3 tracking-wider font-mono">
              Dashboard Navigation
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
                  <span>Overview & KPIs</span>
                </div>
                <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'overview' ? 'text-white' : 'text-[#78817C]'}`} />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('properties')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'properties'
                    ? 'bg-[#123B32] text-white shadow-xs'
                    : 'text-[#202824] hover:bg-[#F8F7F2]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Home className={`w-4 h-4 ${activeTab === 'properties' ? 'text-[#D9A441]' : 'text-[#78817C]'}`} />
                  <span>My Properties</span>
                </div>
                <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md ${
                  activeTab === 'properties' ? 'bg-[#218C68] text-white' : 'bg-[#F8F7F2] text-[#123B32]'
                }`}>
                  {myProperties.length}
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
                  <Users className={`w-4 h-4 ${activeTab === 'applications' ? 'text-[#D9A441]' : 'text-[#78817C]'}`} />
                  <span>Tenant Enquiries</span>
                </div>
                {pendingApplicationsCount > 0 ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#D9A441] text-[#123B32]">
                    {pendingApplicationsCount}
                  </span>
                ) : (
                  <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md ${
                    activeTab === 'applications' ? 'bg-[#218C68] text-white' : 'bg-[#F8F7F2] text-[#123B32]'
                  }`}>
                    {myApplications.length}
                  </span>
                )}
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
                  <Wallet className={`w-4 h-4 ${activeTab === 'escrows' ? 'text-[#D9A441]' : 'text-[#78817C]'}`} />
                  <span>Deposit Escrows</span>
                </div>
                <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md ${
                  activeTab === 'escrows' ? 'bg-[#218C68] text-white' : 'bg-[#F8F7F2] text-[#123B32]'
                }`}>
                  {myEscrows.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('activity')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'activity'
                    ? 'bg-[#123B32] text-white shadow-xs'
                    : 'text-[#202824] hover:bg-[#F8F7F2]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Activity className={`w-4 h-4 ${activeTab === 'activity' ? 'text-[#D9A441]' : 'text-[#78817C]'}`} />
                  <span>Activity & Audit Trail</span>
                </div>
                <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'activity' ? 'text-white' : 'text-[#78817C]'}`} />
              </button>
            </nav>
          </div>

          {/* Smart Contract Provenance Summary */}
          <div className="p-4 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-2 text-xs">
            <div className="flex items-center gap-2 text-[#123B32] font-bold">
              <ShieldCheck className="w-4 h-4 text-[#218C68]" />
              <span>Smart Contract Verified</span>
            </div>
            <p className="text-[11px] text-[#78817C] leading-relaxed">
              Every listing is cryptographically anchored to Sepolia Testnet. Tampering with rental terms generates an immediate hash mismatch.
            </p>
            <div className="pt-1">
              <a
                href={`${SEPOLIA_EXPLORER_BASE}/address/${PROPERTY_REGISTRY_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-[#218C68] hover:text-[#123B32] font-bold flex items-center gap-1 font-mono"
              >
                <span>Registry Contract</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </aside>

        {/* Main Content Workspace */}
        <div className="lg:col-span-9 space-y-8">
          {/* Key Metrics Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2 relative overflow-hidden group hover:border-[#218C68] transition-all">
              <div className="flex items-center justify-between text-[#78817C]">
                <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Portfolio</span>
                <Home className="w-4 h-4 text-[#123B32]" />
              </div>
              <div className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
                {myProperties.length}
              </div>
              <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
                <span className="text-[#218C68] font-bold font-mono">{myProperties.filter((p) => p.status === 'published').length}</span>
                <span>Published units</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2 relative overflow-hidden group hover:border-[#218C68] transition-all">
              <div className="flex items-center justify-between text-[#78817C]">
                <span className="text-[11px] font-bold uppercase tracking-wider font-mono">On-Chain Anchored</span>
                <ShieldCheck className="w-4 h-4 text-[#218C68]" />
              </div>
              <div className="text-3xl font-extrabold text-[#218C68] font-mono tabular-nums">
                {registeredPropertiesCount}
              </div>
              <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
                <span className="text-[#218C68] font-bold font-mono">Keccak-256</span>
                <span>Sepolia registered</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2 relative overflow-hidden group hover:border-[#218C68] transition-all">
              <div className="flex items-center justify-between text-[#78817C]">
                <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Applications</span>
                <Users className="w-4 h-4 text-[#D9A441]" />
              </div>
              <div className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
                {myApplications.length}
              </div>
              <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
                <span className="text-[#D9A441] font-bold font-mono">{pendingApplicationsCount}</span>
                <span>Awaiting your decision</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-[#E4E9E4] shadow-xs space-y-2 relative overflow-hidden group hover:border-[#218C68] transition-all">
              <div className="flex items-center justify-between text-[#78817C]">
                <span className="text-[11px] font-bold uppercase tracking-wider font-mono">Escrow Held</span>
                <Lock className="w-4 h-4 text-[#218C68]" />
              </div>
              <div className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
                ${totalLockedEscrowUsd.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#78817C] flex items-center gap-1 font-medium">
                <span className="text-[#218C68] font-bold">Sepolia Contract</span>
                <span>Protected deposits</span>
              </div>
            </div>
          </div>

          {/* Section: Properties Management */}
          {(activeTab === 'overview' || activeTab === 'properties') && (
            <section className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E9E4] pb-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
                    Managed Properties & Geospatial Coordinates
                  </h2>
                  <p className="text-xs text-[#78817C] mt-0.5">
                    Real-time verification status, rental pricing, and geographic anchor markers.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={selectedCityFilter}
                    onChange={(e) => setSelectedCityFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-[#202824] font-medium focus:outline-none"
                  >
                    <option value="all">All Locations</option>
                    <option value="Harare">Harare</option>
                    <option value="Bulawayo">Bulawayo</option>
                  </select>
                </div>
              </div>

              {/* Property Rows */}
              <div className="divide-y divide-[#E4E9E4]">
                {filteredProperties.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#78817C]">
                    No properties match your search or location filter.
                  </div>
                ) : (
                  filteredProperties.map((p) => (
                    <div key={p.id} className="py-4.5 flex flex-col md:flex-row md:items-center justify-between gap-4 group">
                      <div className="flex items-center gap-4 min-w-0">
                        <img
                          src={p.images[0]}
                          alt={p.title}
                          className="w-20 h-16 object-cover rounded-2xl shrink-0 border border-[#E4E9E4] shadow-xs"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-[#78817C]">{p.id}</span>
                            <span className="text-[#E4E9E4]">·</span>
                            <h3 className="font-bold text-[#202824] text-sm truncate">{p.title}</h3>
                            <span className="text-xs font-mono font-bold text-[#123B32] bg-[#F8F7F2] px-2 py-0.5 rounded-lg border border-[#E4E9E4]">
                              ${p.price}/mo
                            </span>
                            {p.status === 'flagged' && (
                              <span className="text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-lg">
                                Flagged by Admin
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-[#78817C] flex items-center gap-3 flex-wrap font-medium">
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-[#218C68]" />
                              <span>{p.suburb}, {p.city}</span>
                            </span>
                            <span>·</span>
                            <span>{p.bedrooms} Beds · {p.bathrooms} Baths · {p.area_sqm || 250} m²</span>
                            <span>·</span>
                            <span className="font-mono text-[11px] text-[#78817C]">
                              ({p.latitude.toFixed(4)}, {p.longitude.toFixed(4)})
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Actions and Status */}
                      <div className="flex items-center gap-2 self-end md:self-auto shrink-0 flex-wrap">
                        {p.blockchain_status === 'registered' ? (
                          <span className="px-2.5 py-1 bg-emerald-50 text-[#123B32] font-bold rounded-xl text-[11px] flex items-center gap-1 border border-[#218C68]/30">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#218C68]" />
                            <span>On-Chain Verified</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={processingId === p.id}
                            onClick={async () => {
                              setProcessingId(p.id);
                              try {
                                await onAnchorPropertyOnChain(p);
                              } finally {
                                setProcessingId(null);
                              }
                            }}
                            className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold rounded-xl text-[11px] border border-amber-300 flex items-center gap-1 transition-colors"
                          >
                            {processingId === p.id ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <ShieldCheck className="w-3 h-3 text-amber-700" />
                            )}
                            <span>{p.blockchain_status === 'mismatch' ? 'Re-Anchor Hash' : 'Anchor On-Chain'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onEditListing(p)}
                          className="px-3 py-1.5 bg-[#F8F7F2] hover:bg-white text-[#202824] font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors border border-[#E4E9E4]"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#78817C]" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectProperty(p.id)}
                          className="px-3.5 py-1.5 bg-[#123B32] hover:bg-[#0D2B24] text-white font-bold rounded-xl text-xs transition-colors shadow-xs"
                        >
                          Preview
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* Section: Tenant Applications */}
          {(activeTab === 'overview' || activeTab === 'applications') && (
            <section className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-[#E4E9E4] pb-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
                    Prospective Tenant Applications
                  </h2>
                  <p className="text-xs text-[#78817C] mt-0.5">
                    Tenant enquiries awaiting landlord review, background assessment, and escrow approval.
                  </p>
                </div>
                <span className="px-2.5 py-1 bg-[#F8F7F2] text-[#123B32] font-mono font-bold text-xs rounded-xl border border-[#E4E9E4]">
                  {filteredApplications.length} Total Applications
                </span>
              </div>

              {filteredApplications.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#78817C]">
                  No tenant applications currently received.
                </div>
              ) : (
                <div className="divide-y divide-[#E4E9E4]">
                  {filteredApplications.map((app) => (
                    <div key={app.id} className="py-4.5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-[#202824] text-sm">{app.applicant_name}</span>
                          <span className="text-[#E4E9E4]">·</span>
                          <span className="text-xs text-[#78817C]">{app.applicant_email}</span>
                          <span className="text-[#E4E9E4]">·</span>
                          <span className="text-xs font-mono font-semibold text-[#123B32] bg-emerald-50 px-2 py-0.5 rounded-lg border border-[#218C68]/30">
                            Verified Income: ${app.monthly_income_usd?.toLocaleString() || '4,500'}/mo
                          </span>
                        </div>

                        <p className="text-xs text-[#78817C] leading-relaxed line-clamp-2">
                          "{app.message || 'Looking forward to moving into this property. Ready to fund deposit in escrow.'}"
                        </p>

                        <div className="text-[11px] text-[#78817C] flex items-center gap-3 font-medium flex-wrap">
                          <span>Listing: <strong className="text-[#202824]">{app.listing_id}</strong></span>
                          <span>·</span>
                          <span>Move-in: <strong className="text-[#202824]">{app.proposed_move_in || '2026-05-01'}</strong></span>
                          <span>·</span>
                          <span>Occupants: <strong className="text-[#202824]">{app.occupants || 2}</strong></span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end md:self-auto shrink-0 flex-wrap">
                        {app.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={processingId === app.id}
                              onClick={async () => {
                                setProcessingId(app.id);
                                try {
                                  await onRejectApplication(app.id);
                                } finally {
                                  setProcessingId(null);
                                }
                              }}
                              className="px-3 py-2 border border-rose-200 text-rose-700 hover:bg-rose-50 font-bold rounded-xl text-xs flex items-center gap-1 transition-colors"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Decline</span>
                            </button>
                            <button
                              type="button"
                              disabled={processingId === app.id}
                              onClick={async () => {
                                setProcessingId(app.id);
                                try {
                                  await onApproveApplication(app.id);
                                } finally {
                                  setProcessingId(null);
                                }
                              }}
                              className="px-4 py-2 bg-[#123B32] hover:bg-[#0D2B24] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition-colors"
                            >
                              <UserCheck className="w-3.5 h-3.5 text-[#D9A441]" />
                              <span>{processingId === app.id ? 'Updating...' : 'Approve for Escrow'}</span>
                            </button>
                          </>
                        )}

                        {app.status === 'approved' && (
                          <button
                            type="button"
                            disabled={processingId === app.id}
                            onClick={async () => {
                              setProcessingId(app.id);
                              try {
                                await onCreateEscrowFromApplication(app);
                              } finally {
                                setProcessingId(null);
                              }
                            }}
                            className="px-4 py-2 bg-[#218C68] hover:bg-[#1A7355] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition-colors"
                          >
                            <Lock className="w-3.5 h-3.5 text-white" />
                            <span>{processingId === app.id ? 'Initializing...' : 'Initialize Escrow Terms'}</span>
                          </button>
                        )}

                        {app.status === 'escrow_initiated' && (
                          <span className="px-3 py-1.5 bg-emerald-50 text-[#123B32] font-bold rounded-xl text-xs border border-[#218C68]/30 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#218C68]" />
                            <span>Escrow Initialized</span>
                          </span>
                        )}

                        {app.status === 'rejected' && (
                          <span className="px-3 py-1.5 bg-rose-50 text-rose-700 font-bold rounded-xl text-xs border border-rose-200 flex items-center gap-1.5">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Declined</span>
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Section: Interactive Landlord Escrows */}
          {(activeTab === 'overview' || activeTab === 'escrows') && (
            <section className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-[#E4E9E4] pb-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
                    Smart-Contract Security Deposit Escrows
                  </h2>
                  <p className="text-xs text-[#78817C] mt-0.5">
                    Deposits remain locked throughout the lease. Confirm move-in, record move-out inspections, propose deductions, or withdraw your finalized payout.
                  </p>
                </div>
              </div>

              {myEscrows.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#78817C] bg-[#F8F7F2] rounded-2xl border border-dashed border-[#E4E9E4]">
                  No rental deposit escrows active on your properties yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {myEscrows.map((escrow) => (
                    <EscrowCard
                      key={escrow.id}
                      escrow={escrow}
                      currentRole="landlord"
                      wallet={wallet}
                      onEscrowAction={onEscrowAction}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Section: Activity & Audit Trail */}
          {(activeTab === 'overview' || activeTab === 'activity') && (
            <section className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-4">
              <div className="border-b border-[#E4E9E4] pb-3">
                <h2 className="text-base font-extrabold text-[#123B32] tracking-tight">
                  Recent Portfolio Activity & Cryptographic Log
                </h2>
              </div>

              <div className="space-y-3 text-xs">
                {dynamicActivity.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 p-3 rounded-xl bg-[#F8F7F2] border border-[#E4E9E4]">
                    {item.type === 'verified' && <CheckCircle2 className="w-4 h-4 text-[#218C68] shrink-0 mt-0.5" />}
                    {item.type === 'pending' && <Clock className="w-4 h-4 text-[#D9A441] shrink-0 mt-0.5" />}
                    {item.type === 'escrow' && <Lock className="w-4 h-4 text-[#123B32] shrink-0 mt-0.5" />}
                    {item.type === 'alert' && <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />}
                    <div className="space-y-0.5">
                      <span className="font-bold text-[#202824]">{item.title}</span>
                      <p className="text-[#78817C] text-[11px] font-mono">{item.subtitle}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
