/**
 * Every gameplay action the player can perform, independent of the device
 * that performs it. Keyboard keys, mouse and controller inputs all resolve to
 * these names; gameplay code never reads a raw key or button.
 */
export const ACTIONS = [
  { id: "moveLeft", label: "Walk left", group: "Body" },
  { id: "moveRight", label: "Walk right", group: "Body" },
  { id: "depthIn", label: "Step away from camera", group: "Body" },
  { id: "depthOut", label: "Step toward camera", group: "Body" },
  { id: "crouch", label: "Crouch (hold)", group: "Body" },
  { id: "careful", label: "Careful footing (toggle)", group: "Body" },
  { id: "leftUp", label: "Raise left hand", group: "Hands" },
  { id: "leftDown", label: "Lower left hand", group: "Hands" },
  { id: "rightUp", label: "Raise right hand", group: "Hands" },
  { id: "rightDown", label: "Lower right hand", group: "Hands" },
  { id: "fine", label: "Fine hand control (hold)", group: "Hands" },
  { id: "brace", label: "Brace grip (hold)", group: "Hands" },
  { id: "regrip", label: "Grip the pane / re-grip a slipped hand (hold)", group: "Hands" },
  { id: "interact", label: "Operate a mechanism (hold)", group: "Body" },
  { id: "pause", label: "Pause", group: "System" },
  { id: "restart", label: "Walk back for a new pane", group: "System" },
] as const;

export type Action = (typeof ACTIONS)[number]["id"];
export type ActionGroup = (typeof ACTIONS)[number]["group"];

export type PadBinding =
  | { kind: "button"; index: number }
  | { kind: "axis"; index: number; dir: 1 | -1 };

export type KeyBindings = Record<Action, string[]>;
export type PadBindings = Record<Action, PadBinding[]>;

const btn = (index: number): PadBinding => ({ kind: "button", index });
const axis = (index: number, dir: 1 | -1): PadBinding => ({ kind: "axis", index, dir });

/** Baseline keyboard layout from the production brief. */
export const DEFAULT_KEYS: KeyBindings = {
  moveLeft: ["KeyA"],
  moveRight: ["KeyD"],
  depthIn: ["KeyW"],
  depthOut: ["KeyS"],
  crouch: ["ShiftLeft", "ShiftRight"],
  careful: ["KeyC"],
  leftUp: ["KeyQ"],
  leftDown: ["KeyE"],
  rightUp: ["KeyU"],
  rightDown: ["KeyO"],
  fine: ["KeyX"],
  brace: ["Space"],
  regrip: ["KeyG"],
  pause: ["Escape"],
  restart: ["KeyR"],
  interact: ["KeyF"],
};

/**
 * Standard-mapping controller layout. The left stick drives the body; the
 * shoulder buttons raise and the triggers lower each hand, so body and hands
 * can move at the same time. The right stick works both hands at once:
 * up/down moves them together, left/right raises one while lowering the other.
 */
export const DEFAULT_PAD: PadBindings = {
  moveLeft: [axis(0, -1), btn(14)],
  moveRight: [axis(0, 1), btn(15)],
  depthIn: [axis(1, -1), btn(12)],
  depthOut: [axis(1, 1), btn(13)],
  crouch: [btn(1)],
  careful: [btn(10)],
  leftUp: [btn(4), axis(3, -1), axis(2, -1)],
  leftDown: [btn(6), axis(3, 1), axis(2, 1)],
  rightUp: [btn(5), axis(3, -1), axis(2, 1)],
  rightDown: [btn(7), axis(3, 1), axis(2, -1)],
  fine: [btn(11)],
  brace: [btn(0)],
  regrip: [btn(2)],
  pause: [btn(9)],
  restart: [btn(8)],
  interact: [btn(3)],
};

/** Escape always pauses, so it can never be bound away. */
export const LOCKED_KEYS: Partial<Record<Action, string>> = { pause: "Escape" };

export type PadKind = "xbox" | "playstation" | "generic";

/** Guesses the controller family from the browser's id string. */
export function padKindFromId(id: string): PadKind {
  const s = id.toLowerCase();
  // Xbox first: its pads also call themselves "Wireless Controller".
  if (/045e|xbox|xinput|x-box/.test(s)) return "xbox";
  if (/054c|playstation|dualshock|dualsense|wireless controller/.test(s)) return "playstation";
  return "generic";
}

const BUTTONS: Record<PadKind, string[]> = {
  xbox: [
    "A",
    "B",
    "X",
    "Y",
    "LB",
    "RB",
    "LT",
    "RT",
    "View",
    "Menu",
    "LS",
    "RS",
    "D↑",
    "D↓",
    "D←",
    "D→",
    "Xbox",
  ],
  playstation: [
    "✕",
    "○",
    "□",
    "△",
    "L1",
    "R1",
    "L2",
    "R2",
    "Create",
    "Options",
    "L3",
    "R3",
    "D↑",
    "D↓",
    "D←",
    "D→",
    "PS",
  ],
  generic: [
    "B1",
    "B2",
    "B3",
    "B4",
    "L1",
    "R1",
    "L2",
    "R2",
    "Select",
    "Start",
    "L3",
    "R3",
    "D↑",
    "D↓",
    "D←",
    "D→",
    "Home",
  ],
};
const STICKS: Record<PadKind, [string, string]> = {
  xbox: ["LS", "RS"],
  playstation: ["L", "R"],
  generic: ["LS", "RS"],
};

export function padLabel(b: PadBinding, kind: PadKind) {
  if (b.kind === "button") return BUTTONS[kind][b.index] ?? `B${b.index}`;
  if (b.index > 3) return `Axis ${b.index}${b.dir > 0 ? "+" : "−"}`;
  const stick = STICKS[kind][b.index < 2 ? 0 : 1];
  const horizontal = b.index % 2 === 0;
  const arrow = horizontal ? (b.dir > 0 ? "→" : "←") : b.dir > 0 ? "↓" : "↑";
  return `${stick}${arrow}`;
}

const KEY_NAMES: Record<string, string> = {
  Space: "Space",
  ShiftLeft: "Shift",
  ShiftRight: "R-Shift",
  ControlLeft: "Ctrl",
  ControlRight: "R-Ctrl",
  AltLeft: "Alt",
  AltRight: "R-Alt",
  Escape: "Esc",
  Enter: "Enter",
  Tab: "Tab",
  Backspace: "Bksp",
  CapsLock: "Caps",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backslash: "\\",
  BracketLeft: "[",
  BracketRight: "]",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
};

export function keyLabel(code: string) {
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`;
  return code;
}

export const samePad = (a: PadBinding, b: PadBinding) =>
  a.kind === b.kind &&
  a.index === b.index &&
  (a.kind === "button" || a.dir === (b as typeof a).dir);
