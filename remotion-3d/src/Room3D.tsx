import React from "react";

export type RoomMood = "day" | "night";

type Room3DProps = {
  mood?: RoomMood;
  tableDecor?: boolean;
};

const WALL_FRONT_Z = -2.98;
const ACCENT_Z = WALL_FRONT_Z + 0.008;
const ACCENT_CENTER_Y = 1.38;
const ACCENT_RADIUS = 1.32;
const FLOOR_LINES = [-2.62, -2.07, -1.52, -0.97, -0.42, 0.13, 0.68, 1.23, 1.78];

const PALETTES = {
  day: {
    background: "#D7D0C3",
    wall: "#D8D0C2",
    accent: "#E2DBCE",
    trim: "#C2B49F",
    floor: "#8A5B38",
    seam: "#5F3C26",
    rug: "#D0C1A8",
    sofa: "#68756A",
    cushion: "#7B877A",
    sofaLeg: "#4D3424",
    coffeeWood: "#B5865C",
    kitchenWood: "#BE966E",
    frameWood: "#4A3728",
    clockFace: "#F3E8D5",
    clockEmissive: "#FFE1B0",
    clockGlow: 0.16,
    windowPane: "#B8D3DE",
    windowEmissive: "#B8D3DE",
    windowGlow: 0.22,
    lampShade: "#F1E1C4",
    lampEmissive: "#FFC574",
    lampGlow: 0.18,
    ceramic: "#EFE6D8",
    bowl: "#B86A4D",
    sideWood: "#6A4A33",
    brass: "#B58A4D",
  },
  night: {
    background: "#080D14",
    wall: "#1C2733",
    accent: "#253141",
    trim: "#19222E",
    floor: "#3F2D21",
    seam: "#1D130D",
    rug: "#4B4641",
    sofa: "#3B4A57",
    cushion: "#495B69",
    sofaLeg: "#1C1714",
    coffeeWood: "#5A4030",
    kitchenWood: "#6F5B47",
    frameWood: "#221B18",
    clockFace: "#E9D6B8",
    clockEmissive: "#FFD08A",
    clockGlow: 0.95,
    windowPane: "#13263D",
    windowEmissive: "#507CAA",
    windowGlow: 0.95,
    lampShade: "#E6CBA2",
    lampEmissive: "#FFB966",
    lampGlow: 1.15,
    ceramic: "#B7AF9F",
    bowl: "#6E4838",
    sideWood: "#33251C",
    brass: "#8A6538",
  },
} as const;

const Sofa: React.FC<{ palette: (typeof PALETTES)["day"] | (typeof PALETTES)["night"] }> = ({
  palette,
}) => {
  return (
    <group name="Sofa" position={[0, 0, -2.02]}>
      <mesh position={[0, 0.16, -0.04]} castShadow receiveShadow>
        <boxGeometry args={[2.12, 0.18, 0.82]} />
        <meshStandardMaterial color={palette.sofa} roughness={0.9} metalness={0.02} />
      </mesh>

      {[-0.5, 0.5].map((x, index) => (
        <mesh
          key={`sofa-seat-${index}`}
          position={[x, 0.285, 0]}
          scale={[1.2, 0.28, 0.95]}
          castShadow
          receiveShadow
        >
          <sphereGeometry args={[0.38, 28, 20]} />
          <meshStandardMaterial color={palette.cushion} roughness={0.92} metalness={0.02} />
        </mesh>
      ))}

      <mesh
        position={[0, 0.68, -0.53]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
        receiveShadow
      >
        <capsuleGeometry args={[0.11, 1.72, 10, 24]} />
        <meshStandardMaterial color={palette.sofa} roughness={0.9} metalness={0.02} />
      </mesh>
      {[-0.45, 0.45].map((x, index) => (
        <mesh
          key={`sofa-back-${index}`}
          position={[x, 0.7, -0.38]}
          scale={[2.3, 1, 0.65]}
          castShadow
          receiveShadow
        >
          <capsuleGeometry args={[0.18, 0.3, 10, 24]} />
          <meshStandardMaterial color={palette.cushion} roughness={0.92} metalness={0.02} />
        </mesh>
      ))}

      {[-1.03, 1.03].map((x, index) => (
        <group key={`sofa-arm-${index}`} position={[x, 0, -0.02]}>
          <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.16, 0.52, 0.84]} />
            <meshStandardMaterial color={palette.sofa} roughness={0.9} metalness={0.02} />
          </mesh>
          <mesh position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[0.11, 0.6, 8, 20]} />
            <meshStandardMaterial color={palette.cushion} roughness={0.92} metalness={0.02} />
          </mesh>
        </group>
      ))}

      {[-0.9, 0.9].flatMap((x) =>
        [-0.3, 0.28].map((z, index) => (
          <mesh
            key={`sofa-leg-${x}-${index}`}
            position={[x, 0.045, z]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.04, 0.035, 0.09, 16]} />
            <meshStandardMaterial color={palette.sofaLeg} roughness={0.7} metalness={0.08} />
          </mesh>
        )),
      )}
    </group>
  );
};

