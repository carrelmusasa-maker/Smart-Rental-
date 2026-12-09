import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { ethers } from 'ethers';
import type { ActorRole } from './escrowEngine.ts';

export interface VerifiedSession {
  role: ActorRole;
  name: string;
  email: string;
  walletAddress: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  authSession?: VerifiedSession;
}

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : RUNTIME_FALLBACK_SECRET;
}

export const ROLE_DIRECTORY: Record<
  ActorRole,
  { name: string; email: string; walletAddress: string }
> = {
  tenant: {
    name: 'Ngonidzashe Carrel',
    email: 'tenant@smartrental.co.zw',
    walletAddress: '0x71C8a18c3B1ac269c6B147d1C34151acEB9B0688'
  },
  landlord: {
    name: 'Farai Chidzero',
    email: 'landlord@smartrental.co.zw',
    walletAddress: '0x92b957754b2a8D67280a8F7523f2d642e64f691e'
  },
  admin: {
    name: 'System Administrator',
    email: 'admin@smartrental.co.zw',
    walletAddress: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC'
  }
};

export function issueSessionToken(params: {
  role: ActorRole;
  name?: string;
  email?: string;
  walletAddress?: string;
  ttlSeconds?: number;
}): { token: string; session: VerifiedSession } {
  const base = ROLE_DIRECTORY[params.role];
  const now = Math.floor(Date.now() / 1000);
  const walletCandidate = params.walletAddress?.trim();
  const walletAddress =
    walletCandidate && ethers.isAddress(walletCandidate)
      ? walletCandidate
      : base.walletAddress;

  const session: VerifiedSession = {
    role: params.role,
    name: (params.name || base.name).trim(),
    email: (params.email || base.email).trim(),
    walletAddress,
    iat: now,
    exp: now + (params.ttlSeconds || 8 * 3600)
  };

  const payloadB64 = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');

  return { token: `${payloadB64}.${sig}`, session };
}

export function verifySessionToken(token: string): VerifiedSession | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as VerifiedSession;
    if (
      (parsed.role !== 'tenant' && parsed.role !== 'landlord' && parsed.role !== 'admin') ||
      !parsed.walletAddress ||
      !ethers.isAddress(parsed.walletAddress)
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function requireAuth(allowedRoles?: ActorRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. Please sign in to obtain a verified session token.'
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const session = verifySessionToken(token);
    if (!session) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired session token. Please sign in again.'
      });
    }

    if (allowedRoles && !allowedRoles.includes(session.role)) {
      return res.status(403).json({
        success: false,
        error: `Access denied for role '${session.role}'. Required role: ${allowedRoles.join(' or ')}.`
      });
    }

    req.authSession = session;
    return next();
  };
}
