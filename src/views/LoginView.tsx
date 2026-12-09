import React, { useState } from 'react';
import {
  ShieldCheck,
  User,
  Building2,
  Shield,
  ArrowRight,
  Lock,
  CheckCircle2,
  KeyRound,
  Mail
} from 'lucide-react';
import { UserRole } from '../components/Navbar';

export interface AuthSession {
  role: UserRole;
  name: string;
  email: string;
  initials: string;
  walletAddress: string;
  walletBalanceEth: string;
}

export const DEMO_PROFILES: Record<UserRole, AuthSession> = {
  tenant: {
    role: 'tenant',
    name: 'Ngonidzashe Carrel',
    email: 'tenant@smartrental.co.zw',
    initials: 'NC',
    walletAddress: '0x71C8a18c3B1ac269c6B147d1C34151acEB9B0688',
    walletBalanceEth: '4.500'
  },
  landlord: {
    role: 'landlord',
    name: 'Farai Chidzero',
    email: 'landlord@smartrental.co.zw',
    initials: 'FC',
    walletAddress: '0x92b957754b2a8D67280a8F7523f2d642e64f691e',
    walletBalanceEth: '12.800'
  },
  admin: {
    role: 'admin',
    name: 'System Administrator',
    email: 'admin@smartrental.co.zw',
    initials: 'SA',
    walletAddress: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
    walletBalanceEth: '8.250'
  }
};

