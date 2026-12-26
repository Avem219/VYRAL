"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity, Bell, Bookmark, Camera, ChartNoAxesColumn, Clapperboard,
  Compass, Home, LogOut, MessageCircle, PlusSquare,
  Search, Settings, ShieldCheck, Users, UserRound,
} from "lucide-react";
import { useAuth } from "./auth-context";
import { VyralMark as BrandMark } from "./vyral-mark";

const primaryNav = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/reels", label: "Reels", icon: Clapperboard },
  { href: "/stories", label: "Stories", icon: Camera },
  { href: "/messages", label: "Messages", icon: MessageCircle },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/create", label: "Create", icon: PlusSquare },
  { href: "/circles", label: "Close Circles", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings },
];
const secondaryNav = [
  { href: "/search", label: "Search", icon: Search },
  { href: "/saved", label: "Saved", icon: Bookmark },
  { href: "/analytics", label: "Analytics", icon: ChartNoAxesColumn },
];

export function NavRail() {
  const pathname = usePathname();
  const { user, profile, loading, logout } = useAuth();
  if (pathname === "/login" || pathname === "/register") return null;
  const isActive = (href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  return <nav className="hidden md:flex w-[76px] xl:w-[244px] shrink-0 flex-col border-r border-charcoal bg-obsidian/95 backdrop-blur-xl h-screen sticky top-0 z-30 text-offwhite" aria-label="Primary navigation">
    <Link href="/" className="h-[76px] flex items-center px-4 xl:px-5 gap-3 border-b border-charcoal">
      <BrandMark size={38}/><div className="hidden xl:block min-w-0"><div className="text-[15px] font-black tracking-[.2em]">VYRAL</div></div>
    </Link>
    <div className="flex-1 overflow-y-auto py-5 px-2 xl:px-3">
      <div className="hidden xl:block px-3 pb-2 text-[9px] font-extrabold tracking-[.2em] text-gold">DISCOVER & CREATE</div>
      <ul className="space-y-1">{primaryNav.map(item=><NavItem key={item.href} {...item} active={isActive(item.href)}/>)}</ul>
      {user && <ul className="mt-1"><NavItem href={`/profile/${user.username}`} label="Profile" icon={UserRound} active={isActive(`/profile/${user.username}`)}/></ul>}
      <div className="my-5 h-px bg-charcoal"/><div className="hidden xl:block px-3 pb-2 text-[9px] font-extrabold tracking-[.2em] text-gold">YOUR VYRAL</div>
      <ul className="space-y-1">{secondaryNav.map(item=><NavItem key={item.href} {...item} active={isActive(item.href)}/>)}</ul>
      {user&&(user.role==="admin"||user.role==="moderator")&&<ul className="mt-1"><NavItem href="/admin" label="Moderation" icon={ShieldCheck} active={isActive("/admin")}/></ul>}
    </div>
    <div className="border-t border-charcoal p-3">
      {loading?null:user?<>
        <Link href={`/profile/${user.username}`} className="flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-graphite">
          <div className="w-9 h-9 rounded-full bg-graphite flex items-center justify-center shrink-0 overflow-hidden">{profile?.avatarUrl?<img src={profile.avatarUrl} alt="" className="w-full h-full object-cover"/>:<UserRound size={17} className="text-steel"/>}</div>
          <div className="hidden xl:block min-w-0"><div className="text-sm font-semibold truncate">{profile?.displayName??user.username}</div><div className="text-xs text-steel truncate">@{user.username}</div></div>
        </Link>
        <button onClick={()=>logout()} className="mt-1 w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-steel hover:text-crimson hover:bg-crimson/10 text-sm"><LogOut size={17}/><span className="hidden xl:inline">Sign out</span></button>
      </>:<Link href="/login" className="flex items-center justify-center xl:justify-start gap-2 px-3 py-2.5 bg-crimson text-white text-sm font-semibold rounded-xl"><UserRound size={17}/><span className="hidden xl:inline">Sign in</span></Link>}
    </div>
  </nav>;
}

function NavItem({href,label,icon:Icon,active}:{href:string;label:string;icon:typeof Compass;active:boolean}) {
  return <li><Link href={href} aria-current={active?"page":undefined} title={label} className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-colors ${active?"bg-crimson/10 text-crimson":"text-steel hover:text-offwhite hover:bg-graphite"}`}><Icon size={19} strokeWidth={active?2.3:1.8}/><span className="hidden xl:inline text-[13px] font-semibold">{label}</span></Link></li>;
}

export { VyralMark } from "./vyral-mark";
