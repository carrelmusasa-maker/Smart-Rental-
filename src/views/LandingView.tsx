import React, { useState } from 'react';
import { Search, ShieldCheck, MapPin, Lock, Layers, ArrowRight, ChevronRight, Compass } from 'lucide-react';
import { PropertyListing } from '../types/property';
import { PropertyCard } from '../components/PropertyCard';

interface LandingViewProps {
  featuredProperties: PropertyListing[];
  onSelectProperty: (id: string) => void;
  onNavigateToSearch: (filters?: { search?: string; city?: string; category?: string }) => void;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onToggleCompare: (id: string, e: React.MouseEvent) => void;
  favoritedIds: string[];
  comparingIds: string[];
}

export const LandingView: React.FC<LandingViewProps> = ({
  featuredProperties,
  onSelectProperty,
  onNavigateToSearch,
  onToggleFavorite,
  onToggleCompare,
  favoritedIds,
  comparingIds
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('all');
  const [selectedCategory] = useState('all');
  const visibleFeatured = featuredProperties.filter((p) => p.status !== 'flagged');
  const heroPropertyId =
    visibleFeatured.find((p) => p.id === 'IT-HRE-2026-001')?.id || visibleFeatured[0]?.id;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigateToSearch({
      search: searchQuery,
      city: selectedCity,
      category: selectedCategory
    });
  };

  return (
    <div className="space-y-20 pb-20">
      {/* Hero Section */}
      <section className="relative pt-8 sm:pt-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            {/* Left Hero Text Column */}
            <div className="lg:col-span-7 space-y-6">
              {/* Quiet Kicker (Zero-Pill: unboxed clean text) */}
              <div className="flex items-center gap-2 text-xs font-bold text-[#123B32] tracking-wider uppercase font-mono">
                <span className="text-[#218C68]">Decoupled Architecture</span>
                <span aria-hidden="true" className="text-[#D9A441]">·</span>
                <span>Fraud-Resistant Rental Ecosystem</span>
              </div>

              {/* Display Headline */}
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#123B32] tracking-tight leading-[1.12] text-balance">
                Tamper-Evident Property Listings & Smart-Contract Deposit Escrow
              </h1>

              {/* Supporting Copy */}
              <p className="text-base sm:text-lg text-[#78817C] leading-relaxed max-w-2xl font-normal">
                Smart Rental eliminates rental scams and deposit forfeiture by cryptographically anchoring property listing data to Ethereum smart contracts, preserving media privacy via IPFS, and locking rental deposits in escrow until verified physical move-in inspection.
              </p>

              {/* Hero Search Box */}
              <form
                onSubmit={handleSearchSubmit}
                className="bg-white p-3 sm:p-3.5 rounded-2xl border border-[#E4E9E4] shadow-xl shadow-[#123B32]/5 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  {/* Query Input */}
                  <div className="sm:col-span-6 relative flex items-center">
                    <Search className="w-4 h-4 text-[#78817C] absolute left-3.5 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Suburb, street, or landmark (Borrowdale, Avondale)..."
                      className="w-full pl-10 pr-3.5 py-3 text-xs sm:text-sm bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#123B32] text-[#202824]"
                    />
                  </div>

                  {/* City Select */}
                  <div className="sm:col-span-3">
                    <select
                      value={selectedCity}
                      onChange={(e) => setSelectedCity(e.target.value)}
                      className="w-full px-3 py-3 text-xs sm:text-sm bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#123B32] text-[#202824] font-medium"
                    >
                      <option value="all">All Cities</option>
                      <option value="Harare">Harare</option>
                      <option value="Bulawayo">Bulawayo</option>
                    </select>
                  </div>

                  {/* Submit Button */}
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="w-full h-full py-3 px-4 bg-[#123B32] hover:bg-[#0D2B24] text-white text-xs sm:text-sm font-bold rounded-xl flex items-center justify-center gap-2 transition-all shadow-sm active:scale-98"
                    >
                      <span>Find Properties</span>
                      <ArrowRight className="w-4 h-4 text-[#D9A441]" />
                    </button>
                  </div>
                </div>
              </form>

              {/* Value Proposition Metrics Strip */}
              <div className="pt-3 grid grid-cols-3 gap-6 border-t border-[#E4E9E4]">
                <div>
                  <div className="text-2xl font-extrabold text-[#123B32] font-mono tabular-nums">100%</div>
                  <div className="text-xs text-[#78817C] mt-0.5 font-medium">Hash-Anchored Listings</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-[#218C68] font-mono tabular-nums">0%</div>
                  <div className="text-xs text-[#78817C] mt-0.5 font-medium">Deposit Misappropriation</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-[#D9A441] font-mono tabular-nums">500m - 10km</div>
                  <div className="text-xs text-[#78817C] mt-0.5 font-medium">Amenity Radius Engine</div>
                </div>
              </div>
            </div>

            {/* Right Hero Image Showcase */}
            <div className="lg:col-span-5">
              <div className="relative rounded-3xl overflow-hidden border border-[#E4E9E4] shadow-2xl bg-white group">
                <img
                  src="/src/assets/images/hero_property_estate_1792413892900.jpg"
                  alt="Borrowdale Harare Contemporary Luxury Residence"
                  className="w-full aspect-[4/3] object-cover group-hover:scale-102 transition-transform duration-700 ease-out"
                />

                {/* Overlaid Provenance Badge */}
                <div className="absolute bottom-4 inset-x-4 p-4 bg-white/95 backdrop-blur-md rounded-2xl border border-[#E4E9E4] shadow-lg flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#78817C] block tracking-wider font-mono">
                      Verified Demonstration Property
                    </span>
                    <span className="text-xs font-bold text-[#202824] block mt-0.5">
                      Borrowdale Contemporary 4-Bed Residence
                    </span>
                    <span className="block text-[11px] font-mono text-[#218C68] font-semibold mt-0.5">
                      Keccak-256 Hash Anchored on Sepolia
                    </span>
                  </div>
                  {heroPropertyId && (
                    <button
                      type="button"
                      onClick={() => onSelectProperty(heroPropertyId)}
                      className="p-2.5 bg-[#123B32] text-[#D9A441] rounded-xl hover:bg-[#0D2B24] transition-colors shadow-xs"
                      title="View Property"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Decoupled Architecture Section */}
      <section className="bg-white py-16 border-y border-[#E4E9E4]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-2xl">
            <span className="text-xs font-bold text-[#218C68] uppercase tracking-wider block mb-1 font-mono">
              Architectural Separation of Concerns
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#123B32] tracking-tight">
              Why a Decoupled Blockchain Architecture?
            </h2>
            <p className="text-sm text-[#78817C] mt-2 leading-relaxed">
              Blockchains are slow and cost-prohibitive for large media files or spatial calculations. Smart Rental decouples state across three complementary tiers to maximize tamper resistance while ensuring privacy and speed.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Tier 1: PostgreSQL */}
            <div className="p-7 rounded-3xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-3.5 hover:shadow-sm transition-shadow">
              <div className="w-11 h-11 rounded-2xl bg-[#123B32] text-[#D9A441] flex items-center justify-center font-bold shadow-xs">
                <Compass className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-[#123B32] text-base">1. Structured Relational DB</h3>
              <p className="text-xs text-[#78817C] leading-relaxed">
                Stores rich listing descriptions, verified coordinates, suburb hierarchies, and rental applications. Powers instant multi-attribute filtering and spatial bounding-box map discovery.
              </p>
              <div className="text-[11px] font-mono text-[#218C68] font-semibold">PostgreSQL · Django REST API</div>
            </div>

            {/* Tier 2: IPFS */}
            <div className="p-7 rounded-3xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-3.5 hover:shadow-sm transition-shadow">
              <div className="w-11 h-11 rounded-2xl bg-[#123B32] text-[#D9A441] flex items-center justify-center font-bold shadow-xs">
                <Layers className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-[#123B32] text-base">2. Content-Addressed Storage</h3>
              <p className="text-xs text-[#78817C] leading-relaxed">
                High-resolution property photography, council-approved architectural blueprints, and rates clearances are hashed and pinned off-chain to eliminate gas bloat.
              </p>
              <div className="text-[11px] font-mono text-[#218C68] font-semibold">IPFS CIDs · Content Addressing</div>
            </div>

            {/* Tier 3: Solidity */}
            <div className="p-7 rounded-3xl bg-[#F8F7F2] border border-[#E4E9E4] space-y-3.5 hover:shadow-sm transition-shadow">
              <div className="w-11 h-11 rounded-2xl bg-[#123B32] text-[#D9A441] flex items-center justify-center font-bold shadow-xs">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-[#123B32] text-base">3. Immutable Smart Contracts</h3>
              <p className="text-xs text-[#78817C] leading-relaxed">
                Records canonical 32-byte listing hashes in PropertyRegistry.sol and secures rental deposit tokens in RentalDepositEscrow.sol until physical inspection confirmation.
              </p>
              <div className="text-[11px] font-mono text-[#218C68] font-semibold">Solidity · Ethereum Sepolia Testnet</div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Properties Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-[#218C68] uppercase tracking-wider block mb-1 font-mono">
              Curated Portfolio
            </span>
            <h2 className="text-2xl font-extrabold text-[#123B32] tracking-tight">
              Featured Verified Listings in Zimbabwe
            </h2>
            <p className="text-xs text-[#78817C] mt-1">
              Demonstration properties in Harare and Bulawayo with complete coordinate integrity and on-chain hashes.
            </p>
          </div>

          <button
            onClick={() => onNavigateToSearch()}
            className="text-xs font-bold text-[#123B32] hover:text-[#218C68] flex items-center gap-1 self-start sm:self-auto transition-colors"
          >
            <span>Explore all properties</span>
            <ChevronRight className="w-4 h-4 text-[#D9A441]" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {visibleFeatured.slice(0, 4).map((property) => (
            <PropertyCard
              key={property.id}
              property={property}
              isFavorited={favoritedIds.includes(property.id)}
              isComparing={comparingIds.includes(property.id)}
              onSelect={onSelectProperty}
              onToggleFavorite={onToggleFavorite}
              onToggleCompare={onToggleCompare}
            />
          ))}
        </div>
      </section>

      {/* How It Works 4-Step Flow */}
      <section className="bg-[#123B32] text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <span className="text-xs font-bold text-[#D9A441] uppercase tracking-wider block font-mono">
              End-to-End Workflow
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              How Smart Rental Eliminates Rental Fraud
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
            <div className="p-6 rounded-2xl bg-[#0D2B24] border border-[#218C68]/30 space-y-2.5">
              <span className="text-lg font-mono font-extrabold text-[#D9A441]">01.</span>
              <h4 className="font-bold text-sm text-white">Landlord Pins Exact Marker</h4>
              <p className="text-[#E4E9E4]/80 leading-relaxed">
                Landlord places property coordinates via interactive map and uploads verified documents.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#0D2B24] border border-[#218C68]/30 space-y-2.5">
              <span className="text-lg font-mono font-extrabold text-[#D9A441]">02.</span>
              <h4 className="font-bold text-sm text-white">Hash Anchored On-Chain</h4>
              <p className="text-[#E4E9E4]/80 leading-relaxed">
                Deterministic Keccak-256 hash of price, coordinates, and terms is recorded on Sepolia testnet.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#0D2B24] border border-[#218C68]/30 space-y-2.5">
              <span className="text-lg font-mono font-extrabold text-[#D9A441]">03.</span>
              <h4 className="font-bold text-sm text-white">Tenant Inspects & Funds Escrow</h4>
              <p className="text-[#E4E9E4]/80 leading-relaxed">
                Tenant reviews nearby amenities, verifies hash match, and locks deposit into escrow contract.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#0D2B24] border border-[#218C68]/30 space-y-2.5">
              <span className="text-lg font-mono font-extrabold text-[#D9A441]">04.</span>
              <h4 className="font-bold text-sm text-white">Dual-Key Move-in Release</h4>
              <p className="text-[#E4E9E4]/80 leading-relaxed">
                Deposit is released to landlord only after key handover and physical property inspection sign-off.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Academic Disclaimer Callout */}
      <section className="max-w-4xl mx-auto px-4 text-center space-y-3">
        <h3 className="font-bold text-[#123B32] text-sm">Academic Implementation Disclaimer</h3>
        <p className="text-xs text-[#78817C] leading-relaxed">
          This system is an academic software demonstration built to evaluate decoupled blockchain architectures for fraud mitigation. Blockchain hashes provide mathematical tamper detection of submitted records, but do not replace statutory title deed conveyancing under the Deeds Registries Act of Zimbabwe. All transactions use Ethereum Sepolia testnet tokens with zero real-world monetary value.
        </p>
      </section>
    </div>
  );
};
