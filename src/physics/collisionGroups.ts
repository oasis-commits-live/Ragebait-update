import { interactionGroups } from "@react-three/rapier";

export const GROUP = { ENV: 0, PLAYER: 1, GLASS: 2, FRAGMENT: 3, HAZARD: 4, PROP: 5 } as const;

/** The worker collides with level geometry and shoves loose props; never with the pane he holds. */
export const playerGroups = interactionGroups(GROUP.PLAYER, [GROUP.ENV, GROUP.PROP]);
/** Scene queries for footing ignore props, so a kicked cone never counts as a floor. */
export const footingGroups = interactionGroups(GROUP.PLAYER, [GROUP.ENV]);
export const glassGroups = interactionGroups(GROUP.GLASS, [GROUP.ENV, GROUP.HAZARD, GROUP.PROP]);
export const fragmentGroups = interactionGroups(GROUP.FRAGMENT, [GROUP.ENV, GROUP.PROP]);
/** Pedestrians and machinery threaten the glass, not the worker's capsule. */
export const hazardGroups = interactionGroups(GROUP.HAZARD, [GROUP.GLASS, GROUP.FRAGMENT]);
/** Loose cones and boxes: knocked about by everything. */
export const propGroups = interactionGroups(GROUP.PROP, [
  GROUP.ENV,
  GROUP.PLAYER,
  GROUP.GLASS,
  GROUP.FRAGMENT,
  GROUP.PROP,
]);
/**
 * Heavy movable props (pallets, carts): solid level geometry to the worker, so
 * he shoves them with his body and cannot walk through or stand in them.
 */
export const pushGroups = interactionGroups(GROUP.ENV, [
  GROUP.ENV,
  GROUP.PLAYER,
  GROUP.GLASS,
  GROUP.FRAGMENT,
  GROUP.PROP,
]);
