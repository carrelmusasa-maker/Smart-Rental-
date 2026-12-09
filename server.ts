import express, { Request, Response } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ViteDevServer } from 'vite';
import dotenv from 'dotenv';
import { ethers } from 'ethers';

import { SEED_LISTINGS, SEED_ESCROWS, SEED_APPLICATIONS } from './src/data/seedListings.ts';
import { PropertyListing, RentalApplication } from './src/types/property.ts';
import {
  EscrowEngine,
  EscrowRuleError,
  ActorRole,
  AuditLogEntry
} from './server/escrowEngine.ts';
import { PersistenceStore } from './server/persistence.ts';
import {
  AuthenticatedRequest,
  issueSessionToken,
  requireAuth
} from './server/auth.ts';
import {
  IS_UPGRADED_ESCROW_DEPLOYED,
  RENTAL_ESCROW_ABI,
  RENTAL_ESCROW_ADDRESS,
  SEPOLIA_PUBLIC_RPCS
} from './src/services/blockchain.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ReceiptFetcher {
  getTransactionReceipt(txHash: string): Promise<any>;
}

export interface ReceiptVerificationParams {
  txHash?: string;
  verificationMode?: string;
  expectedEventName:
    | 'EscrowCreated'
    | 'EscrowFunded'
    | 'MoveInConfirmed'
    | 'EscrowCancelled'
    | 'EarlyTerminationApproved'
    | 'SettlementInitiated'
    | 'SettlementProposed'
    | 'SettlementApproved'
    | 'DisputeRaised'
    | 'DisputeResolved'
    | 'Withdrawn';
  expectedEscrowId?: string;
  expectedActorAddress?: string;
  expectedAmountWei?: string;
  expectedLandlordWei?: string;
  expectedTenantWei?: string;
}

export async function verifyEscrowOnChainReceipt(
  params: ReceiptVerificationParams,
  customFetcher?: ReceiptFetcher
): Promise<{ verified: boolean; blockNumber?: number; proposalHash?: string }> {
  if (params.verificationMode !== 'metamask_sepolia') {
    return { verified: true };
  }
  if (!IS_UPGRADED_ESCROW_DEPLOYED) {
    throw new EscrowRuleError(
      400,
      'Upgraded RentalDepositEscrow contract is not configured on Sepolia. Legacy escrow address cannot be verified.'
    );
  }
  if (!params.txHash || !/^0x[a-fA-F0-9]{64}$/.test(params.txHash)) {
    throw new EscrowRuleError(400, 'A valid 66-character Sepolia transaction hash is required.');
  }

  const fetchWithProvider = async (fetcher: ReceiptFetcher) => {
    const receipt = await fetcher.getTransactionReceipt(params.txHash!);
    if (!receipt) {
      throw new EscrowRuleError(
        409,
        'Sepolia transaction is still pending or not found on-chain. Wait for confirmation before syncing.'
      );
    }
    if (Number(receipt.status) !== 1) {
      throw new EscrowRuleError(400, 'On-chain transaction reverted (status 0). Database not updated.');
    }
    if (!receipt.to || receipt.to.toLowerCase() !== RENTAL_ESCROW_ADDRESS.toLowerCase()) {
      throw new EscrowRuleError(400, 'Transaction target address does not match RentalDepositEscrow contract.');
    }
    if (
      params.expectedActorAddress &&
      receipt.from &&
      receipt.from.toLowerCase() !== params.expectedActorAddress.toLowerCase()
    ) {
      throw new EscrowRuleError(
        403,
        'On-chain transaction sender address does not match authenticated wallet.'
      );
    }

    const iface = new ethers.Interface(RENTAL_ESCROW_ABI);
    const expectedTopicHash = params.expectedEscrowId
      ? ethers.id(params.expectedEscrowId).toLowerCase()
      : null;

    let matchedEvent = false;
    let extractedProposalHash: string | undefined;

    for (const log of receipt.logs || []) {
      if (!log.address || log.address.toLowerCase() !== RENTAL_ESCROW_ADDRESS.toLowerCase()) {
        continue;
      }
      try {
        const parsed = iface.parseLog(log);
        if (!parsed || parsed.name !== params.expectedEventName) {
          continue;
        }
        if (expectedTopicHash) {
          const escrowArg = parsed.args?.escrowId;
          const argTopicHash =
            typeof escrowArg === 'string'
              ? ethers.id(escrowArg).toLowerCase()
              : String(escrowArg?.hash || '').toLowerCase();
          if (argTopicHash !== expectedTopicHash) {
            continue;
          }
        }

        if (
          params.expectedEventName === 'EscrowFunded' &&
          params.expectedAmountWei !== undefined &&
          BigInt(parsed.args.amount) !== BigInt(params.expectedAmountWei)
        ) {
          throw new EscrowRuleError(400, 'On-chain EscrowFunded amount does not match agreement deposit.');
        }

        if (params.expectedEventName === 'SettlementProposed') {
          if (
            params.expectedLandlordWei !== undefined &&
            BigInt(parsed.args.landlordAmount) !== BigInt(params.expectedLandlordWei)
          ) {
            throw new EscrowRuleError(400, 'On-chain SettlementProposed landlord allocation mismatch.');
          }
          if (
            params.expectedTenantWei !== undefined &&
            BigInt(parsed.args.tenantAmount) !== BigInt(params.expectedTenantWei)
          ) {
            throw new EscrowRuleError(400, 'On-chain SettlementProposed tenant allocation mismatch.');
          }
          if (parsed.args.proposalHash) {
            extractedProposalHash = String(parsed.args.proposalHash);
          }
        }

        if (params.expectedEventName === 'DisputeResolved') {
          if (
            params.expectedLandlordWei !== undefined &&
            BigInt(parsed.args.landlordShare) !== BigInt(params.expectedLandlordWei)
          ) {
            throw new EscrowRuleError(400, 'On-chain DisputeResolved landlord share mismatch.');
          }
          if (
            params.expectedTenantWei !== undefined &&
            BigInt(parsed.args.tenantShare) !== BigInt(params.expectedTenantWei)
          ) {
            throw new EscrowRuleError(400, 'On-chain DisputeResolved tenant share mismatch.');
          }
        }

        if (
          params.expectedEventName === 'Withdrawn' &&
          params.expectedActorAddress &&
          String(parsed.args.recipient).toLowerCase() !== params.expectedActorAddress.toLowerCase()
        ) {
          throw new EscrowRuleError(403, 'On-chain Withdrawn recipient does not match authenticated user.');
        }

        matchedEvent = true;
        break;
      } catch (err) {
        if (err instanceof EscrowRuleError) throw err;
      }
    }

    if (!matchedEvent) {
      throw new EscrowRuleError(
        400,
        `Sepolia receipt did not emit expected ${params.expectedEventName} event for escrow ${params.expectedEscrowId || ''}.`
      );
    }

    return {
      verified: true,
      blockNumber: Number(receipt.blockNumber),
      proposalHash: extractedProposalHash
    };
  };

  if (customFetcher) {
    return fetchWithProvider(customFetcher);
  }

  for (const rpcUrl of SEPOLIA_PUBLIC_RPCS) {
    try {
      const provider = new ethers.JsonRpcProvider(rpcUrl);
      return await fetchWithProvider(provider);
    } catch (err: any) {
      if (err instanceof EscrowRuleError) throw err;
    }
  }

  throw new EscrowRuleError(
    503,
    'Unable to reach Sepolia RPC to verify MetaMask transaction receipt. Please retry shortly.'
  );
}

