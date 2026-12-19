import { PHYSICS } from "@/physics/PhysicsConfig";
import { LAST_STAGE } from "./meta";
import { ORIGINS } from "./world";

/** The last stage: the client's floor, where the pane is installed. */
export const FINAL_STAGE = LAST_STAGE;

/** The client's floor, below the stair housing it is entered by. */
export const CLIENT_FLOOR = -1.7;

/**
 * The empty bay in the client's glazed partition, in the final stage's own
 * coordinates: the centre the pane must be slid to, and the floor under it.
 */
export const FRAME_LOCAL = { x: 52.2, floor: CLIENT_FLOOR } as const;

const origin = ORIGINS[FINAL_STAGE] ?? { x: 0, y: 0 };

/**
 * The same bay in world coordinates, for the physics that checks the install:
 * the pane's centre x, and the top of the rubber channel it is lowered into.
 */
export const DELIVERY = {
  x: origin.x + FRAME_LOCAL.x,
  channel: origin.y + FRAME_LOCAL.floor + PHYSICS.delivery.channelHeight,
} as const;
