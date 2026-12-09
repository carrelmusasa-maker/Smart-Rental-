import React, { useState } from 'react';
import {
  ArrowLeft,
  Heart,
  Layers,
  MapPin,
  ShieldCheck,
  Bed,
  Bath,
  Home,
  Phone,
  Mail,
  FileText,
  CheckCircle2,
  Lock,
  Edit3,
  Flag,
  AlertTriangle
} from 'lucide-react';
import { PropertyListing, ListingStatus, EscrowAgreement } from '../types/property';
import { BlockchainVerificationCard } from '../components/BlockchainVerificationCard';
import { NearbyPlacesSection } from '../components/NearbyPlacesSection';
import { LeafletMap } from '../components/LeafletMap';
import { AmenityPlace } from '../services/geo';

interface PropertyDetailViewProps {
  property: PropertyListing;
  currentRole: 'tenant' | 'landlord' | 'admin';
  currentWalletAddress?: string;
  existingEscrow?: EscrowAgreement;
  onBack: () => void;
  onOpenApplication: (property: PropertyListing) => void;
  onViewEscrows: () => void;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onToggleCompare: (id: string, e: React.MouseEvent) => void;
  onEditListing?: (property: PropertyListing) => void;
  onModerateProperty?: (propertyId: string, status: ListingStatus) => Promise<void>;
  isFavorited: boolean;
  isComparing: boolean;
}