const CoffeeTable: React.FC<{
  palette: (typeof PALETTES)["day"] | (typeof PALETTES)["night"];
}> = ({ palette }) => {
  return (
    <group name="CoffeeTable" position={[0, 0, -1.0]}>
      <mesh position={[0, 0.225, 0]} scale={[1, 1, 0.68]} castShadow receiveShadow>
        <cylinderGeometry args={[0.5, 0.5, 0.055, 40]} />
        <meshStandardMaterial color={palette.coffeeWood} roughness={0.74} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0.13, 0]} scale={[1, 1, 0.68]} castShadow receiveShadow>
        <cylinderGeometry args={[0.39, 0.39, 0.025, 32]} />
        <meshStandardMaterial color={palette.coffeeWood} roughness={0.78} metalness={0.04} />
      </mesh>
      {[-0.34, 0.34].flatMap((x) =>
        [-0.22, 0.22].map((z, index) => (
          <mesh
            key={`coffee-leg-${x}-${index}`}
            position={[x, 0.1, z]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.026, 0.026, 0.2, 14]} />
            <meshStandardMaterial color={palette.sofaLeg} roughness={0.72} metalness={0.06} />
          </mesh>
        )),
      )}
      <group name="CoffeeMug" position={[0.26, 0.252, 0.06]}>
        <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.052, 0.047, 0.1, 24]} />
          <meshStandardMaterial color={palette.ceramic} roughness={0.74} metalness={0.02} />
        </mesh>
        <mesh position={[0.056, 0.052, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <torusGeometry args={[0.028, 0.009, 8, 18]} />
          <meshStandardMaterial color={palette.ceramic} roughness={0.74} metalness={0.02} />
        </mesh>
      </group>
    </group>
  );
};

const KitchenTable: React.FC<{
  palette: (typeof PALETTES)["day"] | (typeof PALETTES)["night"];
  decor?: boolean;
}> = ({ palette, decor = true }) => {
  return (
    <group name="KitchenTable" position={[2.55, 0, -2.2]}>
      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.26, 0.075, 0.78]} />
        <meshStandardMaterial color={palette.kitchenWood} roughness={0.74} metalness={0.03} />
      </mesh>
      {[-0.5, 0.5].flatMap((x) =>
        [-0.29, 0.29].map((z, index) => (
          <mesh
            key={`kitchen-leg-${x}-${index}`}
            position={[x, 0.36, z]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.065, 0.72, 0.065]} />
            <meshStandardMaterial color={palette.kitchenWood} roughness={0.78} metalness={0.03} />
          </mesh>
        )),
      )}
      {decor ? (
        <>
          <mesh position={[-0.18, 0.805, 0.05]} castShadow receiveShadow>
            <cylinderGeometry args={[0.095, 0.07, 0.055, 24]} />
            <meshStandardMaterial color={palette.bowl} roughness={0.72} metalness={0.02} />
          </mesh>
          <mesh position={[0.27, 0.83, 0.12]} castShadow receiveShadow>
            <cylinderGeometry args={[0.045, 0.04, 0.11, 20]} />
            <meshStandardMaterial color={palette.ceramic} roughness={0.72} metalness={0.02} />
          </mesh>
        </>
      ) : null}
    </group>
  );
};

