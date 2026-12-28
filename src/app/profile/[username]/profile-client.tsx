"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ExternalLink, MessageCircle, Send, Settings, UserPlus, Grid3x3, Heart } from "lucide-react";
import { PeopleList, type ListType } from "@/components/people-list";
import { useAuth } from "@/components/auth-context";

type ProfileData = {
  user: { id: string; username: string };
  profile: { displayName: string; bio: string | null; isPrivate: boolean; avatarUrl?: string | null; accentColor: string; theme: string; profileMusicUrl?: string | null } | null;
  interests: string[];
  socialLinks: { id: string; platform: string; url: string }[];
  isSelf: boolean;
  isConnected: boolean;
  following: boolean;
  followerCount: number;
  followingCount: number;
  postCount: number;
  followsYou: boolean;
  requested: boolean;
  likeCount: number;
  mutuals: string[];
};

type Post = { id: string; kind: string; body: string | null; media: string[]; createdAt: string };

export default function ProfileClient() {
  const { username } = useParams<{ username: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [data, setData] = useState<ProfileData | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const [tab, setTab] = useState<"posts" | "liked">("posts");
  const [shown, setShown] = useState(12);
  const [list, setList] = useState<ListType | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async (quiet?: boolean) => {
    if (!quiet) setLoading(true);
    setNotFound(false);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(username)}`, { cache: "no-store" });
      if (res.status === 404) { setNotFound(true); return; }
      if (!res.ok) throw new Error("Profile unavailable");
      setData(await res.json());
    } finally { setLoading(false); }
  }, [username]);

  const loadPosts = useCallback(async () => {
    setPostsLoading(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(username)}/posts?tab=${tab}`, { cache: "no-store" });
      const json = await res.json();
      setPosts(Array.isArray(json.items) ? json.items : []);
    } finally { setPostsLoading(false); }
  }, [username, tab]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setShown(12); void loadPosts(); }, [loadPosts]);

  async function toggleFollow() {
    if (!data || actionLoading) return;
    if (data.following && !window.confirm(`Unfollow @${data.user.username}?`)) return;
    setActionLoading(true);
    try {
      const res = await fetch("/api/social/follow", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetUserId: data.user.id }) });
      if (res.ok) { await load(true); await loadPosts(); } else setNotice("Couldn't update follow.");
    } finally { setActionLoading(false); }
  }

  async function connect() {
    if (!data || actionLoading) return;
    setActionLoading(true);
    try {
      await fetch("/api/social/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "request", targetUserId: data.user.id }) });
      await load();
    } finally { setActionLoading(false); }
  }

  async function setPrivate(isPrivate: boolean) {
    if (!window.confirm(isPrivate ? "Make your account private? Only followers will see your posts, reels and stories. New followers need your approval." : "Make your account public? Anyone can see public content, and pending requests are approved.")) return;
    const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isPrivate }) });
    if (res.ok) { await load(true); setNotice(isPrivate ? "Your account is private." : "Your account is public."); } else setNotice("Couldn't change privacy.");
  }
  async function share() {
    const url = window.location.href;
    try { if (navigator.share) await navigator.share({ url }); else { await navigator.clipboard.writeText(url); setNotice("Link copied."); } } catch { /* share sheet closed */ }
  }
  async function block() {
    if (!data || !window.confirm(`Block @${data.user.username}? You can unblock from your own profile.`)) return;
    const res = await fetch("/api/social/block", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetUserId: data.user.id, blocked: true }) });
    if (res.ok) router.push(`/profile/${user?.username}`); else setNotice("Couldn't block this user.");
  }
  async function report() {
    const reason = window.prompt("Why are you reporting this account?")?.trim();
    if (!data || !reason) return;
    const res = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetType: "user", targetId: data.user.id, reason }) });
    setNotice(res.ok ? "Report sent." : "Report failed. Use at least 3 characters.");
  }

  async function message() {
    if (!data || actionLoading) return;
    setActionLoading(true);
    try {
      const res = await fetch("/api/conversations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetUserId: data.user.id }) });
      if (res.ok) {
        const json = await res.json();
        if (json.conversation?.id) router.push(`/messages/${json.conversation.id}`);
      }
    } finally { setActionLoading(false); }
  }

  if (loading) return <main className="min-h-screen flex items-center justify-center text-steel text-sm">Loading profile…</main>;
  if (notFound || !data) return <main className="min-h-screen flex items-center justify-center px-6 text-center"><div><p className="text-steel text-sm">This profile isn&apos;t available.</p><Link href="/explore" className="vy-btn-secondary inline-flex mt-5">Back to Explore</Link></div></main>;

  const displayName = data.profile?.displayName || data.user.username;
  const accent = data.profile?.accentColor || "#e11d2e";

  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
        <header className="mb-6 flex items-center gap-4 text-sm"><button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))} aria-label="Back">‹</button><h2 className="flex-1 truncate text-center font-semibold">@{data.user.username}</h2><button type="button" onClick={share}>Share</button></header>
        <section className="border-b border-white/10 pb-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div className="h-28 w-28 shrink-0 overflow-hidden rounded-full border border-white/10" style={{ background: accent }}>
              {data.profile?.avatarUrl ? <img src={data.profile.avatarUrl} alt={`${displayName}'s profile`} className="h-full w-full object-cover" /> : <div className="h-full w-full flex items-center justify-center text-3xl font-semibold">{displayName[0]?.toUpperCase()}</div>}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-col gap-4 sm:flex-row sm:justify-between">
                <div><h1 className="text-2xl font-semibold tracking-tight">{displayName}</h1><p className="mt-1 text-sm text-steel">@{data.user.username}</p></div>
                <div className="flex flex-wrap gap-2">
                  {data.isSelf ? <Link href="/settings" className="vy-btn-secondary inline-flex items-center gap-2"><Settings size={16}/>Edit Profile</Link> : user && <>
                    <button onClick={toggleFollow} disabled={actionLoading} className="vy-btn-primary inline-flex items-center gap-2 disabled:opacity-50"><UserPlus size={16}/>{data.following ? (data.followsYou ? "Friends" : "Following") : data.requested ? "Requested" : "Follow"}</button>
                    <button onClick={connect} disabled={actionLoading || data.isConnected} className="vy-btn-secondary inline-flex items-center gap-2 disabled:opacity-50"><UserPlus size={16}/>{data.isConnected ? "Connected" : "Connect"}</button>
                    <button onClick={message} disabled={actionLoading} className="vy-btn-secondary inline-flex items-center gap-2 disabled:opacity-50"><MessageCircle size={16}/>Message</button>
                    <Link href={`/express?to=${data.user.id}`} className="vy-btn-secondary inline-flex items-center gap-2"><Send size={16}/>Express</Link>
                  </>}
                </div>
              </div>
              <div className="mt-6 flex flex-wrap gap-6"><Stat value={data.followingCount} label="Following" onClick={() => setList("following")}/><Stat value={data.followerCount} label="Followers" onClick={() => setList("followers")}/><Stat value={data.likeCount} label="Likes"/><Stat value={data.postCount} label="Posts"/></div>
              {data.mutuals.length > 0 && <p className="mt-3 text-xs text-steel">Followed by {data.mutuals.map((m) => `@${m}`).join(", ")}</p>}
              <div className="mt-4 flex flex-wrap gap-4 text-xs text-steel">
                {data.isSelf ? <><button type="button" onClick={() => setList("blocked")}>Blocked users</button><button type="button" onClick={() => setList("requests")}>Follow requests</button><button type="button" role="switch" aria-checked={!!data.profile?.isPrivate} onClick={() => setPrivate(!data.profile?.isPrivate)}>Private account: {data.profile?.isPrivate ? "On" : "Off"}</button></> : user && <><button type="button" onClick={report}>Report</button><button type="button" onClick={block}>Block</button></>}
              </div>
              {notice && <p role="status" className="mt-2 text-xs text-steel">{notice}</p>}
              {data.profile?.bio && <p className="mt-5 max-w-xl whitespace-pre-wrap text-sm leading-6 text-white/85">{data.profile.bio.split(/(https?:\/\/[^\s]+)/).map((part, i) => i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer nofollow" className="underline">{part}</a> : part)}</p>}
              {data.profile?.profileMusicUrl && <a href={data.profile.profileMusicUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-xs text-steel hover:text-white">♫ Profile music <ExternalLink size={12}/></a>}
            </div>
          </div>
        </section>

        {data.interests.length > 0 && <section className="border-b border-white/10 py-5"><div className="flex flex-wrap gap-2">{data.interests.map((interest) => <span key={interest} className="border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-steel">{interest}</span>)}</div></section>}
        {data.socialLinks.length > 0 && <section className="border-b border-white/10 py-5"><div className="flex flex-wrap gap-4">{data.socialLinks.map((link) => <a key={link.id} href={link.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-steel hover:text-white">{link.platform}<ExternalLink size={13}/></a>)}</div></section>}

        <section className="pt-6">
          <div className="mb-5 flex gap-6 border-b border-white/10">{(data.isSelf ? ["posts", "liked"] as const : ["posts"] as const).map((t) => <button key={t} type="button" aria-label={t === "posts" ? "Posts" : "Liked posts (only you)"} aria-pressed={tab === t} onClick={() => setTab(t)} className={`border-b-2 pb-2 ${tab === t ? "border-red-600" : "border-transparent text-steel"}`}>{t === "posts" ? <Grid3x3 size={18}/> : <Heart size={18}/>}</button>)}</div>
          {!data.isSelf && data.profile?.isPrivate && !data.following ? <div className="py-16 text-center text-sm text-steel">This account is private. Follow to see posts.</div> : postsLoading ? <div className="py-16 text-center text-sm text-steel">Loading posts…</div> : posts.length === 0 ? <div className="py-16 text-center text-sm text-steel">Nothing to show yet.</div> : <div className="grid grid-cols-3 gap-1 sm:gap-2">{posts.slice(0, shown).map((post) => <Link key={post.id} href={`/post/${post.id}`} className="group relative aspect-square overflow-hidden bg-white/[0.03]">{post.media[0] ? (post.kind === "video" ? <video src={post.media[0]} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <img src={post.media[0]} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]" />) : <div className="h-full w-full p-4 flex items-end text-sm text-white/80">{post.body}</div>}</Link>)}</div>}
          {!postsLoading && posts.length > shown && <button type="button" className="vy-btn-secondary mt-4" onClick={() => setShown(shown + 12)}>Show more</button>}
        </section>
        {list && <PeopleList username={data.user.username} type={list} isSelf={data.isSelf} onClose={() => { setList(null); void load(true); }} />}
      </div>
    </main>
  );
}

function Stat({ value, label, onClick }: { value: number; label: string; onClick?: () => void }) {
  return <button type="button" onClick={onClick} disabled={!onClick} className="text-left"><p className="text-lg font-semibold">{value}</p><p className="text-xs text-steel">{label}</p></button>;
}
