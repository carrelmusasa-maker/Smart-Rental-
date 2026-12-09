import { ethers } from 'ethers';
import { PropertyListing, EscrowAgreement, RentalApplication } from '../types/property';
import {
  PLATFORM_ADMIN_WALLET,
  RENTAL_ESCROW_ADDRESS,
  computeAgreementHash,
  computeListingContentHash
} from '../services/blockchain';

const FARAI_LANDLORD_WALLET = '0x92b957754b2a8D67280a8F7523f2d642e64f691e';
const SIPHO_LANDLORD_WALLET = ethers.getAddress('0x498b71234908a9f0293847192039485716283940');
const CARREL_TENANT_WALLET = '0x71C8a18c3B1ac269c6B147d1C34151acEB9B0688';
const BLESSING_TENANT_WALLET = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';

function withComputedListingHash(listing: PropertyListing): PropertyListing {
  const { hash } = computeListingContentHash({
    listingId: listing.id,
    title: listing.title,
    landlordAddress: listing.landlord_address,
    latitude: listing.latitude,
    longitude: listing.longitude,
    priceMonthly: listing.price,
    currency: listing.currency,
    depositAmount: listing.deposit_amount,
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    ipfsCid: listing.ipfs_cid
  });
  return {
    ...listing,
    on_chain_content_hash: hash
  };
}

