import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Crack } from "@/components/Glass/cracks";
import { Vector3 } from "three";
import { placePane, resetRuntime, runtime } from "@/game/runtime";
import {
  chooseRespawnPoint,
  REPEAT_RECOVERY_WINDOW,
  shouldRespawnOnWalkBack,
} from "@/game/pitRecovery";
import { ENDING_TOTAL } from "@/game/cinematics";
import { DEV_STAGE, DEV_START, type Spawn } from "@/physics/PhysicsConfig";
import { STAGES, sectionIndexAt } from "@/stages/meta";
import { LAST_BUILT, WORLD } from "@/stages/world";

export type GameStatus =
  | "MENU"
  | "INTRO"
  | "PLAYING"
  | "PAUSED"
  | "GLASS_DAMAGED"
  | "STAGE_CLEAR"
  | "FAILED"
  | "COMPLETED";
export type FailureCause = "impact" | "integrity" | "fall" | "drop" | "struck";
/** Why the game is paused: by the player, by losing focus, or by a lost controller. */
export type PauseReason = "player" | "focus" | "controller";
type Settings = {
  sound: boolean;
  /** Music volume, 0 to 1. */
  music: number;
  cameraShake: boolean;
  slowMotion: boolean;
  /** The narrator's reflections between the work (see game/reflections). */
  reflections: boolean;
};
type ToggleSetting = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
/** A narrator line: the wry running commentary, or one of the quieter reflections. */
export type Narration = { id: number; text: string; kind?: "reflection" };
type StageCard = { id: number; stage: number };
type Flags = {
  damaged: boolean;
  critical: boolean;
  sections: number[];
  forgot: boolean;
  /** The pane broke: the worker is on his way back to the rack for another. */
  returning: boolean;
};

/** How long the breakage holds the screen before the worker turns for the rack. */
export const BREAK_BEAT_MS = 2600;
/** A delivery in progress, saved each time a stage is cleared. */
export type Save = {
  stage: number;
  integrity: number;
  cracks: Crack[];
  elapsed: number;
  collisions: number;
  retries: number;
  times: number[];
};

const REASONS: Record<FailureCause, string> = {
  impact: "Excessive impact.",
  integrity: "Structural integrity compromised.",
  fall: "Gravity remains undefeated.",
  drop: "You had one job.",
  struck: "Right of way, apparently, was theirs.",
};

/** One factual sentence on what ended the run, from the last recorded blow or fall. */
function failureDetail(cause: FailureCause, stage: number) {
  const hit = runtime.lastHit;
  const recent = hit && runtime.time - hit.time < 1.5;
  const speed = hit ? `${hit.speed.toFixed(1)} m/s` : "";
  switch (cause) {
    case "impact":
      return hit
        ? `The ${hit.part} struck ${hit.label} at ${speed}, with the pane at ${Math.ceil(hit.before)}% integrity.`
        : "A single blow was more than the pane could take.";
    case "integrity":
      return hit
        ? `The cracks had spread too far. The final knock: the ${hit.part} against ${hit.label} at ${speed}.`
        : "The cracks spread until the pane gave way.";
    case "fall":
      return `The worker lost his footing in ${STAGES[stage]?.name.replace(/^The /, "the ") ?? "the stage"} and dropped ${runtime.fallDrop.toFixed(1)} m.`;
    case "struck":
      return hit
        ? `The worker stepped into the path of ${hit.label}.`
        : "The worker stepped into traffic.";
    case "drop":
      if (runtime.glassPosition.y < runtime.feet.y - 3.5)
        return "The pane slipped from both hands and went over the edge.";
      return recent
        ? `Both hands lost the pane, and it came down on ${hit.label}.`
        : "Both hands lost their grip on the pane.";
  }
}

