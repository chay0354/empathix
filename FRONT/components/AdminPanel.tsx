"use client";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { LANGS, type TKey } from "@/lib/i18n";
import { useLang } from "./LangProvider";
import { TopBar } from "./TopBar";
import { Chevron, Retry } from "./icons";

/** Admin screen (reachable only by its dedicated link). The password is checked server-side (in the database). */

interface HistoryItem { type: string; at: string; data: Record<string, unknown> | null }
interface UserRow {
  id: string; seq: number; name: string | null; email: string | null; lang: string; createdAt: string; lastSeen: string;
  visits: number; simulations: number; completed: number; minutes: number; history: HistoryItem[];
}
interface Stats {
  configured: boolean;
  generatedAt: string;
  totals: {
    users: number; active1: number; active7: number; active30: number; new7: number; simulations: number; completed: number;
    limited: number; retries: number; avgDurationSec: number; totalMinutes: number; avgSimsPerUser: number; usersWithSim: number;
  };
  breakdown: Record<"situation" | "employee" | "lang" | "endedBy", Record<string, number>>;
  daily: { day: string; simulations: number; activeUsers: number; registrations: number }[];
  hours: number[];
  users: UserRow[];
  recent: (HistoryItem & { userSeq: number | null })[];
}

const PASS_KEY = "empathix.admin";

