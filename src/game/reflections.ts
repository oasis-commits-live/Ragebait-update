import { useEffect } from "react";
import { NEAR_RACK, runtime } from "@/game/runtime";
import { FINAL_STAGE } from "@/stages/delivery";
import { useGameStore } from "@/store/gameStore";

/**
 * The narrator's reflections: quieter than the running commentary, and about
 * something else entirely. Peace, impermanence, and how very little any of
 * this matters, which is not a reason to stop, and may be a reason to go gently.
 * They come between the work, never over it (see useReflections).
 */

/** While the walk goes on. */
const DRIFT = [
  "In a hundred years nobody will know this pane existed. Carry it well anyway.",
  "The city has no idea you are here. That is not an insult. It is a kind of freedom.",
  "Every building you pass was carried here a piece at a time, by people nobody remembers.",
  "Nothing you do today will matter very much. Which is exactly why you can do it gently.",
  "There is a peace in work that cannot be hurried. You may as well find it.",
  "The pane does not care whether it arrives. Only you do. Interesting, isn't it.",
  "Glass is only sand that has agreed to stand still for a while.",
  "Most of a life is carrying something carefully from one place to another.",
  "You could stop here. Nobody would mind. Nobody would even notice.",
  "Slow is not the opposite of getting there. Slow is how you get there.",
  "Somewhere, right now, someone is dropping something. You are not alone in this.",
  "The sky over this city has watched every kind of hurry. It has never once hurried.",
  "Breathe out. The glass can tell when you are holding your breath.",
  "If it breaks, the world goes on. If it arrives, the world goes on. There is comfort in that.",
  "All this effort, for something people will look straight through.",
  "The window is only where the walk stops. The walk was always the thing.",
  "Your hands are steadier than you think. It is your thoughts that wobble.",
  "Not every quiet moment needs filling. This one, for instance.",
  "Hold it as you would hold anything fragile: as though it were about to be gone. It is.",
  "The clock in the corner is only a number. The afternoon does not read it.",
  "Every step is the only step you are taking.",
  "One day all of this will be dust, and the dust will not remember the glass. Step anyway.",
  "Peace is not the absence of difficulty. It is the absence of arguing with it.",
  "You think you are carrying the pane across the city. Perhaps it is carrying you.",
  "Whatever happens next has already begun to happen. Let it.",
  "Nobody is watching. Nobody was ever watching. You can stop performing and just walk.",
];

/** Just after the glass goes. */
const LOSS = [
  "It was never yours. You were only holding it for a while.",
  "Everything that can break eventually does. You simply met this one early.",
  "The glass is not angry with you. It is not anything any more.",
  "A thousand pieces, and every one of them perfectly at peace.",
  "Nothing was lost that was not, sooner or later, going to be lost.",
  "You can be upset about it. You can also not be. The shards will not mind either way.",
  "You did not fail the glass. The glass simply finished being glass.",
  "Gravity is not cruel. It is only very, very consistent.",
  "Start again. Not because it matters, but because you can.",
  "This is not the end of the delivery. It is the middle of a longer one.",
];

/** The long walk back to the rack. */
const RETURN = [
  "The way back is the same way, only facing the other direction.",
  "You have walked this before. It looks different with nothing in your hands.",
  "Empty hands are light. Notice how light. Then remember that you chose to fill them.",
  "The route does not remember you. It will let you try again as if for the first time.",
  "Knowing the way is the only thing you get to keep. It is enough.",
  "Everything is easier with nothing to lose. That is worth knowing, too.",
];

/** A replacement pane, taken from the rack. */
const NEW_PANE = [
  "A new pane. Exactly the same, and not the same at all.",
  "Here we are again. That is all anyone ever really says.",
  "Same order, same city. A slightly different you.",
  "Take it gently. Not for the glass's sake. For yours.",
  "Every attempt is the first time this pane has tried.",
];

/** Standing still, the pane held. */
const STILL = [
  "Standing still is also a way of carrying it.",
  "Rest a while. The route is not going anywhere. That is rather its defining feature.",
  "In the quiet you can hear how little anything needs you to rush.",
  "Good. Stillness is a skill too, and fewer people practise it.",
];

/** Panes broken on this delivery, marked as the count comes round. */
const MILESTONES: Record<number, string> = {
  3: "Three panes. The rack does not judge. The rack has seen worse.",
  5: "Five. Somewhere, a glazier is being very quiet about this.",
  10: "Ten. You are no longer delivering glass. You are practising patience.",
  20: "Twenty. At some point the trying becomes the thing itself. Perhaps it always was.",
};

/** The client's floor, once. */
const NEARLY =
  "Nearly there. And then, of course, you will want something else to carry. That is how it goes.";

