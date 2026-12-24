
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  LayoutGrid,
  Clapperboard,
  SquarePlus,
  MessageCircle,
} from "lucide-react";

const items = [
  { href: "/explore", label: "Universe", icon: Compass },
  { href: "/", label: "Feed", icon: LayoutGrid },
  { href: "/create", label: "Create", icon: SquarePlus },
  { href: "/reels", label: "Reels", icon: Clapperboard },
  { href: "/messages", label: "Messages", icon: MessageCircle },
] as const;

const hiddenRoutes = ["/login", "/register"];

function isHiddenRoute(pathname: string): boolean {
  return (
    hiddenRoutes.includes(pathname) ||
    /^\/messages\/[^/]+(?:\/.*)?$/.test(pathname)
  );
}

function isActiveRoute(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MobileNav() {
  const pathname = usePathname();

  if (!pathname || isHiddenRoute(pathname)) {
    return null;
  }

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-black/10 vy-glass-strong md:hidden"
      style={{
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
      }}
    >
      <ul className="flex h-16 items-stretch">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActiveRoute(pathname, href);

          return (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={href}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                className={`relative flex h-full flex-col items-center justify-center gap-1 ${
                  active ? "text-crimson" : "text-steel"
                }`}
              >
                <Icon
                  size={21}
                  strokeWidth={active ? 2.25 : 1.75}
                  aria-hidden="true"
                />

                <span className="text-[10px] font-medium">
                  {label}
                </span>

                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-px w-8 bg-crimson"
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