type GameStore = {
  status: GameStatus;
  /** What ended the last pane, for deciding where the worker comes round. */
  failureCause: FailureCause | null;
  /** Bumped when a new pane is stood in the rack: remounts the pane alone, not the world. */
  paneKey: number;
  /** The ending's storyboards: the stage on screen, built and lit in place of the worker's. */
  endingView: number | null;
  /** Furthest stage reached in this delivery: entering a new one shows its card. */
  reached: number;
  integrity: number;
  progress: number;
  /** The stage the worker is in, 0 (briefing) to LAST_BUILT along the continuous route. */
  stage: number;
  /** Section within the stage, for the HUD and the narrator. */
  section: number;
  /** Integrity the pane had when this stage began: what a restart gives back. */
  stageIntegrity: number;
  /** Delivery time when this stage began. */
  stageStart: number;
  stageTimes: number[];
  attempts: number;
  failures: number;
  collisions: number;
  retries: number;
  startedAt: number;
  elapsed: number;
  failedAt: number;
  completedAt: number;
  bestTime: number | null;
  bestGrade: string | null;
  furthest: number;
  save: Save | null;
  failureReason: string;
  failureDetail: string;
  failureLine: string;
  pauseReason: PauseReason;
  resetKey: number;
  narration: Narration | null;
  stageCard: StageCard | null;
  flags: Flags;
  settings: Settings;
  start: () => void;
  beginPlay: () => void;
  /** After a breakage: walk back for another pane. After the end: deliver another. */
  restart: () => void;
  /** The pane is gone: a new one stands in the briefing rack, and the worker walks back for it. */
  walkBack: () => void;
  /** Empty-handed in a pit: return the worker straight to solid ground without penalty. */
  recoverFromPit: () => void;
  /** The worker has walked into stage `index`: no screen, the route simply goes on. */
  enterStage: (index: number) => void;
  /** Start the whole delivery again with a fresh pane. */
  restartJourney: () => void;
  continueJourney: () => void;
  /** Development: build stage `index` and play it at once. */
  playStage: (index: number, integrity?: number) => void;
  pause: (reason?: PauseReason) => void;
  resume: () => void;
  goMenu: () => void;
  damage: (amount: number, cause: FailureCause) => void;
  fail: (cause: FailureCause) => void;
  updateProgress: (progress: number) => void;
  enterSection: (section: number) => void;
  clearStage: () => void;
  nextStage: () => void;
  complete: () => void;
  say: (text: string, kind?: Narration["kind"]) => void;
  forgotPane: () => void;
  toggleSetting: (key: ToggleSetting) => void;
  setMusicVolume: (volume: number) => void;
  setEndingView: (stage: number | null) => void;
  /** Jump past the ending's storyboards and window to the delivery note. */
  skipEnding: () => void;
};

let narrationId = 0;
const say = (text: string, kind?: Narration["kind"]): Narration => ({ id: ++narrationId, text, kind });
const isActive = (status: GameStatus) => status === "PLAYING" || status === "GLASS_DAMAGED";
const liveStatus = (integrity: number): GameStatus =>
  integrity < 75 ? "GLASS_DAMAGED" : "PLAYING";

/** Each stage's start; dev builds can override it with ?start=x,y. */
export const spawnFor = (stage: number): Spawn => DEV_START ?? WORLD[stage].spawn;

/**
 * The title screen stands over the real start of the delivery: the worker at
 * the site office, the pane waiting in its rack. Starting simply hands over
 * control in that same world, so there is no cut between title and play.
 */
const MENU_STAGE = 0;
function buildMenu() {
  runtime.stageIndex = MENU_STAGE;
  runtime.stageCracks = [];
  resetRuntime(WORLD[MENU_STAGE].spawn, WORLD[MENU_STAGE].rest);
}
buildMenu();

/**
 * Builds the whole route afresh with the worker at the start of `stage`, the
 * pane as given (or in the briefing rack).
 */
function buildStage(stage: number, cracks: Crack[]) {
  runtime.stageIndex = stage;
  runtime.stageCracks = cracks.slice();
  resetRuntime(spawnFor(stage), WORLD[stage].rest);
}

