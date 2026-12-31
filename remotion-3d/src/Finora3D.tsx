import React, { useEffect, useMemo, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  cancelRender,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import COPY from "./copy.json";

export type Finora3DCaption = { text: string; startMs: number; endMs: number };

export type Finora3DWorld = "table" | "pages" | "tablet" | "cta";

export type Finora3DBeat = {
  id: string;
  world: Finora3DWorld;
  shot: string;
  startFrame: number;
  durationInFrames: number;
};

export type Finora3DProps = {
  voiceFiles?: string[];
  music?: string;
  mix?: string;
  captions?: Finora3DCaption[];
  beats?: Finora3DBeat[];
  frameOverride?: number;
};

export const FINORA_3D_FRAMES = 900;
export const finoraDefaultProps: Finora3DProps = {
  voiceFiles: [],
  captions: [],
  beats: [],
  mix: "",
};

export const FINORA_DEFAULT_BEATS: Finora3DBeat[] = [
  { id: "table-1", world: "table", shot: "cover", startFrame: 0, durationInFrames: 64 },
  { id: "table-2", world: "table", shot: "claim", startFrame: 64, durationInFrames: 64 },
  { id: "table-3", world: "table", shot: "earn", startFrame: 128, durationInFrames: 68 },
  { id: "pages-1", world: "pages", shot: "income", startFrame: 196, durationInFrames: 66 },
  { id: "pages-2", world: "pages", shot: "expenses", startFrame: 262, durationInFrames: 66 },
  { id: "pages-3", world: "pages", shot: "leftover", startFrame: 328, durationInFrames: 68 },
  { id: "pages-4", world: "pages", shot: "together", startFrame: 396, durationInFrames: 64 },
  { id: "tablet-1", world: "tablet", shot: "january", startFrame: 460, durationInFrames: 66 },
  { id: "tablet-2", world: "tablet", shot: "budget", startFrame: 526, durationInFrames: 64 },
  { id: "tablet-3", world: "tablet", shot: "april", startFrame: 590, durationInFrames: 66 },
  { id: "tablet-4", world: "tablet", shot: "meeting", startFrame: 656, durationInFrames: 68 },
  { id: "cta-1", world: "cta", shot: "button", startFrame: 724, durationInFrames: 58 },
  { id: "cta-2", world: "cta", shot: "bio", startFrame: 782, durationInFrames: 58 },
  { id: "cta-3", world: "cta", shot: "follow", startFrame: 840, durationInFrames: 60 },
];

export function resolveFinoraBeats(beats?: Finora3DBeat[]): Finora3DBeat[] {
  return beats && beats.length > 0 ? beats : FINORA_DEFAULT_BEATS;
}

type WorldRange = { world: Finora3DWorld; startFrame: number; endFrame: number };

const WORLD_ORDER: Finora3DWorld[] = ["table", "pages", "tablet", "cta"];

function buildWorldRanges(beats: Finora3DBeat[]): WorldRange[] {
  return WORLD_ORDER.map((world) => {
    const worldBeats = beats.filter((beat) => beat.world === world);
    const first = worldBeats[0];
    const last = worldBeats[worldBeats.length - 1];
    if (!first || !last) {
      return { world, startFrame: 0, endFrame: 0 };
    }
    return { world, startFrame: first.startFrame, endFrame: last.startFrame + last.durationInFrames };
  });
}

function activeBeatAt(beats: Finora3DBeat[], frame: number): Finora3DBeat {
  return (
    beats.find((beat) => frame >= beat.startFrame && frame < beat.startFrame + beat.durationInFrames) ??
    beats[beats.length - 1]
  );
}

const FPS = 30;
const W = 1080;
const H = 1920;
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const P = {
  forest: "#0A211A",
  forestDeep: "#05120E",
  pine: "#143F33",
  teal: "#3C9C86",
  gold: "#E6B56E",
  goldSoft: "#F4D7A5",
  cream: "#F7F1E5",
  paper: "#FBF7F0",
  ink: "#13241D",
  copper: "#C8744F",
  night: "#030B09",
};

const TEXTURE_FILES = [
  "cover.png",
  "page-07.png",
  "page-14.png",
  "page-23.png",
  "tablet-jan.png",
] as const;

const TEX_KEYS = {
  cover: "cover.png",
  p07: "page-07.png",
  p14: "page-14.png",
  p23: "page-23.png",
  jan: "tablet-jan.png",
} as const;

type TextureMap = Record<string, THREE.Texture>;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function sp(frame: number, delay = 0, damping = 16, stiffness = 110): number {
  return spring({
    frame: Math.max(0, frame - delay),
    fps: FPS,
    config: { damping, mass: 0.9, stiffness },
  });
}

function useTextureMap(): TextureMap | null {
  const [textures, setTextures] = useState<TextureMap | null>(null);
  const handle = useMemo(
    () => delayRender("Loading planner textures", { timeoutInMilliseconds: 60000 }),
    [],
  );
  useEffect(() => {
    let alive = true;
    const loader = new THREE.TextureLoader();
    Promise.all(
      TEXTURE_FILES.map(async (file) => {
        const texture = await loader.loadAsync(staticFile(`reels/scoreboard3d/${file}`));
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        return [file, texture] as const;
      }),
    )
      .then((entries) => {
        if (!alive) {
          return;
        }
        setTextures(Object.fromEntries(entries));
        continueRender(handle);
      })
      .catch((error) => {
        if (alive) {
          cancelRender(error instanceof Error ? error : new Error(String(error)));
        }
      });
    return () => {
      alive = false;
    };
  }, [handle]);
  return textures;
}

function TexturePlane({
  texture,
  width,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  opacity = 1,
  emissive = 0.34,
}: {
  texture: THREE.Texture;
  width: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  opacity?: number;
  emissive?: number;
}) {
  const image = texture.image as { width?: number; height?: number } | undefined;
  const aspect = image?.width && image?.height ? image.height / image.width : 1.3;
  const height = width * aspect;
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial
        map={texture}
        emissiveMap={texture}
        emissive="#ffffff"
        emissiveIntensity={emissive}
        transparent={opacity < 1}
        opacity={opacity}
        roughness={0.72}
        metalness={0.02}
        toneMapped={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

type CameraShot = {
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
  push: number;
  driftX?: number;
  driftY?: number;
};

const DEFAULT_CAMERA: CameraShot = {
  x: 0.15,
  y: 1.15,
  z: 7.1,
  lookX: 0.05,
  lookY: -0.28,
  push: 0.5,
  driftX: -0.1,
};

const SHOT_CAMERA: Record<string, CameraShot> = {
  cover: DEFAULT_CAMERA,
  claim: { x: -0.22, y: 0.72, z: 5.45, lookX: 0.14, lookY: -0.22, push: 0.3, driftX: 0.18, driftY: -0.05 },
  earn: { x: 0.88, y: 0.38, z: 4.75, lookX: 1.18, lookY: -0.58, push: 0.25, driftX: -0.18, driftY: -0.03 },
  income: { x: -0.6, y: 0.28, z: 5.65, lookX: -0.86, lookY: -0.45, push: 0.25, driftX: -0.14, driftY: -0.04 },
  expenses: { x: 0.6, y: 0.28, z: 5.65, lookX: 0.86, lookY: -0.45, push: 0.25, driftX: 0.14, driftY: -0.04 },
  leftover: { x: 0.0, y: 0.14, z: 5.9, lookX: 0.0, lookY: -0.4, push: 0.3, driftX: 0.08, driftY: -0.05 },
  together: { x: 0.0, y: 0.4, z: 6.55, lookX: 0.0, lookY: -0.38, push: 0.35, driftX: -0.12, driftY: -0.04 },
  january: { x: 0.24, y: 0.52, z: 5.9, lookX: 0.05, lookY: -0.32, push: 0.25, driftX: -0.1, driftY: -0.05 },
  budget: { x: -0.34, y: 0.36, z: 5.1, lookX: -0.14, lookY: -0.38, push: 0.3, driftX: 0.12, driftY: -0.04 },
  april: { x: 0.45, y: 0.48, z: 5.05, lookX: 0.1, lookY: -0.34, push: 0.25, driftX: -0.2, driftY: -0.05 },
  meeting: { x: -0.2, y: 0.22, z: 5.4, lookX: 0.0, lookY: -0.4, push: 0.35, driftX: 0.16, driftY: -0.04 },
  button: { x: 0.1, y: 0.45, z: 5.7, lookX: 0.0, lookY: 0.08, push: 0.25, driftX: -0.1, driftY: -0.03 },
  bio: { x: -0.18, y: 0.38, z: 5.2, lookX: 0.02, lookY: 0.1, push: 0.3, driftX: 0.12, driftY: -0.02 },
  follow: { x: 0.04, y: 0.4, z: 5.0, lookX: 0.0, lookY: 0.06, push: -0.55, driftX: 0.04, driftY: 0.02 },
};

const CameraRig: React.FC<{ frame: number; beat: Finora3DBeat }> = ({ frame, beat }) => {
  const { camera } = useThree();
  const shot = SHOT_CAMERA[beat.shot] ?? DEFAULT_CAMERA;
  const span = Math.min(beat.durationInFrames, 72);
  const progress = clamp01((frame - beat.startFrame) / Math.max(span, 1));
  const x = shot.x + (shot.driftX ?? 0) * progress;
  const y = shot.y + (shot.driftY ?? 0) * progress;
  const z = shot.z - shot.push * progress;
  camera.position.set(x, y, z);
  camera.lookAt(shot.lookX, shot.lookY, 0);
  camera.updateProjectionMatrix();
  return null;
};

const WarmLamp: React.FC<{ frame: number }> = ({ frame }) => {
  const glow = 0.5 + 0.5 * Math.sin(frame / 22);
  return (
    <group position={[-2.35, -0.55, -0.9]}>
      <mesh position={[0, -0.55, 0]}>
        <cylinderGeometry args={[0.34, 0.42, 0.1, 32]} />
        <meshStandardMaterial color={P.gold} metalness={0.82} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.045, 0.055, 1.35, 20]} />
        <meshStandardMaterial color="#7A5A35" metalness={0.72} roughness={0.34} />
      </mesh>
      <mesh position={[0.12, 0.92, 0.08]} rotation={[0, 0, -0.2]}>
        <cylinderGeometry args={[0.24, 0.62, 0.58, 40, 1, true]} />
        <meshStandardMaterial
          color={P.gold}
          emissive={P.gold}
          emissiveIntensity={0.55 + glow * 0.15}
          metalness={0.3}
          roughness={0.45}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0.26, 0.78, 0.17]}>
        <sphereGeometry args={[0.16, 24, 24]} />
        <meshBasicMaterial color="#FFE2B0" />
      </mesh>
      <pointLight position={[0.35, 0.72, 0.45]} intensity={42} distance={9} color="#FFD49A" />
    </group>
  );
};

