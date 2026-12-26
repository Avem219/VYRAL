import type { Metadata } from "next";
import "./globals.css";
import "./vyral-release.css";
import "./vyral-splash.css";
import { NavRail } from "@/components/nav-rail";
import { MobileNav } from "@/components/mobile-nav";
import { GlobalTopbar } from "@/components/global-topbar";
import { AuthProvider } from "@/components/auth-context";
import { ColorModeScript } from "@/components/color-mode-script";

const appDescription = "A social platform for discovery, expression and community.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: { default: "VYRAL", template: "%s · VYRAL" },
  description: appDescription,
  applicationName: "VYRAL",
  keywords: ["VYRAL", "social discovery", "expression", "community"],
  openGraph: { title: "VYRAL", description: appDescription, siteName: "VYRAL", type: "website" },
  twitter: { card: "summary_large_image", title: "VYRAL", description: appDescription },
  manifest: "/manifest.json",
  icons: { icon: "/brand/vyral-mark.svg", apple: "/brand/apple-touch-icon.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <head><ColorModeScript /></head>
      <body className="min-h-full bg-void text-offwhite">
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:z-[100] focus:top-3 focus:left-3 focus:bg-crimson focus:text-white focus:px-4 focus:py-2">Skip to content</a>
        <AuthProvider>
          <div className="flex min-h-screen">
            <NavRail />
            <main id="main-content" className="app-main flex-1 min-w-0"><GlobalTopbar />{children}</main>
          </div>
          <MobileNav />
        </AuthProvider>
      </body>
    </html>
  );
}
