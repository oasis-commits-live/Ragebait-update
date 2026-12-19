import { useEffect, useRef } from "react";
import { Vector3 } from "three";
import { runtime } from "@/game/runtime";
import { input } from "@/input/InputSystem";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { Prompt, Prompts } from "./Prompt";

const deg = 180 / Math.PI;
const up = new Vector3();

/** Runs a callback every animation frame without React rerenders. */
function useLoop(fn: () => void, deps: unknown[] = []) {
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      fn();
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, deps);
}

/** Hand offsets the gauge spans: the full reach implied by the lift and tilt limits. */
const HAND_MIN = -0.7;
const HAND_SPAN = 1.2;

/**
 * Carry instruments: each hand's height, a tilt dial showing the pane's real
 * angle against the install window, both grips with a strain bar, the brace
 * reserve and careful footing.
 */
export function CarryGauges() {
  const hands = useRef<(HTMLDivElement | null)[]>([]);
  const handsGauge = useRef<HTMLDivElement>(null);
  const footing = useRef<HTMLDivElement>(null);
  const restart = useRef<HTMLDivElement>(null);
  const dial = useRef<SVGGElement>(null);
  const ghost = useRef<SVGGElement>(null);
  const grips = useRef<HTMLDivElement>(null);
  const strain = useRef<HTMLSpanElement>(null);
  const brace = useRef<HTMLDivElement>(null);
  useLoop(() => {
    hands.current.forEach((el, i) =>
      el?.style.setProperty("--level", String((runtime.hands[i] - HAND_MIN) / HAND_SPAN)),
    );
    if (handsGauge.current) {
      handsGauge.current.dataset.mouse = input.precision ? String(input.selectedHand) : "none";
    }
    if (footing.current) footing.current.dataset.on = runtime.careful ? "yes" : "no";
    if (restart.current) {
      restart.current.style.setProperty("--p", String(runtime.restartHold));
      restart.current.dataset.on = runtime.restartHold > 0.02 ? "yes" : "no";
    }
    up.set(0, 1, 0).applyQuaternion(runtime.glassQuaternion);
    const roll = Math.atan2(up.x, up.y) * deg;
    dial.current?.setAttribute("transform", `rotate(${Math.max(-60, Math.min(60, roll * 1.5))})`);
    ghost.current?.setAttribute("transform", `rotate(${runtime.tilt * deg * 1.5})`);
    if (grips.current) {
      grips.current.dataset.left = runtime.grip[0] ? "on" : "off";
      grips.current.dataset.right = runtime.grip[1] ? "on" : "off";
    }
    if (strain.current) {
      const s = Math.min(1.2, runtime.strain);
      strain.current.style.width = `${Math.min(100, (s / 1.2) * 100)}%`;
      strain.current.dataset.level = s > 1 ? "over" : s > 0.75 ? "high" : "ok";
    }
    if (brace.current) {
      brace.current.style.setProperty("--ready", String(runtime.stamina));
      brace.current.dataset.state = runtime.bracing
        ? "active"
        : runtime.stamina < 0.35
          ? "low"
          : "ready";
    }
  });
  const installArc = PHYSICS.delivery.maxTilt * deg * 1.5;
  return (
    <div className="gauges" aria-hidden>
      <div className="restart-hold" ref={restart} data-on="no">
        Restarting…
      </div>
      <div className="gauge hands-gauge" ref={handsGauge}>
        <div className="hand-tracks">
          {(["left", "right"] as const).map((hand, i) => (
            <div key={hand} className="hand-track" data-hand={hand}>
              <div
                className="lift-track"
                ref={(el) => {
                  hands.current[i] = el;
                }}
              >
                <span />
              </div>
              <i>{hand === "left" ? "L" : "R"}</i>
            </div>
          ))}
        </div>
        <b>HANDS</b>
      </div>
      <div className="gauge tilt-gauge">
        <svg viewBox="-50 -50 100 56" className="tilt-dial">
          <path d="M -42 0 A 42 42 0 0 1 42 0" className="tilt-arc" />
          <g transform={`rotate(${-installArc})`}>
            <path
              d={`M 0 -42 A 42 42 0 0 1 ${42 * Math.sin((2 * installArc) / deg)} ${-42 * Math.cos((2 * installArc) / deg)}`}
              className="tilt-window"
            />
          </g>
          <g ref={ghost}>
            <line x1="0" y1="-30" x2="0" y2="-46" className="tilt-target" />
          </g>
          <g ref={dial}>
            <rect x="-2.5" y="-40" width="5" height="40" rx="1" className="tilt-pane" />
          </g>
          <circle r="4" className="tilt-hub" />
        </svg>
        <b>TILT</b>
        <small>BOTH HANDS</small>
      </div>
      <div className="gauge grip-gauge" ref={grips}>
        <div className="grip-pips">
          <i data-hand="left">L</i>
          <i data-hand="right">R</i>
        </div>
        <div className="strain-track">
          <span ref={strain} />
        </div>
        <small>STRAIN</small>
      </div>
      <div className="gauge brace-gauge" ref={brace}>
        <div className="brace-ring" />
        <b>BRACE</b>
        <small>
          <Prompt action="brace" />
        </small>
      </div>
      <div className="gauge footing-gauge" ref={footing} data-on="no">
        <svg viewBox="0 0 24 24" className="footing-icon">
          <path d="M8 4c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5ZM6 16h4v3a2 2 0 0 1-4 0ZM16 8c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5Z" />
        </svg>
        <b>CAREFUL</b>
        <small>
          <Prompt action="careful" />
        </small>
      </div>
    </div>
  );
}

