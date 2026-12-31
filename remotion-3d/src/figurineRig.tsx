import React from "react";

export type Vec3 = [number, number, number];

export type FigurinePose = {
  spine?: Vec3;
  head?: Vec3;
  leftShoulder?: Vec3;
  rightShoulder?: Vec3;
  leftElbow?: Vec3;
  rightElbow?: Vec3;
  leftHip?: Vec3;
  rightHip?: Vec3;
  leftKnee?: Vec3;
  rightKnee?: Vec3;
};

export type FigurinePlacement = {
  position?: Vec3;
  rotation?: Vec3;
  scale?: number;
};

export const HIP_Y = 0.73;
export const SPINE_Y = 0.86;
export const SHOULDER_LOCAL_Y = 0.57;

const MATTE_ROUGHNESS = 0.82;
const MATTE_METALNESS = 0.05;
const SOLE_CLEARANCE = 0.012;

type LegRigProps = {
  name: string;
  sideSign: -1 | 1;
  hipX: number;
  hipRotation: Vec3;
  kneeRotation: Vec3;
  radius: number;
  legColor: string;
  shoeColor: string;
};

export const LegRig: React.FC<LegRigProps> = ({
  name,
  sideSign,
  hipX,
  hipRotation,
  kneeRotation,
  radius,
  legColor,
  shoeColor,
}) => {
  const thighBone = 0.19 + radius * 2;
  const shinRadius = radius;
  const shoeRadius = radius * 1.24;
  const shoeYScale = 0.52;
  const shoeOffset = radius * 0.55;
  const ankleHeight = SOLE_CLEARANCE + shoeOffset + shoeRadius * shoeYScale;
  const shinBone = HIP_Y - thighBone - ankleHeight;

  return (
    <group name={name} position={[sideSign * hipX, HIP_Y, 0]} rotation={hipRotation}>
      <mesh position={[0, -thighBone / 2, 0]} castShadow receiveShadow>
        <capsuleGeometry args={[radius, thighBone, 10, 24]} />
        <meshStandardMaterial
          color={legColor}
          roughness={MATTE_ROUGHNESS}
          metalness={MATTE_METALNESS}
        />
      </mesh>
      <group name={`${name}-knee`} position={[0, -thighBone, 0]} rotation={kneeRotation}>
        <mesh position={[0, -shinBone / 2, 0]} castShadow receiveShadow>
          <capsuleGeometry args={[shinRadius, shinBone, 10, 24]} />
          <meshStandardMaterial
            color={legColor}
            roughness={MATTE_ROUGHNESS}
            metalness={MATTE_METALNESS}
          />
        </mesh>
        <mesh
          position={[0, -shinBone - shoeOffset, 0.045]}
          scale={[1, shoeYScale, 1.48]}
          castShadow
          receiveShadow
        >
          <sphereGeometry args={[shoeRadius, 22, 14]} />
          <meshStandardMaterial
            color={shoeColor}
            roughness={0.78}
            metalness={MATTE_METALNESS}
          />
        </mesh>
      </group>
    </group>
  );
};

type ArmRigProps = {
  name: string;
  sideSign: -1 | 1;
  shoulderX: number;
  shoulderRotation: Vec3;
  elbowRotation: Vec3;
  radius: number;
  sleeveColor: string;
  handColor: string;
};

