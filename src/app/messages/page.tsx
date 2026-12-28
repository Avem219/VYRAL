"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth-context";
import { getSocket } from "@/lib/socket-client";
import { GroupPanel } from "@/components/group-panel";
import styles from "./messages.module.css";

type ConversationItem = {
  id: string;
  isGroup: boolean;
  title?: string | null;
  isRequest: boolean;
  unread: boolean;
  lastMessage: { body: string | null; createdAt: string; senderId: string; kind?: string } | null;
  otherUser: { id: string; username: string; displayName?: string } | null;
};

export default function MessagesPage() {
  const { user, loading } = useAuth();
  const [items, setItems] = useState<ConversationItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "unread" | "groups">("all");

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/conversations");
        if (res.ok && !cancelled) setItems((await res.json()).items);
      } catch { if (!cancelled) setItems([]); }
    }
    load();
    const socket = getSocket();
    const onNotification = (payload: { kind: string }) => { if (payload.kind === "message") load(); };
    socket.on("notification:new", onNotification);
    return () => { cancelled = true; socket.off("notification:new", onNotification); };
  }, [user]);

  const filtered = useMemo(() => (items ?? []).filter((c) => {
    const name = c.title ?? c.otherUser?.displayName ?? c.otherUser?.username ?? (c.isGroup ? "Group" : "Conversation");
    const matchesQuery = name.toLowerCase().includes(query.toLowerCase());
    const matchesFilter = filter === "all" || (filter === "unread" ? c.unread : c.isGroup);
    return matchesQuery && matchesFilter;
  }), [items, query, filter]);

  if (loading) return <div className={styles.loading}>Loading messages…</div>;
  if (!user) return <div className={styles.loading}>Sign in to see your messages.</div>;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div><h1>Messages</h1></div>
        <Link href="/lists">Lists</Link>
        <GroupPanel />
        <button className={styles.compose} type="button" title="Start a conversation" onClick={() => window.location.assign("/explore")}>＋ <span>New chat</span></button>
      </header>
      <label className={styles.search}><span>⌕</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search conversations" /></label>
      <div className={styles.tabs}><button type="button" onClick={() => setFilter("all")} className={filter === "all" ? styles.activeTab : ""}>All</button><button type="button" onClick={() => setFilter("unread")} className={filter === "unread" ? styles.activeTab : ""}>Unread</button><button type="button" onClick={() => setFilter("groups")} className={filter === "groups" ? styles.activeTab : ""}>Groups</button></div>
      {items === null ? <div className={styles.empty}>Loading conversations…</div> :
        filtered.length === 0 ? <div className={styles.empty}><div className={styles.emptyIcon}>✉</div><h2>{query ? "No matches found" : "Your conversations start here"}</h2><p>{query ? "Try another name or username." : "Visit a profile to start a private conversation."}</p></div> :
        <ul className={styles.list}>{filtered.map((c) => {
          const name = c.title ?? c.otherUser?.displayName ?? c.otherUser?.username ?? (c.isGroup ? "Group" : "Conversation");
          const preview = c.lastMessage?.body ?? (c.lastMessage?.kind ? `Sent ${c.lastMessage.kind}` : "Start the conversation");
          return <li key={c.id}><Link href={`/messages/${c.id}`} className={styles.item}>
            <div className={styles.avatar}>{name.slice(0,1).toUpperCase()}<i /></div>
            <div className={styles.itemMain}><div className={styles.itemTop}><strong>{name}{c.isGroup ? " · Group" : ""}</strong><time>{c.lastMessage?.createdAt ? new Date(c.lastMessage.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : ""}</time></div><div className={styles.preview}>{c.isRequest ? "Message request · " : ""}{preview}</div></div>
            {c.unread && <span className={styles.unread} aria-label="Unread messages" />}
          </Link></li>;
        })}</ul>}
    </main>
  );
}
