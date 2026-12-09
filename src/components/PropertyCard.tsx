import React from 'react';
import { Heart, MapPin, ShieldCheck, Layers, Bed, Bath, ArrowUpRight, Sparkles } from 'lucide-react';
import { PropertyListing } from '../types/property';

interface PropertyCardProps {
  property: PropertyListing;
  isSelected?: boolean;
  isFavorited?: boolean;
  isComparing?: boolean;
  onSelect: (id: string) => void;
  onToggleFavorite?: (id: string, e: React.MouseEvent) => void;
  onToggleCompare?: (id: string, e: React.MouseEvent) => void;
  onCardHover?: (id: string | null) => void;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  isSelected = false,
  isFavorited = false,
  isComparing = false,
  onSelect,
  onToggleFavorite,
  onToggleCompare,
  onCardHover
}) => {
  return (
    <div
      onClick={() => onSelect(property.id)}
      onMouseEnter={() => onCardHover && onCardHover(property.id)}
      onMouseLeave={() => onCardHover && onCardHover(null)}
      className={`group bg-white rounded-2xl overflow-hidden border transition-all duration-300 cursor-pointer flex flex-col ${
        isSelected
          ? 'border-[#218C68] ring-2 ring-[#218C68]/20 shadow-lg'
          : 'border-[#E4E9E4] hover:border-[#218C68]/60 hover:shadow-xl hover:shadow-[#123B32]/5'
      }`}
    >
      {/* Property Thumbnail with Controls */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F8F7F2]">
        <img
          src={property.images[0]}
          alt={property.title}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover group-hover:scale-103 transition-transform duration-700 ease-out"
        />

        {/* Top Control Bar on Image */}
        <div className="absolute top-3 inset-x-3 flex items-center justify-between pointer-events-none">
          {/* Subtle Blockchain Provenance Marker */}
          {property.blockchain_status === 'registered' ? (
            <div className="pointer-events-auto bg-[#123B32]/95 backdrop-blur-md text-white text-[11px] font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1.5 shadow-sm border border-[#218C68]/30">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D9A441]" />
              <span>On-Chain Anchored</span>
            </div>
          ) : (
            <div className="pointer-events-auto bg-[#202824]/80 backdrop-blur-md text-amber-200 text-[11px] font-medium px-2 py-0.5 rounded-lg">
              Draft
            </div>
          )}

          {/* Action Buttons: Compare & Favorite */}
          <div className="flex items-center gap-1.5 pointer-events-auto">
            {onToggleCompare && (
              <button
                type="button"
                onClick={(e) => onToggleCompare(property.id, e)}
                title="Add to comparison"
                className={`p-2 rounded-xl backdrop-blur-md transition-colors ${
                  isComparing
                    ? 'bg-[#123B32] text-white shadow-xs'
                    : 'bg-white/90 text-[#202824] hover:bg-white shadow-xs'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
              </button>
            )}

            {onToggleFavorite && (
              <button
                type="button"
                onClick={(e) => onToggleFavorite(property.id, e)}
                title="Save property"
                className={`p-2 rounded-xl backdrop-blur-md transition-colors ${
                  isFavorited
                    ? 'bg-rose-50 text-rose-600 shadow-xs'
                    : 'bg-white/90 text-[#202824] hover:bg-white shadow-xs'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isFavorited ? 'fill-rose-600' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {/* Location Precision Tag */}
        <div className="absolute bottom-2.5 left-3 pointer-events-none">
          <div className="bg-[#123B32]/80 backdrop-blur-sm text-white/90 text-[10px] px-2.5 py-0.5 rounded-md font-mono tracking-wide">
            {property.location_precision === 'exact' ? 'Exact Coordinate Marker' : 'Approximate Area'}
          </div>
        </div>
      </div>

      {/* Property Details */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Metadata Row (Clean unboxed text with subtle separators) */}
          <div className="flex items-center gap-1.5 text-xs text-[#78817C] font-medium mb-1.5">
            <span>{property.category}</span>
            <span aria-hidden="true">·</span>
            <span>{property.suburb}, {property.city}</span>
            <span aria-hidden="true">·</span>
            <span>{property.furnishing}</span>
          </div>

          {/* Title */}
          <h3 className="font-bold text-[#202824] group-hover:text-[#123B32] transition-colors line-clamp-1 text-base tracking-tight">
            {property.title}
          </h3>

          {/* Key Specs */}
          <div className="flex items-center gap-4 text-xs text-[#78817C] mt-3">
            <span className="flex items-center gap-1 font-medium text-[#202824]">
              <Bed className="w-3.5 h-3.5 text-[#218C68]" />
              <span>{property.bedrooms} Beds</span>
            </span>
            <span className="flex items-center gap-1 font-medium text-[#202824]">
              <Bath className="w-3.5 h-3.5 text-[#218C68]" />
              <span>{property.bathrooms} Baths</span>
            </span>
            {property.features.includes('Prolific Borehole') && (
              <span className="text-[#218C68] font-medium truncate flex items-center gap-0.5">
                💧 Borehole
              </span>
            )}
            {property.features.some((f) => f.includes('Solar')) && (
              <span className="text-[#D9A441] font-medium truncate flex items-center gap-0.5">
                ☀️ Solar
              </span>
            )}
          </div>
        </div>

        {/* Price & Primary CTA Strip */}
        <div className="mt-4 pt-3.5 border-t border-[#E4E9E4] flex items-center justify-between">
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-xl font-extrabold text-[#123B32] font-mono tabular-nums">
                ${property.price.toLocaleString()}
              </span>
              <span className="text-xs text-[#78817C]">/month</span>
            </div>
            <div className="text-[11px] text-[#78817C] font-mono">
              Deposit: ${property.deposit_amount.toLocaleString()} USD
            </div>
          </div>

          <div className="flex items-center text-xs font-semibold text-[#218C68] group-hover:text-[#123B32] group-hover:translate-x-0.5 transition-all">
            <span>Inspect</span>
            <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
          </div>
        </div>
      </div>
    </div>
  );
};