function handleEscrowError(res: Response, err: unknown) {
  if (err instanceof EscrowRuleError) {
    return res.status(err.statusCode).json({ success: false, error: err.message });
  }
  console.error('Escrow API Error:', err);
  return res.status(500).json({ success: false, error: 'Internal escrow engine error' });
}

function assertActorAddressMatchesSession(
  req: AuthenticatedRequest,
  bodyAddress?: unknown
): string {
  const session = req.authSession!;
  if (
    typeof bodyAddress === 'string' &&
    bodyAddress.trim() !== '' &&
    bodyAddress.trim().toLowerCase() !== session.walletAddress.toLowerCase()
  ) {
    throw new EscrowRuleError(
      403,
      'Requested actor wallet address does not match your authenticated session wallet.'
    );
  }
  return session.walletAddress;
}

const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'log-001',
    action: 'SYSTEM_BOOTSTRAP',
    timestamp: new Date().toISOString(),
    user: 'System Engine',
    actor_address: '0x4990D0915e589a19c6e3be175b9f715f7AC19d1E',
    target_id: 'PropertyRegistry.sol',
    details: 'Smart Rental backend API initialized with SQLite persistence and strict RBAC'
  },
  {
    id: 'log-002',
    action: 'LISTING_HASH_ANCHORED',
    timestamp: '2026-03-15T10:12:00Z',
    user: 'Farai Chidzero',
    actor_address: '0x92b957754b2a8D67280a8F7523f2d642e64f691e',
    target_id: 'IT-HRE-2026-001',
    details: 'Keccak-256 hash 0x29ef...7c10 anchored on Sepolia block 5824120'
  },
  {
    id: 'log-003',
    action: 'TENANCY_ACTIVATED',
    timestamp: '2026-04-01T10:02:00Z',
    user: 'Dual Consensus',
    actor_address: '0x71C8a18c3B1ac269c6B147d1C34151acEB9B0688',
    target_id: 'ESC-2026-001',
    details: '0.7500 SEP ETH locked in RentalDepositEscrow.sol for 12-month active tenancy'
  }
];

