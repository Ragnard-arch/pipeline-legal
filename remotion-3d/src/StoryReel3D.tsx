import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  AbsoluteFill,
  Audio,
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
import CAPTIONS from "./story3d-captions.json";
import TIMELINE from "./story3d-timeline.json";
import { Room3D, type RoomMood } from "./Room3D";
import { Maya3D } from "./Maya3D";
import { Theo3D } from "./Theo3D";
import type { FigurinePose, Vec3 } from "./figurineRig";

export const STORY_3D_FRAMES: number = TIMELINE.totalFrames;
const FPS = 30;
const W = 1080;
const H = 1920;
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const HALF_PI = Math.PI / 2;
const SEATED_Y = -0.36;
const SEATED_Z = -2.06;
const K_TABLE_X = 2.55;
const K_TOP_Y = 0.785;

const C = {
  forest: "#0A211A",
  forestDeep: "#04120E",
  ink: "#11251E",
  cream: "#F7F1E5",
  paper: "#FBF7F0",
  gold: "#E6B56E",
  goldSoft: "#F4D7A5",
  terracotta: "#B86245",
  teal: "#3C9C86",
  night: "#050D14",
};

type SceneId = "night" | "phone" | "walk" | "rent" | "split" | "lamp" | "pages" | "sofa";
type Speaker = "maya" | "theo";
type DialogueLine = { speaker: Speaker; text: string; tts?: string };
type CopyScene = {
  index: string;
  eyebrow: string;
  headline: string[];
  dialogue: DialogueLine[];
  chip?: string;
  plaque?: string[];
  maya?: string[];
  theo?: string[];
  labels?: string[];
  split?: string[];
  follow?: string;
};
type TimelineScene = {
  id: SceneId;
  startFrame: number;
  durationInFrames: number;
  voDelayFrames: number;
  tailFrames: number;
  targetRate: number;
  maxRate: number;
  lineGapFrames: number;
};
type CaptionWord = { word: string; startMs: number; endMs: number; phrase?: string; speaker?: Speaker };
type CaptionPhrase = {
  text: string;
  speaker: Speaker;
  lineIndex: number;
  startMs: number;
  endMs: number;
  startWord: number;
  endWord: number;
};
type CaptionLine = {
  speaker: Speaker;
  text: string;
  audio: string;
  startMs: number;
  endMs: number;
};
type CaptionScene = {
  startFrame: number;
  durationInFrames: number;
  voiceStartMs: number;
  voiceEndMs: number;
  sceneStartMs: number;
  sceneEndMs: number;
  lines: CaptionLine[];
  words: CaptionWord[];
  phrases: CaptionPhrase[];
};

const SCENES = TIMELINE.scenes as TimelineScene[];
const COPY_SCENES = COPY.story3d.scenes as unknown as Record<SceneId, CopyScene>;
const CAPTION_SCENES = CAPTIONS.scenes as unknown as Record<SceneId, CaptionScene>;
const CHARACTERS = COPY.story3d.characters as Record<Speaker, { name: string }>;
const BRAND = COPY.story3d.brand;
const SPEAKER_COLOR: Record<Speaker, string> = { maya: "#A8E2CD", theo: "#FFC08E" };

const TEXTURE_FILES = ["cover.png", "page-07.png", "page-14.png", "page-23.png", "tablet-jan.png"] as const;
type TextureMap = Record<string, THREE.Texture>;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function sp(frame: number, delay = 0, damping = 16, stiffness = 110, mass = 0.85): number {
  return spring({
    frame: Math.max(0, frame - delay),
    fps: FPS,
    config: { damping, stiffness, mass },
  });
}

