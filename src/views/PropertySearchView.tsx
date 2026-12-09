import React, { useState, useMemo, useEffect } from 'react';
import { Search, Grid, List, Map as MapIcon, Columns, Layers } from 'lucide-react';
import { PropertyListing } from '../types/property';
import { PropertyCard } from '../components/PropertyCard';
import { LeafletMap } from '../components/LeafletMap';

type ViewMode = 'grid' | 'list' | 'map' | 'split';

interface PropertySearchViewProps {
  properties: PropertyListing[];
  currentRole: 'tenant' | 'landlord' | 'admin';
  onSelectProperty: (id: string) => void;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onToggleCompare: (id: string, e: React.MouseEvent) => void;
  favoritedIds: string[];
  comparingIds: string[];
  onOpenComparison: () => void;
  initialFilters?: { search?: string; city?: string; category?: string };
}

export const PropertySearchView: React.FC<PropertySearchViewProps> = ({
  properties,
  currentRole,
  onSelectProperty,
  onToggleFavorite,
  onToggleCompare,
  favoritedIds,
  comparingIds,
  onOpenComparison,
  initialFilters
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [searchQuery, setSearchQuery] = useState(initialFilters?.search || '');
  const [selectedCity, setSelectedCity] = useState(initialFilters?.city || 'all');
  const [selectedCategory, setSelectedCategory] = useState(initialFilters?.category || 'all');
  const [selectedBedrooms, setSelectedBedrooms] = useState<string>('all');
  const [maxPrice, setMaxPrice] = useState<number>(5000);
  const [selectedFurnishing] = useState<string>('all');
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [hoveredPropertyId, setHoveredPropertyId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc'>('newest');

  const isTenant = currentRole === 'tenant';

  useEffect(() => {
    if (initialFilters) {
      if (initialFilters.search !== undefined) setSearchQuery(initialFilters.search);
      if (initialFilters.city !== undefined) setSelectedCity(initialFilters.city);
      if (initialFilters.category !== undefined) setSelectedCategory(initialFilters.category);
    }
  }, [initialFilters]);

  const filterFeaturesList = [
    'Prolific Borehole',
    'Solar Backup System',
    'Swimming Pool',
    'Electric Perimeter Fence',
    'Walled & Gated'
  ];

  const toggleFeatureFilter = (feature: string) => {
    if (selectedFeatures.includes(feature)) {
      setSelectedFeatures(selectedFeatures.filter((f) => f !== feature));
    } else {
      setSelectedFeatures([...selectedFeatures, feature]);
    }
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setSelectedCity('all');
    setSelectedCategory('all');
    setSelectedBedrooms('all');
    setMaxPrice(5000);
    setSelectedFeatures([]);
  };

  const filteredProperties = useMemo(() => {
    const result = properties.filter((p) => {
      // Tenants should not see flagged properties
      if (isTenant && p.status === 'flagged') {
        return false;
      }
      if (selectedCity !== 'all' && p.city.toLowerCase() !== selectedCity.toLowerCase()) {
        return false;
      }
      if (selectedCategory !== 'all' && p.category.toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }
      if (selectedBedrooms !== 'all' && p.bedrooms < Number(selectedBedrooms)) {
        return false;
      }
      if (p.price > maxPrice) {
        return false;
      }
      if (selectedFurnishing !== 'all' && p.furnishing.toLowerCase() !== selectedFurnishing.toLowerCase()) {
        return false;
      }
      if (selectedFeatures.length > 0) {
        const hasAllFeatures = selectedFeatures.every((f) =>
          p.features.some((item) => item.toLowerCase().includes(f.toLowerCase().replace('system', '').trim()))
        );
        if (!hasAllFeatures) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = p.title.toLowerCase().includes(q);
        const matchSuburb = p.suburb.toLowerCase().includes(q);
        const matchCity = p.city.toLowerCase().includes(q);
        const matchAddress = p.address.toLowerCase().includes(q);
        if (!matchTitle && !matchSuburb && !matchCity && !matchAddress) {
          return false;
        }
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      result.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price_desc') {
      result.sort((a, b) => b.price - a.price);
    } else {
      result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }

    return result;
  }, [properties, isTenant, selectedCity, selectedCategory, selectedBedrooms, maxPrice, selectedFurnishing, selectedFeatures, searchQuery, sortBy]);

  const activeCenter = useMemo<[number, number]>(() => {
    if (selectedPropertyId) {
      const active = properties.find((p) => p.id === selectedPropertyId);
      if (active) return [active.latitude, active.longitude];
    }
    if (filteredProperties.length > 0) {
      return [filteredProperties[0].latitude, filteredProperties[0].longitude];
    }
    return [-17.78, 31.07];
  }, [selectedPropertyId, filteredProperties, properties]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {!isTenant && (
        <div className="bg-white rounded-2xl border border-[#E4E9E4] px-4 py-3 text-xs text-[#78817C] flex items-center justify-between">
          <span>
            Viewing Property Directory in <strong className="text-[#123B32] capitalize">{currentRole === 'admin' ? 'Administrator Audit' : 'Landlord Market Preview'}</strong> mode. Tenant bookmark & comparison tools are hidden.
          </span>
        </div>
      )}

      {/* Search & Filter Header Bar */}
      <div className="bg-white rounded-3xl border border-[#E4E9E4] p-5 space-y-4 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          {/* Main Search Input */}
          <div className="sm:col-span-5 relative flex items-center">
            <Search className="w-4 h-4 text-[#78817C] absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search suburb, street, or keyword (Borrowdale, Avondale, solar...)"
              className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#123B32] text-[#202824]"
            />
          </div>

          {/* City */}
          <div className="sm:col-span-2">
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="w-full px-3 py-2.5 text-xs bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:outline-none text-[#202824] font-medium"
            >
              <option value="all">All Cities</option>
              <option value="Harare">Harare</option>
              <option value="Bulawayo">Bulawayo</option>
            </select>
          </div>

          {/* Category */}
          <div className="sm:col-span-2">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2.5 text-xs bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:outline-none text-[#202824] font-medium"
            >
              <option value="all">All Types</option>
              <option value="House">House</option>
              <option value="Townhouse">Townhouse</option>
              <option value="Apartment">Apartment</option>
              <option value="Cottage">Cottage</option>
            </select>
          </div>

          {/* Bedrooms */}
          <div className="sm:col-span-1">
            <select
              value={selectedBedrooms}
              onChange={(e) => setSelectedBedrooms(e.target.value)}
              className="w-full px-2.5 py-2.5 text-xs bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:outline-none text-[#202824] font-medium"
            >
              <option value="all">Beds</option>
              <option value="1">1+ Bed</option>
              <option value="2">2+ Bed</option>
              <option value="3">3+ Bed</option>
              <option value="4">4+ Bed</option>
            </select>
          </div>

          {/* Sort By */}
          <div className="sm:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="w-full px-3 py-2.5 text-xs bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:outline-none text-[#202824] font-medium"
            >
              <option value="newest">Sort: Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Second Filter Strip: Max Price Slider & Feature Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E4E9E4] text-xs">
          {/* Max Price Slider */}
          <div className="flex items-center gap-2.5 text-[#202824]">
            <span className="font-bold text-[#78817C] text-[11px] font-mono">Max Rent:</span>
            <input
              type="range"
              min="500"
              max="5000"
              step="50"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-28 sm:w-36 accent-[#123B32] cursor-pointer"
            />
            <span className="font-mono font-extrabold text-[#123B32]">${maxPrice.toLocaleString()}</span>
          </div>

          {/* Feature Filter Buttons */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {filterFeaturesList.map((feat) => {
              const active = selectedFeatures.includes(feat);
              return (
                <button
                  key={feat}
                  type="button"
                  onClick={() => toggleFeatureFilter(feat)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all border ${
                    active
                      ? 'bg-[#123B32] text-white border-[#123B32] shadow-xs'
                      : 'bg-[#F8F7F2] text-[#202824] border-[#E4E9E4] hover:bg-white'
                  }`}
                >
                  {feat.replace('System', '').replace('Perimeter', '')}
                </button>
              );
            })}

            {(selectedCity !== 'all' || selectedCategory !== 'all' || selectedFeatures.length > 0 || searchQuery || selectedBedrooms !== 'all' || maxPrice < 5000) && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-[11px] text-[#218C68] hover:underline font-bold px-2"
              >
                Reset
              </button>
            )}
          </div>

          {/* View Mode Switcher */}
          <div className="flex items-center gap-1 bg-[#F8F7F2] p-1 rounded-xl border border-[#E4E9E4] shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'split' ? 'bg-[#123B32] text-white shadow-xs' : 'text-[#78817C] hover:text-[#202824]'
              }`}
              title="Split View (Map + Cards)"
            >
              <Columns className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'grid' ? 'bg-[#123B32] text-white shadow-xs' : 'text-[#78817C] hover:text-[#202824]'
              }`}
              title="Grid View"
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'list' ? 'bg-[#123B32] text-white shadow-xs' : 'text-[#78817C] hover:text-[#202824]'
              }`}
              title="List View"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'map' ? 'bg-[#123B32] text-white shadow-xs' : 'text-[#78817C] hover:text-[#202824]'
              }`}
              title="Full Map View"
            >
              <MapIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Results Container */}
      <div className="space-y-4">
        {/* Results Counter */}
        <div className="flex items-center justify-between text-xs text-[#78817C] px-1 font-medium">
          <div>
            Showing <strong className="text-[#202824] font-bold">{filteredProperties.length}</strong> verified properties
          </div>
          {isTenant && comparingIds.length > 0 && (
            <div className="text-[#123B32] font-bold flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#D9A441]"></span>
              <span>{comparingIds.length} properties in comparison</span>
            </div>
          )}
        </div>

        {/* A. SPLIT VIEW */}
        {viewMode === 'split' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-250px)] min-h-[580px]">
            <div className="lg:col-span-6 overflow-y-auto pr-1.5 space-y-4">
              {filteredProperties.length === 0 ? (
                <div className="p-10 text-center bg-white rounded-3xl border border-[#E4E9E4]">
                  <p className="text-xs text-[#78817C]">No properties match the selected criteria.</p>
                  <button type="button" onClick={clearAllFilters} className="mt-2 text-xs text-[#218C68] font-bold">
                    Clear active filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {filteredProperties.map((p) => (
                    <PropertyCard
                      key={p.id}
                      property={p}
                      isSelected={selectedPropertyId === p.id}
                      isFavorited={isTenant && favoritedIds.includes(p.id)}
                      isComparing={isTenant && comparingIds.includes(p.id)}
                      onSelect={(id) => {
                        setSelectedPropertyId(id);
                        onSelectProperty(id);
                      }}
                      onToggleFavorite={isTenant ? onToggleFavorite : undefined}
                      onToggleCompare={isTenant ? onToggleCompare : undefined}
                      onCardHover={setHoveredPropertyId}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 rounded-3xl overflow-hidden border border-[#E4E9E4] shadow-sm relative h-full">
              <LeafletMap
                properties={filteredProperties}
                selectedPropertyId={hoveredPropertyId || selectedPropertyId}
                onSelectProperty={(id) => {
                  setSelectedPropertyId(id);
                  onSelectProperty(id);
                }}
                center={activeCenter}
                zoom={13}
              />
            </div>
          </div>
        )}

        {/* B. GRID VIEW */}
        {viewMode === 'grid' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredProperties.map((p) => (
              <PropertyCard
                key={p.id}
                property={p}
                isSelected={selectedPropertyId === p.id}
                isFavorited={isTenant && favoritedIds.includes(p.id)}
                isComparing={isTenant && comparingIds.includes(p.id)}
                onSelect={onSelectProperty}
                onToggleFavorite={isTenant ? onToggleFavorite : undefined}
                onToggleCompare={isTenant ? onToggleCompare : undefined}
              />
            ))}
          </div>
        )}

        {/* C. LIST VIEW */}
        {viewMode === 'list' && (
          <div className="space-y-3.5">
            {filteredProperties.map((p) => (
              <div
                key={p.id}
                onClick={() => onSelectProperty(p.id)}
                className="bg-white p-5 rounded-2xl border border-[#E4E9E4] hover:border-[#218C68] hover:shadow-md transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-center gap-4">
                  <img src={p.images[0]} alt={p.title} className="w-28 h-20 object-cover rounded-xl shrink-0 border border-[#E4E9E4]" />
                  <div>
                    <div className="text-xs text-[#78817C] font-medium">{p.category} · {p.suburb}, {p.city}</div>
                    <h3 className="font-bold text-[#202824] text-sm mt-0.5">{p.title}</h3>
                    <div className="text-xs text-[#78817C] mt-1.5 flex items-center gap-3">
                      <span>{p.bedrooms} Beds</span>
                      <span>·</span>
                      <span>{p.bathrooms} Baths</span>
                      <span>·</span>
                      <span className="font-mono text-[#218C68] font-bold">Sepolia Anchored</span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-lg font-mono font-extrabold text-[#123B32]">
                    ${p.price.toLocaleString()} <span className="text-xs text-[#78817C] font-normal font-sans">/mo</span>
                  </div>
                  <div className="text-xs text-[#78817C] font-mono mt-0.5">Deposit: ${p.deposit_amount}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* D. FULL MAP VIEW */}
        {viewMode === 'map' && (
          <div className="h-[calc(100vh-250px)] rounded-3xl overflow-hidden border border-[#E4E9E4] shadow-sm">
            <LeafletMap
              properties={filteredProperties}
              selectedPropertyId={selectedPropertyId}
              onSelectProperty={(id) => {
                setSelectedPropertyId(id);
                onSelectProperty(id);
              }}
              center={activeCenter}
              zoom={13}
            />
          </div>
        )}
      </div>

      {/* Floating Comparison Tray (Tenant Only) */}
      {isTenant && comparingIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#123B32] text-white px-6 py-3.5 rounded-full shadow-2xl border border-[#218C68]/40 flex items-center gap-4 animate-in fade-in slide-in-from-bottom-4">
          <div className="flex items-center gap-2 text-xs">
            <Layers className="w-4 h-4 text-[#D9A441]" />
            <span className="font-bold">{comparingIds.length} properties in comparison</span>
          </div>

          <button
            type="button"
            onClick={onOpenComparison}
            className="px-4 py-2 bg-[#218C68] hover:bg-[#1A7355] text-white text-xs font-bold rounded-full transition-colors shadow-xs"
          >
            Open Side-by-Side View
          </button>
        </div>
      )}
    </div>
  );
};
