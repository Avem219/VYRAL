"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, MessageSquare, Plus, Search, UserRound } from "lucide-react";
import { useAuth } from "./auth-context";
import { VyralMark } from "./vyral-mark";

export function GlobalTopbar() {
  const pathname = usePathname();
  const { user, profile } = useAuth();
  if (pathname === "/login" || pathname === "/register") return null;
  return <header className="vyral-topbar global-vyral-topbar">
    <Link href="/" className="vyral-wordmark" aria-label="VYRAL home"><VyralMark size={34}/><span>VYRAL</span></Link>
    <label className="vyral-global-search"><Search size={16}/><input aria-label="Search VYRAL" placeholder="Search VYRAL…" onKeyDown={(e) => { if (e.key === "Enter" && e.currentTarget.value.trim()) window.location.assign(`/search?q=${encodeURIComponent(e.currentTarget.value.trim())}`); }}/></label>
    <div className="vyral-top-actions"><Link href="/create" aria-label="Create"><Plus size={20}/></Link><Link href="/messages" aria-label="Messages"><MessageSquare size={19}/></Link><Link href="/notifications" aria-label="Notifications"><Bell size={19}/></Link><Link href={user ? `/profile/${user.username}` : "/login"} className="vyral-top-profile" aria-label="Profile">{profile?.avatarUrl ? <img src={profile.avatarUrl} alt=""/> : <UserRound size={18}/>}</Link></div>
  </header>;
}
