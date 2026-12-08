import { env } from "./env";

/**
 * Supabase client for users, usage tracking and the admin screen (see supabase/schema.sql).
 * The database exposes no tables to this key: only three validated functions (RPC).
 * The admin password is verified inside the database against a bcrypt hash.
 */
export const dbEnabled = () => !!(env.supabaseUrl() && env.supabaseKey());

export class DbError extends Error {
  constructor(public status: number, public body: string) {
    super(`[db] ${status} ${body.slice(0, 300)}`);
  }
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${env.supabaseUrl().replace(/\/$/, "")}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: env.supabaseKey(), "Content-Type": "application/json" },
    body: JSON.stringify(args)
  });
  const text = await r.text();
  if (!r.ok) throw new DbError(r.status, text);
  return (text ? JSON.parse(text) : null) as T;
}

export interface UserRow {
  id: string;
  seq: number;
  name: string | null;
  email: string | null;
  lang: string;
  created_at: string;
  last_seen: string;
}

export interface EventRow {
  id: number;
  user_id: string;
  type: string;
  created_at: string;
  data: Record<string, unknown> | null;
}

/** Create an anonymous visitor (one per browser). Returns its id. */
export const createVisitor = (lang: string) => rpc<string>("track_visitor", { p_lang: lang });

/** Returns false when the user id is unknown. */
export const addEvent = (userId: string, type: string, data: Record<string, unknown> | null) =>
  rpc<boolean>("track_event", { p_user: userId, p_type: type, p_data: data });

/** null = wrong password. Throws DbError with "too_many_attempts" when locked. */
export const adminData = (password: string) =>
  rpc<{ users: UserRow[]; events: EventRow[] } | null>("admin_data", { p_password: password });
