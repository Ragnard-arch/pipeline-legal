import React from "react";
import { Composition } from "remotion";
import { Finora3D, finoraDefaultProps, FINORA_3D_FRAMES } from "./Finora3D";
import { Proof3D, PROOF3D_FRAMES } from "./Proof3D";
import {
  FigurineProof3D,
  FIGURINE_PROOF_FRAMES,
  FIGURINE_PROOF_HEIGHT,
  FIGURINE_PROOF_WIDTH,
} from "./FigurineProof3D";
import { StoryReel3D, STORY_3D_FRAMES } from "./StoryReel3D";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Finora3D"
        component={Finora3D}
        durationInFrames={FINORA_3D_FRAMES}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={finoraDefaultProps}
      />
      <Composition
        id="Proof3D"
        component={Proof3D}
        durationInFrames={PROOF3D_FRAMES}
        fps={30}
        width={2160}
        height={3840}
        defaultProps={finoraDefaultProps}
      />
      <Composition
        id="FigurineProof3D"
        component={FigurineProof3D}
        durationInFrames={FIGURINE_PROOF_FRAMES}
        fps={30}
        width={FIGURINE_PROOF_WIDTH}
        height={FIGURINE_PROOF_HEIGHT}
      />
      <Composition
        id="StoryReel3D"
        component={StoryReel3D}
        durationInFrames={STORY_3D_FRAMES}
        fps={30}
        width={1080}
        height={1920}
      />
    </>
  );
};
