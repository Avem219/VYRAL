"use client";

import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls, Stars, useGLTF } from "@react-three/drei";
import { Minus, Plus } from "lucide-react";
import * as THREE from "three";
import type { ExploreNode } from "./page";

export type GlobeCenter = {
  displayName: string;
  username: string;
  avatarUrl: string | null;
  accentColor: string;
  lat: number;
  lng: number;
};

type Palette = {
  background: string;
  accent: string;
  secondary: string;
  muted: string;
  foreground: string;
  light: boolean;
};

// Bundled from ./assets/earth.glb by Next's static asset handling.
const EARTH_URL = new URL("./assets/earth.glb", import.meta.url).href;
const GLOBE_RADIUS = 2.2;
const MIN_DISTANCE = 2.45;
const MAX_DISTANCE = 11;
// VYRAL's community is concentrated in Uganda; start zoomed in on East Africa.
const UGANDA = { lat: 1.37, lng: 32.29 };

function readPalette(): Palette {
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
    light,
  };
}

// Matches earth.glb's UV orientation: north is +Y, and east/west follow the
// globe's actual texture (verified against land/ocean landmarks).
function latLngToVector3(lat: number, lng: number, radius: number) {
  const latRad = lat * (Math.PI / 180);
  const lngRad = lng * (Math.PI / 180);
  const cosLat = Math.cos(latRad);
  return new THREE.Vector3(
    -radius * cosLat * Math.cos(lngRad),
    radius * Math.sin(latRad),
    -radius * cosLat * Math.sin(lngRad)
  );
}

// The discovery API does not expose stored coordinates, so each discoverable
// identity gets a stable spot within Uganda derived from its id.
function seededLatLng(id: string): { lat: number; lng: number } {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  const lat = UGANDA.lat + (((hash % 1000) / 1000) * 2 - 1) * 2.4;
  const lng = UGANDA.lng + ((((Math.floor(hash / 1000)) % 1000) / 1000) * 2 - 1) * 3.2;
  return { lat, lng };
}

const INITIAL_CAMERA = latLngToVector3(UGANDA.lat, UGANDA.lng, 3.55)
  .add(new THREE.Vector3(0, 0.35, 0))
  .toArray() as [number, number, number];

export default function GlobeScene({
  nodes,
  center,
  paused,
  focusNodeId,
  onSelect,
  onReady,
}: {
  nodes: ExploreNode[];
  center: GlobeCenter | null;
  paused: boolean;
  focusNodeId: string | null;
  onSelect: (n: ExploreNode) => void;
  onReady?: () => void;
}) {
  const [palette, setPalette] = useState<Palette>({
    background: "#07080a",
    accent: "#e11d2e",
    secondary: "#d6b36a",
    muted: "#31343a",
    foreground: "#eef1f4",
    light: false,
  });

  useEffect(() => {
    const update = () => setPalette(readPalette());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-mode", "data-theme", "style"],
    });
    return () => observer.disconnect();
  }, []);

  const zoomRef = useRef<((factor: number) => void) | null>(null);

  return (
    <div className="absolute inset-0">
      <Canvas
        camera={{ position: INITIAL_CAMERA, fov: 45 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: false }}
      >
        <color attach="background" args={[palette.background]} />
        <fog attach="fog" args={[palette.background, 11, 30]} />
        <ambientLight intensity={palette.light ? 1.15 : 0.6} />
        <directionalLight position={[6, 4, 6]} intensity={palette.light ? 1.5 : 2.4} color="#ffffff" />
        <pointLight position={[-6, -2, -4]} intensity={palette.light ? 0.5 : 1.1} color={palette.secondary} />
        <Stars
          radius={80}
          depth={40}
          count={palette.light ? 900 : 1800}
          factor={2}
          saturation={0}
          fade
          speed={paused ? 0 : 0.2}
        />

        <Suspense fallback={<LoadingGlobe palette={palette} />}>
          <Globe
            nodes={nodes}
            center={center}
            focusNodeId={focusNodeId}
            onSelect={onSelect}
            onReady={onReady}
            palette={palette}
          />
        </Suspense>

        <OrbitControls
          enablePan={false}
          enableZoom
          enableRotate
          minDistance={MIN_DISTANCE}
          maxDistance={MAX_DISTANCE}
          autoRotate={false}
          enableDamping
          dampingFactor={0.07}
          zoomSpeed={1.2}
        />
        <ZoomController onRegister={(fn) => { zoomRef.current = fn; }} />
      </Canvas>

      <div className="absolute z-10 left-5 bottom-28 md:left-7 md:bottom-28 flex flex-col gap-2">
        <button
          type="button"
          className="vy-icon-btn"
          aria-label="Zoom in"
          title="Zoom in"
          onClick={() => zoomRef.current?.(0.78)}
        >
          <Plus size={17} />
        </button>
        <button
          type="button"
          className="vy-icon-btn"
          aria-label="Zoom out"
          title="Zoom out"
          onClick={() => zoomRef.current?.(1.28)}
        >
          <Minus size={17} />
        </button>
      </div>
    </div>
  );
}