const FloatingCoin: React.FC<{
  position: [number, number, number];
  scale?: number;
  frame: number;
  phase?: number;
  metal?: string;
}> = ({ position, scale = 1, frame, phase = 0, metal = P.gold }) => {
  const bob = Math.sin((frame + phase) / 18) * 0.08;
  return (
    <group position={[position[0], position[1] + bob, position[2]]} rotation={[1.1, (frame + phase) / 38, 0.25]}>
      <mesh scale={scale}>
        <cylinderGeometry args={[0.18, 0.18, 0.045, 40]} />
        <meshStandardMaterial color={metal} metalness={0.88} roughness={0.2} emissive={metal} emissiveIntensity={0.12} />
      </mesh>
      <mesh scale={scale} position={[0, 0.024, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.006, 40]} />
        <meshStandardMaterial color={P.goldSoft} metalness={0.9} roughness={0.16} />
      </mesh>
    </group>
  );
};

const Sparkles: React.FC<{ frame: number; seed?: number; radius?: number; count?: number }> = ({
  frame,
  seed = 0,
  radius = 4.2,
  count = 26,
}) => {
  const items = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i * 2.399 + seed * 0.7) % 6.283;
        const r = radius * (0.55 + ((i * 37 + seed * 11) % 45) / 100);
        return {
          x: Math.cos(a) * r,
          y: ((i * 53 + seed * 17) % 600) / 100 - 3,
          z: Math.sin(a) * r * 0.32 - 2.0,
          s: 0.025 + ((i * 13) % 7) * 0.008,
          phase: i * 1.7,
        };
      }),
    [count, radius, seed],
  );
  return (
    <group>
      {items.map((item, index) => {
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(frame / 24 + item.phase));
        return (
          <mesh key={index} position={[item.x, item.y + Math.sin(frame / 30 + item.phase) * 0.1, item.z]}>
            <sphereGeometry args={[item.s * twinkle, 10, 10]} />
            <meshBasicMaterial color={index % 4 === 0 ? "#FFF4D9" : P.goldSoft} transparent opacity={0.45 + twinkle * 0.5} />
          </mesh>
        );
      })}
    </group>
  );
};

