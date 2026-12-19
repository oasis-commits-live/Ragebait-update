import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  ACTIONS,
  DEFAULT_KEYS,
  DEFAULT_PAD,
  LOCKED_KEYS,
  samePad,
  type Action,
  type KeyBindings,
  type PadBinding,
  type PadBindings,
} from "./bindings";

export type DevicePreference = "auto" | "keyboard" | "gamepad";
export type PromptStyle = "auto" | "xbox" | "playstation" | "generic";

export type InputSettings = {
  /** Auto follows whichever device the player last used, once a controller is accepted. */
  device: DevicePreference;
  keys: KeyBindings;
  pad: PadBindings;
  /** Radial stick dead zone, 0..0.5. */
  deadZone: number;
  triggerDeadZone: number;
  /** Gain applied after the dead zone: above 1 reaches full deflection sooner. */
  stickSensitivity: number;
  triggerSensitivity: number;
  /** Multiplier on how fast the hands travel, for every device. */
  handSpeed: number;
  invertDepth: boolean;
  invertHands: boolean;
  vibration: boolean;
  vibrationStrength: number;
  /** Hold the right mouse button to work the selected hand with the mouse. */
  mousePrecision: boolean;
  mouseSensitivity: number;
  invertMouse: boolean;
  prompts: PromptStyle;
  /** Brief contextual control reminders (stairs, duct, slipped grip). */
  reminders: boolean;
};

export const DEFAULT_INPUT: InputSettings = {
  device: "auto",
  keys: DEFAULT_KEYS,
  pad: DEFAULT_PAD,
  deadZone: 0.16,
  triggerDeadZone: 0.06,
  stickSensitivity: 1,
  triggerSensitivity: 1,
  handSpeed: 1,
  invertDepth: false,
  invertHands: false,
  vibration: true,
  vibrationStrength: 0.8,
  mousePrecision: true,
  mouseSensitivity: 1,
  invertMouse: false,
  prompts: "auto",
  reminders: true,
};

type Store = InputSettings & {
  set: (patch: Partial<InputSettings>) => void;
  /** Binds a key to an action; returns the action it was taken from, if any. */
  bindKey: (action: Action, code: string) => Action | null;
  bindPad: (action: Action, binding: PadBinding) => Action | null;
  resetBindings: () => void;
  resetAll: () => void;
};

/** Fills in any action missing from older saved data, so new actions get their defaults. */
function complete<T>(
  saved: Partial<Record<Action, T[]>> | undefined,
  defaults: Record<Action, T[]>,
) {
  const out = { ...defaults };
  for (const { id } of ACTIONS) {
    const list = saved?.[id];
    if (Array.isArray(list)) out[id] = list;
  }
  return out;
}

export const useInputSettings = create<Store>()(
  persist(
    (set, get) => ({
      ...DEFAULT_INPUT,
      set: (patch) => set(patch),
      bindKey: (action, code) => {
        if (LOCKED_KEYS[action]) return null;
        const keys = { ...get().keys };
        let taken: Action | null = null;
        for (const { id } of ACTIONS) {
          if (id !== action && keys[id].includes(code)) {
            if (LOCKED_KEYS[id] === code) return id;
            keys[id] = keys[id].filter((c) => c !== code);
            taken = id;
          }
        }
        keys[action] = [code];
        set({ keys });
        return taken;
      },
      bindPad: (action, binding) => {
        const pad = { ...get().pad };
        let taken: Action | null = null;
        for (const { id } of ACTIONS) {
          if (id !== action && pad[id].some((b) => samePad(b, binding))) {
            pad[id] = pad[id].filter((b) => !samePad(b, binding));
            taken = id;
          }
        }
        pad[action] = [binding];
        set({ pad });
        return taken;
      },
      resetBindings: () => set({ keys: DEFAULT_KEYS, pad: DEFAULT_PAD }),
      resetAll: () => set({ ...DEFAULT_INPUT }),
    }),
    {
      name: "handle-with-care-input",
      version: 1,
      partialize: (s) => {
        const { set: _set, bindKey: _k, bindPad: _p, resetBindings: _r, resetAll: _a, ...data } = s;
        return data;
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<InputSettings>;
        return {
          ...current,
          ...p,
          keys: complete(p.keys, DEFAULT_KEYS),
          pad: complete(p.pad, DEFAULT_PAD),
        };
      },
    },
  ),
);
