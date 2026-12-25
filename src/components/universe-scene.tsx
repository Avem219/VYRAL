"use client";

import { useEffect, useRef, useMemo, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Line, Html, Stars } from "@react-three/drei";
import * as THREE from "three";
import type { ExploreNode } from "@/app/explore/page";

type CenterIdentity = { displayName: string; username: string; avatarUrl: string | null; accentColor: string };

type UniversePalette = { background: string; accent: string; secondary: string; muted: string; foreground: string; star: string; light: boolean };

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



export default function UniverseScene({ nodes, center, paused, onSelect }: { nodes: ExploreNode[]; center: CenterIdentity; paused: boolean; onSelect: (n: ExploreNode) => void }) {
  const [palette, setPalette] = useState<UniversePalette>({ background: "#07080a", accent: "#e11d2e", secondary: "#d6b36a", muted: "#31343a", foreground: "#eef1f4", star: "#d9dce2", light: false });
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
    <Stars radius={65} depth={35} count={palette.light ? 650 : 1100} factor={1.7} saturation={0} fade speed={paused ? 0 : .18} />
    <CenterNode center={center} paused={paused} palette={palette} /><OrbitRings paused={paused} palette={palette} /><ConnectionLines nodes={nodes} palette={palette} />
    {nodes.map((n) => <IdentityNode key={n.id} node={n} paused={paused} onSelect={onSelect} palette={palette} />)}
    <OrbitControls enablePan={false} minDistance={7} maxDistance={42} autoRotate={!paused} autoRotateSpeed={0.22} enableDamping dampingFactor={0.06} />
  </Canvas>;
}

function CenterNode({ center, paused, palette }: { center: CenterIdentity; paused: boolean; palette: UniversePalette }) { const ref=useRef<THREE.Group>(null); useFrame((state)=>{ if(ref.current && !paused){ref.current.rotation.y=state.clock.elapsedTime*.18; ref.current.rotation.x=Math.sin(state.clock.elapsedTime*.45)*.08;} }); return <group ref={ref}><mesh><icosahedronGeometry args={[1.15,1]}/><meshStandardMaterial color={center.accentColor || "#e11d2e"} emissive={palette.accent} emissiveIntensity={palette.light ? 0.42 : 1.1} roughness={.22} metalness={.75}/></mesh><mesh rotation={[Math.PI/2,0,0]}><torusGeometry args={[1.65,.018,8,96]}/><meshBasicMaterial color={palette.secondary} transparent opacity={palette.light ? .85 : .7}/></mesh><Html center distanceFactor={11} style={{pointerEvents:"none"}}><div className="px-3 py-2 text-center border backdrop-blur-md min-w-[110px]" style={{ background: palette.light ? "rgba(255,255,255,.86)" : "rgba(0,0,0,.55)", borderColor: palette.muted, color: palette.foreground }}><div className="text-[10px] uppercase tracking-[.18em]" style={{ color: palette.secondary }}>You</div><div className="text-xs font-semibold mt-1" style={{ color: palette.foreground }}>{center.displayName}</div><div className="text-[10px] opacity-60" style={{ color: palette.foreground }}>@{center.username}</div></div></Html></group>; }

function OrbitRings({ paused, palette }: { paused: boolean; palette: UniversePalette }) { const a=useRef<THREE.Group>(null); useFrame((_,d)=>{if(a.current&&!paused)a.current.rotation.y+=d*.025}); return <group ref={a}>{[3.2,5.4,8.2,11.5].map((r,i)=><mesh key={r} rotation={[Math.PI/2,0,0]}><ringGeometry args={[r,r+.006,128]}/><meshBasicMaterial color={i===0?palette.accent:palette.muted} transparent opacity={i===0?(palette.light?.5:.3):(palette.light?.32:.16)}/></mesh>)}</group>; }

function ConnectionLines({ nodes, palette }: { nodes: ExploreNode[]; palette: UniversePalette }) { const lines=useMemo(()=>nodes.filter(n=>n.sharedInterestCount>0).map(n=>[new THREE.Vector3(0,0,0),new THREE.Vector3(...n.position)]),[nodes]); return <>{lines.map((points,i)=><Line key={i} points={points} color={palette.secondary} lineWidth={.5} transparent opacity={palette.light?.38:.24}/>)}</>; }

function IdentityNode({ node, paused, onSelect, palette }: { node: ExploreNode; paused: boolean; onSelect: (n: ExploreNode)=>void; palette: UniversePalette }) { const [hovered,setHovered]=useState(false); const ref=useRef<THREE.Group>(null); useFrame((state)=>{if(ref.current&&!paused)ref.current.position.y=Math.sin(state.clock.elapsedTime*.7+node.position[0])*.18}); return <group position={node.position} ref={ref}><mesh onPointerOver={()=>setHovered(true)} onPointerOut={()=>setHovered(false)} onClick={()=>onSelect(node)} scale={hovered?1.3:1}><octahedronGeometry args={[.42,0]}/><meshStandardMaterial color={node.accentColor||"#eceef0"} emissive={node.accentColor||"#eceef0"} emissiveIntensity={hovered?.65:.18} roughness={.35} metalness={.5}/></mesh>{hovered&&<Html center distanceFactor={11} style={{pointerEvents:"none"}}><div className="px-2 py-1 border text-[10px] whitespace-nowrap" style={{ background: palette.light ? "rgba(255,255,255,.94)" : "rgba(0,0,0,.78)", borderColor: palette.muted, color: palette.foreground }}>{node.displayName}</div></Html>}</group>; }