const SideLamp: React.FC<{
  palette: (typeof PALETTES)["day"] | (typeof PALETTES)["night"];
  night: boolean;
}> = ({ palette, night }) => {
  return (
    <group name="SideTableLamp" position={[-1.56, 0, -2.12]}>
      <mesh position={[0, 0.43, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.25, 0.25, 0.045, 32]} />
        <meshStandardMaterial color={palette.sideWood} roughness={0.74} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.035, 0.035, 0.42, 16]} />
        <meshStandardMaterial color={palette.sideWood} roughness={0.74} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.15, 0.16, 0.035, 28]} />
        <meshStandardMaterial color={palette.sideWood} roughness={0.74} metalness={0.04} />
      </mesh>

      <mesh position={[0, 0.47, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.1, 0.115, 0.035, 24]} />
        <meshStandardMaterial color={palette.brass} roughness={0.35} metalness={0.72} />
      </mesh>
      <mesh position={[0, 0.615, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.014, 0.014, 0.27, 14]} />
        <meshStandardMaterial color={palette.brass} roughness={0.35} metalness={0.72} />
      </mesh>
      <mesh position={[0, 0.84, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.105, 0.172, 0.19, 28, 1, true]} />
        <meshStandardMaterial
          color={palette.lampShade}
          emissive={palette.lampEmissive}
          emissiveIntensity={palette.lampGlow}
          roughness={0.72}
          metalness={0.02}
          side={2}
        />
      </mesh>
      <mesh position={[0, 0.8, 0]}>
        <sphereGeometry args={[0.047, 18, 12]} />
        <meshStandardMaterial
          color="#FFF1D7"
          emissive={palette.lampEmissive}
          emissiveIntensity={night ? 2.2 : 0.55}
          roughness={0.4}
          metalness={0}
        />
      </mesh>
      <pointLight
        name="LampLight"
        position={[0.05, 0.82, 0.2]}
        color="#FFC684"
        intensity={night ? 13 : 0.9}
        distance={night ? 5.5 : 3.5}
        decay={2}
      />
    </group>
  );
};

const WallClock: React.FC<{
  palette: (typeof PALETTES)["day"] | (typeof PALETTES)["night"];
}> = ({ palette }) => {
  return (
    <group name="WallClock" position={[-0.55, 2.2, -2.9]}>
      <mesh position={[0, 0, 0.012]} castShadow>
        <torusGeometry args={[0.245, 0.032, 14, 48]} />
        <meshStandardMaterial color={palette.brass} roughness={0.34} metalness={0.78} />
      </mesh>
      <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <cylinderGeometry args={[0.22, 0.22, 0.028, 40]} />
        <meshStandardMaterial
          color={palette.clockFace}
          emissive={palette.clockEmissive}
          emissiveIntensity={palette.clockGlow}
          roughness={0.68}
          metalness={0.02}
        />
      </mesh>
      <group position={[0, 0, 0.035]} rotation={[0, 0, -0.95]}>
        <mesh position={[0, 0.075, 0]}>
          <boxGeometry args={[0.017, 0.15, 0.012]} />
          <meshStandardMaterial color="#2F2722" roughness={0.6} metalness={0.1} />
        </mesh>
      </group>
      <group position={[0, 0, 0.042]} rotation={[0, 0, 0.58]}>
        <mesh position={[0, 0.052, 0]}>
          <boxGeometry args={[0.022, 0.105, 0.012]} />
          <meshStandardMaterial color="#2F2722" roughness={0.6} metalness={0.1} />
        </mesh>
      </group>
      <mesh position={[0, 0, 0.047]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 0.018, 16]} />
        <meshStandardMaterial color={palette.brass} roughness={0.34} metalness={0.78} />
      </mesh>
      <pointLight
        name="ClockGlow"
        position={[0, 0, 0.35]}
        color="#FFD79A"
        intensity={palette.clockGlow > 0.5 ? 2.4 : 0}
        distance={2.2}
        decay={2}
      />
    </group>
  );
};

const WindowFrame: React.FC<{
  palette: (typeof PALETTES)["day"] | (typeof PALETTES)["night"];
}> = ({ palette }) => {
  return (
    <group name="Window" position={[1.95, 2.12, -2.91]}>
      <mesh position={[0, 0, 0.005]}>
        <planeGeometry args={[1.05, 1.15]} />
        <meshStandardMaterial
          color={palette.windowPane}
          emissive={palette.windowEmissive}
          emissiveIntensity={palette.windowGlow}
          roughness={0.35}
          metalness={0.02}
        />
      </mesh>
      <mesh position={[0, 0.615, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[1.25, 0.075, 0.08]} />
        <meshStandardMaterial color={palette.frameWood} roughness={0.78} metalness={0.04} />
      </mesh>
      <mesh position={[0, -0.615, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[1.25, 0.075, 0.08]} />
        <meshStandardMaterial color={palette.frameWood} roughness={0.78} metalness={0.04} />
      </mesh>
      <mesh position={[-0.585, 0, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[0.075, 1.31, 0.08]} />
        <meshStandardMaterial color={palette.frameWood} roughness={0.78} metalness={0.04} />
      </mesh>
      <mesh position={[0.585, 0, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[0.075, 1.31, 0.08]} />
        <meshStandardMaterial color={palette.frameWood} roughness={0.78} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0, 0.045]} castShadow receiveShadow>
        <boxGeometry args={[0.035, 1.15, 0.05]} />
        <meshStandardMaterial color={palette.frameWood} roughness={0.78} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0, 0.045]} castShadow receiveShadow>
        <boxGeometry args={[1.05, 0.035, 0.05]} />
        <meshStandardMaterial color={palette.frameWood} roughness={0.78} metalness={0.04} />
      </mesh>
      <mesh position={[0, -0.675, 0.07]} castShadow receiveShadow>
        <boxGeometry args={[1.34, 0.06, 0.17]} />
        <meshStandardMaterial color={palette.trim} roughness={0.82} metalness={0.03} />
      </mesh>
    </group>
  );
};