const Bokeh: React.FC<{ frame: number; count?: number }> = ({ frame, count = 16 }) => {
  const items = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const x = ((i * 53) % 100) / 100 * 6.2 - 3.1;
        const y = ((i * 29 + 17) % 100) / 100 * 4.2 - 2.1;
        const z = -2.3 - ((i * 19) % 10) / 10 * 1.1;
        const size = 0.1 + ((i * 11) % 7) * 0.038;
        const tone = i % 3 === 0 ? P.teal : i % 3 === 1 ? P.gold : P.goldSoft;
        return { x, y, z, size, tone, phase: i * 1.37, opacity: 0.08 + ((i * 7) % 5) * 0.028 };
      }),
    [count],
  );
  return (
    <group>
      {items.map((item, index) => (
        <mesh
          key={index}
          position={[
            item.x + Math.sin(frame / 54 + item.phase) * 0.1,
            item.y + Math.cos(frame / 61 + item.phase) * 0.07,
            item.z,
          ]}
        >
          <circleGeometry args={[item.size, 36]} />
          <meshBasicMaterial color={item.tone} transparent opacity={item.opacity} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
};

const SceneOne: React.FC<{ textures: TextureMap; frame: number; beat: Finora3DBeat; local: number }> = ({
  textures,
  frame,
  beat,
  local,
}) => {
  const first = beat.shot === "cover";
  const earn = beat.shot === "earn";
  const enter = sp(local, 0, 18);
  const bookScale = first ? interpolate(enter, [0, 1], [0.82, 1], CLAMP) : interpolate(enter, [0, 1], [0.985, 1], CLAMP);
  const rotate = first ? interpolate(enter, [0, 1], [-0.28, 0], CLAMP) : interpolate(enter, [0, 1], [-0.06, 0], CLAMP);
  return (
    <group position={[0, -0.26, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.14, 0]}>
        <planeGeometry args={[16, 16]} />
        <meshStandardMaterial color="#1C140F" roughness={0.72} metalness={0.18} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.3, -1.128, 0.15]}>
        <circleGeometry args={[3.25, 64]} />
        <meshStandardMaterial color="#32241A" roughness={0.9} metalness={0.02} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.3, -1.125, 0.15]}>
        <ringGeometry args={[3.1, 3.18, 96]} />
        <meshStandardMaterial color={P.gold} metalness={0.7} roughness={0.35} emissive={P.gold} emissiveIntensity={0.08} />
      </mesh>
      <group position={[0.15, 0.02, 0.45]} rotation={[0.04, rotate, 0.03]} scale={bookScale}>
        <mesh position={[0, 0, -0.12]}>
          <boxGeometry args={[1.9, 2.44, 0.16]} />
          <meshStandardMaterial color="#17382E" roughness={0.55} metalness={0.15} />
        </mesh>
        <TexturePlane texture={textures[TEX_KEYS.cover]} width={1.82} position={[0, 0, -0.034]} />
        <mesh position={[0.93, 0.12, -0.02]}>
          <boxGeometry args={[0.035, 2.3, 0.18]} />
          <meshStandardMaterial color={P.gold} metalness={0.8} roughness={0.28} />
        </mesh>
      </group>
      <group
        position={[1.72, -0.42 + (earn ? 0.08 : 0), -0.52 + (earn ? 0.14 : 0)]}
        rotation={[0.08, -0.34 + (earn ? 0.28 : 0), -0.08]}
        scale={bookScale}
      >
        <mesh position={[0, 0, -0.06]}>
          <boxGeometry args={[1.3, 1.74, 0.06]} />
          <meshStandardMaterial color="#F4EBDB" roughness={0.68} metalness={0.04} />
        </mesh>
        <TexturePlane texture={textures[TEX_KEYS.p07]} width={1.2} position={[0, 0, 0]} />
      </group>
      <WarmLamp frame={frame} />
      <FloatingCoin position={[-1.55, -0.84, 0.85]} frame={frame} phase={14} scale={0.9} />
      <FloatingCoin position={[1.35, -0.88, 0.95]} frame={frame} phase={46} scale={0.72} />
      <FloatingCoin position={[0.9, -0.35, 1.5]} frame={frame} phase={90} scale={0.55} metal={P.goldSoft} />
      <Sparkles frame={frame} seed={1} radius={4.4} count={24} />
    </group>
  );
};

