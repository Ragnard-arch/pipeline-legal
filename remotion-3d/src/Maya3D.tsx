import React from "react";
import {
  ArmRig,
  EyeBeads,
  LegRig,
  Mouth,
  SHOULDER_REST,
  SPINE_Y,
  ZERO_ROTATION,
  type FigurinePlacement,
  type FigurinePose,
  type Vec3,
} from "./figurineRig";

const MAYA = {
  skin: "#9E6A4B",
  hair: "#241C18",
  gold: "#C9A96E",
  coat: "#2F5241",
  coatHem: "#274535",
  tee: "#F5F0E8",
  leg: "#3A3A3A",
  shoe: "#2C2927",
  lip: "#7A3C33",
} as const;

export type Maya3DProps = FigurinePlacement & {
  pose?: FigurinePose;
  mouthOpen?: number;
  mouthWide?: number;
  smile?: number;
  blink?: number;
};

const fallback = (value: Vec3 | undefined, base: Vec3): Vec3 => value ?? base;

export const Maya3D: React.FC<Maya3DProps> = ({
  pose = {},
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 0.92,
  mouthOpen = 0,
  mouthWide = 0.5,
  smile = 0.22,
  blink = 0,
}) => {
  const leftShoulder = fallback(pose.leftShoulder, SHOULDER_REST.left);
  const rightShoulder = fallback(pose.rightShoulder, SHOULDER_REST.right);
  const leftElbow = fallback(pose.leftElbow, ZERO_ROTATION);
  const rightElbow = fallback(pose.rightElbow, ZERO_ROTATION);
  const leftHip = fallback(pose.leftHip, ZERO_ROTATION);
  const rightHip = fallback(pose.rightHip, ZERO_ROTATION);
  const leftKnee = fallback(pose.leftKnee, ZERO_ROTATION);
  const rightKnee = fallback(pose.rightKnee, ZERO_ROTATION);

  return (
    <group name="Maya3D" position={position} rotation={rotation} scale={scale}>
      <group name="Maya-hips">
        <mesh position={[0, 0.77, 0]} scale={[1.02, 0.56, 0.74]} castShadow receiveShadow>
          <sphereGeometry args={[0.17, 24, 16]} />
          <meshStandardMaterial color={MAYA.leg} roughness={0.82} metalness={0.05} />
        </mesh>
        <LegRig
          name="Maya-left-leg"
          sideSign={-1}
          hipX={0.108}
          hipRotation={leftHip}
          kneeRotation={leftKnee}
          radius={0.076}
          legColor={MAYA.leg}
          shoeColor={MAYA.shoe}
        />
        <LegRig
          name="Maya-right-leg"
          sideSign={1}
          hipX={0.108}
          hipRotation={rightHip}
          kneeRotation={rightKnee}
          radius={0.076}
          legColor={MAYA.leg}
          shoeColor={MAYA.shoe}
        />
      </group>

      <group name="Maya-spine" position={[0, SPINE_Y, 0]} rotation={pose.spine ?? ZERO_ROTATION}>
        <mesh position={[0, 0.265, 0]} scale={[1, 1, 0.62]} castShadow receiveShadow>
          <cylinderGeometry args={[0.2, 0.29, 0.74, 32]} />
          <meshStandardMaterial color={MAYA.coat} roughness={0.82} metalness={0.05} />
        </mesh>
        <mesh
          position={[0, -0.105, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[1, 0.62, 1]}
          castShadow
          receiveShadow
        >
          <torusGeometry args={[0.285, 0.018, 10, 48]} />
          <meshStandardMaterial color={MAYA.coatHem} roughness={0.84} metalness={0.05} />
        </mesh>
        <mesh
          position={[0, 0.575, 0]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
          receiveShadow
        >
          <capsuleGeometry args={[0.07, 0.3, 8, 20]} />
          <meshStandardMaterial color={MAYA.coat} roughness={0.82} metalness={0.05} />
        </mesh>
        <mesh
          position={[0, 0.36, 0.1498]}
          rotation={[-0.0756, 0, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.17, 0.48, 0.012]} />
          <meshStandardMaterial color={MAYA.tee} roughness={0.82} metalness={0.03} />
        </mesh>
        <mesh position={[0, 0.625, 0]} scale={[1, 1, 0.82]} castShadow receiveShadow>
          <cylinderGeometry args={[0.078, 0.12, 0.09, 24]} />
          <meshStandardMaterial color={MAYA.coat} roughness={0.82} metalness={0.05} />
        </mesh>
        <mesh position={[0, 0.69, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.055, 0.062, 0.14, 20]} />
          <meshStandardMaterial color={MAYA.skin} roughness={0.82} metalness={0.05} />
        </mesh>

        <group name="Maya-head-pivot" position={[0, 0.64, 0]} rotation={pose.head ?? ZERO_ROTATION}>
          <mesh position={[0, 0.3, 0]} scale={[0.98, 1.04, 0.96]} castShadow receiveShadow>
            <sphereGeometry args={[0.176, 32, 24]} />
            <meshStandardMaterial color={MAYA.skin} roughness={0.82} metalness={0.05} />
          </mesh>
          <EyeBeads y={0.312} z={0.158} spacing={0.061} radius={0.013} blink={blink} />
          <Mouth
            y={0.235}
            z={0.16}
            open={mouthOpen}
            wide={mouthWide}
            smile={smile}
            width={0.047}
            lipColor={MAYA.lip}
          />
          <mesh position={[0, 0.35, -0.05]} scale={[1.02, 0.95, 1]} castShadow receiveShadow>
            <sphereGeometry args={[0.185, 32, 24]} />
            <meshStandardMaterial color={MAYA.hair} roughness={0.84} metalness={0.04} />
          </mesh>
          <mesh position={[0, 0.24, -0.065]} scale={[1, 0.86, 0.86]} castShadow receiveShadow>
            <sphereGeometry args={[0.165, 32, 24]} />
            <meshStandardMaterial color={MAYA.hair} roughness={0.84} metalness={0.04} />
          </mesh>
          <mesh position={[0, 0.22, -0.23]} scale={[1.1, 1, 0.82]} castShadow receiveShadow>
            <sphereGeometry args={[0.085, 24, 18]} />
            <meshStandardMaterial color={MAYA.hair} roughness={0.84} metalness={0.04} />
          </mesh>
          <mesh
            position={[-0.184, 0.215, 0.03]}
            rotation={[0, Math.PI / 2, 0]}
            castShadow
            receiveShadow
          >
            <torusGeometry args={[0.035, 0.0085, 10, 24]} />
            <meshStandardMaterial color={MAYA.gold} roughness={0.26} metalness={0.9} />
          </mesh>
          <mesh
            position={[0.184, 0.215, 0.03]}
            rotation={[0, Math.PI / 2, 0]}
            castShadow
            receiveShadow
          >
            <torusGeometry args={[0.035, 0.0085, 10, 24]} />
            <meshStandardMaterial color={MAYA.gold} roughness={0.26} metalness={0.9} />
          </mesh>
        </group>

        <ArmRig
          name="Maya-left-arm"
          sideSign={-1}
          shoulderX={0.235}
          shoulderRotation={leftShoulder}
          elbowRotation={leftElbow}
          radius={0.057}
          sleeveColor={MAYA.coat}
          handColor={MAYA.skin}
        />
        <ArmRig
          name="Maya-right-arm"
          sideSign={1}
          shoulderX={0.235}
          shoulderRotation={rightShoulder}
          elbowRotation={rightElbow}
          radius={0.057}
          sleeveColor={MAYA.coat}
          handColor={MAYA.skin}
        />
      </group>
    </group>
  );
};