function smooth01(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function window01(frame: number, start: number, end: number): number {
  return smooth01(interpolate(frame, [start, end], [0, 1], CLAMP));
}

function energyLocal(sceneId: SceneId, local: number, speaker: Speaker): number {
  const cap = CAPTION_SCENES[sceneId];
  const frameMs = cap.sceneStartMs + (local / FPS) * 1000;
  let energy = 0;
  for (const line of cap.lines) {
    if (line.speaker !== speaker) {
      continue;
    }
    if (frameMs < line.startMs - 70 || frameMs > line.endMs + 130) {
      continue;
    }
    energy = Math.max(
      energy,
      interpolate(frameMs, [line.startMs - 70, line.startMs + 20, line.endMs - 30, line.endMs + 130], [0, 1, 1, 0], CLAMP),
    );
  }
  return energy;
}

function wordLocalFrame(sceneId: SceneId, token: string, speaker?: Speaker, occurrence = 0): number {
  const cap = CAPTION_SCENES[sceneId];
  const target = token.toLowerCase().replace(/[^a-z0-9]/g, "");
  let seen = 0;
  for (const word of cap.words) {
    const normalized = word.word.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (normalized !== target || (speaker && word.speaker !== speaker)) {
      continue;
    }
    if (seen === occurrence) {
      return ((word.startMs - cap.sceneStartMs) / 1000) * FPS;
    }
    seen += 1;
  }
  return 0;
}

type SpeechState = {
  open: number;
  wide: number;
  gate: number;
};

function speechAt(sceneId: SceneId, local: number, speaker: Speaker): SpeechState {
  const cap = CAPTION_SCENES[sceneId];
  const frameMs = cap.sceneStartMs + (local / FPS) * 1000;
  const gate = energyLocal(sceneId, local, speaker);
  let open = 0;
  let wide = 0;
  if (gate <= 0.01) {
    return { open: 0, wide: 0.5, gate: 0 };
  }
  for (const word of cap.words) {
    if (word.speaker !== speaker) {
      continue;
    }
    if (frameMs < word.startMs - 45 || frameMs > word.endMs + 65) {
      continue;
    }
    const attack = clamp01((frameMs - (word.startMs - 45)) / 70);
    const release = 1 - clamp01((frameMs - (word.endMs - 8)) / 73);
    const duration = Math.max(0.1, (word.endMs - word.startMs) / 1000);
    const syllables = Math.max(1, Math.round(duration / 0.17));
    const syllablePos = ((frameMs - word.startMs) / 1000 / duration) * syllables;
    const syllable = 0.5 - 0.5 * Math.cos(syllablePos * Math.PI * 2);
    const wobble = 0.78 + 0.22 * Math.sin(syllablePos * Math.PI * 2 + word.startMs * 0.012);
    const amp = smooth01(attack) * smooth01(release);
    open = Math.max(open, amp * (0.16 + 0.84 * syllable * wobble));
    wide = Math.max(wide, amp * (0.45 + 0.45 * Math.sin(syllablePos * Math.PI * 2 + 0.85)));
  }
  return { open: clamp01(open), wide: clamp01(wide), gate };
}

function blinkAt(local: number, offset: number): number {
  const cycle = (local + offset) % 98;
  if (cycle > 4) {
    return 0;
  }
  return Math.sin((cycle / 4) * Math.PI);
}

function sceneAt(frame: number): TimelineScene {
  return SCENES.find((scene) => frame >= scene.startFrame && frame < scene.startFrame + scene.durationInFrames) ?? SCENES[SCENES.length - 1];
}

function useTextureMap(): TextureMap | null {
  const [textures, setTextures] = useState<TextureMap | null>(null);
  const handle = useMemo(() => delayRender("Loading StoryReel3D planner textures", { timeoutInMilliseconds: 60000 }), []);
  useEffect(() => {
    let alive = true;
    const loader = new THREE.TextureLoader();
    Promise.all(
      TEXTURE_FILES.map(async (file) => {
        const texture = await loader.loadAsync(staticFile(`reels/story3d/${file}`));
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

function textureHeight(texture: THREE.Texture, width: number, fallbackAspect = 0.773): number {
  const image = texture.image as { width?: number; height?: number } | undefined;
  const aspect = image?.width && image?.height ? image.height / image.width : fallbackAspect;
  return width * aspect;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function makeCanvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    draw(ctx);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function useCanvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, deps: unknown[]): THREE.CanvasTexture {
  const texture = useMemo(() => makeCanvasTexture(width, height, draw), deps);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

const TexturePlane: React.FC<{
  texture: THREE.Texture;
  width: number;
  height: number;
  position?: Vec3;
  rotation?: Vec3;
  opacity?: number;
  emissive?: number;
}> = ({ texture, width, height, position = [0, 0, 0], rotation = [0, 0, 0], opacity = 1, emissive = 0.1 }) => {
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial
        map={texture}
        emissiveMap={texture}
        emissive="#ffffff"
        emissiveIntensity={emissive}
        transparent={opacity < 1}
        opacity={opacity}
        roughness={0.82}
        metalness={0}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
};

const CameraRig: React.FC<{ frame: number; scene: TimelineScene; local: number }> = ({ scene, local }) => {
  const camera = useThree((state) => state.camera);
  const progress = clamp01(local / Math.max(scene.durationInFrames - 1, 1));
  let position: Vec3;
  let look: Vec3;
  let fov = 36;

  if (scene.id === "night") {
    position = [0.08 * progress, lerp(1.2, 1.12, progress), lerp(5.28, 4.82, progress)];
    look = [0, 0.86, -2.04];
    fov = 36;
  } else if (scene.id === "phone") {
    position = [lerp(-0.5, -0.38, progress), lerp(1.4, 1.32, progress), lerp(2.05, 1.72, progress)];
    look = [lerp(0.64, 0.72, progress), lerp(1.02, 0.88, progress), -2.08];
    fov = 36;
  } else if (scene.id === "walk") {
    const follow = smooth01(interpolate(local, [22, 98], [0, 1], CLAMP));
    position = [lerp(0.0, 1.45, follow), lerp(1.56, 1.42, follow), lerp(6.0, 5.35, follow)];
    look = [lerp(0.25, 1.55, follow), lerp(0.78, 0.82, follow), lerp(-1.95, -1.85, follow)];
    fov = 39;
  } else if (scene.id === "rent") {
    position = [K_TABLE_X + 0.04 * progress, lerp(1.92, 1.84, progress), lerp(2.36, 2.08, progress)];
    look = [K_TABLE_X, 0.9, -2.2];
    fov = 36;
  } else if (scene.id === "split") {
    position = [lerp(2.4, 2.72, progress), lerp(1.9, 1.76, progress), lerp(2.28, 1.98, progress)];
    look = [K_TABLE_X, 0.88, -2.2];
    fov = 36;
  } else if (scene.id === "lamp") {
    position = [K_TABLE_X - 0.05 * progress, lerp(1.62, 1.52, progress), lerp(1.9, 1.48, progress)];
    look = [K_TABLE_X, 0.93, -2.2];
    fov = 36;
  } else if (scene.id === "pages") {
    position = [0.02 * progress, lerp(3.55, 3.12, progress), lerp(4.62, 4.2, progress)];
    look = [0, 0.14, 0.3];
    fov = 42;
  } else {
    position = [0.05 * progress, lerp(1.12, 1.06, progress), lerp(5.02, 4.58, progress)];
    look = [0, 0.87, -2.04];
    fov = 35;
  }

  useLayoutEffect(() => {
    camera.position.set(position[0], position[1], position[2]);
    camera.lookAt(look[0], look[1], look[2]);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = fov;
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }, [camera, fov, look[0], look[1], look[2], position[0], position[1], position[2]]);

  return null;
};

const SofaFigures: React.FC<{
  local: number;
  mode: "night" | "phone" | "sofa";
  sceneId: SceneId;
}> = ({ local, mode, sceneId }) => {
  const entry = sp(local, 0, 18, 95);
  const drift = Math.sin(local / 22) * 0.012;
  const phonePulse = 1.35 + 0.32 * Math.sin(local / 4.5);
  const mayaSpeech = speechAt(sceneId, local, "maya");
  const theoSpeech = speechAt(sceneId, local, "theo");
  const mayaE = mayaSpeech.gate;
  const theoE = theoSpeech.gate;
  const beatM = mayaE * (0.58 + 0.42 * mayaSpeech.open);
  const beatT = theoE * (0.58 + 0.42 * theoSpeech.open);
  const mayaBreath = Math.sin(local / 25);
  const theoBreath = Math.sin(local / 21 + 0.9);
  const seatedLegs = {
    leftHip: [-HALF_PI, 0, 0] as Vec3,
    rightHip: [-HALF_PI, 0, 0] as Vec3,
    leftKnee: [HALF_PI, 0, 0] as Vec3,
    rightKnee: [HALF_PI, 0, 0] as Vec3,
  };

  const phoneTheoPose: FigurinePose = {
    spine: [0.03 + 0.035 * mayaE + 0.014 * theoBreath, 0, -0.035 - 0.012 * theoBreath],
    head: [
      0.28 - 0.13 * mayaE + 0.045 * theoSpeech.open + 0.018 * Math.sin(local / 19 + 0.4),
      0.04 - 0.31 * mayaE - 0.16 * theoE,
      -0.02 + 0.045 * beatT + 0.018 * Math.sin(local / 24),
    ],
    leftShoulder: [
      -0.2 - 0.3 * beatT - 0.12 * mayaE + 0.025 * Math.sin(local / 17),
      0,
      -0.17 - 0.12 * beatT + 0.025 * Math.sin(local / 23),
    ],
    rightShoulder: [-0.13 + 0.07 * theoE + 0.02 * Math.sin(local / 15), 0, -0.07 - 0.03 * mayaE],
    leftElbow: [-0.38 - 0.42 * beatT - 0.08 * Math.sin(local / 8.5 + 0.6), 0, 0.08 * beatT],
    rightElbow: [-0.82 + 0.04 * Math.sin(local / 11), 0, 0],
    ...seatedLegs,
  };

  if (mode === "phone") {
    return (
      <group name="PhoneShotFigures">
        <Theo3D
          position={[0.58, SEATED_Y, SEATED_Z]}
          rotation={[0, 0.2, 0]}
          pose={phoneTheoPose}
          phone
          phoneGlow={phonePulse + 0.25 * theoE}
          phoneLift={0.08 + 0.52 * theoE - 0.2 * mayaE + 0.04 * Math.sin(local / 9)}
          mouthOpen={theoSpeech.open}
          mouthWide={0.35 + 0.65 * theoSpeech.wide}
          smile={0.24 + 0.2 * mayaE + 0.1 * theoE}
          blink={blinkAt(local, 70)}
        />
      </group>
    );
  }

  if (mode === "sofa") {
    const close = window01(local, 6, 60);
    const lean = window01(local, 50, 92);
    const arm = window01(local, 44, 88);
    const mayaX = lerp(-0.67, -0.32, close);
    const theoX = lerp(0.67, 0.32, close);
    const mayaRot = lerp(-0.2, 0.24, close);
    const theoRot = lerp(0.2, -0.24, close);
    const rise = (1 - entry) * 0.14;
    const warmMayaPose: FigurinePose = {
      spine: [
        0.02 - 0.025 * lean + 0.014 * mayaBreath + 0.02 * mayaE,
        0,
        lerp(0.035, -0.055, lean) + 0.02 * Math.sin(local / 29),
      ],
      head: [
        lerp(0.05, 0.1, lean) + 0.03 * mayaSpeech.open + 0.016 * Math.sin(local / 22),
        lerp(-0.11, 0.2, close) + 0.14 * mayaE - 0.1 * lean * theoE,
        lerp(0.025, -0.27, lean) + 0.03 * Math.sin(local / 27) + 0.05 * beatM * (1 - lean),
      ],
      leftShoulder: [
        -0.35 - 0.34 * beatM * (1 - 0.35 * lean) + 0.025 * Math.sin(local / 23),
        0,
        -0.17 - 0.16 * beatM + 0.02 * Math.sin(local / 31),
      ],
      rightShoulder: [lerp(-0.39, -0.43, close) - 0.06 * theoE + 0.015 * mayaBreath, 0, lerp(0.15, 0.36, close)],
      leftElbow: [-0.56 - 0.38 * beatM - 0.06 * Math.sin(local / 8.5), 0, 0.08 * beatM],
      rightElbow: [lerp(-0.64, -0.9, close), 0, 0],
      ...seatedLegs,
    };
    const warmTheoPose: FigurinePose = {
      spine: [
        0.03 - 0.02 * lean + 0.014 * theoBreath + 0.025 * theoE,
        0,
        lerp(-0.035, 0.06, lean) + 0.016 * Math.sin(local / 26 + 0.5),
      ],
      head: [
        lerp(0.2, 0.07, close) + 0.04 * theoSpeech.open + 0.016 * Math.sin(local / 19),
        lerp(0.07, -0.12, close) - 0.18 * theoE + 0.12 * lean * mayaE,
        lerp(-0.02, 0.1, lean) + 0.025 * Math.sin(local / 28),
      ],
      leftShoulder: [
        lerp(-0.2, -0.37, arm) + 0.02 * Math.sin(local / 24),
        0,
        lerp(-0.17, -1.02, arm) - 0.02 * theoE,
      ],
      rightShoulder: [
        lerp(-0.13, -0.16, arm) - 0.22 * theoE * close + 0.02 * Math.sin(local / 22 + 0.8),
        0,
        lerp(-0.07, -0.02, arm) + 0.12 * theoE * close,
      ],
      leftElbow: [lerp(-0.36, -0.14, arm), 0, lerp(0, 0.62, arm)],
      rightElbow: [lerp(-0.82, -0.7, arm) + 0.26 * theoE * close, 0, 0],
      ...seatedLegs,
    };
    return (
      <group name="SofaFigures">
        <Maya3D
          position={[mayaX + drift * (1 - close), SEATED_Y - rise, SEATED_Z]}
          rotation={[0, mayaRot, 0]}
          pose={warmMayaPose}
          mouthOpen={mayaSpeech.open}
          mouthWide={0.35 + 0.65 * mayaSpeech.wide}
          smile={lerp(0.26, 0.62, close) + 0.12 * mayaE}
          blink={blinkAt(local, 22)}
        />
        <Theo3D
          position={[theoX - drift * (1 - close), SEATED_Y - rise, SEATED_Z]}
          rotation={[0, theoRot, 0]}
          pose={warmTheoPose}
          phone
          phoneGlow={lerp(0.55, 0.08, close)}
          phoneLift={lerp(0.05, -0.15, close)}
          phoneAway={arm}
          mouthOpen={theoSpeech.open}
          mouthWide={0.35 + 0.65 * theoSpeech.wide}
          smile={lerp(0.24, 0.56, close) + 0.12 * theoE}
          blink={blinkAt(local, 70)}
        />
      </group>
    );
  }

  const nightMayaPose: FigurinePose = {
    spine: [0.02 + 0.025 * mayaE + 0.035 * theoE + 0.012 * mayaBreath, 0, 0.035 + 0.04 * mayaE + 0.04 * theoE + 0.01 * Math.sin(local / 29)],
    head: [
      0.05 + 0.02 * Math.sin(local / 23) + 0.055 * mayaSpeech.open - 0.045 * theoE,
      -0.06 + 0.32 * clamp01(Math.max(mayaE, theoE * 0.9)) + 0.08 * theoE - 0.03 * mayaE,
      0.025 + 0.03 * mayaE * Math.sin(local / 7.5) + 0.02 * Math.sin(local / 26),
    ],
    leftShoulder: [-0.35 - 0.36 * beatM + 0.02 * Math.sin(local / 24), 0, -0.17 - 0.14 * beatM],
    rightShoulder: [-0.39 - 0.08 * theoE + 0.015 * mayaBreath, 0, 0.15 + 0.03 * theoE],
    leftElbow: [-0.56 - 0.38 * beatM - 0.06 * Math.sin(local / 8.5), 0, 0.07 * beatM],
    rightElbow: [-0.64 - 0.07 * theoE, 0, 0],
    ...seatedLegs,
  };
  const nightTheoPose: FigurinePose = {
    spine: [0.03 + 0.025 * theoE + 0.02 * mayaE + 0.012 * theoBreath, 0, -0.035 - 0.04 * theoE - 0.03 * mayaE],
    head: [
      0.2 - 0.075 * theoE - 0.055 * mayaE + 0.04 * theoSpeech.open + 0.015 * Math.sin(local / 18),
      Math.max(-0.36, -0.01 - 0.32 * theoE - 0.19 * mayaE),
      -0.02 + 0.035 * theoE * Math.sin(local / 6.5 + 0.8) + 0.015 * Math.sin(local / 23 + 0.6),
    ],
    leftShoulder: [-0.2 - 0.3 * beatT - 0.1 * mayaE + 0.02 * Math.sin(local / 25 + 0.7), 0, -0.16 - 0.1 * beatT],
    rightShoulder: [-0.13 + 0.035 * theoE + 0.018 * Math.sin(local / 15), 0, -0.07],
    leftElbow: [-0.36 - 0.4 * beatT - 0.07 * Math.sin(local / 7.8 + 0.8), 0, 0.06 * beatT],
    rightElbow: [-0.81 + 0.04 * Math.sin(local / 11), 0, 0],
    leftKnee: [HALF_PI + 0.03 * mayaE * Math.sin(local / 8), 0, 0],
    rightKnee: [HALF_PI, 0, 0],
    leftHip: [-HALF_PI, 0, 0],
    rightHip: [-HALF_PI, 0, 0],
  };
  const rise = (1 - entry) * 0.14;

  return (
    <group name="SofaFigures">
      <Maya3D
        position={[-0.67 + drift, SEATED_Y - rise, SEATED_Z]}
        rotation={[0, -0.2, 0]}
        pose={nightMayaPose}
        mouthOpen={mayaSpeech.open}
        mouthWide={0.35 + 0.65 * mayaSpeech.wide}
        smile={0.15 + 0.16 * mayaE + 0.08 * theoE}
        blink={blinkAt(local, 22)}
      />
      <Theo3D
        position={[0.67 - drift, SEATED_Y - rise, SEATED_Z]}
        rotation={[0, 0.2, 0]}
        pose={nightTheoPose}
        phone
        phoneGlow={phonePulse + 0.2 * theoE}
        phoneLift={0.04 + 0.28 * theoE - 0.44 * mayaE + 0.035 * Math.sin(local / 9)}
        mouthOpen={theoSpeech.open}
        mouthWide={0.35 + 0.65 * theoSpeech.wide}
        smile={0.14 + 0.16 * theoE + 0.08 * mayaE}
        blink={blinkAt(local, 70)}
      />
    </group>
  );
};

const WalkFigures: React.FC<{ local: number; sceneId: SceneId }> = ({ local, sceneId }) => {
  const mayaSpeech = speechAt(sceneId, local, "maya");
  const theoSpeech = speechAt(sceneId, local, "theo");
  const mayaE = mayaSpeech.gate;
  const theoE = theoSpeech.gate;
  const mayaStand = sp(local, 2, 14, 72);
  const theoStand = sp(local, 5, 16, 74);
  const mayaTurn = smooth01(interpolate(local, [7, 27], [0, 1], CLAMP));
  const theoTurn = smooth01(interpolate(local, [10, 31], [0, 1], CLAMP));
  const mayaStepOut = window01(local, 8, 26);
  const theoStepOut = window01(local, 12, 31);
  const mayaTravel = smooth01(interpolate(local, [22, 101], [0, 1], CLAMP));
  const theoTravel = smooth01(interpolate(local, [28, 106], [0, 1], CLAMP));
  const mayaStrideWindow = window01(local, 20, 32) * (1 - window01(local, 96, 108));
  const theoStrideWindow = window01(local, 27, 38) * (1 - window01(local, 100, 111));
  const mayaBobWindow = window01(local, 19, 31) * (1 - window01(local, 97, 109));
  const theoBobWindow = window01(local, 26, 37) * (1 - window01(local, 101, 112));
  const mayaPhase = (local - 22) * (Math.PI / 10);
  const theoPhase = (local - 27) * (Math.PI / 10.8) + 0.72;
  const mayaStride = Math.sin(mayaPhase) * mayaStrideWindow;
  const theoStride = Math.sin(theoPhase) * theoStrideWindow;
  const mayaBob = Math.abs(Math.sin(mayaPhase)) * 0.026 * mayaBobWindow;
  const theoBob = Math.abs(Math.sin(theoPhase)) * 0.036 * theoBobWindow;
  const mayaBaseY = lerp(SEATED_Y, 0, mayaStand) + mayaBob;
  const theoBaseY = lerp(SEATED_Y, 0, theoStand) + theoBob;
  const mayaZ = lerp(SEATED_Z, -1.48, mayaStepOut);
  const theoZ = lerp(SEATED_Z, -1.48, theoStepOut);
  const mayaX = lerp(-0.62, 1.45, mayaTravel);
  const theoX = lerp(0.52, 2.2, theoTravel);
  const mayaRot = lerp(-0.2, 1.32, mayaTurn);
  const theoRot = lerp(0.2, 1.32, theoTurn);
  const mayaHip = lerp(-HALF_PI, 0, mayaStand);
  const theoHip = lerp(-HALF_PI, 0, theoStand);
  const mayaKnee = lerp(HALF_PI, 0, mayaStand);
  const theoKnee = lerp(HALF_PI, 0, theoStand);
  const mayaGesture = mayaE * (1 - 0.5 * mayaBobWindow);
  const theoGesture = theoE * (1 - 0.55 * theoBobWindow);
  const mayaSway = Math.sin(mayaPhase) * 0.032 * mayaStrideWindow;
  const theoSway = Math.sin(theoPhase) * 0.026 * theoStrideWindow;
  const mayaIdle = Math.sin(local / 25);

  const mayaPose: FigurinePose = {
    spine: [
      lerp(0.02, 0.055, mayaStand) + 0.016 * mayaBobWindow + 0.012 * mayaIdle,
      Math.sin(mayaPhase) * 0.055 * mayaStrideWindow,
      0.028 * mayaSway * 10,
    ],
    head: [
      lerp(0.05, -0.025, mayaStand) + 0.04 * mayaSpeech.open + 0.016 * Math.sin(mayaPhase * 2) * mayaBobWindow,
      lerp(0.24, 0.08, mayaTurn) + 0.14 * mayaGesture - 0.04 * theoE,
      mayaSway + 0.022 * Math.sin(local / 27),
    ],
    leftShoulder: [
      lerp(-0.34, 0, mayaStand) + 0.32 * mayaStride - 0.2 * mayaGesture + 0.02 * mayaIdle,
      0,
      lerp(-0.17, -0.19, mayaStand) - 0.08 * mayaGesture,
    ],
    rightShoulder: [
      lerp(-0.39, 0, mayaStand) - 0.32 * mayaStride - 0.18 * mayaGesture + 0.02 * mayaIdle,
      0,
      lerp(0.15, 0.18, mayaStand) + 0.08 * mayaGesture,
    ],
    leftElbow: [lerp(-0.58, -0.24, mayaStand) - 0.26 * mayaGesture + 0.09 * Math.abs(mayaStride), 0, 0.04 * mayaGesture],
    rightElbow: [lerp(-0.64, -0.24, mayaStand) - 0.22 * mayaGesture + 0.09 * Math.abs(mayaStride), 0, 0],
    leftHip: [mayaHip - 0.58 * mayaStride, 0, 0],
    rightHip: [mayaHip + 0.58 * mayaStride, 0, 0],
    leftKnee: [mayaKnee + 0.62 * Math.max(0, -mayaStride), 0, 0],
    rightKnee: [mayaKnee + 0.62 * Math.max(0, mayaStride), 0, 0],
  };
  const theoPose: FigurinePose = {
    spine: [
      lerp(0.03, 0.065, theoStand) + 0.02 * theoBobWindow + 0.012 * Math.sin(local / 23 + 0.5),
      Math.sin(theoPhase) * 0.045 * theoStrideWindow,
      -0.024 * theoSway * 10,
    ],
    head: [
      lerp(0.2, -0.015, theoStand) + 0.035 * theoSpeech.open + 0.018 * Math.sin(theoPhase * 2) * theoBobWindow,
      lerp(-0.24, -0.06, theoTurn) - 0.13 * theoGesture + 0.07 * mayaE,
      -theoSway + 0.018 * Math.sin(local / 24 + 0.6),
    ],
    leftShoulder: [
      lerp(-0.18, 0, theoStand) + 0.34 * theoStride - 0.2 * theoGesture + 0.015 * Math.sin(local / 22 + 0.7),
      0,
      lerp(-0.16, -0.15, theoStand) - 0.07 * theoGesture,
    ],
    rightShoulder: [
      lerp(-0.12, -0.38, theoStand) + 0.05 * Math.sin(theoPhase * 2) * theoBobWindow,
      0,
      lerp(-0.07, 0.12, theoStand),
    ],
    leftElbow: [lerp(-0.32, -0.26, theoStand) - 0.26 * theoGesture + 0.09 * Math.abs(theoStride), 0, 0.035 * theoGesture],
    rightElbow: [lerp(-0.8, -1.0, theoStand) - 0.04 * theoBobWindow, 0, 0],
    leftHip: [theoHip - 0.6 * theoStride, 0, 0],
    rightHip: [theoHip + 0.6 * theoStride, 0, 0],
    leftKnee: [theoKnee + 0.64 * Math.max(0, -theoStride), 0, 0],
    rightKnee: [theoKnee + 0.64 * Math.max(0, theoStride), 0, 0],
  };

  return (
    <group name="WalkFigures">
      <Maya3D
        position={[mayaX, mayaBaseY, mayaZ]}
        rotation={[0, mayaRot, 0]}
        pose={mayaPose}
        scale={0.94}
        mouthOpen={mayaSpeech.open}
        mouthWide={0.35 + 0.65 * mayaSpeech.wide}
        smile={0.28 + 0.16 * mayaE + 0.05 * theoE}
        blink={blinkAt(local, 22)}
      />
      <Theo3D
        position={[theoX, theoBaseY, theoZ]}
        rotation={[0, theoRot, 0]}
        pose={theoPose}
        phone
        phoneGlow={0.5}
        phoneLift={-0.4 + 0.045 * Math.sin(theoPhase * 2) * theoBobWindow}
        mouthOpen={theoSpeech.open}
        mouthWide={0.35 + 0.65 * theoSpeech.wide}
        smile={0.26 + 0.16 * theoE + 0.05 * mayaE}
        blink={blinkAt(local, 70)}
      />
    </group>
  );
};

const TABLE_MAYA_POSE: FigurinePose = {
  spine: [0.02, 0, 0],
  head: [0.12, 0.02, 0],
  leftShoulder: [-0.82, 0, -0.1],
  rightShoulder: [-0.82, 0, 0.1],
  leftElbow: [-0.4, 0, 0],
  rightElbow: [-0.4, 0, 0],
  leftHip: [-HALF_PI, 0, 0],
  rightHip: [-HALF_PI, 0, 0],
  leftKnee: [HALF_PI, 0, 0],
  rightKnee: [HALF_PI, 0, 0],
};

const TABLE_THEO_POSE: FigurinePose = {
  spine: [0.02, 0, 0],
  head: [0.12, -0.02, 0],
  leftShoulder: [-0.82, 0, -0.1],
  rightShoulder: [-0.82, 0, 0.1],
  leftElbow: [-0.4, 0, 0],
  rightElbow: [-0.4, 0, 0],
  leftHip: [-HALF_PI, 0, 0],
  rightHip: [-HALF_PI, 0, 0],
  leftKnee: [HALF_PI, 0, 0],
  rightKnee: [HALF_PI, 0, 0],
};

const RentCard3D: React.FC<{ local: number; amount: string; label: string }> = ({ local, amount, label }) => {
  const texture = useCanvasTexture(
    720,
    440,
    (ctx) => {
      ctx.fillStyle = "#F7EFE0";
      ctx.fillRect(0, 0, 720, 440);
      ctx.strokeStyle = "#C99A58";
      ctx.lineWidth = 14;
      ctx.strokeRect(20, 20, 680, 400);
      ctx.strokeStyle = "rgba(17,37,30,0.25)";
      ctx.lineWidth = 2;
      ctx.strokeRect(42, 42, 636, 356);
      ctx.textAlign = "center";
      ctx.fillStyle = "#11251E";
      ctx.font = "700 154px Georgia, serif";
      ctx.fillText(amount, 360, 228);
      ctx.fillStyle = "#A9563D";
      ctx.font = "700 58px Arial, sans-serif";
      ctx.fillText(label.split("").join(" "), 360, 330);
    },
    [amount, label],
  );
  const land = sp(local, 5, 9, 128, 0.8);
  const drop = (1 - land) * 1.15;
  return (
    <group
      name="RentCard"
      position={[K_TABLE_X, 0.875 + drop, -2.02]}
      rotation={[-1.08 + (1 - land) * 0.55, (1 - land) * -0.18, (1 - land) * 0.16]}
    >
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.47, 0.295, 0.024]} />
        <meshStandardMaterial color="#F3E8D6" roughness={0.7} metalness={0.02} />
      </mesh>
      <TexturePlane texture={texture} width={0.45} height={0.275} position={[0, 0, 0.013]} emissive={0.16} />
    </group>
  );
};

const IncomePlaque3D: React.FC<{
  name: string;
  percent: string;
  sub: string;
  position: Vec3;
  delay: number;
  local: number;
}> = ({ name, percent, sub, position, delay, local }) => {
  const texture = useCanvasTexture(
    620,
    300,
    (ctx) => {
      ctx.clearRect(0, 0, 620, 300);
      ctx.fillStyle = "rgba(248,241,229,0.96)";
      roundRect(ctx, 14, 14, 592, 272, 30);
      ctx.fill();
      ctx.strokeStyle = "#C89A59";
      ctx.lineWidth = 8;
      roundRect(ctx, 24, 24, 572, 252, 24);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = "#1B3027";
      ctx.font = "700 48px Arial, sans-serif";
      ctx.fillText(name.split("").join(" "), 310, 88);
      ctx.fillStyle = "#A85339";
      ctx.font = "700 132px Georgia, serif";
      ctx.fillText(percent, 310, 208);
      ctx.fillStyle = "#31483F";
      ctx.font = "700 34px Arial, sans-serif";
      ctx.fillText(sub.split("").join(" "), 310, 258);
    },
    [name, percent, sub],
  );
  const rise = sp(local, delay, 14, 110);
  return (
    <group position={[position[0], position[1] + (1 - rise) * 0.25, position[2]]} scale={[rise, rise, rise]}>
      <mesh castShadow>
        <boxGeometry args={[0.43, 0.208, 0.022]} />
        <meshStandardMaterial color="#F5ECDD" roughness={0.74} metalness={0.02} />
      </mesh>
      <TexturePlane texture={texture} width={0.41} height={0.198} position={[0, 0, 0.0125]} emissive={0.16} />
    </group>
  );
};

const BurdenPillars3D: React.FC<{
  local: number;
  maya: string[];
  theo: string[];
}> = ({ local, maya, theo }) => {
  const pMaya = sp(local, 4, 12, 105);
  const pTheo = sp(local, 9, 12, 105);
  const baseY = K_TOP_Y + 0.012;
  const mayaH = 0.27;
  const theoH = 0.4;
  return (
    <group name="BurdenPillars">
      <group position={[2.31, baseY, -2.16]}>
        <mesh position={[0, (mayaH * pMaya) / 2, 0]} scale={[1, Math.max(0.02, pMaya), 1]} castShadow receiveShadow>
          <boxGeometry args={[0.14, mayaH, 0.14]} />
          <meshStandardMaterial color="#D8B06E" roughness={0.64} metalness={0.22} />
        </mesh>
        <mesh position={[0, mayaH * pMaya + 0.016, 0]} castShadow>
          <boxGeometry args={[0.18, 0.032, 0.18]} />
          <meshStandardMaterial color="#F4D7A5" roughness={0.36} metalness={0.48} />
        </mesh>
      </group>
      <group position={[2.79, baseY, -2.16]}>
        <mesh position={[0, (theoH * pTheo) / 2, 0]} scale={[1, Math.max(0.02, pTheo), 1]} castShadow receiveShadow>
          <boxGeometry args={[0.14, theoH, 0.14]} />
          <meshStandardMaterial color="#B96244" roughness={0.68} metalness={0.12} />
        </mesh>
        <mesh position={[0, theoH * pTheo + 0.016, 0]} castShadow>
          <boxGeometry args={[0.18, 0.032, 0.18]} />
          <meshStandardMaterial color="#E9C49A" roughness={0.4} metalness={0.4} />
        </mesh>
      </group>
      <IncomePlaque3D
        name={maya[0]}
        percent={maya[1]}
        sub={maya[2]}
        position={[2.17, 0.885, -1.86]}
        delay={10}
        local={local}
      />
      <IncomePlaque3D
        name={theo[0]}
        percent={theo[1]}
        sub={theo[2]}
        position={[2.93, 0.915, -1.86]}
        delay={14}
        local={local}
      />
    </group>
  );
};

const DeskLamp3D: React.FC<{ local: number }> = ({ local }) => {
  const on = local >= 18;
  const glow = on ? sp(local, 18, 12, 150) : 0;
  return (
    <group name="CalmTableLamp" position={[K_TABLE_X, K_TOP_Y, -2.43]}>
      <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.105, 0.125, 0.04, 28]} />
        <meshStandardMaterial color="#C79854" roughness={0.36} metalness={0.62} />
      </mesh>
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.016, 0.018, 0.44, 18]} />
        <meshStandardMaterial color="#B7874A" roughness={0.38} metalness={0.66} />
      </mesh>
      <mesh position={[0.02, 0.52, 0.08]} rotation={[0.38, 0, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.155, 0.16, 28, 1, true]} />
        <meshStandardMaterial
          color={on ? "#F5D9A7" : "#8B7A62"}
          emissive="#FFC978"
          emissiveIntensity={on ? 0.32 + glow * 0.28 : 0.02}
          roughness={0.58}
          metalness={0.08}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0.02, 0.49, 0.105]}>
        <sphereGeometry args={[0.042, 18, 14]} />
        <meshStandardMaterial color="#FFF2D6" emissive="#FFD18B" emissiveIntensity={on ? 1.5 : 0.03} />
      </mesh>
      {on ? <pointLight position={[0.04, 0.5, 0.26]} color="#FFD08C" intensity={2.3 * glow} distance={3.2} decay={2} /> : null}
    </group>
  );
};