const SceneTwo: React.FC<{ textures: TextureMap; frame: number; beat: Finora3DBeat; local: number }> = ({
  textures,
  frame,
  beat,
  local,
}) => {
  const first = beat.shot === "income";
  const enter = sp(local, 0, 18);
  const spread = first ? interpolate(enter, [0, 1], [0.78, 1], CLAMP) : interpolate(enter, [0, 1], [1.015, 1], CLAMP);
  const leftRot = first ? interpolate(enter, [0, 1], [-0.38, 0.16], CLAMP) : interpolate(enter, [0, 1], [0.185, 0.16], CLAMP);
  const rightRot = first ? interpolate(enter, [0, 1], [0.38, -0.16], CLAMP) : interpolate(enter, [0, 1], [-0.185, -0.16], CLAMP);
  const penActive = beat.shot === "leftover" || beat.shot === "together";
  const penProgress = penActive ? clamp01((local - 2) / Math.max(beat.durationInFrames - 8, 1)) : 0;
  const penX = penActive ? interpolate(penProgress, [0, 1], [1.2, -0.55], CLAMP) : 3.2;
  const penLift = penActive ? Math.sin(penProgress * Math.PI) * 0.18 : 0.1;
  const pageAspect = (texture: THREE.Texture) => {
    const image = texture.image as { width?: number; height?: number } | undefined;
    return image?.width && image?.height ? image.height / image.width : 1.29;
  };
  const pageH = 2.0 * pageAspect(textures[TEX_KEYS.p07]);
  return (
    <group position={[0, -0.52, 0]} scale={spread}>
      <group position={[-1.04, 0, 0.12]} rotation={[0.06, leftRot, 0.025]}>
        <mesh position={[0, 0, -0.06]}>
          <boxGeometry args={[2.08, pageH + 0.12, 0.08]} />
          <meshStandardMaterial color="#E9DDCB" roughness={0.8} metalness={0.02} />
        </mesh>
        <TexturePlane texture={textures[TEX_KEYS.p07]} width={2.0} position={[0, 0, 0]} />
      </group>
      <group position={[1.04, 0, 0.02]} rotation={[0.06, rightRot, -0.025]}>
        <mesh position={[0, 0, -0.06]}>
          <boxGeometry args={[2.08, pageH + 0.12, 0.08]} />
          <meshStandardMaterial color="#E9DDCB" roughness={0.8} metalness={0.02} />
        </mesh>
        <TexturePlane texture={textures[TEX_KEYS.p14]} width={2.0} position={[0, 0, 0]} />
      </group>
      <mesh position={[0, 0, -0.11]}>
        <boxGeometry args={[0.2, pageH + 0.14, 0.12]} />
        <meshStandardMaterial color="#1C3B30" roughness={0.55} metalness={0.2} />
      </mesh>
      <group position={[penX, -pageH / 2 + 0.25 + penLift, 0.34]} rotation={[0.1, 0, 1.12]}>
        <mesh>
          <cylinderGeometry args={[0.038, 0.038, 2.15, 24]} />
          <meshStandardMaterial color={P.gold} metalness={0.9} roughness={0.2} emissive={P.gold} emissiveIntensity={0.12} />
        </mesh>
        <mesh position={[0, 1.1, 0]}>
          <coneGeometry args={[0.038, 0.18, 24]} />
          <meshStandardMaterial color={P.goldSoft} metalness={0.9} roughness={0.16} />
        </mesh>
      </group>
      <pointLight position={[0, 0.7, 2.2]} intensity={16} distance={7} color="#FFE4BC" />
      <FloatingCoin position={[-2.35, -0.95, 0.6]} frame={frame} phase={22} scale={0.64} />
      <FloatingCoin position={[2.3, -0.72, 0.45]} frame={frame} phase={67} scale={0.7} />
      <Sparkles frame={frame} seed={2} radius={4.1} count={22} />
    </group>
  );
};

