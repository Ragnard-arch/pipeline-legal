import React, { useLayoutEffect } from "react";
import { AbsoluteFill } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { Room3D, type RoomMood } from "./Room3D";
import { Maya3D } from "./Maya3D";
import { Theo3D } from "./Theo3D";
import type { FigurinePose, Vec3 } from "./figurineRig";

export const FIGURINE_PROOF_FRAMES = 1;
export const FIGURINE_PROOF_WIDTH = 1920;
export const FIGURINE_PROOF_HEIGHT = 1080;

const PANEL_WIDTH = 960;
const PANEL_HEIGHT = 540;
const HALF_PI = Math.PI / 2;
const SEATED_ROOT_Y = -0.36;
const SEATED_Z = -2.06;

type PanelId = "front" | "profile" | "rear" | "night";

type PanelShot = {
  id: PanelId;
  label: string;
  mood: RoomMood;
  camera: {
    position: Vec3;
    lookAt: Vec3;
    fov: number;
  };
};

const SHOTS: PanelShot[] = [
  {
    id: "front",
    label: "01  FRONT 3/4",
    mood: "day",
    camera: {
      position: [0.92, 1.18, 4.55],
      lookAt: [-0.02, 0.98, 0.12],
      fov: 30,
    },
  },
  {
    id: "profile",
    label: "02  PROFILE 90°",
    mood: "day",
    camera: {
      position: [0, 1.12, 4.55],
      lookAt: [0, 0.99, 0.15],
      fov: 29,
    },
  },
  {
    id: "rear",
    label: "03  REAR 3/4",
    mood: "day",
    camera: {
      position: [2.25, 1.42, 4.25],
      lookAt: [0, 0.98, 0.12],
      fov: 30,
    },
  },
  {
    id: "night",
    label: "04  SEATED · NIGHT",
    mood: "night",
    camera: {
      position: [0, 1.08, 2.68],
      lookAt: [0, 0.98, -1.95],
      fov: 36,
    },
  },
];

const CameraRig: React.FC<{ position: Vec3; lookAt: Vec3 }> = ({ position, lookAt }) => {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);

  useLayoutEffect(() => {
    camera.position.set(position[0], position[1], position[2]);
    camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    invalidate();
  }, [camera, invalidate, lookAt, position]);

  return null;
};

const FRONT_MAYA_POSE: FigurinePose = {
  head: [0.02, 0.08, -0.03],
  rightElbow: [-0.12, 0, 0],
};

const FRONT_THEO_POSE: FigurinePose = {
  head: [0.02, -0.06, 0.02],
  leftElbow: [-0.12, 0, 0],
};

const NIGHT_MAYA_POSE: FigurinePose = {
  spine: [0.02, 0, 0.035],
  head: [0.05, -0.11, 0.025],
  leftShoulder: [-0.34, 0, -0.17],
  rightShoulder: [-0.39, 0, 0.15],
  leftElbow: [-0.58, 0, 0],
  rightElbow: [-0.64, 0, 0],
  leftHip: [-HALF_PI, 0, 0],
  rightHip: [-HALF_PI, 0, 0],
  leftKnee: [HALF_PI, 0, 0],
  rightKnee: [HALF_PI, 0, 0],
};

const NIGHT_THEO_POSE: FigurinePose = {
  spine: [0.03, 0, -0.035],
  head: [0.2, 0.07, -0.02],
  leftShoulder: [-0.18, 0, -0.16],
  rightShoulder: [-0.12, 0, -0.07],
  leftElbow: [-0.32, 0, 0],
  rightElbow: [-0.8, 0, 0],
  leftHip: [-HALF_PI, 0, 0],
  rightHip: [-HALF_PI, 0, 0],
  leftKnee: [HALF_PI, 0, 0],
  rightKnee: [HALF_PI, 0, 0],
};

