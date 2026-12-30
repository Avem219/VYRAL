"use client";

import { useCallback, useEffect, useState, Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Compass,
  Crosshair,
  LoaderCircle,
  MapPin,
  MessageCircle,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-context";
import { VyralSkeleton } from "@/components/vyral-skeleton";
import type { GlobeCenter } from "./globe-scene";

export type ExploreNode = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  accentColor: string;
  sharedInterestCount: number;
  position: [number, number, number];
};

type Coords = { lat: number; lng: number };
type LocationStatus = "checking" | "needed" | "requesting" | "granted" | "denied" | "error" | "unsupported" | "skipped";

const LOCATION_FLAG = "vyral_explore_location_granted";

const GlobeScene = dynamic(() => import("./globe-scene"), {
  ssr: false,
  loading: () => <UniverseLoadingSkeleton />,
});

function supportsWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl") || canvas.getContext("experimental-webgl"));
  } catch {
    return false;
  }
}

async function saveProximityPreference(enabled: boolean) {
  try {
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ proximityDiscoverable: enabled }),
    });
  } catch {
    // Preference sync is best-effort; browser location still works locally.
  }
}

export default function ExplorePage() {
  const router = useRouter();
  const { user, profile, loading } = useAuth();
  const [nodes, setNodes] = useState<ExploreNode[] | null>(null);
  const [webgl, setWebgl] = useState(true);
  const [selected, setSelected] = useState<ExploreNode | null>(null);
  const [paused, setPaused] = useState(false);
  const [showPeople, setShowPeople] = useState(false);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>("checking");
  const [coords, setCoords] = useState<Coords | null>(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  useEffect(() => setWebgl(supportsWebGL()), []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetch("/api/explore", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setNodes(Array.isArray(d.nodes) ? d.nodes : []);
      })
      .catch(() => {
        if (!cancelled) setNodes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const readCurrentPosition = useCallback(
    (silent: boolean) =>
      new Promise<Coords>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          (err) => reject(err),
          { enableHighAccuracy: false, maximumAge: silent ? 86400000 : 300000, timeout: silent ? 8000 : 15000 }
        );
      }),
    []
  );

  const grantLocation = useCallback(async () => {
    if (!("geolocation" in navigator)) {
      setLocationStatus("unsupported");
      return;
    }
    setLocationStatus("requesting");
    try {
      const nextCoords = await readCurrentPosition(false);
      setCoords(nextCoords);
      setLocationStatus("granted");
      try {
        window.localStorage.setItem(LOCATION_FLAG, "1");
      } catch {
        // Private mode may block storage; permission still grants access.
      }
      void saveProximityPreference(true);
    } catch (error) {
      const ge = error as GeolocationPositionError;
      let granted = false;
      try {
        const perm = await navigator.permissions?.query({ name: "geolocation" });
        granted = perm?.state === "granted";
      } catch {
        // Permissions API not supported.
      }
      if (granted) {
        setLocationStatus("granted");
        try {
          window.localStorage.setItem(LOCATION_FLAG, "1");
        } catch {
          // ignore
        }
        void saveProximityPreference(true);
        return;
      }
      setLocationStatus(ge?.code === ge?.PERMISSION_DENIED ? "denied" : "error");
    }
  }, [readCurrentPosition]);

  // Check for an existing browser permission so returning visitors never see
  // the location prompt again. A fresh permission always requires a click.
  useEffect(() => {
    if (!user) return;
    if (!("geolocation" in navigator)) {
      setLocationStatus("unsupported");
      return;
    }
    let cancelled = false;

    async function check() {
      let alreadyGranted = false;
      try {
        const flag = window.localStorage.getItem(LOCATION_FLAG) === "1";
        const perm = await navigator.permissions?.query({ name: "geolocation" });
        alreadyGranted = perm?.state === "granted";
        if (perm) {
          perm.onchange = () => {
            if (perm.state === "granted") void silentRead();
            else if (perm.state === "denied") setLocationStatus("denied");
          };
        }
        if (!alreadyGranted && !flag) {
          if (!cancelled) setLocationStatus(perm?.state === "denied" ? "denied" : "needed");
          return;
        }
      } catch {
        // Permissions API unavailable — fall back to a silent position read.
      }
      await silentRead();
    }

    async function silentRead() {
      try {
        const nextCoords = await readCurrentPosition(true);
        if (!cancelled) {
          setCoords(nextCoords);
          setLocationStatus("granted");
          void saveProximityPreference(true);
        }
      } catch {
        if (!cancelled) {
          try {
            window.localStorage.removeItem(LOCATION_FLAG);
          } catch {
            // ignore
          }
          setLocationStatus("needed");
        }
      }
    }

    void check();
    return () => {
      cancelled = true;
    };
  }, [readCurrentPosition, user]);

  const handleSelect = useCallback((node: ExploreNode) => {
    setSelected(node);
    setFocusNodeId(node.id);
    setChatError(null);
  }, []);

  const closePreview = useCallback(() => {
    setSelected(null);
    setFocusNodeId(null);
    setChatError(null);
  }, []);

  async function startChat(node: ExploreNode) {
    setChatBusy(true);
    setChatError(null);
    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ targetUserId: node.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.conversation?.id) {
        throw new Error(data.error || "Could not start a conversation.");
      }
      router.push(`/messages/${data.conversation.id}`);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Could not start a conversation.");
    } finally {
      setChatBusy(false);
    }
  }

  if (loading) return null;
  if (!user) {
    return (
      <CenteredNote text="Sign in to enter the VYRAL universe.">
        <Link href="/login" className="vy-btn-primary mt-4 inline-block">
          Sign in
        </Link>
      </CenteredNote>
    );
  }

  const center: GlobeCenter | null = coords
    ? {
        displayName: profile?.displayName ?? user.username,
        username: user.username,
        avatarUrl: profile?.avatarUrl ?? null,
        accentColor: profile?.accentColor ?? "#e11d2e",
        lat: coords.lat,
        lng: coords.lng,
      }
    : null;

  const showLocationPrompt =
    locationStatus !== "checking" &&
    locationStatus !== "granted" &&
    locationStatus !== "skipped";

  return (
    <div className="relative h-[calc(100vh-0px)] w-full bg-void overflow-hidden">
      {nodes === null ? (
        <UniverseLoadingSkeleton />
      ) : !webgl ? (
        <FallbackGrid nodes={nodes} onSelect={handleSelect} />
      ) : (
        <Suspense fallback={<CenteredNote text="Loading globe…" />}>
          <GlobeScene
            nodes={nodes}
            center={center}
            paused={paused}
            focusNodeId={focusNodeId}
            onSelect={handleSelect}
          />
        </Suspense>
      )}

      <div className="absolute top-5 left-5 md:top-7 md:left-7 z-10 pointer-events-none">
        <div className="vy-kicker flex items-center gap-2">
          <Compass size={12} /> VYRAL / Universe
        </div>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-[-.04em] mt-2">
          Find your world.
        </h1>
        <p className="text-xs text-steel mt-1 max-w-xs">
          Zoom into East Africa and tap a signal to meet someone new.
        </p>
      </div>

      <div className="absolute top-5 right-5 md:top-7 md:right-7 z-10 flex gap-2">
        <Link href="/search" className="vy-icon-btn" aria-label="Search">
          <Search size={17} />
        </Link>
        <button
          type="button"
          className="vy-icon-btn"
          aria-label={showPeople ? "Hide people list" : "Show people list"}
          onClick={() => setShowPeople((v) => !v)}
        >
          <Users size={17} />
        </button>
        <button
          type="button"
          className="vy-icon-btn"
          aria-label={focusNodeId === "you" ? "Stop focusing you" : "Center on me"}
          title="Center on me"
          disabled={!center}
          onClick={() => {
            setPaused(false);
            setFocusNodeId((v) => (v === "you" ? null : "you"));
          }}
        >
          <MapPin size={17} />
        </button>
        <button
          type="button"
          className="vy-icon-btn"
          aria-label={paused ? "Resume universe" : "Pause universe"}
          onClick={() => {
            setPaused((v) => !v);
            setFocusNodeId(null);
          }}
        >
          <Crosshair size={17} />
        </button>
      </div>

      <div className="absolute left-5 bottom-6 md:left-7 md:bottom-7 z-10 vy-panel vy-chamfer px-4 py-3 max-w-[290px]">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-crimson shadow-[0_0_12px_var(--vy-crimson)]" />
          <span className="text-xs font-medium">{nodes?.length ?? 0} discoverable identities</span>
        </div>
        <p className="text-[11px] text-steel mt-1">
          Uganda cluster · Drag to rotate · Scroll, pinch or use +/− to zoom · Tap a pin
        </p>
      </div>

      {showPeople && nodes && nodes.length > 0 && (
        <aside
          className="absolute z-10 right-5 top-20 md:right-7 md:top-24 w-[min(280px,calc(100vw-40px))] max-h-[min(52vh,460px)] overflow-y-auto vy-panel vy-chamfer p-3"
          aria-label="People on the globe"
        >
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs font-semibold flex items-center gap-2">
              <Users size={14} className="text-gold" /> On this globe
            </div>
            <button className="vy-icon-btn !w-7 !h-7" aria-label="Close list" onClick={() => setShowPeople(false)}>
              <X size={13} />
            </button>
          </div>
          <div className="flex flex-col gap-1">
            {nodes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => handleSelect(n)}
                className={`flex items-center gap-2.5 p-2 text-left hover:bg-white/5 transition-colors ${
                  selected?.id === n.id ? "border border-crimson" : ""
                }`}
              >
                <div
                  className="w-8 h-8 rounded-full overflow-hidden shrink-0"
                  style={{ background: n.accentColor }}
                >
                  {n.avatarUrl && <img src={n.avatarUrl} alt="" className="w-full h-full object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium truncate">{n.displayName}</div>
                  <div className="text-[10px] text-steel truncate">@{n.username}</div>
                </div>
                <MapPin size={12} className="text-gold shrink-0" />
              </button>
            ))}
          </div>
        </aside>
      )}

      {selected && (
        <IdentityPreview
          node={selected}
          onClose={closePreview}
          onChat={() => void startChat(selected)}
          chatBusy={chatBusy}
          chatError={chatError}
        />
      )}

      {showLocationPrompt && (
        <LocationPrompt
          status={locationStatus}
          busy={locationStatus === "requesting"}
          onAllow={() => void grantLocation()}
          onSkip={() => setLocationStatus("skipped")}
        />
      )}
    </div>
  );
}