const SceneThree: React.FC<{ textures: TextureMap; frame: number; beat: Finora3DBeat; local: number }> = ({
  textures,
  frame,
  beat,
  local,
}) => {
  const enter = sp(local, 0, 18);
  const orbit = frame / 310;
  const baseYaw =
    beat.shot === "january" ? -0.16 : beat.shot === "budget" ? -0.06 : beat.shot === "april" ? 0.1 : 0.18;
  const basePitch = beat.shot === "april" ? 0.08 : beat.shot === "meeting" ? 0.04 : 0.05;
  const yaw = interpolate(enter, [0, 1], [baseYaw - 0.32, baseYaw], CLAMP) + Math.sin(local / 52) * 0.035;
  const pitch = interpolate(enter, [0, 1], [basePitch + 0.12, basePitch], CLAMP) + Math.sin(frame / 70) * 0.01;
  const scale = interpolate(enter, [0, 1], [0.86, 1], CLAMP);
  const activeTexture =
    beat.shot === "april" || beat.shot === "meeting" ? textures[TEX_KEYS.p23] : textures[TEX_KEYS.jan];
  const opacity = interpolate(local, [0, 5], [0.25, 1], CLAMP);
  const glow = 0.5 + 0.5 * Math.sin(local / 18);
  return (
    <group position={[0, -0.34, 0]}>
      <group rotation={[pitch, yaw, 0.015]} scale={scale}>
        <mesh position={[0, 0, -0.13]}>
          <boxGeometry args={[2.68, 3.6, 0.16]} />
          <meshStandardMaterial color="#08110F" metalness={0.72} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, -0.215]}>
          <boxGeometry args={[2.82, 3.74, 0.035]} />
          <meshStandardMaterial color={P.gold} metalness={0.86} roughness={0.22} emissive={P.gold} emissiveIntensity={0.12} />
        </mesh>
        <mesh position={[0, 0, -0.035]}>
          <boxGeometry args={[2.5, 3.42, 0.02]} />
          <meshStandardMaterial color="#030806" roughness={0.32} metalness={0.4} />
        </mesh>
        <TexturePlane texture={activeTexture} width={2.3} position={[0, 0, -0.018]} opacity={opacity} emissive={0.46} />
      </group>
      <pointLight position={[0, 0.2, 2.8]} intensity={14 + glow * 4} distance={8} color="#D8FFF4" />
      <pointLight position={[-2.4, 1.4, 1.3]} intensity={20} distance={7} color={P.gold} />
      <mesh rotation={[0.1, -0.45, 0.08]} position={[-2.15, 0.3, -0.8]}>
        <torusGeometry args={[1.34, 0.018, 16, 96]} />
        <meshStandardMaterial color={P.gold} metalness={0.85} roughness={0.24} emissive={P.gold} emissiveIntensity={0.12} />
      </mesh>
      <mesh rotation={[0.15, 0.5, -0.12]} position={[2.2, -0.45, -0.9]}>
        <torusGeometry args={[1.07, 0.015, 16, 96]} />
        <meshStandardMaterial color={P.teal} metalness={0.7} roughness={0.26} emissive={P.teal} emissiveIntensity={0.25} />
      </mesh>
      {[0, 1, 2, 3, 4].map((index) => {
        const angle = orbit * Math.PI * 2 + index * 1.257;
        return (
          <group key={index} position={[Math.cos(angle) * 2.4, Math.sin(angle * 1.4) * 1.9, Math.sin(angle) * 1.2 - 0.4]}>
            <mesh>
              <octahedronGeometry args={[0.1 + (index % 2) * 0.035, 0]} />
              <meshStandardMaterial color={index % 2 ? P.teal : P.gold} metalness={0.75} roughness={0.22} emissive={index % 2 ? P.teal : P.gold} emissiveIntensity={0.3} />
            </mesh>
          </group>
        );
      })}
      <Sparkles frame={frame} seed={3} radius={4.4} count={30} />
    </group>
  );
};

const SceneFour: React.FC<{ textures: TextureMap; frame: number; beat: Finora3DBeat; local: number }> = ({
  textures,
  frame,
  beat,
  local,
}) => {
  const first = beat.shot === "button";
  const enter = sp(local, 0, 17);
  const float = Math.sin(local / 28) * 0.07;
  const baseYaw = beat.shot === "button" ? 0.1 : beat.shot === "bio" ? -0.02 : 0.08;
  const yaw = interpolate(enter, [0, 1], [baseYaw - 0.5, baseYaw], CLAMP) + Math.sin(local / 46) * 0.04;
  const tilt = interpolate(enter, [0, 1], [0.22, 0.03], CLAMP);
  const scale = first ? interpolate(enter, [0, 1], [0.66, 0.8], CLAMP) : interpolate(enter, [0, 1], [0.825, 0.8], CLAMP);
  return (
    <group position={[0, 0.08, 0]}>
      <Bokeh frame={frame} />
      <group position={[0, 0.02 + float, 0.1]} rotation={[tilt, yaw, 0.02]} scale={scale}>
        <mesh position={[0, 0, -0.15]}>
          <boxGeometry args={[1.95, 2.5, 0.16]} />
          <meshStandardMaterial color="#12352B" roughness={0.52} metalness={0.24} />
        </mesh>
        <TexturePlane texture={textures[TEX_KEYS.cover]} width={1.86} position={[0, 0, -0.06]} emissive={0.4} />
        <mesh position={[0.94, 0.05, -0.02]}>
          <boxGeometry args={[0.04, 2.38, 0.2]} />
          <meshStandardMaterial color={P.gold} metalness={0.88} roughness={0.24} />
        </mesh>
      </group>
      <mesh position={[0, -0.1, -1.15]} rotation={[0.08, 0.1, 0.35]}>
        <torusGeometry args={[2.2, 0.028, 20, 120]} />
        <meshStandardMaterial color={P.gold} metalness={0.86} roughness={0.25} emissive={P.gold} emissiveIntensity={0.16} />
      </mesh>
      <mesh position={[0.25, 0.05, -1.35]} rotation={[0.2, -0.22, -0.4]}>
        <torusGeometry args={[2.62, 0.014, 16, 120]} />
        <meshStandardMaterial color={P.teal} metalness={0.7} roughness={0.3} emissive={P.teal} emissiveIntensity={0.3} />
      </mesh>
      <FloatingCoin position={[-2.0, 1.2, 0.4]} frame={frame} phase={10} scale={0.85} />
      <FloatingCoin position={[2.05, -0.9, 0.6]} frame={frame} phase={50} scale={0.68} />
      <FloatingCoin position={[1.8, 1.5, -0.4]} frame={frame} phase={95} scale={0.52} metal={P.goldSoft} />
      <Sparkles frame={frame} seed={4} radius={4.8} count={38} />
    </group>
  );
};

