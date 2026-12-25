from pathlib import Path, PurePosixPath
import zipfile

ROOT = Path.cwd().resolve()
ARCHIVE = ROOT / "VYRAL-visual-update.zip"
REQUIRED = {
    "VYRAL-visual-update/src/components/vyral-mark.tsx",
    "VYRAL-visual-update/src/components/vyral-splash.tsx",
    "VYRAL-visual-update/src/components/vyral-skeleton.tsx",
    "VYRAL-visual-update/src/app/vyral-splash.css",
}

if not ARCHIVE.is_file():
    raise SystemExit("VYRAL-visual-update.zip is missing from the repository root.")

with zipfile.ZipFile(ARCHIVE) as archive:
    bad = archive.testzip()
    if bad:
        raise SystemExit(f"ZIP integrity failure: {bad}")
    names = set(archive.namelist())
    missing = REQUIRED - names
    if missing:
        raise SystemExit("Visual package is incomplete: " + ", ".join(sorted(missing)))
    for name in names:
        path = PurePosixPath(name)
        if path.is_absolute() or ".." in path.parts or "\\" in name:
            raise SystemExit(f"Unsafe ZIP path: {name}")
    for name in sorted(names):
        if name.endswith("/") or name.endswith("INSTALL.md"):
            continue
        parts = PurePosixPath(name).parts
        if not parts or parts[0] != "VYRAL-visual-update":
            raise SystemExit(f"Unexpected archive entry: {name}")
        relative = Path(*parts[1:])
        destination = (ROOT / relative).resolve()
        if ROOT not in destination.parents:
            raise SystemExit(f"Archive path escapes repository: {name}")
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(archive.read(name))

# Integrate splash without changing the existing login API, OAuth handling, or auth state.
login_path = ROOT / "src/app/login/page.tsx"
login = login_path.read_text()
if 'from "@/components/vyral-splash"' not in login:
    login = login.replace(
        'import { Suspense, useEffect, useState } from "react";',
        'import { Suspense, useCallback, useEffect, useState } from "react";'
    )
    login = login.replace(
        'import { VyralMark } from "@/components/vyral-mark";',
        'import { VyralMark } from "@/components/vyral-mark";\nimport { VyralSplash } from "@/components/vyral-splash";\nimport { VyralFeedSkeleton } from "@/components/vyral-skeleton";'
    )
if 'from "@/components/vyral-splash"' not in login or 'from "@/components/vyral-skeleton"' not in login:
    raise SystemExit("Could not add splash and skeleton imports to login page.")
login = login.replace(
    'return <Suspense fallback={<div className={styles.loading}>VYRAL</div>}><LoginPageInner /></Suspense>;',
    'return <Suspense fallback={<VyralFeedSkeleton />}><LoginPageInner /></Suspense>;'
)
login = login.replace(
    '  useEffect(() => {\n    const timer = window.setTimeout(() => setShowIntro(false), 1900);\n    fetch("/api/auth/oauth/config")',
    '  useEffect(() => {\n    fetch("/api/auth/oauth/config")'
)
login = login.replace(
    '    return () => window.clearTimeout(timer);\n  }, [searchParams]);',
    '  }, [searchParams]);'
)
if 'const completeSplash = useCallback' not in login:
    login = login.replace(
        '  const { refresh } = useAuth();',
        '  const { refresh } = useAuth();\n  const completeSplash = useCallback(() => setShowIntro(false), []);'
    )
start = login.find('      {showIntro && (')
if start >= 0:
    end = login.find('      )}', start)
    if end < 0:
        raise SystemExit("Could not safely locate the previous login intro block.")
    end += len('      )}')
    login = login[:start] + '      {showIntro && <VyralSplash onComplete={completeSplash} />}' + login[end:]
elif '<VyralSplash' not in login:
    raise SystemExit("Existing intro not found; refusing to overwrite login route.")
if 'setTimeout(() => setShowIntro' in login:
    raise SystemExit("Old fixed-duration intro timer remains.")
login_path.write_text(login)

# Add animation and skeleton styles globally once.
layout_path = ROOT / "src/app/layout.tsx"
layout = layout_path.read_text()
if 'import "./vyral-splash.css";' not in layout:
    needle = 'import "./vyral-release.css";'
    if needle not in layout:
        raise SystemExit("Could not find global release stylesheet import.")
    layout = layout.replace(needle, needle + '\nimport "./vyral-splash.css";')
layout_path.write_text(layout)

# Universe loading states use shimmer placeholders rather than textual loading labels.
explore_path = ROOT / "src/app/explore/page.tsx"
explore = explore_path.read_text()
if 'from "@/components/vyral-skeleton"' not in explore:
    explore = explore.replace(
        'import { useAuth } from "@/components/auth-context";',
        'import { useAuth } from "@/components/auth-context";\nimport { VyralSkeleton } from "@/components/vyral-skeleton";'
    )