export const Room3D: React.FC<Room3DProps> = ({ mood = "day", tableDecor = true }) => {
  const night = mood === "night";
  const palette = PALETTES[mood];

  return (
    <group name="Room3D">
      <color attach="background" args={[palette.background]} />
      <fog attach="fog" args={[palette.background, 8, 18]} />

      <hemisphereLight
        args={[
          night ? "#5C7CA4" : "#FFF7EA",
          night ? "#10151E" : "#71675B",
          night ? 0.62 : 1.12,
        ]}
      />
      <directionalLight
        castShadow
        position={night ? [4.1, 3.8, 1.4] : [3.2, 5.4, 4.6]}
        intensity={night ? 2.05 : 2.75}
        color={night ? "#8CB6E8" : "#FFF1DC"}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-4.5}
        shadow-camera-right={4.5}
        shadow-camera-top={5.2}
        shadow-camera-bottom={-2.2}
        shadow-camera-near={0.5}
        shadow-camera-far={16}
        shadow-bias={-0.0004}
      />
      <directionalLight
        position={night ? [-2.6, 2.2, 3.2] : [-3.4, 2.8, 2.6]}
        intensity={night ? 0.26 : 0.72}
        color={night ? "#FFC893" : "#C7D8E4"}
      />
      {night ? (
        <pointLight
          name="WindowCoolFill"
          position={[1.8, 2.0, -2.35]}
          color="#6F9ED6"
          intensity={4.5}
          distance={6}
          decay={2}
        />
      ) : null}

      <mesh position={[0, -0.04, -0.2]} receiveShadow>
        <boxGeometry args={[7.6, 0.08, 5.6]} />
        <meshStandardMaterial color={palette.floor} roughness={0.78} metalness={0.03} />
      </mesh>
      {FLOOR_LINES.map((z, index) => (
        <mesh key={`floor-seam-${index}`} position={[0, 0.002, z]} receiveShadow>
          <boxGeometry args={[7.5, 0.004, 0.016]} />
          <meshStandardMaterial
            color={palette.seam}
            roughness={0.82}
            metalness={0.02}
            transparent
            opacity={0.4}
          />
        </mesh>
      ))}

      <mesh
        name="Rug"
        position={[0, 0.011, -1.65]}
        scale={[1.1, 1, 0.68]}
        receiveShadow
      >
        <cylinderGeometry args={[1.43, 1.43, 0.022, 56]} />
        <meshStandardMaterial color={palette.rug} roughness={0.95} metalness={0.01} />
      </mesh>

      <mesh position={[0, 2.05, -3.06]} receiveShadow>
        <boxGeometry args={[7.6, 4.2, 0.16]} />
        <meshStandardMaterial color={palette.wall} roughness={0.93} metalness={0.01} />
      </mesh>
      <mesh position={[0, 0.07, -2.94]} receiveShadow>
        <boxGeometry args={[7.5, 0.14, 0.07]} />
        <meshStandardMaterial color={palette.trim} roughness={0.86} metalness={0.02} />
      </mesh>

      <mesh name="WallAccentDisc" position={[0, ACCENT_CENTER_Y, ACCENT_Z]} receiveShadow>
        <circleGeometry args={[ACCENT_RADIUS - 0.02, 64]} />
        <meshStandardMaterial color={palette.accent} roughness={0.94} metalness={0.01} />
      </mesh>
      <mesh name="WallAccentRing" position={[0, ACCENT_CENTER_Y, ACCENT_Z + 0.006]} castShadow>
        <torusGeometry args={[ACCENT_RADIUS, 0.018, 12, 72]} />
        <meshStandardMaterial color={palette.brass} roughness={0.44} metalness={0.55} />
      </mesh>

      <mesh position={[0, 0.06, 2.55]} receiveShadow>
        <boxGeometry args={[7.6, 0.12, 0.12]} />
        <meshStandardMaterial color={palette.wall} roughness={0.93} metalness={0.01} />
      </mesh>

      <Sofa palette={palette} />
      <CoffeeTable palette={palette} />
      <KitchenTable palette={palette} decor={tableDecor} />
      <SideLamp palette={palette} night={night} />
      <WallClock palette={palette} />
      <WindowFrame palette={palette} />
    </group>
  );
};