/** Coaching at the stairs and the duct: warns before the pane meets either. */
export function CarryCoach() {
  const el = useRef<HTMLDivElement>(null);
  useLoop(() => {
    if (el.current) el.current.dataset.state = runtime.coach || "off";
  });
  return (
    <div className="carry-coach" ref={el} data-state="off" aria-hidden>
      <span data-for="pickup">
        <b>Take the pane</b>
        Line up with the rack, lower both hands <Prompts actions={["leftDown", "rightDown"]} join="+" />{" "}
        to the grip pads, then hold <Prompt action="regrip" />
      </span>
      <span data-for="stairs-low">
        <b>Steps ahead</b>
        Raise your left hand <Prompt action="leftUp" /> to tip the leading edge up
      </span>
      <span data-for="stairs-lift">
        <b>Still low</b>
        Raise both hands <Prompts actions={["leftUp", "rightUp"]} join="+" />
      </span>
      <span data-for="stairs-ok">
        <b>Edge clear</b>
        Take the steps steady
      </span>
      <span data-for="duct-low">
        <b>Low duct</b>
        Lower left <Prompt action="leftDown" /> to tip forward, or both{" "}
        <Prompts actions={["leftDown", "rightDown"]} join="+" />
      </span>
      <span data-for="duct-ok">
        <b>Top clear</b>
        Under you go
      </span>
      <span data-for="regrip">
        <b>Hand slipped</b>
        Steady the pane, then hold <Prompt action="regrip" /> to re-grip
      </span>
    </div>
  );
}

/** Wind strength at the pane, with a warning a second before the next surge. */
export function WindMeter() {
  const el = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  useLoop(() => {
    if (!el.current || !bar.current) return;
    const now = runtime.wind;
    const soon = runtime.windForecast;
    const show = now > 0.02 || soon > 0.05;
    el.current.dataset.on = show ? "yes" : "no";
    bar.current.style.width = `${Math.min(100, now * 100)}%`;
    el.current.dataset.state = now > 0.55 ? "gust" : soon > 0.55 ? "warning" : "calm";
  });
  return (
    <div className="wind-meter" ref={el} data-on="no" aria-hidden>
      <svg viewBox="0 0 24 24" className="wind-icon">
        <path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8" />
      </svg>
      <div className="wind-body">
        <span className="wind-label">
          <em className="calm">Draught</em>
          <em className="warning">Gust incoming — brace or shelter</em>
          <em className="gust">Gust</em>
        </span>
        <div className="wind-track">
          <span ref={bar} />
        </div>
      </div>
    </div>
  );
}

const CHECKS = [
  ["centred", "Centred"],
  ["upright", "Upright"],
  ["seated", "In the channel"],
  ["still", "Still"],
] as const;

/** The install checklist and hold ring, shown at the glazing station. */
export function InstallMeter() {
  const el = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  useLoop(() => {
    if (!el.current) return;
    const p = runtime.installProgress;
    el.current.style.setProperty("--p", String(p));
    el.current.dataset.on = runtime.installNear || p > 0.01 ? "yes" : "no";
    el.current.dataset.holding = p > 0.01 ? "on" : "off";
    CHECKS.forEach(([key], i) => {
      const li = items.current[i];
      if (li) li.dataset.ok = runtime.installChecks[key] ? "yes" : "no";
    });
  });
  return (
    <div className="install-meter" ref={el} data-on="no" aria-hidden>
      <div className="install-ring" />
      <ul className="install-checks">
        {CHECKS.map(([key, label], i) => (
          <li
            key={key}
            ref={(li) => {
              items.current[i] = li;
            }}
          >
            {label}
          </li>
        ))}
      </ul>
      <span>Hold it steady</span>
    </div>
  );
}

export function DangerEdge({ integrity }: { integrity: number }) {
  const el = useRef<HTMLDivElement>(null);
  useLoop(() => {
    if (!el.current) return;
    const recent = Math.max(0, 1 - (runtime.time - runtime.lastDamageTime) / 0.6);
    const grip = Math.max(0, 1 - (runtime.time - runtime.lastGripLoss) / 0.8);
    const low = integrity < 25 ? (25 - integrity) / 25 : 0;
    el.current.style.opacity = String(Math.min(1, recent * 0.8 + grip * 0.6 + low * 0.55));
  }, [integrity]);
  return <div className="danger-edge" ref={el} />;
}
