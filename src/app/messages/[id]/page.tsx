"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@/components/auth-context";
import { getSocket } from "@/lib/socket-client";
import styles from "./chat.module.css";

type Message = {
  id: string; conversationId: string; senderId: string; kind: string;
  body: string | null; createdAt: string; updatedAt?: string; mediaId?: string | null; mediaUrl?: string | null;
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
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentUserId = user?.id;

  useEffect(() => {
    if (!currentUserId) return;
    const authenticatedUserId = currentUserId;
    let cancelled = false;
    fetch(`/api/conversations/${id}/messages`).then((r) => r.json()).then((d) => { if (!cancelled) setMessages(d.items ?? []); }).catch(() => { if (!cancelled) setMessages([]); });
    fetch("/api/conversations").then((r) => r.json()).then((d) => {
      const c = (d.items ?? []).find((item: { id: string }) => item.id === id);
      if (!cancelled && c?.otherUser) setPeer(c.otherUser);
    }).catch(() => {});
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
    socket.on("message:new", onMessage);
    socket.on("message:update", onMessageUpdate);
    socket.on("typing:update", onTyping);
    return () => { cancelled = true; socket.emit("conversation:leave", id); socket.off("message:new", onMessage); socket.off("message:update", onMessageUpdate); socket.off("typing:update", onTyping); };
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

  async function sendText() {
    if (!draft.trim() || sending) return;
    setSending(true); setError("");
    try {
      const res = await fetch(`/api/conversations/${id}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "text", body: draft.trim() }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Message could not be sent.");
      setMessages((prev) => prev?.some((m) => m.id === data.message.id) ? prev : [...(prev ?? []), data.message]);
      setDraft(""); getSocket().emit("typing:stop", id);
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
    } catch (e) { setError(e instanceof Error ? e.message : "Attachment could not be sent."); }
    finally { setUploading(false); }
  }

  async function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    const kind = file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : file.type.startsWith("audio/") ? "audio" : file.type === "application/pdf" ? "file" : null;
    if (!kind) setError("Choose an image, video or audio file.");
    else await uploadAndSend(file, kind);
    e.target.value = "";
  }

  async function toggleRecording() {
    if (recording && recorderRef.current) { recorderRef.current.stop(); setRecording(false); return; }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { setError("Voice recording is not supported by this browser."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream); recorderRef.current = recorder; chunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const ext = blob.type.includes("mp4") ? "m4a" : "webm";
        await uploadAndSend(new File([blob], `voice-note.${ext}`, { type: blob.type }), "audio");
      };
      recorder.start(); setRecording(true); setError("");
    } catch { setError("Microphone permission is required to record a voice note."); }
  }

  if (!user) return null;
  const peerName = peer?.displayName ?? peer?.username ?? "Conversation";

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <Link href="/messages" className={styles.back} aria-label="Back to messages">‹</Link>
        <div className={styles.peerAvatar}>{peerName.slice(0,1).toUpperCase()}</div>
        <div className={styles.peerInfo}><strong>{peerName}</strong><span>{peerTyping ? "typing…" : "VYRAL conversation"}</span></div>
        <div className={styles.headerActions}>
          <button type="button" title="Voice calling is not enabled yet" aria-label="Voice call" className={styles.callButton} disabled>☎</button>
          <button type="button" title="Video calling is not enabled yet" aria-label="Video call" className={styles.callButton} disabled>▣</button>
        </div>
      </header>

      <section className={styles.thread} aria-label="Conversation messages">
        <div className={styles.securityNote}>Messages are visible only to members of this conversation.</div>
        {messages === null ? <p className={styles.status}>Loading conversation…</p> : messages.length === 0 ? <div className={styles.start}><div>✦</div><strong>Say hello to {peerName}</strong><span>Your conversation starts here.</span></div> : messages.map((m) => {
          const mine = m.senderId === user.id;
          return <div key={m.id} className={`${styles.messageRow} ${mine ? styles.mine : ""}`}><article className={`${styles.bubble} ${mine ? styles.ownBubble : ""}`}>
            {m.kind === "deleted" && <p className={styles.deletedMessage}>This message was deleted</p>}
            {editingId === m.id ? <div className={styles.editBox}><textarea value={editDraft} onChange={(e) => setEditDraft(e.target.value)} maxLength={3000}/><div><button type="button" onClick={() => setEditingId(null)}>Cancel</button><button type="button" onClick={() => saveEdit(m.id)}>Save</button></div></div> : null}
            {m.kind === "image" && (m.mediaUrl || (m.mediaId ? `/api/media/${m.mediaId}` : "")) && <img className={styles.imageMessage} src={m.mediaUrl || `/api/media/${m.mediaId}`} alt={m.body ?? "Image attachment"} />}
            {m.kind === "video" && (m.mediaUrl || (m.mediaId ? `/api/media/${m.mediaId}` : "")) && <video className={styles.videoMessage} src={m.mediaUrl || `/api/media/${m.mediaId}`} controls playsInline preload="metadata" />}
            {m.kind === "audio" && (m.mediaUrl || (m.mediaId ? `/api/media/${m.mediaId}` : "")) && <audio className={styles.audioMessage} src={m.mediaUrl || `/api/media/${m.mediaId}`} controls preload="metadata" />}
            {m.kind === "file" && (m.mediaUrl || (m.mediaId ? `/api/media/${m.mediaId}` : "")) && <a className={styles.fileMessage} href={m.mediaUrl || `/api/media/${m.mediaId}`} target="_blank" rel="noreferrer">▤ {m.body ?? "PDF document"}</a>}
            {m.kind === "text" && editingId !== m.id && <p>{m.body}</p>}
            {m.kind === "text" && m.updatedAt && m.updatedAt !== m.createdAt && editingId !== m.id && <small className={styles.editedLabel}>edited</small>}
            {!["text","image","video","audio","file","deleted"].includes(m.kind) && <p>{m.body ?? "Shared content"}</p>}
            <time>{new Date(m.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</time>
            {mine && m.kind === "text" && editingId !== m.id && <div className={styles.messageActions}><button type="button" onClick={() => editMessage(m)}>Edit</button><button type="button" onClick={() => deleteMessage(m.id)}>Delete</button></div>}
          </article></div>;
        })}
        {peerTyping && <div className={styles.typing}>● ● ●</div>}
        <div ref={bottomRef} />
      </section>

      <footer className={styles.composerWrap}>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {uploading && <p className={styles.uploading}>Uploading attachment…</p>}
        <div className={styles.composer}>
          <input ref={fileRef} type="file" accept="image/*,video/*,audio/*,application/pdf" className={styles.hiddenFile} onChange={onFileChange} />
          <button type="button" className={styles.toolButton} onClick={() => fileRef.current?.click()} aria-label="Attach photo, video or audio" title="Attach">＋</button>
          <input value={draft} onChange={(e) => handleDraftChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendText(); } }} placeholder="Message…" className={styles.messageInput} aria-label="Write a message" />
          <button type="button" className={`${styles.toolButton} ${recording ? styles.recording : ""}`} onClick={toggleRecording} aria-label={recording ? "Stop voice note" : "Record voice note"} title={recording ? "Stop recording" : "Voice note"}>{recording ? "■" : "🎙"}</button>
          <button type="button" onClick={sendText} disabled={!draft.trim() || sending} className={styles.sendButton} aria-label="Send message">➤</button>
        </div>
        <p className={styles.composerHint}>{recording ? "Recording voice note · tap stop when finished" : "＋ Attachments · 🎙 Voice notes · Enter to send"}</p>
      </footer>
    </main>
  );
}
