import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { EscrowAgreement, PropertyListing, RentalApplication } from '../src/types/property.ts';
import type { AuditLogEntry } from './escrowEngine.ts';

export class PersistenceStore {
  private db: DatabaseSync;

  constructor(dbPath?: string) {
    const resolvedPath =
      dbPath ||
      process.env.SQLITE_DB_PATH ||
      path.join(process.cwd(), 'data', 'smartrental.db');

    if (resolvedPath !== ':memory:') {
      const dir = path.dirname(resolvedPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }

    this.db = new DatabaseSync(resolvedPath);
    this.initSchema();
  }

  private initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS properties (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS applications (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS escrows (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS processed_tx_hashes (
        tx_hash TEXT PRIMARY KEY,
        escrow_id TEXT NOT NULL,
        processed_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        user TEXT NOT NULL,
        actor_address TEXT NOT NULL,
        target_id TEXT NOT NULL,
        details TEXT NOT NULL
      );
    `);
  }

  seedIfEmpty(seed: {
    properties: PropertyListing[];
    applications: RentalApplication[];
    escrows: EscrowAgreement[];
    auditLogs: AuditLogEntry[];
  }) {
    const propCount = (this.db.prepare('SELECT COUNT(*) AS count FROM properties').get() as any).count;
    if (propCount === 0) {
      for (const prop of seed.properties) {
        this.upsertProperty(prop);
      }
    }

    const appCount = (this.db.prepare('SELECT COUNT(*) AS count FROM applications').get() as any).count;
    if (appCount === 0) {
      for (const app of seed.applications) {
        this.upsertApplication(app);
      }
    }

    const escCount = (this.db.prepare('SELECT COUNT(*) AS count FROM escrows').get() as any).count;
    if (escCount === 0) {
      for (const esc of seed.escrows) {
        this.upsertEscrow(esc);
        for (const tx of esc.transactions) {
          if (tx.tx_hash) {
            this.recordTxHash(tx.tx_hash, esc.id);
          }
        }
      }
    }

    const logCount = (this.db.prepare('SELECT COUNT(*) AS count FROM audit_logs').get() as any).count;
    if (logCount === 0) {
      for (const log of seed.auditLogs) {
        this.insertAuditLog(log);
      }
    }
  }

  loadProperties(): PropertyListing[] {
    const rows = this.db
      .prepare('SELECT data FROM properties ORDER BY updated_at DESC')
      .all() as Array<{ data: string }>;
    return rows.map((r) => JSON.parse(r.data));
  }

  upsertProperty(property: PropertyListing) {
    this.db
      .prepare(
        `INSERT INTO properties (id, data, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
      )
      .run(property.id, JSON.stringify(property), property.updated_at || new Date().toISOString());
  }

  loadApplications(): RentalApplication[] {
    const rows = this.db
      .prepare('SELECT data FROM applications ORDER BY created_at DESC')
      .all() as Array<{ data: string }>;
    return rows.map((r) => JSON.parse(r.data));
  }

  upsertApplication(application: RentalApplication) {
    this.db
      .prepare(
        `INSERT INTO applications (id, data, created_at)
         VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET data = excluded.data, created_at = excluded.created_at`
      )
      .run(
        application.id,
        JSON.stringify(application),
        application.created_at || new Date().toISOString()
      );
  }

  loadEscrows(): EscrowAgreement[] {
    const rows = this.db
      .prepare('SELECT data FROM escrows ORDER BY created_at DESC')
      .all() as Array<{ data: string }>;
    return rows.map((r) => JSON.parse(r.data));
  }

  upsertEscrow(escrow: EscrowAgreement) {
    this.db
      .prepare(
        `INSERT INTO escrows (id, data, created_at)
         VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET data = excluded.data, created_at = excluded.created_at`
      )
      .run(escrow.id, JSON.stringify(escrow), escrow.created_at || new Date().toISOString());
  }

  loadProcessedTxHashes(): string[] {
    const rows = this.db
      .prepare('SELECT tx_hash FROM processed_tx_hashes')
      .all() as Array<{ tx_hash: string }>;
    return rows.map((r) => r.tx_hash.toLowerCase());
  }

  recordTxHash(txHash: string, escrowId: string) {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO processed_tx_hashes (tx_hash, escrow_id, processed_at)
         VALUES (?, ?, ?)`
      )
      .run(txHash.toLowerCase(), escrowId, new Date().toISOString());
  }

  loadAuditLogs(): AuditLogEntry[] {
    const rows = this.db
      .prepare('SELECT id, action, timestamp, user, actor_address, target_id, details FROM audit_logs ORDER BY timestamp DESC')
      .all();
    return rows as unknown as AuditLogEntry[];
  }

  insertAuditLog(entry: AuditLogEntry) {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO audit_logs (id, action, timestamp, user, actor_address, target_id, details)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.id,
        entry.action,
        entry.timestamp,
        entry.user,
        entry.actor_address,
        entry.target_id,
        entry.details
      );
  }

  close() {
    this.db.close();
  }
}