export const SEED_LISTINGS: PropertyListing[] = [
  withComputedListingHash({
    id: 'IT-HRE-2026-001',
    title: 'Borrowdale Contemporary 4-Bed Residence',
    category: 'House',
    description:
      'Architecturally designed modern executive residence in Borrowdale, Harare. Features double-volume open plan living, imported stone finishes, gourmet kitchen, indigenous landscaped garden, high-output solar inverter backup system, prolific borehole with 10,000L storage, and full boundary electric security.',
    price: 2400,
    currency: 'USD',
    deposit_amount: 2400,
    bedrooms: 4,
    bathrooms: 3,
    area_sqm: 480,
    furnishing: 'Semi-Furnished',
    availability: 'Immediate',
    features: [
      'Prolific Borehole',
      '10kVA Solar Backup',
      'Electric Fence & Guard House',
      'Double Lock-Up Garage',
      'High-Speed Fiber Ready',
      'Staff Quarters',
      'Swimming Pool',
      'Manicured Garden'
    ],
    address: '42 Kingsmead Road, Borrowdale',
    suburb: 'Borrowdale',
    city: 'Harare',
    country: 'Zimbabwe',
    latitude: -17.7554,
    longitude: 31.0845,
    location_precision: 'exact',
    location_updated_at: '2026-03-15T09:30:00Z',
    images: ['/src/assets/images/hero_property_estate_1792413892900.jpg'],
    documents: [
      {
        id: 'doc-001-deed',
        name: 'Deeds_Registry_Copy_HRE_8829.pdf',
        type: 'deed_certificate',
        ipfsCid: 'QmZtmD2qt824vSrL7Wf8k5P7Z7f1oP6X7Vq112344556a',
        sizeBytes: 1845200,
        uploadedAt: '2026-03-10T14:15:00Z'
      },
      {
        id: 'doc-001-rates',
        name: 'City_of_Harare_Rates_Clearance_2026.pdf',
        type: 'rates_clearance',
        ipfsCid: 'QmXoypizjW3WknFiJnKLwHCnL72vedxjQkDDP1mXWo6uco',
        sizeBytes: 642100,
        uploadedAt: '2026-03-12T11:20:00Z'
      }
    ],
    ipfs_cid: 'bafybeic7v2p6p3p5n6h44c6u3j27j6w5m2m7d5u7p9x',
    landlord_id: 'usr_landlord_01',
    landlord_name: 'Farai Chidzero (Property Principal)',
    landlord_email: 'f.chidzero@primeproperties.co.zw',
    landlord_phone: '+263 77 241 9920',
    landlord_address: FARAI_LANDLORD_WALLET,
    is_landlord_verified: true,
    blockchain_status: 'registered',
    blockchain_tx_hash: '0x3a82f719b2c8369e5d48102847a9ef33c1628df528a49c6934eb076fa9390291',
    blockchain_registered_at: '2026-03-15T10:12:00Z',
    block_number: 5824120,
    status: 'published',
    created_at: '2026-03-15T09:30:00Z',
    updated_at: '2026-03-15T10:12:00Z',
    is_sample: true,
    views_count: 142,
    applications_count: 3
  }),
  withComputedListingHash({
    id: 'IT-HRE-2026-002',
    title: 'Avondale Modern 3-Bedroom Duplex Townhouse',
    category: 'Townhouse',
    description:
      'Immaculate contemporary duplex in secure 8-unit gated complex in Avondale. Walking distance to Avondale Shopping Centre. Fully tiled with modern open plan granite kitchen, private enclosed paved courtyard, municipal water backup with 5,000L tank and booster pump, reliable 5kVA solar inverter.',
    price: 1350,
    currency: 'USD',
    deposit_amount: 1350,
    bedrooms: 3,
    bathrooms: 2,
    area_sqm: 210,
    furnishing: 'Unfurnished',
    availability: '1st of Next Month',
    features: [
      'Solar Backup 5kVA',
      'Water Tank 5000L',
      '24/7 Gated Security Guard',
      'Lockup Garage',
      'Private Courtyard',
      'Granite Countertops',
      'Prepaid ZESA Meter'
    ],
    address: '14 Oxford Road, Avondale',
    suburb: 'Avondale',
    city: 'Harare',
    country: 'Zimbabwe',
    latitude: -17.8025,
    longitude: 31.0416,
    location_precision: 'exact',
    location_updated_at: '2026-03-18T11:00:00Z',
    images: ['/src/assets/images/listing_avondale_townhouse_1792413892764.jpg'],
    documents: [
      {
        id: 'doc-002-deed',
        name: 'Sectional_Title_Deed_Avondale.pdf',
        type: 'deed_certificate',
        ipfsCid: 'QmAvondaleDeed33400192837482910283749281923',
        sizeBytes: 1210400,
        uploadedAt: '2026-03-18T10:45:00Z'
      }
    ],
    ipfs_cid: 'bafybeidw5m2m7d5u7p9x7v2p6p3p5n6h44c6u3j27j6w',
    landlord_id: 'usr_landlord_01',
    landlord_name: 'Farai Chidzero (Property Principal)',
    landlord_email: 'f.chidzero@primeproperties.co.zw',
    landlord_phone: '+263 77 241 9920',
    landlord_address: FARAI_LANDLORD_WALLET,
    is_landlord_verified: true,
    blockchain_status: 'registered',
    blockchain_tx_hash: '0x7b819f02c67da120489e2468bb035c91f0456102ea3789ab98451120489912cd',
    blockchain_registered_at: '2026-03-18T11:22:00Z',
    block_number: 5824580,
    status: 'published',
    created_at: '2026-03-18T11:00:00Z',
    updated_at: '2026-03-18T11:22:00Z',
    is_sample: true,
    views_count: 98,
    applications_count: 5
  }),
  withComputedListingHash({
    id: 'IT-HRE-2026-003',
    title: 'Highlands Solar-Powered 4-Bed Executive Villa',
    category: 'House',
    description:
      'Premier executive family villa nestled on 1 acre of lush indigenous greenery in Highlands. Features sparkling lap pool, expansive entertainer verandah, commercial grade solar system (zero grid dependency), automated borehole with filtration, double staff quarters, and electric perimeter security.',
    price: 2800,
    currency: 'USD',
    deposit_amount: 2800,
    bedrooms: 4,
    bathrooms: 3,
    area_sqm: 520,
    furnishing: 'Semi-Furnished',
    availability: 'Immediate',
    features: [
      'Commercial 15kVA Solar',
      'Filtered Borehole',
      'Swimming Pool',
      'Entertainers Verandah',
      'Electric Security Gate',
      'Double Staff Quarters',
      'Established Orchard'
    ],
    address: '68 Enterprise Road, Highlands',
    suburb: 'Highlands',
    city: 'Harare',
    country: 'Zimbabwe',
    latitude: -17.7981,
    longitude: 31.0924,
    location_precision: 'approximate',
    location_updated_at: '2026-03-20T08:15:00Z',
    images: ['/src/assets/images/listing_highlands_villa_1792413893796.jpg'],
    documents: [
      {
        id: 'doc-003-deed',
        name: 'Highlands_Property_Deed_Copy.pdf',
        type: 'deed_certificate',
        ipfsCid: 'QmHighlandsDeedCertificate99847192837482910',
        sizeBytes: 2045000,
        uploadedAt: '2026-03-20T08:00:00Z'
      }
    ],
    ipfs_cid: 'bafybeihighlands7v2p6p3p5n6h44c6u3j27j6w5m2m7d5u7p9x',
    landlord_id: 'usr_landlord_01',
    landlord_name: 'Farai Chidzero (Property Principal)',
    landlord_email: 'f.chidzero@primeproperties.co.zw',
    landlord_phone: '+263 77 241 9920',
    landlord_address: FARAI_LANDLORD_WALLET,
    is_landlord_verified: true,
    blockchain_status: 'registered',
    blockchain_tx_hash: '0x91834e0291ba481029384756102847a9ef33c1628df528a49c6934eb076fa939',
    blockchain_registered_at: '2026-03-20T08:45:00Z',
    block_number: 5824900,
    status: 'published',
    created_at: '2026-03-20T08:15:00Z',
    updated_at: '2026-03-20T08:45:00Z',
    is_sample: true,
    views_count: 210,
    applications_count: 4
  }),
  withComputedListingHash({
    id: 'IT-BYO-2026-004',
    title: 'Suburbs Bulawayo Heritage 3-Bed Garden Cottage',
    category: 'Cottage',
    description:
      'Charming renovated colonial-style brick cottage set amongst flowering purple jacarandas in prestigious Suburbs, Bulawayo. Boasts high pressed-metal ceilings, polished teak wood strip flooring, shaded verandah, borehole water, solar geyser, and paved drive with lockup carport.',
    price: 850,
    currency: 'USD',
    deposit_amount: 850,
    bedrooms: 3,
    bathrooms: 2,
    area_sqm: 195,
    furnishing: 'Unfurnished',
    availability: 'Immediate',
    features: [
      'Borehole Water',
      'Solar Geyser',
      'Teak Hardwood Flooring',
      'Shady Verandah',
      'Walled & Automated Gate',
      'Jacaranda Garden',
      'Quiet Residential Avenue'
    ],
    address: '24 Park Road, Suburbs',
    suburb: 'Suburbs',
    city: 'Bulawayo',
    country: 'Zimbabwe',
    latitude: -20.1584,
    longitude: 28.5982,
    location_precision: 'exact',
    location_updated_at: '2026-03-22T14:00:00Z',
    images: ['/src/assets/images/listing_bulawayo_cottage_1792413893399.jpg'],
    documents: [
      {
        id: 'doc-004-rates',
        name: 'Bulawayo_City_Council_Rates_Clearance.pdf',
        type: 'rates_clearance',
        ipfsCid: 'QmBulawayoCottageDeed38491029384719283749',
        sizeBytes: 890400,
        uploadedAt: '2026-03-22T13:40:00Z'
      }
    ],
    ipfs_cid: 'bafybeibulawayo5u7p9x7v2p6p3p5n6h44c6u3j27j6w5m2m7d',
    landlord_id: 'usr_landlord_03',
    landlord_name: 'Sipho Nkomo',
    landlord_email: 'sipho.nkomo@bulawayorealty.co.zw',
    landlord_phone: '+263 78 301 2290',
    landlord_address: SIPHO_LANDLORD_WALLET,
    is_landlord_verified: true,
    blockchain_status: 'registered',
    blockchain_tx_hash: '0x4f12891902837491029384710293847192039485716283940591827364510293',
    blockchain_registered_at: '2026-03-22T14:20:00Z',
    block_number: 5825210,
    status: 'published',
    created_at: '2026-03-22T14:00:00Z',
    updated_at: '2026-03-22T14:20:00Z',
    is_sample: true,
    views_count: 76,
    applications_count: 2
  })
];

