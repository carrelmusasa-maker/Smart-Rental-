import React, { useState, useEffect } from 'react';
import { Search, MapPin, Navigation, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { LeafletMap } from './LeafletMap';
import { searchAddressGeocode, GeocodeResult } from '../services/geo';
import { LocationPrecision } from '../types/property';

interface PropertyLocationPickerProps {
  initialLat?: number;
  initialLng?: number;
  initialAddress?: string;
  initialSuburb?: string;
  initialCity?: string;
  initialPrecision?: LocationPrecision;
  onChange: (data: {
    latitude: number;
    longitude: number;
    address: string;
    suburb: string;
    city: string;
    country: string;
    location_precision: LocationPrecision;
  }) => void;
}

export const PropertyLocationPicker: React.FC<PropertyLocationPickerProps> = ({
  initialLat = -17.7554,
  initialLng = 31.0845,
  initialAddress = '',
  initialSuburb = 'Borrowdale',
  initialCity = 'Harare',
  initialPrecision = 'exact',
  onChange
}) => {
  const [lat, setLat] = useState<number>(initialLat);
  const [lng, setLng] = useState<number>(initialLng);
  const [address, setAddress] = useState<string>(initialAddress);
  const [suburb, setSuburb] = useState<string>(initialSuburb);
  const [city, setCity] = useState<string>(initialCity);
  const [country] = useState<string>('Zimbabwe');
  const [precision, setPrecision] = useState<LocationPrecision>(initialPrecision);

  // Search query & geocode suggestions
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isGeolocating, setIsGeolocating] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<boolean>(false);

  useEffect(() => {
    onChange({
      latitude: lat,
      longitude: lng,
      address,
      suburb,
      city,
      country,
      location_precision: precision
    });
  }, [lat, lng, address, suburb, city, country, precision]);

  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const results = await searchAddressGeocode(searchQuery);
        setSuggestions(results);
      } catch (e) {
        console.error(e);
      } finally {
        setIsSearching(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectSuggestion = (sugg: GeocodeResult) => {
    setLat(sugg.lat);
    setLng(sugg.lng);
    if (sugg.suburb) setSuburb(sugg.suburb);
    if (sugg.city) setCity(sugg.city);
    setAddress(sugg.displayName.split(',')[0]);
    setSuggestions([]);
    setSearchQuery('');
    setConfirmed(true);
  };

  const handleMapClick = (clickLat: number, clickLng: number) => {
    setLat(parseFloat(clickLat.toFixed(6)));
    setLng(parseFloat(clickLng.toFixed(6)));
    setConfirmed(true);
  };

  const handleMarkerDragEnd = (dragLat: number, dragLng: number) => {
    setLat(parseFloat(dragLat.toFixed(6)));
    setLng(parseFloat(dragLng.toFixed(6)));
    setConfirmed(true);
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is not supported on this device.');
      return;
    }

    setIsGeolocating(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsGeolocating(false);
        const userLat = parseFloat(pos.coords.latitude.toFixed(6));
        const userLng = parseFloat(pos.coords.longitude.toFixed(6));
        setLat(userLat);
        setLng(userLng);
        setConfirmed(true);
      },
      (err) => {
        setIsGeolocating(false);
        setGeoError(`Location access denied or unavailable: ${err.message}`);
      },
      { timeout: 8000 }
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. Address Search & Geocoding Bar */}
      <div className="relative">
        <label className="block text-xs font-bold text-[#202824] uppercase tracking-wider mb-2 font-mono">
          Step 1: Search Address, Suburb or Landmark
        </label>
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[#78817C] absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search e.g. Borrowdale Brooke, Avondale, Sam Levy's Village..."
            className="w-full pl-10 pr-24 py-3 text-xs sm:text-sm bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#123B32]/10 focus:border-[#123B32] transition-all"
          />
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={isGeolocating}
            className="absolute right-2.5 text-xs text-[#123B32] hover:text-[#0D2B24] font-semibold flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-[#218C68]/30 transition-colors"
          >
            {isGeolocating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5 text-[#218C68]" />}
            <span>GPS</span>
          </button>
        </div>

        {/* Suggestion Dropdown */}
        {suggestions.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-[#E4E9E4] rounded-xl shadow-xl z-50 overflow-hidden max-h-56 overflow-y-auto">
            {suggestions.map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelectSuggestion(s)}
                className="w-full text-left px-4 py-2.5 text-xs hover:bg-[#F8F7F2] flex items-start gap-2.5 border-b border-[#E4E9E4]/60 last:border-0 transition-colors"
              >
                <MapPin className="w-4 h-4 text-[#218C68] mt-0.5 shrink-0" />
                <div>
                  <div className="font-bold text-[#202824]">{s.displayName.split(',')[0]}</div>
                  <div className="text-[#78817C] text-[11px] truncate">{s.displayName}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        {geoError && (
          <div className="mt-1.5 text-xs text-rose-600 flex items-center gap-1.5 font-medium">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{geoError}</span>
          </div>
        )}
      </div>

      {/* 2. Interactive Map Container with Drag Pin */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-bold text-[#202824] uppercase tracking-wider font-mono">
            Step 2: Click to place or drag marker to refine position
          </label>
          <span className="text-[11px] text-[#78817C] font-mono">
            Lat: {lat.toFixed(5)} · Lng: {lng.toFixed(5)}
          </span>
        </div>

        <div className="h-72 w-full rounded-2xl overflow-hidden border border-[#E4E9E4] relative shadow-inner">
          <LeafletMap
            center={[lat, lng]}
            zoom={14}
            onMapClick={handleMapClick}
            draggableMarker={{
              lat,
              lng,
              onDragEnd: handleMarkerDragEnd
            }}
          />
        </div>
      </div>

      {/* 3. Address & Coordinate Form Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 bg-[#F8F7F2] p-4 rounded-2xl border border-[#E4E9E4]">
        <div>
          <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Street Address</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="e.g. 42 Kingsmead Road"
            className="w-full px-3 py-2 text-xs bg-white border border-[#E4E9E4] rounded-xl focus:ring-1 focus:ring-[#123B32]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Suburb</label>
          <input
            type="text"
            value={suburb}
            onChange={(e) => setSuburb(e.target.value)}
            placeholder="e.g. Borrowdale"
            className="w-full px-3 py-2 text-xs bg-white border border-[#E4E9E4] rounded-xl focus:ring-1 focus:ring-[#123B32]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">City</label>
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Harare"
            className="w-full px-3 py-2 text-xs bg-white border border-[#E4E9E4] rounded-xl focus:ring-1 focus:ring-[#123B32]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Marker Privacy</label>
          <select
            value={precision}
            onChange={(e) => setPrecision(e.target.value as LocationPrecision)}
            className="w-full px-3 py-2 text-xs bg-white border border-[#E4E9E4] rounded-xl focus:ring-1 focus:ring-[#123B32]"
          >
            <option value="exact">Exact Public Marker</option>
            <option value="approximate">Approximate Area (~200m)</option>
          </select>
        </div>
      </div>

      {/* 4. Confirmation Banner */}
      <div className="p-3.5 bg-emerald-50/70 border border-[#218C68]/30 rounded-xl flex items-start gap-2.5">
        <CheckCircle2 className="w-4 h-4 text-[#218C68] mt-0.5 shrink-0" />
        <div className="text-xs text-[#123B32]">
          <span className="font-bold block">Property location selected.</span>
          <span>Confirm that the marker represents the correct location before publishing.</span>
        </div>
      </div>
    </div>
  );
};
