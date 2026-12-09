import React, { useState } from 'react';
import { X, ArrowRight, ArrowLeft, ShieldCheck, MapPin, DollarSign, Home, CheckCircle2 } from 'lucide-react';
import { PropertyListing, PropertyCategory, FurnishingStatus, LocationPrecision } from '../types/property';
import { PropertyLocationPicker } from './PropertyLocationPicker';
import {
  computeListingContentHash,
  PROPERTY_REGISTRY_ADDRESS,
  WalletState
} from '../services/blockchain';
import { buildAuthHeaders, useAuthToken } from '../context/AuthContext';

interface CreateListingWizardModalProps {
  initialListing?: PropertyListing | null;
  wallet: WalletState;
  onClose: () => void;
  onSaveListing: (listingData: any, registerOnChain: boolean) => Promise<void>;
}

export const CreateListingWizardModal: React.FC<CreateListingWizardModalProps> = ({
  initialListing,
  wallet,
  onClose,
  onSaveListing
}) => {
  const authToken = useAuthToken();
  const [step, setStep] = useState<number>(1);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Form State
  const [title, setTitle] = useState(initialListing?.title || '');
  const [category, setCategory] = useState<PropertyCategory>(initialListing?.category || 'House');
  const [description, setDescription] = useState(
    initialListing?.description ||
      'Executive property with modern architectural finishes, prolific borehole with water storage, high-output solar inverter backup system, and secure perimeter.'
  );
  const [price, setPrice] = useState<number>(initialListing?.price || 1800);
  const [deposit, setDeposit] = useState<number>(initialListing?.deposit_amount || 1800);
  const [currency] = useState('USD');
  const [bedrooms, setBedrooms] = useState<number>(initialListing?.bedrooms || 3);
  const [bathrooms, setBathrooms] = useState<number>(initialListing?.bathrooms || 2);
  const [areaSqm, setAreaSqm] = useState<number>(initialListing?.area_sqm || 240);
  const [furnishing, setFurnishing] = useState<FurnishingStatus>(initialListing?.furnishing || 'Unfurnished');
  const [availability, setAvailability] = useState(initialListing?.availability || 'Immediate');
  const [features, setFeatures] = useState<string[]>(
    initialListing?.features || ['Prolific Borehole', 'Solar Backup System', 'Electric Perimeter Fence', 'Walled & Gated']
  );

  // Location State
  const [locationData, setLocationData] = useState({
    latitude: initialListing?.latitude || -17.7554,
    longitude: initialListing?.longitude || 31.0845,
    address: initialListing?.address || '42 Kingsmead Road',
    suburb: initialListing?.suburb || 'Borrowdale',
    city: initialListing?.city || 'Harare',
    country: initialListing?.country || 'Zimbabwe',
    location_precision: initialListing?.location_precision || ('exact' as LocationPrecision)
  });

  // Media & IPFS
  const [imageUrl, setImageUrl] = useState(
    initialListing?.images[0] || '/src/assets/images/hero_property_estate_1792413892900.jpg'
  );
  const [ipfsCid, setIpfsCid] = useState(
    initialListing?.ipfs_cid || `bafybei${Math.random().toString(36).substring(2, 12)}`
  );

  const [stepError, setStepError] = useState<string | null>(null);
  const [pinningDoc, setPinningDoc] = useState<boolean>(false);
  const [pinnedFilename, setPinnedFilename] = useState<string>('Deeds_Registry_Copy_Verified.pdf');

  const availableFeatures = [
    'Prolific Borehole',
    'Solar Backup System',
    'Swimming Pool',
    'Electric Perimeter Fence',
    'Walled & Gated',
    'Lockup Garage',
    'Double Staff Quarters',
    'High-Speed Fiber Ready',
    'Granite Kitchen Tops',
    'Prepaid ZESA Meter'
  ];

  const toggleFeature = (feat: string) => {
    if (features.includes(feat)) {
      setFeatures(features.filter((f) => f !== feat));
    } else {
      setFeatures([...features, feat]);
    }
  };

  const { hash: liveHash } = computeListingContentHash({
    listingId: initialListing?.id || 'IT-HRE-NEW-TEMP',
    title: title || 'Untitled Property',
    landlordAddress: initialListing?.landlord_address || wallet.address || '0x92b957754b2a8D67280a8F7523f2d642e64f691e',
    latitude: locationData.latitude,
    longitude: locationData.longitude,
    priceMonthly: price,
    currency,
    depositAmount: deposit,
    bedrooms,
    bathrooms,
    ipfsCid
  });

  const handleContinue = () => {
    if (step === 1) {
      if (title.trim().length < 3) {
        setStepError('Please enter a descriptive property title (at least 3 characters).');
        return;
      }
      if (!price || price <= 0) {
        setStepError('Please enter a valid monthly rental price greater than $0.');
        return;
      }
      if (deposit < 0) {
        setStepError('Security deposit cannot be negative.');
        return;
      }
    }
    setStepError(null);
    setStep(step + 1);
  };

  const handlePinNewDocument = async () => {
    setPinningDoc(true);
    setStepError(null);
    try {
      const res = await fetch('/api/ipfs/upload', {
        method: 'POST',
        headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          filename: `Deeds_Clearance_${Date.now().toString().slice(-4)}.pdf`,
          fileType: 'application/pdf',
          sizeBytes: 942100
        })
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok && result?.data?.cid) {
        setIpfsCid(result.data.cid);
        setPinnedFilename(result.data.filename);
      } else {
        setStepError(result.error || 'Failed to pin document to IPFS.');
      }
    } catch (e: any) {
      console.error(e);
      setStepError(e?.message || 'Failed to pin document to IPFS.');
    } finally {
      setPinningDoc(false);
    }
  };

  const handleFinish = async (registerOnChain: boolean) => {
    if (title.trim().length < 3) {
      setStepError('Please enter a valid property title.');
      setStep(1);
      return;
    }
    setSubmitting(true);
    setStepError(null);
    try {
      await onSaveListing(
        {
          ...(initialListing ? { id: initialListing.id } : {}),
          title: title.trim(),
          category,
          description,
          price,
          currency,
          deposit_amount: deposit,
          bedrooms,
          bathrooms,
          area_sqm: areaSqm,
          furnishing,
          availability,
          features,
          ...locationData,
          images: [imageUrl],
          ipfs_cid: ipfsCid,
          landlord_address:
            initialListing?.landlord_address ||
            wallet.address ||
            '0x92b957754b2a8D67280a8F7523f2d642e64f691e',
          on_chain_content_hash: registerOnChain ? liveHash : undefined
        },
        registerOnChain
      );
      onClose();
    } catch (err: any) {
      console.error(err);
      setStepError(err?.shortMessage || err?.message || 'Failed to save property listing. Please check your inputs.');
    } finally {
      setSubmitting(false);
    }
  };

  const imageChoices = [
    {
      src: '/src/assets/images/hero_property_estate_1792413892900.jpg',
      label: 'Borrowdale Contemporary Estate'
    },
    {
      src: '/src/assets/images/listing_avondale_townhouse_1792413892764.jpg',
      label: 'Avondale Modern Townhouse'
    },
    {
      src: '/src/assets/images/listing_highlands_villa_1792413893796.jpg',
      label: 'Highlands Solar Villa'
    },
    {
      src: '/src/assets/images/listing_bulawayo_cottage_1792413893399.jpg',
      label: 'Bulawayo Heritage Cottage'
    }
  ];

  return (
    <div className="fixed inset-0 z-50 bg-[#123B32]/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-[#E4E9E4] overflow-hidden">
        {/* Wizard Header */}
        <div className="p-5 sm:p-6 border-b border-[#E4E9E4] flex items-center justify-between bg-[#F8F7F2]/80">
          <div>
            <h2 className="text-base font-bold text-[#123B32]">
              {initialListing ? 'Edit Property Listing & Marker' : 'List & Anchor Property on Blockchain'}
            </h2>
            <div className="flex items-center gap-2 text-xs text-[#78817C] mt-1 font-medium">
              <span className={step === 1 ? 'font-bold text-[#123B32]' : ''}>1. Overview</span>
              <span>·</span>
              <span className={step === 2 ? 'font-bold text-[#123B32]' : ''}>2. Location Picker</span>
              <span>·</span>
              <span className={step === 3 ? 'font-bold text-[#123B32]' : ''}>3. IPFS Media</span>
              <span>·</span>
              <span className={step === 4 ? 'font-bold text-[#123B32]' : ''}>4. Blockchain Anchor</span>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-[#78817C] hover:text-[#202824] rounded-xl hover:bg-[#E4E9E4]/60">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Wizard Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {stepError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold">
              {stepError}
            </div>
          )}

          {/* STEP 1: General Details */}
          {step === 1 && (
            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
                  Listing Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (stepError) setStepError(null);
                  }}
                  placeholder="e.g. Borrowdale Modern 4-Bed Contemporary Residence"
                  className="w-full px-3.5 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824] focus:ring-1 focus:ring-[#123B32]"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PropertyCategory)}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824] focus:ring-1 focus:ring-[#123B32]"
                  >
                    <option value="House">House</option>
                    <option value="Townhouse">Townhouse</option>
                    <option value="Apartment">Apartment</option>
                    <option value="Cottage">Cottage</option>
                    <option value="Commercial">Commercial</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Monthly Rent ($)</label>
                  <input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824] focus:ring-1 focus:ring-[#123B32]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Escrow Deposit ($)</label>
                  <input
                    type="number"
                    value={deposit}
                    onChange={(e) => setDeposit(Number(e.target.value))}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824] focus:ring-1 focus:ring-[#123B32]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Furnishing</label>
                  <select
                    value={furnishing}
                    onChange={(e) => setFurnishing(e.target.value as FurnishingStatus)}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824] focus:ring-1 focus:ring-[#123B32]"
                  >
                    <option value="Unfurnished">Unfurnished</option>
                    <option value="Semi-Furnished">Semi-Furnished</option>
                    <option value="Furnished">Furnished</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Bedrooms</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={bedrooms}
                    onChange={(e) => setBedrooms(Number(e.target.value))}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824] focus:ring-1 focus:ring-[#123B32]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Bathrooms</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={bathrooms}
                    onChange={(e) => setBathrooms(Number(e.target.value))}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824] focus:ring-1 focus:ring-[#123B32]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Floor Area (m²)</label>
                  <input
                    type="number"
                    value={areaSqm}
                    onChange={(e) => setAreaSqm(Number(e.target.value))}
                    className="w-full px-3 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824] focus:ring-1 focus:ring-[#123B32]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1 font-mono">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-xs text-[#202824] focus:ring-1 focus:ring-[#123B32]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-1.5 font-mono">
                  Features & Amenities
                </label>
                <div className="flex flex-wrap gap-2">
                  {availableFeatures.map((feat) => {
                    const active = features.includes(feat);
                    return (
                      <button
                        key={feat}
                        type="button"
                        onClick={() => toggleFeature(feat)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                          active
                            ? 'bg-[#123B32] text-white border-[#123B32] shadow-xs'
                            : 'bg-[#F8F7F2] text-[#202824] border-[#E4E9E4] hover:bg-white'
                        }`}
                      >
                        {feat}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Interactive Location Picker */}
          {step === 2 && (
            <div>
              <PropertyLocationPicker
                initialLat={locationData.latitude}
                initialLng={locationData.longitude}
                initialAddress={locationData.address}
                initialSuburb={locationData.suburb}
                initialCity={locationData.city}
                initialPrecision={locationData.location_precision}
                onChange={setLocationData}
              />
            </div>
          )}

          {/* STEP 3: Photographs & IPFS Documents */}
          {step === 3 && (
            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#78817C] uppercase tracking-wider mb-2 font-mono">
                  Select Architectural Photography
                </label>
                <div className="grid grid-cols-2 gap-3.5">
                  {imageChoices.map((choice) => (
                    <div
                      key={choice.src}
                      onClick={() => setImageUrl(choice.src)}
                      className={`p-2.5 rounded-2xl border cursor-pointer transition-all ${
                        imageUrl === choice.src
                          ? 'border-[#218C68] ring-2 ring-[#218C68]/20 bg-[#F8F7F2]'
                          : 'border-[#E4E9E4] hover:border-[#218C68]/50'
                      }`}
                    >
                      <img
                        src={choice.src}
                        alt={choice.label}
                        className="h-24 w-full object-cover rounded-xl"
                      />
                      <span className="block text-center mt-2 font-bold text-[11px] text-[#202824]">
                        {choice.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 bg-[#F8F7F2] border border-[#E4E9E4] rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold text-[#123B32]">IPFS Document Storage Manifest</span>
                  <span className="text-[10px] text-[#78817C] font-mono">CID: {ipfsCid}</span>
                </div>
                <p className="text-[11px] text-[#78817C] leading-relaxed">
                  Supporting deeds clearance certificates and architectural photos are pinned off-chain via IPFS. Only the cryptographic hash is stored on Ethereum Sepolia to avoid gas fees.
                </p>
                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <div className="flex items-center gap-2 text-[11px] text-[#123B32] font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-[#218C68]" />
                    <span>{pinnedFilename} pinned to IPFS</span>
                  </div>
                  <button
                    type="button"
                    disabled={pinningDoc}
                    onClick={handlePinNewDocument}
                    className="px-3 py-1.5 bg-white border border-[#E4E9E4] hover:border-[#218C68] rounded-xl text-[11px] font-bold text-[#123B32] transition-colors"
                  >
                    {pinningDoc ? 'Pinning to IPFS...' : 'Pin Updated Clearance Doc'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Blockchain Anchor Review */}
          {step === 4 && (
            <div className="space-y-4 text-xs">
              <div className="p-5 bg-emerald-50/70 border border-[#218C68]/30 rounded-2xl space-y-2">
                <div className="flex items-center gap-2 text-[#123B32] font-bold text-sm">
                  <ShieldCheck className="w-5 h-5 text-[#D9A441]" />
                  <span>On-Chain Provenance Anchor</span>
                </div>
                <p className="text-[11px] text-[#123B32] leading-relaxed">
                  Your listing will be cryptographically anchored to <strong className="font-bold">PropertyRegistry.sol</strong> on Ethereum Sepolia.
                  Prospective tenants can verify that rental price, coordinates, and deposit terms have not been altered.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="font-bold text-[#78817C] text-[10px] uppercase tracking-wider font-mono">
                  Deterministic Content Hash (Keccak-256)
                </div>
                <div className="p-3.5 bg-[#123B32] text-[#D9A441] font-mono text-xs rounded-2xl break-all shadow-inner">
                  {liveHash}
                </div>
              </div>

              <div className="p-4 bg-[#F8F7F2] border border-[#E4E9E4] rounded-2xl space-y-2 font-mono text-[11px] text-[#78817C]">
                <div className="flex justify-between">
                  <span>Signer Wallet:</span>
                  <span className="text-[#202824] font-bold">{wallet.address || '0x92b9...691e (Landlord Profile)'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Network:</span>
                  <span className="text-[#202824]">Ethereum Sepolia (Chain 11155111)</span>
                </div>
                <div className="flex justify-between">
                  <span>Smart Contract:</span>
                  <span className="text-[#202824]">{PROPERTY_REGISTRY_ADDRESS}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Wizard Footer Controls */}
        <div className="p-5 border-t border-[#E4E9E4] bg-[#F8F7F2]/80 flex items-center justify-between">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setStepError(null);
                setStep(step - 1);
              }}
              className="px-4 py-2.5 border border-[#E4E9E4] rounded-xl text-xs font-bold text-[#202824] hover:bg-white flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={handleContinue}
              className="px-5 py-2.5 bg-[#123B32] hover:bg-[#0D2B24] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
            >
              <span>Continue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleFinish(false)}
                className="px-4 py-2.5 border border-[#E4E9E4] rounded-xl text-xs font-bold text-[#78817C] hover:bg-white"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleFinish(true)}
                className="px-5 py-2.5 bg-[#123B32] hover:bg-[#0D2B24] text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all"
              >
                <ShieldCheck className="w-4 h-4 text-[#D9A441]" />
                <span>{submitting ? 'Anchoring...' : 'Register on Blockchain & Publish'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