const TableFigures: React.FC<{
  local: number;
  mode: "rent" | "split" | "lamp";
}> = ({ local, mode }) => {
  const sceneId: SceneId = mode;
  const mayaSpeech = speechAt(sceneId, local, "maya");
  const theoSpeech = speechAt(sceneId, local, "theo");
  const mayaE = mayaSpeech.gate;
  const theoE = theoSpeech.gate;
  const beatM = mayaE * (0.58 + 0.42 * mayaSpeech.open);
  const beatT = theoE * (0.58 + 0.42 * theoSpeech.open);
  const mayaIdle = Math.sin(local / 24);
  const theoIdle = Math.sin(local / 20 + 0.8);
  const glide = mode === "lamp" ? sp(local, 17, 16, 78, 0.9) : 0;
  const mayaX = mode === "lamp" ? lerp(2.12, 2.31, glide) : 2.05;
  const theoX = mode === "lamp" ? lerp(2.98, 2.79, glide) : 3.05;
  const mayaRot = mode === "lamp" ? lerp(-0.02, 0.42, glide) : 0.02 + 0.035 * (mode === "split" ? beatM : mayaE);
  const theoRot = mode === "lamp" ? lerp(0.02, -0.42, glide) : -0.02 - 0.03 * (mode === "split" ? beatT : theoE);
  const cardPush = mode === "rent" ? window01(local, 3, 16) * (1 - window01(local, 26, 42)) : 0;
  const lampReach = mode === "lamp" ? window01(local, 3, 15) * (1 - window01(local, 24, 42)) : 0;
  const splitM = mode === "split" ? 1 : 0;
  const splitT = mode === "split" ? 1 : 0;
  const rentM = mode === "rent" ? 1 : 0;
  const rentT = mode === "rent" ? 1 : 0;
  const lampMode = mode === "lamp" ? 1 : 0;

  const mayaPose: FigurinePose = {
    ...TABLE_MAYA_POSE,
    spine: [
      0.02 + 0.045 * splitM * beatM + 0.025 * cardPush + 0.02 * rentM * mayaE - 0.025 * splitM * beatT + 0.01 * mayaIdle,
      0,
      0.025 * splitM * beatM + 0.02 * rentM * mayaE - 0.03 * rentM * theoE + 0.04 * lampMode * glide + 0.012 * mayaIdle,
    ],
    head: [
      (mode === "split"
        ? 0.2 + 0.055 * beatT - 0.02 * beatM
        : mode === "lamp"
          ? lerp(0.16, 0.035, glide) - 0.03 * theoE
          : 0.12 - 0.045 * cardPush - 0.025 * theoE) +
        0.05 * mayaSpeech.open + 0.014 * mayaIdle,
      mode === "lamp"
        ? lerp(0.02, 0.17, glide) + 0.08 * mayaE + 0.06 * theoE
        : mode === "split"
          ? 0.04 + 0.17 * beatM + 0.1 * beatT
          : 0.04 + 0.12 * theoE + 0.09 * beatM,
      (mode === "split" ? 0.04 * beatM + 0.02 * Math.sin(local / 27) : 0.035 * beatM - 0.025 * theoE) +
        0.02 * mayaIdle,
    ],
    leftShoulder: [
      mode === "split"
        ? -0.9 - 0.42 * beatM - 0.16 * mayaSpeech.open + 0.025 * mayaIdle
        : mode === "rent"
          ? -0.84 + 0.025 * theoE + 0.02 * mayaIdle
          : -0.83 - 0.08 * beatM + 0.025 * mayaIdle,
      0,
      mode === "split" ? -0.1 + 0.16 * beatM : mode === "rent" ? -0.11 + 0.03 * theoE : -0.11 - 0.04 * beatM,
    ],
    leftElbow: [
      mode === "split"
        ? -0.46 - 0.56 * beatM - 0.08 * Math.sin(local / 8.5) + 0.07 * Math.abs(beatM)
        : mode === "rent"
          ? -0.4 - 0.05 * theoE
          : -0.4 - 0.16 * beatM,
      0,
      mode === "split" ? 0.1 * beatM : 0,
    ],
    rightShoulder: [
      mode === "lamp"
        ? lerp(-0.82, -1.34, lampReach) - 0.08 * beatM
        : mode === "rent"
          ? lerp(-0.82, -1.15, cardPush) - 0.06 * theoE
          : -0.84 - 0.06 * beatT + 0.02 * mayaIdle,
      0,
      mode === "lamp"
        ? lerp(0.1, 0.3, lampReach)
        : mode === "rent"
          ? lerp(0.1, 0.27, cardPush)
          : 0.1 + 0.04 * beatM,
    ],
    rightElbow: [
      mode === "lamp"
        ? lerp(-0.4, -0.2, lampReach) - 0.06 * mayaSpeech.open
        : mode === "rent"
          ? lerp(-0.4, -0.22, cardPush)
          : -0.4 - 0.05 * theoE,
      0,
      0,
    ],
  };
  const theoPose: FigurinePose = {
    ...TABLE_THEO_POSE,
    spine: [
      0.02 - 0.04 * rentT * mayaE + 0.04 * rentT * beatT + 0.06 * splitT * beatT - 0.02 * splitT * beatM + 0.03 * lampMode * glide + 0.01 * theoIdle,
      0,
      -0.025 * rentT * mayaE - 0.02 * rentT * beatT + 0.03 * splitT * beatT - 0.025 * splitT * beatM - 0.03 * lampMode * glide + 0.012 * theoIdle,
    ],
    head: [
      (mode === "split"
        ? 0.22 + 0.075 * beatT - 0.03 * mayaE
        : mode === "lamp"
          ? 0.14 - 0.06 * glide - 0.03 * mayaE
          : 0.12 - 0.025 * mayaE + 0.04 * beatT) +
        0.05 * theoSpeech.open + 0.014 * theoIdle,
      mode === "lamp"
        ? lerp(-0.02, -0.17, glide) - 0.1 * mayaE - 0.06 * theoE
        : mode === "split"
          ? -0.04 - 0.17 * beatT - 0.08 * beatM
          : -0.04 - 0.13 * mayaE - 0.07 * beatT,
      (mode === "split" ? -0.035 * beatT + 0.02 * Math.sin(local / 25 + 0.8) : -0.03 * beatT + 0.018 * mayaE) +
        0.015 * theoIdle,
    ],
    leftShoulder: [
      mode === "split"
        ? -0.83 - 0.08 * mayaE + 0.02 * theoIdle
        : mode === "rent"
          ? -0.84 - 0.36 * beatT - 0.14 * theoSpeech.open + 0.02 * theoIdle
          : -0.32 - 0.04 * beatT + 0.02 * theoIdle,
      0,
      mode === "split" ? -0.1 - 0.03 * mayaE : mode === "rent" ? -0.11 + 0.16 * beatT : -0.14,
    ],
    leftElbow: [
      mode === "split"
        ? -0.41 - 0.08 * mayaE
        : mode === "rent"
          ? -0.43 - 0.44 * beatT - 0.07 * Math.sin(local / 7.8 + 0.8) + 0.07 * Math.abs(beatT)
          : -0.3 - 0.04 * beatT,
      0,
      mode === "rent" ? 0.1 * beatT : 0,
    ],
    rightShoulder: [
      mode === "split"
        ? -0.88 - 0.42 * beatT - 0.16 * theoSpeech.open + 0.02 * theoIdle
        : mode === "rent"
          ? -0.83 - 0.06 * mayaE + 0.02 * theoIdle
          : -0.82 - 0.2 * beatT - 0.08 * theoSpeech.open,
      0,
      mode === "split" ? 0.11 - 0.28 * beatT : mode === "rent" ? 0.11 - 0.03 * mayaE : 0.11 - 0.04 * beatT,
    ],
    rightElbow: [
      mode === "split"
        ? -0.44 - 0.52 * beatT - 0.07 * Math.sin(local / 8.2 + 0.5)
        : mode === "rent"
          ? -0.4 - 0.05 * beatT
          : -0.4 - 0.24 * beatT - 0.06 * Math.sin(local / 9 + 0.4),
      0,
      mode === "split" ? -0.12 * beatT : 0,
    ],
  };
  const showLamp = mode === "lamp";
  const bob = Math.sin(local / 22) * 0.006;
  const mayaSmile = mode === "split" ? 0.14 + 0.07 * mayaE : 0.24 + 0.12 * mayaE + 0.06 * theoE;
  const theoSmile = mode === "split" ? 0.1 + 0.06 * theoE : 0.22 + 0.12 * theoE + 0.06 * mayaE;

  return (
    <group name="TableFigures">
      <Maya3D
        position={[mayaX, SEATED_Y + bob, -2.66]}
        rotation={[0, mayaRot, 0]}
        pose={mayaPose}
        scale={0.92}
        mouthOpen={mayaSpeech.open}
        mouthWide={0.35 + 0.65 * mayaSpeech.wide}
        smile={mayaSmile}
        blink={blinkAt(local, 22)}
      />
      <Theo3D
        position={[theoX, SEATED_Y - bob, -2.66]}
        rotation={[0, theoRot, 0]}
        pose={theoPose}
        scale={1}
        mouthOpen={theoSpeech.open}
        mouthWide={0.35 + 0.65 * theoSpeech.wide}
        smile={theoSmile}
        blink={blinkAt(local, 70)}
      />
      {showLamp ? <DeskLamp3D local={local} /> : null}
    </group>
  );
};

