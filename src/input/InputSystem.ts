import { useEffect } from "react";
import { create } from "zustand";
import { audio } from "@/audio/AudioManager";
import { runtime } from "@/game/runtime";
import { useGameStore, type GameStatus } from "@/store/gameStore";
import {
  ACTIONS,
  LOCKED_KEYS,
  padKindFromId,
  type Action,
  type PadBinding,
  type PadKind,
} from "./bindings";
import { useInputSettings, type DevicePreference } from "./settings";

export type Device = "keyboard" | "gamepad";
/** Whether the browser exposes controllers here. Embedded previews may block the API. */
export type PadApi = "ok" | "unavailable" | "blocked";
export type PadInfo = { index: number; id: string; kind: PadKind; haptics: boolean };

type Status = {
  /** The device whose inputs drive the worker and whose prompts are shown. */
  active: Device;
  api: PadApi;
  pad: PadInfo | null;
  /** A controller is connected and the player has not yet chosen whether to use it. */
  offer: boolean;
  /** The player agreed to use a controller this session. */
  accepted: boolean;
  /** The controller in use disconnected; cleared once one reconnects. */
  lost: boolean;
  capturing: { device: Device; action: Action } | null;
};

export const useInputStatus = create<Status>(() => ({
  active: "keyboard",
  api: "ok",
  pad: null,
  offer: false,
  accepted: false,
  lost: false,
  capturing: null,
}));

const ACTION_IDS = ACTIONS.map((a) => a.id) as Action[];
const isLive = (s: GameStatus) => s === "PLAYING" || s === "GLASS_DAMAGED";
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Metres of hand travel per pixel of mouse drag in precision mode. */
const MOUSE_METRES_PER_PIXEL = 0.0022;
const TRIGGERS = new Set([6, 7]);
const DPAD = { up: 12, down: 13, left: 14, right: 15 };

function radial(x: number, y: number, dz: number, gain: number): [number, number] {
  const m = Math.hypot(x, y);
  if (m < dz || m === 0) return [0, 0];
  const scaled = Math.min(1, ((m - dz) / (1 - dz)) * gain);
  return [(x / m) * scaled, (y / m) * scaled];
}

const isTyping = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  return (
    !!el &&
    (el.tagName === "TEXTAREA" ||
      (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "range"))
  );
};

