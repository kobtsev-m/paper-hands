/**
 * Minimal Cloudflare types for the data pipeline, so it builds without extra packages.
 * The pipeline runs in the Worker's scheduled handler (see worker.ts) and is read by Next.js pages.
 */

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta?: Record<string, unknown>;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

export interface Env {
  DB: D1Database;
  COINGECKO_API_KEY?: string;
  COINGECKO_API_PLAN?: string;
  SOLANA_RPC_URL?: string;
}
