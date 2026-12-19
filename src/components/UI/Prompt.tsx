import { Fragment } from "react";
import { keyLabel, padLabel, type Action, type PadKind } from "@/input/bindings";
import { useInputStatus, type Device } from "@/input/InputSystem";
import { useInputSettings } from "@/input/settings";

/** The device prompts should show right now, and the controller family to draw. */
export function usePromptDevice(): { device: Device; kind: PadKind } {
  const active = useInputStatus((s) => s.active);
  const padKind = useInputStatus((s) => s.pad?.kind ?? "generic");
  const style = useInputSettings((s) => s.prompts);
  return { device: active, kind: style === "auto" ? padKind : style };
}

export function useBindingLabel(action: Action, device?: Device, kind?: PadKind) {
  const current = usePromptDevice();
  const keys = useInputSettings((s) => s.keys[action]);
  const pad = useInputSettings((s) => s.pad[action]);
  const d = device ?? current.device;
  if (d === "keyboard") return keys[0] ? keyLabel(keys[0]) : "—";
  return pad[0] ? padLabel(pad[0], kind ?? current.kind) : "—";
}

/** A single key or button glyph for an action, on whichever device is in use. */
export function Prompt({ action }: { action: Action }) {
  const label = useBindingLabel(action);
  const { device, kind } = usePromptDevice();
  return (
    <kbd data-device={device} data-pad={device === "gamepad" ? kind : undefined}>
      {label}
    </kbd>
  );
}

/** Several prompts side by side, e.g. the raise and lower pair for one hand. */
export function Prompts({ actions, join = "" }: { actions: Action[]; join?: string }) {
  return (
    <>
      {actions.map((a, i) => (
        <Fragment key={a}>
          {i > 0 && join}
          <Prompt action={a} />
        </Fragment>
      ))}
    </>
  );
}