export function createApp(options?: { dbPath?: string; receiptFetcher?: ReceiptFetcher }) {
  const app = express();
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  const store = new PersistenceStore(options?.dbPath);
  store.seedIfEmpty({
    properties: SEED_LISTINGS,
    applications: SEED_APPLICATIONS,
    escrows: SEED_ESCROWS,
    auditLogs: INITIAL_AUDIT_LOGS
  });

  const listingsStore: PropertyListing[] = store.loadProperties();
  const applicationsStore: RentalApplication[] = store.loadApplications();
  const escrowEngine = new EscrowEngine([], [], store);

  const appendAudit = (entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => {
    const record: AuditLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry
    };
    escrowEngine.auditLogs.unshift(record);
    store.insertAuditLog(record);
  };

  // Healthcheck
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      success: true,
      status: 'ok',
      sqlite: true,
      upgradedEscrowDeployed: IS_UPGRADED_ESCROW_DEPLOYED,
      contractAddress: RENTAL_ESCROW_ADDRESS
    });
  });

  // Authentication Endpoints (HMAC-signed session token)
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { role, name, email, walletAddress } = req.body || {};
    if (role !== 'tenant' && role !== 'landlord' && role !== 'admin') {
      return res.status(400).json({
        success: false,
        error: 'Valid role (tenant, landlord, or admin) is required.'
      });
    }
    const issued = issueSessionToken({ role, name, email, walletAddress });
    return res.json({ success: true, data: issued });
  });

  app.post('/api/auth/wallet', requireAuth(), (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const { walletAddress } = req.body || {};
    if (
      !walletAddress ||
      typeof walletAddress !== 'string' ||
      !ethers.isAddress(walletAddress.trim()) ||
      walletAddress.trim() === ethers.ZeroAddress
    ) {
      return res.status(400).json({
        success: false,
        error: 'A valid non-zero Ethereum wallet address is required.'
      });
    }
    const issued = issueSessionToken({
      role: session.role,
      name: session.name,
      email: session.email,
      walletAddress: walletAddress.trim()
    });
    return res.json({ success: true, data: issued });
  });

  // 1. Properties
  app.get('/api/properties', (req: Request, res: Response) => {
    const { city, category, minPrice, maxPrice, bedrooms, search } = req.query;
    let results = [...listingsStore];

    if (city && typeof city === 'string' && city !== 'all') {
      results = results.filter((p) => p.city.toLowerCase() === city.toLowerCase());
    }
    if (category && typeof category === 'string' && category !== 'all') {
      results = results.filter((p) => p.category.toLowerCase() === category.toLowerCase());
    }
    if (minPrice) {
      results = results.filter((p) => p.price >= Number(minPrice));
    }
    if (maxPrice) {
      results = results.filter((p) => p.price <= Number(maxPrice));
    }
    if (bedrooms && bedrooms !== 'all') {
      results = results.filter((p) => p.bedrooms >= Number(bedrooms));
    }
    if (search && typeof search === 'string') {
      const s = search.toLowerCase();
      results = results.filter(
        (p) =>
          p.title.toLowerCase().includes(s) ||
          p.suburb.toLowerCase().includes(s) ||
          p.city.toLowerCase().includes(s) ||
          p.description.toLowerCase().includes(s)
      );
    }

    res.json({ success: true, count: results.length, data: results });
  });

  app.get('/api/properties/:id', (req: Request, res: Response) => {
    const property = listingsStore.find((p) => p.id === req.params.id);
    if (!property) {
      return res.status(404).json({ success: false, error: 'Property not found' });
    }

    property.views_count += 1;
    store.upsertProperty(property);
    res.json({ success: true, data: property });
  });

  app.post('/api/properties', requireAuth(['landlord']), (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const body = req.body || {};

    if (!body.title || !body.price || body.latitude === undefined || body.longitude === undefined) {
      return res.status(400).json({ success: false, error: 'Missing required listing parameters' });
    }

    const lat = Number(body.latitude);
    const lng = Number(body.longitude);
    if (isNaN(lat) || lat < -90 || lat > 90 || isNaN(lng) || lng < -180 || lng > 180) {
      return res.status(400).json({ success: false, error: 'Invalid geographic coordinates provided' });
    }

    const year = new Date().getFullYear();
    const cityPrefix = (body.city || 'HRE').substring(0, 3).toUpperCase();
    const requestedId = typeof body.id === 'string' ? body.id.trim() : '';
    const isValidRequestedId =
      /^IT-[A-Z0-9-]{4,32}$/.test(requestedId) &&
      !listingsStore.some((p) => p.id === requestedId);

    let listingId = requestedId;
    if (!isValidRequestedId) {
      let seq = listingsStore.length + 1;
      listingId = `IT-${cityPrefix}-${year}-${String(seq).padStart(3, '0')}`;
      while (listingsStore.some((p) => p.id === listingId)) {
        seq += 1;
        listingId = `IT-${cityPrefix}-${year}-${String(seq).padStart(3, '0')}`;
      }
    }

    const newProperty: PropertyListing = {
      id: listingId,
      title: String(body.title),
      category: body.category || 'House',
      description: body.description || '',
      price: Number(body.price),
      currency: body.currency || 'USD',
      deposit_amount: Number(body.deposit_amount || body.price),
      bedrooms: Number(body.bedrooms || 1),
      bathrooms: Number(body.bathrooms || 1),
      area_sqm: body.area_sqm ? Number(body.area_sqm) : 150,
      furnishing: body.furnishing || 'Unfurnished',
      availability: body.availability || 'Immediate',
      features: Array.isArray(body.features) ? body.features : ['Borehole', 'Solar Backup'],
      address: body.address || '',
      suburb: body.suburb || 'Borrowdale',
      city: body.city || 'Harare',
      country: body.country || 'Zimbabwe',
      latitude: lat,
      longitude: lng,
      location_precision: body.location_precision === 'approximate' ? 'approximate' : 'exact',
      location_updated_at: new Date().toISOString(),
      images:
        Array.isArray(body.images) && body.images.length > 0
          ? body.images
          : ['/images/hero_property_estate_1792413892900.jpg'],
      documents: Array.isArray(body.documents) ? body.documents : [],
      ipfs_cid: body.ipfs_cid || `bafybei${Math.random().toString(36).substring(2, 12)}`,
      landlord_id: body.landlord_id || 'usr_landlord_current',
      landlord_name: body.landlord_name || session.name,
      landlord_email: body.landlord_email || session.email,
      landlord_phone: body.landlord_phone || '+263 77 100 0000',
      landlord_address: session.walletAddress,
      is_landlord_verified: true,
      blockchain_status: body.blockchain_status || 'unregistered',
      blockchain_tx_hash: body.blockchain_tx_hash,
      blockchain_registered_at: body.blockchain_registered_at,
      on_chain_content_hash: body.on_chain_content_hash,
      status: 'published',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_sample: false,
      views_count: 1,
      applications_count: 0
    };

    listingsStore.unshift(newProperty);
    store.upsertProperty(newProperty);

    appendAudit({
      action: 'PROPERTY_CREATED',
      user: newProperty.landlord_name,
      actor_address: session.walletAddress,
      target_id: newProperty.id,
      details: `${newProperty.title} ($${newProperty.price}/mo) ${
        newProperty.blockchain_status === 'registered' ? 'anchored on Sepolia' : 'saved as draft'
      }`
    });

    res.status(201).json({ success: true, data: newProperty });
  });

  app.put('/api/properties/:id', requireAuth(['landlord']), (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const index = listingsStore.findIndex((p) => p.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ success: false, error: 'Property not found' });
    }

    const existing = listingsStore[index];
    if (existing.landlord_address.toLowerCase() !== session.walletAddress.toLowerCase()) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: only the listing owner landlord can modify this property.'
      });
    }

    const body = req.body || {};
    const updated: PropertyListing = {
      ...existing,
      ...body,
      id: existing.id,
      landlord_address: existing.landlord_address,
      updated_at: new Date().toISOString()
    };

    if (
      (body.price !== undefined && body.price !== existing.price) ||
      (body.latitude !== undefined && body.latitude !== existing.latitude) ||
      (body.longitude !== undefined && body.longitude !== existing.longitude) ||
      (body.deposit_amount !== undefined && body.deposit_amount !== existing.deposit_amount)
    ) {
      if (existing.blockchain_status === 'registered') {
        updated.blockchain_status = 'mismatch';
      }
    }

    listingsStore[index] = updated;
    store.upsertProperty(updated);

    appendAudit({
      action: 'PROPERTY_UPDATED',
      user: updated.landlord_name,
      actor_address: session.walletAddress,
      target_id: updated.id,
      details: `Updated fields: ${Object.keys(body).join(', ')}`
    });

    res.json({ success: true, data: updated });
  });

  app.put(
    '/api/properties/:id/moderation',
    requireAuth(['admin']),
    (req: AuthenticatedRequest, res: Response) => {
      const session = req.authSession!;
      const index = listingsStore.findIndex((p) => p.id === req.params.id);
      if (index === -1) {
        return res.status(404).json({ success: false, error: 'Property not found' });
      }

      const { status, reason } = req.body || {};
      if (status !== 'published' && status !== 'flagged' && status !== 'archived') {
        return res.status(400).json({ success: false, error: 'Invalid moderation status' });
      }

      const updated: PropertyListing = {
        ...listingsStore[index],
        status,
        updated_at: new Date().toISOString()
      };

      listingsStore[index] = updated;
      store.upsertProperty(updated);

      appendAudit({
        action: status === 'flagged' ? 'LISTING_FLAGGED' : 'LISTING_RESTORED',
        user: 'Administrator',
        actor_address: session.walletAddress,
        target_id: updated.id,
        details: reason || `Listing status set to ${status}`
      });

      res.json({ success: true, data: updated });
    }
  );

  // 2. Genuine Security Deposit Escrows API (Strict server-verified RBAC)
  app.get('/api/escrows', requireAuth(), (req: AuthenticatedRequest, res: Response) => {
    try {
      const session = req.authSession!;
      const data = escrowEngine.listEscrows(session.role, session.walletAddress);
      res.json({ success: true, count: data.length, data });
    } catch (err) {
      handleEscrowError(res, err);
    }
  });

  app.get('/api/escrows/:id', requireAuth(), (req: AuthenticatedRequest, res: Response) => {
    try {
      const session = req.authSession!;
      const data = escrowEngine.getEscrowById(req.params.id, session.role, session.walletAddress);
      res.json({ success: true, data });
    } catch (err) {
      handleEscrowError(res, err);
    }
  });

  app.post('/api/escrows', requireAuth(['landlord']), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const session = req.authSession!;
      const body = req.body || {};
      const actorAddress = assertActorAddressMatchesSession(req, body.actorAddress);
      const listing = listingsStore.find((p) => p.id === body.listing_id);
      if (!listing) {
        return res.status(404).json({ success: false, error: 'Referenced property listing not found' });
      }
      if (listing.landlord_address.toLowerCase() !== actorAddress.toLowerCase()) {
        return res.status(403).json({
          success: false,
          error: 'Access denied: only the listing owner landlord can initialize an escrow for this property.'
        });
      }

      const receipt = await verifyEscrowOnChainReceipt(
        {
          txHash: body.txHash,
          verificationMode: body.verificationMode,
          expectedEventName: 'EscrowCreated',
          expectedEscrowId: body.escrow_id,
          expectedActorAddress: actorAddress
        },
        options?.receiptFetcher
      );

      const created = escrowEngine.createEscrow({
        escrowId: body.escrow_id,
        actorRole: 'landlord',
        actorAddress,
        listing,
        tenantName: body.tenant_name,
        tenantWallet: body.tenant_wallet,
        tenantEmail: body.tenant_email,
        tenancyStartDate: body.tenancy_start_date,
        tenancyEndDate: body.tenancy_end_date,
        moveInDeadline: body.move_in_deadline,
        deductionConditions: body.deduction_conditions,
        depositAmountUsd: body.deposit_amount_usd,
        depositAmountWei: body.deposit_amount_wei,
        txHash: body.txHash,
        blockNumber: receipt.blockNumber || body.blockNumber,
        verificationMode: body.verificationMode
      });

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      handleEscrowError(res, err);
    }
  });

  app.post(
    '/api/escrows/:id/fund',
    requireAuth(['tenant']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = req.body || {};
        const actorAddress = assertActorAddressMatchesSession(req, body.actorAddress);
        const existing = escrowEngine.getEscrowById(req.params.id, 'tenant', actorAddress);
        const receipt = await verifyEscrowOnChainReceipt(
          {
            txHash: body.txHash,
            verificationMode: body.verificationMode,
            expectedEventName: 'EscrowFunded',
            expectedEscrowId: existing.id,
            expectedActorAddress: actorAddress,
            expectedAmountWei: existing.deposit_amount_wei
          },
          options?.receiptFetcher
        );

        const updated = escrowEngine.fundEscrow({
          escrowId: req.params.id,
          actorRole: 'tenant',
          actorAddress,
          amountWei: String(body.amountWei || '0'),
          txHash: body.txHash,
          blockNumber: receipt.blockNumber || body.blockNumber,
          verificationMode: body.verificationMode,
          verifiedOnChain: receipt.verified
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        handleEscrowError(res, err);
      }
    }
  );

  app.post(
    '/api/escrows/:id/move-in',
    requireAuth(['tenant', 'landlord']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const session = req.authSession!;
        const body = req.body || {};
        const actorAddress = assertActorAddressMatchesSession(req, body.actorAddress);
        const receipt = await verifyEscrowOnChainReceipt(
          {
            txHash: body.txHash,
            verificationMode: body.verificationMode,
            expectedEventName: 'MoveInConfirmed',
            expectedEscrowId: req.params.id,
            expectedActorAddress: actorAddress
          },
          options?.receiptFetcher
        );

        const updated = escrowEngine.confirmMoveIn({
          escrowId: req.params.id,
          actorRole: session.role,
          actorAddress,
          txHash: body.txHash,
          blockNumber: receipt.blockNumber || body.blockNumber,
          verificationMode: body.verificationMode
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        handleEscrowError(res, err);
      }
    }
  );

  app.post(
    '/api/escrows/:id/cancel',
    requireAuth(['tenant', 'landlord']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const session = req.authSession!;
        const body = req.body || {};
        const actorAddress = assertActorAddressMatchesSession(req, body.actorAddress);
        await verifyEscrowOnChainReceipt(
          {
            txHash: body.txHash,
            verificationMode: body.verificationMode,
            expectedEventName: 'EscrowCancelled',
            expectedEscrowId: req.params.id,
            expectedActorAddress: actorAddress
          },
          options?.receiptFetcher
        );

        const updated = escrowEngine.cancelEscrow({
          escrowId: req.params.id,
          actorRole: session.role,
          actorAddress,
          reason: body.reason,
          txHash: body.txHash
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        handleEscrowError(res, err);
      }
    }
  );

  app.post(
    '/api/escrows/:id/early-termination',
    requireAuth(['tenant', 'landlord']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const session = req.authSession!;
        const body = req.body || {};
        const actorAddress = assertActorAddressMatchesSession(req, body.actorAddress);
        await verifyEscrowOnChainReceipt(
          {
            txHash: body.txHash,
            verificationMode: body.verificationMode,
            expectedEventName: 'EarlyTerminationApproved',
            expectedEscrowId: req.params.id,
            expectedActorAddress: actorAddress
          },
          options?.receiptFetcher
        );

        const updated = escrowEngine.approveEarlyTermination({
          escrowId: req.params.id,
          actorRole: session.role,
          actorAddress,
          txHash: body.txHash
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        handleEscrowError(res, err);
      }
    }
  );

  app.post(
    '/api/escrows/:id/inspection',
    requireAuth(['tenant', 'landlord']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const session = req.authSession!;
        const body = req.body || {};
        const actorAddress = assertActorAddressMatchesSession(req, body.actorAddress);
        const existing = escrowEngine.getEscrowById(req.params.id, session.role, actorAddress);

        if (body.initiateSettlement && existing.state === 'ACTIVE_TENANCY') {
          await verifyEscrowOnChainReceipt(
            {
              txHash: body.txHash,
              verificationMode: body.verificationMode,
              expectedEventName: 'SettlementInitiated',
              expectedEscrowId: req.params.id,
              expectedActorAddress: actorAddress
            },
            options?.receiptFetcher
          );
        }

        const updated = escrowEngine.submitInspection({
          escrowId: req.params.id,
          actorRole: session.role,
          actorAddress,
          conditionSummary: body.conditionSummary || 'Move-out property condition report',
          damageClaimedUsd:
            body.damageClaimedUsd !== undefined ? Number(body.damageClaimedUsd) : undefined,
          evidenceCids: Array.isArray(body.evidenceCids) ? body.evidenceCids : [],
          comment: body.comment,
          initiateSettlement: Boolean(body.initiateSettlement),
          txHash: body.txHash
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        handleEscrowError(res, err);
      }
    }
  );

  app.post(
    '/api/escrows/:id/settlement',
    requireAuth(['tenant', 'landlord']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const session = req.authSession!;
        const body = req.body || {};
        const actorAddress = assertActorAddressMatchesSession(req, body.actorAddress);
        const receipt = await verifyEscrowOnChainReceipt(
          {
            txHash: body.txHash,
            verificationMode: body.verificationMode,
            expectedEventName: 'SettlementProposed',
            expectedEscrowId: req.params.id,
            expectedActorAddress: actorAddress,
            expectedLandlordWei: String(body.landlordAmountWei ?? '0'),
            expectedTenantWei: String(body.tenantAmountWei ?? '0')
          },
          options?.receiptFetcher
        );

        const updated = escrowEngine.proposeSettlement({
          escrowId: req.params.id,
          actorRole: session.role,
          actorAddress,
          landlordAmountWei: String(body.landlordAmountWei ?? '0'),
          tenantAmountWei: String(body.tenantAmountWei ?? '0'),
          explanation: body.explanation || '',
          evidenceCids: Array.isArray(body.evidenceCids) ? body.evidenceCids : [],
          proposalHashOverride: receipt.proposalHash || body.proposalHashOverride,
          txHash: body.txHash,
          blockNumber: receipt.blockNumber || body.blockNumber,
          verificationMode: body.verificationMode
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        handleEscrowError(res, err);
      }
    }
  );

  app.post(
    '/api/escrows/:id/approve-settlement',
    requireAuth(['tenant', 'landlord']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const session = req.authSession!;
        const body = req.body || {};
        const actorAddress = assertActorAddressMatchesSession(req, body.actorAddress);
        const receipt = await verifyEscrowOnChainReceipt(
          {
            txHash: body.txHash,
            verificationMode: body.verificationMode,
            expectedEventName: 'SettlementApproved',
            expectedEscrowId: req.params.id,
            expectedActorAddress: actorAddress
          },
          options?.receiptFetcher
        );

        const updated = escrowEngine.approveSettlement({
          escrowId: req.params.id,
          actorRole: session.role,
          actorAddress,
          proposalHash: String(body.proposalHash || ''),
          txHash: body.txHash,
          blockNumber: receipt.blockNumber || body.blockNumber,
          verificationMode: body.verificationMode
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        handleEscrowError(res, err);
      }
    }
  );

  app.post(
    '/api/escrows/:id/disputes',
    requireAuth(['tenant', 'landlord']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const session = req.authSession!;
        const body = req.body || {};
        const actorAddress = assertActorAddressMatchesSession(req, body.actorAddress);
        const existing = escrowEngine.getEscrowById(req.params.id, session.role, actorAddress);

        const receipt =
          existing.state !== 'DISPUTED'
            ? await verifyEscrowOnChainReceipt(
                {
                  txHash: body.txHash,
                  verificationMode: body.verificationMode,
                  expectedEventName: 'DisputeRaised',
                  expectedEscrowId: req.params.id,
                  expectedActorAddress: actorAddress
                },
                options?.receiptFetcher
              )
            : { verified: true, blockNumber: undefined };

        const updated = escrowEngine.raiseDispute({
          escrowId: req.params.id,
          actorRole: session.role,
          actorAddress,
          reason: body.reason || 'Deposit dispute raised',
          explanation: body.explanation,
          evidenceCids: Array.isArray(body.evidenceCids) ? body.evidenceCids : [],
          txHash: body.txHash,
          blockNumber: receipt.blockNumber || body.blockNumber,
          verificationMode: body.verificationMode
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        handleEscrowError(res, err);
      }
    }
  );

  app.post(
    '/api/escrows/:id/resolve',
    requireAuth(['admin']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = req.body || {};
        const actorAddress = assertActorAddressMatchesSession(req, body.actorAddress);
        const receipt = await verifyEscrowOnChainReceipt(
          {
            txHash: body.txHash,
            verificationMode: body.verificationMode,
            expectedEventName: 'DisputeResolved',
            expectedEscrowId: req.params.id,
            expectedActorAddress: actorAddress,
            expectedLandlordWei: String(body.landlordAllocationWei ?? '0'),
            expectedTenantWei: String(body.tenantAllocationWei ?? '0')
          },
          options?.receiptFetcher
        );

        const updated = escrowEngine.resolveDispute({
          escrowId: req.params.id,
          actorRole: 'admin',
          actorAddress,
          landlordAllocationWei: String(body.landlordAllocationWei ?? '0'),
          tenantAllocationWei: String(body.tenantAllocationWei ?? '0'),
          decisionReason: body.decisionReason || '',
          txHash: body.txHash,
          blockNumber: receipt.blockNumber || body.blockNumber,
          verificationMode: body.verificationMode
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        handleEscrowError(res, err);
      }
    }
  );

  app.post(
    '/api/escrows/:id/withdraw',
    requireAuth(['tenant', 'landlord']),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const session = req.authSession!;
        const body = req.body || {};
        const actorAddress = assertActorAddressMatchesSession(req, body.actorAddress);
        const receipt = await verifyEscrowOnChainReceipt(
          {
            txHash: body.txHash,
            verificationMode: body.verificationMode,
            expectedEventName: 'Withdrawn',
            expectedEscrowId: req.params.id,
            expectedActorAddress: actorAddress
          },
          options?.receiptFetcher
        );

        const updated = escrowEngine.withdrawPayout({
          escrowId: req.params.id,
          actorRole: session.role,
          actorAddress,
          txHash: body.txHash,
          blockNumber: receipt.blockNumber || body.blockNumber,
          verificationMode: body.verificationMode
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        handleEscrowError(res, err);
      }
    }
  );

  app.get(
    '/api/escrows/:id/transactions',
    requireAuth(),
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const session = req.authSession!;
        const escrow = escrowEngine.getEscrowById(req.params.id, session.role, session.walletAddress);
        res.json({ success: true, data: escrow.transactions });
      } catch (err) {
        handleEscrowError(res, err);
      }
    }
  );

  app.get('/api/escrows/:id/audit', requireAuth(), (req: AuthenticatedRequest, res: Response) => {
    try {
      const session = req.authSession!;
      const escrow = escrowEngine.getEscrowById(req.params.id, session.role, session.walletAddress);
      const logs = escrowEngine.auditLogs.filter((l) => l.target_id === escrow.id);
      res.json({ success: true, data: logs });
    } catch (err) {
      handleEscrowError(res, err);
    }
  });

  // 3. Applications (Role-scoped visibility & listing-owner authorization)
  app.get('/api/applications', requireAuth(), (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const walletLower = session.walletAddress.toLowerCase();

    let scoped = applicationsStore;
    if (session.role === 'tenant') {
      const emailLower = session.email.toLowerCase();
      scoped = applicationsStore.filter(
        (a) =>
          (a.applicant_wallet && a.applicant_wallet.toLowerCase() === walletLower) ||
          (!a.applicant_wallet && a.applicant_email.toLowerCase() === emailLower)
      );
    } else if (session.role === 'landlord') {
      const ownedListingIds = new Set(
        listingsStore
          .filter((p) => p.landlord_address.toLowerCase() === walletLower)
          .map((p) => p.id)
      );
      scoped = applicationsStore.filter((a) => ownedListingIds.has(a.listing_id));
    }

    res.json({ success: true, count: scoped.length, data: scoped });
  });

  app.post('/api/applications', requireAuth(['tenant']), (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const {
      listing_id,
      applicant_name,
      applicant_email,
      applicant_phone,
      proposed_move_in,
      occupants,
      message,
      employment_status,
      monthly_income_usd
    } = req.body || {};

    if (!listing_id || typeof listing_id !== 'string') {
      return res.status(400).json({ success: false, error: 'Property listing_id is required' });
    }

    const listing = listingsStore.find((p) => p.id === listing_id);
    if (!listing) {
      return res.status(404).json({ success: false, error: 'Referenced property listing not found' });
    }
    if (listing.status === 'flagged' || listing.status === 'archived') {
      return res.status(400).json({
        success: false,
        error: 'This listing is currently unavailable for rental applications.'
      });
    }

    const year = new Date().getFullYear();
    let appSeq = applicationsStore.length + 1;
    let nextAppId = `APP-${year}-${String(appSeq).padStart(3, '0')}`;
    while (applicationsStore.some((a) => a.id === nextAppId)) {
      appSeq += 1;
      nextAppId = `APP-${year}-${String(appSeq).padStart(3, '0')}`;
    }

    const defaultMoveIn = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const newApp: RentalApplication = {
      id: nextAppId,
      listing_id: listing.id,
      listing_title: listing.title,
      applicant_name: String(applicant_name || session.name).trim(),
      applicant_email: String(applicant_email || session.email).trim(),
      applicant_wallet: session.walletAddress,
      applicant_phone: String(applicant_phone || ''),
      proposed_move_in: proposed_move_in || defaultMoveIn,
      occupants: Math.max(1, Number(occupants || 1)),
      message: String(message || ''),
      employment_status: String(employment_status || 'Employed'),
      monthly_income_usd: Math.max(0, Number(monthly_income_usd || 0)),
      status: 'pending',
      created_at: new Date().toISOString()
    };

    applicationsStore.unshift(newApp);
    store.upsertApplication(newApp);

    listing.applications_count += 1;
    store.upsertProperty(listing);

    appendAudit({
      action: 'APPLICATION_SUBMITTED',
      user: newApp.applicant_name,
      actor_address: session.walletAddress,
      target_id: newApp.id,
      details: `${newApp.applicant_name} applied for ${newApp.listing_id}`
    });

    res.status(201).json({ success: true, data: newApp });
  });

  app.put('/api/applications/:id', requireAuth(['landlord']), (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const index = applicationsStore.findIndex((a) => a.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ success: false, error: 'Application not found' });
    }

    const existingApp = applicationsStore[index];
    const listing = listingsStore.find((p) => p.id === existingApp.listing_id);
    if (listing && listing.landlord_address.toLowerCase() !== session.walletAddress.toLowerCase()) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: only the listing owner landlord can review this application.'
      });
    }

    const { status } = req.body || {};
    if (!['pending', 'approved', 'rejected', 'escrow_initiated'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid application status' });
    }

    const updated: RentalApplication = {
      ...existingApp,
      status
    };
    applicationsStore[index] = updated;
    store.upsertApplication(updated);

    appendAudit({
      action: `APPLICATION_${status.toUpperCase()}`,
      user: session.name,
      actor_address: session.walletAddress,
      target_id: updated.id,
      details: `Application ${updated.id} for ${updated.listing_id} marked as ${status}`
    });

    res.json({ success: true, data: updated });
  });

  // 4. IPFS File Upload Simulation
  app.post('/api/ipfs/upload', requireAuth(), (req: Request, res: Response) => {
    const { filename, fileType, sizeBytes } = req.body || {};
    const mockCid = `Qm${Math.random().toString(36).substring(2, 10)}${Date.now().toString(36)}${Math.random()
      .toString(36)
      .substring(2, 10)}`;

    res.json({
      success: true,
      data: {
        cid: mockCid,
        filename: filename || 'file.pdf',
        fileType: fileType || 'application/pdf',
        sizeBytes: sizeBytes || 512000,
        gatewayUrl: `https://ipfs.io/ipfs/${mockCid}`,
        pinnedAt: new Date().toISOString()
      }
    });
  });

  // 5. System Audit Logs
  app.get('/api/audit', requireAuth(['admin']), (_req: Request, res: Response) => {
    res.json({ success: true, count: escrowEngine.auditLogs.length, data: escrowEngine.auditLogs });
  });

  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ success: false, error: 'API endpoint not found' });
  });

  return { app, store, escrowEngine };
}

