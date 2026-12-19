import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { audio } from "@/audio/AudioManager";
import {
  BOARDS,
  CLOSING,
  ENDING,
  ENDING_TOTAL,
  endingPhase,
  type EndingPhase,
} from "@/game/cinematics";
import { bandFor } from "@/game/integrity";
import { NEAR_RACK, runtime } from "@/game/runtime";
import { DELIVERY } from "@/stages/delivery";
import { input, useInputStatus } from "@/input/InputSystem";
import { useInputSettings } from "@/input/settings";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { STAGES } from "@/stages/meta";
import { LAST_BUILT, WORLD } from "@/stages/world";
import { gradeFor, useGameStore, type Narration } from "@/store/gameStore";
import { ControllerOffer, ControlsPanel, SettingsPanel } from "./ControlsPanel";
import { CarryCoach, CarryGauges, DangerEdge, InstallMeter, WindMeter } from "./LiveGauges";
import { Prompt, Prompts } from "./Prompt";
import type { Action } from "@/input/bindings";

type Panel = "controls" | "settings" | "credits" | null;

const stageNo = (i: number) => String(i).padStart(2, "0");

const formatTime = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
};

function BrushStroke({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden>
      <path
        d="M4 30 C 90 18, 200 14, 320 12 S 520 8, 596 6 L 594 14 C 500 16, 380 20, 270 24 S 80 34, 10 38 Z"
        fill="currentColor"
      />
      <path
        d="M40 34 C 160 26, 300 22, 470 16"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        opacity=".5"
      />
    </svg>
  );
}

function Title() {
  return (
    <div className="title" aria-label="Handle With Care">
      <div className="title-handle">HANDLE</div>
      <div className="title-care">WITH CARE</div>
      <BrushStroke className="title-brush" />
      <div className="tagline">
        One wrong move…
        <br />
        and it's over.
        <BrushStroke className="tagline-brush" />
      </div>
    </div>
  );
}

function PaneIcon({ integrity }: { integrity: number }) {
  const level =
    integrity < 25 ? 4 : integrity < 50 ? 3 : integrity < 75 ? 2 : integrity < 95 ? 1 : 0;
  return (
    <svg className="pane-icon" viewBox="0 0 28 40" aria-hidden>
      <rect x="2" y="2" width="24" height="36" rx="1" />
      {level >= 1 && <path d="M17 9 L13 15 L19 18" />}
      {level >= 2 && <path d="M13 15 L7 21 M19 18 L23 26" />}
      {level >= 3 && <path d="M7 21 L9 31 M13 15 L15 27 L11 35" />}
      {level >= 4 && <path d="M23 26 L18 33 M4 12 L10 9 M15 27 L24 34" />}
    </svg>
  );
}

/*
 * The HUD is cut into pieces that each listen to their own slice of the game:
 * the clock ticks four times a second and the route moves with every step, and
 * neither may re-render the rest (the controls sheet alone is two dozen key
 * prompts). A re-render of the whole HUD on every tick shows up as a hitch.
 */

/** The red edge as the pane weakens. */
function HudDanger() {
  const integrity = useGameStore((s) => s.integrity);
  return <DangerEdge integrity={integrity} />;
}

/** Glass integrity, top left. */
function HudIntegrity() {
  const integrity = useGameStore((s) => s.integrity);
  const band = bandFor(integrity);
  const tone = integrity < 25 ? "critical" : integrity < 50 ? "warning" : "ok";
  return (
    <div className="hud-integrity hwc-panel" data-tone={tone}>
      <PaneIcon integrity={integrity} />
      <div>
        <span className="hud-label">Glass integrity</span>
        <div className="integrity-row">
          <div className="integrity-track">
            <span style={{ width: `${integrity}%` }} />
          </div>
          <strong>{Math.ceil(integrity)}%</strong>
        </div>
        <span className="integrity-band" data-band={band.id} key={band.id}>
          {band.label}
          {band.id !== "good" && <small> · {band.note}</small>}
        </span>
      </div>
    </div>
  );
}

