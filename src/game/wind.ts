import { PHYSICS } from "@/physics/PhysicsConfig";
import { runtime } from "@/game/runtime";
import type { WindZone } from "@/stages/meta";

/**
 * Deterministic gust level, 0.1..1. Long lulls and readable surges that the
 * warning lamps can forecast; never random, so a careful player can time it.
 */
export function gust(t: number) {
  const swell = 0.5 + 0.5 * Math.sin(t * 0.78 - 1.2);
  const surge = Math.pow(swell, 2.4) * (0.86 + 0.14 * Math.sin(t * 3.7));
  return Math.min(1, 0.1 + 0.9 * surge);
}

/** 0 outside the zone, ramping to 1 inside it, reduced behind its shelters. */
export function windFactor(x: number, zone: WindZone = PHYSICS.wind) {
  const { start, end, ramp, shelters, shelterFactor } = zone;
  if (x < start - ramp || x > end + ramp) return 0;
  let f = x < start ? (x - (start - ramp)) / ramp : x > end ? 1 - (x - end) / ramp : 1;
  for (const [a, b] of shelters) {
    // Soft edges so the draught builds as the pane slides out from behind a screen.
    const inside = Math.min(1, Math.max(0, Math.min(x - a, b - x) / 0.3 + 0.5));
    f *= 1 - inside * (1 - shelterFactor);
  }
  return f;
}

/** How open a zone's gate is: ungated zones always blow. */
export const gateOf = (zone: WindZone) => (zone.gate ? (runtime.windGates[zone.gate] ?? 0) : 1);

/** Wind speed in m/s at a point along the stage: the strongest of its zones there. */
export function windSpeed(t: number, x: number, zones: readonly WindZone[] | undefined) {
  if (!zones) return 0;
  let speed = 0;
  for (const z of zones) {
    const gate = gateOf(z);
    if (gate <= 0) continue;
    const g = z.steady ? 1 : gust(t + (z.phase ?? 0));
    speed = Math.max(speed, z.maxSpeed * gate * g * windFactor(x, z));
  }
  return speed;
}
