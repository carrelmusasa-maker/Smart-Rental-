import React, { useState, useEffect } from 'react';
import { Compass, GraduationCap, ShoppingBag, HeartPulse, Bus, Landmark, Utensils, Dumbbell, Car } from 'lucide-react';
import { findNearbyAmenities, AmenityPlace, AMENITY_CATEGORIES, formatDistance } from '../services/geo';
import { Coordinates } from '../services/geo';

interface NearbyPlacesSectionProps {
  propertyLocation: Coordinates;
  propertyTitle: string;
  onSelectAmenity?: (amenity: AmenityPlace) => void;
}

export const NearbyPlacesSection: React.FC<NearbyPlacesSectionProps> = ({
  propertyLocation,
  propertyTitle,
  onSelectAmenity
}) => {
  const [radiusMeters, setRadiusMeters] = useState<number>(3000);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [amenities, setAmenities] = useState<AmenityPlace[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const radiusOptions = [
    { label: '500 m', value: 500 },
    { label: '1 km', value: 1000 },
    { label: '3 km', value: 3000 },
    { label: '5 km', value: 5000 },
    { label: '10 km', value: 10000 }
  ];

  useEffect(() => {
    let isCancelled = false;
    setLoading(true);

    findNearbyAmenities(propertyLocation, radiusMeters, selectedCategory).then((places) => {
      if (!isCancelled) {
        setAmenities(places);
        setLoading(false);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [propertyLocation.lat, propertyLocation.lng, radiusMeters, selectedCategory]);

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'education': return <GraduationCap className="w-4 h-4 text-[#123B32]" />;
      case 'shopping': return <ShoppingBag className="w-4 h-4 text-[#D9A441]" />;
      case 'healthcare': return <HeartPulse className="w-4 h-4 text-rose-600" />;
      case 'transport': return <Bus className="w-4 h-4 text-amber-600" />;
      case 'banking': return <Landmark className="w-4 h-4 text-[#218C68]" />;
      case 'food': return <Utensils className="w-4 h-4 text-orange-600" />;
      case 'fitness': return <Dumbbell className="w-4 h-4 text-[#123B32]" />;
      default: return <Compass className="w-4 h-4 text-[#78817C]" />;
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E4E9E4] p-6 space-y-5 shadow-xs">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E9E4] pb-4">
        <div>
          <h3 className="font-bold text-[#202824] text-base tracking-tight">
            Neighborhood Convenience & Nearby Amenities
          </h3>
          <p className="text-xs text-[#78817C] mt-0.5">
            Geospatial calculations from property coordinates ({propertyLocation.lat.toFixed(4)}, {propertyLocation.lng.toFixed(4)})
          </p>
        </div>

        {/* Radius Segmented Controls */}
        <div className="flex items-center gap-1 p-1 bg-[#F8F7F2] rounded-xl border border-[#E4E9E4] shrink-0">
          <span className="text-[11px] font-semibold text-[#78817C] px-2.5">Radius:</span>
          {radiusOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setRadiusMeters(opt.value)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                radiusMeters === opt.value
                  ? 'bg-[#123B32] text-white shadow-xs'
                  : 'text-[#78817C] hover:text-[#202824]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {AMENITY_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 border ${
              selectedCategory === cat.id
                ? 'bg-[#123B32] text-white border-[#123B32] shadow-xs'
                : 'bg-[#F8F7F2] text-[#202824] border-[#E4E9E4] hover:bg-white'
            }`}
          >
            <span>{cat.label}</span>
          </button>
        ))}
      </div>

      {/* Places List */}
      {loading ? (
        <div className="py-10 text-center text-xs text-[#78817C] font-medium">
          Evaluating geospatial distances via OpenStreetMap road network...
        </div>
      ) : amenities.length === 0 ? (
        <div className="py-10 text-center bg-[#F8F7F2] rounded-xl border border-dashed border-[#E4E9E4] p-5">
          <p className="text-xs font-semibold text-[#202824]">No amenities discovered within {formatDistance(radiusMeters)}</p>
          <p className="text-[11px] text-[#78817C] mt-1">Try expanding the search radius to 5 km or 10 km.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {amenities.map((item) => (
            <div
              key={item.id}
              onClick={() => onSelectAmenity && onSelectAmenity(item)}
              className="p-3.5 rounded-xl border border-[#E4E9E4] hover:border-[#218C68] hover:bg-[#F8F7F2]/50 transition-all flex items-start justify-between gap-3 group cursor-pointer"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-[#F8F7F2] group-hover:bg-white transition-colors border border-[#E4E9E4]/60 shrink-0">
                  {getCategoryIcon(item.category)}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#202824] truncate group-hover:text-[#123B32]">
                    {item.name}
                  </div>
                  <div className="text-[11px] text-[#78817C] truncate mt-0.5">
                    {item.categoryLabel} {item.address && `· ${item.address}`}
                  </div>
                </div>
              </div>

              {/* Honest Distance Breakdown: Straight-Line vs Road Driving */}
              <div className="text-right shrink-0">
                <div className="text-xs font-bold text-[#123B32] font-mono">
                  {formatDistance(item.straightDistanceMeters)}
                </div>
                <div className="text-[10px] text-[#78817C] flex items-center justify-end gap-1 mt-0.5">
                  <Car className="w-3 h-3 text-[#218C68]" />
                  <span>~{item.estimatedTravelMinutes} min drive</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Honest Disclaimer */}
      <div className="pt-3 text-[11px] text-[#78817C] flex items-center justify-between border-t border-[#E4E9E4]">
        <span>Distances: Straight-line (Haversine) + OSRM road travel model.</span>
        <span className="font-medium text-[#123B32]">OpenStreetMap Overpass Engine</span>
      </div>
    </div>
  );
};