const PagesTabletop: React.FC<{ textures: TextureMap; local: number }> = ({ textures, local }) => {
  const page07 = textures["page-07.png"];
  const page14 = textures["page-14.png"];
  const tablet = textures["page-23.png"];
  const p07W = 0.97;
  const p07H = textureHeight(page07, p07W);
  const p14W = 1.0;
  const p14H = textureHeight(page14, p14W);
  const tabW = 0.6;
  const tabH = textureHeight(tablet, tabW);
  const mayaE = energyLocal("pages", local, "maya");
  const theoE = energyLocal("pages", local, "theo");
  const beatM = mayaE * (0.7 + 0.3 * Math.sin(local / 4.1));
  const beatT = theoE * (0.7 + 0.3 * Math.sin(local / 4.5 + 1.2));
  const slide = window01(local, 8, 34) * (1 - window01(local, 96, 140));
  const page07X = -0.28 - 0.045 * slide + 0.006 * Math.sin(local / 18);
  const page07Z = -0.02 - 0.05 * slide;
  const page07RZ = -0.035 - 0.035 * slide;
  const tabTiltX = -0.56 + 0.075 * beatT;
  const tabTiltY = -0.08 + 0.09 * theoE + 0.02 * Math.sin(local / 19);
  const tabX = 0.55 - 0.03 * theoE;
  const tabY = 0.42 + 0.008 * Math.sin(local / 24);

  return (
    <group name="PagesTabletop">
      <mesh position={[0, -0.075, 0.35]} receiveShadow>
        <cylinderGeometry args={[2.02, 2.02, 0.09, 64]} />
        <meshStandardMaterial color="#6C4A32" roughness={0.72} metalness={0.04} />
      </mesh>
      <mesh position={[0, -0.028, 0.35]} receiveShadow>
        <cylinderGeometry args={[1.92, 1.92, 0.012, 64]} />
        <meshStandardMaterial color="#8C6242" roughness={0.76} metalness={0.03} />
      </mesh>

      <group position={[-0.66, 0.008, 0.2]} rotation={[-HALF_PI, 0, 0.15]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[p14W + 0.025, p14H + 0.025, 0.012]} />
          <meshStandardMaterial color="#E7DBC7" roughness={0.84} />
        </mesh>
      </group>
      <TexturePlane
        texture={page14}
        width={p14W}
        height={p14H}
        position={[-0.66, 0.018, 0.2]}
        rotation={[-HALF_PI, 0, 0.15]}
        emissive={0.09}
      />
      <group position={[page07X, 0.026, page07Z]} rotation={[-HALF_PI, 0, page07RZ]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[p07W + 0.022, p07H + 0.022, 0.012]} />
          <meshStandardMaterial color="#F4EADB" roughness={0.82} />
        </mesh>
      </group>
      <TexturePlane
        texture={page07}
        width={p07W}
        height={p07H}
        position={[page07X, 0.036, page07Z]}
        rotation={[-HALF_PI, 0, page07RZ]}
        emissive={0.11 + 0.05 * beatM}
      />

      <group position={[tabX, tabY, 0.08]} rotation={[tabTiltX, tabTiltY, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[tabW + 0.09, tabH + 0.09, 0.036]} />
          <meshStandardMaterial color="#16241F" roughness={0.36} metalness={0.45} />
        </mesh>
        <TexturePlane texture={tablet} width={tabW} height={tabH} position={[0, 0, 0.0205]} emissive={0.24} />
      </group>
      <mesh position={[0.55, 0.14, -0.1]} rotation={[-0.18, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.42, 0.26, 0.05]} />
        <meshStandardMaterial color="#263B33" roughness={0.6} metalness={0.12} />
      </mesh>

      <Mug3D position={[-1.08, 0.0, 0.86]} color="#E9DDC9" />
      <Mug3D position={[1.06, 0.0, 0.9]} color="#C97C58" />
      <Forearm3D side="left" local={local} active={beatM} />
      <Forearm3D side="right" local={local} active={beatT} />
    </group>
  );
};

const Mug3D: React.FC<{ position: Vec3; color: string }> = ({ position, color }) => {
  return (
    <group name="Mug3D" position={position}>
      <mesh position={[0, 0.075, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.072, 0.062, 0.15, 28]} />
        <meshStandardMaterial color={color} roughness={0.42} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0.151, 0]}>
        <circleGeometry args={[0.062, 28]} />
        <meshStandardMaterial color="#2A1B13" roughness={0.36} />
      </mesh>
      <mesh position={[0.08, 0.078, 0]} rotation={[0, 0, HALF_PI]} castShadow>
        <torusGeometry args={[0.038, 0.011, 10, 22]} />
        <meshStandardMaterial color={color} roughness={0.42} metalness={0.04} />
      </mesh>
    </group>
  );
};