export const SEED_ESCROWS: EscrowAgreement[] = [
  {
    id: 'ESC-2026-001',
    listing_id: 'IT-HRE-2026-001',
    listing_title: 'Borrowdale Contemporary 4-Bed Residence',
    property_address: '42 Kingsmead Road, Borrowdale, Harare',
    property_thumbnail: '/src/assets/images/hero_property_estate_1792413892900.jpg',
    landlord_name: 'Farai Chidzero',
    landlord_wallet: FARAI_LANDLORD_WALLET,
    tenant_name: 'Ngonidzashe Carrel',
    tenant_wallet: CARREL_TENANT_WALLET,
    tenant_email: 'tenant@smartrental.co.zw',
    administrator_wallet: PLATFORM_ADMIN_WALLET,
    monthly_rent_usd: 2400,
    deposit_amount_usd: 2400,
    deposit_amount_eth: '0.7500',
    deposit_amount_wei: '750000000000000000',
    currency: 'USD',
    state: 'ACTIVE_TENANCY',
    state_code: 2,
    blockchain_network: 'Ethereum Sepolia Testnet',
    contract_address: RENTAL_ESCROW_ADDRESS,
    funding_tx_hash: '0x5829103948571628394059182736451029384719203948571628394059182736',
    last_verified_block: 5824198,
    terms_cid: 'bafybeid3posittermsborrowdale20264bedlease',
    agreement: {
      agreement_id: 'AGR-2026-001',
      listing_id: 'IT-HRE-2026-001',
      monthly_rent_usd: 2400,
      security_deposit_usd: 2400,
      security_deposit_eth: '0.7500',
      deposit_amount_wei: '750000000000000000',
      tenancy_start_date: '2026-04-01',
      tenancy_end_date: '2027-03-31',
      move_in_deadline: '2026-04-07',
      deduction_conditions:
        'Refundable in full at tenancy end unless verified structural damage beyond fair wear and tear or unpaid municipal utility arrears are mutually agreed or arbitrated.',
      agreement_document_cid: 'bafybeid3posittermsborrowdale20264bedlease',
      agreement_hash: computeAgreementHash({
        listingId: 'IT-HRE-2026-001',
        landlordWallet: FARAI_LANDLORD_WALLET,
        tenantWallet: CARREL_TENANT_WALLET,
        depositAmountWei: '750000000000000000',
        tenancyStartDate: '2026-04-01',
        tenancyEndDate: '2027-03-31',
        agreementDocumentCid: 'bafybeid3posittermsborrowdale20264bedlease',
        deductionConditions:
          'Refundable in full at tenancy end unless verified structural damage beyond fair wear and tear or unpaid municipal utility arrears are mutually agreed or arbitrated.'
      }),
      terms_locked: true
    },
    move_in: {
      tenant_confirmed: true,
      tenant_confirmed_at: '2026-04-01T09:15:00Z',
      tenant_tx_hash: '0x11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff',
      landlord_confirmed: true,
      landlord_confirmed_at: '2026-04-01T10:02:00Z',
      landlord_tx_hash: '0x223344556677889900aabbccddeeff11223344556677889900aabbccddeeff11'
    },
    early_termination: {
      tenant_approved: false,
      landlord_approved: false
    },
    inspections: [],
    settlement_proposal: null,
    dispute: null,
    payouts: {
      landlord_withdrawable_wei: '0',
      tenant_withdrawable_wei: '0',
      landlord_withdrawable_eth: '0.0',
      tenant_withdrawable_eth: '0.0',
      landlord_withdrawn: false,
      tenant_withdrawn: false,
      payout_completed: false
    },
    created_at: '2026-03-24T10:00:00Z',
    funded_at: '2026-03-24T14:30:00Z',
    activated_at: '2026-04-01T10:02:00Z',
    transactions: [
      {
        action: 'Escrow Agreement Created',
        tx_hash: '0x8394059182736451029384719203948571628394059182736451029384719203',
        timestamp: '2026-03-24T10:00:00Z',
        initiated_by: FARAI_LANDLORD_WALLET,
        actor_role: 'landlord',
        block_number: 5824120,
        verification_mode: 'academic_testnet',
        details: 'Agreement hash anchored for 12-month tenancy (0.7500 SEP ETH security deposit)'
      },
      {
        action: 'Tenant Funded Security Deposit',
        tx_hash: '0x5829103948571628394059182736451029384719203948571628394059182736',
        timestamp: '2026-03-24T14:30:00Z',
        initiated_by: CARREL_TENANT_WALLET,
        actor_role: 'tenant',
        block_number: 5824155,
        amount_wei: '750000000000000000',
        verified_on_chain: true,
        verification_mode: 'academic_testnet',
        details: '0.7500 SEP ETH locked in RentalDepositEscrow.sol (deposit remains locked for tenancy)'
      },
      {
        action: 'Dual Move-In Confirmed — Active Tenancy',
        tx_hash: '0x223344556677889900aabbccddeeff11223344556677889900aabbccddeeff11',
        timestamp: '2026-04-01T10:02:00Z',
        initiated_by: FARAI_LANDLORD_WALLET,
        actor_role: 'landlord',
        block_number: 5824198,
        verified_on_chain: true,
        verification_mode: 'academic_testnet',
        details: 'Both Tenant and Landlord confirmed key handover; deposit remains locked until tenancy end'
      }
    ]
  },
  {
    id: 'ESC-2026-002',
    listing_id: 'IT-HRE-2026-002',
    listing_title: 'Avondale Modern 3-Bedroom Duplex Townhouse',
    property_address: '14 Oxford Road, Avondale, Harare',
    property_thumbnail: '/src/assets/images/listing_avondale_townhouse_1792413892764.jpg',
    landlord_name: 'Farai Chidzero',
    landlord_wallet: FARAI_LANDLORD_WALLET,
    tenant_name: 'Ngonidzashe Carrel',
    tenant_wallet: CARREL_TENANT_WALLET,
    tenant_email: 'tenant@smartrental.co.zw',
    administrator_wallet: PLATFORM_ADMIN_WALLET,
    monthly_rent_usd: 1350,
    deposit_amount_usd: 1350,
    deposit_amount_eth: '0.4218',
    deposit_amount_wei: '421875000000000000',
    currency: 'USD',
    state: 'AWAITING_FUNDING',
    state_code: 0,
    blockchain_network: 'Ethereum Sepolia Testnet',
    contract_address: RENTAL_ESCROW_ADDRESS,
    terms_cid: 'bafybeiavondaleterms2026duplexleaseagrmnt',
    agreement: {
      agreement_id: 'AGR-2026-002',
      listing_id: 'IT-HRE-2026-002',
      monthly_rent_usd: 1350,
      security_deposit_usd: 1350,
      security_deposit_eth: '0.4218',
      deposit_amount_wei: '421875000000000000',
      tenancy_start_date: '2027-01-01',
      tenancy_end_date: '2027-12-31',
      move_in_deadline: '2027-01-10',
      deduction_conditions:
        'Full refund upon clean move-out inspection; verified appliance damage or utility arrears require mutual settlement approval or admin arbitration.',
      agreement_document_cid: 'bafybeiavondaleterms2026duplexleaseagrmnt',
      agreement_hash: computeAgreementHash({
        listingId: 'IT-HRE-2026-002',
        landlordWallet: FARAI_LANDLORD_WALLET,
        tenantWallet: CARREL_TENANT_WALLET,
        depositAmountWei: '421875000000000000',
        tenancyStartDate: '2027-01-01',
        tenancyEndDate: '2027-12-31',
        agreementDocumentCid: 'bafybeiavondaleterms2026duplexleaseagrmnt',
        deductionConditions:
          'Full refund upon clean move-out inspection; verified appliance damage or utility arrears require mutual settlement approval or admin arbitration.'
      }),
      terms_locked: false
    },
    move_in: {
      tenant_confirmed: false,
      landlord_confirmed: false
    },
    early_termination: {
      tenant_approved: false,
      landlord_approved: false
    },
    inspections: [],
    settlement_proposal: null,
    dispute: null,
    payouts: {
      landlord_withdrawable_wei: '0',
      tenant_withdrawable_wei: '0',
      landlord_withdrawable_eth: '0.0',
      tenant_withdrawable_eth: '0.0',
      landlord_withdrawn: false,
      tenant_withdrawn: false,
      payout_completed: false
    },
    created_at: '2026-03-25T11:20:00Z',
    transactions: [
      {
        action: 'Escrow Terms Initialized',
        tx_hash: '0x9948201938475610293847561029384756102938475610293847561029384756',
        timestamp: '2026-03-25T11:20:00Z',
        initiated_by: FARAI_LANDLORD_WALLET,
        actor_role: 'landlord',
        block_number: 5824410,
        verification_mode: 'academic_testnet',
        details: '0.4218 SEP ETH ($1,350 USD illustrative) security deposit awaiting approved tenant funding'
      }
    ]
  },
  {
    id: 'ESC-2026-003',
    listing_id: 'IT-HRE-2026-003',
    listing_title: 'Highlands Solar-Powered 4-Bed Executive Villa',
    property_address: '68 Enterprise Road, Highlands, Harare',
    property_thumbnail: '/src/assets/images/listing_highlands_villa_1792413893796.jpg',
    landlord_name: 'Farai Chidzero',
    landlord_wallet: FARAI_LANDLORD_WALLET,
    tenant_name: 'Ngonidzashe Carrel',
    tenant_wallet: CARREL_TENANT_WALLET,
    tenant_email: 'tenant@smartrental.co.zw',
    administrator_wallet: PLATFORM_ADMIN_WALLET,
    monthly_rent_usd: 2800,
    deposit_amount_usd: 2800,
    deposit_amount_eth: '0.8750',
    deposit_amount_wei: '875000000000000000',
    currency: 'USD',
    state: 'SETTLEMENT_PENDING',
    state_code: 3,
    blockchain_network: 'Ethereum Sepolia Testnet',
    contract_address: RENTAL_ESCROW_ADDRESS,
    funding_tx_hash: '0x7711223344556677889900aabbccddeeff11223344556677889900aabbccddee',
    last_verified_block: 5824802,
    terms_cid: 'bafybeihighlands7v2p6p3p5n6h44c6u3j27j6w5m2m7d5u7p9x',
    agreement: {
      agreement_id: 'AGR-2026-003',
      listing_id: 'IT-HRE-2026-003',
      monthly_rent_usd: 2800,
      security_deposit_usd: 2800,
      security_deposit_eth: '0.8750',
      deposit_amount_wei: '875000000000000000',
      tenancy_start_date: '2025-12-01',
      tenancy_end_date: '2026-11-30',
      move_in_deadline: '2025-12-07',
      deduction_conditions:
        'Security deposit held throughout tenancy. Move-out deductions require itemized evidence and dual party approval.',
      agreement_document_cid: 'bafybeihighlands7v2p6p3p5n6h44c6u3j27j6w5m2m7d5u7p9x',
      agreement_hash: computeAgreementHash({
        listingId: 'IT-HRE-2026-003',
        landlordWallet: FARAI_LANDLORD_WALLET,
        tenantWallet: CARREL_TENANT_WALLET,
        depositAmountWei: '875000000000000000',
        tenancyStartDate: '2025-12-01',
        tenancyEndDate: '2026-11-30',
        agreementDocumentCid: 'bafybeihighlands7v2p6p3p5n6h44c6u3j27j6w5m2m7d5u7p9x',
        deductionConditions:
          'Security deposit held throughout tenancy. Move-out deductions require itemized evidence and dual party approval.'
      }),
      terms_locked: true
    },
    move_in: {
      tenant_confirmed: true,
      tenant_confirmed_at: '2025-12-01T08:30:00Z',
      landlord_confirmed: true,
      landlord_confirmed_at: '2025-12-01T09:15:00Z'
    },
    early_termination: {
      tenant_approved: false,
      landlord_approved: false
    },
    inspections: [
      {
        submitted_by_role: 'landlord',
        submitted_at: '2026-12-01T11:00:00Z',
        condition_summary: 'Property returned clean overall; patio sliding gate motor sensor requires replacement.',
        damage_claimed_usd: 400,
        evidence_cids: ['QmHighlandsMoveOutGateSensorPhoto2026'],
        evidence_hash: '0x8833221100998877665544332211009988776655443322110099887766554433',
        landlord_comment: 'Requesting 0.1250 SEP ETH ($400) deduction for gate sensor repair; remaining 0.7500 SEP ETH refunded to tenant.'
      }
    ],
    settlement_proposal: {
      proposal_id: 'PROP-2026-003-1',
      proposal_hash: '0xaa99bb88cc77dd66ee55ff4400112233445566778899aabbccddeeff00112233',
      proposed_by: 'landlord',
      proposed_by_wallet: FARAI_LANDLORD_WALLET,
      original_deposit_wei: '875000000000000000',
      landlord_amount_wei: '125000000000000000',
      tenant_amount_wei: '750000000000000000',
      landlord_amount_eth: '0.125',
      tenant_amount_eth: '0.75',
      landlord_amount_usd: 400,
      tenant_amount_usd: 2400,
      explanation: 'Gate motor optical sensor replacement invoice ($400); balance returned in full to tenant.',
      evidence_cids: ['QmHighlandsMoveOutGateSensorPhoto2026'],
      tenant_approved: false,
      landlord_approved: true,
      landlord_approved_at: '2026-12-01T11:05:00Z',
      status: 'pending_approvals',
      proposed_at: '2026-12-01T11:05:00Z'
    },
    dispute: null,
    payouts: {
      landlord_withdrawable_wei: '0',
      tenant_withdrawable_wei: '0',
      landlord_withdrawable_eth: '0.0',
      tenant_withdrawable_eth: '0.0',
      landlord_withdrawn: false,
      tenant_withdrawn: false,
      payout_completed: false
    },
    created_at: '2025-11-28T10:00:00Z',
    funded_at: '2025-11-29T12:00:00Z',
    activated_at: '2025-12-01T09:15:00Z',
    transactions: [
      {
        action: 'Escrow Agreement Created',
        tx_hash: '0x4411223344556677889900aabbccddeeff11223344556677889900aabbccddee',
        timestamp: '2025-11-28T10:00:00Z',
        initiated_by: FARAI_LANDLORD_WALLET,
        actor_role: 'landlord',
        block_number: 5820100,
        verification_mode: 'academic_testnet',
        details: '0.8750 SEP ETH security deposit terms locked'
      },
      {
        action: 'Tenant Funded Security Deposit',
        tx_hash: '0x7711223344556677889900aabbccddeeff11223344556677889900aabbccddee',
        timestamp: '2025-11-29T12:00:00Z',
        initiated_by: CARREL_TENANT_WALLET,
        actor_role: 'tenant',
        block_number: 5820220,
        amount_wei: '875000000000000000',
        verified_on_chain: true,
        verification_mode: 'academic_testnet',
        details: '0.8750 SEP ETH locked for 12-month tenancy'
      },
      {
        action: 'Move-Out Settlement Proposed',
        tx_hash: '0xaa99bb88cc77dd66ee55ff4400112233445566778899aabbccddeeff00112233',
        timestamp: '2026-12-01T11:05:00Z',
        initiated_by: FARAI_LANDLORD_WALLET,
        actor_role: 'landlord',
        block_number: 5824802,
        verification_mode: 'academic_testnet',
        details: 'Proposed Landlord: 0.125 SEP ETH / Tenant Refund: 0.75 SEP ETH'
      }
    ]
  }
];

