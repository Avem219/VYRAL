"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

export type ListType = "followers" | "following" | "blocked" | "requests";
type Person = { id: string; username: string; displayName: string | null; avatarUrl: string | null; following: boolean; me: boolean };

export function PeopleList({ username, type, isSelf, onClose }: { username: string; type: ListType; isSelf: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<ListType>(type);
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState("");
  const base = `/api/users/${encodeURIComponent(username)}/connections`;

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch(tab === "requests" ? "/api/social/requests" : `${base}?type=${tab}&q=${encodeURIComponent(q)}`, { cache: "no-store", signal });
      if (!res.ok) throw new Error();
      setPeople((await res.json()).items); setError("");
    } catch (e) { if ((e as Error).name !== "AbortError") setError("Couldn't load this list."); }
  }, [base, tab, q]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function act(url: string, init: RequestInit) {
    const res = await fetch(url, init);
    if (res.ok) await load(); else setError("That didn't work.");
  }
  const json = (body: object) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  return (
    <div role="dialog" aria-modal="true" aria-label="People" className="fixed inset-0 z-50 overflow-y-auto bg-black text-white p-4">
      <div className="mx-auto max-w-md">
        <div className="flex gap-5 text-sm capitalize">
          {(tab === "blocked" || tab === "requests" ? [tab] : (["followers", "following"] as const)).map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => { setPeople(null); setTab(t); }} className={tab === t ? "border-b-2 border-red-600" : "text-steel"}>{t}</button>)}
          <button type="button" onClick={onClose} className="ml-auto">Close</button>
        </div>
        {tab !== "requests" && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search people" className="mt-4 w-full border border-white/10 bg-transparent p-2 text-sm" />}
        {error && <p role="alert" className="mt-4 text-sm">{error}</p>}
        {!people ? !error && <p className="mt-6 text-sm text-steel">Loading…</p> : people.length === 0 ? <p className="mt-6 text-sm text-steel">No one here.</p> : people.map((p) => (
          <div key={p.id} className="mt-4 flex items-center gap-3">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-red-700">{p.avatarUrl && <img src={p.avatarUrl} alt="" className="h-full w-full object-cover" />}</div>
            <Link href={`/profile/${p.username}`} onClick={onClose} className="min-w-0 flex-1 truncate text-sm">{p.displayName || p.username}<span className="block text-xs text-steel">@{p.username}</span></Link>
            {tab === "requests" ? [true, false].map((accept) => <button key={String(accept)} type="button" className="text-xs" onClick={() => act("/api/social/requests", json({ requesterId: p.id, accept }))}>{accept ? "Accept" : "Decline"}</button>) : tab === "blocked" ? <button type="button" className="text-xs" onClick={() => act("/api/social/block", json({ targetUserId: p.id, blocked: false }))}>Unblock</button> : !p.me && <button type="button" className="text-xs" onClick={() => act("/api/social/follow", json({ targetUserId: p.id }))}>{p.following ? "Unfollow" : "Follow"}</button>}
            {isSelf && tab === "followers" && <button type="button" className="text-xs text-steel" onClick={() => act(`${base}?follower=${p.id}`, { method: "DELETE" })}>Remove</button>}
          </div>
        ))}
      </div>
    </div>
  );
}
