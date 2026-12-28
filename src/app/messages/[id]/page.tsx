"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@/components/auth-context";
import { getSocket } from "@/lib/socket-client";
import { VoicePlayer, VoiceRecorder } from "@/components/voice-note";
import { GroupPanel } from "@/components/group-panel";
import styles from "./chat.module.css";

type Message = {
  id: string; conversationId: string; senderId: string; kind: string;
  body: string | null; createdAt: string; updatedAt?: string; mediaId?: string | null; mediaUrl?: string | null;
  replyToId?: string | null; reactions?: { userId: string; emoji: string }[];
};
type Peer = { displayName?: string; username: string } | null;

export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState("");
  const [peerTyping, setPeerTyping] = useState(false);
  const [peer, setPeer] = useState<Peer>(null);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [peerReadAt, setPeerReadAt] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<{ title: string | null; members: { id: string; username: string }[] } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentUserId = user?.id;

  useEffect(() => {
    if (!currentUserId) return;
    const authenticatedUserId = currentUserId;
    let cancelled = false;
    fetch(`/api/conversations/${id}/messages`).then((r) => r.json()).then((d) => { if (!cancelled) { setMessages(d.items ?? []); setPeerReadAt(d.peerReadAt ?? null); } }).catch(() => { if (!cancelled) setMessages([]); });
    fetch("/api/conversations").then((r) => r.json()).then((d) => {
      const c = (d.items ?? []).find((item: { id: string }) => item.id === id);
      if (!cancelled && c?.otherUser) setPeer(c.otherUser);
    }).catch(() => {});
    fetch(`/api/conversations/${id}/members`).then((r) => r.ok ? r.json() : null).then((d) => { if (!cancelled) setGroup(d?.isGroup ? d : null); }).catch(() => {});
    const socket = getSocket();
    socket.emit("conversation:join", id);
    fetch(`/api/conversations/${id}/read`, { method: "POST" });
    function onMessage(msg: Message) {
      if (msg.conversationId !== id) return;
      setMessages((prev) => prev?.some((m) => m.id === msg.id) ? prev : [...(prev ?? []), msg]);
      if (msg.senderId !== authenticatedUserId) fetch(`/api/conversations/${id}/read`, { method: "POST" });
    }
    function onMessageUpdate(updated: Message) {
      if (updated.conversationId === id) setMessages((prev) => prev?.map((m) => m.id === updated.id ? { ...m, ...updated } : m) ?? null);
    }
    function onTyping(t: { conversationId: string; userId: string; typing: boolean }) {
      if (t.conversationId === id && t.userId !== authenticatedUserId) setPeerTyping(t.typing);
    }
    function onRead(r: { conversationId: string; userId: string; readAt: string }) {
      if (r.conversationId === id && r.userId !== authenticatedUserId) setPeerReadAt(r.readAt);
    }
    function onReaction(r: { messageId: string; userId: string; emoji: string; added: boolean }) {
      setMessages((prev) => prev?.map((m) => m.id !== r.messageId ? m : { ...m, reactions: [...(m.reactions ?? []).filter((x) => x.userId !== r.userId || x.emoji !== r.emoji), ...(r.added ? [{ userId: r.userId, emoji: r.emoji }] : [])] }) ?? null);
    }
    socket.on("read:update", onRead);
    socket.on("message:reaction", onReaction);
    socket.on("message:new", onMessage);
    socket.on("message:update", onMessageUpdate);
    socket.on("typing:update", onTyping);
    return () => { cancelled = true; socket.emit("conversation:leave", id); socket.off("message:new", onMessage); socket.off("read:update", onRead); socket.off("message:reaction", onReaction); socket.off("message:update", onMessageUpdate); socket.off("typing:update", onTyping); };
  }, [id, currentUserId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, peerTyping]);

  function handleDraftChange(value: string) {
    setDraft(value);
    const socket = getSocket();
    socket.emit("typing:start", id);
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => socket.emit("typing:stop", id), 1500);
  }

  async function editMessage(message: Message) {
    setEditingId(message.id); setEditDraft(message.body ?? "");
  }
  async function saveEdit(messageId: string) {
    const body = editDraft.trim(); if (!body) return;
    const res = await fetch(`/api/messages/${messageId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
    const data = await res.json();
    if (!res.ok) { setError(data.error ?? "Message could not be edited."); return; }
    setMessages((prev) => prev?.map((m) => m.id === messageId ? { ...m, body, updatedAt: new Date().toISOString() } : m) ?? null);
    setEditingId(null); setEditDraft("");
  }
  async function deleteMessage(messageId: string) {
    if (!window.confirm("Delete this message for everyone in the conversation?")) return;
    const res = await fetch(`/api/messages/${messageId}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) { setError(data.error ?? "Message could not be deleted."); return; }
    setMessages((prev) => prev?.map((m) => m.id === messageId ? { ...m, kind: "deleted", body: null, mediaId: null, mediaUrl: null } : m) ?? null);
  }

  async function react(message: Message, emoji: string) {
    const has = message.reactions?.some((r) => r.userId === user?.id && r.emoji === emoji);
    const res = await fetch(`/api/messages/${message.id}/reactions`, { method: has ? "DELETE" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ emoji }) });
    if (!res.ok) return setError("Couldn't react to that message.");
    setMessages((prev) => prev?.map((m) => m.id !== message.id ? m : { ...m, reactions: [...(m.reactions ?? []).filter((r) => r.userId !== user!.id || r.emoji !== emoji), ...(has ? [] : [{ userId: user!.id, emoji }])] }) ?? null);
  }
  const preview = (m?: Message) => !m ? "Earlier message" : m.kind === "deleted" ? "Deleted message" : m.body || "Attachment";

  async function sendText() {
    if (!draft.trim() || sending) return;
    setSending(true); setError("");
    try {
      const res = await fetch(`/api/conversations/${id}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "text", body: draft.trim(), replyToId: replyTo?.id }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Message could not be sent.");
      setMessages((prev) => prev?.some((m) => m.id === data.message.id) ? prev : [...(prev ?? []), data.message]);
      setDraft(""); setReplyTo(null); getSocket().emit("typing:stop", id);
    } catch (e) { setError(e instanceof Error ? e.message : "Message could not be sent."); }
    finally { setSending(false); }
  }

  async function uploadAndSend(file: File, kind: "image" | "video" | "audio" | "file") {
    setUploading(true); setError("");
    try {
      const form = new FormData(); form.append("file", file); form.append("private", "true");
      const upload = await fetch("/api/media", { method: "POST", body: form });
      const uploaded = await upload.json();
      if (!upload.ok) throw new Error(uploaded.error ?? "Upload failed.");
      const res = await fetch(`/api/conversations/${id}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, mediaId: uploaded.media.id, body: kind === "audio" ? "Voice note" : kind === "video" ? "Video message" : file.name }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Attachment could not be sent.");
      setMessages((prev) => prev?.some((m) => m.id === data.message.id) ? prev : [...(prev ?? []), { ...data.message, mediaUrl: uploaded.media.url }]);
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : "Attachment could not be sent."); return false; }
    finally { setUploading(false); }
  }

  async function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    const kind = file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : file.type.startsWith("audio/") ? "audio" : file.type === "application/pdf" ? "file" : null;
    if (!kind) setError("Choose an image, video or audio file.");
    else await uploadAndSend(file, kind);
    e.target.value = "";
  }

  if (!user) return null;
  const peerName = group ? group.title ?? "Group" : peer?.displayName ?? peer?.username ?? "Conversation";

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <Link href="/messages" className={styles.back} aria-label="Back to messages">‹</Link>
        <div className={styles.peerAvatar}>{peerName.slice(0,1).toUpperCase()}</div>
        <div className={styles.peerInfo}><strong>{peerName}</strong><span>{peerTyping ? "typing…" : "VYRAL conversation"}</span></div>
        <div className={styles.headerActions}>
          {group && <GroupPanel conversationId={id} />}
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search loaded messages" style={{ width: 90, background: "transparent", fontSize: 12 }} />
          {peer && <Link href={`/profile/${peer.username}`} aria-label="Profile, report or block" style={{ fontSize: 12 }}>Profile</Link>}
          <button type="button" title="Voice calling is not enabled yet" aria-label="Voice call" className={styles.callButton} disabled>☎</button>
          <button type="button" title="Video calling is not enabled yet" aria-label="Video call" className={styles.callButton} disabled>▣</button>
        </div>
      </header>

      <section className={styles.thread} aria-label="Conversation messages">
        <div className={styles.securityNote}>Messages are visible only to members of this conversation.</div>
        {messages === null ? <p className={styles.status}>Loading conversation…</p> : messages.length === 0 ? <div className={styles.start}><div>✦</div><strong>Say hello to {peerName}</strong><span>Your conversation starts here.</span></div> : messages.filter((m) => !query.trim() || (m.body ?? "").toLowerCase().includes(query.trim().toLowerCase())).map((m) => {
          const mine = m.senderId === user.id;
          return <div key={m.id} className={`${styles.messageRow} ${mine ? styles.mine : ""}`}><article className={`${styles.bubble} ${mine ? styles.ownBubble : ""}`}>
            {group && !mine && <small style={{ display: "block", fontWeight: 600 }}>@{group.members.find((x) => x.id === m.senderId)?.username ?? "former member"}</small>}
            {m.replyToId && m.kind !== "deleted" && <small style={{ display: "block", opacity: 0.7, borderLeft: "2px solid currentColor", paddingLeft: 6 }}>{preview(messages.find((x) => x.id === m.replyToId))}</small>}
            {m.kind === "deleted" && <p className={styles.deletedMessage}>This message was deleted</p>}
            {editingId === m.id ? <div className={styles.editBox}><textarea value={editDraft} onChange={(e) => setEditDraft(e.target.value)} maxLength={3000}/><div><button type="button" onClick={() => setEditingId(null)}>Cancel</button><button type="button" onClick={() => saveEdit(m.id)}>Save</button></div></div> : null}
            {m.kind === "image" && (m.mediaUrl || (m.mediaId ? `/api/media/${m.mediaId}` : "")) && <img className={styles.imageMessage} src={m.mediaUrl || `/api/media/${m.mediaId}`} alt={m.body ?? "Image attachment"} />}
            {m.kind === "video" && (m.mediaUrl || (m.mediaId ? `/api/media/${m.mediaId}` : "")) && <video className={styles.videoMessage} src={m.mediaUrl || `/api/media/${m.mediaId}`} controls playsInline preload="metadata" />}
            {m.kind === "audio" && (m.mediaUrl || (m.mediaId ? `/api/media/${m.mediaId}` : "")) && <VoicePlayer src={m.mediaUrl || `/api/media/${m.mediaId}`} />}
            {m.kind === "file" && (m.mediaUrl || (m.mediaId ? `/api/media/${m.mediaId}` : "")) && <a className={styles.fileMessage} href={m.mediaUrl || `/api/media/${m.mediaId}`} target="_blank" rel="noreferrer">▤ {m.body ?? "PDF document"}</a>}
            {m.kind === "text" && editingId !== m.id && <p>{m.body}</p>}
            {m.kind === "text" && m.updatedAt && m.updatedAt !== m.createdAt && editingId !== m.id && <small className={styles.editedLabel}>edited</small>}
            {!["text","image","video","audio","file","deleted"].includes(m.kind) && <p>{m.body ?? "Shared content"}</p>}
            <time>{new Date(m.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</time>
            {mine && m.kind !== "deleted" && <small style={{ marginLeft: 6 }}>{peerReadAt && new Date(peerReadAt) >= new Date(m.createdAt.includes("T") ? m.createdAt : m.createdAt.replace(" ", "T") + "Z") ? "Read" : "Sent"}</small>}
            {!!m.reactions?.length && <div style={{ fontSize: 12 }}>{[...new Set(m.reactions.map((r) => r.emoji))].map((emoji) => <button key={emoji} type="button" onClick={() => react(m, emoji)} style={{ marginRight: 6 }}>{emoji} {m.reactions!.filter((r) => r.emoji === emoji).length}</button>)}</div>}
            {m.kind !== "deleted" && <details style={{ fontSize: 12 }}><summary aria-label="Message options">⋯</summary>{["❤️", "👍", "😂", "😮"].map((emoji) => <button key={emoji} type="button" onClick={() => react(m, emoji)} style={{ marginRight: 8 }}>{emoji}</button>)}<button type="button" onClick={() => setReplyTo(m)} style={{ marginRight: 8 }}>Reply</button>{m.kind === "text" && <button type="button" onClick={() => navigator.clipboard.writeText(m.body ?? "").catch(() => setError("Couldn't copy."))}>Copy</button>}</details>}
            {mine && m.kind === "text" && editingId !== m.id && <div className={styles.messageActions}><button type="button" onClick={() => editMessage(m)}>Edit</button><button type="button" onClick={() => deleteMessage(m.id)}>Delete</button></div>}
          </article></div>;
        })}
        {peerTyping && <div className={styles.typing}>● ● ●</div>}
        <div ref={bottomRef} />
      </section>

      <footer className={styles.composerWrap}>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {uploading && <p className={styles.uploading}>Uploading attachment…</p>}
        {replyTo && <p className={styles.uploading}>Replying to: {preview(replyTo).slice(0, 80)} <button type="button" onClick={() => setReplyTo(null)}>Cancel</button></p>}
        <div className={styles.composer}>
          <input ref={fileRef} type="file" accept="image/*,video/*,audio/*,application/pdf" className={styles.hiddenFile} onChange={onFileChange} />
          <button type="button" className={styles.toolButton} onClick={() => fileRef.current?.click()} aria-label="Attach photo, video or audio" title="Attach">＋</button>
          <input value={draft} onChange={(e) => handleDraftChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendText(); } }} placeholder="Message…" className={styles.messageInput} aria-label="Write a message" />
          <VoiceRecorder disabled={uploading} onError={setError} onSend={(file) => uploadAndSend(file, "audio")} />
          <button type="button" onClick={sendText} disabled={!draft.trim() || sending} className={styles.sendButton} aria-label="Send message">➤</button>
        </div>
        <p className={styles.composerHint}>＋ Attachments · 🎙 Voice notes · Enter to send</p>
      </footer>
    </main>
  );
}
