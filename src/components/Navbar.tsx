import React, { useState, useRef, useEffect } from 'react';
import {
  ShieldCheck,
  Wallet,
  ChevronDown,
  PlusCircle,
  CheckCircle2,
  LogOut,
  Menu,
  X,
  User,
  Building2,
  Shield
} from 'lucide-react';
import { WalletState } from '../services/blockchain';
import { AuthSession } from '../views/LoginView';

export type UserRole = 'tenant' | 'landlord' | 'admin';

interface NavbarProps {
  currentRole: UserRole;
  session: AuthSession;
  onRoleChange: (role: UserRole) => void;
  onLogout: () => void;
  activeView: string;
  onNavigate: (view: string) => void;
  wallet: WalletState;
  onOpenWalletModal: () => void;
  onOpenCreateListing: () => void;
}

export const getHomeViewForRole = (role: UserRole): string => {
  if (role === 'landlord') return 'dashboard-landlord';
  if (role === 'admin') return 'dashboard-admin';
  return 'landing';
};

export const Navbar: React.FC<NavbarProps> = ({
  currentRole,
  session,
  onRoleChange,
  onLogout,
  activeView,
  onNavigate,
  wallet,
  onOpenWalletModal,
  onOpenCreateListing
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const navItems: Array<{ id: string; label: string }> =
    currentRole === 'tenant'
      ? [
          { id: 'landing', label: 'Home' },
          { id: 'search', label: 'Find Properties' },
          { id: 'escrow', label: 'My Escrows' },
          { id: 'dashboard-tenant', label: 'Tenant Portal' },
          { id: 'architecture', label: 'Architecture' }
        ]
      : currentRole === 'landlord'
      ? [
          { id: 'dashboard-landlord', label: 'Landlord Dashboard' },
          { id: 'escrow', label: 'Deposit Escrows' },
          { id: 'search', label: 'Market Preview' },
          { id: 'architecture', label: 'Architecture' }
        ]
      : [
          { id: 'dashboard-admin', label: 'Admin Console' },
          { id: 'escrow', label: 'Dispute Arbitration' },
          { id: 'search', label: 'Listings Audit' },
          { id: 'architecture', label: 'Architecture' }
        ];

  const handleNavClick = (viewId: string) => {
    onNavigate(viewId);
    setMobileNavOpen(false);
  };

  const handleSwitchRole = (role: UserRole) => {
    setMenuOpen(false);
    setMobileNavOpen(false);
    onRoleChange(role);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E4E9E4] transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand Wordmark & Crest (navigates to active role's homepage) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick(getHomeViewForRole(currentRole))}
            className="flex items-center gap-3 text-left focus:outline-none group transition-transform active:scale-98"
          >
            <div className="w-10 h-10 rounded-xl bg-[#123B32] flex items-center justify-center text-[#D9A441] shadow-md shadow-[#123B32]/10 border border-[#218C68]/30 group-hover:border-[#D9A441] transition-colors">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-baseline gap-1">
                <span className="text-xl font-extrabold tracking-tight text-[#123B32] font-sans">
                  Smart <span className="text-[#218C68]">Rental</span>
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#D9A441]"></span>
              </div>
              <span className="text-[10px] text-[#78817C] font-medium tracking-wide block uppercase font-mono">
                {currentRole === 'tenant'
                  ? 'Tenant Portal'
                  : currentRole === 'landlord'
                  ? 'Landlord Workspace'
                  : 'Administrator Console'}
              </span>
            </div>
          </button>
        </div>

        {/* Zone 2: Role-Scoped Navigation Links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#78817C]">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`transition-colors whitespace-nowrap shrink-0 hover:text-[#123B32] py-1.5 relative ${
                  isActive ? 'text-[#123B32] font-semibold' : ''
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#218C68] rounded-full"></span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Actions & Account Menu */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Landlord-Only Quick Action Button */}
          {currentRole === 'landlord' && (
            <button
              type="button"
              onClick={onOpenCreateListing}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#123B32] rounded-xl hover:bg-[#0D2B24] transition-all whitespace-nowrap shadow-sm border border-[#218C68]/30 active:scale-98"
            >
              <PlusCircle className="w-3.5 h-3.5 text-[#D9A441]" />
              <span>List Property</span>
            </button>
          )}

          {/* Account & Role Switcher Menu (Click-Toggled) */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex items-center gap-2 px-3 py-1.5 bg-[#F8F7F2] hover:bg-[#E4E9E4]/60 rounded-xl text-xs font-semibold text-[#202824] transition-colors border border-[#E4E9E4] cursor-pointer"
            >
              <div className="w-5 h-5 rounded-lg bg-[#123B32] text-[#D9A441] flex items-center justify-center text-[10px] font-bold font-mono">
                {session.initials}
              </div>
              <span className="capitalize hidden sm:inline">
                {currentRole === 'admin' ? 'Administrator' : currentRole}
              </span>
              <ChevronDown className={`w-3.5 h-3.5 text-[#78817C] transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-2xl shadow-xl border border-[#E4E9E4] py-2 z-50">
                {/* Active Account Info */}
                <div className="px-4 py-2.5 border-b border-[#E4E9E4]">
                  <div className="text-xs font-bold text-[#123B32]">{session.name}</div>
                  <div className="text-[11px] text-[#78817C] truncate">{session.email}</div>
                  <div className="mt-1.5 inline-flex items-center gap-1.5 text-[10px] font-mono font-bold text-[#218C68] bg-emerald-50 px-2 py-0.5 rounded-md border border-[#218C68]/20 uppercase">
                    Active: {currentRole === 'admin' ? 'Administrator' : currentRole}
                  </div>
                </div>

                {/* Role Switcher */}
                <div className="py-1.5">
                  <div className="px-4 py-1 text-[10px] font-bold text-[#78817C] uppercase tracking-wider font-mono">
                    Switch Role & Homepage
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSwitchRole('tenant')}
                    className={`w-full text-left px-4 py-2 text-xs hover:bg-[#F8F7F2] flex items-center justify-between transition-colors ${
                      currentRole === 'tenant' ? 'text-[#123B32] font-bold bg-[#E4E9E4]/40' : 'text-[#202824]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-[#218C68]" />
                      <span>Tenant (Home & Discovery)</span>
                    </div>
                    {currentRole === 'tenant' && <CheckCircle2 className="w-3.5 h-3.5 text-[#218C68]" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSwitchRole('landlord')}
                    className={`w-full text-left px-4 py-2 text-xs hover:bg-[#F8F7F2] flex items-center justify-between transition-colors ${
                      currentRole === 'landlord' ? 'text-[#123B32] font-bold bg-[#E4E9E4]/40' : 'text-[#202824]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-[#218C68]" />
                      <span>Landlord (Dashboard)</span>
                    </div>
                    {currentRole === 'landlord' && <CheckCircle2 className="w-3.5 h-3.5 text-[#218C68]" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSwitchRole('admin')}
                    className={`w-full text-left px-4 py-2 text-xs hover:bg-[#F8F7F2] flex items-center justify-between transition-colors ${
                      currentRole === 'admin' ? 'text-[#123B32] font-bold bg-[#E4E9E4]/40' : 'text-[#202824]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-[#218C68]" />
                      <span>Administrator (Console)</span>
                    </div>
                    {currentRole === 'admin' && <CheckCircle2 className="w-3.5 h-3.5 text-[#218C68]" />}
                  </button>
                </div>

                {/* Sign Out */}
                <div className="pt-1.5 border-t border-[#E4E9E4]">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full text-left px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out to Login Page</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Web3 Wallet Fintech Button */}
          <button
            type="button"
            onClick={onOpenWalletModal}
            className={`hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-xl border transition-all whitespace-nowrap shadow-xs active:scale-98 ${
              wallet.isConnected
                ? 'bg-emerald-50/80 text-[#123B32] border-[#218C68]/40 hover:bg-emerald-100/60'
                : 'bg-white text-[#202824] border-[#E4E9E4] hover:bg-[#F8F7F2]'
            }`}
          >
            <Wallet className={`w-3.5 h-3.5 ${wallet.isConnected ? 'text-[#218C68]' : 'text-[#78817C]'}`} />
            {wallet.isConnected ? (
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-semibold">
                  {wallet.address?.substring(0, 6)}...{wallet.address?.substring(wallet.address.length - 4)}
                </span>
                <span className="text-[10px] text-[#78817C] font-mono font-normal hidden xl:inline">
                  ({wallet.balanceEth ? `${wallet.balanceEth.substring(0, 4)} SEP` : 'Sepolia'})
                </span>
              </div>
            ) : (
              <span className="font-semibold text-xs">Connect Wallet</span>
            )}
          </button>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="lg:hidden p-2 rounded-xl bg-[#F8F7F2] border border-[#E4E9E4] text-[#123B32] hover:bg-[#E4E9E4]/60"
            aria-label="Toggle navigation menu"
          >
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden bg-white border-t border-[#E4E9E4] px-4 py-4 space-y-3 shadow-lg">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                    isActive
                      ? 'bg-[#123B32] text-white'
                      : 'text-[#202824] hover:bg-[#F8F7F2]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="pt-2 border-t border-[#E4E9E4] flex flex-wrap items-center gap-2">
            {currentRole === 'landlord' && (
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onOpenCreateListing();
                }}
                className="flex-1 py-2.5 px-3 bg-[#123B32] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <PlusCircle className="w-3.5 h-3.5 text-[#D9A441]" />
                <span>List Property</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                onOpenWalletModal();
              }}
              className="flex-1 py-2.5 px-3 bg-[#F8F7F2] border border-[#E4E9E4] text-[#123B32] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Wallet className="w-3.5 h-3.5 text-[#218C68]" />
              <span>{wallet.isConnected ? 'Wallet Connected' : 'Connect Wallet'}</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