/** S/A/B/C from integrity, clean handling and stage restarts. Time is reported, not graded. */
export function gradeFor(integrity: number, collisions: number, retries: number) {
  const score = integrity - collisions * 1.2 - retries * 2.5;
  if (score >= 88) return "S";
  if (score >= 70) return "A";
  if (score >= 45) return "B";
  return "C";
}

const runningElapsed = (s: { status: GameStatus; elapsed: number; startedAt: number }) =>
  isActive(s.status) ? s.elapsed + (performance.now() - s.startedAt) / 1000 : s.elapsed;

const fresh = (stage: number, integrity: number) => ({
  stage,
  reached: stage,
  failureCause: null,
  integrity,
  stageIntegrity: integrity,
  progress: 0,
  section: 0,
  failedAt: 0,
  completedAt: 0,
  failureReason: "",
  failureDetail: "",
  failureLine: "",
  stageCard: { id: ++narrationId, stage },
  endingView: null,
  flags: {
    damaged: integrity < 100,
    critical: integrity < 25,
    sections: [0],
    forgot: false,
    returning: false,
  },
});

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => {
      /** Enters `stage` live, with the pane at `integrity` and carrying `cracks`. */
      const enter = (
        stage: number,
        integrity: number,
        cracks: Crack[],
        extra: Partial<GameStore> = {},
        line: string | null = STAGES[stage].line,
      ) => {
        buildStage(stage, cracks);
        set((s) => ({
          ...fresh(stage, integrity),
          status: liveStatus(integrity),
          startedAt: performance.now(),
          stageStart: extra.elapsed ?? s.elapsed,
          resetKey: s.resetKey + 1,
          narration: line ? say(line) : null,
          furthest: Math.max(s.furthest, stage),
          ...extra,
        }));
      };

      return {
        status: "MENU",
        failureCause: null,
        paneKey: 0,
        endingView: null,
        reached: 0,
        integrity: 100,
        progress: 0,
        stage: MENU_STAGE,
        section: 0,
        stageIntegrity: 100,
        stageStart: 0,
        stageTimes: [],
        attempts: 0,
        failures: 0,
        collisions: 0,
        retries: 0,
        startedAt: 0,
        elapsed: 0,
        failedAt: 0,
        completedAt: 0,
        bestTime: null,
        bestGrade: null,
        furthest: 0,
        save: null,
        failureReason: "",
        failureDetail: "",
        failureLine: "",
        pauseReason: "player",
        resetKey: 0,
        narration: null,
        stageCard: null,
        flags: { damaged: false, critical: false, sections: [0], forgot: false, returning: false },
        settings: { sound: true, music: 0.6, cameraShake: true, slowMotion: true, reflections: true },
        start: () => {
          const stage = Math.min(DEV_STAGE ?? 0, LAST_BUILT);
          const common = {
            attempts: get().attempts + 1,
            collisions: 0,
            retries: 0,
            elapsed: 0,
            stageTimes: [],
          };
          if (stage > 0) {
            enter(stage, 100, [], common);
            return;
          }
          // From the title screen the world is already the start of the delivery:
          // hand over control in place, and let the camera glide down into play.
          const fromTitle = get().status === "MENU";
          if (!fromTitle) buildStage(0, []);
          runtime.titleOut = runtime.realTime;
          set((s) => ({
            ...fresh(0, 100),
            ...common,
            status: "PLAYING",
            stageStart: 0,
            startedAt: performance.now(),
            resetKey: fromTitle ? s.resetKey : s.resetKey + 1,
            narration: say(STAGES[0].line),
          }));
        },
        beginPlay: () => {
          if (get().status !== "INTRO") return;
          set({
            status: "PLAYING",
            startedAt: performance.now(),
            narration: say(STAGES[0].line),
            stageCard: { id: ++narrationId, stage: 0 },
          });
        },
        restart: () => {
          const s = get();
          // No stage restarts on a continuous route: a broken pane means the walk back.
          if (s.status === "FAILED") get().walkBack();
          else if (s.status === "COMPLETED") get().restartJourney();
        },
        walkBack: () => {
          const s = get();
          if (s.status !== "FAILED") return;
          // Someone who fell, was knocked down, or dropped into a pit during the breakage beat
          // comes round on solid ground at the start of that stage.
          const stageMeta = WORLD[s.stage];
          const needsRespawn = shouldRespawnOnWalkBack({
            failureCause: s.failureCause,
            feetY: runtime.feet.y,
            stageFloorY: stageMeta.floor,
            grounded: runtime.grounded,
            lastSafeY: runtime.lastSafeStage === s.stage ? runtime.lastSafe.y : null,
          });
          if (needsRespawn) {
            const at = chooseRespawnPoint({
              stageSpawn: spawnFor(s.stage),
              lastSafe: runtime.lastSafe,
              lastSafeStage: runtime.lastSafeStage,
              currentStage: s.stage,
              stageFloorY: stageMeta.floor,
              preferStageSpawn: true,
            });
            runtime.teleport = new Vector3(at.x, at.y, at.z);
          }
          placePane(WORLD[0].rest!);
          set({
            status: "PLAYING",
            integrity: 100,
            stageIntegrity: 100,
            paneKey: s.paneKey + 1,
            startedAt: performance.now(),
            failureCause: null,
            narration: say(
              s.stage === 0
                ? "There is another in the rack. Gently, this time."
                : "No spares on the job. The next pane is back in the rack at the site office.",
            ),
            stageCard: null,
            flags: { ...s.flags, damaged: false, critical: false, forgot: false, returning: true },
          });
        },
        recoverFromPit: () => {
          const s = get();
          if (!isActive(s.status)) return;
          const stageMeta = WORLD[s.stage];
          const repeatedFall =
            runtime.realTime - runtime.lastPitRecovery < REPEAT_RECOVERY_WINDOW;
          runtime.lastPitRecovery = runtime.realTime;
          const at = chooseRespawnPoint({
            stageSpawn: spawnFor(s.stage),
            lastSafe: runtime.lastSafe,
            lastSafeStage: runtime.lastSafeStage,
            currentStage: s.stage,
            stageFloorY: stageMeta.floor,
            preferStageSpawn: false,
            repeatedFall,
          });
          runtime.teleport = new Vector3(at.x, at.y, at.z);
          set({ narration: say("Back on solid ground. Mind the drop.") });
        },
        enterStage: (index) => {
          const s = get();
          if (index === s.stage || index < 0 || index > LAST_BUILT) return;
          runtime.stageIndex = index;
          const elapsed = runningElapsed(s);
          const forward = index > s.stage;
          const first = index > s.reached;
          const holding =
            runtime.glassIntact && !runtime.pickup && (runtime.grip[0] || runtime.grip[1]);
          const times = [...s.stageTimes];
          if (first) times[s.stage] = elapsed - s.stageStart;
          const all = STAGES[index].sections.map((_, i) => i);
          const line = holding ? STAGES[index].line : "You will be wanting the glass.";
          set({
            stage: index,
            section: sectionIndexAt(WORLD[index], runtime.feet.x),
            reached: Math.max(s.reached, index),
            furthest: Math.max(s.furthest, index),
            stageTimes: times,
            stageStart: first ? elapsed : s.stageStart,
            stageIntegrity: first ? s.integrity : s.stageIntegrity,
            stageCard: first ? { id: ++narrationId, stage: index } : s.stageCard,
            narration: first || (forward && !holding && !s.flags.forgot) ? say(line) : s.narration,
            // Somewhere already walked through says nothing new on the way back.
            flags: {
              ...s.flags,
              sections: first ? [0] : all,
              forgot: s.flags.forgot || (forward && !holding),
            },
            // Carrying the pane on into a stage saves the delivery there.
            save:
              forward && holding
                ? {
                    stage: index,
                    integrity: s.integrity,
                    cracks: runtime.cracks.slice(),
                    elapsed,
                    collisions: s.collisions,
                    retries: s.retries,
                    times,
                  }
                : s.save,
          });
        },
        restartJourney: () => {
          const s = get();
          enter(0, 100, [], {
            attempts: s.attempts + 1,
            collisions: 0,
            retries: 0,
            elapsed: 0,
            stageTimes: [],
          });
        },
        continueJourney: () => {
          const save = get().save;
          if (!save || save.stage > LAST_BUILT) return;
          enter(save.stage, save.integrity, save.cracks, {
            attempts: get().attempts + 1,
            collisions: save.collisions,
            retries: save.retries,
            elapsed: save.elapsed,
            stageTimes: save.times,
          });
        },
        playStage: (index, integrity = 100) => {
          enter(Math.max(0, Math.min(LAST_BUILT, index)), integrity, [], {
            collisions: 0,
            retries: 0,
            elapsed: 0,
            stageTimes: [],
          });
        },
        pause: (reason = "player") => {
          const s = get();
          if (!isActive(s.status)) return;
          set({ status: "PAUSED", pauseReason: reason, elapsed: runningElapsed(s) });
        },
        resume: () => {
          const s = get();
          if (s.status !== "PAUSED") return;
          set({ status: liveStatus(s.integrity), startedAt: performance.now() });
        },
        goMenu: () => {
          buildMenu();
          set((s) => ({
            ...fresh(MENU_STAGE, 100),
            stageCard: null,
            status: "MENU",
            narration: null,
            resetKey: s.resetKey + 1,
          }));
        },
        damage: (amount, cause) => {
          const s = get();
          if (!isActive(s.status) || amount <= 0) return;
          const integrity = Math.max(0, s.integrity - amount);
          const collisions = s.collisions + (amount >= 4 ? 1 : 0);
          if (integrity <= 0) {
            set({ integrity: 0, collisions });
            get().fail(cause);
            return;
          }
          let narration = s.narration;
          let flags = s.flags;
          if (!flags.damaged && amount >= 4) {
            narration = say("There was probably a reason they asked you to handle this carefully.");
            flags = { ...flags, damaged: true };
          } else if (!flags.critical && integrity < 25) {
            narration = say("You seem to have misunderstood the concept of carrying.");
            flags = { ...flags, critical: true };
          }
          set({ integrity, collisions, narration, flags, status: liveStatus(integrity) });
        },
        fail: (cause) => {
          const s = get();
          if (!isActive(s.status)) return;
          runtime.cineStart = runtime.realTime;
          // No report to dismiss: the breakage plays out, then the worker simply
          // carries on, empty-handed, back toward the rack (see walkBack).
          const failedAt = performance.now();
          window.setTimeout(() => {
            const now = get();
            if (now.status === "FAILED" && now.failedAt === failedAt) now.walkBack();
          }, BREAK_BEAT_MS);
          set({
            status: "FAILED",
            failureCause: cause,
            // The pane is gone: there is nothing left to continue a saved delivery with.
            save: null,
            failures: s.failures + 1,
            // Panes broken on this delivery: each one is another walk back, and costs the grade.
            retries: s.retries + 1,
            elapsed: runningElapsed(s),
            failedAt,
            failureReason: REASONS[cause],
            failureDetail: failureDetail(cause, s.stage),
            failureLine: s.progress > 80 ? "You were almost there." : "Well, that's unfortunate.",
            narration: null,
            stageCard: null,
          });
        },
        updateProgress: (progress) => set({ progress: Math.min(100, Math.max(0, progress)) }),
        enterSection: (section) => {
          const s = get();
          if (section === s.section) return;
          const seen = s.flags.sections.includes(section);
          const line = STAGES[s.stage].sections[section]?.line;
          const live = isActive(s.status);
          set({
            section,
            flags: seen ? s.flags : { ...s.flags, sections: [...s.flags.sections, section] },
            narration: !seen && line && live ? say(line) : s.narration,
          });
        },
        clearStage: () => {
          // Only the end of the built route stops play; every other stage just leads on.
          const s = get();
          if (!isActive(s.status) || s.stage !== LAST_BUILT) return;
          const elapsed = runningElapsed(s);
          const times = [...s.stageTimes];
          times[s.stage] = elapsed - s.stageStart;
          set({
            status: "STAGE_CLEAR",
            elapsed,
            stageTimes: times,
            progress: 100,
            save: null,
            furthest: Math.max(s.furthest, s.stage),
            narration: null,
            stageCard: null,
          });
        },
        nextStage: () => {
          // Beyond the built route there is nothing to walk into yet.
          const s = get();
          if (s.status !== "STAGE_CLEAR" || s.stage + 1 > LAST_BUILT) return;
          enter(s.stage + 1, s.integrity, runtime.cracks, { elapsed: s.elapsed });
        },
        complete: () => {
          const s = get();
          if (!isActive(s.status)) return;
          runtime.cineStart = runtime.realTime;
          const elapsed = runningElapsed(s);
          const times = [...s.stageTimes];
          times[s.stage] = elapsed - s.stageStart;
          const grade = gradeFor(s.integrity, s.collisions, s.retries);
          const order = ["S", "A", "B", "C"];
          const bestGrade =
            s.bestGrade === null || order.indexOf(grade) < order.indexOf(s.bestGrade)
              ? grade
              : s.bestGrade;
          set({
            status: "COMPLETED",
            elapsed,
            stageTimes: times,
            progress: 100,
            completedAt: performance.now(),
            narration: null,
            stageCard: null,
            save: null,
            bestGrade,
            bestTime: s.bestTime === null ? elapsed : Math.min(s.bestTime, elapsed),
          });
        },
        say: (text, kind) => set({ narration: say(text, kind) }),
        forgotPane: () => {
          const s = get();
          if (s.flags.forgot || !isActive(s.status)) return;
          set({ narration: say("You will be wanting the glass."), flags: { ...s.flags, forgot: true } });
        },
        toggleSetting: (key) =>
          set((s) => ({ settings: { ...s.settings, [key]: !s.settings[key] } })),
        setMusicVolume: (volume) =>
          set((s) => ({ settings: { ...s.settings, music: Math.max(0, Math.min(1, volume)) } })),
        setEndingView: (stage) => {
          if (get().endingView !== stage) set({ endingView: stage });
        },
        skipEnding: () => {
          if (get().status !== "COMPLETED") return;
          const t = runtime.realTime - runtime.cineStart;
          if (t < ENDING_TOTAL) runtime.cineStart = runtime.realTime - ENDING_TOTAL;
          set({ endingView: null });
        },
      };
    },
    {
      name: "handle-with-care",
      // 5: music volume and reflections joined the settings.
      version: 5,
      partialize: (s) => ({
        attempts: s.attempts,
        failures: s.failures,
        bestTime: s.bestTime,
        bestGrade: s.bestGrade,
        furthest: s.furthest,
        save: s.save,
        settings: s.settings,
      }),
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as Partial<GameStore>;
        return {
          attempts: p.attempts ?? 0,
          failures: p.failures ?? 0,
          // Times from the single-hall route are not comparable with the full delivery.
          bestTime: version >= 4 ? (p.bestTime ?? null) : null,
          bestGrade: version >= 4 ? (p.bestGrade ?? null) : null,
          furthest: p.furthest ?? 0,
          save: version >= 4 ? (p.save ?? null) : null,
          settings: {
            sound: p.settings?.sound ?? true,
            music: p.settings?.music ?? 0.6,
            cameraShake: p.settings?.cameraShake ?? true,
            slowMotion: p.settings?.slowMotion ?? true,
            reflections: p.settings?.reflections ?? true,
          },
        } as GameStore;
      },
    },
  ),
);

export const isPlaying = () => isActive(useGameStore.getState().status);