function UniverseLoadingSkeleton() {
  return (
    <div className="min-h-[70vh] w-full grid place-items-center p-6" aria-label="Preparing Universe" aria-busy="true">
      <div className="w-full max-w-sm grid justify-items-center gap-5">
        <VyralSkeleton className="w-24 h-24 rounded-full" />
        <VyralSkeleton className="w-40 h-3" />
        <VyralSkeleton className="w-56 h-2" />
        <div className="grid grid-cols-5 gap-4 mt-5">
          {Array.from({ length: 10 }, (_, i) => (
            <VyralSkeleton key={i} className="w-8 h-8 rounded-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

function CenteredNote({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <div className="h-screen w-full flex flex-col items-center justify-center text-center px-6">
      <p className="text-steel text-sm">{text}</p>
      {children}
    </div>
  );
}

function LocationPrompt({
  status,
  busy,
  onAllow,
  onSkip,
}: {
  status: LocationStatus;
  busy: boolean;
  onAllow: () => void;
  onSkip: () => void;
}) {
  const message =
    status === "denied"
      ? "Location permission was blocked. Allow it in your browser settings to place yourself on the globe."
      : status === "error"
      ? "We couldn't read your position right now. Please try again."
      : status === "unsupported"
      ? "Location isn't available in this browser or context. You can still explore the globe."
      : "Allow location to place you on the globe and connect with people around you. Your exact coordinates stay on this device and are never shared or stored.";

  return (
    <div
      className="absolute inset-0 z-30 grid place-items-center p-5 bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Location permission"
    >
      <div className="w-full max-w-sm vy-panel vy-chamfer p-6">
        <div className="flex items-center gap-2">
          <MapPin size={18} className="text-gold" />
          <h2 className="text-base font-semibold">Find your place on the globe</h2>
        </div>
        <p className="text-xs text-steel mt-3 leading-relaxed">{message}</p>
        <div className="mt-4 flex items-center gap-2 text-[11px] text-steel">
          <ShieldCheck size={14} className="text-green-500 shrink-0" />
          <span>Private by design — coordinates never leave your device.</span>
        </div>
        {status !== "unsupported" && (
          <button
            type="button"
            disabled={busy}
            onClick={onAllow}
            className="vy-btn-primary mt-5 w-full inline-flex justify-center items-center gap-2"
          >
            {busy && <LoaderCircle size={15} className="animate-spin" />}
            {busy ? "Waiting for permission…" : status === "denied" ? "Try again" : "Allow location"}
          </button>
        )}
        <button
          type="button"
          onClick={onSkip}
          className="mt-3 w-full text-[11px] text-steel hover:text-white transition-colors"
        >
          Continue without location
        </button>
      </div>
    </div>
  );
}

function FallbackGrid({ nodes, onSelect }: { nodes: ExploreNode[]; onSelect: (n: ExploreNode) => void }) {
  return (
    <div className="h-full overflow-y-auto px-6 py-24">
      <div className="max-w-5xl mx-auto">
        <p className="text-steel text-xs mb-5 max-w-md">
          WebGL is unavailable on this device. The same real discovery data is available here.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {nodes.map((n) => (
            <button
              key={n.id}
              onClick={() => onSelect(n)}
              className="vy-panel vy-chamfer p-4 text-left hover:border-crimson transition-colors"
            >
              <div className="w-11 h-11 rounded-full mb-3 overflow-hidden" style={{ background: n.accentColor }}>
                {n.avatarUrl && <img src={n.avatarUrl} alt="" className="w-full h-full object-cover" />}
              </div>
              <div className="text-sm font-medium truncate">{n.displayName}</div>
              <div className="text-xs text-steel truncate">@{n.username}</div>
              {n.sharedInterestCount > 0 && (
                <div className="mt-3 text-[10px] uppercase tracking-wider text-gold">
                  {n.sharedInterestCount} shared interest{n.sharedInterestCount === 1 ? "" : "s"}
                </div>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function IdentityPreview({
  node,
  onClose,
  onChat,
  chatBusy,
  chatError,
}: {
  node: ExploreNode;
  onClose: () => void;
  onChat: () => void;
  chatBusy: boolean;
  chatError: string | null;
}) {
  return (
    <div className="absolute z-20 bottom-5 right-5 md:bottom-7 md:right-7 w-[min(340px,calc(100vw-40px))] vy-panel vy-chamfer p-5">
      <button
        type="button"
        onClick={onClose}
        className="vy-icon-btn absolute top-3 right-3 !w-8 !h-8"
        aria-label="Close"
      >
        <X size={15} />
      </button>
      <div className="flex items-center gap-3 pr-9">
        <div className="w-12 h-12 rounded-full overflow-hidden shrink-0" style={{ background: node.accentColor }}>
          {node.avatarUrl && <img src={node.avatarUrl} alt="" className="w-full h-full object-cover" />}
        </div>
        <div className="min-w-0">
          <div className="text-base font-semibold truncate">{node.displayName}</div>
          <div className="text-xs text-steel truncate">@{node.username}</div>
        </div>
      </div>
      {node.sharedInterestCount > 0 && (
        <div className="mt-4 text-xs text-gold">
          {node.sharedInterestCount} shared interest{node.sharedInterestCount === 1 ? "" : "s"} — a real discovery signal
        </div>
      )}
      {chatError && <p className="mt-3 text-xs text-crimson">{chatError}</p>}
      <div className="mt-5 flex gap-2">
        <Link href={`/profile/${node.username}`} className="vy-btn-primary flex-1 inline-flex items-center justify-center gap-2">
          <Users size={15} /> View profile
        </Link>
        <button
          type="button"
          disabled={chatBusy}
          onClick={onChat}
          className="vy-btn-primary flex-1 inline-flex items-center justify-center gap-2"
        >
          {chatBusy ? <LoaderCircle size={15} className="animate-spin" /> : <MessageCircle size={15} />}
          Chat
        </button>
      </div>
    </div>
  );
}
