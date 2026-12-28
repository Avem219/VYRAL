"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { Heart, MessageSquare, Bookmark, Share2, Image as ImageIcon, Video, Send, Sparkles, MoreHorizontal } from "lucide-react";
import { useAuth } from "@/components/auth-context";
import { CommentsThread } from "@/components/comments-thread";
import { StoryTray } from "@/components/story-tray";
import type { StoryTrayData } from "@/components/story-viewer";
import { FeedSidebar } from "@/components/feed-sidebar";
import { PublicFeed } from "@/components/public-feed";

type FeedItem = { id: string; kind: string; body: string | null; media: string[]; createdAt: string; reactionCount: number; commentCount: number; liked: boolean; saved: boolean; following: boolean; mine: boolean; author: { id: string; username: string; displayName?: string; avatarUrl?: string | null } | null };

export default function FeedPage() {
  const { user, loading } = useAuth();
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [feedTab, setFeedTab] = useState<"for-you" | "following">("for-you");
  const [composerText, setComposerText] = useState("");
  const [posting, setPosting] = useState(false);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set());
  const [commentBumps, setCommentBumps] = useState<Record<string, number>>({});
  const [storyTrays, setStoryTrays] = useState<StoryTrayData[] | null>(null);
  const [storiesLoading, setStoriesLoading] = useState(true);
  const [storiesError, setStoriesError] = useState(false);
  const [lastTap, setLastTap] = useState<Record<string, number>>({});
  const [heartBurst, setHeartBurst] = useState<string | null>(null);
  const [renderNow, setRenderNow] = useState<number | null>(null);

  const [cursor, setCursor] = useState<string | null>(null);
  const [feedError, setFeedError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const sentinel = useRef<HTMLDivElement>(null);

  const loadFeed = useCallback(async (next?: string) => {
    const ticket = ++request.current;
    setBusy(true); setFeedError("");
    try {
      const res = await fetch(`/api/feed?mode=${feedTab}${next ? `&cursor=${next}` : ""}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (ticket !== request.current) return;
      const page: FeedItem[] = data.items ?? [];
      setItems((prev) => next && prev ? [...prev, ...page.filter((p) => !prev.some((q) => q.id === p.id))] : page);
      const merge = (prev: Set<string>, key: "liked" | "saved") => new Set([...(next ? prev : []), ...page.filter((p) => p[key]).map((p) => p.id)]);
      setLikedIds((prev) => merge(prev, "liked"));
      setSavedIds((prev) => merge(prev, "saved"));
      if (!next) setCommentBumps({});
      setCursor(data.nextCursor ?? null);
      for (const item of page) fetch(`/api/posts/${item.id}/view`, { method: "POST" }).catch(() => {});
    } catch { if (ticket === request.current) setFeedError("The feed couldn't load."); }
    finally { if (ticket === request.current) setBusy(false); }
  }, [feedTab]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !cursor || busy || feedError) return;
    const observer = new IntersectionObserver((entries) => { if (entries[0].isIntersecting) { observer.disconnect(); void loadFeed(cursor); } }, { rootMargin: "400px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [cursor, busy, feedError, loadFeed]);

  async function report(id: string) {
    const reason = window.prompt("Why are you reporting this post?")?.trim();
    if (!reason) return;
    const res = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetType: "post", targetId: id, reason }) });
    setNotice(res.ok ? "Report sent." : "Report failed. Use at least 3 characters.");
  }
  async function changePost(id: string, change: { body?: string; audience?: string } | null) {
    const res = await fetch(`/api/posts/${id}`, change ? { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) } : { method: "DELETE" });
    if (!res.ok) return setNotice((await res.json().catch(() => ({}))).error ?? "That didn't work.");
    setItems((prev) => prev && (change ? prev.map((p) => p.id === id && change.body !== undefined ? { ...p, body: change.body } : p) : prev.filter((p) => p.id !== id)));
    setNotice(change ? "Post updated." : "Post deleted.");
  }
  function editPost(item: FeedItem) {
    const body = window.prompt("Edit your post", item.body ?? "");
    if (body !== null && body.trim() !== (item.body ?? "")) void changePost(item.id, { body: body.trim() });
  }
  async function toggleFollow(authorId: string) {
    const res = await fetch("/api/social/follow", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetUserId: authorId }) });
    if (!res.ok) return setNotice("Couldn't update follow.");
    const { following, requested } = await res.json();
    setItems((prev) => prev?.map((p) => p.author?.id === authorId ? { ...p, following } : p) ?? null);
    setNotice(following ? "Followed." : requested ? "Follow request sent." : "Unfollowed.");
  }
  const loadStories = useCallback(async () => {
    setStoriesLoading(true); setStoriesError(false);
    try { const res = await fetch("/api/stories", { cache: "no-store" }); if (!res.ok) throw new Error(); setStoryTrays((await res.json()).trays ?? []); }
    catch { setStoriesError(true); } finally { setStoriesLoading(false); }
  }, []);
  useEffect(() => { if (user) { void loadFeed(); void loadStories(); } }, [user, loadFeed, loadStories]);
  useEffect(() => { setRenderNow(Date.now()); }, []);

  async function submitPost() {
    if (!composerText.trim() || posting) return;
    setPosting(true);
    try { const res = await fetch("/api/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "text", body: composerText.trim(), audience: "everyone" }) }); if (res.ok) { setComposerText(""); await loadFeed(); } }
    finally { setPosting(false); }
  }
  async function toggleLike(id: string) {
    const wasLiked = likedIds.has(id);
    setLikedIds((prev) => { const next = new Set(prev); wasLiked ? next.delete(id) : next.add(id); return next; });
    const res = await fetch("/api/reactions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetType: "post", targetId: id, kind: "like" }) });
    if (!res.ok) setLikedIds((prev) => { const next = new Set(prev); wasLiked ? next.add(id) : next.delete(id); return next; });
  }
  async function toggleSave(id: string) {
    const wasSaved = savedIds.has(id);
    setSavedIds((prev) => { const next = new Set(prev); wasSaved ? next.delete(id) : next.add(id); return next; });
    const res = await fetch("/api/saved", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetType: "post", targetId: id }) });
    if (!res.ok) setSavedIds((prev) => { const next = new Set(prev); wasSaved ? next.add(id) : next.delete(id); return next; });
  }
  async function sharePost(id: string) { const url = `${window.location.origin}/post/${id}`; if (navigator.share) await navigator.share({ title: "VYRAL post", url }).catch(() => {}); else await navigator.clipboard.writeText(url); }
  function handleMediaTap(id: string, now: number) {
    if (now - (lastTap[id] ?? 0) < 320) {
      if (!likedIds.has(id)) void toggleLike(id);
      setHeartBurst(id); window.setTimeout(() => setHeartBurst((current) => current === id ? null : current), 650);
    }
    setLastTap((prev) => ({ ...prev, [id]: now }));
  }
  function toggleComments(id: string) { setExpandedComments((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; }); }

  if (loading) return null;
  if (!user) return <PublicFeed />;

  return <div className="vyral-dashboard">
    <div className="vyral-dashboard-grid">
      <section className="vyral-feed-column">
        <div className="vyral-story-panel"><StoryTray trays={storyTrays} loading={storiesLoading} error={storiesError} onRefresh={loadStories}/></div>
        <div className="vyral-section-heading"><div><span className="vyral-eyebrow">YOUR WORLD</span><h1>Home</h1></div><div className="vyral-feed-switch"><button className={feedTab === "for-you" ? "active" : ""} type="button" onClick={() => { if (feedTab !== "for-you") { setItems(null); setCursor(null); setFeedTab("for-you"); } }}>For you</button><button className={feedTab === "following" ? "active" : ""} type="button" onClick={() => { if (feedTab !== "following") { setItems(null); setCursor(null); setFeedTab("following"); } }}>Following</button></div></div>
        <div className="vyral-composer vy-panel">
          <div className="vyral-composer-row"><div className="vyral-compose-avatar">{user.username.slice(0,1).toUpperCase()}</div><textarea value={composerText} onChange={(e) => setComposerText(e.target.value)} placeholder="Share something with your world…" rows={2} className="vy-input resize-none"/></div>
          <div className="vyral-compose-tools"><Link href="/create" aria-label="Add photo or video"><ImageIcon size={16}/> <span>Photo</span></Link><Link href="/create/reel" aria-label="Create reel"><Video size={16}/> <span>Reel</span></Link><button onClick={submitPost} disabled={posting || !composerText.trim()} className="vy-btn-primary"><Send size={14}/>{posting ? "Posting" : "Post"}</button></div>
        </div>
        <button type="button" onClick={() => loadFeed()} disabled={busy} className="vyral-state">{busy ? "Loading…" : "↻ Refresh"}</button>
        {notice && <p className="vyral-state" role="status">{notice}</p>}
        {feedError && <p className="vyral-state" role="alert">{feedError} <button type="button" onClick={() => loadFeed(items ? cursor ?? undefined : undefined)}>Retry</button></p>}
        {items === null ? null : items.length === 0 ? <div className="vy-panel vyral-empty"><Sparkles size={22}/><p>Follow people or share your first post.</p></div> : <ul className="vyral-post-list">{items.map((item) => <li key={item.id} className="vyral-post vy-panel">
          <div className="vyral-post-head"><div className="vyral-avatar">{item.author?.avatarUrl ? <img src={item.author.avatarUrl} alt=""/> : (item.author?.username?.slice(0,1).toUpperCase() ?? "V")}</div><div className="vyral-post-author"><Link href={`/profile/${item.author?.username}`}>{item.author?.displayName ?? item.author?.username}</Link><span>@{item.author?.username} · {timeAgo(item.createdAt, renderNow)}</span></div><details className="vyral-more" style={{ position: "relative" }}><summary aria-label="Post options" style={{ listStyle: "none", cursor: "pointer" }}><MoreHorizontal size={19}/></summary><div className="vy-panel" style={{ position: "absolute", right: 0, zIndex: 5, padding: 10, display: "grid", gap: 10, whiteSpace: "nowrap", fontSize: 13 }}>{!item.mine && item.author && <><button type="button" onClick={() => toggleFollow(item.author!.id)}>{item.following ? "Unfollow" : "Follow"}</button><button type="button" onClick={() => report(item.id)}>Report post</button></>}<button type="button" onClick={() => sharePost(item.id)}>Share</button>{item.mine && <><button type="button" onClick={() => editPost(item)}>Edit</button><button type="button" onClick={() => changePost(item.id, { audience: "everyone" })}>Visible to everyone</button><button type="button" onClick={() => changePost(item.id, { audience: "connections" })}>Connections only</button><button type="button" onClick={() => changePost(item.id, { audience: "nobody" })}>Only me</button><button type="button" onClick={() => { if (window.confirm("Delete this post permanently?")) void changePost(item.id, null); }}>Delete</button></>}</div></details></div>
          {item.body && <p className="vyral-post-body">{item.body}</p>}
          {item.media.length > 0 && <div className="vyral-post-media" onClick={(event) => handleMediaTap(item.id, event.timeStamp)}>{item.media.length === 1 ? (item.kind === "video" ? <video src={item.media[0]} controls playsInline preload="metadata"/> : <img src={item.media[0]} alt="Post media" loading="lazy"/>) : <div className="vyral-media-grid">{item.media.slice(0,4).map((url,index) => item.kind === "video" ? <video key={index} src={url} controls playsInline preload="metadata"/> : <img key={index} src={url} alt="" loading="lazy"/>)}</div>}{heartBurst === item.id && <div className="vyral-heart-burst"><Heart size={76} fill="currentColor"/></div>}</div>}
          <div className="vyral-post-actions"><button onClick={() => toggleLike(item.id)} className={likedIds.has(item.id) ? "liked" : ""} aria-label="Like"><Heart size={19} fill={likedIds.has(item.id) ? "currentColor" : "none"}/><span>{item.reactionCount + Number(likedIds.has(item.id)) - Number(item.liked)}</span></button><button onClick={() => toggleComments(item.id)} aria-label="Comments"><MessageSquare size={19}/><span>{item.commentCount + (commentBumps[item.id] ?? 0)}</span></button><button onClick={() => sharePost(item.id)} aria-label="Share"><Share2 size={19}/></button><button onClick={() => toggleSave(item.id)} className={savedIds.has(item.id) ? "liked" : ""} aria-label="Save"><Bookmark size={19} fill={savedIds.has(item.id) ? "currentColor" : "none"}/></button></div>
          {expandedComments.has(item.id) && <CommentsThread postId={item.id} onCountChange={(delta) => setCommentBumps((prev) => ({...prev,[item.id]:(prev[item.id] ?? 0)+delta}))}/>}
        </li>)}</ul>}
        <div ref={sentinel} style={{ height: 1 }} />
      </section>
      <aside className="vyral-right-column"><FeedSidebar/></aside>
    </div>
  </div>;
}
function timeAgo(iso: string, now: number | null) { if (now === null) return "just now"; const seconds = Math.floor((now - new Date(iso + "Z").getTime()) / 1000); if (seconds < 60) return "just now"; const minutes = Math.floor(seconds/60); if (minutes < 60) return `${minutes}m`; const hours = Math.floor(minutes/60); if (hours < 24) return `${hours}h`; return `${Math.floor(hours/24)}d`; }