/** Each pool is dealt in a shuffled order and only reshuffled once it runs out. */
function deck(lines: readonly string[]) {
  let order: string[] = [];
  return () => {
    if (!order.length) {
      order = [...lines];
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    return order.pop()!;
  };
}
const drift = deck(DRIFT);
const loss = deck(LOSS);
const back = deck(RETURN);
const newPane = deck(NEW_PANE);
const still = deck(STILL);

/** Seconds of quiet the narrator needs before a reflection, so nothing talks over anything. */
const QUIET = 14;
/** After a breakage the walk-back line has its moment, then the reflection follows it. */
const QUIET_AFTER_LOSS = 7;
/** The first thought of a delivery waits until the hands have learned something. */
const FIRST_DRIFT = 55;
/** Between thoughts while walking: long enough that each one lands on its own. */
const DRIFT_GAP: [number, number] = [80, 115];
/** After a breakage: the walk-back line first, then the reflection. */
const LOSS_DELAY = 8;
const RETURN_GAP = 42;
const RETURN_MAX = 2;
const STILL_AFTER = 24;
const STILL_GAP = 180;

const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);

/**
 * Speaks a reflection when one is due and the narrator has been quiet a while.
 * Time here is live play only: it stands still on the title, when paused, and
 * while the shards are falling.
 */
export function useReflections() {
  useEffect(() => {
    let t = 0;
    let spoke = -Infinity;
    let nextDrift = FIRST_DRIFT;
    let lossDue: string | null = null;
    let lossAt = 0;
    /** A breakage seen, waiting for the worker to turn for the rack. */
    let lossPending = false;
    let failedAt = useGameStore.getState().failedAt;
    let returnNext = 0;
    let returnCount = 0;
    let pickup = runtime.pickup;
    let paneDue = -1;
    let stillFor = 0;
    let lastStill = -Infinity;
    let nearlyDue = -1;
    let nearlySaid = false;
    let resetKey = useGameStore.getState().resetKey;
    let narrationId = useGameStore.getState().narration?.id ?? 0;

    const fresh = () => {
      t = 0;
      spoke = -Infinity;
      nextDrift = FIRST_DRIFT;
      lossDue = null;
      lossPending = false;
      returnCount = 0;
      pickup = runtime.pickup;
      paneDue = -1;
      stillFor = 0;
      lastStill = -Infinity;
      nearlyDue = -1;
      nearlySaid = false;
    };

    const tick = () => {
      const s = useGameStore.getState();
      if (s.resetKey !== resetKey) {
        resetKey = s.resetKey;
        fresh();
      }
      // Any line at all, ours or the commentary's, starts the quiet over.
      const id = s.narration?.id ?? narrationId;
      if (id !== narrationId) {
        narrationId = id;
        spoke = t;
      }
      // Every breakage stamps its own time, so the second and every later one is seen too.
      if (s.failedAt !== failedAt) {
        failedAt = s.failedAt;
        if (failedAt) lossPending = true;
      }
      const live = s.status === "PLAYING" || s.status === "GLASS_DAMAGED";
      if (!live || document.hidden) return;
      t += 1;

      // Breakage: the worker has turned for the rack.
      if (lossPending && s.flags.returning) {
        lossPending = false;
        lossDue = MILESTONES[s.retries] ?? loss();
        lossAt = t + LOSS_DELAY;
        returnNext = lossAt + RETURN_GAP;
        returnCount = 0;
        // A pane broken before its welcome was spoken gets no welcome.
        paneDue = -1;
      }
      // The flag stays set for the rest of the delivery; the walk back itself
      // lasts only until the replacement is lifted out of the rack.
      const walkingBack = s.flags.returning && runtime.pickup;
      // A replacement pane, taken in both hands.
      if (pickup && !runtime.pickup && s.retries > 0) paneDue = t + 4;
      pickup = runtime.pickup;

      const holding =
        runtime.glassIntact && !runtime.pickup && (runtime.grip[0] || runtime.grip[1]);
      const moving = Math.hypot(runtime.velocity.x, runtime.velocity.z) > 0.06;
      stillFor = holding && !moving ? stillFor + 1 : 0;
      // On the client's floor with a pane in hand, once a delivery.
      const arriving = s.stage === FINAL_STAGE && holding;
      if (arriving && !nearlySaid && nearlyDue < 0) nearlyDue = t + 30;

      const quiet = t - spoke;
      if (!s.settings.reflections || quiet < QUIET_AFTER_LOSS) return;
      const rack = runtime.rack;
      const farFromRack = !!rack && Math.abs(runtime.feet.x - rack.x) > NEAR_RACK;

      let line: string | null = null;
      if (lossDue && t >= lossAt) {
        line = lossDue;
        lossDue = null;
      } else if (quiet < QUIET) {
        return;
      } else if (paneDue >= 0 && t >= paneDue) {
        line = newPane();
        paneDue = -1;
      } else if (arriving && nearlyDue >= 0 && t >= nearlyDue) {
        line = NEARLY;
        nearlyDue = -1;
        nearlySaid = true;
      } else if (stillFor >= STILL_AFTER && t - lastStill >= STILL_GAP) {
        line = still();
        lastStill = t;
      } else if (walkingBack && farFromRack && !lossDue) {
        if (t >= returnNext && returnCount < RETURN_MAX) {
          line = back();
          returnCount++;
          returnNext = t + RETURN_GAP;
        }
      } else if (!runtime.pickup && t >= nextDrift) {
        line = drift();
      }
      if (!line) return;
      // Whatever was due, the next idle thought waits its turn after this one.
      nextDrift = Math.max(nextDrift, t + between(DRIFT_GAP));
      s.say(line, "reflection");
    };
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
}
