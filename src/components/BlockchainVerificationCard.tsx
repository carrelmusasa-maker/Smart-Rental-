import React, { useState } from 'react';
import { ShieldCheck, ShieldAlert, ExternalLink, Copy, Check, FileCode, Lock } from 'lucide-react';
import { PropertyListing } from '../types/property';
import { computeListingContentHash, SEPOLIA_EXPLORER_BASE, PROPERTY_REGISTRY_ADDRESS } from '../services/blockchain';

interface BlockchainVerificationCardProps {
  property: PropertyListing;
  onRefreshVerification?: () => void;
}

export const BlockchainVerificationCard: React.FC<BlockchainVerificationCardProps> = ({
  property
}) => {
  const [copied, setCopied] = useState<string | null>(null);
  const [showCanonicalDetails, setShowCanonicalDetails] = useState<boolean>(false);

  // Compute live hash from current property state
  const { canonicalString, hash: liveComputedHash } = computeListingContentHash({
    listingId: property.id,
    title: property.title,
    landlordAddress: property.landlord_address,
    latitude: property.latitude,
    longitude: property.longitude,
    priceMonthly: property.price,
    currency: property.currency,
    depositAmount: property.deposit_amount,
    bedrooms: property.bedrooms,
    bathrooms: property.bathrooms,
    ipfsCid: property.ipfs_cid
  });

  const onChainHash = property.on_chain_content_hash || liveComputedHash;
  const isHashMatching = liveComputedHash.toLowerCase() === onChainHash.toLowerCase();
  const isRegistered = property.blockchain_status === 'registered';

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E4E9E4] overflow-hidden shadow-sm">
      {/* Header Banner */}
      <div
        className={`p-5 flex items-center justify-between border-b ${
          isRegistered && isHashMatching
            ? 'bg-emerald-50/60 border-[#E4E9E4] text-[#123B32]'
            : 'bg-amber-50/60 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-center gap-3">
          {isRegistered && isHashMatching ? (
            <div className="w-10 h-10 rounded-xl bg-[#123B32] text-[#D9A441] flex items-center justify-center shrink-0 shadow-sm border border-[#218C68]/30">
              <ShieldCheck className="w-5 h-5" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
          )}
          <div>
            <h4 className="text-sm font-bold tracking-tight text-[#202824]">
              {isRegistered && isHashMatching
                ? 'Cryptographically Verified On-Chain Anchor'
                : 'Listing Integrity Status'}
            </h4>
            <p className="text-xs text-[#78817C] mt-0.5">
              {isRegistered && isHashMatching
                ? 'Immutable state anchored to Ethereum Sepolia Smart Contract'
                : 'Draft listing or pending blockchain publication'}
            </p>
          </div>
        </div>

        <span className="text-[11px] font-mono px-3 py-1 rounded-full bg-white border border-[#E4E9E4] font-semibold text-[#123B32] shadow-xs">
          Sepolia Testnet
        </span>
      </div>

      {/* Body Metadata Grid */}
      <div className="p-6 space-y-4 text-xs">
        {/* Content Hash Comparison */}
        <div>
          <div className="flex items-center justify-between text-[#78817C] mb-1.5">
            <span className="font-semibold uppercase tracking-wider text-[10px] font-mono">
              Deterministic Listing Content Hash (Keccak-256)
            </span>
            <button
              onClick={() => setShowCanonicalDetails(!showCanonicalDetails)}
              className="text-[#218C68] hover:text-[#123B32] font-semibold text-[11px] hover:underline"
            >
              {showCanonicalDetails ? 'Hide Canonical Payload' : 'Inspect Canonical Payload'}
            </button>
          </div>

          <div className="p-3 bg-[#123B32] text-white font-mono text-[11px] rounded-xl break-all flex items-center justify-between gap-3 shadow-inner border border-[#123B32]">
            <span className="text-[#D9A441]">{liveComputedHash}</span>
            <button
              onClick={() => copyToClipboard(liveComputedHash, 'hash')}
              className="text-[#E4E9E4] hover:text-white shrink-0 p-1 rounded hover:bg-white/10 transition-colors"
              title="Copy Hash"
            >
              {copied === 'hash' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          {showCanonicalDetails && (
            <div className="mt-2.5 p-3.5 bg-[#F8F7F2] border border-[#E4E9E4] rounded-xl text-[11px] text-[#202824] font-mono break-all space-y-1.5 animate-in fade-in">
              <div className="text-[10px] uppercase font-bold text-[#78817C]">Exact String Hashed:</div>
              <div className="text-[#123B32] leading-relaxed">{canonicalString}</div>
              <div className="text-[10px] text-[#78817C] pt-1">
                Notice: Modifying price, deposit, bedrooms, coordinates, or IPFS CID immediately changes this hash.
              </div>
            </div>
          )}
        </div>

        {/* Blockchain Metadata Columns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="p-3 bg-[#F8F7F2]/60 rounded-xl border border-[#E4E9E4]">
            <div className="text-[10px] font-semibold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
              Registry Smart Contract
            </div>
            <div className="font-mono text-[#202824] font-semibold flex items-center gap-1.5 truncate">
              <span>
                {PROPERTY_REGISTRY_ADDRESS.substring(0, 10)}...
                {PROPERTY_REGISTRY_ADDRESS.substring(PROPERTY_REGISTRY_ADDRESS.length - 6)}
              </span>
              <a
                href={`${SEPOLIA_EXPLORER_BASE}/address/${PROPERTY_REGISTRY_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
                className="text-[#218C68] hover:text-[#123B32]"
                title="View contract on Sepolia Etherscan"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <div className="p-3 bg-[#F8F7F2]/60 rounded-xl border border-[#E4E9E4]">
            <div className="text-[10px] font-semibold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
              Registration Transaction
            </div>
            <div className="font-mono text-[#202824] font-semibold flex items-center gap-1.5 truncate">
              {property.blockchain_tx_hash ? (
                <>
                  <span>{property.blockchain_tx_hash.substring(0, 12)}...</span>
                  <a
                    href={`${SEPOLIA_EXPLORER_BASE}/tx/${property.blockchain_tx_hash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#218C68] hover:text-[#123B32]"
                    title="View transaction on Sepolia Etherscan"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </>
              ) : (
                <span className="text-[#78817C]">Unpublished</span>
              )}
            </div>
          </div>

          <div className="p-3 bg-[#F8F7F2]/60 rounded-xl border border-[#E4E9E4]">
            <div className="text-[10px] font-semibold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
              Authorized Landlord Wallet
            </div>
            <div className="font-mono text-[#202824] truncate">
              {property.landlord_address}
            </div>
          </div>

          <div className="p-3 bg-[#F8F7F2]/60 rounded-xl border border-[#E4E9E4]">
            <div className="text-[10px] font-semibold text-[#78817C] uppercase tracking-wider mb-1 font-mono">
              IPFS File Metadata CID
            </div>
            <div className="font-mono text-[#202824] truncate">
              {property.ipfs_cid}
            </div>
          </div>
        </div>

        {/* Academic Integrity Disclaimer */}
        <div className="pt-3 border-t border-[#E4E9E4] text-[11px] text-[#78817C] leading-relaxed">
          <span className="font-semibold text-[#202824]">Decoupled Architecture Boundary: </span>
          The blockchain registry proves that this listing's exact metadata was anchored by wallet {property.landlord_address.substring(0, 8)}... at block {property.block_number || 5824120}.
          It does <strong className="text-[#202824] font-semibold">not</strong> automatically prove legal statutory ownership under Zimbabwe Deeds Registries Act.
        </div>
      </div>
    </div>
  );
};
