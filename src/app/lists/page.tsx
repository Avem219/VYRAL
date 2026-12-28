"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth-context";

type Summary = { id: string; title: string; mine: boolean };
type Detail = { title: string; role: "owner" | "editor" | "viewer"; items: { id: string; body: string; done: boolean }[]; members: { id: string; username: string; canEdit: boolean }[] };

export default function ListsPage() {
  const { user, loading } = useAuth();
  const [lists, setLists] = useState<Summary[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [followers, setFollowers] = useState<{ id: string; username: string }[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(openId ? `/api/lists/${openId}` : "/api/lists", { cache: "no-store" }).catch(() => null);
    if (res?.status === 404 && openId) { setOpenId(null); return setError("That list is no longer available."); }
    if (!res?.ok) return setError("Couldn't load. Retrying…");
    const data = await res.json();
    if (openId) setDetail(data); else setLists(data.items);
  }, [openId]);

  // Refresh every few seconds so changes from other people appear.
  useEffect(() => {
    if (!user) return;
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 4000);
    return () => clearInterval(timer);
  }, [user, load]);
  useEffect(() => {
    if (user) fetch(`/api/users/${encodeURIComponent(user.username)}/connections?type=followers`).then((r) => r.json()).then((d) => setFollowers(d.items ?? [])).catch(() => {});
  }, [user]);

  async function send(url: string, body: object) {
    setBusy(true); setError("");
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) { setError((await res?.json().catch(() => null))?.error ?? "That didn't work."); return false; }
    await load();
    return true;
  }
  const act = (body: object) => send(`/api/lists/${openId}`, body);
  const back = () => { setOpenId(null); setDetail(null); setDraft(""); setError(""); };

  if (loading) return <main className="p-6">Loading…</main>;
  if (!user) return <main className="p-6">Sign in to use lists.</main>;
  const canEdit = detail && detail.role !== "viewer";

  return (
    <main className="mx-auto max-w-md space-y-4 p-4 text-sm">
      {openId ? <button type="button" onClick={back}>‹ All lists</button> : <Link href="/messages">‹ Messages</Link>}
      <h1 className="text-xl font-semibold">{openId ? detail?.title ?? "Loading…" : "Lists"}</h1>
      {error && <p role="alert">{error}</p>}

      {(!openId || canEdit) && (
        <form className="flex gap-2" onSubmit={async (e) => {
          e.preventDefault();
          if (draft.trim() && (await (openId ? act({ action: "add", body: draft }) : send("/api/lists", { title: draft })))) setDraft("");
        }}>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={openId ? 300 : 100} placeholder={openId ? "Add an item" : "New list name"} aria-label={openId ? "New item" : "New list name"} className="vy-input flex-1" />
          <button type="submit" className="vy-btn-secondary" disabled={busy || !draft.trim()}>Add</button>
        </form>
      )}

      {!openId && (lists === null ? <p>Loading…</p> : lists.length === 0 ? <p className="text-steel">No lists yet.</p> : lists.map((l) => (
        <button key={l.id} type="button" onClick={() => { setError(""); setDraft(""); setOpenId(l.id); }} className="block w-full border-b border-white/10 py-3 text-left">{l.title}{!l.mine && <span className="text-steel"> · shared with you</span>}</button>
      )))}

      {openId && detail && <>
        {detail.items.length === 0 && <p className="text-steel">No items yet.</p>}
        {detail.items.map((item) => (
          <div key={item.id} className="flex items-center gap-3">
            <input type="checkbox" aria-label={`Done: ${item.body}`} checked={item.done} disabled={!canEdit || busy} onChange={(e) => act({ action: "edit", itemId: item.id, done: e.target.checked })} />
            <span className={`flex-1 ${item.done ? "line-through opacity-60" : ""}`}>{item.body}</span>
            {canEdit && <><button type="button" onClick={() => { const body = window.prompt("Edit item", item.body)?.trim(); if (body) void act({ action: "edit", itemId: item.id, body }); }}>Edit</button><button type="button" onClick={() => act({ action: "remove", itemId: item.id })}>Delete</button></>}
          </div>
        ))}

        {detail.role === "owner" ? <section className="space-y-2 border-t border-white/10 pt-4">
          <h2 className="font-semibold">Sharing</h2>
          {followers.length === 0 && detail.members.length === 0 && <p className="text-steel">You can share with your followers once you have some.</p>}
          {[...detail.members, ...followers.filter((f) => !detail.members.some((m) => m.id === f.id))].map((p) => {
            const member = detail.members.find((m) => m.id === p.id);
            return <label key={p.id} className="flex items-center gap-3"><span className="flex-1">@{p.username}</span>
              <select aria-label={`Access for ${p.username}`} disabled={busy} value={member ? (member.canEdit ? "edit" : "view") : "none"} onChange={(e) => act(e.target.value === "none" ? { action: "unshare", userId: p.id } : { action: "share", userId: p.id, canEdit: e.target.value === "edit" })} className="vy-input">
                <option value="none">No access</option><option value="view">Can view</option><option value="edit">Can edit</option>
              </select></label>;
          })}
          <div className="flex gap-4">
            <button type="button" onClick={() => { const title = window.prompt("Rename list", detail.title)?.trim(); if (title) void act({ action: "rename", title }); }}>Rename</button>
            <button type="button" onClick={async () => { if (window.confirm("Delete this list for everyone?") && (await send(`/api/lists/${openId}`, { action: "delete" }).catch(() => false))) back(); }}>Delete list</button>
          </div>
        </section> : <button type="button" onClick={async () => { if (window.confirm("Leave this list?")) { await act({ action: "unshare", userId: user.id }); back(); } }}>Leave list</button>}
      </>}
    </main>
  );
}