const Backdrop: React.FC = () => {
  return (
    <>
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(circle at 18% 10%, rgba(230,181,110,0.30), transparent 36%), radial-gradient(circle at 86% 24%, rgba(60,156,134,0.34), transparent 40%), radial-gradient(circle at 50% 100%, rgba(200,116,79,0.22), transparent 42%), linear-gradient(165deg, #06140F 0%, #0C2B22 48%, #04100C 100%)",
        }}
      />
      <AbsoluteFill
        style={{
          background: "radial-gradient(ellipse at center, transparent 48%, rgba(1,6,4,0.55) 100%)",
        }}
      />
      <svg width="1080" height="1920" style={{ position: "absolute", opacity: 0.08, mixBlendMode: "screen" }}>
        <filter id="finora-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed="7" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#finora-grain)" />
      </svg>
    </>
  );
};

const Tag: React.FC<{ index: string; label: string; frame: number; local: number }> = ({ index, label, frame, local }) => {
  const enter = sp(local, 4, 16);
  return (
    <div
      style={{
        position: "absolute",
        left: 64,
        top: 70,
        display: "flex",
        alignItems: "center",
        gap: 14,
        opacity: interpolate(enter, [0, 1], [0, 1], CLAMP),
        transform: `translateY(${interpolate(enter, [0, 1], [14, 0], CLAMP)}px)`,
      }}
    >
      <span style={{ fontFamily: "Arial, sans-serif", fontSize: 22, fontWeight: 800, letterSpacing: 4, color: P.gold }}>{index}</span>
      <span style={{ width: 38, height: 2, background: P.gold, opacity: 0.7 }} />
      <span style={{ fontFamily: "Arial, sans-serif", fontSize: 20, fontWeight: 700, letterSpacing: 4, color: "rgba(247,241,229,0.82)" }}>{label}</span>
    </div>
  );
};

const KineticTitle: React.FC<{
  lines: string[];
  local: number;
  top?: number;
  size?: number;
  accentIndex?: number;
  delay?: number;
}> = ({ lines, local, top = 138, size = 94, accentIndex = -1, delay = 0 }) => {
  return (
    <div style={{ position: "absolute", left: 64, right: 64, top, display: "flex", flexDirection: "column", gap: 2 }}>
      {lines.map((line, index) => {
        const s = sp(local, delay + index * 6, 17, 120);
        const accent = index === accentIndex;
        return (
          <div
            key={line}
            style={{
              fontFamily: accent ? "Georgia, 'Times New Roman', serif" : "Georgia, 'Times New Roman', serif",
              fontStyle: accent ? "italic" : "normal",
              fontWeight: accent ? 500 : 700,
              fontSize: size,
              lineHeight: 0.98,
              letterSpacing: "-2.5px",
              color: accent ? P.goldSoft : P.cream,
              textShadow: "0 8px 34px rgba(0,0,0,0.45)",
              opacity: interpolate(s, [0, 1], [0, 1], CLAMP),
              transform: `translateY(${interpolate(s, [0, 1], [52, 0], CLAMP)}px)`,
            }}
          >
            {line}
          </div>
        );
      })}
    </div>
  );
};

const Chip: React.FC<{ text: string; local: number; delay: number; bottom: number; left?: number; tone?: "gold" | "teal" }> = ({
  text,
  local,
  delay,
  bottom,
  left = 64,
  tone = "gold",
}) => {
  const s = sp(local, delay, 16);
  const color = tone === "gold" ? P.goldSoft : "#B8EFE2";
  return (
    <div
      style={{
        position: "absolute",
        left,
        bottom,
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "15px 23px",
        borderRadius: 999,
        background: "rgba(4,18,14,0.72)",
        border: `1.5px solid ${tone === "gold" ? "rgba(230,181,110,0.58)" : "rgba(60,156,134,0.62)"}`,
        boxShadow: "0 12px 32px rgba(0,0,0,0.3)",
        backdropFilter: "blur(8px)",
        opacity: interpolate(s, [0, 1], [0, 1], CLAMP),
        transform: `translateY(${interpolate(s, [0, 1], [24, 0], CLAMP)}px)`,
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: 999, background: color, boxShadow: `0 0 16px ${color}` }} />
      <span style={{ fontFamily: "Arial, sans-serif", fontSize: 22, fontWeight: 800, letterSpacing: 2.2, color }}>{text}</span>
    </div>
  );
};