const Forearm3D: React.FC<{ side: "left" | "right"; local: number; active: number }> = ({ side, local, active }) => {
  const sign = side === "left" ? -1 : 1;
  const pulse = active * (0.68 + 0.32 * Math.sin(local / 3.8 + (side === "left" ? 0 : 1.4)));
  const dx = (side === "left" ? 0.16 : -0.09) * pulse;
  const dz = (side === "left" ? -0.16 : -0.22) * pulse;
  const lift = 0.018 * pulse + 0.012 * active * Math.abs(Math.sin(local / 4.6));
  return (
    <group name={`Forearm-${side}`}>
      <group position={[dx, lift, dz]} rotation={[0.03 * pulse, (side === "left" ? -0.18 : 0.14) * pulse, 0]}>
        <mesh position={[sign * 1.24, 0.075, 1.15]} rotation={[0, sign * -0.45, HALF_PI]} castShadow receiveShadow>
          <capsuleGeometry args={[0.105, 0.45, 10, 24]} />
          <meshStandardMaterial color={side === "left" ? "#2F5241" : "#A65336"} roughness={0.82} metalness={0.05} />
        </mesh>
        <mesh position={[sign * 0.82, 0.06, 0.96]} rotation={[0, sign * -0.5, HALF_PI]} castShadow receiveShadow>
          <capsuleGeometry args={[0.072, 0.2, 10, 22]} />
          <meshStandardMaterial color={side === "left" ? "#9E6A4B" : "#D9B08C"} roughness={0.84} metalness={0.03} />
        </mesh>
        <group position={[sign * 0.67, 0.056, 0.9]}>
          <mesh scale={[1.2, 0.72, 1]} castShadow receiveShadow>
            <sphereGeometry args={[0.09, 22, 16]} />
            <meshStandardMaterial color={side === "left" ? "#9E6A4B" : "#D9B08C"} roughness={0.84} metalness={0.03} />
          </mesh>
          {[-1.35, -0.45, 0.45, 1.35].map((slot) => {
            const length = 0.072 - Math.abs(slot) * 0.008;
            return (
              <mesh
                key={slot}
                position={[-sign * (0.072 + length * 0.48), -0.006, slot * 0.026]}
                rotation={[0, 0, sign * HALF_PI]}
                castShadow
                receiveShadow
              >
                <capsuleGeometry args={[0.0145, length, 6, 10]} />
                <meshStandardMaterial color={side === "left" ? "#9E6A4B" : "#D9B08C"} roughness={0.84} metalness={0.03} />
              </mesh>
            );
          })}
          <mesh
            position={[sign * 0.012, 0.004, 0.078]}
            rotation={[HALF_PI * 0.6, 0, sign * 0.25]}
            castShadow
            receiveShadow
          >
            <capsuleGeometry args={[0.017, 0.056, 6, 10]} />
            <meshStandardMaterial color={side === "left" ? "#9E6A4B" : "#D9B08C"} roughness={0.84} metalness={0.03} />
          </mesh>
        </group>
      </group>
    </group>
  );
};