export const PropertyDetailView: React.FC<PropertyDetailViewProps> = ({
  property,
  currentRole,
  currentWalletAddress,
  existingEscrow,
  onBack,
  onOpenApplication,
  onViewEscrows,
  onToggleFavorite,
  onToggleCompare,
  onEditListing,
  onModerateProperty,
  isFavorited,
  isComparing
}) => {
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [focusedAmenity, setFocusedAmenity] = useState<AmenityPlace | null>(null);
  const [moderating, setModerating] = useState(false);

  const isTenant = currentRole === 'tenant';
  const isLandlord = currentRole === 'landlord';
  const isAdmin = currentRole === 'admin';
  const isOwnerLandlord = Boolean(
    currentWalletAddress && property.landlord_address.toLowerCase() === currentWalletAddress.toLowerCase()
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Back Navigation & Quick Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-bold text-[#78817C] hover:text-[#123B32] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>
            {isLandlord
              ? 'Back to Landlord Dashboard'
              : isAdmin
              ? 'Back to Admin Console'
              : 'Back to verified listings'}
          </span>
        </button>

        {/* Tenant-Only Save & Compare Controls */}
        {isTenant && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={(e) => onToggleCompare(property.id, e)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 shadow-xs ${
                isComparing
                  ? 'bg-[#123B32] text-white border-[#123B32]'
                  : 'bg-white text-[#202824] border-[#E4E9E4] hover:bg-[#F8F7F2]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-[#D9A441]" />
              <span>{isComparing ? 'In Comparison Tray' : 'Add to Compare'}</span>
            </button>

            <button
              type="button"
              onClick={(e) => onToggleFavorite(property.id, e)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 shadow-xs ${
                isFavorited
                  ? 'bg-rose-50 text-rose-600 border-rose-200'
                  : 'bg-white text-[#202824] border-[#E4E9E4] hover:bg-[#F8F7F2]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isFavorited ? 'fill-rose-600 text-rose-600' : 'text-[#78817C]'}`} />
              <span>{isFavorited ? 'Saved to Shortlist' : 'Save Property'}</span>
            </button>
          </div>
        )}
      </div>

      {property.status === 'flagged' && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center gap-3 text-xs text-rose-800">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>
            <strong>Moderation Notice:</strong> This listing is currently flagged for administrative compliance review.
          </span>
        </div>
      )}

      {/* Main Grid: Media & Key Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column (8 cols): Photo Gallery & Specs */}
        <div className="lg:col-span-8 space-y-6">
          {/* Main Photo Gallery */}
          <div className="space-y-3">
            <div className="rounded-3xl overflow-hidden border border-[#E4E9E4] bg-[#F8F7F2] aspect-[16/10] relative shadow-md">
              <img
                src={property.images[selectedPhotoIndex] || property.images[0]}
                alt={property.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute top-4 left-4 bg-[#123B32]/95 backdrop-blur-md text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5 border border-[#218C68]/30 shadow-md">
                <ShieldCheck className="w-4 h-4 text-[#D9A441]" />
                <span>On-Chain Hash Anchored ({property.id})</span>
              </div>
            </div>

            {/* Thumbnail Strip (if multiple) */}
            {property.images.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {property.images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedPhotoIndex(idx)}
                    className={`w-24 h-16 rounded-xl overflow-hidden border-2 transition-all shrink-0 ${
                      selectedPhotoIndex === idx
                        ? 'border-[#123B32] ring-2 ring-[#218C68]/30 shadow-sm'
                        : 'border-[#E4E9E4] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt="Thumb" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Title & Metadata */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#218C68] uppercase tracking-wider">
              <span>{property.category}</span>
              <span aria-hidden="true" className="text-[#D9A441]">·</span>
              <span>{property.suburb}, {property.city}</span>
              <span aria-hidden="true" className="text-[#D9A441]">·</span>
              <span>Available {property.availability}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#123B32] tracking-tight">
              {property.title}
            </h1>

            <div className="flex items-center gap-2 text-xs text-[#78817C] font-medium flex-wrap">
              <MapPin className="w-4 h-4 text-[#218C68] shrink-0" />
              <span>{property.address}, {property.suburb}, {property.city}, Zimbabwe</span>
              <span className="text-[#78817C] font-mono text-[11px]">
                ({property.latitude.toFixed(5)}, {property.longitude.toFixed(5)})
              </span>
            </div>
          </div>

          {/* Key Specs Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 bg-white p-5 rounded-3xl border border-[#E4E9E4] text-xs shadow-xs">
            <div className="space-y-1">
              <span className="text-[#78817C] text-[10px] uppercase font-bold font-mono">Bedrooms</span>
              <div className="font-extrabold text-[#202824] text-base flex items-center gap-1.5">
                <Bed className="w-4 h-4 text-[#123B32]" />
                <span>{property.bedrooms} Beds</span>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[#78817C] text-[10px] uppercase font-bold font-mono">Bathrooms</span>
              <div className="font-extrabold text-[#202824] text-base flex items-center gap-1.5">
                <Bath className="w-4 h-4 text-[#123B32]" />
                <span>{property.bathrooms} Baths</span>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[#78817C] text-[10px] uppercase font-bold font-mono">Floor Area</span>
              <div className="font-extrabold text-[#202824] text-base flex items-center gap-1.5">
                <Home className="w-4 h-4 text-[#123B32]" />
                <span>{property.area_sqm || 250} m²</span>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[#78817C] text-[10px] uppercase font-bold font-mono">Furnishing</span>
              <div className="font-extrabold text-[#202824] text-base">
                <span>{property.furnishing}</span>
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="bg-white p-6 rounded-3xl border border-[#E4E9E4] space-y-3 shadow-xs">
            <h3 className="font-extrabold text-[#123B32] text-sm">Property Overview</h3>
            <p className="text-xs text-[#78817C] leading-relaxed whitespace-pre-line font-medium">
              {property.description}
            </p>
          </div>

          {/* Infrastructure & Utilities */}
          <div className="bg-white p-6 rounded-3xl border border-[#E4E9E4] space-y-3.5 shadow-xs">
            <h3 className="font-extrabold text-[#123B32] text-sm">Features & Sustainable Utilities</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {property.features.map((feature, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs font-semibold text-[#202824] bg-[#F8F7F2] p-2.5 rounded-xl border border-[#E4E9E4]">
                  <CheckCircle2 className="w-4 h-4 text-[#218C68] shrink-0" />
                  <span>{feature}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Blockchain Provenance Card */}
          <BlockchainVerificationCard property={property} />

          {/* Interactive Property Map & Location Details */}
          <div className="bg-white p-6 rounded-3xl border border-[#E4E9E4] space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="font-extrabold text-[#123B32] text-sm">Geospatial Position & Precision</h3>
                <p className="text-xs text-[#78817C] mt-0.5">
                  {focusedAmenity
                    ? `Showing amenity: ${focusedAmenity.name} (${focusedAmenity.straightDistanceMeters}m away)`
                    : property.location_precision === 'exact'
                    ? 'Exact geographic coordinates anchored on-chain with landlord authorization'
                    : 'Approximate suburban marker displayed for resident privacy'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {focusedAmenity && (
                  <button
                    type="button"
                    onClick={() => setFocusedAmenity(null)}
                    className="text-xs font-bold text-[#218C68] hover:underline"
                  >
                    Re-center on Property
                  </button>
                )}
                <span className="text-xs font-mono font-bold text-[#123B32] bg-[#F8F7F2] px-3 py-1 rounded-xl border border-[#E4E9E4]">
                  {property.location_precision === 'exact' ? 'Exact Marker' : 'Approximate Radius'}
                </span>
              </div>
            </div>

            <div className="h-72 rounded-2xl overflow-hidden border border-[#E4E9E4]">
              <LeafletMap
                properties={[property]}
                amenities={focusedAmenity ? [focusedAmenity] : []}
                selectedPropertyId={property.id}
                center={
                  focusedAmenity
                    ? [focusedAmenity.lat, focusedAmenity.lng]
                    : [property.latitude, property.longitude]
                }
                zoom={focusedAmenity ? 15 : 14}
              />
            </div>
          </div>

          {/* Nearby Amenities Engine */}
          <NearbyPlacesSection
            propertyLocation={{ lat: property.latitude, lng: property.longitude }}
            propertyTitle={property.title}
            onSelectAmenity={(amenity) => setFocusedAmenity(amenity)}
          />
        </div>

        {/* Right Sticky Column (4 cols): Role-Scoped Financial Card & Contact */}
        <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
          {/* Financial & Role-Scoped Action Card */}
          <div className="bg-white rounded-3xl border border-[#E4E9E4] p-6 shadow-xl shadow-[#123B32]/5 space-y-5">
            <div>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-extrabold text-[#123B32] font-mono tabular-nums">
                  ${property.price.toLocaleString()}
                </span>
                <span className="text-xs text-[#78817C] font-medium">/ month (USD)</span>
              </div>
              <div className="text-xs text-[#78817C] mt-1.5 flex items-center justify-between font-medium">
                <span>Required Security Deposit:</span>
                <span className="font-mono font-bold text-[#202824]">
                  ${property.deposit_amount.toLocaleString()} USD
                </span>
              </div>
            </div>

            {/* Smart-Contract Escrow Assurance Notice */}
            <div className="p-4 bg-emerald-50/70 border border-[#218C68]/30 rounded-2xl space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-[#123B32]">
                <Lock className="w-4 h-4 text-[#218C68]" />
                <span>Smart-Contract Security Deposit</span>
              </div>
              <p className="text-[11px] text-[#123B32] leading-relaxed">
                The ${property.deposit_amount.toLocaleString()} security deposit stays locked in the Sepolia escrow contract for the entire lease and is settled solely at move-out or via administrator arbitration.
              </p>
            </div>

            {/* Role-Isolated CTAs */}
            {isTenant && (
              <div className="space-y-3">
                {existingEscrow ? (
                  <button
                    type="button"
                    onClick={onViewEscrows}
                    className="w-full py-3.5 bg-[#123B32] hover:bg-[#0D2B24] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-md shadow-[#123B32]/10 border border-[#218C68]/30 active:scale-98"
                  >
                    <Lock className="w-4 h-4 text-[#D9A441]" />
                    <span>Open Deposit Escrow ({existingEscrow.id})</span>
                  </button>
                ) : property.status === 'flagged' || property.status === 'archived' ? (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700 font-semibold text-center">
                    Applications suspended pending administrative compliance review.
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenApplication(property)}
                    className="w-full py-3.5 bg-[#123B32] hover:bg-[#0D2B24] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-md shadow-[#123B32]/10 border border-[#218C68]/30 active:scale-98"
                  >
                    <FileText className="w-4 h-4 text-[#D9A441]" />
                    <span>Apply &amp; Request Deposit Escrow</span>
                  </button>
                )}

                <p className="text-[11px] text-[#78817C] text-center leading-relaxed">
                  {existingEscrow
                    ? 'An escrow agreement is linked to this listing. Open the Escrow Console to fund or manage it.'
                    : property.status === 'flagged'
                    ? 'This property is under administrative hold and cannot accept new rental applications.'
                    : 'Submit your rental application first. Once the landlord creates escrow terms, fund the exact deposit in your Escrow Console.'}
                </p>
              </div>
            )}

            {isLandlord && (
              <div className="space-y-3">
                {onEditListing && isOwnerLandlord ? (
                  <button
                    type="button"
                    onClick={() => onEditListing(property)}
                    className="w-full py-3.5 bg-[#123B32] hover:bg-[#0D2B24] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-md"
                  >
                    <Edit3 className="w-4 h-4 text-[#D9A441]" />
                    <span>Edit Listing & Coordinates</span>
                  </button>
                ) : (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 text-center">
                    Owned by {property.landlord_name}. Editing is restricted to the listing owner wallet.
                  </div>
                )}
                <div className="p-3 rounded-xl bg-[#F8F7F2] border border-[#E4E9E4] text-[11px] text-[#78817C] text-center">
                  Tenant booking & escrow funding actions are disabled in Landlord mode.
                </div>
              </div>
            )}

            {isAdmin && (
              <div className="space-y-3">
                {onModerateProperty && (
                  <button
                    type="button"
                    disabled={moderating}
                    onClick={async () => {
                      setModerating(true);
                      try {
                        await onModerateProperty(
                          property.id,
                          property.status === 'flagged' ? 'published' : 'flagged'
                        );
                      } finally {
                        setModerating(false);
                      }
                    }}
                    className={`w-full py-3.5 font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all ${
                      property.status === 'flagged'
                        ? 'bg-[#218C68] hover:bg-[#1A7355] text-white'
                        : 'bg-rose-600 hover:bg-rose-700 text-white'
                    }`}
                  >
                    <Flag className="w-4 h-4" />
                    <span>
                      {property.status === 'flagged' ? 'Restore Listing to Active' : 'Flag Listing for Review'}
                    </span>
                  </button>
                )}
                <div className="p-3 rounded-xl bg-[#F8F7F2] border border-[#E4E9E4] text-[11px] text-[#78817C] text-center">
                  Administrator read-only audit mode. Tenant & landlord actions disabled.
                </div>
              </div>
            )}

            <div className="pt-2 text-[10px] text-[#78817C] text-center font-mono">
              Ethereum Sepolia Testnet · Dual-Party Consensus
            </div>
          </div>

          {/* Landlord Contact & Provenance Profile */}
          <div className="bg-white rounded-3xl border border-[#E4E9E4] p-6 space-y-4 text-xs shadow-xs">
            <h4 className="font-extrabold text-[#123B32] text-sm">Listing Authority & Contact</h4>

            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#123B32] text-[#D9A441] flex items-center justify-center font-bold text-sm shadow-xs border border-[#218C68]/30 font-mono">
                {property.landlord_name.charAt(0)}
              </div>
              <div>
                <div className="font-bold text-[#202824] text-sm">{property.landlord_name}</div>
                <div className="text-[11px] text-[#218C68] font-semibold flex items-center gap-1 mt-0.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#218C68]" />
                  <span>Verified Identity & Deeds Hash</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-[#E4E9E4] text-[#78817C] font-medium">
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#78817C]" />
                <span>{property.landlord_email}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[#78817C]" />
                <span>{property.landlord_phone}</span>
              </div>
              <div className="flex items-start gap-2">
                <FileText className="w-3.5 h-3.5 text-[#78817C] mt-0.5 shrink-0" />
                <span className="font-mono text-[10px] break-all text-[#202824]">
                  {property.landlord_address}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
