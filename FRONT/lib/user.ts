"use client";
import { api } from "./api";
import type { Lang } from "./types";

/**
 * Anonymous usage tracking (no sign-up). Each browser gets one anonymous user id the first time
 * it opens the site; events carry metadata only (scenario, language, duration) — never transcripts
 * or recordings.
 */
const KEY = "empathix.user.v1";
const VISIT = "empathix.visit";

function storedId(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? ((JSON.parse(raw) as { id?: string | null }).id ?? null) : null;
  } catch {
    return null;
  }
}

let pending: Promise<string | null> | null = null;

/** The anonymous id of this browser, created on first use. null when tracking is unavailable. */
function ensureUser(lang: Lang): Promise<string | null> {
  const id = storedId();
  if (id) return Promise.resolve(id);
  pending ??= api("/api/track/visitor", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ lang })
  })
    .then((r) => (r.ok ? (r.json() as Promise<{ userId: string | null }>) : { userId: null }))
    .then(({ userId }) => {
      if (userId) {
        try { localStorage.setItem(KEY, JSON.stringify({ id: userId })); } catch {}
      }
      return userId;
    })
    .catch(() => null)
    .finally(() => { pending = null; });
  return pending;
}

export type TrackType = "visit" | "sim_start" | "sim_end" | "feedback";

export function track(type: TrackType, data: Record<string, unknown> = {}, lang: Lang = "he") {
  void ensureUser((data.lang as Lang) || lang).then((id) => {
    if (!id) return;
    return api("/api/track/event", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: id, type, data }),
      keepalive: true
    }).then((r) => {
      // The user was removed from the database: start a fresh anonymous id next time.
      if (r.status === 404) {
        try { localStorage.removeItem(KEY); } catch {}
      }
    });
  }).catch(() => undefined);
}

/** Count one visit per browser tab session (also creates the anonymous user on first visit). */
export function trackVisit(lang: Lang) {
  try {
    if (sessionStorage.getItem(VISIT)) return;
    sessionStorage.setItem(VISIT, "1");
  } catch {
    return;
  }
  track("visit", {}, lang);
}