/** Topmost interactive layer of the UI, for controller navigation. */
function topLayer() {
  const layers = document.querySelectorAll<HTMLElement>(".ui .overlay, .ui .menu");
  return layers.length ? layers[layers.length - 1] : null;
}
function focusables(layer: HTMLElement) {
  return Array.from(
    layer.querySelectorAll<HTMLElement>(
      "button:not([disabled]), input[type=range]:not([disabled])",
    ),
  ).filter((el) => el.offsetParent !== null);
}
function setRange(el: HTMLInputElement, dir: number) {
  const step = Number(el.step) || 0.01;
  const next = Math.min(
    Number(el.max),
    Math.max(Number(el.min), Number(el.value) + dir * step * 2),
  );
  // React tracks the value through the native setter, so go through it.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, String(next));
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

class InputSystem {
  private keys = new Set<string>();
  private latchedKeys = new Set<string>();
  private pad = new Map<Action, number>();
  private prevPad = new Map<Action, number>();
  private latchedPad = new Set<Action>();
  private prevButtons: boolean[] = [];
  private prevAxes: number[] = [];
  private mouseRight = false;
  private mouseDy = 0;
  private mouseRate = 0;
  private lastPoll = 0;
  private restartHold = 0;
  private navNext = 0;
  private navDir = "";
  private lastRumble = 0;
  private captureDone: ((b: string | PadBinding | null) => void) | null = null;
  private captureTimer = 0;
  /** The hand the mouse works in precision mode: 0 left, 1 right. The wheel swaps it. */
  selectedHand: 0 | 1 = 1;

  /** Analog value 0..1 of an action on the active device; latched inputs read 0. */
  value(action: Action) {
    const st = useInputStatus.getState();
    if (st.active === "gamepad") {
      return this.latchedPad.has(action) ? 0 : (this.pad.get(action) ?? 0);
    }
    const codes = useInputSettings.getState().keys[action];
    for (const c of codes) if (this.keys.has(c) && !this.latchedKeys.has(c)) return 1;
    return 0;
  }
  held(action: Action) {
    return this.value(action) > 0.5;
  }
  axis(negative: Action, positive: Action) {
    return this.value(positive) - this.value(negative);
  }
  /** True while the right mouse button is held for precision hand control. */
  get precision() {
    return (
      this.mouseRight &&
      useInputSettings.getState().mousePrecision &&
      useInputStatus.getState().active === "keyboard"
    );
  }
  /** Hand speed in metres per second from mouse drag, for the selected hand only. */
  mouseHand(hand: 0 | 1) {
    return this.precision && this.selectedHand === hand ? this.mouseRate : 0;
  }

  /** Ignore everything currently held until it is released, so nothing carries over. */
  latch() {
    for (const c of this.keys) this.latchedKeys.add(c);
    for (const [a, v] of this.pad) if (v > 0.15) this.latchedPad.add(a);
    this.mouseRight = false;
    this.mouseDy = 0;
    this.restartHold = 0;
  }
  private latchPadAll() {
    for (const a of ACTION_IDS) this.latchedPad.add(a);
  }
  clear() {
    this.keys.clear();
    this.latchedKeys.clear();
    this.mouseRight = false;
    this.mouseDy = 0;
  }

  rumble(strong: number, weak: number, ms: number) {
    const st = useInputStatus.getState();
    const s = useInputSettings.getState();
    if (st.active !== "gamepad" || !s.vibration || !st.pad?.haptics) return;
    const now = performance.now();
    if (now - this.lastRumble < 70) return;
    this.lastRumble = now;
    try {
      const gp = navigator.getGamepads()[st.pad.index];
      void gp?.vibrationActuator
        ?.playEffect("dual-rumble", {
          duration: ms,
          strongMagnitude: clamp01(strong * s.vibrationStrength),
          weakMagnitude: clamp01(weak * s.vibrationStrength),
        })
        .catch(() => {});
    } catch {
      // Haptics are best effort; some browsers expose the actuator but refuse effects.
    }
  }

  // ----- Device selection -----

  private setActive(active: Device) {
    if (useInputStatus.getState().active !== active) useInputStatus.setState({ active });
  }
  private toKeyboard() {
    const pref = useInputSettings.getState().device;
    if (pref !== "gamepad") this.setActive("keyboard");
  }
  acceptPad() {
    useInputStatus.setState({ accepted: true, offer: false, lost: false, active: "gamepad" });
    this.latchPadAll();
  }
  declinePad() {
    useInputStatus.setState({ offer: false, active: "keyboard" });
  }
  setPreference(device: DevicePreference) {
    useInputSettings.getState().set({ device });
    const st = useInputStatus.getState();
    if (device === "keyboard") useInputStatus.setState({ offer: false, active: "keyboard" });
    else {
      useInputStatus.setState({
        accepted: true,
        offer: false,
        active: device === "gamepad" && st.pad ? "gamepad" : st.active,
      });
      this.latchPadAll();
    }
  }
  private onConnect(gp: Gamepad) {
    const st = useInputStatus.getState();
    const pref = useInputSettings.getState().device;
    const info: PadInfo = {
      index: gp.index,
      id: gp.id,
      kind: padKindFromId(gp.id),
      haptics: !!gp.vibrationActuator,
    };
    this.prevButtons = gp.buttons.map((b) => b.pressed);
    this.prevAxes = [...gp.axes];
    this.latchPadAll();
    if (pref === "keyboard") {
      useInputStatus.setState({ pad: info, offer: false });
      return;
    }
    const accepted = st.accepted || pref === "gamepad";
    // Never switch on the player mid-run: offer it, or restore it only after a
    // disconnect, and even then the game stays paused until they resume.
    useInputStatus.setState({
      pad: info,
      offer: !accepted,
      accepted,
      active: accepted && (st.lost || pref === "gamepad") ? "gamepad" : st.active,
      lost: false,
    });
  }
  private onDisconnect() {
    const st = useInputStatus.getState();
    const wasActive = st.active === "gamepad";
    this.pad.clear();
    this.prevPad.clear();
    this.latchedPad.clear();
    this.prevButtons = [];
    this.prevAxes = [];
    this.restartHold = 0;
    useInputStatus.setState({
      pad: null,
      offer: false,
      active: "keyboard",
      lost: wasActive || st.lost,
    });
    if (wasActive) {
      const game = useGameStore.getState();
      if (isLive(game.status)) game.pause("controller");
    }
  }

  // ----- Binding capture -----

  capture(device: Device, action: Action) {
    this.cancelCapture();
    useInputStatus.setState({ capturing: { device, action } });
    return new Promise<string | PadBinding | null>((resolve) => {
      this.captureDone = resolve;
      this.captureTimer = window.setTimeout(() => this.finishCapture(null), 8000);
    });
  }
  cancelCapture() {
    this.finishCapture(null);
  }
  private finishCapture(result: string | PadBinding | null) {
    window.clearTimeout(this.captureTimer);
    const done = this.captureDone;
    this.captureDone = null;
    if (useInputStatus.getState().capturing) useInputStatus.setState({ capturing: null });
    done?.(result);
  }

  // ----- System actions -----

  private system(action: Action, from: Device) {
    const game = useGameStore.getState();
    const st = useInputStatus.getState();
    switch (action) {
      case "pause":
        if (document.querySelector(".ui .overlay.modal")) {
          if (from === "gamepad") this.back();
          return;
        }
        if (game.status === "INTRO") game.beginPlay();
        else if (game.status === "COMPLETED") game.skipEnding();
        else if (isLive(game.status)) game.pause();
        else if (game.status === "PAUSED") this.resume(from);
        return;
      case "restart":
        // Only after a breakage (walk back) or at the end (deliver another): never mid-route.
        if (
          (game.status !== "FAILED" && game.status !== "COMPLETED") ||
          document.querySelector(".ui .overlay.modal")
        )
          return;
        audio.ensure();
        game.restart();
        return;
      case "careful":
        if (isLive(game.status) && from === st.active) runtime.careful = !runtime.careful;
        return;
    }
  }
  /** Resuming from the keyboard after a controller was lost continues on the keyboard. */
  resume(from: Device) {
    const st = useInputStatus.getState();
    if (from === "keyboard" && (st.lost || !st.pad)) useInputStatus.setState({ lost: false });
    useGameStore.getState().resume();
  }
  private back() {
    const layer = topLayer();
    const back = layer?.querySelector<HTMLElement>("[data-back]");
    if (back) back.click();
    else if (useGameStore.getState().status === "PAUSED") this.resume("gamepad");
  }
  private navigate(dir: "up" | "down" | "left" | "right") {
    const layer = topLayer();
    if (!layer) return;
    document.body.dataset.nav = "pad";
    const items = focusables(layer);
    if (!items.length) return;
    const current = document.activeElement as HTMLElement | null;
    const index = current ? items.indexOf(current) : -1;
    if (index >= 0 && current instanceof HTMLInputElement && (dir === "left" || dir === "right")) {
      setRange(current, dir === "right" ? 1 : -1);
      return;
    }
    const step = dir === "up" || dir === "left" ? -1 : 1;
    const next =
      index < 0
        ? Math.max(
            0,
            items.findIndex((el) => el.classList.contains("btn-primary")),
          )
        : (index + step + items.length) % items.length;
    items[next].focus();
    items[next].scrollIntoView({ block: "nearest" });
  }
  private activate() {
    const layer = topLayer();
    if (!layer) return;
    document.body.dataset.nav = "pad";
    const current = document.activeElement as HTMLElement | null;
    if (current && layer.contains(current) && current.tagName === "BUTTON") current.click();
    else layer.querySelector<HTMLElement>(".btn-primary")?.click();
  }

  // ----- Event sources -----

  onKeyDown = (e: KeyboardEvent) => {
    if (isTyping(e.target)) return;
    const capturing = useInputStatus.getState().capturing;
    if (capturing?.device === "keyboard") {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) this.finishCapture(e.code === "Escape" ? null : e.code);
      return;
    }
    if (capturing && e.code === "Escape") {
      e.stopImmediatePropagation();
      this.cancelCapture();
      return;
    }
    const keys = useInputSettings.getState().keys;
    const actions = ACTION_IDS.filter((a) => keys[a].includes(e.code) || LOCKED_KEYS[a] === e.code);
    if (actions.length) e.preventDefault();
    this.keys.add(e.code);
    if (e.repeat) return;
    if (actions.length && actions.some((a) => a !== "pause")) this.toKeyboard();
    const game = useGameStore.getState();
    if (game.status === "INTRO" && (e.code === "Space" || e.code === "Enter")) {
      game.beginPlay();
      return;
    }
    for (const a of actions) this.system(a, "keyboard");
  };
  onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    this.latchedKeys.delete(e.code);
  };
  onMouseDown = (e: MouseEvent) => {
    delete document.body.dataset.nav;
    if (e.button !== 2 || !(e.target as HTMLElement | null)?.closest?.("canvas")) return;
    this.mouseRight = true;
    this.mouseDy = 0;
    this.toKeyboard();
  };
  onMouseUp = (e: MouseEvent) => {
    if (e.button === 2) this.mouseRight = false;
  };
  onMouseMove = (e: MouseEvent) => {
    if (this.mouseRight) this.mouseDy += e.movementY;
  };
  onWheel = (e: WheelEvent) => {
    if (!this.mouseRight) return;
    e.preventDefault();
    this.selectedHand = this.selectedHand === 0 ? 1 : 0;
  };
  onContextMenu = (e: MouseEvent) => {
    if ((e.target as HTMLElement | null)?.closest?.("canvas")) e.preventDefault();
  };

  poll(now: number) {
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastPoll) / 1000));
    this.lastPoll = now;
    const s = useInputSettings.getState();
    const rate =
      this.mouseRight && s.mousePrecision
        ? (-this.mouseDy * MOUSE_METRES_PER_PIXEL * s.mouseSensitivity) / dt
        : 0;
    this.mouseRate = Math.max(-1.2, Math.min(1.2, s.invertMouse ? -rate : rate));
    this.mouseDy = 0;
    this.pollPad(dt);
  }

  private pollPad(dt: number) {
    const st = useInputStatus.getState();
    let pads: (Gamepad | null)[];
    if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") {
      if (st.api !== "unavailable") useInputStatus.setState({ api: "unavailable" });
      return;
    }
    try {
      pads = Array.from(navigator.getGamepads());
    } catch {
      if (st.api !== "blocked") useInputStatus.setState({ api: "blocked" });
      return;
    }
    if (st.api !== "ok") useInputStatus.setState({ api: "ok" });
    let gp = st.pad ? (pads[st.pad.index] ?? null) : null;
    if (gp && (!gp.connected || gp.id !== st.pad?.id)) gp = null;
    if (!gp) {
      gp =
        pads.find((p) => p?.connected && p.mapping === "standard") ??
        pads.find((p) => p?.connected) ??
        null;
    }
    if (!gp) {
      if (st.pad) this.onDisconnect();
      return;
    }
    if (!st.pad || st.pad.index !== gp.index || st.pad.id !== gp.id) this.onConnect(gp);

    const s = useInputSettings.getState();
    const axes = [...gp.axes];
    for (const base of [0, 2]) {
      const [x, y] = radial(axes[base] ?? 0, axes[base + 1] ?? 0, s.deadZone, s.stickSensitivity);
      axes[base] = x;
      axes[base + 1] = y;
    }
    const buttons = gp.buttons;
    const raw = (b: PadBinding) => {
      if (b.kind === "axis") return Math.max(0, (axes[b.index] ?? 0) * b.dir);
      const button = buttons[b.index];
      if (!button) return 0;
      if (TRIGGERS.has(b.index)) {
        const v = (button.value - s.triggerDeadZone) / (1 - s.triggerDeadZone);
        return clamp01(v * s.triggerSensitivity);
      }
      return button.pressed ? 1 : 0;
    };
    this.prevPad = new Map(this.pad);
    for (const a of ACTION_IDS) {
      let v = 0;
      for (const b of s.pad[a]) v = Math.max(v, raw(b));
      this.pad.set(a, v);
    }
    const swap = (a: Action, b: Action) => {
      const va = this.pad.get(a) ?? 0;
      this.pad.set(a, this.pad.get(b) ?? 0);
      this.pad.set(b, va);
    };
    if (s.invertDepth) swap("depthIn", "depthOut");
    if (s.invertHands) {
      swap("leftUp", "leftDown");
      swap("rightUp", "rightDown");
    }
    for (const a of this.latchedPad) if ((this.pad.get(a) ?? 0) < 0.15) this.latchedPad.delete(a);

    const prevButtons = this.prevButtons;
    const pressed = (i: number) => !!buttons[i]?.pressed && !prevButtons[i];
    const prevAxes = this.prevAxes;
    this.prevButtons = buttons.map((b) => b.pressed);
    this.prevAxes = [...axes];

    const now = useInputStatus.getState();
    if (now.capturing?.device === "gamepad") {
      const b = buttons.findIndex((_, i) => pressed(i));
      if (b >= 0) this.finishCapture({ kind: "button", index: b });
      else {
        const a = axes.findIndex((v, i) => Math.abs(v) > 0.6 && Math.abs(prevAxes[i] ?? 0) < 0.3);
        if (a >= 0) this.finishCapture({ kind: "axis", index: a, dir: axes[a] > 0 ? 1 : -1 });
      }
      return;
    }
    const pref = s.device;
    if (pref === "keyboard") return;
    if (now.offer) {
      if (pressed(0)) this.acceptPad();
      return;
    }
    if (!now.accepted) return;

    const anyInput = buttons.some((b) => b.pressed) || axes.some((v) => Math.abs(v) > 0.5);
    if (anyInput && now.active !== "gamepad") {
      this.setActive("gamepad");
      this.latchPadAll();
      // The press that switched devices does nothing else.
      return;
    }
    if (now.active !== "gamepad") return;

    const game = useGameStore.getState();
    const edge = (a: Action) =>
      !this.latchedPad.has(a) && (this.pad.get(a) ?? 0) > 0.6 && (this.prevPad.get(a) ?? 0) <= 0.6;
    const modal = !!document.querySelector(".ui .overlay.modal");
    const menus = !isLive(game.status) || modal;

    if (game.status === "INTRO") {
      if (pressed(0) || pressed(9)) game.beginPlay();
      return;
    }
    if (edge("pause")) this.system("pause", "gamepad");
    if (menus) {
      if (edge("restart") && game.status !== "PAUSED") this.system("restart", "gamepad");
      this.menuNavigation(axes, buttons, pressed);
      return;
    }
    if (edge("careful")) this.system("careful", "gamepad");
    // The route is one walk: there is no restarting mid-way. Starting over is in the pause menu.
    this.restartHold = 0;
    runtime.restartHold = 0;
  }

  private menuNavigation(
    axes: number[],
    buttons: readonly GamepadButton[],
    pressed: (i: number) => boolean,
  ) {
    const dir =
      buttons[DPAD.up]?.pressed || (axes[1] ?? 0) < -0.6
        ? "up"
        : buttons[DPAD.down]?.pressed || (axes[1] ?? 0) > 0.6
          ? "down"
          : buttons[DPAD.left]?.pressed || (axes[0] ?? 0) < -0.6
            ? "left"
            : buttons[DPAD.right]?.pressed || (axes[0] ?? 0) > 0.6
              ? "right"
              : "";
    const t = performance.now();
    if (dir && (dir !== this.navDir || t >= this.navNext)) {
      this.navigate(dir);
      this.navNext = t + (dir === this.navDir ? 120 : 380);
    }
    this.navDir = dir;
    if (pressed(0)) this.activate();
    if (pressed(1)) this.back();
  }
}

