import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ethers } from 'ethers';

import { EscrowEngine, EscrowRuleError } from '../server/escrowEngine.ts';
import { PersistenceStore } from '../server/persistence.ts';
import { createApp, verifyEscrowOnChainReceipt } from '../server.ts';
import { SEED_LISTINGS } from '../src/data/seedListings.ts';
import {
  PLATFORM_ADMIN_WALLET,
  RENTAL_ESCROW_ABI,
  RENTAL_ESCROW_ADDRESS
} from '../src/services/blockchain.ts';

const LANDLORD_WALLET = SEED_LISTINGS[0].landlord_address;
const TENANT_WALLET = '0x71C8a18c3B1ac269c6B147d1C34151acEB9B0688';
const OTHER_TENANT_WALLET = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
const ADMIN_WALLET = PLATFORM_ADMIN_WALLET;
const LISTING = SEED_LISTINGS[0]; // $2,400 deposit

function createSampleEscrow(engine: EscrowEngine) {
  return engine.createEscrow({
    actorRole: 'landlord',
    actorAddress: LANDLORD_WALLET,
    listing: LISTING,
    tenantName: 'Ngonidzashe Carrel',
    tenantWallet: TENANT_WALLET,
    tenantEmail: 'tenant@smartrental.co.zw',
    tenancyStartDate: '2026-06-01',
    tenancyEndDate: '2027-05-31',
    moveInDeadline: '2026-06-07',
    depositAmountUsd: 2400,
    depositAmountWei: ethers.parseEther('0.75').toString()
  });
}

function makeTempDbPath(prefix: string): string {
  return path.join(os.tmpdir(), `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
}

function cleanupDbFiles(dbPath: string) {
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${dbPath}${suffix}`;
    if (fs.existsSync(p)) {
      fs.rmSync(p, { force: true });
    }
  }
}