function ZoomController({ onRegister }: { onRegister: (fn: (factor: number) => void) => void }) {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    onRegister((factor) => {
      const distance = THREE.MathUtils.clamp(camera.position.length() * factor, MIN_DISTANCE, MAX_DISTANCE);
      camera.position.setLength(distance);
      camera.updateProjectionMatrix();
    });
  }, [camera, onRegister]);
  return null;
}

function LoadingGlobe({ palette }: { palette: Palette }) {
  return (
    <Html center style={{ pointerEvents: "none" }}>
      <div
        className="vy-panel vy-chamfer px-5 py-3 text-xs whitespace-nowrap"
        style={{ background: palette.light ? "rgba(255,255,255,.9)" : "rgba(0,0,0,.7)", color: palette.foreground }}
      >
        Loading Earth…
      </div>
    </Html>
  );
}

function shortestAngle(from: number, to: number) {
  let delta = (to - from + Math.PI) % (Math.PI * 2);
  if (delta < 0) delta += Math.PI * 2;
  return delta - Math.PI;
}

function Globe({
  nodes,
  center,
  focusNodeId,
  onSelect,
  onReady,
  palette,
}: {
  nodes: ExploreNode[];
  center: GlobeCenter | null;
  focusNodeId: string | null;
  onSelect: (n: ExploreNode) => void;
  onReady?: () => void;
  palette: Palette;
}) {
  const globeRef = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera);
  const focusTarget = useMemo(() => {
    if (!focusNodeId) return null;
    if (focusNodeId === "you") {
      if (!center) return null;
      const v = latLngToVector3(center.lat, center.lng, GLOBE_RADIUS);
      return Math.atan2(v.x, v.z);
    }
    const node = nodes.find((n) => n.id === focusNodeId);
    if (!node) return null;
    const { lat, lng } = seededLatLng(node.id);
    const v = latLngToVector3(lat, lng, GLOBE_RADIUS);
    return Math.atan2(v.x, v.z);
  }, [focusNodeId, nodes, center]);

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  // When a person is located, gently spin the globe so their pin faces the viewer.
  useFrame((_, delta) => {
    if (!globeRef.current || focusTarget === null) return;
    const camAz = Math.atan2(camera.position.x, camera.position.z);
    const desired = camAz - focusTarget;
    const step = shortestAngle(globeRef.current.rotation.y, desired);
    globeRef.current.rotation.y += step * Math.min(1, delta * 4.5);
  });

  return (
    <group ref={globeRef}>
      <group rotation={[0, 0, Math.PI / 2]}>
        <EarthModelErrorBoundary fallback={<ProceduralEarth />}>
          <EarthModel />
        </EarthModelErrorBoundary>
      </group>
      {nodes.map((node) => (
        <UserMarker key={node.id} node={node} onSelect={onSelect} palette={palette} />
      ))}
      {center && <YouMarker center={center} palette={palette} />}
    </group>
  );
}

function normalizeEarthModel(scene: THREE.Group) {
  scene.updateMatrixWorld(true);
  const normalized = new THREE.Group();
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geometry = obj.geometry.clone();
    geometry.applyMatrix4(obj.matrixWorld);
    const material = Array.isArray(obj.material)
      ? obj.material.map((m) => m.clone())
      : obj.material.clone();
    normalized.add(new THREE.Mesh(geometry, material));
  });

  const box = new THREE.Box3().setFromObject(normalized);
  const size = box.getSize(new THREE.Vector3());
  const mid = box.getCenter(new THREE.Vector3());
  normalized.position.sub(mid);
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  normalized.scale.setScalar((GLOBE_RADIUS * 2) / maxDim);
  return normalized;
}

function EarthModel() {
  const { scene } = useGLTF(EARTH_URL);
  const model = useMemo(() => normalizeEarthModel(scene), [scene]);
  return (
    <group>
      <primitive object={model} />
      <mesh>
        <sphereGeometry args={[GLOBE_RADIUS * 1.025, 48, 48]} />
        <meshBasicMaterial color="#7ec8ff" transparent opacity={0.055} side={THREE.FrontSide} />
      </mesh>
    </group>
  );
}

function ProceduralEarth() {
  return (
    <mesh>
      <sphereGeometry args={[GLOBE_RADIUS, 48, 48]} />
      <meshStandardMaterial color="#14324a" emissive="#0a1c2c" emissiveIntensity={0.4} roughness={0.75} metalness={0.1} />
    </mesh>
  );
}

class EarthModelErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function UserMarker({
  node,
  onSelect,
  palette,
}: {
  node: ExploreNode;
  onSelect: (n: ExploreNode) => void;
  palette: Palette;
}) {
  const [hovered, setHovered] = useState(false);
  const camera = useThree((s) => s.camera);
  const { lat, lng } = useMemo(() => seededLatLng(node.id), [node.id]);
  const surface = useMemo(() => latLngToVector3(lat, lng, GLOBE_RADIUS), [lat, lng]);
  const normal = useMemo(() => surface.clone().normalize(), [surface]);
  const tip = useMemo(() => surface.clone().add(normal.clone().multiplyScalar(0.16)), [surface, normal]);
  const color = node.accentColor || palette.accent;

  // Ignore pins on the far side of the globe so they can't be tapped through Earth.
  const isFacingViewer = (parent: THREE.Object3D | null) => {
    if (!parent) return true;
    const worldSurface = surface.clone().applyMatrix4(parent.matrixWorld);
    const worldNormal = normal.clone().transformDirection(parent.matrixWorld);
    const toCamera = camera.position.clone().sub(worldSurface).normalize();
    return worldNormal.dot(toCamera) > 0.02;
  };

  return (
    <group>
      <Line points={[surface, tip]} color={color} lineWidth={1.4} transparent opacity={0.8} />
      <mesh
        position={surface}
        onPointerOver={(e) => {
          if (!isFacingViewer(e.eventObject.parent)) return;
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "";
        }}
        onClick={(e) => {
          if (!isFacingViewer(e.eventObject.parent)) return;
          e.stopPropagation();
          onSelect(node);
        }}
        scale={hovered ? 1.35 : 1}
      >
        <sphereGeometry args={[0.038, 16, 16]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hovered ? 1.2 : 0.5}
          roughness={0.25}
          metalness={0.4}
        />
      </mesh>
      <mesh
        position={tip}
        onPointerOver={(e) => {
          if (!isFacingViewer(e.eventObject.parent)) return;
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "";
        }}
        onClick={(e) => {
          if (!isFacingViewer(e.eventObject.parent)) return;
          e.stopPropagation();
          onSelect(node);
        }}
        scale={hovered ? 1.4 : 1}
      >
        <sphereGeometry args={[0.052, 18, 18]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hovered ? 1.3 : 0.6}
          roughness={0.2}
          metalness={0.35}
        />
      </mesh>
      {hovered && (
        <Html position={tip} center distanceFactor={8} style={{ pointerEvents: "none" }}>
          <div
            className="px-2 py-1 border text-[10px] whitespace-nowrap"
            style={{
              background: palette.light ? "rgba(255,255,255,.94)" : "rgba(0,0,0,.82)",
              borderColor: palette.muted,
              color: palette.foreground,
            }}
          >
            <span className="font-semibold">{node.displayName}</span>
            <span className="opacity-60"> @{node.username}</span>
          </div>
        </Html>
      )}
    </group>
  );
}

function YouMarker({ center, palette }: { center: GlobeCenter; palette: Palette }) {
  const surface = useMemo(
    () => latLngToVector3(center.lat, center.lng, GLOBE_RADIUS),
    [center.lat, center.lng]
  );
  const normal = useMemo(() => surface.clone().normalize(), [surface]);
  const tip = useMemo(() => surface.clone().add(normal.clone().multiplyScalar(0.28)), [surface, normal]);
  const ringQuat = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal),
    [normal]
  );
  const ringRef = useRef<THREE.Mesh>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const camera = useThree((s) => s.camera);

  useFrame((state) => {
    if (ringRef.current) {
      const s = 1 + Math.sin(state.clock.elapsedTime * 2.2) * 0.22;
      ringRef.current.scale.setScalar(s);
      (ringRef.current.material as THREE.MeshBasicMaterial).opacity = 0.55 - (s - 1) * 0.7;
    }
    if (labelRef.current && ringRef.current?.parent) {
      const worldSurface = surface.clone().applyMatrix4(ringRef.current.parent.matrixWorld);
      const worldNormal = normal.clone().transformDirection(ringRef.current.parent.matrixWorld);
      const toCamera = camera.position.clone().sub(worldSurface).normalize();
      labelRef.current.style.opacity = worldNormal.dot(toCamera) > 0.02 ? "1" : "0";
    }
  });

  return (
    <group>
      <Line points={[surface, tip]} color={palette.accent} lineWidth={2} transparent opacity={0.95} />
      <mesh position={tip}>
        <sphereGeometry args={[0.065, 18, 18]} />
        <meshStandardMaterial
          color={palette.accent}
          emissive={palette.accent}
          emissiveIntensity={1.3}
          roughness={0.2}
          metalness={0.35}
        />
      </mesh>
      <mesh
        ref={ringRef}
        position={surface.clone().add(normal.clone().multiplyScalar(0.012))}
        quaternion={ringQuat}
      >
        <ringGeometry args={[0.045, 0.07, 32]} />
        <meshBasicMaterial color={palette.accent} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
      <Html position={tip} center distanceFactor={8} style={{ pointerEvents: "none" }}>
        <div
          ref={labelRef}
          className="px-2 py-1.5 border text-center min-w-[92px]"
          style={{
            background: palette.light ? "rgba(255,255,255,.92)" : "rgba(0,0,0,.76)",
            borderColor: palette.accent,
            color: palette.foreground,
          }}
        >
          <div className="text-[9px] uppercase tracking-[.18em]" style={{ color: palette.secondary }}>
            You
          </div>
          <div className="text-[10px] font-semibold mt-0.5">{center.displayName}</div>
        </div>
      </Html>
    </group>
  );
}

useGLTF.preload(EARTH_URL);