// -------------------------------------------------------------
// Vite Middleware / Static Serving with SPA Fallback
// -------------------------------------------------------------
export async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const { app, store } = createApp();
  const server = http.createServer(app);
  let vite: ViteDevServer | null = null;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false
      },
      appType: 'spa'
    });

    app.use(vite.middlewares);

    // SPA HTML Fallback for client-side routing
    app.use('*', async (req: Request, res: Response, next) => {
      if (req.method !== 'GET') return next();
      if (req.originalUrl.startsWith('/api')) return next();

      try {
        const url = req.originalUrl;
        const htmlPath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(htmlPath, 'utf-8');
        template = await vite!.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e: any) {
        if (vite) {
          vite.ssrFixStacktrace(e);
        }
        next(e);
      }
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use('/src/assets/images', express.static(path.resolve(distPath, 'images')));
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is currently in use. Retrying in 1s...`);
      setTimeout(() => {
        server.close();
        server.listen(PORT, '0.0.0.0');
      }, 1000);
    } else {
      console.error('Server error:', err);
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n  VITE v8.3.0  ready in 240 ms\n`);
    console.log(`  ➜  Local:   http://localhost:${PORT}/`);
    console.log(`  ➜  Network: http://0.0.0.0:${PORT}/\n`);
    console.log(`Smart Rental Full-Stack Server running on port ${PORT}`);
  });

  const shutdown = () => {
    store.close();
    server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

const isMainModule =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  startServer();
}