/** The stage, its section and the route strip, top centre. */
function HudRoute() {
  const progress = useGameStore((s) => s.progress);
  const stageIndex = useGameStore((s) => s.stage);
  const section = useGameStore((s) => s.section);
  const stage = WORLD[stageIndex];
  const ticks = useMemo(() => {
    const end = stage.install ? DELIVERY.x - PHYSICS.carry.gripX - 0.65 : stage.exit;
    const span = end - stage.spawn.x;
    return stage.sections
      .slice(1)
      .map((z) => ((z.x - stage.spawn.x) / span) * 100)
      .filter((t) => t > 0 && t < 100);
  }, [stage]);
  return (
    <div className="hud-route">
      <span className="hud-zone">
        <b>
          {stageNo(stageIndex)}
          <small>/{stageNo(LAST_BUILT)}</small>
        </b>
        {stage.name}
        <small className="hud-section">{stage.sections[section]?.name}</small>
      </span>
      <div className="route-track">
        <span className="route-fill" style={{ width: `${progress}%` }} />
        {ticks.map((t) => (
          <i key={t} style={{ left: `${t}%` }} />
        ))}
        <b className="route-marker" style={{ left: `${progress}%` }} />
      </div>
    </div>
  );
}

/** The delivery clock, top right. */
function HudClock() {
  const elapsed = useGameStore((s) => s.elapsed);
  const startedAt = useGameStore((s) => s.startedAt);
  const status = useGameStore((s) => s.status);
  const [now, setNow] = useState(performance.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  const live = status === "PAUSED" ? elapsed : elapsed + (now - startedAt) / 1000;
  return (
    <div className="hud-time hwc-panel">
      <span className="hud-label">Time</span>
      <strong>{formatTime(live)}</strong>
    </div>
  );
}

/** The middle band: the stage card, the controller offer and the controls sheet. */
const HudMiddle = memo(function HudMiddle({
  controlsOpen,
  onToggleControls,
}: {
  controlsOpen: boolean;
  onToggleControls: () => void;
}) {
  return (
    <div className="hud-middle">
      <StageTitle />
      <div className="hud-side">
        <ControllerOffer />
        <ControlsDrawer open={controlsOpen} onClose={onToggleControls} />
      </div>
    </div>
  );
});

/** The bottom band: the carry instruments, and the messages beside them. */
const HudBottom = memo(function HudBottom() {
  return (
    <footer className="hud-bottom">
      <CarryGauges />
      <div className="signals">
        <div className="signal-row">
          <InteractPrompt />
          <ReturnSign />
          <CarryCoach />
          <InstallMeter />
          <WindMeter />
        </div>
        <Narrator />
      </div>
    </footer>
  );
});

function Hud({
  controlsOpen,
  onToggleControls,
}: {
  controlsOpen: boolean;
  onToggleControls: () => void;
}) {
  return (
    <>
      <HudDanger />
      {/*
        Three bands, each laid out on its own grid, so no piece of the HUD can
        sit on another: the top bar, the middle (stage card, controls drawer),
        and the bottom bar (instruments left, messages beside them).
      */}
      <div className="hud-frame">
        <header className="hud-top">
          <HudIntegrity />
          <HudRoute />
          <div className="hud-right">
            <HudClock />
            <button
              className="controls-hint"
              data-open={controlsOpen ? "yes" : "no"}
              onClick={onToggleControls}
              aria-expanded={controlsOpen}
            >
              <kbd>H</kbd> Controls
            </button>
          </div>
        </header>
        <HudMiddle controlsOpen={controlsOpen} onToggleControls={onToggleControls} />
        <HudBottom />
      </div>
    </>
  );
}

/** Every control, on one sheet: hidden until asked for, and play carries on while it is open. */
function ControlsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const groups: { title: string; rows: { keys: Action[]; label: string; join?: string }[] }[] = [
    {
      title: "Move",
      rows: [
        { keys: ["moveLeft", "moveRight"], label: "Walk" },
        { keys: ["depthIn", "depthOut"], label: "Step in or out" },
        { keys: ["crouch"], label: "Crouch (hold)" },
        { keys: ["careful"], label: "Careful footing" },
      ],
    },
    {
      title: "Hands",
      rows: [
        { keys: ["leftUp", "leftDown"], label: "Left hand up / down" },
        { keys: ["rightUp", "rightDown"], label: "Right hand up / down" },
        { keys: ["fine"], label: "Fine control (hold)" },
      ],
    },
    {
      title: "The pane",
      rows: [
        { keys: ["regrip"], label: "Grip / re-grip (hold)" },
        { keys: ["brace"], label: "Brace against wind (hold)" },
        { keys: ["interact"], label: "Use plates and readers" },
      ],
    },
    { title: "Game", rows: [{ keys: ["pause"], label: "Pause" }] },
  ];
  return (
    <aside
      className="controls-drawer hwc-panel"
      data-open={open ? "yes" : "no"}
      aria-hidden={!open}
    >
      <header>
        <span className="hud-label">Controls</span>
        <button onClick={onClose} aria-label="Close controls">
          <kbd>H</kbd> Close
        </button>
      </header>
      <p className="drawer-note">Both hands up lifts the pane. One up, one down tips it.</p>
      {groups.map((g) => (
        <section key={g.title}>
          <h3>{g.title}</h3>
          <dl>
            {g.rows.map((r) => (
              <div key={r.label}>
                <dt>
                  <Prompts actions={r.keys} />
                </dt>
                <dd>{r.label}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </aside>
  );
}

function Narrator() {
  const narration = useGameStore((s) => s.narration);
  const [visible, setVisible] = useState<typeof narration>(null);
  useEffect(() => {
    if (!narration) {
      setVisible(null);
      return;
    }
    setVisible(narration);
    const id = window.setTimeout(() => setVisible(null), narrationMs(narration));
    return () => window.clearTimeout(id);
  }, [narration]);
  if (!visible) return null;
  return (
    <p
      className="narrator"
      key={visible.id}
      data-kind={visible.kind ?? "comment"}
      style={{ "--narrate": `${narrationMs(visible)}ms` } as CSSProperties}
    >
      {visible.text}
    </p>
  );
}

/** The commentary is quick; a reflection is given time to be read slowly. */
function narrationMs(n: Narration) {
  if (n.kind !== "reflection") return 5200;
  return Math.min(10500, Math.max(6500, 2600 + n.text.length * 60));
}

/** Stage title card: number, name and a one-line brief as each stage begins. */
function StageTitle() {
  const card = useGameStore((s) => s.stageCard);
  const [shown, setShown] = useState<typeof card>(null);
  useEffect(() => {
    if (!card) return;
    setShown(card);
    const id = window.setTimeout(() => setShown(null), 3800);
    return () => window.clearTimeout(id);
  }, [card]);
  if (!shown) return null;
  const stage = STAGES[shown.stage];
  return (
    <div className="zone-card" key={shown.id}>
      <span className="zone-index">
        {stageNo(shown.stage)}
        <small>/ {stageNo(LAST_BUILT)}</small>
      </span>
      <div>
        <strong>{stage.name}</strong>
        <p>{stage.brief}</p>
      </div>
    </div>
  );
}

/**
 * After a breakage: where the next pane is. Shown from the moment he turns for
 * the rack until he is standing at it, with the distance left to walk.
 */
function ReturnSign() {
  const returning = useGameStore((s) => s.flags.returning);
  const stage = useGameStore((s) => s.stage);
  const el = useRef<HTMLDivElement>(null);
  const dist = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!returning) return;
    let raf = 0;
    const loop = () => {
      const rack = runtime.rack;
      const away = rack ? runtime.feet.x - rack.x : 0;
      const holding = runtime.grip[0] || runtime.grip[1];
      const on = !!rack && runtime.pickup && !holding && Math.abs(away) > NEAR_RACK;
      if (el.current) {
        el.current.dataset.on = on ? "yes" : "no";
        el.current.dataset.dir = away >= 0 ? "back" : "ahead";
      }
      const text = `${Math.round(Math.abs(away))} m`;
      if (dist.current && dist.current.textContent !== text) dist.current.textContent = text;
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [returning]);
  if (!returning) return null;
  return (
    <div className="return-sign" ref={el} data-on="no" data-dir="back" role="status">
      <svg className="return-arrow" viewBox="0 0 24 24" aria-hidden>
        <path d="M14.5 5 7.5 12l7 7" />
      </svg>
      <div className="return-copy">
        <b>{stage === 0 ? "Back to the rack" : "Go back to the start"}</b>
        <span>Pick up a new glass pane from the rack at the site office</span>
      </div>
      <span className="return-distance" ref={dist} />
    </div>
  );
}

/** What the worker can operate where he stands: shown live while it is in reach. */
function InteractPrompt() {
  const el = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const it = runtime.interact;
      if (el.current && label.current && bar.current) {
        el.current.dataset.on = it ? "yes" : "no";
        if (it && label.current.textContent !== it.label) label.current.textContent = it.label;
        bar.current.style.width = `${Math.round((it?.progress ?? 0) * 100)}%`;
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="interact-prompt" ref={el} data-on="no" role="status">
      <Prompt action="interact" />
      <span ref={label} />
      <i>
        <b ref={bar} />
      </i>
    </div>
  );
}

/**
 * The title: HANDLE stencilled over a leaning pane, a fracture snapping
 * through the word so its right half slips, and WITH CARE on hazard tape.
 * The crack's points are in the word's own box (295 × 80, its proportions),
 * and the two halves are clipped along the same line.
 */
const CRACK = "M153 -15 L150 -6 L147 18 L156 33 L148 50 L157 64 L152 86 L157 112";

function Logo() {
  return (
    <h1 className="logo" aria-label="Handle With Care">
      <span className="logo-word" aria-hidden>
        <span className="logo-pane">
          <i className="logo-sheen" />
        </span>
        <span className="logo-shard" data-shard="a">
          HANDLE
        </span>
        <span className="logo-shard" data-shard="b">
          HANDLE
        </span>
        <svg className="logo-crack" viewBox="0 0 295 80" preserveAspectRatio="none">
          {/* Dark where it splits the letters, a bright glint where it catches the light. */}
          <path className="logo-crack-gap" pathLength={1} d={CRACK} />
          <path className="logo-crack-main" pathLength={1} d={CRACK} transform="translate(0.9 0)" />
          <path
            className="logo-crack-branch"
            pathLength={1}
            d="M156 33 L170 27 L179 30 M148 50 L135 57 L128 55 M157 64 L168 73 M150 -6 L140 -15"
          />
        </svg>
      </span>
      <span className="logo-tape" aria-hidden>
        <span>WITH CARE</span>
      </span>
    </h1>
  );
}

type TitleItem = {
  id: string;
  label: string;
  detail?: string;
  primary?: boolean;
  run: () => void;
};

function MainMenu({
  open,
  leaving,
  onStart,
}: {
  open: (p: Panel) => void;
  leaving: boolean;
  onStart: (go: () => void) => void;
}) {
  const start = useGameStore((s) => s.start);
  const continueJourney = useGameStore((s) => s.continueJourney);
  const save = useGameStore((s) => s.save);
  const canContinue = !!save && save.stage <= LAST_BUILT;
  const items: TitleItem[] = [
    ...(canContinue && save
      ? [
          {
            id: "continue",
            label: "Continue",
            detail: `Stage ${stageNo(save.stage)} · ${STAGES[save.stage].name} · pane at ${Math.ceil(save.integrity)}%`,
            primary: true,
            run: () => onStart(continueJourney),
          },
        ]
      : []),
    {
      id: "start",
      label: canContinue ? "New delivery" : "Start delivery",
      primary: !canContinue,
      run: () => onStart(start),
    },
    { id: "controls", label: "Controls", run: () => open("controls") },
    { id: "settings", label: "Settings", run: () => open("settings") },
  ];
  const [selected, setSelected] = useState(0);
  const choose = (i: number) => {
    if (i === selected) return;
    setSelected(i);
    audio.tap(0.3);
  };
  // Keyboard: up and down pick an item, Enter takes it. Read through a ref so
  // the listener is bound once and always sees the current menu.
  const keys = useRef({ items, selected, choose });
  keys.current = { items, selected, choose };
  useEffect(() => {
    if (leaving) return;
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector(".ui .overlay.modal")) return;
      const { items, selected, choose } = keys.current;
      if (e.code === "ArrowDown" || e.code === "ArrowUp") {
        e.preventDefault();
        const step = e.code === "ArrowDown" ? 1 : -1;
        choose((selected + step + items.length) % items.length);
      } else if (e.code === "Enter" || e.code === "NumpadEnter") {
        // Ours, not the focused button's: one Enter, one action.
        e.preventDefault();
        items[selected]?.run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leaving]);
  return (
    <main className="title-screen" data-leaving={leaving ? "yes" : "no"}>
      <div className="title-scrim" />
      <div className="title-grain" aria-hidden />
      <section className="title-block">
        <Logo />
        <p className="title-line">One pane. Eleven stages. The whole city in between.</p>
        <nav className="title-nav" aria-label="Main menu">
          {items.map((it, i) => (
            <button
              key={it.id}
              className="title-item"
              data-primary={it.primary ? "yes" : "no"}
              data-selected={i === selected ? "yes" : "no"}
              style={{ animationDelay: `${1.35 + i * 0.07}s` }}
              onMouseEnter={() => choose(i)}
              onFocus={() => choose(i)}
              onClick={it.run}
            >
              <span className="title-item-label">{it.label}</span>
              {it.detail && <small>{it.detail}</small>}
              <kbd className="title-item-key" aria-hidden>
                Enter
              </kbd>
            </button>
          ))}
        </nav>
      </section>
    </main>
  );
}

function PauseMenu({ open }: { open: (p: Panel) => void }) {
  const restart = useGameStore((s) => s.restart);
  const restartJourney = useGameStore((s) => s.restartJourney);
  const goMenu = useGameStore((s) => s.goMenu);
  const reason = useGameStore((s) => s.pauseReason);
  const lost = useInputStatus((s) => s.lost);
  const pad = useInputStatus((s) => s.pad);
  const active = useInputStatus((s) => s.active);
  const controller = reason === "controller";
  return (
    <div className="overlay">
      <div className="card">
        <p className="eyebrow">
          {controller
            ? lost
              ? "Controller disconnected"
              : "Controller back"
            : "Delivery suspended"}
        </p>
        <h2>{controller ? "Hands off." : "Take a breath."}</h2>
        {controller ? (
          <p className="pad-status" data-state={lost ? "blocked" : "connected"} role="status">
            {lost
              ? "The controller was lost mid-carry, so everything stopped where it was. Reconnect it, or carry on with the keyboard and mouse."
              : `${pad ? "Controller reconnected." : "Switched to keyboard and mouse."} Resume when you are ready; held inputs are cleared.`}
          </p>
        ) : (
          <p className="card-copy">The glass will wait. It always does.</p>
        )}
        <div className="card-actions">
          <button
            className="btn-primary"
            onClick={() => input.resume(lost || !pad ? "keyboard" : active)}
          >
            {controller && lost ? "Continue with keyboard" : "Resume"}
          </button>
          <button className="btn-secondary" onClick={restartJourney}>
            Start the delivery over
          </button>
          <div className="menu-links">
            <button onClick={() => open("settings")}>Settings</button>
            <button onClick={() => open("controls")}>Controls</button>
            <button onClick={goMenu}>Main menu</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The pane is gone. No report to dismiss: while the shards settle, one line
 * says what happened, then the worker turns for the rack on his own and the
 * return sign takes over (see ReturnSign).
 */
function BreakCaption() {
  const reason = useGameStore((s) => s.failureReason);
  const detail = useGameStore((s) => s.failureDetail);
  return (
    <div className="break-caption" role="status">
      <p className="eyebrow">Pane lost</p>
      <strong>{reason}</strong>
      {detail && <p>{detail}</p>}
    </div>
  );
}

/**
 * The end of the route as built: the stages are one walk, so the only stop is
 * here, where the rest of the delivery has not been built yet.
 */
function StageClearScreen() {
  const s = useGameStore();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setShown(true), 650);
    return () => window.clearTimeout(id);
  }, []);
  if (!shown) return null;
  const stage = STAGES[s.stage];
  return (
    <div className="overlay stage-clear">
      <div className="card note">
        <p className="eyebrow">
          Stage {stageNo(s.stage)} / {stageNo(LAST_BUILT)} · end of the route so far
        </p>
        <h2>{stage.name}</h2>
        <dl className="stats">
          <div>
            <dt>Delivery time</dt>
            <dd>{formatTime(s.elapsed)}</dd>
          </div>
          <div>
            <dt>Pane</dt>
            <dd>{Math.ceil(s.integrity)}%</dd>
          </div>
          <div>
            <dt>Collisions</dt>
            <dd>{s.collisions}</dd>
          </div>
          <div>
            <dt>Panes broken</dt>
            <dd>{s.failures}</dd>
          </div>
        </dl>
        <p className="card-copy small restart-note">
          The pane made it up the scaffold. The rest of the delivery, the rooftop and the
          installation itself, is not built yet: this is where the route ends for now.
        </p>
        <div className="card-actions">
          <button
            className="btn-primary"
            autoFocus
            onClick={() => {
              audio.ensure();
              s.restartJourney();
            }}
          >
            Deliver another
          </button>
          <div className="menu-links">
            <button onClick={s.goMenu}>Main menu</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** One panel of the ending's storyboard: the place, its number, a line for it. */
function Storyboard({ index }: { index: number }) {
  const board = BOARDS[index];
  const stage = STAGES[board.stage];
  return (
    <>
      <div className="board-frame" aria-hidden>
        <svg className="board-sketch" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M1.4 1.8 L98.5 1.2 L98.8 98.3 L1.1 98.9 Z" />
          <path d="M2.2 1.1 L97.6 2.0 M98.2 2.5 L97.9 97.6" className="board-sketch-echo" />
        </svg>
        <span className="board-tag">
          SC. {stageNo(index + 1)} <small>· {stage.name}</small>
        </span>
        <span className="board-count">
          {index + 1} / {BOARDS.length}
        </span>
      </div>
      <p className="bar-caption board-line" key={index}>
        {board.line}
      </p>
    </>
  );
}

/** The closing lines, one at a time in the bottom bar, as the camera goes through the glass. */
function Closing({ t }: { t: number }) {
  let line = -1;
  CLOSING.forEach((c, i) => {
    if (t >= c.at) line = i;
  });
  const fade = Math.max(0, Math.min(1, (t - (ENDING.window - ENDING.fade)) / ENDING.fade));
  return (
    <>
      <div className="ending-fade" style={{ opacity: fade }} aria-hidden />
      {line >= 0 && (
        <p className="bar-caption closing-line" key={line}>
          {CLOSING[line].text}
        </p>
      )}
    </>
  );
}

/** The delivery note: what it took, signed for. */
function FinalCard() {
  const s = useGameStore();
  const grade = gradeFor(s.integrity, s.collisions, s.retries);
  return (
    <div className="overlay complete">
      <div className="card note final-note">
        <div className="final-main">
          <p className="eyebrow">Delivery note · Order 0417 · Received</p>
          <h1 className="quiet-end">Handle with care.</h1>
          <p className="card-copy quip">
            One pane, carried across a city, set into a window nobody will ever look at. Only
            through.
          </p>
          {/* The grade is rubber-stamped over the sign-off, like real paperwork. */}
          <div className="signature">
            {s.integrity >= 90
              ? "Received in good condition"
              : s.integrity >= 60
                ? "Received. Minor chips noted."
                : "Received, under protest"}
            <div className="grade-stamp" data-grade={grade} aria-label={`Grade ${grade}`}>
              {grade}
            </div>
          </div>
          <div className="card-actions">
            <button
              className="btn-primary"
              onClick={() => {
                audio.ensure();
                s.restartJourney();
              }}
            >
              Deliver another
            </button>
            <div className="menu-links">
              <button onClick={s.goMenu}>Main menu</button>
            </div>
          </div>
        </div>
        <dl className="stats">
          <div>
            <dt>Delivery time</dt>
            <dd>{formatTime(s.elapsed)}</dd>
          </div>
          <div>
            <dt>Glass remaining</dt>
            <dd>{Math.ceil(s.integrity)}%</dd>
          </div>
          <div>
            <dt>Collisions</dt>
            <dd>{s.collisions}</dd>
          </div>
          <div>
            <dt>Panes broken</dt>
            <dd>{s.retries}</dd>
          </div>
          <div>
            <dt>Personal best</dt>
            <dd>{s.bestTime ? formatTime(s.bestTime) : "—"}</dd>
          </div>
          <div>
            <dt>Deliveries attempted</dt>
            <dd>{s.attempts}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

/**
 * The ending, over the closing cinematic (see CameraController): the clamps,
 * a storyboard of every place the pane was carried through, the closing lines
 * as the camera passes through the window, then the delivery note.
 */
function EndingOverlay() {
  const skip = useGameStore((s) => s.skipEnding);
  const [phase, setPhase] = useState<EndingPhase>(() =>
    endingPhase(runtime.realTime - runtime.cineStart),
  );
  useEffect(() => {
    audio.endingScore(ENDING_TOTAL + 4);
    let raf = 0;
    let last = "";
    let board = -1;
    const loop = () => {
      const p = endingPhase(runtime.realTime - runtime.cineStart);
      // Re-render on each new panel or line, and a few times a second for the fades.
      const key = p.kind === "board" ? `b${p.index}` : `${p.kind}${Math.floor(p.t * 8)}`;
      if (key !== last) {
        last = key;
        if (p.kind === "board" && p.index !== board) {
          board = p.index;
          audio.paper();
        }
        setPhase(p);
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      audio.stopScore();
    };
  }, []);
  // The storyboard look is a filter on the game window itself (see the stylesheet).
  useEffect(() => {
    document.documentElement.dataset.ending = phase.kind;
  }, [phase.kind]);
  useEffect(() => () => void delete document.documentElement.dataset.ending, []);
  return (
    <div className="ending" data-phase={phase.kind}>
      {phase.kind === "install" && phase.t > 1.6 && (
        <p className="bar-caption install-line">Order 0417 · Installed.</p>
      )}
      {phase.kind === "board" && <Storyboard index={phase.index} key={phase.index} />}
      {phase.kind === "window" && <Closing t={phase.t} />}
      {phase.kind === "card" && <FinalCard />}
      {phase.kind !== "card" && (
        <button className="ending-skip" onClick={skip}>
          Skip <Prompt action="pause" />
        </button>
      )}
    </div>
  );
}

function Modal({ panel, close }: { panel: Exclude<Panel, null>; close: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.code === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);
  return (
    <div className="overlay modal" onClick={close}>
      <div
        className={`card ${panel === "credits" ? "" : "wide"}`}
        onClick={(e) => e.stopPropagation()}
      >
        {panel === "controls" && (
          <>
            <p className="eyebrow">Operating manual</p>
            <h2>Both hands. No excuses.</h2>
            <p className="card-copy small">
              He holds the pane by its trailing edge, a hand on each side. Raise both hands to lift
              it; raise one and lower the other to tip it. Walking moves your body, not the glass:
              it follows through your grip, and its momentum pulls back on you. A slipped hand stays
              off until you re-grip.
            </p>
            <ControlsPanel />
          </>
        )}
        {panel === "settings" && (
          <>
            <p className="eyebrow">Settings</p>
            <h2>Site conditions</h2>
            <SettingsPanel />
          </>
        )}
        {panel === "credits" && (
          <>
            <p className="eyebrow">Credits</p>
            <h2>Built for the careful.</h2>
            <p className="card-copy">
              Design, physics and stubbornness by Northline Workshop. Built with React, Three.js,
              React Three Fiber and Rapier. No glass was insured during development.
            </p>
          </>
        )}
        <button className="btn-secondary" data-back onClick={close}>
          Close
        </button>
      </div>
    </div>
  );
}

/** Cinema bars, for the moments that are not play: a breakage and the ending. */
function Letterbox({ on }: { on: boolean }) {
  return (
    <div className="letterbox" data-on={on ? "yes" : "no"} aria-hidden>
      <i />
      <i />
    </div>
  );
}

export function UIManager() {
  const status = useGameStore((s) => s.status);
  const resetKey = useGameStore((s) => s.resetKey);
  const [panel, setPanel] = useState<Panel>(null);
  const [controlsOpen, setControlsOpen] = useState(false);
  // Start pressed: the title stays a moment to leave, while the camera glides into play.
  const [leaving, setLeaving] = useState(false);
  const active =
    status === "PLAYING" ||
    status === "GLASS_DAMAGED" ||
    status === "PAUSED" ||
    status === "STAGE_CLEAR";
  const live = status === "PLAYING" || status === "GLASS_DAMAGED";
  const toggleControls = useCallback(() => setControlsOpen((o) => !o), []);
  // H shows and hides the controls in the middle of play; nothing else changes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "KeyH" && !e.repeat) setControlsOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => setLeaving(false), 1100);
    return () => window.clearTimeout(id);
  }, [leaving]);
  const onStart = (go: () => void) => {
    audio.ensure();
    setLeaving(true);
    go();
  };
  return (
    <div className="ui" data-status={status}>
      <Letterbox on={status === "FAILED" || status === "COMPLETED"} />
      {active && (
        <Hud
          key={`hud${resetKey}`}
          controlsOpen={controlsOpen && live}
          onToggleControls={toggleControls}
        />
      )}
      {(status === "MENU" || leaving) && (
        <MainMenu open={setPanel} leaving={leaving && status !== "MENU"} onStart={onStart} />
      )}
      {status === "PAUSED" && <PauseMenu open={setPanel} />}
      {status === "FAILED" && <BreakCaption key={`fail${resetKey}`} />}
      {status === "STAGE_CLEAR" && <StageClearScreen key={`clear${resetKey}`} />}
      {status === "COMPLETED" && <EndingOverlay key={`end${resetKey}`} />}
      {panel && <Modal panel={panel} close={() => setPanel(null)} />}
      {/* In play it takes its own place in the HUD (see Hud); elsewhere it floats top right. */}
      {!active && <ControllerOffer />}
    </div>
  );
}
