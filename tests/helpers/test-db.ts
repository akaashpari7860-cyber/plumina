import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { PluminaRepository } from '../../src/db/repository';
import { SESSION_COOKIE_NAME, createSession } from '../../src/lib/auth';
import type { AppBindings, SessionUser } from '../../src/types/app';

/**
 * Lightweight D1Database adapter backed by Node 24's built-in node:sqlite
 * so tests run against the exact D1 SQL migrations and sample seed data.
 */
class LocalD1PreparedStatement {
  private boundParams: SQLInputValue[] = [];

  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string
  ) {}

  bind(...values: unknown[]) {
    this.boundParams = values as SQLInputValue[];
    return this;
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.sql);
    const row = stmt.get(...this.boundParams) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) {
      return (row[colName] as T) ?? null;
    }
    return row as T;
  }

  async all<T = Record<string, unknown>>() {
    const stmt = this.db.prepare(this.sql);
    const results = stmt.all(...this.boundParams) as T[];
    return {
      results,
      success: true,
      meta: {
        duration: 0,
        size_after: 0,
        rows_read: results.length,
        rows_written: 0,
        last_row_id: 0,
        changed_db: false,
        changes: 0,
      },
    };
  }

  async run() {
    const stmt = this.db.prepare(this.sql);
    const info = stmt.run(...this.boundParams);
    return {
      results: [],
      success: true,
      meta: {
        duration: 0,
        size_after: 0,
        rows_read: 0,
        rows_written: Number(info.changes ?? 0),
        last_row_id: Number(info.lastInsertRowid ?? 0),
        changed_db: Number(info.changes ?? 0) > 0,
        changes: Number(info.changes ?? 0),
      },
    };
  }
}

export function createSeededTestEnv(): { env: AppBindings; close: () => void } {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  const m1 = readFileSync(resolve(process.cwd(), 'migrations/0001_initial.sql'), 'utf-8');
  const m2 = readFileSync(resolve(process.cwd(), 'migrations/0002_seed_sample_posts.sql'), 'utf-8');
  const m3 = readFileSync(resolve(process.cwd(), 'migrations/0003_milestone2_community.sql'), 'utf-8');
  const m4 = readFileSync(resolve(process.cwd(), 'migrations/0004_milestone3_ai_cron.sql'), 'utf-8');
  const m5 = readFileSync(resolve(process.cwd(), 'migrations/0005_contact_messages.sql'), 'utf-8');
  const m6 = readFileSync(resolve(process.cwd(), 'migrations/0006_cover_images.sql'), 'utf-8');
  const m7 = readFileSync(resolve(process.cwd(), 'migrations/0007_ad_slots.sql'), 'utf-8');
  const m8 = readFileSync(resolve(process.cwd(), 'migrations/0008_unsplash_images.sql'), 'utf-8');

  sqlite.exec(m1);
  sqlite.exec(m2);
  sqlite.exec(m3);
  sqlite.exec(m4);
  sqlite.exec(m5);
  sqlite.exec(m6);
  sqlite.exec(m7);
  sqlite.exec(m8);

  const d1Mock = {
    prepare(sql: string) {
      return new LocalD1PreparedStatement(sqlite, sql);
    },
  } as unknown as D1Database;

  const env: AppBindings = {
    DB: d1Mock,
    SITE_NAME: 'Plumina',
    SITE_URL: 'https://plumina.workers.dev',
    ADMIN_EMAIL: 'admin@plumina.dev',
    GEMINI_MODEL: 'gemini-3.5-flash-lite',
    DAILY_DRAFT_COUNT: '2',
    GOOGLE_CLIENT_ID: 'test-google-client-id.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-google-client-secret',
    SESSION_SECRET: '0123456789abcdef0123456789abcdef',
    GEMINI_API_KEY: 'test-gemini-secret-key',
  };

  return {
    env,
    close: () => sqlite.close(),
  };
}

export async function createAuthenticatedTestUser(
  env: AppBindings,
  options: { sub: string; email: string; name: string; isAdmin?: boolean }
): Promise<{ user: SessionUser; cookie: string; csrfToken: string }> {
  const repo = new PluminaRepository(env.DB);
  const user = await repo.upsertGoogleUser({
    sub: options.sub,
    email: options.email,
    name: options.name,
    isAdmin: Boolean(options.isAdmin),
  });
  const session = await createSession(env.DB, user.id);
  return {
    user,
    cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(session.rawToken)}`,
    csrfToken: session.csrfToken,
  };
}
