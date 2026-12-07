"use client";
import { useEffect, useState } from "react";
import { forgetUser, getUser, register, type LocalUser } from "@/lib/user";
import { useLang } from "./LangProvider";
import { Info, Play } from "./icons";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Welcome({ onStart }: { onStart: () => void }) {
  const { t, lang } = useLang();
  const [how, setHow] = useState(false);
  const [user, setUser] = useState<LocalUser | null>(null);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setUser(getUser()); setReady(true); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) return setError(t("regErrName"));
    if (!EMAIL.test(email.trim())) return setError(t("regErrEmail"));
    setError(null);
    setBusy(true);
    try {
      const u = await register(name.trim(), email.trim(), lang);
      setUser(u);
      onStart();
    } catch {
      setError(t("regErrEmail"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ex-center">
      <section className="ex-panel ex-welcome" style={{ background: "var(--cream-50)" }}>
        <h1 className="ex-display">{t("welcomeTitle")}</h1>
        <p className="ex-lead">{t("welcomeSubtitle")}</p>
        {ready && (user ? (
          <>
            <div style={{ marginTop: 40 }}>
              <button className="ex-btn ex-btn--primary ex-welcome__start" onClick={onStart} autoFocus>
                <Play />{t("start")}
              </button>
            </div>
            <p className="ex-note" style={{ marginTop: "var(--space-4)" }}>
              {t("regHello")} <span dir="auto">{user.name}</span> ·{" "}
              <button className="ex-link" onClick={() => { forgetUser(); setUser(null); }}>{t("regNotYou")}</button>
            </p>
          </>
        ) : (
          <form className="ex-reg" onSubmit={submit} noValidate>
            <p className="ex-body ex-muted">{t("regIntro")}</p>
            <label className="ex-field">
              <span className="ex-field__label">{t("regName")}</span>
              <input className="ex-field__input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required dir="auto" />
            </label>
            <label className="ex-field">
              <span className="ex-field__label">{t("regEmail")}</span>
              <input className="ex-field__input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={160} required dir="ltr" />
            </label>
            {error && <div className="ex-error" role="alert"><span>{error}</span></div>}
            <button className="ex-btn ex-btn--primary ex-welcome__start" type="submit" disabled={busy}>
              <Play />{t("start")}
            </button>
          </form>
        ))}
        <div style={{ marginTop: 20 }}>
          <button className="ex-link" aria-expanded={how} onClick={() => setHow((v) => !v)}><Info />{t("howItWorks")}</button>
        </div>
        {how && (
          <ol className="ex-how">
            <li>{t("how1")}</li>
            <li>{t("how2")}</li>
            <li>{t("how3")}</li>
          </ol>
        )}
      </section>
    </div>
  );
}