const SplitBars3D: React.FC<{
  local: number;
  labels: string[];
  names: string[];
  rebalanceDelay: number;
}> = ({ local, labels, names, rebalanceDelay }) => {
  const grow = sp(local, 16, 14, 90, 0.85);
  const rebalance = sp(local, rebalanceDelay, 17, 72, 0.9);
  const share = lerp(0.5, 0.6, rebalance);
  const fullWidth = 1.08;
  const leftW = fullWidth * share;
  const rightW = fullWidth * (1 - share);
  const leftX = -0.84 + leftW / 2;
  const rightX = -0.84 + rightW / 2;
  const labelLeft = `${names[0]} · ${labels[0]} · ${labels[1]}`;
  const labelRight = `${names[1]} · ${labels[2]} · ${labels[3]}`;

  return (
    <group name="SplitBars3D">
      <BarRow
        label={labelLeft}
        y={0.095}
        z={1.08}
        barWidth={leftW * grow}
        color="#D8A960"
        x={leftX}
        local={local}
        delay={18}
      />
      <BarRow
        label={labelRight}
        y={0.095}
        z={1.36}
        barWidth={rightW * grow}
        color="#3F8F7D"
        x={rightX}
        local={local}
        delay={22}
      />
    </group>
  );
};

const BarRow: React.FC<{
  label: string;
  x: number;
  y: number;
  z: number;
  barWidth: number;
  color: string;
  local: number;
  delay: number;
}> = ({ label, x, y, z, barWidth, color, local, delay }) => {
  const texture = useCanvasTexture(
    1024,
    160,
    (ctx) => {
      ctx.clearRect(0, 0, 1024, 160);
      ctx.fillStyle = "rgba(7,24,19,0.82)";
      roundRect(ctx, 8, 8, 1008, 144, 26);
      ctx.fill();
      ctx.strokeStyle = "rgba(230,181,110,0.55)";
      ctx.lineWidth = 4;
      roundRect(ctx, 12, 12, 1000, 136, 22);
      ctx.stroke();
      ctx.fillStyle = "#F8EBD6";
      ctx.font = "700 58px Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 42, 82);
    },
    [label],
  );
  const vis = sp(local, delay, 16, 110);
  return (
    <group>
      <TexturePlane
        texture={texture}
        width={0.86}
        height={0.134}
        position={[-0.4, y + 0.17, z - 0.03]}
        rotation={[-0.62, 0, 0]}
        opacity={clamp01(vis * 1.2)}
        emissive={0.25}
      />
      <mesh position={[x, y, z]} castShadow receiveShadow>
        <boxGeometry args={[Math.max(0.02, barWidth), 0.075, 0.13]} />
        <meshStandardMaterial color={color} roughness={0.56} metalness={0.18} />
      </mesh>
    </group>
  );
};