const ProofFigures: React.FC<{ id: PanelId }> = ({ id }) => {
  if (id === "front") {
    return (
      <group name="ProofFront">
        <Maya3D position={[-0.36, 0, 0.16]} rotation={[0, 0.07, 0]} pose={FRONT_MAYA_POSE} />
        <Theo3D position={[0.41, 0, 0.12]} rotation={[0, -0.02, 0]} pose={FRONT_THEO_POSE} />
      </group>
    );
  }

  if (id === "profile") {
    return (
      <group name="ProofProfile">
        <Maya3D position={[-0.4, 0, 0.15]} rotation={[0, HALF_PI, 0]} />
        <Theo3D position={[0.42, 0, 0.15]} rotation={[0, HALF_PI, 0]} />
      </group>
    );
  }

  if (id === "rear") {
    return (
      <group name="ProofRear">
        <Maya3D
          position={[-0.34, 0, 0.16]}
          rotation={[0, Math.PI - 0.06, 0]}
          pose={{ head: [0, -0.06, 0] }}
        />
        <Theo3D
          position={[0.42, 0, 0.14]}
          rotation={[0, Math.PI + 0.03, 0]}
          pose={{ head: [0, -0.04, 0] }}
        />
      </group>
    );
  }

  return (
    <group name="ProofNight">
      <Maya3D
        position={[-0.46, SEATED_ROOT_Y, SEATED_Z]}
        rotation={[0, -0.2, 0]}
        pose={NIGHT_MAYA_POSE}
      />
      <Theo3D
        position={[0.46, SEATED_ROOT_Y, SEATED_Z]}
        rotation={[0, 0.2, 0]}
        pose={NIGHT_THEO_POSE}
        phone
        phoneGlow={1.4}
      />
    </group>
  );
};

const ProofPanel: React.FC<{ shot: PanelShot; index: number }> = ({ shot, index }) => {
  const column = index % 2;
  const row = Math.floor(index / 2);

  return (
    <div
      style={{
        position: "absolute",
        left: column * PANEL_WIDTH,
        top: row * PANEL_HEIGHT,
        width: PANEL_WIDTH,
        height: PANEL_HEIGHT,
        overflow: "hidden",
        background: shot.mood === "night" ? "#080D14" : "#D7D0C3",
      }}
    >
      <ThreeCanvas
        width={PANEL_WIDTH}
        height={PANEL_HEIGHT}
        shadows
        camera={{
          fov: shot.camera.fov,
          near: 0.1,
          far: 40,
          position: shot.camera.position,
        }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: "high-performance",
        }}
        style={{ position: "absolute", inset: 0 }}
      >
        <CameraRig position={shot.camera.position} lookAt={shot.camera.lookAt} />
        <Room3D mood={shot.mood} />
        <ProofFigures id={shot.id} />
      </ThreeCanvas>

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 104,
          background:
            shot.mood === "night"
              ? "linear-gradient(180deg, rgba(4,8,12,0) 0%, rgba(4,8,12,0.5) 100%)"
              : "linear-gradient(180deg, rgba(25,22,18,0) 0%, rgba(25,22,18,0.28) 100%)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 20,
          bottom: 18,
          padding: "8px 15px",
          borderRadius: 999,
          background: "rgba(7,11,15,0.68)",
          border: "1px solid rgba(242,233,219,0.3)",
          color: "#F7F1E7",
          fontFamily: "Arial, sans-serif",
          fontSize: 17,
          fontWeight: 700,
          letterSpacing: 2.1,
          lineHeight: 1,
          whiteSpace: "nowrap",
        }}
      >
        {shot.label}
      </div>
      <div
        style={{
          position: "absolute",
          inset: 0,
          boxShadow: "inset 0 0 0 1px rgba(247,241,231,0.18)",
          pointerEvents: "none",
        }}
      />
    </div>
  );
};

export const FigurineProof3D: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0F13" }}>
      {SHOTS.map((shot, index) => (
        <ProofPanel key={shot.id} shot={shot} index={index} />
      ))}
    </AbsoluteFill>
  );
};
