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

const THEO = {
  skin: "#D9B08C",
  hair: "#2C221D",
  overshirt: "#A65336",
  overshirtTrim: "#8F432B",
  tee: "#E8DFD1",
  trouser: "#4A5562",
  boot: "#333A42",
  phoneBody: "#182230",
  phoneScreen: "#08263D",
  phoneGlow: "#5DB5FF",
  phoneUI: "#CDEFFF",
  lip: "#A4664F",
} as const;

export type Theo3DProps = FigurinePlacement & {
  pose?: FigurinePose;
  phone?: boolean;
  phoneGlow?: number;
  phoneLift?: number;
  phoneAway?: number;
  mouthOpen?: number;
  mouthWide?: number;
  smile?: number;
  blink?: number;
};

const fallback = (value: Vec3 | undefined, base: Vec3): Vec3 => value ?? base;

export const Theo3D: React.FC<Theo3DProps> = ({
  pose = {},
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  phone = false,
  phoneGlow = 1.5,
  phoneLift = 0,
  phoneAway = 0,
  mouthOpen = 0,
  mouthWide = 0.5,
  smile = 0.22,
  blink = 0,
}) => {
  const lift = Math.max(-1, Math.min(1, phoneLift));
  const away = Math.max(0, Math.min(1, phoneAway));
  const liftX = 0.245 + (lift >= 0 ? -0.04 * lift : 0.015 * lift);
  const liftY = 0.23 + (lift >= 0 ? 0.14 * lift : -0.11 * lift);
  const liftZ = 0.27 + (lift >= 0 ? 0.04 * lift : -0.05 * lift);
  const phonePos: Vec3 = [
    liftX + (0.44 - liftX) * away,
    liftY + (-0.33 - liftY) * away,
    liftZ + (0.40 - liftZ) * away,
  ];
  const phoneRot: Vec3 = [
    -0.28 + (1.25 + 0.28) * away,
    -0.12 + (-0.25 + 0.12) * away,
    0.07 + (0.15 - 0.07) * away,
  ];
  const glow = phoneGlow * Math.max(0.05, 1 - 0.85 * away);
  const leftShoulder = fallback(pose.leftShoulder, SHOULDER_REST.left);
  const rightShoulder = fallback(pose.rightShoulder, SHOULDER_REST.right);
  const leftElbow = fallback(pose.leftElbow, ZERO_ROTATION);
  const rightElbow = fallback(pose.rightElbow, ZERO_ROTATION);
  const leftHip = fallback(pose.leftHip, ZERO_ROTATION);
  const rightHip = fallback(pose.rightHip, ZERO_ROTATION);
  const leftKnee = fallback(pose.leftKnee, ZERO_ROTATION);
  const rightKnee = fallback(pose.rightKnee, ZERO_ROTATION);

  return (
    <group name="Theo3D" position={position} rotation={rotation} scale={scale}>
      <group name="Theo-hips">
        <mesh position={[0, 0.77, 0]} scale={[1.08, 0.58, 0.8]} castShadow receiveShadow>
          <sphereGeometry args={[0.175, 24, 16]} />
          <meshStandardMaterial color={THEO.trouser} roughness={0.82} metalness={0.05} />
        </mesh>
        <LegRig
          name="Theo-left-leg"
          sideSign={-1}
          hipX={0.116}
          hipRotation={leftHip}
          kneeRotation={leftKnee}
          radius={0.082}
          legColor={THEO.trouser}
          shoeColor={THEO.boot}
        />
        <LegRig
          name="Theo-right-leg"
          sideSign={1}
          hipX={0.116}
          hipRotation={rightHip}
          kneeRotation={rightKnee}
          radius={0.082}
          legColor={THEO.trouser}
          shoeColor={THEO.boot}
        />
      </group>

      <group name="Theo-spine" position={[0, SPINE_Y, 0]} rotation={pose.spine ?? ZERO_ROTATION}>
        <mesh position={[0, 0.3, 0]} scale={[1, 1, 0.64]} castShadow receiveShadow>
          <cylinderGeometry args={[0.245, 0.205, 0.62, 32]} />
          <meshStandardMaterial color={THEO.overshirt} roughness={0.82} metalness={0.05} />
        </mesh>
        <mesh
          position={[0, 0.58, 0]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
          receiveShadow
        >
          <capsuleGeometry args={[0.095, 0.36, 8, 20]} />
          <meshStandardMaterial color={THEO.overshirt} roughness={0.82} metalness={0.05} />
        </mesh>
        <mesh
          position={[0, 0.35, 0.1511]}
          rotation={[0.0413, 0, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.19, 0.5, 0.012]} />
          <meshStandardMaterial color={THEO.tee} roughness={0.82} metalness={0.03} />
        </mesh>
        <mesh position={[0, 0.635, 0]} scale={[1, 1, 0.82]} castShadow receiveShadow>
          <cylinderGeometry args={[0.095, 0.145, 0.085, 24]} />
          <meshStandardMaterial color={THEO.overshirtTrim} roughness={0.82} metalness={0.05} />
        </mesh>
        <mesh position={[0, 0.7, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.06, 0.066, 0.14, 20]} />
          <meshStandardMaterial color={THEO.skin} roughness={0.82} metalness={0.05} />
        </mesh>

        {phone ? (
          <group
            name="Theo-phone"
            position={phonePos}
            rotation={phoneRot}
          >
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.105, 0.18, 0.026]} />
              <meshStandardMaterial color={THEO.phoneBody} roughness={0.42} metalness={0.28} />
            </mesh>
            <mesh position={[0, 0, 0.0142]}>
              <planeGeometry args={[0.088, 0.155]} />
              <meshStandardMaterial
                color={THEO.phoneScreen}
                emissive={THEO.phoneGlow}
                emissiveIntensity={glow * 0.92}
                roughness={0.32}
                metalness={0.05}
              />
            </mesh>
            <mesh position={[0, 0.055, 0.0148]}>
              <planeGeometry args={[0.062, 0.006]} />
              <meshStandardMaterial
                color={THEO.phoneUI}
                emissive={THEO.phoneUI}
                emissiveIntensity={glow * 0.55}
                roughness={0.4}
              />
            </mesh>
            <mesh position={[-0.005, 0.02, 0.0148]}>
              <planeGeometry args={[0.068, 0.026]} />
              <meshStandardMaterial
                color={THEO.phoneUI}
                emissive="#8BD5FF"
                emissiveIntensity={glow * 0.4}
                roughness={0.45}
              />
            </mesh>
            <mesh position={[0.009, -0.018, 0.0148]}>
              <planeGeometry args={[0.046, 0.016]} />
              <meshStandardMaterial
                color="#2A89C4"
                emissive="#2A89C4"
                emissiveIntensity={glow * 0.25}
                roughness={0.5}
              />
            </mesh>
            <mesh position={[0, -0.067, 0.0148]}>
              <planeGeometry args={[0.034, 0.006]} />
              <meshStandardMaterial
                color={THEO.phoneUI}
                emissive="#8BD5FF"
                emissiveIntensity={glow * 0.45}
                roughness={0.4}
              />
            </mesh>
            <pointLight
              position={[0, 0, 0.12]}
              color={THEO.phoneGlow}
              intensity={glow * 0.45}
              distance={0.65}
              decay={2}
            />
          </group>
        ) : null}

        <group name="Theo-head-pivot" position={[0, 0.64, 0]} rotation={pose.head ?? ZERO_ROTATION}>
          <mesh position={[0, 0.32, 0]} scale={[1, 1.05, 0.96]} castShadow receiveShadow>
            <sphereGeometry args={[0.185, 32, 24]} />
            <meshStandardMaterial color={THEO.skin} roughness={0.82} metalness={0.05} />
          </mesh>
          <EyeBeads y={0.335} z={0.166} spacing={0.067} radius={0.0145} blink={blink} />
          <Mouth
            y={0.248}
            z={0.168}
            open={mouthOpen}
            wide={mouthWide}
            smile={smile}
            width={0.052}
            lipColor={THEO.lip}
          />
          <mesh position={[0, 0.365, -0.05]} scale={[1.02, 0.95, 1]} castShadow receiveShadow>
            <sphereGeometry args={[0.195, 32, 24]} />
            <meshStandardMaterial color={THEO.hair} roughness={0.84} metalness={0.04} />
          </mesh>
          <mesh position={[0, 0.26, -0.045]} scale={[1, 0.78, 0.55]} castShadow receiveShadow>
            <sphereGeometry args={[0.175, 32, 24]} />
            <meshStandardMaterial color={THEO.hair} roughness={0.84} metalness={0.04} />
          </mesh>
          <mesh
            position={[0.025, 0.47, 0.095]}
            scale={[1.35, 0.6, 0.9]}
            castShadow
            receiveShadow
          >
            <sphereGeometry args={[0.1, 24, 18]} />
            <meshStandardMaterial color={THEO.hair} roughness={0.84} metalness={0.04} />
          </mesh>
        </group>

        <ArmRig
          name="Theo-left-arm"
          sideSign={-1}
          shoulderX={0.286}
          shoulderRotation={leftShoulder}
          elbowRotation={leftElbow}
          radius={0.068}
          sleeveColor={THEO.overshirt}
          handColor={THEO.skin}
        />
        <ArmRig
          name="Theo-right-arm"
          sideSign={1}
          shoulderX={0.286}
          shoulderRotation={rightShoulder}
          elbowRotation={rightElbow}
          radius={0.068}
          sleeveColor={THEO.overshirt}
          handColor={THEO.skin}
        />
      </group>
    </group>
  );
};
