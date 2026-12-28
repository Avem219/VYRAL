"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-context";

type Person = { id: string; username: string; isAdmin?: boolean };
type Group = { title: string | null; me: string; members: Person[] };

/** Without conversationId it creates a group; with one it manages that group. */
export function GroupPanel({ conversationId }: { conversationId?: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<Group | null>(null);
  const [followers, setFollowers] = useState<Person[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const members = `/api/conversations/${conversationId}/members`;

  async function load() {
    try {
      const [f, g] = await Promise.all([
        fetch(`/api/users/${encodeURIComponent(user!.username)}/connections?type=followers`),
        conversationId ? fetch(members) : null,
      ]);
      if (!f.ok || (g && !g.ok)) throw new Error();
      setFollowers((await f.json()).items);
      if (g) { const data = await g.json(); setGroup(data); setTitle(data.title ?? ""); }
    } catch { setError("Couldn't load. Close and try again."); }
  }

  async function send(url: string, method: string, body: object) {
    setBusy(true); setError("");
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    const data = await res?.json().catch(() => null);
    if (!res?.ok) { setError(data?.error ?? "That didn't work."); return null; }
    return data;
  }
  const change = async (url: string, method: string, body: object) => { if (await send(url, method, body)) await load(); };

  if (!open) return <button type="button" onClick={() => { setOpen(true); setError(""); void load(); }} style={{ fontSize: 12 }}>{conversationId ? "Group info" : "New group"}</button>;

  const admin = group?.members.some((m) => m.id === group.me && m.isAdmin);
  const addable = (followers ?? []).filter((f) => !group?.members.some((m) => m.id === f.id));

  return (
    <div role="dialog" aria-modal="true" aria-label="Group" className="fixed inset-0 z-50 overflow-y-auto bg-black p-4 text-sm text-white">
      <div className="mx-auto max-w-md space-y-3">
        <div className="flex justify-between"><h2 className="font-semibold">{conversationId ? "Group info" : "New group"}</h2><button type="button" onClick={() => setOpen(false)}>Close</button></div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Group name" aria-label="Group name" disabled={!!conversationId && !admin} className="w-full border border-white/10 bg-transparent p-2" />
        {admin && <button type="button" disabled={busy || !title.trim()} onClick={() => change(members, "PATCH", { title })}>Save name</button>}
        {error && <p role="alert">{error}</p>}

        {group?.members.map((m) => (
          <div key={m.id} className="flex items-center gap-3">
            <span className="flex-1">@{m.username}{m.isAdmin ? " · admin" : ""}</span>
            {admin && m.id !== group.me && <><button type="button" disabled={busy} onClick={() => change(members, "PATCH", { memberId: m.id, isAdmin: !m.isAdmin })}>{m.isAdmin ? "Remove admin" : "Make admin"}</button>
              <button type="button" disabled={busy} onClick={() => change(members, "DELETE", { memberId: m.id })}>Remove</button></>}
          </div>
        ))}

        {(!conversationId || admin) && <>
          <h3 className="pt-2 text-steel">Add your followers</h3>
          {followers === null ? <p>Loading…</p> : addable.length === 0 ? <p className="text-steel">No followers to add.</p> : addable.map((f) => conversationId
            ? <div key={f.id} className="flex"><span className="flex-1">@{f.username}</span><button type="button" disabled={busy} onClick={() => change(members, "POST", { memberId: f.id })}>Add</button></div>
            : <label key={f.id} className="flex gap-3"><input type="checkbox" checked={picked.includes(f.id)} onChange={(e) => setPicked((p) => e.target.checked ? [...p, f.id] : p.filter((x) => x !== f.id))} />@{f.username}</label>)}
        </>}

        {conversationId
          ? group && <button type="button" disabled={busy} onClick={async () => { if (window.confirm("Leave this group?") && (await send(members, "DELETE", { memberId: group.me }))) router.push("/messages"); }}>Leave group</button>
          : <button type="button" className="vy-btn-primary" disabled={busy || !title.trim() || !picked.length} onClick={async () => { const data = await send("/api/conversations/group", "POST", { title, memberIds: picked }); if (data) router.push(`/messages/${data.conversation.id}`); }}>Create group</button>}
      </div>
    </div>
  );
}