const Scrims: React.FC = () => (
  <>
    <AbsoluteFill
      style={{
        background:
          "linear-gradient(180deg, rgba(3,11,8,0.96) 0%, rgba(3,11,8,0.9) 13%, rgba(3,11,8,0.66) 23%, rgba(3,11,8,0.16) 33%, rgba(3,11,8,0) 42%)",
        pointerEvents: "none",
      }}
    />
    <AbsoluteFill
      style={{
        background:
          "linear-gradient(0deg, rgba(3,11,8,0.98) 0%, rgba(3,11,8,0.94) 18%, rgba(3,11,8,0.72) 26%, rgba(3,11,8,0) 38%)",
        pointerEvents: "none",
      }}
    />
  </>
);

const SceneCopy: React.FC<{ frame: number; captions: Finora3DCaption[]; worlds: WorldRange[] }> = ({
  frame,
  captions,
  worlds,
}) => {
  const globalOpacity = (start: number, end: number) =>
    interpolate(frame, [start, start + 8, end - 8, end], [0, 1, 1, 0], CLAMP);
  const active = captions.find((caption) => {
    const start = (caption.startMs / 1000) * FPS;
    const end = (caption.endMs / 1000) * FPS;
    return frame >= start && frame <= end;
  });
  const worldRange = (world: Finora3DWorld): WorldRange =>
    worlds.find((entry) => entry.world === world) ?? { world, startFrame: 0, endFrame: 0 };
  const tableWorld = worldRange("table");
  const pagesWorld = worldRange("pages");
  const tabletWorld = worldRange("tablet");
  const ctaWorld = worldRange("cta");
  const inWorld = (range: WorldRange) => frame >= range.startFrame && frame < range.endFrame;
  const tableLocal = frame - tableWorld.startFrame;
  const pagesLocal = frame - pagesWorld.startFrame;
  const tabletLocal = frame - tabletWorld.startFrame;
  const ctaLocal = frame - ctaWorld.startFrame;

  return (
    <>
      {inWorld(tableWorld) ? (
        <div style={{ position: "absolute", inset: 0, opacity: globalOpacity(tableWorld.startFrame, tableWorld.endFrame) }}>
          <Tag index={COPY.scenes.table.index} label={COPY.scenes.table.eyebrow} frame={frame} local={tableLocal} />
          <KineticTitle lines={COPY.scenes.table.headline} local={tableLocal} accentIndex={2} top={142} size={97} />
          <div
            style={{
              position: "absolute",
              left: 68,
              top: 450,
              fontFamily: "Arial, sans-serif",
              fontSize: 23,
              fontWeight: 700,
              letterSpacing: 3.5,
              color: "rgba(247,241,229,0.68)",
              opacity: sp(tableLocal, 22, 16),
            }}
          >
            {COPY.scenes.table.meta}
          </div>
          <Chip text={COPY.scenes.table.pill} local={tableLocal} delay={28} bottom={300} />
        </div>
      ) : null}

      {inWorld(pagesWorld) ? (
        <div style={{ position: "absolute", inset: 0, opacity: globalOpacity(pagesWorld.startFrame, pagesWorld.endFrame) }}>
          <Tag index={COPY.scenes.pages.index} label={COPY.scenes.pages.eyebrow} frame={frame} local={pagesLocal} />
          <KineticTitle
            lines={COPY.scenes.pages.headline}
            local={pagesLocal}
            accentIndex={2}
            top={132}
            size={80}
          />
          <Chip text={COPY.scenes.pages.pills[0]} local={pagesLocal} delay={34} bottom={340} />
          <Chip text={COPY.scenes.pages.pills[1]} local={pagesLocal} delay={42} bottom={258} tone="teal" />
        </div>
      ) : null}

      {inWorld(tabletWorld) ? (
        <div style={{ position: "absolute", inset: 0, opacity: globalOpacity(tabletWorld.startFrame, tabletWorld.endFrame) }}>
          <Tag index={COPY.scenes.tablet.index} label={COPY.scenes.tablet.eyebrow} frame={frame} local={tabletLocal} />
          <KineticTitle
            lines={COPY.scenes.tablet.headline}
            local={tabletLocal}
            accentIndex={2}
            top={126}
            size={79}
          />
          <Chip text={COPY.scenes.tablet.pill} local={tabletLocal} delay={26} bottom={318} />
        </div>
      ) : null}

      {inWorld(ctaWorld) ? (
        <div style={{ position: "absolute", inset: 0, opacity: globalOpacity(ctaWorld.startFrame, ctaWorld.endFrame) }}>
          <Tag index={COPY.scenes.cta.index} label={COPY.scenes.cta.eyebrow} frame={frame} local={ctaLocal} />
          <KineticTitle lines={COPY.scenes.cta.headline} local={ctaLocal} accentIndex={2} top={124} size={90} />
          <div
            style={{
              position: "absolute",
              left: 64,
              right: 64,
              bottom: 300,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 16,
              opacity: sp(ctaLocal, 24, 16),
              transform: `translateY(${interpolate(sp(ctaLocal, 24, 16), [0, 1], [28, 0], CLAMP)}px)`,
            }}
          >
            <div
              style={{
                padding: "22px 40px",
                borderRadius: 22,
                background: "linear-gradient(135deg, #F4D7A5 0%, #E6B56E 55%, #C98F4B 100%)",
                boxShadow: "0 16px 44px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.45)",
                fontFamily: "Arial, sans-serif",
                fontSize: 33,
                fontWeight: 900,
                letterSpacing: 1.8,
                color: "#10271F",
              }}
            >
              {COPY.scenes.cta.button}
            </div>
            <div style={{ fontFamily: "Arial, sans-serif", fontSize: 23, fontWeight: 700, letterSpacing: 2.6, color: "rgba(247,241,229,0.8)" }}>
              {COPY.scenes.cta.subline}
            </div>
          </div>
        </div>
      ) : null}

      {active ? (
        <div
          style={{
            position: "absolute",
            left: 70,
            right: 70,
            bottom: 150,
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              maxWidth: 920,
              padding: "14px 26px",
              borderRadius: 18,
              background: "rgba(3,12,9,0.82)",
              border: "1px solid rgba(230,181,110,0.25)",
              fontFamily: "Arial, sans-serif",
              fontSize: 30,
              fontWeight: 700,
              lineHeight: 1.25,
              color: "#FFF8EB",
              textAlign: "center",
              textShadow: "0 2px 12px rgba(0,0,0,0.8)",
            }}
          >
            {active.text}
          </div>
        </div>
      ) : null}
    </>
  );
};

