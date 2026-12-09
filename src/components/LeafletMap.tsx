import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { PropertyListing } from '../types/property';
import { AmenityPlace } from '../services/geo';

interface LeafletMapProps {
  properties?: PropertyListing[];
  selectedPropertyId?: string | null;
  onSelectProperty?: (id: string) => void;
  amenities?: AmenityPlace[];
  center?: [number, number];
  zoom?: number;
  interactive?: boolean;
  className?: string;
  showAmenityRadiusCircle?: boolean;
  amenityRadiusMeters?: number;
  onMapClick?: (lat: number, lng: number) => void;
  draggableMarker?: {
    lat: number;
    lng: number;
    onDragEnd: (lat: number, lng: number) => void;
  };
}

export const LeafletMap: React.FC<LeafletMapProps> = ({
  properties = [],
  selectedPropertyId,
  onSelectProperty,
  amenities = [],
  center = [-17.78, 31.07], // Harare center
  zoom = 12,
  interactive = true,
  className = 'h-full w-full',
  showAmenityRadiusCircle = false,
  amenityRadiusMeters = 3000,
  onMapClick,
  draggableMarker
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const circleLayerRef = useRef<L.Circle | null>(null);
  const draggableMarkerRef = useRef<L.Marker | null>(null);

  // 1. Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center,
      zoom,
      zoomControl: interactive,
      dragging: interactive,
      scrollWheelZoom: interactive,
      attributionControl: true
    });

    // Clean light cartographic tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = layerGroup;
    mapInstanceRef.current = map;

    if (onMapClick) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onMapClick(e.latlng.lat, e.latlng.lng);
      });
    }

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // 2. Update Map View when center/zoom changes
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.setView(center, zoom, { animate: true });
  }, [center[0], center[1], zoom]);

  // 3. Render Draggable Marker for Landlord Location Picker
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    if (draggableMarker) {
      if (draggableMarkerRef.current) {
        draggableMarkerRef.current.setLatLng([draggableMarker.lat, draggableMarker.lng]);
      } else {
        const customPinIcon = L.divIcon({
          className: 'custom-drag-pin',
          html: `
            <div style="transform: translate(-50%, -100%);">
              <div style="background-color: #123B32; color: #FFFFFF; padding: 6px 14px; border-radius: 9999px; font-weight: 700; font-size: 11px; box-shadow: 0 12px 24px -4px rgba(18, 59, 50, 0.35); border: 2px solid #D9A441; display: flex; align-items: center; gap: 5px;">
                <span style="color: #D9A441;">📍</span>
                <span>Drag to Pin Location</span>
              </div>
              <div style="width: 0; height: 0; border-left: 7px solid transparent; border-right: 7px solid transparent; border-top: 9px solid #123B32; margin: 0 auto;"></div>
            </div>
          `,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });

        const marker = L.marker([draggableMarker.lat, draggableMarker.lng], {
          draggable: true,
          icon: customPinIcon
        }).addTo(map);

        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          draggableMarker.onDragEnd(pos.lat, pos.lng);
        });

        draggableMarkerRef.current = marker;
      }
    } else if (draggableMarkerRef.current) {
      draggableMarkerRef.current.remove();
      draggableMarkerRef.current = null;
    }
  }, [draggableMarker?.lat, draggableMarker?.lng]);

  // 4. Render Property Markers & Amenity Markers
  useEffect(() => {
    if (!mapInstanceRef.current || !markersLayerRef.current) return;
    const layer = markersLayerRef.current;
    layer.clearLayers();

    // A. Property Markers
    properties.forEach((property) => {
      const isSelected = property.id === selectedPropertyId;
      const isApprox = property.location_precision === 'approximate';
      const priceLabel = `$${property.price.toLocaleString()}`;

      const iconHtml = `
        <div style="transform: translate(-50%, -50%); cursor: pointer;">
          <div style="
            background: ${isSelected ? '#123B32' : '#FFFFFF'};
            color: ${isSelected ? '#FFFFFF' : '#123B32'};
            border: 2px solid ${isSelected ? '#D9A441' : '#E4E9E4'};
            padding: 5px 10px;
            border-radius: 10px;
            font-size: 12px;
            font-weight: 800;
            white-space: nowrap;
            box-shadow: 0 6px 16px rgba(18, 59, 50, ${isSelected ? '0.35' : '0.12'});
            display: flex;
            align-items: center;
            gap: 5px;
            transition: all 0.2s ease-in-out;
          ">
            <span>${priceLabel}</span>
            ${isSelected ? '<span style="color: #D9A441; font-size: 10px;">★</span>' : ''}
            ${isApprox ? '<span style="font-size: 9px; opacity: 0.75; font-weight: 500;">(Approx)</span>' : ''}
          </div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'custom-property-pin',
        html: iconHtml,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      });

      const marker = L.marker([property.latitude, property.longitude], {
        icon: customIcon
      });

      // Polished Floating Card Popup
      const popupHtml = `
        <div style="width: 250px; overflow: hidden; font-family: 'Manrope', 'Inter', sans-serif;">
          <img src="${property.images[0]}" alt="${property.title}" style="width: 100%; height: 130px; object-fit: cover;" />
          <div style="padding: 14px;">
            <div style="font-size: 11px; color: #78817C; margin-bottom: 2px; font-weight: 500;">${property.suburb}, ${property.city}</div>
            <div style="font-size: 13px; font-weight: 700; color: #202824; margin-bottom: 6px; line-height: 1.3;">${property.title}</div>
            <div style="display: flex; justify-content: space-between; align-items: baseline;">
              <span style="font-size: 16px; font-weight: 800; color: #123B32; font-family: 'JetBrains Mono', monospace;">$${property.price} <span style="font-size: 11px; font-weight: 500; color: #78817C; font-family: sans-serif;">/mo</span></span>
              <span style="font-size: 11px; color: #78817C; font-weight: 500;">${property.bedrooms} Bed · ${property.bathrooms} Bath</span>
            </div>
            <button id="view-listing-${property.id}" style="width: 100%; margin-top: 10px; background: #123B32; color: white; font-size: 11px; font-weight: 600; padding: 8px 0; border-radius: 8px; border: none; cursor: pointer; transition: background 0.2s;">
              Inspect Property Details
            </button>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml, { maxWidth: 270 });

      marker.on('popupopen', () => {
        const btn = document.getElementById(`view-listing-${property.id}`);
        if (btn && onSelectProperty) {
          btn.onclick = () => onSelectProperty(property.id);
        }
      });

      marker.on('click', () => {
        if (onSelectProperty) {
          onSelectProperty(property.id);
        }
      });

      marker.addTo(layer);
    });

    // B. Amenity Markers (Color coded in harmony with Forest Green & Gold palette)
    amenities.forEach((amenity) => {
      let pinColor = '#218C68';
      if (amenity.category === 'education') pinColor = '#123B32';
      if (amenity.category === 'shopping') pinColor = '#D9A441';
      if (amenity.category === 'healthcare') pinColor = '#D9534F';
      if (amenity.category === 'transport') pinColor = '#E67E22';
      if (amenity.category === 'banking') pinColor = '#1B5E20';

      const amenityIconHtml = `
        <div style="transform: translate(-50%, -50%); cursor: pointer;">
          <div style="
            background: ${pinColor};
            width: 13px;
            height: 13px;
            border-radius: 50%;
            border: 2.5px solid white;
            box-shadow: 0 3px 8px rgba(18, 59, 50, 0.35);
          "></div>
        </div>
      `;

      const amIcon = L.divIcon({
        className: 'amenity-dot-pin',
        html: amenityIconHtml,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      });

      const amMarker = L.marker([amenity.lat, amenity.lng], { icon: amIcon });
      amMarker.bindPopup(`
        <div style="padding: 10px; font-size: 12px; max-width: 220px; font-family: 'Manrope', sans-serif;">
          <div style="font-weight: 700; color: #202824; margin-bottom: 2px;">${amenity.name}</div>
          <div style="font-size: 11px; color: #78817C;">${amenity.categoryLabel}</div>
          <div style="margin-top: 6px; font-size: 11px; font-weight: 700; color: #123B32;">
            ${amenity.straightDistanceMeters < 1000 ? `${amenity.straightDistanceMeters}m` : `${(amenity.straightDistanceMeters / 1000).toFixed(1)}km`} straight-line
          </div>
        </div>
      `);
      amMarker.addTo(layer);
    });

    // C. Amenity Radius Circle
    if (showAmenityRadiusCircle && properties.length > 0) {
      const targetProperty = properties.find((p) => p.id === selectedPropertyId) || properties[0];
      if (targetProperty) {
        if (circleLayerRef.current) {
          circleLayerRef.current.remove();
        }
        circleLayerRef.current = L.circle([targetProperty.latitude, targetProperty.longitude], {
          radius: amenityRadiusMeters,
          color: '#218C68',
          weight: 1.5,
          fillColor: '#218C68',
          fillOpacity: 0.05,
          dashArray: '5, 5'
        }).addTo(mapInstanceRef.current);
      }
    } else if (circleLayerRef.current) {
      circleLayerRef.current.remove();
      circleLayerRef.current = null;
    }
  }, [properties, selectedPropertyId, amenities, showAmenityRadiusCircle, amenityRadiusMeters]);

  return <div ref={mapContainerRef} className={className} />;
};
