import type { Feedback, Lang, Setup, Turn } from "./types";
import { parseVoice } from "./voices";

const LANGS: Lang[] = ["he", "en", "fr"];
const EMP = ["experienced", "new", "challenging", "custom"];
const SIT = ["performance", "workload", "conflict", "custom"];

/** Validate and clamp a Setup coming from the browser. Returns null if invalid. */
export function parseSetup(x: unknown): Setup | null {
  if (!x || typeof x !== "object") return null;
  const s = x as Record<string, unknown>;
  if (!LANGS.includes(s.lang as Lang) || !EMP.includes(s.employee as string) || !SIT.includes(s.situation as string)) return null;
  const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 160) : "");
  return {
    lang: s.lang as Lang,
    employee: s.employee as Setup["employee"],
    situation: s.situation as Setup["situation"],
    employeeText: str(s.employeeText),
    situationText: str(s.situationText),
    voice: parseVoice(s.voice, s.employee as Setup["employee"])
  };
}

/** Validate a transcript array coming from the browser. */
export function parseTurns(x: unknown): Turn[] {
  if (!Array.isArray(x)) return [];
  return x
    .slice(0, 400)
    .filter((t) => t && (t.role === "manager" || t.role === "employee") && typeof t.text === "string")
    .map((t, i) => ({ id: String(t.id ?? i), role: t.role, text: String(t.text).slice(0, 2000), t: Number(t.t) || 0 }));
}

/** Registration from the welcome screen: name + email. */
export function parseRegistration(x: unknown): { name: string; email: string; lang: Lang } | null {
  if (!x || typeof x !== "object") return null;
  const s = x as Record<string, unknown>;
  const name = typeof s.name === "string" ? s.name.trim().slice(0, 80) : "";
  const email = typeof s.email === "string" ? s.email.trim().toLowerCase().slice(0, 160) : "";
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return { name, email, lang: LANGS.includes(s.lang as Lang) ? (s.lang as Lang) : "he" };
}

const EVENT_TYPES = ["visit", "sim_start", "sim_end", "feedback"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A usage event. Only whitelisted metadata fields are kept (never transcript text). */
export function parseEvent(x: unknown): { userId: string; type: string; data: Record<string, unknown> } | null {
  if (!x || typeof x !== "object") return null;
  const s = x as Record<string, unknown>;
  if (typeof s.userId !== "string" || !UUID.test(s.userId) || !EVENT_TYPES.includes(s.type as string)) return null;
  const d = (s.data && typeof s.data === "object" ? s.data : {}) as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  if (LANGS.includes(d.lang as Lang)) data.lang = d.lang;
  if (EMP.includes(d.employee as string)) data.employee = d.employee;
  if (SIT.includes(d.situation as string)) data.situation = d.situation;
  if (["manager", "employee", "time"].includes(d.endedBy as string)) data.endedBy = d.endedBy;
  for (const k of ["durationSec", "turns", "attempt"]) {
    const n = Number(d[k]);
    if (Number.isFinite(n)) data[k] = Math.max(0, Math.min(36_000, Math.round(n)));
  }
  if (typeof d.limited === "boolean") data.limited = d.limited;
  if (typeof d.mock === "boolean") data.mock = d.mock;
  if (typeof d.sessionId === "string") data.sessionId = d.sessionId.slice(0, 40);
  return { userId: s.userId, type: s.type as string, data };
}

export function parseFeedback(x: unknown): Feedback | null {
  return x && typeof x === "object" && "challenge" in x && "improve" in x ? (x as Feedback) : null;
}
