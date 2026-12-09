import React, { useState, useEffect } from 'react';
import { X, Layers, Car, Navigation, ShieldCheck } from 'lucide-react';
import { PropertyListing } from '../types/property';
import { calculateHaversineDistance, formatDistance, getRoadRouting, RouteResult } from '../services/geo';

interface PropertyComparisonModalProps {
  properties: PropertyListing[];
  onClose: () => void;
  onRemoveProperty: (id: string) => void;
}

export const PropertyComparisonModal: React.FC<PropertyComparisonModalProps> = ({
  properties,
  onClose,
  onRemoveProperty
}) => {
  const [referenceIndex, setReferenceIndex] = useState<number>(0);
  const [roadRoutes, setRoadRoutes] = useState<Record<string, RouteResult>>({});
  const [loadingRoutes, setLoadingRoutes] = useState<boolean>(false);

  const refProp = properties[referenceIndex] || properties[0];

  useEffect(() => {
    if (!refProp || properties.length < 2) return;

    let isCurrent = true;
    setLoadingRoutes(true);

    const fetchAllRoadRoutes = async () => {
      const routes: Record<string, RouteResult> = {};
      for (let i = 0; i < properties.length; i++) {
        if (i === referenceIndex) continue;
        const target = properties[i];
        const route = await getRoadRouting(
          { lat: refProp.latitude, lng: refProp.longitude },
          { lat: target.latitude, lng: target.longitude }
        );
        routes[target.id] = route;
      }

      if (isCurrent) {
        setRoadRoutes(routes);
        setLoadingRoutes(false);
      }
    };

    fetchAllRoadRoutes();

    return () => {
      isCurrent = false;
    };
  }, [referenceIndex, properties.length]);

  if (properties.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#123B32]/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-[#E4E9E4]">
        {/* Header */}
        <div className="p-6 border-b border-[#E4E9E4] flex items-center justify-between bg-[#F8F7F2]/80">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-[#123B32] text-[#D9A441] rounded-xl shadow-xs">
                <Layers className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-bold text-[#123B32]">
                Geospatial & Rental Deposit Comparison
              </h2>
            </div>
            <p className="text-xs text-[#78817C] mt-1">
              Comparing {properties.length} selected listings against reference property:{' '}
              <span className="font-semibold text-[#202824]">{refProp?.title}</span>
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-[#78817C] hover:text-[#202824] rounded-xl hover:bg-[#E4E9E4]/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Comparison Matrix Table */}
        <div className="flex-1 overflow-x-auto p-6">
          <div className="min-w-[700px]">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className="p-3 text-left text-xs font-bold text-[#78817C] uppercase tracking-wider w-44 font-mono">
                    Listing Property
                  </th>
                  {properties.map((prop, idx) => (
                    <th key={prop.id} className="p-3 text-left min-w-[220px]">
                      <div className="relative group">
                        <button
                          onClick={() => onRemoveProperty(prop.id)}
                          className="absolute -top-2 -right-2 p-1.5 bg-white border border-[#E4E9E4] text-[#78817C] hover:text-rose-600 rounded-full shadow-sm transition-colors"
                          title="Remove from comparison"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                        <img
                          src={prop.images[0]}
                          alt={prop.title}
                          className="w-full h-28 object-cover rounded-xl mb-2.5 border border-[#E4E9E4]"
                        />
                        <div className="font-bold text-[#202824] text-xs line-clamp-1">{prop.title}</div>
                        <div className="text-[11px] text-[#78817C]">{prop.suburb}, {prop.city}</div>
                        {idx === referenceIndex ? (
                          <span className="inline-block mt-1.5 text-[10px] font-bold text-[#123B32] bg-emerald-50 border border-[#218C68]/30 px-2 py-0.5 rounded-md">
                            Reference Base
                          </span>
                        ) : (
                          <button
                            onClick={() => setReferenceIndex(idx)}
                            className="inline-block mt-1.5 text-[10px] text-[#218C68] hover:text-[#123B32] font-semibold underline"
                          >
                            Set as Reference
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E9E4] text-xs">
                {/* Monthly Rent */}
                <tr>
                  <td className="p-3.5 font-bold text-[#78817C]">Monthly Rent</td>
                  {properties.map((p) => (
                    <td key={p.id} className="p-3.5 font-mono font-extrabold text-[#123B32] text-sm">
                      ${p.price.toLocaleString()} <span className="text-xs font-normal text-[#78817C]">/mo</span>
                    </td>
                  ))}
                </tr>

                {/* Rental Deposit */}
                <tr>
                  <td className="p-3.5 font-bold text-[#78817C]">Escrow Deposit</td>
                  {properties.map((p) => (
                    <td key={p.id} className="p-3.5 font-mono font-semibold text-[#202824]">
                      ${p.deposit_amount.toLocaleString()} USD
                    </td>
                  ))}
                </tr>

                {/* Straight-line Distance */}
                <tr className="bg-[#F8F7F2]/70">
                  <td className="p-3.5 font-bold text-[#123B32]">
                    Straight-Line Distance
                    <span className="block text-[10px] font-normal text-[#78817C]">Haversine Calculation</span>
                  </td>
                  {properties.map((p, idx) => {
                    if (idx === referenceIndex) {
                      return <td key={p.id} className="p-3.5 font-mono text-[#78817C]">0 m (Reference)</td>;
                    }
                    const straightDist = calculateHaversineDistance(
                      { lat: refProp.latitude, lng: refProp.longitude },
                      { lat: p.latitude, lng: p.longitude }
                    );
                    return (
                      <td key={p.id} className="p-3.5 font-mono font-bold text-[#123B32]">
                        {formatDistance(straightDist)}
                      </td>
                    );
                  })}
                </tr>

                {/* Road Driving Distance & ETA */}
                <tr className="bg-[#F8F7F2]/70">
                  <td className="p-3.5 font-bold text-[#218C68]">
                    Road Distance & ETA
                    <span className="block text-[10px] font-normal text-[#78817C]">OSRM Network Model</span>
                  </td>
                  {properties.map((p, idx) => {
                    if (idx === referenceIndex) {
                      return <td key={p.id} className="p-3.5 font-mono text-[#78817C]">—</td>;
                    }
                    const route = roadRoutes[p.id];
                    if (loadingRoutes || !route) {
                      return <td key={p.id} className="p-3.5 text-[11px] text-[#78817C]">Calculating route...</td>;
                    }
                    return (
                      <td key={p.id} className="p-3.5">
                        <div className="font-mono font-bold text-[#218C68]">
                          {formatDistance(route.distanceMeters)}
                        </div>
                        <div className="text-[11px] text-[#78817C] flex items-center gap-1 mt-0.5">
                          <Car className="w-3 h-3 text-[#218C68]" />
                          <span>~{Math.round(route.durationSeconds / 60)} mins driving</span>
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* Bedrooms & Bathrooms */}
                <tr>
                  <td className="p-3.5 font-bold text-[#78817C]">Bedrooms & Baths</td>
                  {properties.map((p) => (
                    <td key={p.id} className="p-3.5 text-[#202824] font-medium">
                      {p.bedrooms} Beds · {p.bathrooms} Baths ({p.area_sqm} m²)
                    </td>
                  ))}
                </tr>

                {/* Furnishing */}
                <tr>
                  <td className="p-3.5 font-bold text-[#78817C]">Furnishing Status</td>
                  {properties.map((p) => (
                    <td key={p.id} className="p-3.5 text-[#202824]">
                      {p.furnishing}
                    </td>
                  ))}
                </tr>

                {/* Infrastructure */}
                <tr>
                  <td className="p-3.5 font-bold text-[#78817C]">Water & Backup Power</td>
                  {properties.map((p) => (
                    <td key={p.id} className="p-3.5 text-[#202824]">
                      <div className="space-y-1">
                        <div>{p.features.includes('Prolific Borehole') ? '💧 Borehole System' : 'Municipal Water'}</div>
                        <div>{p.features.some((f) => f.includes('Solar')) ? '☀️ Solar Backup Inverter' : 'Grid ZESA'}</div>
                      </div>
                    </td>
                  ))}
                </tr>

                {/* Blockchain Registration */}
                <tr>
                  <td className="p-3.5 font-bold text-[#78817C]">On-Chain Anchor</td>
                  {properties.map((p) => (
                    <td key={p.id} className="p-3.5">
                      {p.blockchain_status === 'registered' ? (
                        <span className="inline-flex items-center gap-1.5 text-[#123B32] font-bold text-[11px]">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#218C68]" />
                          <span>Sepolia Verified</span>
                        </span>
                      ) : (
                        <span className="text-[#78817C] text-[11px]">Unregistered Draft</span>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-[#E4E9E4] bg-[#F8F7F2]/80 flex items-center justify-between text-xs text-[#78817C]">
          <div className="flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5 text-[#218C68]" />
            <span>Road driving evaluated via OSRM street network; straight-line distances via Haversine.</span>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-[#123B32] text-white font-bold rounded-xl hover:bg-[#0D2B24] transition-colors shadow-sm"
          >
            Done Comparing
          </button>
        </div>
      </div>
    </div>
  );
};