const LightRig: React.FC<{ scene: SceneId; local: number; children: React.ReactNode }> = ({ scene, local, children }) => {
  const isPages = scene === "pages";
  return (
    <group>
      {isPages ? (
        <>
          <ambientLight intensity={1.1} color="#FFF1DA" />
          <directionalLight castShadow position={[2.2, 5.2, 3.6]} intensity={2.3} color="#FFE6BE" />
          <pointLight position={[-2.2, 1.0, 2.6]} intensity={10} distance={8} color="#3C9C86" />
          <pointLight position={[2.5, 0.8, 2.0]} intensity={8} distance={8} color="#E6B56E" />
        </>
      ) : (
        <></>
      )}
      {children}
    </group>
  );
};

const SceneWorld: React.FC<{
  scene: TimelineScene;
  local: number;
  textures: TextureMap;
}> = ({ scene, local, textures }) => {
  const id = scene.id;
  const mood: RoomMood = id === "night" || id === "phone" || id === "walk" || id === "rent" || id === "split" || (id === "lamp" && local < 18) ? "night" : "day";
  const isTable = id === "rent" || id === "split" || id === "lamp";
  const isSofa = id === "night" || id === "phone" || id === "sofa";
  const isWalk = id === "walk";
  const isPages = id === "pages";
  const copy = COPY_SCENES[id];
  const sofaMode = id === "sofa" ? "sofa" : id === "phone" ? "phone" : "night";
  const tableMode = id === "rent" ? "rent" : id === "split" ? "split" : "lamp";
  const showRentCard = id === "rent" && Boolean(copy.plaque);
  const showPillars = id === "split" && Boolean(copy.maya) && Boolean(copy.theo);
  const showSplitBars = isPages && Boolean(copy.split);
  const showTable = isTable && (tableMode === "rent" || tableMode === "split" || tableMode === "lamp");
  const splitRebalanceAt = wordLocalFrame("pages", "sixty-forty");
  return (
    <>
      <CameraRig frame={scene.startFrame + local} scene={scene} local={local} />
      {isPages ? <PagesTabletop textures={textures} local={local} /> : <Room3D mood={mood} tableDecor={!isTable} />}
      {isSofa ? <SofaFigures local={local} mode={sofaMode} sceneId={id} /> : null}
      {isWalk ? <WalkFigures local={local} sceneId={id} /> : null}
      {showTable ? <TableFigures local={local} mode={tableMode} /> : null}
      {showRentCard && copy.plaque ? <RentCard3D local={local} amount={copy.plaque[0]} label={copy.plaque[1]} /> : null}
      {showPillars && copy.maya && copy.theo ? <BurdenPillars3D local={local} maya={copy.maya} theo={copy.theo} /> : null}
      {showSplitBars && copy.split ? (
        <SplitBars3D
          local={local}
          labels={copy.split}
          names={[COPY_SCENES.split.maya?.[0] ?? "", COPY_SCENES.split.theo?.[0] ?? ""]}
          rebalanceDelay={splitRebalanceAt}
        />
      ) : null}
    </>
  );
};

const Tag: React.FC<{ index: string; label: string; local: number; light?: boolean }> = ({ index, label, local, light = false }) => {
  const t = sp(local, 2, 16, 120);
  return (
    <div
      style={{
        position: "absolute",
        left: 62,
        top: 78,
        display: "flex",
        alignItems: "center",
        gap: 16,
        opacity: t,
        transform: `translateY(${(1 - t) * -14}px)`,
      }}
    >
      <div
        style={{
          width: 42,
          height: 42,
          borderRadius: 999,
          border: `2px solid ${C.gold}`,
          color: C.goldSoft,
          fontFamily: "Arial, sans-serif",
          fontSize: 18,
          fontWeight: 800,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          letterSpacing: 0.5,
        }}
      >
        {index}
      </div>
      <div
        style={{
          fontFamily: "Arial, sans-serif",
          fontSize: 21,
          fontWeight: 800,
          letterSpacing: 3.2,
          color: light ? C.goldSoft : C.goldSoft,
          textShadow: "0 2px 14px rgba(3,10,8,0.75)",
        }}
      >
        {label}
      </div>
    </div>
  );
};

const KineticTitle: React.FC<{
  lines: string[];
  local: number;
  top?: number;
  size: number;
  accentLine?: number;
  align?: "left" | "center";
  delay?: number;
}> = ({ lines, local, top = 154, size, accentLine = 1, align = "left", delay = 2 }) => {
  return (
    <div
      style={{
        position: "absolute",
        left: align === "left" ? 58 : 48,
        right: align === "left" ? 48 : 48,
        top,
        display: "flex",
        flexDirection: "column",
        alignItems: align === "left" ? "flex-start" : "center",
        gap: size * 0.03,
      }}
    >
      {lines.map((line, index) => {
        const s = sp(local, delay + index * 5, 17, 115, 0.9);
        return (
          <div
            key={line}
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontSize: size,
              fontWeight: 700,
              lineHeight: 0.99,
              letterSpacing: -2.2,
              color: index === accentLine ? C.goldSoft : C.cream,
              textShadow: "0 4px 26px rgba(2,9,6,0.58)",
              whiteSpace: "nowrap",
              opacity: clamp01(s * 1.2),
              transform: `translateY(${(1 - s) * 58}px) scale(${lerp(0.965, 1, s)})`,
              transformOrigin: align === "left" ? "left bottom" : "center bottom",
            }}
          >
            {line}
          </div>
        );
      })}
    </div>
  );
};

const Chip: React.FC<{ text: string; local: number; delay?: number; bottom?: number }> = ({ text, local, delay = 24, bottom = 430 }) => {
  const s = sp(local, delay, 16, 115);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom,
        display: "flex",
        justifyContent: "center",
        opacity: s,
        transform: `translateY(${(1 - s) * 18}px)`,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          padding: "12px 24px",
          borderRadius: 999,
          background: "rgba(7,20,16,0.74)",
          border: "1px solid rgba(230,181,110,0.45)",
          color: C.goldSoft,
          fontFamily: "Arial, sans-serif",
          fontSize: 21,
          fontWeight: 800,
          letterSpacing: 2.2,
          boxShadow: "0 8px 26px rgba(0,0,0,0.26)",
        }}
      >
        {text}
      </div>
    </div>
  );
};

const TopScrim: React.FC<{ dark?: boolean }> = ({ dark = true }) => (
  <AbsoluteFill
    style={{
      background: dark
        ? "linear-gradient(180deg, rgba(4,14,11,0.88) 0%, rgba(4,14,11,0.62) 19%, rgba(4,14,11,0.18) 34%, rgba(4,14,11,0) 48%)"
        : "linear-gradient(180deg, rgba(7,20,16,0.78) 0%, rgba(7,20,16,0.5) 20%, rgba(7,20,16,0.1) 36%, rgba(7,20,16,0) 48%)",
      pointerEvents: "none",
    }}
  />
);

const BottomScrim: React.FC = () => (
  <AbsoluteFill
    style={{
      background: "linear-gradient(0deg, rgba(3,11,8,0.94) 0%, rgba(3,11,8,0.78) 16%, rgba(3,11,8,0.3) 31%, rgba(3,11,8,0) 42%)",
      pointerEvents: "none",
    }}
  />
);

const Vignette: React.FC = () => (
  <AbsoluteFill
    style={{
      background: "radial-gradient(ellipse 78% 64% at 50% 46%, rgba(0,0,0,0) 52%, rgba(2,8,6,0.34) 100%)",
      pointerEvents: "none",
    }}
  />
);

const CaptionOverlay: React.FC<{ frame: number; scene: TimelineScene }> = ({ frame, scene }) => {
  const frameMs = (frame / FPS) * 1000;
  const cap = CAPTION_SCENES[scene.id];
  const phrase = cap.phrases.find((item) => frameMs >= item.startMs - 50 && frameMs <= item.endMs + 60);
  if (!phrase) {
    return null;
  }
  const startFrame = (phrase.startMs / 1000) * FPS;
  const endFrame = (phrase.endMs / 1000) * FPS;
  const opacity = interpolate(frame, [startFrame - 2, startFrame + 3, endFrame - 4, endFrame], [0, 1, 1, 0], CLAMP);
  const words = cap.words.slice(phrase.startWord, phrase.endWord + 1);
  const tokens = phrase.text.split(/(\s+)/).filter((token) => token.trim().length > 0);
  const activeWord = words.reduce((acc, word, index) => (frameMs >= word.startMs ? index : acc), -1);
  const aligned = tokens.length === words.length;
  const activity = interpolate(frameMs, [phrase.startMs, phrase.endMs], [0, 1], CLAMP);
  const speaker = phrase.speaker;
  const speakerColor = SPEAKER_COLOR[speaker];

  return (
    <div
      style={{
        position: "absolute",
        left: 64,
        right: 64,
        bottom: 300,
        display: "flex",
        justifyContent: "center",
        opacity,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          maxWidth: 930,
          padding: "12px 28px 16px",
          borderRadius: 20,
          background: "rgba(4,14,11,0.84)",
          border: `1px solid ${speakerColor}55`,
          boxShadow: "0 12px 34px rgba(0,0,0,0.32)",
          fontFamily: "Arial, sans-serif",
          textAlign: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 6 }}>
          <div style={{ width: 8, height: 8, borderRadius: 999, background: speakerColor, boxShadow: `0 0 12px ${speakerColor}` }} />
          <div style={{ fontSize: 17, fontWeight: 800, letterSpacing: 2.8, color: speakerColor }}>{CHARACTERS[speaker].name}</div>
        </div>
        <div
          style={{
            fontSize: 31,
            fontWeight: 800,
            lineHeight: 1.26,
            color: "#FFF8EB",
            textShadow: "0 2px 12px rgba(0,0,0,0.6)",
          }}
        >
          {tokens.map((token, index) => {
            const active = aligned ? index === activeWord : false;
            return (
              <span key={`${token}-${index}`} style={{ color: active ? speakerColor : "#FFF8EB" }}>
                {token}
                {index < tokens.length - 1 ? " " : ""}
              </span>
            );
          })}
        </div>
        {!aligned ? (
          <div style={{ marginTop: 8, height: 4, borderRadius: 99, background: "rgba(255,255,255,0.14)", overflow: "hidden" }}>
            <div style={{ width: `${activity * 100}%`, height: "100%", background: speakerColor }} />
          </div>
        ) : null}
      </div>
    </div>
  );
};