export const ArmRig: React.FC<ArmRigProps> = ({
  name,
  sideSign,
  shoulderX,
  shoulderRotation,
  elbowRotation,
  radius,
  sleeveColor,
  handColor,
}) => {
  const upperBone = 0.19 + radius * 2;
  const forearmBone = 0.21;
  const handRadius = radius * 0.8;
  const handOffset = radius * 0.45;

  return (
    <group
      name={name}
      position={[sideSign * shoulderX, SHOULDER_LOCAL_Y, 0]}
      rotation={shoulderRotation}
    >
      <mesh name={`${name}-shoulder`} castShadow receiveShadow>
        <sphereGeometry args={[radius * 1.16, 22, 16]} />
        <meshStandardMaterial
          color={sleeveColor}
          roughness={MATTE_ROUGHNESS}
          metalness={MATTE_METALNESS}
        />
      </mesh>
      <mesh position={[0, -upperBone / 2, 0]} castShadow receiveShadow>
        <capsuleGeometry args={[radius, upperBone, 10, 24]} />
        <meshStandardMaterial
          color={sleeveColor}
          roughness={MATTE_ROUGHNESS}
          metalness={MATTE_METALNESS}
        />
      </mesh>
      <group name={`${name}-elbow`} position={[0, -upperBone, 0]} rotation={elbowRotation}>
        <mesh position={[0, -forearmBone / 2, 0]} castShadow receiveShadow>
          <capsuleGeometry args={[radius, forearmBone, 10, 24]} />
          <meshStandardMaterial
            color={sleeveColor}
            roughness={MATTE_ROUGHNESS}
            metalness={MATTE_METALNESS}
          />
        </mesh>
        <group name={`${name}-hand-group`} position={[0, -forearmBone - handOffset, 0]}>
          <mesh
            name={`${name}-hand`}
            scale={[0.96, 1.06, 0.72]}
            castShadow
            receiveShadow
          >
            <sphereGeometry args={[handRadius, 18, 14]} />
            <meshStandardMaterial
              color={handColor}
              roughness={MATTE_ROUGHNESS}
              metalness={MATTE_METALNESS}
            />
          </mesh>
          <group name={`${name}-fingers`}>
            {[-1.32, -0.44, 0.44, 1.32].map((slot, index) => {
              const fingerLength = handRadius * (index === 3 ? 0.88 : index === 0 ? 1.04 : 1.2);
              const fingerRadius = handRadius * (index === 3 ? 0.23 : 0.25);
              const x = slot * handRadius * 0.43;
              const y = -handRadius * 0.78 - (fingerLength + fingerRadius * 2) * 0.44;
              return (
                <mesh
                  key={slot}
                  position={[x, y, 0.006]}
                  rotation={[-0.2, 0, -slot * 0.07]}
                  castShadow
                  receiveShadow
                >
                  <capsuleGeometry args={[fingerRadius, fingerLength, 6, 12]} />
                  <meshStandardMaterial
                    color={handColor}
                    roughness={MATTE_ROUGHNESS}
                    metalness={MATTE_METALNESS}
                  />
                </mesh>
              );
            })}
            <mesh
              position={[-sideSign * handRadius * 0.78, -handRadius * 0.16, handRadius * 0.4]}
              rotation={[-0.42, 0, -sideSign * 0.86]}
              castShadow
              receiveShadow
            >
              <capsuleGeometry args={[handRadius * 0.27, handRadius * 0.9, 6, 12]} />
              <meshStandardMaterial
                color={handColor}
                roughness={MATTE_ROUGHNESS}
                metalness={MATTE_METALNESS}
              />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
};

type EyeBeadsProps = {
  y: number;
  z: number;
  spacing: number;
  radius: number;
  blink?: number;
};

export const EyeBeads: React.FC<EyeBeadsProps> = ({ y, z, spacing, radius, blink = 0 }) => {
  const lid = Math.max(0.12, 1 - blink * 0.88);
  return (
    <>
      <mesh position={[-spacing, y, z]} scale={[1, lid, 1]} castShadow>
        <sphereGeometry args={[radius, 14, 10]} />
        <meshStandardMaterial color="#1A1513" roughness={0.38} metalness={0.02} />
      </mesh>
      <mesh position={[spacing, y, z]} scale={[1, lid, 1]} castShadow>
        <sphereGeometry args={[radius, 14, 10]} />
        <meshStandardMaterial color="#1A1513" roughness={0.38} metalness={0.02} />
      </mesh>
    </>
  );
};

type MouthProps = {
  y: number;
  z: number;
  open?: number;
  wide?: number;
  smile?: number;
  width?: number;
  lipColor: string;
};

export const Mouth: React.FC<MouthProps> = ({
  y,
  z,
  open = 0,
  wide = 0.5,
  smile = 0.2,
  width = 0.05,
  lipColor,
}) => {
  const o = Math.max(0, Math.min(1, open));
  const w = Math.max(0, Math.min(1, wide));
  const s = Math.max(0, Math.min(1, smile));
  const halfW = width * (0.9 + 0.2 * w + 0.1 * o);
  const halfH = 0.0048 + 0.016 * o;
  const innerH = Math.max(0.0022, halfH * (0.34 + 0.5 * o));
  const cornerY = 0.001 + 0.015 * s;
  return (
    <group name="Mouth" position={[0, y, z]}>
      <mesh position={[0, 0, 0.002]} scale={[halfW + 0.0075, halfH + 0.0052, 0.011]}>
        <sphereGeometry args={[1, 24, 14]} />
        <meshStandardMaterial color={lipColor} roughness={0.72} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0, 0.009]} scale={[Math.max(0.006, halfW - 0.006 * (1 - o)), innerH, 0.009]}>
        <sphereGeometry args={[1, 24, 14]} />
        <meshStandardMaterial color="#2E1513" roughness={0.9} metalness={0} />
      </mesh>
      {s > 0.04 ? (
        <>
          <mesh position={[-halfW * 1.02, cornerY, 0.004]} scale={[0.011, 0.006, 0.009]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color={lipColor} roughness={0.72} metalness={0.04} />
          </mesh>
          <mesh position={[halfW * 1.02, cornerY, 0.004]} scale={[0.011, 0.006, 0.009]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color={lipColor} roughness={0.72} metalness={0.04} />
          </mesh>
        </>
      ) : null}
    </group>
  );
};

export const SHOULDER_REST: { left: Vec3; right: Vec3 } = {
  left: [0, 0, -0.15],
  right: [0, 0, 0.15],
};

export const ZERO_ROTATION: Vec3 = [0, 0, 0];
