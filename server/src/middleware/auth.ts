import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { AppConfig } from '../config.js';
import type { DatabaseClient } from '../db/pool.js';
import type { PublicUser } from '../types.js';

export const AUTH_COOKIE_NAME = 'floodwise_session';
const TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface TokenPayload {
  userId: number;
  email: string;
  isDemo: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
}

export function signAuthToken(user: PublicUser, jwtSecret: string): string {
  const payload: TokenPayload = {
    userId: user.id,
    email: user.email,
    isDemo: user.isDemo,
  };
  return jwt.sign(payload, jwtSecret, { expiresIn: '7d' });
}

export function setAuthCookie(res: Response, token: string, config: AppConfig): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: TOKEN_MAX_AGE_MS,
    path: '/',
  });
}

export function clearAuthCookie(res: Response, config: AppConfig): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/',
  });
}

async function resolveUserFromCookie(
  req: Request,
  db: DatabaseClient,
  jwtSecret: string
): Promise<PublicUser | undefined> {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
    return undefined;
  }

  try {
    const decoded = jwt.verify(token, jwtSecret) as TokenPayload;
    const result = await db.query<{
      id: number;
      email: string;
      full_name: string;
      is_demo: boolean;
      created_at: Date | string;
    }>('SELECT id, email, full_name, is_demo, created_at FROM users WHERE id = $1', [
      decoded.userId,
    ]);

    const row = result.rows[0];
    if (!row) {
      return undefined;
    }

    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      isDemo: row.is_demo,
      createdAt:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    };
  } catch {
    return undefined;
  }
}

export function createOptionalAuth(db: DatabaseClient, config: AppConfig) {
  return async (req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> => {
    req.user = await resolveUserFromCookie(req, db, config.jwtSecret);
    next();
  };
}

export function createRequireAuth(db: DatabaseClient, config: AppConfig) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    const user = req.user ?? (await resolveUserFromCookie(req, db, config.jwtSecret));
    if (!user) {
      res.status(401).json({ error: 'Authentication required. Please sign in or try the demo account.' });
      return;
    }
    req.user = user;
    next();
  };
}
