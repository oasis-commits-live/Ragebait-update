/**
 * Named damage states from the production brief. Every band is a pure
 * function of integrity: the same history of hits always lands in the same band.
 */
export const BANDS = [
  { id: "good", min: 75, label: "Good condition", note: "Minor chips at most" },
  { id: "cracked", min: 50, label: "Visible cracks", note: "Avoid further impact" },
  { id: "severe", min: 25, label: "Severe damage", note: "The glass is weakening" },
  { id: "critical", min: 0.0001, label: "Critical", note: "Any knock could finish it" },
  { id: "shattered", min: -Infinity, label: "Shattered", note: "" },
] as const;

export type Band = (typeof BANDS)[number];
export type BandId = Band["id"];

export function bandFor(integrity: number): Band {
  return BANDS.find((b) => integrity >= b.min) ?? BANDS[BANDS.length - 1];
}

export const bandIndex = (integrity: number) => BANDS.indexOf(bandFor(integrity));

/**
 * Weakened glass: the damage threshold falls and each hit costs more as
 * integrity drops, so a pane in critical condition breaks from knocks a fresh
 * one would shrug off.
 */
export function fragility(integrity: number) {
  const lost = 1 - Math.max(0, Math.min(100, integrity)) / 100;
  return {
    threshold: 1 - 0.4 * lost,
    damage: 1 + 0.9 * lost * lost,
  };
}
