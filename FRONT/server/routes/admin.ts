import { Router, type NextFunction, type Request, type Response } from "express";
import { DbError, adminData, dbEnabled, type EventRow } from "../lib/db";

/** Slow down password guessing per IP: max 10 failed attempts per 15 minutes (the database also throttles). */
const fails = new Map<string, { n: number; reset: number }>();
function throttle(req: Request, res: Response, next: NextFunction) {
  const f = fails.get(req.ip || "unknown");
  if (f && f.reset > Date.now() && f.n >= 10) return res.status(429).json({ error: "too_many_attempts" });
  next();
}
function failed(req: Request) {
  const ip = req.ip || "unknown";
  const now = Date.now();
  const f = fails.get(ip);
  if (!f || f.reset < now) fails.set(ip, { n: 1, reset: now + 15 * 60_000 });
  else f.n++;
}

const count = (arr: (string | undefined)[]) => {
  const m: Record<string, number> = {};
  for (const k of arr) if (k) m[k] = (m[k] || 0) + 1;
  return m;
};
// Days and hours are reported in Israel time.
const TZ = "Asia/Jerusalem";
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hourCycle: "h23" });
const day = (iso: string) => dayFmt.format(new Date(iso));
const hourOf = (iso: string) => Number(hourFmt.format(new Date(iso))) % 24;
const avg = (ns: number[]) => (ns.length ? Math.round(ns.reduce((a, b) => a + b, 0) / ns.length) : 0);

/**
 * GET /api/admin/stats  (header x-admin-password)
 * Users with per-user aggregates, recent activity and platform statistics.
 */
export const adminRouter = Router()
  .use(throttle)
  .get("/stats", async (req, res) => {
    if (!dbEnabled()) return res.json({ configured: false });
    try {
      const password = req.get("x-admin-password") || "";
      const result = password ? await adminData(password.slice(0, 200)) : null;
      if (!result) {
        failed(req);
        return res.status(401).json({ error: "unauthorized" });
      }
      const { users, events } = result;
      const byUser = new Map<string, EventRow[]>();
      for (const e of events) {
        const list = byUser.get(e.user_id) ?? [];
        list.push(e);
        byUser.set(e.user_id, list);
      }
      const of = (e: EventRow, k: string) => (e.data?.[k] as string | number | undefined);
      const starts = events.filter((e) => e.type === "sim_start");
      const ends = events.filter((e) => e.type === "sim_end");
      const feedbacks = events.filter((e) => e.type === "feedback");
      const durations = ends.map((e) => Number(of(e, "durationSec")) || 0);

      const now = Date.now();
      const since = (days: number) => new Date(now - days * 86_400_000).toISOString();
      const activeIn = (days: number) => new Set(events.filter((e) => e.created_at >= since(days)).map((e) => e.user_id)).size;

      // Last 30 days, oldest first.
      const daily: { day: string; simulations: number; activeUsers: number; registrations: number }[] = [];
      for (let i = 29; i >= 0; i--) {
        const d = day(new Date(now - i * 86_400_000).toISOString());
        const evs = events.filter((e) => day(e.created_at) === d);
        daily.push({
          day: d,
          simulations: evs.filter((e) => e.type === "sim_start").length,
          activeUsers: new Set(evs.map((e) => e.user_id)).size,
          registrations: users.filter((u) => day(u.created_at) === d).length
        });
      }

      const hours = Array.from({ length: 24 }, () => 0);
      for (const e of starts) hours[hourOf(e.created_at)]++;

      const userRows = users.map((u) => {
        const evs = byUser.get(u.id) ?? [];
        const ue = evs.filter((e) => e.type === "sim_end");
        return {
          id: u.id,
          seq: u.seq,
          name: u.name,
          email: u.email,
          lang: u.lang,
          createdAt: u.created_at,
          lastSeen: u.last_seen,
          visits: Math.max(1, evs.filter((e) => e.type === "visit").length),
          simulations: evs.filter((e) => e.type === "sim_start").length,
          completed: evs.filter((e) => e.type === "feedback").length,
          minutes: Math.round(ue.reduce((a, e) => a + (Number(of(e, "durationSec")) || 0), 0) / 60),
          history: evs.slice(0, 200).map((e) => ({ type: e.type, at: e.created_at, data: e.data }))
        };
      });

      const seqOf = new Map(users.map((u) => [u.id, u.seq]));
      res.json({
        configured: true,
        generatedAt: new Date().toISOString(),
        totals: {
          users: users.length,
          active1: activeIn(1),
          active7: activeIn(7),
          active30: activeIn(30),
          new7: users.filter((u) => u.created_at >= since(7)).length,
          simulations: starts.length,
          completed: feedbacks.length,
          limited: feedbacks.filter((e) => e.data?.limited === true).length,
          retries: starts.filter((e) => (Number(of(e, "attempt")) || 1) > 1).length,
          avgDurationSec: avg(durations),
          totalMinutes: Math.round(durations.reduce((a, b) => a + b, 0) / 60),
          avgSimsPerUser: users.length ? Math.round((starts.length / users.length) * 10) / 10 : 0,
          usersWithSim: userRows.filter((u) => u.simulations > 0).length
        },
        breakdown: {
          situation: count(starts.map((e) => of(e, "situation") as string)),
          employee: count(starts.map((e) => of(e, "employee") as string)),
          lang: count(starts.map((e) => of(e, "lang") as string)),
          endedBy: count(ends.map((e) => of(e, "endedBy") as string))
        },
        daily,
        hours,
        users: userRows,
        recent: events.slice(0, 100).map((e) => ({ type: e.type, at: e.created_at, userSeq: seqOf.get(e.user_id) ?? null, data: e.data }))
      });
    } catch (e) {
      if (e instanceof DbError && e.body.includes("too_many_attempts")) return res.status(429).json({ error: "too_many_attempts" });
      console.error("[admin] stats", e);
      res.status(502).json({ error: "db_failed" });
    }
  });
