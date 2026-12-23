"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@/components/auth-context";
import { getSocket } from "@/lib/socket-client";
import styles from "./chat.module.css";

type Message = {
  id: string;
  conversationId: string;
  senderId: string;
  kind: string;
  body: string | null;
  createdAt: string;
  mediaId?: string | null;
  mediaUrl?: string | null;
};

type Peer = {
  displayName?: string | null;
  username: string;
} | null;

type ConversationListItem = {
  id: string;
  otherUser: {
    id: string;
    username: string;
    displayName?: string | null;
  } | null;
};

type ConversationListResponse = {
  items?: ConversationListItem[];
};

export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const authenticatedUserId = user?.id;

  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState("");
  const [peerTyping, setPeerTyping] = useState(false);
  const [peer, setPeer] = useState<Peer>(null);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!authenticatedUserId) return;

    let cancelled = false;

    fetch(`/api/conversations/${id}/messages`)
      .then((response) => response.json())
      .then((data: { items?: Message[] }) => {
        if (!cancelled) setMessages(data.items ?? []);
      })
      .catch(() => {
        if (!cancelled) setMessages([]);
      });

    fetch("/api/conversations")
      .then((response) => response.json())
      .then((data: ConversationListResponse) => {
        const conversation = (data.items ?? []).find((item) => item.id === id);
        if (!cancelled && conversation?.otherUser) {
          setPeer(conversation.otherUser);
        }
      })
      .catch(() => {});

    const socket = getSocket();
    socket.emit("conversation:join", id);
    fetch(`/api/conversations/${id}/read`, { method: "POST" });

    function onMessage(message: Message) {
      if (message.conversationId !== id) return;

      setMessages((previous) =>
        previous?.some((item) => item.id === message.id)
          ? previous
          : [...(previous ?? []), message]
      );

      if (message.senderId !== authenticatedUserId) {
        fetch(`/api/conversations/${id}/read`, { method: "POST" });
      }
    }

    function onTyping(typing: {
      conversationId: string;
      userId: string;
      typing: boolean;
    }) {
      if (
        typing.conversationId === id &&
        typing.userId !== authenticatedUserId
      ) {
        setPeerTyping(typing.typing);
      }
    }

    socket.on("message:new", onMessage);
    socket.on("typing:update", onTyping);

    return () => {
      cancelled = true;
      socket.emit("conversation:leave", id);
      socket.off("message:new", onMessage);
      socket.off("typing:update", onTyping);
    };
  }, [id, authenticatedUserId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, peerTyping]);

  function handleDraftChange(value: string) {
    setDraft(value);

    const socket = getSocket();
    socket.emit("typing:start", id);

    if (typingTimeout.current) {
      clearTimeout(typingTimeout.current);
    }

    typingTimeout.current = setTimeout(() => {
      socket.emit("typing:stop", id);
    }, 1500);
  }

  async function sendText() {
    if (!draft.trim() || sending) return;

    setSending(true);
    setError("");

    try {
      const response = await fetch(`/api/conversations/${id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "text", body: draft.trim() }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Message could not be sent.");
      }

      setMessages((previous) =>
        previous?.some((message) => message.id === data.message.id)
          ? previous
          : [...(previous ?? []), data.message]
      );

      setDraft("");
      getSocket().emit("typing:stop", id);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Message could not be sent."
      );
    } finally {
      setSending(false);
    }
  }

  async function uploadAndSend(
    file: File,
    kind: "image" | "video" | "audio"
  ) {
    setUploading(true);
    setError("");

    try {
      const form = new FormData();
      form.append("file", file);
      form.append("private", "true");

      const uploadResponse = await fetch("/api/media", {
        method: "POST",
        body: form,
      });
      const uploaded = await uploadResponse.json();

      if (!uploadResponse.ok) {
        throw new Error(uploaded.error ?? "Upload failed.");
      }

      const response = await fetch(`/api/conversations/${id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          mediaId: uploaded.media.id,
          body:
            kind === "audio"
              ? "Voice note"
              : kind === "video"
                ? "Video message"
                : file.name,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Attachment could not be sent.");
      }

      setMessages((previous) =>
        previous?.some((message) => message.id === data.message.id)
          ? previous
          : [
              ...(previous ?? []),
              { ...data.message, mediaUrl: uploaded.media.url },
            ]
      );
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Attachment could not be sent."
      );
    } finally {
      setUploading(false);
    }
  }

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const kind = file.type.startsWith("image/")
      ? "image"
      : file.type.startsWith("video/")
        ? "video"
        : file.type.startsWith("audio/")
          ? "audio"
          : null;

    if (!kind) {
      setError("Choose an image, video or audio file.");
    } else {
      await uploadAndSend(file, kind);
    }

    event.target.value = "";
  }

  async function toggleRecording() {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("Voice recording is not supported by this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);

      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());

        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const extension = blob.type.includes("mp4") ? "m4a" : "webm";

        await uploadAndSend(
          new File([blob], `voice-note.${extension}`, { type: blob.type }),
          "audio"
        );
      };

      recorder.start();
      setRecording(true);
      setError("");
    } catch {
      setError("Microphone permission is required to record a voice note.");
    }
  }

  if (!user) return null;

  const peerName = peer?.displayName ?? peer?.username ?? "Conversation";

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <Link
          href="/messages"
          className={styles.back}
          aria-label="Back to messages"
        >
          ‹
        </Link>

        <div className={styles.peerAvatar}>
          {peerName.slice(0, 1).toUpperCase()}
        </div>

        <div className={styles.peerInfo}>
          <strong>{peerName}</strong>
          <span>{peerTyping ? "typing…" : "VYRAL conversation"}</span>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            title="Voice calling is not enabled yet"
            aria-label="Voice call"
            className={styles.callButton}
            disabled
          >
            ☎
          </button>
          <button
            type="button"
            title="Video calling is not enabled yet"
            aria-label="Video call"
            className={styles.callButton}
            disabled
          >
            ▣
          </button>
        </div>
      </header>

      <section className={styles.thread} aria-label="Conversation messages">
        <div className={styles.securityNote}>
          Messages are visible only to members of this conversation.
        </div>

        {messages === null ? (
          <p className={styles.status}>Loading conversation…</p>
        ) : messages.length === 0 ? (
          <div className={styles.start}>
            <div>✦</div>
            <strong>Say hello to {peerName}</strong>
            <span>Your conversation starts here.</span>
          </div>
        ) : (
          messages.map((message) => {
            const mine = message.senderId === user.id;

            return (
              <div
                key={message.id}
                className={`${styles.messageRow} ${mine ? styles.mine : ""}`}
              >
                <article
                  className={`${styles.bubble} ${
                    mine ? styles.ownBubble : ""
                  }`}
                >
                  {message.kind === "image" &&
                    (message.mediaUrl ||
                      (message.mediaId
                        ? `/api/media/${message.mediaId}`
                        : "")) && (
                      <img
                        className={styles.imageMessage}
                        src={
                          message.mediaUrl ||
                          `/api/media/${message.mediaId}`
                        }
                        alt={message.body ?? "Image attachment"}
                      />
                    )}

                  {message.kind === "video" &&
                    (message.mediaUrl ||
                      (message.mediaId
                        ? `/api/media/${message.mediaId}`
                        : "")) && (
                      <video
                        className={styles.videoMessage}
                        src={
                          message.mediaUrl ||
                          `/api/media/${message.mediaId}`
                        }
                        controls
                        playsInline
                        preload="metadata"
                      />
                    )}

                  {message.kind === "audio" &&
                    (message.mediaUrl ||
                      (message.mediaId
                        ? `/api/media/${message.mediaId}`
                        : "")) && (
                      <audio
                        className={styles.audioMessage}
                        src={
                          message.mediaUrl ||
                          `/api/media/${message.mediaId}`
                        }
                        controls
                        preload="metadata"
                      />
                    )}

                  {message.kind === "text" && <p>{message.body}</p>}

                  {!["text", "image", "video", "audio"].includes(
                    message.kind
                  ) && <p>{message.body ?? "Shared content"}</p>}

                  <time>
                    {new Date(message.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </article>
              </div>
            );
          })
        )}

        {peerTyping && <div className={styles.typing}>● ● ●</div>}
        <div ref={bottomRef} />
      </section>

      <footer className={styles.composerWrap}>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        {uploading && (
          <p className={styles.uploading}>Uploading attachment…</p>
        )}

        <div className={styles.composer}>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*,audio/*"
            className={styles.hiddenFile}
            onChange={onFileChange}
          />

          <button
            type="button"
            className={styles.toolButton}
            onClick={() => fileRef.current?.click()}
            aria-label="Attach photo, video or audio"
            title="Attach"
          >
            ＋
          </button>

          <input
            value={draft}
            onChange={(event) => handleDraftChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendText();
              }
            }}
            placeholder="Message…"
            className={styles.messageInput}
            aria-label="Write a message"
          />

          <button
            type="button"
            className={`${styles.toolButton} ${
              recording ? styles.recording : ""
            }`}
            onClick={toggleRecording}
            aria-label={recording ? "Stop voice note" : "Record voice note"}
            title={recording ? "Stop recording" : "Voice note"}
          >
            {recording ? "■" : "🎙"}
          </button>

          <button
            type="button"
            onClick={sendText}
            disabled={!draft.trim() || sending}
            className={styles.sendButton}
            aria-label="Send message"
          >
            ➤
          </button>
        </div>

        <p className={styles.composerHint}>
          {recording
            ? "Recording voice note · tap stop when finished"
            : "＋ Attachments · 🎙 Voice notes · Enter to send"}
        </p>
      </footer>
    </main>
  );
}