interface LoginViewProps {
  onLogin: (session: AuthSession) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLogin }) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('tenant');
  const [email, setEmail] = useState<string>(DEMO_PROFILES.tenant.email);
  const [password, setPassword] = useState<string>('SmartRental2026!');
  const [error, setError] = useState<string | null>(null);

  const handleSelectRoleCard = (role: UserRole) => {
    setSelectedRole(role);
    setEmail(DEMO_PROFILES[role].email);
    setPassword('SmartRental2026!');
    setError(null);
  };

  const handleQuickEnter = (role: UserRole) => {
    onLogin(DEMO_PROFILES[role]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError('Please enter your account email and password.');
      return;
    }
    const profile = DEMO_PROFILES[selectedRole];
    onLogin({
      ...profile,
      email: email.trim()
    });
  };

  const roleCards: Array<{
    role: UserRole;
    title: string;
    subtitle: string;
    landingLabel: string;
    icon: React.ReactNode;
    permissions: string[];
  }> = [
    {
      role: 'tenant',
      title: 'Tenant',
      subtitle: 'Property Seeker & Lessee',
      landingLabel: 'Opens Tenant Home & Discovery',
      icon: <User className="w-5 h-5" />,
      permissions: [
        'Browse verified listings & interactive map',
        'Save shortlist & compare properties',
        'Submit applications & fund deposit escrow',
        'Confirm move-in or raise inspection disputes'
      ]
    },
    {
      role: 'landlord',
      title: 'Landlord / Agent',
      subtitle: 'Property Principal & Owner',
      landingLabel: 'Opens Landlord Dashboard',
      icon: <Building2 className="w-5 h-5" />,
      permissions: [
        'Publish & edit listings with GPS pin',
        'Anchor Keccak-256 hashes on Sepolia',
        'Approve or decline tenant applications',
        'Create deposit terms & propose move-out settlements'
      ]
    },
    {
      role: 'admin',
      title: 'Administrator',
      subtitle: 'Governance & Dispute Arbitrator',
      landingLabel: 'Opens Administrator Console',
      icon: <Shield className="w-5 h-5" />,
      permissions: [
        'Verify on-chain listing integrity & hashes',
        'Flag or restore non-compliant listings',
        'Arbitrate disputed deposit escrows',
        'Inspect cryptographic audit telemetry'
      ]
    }
  ];

  return (
    <div className="min-h-screen bg-[#F8F7F2] flex flex-col justify-between py-10 px-4 sm:px-6 lg:px-8">
      {/* Top Brand Header */}
      <div className="max-w-6xl mx-auto w-full flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#123B32] flex items-center justify-center text-[#D9A441] shadow-md border border-[#218C68]/30">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-extrabold tracking-tight text-[#123B32] font-sans">
                Smart <span className="text-[#218C68]">Rental</span>
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#D9A441]"></span>
            </div>
            <span className="text-[10px] text-[#78817C] font-medium tracking-wide block uppercase font-mono">
              Role-Isolated Blockchain Property Platform
            </span>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-[#123B32] bg-white px-3.5 py-2 rounded-xl border border-[#E4E9E4] shadow-xs">
          <Lock className="w-3.5 h-3.5 text-[#218C68]" />
          <span>Ethereum Sepolia Testnet</span>
        </div>
      </div>

      {/* Main Login Workspace */}
      <div className="max-w-6xl mx-auto w-full my-8 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <span className="text-xs font-bold text-[#218C68] uppercase tracking-wider font-mono block">
            Secure Portal Access
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#123B32] tracking-tight">
            Sign in to Your Smart Rental Workspace
          </h1>
          <p className="text-sm text-[#78817C] leading-relaxed">
            Choose your account role to enter a strictly isolated environment. Tenant, Landlord, and Administrator capabilities are separated to enforce platform integrity.
          </p>
        </div>

        {/* 3 Role Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {roleCards.map((card) => {
            const isSelected = selectedRole === card.role;
            return (
              <div
                key={card.role}
                onClick={() => handleSelectRoleCard(card.role)}
                className={`bg-white rounded-3xl p-6 border transition-all cursor-pointer flex flex-col justify-between space-y-5 ${
                  isSelected
                    ? 'border-[#123B32] ring-2 ring-[#218C68]/25 shadow-xl shadow-[#123B32]/8'
                    : 'border-[#E4E9E4] hover:border-[#218C68]/60 shadow-xs hover:shadow-md'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-[#123B32] text-[#D9A441] shadow-sm'
                          : 'bg-[#F8F7F2] text-[#123B32] border border-[#E4E9E4]'
                      }`}
                    >
                      {card.icon}
                    </div>
                    <span
                      className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-full border ${
                        isSelected
                          ? 'bg-emerald-50 text-[#123B32] border-[#218C68]/30'
                          : 'bg-[#F8F7F2] text-[#78817C] border-[#E4E9E4]'
                      }`}
                    >
                      {isSelected ? 'Selected Role' : 'Select Role'}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-lg font-extrabold text-[#123B32]">{card.title}</h2>
                    <p className="text-xs text-[#78817C] font-medium">{card.subtitle}</p>
                    <p className="text-[11px] font-mono text-[#218C68] font-semibold mt-1">
                      {card.landingLabel}
                    </p>
                  </div>

                  <ul className="space-y-2 pt-2 border-t border-[#E4E9E4]">
                    {card.permissions.map((perm, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-[#202824]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#218C68] shrink-0 mt-0.5" />
                        <span>{perm}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleQuickEnter(card.role);
                  }}
                  className={`w-full py-3 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-98 ${
                    isSelected
                      ? 'bg-[#123B32] hover:bg-[#0D2B24] text-white shadow-sm'
                      : 'bg-[#F8F7F2] hover:bg-[#123B32] text-[#123B32] hover:text-white border border-[#E4E9E4]'
                  }`}
                >
                  <span>Log in as {card.title}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#D9A441]" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Credential Sign-In Form */}
        <div className="max-w-xl mx-auto bg-white rounded-3xl border border-[#E4E9E4] p-6 sm:p-7 shadow-sm">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#E4E9E4]">
            <div>
              <h3 className="text-sm font-extrabold text-[#123B32]">
                Sign In with Credentials ({roleCards.find((r) => r.role === selectedRole)?.title})
              </h3>
              <p className="text-[11px] text-[#78817C]">
                Pre-filled with demonstration credentials for the selected role
              </p>
            </div>
            <span className="text-[10px] font-mono font-bold text-[#218C68] bg-emerald-50 px-2.5 py-1 rounded-lg border border-[#218C68]/30 uppercase">
              {selectedRole}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-medium">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[10px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
                  Account Email
                </label>
                <div className="relative flex items-center">
                  <Mail className="w-3.5 h-3.5 text-[#78817C] absolute left-3 pointer-events-none" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824] focus:outline-none focus:ring-1 focus:ring-[#123B32]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
                  Password
                </label>
                <div className="relative flex items-center">
                  <KeyRound className="w-3.5 h-3.5 text-[#78817C] absolute left-3 pointer-events-none" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824] focus:outline-none focus:ring-1 focus:ring-[#123B32]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-[#123B32] hover:bg-[#0D2B24] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
            >
              <span>Sign In & Open {selectedRole === 'tenant' ? 'Tenant Homepage' : selectedRole === 'landlord' ? 'Landlord Dashboard' : 'Admin Console'}</span>
              <ArrowRight className="w-4 h-4 text-[#D9A441]" />
            </button>
          </form>
        </div>
      </div>

      {/* Footer note */}
      <div className="max-w-6xl mx-auto w-full text-center text-[11px] text-[#78817C]">
        Smart Rental Academic Demonstrator · Strict Role-Based Access Control & Ethereum Sepolia Testnet
      </div>
    </div>
  );
};
