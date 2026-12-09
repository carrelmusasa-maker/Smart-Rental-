/**
 * Smart Rental Property & Escrow Data Structures
 */

export type PropertyCategory = 'House' | 'Townhouse' | 'Apartment' | 'Cottage' | 'Commercial';
export type FurnishingStatus = 'Furnished' | 'Semi-Furnished' | 'Unfurnished';
export type ListingStatus = 'published' | 'draft' | 'archived' | 'flagged';
export type BlockchainStatus = 'registered' | 'pending' | 'unregistered' | 'mismatch';
export type LocationPrecision = 'exact' | 'approximate';

export interface PropertyDocument {
  id: string;
  name: string;
  type: 'deed_certificate' | 'rates_clearance' | 'council_plan' | 'id_verification' | 'lease_agreement';
  ipfsCid: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface PropertyListing {
  id: string;
  title: string;
  category: PropertyCategory;
  description: string;
  price: number;
  currency: string;
  deposit_amount: number;
  bedrooms: number;
  bathrooms: number;
  area_sqm?: number;
  furnishing: FurnishingStatus;
  availability: string;
  features: string[];

  // Location & Geospatial
  address: string;
  suburb: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  location_precision: LocationPrecision;
  location_updated_at: string;

  // Media & IPFS
  images: string[];
  documents: PropertyDocument[];
  ipfs_cid: string;

  // Landlord & Agent
  landlord_id: string;
  landlord_name: string;
  landlord_email: string;
  landlord_phone: string;
  landlord_address: string;
  is_landlord_verified: boolean;

  // Blockchain Provenance
  blockchain_status: BlockchainStatus;
  blockchain_tx_hash?: string;
  blockchain_registered_at?: string;
  on_chain_content_hash?: string;
  block_number?: number;

  // Status & Timestamps
  status: ListingStatus;
  created_at: string;
  updated_at: string;
  is_sample: boolean;
  views_count: number;
  applications_count: number;
}

export type EscrowStateNumber = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type EscrowStateName =
  | 'AWAITING_FUNDING'
  | 'FUNDED'
  | 'ACTIVE_TENANCY'
  | 'SETTLEMENT_PENDING'
  | 'DISPUTED'
  | 'SETTLED'
  | 'RESOLVED'
  | 'CANCELLED';

export interface RentalAgreementTerms {
  agreement_id: string;
  listing_id: string;
  monthly_rent_usd: number;
  security_deposit_usd: number;
  security_deposit_eth: string;
  deposit_amount_wei: string;
  tenancy_start_date: string;
  tenancy_end_date: string;
  move_in_deadline: string;
  deduction_conditions: string;
  agreement_document_cid: string;
  agreement_hash: string;
  terms_locked: boolean;
}

export interface EscrowMoveInConfirmation {
  tenant_confirmed: boolean;
  tenant_confirmed_at?: string;
  tenant_tx_hash?: string;
  landlord_confirmed: boolean;
  landlord_confirmed_at?: string;
  landlord_tx_hash?: string;
}

export interface MoveOutInspectionRecord {
  submitted_by_role: 'tenant' | 'landlord';
  submitted_at: string;
  condition_summary: string;
  damage_claimed_usd?: number;
  evidence_cids: string[];
  evidence_hash: string;
  tenant_comment?: string;
  landlord_comment?: string;
}

export interface SettlementProposal {
  proposal_id: string;
  proposal_hash: string;
  proposed_by: 'tenant' | 'landlord';
  proposed_by_wallet: string;
  original_deposit_wei: string;
  landlord_amount_wei: string;
  tenant_amount_wei: string;
  landlord_amount_eth: string;
  tenant_amount_eth: string;
  landlord_amount_usd: number;
  tenant_amount_usd: number;
  explanation: string;
  evidence_cids: string[];
  tenant_approved: boolean;
  landlord_approved: boolean;
  tenant_approved_at?: string;
  landlord_approved_at?: string;
  status: 'pending_approvals' | 'approved' | 'superseded' | 'frozen_by_dispute';
  proposed_at: string;
}

export interface EscrowDisputeRecord {
  raised_by_role: 'tenant' | 'landlord';
  raised_by_wallet: string;
  reason: string;
  tenant_explanation?: string;
  landlord_explanation?: string;
  evidence_cids: string[];
  raised_at: string;
  status: 'open' | 'resolved';
  administrator_wallet?: string;
  decision_reference?: string;
  decision_reason?: string;
  decision_reason_hash?: string;
  landlord_allocation_wei?: string;
  tenant_allocation_wei?: string;
  landlord_allocation_eth?: string;
  tenant_allocation_eth?: string;
  resolution_tx_hash?: string;
  resolved_at?: string;
}

export interface EscrowPayoutAccounting {
  landlord_withdrawable_wei: string;
  tenant_withdrawable_wei: string;
  landlord_withdrawable_eth: string;
  tenant_withdrawable_eth: string;
  landlord_withdrawn: boolean;
  tenant_withdrawn: boolean;
  landlord_withdraw_tx_hash?: string;
  tenant_withdraw_tx_hash?: string;
  payout_completed: boolean;
}

export interface EscrowTransactionRecord {
  action: string;
  tx_hash: string;
  timestamp: string;
  initiated_by: string;
  actor_role?: 'tenant' | 'landlord' | 'admin' | 'system';
  block_number?: number;
  amount_wei?: string;
  verified_on_chain?: boolean;
  verification_mode?: 'metamask_sepolia' | 'academic_testnet';
  details?: string;
}

export interface EscrowAgreement {
  id: string;
  listing_id: string;
  listing_title: string;
  property_address: string;
  property_thumbnail: string;
  landlord_name: string;
  landlord_wallet: string;
  tenant_name: string;
  tenant_wallet: string;
  tenant_email: string;
  administrator_wallet: string;
  monthly_rent_usd: number;
  deposit_amount_usd: number;
  deposit_amount_eth: string;
  deposit_amount_wei: string;
  currency: string;
  state: EscrowStateName;
  state_code: EscrowStateNumber;
  blockchain_network: string;
  contract_address: string;
  funding_tx_hash?: string;
  last_verified_block?: number;
  terms_cid: string;
  agreement: RentalAgreementTerms;
  move_in: EscrowMoveInConfirmation;
  early_termination: {
    tenant_approved: boolean;
    landlord_approved: boolean;
    approved_at?: string;
  };
  inspections: MoveOutInspectionRecord[];
  settlement_proposal?: SettlementProposal | null;
  dispute?: EscrowDisputeRecord | null;
  payouts: EscrowPayoutAccounting;
  created_at: string;
  funded_at?: string;
  activated_at?: string;
  settled_at?: string;
  resolved_at?: string;
  cancelled_at?: string;
  transactions: EscrowTransactionRecord[];
}

export interface RentalApplication {
  id: string;
  listing_id: string;
  listing_title: string;
  applicant_name: string;
  applicant_email: string;
  applicant_phone: string;
  applicant_wallet?: string;
  proposed_move_in: string;
  proposed_tenancy_months?: number;
  occupants: number;
  message: string;
  employment_status: string;
  monthly_income_usd: number;
  status: 'pending' | 'approved' | 'rejected' | 'escrow_initiated';
  created_at: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'blockchain' | 'escrow' | 'application' | 'system';
  timestamp: string;
  read: boolean;
  link?: string;
}
