"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-context";

type Link = { platform: string; url: string };

export function IdentitySettings() {
  const { user, refresh } = useAuth();
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [links, setLinks] = useState<Link[]>([]);
  const [saved, setSaved] = useState("[]");
  const [lockedUntil, setLockedUntil] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/profile", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return setMessage("Couldn't load your links.");
    const data = await res.json();
    setLinks(data.links); setSaved(JSON.stringify(data.links)); setLockedUntil(data.lockedUntil);
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setName(user?.username ?? ""); }, [user?.username]);

  useEffect(() => {
    setStatus("");
    if (!name || name === user?.username) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await (await fetch(`/api/profile?username=${encodeURIComponent(name)}`, { signal: controller.signal })).json();
        setStatus(data.available ? "Available" : data.reason ?? "Taken");
      } catch { /* superseded by newer typing */ }
    }, 400);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [name, user?.username]);

  async function save(body: object) {
    setBusy(true); setMessage("");
    const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setMessage((await res?.json().catch(() => null))?.error ?? "Couldn't save.");
    setMessage("Saved.");
    await refresh();
    await load();
  }
  const set = (i: number, patch: Partial<Link>) => setLinks((all) => all.map((l, n) => (n === i ? { ...l, ...patch } : l)));

  return (
    <section className="vy-panel vy-chamfer p-6 space-y-3 text-sm">
      <h2 className="text-xs uppercase tracking-[0.18em] text-steel">Username and links</h2>
      <input value={name} onChange={(e) => setName(e.target.value.toLowerCase())} maxLength={24} disabled={!!lockedUntil} aria-label="Username" className="vy-input" />
      <p className="text-xs text-steel">{lockedUntil ? `You can change it again on ${new Date(lockedUntil).toLocaleDateString()}.` : status || "You can change your username once every 30 days."}</p>
      <button type="button" className="vy-btn-secondary" disabled={busy || !!lockedUntil || status !== "Available"} onClick={() => { if (window.confirm(`Change username to @${name}? Old profile links will stop working.`)) void save({ username: name }); }}>Change username</button>

      {links.map((link, i) => (
        <div key={i} className="space-y-1">
          <input value={link.platform} onChange={(e) => set(i, { platform: e.target.value })} maxLength={40} placeholder="Title" aria-label="Link title" className="vy-input" />
          <input value={link.url} onChange={(e) => set(i, { url: e.target.value })} type="url" placeholder="https://" aria-label="Link address" className="vy-input" />
          <button type="button" onClick={() => setLinks((all) => all.filter((_, n) => n !== i))}>Remove link</button>
        </div>
      ))}
      {links.length < 5 && <button type="button" onClick={() => setLinks((all) => [...all, { platform: "", url: "" }])}>+ Add link</button>}
      <button type="button" className="vy-btn-secondary block" disabled={busy || JSON.stringify(links) === saved} onClick={() => save({ links })}>Save links</button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
