import { Router } from "express";
import { addEvent, createVisitor, dbEnabled } from "../lib/db";
import { parseEvent, parseLang } from "../lib/validate";

/**
 * Usage tracking for the admin screen.
 * POST /api/track/visitor  { lang } → { userId }   (anonymous: one per browser, no sign-up)
 * POST /api/track/event    { userId, type, data } → { ok }
 * Only metadata is stored (scenario, language, duration, counts) — never transcripts or recordings.
 */
export const trackRouter = Router()
  .post("/visitor", async (req, res) => {
    if (!dbEnabled()) return res.json({ userId: null });
    try {
      res.json({ userId: await createVisitor(parseLang(req.body?.lang)) });
    } catch (e) {
      console.error("[track] visitor", e);
      res.status(502).json({ error: "db_failed" });
    }
  })
  .post("/event", async (req, res) => {
    const ev = parseEvent(req.body);
    if (!ev) return res.status(400).json({ error: "bad_event" });
    if (!dbEnabled()) return res.json({ ok: true });
    try {
      if (!(await addEvent(ev.userId, ev.type, ev.data))) return res.status(404).json({ error: "unknown_user" });
      res.json({ ok: true });
    } catch (e) {
      console.error("[track] event", e);
      res.status(502).json({ error: "db_failed" });
    }
  });