const CutVeil: React.FC<{ frame: number; beats: Finora3DBeat[] }> = ({ frame, beats }) => {
  let opacity = 0;
  for (let index = 1; index < beats.length; index += 1) {
    const at = beats[index].startFrame;
    const worldCut = beats[index].world !== beats[index - 1].world;
    const strength = worldCut ? 0.36 : 0.22;
    opacity = Math.max(opacity, interpolate(frame, [at - 2, at, at + 4], [0, strength, 0], CLAMP));
  }
  return <AbsoluteFill style={{ background: "#020806", opacity, pointerEvents: "none" }} />;
};

export const Finora3D: React.FC<Finora3DProps> = (props) => {
  const timelineFrame = useCurrentFrame();
  const frame = props.frameOverride ?? timelineFrame;
  const textures = useTextureMap();
  const voiceFiles = props.voiceFiles ?? [];
  const captions = props.captions ?? [];
  const musicFile = props.music ?? "";
  const mixFile = props.mix ?? "";
  const beats = resolveFinoraBeats(props.beats);
  const worlds = buildWorldRanges(beats);
  const activeBeat = activeBeatAt(beats, frame);
  const beatLocal = frame - activeBeat.startFrame;
  const showTable = activeBeat.world === "table";
  const showPages = activeBeat.world === "pages";
  const showTablet = activeBeat.world === "tablet";
  const showCta = activeBeat.world === "cta";

  if (!textures) {
    return (
      <AbsoluteFill style={{ backgroundColor: P.forestDeep }}>
        <Backdrop />
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ backgroundColor: P.forestDeep, width: W, height: H, overflow: "hidden" }}>
      <Backdrop />
      <ThreeCanvas
        width={W}
        height={H}
        style={{ position: "absolute", inset: 0 }}
        camera={{ fov: 38, near: 0.1, far: 80, position: [0, 1.2, 7.4] }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      >
        <color attach="background" args={["#071712"]} />
        <fog attach="fog" args={["#071712", 9, 22]} />
        <ambientLight intensity={0.65} color="#F9E7CC" />
        <directionalLight position={[3.5, 5, 5.5]} intensity={2.4} color="#FFE8C4" />
        <pointLight position={[-3.2, 1.0, 2.0]} intensity={22} distance={10} color={P.teal} />
        <pointLight position={[3.2, -0.5, 2.5]} intensity={16} distance={10} color={P.copper} />
        <CameraRig frame={frame} beat={activeBeat} />
        {showTable ? <SceneOne textures={textures} frame={frame} beat={activeBeat} local={beatLocal} /> : null}
        {showPages ? <SceneTwo textures={textures} frame={frame} beat={activeBeat} local={beatLocal} /> : null}
        {showTablet ? <SceneThree textures={textures} frame={frame} beat={activeBeat} local={beatLocal} /> : null}
        {showCta ? <SceneFour textures={textures} frame={frame} beat={activeBeat} local={beatLocal} /> : null}
      </ThreeCanvas>
      <Scrims />
      <SceneCopy frame={frame} captions={captions} worlds={worlds} />
      <CutVeil frame={frame} beats={beats} />
      {mixFile ? (
        <Audio src={staticFile(mixFile)} volume={1} />
      ) : (
        <>
          {musicFile ? <Audio src={staticFile(musicFile)} volume={0.16} loop /> : null}
          {voiceFiles.slice(0, beats.length).map((file, index) => {
            const beat = beats[index];
            if (!file || !beat) {
              return null;
            }
            return (
              <Sequence
                key={`${file}-${beat.id}`}
                from={beat.startFrame + 2}
                durationInFrames={Math.max(1, beat.durationInFrames - 2)}
                name={`Voice ${index + 1}`}
              >
                <Audio src={staticFile(file)} volume={1} />
              </Sequence>
            );
          })}
        </>
      )}
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          background: "linear-gradient(180deg, rgba(2,8,6,0.36) 0%, transparent 23%, transparent 72%, rgba(2,8,6,0.46) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};
