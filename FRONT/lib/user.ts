"use client";
import { api } from "./api";
import type { Lang } from "./types";

/**
 * The registered user (name + email) of this browser, and fire-and-forget usage tracking.
 * Tracking sends metadata only (scenario, language, duration) — never transcripts or recordings.
 */
export interface LocalUser {
  id: string | null;
  name: string;
  email: string;
}

const KEY = "empathix.user.v1";

export function getUser(): LocalUser | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LocalUser) : null;
  } catch {
    return null;
  }
}

export async function register(name: string, email: string, lang: Lang): Promise<LocalUser> {
  let id: string | null = null;
  try {
    const r = await api("/api/track/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, email, lang })
    });
    if (r.status === 400) throw new Error("invalid");
    if (r.ok) id = ((await r.json()) as { userId: string | null }).userId;
  } catch (e) {
    if (e instanceof Error && e.message === "invalid") throw e;
    /* network or server error: the practice still works, it just isn't counted */
  }
  const user = { id, name, email };
  try {
    localStorage.setItem(KEY, JSON.stringify(user));
  } catch {}
  return user;
}

export function forgetUser() {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem("empathix.visit");
  } catch {}
}

export type TrackType = "visit" | "sim_start" | "sim_end" | "feedback";

export function track(type: TrackType, data: Record<string, unknown> = {}) {
  const u = getUser();
  if (!u?.id) return;
  void api("/api/track/event", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: u.id, type, data }),
    keepalive: true
  }).then((r) => {
    // The user was removed from the database: ask them to register again next time.
    if (r.status === 404) forgetUser();
  }).catch(() => undefined);
}

/** Count one visit per browser tab session. */
export function trackVisit() {
  try {
    if (sessionStorage.getItem("empathix.visit")) return;
    if (!getUser()?.id) return;
    sessionStorage.setItem("empathix.visit", "1");
  } catch {
    return;
  }
  track("visit");
}
