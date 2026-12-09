# Security Summary

**Reviewed Files**: 12
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Spoofable Backend Authorization | `server.ts` | 324–607 | Escrow, property, and application routes trusted caller-supplied `x-user-role` headers and `req.body.actorRole` values, and `POST /api/escrows` fell back to `'landlord'` when no role was given. | High | Fixed | Added HMAC-SHA256 signed session tokens (`server/auth.ts`) and enforced `requireAuth` middleware on protected endpoints so roles and wallet addresses come exclusively from verified session tokens. |
| Client-Controlled Deadline Bypass | `server/escrowEngine.ts`, `server.ts` | 474, 431 | `cancelEscrow` accepted a `forceDeadlineExpired: true` flag directly from HTTP request payloads, letting a caller cancel an escrow and unlock a refund before the move-in deadline actually passed. | High | Fixed | Removed `forceDeadlineExpired` from the public API, `App.tsx`, and `EscrowCard.tsx`; `cancelEscrow` now checks `Date.now()` against `move_in_deadline` (with `nowMsOverride` kept internal to unit tests). |
| Volatile In-Memory Data Store | `server.ts`, `server/escrowEngine.ts` | 37–70 | Properties, applications, escrows, audit logs, and processed transaction hashes were held only in JavaScript memory and lost on every server restart (including duplicate-transaction replay protection). | High | Fixed | Added SQLite storage via Node's built-in `node:sqlite` (`server/persistence.ts`) persisting properties, applications, escrows, `processed_tx_hashes`, and `audit_logs` across restarts. |
| Legacy Contract & Weak Receipt Checks | `src/services/blockchain.ts`, `server.ts` | 17–20, 72–109 | Frontend and backend pointed directly to the legacy Sepolia address (`0x8b32A2...`), and backend verification checked only `receipt.status === 1` and `receipt.to` without confirming event logs, escrow IDs, or amounts. | High | Fixed | Gated MetaMask calls behind `IS_UPGRADED_ESCROW_DEPLOYED`, added `createEscrow`/`initiateSettlement`/`cancelExpiredMoveIn` signing, and upgraded `verifyEscrowOnChainReceipt` to parse `RENTAL_ESCROW_ABI` logs and match `escrowId`, sender, and exact wei amounts. |
| Unauthenticated Inspection Endpoint | `server/escrowEngine.ts` | 619–646 | `submitInspection` checked role only (`tenant` or `landlord`) without verifying `actorAddress` matched the agreement party's wallet. | Medium | Fixed | Added explicit wallet ownership verification in `submitInspection` (`actorAddress === expectedWallet`), plus backend session-wallet enforcement. |
| Silent Modal Error Swallowing | `src/App.tsx` | 805–808 | `handleEscrowAction` caught and toasted errors without rethrowing, causing `EscrowCard.tsx` modals to close as if a rejected or failed MetaMask transaction succeeded. | Medium | Fixed | Rethrew caught errors inside `handleEscrowAction` so modals remain open and display the exact failure message inside `modalError`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Deposit Lock Invariant | `contracts/RentalDepositEscrow.sol` | `confirmMoveIn` transitions to `ACTIVE_TENANCY` without crediting `withdrawableBalance`, and `withdraw` only allows `SETTLED`, `RESOLVED`, or `CANCELLED`. |
| Reentrancy & Pull Payments | `contracts/RentalDepositEscrow.sol` | `withdraw` uses `nonReentrant`, checks-effects-interactions (zeros credit before `.call`), and explicitly rejects administrator withdrawals (`Unauthorized()`). |
| Proposal Tampering Protection | `contracts/RentalDepositEscrow.sol`, `server/escrowEngine.ts` | Submitting or counter-proposing a settlement resets counterparty approvals and requires exact matching `proposalHash` on approval. |
| Parameterized Persistence | `server/persistence.ts` | All SQLite reads and writes use prepared statements with positional `?` parameters. |
| Smart Contract Deployment | `.env.example`, `contracts/SEPOLIA_DEPLOYMENT.md` | No deployer keys or secrets are stored in code; Sepolia deployment requires explicit operator environment variables. |

> **Dependency Audit Note**: Running `bun audit` reported two transitive advisories (`express > body-parser <1.20.9` and `@google/genai`/`ethers > ws <8.23.0`), while direct application packages have no code-level secret exposure or unsafe DOM HTML sinks.

---

## PoC Verification

### Spoofed Role Header & Client-Side Deadline Bypass on Protected Escrow Routes

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Server-Side Authorization & Client-Trusted Business Rule Flag |
| Impact | High |
| Affected File | `server.ts` / `server/escrowEngine.ts` |
| Test Scenario | Unauthenticated and tenant-signed HTTP requests sending spoofed `x-user-role: landlord`, `actorRole: 'admin'`, and `forceDeadlineExpired: true` payloads to `POST /api/escrows` and `POST /api/escrows/:id/cancel`. |

#### How It Was Fixed
Added HMAC-SHA256 signed Bearer session tokens (`server/auth.ts`) checked by `requireAuth(...)` middleware on every protected route, and stripped `forceDeadlineExpired` from API and engine parameters so cancellations before `move_in_deadline` are unconditionally blocked.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST /api/escrows` with `x-user-role: landlord` hits `requireAuth(['landlord'])` in `server/auth.ts:116` | Missing `Bearer` token returns **401 Unauthorized** |
| 2 | Tenant-authenticated `POST /api/escrows` with spoofed `x-user-role: landlord` and `body.actorRole: 'landlord'` reaches `requireAuth(['landlord'])` in `server/auth.ts:134` | Verified session role `'tenant'` fails role check and returns **403 Forbidden** |
| 3 | Tenant sends `POST /api/escrows/:id/cancel` with `forceDeadlineExpired: true` before `move_in_deadline` reaches `server/escrowEngine.ts:514` | Server evaluates `Date.now() < deadlineMs`, ignores stripped flag, and returns **400 Bad Request** |

#### Conclusion
**Fix Verified** - Neither unauthenticated callers nor lower-privilege users can forge roles via HTTP headers/body or prematurely cancel a funded escrow before its move-in deadline.