explore = explore.replace(
    'loading: () => <CenteredNote text="Initializing universe…" />',
    'loading: () => <UniverseLoadingSkeleton />'
)
explore = explore.replace(
    '{nodes === null ? <CenteredNote text="Mapping the universe…" /> : !webgl ?',
    '{nodes === null ? <UniverseLoadingSkeleton /> : !webgl ?'
)
explore = explore.replace(
    '<Suspense fallback={<CenteredNote text="Loading scene…"}>',
    '<Suspense fallback={<UniverseLoadingSkeleton />}>'
)
if "function UniverseLoadingSkeleton()" not in explore:
    marker = "function CenteredNote("
    component = '''function UniverseLoadingSkeleton() {
  return <div className="min-h-[70vh] w-full grid place-items-center p-6" aria-label="Preparing Universe" aria-busy="true">
    <div className="w-full max-w-sm grid justify-items-center gap-5">
      <VyralSkeleton className="w-24 h-24 rounded-full" />
      <VyralSkeleton className="w-40 h-3" />
      <VyralSkeleton className="w-56 h-2" />
      <div className="grid grid-cols-5 gap-4 mt-5">{Array.from({ length: 10 }, (_, i) => <VyralSkeleton key={i} className="w-8 h-8 rounded-full" />)}</div>
    </div>
  </div>;
}

'''
    if marker not in explore:
        raise SystemExit("Could not insert Universe skeleton component.")
    explore = explore.replace(marker, component + marker)
explore_path.write_text(explore)

# Ensure the skeleton component has no unused props under strict lint.
skeleton_path = ROOT / "src/components/vyral-skeleton.tsx"
skeleton = skeleton_path.read_text()
skeleton = skeleton.replace(
    'type SkeletonProps = { className?: string; style?: CSSProperties; lines?: number };',
    'type SkeletonProps = { className?: string; style?: CSSProperties };'
)
skeleton = skeleton.replace(
    '({ className = "", style, lines = 1 }: SkeletonProps)',
    '({ className = "", style }: SkeletonProps)'
)
skeleton_path.write_text(skeleton)

