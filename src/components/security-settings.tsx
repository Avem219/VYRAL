"use client";

import { useCallback, useEffect, useState } from "react";

type Session = { id: string; device: string; createdAt: string; current: boolean };

export function SecuritySettings() {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/account", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setSessions((await res.json()).sessions); else setMessage("Couldn't load your devices.");
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function send(body: object, success: string) {
    setBusy(true); setMessage("");
    const res = await fetch("/api/account", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) { setMessage((await res?.json().catch(() => null))?.error ?? "That didn't work."); return false; }
    setMessage(success);
    return true;
  }

  return (
    <section className="vy-panel vy-chamfer p-6 space-y-4 text-sm">
      <h2 className="text-xs uppercase tracking-[0.18em] text-steel">Security</h2>
      <input type="password" autoComplete="current-password" placeholder="Current password" aria-label="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} className="vy-input" />
      <input type="password" autoComplete="new-password" placeholder="New password (8+ characters)" aria-label="New password" value={next} onChange={(e) => setNext(e.target.value)} className="vy-input" />
      <button type="button" className="vy-btn-secondary" disabled={busy || !current || next.length < 8}
        onClick={async () => { if (await send({ action: "password", current, next }, "Password changed. Other devices were signed out.")) { setCurrent(""); setNext(""); await load(); } }}>Change password</button>

      <h3 className="font-semibold">Active sessions</h3>
      {sessions === null ? <p className="text-steel">Loading…</p> : sessions.map((s) => (
        <div key={s.id} className="flex items-center gap-3">
          <p className="min-w-0 flex-1 truncate">{s.current ? "This device" : s.device}</p>
          {!s.current && <button type="button" disabled={busy} onClick={async () => { if (await send({ action: "revoke", sessionId: s.id }, "Session removed.")) await load(); }}>Remove</button>}
        </div>
      ))}
      <button type="button" className="vy-btn-secondary" disabled={busy} onClick={async () => { if (await send({ action: "revoke" }, "Other devices signed out.")) await load(); }}>Sign out other devices</button>

      <h3 className="font-semibold">Delete account</h3>
      <p className="text-steel">Enter your current password above. Your account is deleted after 30 days; signing in before then cancels.</p>
      <button type="button" className="vy-btn-secondary" disabled={busy || !current}
        onClick={async () => { if (window.confirm("Delete your account?") && (await send({ action: "delete", current }, "Deletion scheduled."))) window.location.href = "/login"; }}>Delete my account</button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