export const SEED_APPLICATIONS: RentalApplication[] = [
  {
    id: 'APP-2026-001',
    listing_id: 'IT-HRE-2026-001',
    listing_title: 'Borrowdale Contemporary 4-Bed Residence',
    applicant_name: 'Ngonidzashe Carrel',
    applicant_email: 'tenant@smartrental.co.zw',
    applicant_phone: '+263 77 912 3456',
    applicant_wallet: CARREL_TENANT_WALLET,
    proposed_move_in: '2026-04-01',
    occupants: 3,
    message: 'We are looking for a long-term executive lease. Verified wallet ready for escrow.',
    employment_status: 'Software Engineering Director',
    monthly_income_usd: 6500,
    status: 'escrow_initiated',
    created_at: '2026-03-22T09:10:00Z'
  },
  {
    id: 'APP-2026-002',
    listing_id: 'IT-HRE-2026-002',
    listing_title: 'Avondale Modern 3-Bedroom Duplex Townhouse',
    applicant_name: 'Blessing Ndlovu',
    applicant_email: 'blessing.n@econet.co.zw',
    applicant_phone: '+263 77 400 1198',
    applicant_wallet: BLESSING_TENANT_WALLET,
    proposed_move_in: '2027-01-15',
    occupants: 2,
    message: 'Couple working near Belgravia. Looking for secure townhouse with solar backup.',
    employment_status: 'Telecoms Manager',
    monthly_income_usd: 3800,
    status: 'pending',
    created_at: '2026-03-23T15:45:00Z'
  }
];
