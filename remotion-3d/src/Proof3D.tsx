import React from "react";
import { AbsoluteFill } from "remotion";
import {
  Finora3D,
  finoraDefaultProps,
  FINORA_3D_FRAMES,
  resolveFinoraBeats,
  type Finora3DBeat,
  type Finora3DProps,
  type Finora3DWorld,
} from "./Finora3D";

export const PROOF3D_FRAMES = 1;
export const PROOF_FRAMES = [45, 320, 610, 830] as const;

const PROOF_SHOTS: Record<Finora3DWorld, string> = {
  table: "claim",
  pages: "leftover",
  tablet: "april",
  cta: "button",
};

const PROOF_WORLDS: Finora3DWorld[] = ["table", "pages", "tablet", "cta"];

function proofFrames(beats: Finora3DBeat[]): number[] {
  return PROOF_WORLDS.map((world, index) => {
    const worldBeats = beats.filter((beat) => beat.world === world);
    const picked = worldBeats.find((beat) => beat.shot === PROOF_SHOTS[world]) ?? worldBeats[0];
    if (!picked) {
      return PROOF_FRAMES[index];
    }
    return Math.min(picked.startFrame + Math.floor(picked.durationInFrames * 0.58), FINORA_3D_FRAMES - 1);
  });
}

export const Proof3D: React.FC<Finora3DProps> = (props) => {
  const beats = resolveFinoraBeats(props.beats);
  const frames = proofFrames(beats);
  return (
    <AbsoluteFill style={{ backgroundColor: "#06120f" }}>
      {frames.map((at, index) => {
        const col = index % 2;
        const row = Math.floor(index / 2);
        return (
          <div
            key={`${at}-${index}`}
            style={{
              position: "absolute",
              left: col * 1080,
              top: row * 1920,
              width: 1080,
              height: 1920,
              overflow: "hidden",
            }}
          >
            <Finora3D {...finoraDefaultProps} {...props} beats={beats} frameOverride={at} />
            <div
              style={{
                position: "absolute",
                left: "50%",
                bottom: 18,
                transform: "translateX(-50%)",
                padding: "8px 16px",
                borderRadius: 999,
                background: "rgba(4,14,11,0.88)",
                border: "1px solid rgba(230,181,110,0.55)",
                color: "#F3D39C",
                fontFamily: "Arial, sans-serif",
                fontSize: 22,
                fontWeight: 700,
                letterSpacing: 3,
                whiteSpace: "nowrap",
              }}
            >
              {index + 1} · {at}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