test('Creation validation: rejects non-landlord, zero address, duplicate landlord/admin wallet', () => {
  const engine = new EscrowEngine();

  assert.throws(
    () =>
      engine.createEscrow({
        actorRole: 'tenant',
        actorAddress: TENANT_WALLET,
        listing: LISTING,
        tenantName: 'Tenant',
        tenantWallet: TENANT_WALLET,
        tenantEmail: 't@example.com'
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 403
  );

  assert.throws(
    () =>
      engine.createEscrow({
        actorRole: 'landlord',
        actorAddress: LANDLORD_WALLET,
        listing: LISTING,
        tenantName: 'Zero',
        tenantWallet: ethers.ZeroAddress,
        tenantEmail: 'z@example.com'
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );

  assert.throws(
    () =>
      engine.createEscrow({
        actorRole: 'landlord',
        actorAddress: LANDLORD_WALLET,
        listing: LISTING,
        tenantName: 'Same',
        tenantWallet: LANDLORD_WALLET,
        tenantEmail: 's@example.com'
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );

  assert.throws(
    () =>
      engine.createEscrow({
        actorRole: 'landlord',
        actorAddress: LANDLORD_WALLET,
        listing: LISTING,
        tenantName: 'Admin',
        tenantWallet: ADMIN_WALLET,
        tenantEmail: 'a@example.com'
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );
});

test('Funding validation: rejects wrong deposit wei and unauthorized wallet', () => {
  const engine = new EscrowEngine();
  const escrow = createSampleEscrow(engine);
  assert.equal(escrow.state, 'AWAITING_FUNDING');

  assert.throws(
    () =>
      engine.fundEscrow({
        escrowId: escrow.id,
        actorRole: 'tenant',
        actorAddress: OTHER_TENANT_WALLET,
        amountWei: escrow.deposit_amount_wei
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 403
  );

  assert.throws(
    () =>
      engine.fundEscrow({
        escrowId: escrow.id,
        actorRole: 'tenant',
        actorAddress: TENANT_WALLET,
        amountWei: ethers.parseEther('0.5').toString()
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );
});

test('Move-in dual confirmation locks deposit across ACTIVE_TENANCY and blocks landlord withdrawal', () => {
  const engine = new EscrowEngine();
  const escrow = createSampleEscrow(engine);

  engine.fundEscrow({
    escrowId: escrow.id,
    actorRole: 'tenant',
    actorAddress: TENANT_WALLET,
    amountWei: escrow.deposit_amount_wei
  });
  assert.equal(escrow.state, 'FUNDED');
  assert.equal(escrow.agreement.terms_locked, true);

  assert.throws(
    () =>
      engine.withdrawPayout({
        escrowId: escrow.id,
        actorRole: 'landlord',
        actorAddress: LANDLORD_WALLET
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );

  engine.confirmMoveIn({
    escrowId: escrow.id,
    actorRole: 'tenant',
    actorAddress: TENANT_WALLET
  });
  assert.equal(escrow.state, 'FUNDED');
  assert.equal(escrow.move_in.tenant_confirmed, true);
  assert.equal(escrow.move_in.landlord_confirmed, false);

  engine.confirmMoveIn({
    escrowId: escrow.id,
    actorRole: 'landlord',
    actorAddress: LANDLORD_WALLET
  });
  assert.equal(escrow.state, 'ACTIVE_TENANCY');
  assert.equal(escrow.payouts.landlord_withdrawable_wei, '0');
  assert.equal(escrow.payouts.tenant_withdrawable_wei, '0');

  assert.throws(
    () =>
      engine.withdrawPayout({
        escrowId: escrow.id,
        actorRole: 'landlord',
        actorAddress: LANDLORD_WALLET
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );
});

test('Journey 1: Mutual end-of-tenancy settlement with counter-proposal hash guard and pull withdrawals', () => {
  const engine = new EscrowEngine();
  const escrow = createSampleEscrow(engine);

  engine.fundEscrow({
    escrowId: escrow.id,
    actorRole: 'tenant',
    actorAddress: TENANT_WALLET,
    amountWei: escrow.deposit_amount_wei
  });
  engine.confirmMoveIn({ escrowId: escrow.id, actorRole: 'tenant', actorAddress: TENANT_WALLET });
  engine.confirmMoveIn({ escrowId: escrow.id, actorRole: 'landlord', actorAddress: LANDLORD_WALLET });

  // Non-party cannot submit move-out inspection
  assert.throws(
    () =>
      engine.submitInspection({
        escrowId: escrow.id,
        actorRole: 'tenant',
        actorAddress: OTHER_TENANT_WALLET,
        conditionSummary: 'Malicious inspection',
        initiateSettlement: true
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 403
  );

  engine.submitInspection({
    escrowId: escrow.id,
    actorRole: 'landlord',
    actorAddress: LANDLORD_WALLET,
    conditionSummary: 'Minor kitchen repainting needed',
    damageClaimedUsd: 400,
    evidenceCids: ['bafybeievid1'],
    initiateSettlement: true
  });
  assert.equal(escrow.state, 'SETTLEMENT_PENDING');

  assert.throws(
    () =>
      engine.proposeSettlement({
        escrowId: escrow.id,
        actorRole: 'landlord',
        actorAddress: LANDLORD_WALLET,
        landlordAmountWei: ethers.parseEther('0.20').toString(),
        tenantAmountWei: ethers.parseEther('0.60').toString(),
        explanation: 'Invalid sum'
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );

  engine.proposeSettlement({
    escrowId: escrow.id,
    actorRole: 'landlord',
    actorAddress: LANDLORD_WALLET,
    landlordAmountWei: ethers.parseEther('0.15').toString(),
    tenantAmountWei: ethers.parseEther('0.60').toString(),
    explanation: 'Kitchen wall repaint quote',
    evidenceCids: ['bafybeirepaint1']
  });
  const firstProposalHash = escrow.settlement_proposal!.proposal_hash;
  assert.equal(escrow.settlement_proposal!.landlord_approved, true);
  assert.equal(escrow.settlement_proposal!.tenant_approved, false);

  engine.proposeSettlement({
    escrowId: escrow.id,
    actorRole: 'tenant',
    actorAddress: TENANT_WALLET,
    landlordAmountWei: ethers.parseEther('0.05').toString(),
    tenantAmountWei: ethers.parseEther('0.70').toString(),
    explanation: 'Standard wear and tear discount',
    evidenceCids: ['bafybeicounter1']
  });
  const secondProposalHash = escrow.settlement_proposal!.proposal_hash;
  assert.notEqual(secondProposalHash, firstProposalHash);
  assert.equal(escrow.settlement_proposal!.tenant_approved, true);
  assert.equal(escrow.settlement_proposal!.landlord_approved, false);

  assert.throws(
    () =>
      engine.approveSettlement({
        escrowId: escrow.id,
        actorRole: 'landlord',
        actorAddress: LANDLORD_WALLET,
        proposalHash: firstProposalHash
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 409
  );

  engine.approveSettlement({
    escrowId: escrow.id,
    actorRole: 'landlord',
    actorAddress: LANDLORD_WALLET,
    proposalHash: secondProposalHash
  });
  assert.equal(escrow.state, 'SETTLED');
  assert.equal(escrow.payouts.landlord_withdrawable_wei, ethers.parseEther('0.05').toString());
  assert.equal(escrow.payouts.tenant_withdrawable_wei, ethers.parseEther('0.70').toString());

  assert.throws(
    () =>
      engine.withdrawPayout({
        escrowId: escrow.id,
        actorRole: 'tenant',
        actorAddress: OTHER_TENANT_WALLET
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 403
  );

  engine.withdrawPayout({
    escrowId: escrow.id,
    actorRole: 'landlord',
    actorAddress: LANDLORD_WALLET
  });
  assert.equal(escrow.payouts.landlord_withdrawn, true);
  assert.equal(escrow.payouts.payout_completed, false);

  engine.withdrawPayout({
    escrowId: escrow.id,
    actorRole: 'tenant',
    actorAddress: TENANT_WALLET
  });
  assert.equal(escrow.payouts.tenant_withdrawn, true);
  assert.equal(escrow.payouts.payout_completed, true);

  assert.throws(
    () =>
      engine.withdrawPayout({
        escrowId: escrow.id,
        actorRole: 'tenant',
        actorAddress: TENANT_WALLET
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );
});

test('Journey 2: Dispute freezes settlement, enforces non-custodial Admin arbitration, and blocks Admin withdrawal', () => {
  const engine = new EscrowEngine();
  const escrow = createSampleEscrow(engine);

  engine.fundEscrow({
    escrowId: escrow.id,
    actorRole: 'tenant',
    actorAddress: TENANT_WALLET,
    amountWei: escrow.deposit_amount_wei
  });
  engine.confirmMoveIn({ escrowId: escrow.id, actorRole: 'tenant', actorAddress: TENANT_WALLET });
  engine.confirmMoveIn({ escrowId: escrow.id, actorRole: 'landlord', actorAddress: LANDLORD_WALLET });

  engine.proposeSettlement({
    escrowId: escrow.id,
    actorRole: 'landlord',
    actorAddress: LANDLORD_WALLET,
    landlordAmountWei: ethers.parseEther('0.50').toString(),
    tenantAmountWei: ethers.parseEther('0.25').toString(),
    explanation: 'Disputed floor damage claim'
  });
  const propHash = escrow.settlement_proposal!.proposal_hash;

  engine.raiseDispute({
    escrowId: escrow.id,
    actorRole: 'tenant',
    actorAddress: TENANT_WALLET,
    reason: 'Damage was pre-existing at move-in',
    evidenceCids: ['bafybeimoveinphoto1']
  });
  assert.equal(escrow.state, 'DISPUTED');
  assert.equal(escrow.settlement_proposal!.status, 'frozen_by_dispute');

  assert.throws(
    () =>
      engine.approveSettlement({
        escrowId: escrow.id,
        actorRole: 'tenant',
        actorAddress: TENANT_WALLET,
        proposalHash: propHash
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );

  assert.throws(
    () =>
      engine.resolveDispute({
        escrowId: escrow.id,
        actorRole: 'landlord',
        actorAddress: LANDLORD_WALLET,
        landlordAllocationWei: escrow.deposit_amount_wei,
        tenantAllocationWei: '0',
        decisionReason: 'Self-award'
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 403
  );

  assert.throws(
    () =>
      engine.resolveDispute({
        escrowId: escrow.id,
        actorRole: 'admin',
        actorAddress: ADMIN_WALLET,
        landlordAllocationWei: ethers.parseEther('0.10').toString(),
        tenantAllocationWei: ethers.parseEther('0.10').toString(),
        decisionReason: 'Under-allocated'
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );

  engine.resolveDispute({
    escrowId: escrow.id,
    actorRole: 'admin',
    actorAddress: ADMIN_WALLET,
    landlordAllocationWei: ethers.parseEther('0.10').toString(),
    tenantAllocationWei: ethers.parseEther('0.65').toString(),
    decisionReason: 'Partial cleaning fee upheld based on move-in/out evidence'
  });
  assert.equal(escrow.state, 'RESOLVED');

  assert.throws(
    () =>
      engine.withdrawPayout({
        escrowId: escrow.id,
        actorRole: 'admin',
        actorAddress: ADMIN_WALLET
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 403
  );

  engine.withdrawPayout({ escrowId: escrow.id, actorRole: 'landlord', actorAddress: LANDLORD_WALLET });
  engine.withdrawPayout({ escrowId: escrow.id, actorRole: 'tenant', actorAddress: TENANT_WALLET });
  assert.equal(escrow.payouts.payout_completed, true);
});

test('Idempotency, early termination consensus, real expiry deadline check, and RBAC visibility scoping', () => {
  const engine = new EscrowEngine();
  const escrow = createSampleEscrow(engine);
  const fixedTx = '0x' + 'ab'.repeat(32);

  engine.fundEscrow({
    escrowId: escrow.id,
    actorRole: 'tenant',
    actorAddress: TENANT_WALLET,
    amountWei: escrow.deposit_amount_wei,
    txHash: fixedTx
  });

  assert.throws(
    () =>
      engine.confirmMoveIn({
        escrowId: escrow.id,
        actorRole: 'tenant',
        actorAddress: TENANT_WALLET,
        txHash: fixedTx
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 409
  );

  assert.throws(
    () => engine.getEscrowById(escrow.id, 'tenant', OTHER_TENANT_WALLET),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 403
  );
  assert.equal(engine.listEscrows('tenant', OTHER_TENANT_WALLET).length, 0);
  assert.equal(engine.listEscrows('tenant', TENANT_WALLET).length, 1);

  engine.confirmMoveIn({ escrowId: escrow.id, actorRole: 'tenant', actorAddress: TENANT_WALLET });
  engine.confirmMoveIn({ escrowId: escrow.id, actorRole: 'landlord', actorAddress: LANDLORD_WALLET });
  engine.approveEarlyTermination({ escrowId: escrow.id, actorRole: 'tenant', actorAddress: TENANT_WALLET });
  assert.equal(escrow.state, 'ACTIVE_TENANCY');
  engine.approveEarlyTermination({ escrowId: escrow.id, actorRole: 'landlord', actorAddress: LANDLORD_WALLET });
  assert.equal(escrow.state, 'SETTLEMENT_PENDING');

  // Cancellation BEFORE deadline is strictly rejected
  const esc2 = createSampleEscrow(engine);
  engine.fundEscrow({
    escrowId: esc2.id,
    actorRole: 'tenant',
    actorAddress: TENANT_WALLET,
    amountWei: esc2.deposit_amount_wei
  });
  assert.throws(
    () =>
      engine.cancelEscrow({
        escrowId: esc2.id,
        actorRole: 'tenant',
        actorAddress: TENANT_WALLET,
        nowMsOverride: new Date('2026-06-05T12:00:00Z').getTime(),
        reason: 'Premature cancel'
      }),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );

  // Cancellation AFTER move-in deadline credits full refund to tenant
  engine.cancelEscrow({
    escrowId: esc2.id,
    actorRole: 'tenant',
    actorAddress: TENANT_WALLET,
    nowMsOverride: new Date('2026-06-10T00:00:00Z').getTime(),
    reason: 'Landlord failed to hand over keys by deadline'
  });
  assert.equal(esc2.state, 'CANCELLED');
  assert.equal(esc2.payouts.tenant_withdrawable_wei, esc2.deposit_amount_wei);
  engine.withdrawPayout({ escrowId: esc2.id, actorRole: 'tenant', actorAddress: TENANT_WALLET });
  assert.equal(esc2.payouts.payout_completed, true);
});

test('SQLite persistence survives engine restart and preserves processed tx idempotency', () => {
  const dbPath = makeTempDbPath('smartrental-persist');
  const uniqueTx = '0x' + 'cd'.repeat(32);

  try {
    const store1 = new PersistenceStore(dbPath);
    const engine1 = new EscrowEngine([], [], store1);
    const created = createSampleEscrow(engine1);
    engine1.fundEscrow({
      escrowId: created.id,
      actorRole: 'tenant',
      actorAddress: TENANT_WALLET,
      amountWei: created.deposit_amount_wei,
      txHash: uniqueTx
    });
    store1.close();

    // Simulate process restart with new PersistenceStore + EscrowEngine
    const store2 = new PersistenceStore(dbPath);
    const engine2 = new EscrowEngine([], [], store2);
    const reloaded = engine2.getEscrowById(created.id, 'tenant', TENANT_WALLET);
    assert.equal(reloaded.state, 'FUNDED');
    assert.equal(reloaded.funding_tx_hash, uniqueTx);
    assert.equal(reloaded.transactions.length, 2);

    // Replay of uniqueTx across restart must be rejected with 409
    assert.throws(
      () =>
        engine2.confirmMoveIn({
          escrowId: reloaded.id,
          actorRole: 'tenant',
          actorAddress: TENANT_WALLET,
          txHash: uniqueTx
        }),
      (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 409
    );
    store2.close();
  } finally {
    cleanupDbFiles(dbPath);
  }
});

test('HTTP API enforces signed Bearer auth, server RBAC, blocks header spoofing, and persists across server restarts', async () => {
  const dbPath = makeTempDbPath('smartrental-http');
  let server: http.Server | null = null;
  let storeRef: PersistenceStore | null = null;

  const startTestServer = async () => {
    const { app, store } = createApp({ dbPath });
    storeRef = store;
    server = http.createServer(app);
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const addr = server!.address() as { port: number };
    return `http://127.0.0.1:${addr.port}`;
  };

  try {
    let baseUrl = await startTestServer();

    // 1. Unauthenticated requests rejected with 401 (even with spoofed x-user-role)
    const unauthRes = await fetch(`${baseUrl}/api/escrows`, {
      headers: { 'x-user-role': 'admin' }
    });
    assert.equal(unauthRes.status, 401);

    const unauthCreateRes = await fetch(`${baseUrl}/api/escrows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-role': 'landlord' },
      body: JSON.stringify({ actorRole: 'landlord', listing_id: LISTING.id })
    });
    assert.equal(unauthCreateRes.status, 401);

    // 2. Obtain verified Tenant, Landlord, and Admin tokens
    const login = async (role: 'tenant' | 'landlord' | 'admin', walletAddress?: string) => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, walletAddress })
      });
      assert.equal(res.status, 200);
      const json = await res.json();
      return json.data.token as string;
    };

    const tenantToken = await login('tenant', TENANT_WALLET);
    const otherTenantToken = await login('tenant', OTHER_TENANT_WALLET);
    const landlordToken = await login('landlord', LANDLORD_WALLET);
    const adminToken = await login('admin', ADMIN_WALLET);

    // 3. Tenant attempting privileged landlord/admin routes even with spoofed headers/body -> 403
    const spoofCreate = await fetch(`${baseUrl}/api/escrows`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tenantToken}`,
        'x-user-role': 'landlord'
      },
      body: JSON.stringify({ actorRole: 'landlord', listing_id: LISTING.id })
    });
    assert.equal(spoofCreate.status, 403);

    const spoofModeration = await fetch(`${baseUrl}/api/properties/${LISTING.id}/moderation`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tenantToken}`,
        'x-user-role': 'admin'
      },
      body: JSON.stringify({ status: 'flagged' })
    });
    assert.equal(spoofModeration.status, 403);

    // 4. Other tenant attempting to view or submit inspection on ESC-2026-001 -> 403
    const otherRead = await fetch(`${baseUrl}/api/escrows/ESC-2026-001`, {
      headers: { Authorization: `Bearer ${otherTenantToken}` }
    });
    assert.equal(otherRead.status, 403);

    const otherInsp = await fetch(`${baseUrl}/api/escrows/ESC-2026-001/inspection`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${otherTenantToken}`
      },
      body: JSON.stringify({ conditionSummary: 'Injected report' })
    });
    assert.equal(otherInsp.status, 403);

    // 5. Admin cannot withdraw funds -> 403; Landlord cannot resolve dispute -> 403
    const adminWithdraw = await fetch(`${baseUrl}/api/escrows/ESC-2026-001/withdraw`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({})
    });
    assert.equal(adminWithdraw.status, 403);

    const landlordResolve = await fetch(`${baseUrl}/api/escrows/ESC-2026-002/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${landlordToken}`
      },
      body: JSON.stringify({
        landlordAllocationWei: '0',
        tenantAllocationWei: '100',
        decisionReason: 'Spoof'
      })
    });
    assert.equal(landlordResolve.status, 403);

    // 6. Landlord creates new escrow & Tenant funds it
    const escrowId = `ESC-2026-TEST-${Date.now().toString().slice(-4)}`;
    const depositWei = ethers.parseEther('0.75').toString();
    const createRes = await fetch(`${baseUrl}/api/escrows`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${landlordToken}`
      },
      body: JSON.stringify({
        escrow_id: escrowId,
        listing_id: LISTING.id,
        tenant_name: 'Ngonidzashe Carrel',
        tenant_wallet: TENANT_WALLET,
        tenant_email: 'tenant@smartrental.co.zw',
        tenancy_start_date: '2027-01-01',
        tenancy_end_date: '2027-12-31',
        move_in_deadline: '2027-01-15',
        deposit_amount_usd: 2400,
        deposit_amount_wei: depositWei
      })
    });
    assert.equal(createRes.status, 201);

    const fundRes = await fetch(`${baseUrl}/api/escrows/${escrowId}/fund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tenantToken}`
      },
      body: JSON.stringify({ amountWei: depositWei })
    });
    assert.equal(fundRes.status, 200);

    // 7. Malicious client-supplied forceDeadlineExpired bypass before move_in_deadline -> 400
    const maliciousCancel = await fetch(`${baseUrl}/api/escrows/${escrowId}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tenantToken}`
      },
      body: JSON.stringify({ reason: 'Bypass attempt', forceDeadlineExpired: true })
    });
    assert.equal(maliciousCancel.status, 400);

    // 8. Close server + DB and spin up a fresh instance against same SQLite DB -> state persists
    await new Promise<void>((resolve) => server!.close(() => resolve()));
    storeRef!.close();
    server = null;
    storeRef = null;

    baseUrl = await startTestServer();
    const tenantToken2 = await login('tenant', TENANT_WALLET);
    const reloadedRes = await fetch(`${baseUrl}/api/escrows/${escrowId}`, {
      headers: { Authorization: `Bearer ${tenantToken2}` }
    });
    assert.equal(reloadedRes.status, 200);
    const reloadedJson = await reloadedRes.json();
    assert.equal(reloadedJson.data.state, 'FUNDED');
  } finally {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    if (storeRef) {
      (storeRef as PersistenceStore).close();
    }
    cleanupDbFiles(dbPath);
  }
});

test('Sepolia receipt verification rejects unconfigured legacy contract, malformed hashes, and unverified modes', async () => {
  const dummyHash = '0x' + '11'.repeat(32);

  // Academic mode returns verified without external RPC
  const academic = await verifyEscrowOnChainReceipt({
    verificationMode: 'academic_testnet',
    expectedEventName: 'EscrowFunded'
  });
  assert.equal(academic.verified, true);

  // MetaMask Sepolia mode must reject if legacy address is active or malformed hash is passed
  await assert.rejects(
    () =>
      verifyEscrowOnChainReceipt(
        {
          verificationMode: 'metamask_sepolia',
          txHash: '0xinvalid',
          expectedEventName: 'EscrowFunded',
          expectedEscrowId: 'ESC-2026-001',
          expectedActorAddress: TENANT_WALLET
        },
        {
          getTransactionReceipt: async () => null
        }
      ),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );

  // Also test receipt log parser behavior when upgraded address is configured in test isolation
  const iface = new ethers.Interface(RENTAL_ESCROW_ABI);
  const fundedFragment = iface.getEvent('EscrowFunded')!;
  const encodedLog = iface.encodeEventLog(fundedFragment, [
    'ESC-2026-001',
    TENANT_WALLET,
    ethers.parseEther('0.75')
  ]);
  assert.equal(encodedLog.topics.length, 3);
  assert.equal(encodedLog.topics[1].toLowerCase(), ethers.id('ESC-2026-001').toLowerCase());
  assert.ok(RENTAL_ESCROW_ADDRESS);
  await assert.rejects(
    () =>
      verifyEscrowOnChainReceipt(
        {
          verificationMode: 'metamask_sepolia',
          txHash: dummyHash,
          expectedEventName: 'EscrowFunded',
          expectedEscrowId: 'ESC-2026-001'
        },
        {
          getTransactionReceipt: async () => ({
            status: 0,
            to: RENTAL_ESCROW_ADDRESS,
            from: TENANT_WALLET,
            blockNumber: 12345,
            logs: []
          })
        }
      ),
    (err: unknown) => err instanceof EscrowRuleError && err.statusCode === 400
  );
});

test('Listing ownership, custom client listing ID sync, role-scoped applications, and flagged application guards', async () => {
  const dbPath = makeTempDbPath('smartrental-ownership');
  let server: http.Server | null = null;
  let storeRef: PersistenceStore | null = null;

  try {
    const { app, store } = createApp({ dbPath });
    storeRef = store;
    server = http.createServer(app);
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const addr = server!.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const login = async (role: 'tenant' | 'landlord' | 'admin', walletAddress: string, email?: string) => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, walletAddress, email })
      });
      assert.equal(res.status, 200);
      const json = await res.json();
      return json.data.token as string;
    };

    const faraiToken = await login('landlord', LANDLORD_WALLET);
    const siphoToken = await login('landlord', SEED_LISTINGS[3].landlord_address);
    const tenantToken = await login('tenant', TENANT_WALLET, 'tenant@smartrental.co.zw');
    const otherTenantToken = await login('tenant', OTHER_TENANT_WALLET, 'blessing@smartrental.co.zw');
    const adminToken = await login('admin', ADMIN_WALLET);

    // 1. Landlord cannot initialize escrow on another landlord's listing (IT-BYO-2026-004 owned by Sipho)
    const crossEscrowRes = await fetch(`${baseUrl}/api/escrows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${faraiToken}` },
      body: JSON.stringify({
        listing_id: 'IT-BYO-2026-004',
        tenant_name: 'Carrel',
        tenant_wallet: TENANT_WALLET,
        tenant_email: 'tenant@smartrental.co.zw'
      })
    });
    assert.equal(crossEscrowRes.status, 403);

    // 2. Sipho cannot approve Farai's application (APP-2026-001 on IT-HRE-2026-001) -> 403
    const crossAppRes = await fetch(`${baseUrl}/api/applications/APP-2026-001`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${siphoToken}` },
      body: JSON.stringify({ status: 'approved' })
    });
    assert.equal(crossAppRes.status, 403);

    // 3. Role-scoped GET /api/applications
    const tenantAppsRes = await fetch(`${baseUrl}/api/applications`, {
      headers: { Authorization: `Bearer ${tenantToken}` }
    });
    const tenantAppsJson = await tenantAppsRes.json();
    assert.equal(tenantAppsJson.data.length, 1);
    assert.equal(tenantAppsJson.data[0].id, 'APP-2026-001');

    const siphoAppsRes = await fetch(`${baseUrl}/api/applications`, {
      headers: { Authorization: `Bearer ${siphoToken}` }
    });
    const siphoAppsJson = await siphoAppsRes.json();
    assert.equal(siphoAppsJson.data.length, 0);

    // 4. POST /api/properties preserves client-generated non-colliding ID for Keccak-256 hash parity
    const customId = 'IT-HRE-2026-099';
    const createPropRes = await fetch(`${baseUrl}/api/properties`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${faraiToken}` },
      body: JSON.stringify({
        id: customId,
        title: 'Custom ID Sync Villa',
        price: 2100,
        deposit_amount: 2100,
        latitude: -17.78,
        longitude: 31.07
      })
    });
    assert.equal(createPropRes.status, 201);
    const createPropJson = await createPropRes.json();
    assert.equal(createPropJson.data.id, customId);

    // 5. Flagged listing rejects new applications (400)
    const flagRes = await fetch(`${baseUrl}/api/properties/${customId}/moderation`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'flagged' })
    });
    assert.equal(flagRes.status, 200);

    const applyFlaggedRes = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otherTenantToken}` },
      body: JSON.stringify({ listing_id: customId })
    });
    assert.equal(applyFlaggedRes.status, 400);
  } finally {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    if (storeRef) {
      (storeRef as PersistenceStore).close();
    }
    cleanupDbFiles(dbPath);
  }
});