# Rebuild Universe lighting and surfaces from the active user-selected CSS theme.
scene_path = ROOT / "src/components/universe-scene.tsx"
scene = scene_path.read_text()
if "function readUniversePalette" not in scene:
    scene = scene.replace(
        'import { useRef, useMemo, useState } from "react";',
        'import { useEffect, useRef, useMemo, useState } from "react";'
    )
    anchor = 'type CenterIdentity = { displayName: string; username: string; avatarUrl: string | null; accentColor: string };'
    palette = '''type UniversePalette = { background: string; accent: string; secondary: string; muted: string; foreground: string; star: string; light: boolean };

function readUniversePalette(): UniversePalette {
  const root = document.documentElement;
  const css = getComputedStyle(root);
  const light = root.getAttribute("data-mode") === "light";
  const read = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    background: read("--vy-void", light ? "#f4f5f7" : "#07080a"),
    accent: read("--vy-crimson", "#e11d2e"),
    secondary: read("--vy-gold", "#d6b36a"),
    muted: read("--vy-charcoal", light ? "#dfe3e8" : "#31343a"),
    foreground: read("--vy-off-white", light ? "#15171c" : "#eef1f4"),
    star: light ? "#8b929d" : "#d9dce2",
    light,
  };
}

'''
    if anchor not in scene:
        raise SystemExit("Universe scene structure changed; theme adapter could not be inserted.")
    scene = scene.replace(anchor, anchor + "\n\n" + palette)
    old_return = '''  return <Canvas camera={{ position: [0, 5.5, 22], fov: 54 }} dpr={[1, 1.5]} gl={{ antialias: true }}>
    <color attach="background" args={["#07080a"]}/><fog attach="fog" args={["#07080a", 18, 58]}/><ambientLight intensity={0.45}/><pointLight position={[0, 4, 5]} intensity={30} color="#e11d2e"/><pointLight position={[-12, 6, -8]} intensity={18} color="#d6b36a"/>
    <Stars radius={65} depth={35} count={1100} factor={1.7} saturation={0} fade speed={paused ? 0 : .18}/>
    <CenterNode center={center} paused={paused}/><OrbitRings paused={paused}/><ConnectionLines nodes={nodes}/>{nodes.map((n) => <IdentityNode key={n.id} node={n} paused={paused} onSelect={onSelect}/>) }
    <OrbitControls enablePan={false} minDistance={7} maxDistance={42} autoRotate={!paused} autoRotateSpeed={0.22} enableDamping dampingFactor={0.06}/>
  </Canvas>;'''
    new_return = '''  const [palette, setPalette] = useState<UniversePalette>({ background: "#07080a", accent: "#e11d2e", secondary: "#d6b36a", muted: "#31343a", foreground: "#eef1f4", star: "#d9dce2", light: false });
  useEffect(() => {
    const update = () => setPalette(readUniversePalette());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode", "data-theme", "style"] });
    return () => observer.disconnect();
  }, []);
  return <Canvas camera={{ position: [0, 5.5, 22], fov: 54 }} dpr={[1, 1.5]} gl={{ antialias: true, alpha: false }}>
    <color attach="background" args={[palette.background]} /><fog attach="fog" args={[palette.background, 18, 58]} />
    <ambientLight intensity={palette.light ? 0.72 : 0.45} />
    <pointLight position={[0, 4, 5]} intensity={palette.light ? 18 : 30} color={palette.accent} />
    <pointLight position={[-12, 6, -8]} intensity={palette.light ? 8 : 18} color={palette.secondary} />
    <Stars radius={65} depth={35} count={palette.light ? 650 : 1100} factor={1.7} saturation={0} fade speed={paused ? 0 : .18} color={palette.star} />
    <CenterNode center={center} paused={paused} palette={palette} /><OrbitRings paused={paused} palette={palette} /><ConnectionLines nodes={nodes} palette={palette} />
    {nodes.map((n) => <IdentityNode key={n.id} node={n} paused={paused} onSelect={onSelect} palette={palette} />)}
    <OrbitControls enablePan={false} minDistance={7} maxDistance={42} autoRotate={!paused} autoRotateSpeed={0.22} enableDamping dampingFactor={0.06} />
  </Canvas>;'''
    if old_return not in scene:
        raise SystemExit("Universe Canvas structure changed; refusing a partial theme patch.")
    scene = scene.replace(old_return, new_return)
    scene = scene.replace(
        'function CenterNode({ center, paused }: { center: CenterIdentity; paused: boolean })',
        'function CenterNode({ center, paused, palette }: { center: CenterIdentity; paused: boolean; palette: UniversePalette })'
    )
    scene = scene.replace('emissive="#6f0d17" emissiveIntensity={1.1}', 'emissive={palette.accent} emissiveIntensity={palette.light ? 0.42 : 1.1}')
    scene = scene.replace('color="#d6b36a" transparent opacity={.7}', 'color={palette.secondary} transparent opacity={palette.light ? .85 : .7}')
    scene = scene.replace('className="px-3 py-2 text-center bg-black/55 border border-white/10 backdrop-blur-md min-w-[110px]"', 'className="px-3 py-2 text-center border backdrop-blur-md min-w-[110px]" style={{ background: palette.light ? "rgba(255,255,255,.86)" : "rgba(0,0,0,.55)", borderColor: palette.muted, color: palette.foreground }}')
    scene = scene.replace('className="text-[10px] uppercase tracking-[.18em] text-gold"', 'className="text-[10px] uppercase tracking-[.18em]" style={{ color: palette.secondary }}')
    scene = scene.replace('className="text-xs text-white font-semibold mt-1"', 'className="text-xs font-semibold mt-1" style={{ color: palette.foreground }}')
    scene = scene.replace('className="text-[10px] text-white/50"', 'className="text-[10px] opacity-60" style={{ color: palette.foreground }}')
    scene = scene.replace('function OrbitRings({ paused }: { paused: boolean })', 'function OrbitRings({ paused, palette }: { paused: boolean; palette: UniversePalette })')
    scene = scene.replace('color={i===0?"#e11d2e":"#31343a"} transparent opacity={i===0?.3:.16}', 'color={i===0?palette.accent:palette.muted} transparent opacity={i===0?(palette.light?.5:.3):(palette.light?.32:.16)}')
    scene = scene.replace('function ConnectionLines({ nodes }: { nodes: ExploreNode[] })', 'function ConnectionLines({ nodes, palette }: { nodes: ExploreNode[]; palette: UniversePalette })')
    scene = scene.replace('color="#6b5b3b" lineWidth={.5} transparent opacity={.24}', 'color={palette.secondary} lineWidth={.5} transparent opacity={palette.light?.38:.24}')
    scene = scene.replace('function IdentityNode({ node, paused, onSelect }: { node: ExploreNode; paused: boolean; onSelect: (n: ExploreNode)=>void })', 'function IdentityNode({ node, paused, onSelect, palette }: { node: ExploreNode; paused: boolean; onSelect: (n: ExploreNode)=>void; palette: UniversePalette })')
    scene = scene.replace('emissive="#6f0d17" emissiveIntensity={hovered?.65:.18}', 'emissive={node.accentColor || palette.accent} emissiveIntensity={hovered?.65:(palette.light?.08:.18)}')
    scene = scene.replace('className="px-2 py-1 bg-black/70 border border-white/10 text-[10px] text-white whitespace-nowrap"', 'className="px-2 py-1 border text-[10px] whitespace-nowrap" style={{ background: palette.light ? "rgba(255,255,255,.94)" : "rgba(0,0,0,.78)", borderColor: palette.muted, color: palette.foreground }}')
    scene_path.write_text(scene)

# Drei's Stars component does not expose a `color` prop in the installed version.
# Keep its supported controls; theme colours are applied to the scene lighting and geometry.
scene = scene_path.read_text()
scene = scene.replace(' color={palette.star}', '')
scene_path.write_text(scene)

# Preserve the existing dark/light preference but remove the previous loading text style from auth fallback.
print("Applied VYRAL mark, independent-facet splash, skeleton components, login transition, and theme-aware Universe scene.")
