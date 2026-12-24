"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Activity, Bell, Bookmark, Camera, ChartNoAxesColumn, ChevronRight,
  Clapperboard, Compass, Home, LogOut, Menu,
  MessageCircle, PlusSquare, Search, Settings, ShieldCheck, Users, UserRound, X,
} from "lucide-react";
import { useAuth } from "./auth-context";
import { VyralMark as BrandMark } from "./vyral-mark";

const groups = [
  { title: "DISCOVER", items: [
    { href: "/", label: "Home feed", icon: Home },
    { href: "/explore", label: "Universe", icon: Compass },
    { href: "/search", label: "Search people & ideas", icon: Search },
  ]},
  { title: "CREATE & WATCH", items: [
    { href: "/create", label: "Create", icon: PlusSquare },
    { href: "/moments", label: "Moments", icon: Camera },
      { href: "/reels", label: "Reels", icon: Clapperboard },
  ]},
  { title: "YOUR CONNECTIONS", items: [
    { href: "/messages", label: "Messages", icon: MessageCircle },
    { href: "/express", label: "Express", icon: Activity },
    { href: "/notifications", label: "Notifications", icon: Bell },
    { href: "/circles", label: "Close Circles", icon: Users },
    { href: "/saved", label: "Saved", icon: Bookmark },
  ]},
  { title: "YOUR ACCOUNT", items: [
    { href: "/analytics", label: "Analytics", icon: ChartNoAxesColumn },
    { href: "/settings", label: "Settings", icon: Settings },
  ]},
];

export function MobileNav() {
  const pathname = usePathname();
  const { user, profile, logout } = useAuth();
  const [open, setOpen] = useState(false);
  if (pathname === "/login" || pathname === "/register") return null;

  const active = (href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const close = () => setOpen(false);

  return <>
    <header className="md:hidden fixed top-0 inset-x-0 z-50 h-16 border-b border-charcoal bg-obsidian/95 backdrop-blur-xl flex items-center justify-between px-4 text-offwhite" aria-label="VYRAL mobile header">
      <button type="button" onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open} className="w-10 h-10 grid place-items-center rounded-xl text-offwhite hover:bg-graphite active:scale-95 transition">
        <Menu size={23}/>
      </button>
      <Link href="/" onClick={close} className="flex items-center gap-2" aria-label="VYRAL home">
        <BrandMark size={32}/>
        <span className="font-black tracking-[.22em] text-[15px] text-offwhite">VYRAL</span>
      </Link>
      <Link href={user ? `/profile/${user.username}` : "/login"} className="w-10 h-10 rounded-full overflow-hidden border border-charcoal bg-graphite grid place-items-center" aria-label={user ? "Your profile" : "Sign in"}>
        {profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" className="w-full h-full object-cover"/> : <UserRound size={19} className="text-steel"/>}
      </Link>
    </header>

    {open && <div className="md:hidden fixed inset-0 z-[60]">
      <button aria-label="Close navigation" onClick={close} className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"/>
      <aside className="relative h-[100dvh] w-[min(88vw,360px)] bg-obsidian text-offwhite shadow-2xl flex flex-col animate-[vyralDrawerIn_.22s_ease-out]">
        <div className="h-[76px] px-5 flex items-center justify-between border-b border-charcoal">
          <Link href="/" onClick={close} className="flex items-center gap-3"><BrandMark size={40}/><span><strong className="block tracking-[.2em] text-sm">VYRAL</strong></span></Link>
          <button onClick={close} aria-label="Close menu" className="w-9 h-9 grid place-items-center rounded-full hover:bg-graphite"><X size={20}/></button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {user && <Link href={`/profile/${user.username}`} onClick={close} className="mb-5 flex items-center gap-3 rounded-2xl bg-graphite p-3 border border-charcoal">
            <div className="w-11 h-11 rounded-full overflow-hidden bg-charcoal grid place-items-center">{profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" className="w-full h-full object-cover"/> : <UserRound size={20} className="text-steel"/>}</div>
            <span className="min-w-0 flex-1"><strong className="block text-sm truncate">{profile?.displayName ?? user.username}</strong><small className="text-xs text-steel">@{user.username}</small></span><ChevronRight size={17} className="text-steel"/>
          </Link>}
          {groups.map(group => <section key={group.title} className="mb-5">
            <h2 className="px-3 mb-2 text-[9px] font-extrabold tracking-[.2em] text-gold">{group.title}</h2>
            <ul className="space-y-1">{group.items.map(item => {const Icon=item.icon;const selected=active(item.href);return <li key={item.href}><Link href={item.href} onClick={close} aria-current={selected?"page":undefined} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold transition ${selected?"bg-crimson/10 text-crimson":"text-steel hover:text-offwhite hover:bg-graphite"}`}><Icon size={18} strokeWidth={selected?2.4:1.8}/><span className="flex-1">{item.label}</span>{selected&&<span className="w-1.5 h-1.5 rounded-full bg-crimson"/>}</Link></li>})}</ul>
          </section>)}
          {user && (user.role === "admin" || user.role === "moderator") && <Link href="/admin" onClick={close} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-steel hover:bg-graphite"><ShieldCheck size={18}/> Moderation</Link>}
        </div>
        <div className="border-t border-charcoal p-4">
          {user ? <button onClick={async()=>{close();await logout();}} className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-crimson hover:bg-crimson/10"><LogOut size={18}/> Sign out</button> : <Link href="/login" onClick={close} className="vy-btn-primary block text-center">Sign in to VYRAL</Link>}

        </div>
      </aside>
    </div>}
    <style jsx global>{`@keyframes vyralDrawerIn{from{transform:translateX(-100%);opacity:.7}to{transform:translateX(0);opacity:1}}`}</style>
  </>;
}