export function AdminPanel() {
  const { t, lang } = useLang();
  const [pass, setPass] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const locale = lang === "he" ? "he-IL" : lang === "fr" ? "fr-FR" : "en-GB";
  /** Anonymous users are shown by number; users from the old sign-up keep their name. */
  const userLabel = (u: Pick<UserRow, "seq" | "name">) => `${t("adUser")} #${u.seq}${u.name ? ` · ${u.name}` : ""}`;
  const fmt = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jerusalem" });

  const load = useCallback(async (password: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api("/api/admin/stats", { headers: { "x-admin-password": password }, cache: "no-store" });
      if (r.status === 401) { sessionStorage.removeItem(PASS_KEY); setStats(null); setError(t("adWrongPassword")); return; }
      if (r.status === 429) { setError(t("adTooMany")); return; }
      if (!r.ok) throw new Error();
      const data = (await r.json()) as Stats;
      sessionStorage.setItem(PASS_KEY, password);
      setPass(password);
      if (!data.configured) { setNotConfigured(true); return; }
      setNotConfigured(false);
      setStats(data);
    } catch {
      setError(t("adLoadError"));
    } finally {
      setBusy(false);
    }
  }, [t]);

  useEffect(() => {
    const saved = sessionStorage.getItem(PASS_KEY);
    if (saved) void load(saved);
  }, [load]);

  const logout = () => { sessionStorage.removeItem(PASS_KEY); setPass(""); setStats(null); setNotConfigured(false); };

  const users = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (stats?.users ?? []).filter((u) => !s || userLabel(u).toLowerCase().includes(s) || String(u.seq) === s.replace("#", ""));
  }, [stats, q]);

  const exportCsv = () => {
    if (!stats) return;
    const head = [t("adColName"), t("adColJoined"), t("adColLast"), t("adColVisits"), t("adColSims"), t("adColDone"), t("adColMinutes")];
    const rows = stats.users.map((u) => [userLabel(u), fmt(u.createdAt), fmt(u.lastSeen), u.visits, u.simulations, u.completed, u.minutes]);
    const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `empathix-users-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const label = (group: string, k: string) => {
    if (group === "situation") return t(`sit_${k}` as TKey) ?? k;
    if (group === "employee") return t(`emp_${k}` as TKey) ?? k;
    if (group === "endedBy") return t(`end_${k}` as TKey) ?? k;
    if (group === "lang") return LANGS.find((l) => l.id === k)?.label ?? k;
    return k;
  };
  const evText = (e: HistoryItem) => {
    const d = e.data ?? {};
    const parts: string[] = [];
    if (typeof d.situation === "string") parts.push(label("situation", d.situation));
    if (typeof d.employee === "string") parts.push(label("employee", d.employee));
    if (typeof d.lang === "string" && e.type !== "visit") parts.push(label("lang", d.lang));
    if (typeof d.durationSec === "number") parts.push(`${Math.max(1, Math.round(d.durationSec / 60))} ${t("minutes")}`);
    if (typeof d.endedBy === "string") parts.push(label("endedBy", d.endedBy));
    if (typeof d.attempt === "number" && d.attempt > 1) parts.push(`${t("attempt")} ${d.attempt}`);
    return `${t(`ev_${e.type}` as TKey) ?? e.type}${parts.length ? " · " + parts.join(" · ") : ""}`;
  };

  if (!stats && !notConfigured) {
    return (
      <main className="ex-page">
        <TopBar showArea={false} showLangs />
        <div className="ex-center">
          <form className="ex-panel ex-admin-login" onSubmit={(e) => { e.preventDefault(); if (pass) void load(pass); }}>
            <h1 className="ex-title">{t("adTitle")}</h1>
            <label className="ex-field">
              <span className="ex-field__label">{t("adPassword")}</span>
              <input className="ex-field__input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoFocus autoComplete="current-password" dir="ltr" />
            </label>
            {error && <div className="ex-error" role="alert"><span>{error}</span></div>}
            <button className="ex-btn ex-btn--primary" type="submit" disabled={busy || !pass}>{t("adEnter")}</button>
          </form>
        </div>
      </main>
    );
  }

  if (notConfigured || !stats) {
    return (
      <main className="ex-page">
        <TopBar showArea={false} showLangs />
        <section className="ex-panel ex-admin"><h1 className="ex-title">{t("adTitle")}</h1><p className="ex-body ex-muted" style={{ marginTop: "var(--space-4)" }}>{t("adNotConfigured")}</p>
          <button className="ex-link" onClick={logout}>{t("adLogout")}</button></section>
      </main>
    );
  }

  const T = stats.totals;
  const completion = T.simulations ? Math.round((T.completed / T.simulations) * 100) : 0;
  const avgMin = (T.avgDurationSec / 60).toFixed(1);
  const kpis: [TKey, string | number][] = [
    ["adUsers", T.users], ["adActiveToday", T.active1], ["adActive7", T.active7], ["adActive30", T.active30],
    ["adNew7", T.new7], ["adUsersWithSim", T.usersWithSim], ["adSims", T.simulations], ["adCompleted", T.completed],
    ["adCompletion", `${completion}%`], ["adAvgDuration", `${avgMin} ${t("minutes")}`], ["adSimsPerUser", T.avgSimsPerUser],
    ["adTotalMinutes", T.totalMinutes], ["adRetries", T.retries], ["adLimited", T.limited]
  ];
  const maxDay = Math.max(1, ...stats.daily.map((d) => Math.max(d.simulations, d.activeUsers)));
  const maxHour = Math.max(1, ...stats.hours);

  return (
    <main className="ex-page">
      <TopBar showArea={false} showLangs />
      <section className="ex-panel ex-admin">
        <div className="ex-area__head">
          <div>
            <h1 className="ex-title">{t("adTitle")}</h1>
            <p className="ex-note">{t("adUpdated")} {fmt(stats.generatedAt)}</p>
          </div>
          <div className="ex-admin__tools">
            <button className="ex-link" onClick={() => void load(pass)} disabled={busy}><Retry />{t("adRefresh")}</button>
            <button className="ex-link" onClick={exportCsv}>{t("adExport")}</button>
            <button className="ex-link" onClick={logout}>{t("adLogout")}</button>
          </div>
        </div>
        {error && <div className="ex-error" role="alert" style={{ marginTop: "var(--space-4)" }}><span>{error}</span></div>}

        <div className="ex-kpis">
          {kpis.map(([k, v]) => (
            <div className="ex-kpi" key={k}><span className="ex-kpi__value">{v}</span><span className="ex-kpi__label">{t(k)}</span></div>
          ))}
        </div>

        <h2 className="ex-admin__h">{t("adDaily")}</h2>
        <div className="ex-legend">
          <span><i className="ex-dot ex-dot--a" />{t("adDailySims")}</span>
          <span><i className="ex-dot ex-dot--b" />{t("adDailyActive")}</span>
        </div>
        <div className="ex-bars" role="img" aria-label={t("adDaily")}>
          {stats.daily.map((d) => (
            <div className="ex-bars__col" key={d.day}
              title={`${d.day} · ${t("adDailySims")}: ${d.simulations} · ${t("adDailyActive")}: ${d.activeUsers} · ${t("adDailyReg")}: ${d.registrations}`}>
              <div className="ex-bars__pair">
                <span className="ex-bars__bar ex-bars__bar--a" style={{ height: `${(d.simulations / maxDay) * 100}%` }} />
                <span className="ex-bars__bar ex-bars__bar--b" style={{ height: `${(d.activeUsers / maxDay) * 100}%` }} />
              </div>
              <span className="ex-bars__x">{d.day.slice(8)}</span>
            </div>
          ))}
        </div>

        <div className="ex-breakdowns">
          {(["situation", "employee", "lang", "endedBy"] as const).map((g) => {
            const entries = Object.entries(stats.breakdown[g]).sort((a, b) => b[1] - a[1]);
            const total = entries.reduce((a, [, n]) => a + n, 0);
            const title: TKey = g === "situation" ? "adBySituation" : g === "employee" ? "adByEmployee" : g === "lang" ? "adByLang" : "adEndedBy";
            return (
              <div className="ex-breakdown" key={g}>
                <h3 className="ex-admin__h3">{t(title)}</h3>
                {entries.length === 0 ? <p className="ex-note">{t("adNoData")}</p> : entries.map(([k, n]) => (
                  <div className="ex-meter" key={k}>
                    <div className="ex-meter__row"><span>{label(g, k)}</span><span>{n} · {Math.round((n / total) * 100)}%</span></div>
                    <div className="ex-meter__track"><span style={{ width: `${(n / total) * 100}%` }} /></div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        <h2 className="ex-admin__h">{t("adHours")}</h2>
        <div className="ex-bars ex-bars--hours" role="img" aria-label={t("adHours")}>
          {stats.hours.map((n, h) => (
            <div className="ex-bars__col" key={h} title={`${h}:00 · ${n}`}>
              <div className="ex-bars__pair"><span className="ex-bars__bar ex-bars__bar--a" style={{ height: `${(n / maxHour) * 100}%` }} /></div>
              <span className="ex-bars__x">{h}</span>
            </div>
          ))}
        </div>

        <h2 className="ex-admin__h">{t("adUserList")} ({stats.users.length})</h2>
        <input className="ex-field__input ex-admin__search" placeholder={t("adSearch")} value={q} onChange={(e) => setQ(e.target.value)} />
        {users.length === 0 ? <p className="ex-note">{t("adNoData")}</p> : (
          <div className="ex-table-wrap">
            <table className="ex-table">
              <thead>
                <tr>
                  <th>{t("adColName")}</th><th>{t("adColJoined")}</th><th>{t("adColLast")}</th>
                  <th>{t("adColVisits")}</th><th>{t("adColSims")}</th><th>{t("adColDone")}</th><th>{t("adColMinutes")}</th><th />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <Fragment key={u.id}>
                    <tr className={open === u.id ? "is-open" : undefined}>
                      <td dir="auto">{userLabel(u)}</td>
                      <td>{fmt(u.createdAt)}</td>
                      <td>{fmt(u.lastSeen)}</td>
                      <td>{u.visits}</td>
                      <td>{u.simulations}</td>
                      <td>{u.completed}</td>
                      <td>{u.minutes}</td>
                      <td>
                        <button className="ex-link" aria-expanded={open === u.id} onClick={() => setOpen(open === u.id ? null : u.id)}>
                          {t("adHistory")}<Chevron style={{ transform: open === u.id ? "rotate(180deg)" : undefined }} />
                        </button>
                      </td>
                    </tr>
                    {open === u.id && (
                      <tr className="ex-table__detail">
                        <td colSpan={8}>
                          <ul className="ex-feed">
                            {u.history.map((e, i) => <li key={i}><span className="ex-feed__at">{fmt(e.at)}</span>{evText(e)}</li>)}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <h2 className="ex-admin__h">{t("adRecent")}</h2>
        {stats.recent.length === 0 ? <p className="ex-note">{t("adNoData")}</p> : (
          <ul className="ex-feed">
            {stats.recent.map((e, i) => (
              <li key={i}><span className="ex-feed__at">{fmt(e.at)}</span><strong dir="auto">{e.userSeq ? `${t("adUser")} #${e.userSeq}` : "—"}</strong> · {evText(e)}</li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
