import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ACTIONS,
  LOCKED_KEYS,
  keyLabel,
  padLabel,
  type Action,
  type ActionGroup,
  type PadBinding,
} from "@/input/bindings";
import { input, useInputStatus, type Device } from "@/input/InputSystem";
import { useInputSettings, type DevicePreference, type PromptStyle } from "@/input/settings";
import { useGameStore } from "@/store/gameStore";
import { usePromptDevice } from "./Prompt";

const GROUPS: { id: ActionGroup; title: string }[] = [
  { id: "Body", title: "Body" },
  { id: "Hands", title: "Hands and grip" },
  { id: "System", title: "System" },
];
const actionLabel = (a: Action) => ACTIONS.find((x) => x.id === a)?.label ?? a;

/** Every action with its keyboard and controller binding; click either to rebind. */
export function ControlsPanel() {
  const keys = useInputSettings((s) => s.keys);
  const pad = useInputSettings((s) => s.pad);
  const resetBindings = useInputSettings((s) => s.resetBindings);
  const capturing = useInputStatus((s) => s.capturing);
  const connected = useInputStatus((s) => !!s.pad);
  const { kind } = usePromptDevice();
  const [note, setNote] = useState("");
  useEffect(() => () => input.cancelCapture(), []);

  const rebind = async (device: Device, action: Action) => {
    setNote("");
    const result = await input.capture(device, action);
    if (result == null) return;
    const store = useInputSettings.getState();
    const taken =
      typeof result === "string" ? store.bindKey(action, result) : store.bindPad(action, result);
    if (!taken) return;
    const name =
      typeof result === "string" ? keyLabel(result) : padLabel(result as PadBinding, kind);
    setNote(
      LOCKED_KEYS[taken] === result
        ? `${name} is reserved for ${actionLabel(taken).toLowerCase()}.`
        : `${name} moved from “${actionLabel(taken)}”, which is now unbound.`,
    );
  };
  const isCapturing = (device: Device, action: Action) =>
    capturing?.device === device && capturing.action === action;

  return (
    <div className="controls-panel">
      <div className="bind-head" aria-hidden>
        <span>Action</span>
        <span>Keyboard</span>
        <span>Controller</span>
      </div>
      {GROUPS.map((g) => (
        <section key={g.id} className="bind-group">
          <h3>{g.title}</h3>
          <ul>
            {ACTIONS.filter((a) => a.group === g.id).map((a) => (
              <li key={a.id}>
                <span className="bind-action">{a.label}</span>
                <button
                  className="bind-chip"
                  data-capturing={isCapturing("keyboard", a.id) ? "yes" : "no"}
                  disabled={!!LOCKED_KEYS[a.id]}
                  title={LOCKED_KEYS[a.id] ? "Esc always pauses" : "Click, then press a key"}
                  onClick={() => rebind("keyboard", a.id)}
                >
                  {isCapturing("keyboard", a.id)
                    ? "Press a key…"
                    : keys[a.id].map(keyLabel).join(" / ") || "Unbound"}
                </button>
                <button
                  className="bind-chip"
                  data-capturing={isCapturing("gamepad", a.id) ? "yes" : "no"}
                  disabled={!connected}
                  title={
                    connected
                      ? "Click, then press a button or push a stick"
                      : "Connect a controller to rebind"
                  }
                  onClick={() => rebind("gamepad", a.id)}
                >
                  {isCapturing("gamepad", a.id)
                    ? "Press a button…"
                    : pad[a.id].map((b) => padLabel(b, kind)).join(" · ") || "Unbound"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="bind-group">
        <h3>Mouse</h3>
        <ul>
          <li>
            <span className="bind-action">Work one hand precisely</span>
            <span className="bind-fixed">Hold right button, move up / down</span>
          </li>
          <li>
            <span className="bind-action">Switch the mouse hand</span>
            <span className="bind-fixed">Wheel, while holding right button</span>
          </li>
        </ul>
      </section>
      <p className="bind-note" role="status">
        {capturing ? "Esc cancels." : note}
      </p>
      <button
        className="link-button"
        onClick={() => {
          resetBindings();
          setNote("Bindings restored to defaults.");
        }}
      >
        Restore default bindings
      </button>
    </div>
  );
}

function Toggle({
  label,
  on,
  set,
  hint,
}: {
  label: string;
  on: boolean;
  set: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <li>
      <button onClick={() => set(!on)} aria-pressed={on}>
        <span>
          {label}
          {hint && <small>{hint}</small>}
        </span>
        <b>{on ? "On" : "Off"}</b>
      </button>
    </li>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  set,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  set: (v: number) => void;
}) {
  return (
    <li className="slider-row">
      <label>
        <span>{label}</span>
        <output>{format(value)}</output>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => set(Number(e.target.value))}
        />
      </label>
    </li>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  set,
}: {
  label: string;
  value: T;
  options: [T, string][];
  set: (v: T) => void;
}) {
  return (
    <li className="choice-row">
      <span>{label}</span>
      <div role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={v} role="radio" aria-checked={value === v} onClick={() => set(v)}>
            {text}
          </button>
        ))}
      </div>
    </li>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const times = (v: number) => `${v.toFixed(2)}×`;
const percent = (v: number) => (v <= 0 ? "Off" : `${Math.round(v * 100)}%`);

/** Live stick positions against the dead zone, so the setting can be judged by eye. */
function StickPreview() {
  const dots = useRef<(SVGCircleElement | null)[]>([]);
  const rings = useRef<(SVGCircleElement | null)[]>([]);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const st = useInputStatus.getState();
      const dz = useInputSettings.getState().deadZone;
      let axes: readonly number[] = [];
      try {
        axes = (st.pad && navigator.getGamepads()[st.pad.index]?.axes) || [];
      } catch {
        axes = [];
      }
      [0, 2].forEach((base, i) => {
        const x = axes[base] ?? 0;
        const y = axes[base + 1] ?? 0;
        const inside = Math.hypot(x, y) < dz;
        dots.current[i]?.setAttribute("cx", String(x * 26));
        dots.current[i]?.setAttribute("cy", String(y * 26));
        dots.current[i]?.setAttribute("data-inside", inside ? "yes" : "no");
        rings.current[i]?.setAttribute("r", String(dz * 26));
      });
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="stick-preview" aria-hidden>
      {["Left stick", "Right stick"].map((name, i) => (
        <figure key={name}>
          <svg viewBox="-32 -32 64 64">
            <circle r="26" className="stick-gate" />
            <circle
              r="4"
              className="stick-dead"
              ref={(el) => {
                rings.current[i] = el;
              }}
            />
            <circle
              r="4.5"
              className="stick-dot"
              ref={(el) => {
                dots.current[i] = el;
              }}
            />
          </svg>
          <figcaption>{name}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function ControllerStatus() {
  const api = useInputStatus((s) => s.api);
  const pad = useInputStatus((s) => s.pad);
  const active = useInputStatus((s) => s.active);
  let text: ReactNode;
  if (api === "blocked")
    text =
      "This preview frame blocks the browser's controller API. Open the game in its own browser tab to play with a controller.";
  else if (api === "unavailable") text = "This browser does not expose game controllers.";
  else if (!pad) text = "No controller detected. Connect one and press any button on it.";
  else
    text = (
      <>
        <strong>{pad.id.replace(/\s*\(.*\)\s*$/, "") || "Controller"}</strong>
        {` · ${pad.kind === "playstation" ? "PlayStation layout" : pad.kind === "xbox" ? "Xbox layout" : "Generic layout"}`}
        {` · ${pad.haptics ? "vibration supported" : "no vibration reported"}`}
        {active === "gamepad" ? " · in use" : ""}
      </>
    );
  return (
    <p className="pad-status" data-state={pad ? "connected" : api === "ok" ? "none" : "blocked"}>
      {text}
    </p>
  );
}

type Tab = "general" | "controller" | "mouse";

export function SettingsPanel() {
  const [tab, setTab] = useState<Tab>("general");
  const game = useGameStore((s) => s.settings);
  const toggleGame = useGameStore((s) => s.toggleSetting);
  const setMusic = useGameStore((s) => s.setMusicVolume);
  const s = useInputSettings();
  const pad = useInputStatus((st) => st.pad);
  return (
    <>
      <div className="tabs" role="tablist">
        {(
          [
            ["general", "General"],
            ["controller", "Controller"],
            ["mouse", "Mouse"],
          ] as [Tab, string][]
        ).map(([id, text]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {text}
          </button>
        ))}
      </div>
      {tab === "general" && (
        <ul className="setting-list">
          <Toggle label="Sound" on={game.sound} set={() => toggleGame("sound")} />
          <Slider
            label="Music"
            value={game.music}
            min={0}
            max={1}
            step={0.05}
            format={percent}
            set={setMusic}
          />
          <Toggle
            label="Reflections"
            hint="The narrator's quieter thoughts, between the work"
            on={game.reflections}
            set={() => toggleGame("reflections")}
          />
          <Toggle
            label="Impact shake"
            on={game.cameraShake}
            set={() => toggleGame("cameraShake")}
          />
          <Toggle
            label="Slow-motion moments"
            on={game.slowMotion}
            set={() => toggleGame("slowMotion")}
          />
          <Toggle
            label="Control reminders"
            hint="Brief prompts at the stairs and the duct"
            on={s.reminders}
            set={(v) => s.set({ reminders: v })}
          />
          <Slider
            label="Hand speed"
            value={s.handSpeed}
            min={0.5}
            max={1.5}
            step={0.05}
            format={times}
            set={(v) => s.set({ handSpeed: v })}
          />
          <Toggle
            label="Invert hand direction"
            on={s.invertHands}
            set={(v) => s.set({ invertHands: v })}
          />
        </ul>
      )}
      {tab === "controller" && (
        <>
          <ControllerStatus />
          <ul className="setting-list">
            <Choice<DevicePreference>
              label="Play with"
              value={s.device}
              options={[
                ["auto", "Auto"],
                ["keyboard", "Keyboard"],
                ["gamepad", "Controller"],
              ]}
              set={(v) => input.setPreference(v)}
            />
            <Choice<PromptStyle>
              label="Button prompts"
              value={s.prompts}
              options={[
                ["auto", "Auto"],
                ["xbox", "Xbox"],
                ["playstation", "PlayStation"],
                ["generic", "Generic"],
              ]}
              set={(v) => s.set({ prompts: v })}
            />
          </ul>
          {pad && <StickPreview />}
          <ul className="setting-list">
            <Slider
              label="Stick dead zone"
              value={s.deadZone}
              min={0.04}
              max={0.4}
              step={0.01}
              format={pct}
              set={(v) => s.set({ deadZone: v })}
            />
            <Slider
              label="Stick sensitivity"
              value={s.stickSensitivity}
              min={0.5}
              max={2}
              step={0.05}
              format={times}
              set={(v) => s.set({ stickSensitivity: v })}
            />
            <Slider
              label="Trigger dead zone"
              value={s.triggerDeadZone}
              min={0}
              max={0.3}
              step={0.01}
              format={pct}
              set={(v) => s.set({ triggerDeadZone: v })}
            />
            <Slider
              label="Trigger sensitivity"
              value={s.triggerSensitivity}
              min={0.5}
              max={2}
              step={0.05}
              format={times}
              set={(v) => s.set({ triggerSensitivity: v })}
            />
            <Toggle
              label="Invert depth (left stick)"
              on={s.invertDepth}
              set={(v) => s.set({ invertDepth: v })}
            />
            <Toggle
              label="Vibration"
              hint={pad && !pad.haptics ? "This controller reports no vibration motors" : undefined}
              on={s.vibration}
              set={(v) => s.set({ vibration: v })}
            />
            <Slider
              label="Vibration strength"
              value={s.vibrationStrength}
              min={0.1}
              max={1}
              step={0.05}
              format={pct}
              set={(v) => s.set({ vibrationStrength: v })}
            />
          </ul>
          <button
            className="link-button"
            disabled={!pad?.haptics}
            onClick={() => input.rumble(0.8, 0.8, 260)}
          >
            Test vibration
          </button>
        </>
      )}
      {tab === "mouse" && (
        <ul className="setting-list">
          <Toggle
            label="Mouse precision mode"
            hint="Hold the right button to work one hand; the wheel switches hands"
            on={s.mousePrecision}
            set={(v) => s.set({ mousePrecision: v })}
          />
          <Slider
            label="Mouse sensitivity"
            value={s.mouseSensitivity}
            min={0.3}
            max={2.5}
            step={0.05}
            format={times}
            set={(v) => s.set({ mouseSensitivity: v })}
          />
          <Toggle label="Invert mouse" on={s.invertMouse} set={(v) => s.set({ invertMouse: v })} />
        </ul>
      )}
    </>
  );
}

/** Offers a newly connected controller without forcing a switch mid-run. */
export function ControllerOffer() {
  const offer = useInputStatus((s) => s.offer);
  const pad = useInputStatus((s) => s.pad);
  if (!offer || !pad) return null;
  const glyph = pad.kind === "playstation" ? "✕" : pad.kind === "xbox" ? "A" : "B1";
  return (
    <div className="pad-offer" role="dialog" aria-label="Controller detected">
      <svg viewBox="0 0 24 24" aria-hidden className="pad-icon">
        <path d="M7 8h10a5 5 0 0 1 4.8 6.4l-1 3.4a2.4 2.4 0 0 1-4.2.8L14.8 16H9.2l-1.8 2.6a2.4 2.4 0 0 1-4.2-.8l-1-3.4A5 5 0 0 1 7 8Z" />
        <path d="M7 11v3M5.5 12.5h3M16 12h.01M18 13.5h.01" />
      </svg>
      <div>
        <strong>Controller detected</strong>
        <span>
          Press <kbd data-device="gamepad">{glyph}</kbd> on it to switch, or choose here.
        </span>
      </div>
      <button className="btn-primary small" onClick={() => input.acceptPad()}>
        Use controller
      </button>
      <button className="link-button" onClick={() => input.declinePad()}>
        Keep keyboard
      </button>
    </div>
  );
}
