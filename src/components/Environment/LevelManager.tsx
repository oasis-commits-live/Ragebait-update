import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useLayoutEffect, useRef } from "react";
import type { Group } from "three";
import { StageFrameContext, type StageFrame } from "@/stages/frame";
import { STAGES } from "@/stages/meta";
import { STAGE_LEVELS } from "@/stages/registry";
import { BUILT, ORIGINS } from "@/stages/world";
import { useGameStore } from "@/store/gameStore";

/** Each built stage's place in the world, made once so the frames stay stable. */
const FRAMES: StageFrame[] = ORIGINS.map((o, i) => ({
  x: o.x,
  y: o.y,
  from: STAGES[i].join!.from,
  to: STAGES[i].join!.to,
  index: i,
}));

/** One stretch of the route, in its own coordinates, at its place in the world. */
function StagePiece({ index, visible }: { index: number; visible: boolean }) {
  const frame = FRAMES[index];
  const meta = STAGES[index];
  const Level = STAGE_LEVELS[index];
  const group = useRef<Group>(null);
  // A hidden stage skips the per-frame transform pass: three.js would otherwise
  // recompute thousands of matrices nobody can see. It catches up on the frame
  // it is shown; anything that needs a hidden object's world transform (the
  // physics bindings, getWorldPosition) refreshes it itself.
  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    const update = g.updateMatrixWorld.bind(g);
    g.updateMatrixWorld = (force?: boolean) => {
      if (g.visible) update(force);
    };
  }, []);
  if (!Level) return null;
  const mid = (frame.from + frame.to) / 2;
  const half = (frame.to - frame.from) / 2;
  return (
    <StageFrameContext.Provider value={frame}>
      <group ref={group} position={[frame.x, frame.y, 0]} visible={visible}>
        {/* Catch floor under this stretch only: anything that falls off the route lands here. */}
        <RigidBody type="fixed" colliders={false} position={[mid, meta.floor - 0.2, -4]}>
          <CuboidCollider args={[half + 0.05, 0.2, 24]} />
        </RigidBody>
        <Level />
      </group>
    </StageFrameContext.Provider>
  );
}

/**
 * Builds the whole route at once: every stage with geometry, end to end. They
 * stay built, so whatever the worker moved stays moved if he walks back. Only
 * the stage he is in and its neighbours are drawn.
 */
export function LevelManager() {
  // The ending's storyboards show places the worker is not in: build those instead.
  const stage = useGameStore((s) => s.endingView ?? s.stage);
  return (
    <group>
      {Array.from({ length: BUILT }, (_, i) => (
        <StagePiece key={i} index={i} visible={Math.abs(i - stage) <= 1} />
      ))}
    </group>
  );
}