export const input = new InputSystem();

/**
 * Where the cursor is over the game view, in normalised device coordinates
 * (-1..1, y up), when it last moved, and when the scene itself was last
 * clicked. The title screen's worker watches it.
 */
export const pointer = { x: 0, y: 0, movedAt: -Infinity, inside: false, tapAt: -Infinity };

/** Mounts the input listeners and polling loop for the whole app. */
export function useInputSystem() {
  useEffect(() => {
    const blur = () => input.clear();
    const visibility = () => {
      if (document.hidden) {
        input.clear();
        useGameStore.getState().pause();
      }
    };
    const move = (e: PointerEvent) => {
      delete document.body.dataset.nav;
      const canvas = document.querySelector(".viewport canvas");
      const r = canvas?.getBoundingClientRect();
      if (!r || r.width < 1 || r.height < 1) return;
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = 1 - ((e.clientY - r.top) / r.height) * 2;
      pointer.movedAt = performance.now();
      pointer.inside = true;
    };
    // Clicks on the scene, not on a button or a panel.
    const tap = (e: PointerEvent) => {
      if ((e.target as Element | null)?.closest?.("button, a, input, select, .overlay")) return;
      move(e);
      pointer.tapAt = performance.now();
    };
    const leave = (e: MouseEvent) => {
      if (!e.relatedTarget) pointer.inside = false;
    };
    window.addEventListener("keydown", input.onKeyDown, { passive: false });
    window.addEventListener("keyup", input.onKeyUp);
    window.addEventListener("mousedown", input.onMouseDown);
    window.addEventListener("mouseup", input.onMouseUp);
    window.addEventListener("mousemove", input.onMouseMove);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", tap);
    document.addEventListener("mouseout", leave);
    window.addEventListener("wheel", input.onWheel, { passive: false });
    window.addEventListener("contextmenu", input.onContextMenu);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", visibility);
    // A new attempt or a resume starts with every input released.
    const unsubscribe = useGameStore.subscribe((s, prev) => {
      if (s.resetKey !== prev.resetKey || (isLive(s.status) && !isLive(prev.status))) input.latch();
    });
    let raf = 0;
    const loop = (t: number) => {
      input.poll(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      unsubscribe();
      window.removeEventListener("keydown", input.onKeyDown);
      window.removeEventListener("keyup", input.onKeyUp);
      window.removeEventListener("mousedown", input.onMouseDown);
      window.removeEventListener("mouseup", input.onMouseUp);
      window.removeEventListener("mousemove", input.onMouseMove);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", tap);
      document.removeEventListener("mouseout", leave);
      window.removeEventListener("wheel", input.onWheel);
      window.removeEventListener("contextmenu", input.onContextMenu);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", visibility);
      input.clear();
    };
  }, []);
}