const PagesRail: React.FC<{ local: number; labels: string[] }> = ({ local, labels }) => {
  const receiptsAt = wordLocalFrame("pages", "other");
  const splitAt = wordLocalFrame("pages", "sixty-forty");
  const active = local < receiptsAt ? 0 : local < splitAt ? 1 : 2;
  return (
    <div
      style={{
        position: "absolute",
        left: 62,
        right: 62,
        top: 402,
        display: "flex",
        flexDirection: "column",
        gap: 8,
        alignItems: "flex-start",
      }}
    >
      {labels.map((label, index) => {
        const on = index === active;
        const vis = sp(local, 12 + index * 4, 16, 110);
        return (
          <div
            key={label}
            style={{
              padding: "5px 14px 5px 12px",
              borderRadius: 8,
              background: on ? "rgba(230,181,110,0.92)" : "rgba(6,20,15,0.5)",
              color: on ? C.ink : "rgba(247,241,229,0.64)",
              fontFamily: "Arial, sans-serif",
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: 1.6,
              opacity: vis * (on ? 1 : 0.82),
              transform: `translateX(${(1 - vis) * -18}px)`,
              boxShadow: on ? "0 8px 24px rgba(0,0,0,0.28)" : "none",
            }}
          >
            {label}
          </div>
        );
      })}
    </div>
  );
};

const SceneCopyOverlay: React.FC<{ frame: number; scene: TimelineScene; local: number }> = ({ scene, local }) => {
  const copy = COPY_SCENES[scene.id];
  const size =
    scene.id === "night"
      ? 92
      : scene.id === "phone"
        ? 88
        : scene.id === "walk"
          ? 92
          : scene.id === "rent"
            ? 93
            : scene.id === "split"
              ? 87
              : scene.id === "lamp"
                ? 86
                : scene.id === "pages"
                  ? 82
                  : 93;
  const top = scene.id === "pages" ? 148 : scene.id === "phone" ? 152 : 156;
  const showChip = Boolean(copy.chip) && scene.id !== "pages";
  const pagesLabels = scene.id === "pages" ? copy.labels : undefined;
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <Tag index={copy.index} label={copy.eyebrow} local={local} />
      <KineticTitle lines={copy.headline} local={local} top={top} size={size} accentLine={1} />
      {showChip && copy.chip ? <Chip text={copy.chip} local={local} delay={26} bottom={438} /> : null}
      {pagesLabels ? <PagesRail local={local} labels={pagesLabels} /> : null}
    </div>
  );
};

const FollowPrompt: React.FC<{ local: number; scene: TimelineScene; text: string }> = ({ local, scene, text }) => {
  const cap = CAPTION_SCENES[scene.id];
  const endFrame = ((cap.voiceEndMs - cap.sceneStartMs) / 1000) * FPS;
  const start = Math.round(endFrame) + 4;
  if (local < start) {
    return null;
  }
  const s = sp(local, start, 15, 120, 0.85);
  const pulse = 0.5 + 0.5 * Math.sin((local - start) / 7);
  return (
    <div
      style={{
        position: "absolute",
        left: 54,
        right: 54,
        bottom: 296,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 12,
        opacity: s,
        transform: `translateY(${(1 - s) * 24}px) scale(${lerp(0.95, 1, s)})`,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          fontFamily: "Arial, sans-serif",
          fontSize: 18,
          fontWeight: 800,
          letterSpacing: 6.2,
          color: C.goldSoft,
          textShadow: "0 2px 14px rgba(3,10,8,0.7)",
        }}
      >
        {BRAND}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "18px 32px",
          borderRadius: 26,
          background: "rgba(7,24,19,0.9)",
          border: "1.5px solid rgba(230,181,110,0.75)",
          boxShadow: `0 16px 38px rgba(0,0,0,0.35), 0 0 ${22 + pulse * 16}px rgba(230,181,110,0.24)`,
          fontFamily: "Arial, sans-serif",
          fontSize: 36,
          fontWeight: 900,
          letterSpacing: 0.4,
          color: "#FFF5E3",
          whiteSpace: "nowrap",
        }}
      >
        <div
          style={{
            width: 12,
            height: 12,
            borderRadius: 999,
            background: C.goldSoft,
            boxShadow: `0 0 ${10 + pulse * 10}px rgba(246,220,168,0.8)`,
          }}
        />
        {text}
      </div>
    </div>
  );
};

const PhoneDofOverlay: React.FC<{ local: number }> = ({ local }) => {
  const pulse = 0.5 + 0.5 * Math.sin(local / 6);
  return (
    <>
      <AbsoluteFill
        style={{
          backdropFilter: "blur(5px)",
          WebkitBackdropFilter: "blur(5px)",
          maskImage: "radial-gradient(ellipse 46% 34% at 58% 51%, transparent 32%, black 88%)",
          WebkitMaskImage: "radial-gradient(ellipse 46% 34% at 58% 51%, transparent 32%, black 88%)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          right: 96,
          top: 470,
          width: 120,
          height: 120,
          borderRadius: 999,
          background: "radial-gradient(circle, rgba(93,181,255,0.24) 0%, rgba(93,181,255,0) 70%)",
          filter: "blur(2px)",
          opacity: 0.55 + pulse * 0.25,
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 80,
          top: 610,
          width: 190,
          height: 190,
          borderRadius: 999,
          background: "radial-gradient(circle, rgba(244,215,165,0.12) 0%, rgba(244,215,165,0) 70%)",
          filter: "blur(4px)",
          pointerEvents: "none",
        }}
      />
    </>
  );
};

const LampWarmFlash: React.FC<{ local: number }> = ({ local }) => {
  if (local < 18) {
    return null;
  }
  const flash = interpolate(local, [18, 20, 27, 36], [0, 0.72, 0.3, 0], CLAMP);
  return (
    <>
      <AbsoluteFill
        style={{
          background: "radial-gradient(circle at 52% 56%, rgba(255,213,142,0.92) 0%, rgba(255,203,120,0.38) 26%, rgba(255,203,120,0) 62%)",
          opacity: flash * 0.62,
          mixBlendMode: "screen",
          pointerEvents: "none",
        }}
      />
      <AbsoluteFill
        style={{
          background: "linear-gradient(180deg, rgba(245,215,165,0.14) 0%, rgba(245,215,165,0.02) 50%, rgba(245,215,165,0.09) 100%)",
          opacity: interpolate(local, [18, 24, 34], [0, 0.38, 0.16], CLAMP),
          pointerEvents: "none",
        }}
      />
    </>
  );
};

const CutVeil: React.FC<{ frame: number }> = ({ frame }) => {
  let opacity = 0;
  for (let index = 1; index < SCENES.length; index += 1) {
    const at = SCENES[index].startFrame;
    opacity = Math.max(opacity, interpolate(frame, [at - 2, at, at + 4], [0, 0.44, 0], CLAMP));
  }
  return <AbsoluteFill style={{ background: "#020806", opacity, pointerEvents: "none" }} />;
};

export const StoryReel3D: React.FC = () => {
  const frame = useCurrentFrame();
  const textures = useTextureMap();
  const scene = sceneAt(frame);
  const local = frame - scene.startFrame;
  const sofaFollow = COPY_SCENES.sofa.follow;
  const isSofaFollow = scene.id === "sofa";

  if (!textures) {
    return <AbsoluteFill style={{ backgroundColor: C.forestDeep }} />;
  }

  const isPhone = scene.id === "phone";
  const showLampFlash = scene.id === "lamp";
  const coldTint =
    scene.id === "night" ||
    scene.id === "phone" ||
    scene.id === "walk" ||
    scene.id === "rent" ||
    scene.id === "split" ||
    (scene.id === "lamp" && local < 18);
  const warmBloom = scene.id === "lamp" && local >= 18;

  return (
    <AbsoluteFill style={{ backgroundColor: C.night, width: W, height: H, overflow: "hidden" }}>
      <ThreeCanvas
        width={W}
        height={H}
        shadows
        style={{ position: "absolute", inset: 0 }}
        camera={{ fov: 36, near: 0.1, far: 40, position: [0, 1.2, 5.2] }}
        gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" }}
      >
        <LightRig scene={scene.id} local={local}>
          <SceneWorld scene={scene} local={local} textures={textures} />
        </LightRig>
      </ThreeCanvas>
      <TopScrim />
      <BottomScrim />
      {isPhone ? <PhoneDofOverlay local={local} /> : null}
      {showLampFlash ? <LampWarmFlash local={local} /> : null}
      {coldTint ? (
        <AbsoluteFill
          style={{
            background: "linear-gradient(180deg, rgba(18,44,72,0.12) 0%, rgba(10,22,38,0.02) 46%, rgba(4,10,18,0.26) 100%)",
            mixBlendMode: "soft-light",
            pointerEvents: "none",
          }}
        />
      ) : null}
      {warmBloom ? (
        <AbsoluteFill
          style={{
            background: "radial-gradient(ellipse 80% 60% at 50% 46%, rgba(255,222,165,0.15) 0%, rgba(255,222,165,0) 64%)",
            pointerEvents: "none",
          }}
        />
      ) : null}
      <Vignette />
      <SceneCopyOverlay frame={frame} scene={scene} local={local} />
      <CaptionOverlay frame={frame} scene={scene} />
      {isSofaFollow && sofaFollow ? <FollowPrompt local={local} scene={scene} text={sofaFollow} /> : null}
      <CutVeil frame={frame} />
      <Audio src={staticFile("audio/story3d/mix.wav")} volume={1} />
    </AbsoluteFill>
  );
};
