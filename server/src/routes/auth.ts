import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { DatabaseClient } from '../db/pool.js';
import { DEMO_ACCOUNT_EMAIL, seedDemoAccount } from '../db/seed.js';
import {
  clearAuthCookie,
  createOptionalAuth,
  setAuthCookie,
  signAuthToken,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import type { PublicUser } from '../types.js';

const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(255),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password is too long.'),
  fullName: z.string().trim().min(2, 'Please enter your name.').max(120),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  full_name: string;
  is_demo: boolean;
  created_at: Date | string;
}

function toPublicUser(row: Omit<UserRow, 'password_hash'>): PublicUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    isDemo: row.is_demo,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

export function createAuthRouter(db: DatabaseClient, config: AppConfig): Router {
  const router = Router();
  const optionalAuth = createOptionalAuth(db, config);

  router.post('/register', async (req, res, next) => {
    try {
      const parsed = registerSchema.parse(req.body);
      const email = parsed.email.toLowerCase();

      const existing = await db.query<{ id: number }>(
        'SELECT id FROM users WHERE email = $1',
        [email]
      );
      if (existing.rows.length > 0) {
        throw new AppError('An account with this email already exists.', 409);
      }

      const passwordHash = await bcrypt.hash(parsed.password, 10);
      const inserted = await db.query<Omit<UserRow, 'password_hash'>>(
        `INSERT INTO users (email, password_hash, full_name, is_demo)
         VALUES ($1, $2, $3, FALSE)
         RETURNING id, email, full_name, is_demo, created_at`,
        [email, passwordHash, parsed.fullName]
      );

      const user = toPublicUser(inserted.rows[0]);
      const token = signAuthToken(user, config.jwtSecret);
      setAuthCookie(res, token, config);

      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const parsed = loginSchema.parse(req.body);
      const email = parsed.email.toLowerCase();

      const result = await db.query<UserRow>(
        'SELECT id, email, password_hash, full_name, is_demo, created_at FROM users WHERE email = $1',
        [email]
      );

      const row = result.rows[0];
      if (!row) {
        throw new AppError('Invalid email or password.', 401);
      }

      const validPassword = await bcrypt.compare(parsed.password, row.password_hash);
      if (!validPassword) {
        throw new AppError('Invalid email or password.', 401);
      }

      const user = toPublicUser(row);
      const token = signAuthToken(user, config.jwtSecret);
      setAuthCookie(res, token, config);

      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/demo', async (_req, res, next) => {
    try {
      await seedDemoAccount(db);

      const result = await db.query<Omit<UserRow, 'password_hash'>>(
        'SELECT id, email, full_name, is_demo, created_at FROM users WHERE email = $1',
        [DEMO_ACCOUNT_EMAIL]
      );

      const row = result.rows[0];
      if (!row) {
        throw new AppError('Demo account is unavailable.', 500);
      }

      const user = toPublicUser(row);
      const token = signAuthToken(user, config.jwtSecret);
      setAuthCookie(res, token, config);

      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    clearAuthCookie(res, config);
    res.status(200).json({ ok: true });
  });

  router.get('/me', optionalAuth, (req: AuthenticatedRequest, res) => {
    res.status(200).json({ user: req.user ?? null });
  });

  return router;
}
