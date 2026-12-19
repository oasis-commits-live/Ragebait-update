import { useEffect } from "react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { audio } from "@/audio/AudioManager";
import { GameScene } from "@/components/GameScene";
import { UIManager } from "@/components/UI/UIManager";
import { useReflections } from "@/game/reflections";
import { runtime } from "@/game/runtime";
import { input, useInputStatus, useInputSystem } from "@/input/InputSystem";
import { useInputSettings } from "@/input/settings";
import { useGameStore } from "@/store/gameStore";

if (import.meta.env.DEV) {
  Object.assign(window, {
    __hwc: {
      store: useGameStore,
      runtime,
      input,
      inputStatus: useInputStatus,
      inputSettings: useInputSettings,
      audio,
    },
  });
}

export default function App() {
  useInputSystem();
  const sound = useGameStore((s) => s.settings.sound);
  const music = useGameStore((s) => s.settings.music);
  const status = useGameStore((s) => s.status);
  useEffect(() => audio.setMuted(!sound), [sound]);
  useEffect(() => audio.setMusicVolume(music), [music]);
  // The piano dips when the glass goes and when the game is paused, and gives way to the ending's own score.
  useEffect(
    () =>
      audio.setMusicMood(
        status === "PAUSED"
          ? "paused"
          : status === "FAILED"
            ? "break"
            : status === "COMPLETED"
              ? "ending"
              : "play",
      ),
    [status],
  );
  useReflections();
  return (
    <main className="game-shell">
      {/* The game window: the HUD lives in the bars above and below it, never over it. */}
      <div className="viewport">
        <GameScene />
      </div>
      <UIManager />
      {/* Vercel Speed Insights: real-user performance metrics, reported once deployed on Vercel. */}
      <SpeedInsights />
    </main>
  );
}
