"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./voice-note.module.css";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const MAX_SECONDS = 300;

export function VoiceRecorder({ onSend, onError, disabled }: { onSend: (file: File) => Promise<boolean>; onError: (message: string) => void; disabled?: boolean }) {
  const [state, setState] = useState<"idle" | "starting" | "recording" | "preview" | "sending">("idle");
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<{ file: File; url: string } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const discard = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      discard.current = true;
      if (recorder.current?.state === "recording") recorder.current.stop();
    };
  }, []);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);
  useEffect(() => {
    if (state !== "recording") return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [state]);
  useEffect(() => {
    if (seconds >= MAX_SECONDS && recorder.current?.state === "recording") recorder.current.stop();
  }, [seconds]);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return onError("Voice recording is not supported by this browser.");
    setState("starting"); onError("");
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tracks = stream.getTracks();
      if (!alive.current) return tracks.forEach((t) => t.stop());
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      discard.current = false;
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        tracks.forEach((t) => t.stop());
        if (discard.current) return setState("idle");
        const type = (rec.mimeType || chunks[0]?.type || "audio/webm").split(";")[0].replace("video/", "audio/");
        const blob = new Blob(chunks, { type });
        if (!blob.size) { setState("idle"); return onError("Nothing was recorded. Please try again."); }
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        setClip({ file: new File([blob], `voice-note.${ext}`, { type }), url: URL.createObjectURL(blob) });
        setState("preview");
      };
      recorder.current = rec;
      rec.start();
      setSeconds(0); setState("recording");
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      setState("idle");
      onError((e as Error).name === "NotAllowedError" ? "Microphone access is blocked. Allow it in your browser's site settings." : "The microphone could not be started.");
    }
  }

  function cancel() {
    discard.current = true;
    if (recorder.current?.state === "recording") recorder.current.stop();
    setClip(null); setState("idle");
  }

  async function send() {
    if (!clip) return;
    setState("sending");
    if (await onSend(clip.file)) { setClip(null); setState("idle"); }
    else setState("preview");
  }

  if (state === "idle" || state === "starting") {
    return <button type="button" className={styles.mic} onClick={start} disabled={disabled || state === "starting"} aria-label="Record voice note">🎙</button>;
  }
  return (
    <div className={styles.panel}>
      <button type="button" onClick={cancel} disabled={state === "sending"}>Cancel</button>
      {state === "recording" ? (
        <>
          <span className={styles.live} role="status">● {clock(seconds)}</span>
          <button type="button" className={styles.primary} onClick={() => recorder.current?.stop()}>Stop</button>
        </>
      ) : (
        <>
          {clip && <VoicePlayer src={clip.url} />}
          <button type="button" className={styles.primary} onClick={send} disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send"}</button>
        </>
      )}
    </div>
  );
}

export function VoicePlayer({ src }: { src: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);

  // Real waveform: decode the stored audio and sample its loudness.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const context = new AudioContext();
      try {
        const res = await fetch(src);
        if (!res.ok) return;
        const buffer = await context.decodeAudioData(await res.arrayBuffer());
        const data = buffer.getChannelData(0);
        const size = Math.max(1, Math.floor(data.length / 36));
        const raw = Array.from({ length: 36 }, (_, i) => data.subarray(i * size, (i + 1) * size).reduce((max, v) => Math.max(max, Math.abs(v)), 0));
        const top = Math.max(...raw, 0.01);
        if (!cancelled) { setPeaks(raw.map((v) => v / top)); setDuration(buffer.duration); }
      } catch { /* playback still works without a waveform */ }
      finally { void context.close(); }
    })();
    return () => { cancelled = true; };
  }, [src]);

  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().then(() => setFailed(false)).catch(() => setFailed(true));
    else el.pause();
  }

  return (
    <div className={styles.player}>
      <audio ref={audio} src={src} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setFailed(true)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setDuration(d); }} />
      <button type="button" onClick={toggle} aria-label={playing ? "Pause voice note" : "Play voice note"}>{playing ? "❚❚" : "▶"}</button>
      <div className={styles.wave}>
        {peaks.map((p, i) => <i key={i} style={{ height: `${Math.max(12, p * 100)}%`, opacity: duration && i / peaks.length < time / duration ? 1 : 0.35 }} />)}
        <input type="range" min={0} max={duration || 1} step={0.1} value={time} disabled={!duration} aria-label="Seek voice note" className={peaks.length ? styles.overlay : undefined}
          onChange={(e) => { const t = Number(e.target.value); setTime(t); if (audio.current) audio.current.currentTime = t; }} />
      </div>
      <small>{failed ? "Can't play" : clock(playing || time ? time : duration)}</small>
    </div>
  );
}
