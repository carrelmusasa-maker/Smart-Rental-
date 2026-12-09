import React from 'react';
import {
  ShieldCheck,
  Layers,
  Lock,
  Compass,
  Database,
  FileCode,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ArrowRight,
  Server,
  Cpu
} from 'lucide-react';
import { PROPERTY_REGISTRY_ADDRESS, RENTAL_ESCROW_ADDRESS, SEPOLIA_EXPLORER_BASE } from '../services/blockchain';

export const ArchitectureView: React.FC = () => {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      {/* Title & Academic Overview */}
      <div className="space-y-3 border-b border-[#E4E9E4] pb-6">
        <div className="flex items-center gap-2 text-xs font-bold text-[#123B32] tracking-wide uppercase font-mono">
          <span className="text-[#218C68]">Technical Specification</span>
          <span aria-hidden="true" className="text-[#D9A441]">·</span>
          <span>Academic System Architecture</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#123B32] tracking-tight">
          A Decoupled Blockchain Architecture for Fraud-Resistant Property Listing and Rental-Deposit Escrow
        </h1>
        <p className="text-sm text-[#78817C] leading-relaxed">
          Detailed technical documentation on cryptographic listing integrity, off-chain content-addressed storage, smart-contract deposit escrow state machines, and geospatial neighborhood discovery.
        </p>
      </div>

      {/* 1. Architecture Layering */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#123B32] flex items-center gap-2">
          <Layers className="w-5 h-5 text-[#218C68]" />
          <span>1. Multi-Tier Decoupled System Architecture</span>
        </h2>
        <p className="text-xs text-[#78817C] leading-relaxed">
          Direct on-chain storage of high-resolution property photography, blueprints, or dynamic searches is cost-prohibitive on public blockchains and compromises privacy. Smart Rental decouples the architecture across three tiers:
        </p>

        <div className="bg-white rounded-3xl border border-[#E4E9E4] p-6 space-y-4 shadow-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Box 1 */}
            <div className="p-4 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-2">
              <div className="flex items-center gap-2 text-[#123B32] font-bold text-sm">
                <Database className="w-4 h-4 text-[#218C68]" />
                <span>PostgreSQL DB</span>
              </div>
              <p className="text-[#78817C]">
                Authoritative structured relational database for listings, geocoded coordinates, user credentials, and fast spatial querying.
              </p>
              <div className="text-[11px] font-mono text-[#218C68] font-bold">Low-latency indexing</div>
            </div>

            {/* Box 2 */}
            <div className="p-4 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-2">
              <div className="flex items-center gap-2 text-[#123B32] font-bold text-sm">
                <Server className="w-4 h-4 text-[#D9A441]" />
                <span>IPFS Storage</span>
              </div>
              <p className="text-[#78817C]">
                Decentralized, content-addressed storage for property photography, title deed scans, and inspection checklists.
              </p>
              <div className="text-[11px] font-mono text-[#123B32] font-bold">Zero gas fee media pinning</div>
            </div>

            {/* Box 3 */}
            <div className="p-4 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-2">
              <div className="flex items-center gap-2 text-[#123B32] font-bold text-sm">
                <Cpu className="w-4 h-4 text-[#218C68]" />
                <span>Ethereum Sepolia</span>
              </div>
              <p className="text-[#78817C]">
                Solidity smart contracts for tamper-evident listing hash verification and multi-party rental deposit escrow.
              </p>
              <div className="text-[11px] font-mono text-[#218C68] font-bold">Immutable trust anchor</div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Mathematical Hash Formula */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#123B32] flex items-center gap-2">
          <FileCode className="w-5 h-5 text-[#218C68]" />
          <span>2. Deterministic Listing Hash Formulation</span>
        </h2>
        <p className="text-xs text-[#78817C] leading-relaxed">
          To detect unauthorized modification of rental prices, coordinates, or deposit terms, Smart Rental constructs a canonical delimited string and computes its Keccak-256 hash:
        </p>

        <div className="p-5 bg-[#123B32] text-white rounded-3xl font-mono text-xs space-y-3 overflow-x-auto shadow-md border border-[#218C68]/30">
          <div className="text-[#D9A441] font-bold">// Canonical String Specification</div>
          <div className="text-emerald-100 text-[11px] leading-relaxed">
            listingId:IT-HRE-2026-001 | title:Borrowdale Residence | landlord:0x92b9... | lat:-17.755400 | lng:31.084500 | price:2400 | currency:USD | deposit:2400 | beds:4 | baths:3 | ipfs:bafybei...
          </div>
          <div className="text-[#D9A441] font-bold mt-2">// Hash Calculation</div>
          <div className="text-white font-bold">ContentHash = Keccak256(ToUtf8Bytes(CanonicalString))</div>
        </div>

        <p className="text-xs text-[#78817C]">
          If an unauthorized entity alters the rental price from $2,400 to $3,000 in the off-chain database, the client recalculates the live hash, compares it to the on-chain anchor in <code className="text-[#123B32] font-mono font-bold">PropertyRegistry.sol</code>, and immediately flags the listing.
        </p>
      </section>

      {/* 3. Escrow State Machine */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#123B32] flex items-center gap-2">
          <Lock className="w-5 h-5 text-[#218C68]" />
          <span>3. Rental Security Deposit Escrow State Machine</span>
        </h2>
        <p className="text-xs text-[#78817C] leading-relaxed">
          The <code className="text-[#123B32] font-mono font-bold">RentalDepositEscrow.sol</code> contract keeps the security deposit locked across the entire tenancy and enforces pull-payment distributions only after mutual end-of-tenancy settlement or administrator arbitration:
        </p>

        <div className="bg-white rounded-3xl border border-[#E4E9E4] p-6 space-y-4 text-xs font-mono shadow-xs">
          <div className="flex flex-wrap items-center gap-2 justify-center">
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 font-bold">
              AWAITING_FUNDING
            </span>
            <ArrowRight className="w-4 h-4 text-[#D9A441]" />
            <span className="px-3 py-1.5 rounded-xl bg-[#F8F7F2] border border-[#E4E9E4] text-[#202824] font-bold">
              FUNDED
            </span>
            <ArrowRight className="w-4 h-4 text-[#D9A441]" />
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-[#123B32] border border-[#218C68]/30 font-bold">
              ACTIVE_TENANCY (Locked)
            </span>
            <ArrowRight className="w-4 h-4 text-[#D9A441]" />
            <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-[#123B32] border border-[#218C68]/40 font-bold">
              SETTLEMENT_PENDING
            </span>
            <ArrowRight className="w-4 h-4 text-[#D9A441]" />
            <span className="px-3 py-1.5 rounded-xl bg-[#123B32] text-white font-bold">
              SETTLED / RESOLVED
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4] text-[11px] text-[#78817C] space-y-1 font-sans">
            <div className="font-bold text-[#123B32] flex items-center gap-1.5 font-mono">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#218C68]" />
              <span>Lease-Long Deposit Custody &amp; Pull-Payment Settlement</span>
            </div>
            <p>
              Dual move-in confirmation transitions <code className="font-mono text-[#123B32]">FUNDED</code> to <code className="font-mono text-[#123B32]">ACTIVE_TENANCY</code> with zero funds released. At tenancy end, either both parties sign off on an exact wei split (<code className="font-mono text-[#123B32]">SETTLED</code>), or either party raises a dispute (<code className="font-mono text-[#123B32]">DISPUTED</code>) for non-custodial administrator arbitration (<code className="font-mono text-[#123B32]">RESOLVED</code>). Each party then pulls only their own credited share via <code className="font-mono text-[#123B32]">withdraw()</code>.
            </p>
          </div>
        </div>
      </section>

      {/* 4. Deployed Smart Contract Addresses */}
      <section className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xs space-y-4">
        <h3 className="font-extrabold text-[#123B32] text-base">Verified Sepolia Testnet Contracts</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
          <div className="p-4 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-bold text-[#123B32]">PropertyRegistry.sol</span>
              <a
                href={`${SEPOLIA_EXPLORER_BASE}/address/${PROPERTY_REGISTRY_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
                className="text-[#218C68] hover:text-[#123B32] flex items-center gap-1 font-bold"
              >
                <span>Etherscan</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="text-[#202824] break-all p-2 bg-white rounded-xl border border-[#E4E9E4]">
              {PROPERTY_REGISTRY_ADDRESS}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-bold text-[#123B32]">RentalDepositEscrow.sol</span>
              <a
                href={`${SEPOLIA_EXPLORER_BASE}/address/${RENTAL_ESCROW_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
                className="text-[#218C68] hover:text-[#123B32] flex items-center gap-1 font-bold"
              >
                <span>Etherscan</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="text-[#202824] break-all p-2 bg-white rounded-xl border border-[#E4E9E4]">
              {RENTAL_ESCROW_ADDRESS}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
