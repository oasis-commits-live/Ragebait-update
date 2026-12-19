import { MathUtils, Matrix4, Vector3, type SkinnedMesh } from "three";

/*
 * Repairs to the imported worker's skin weights, measured against the mesh:
 *
 * - The cap: vertices over the brim and down its sides carry 20-45% Neck and
 *   even Chest weight. Whenever the head turns they stay behind with the body
 *   (up to 20 cm on the title screen's look), and the cap tears. Above the jaw
 *   the head is rigid, so Head weight ramps up to all of it there.
 * - The hands: 6-12 cm past the wrist the palm and fingers drop back to about
 *   half Forearm weight, so any bend at the wrist splits the fingers away from
 *   the hand. Past the wrist they ramp up to all Hand weight; the wrist's own
 *   blend is kept.
 */

/** Head weight ramps from nothing extra to all of it this far above the Head joint. */
const HEAD_RAMP = [0.05, 0.17] as const;
/** Hand weight ramp, as a fraction of the way from the wrist to the fingertip. */
const HAND_RAMP = [-0.15, 0.25] as const;
/** How far from the wrist-to-fingertip line a vertex can be and still be the hand. */
const HAND_RADIUS = 0.1;

export function repairSkinWeights(mesh: SkinnedMesh, handTips: { L: Vector3; R: Vector3 }) {
  const geo = mesh.geometry;
  // The geometry is shared by every clone of the model: repair it once.
  if (geo.userData.skinRepaired) return;
  geo.userData.skinRepaired = true;

  const position = geo.getAttribute("position");
  const skinIndex = geo.getAttribute("skinIndex");
  const skinWeight = geo.getAttribute("skinWeight");
  const { bones, boneInverses } = mesh.skeleton;
  const joint = (name: string) => bones.findIndex((b) => b.name === name);
  const bindPosition = (i: number) =>
    new Vector3().setFromMatrixPosition(new Matrix4().copy(boneInverses[i]).invert());

  const w = [0, 0, 0, 0];
  const j = [0, 0, 0, 0];
  const read = (k: number) => {
    for (let q = 0; q < 4; q++) {
      w[q] = skinWeight.getComponent(k, q);
      j[q] = skinIndex.getComponent(k, q);
    }
  };
  const weightOf = (joints: number[]) => {
    let sum = 0;
    for (let q = 0; q < 4; q++) if (joints.includes(j[q])) sum += w[q];
    return sum;
  };
  // Raises one joint's share of the (already read) vertex k to at least `target`,
  // scaling the others down to keep the total at 1.
  const raise = (k: number, bone: number, target: number) => {
    let slot = -1;
    for (let q = 0; q < 4; q++) if (j[q] === bone && (slot < 0 || w[q] > w[slot])) slot = q;
    if (slot >= 0 && w[slot] >= target) return;
    if (slot < 0) {
      slot = w.indexOf(Math.min(...w));
      j[slot] = bone;
      w[slot] = 0;
    }
    const others = w.reduce((a, b) => a + b, 0) - w[slot];
    const scale = others > 1e-6 ? (1 - target) / others : 0;
    for (let q = 0; q < 4; q++) w[q] = q === slot ? (others > 1e-6 ? target : 1) : w[q] * scale;
    for (let q = 0; q < 4; q++) {
      skinWeight.setComponent(k, q, w[q]);
      skinIndex.setComponent(k, q, j[q]);
    }
  };

  const head = joint("Head");
  const headY = head >= 0 ? bindPosition(head).y : Number.POSITIVE_INFINITY;
  const hands = (["L", "R"] as const)
    .map((side) => {
      const hand = joint(`Hand${side}`);
      const chain = [hand, joint(`Forearm${side}`), joint(`UpperArm${side}`)];
      if (chain.some((i) => i < 0)) return null;
      const wrist = bindPosition(hand);
      const axis = handTips[side].clone().sub(wrist);
      const length = axis.length();
      return { hand, chain, wrist, axis: axis.divideScalar(length), length };
    })
    .filter((h) => h !== null);

  const v = new Vector3();
  const rel = new Vector3();
  for (let k = 0; k < position.count; k++) {
    v.fromBufferAttribute(position, k).applyMatrix4(mesh.bindMatrix);
    if (v.y > headY + HEAD_RAMP[0]) {
      read(k);
      raise(k, head, MathUtils.smoothstep(v.y - headY, HEAD_RAMP[0], HEAD_RAMP[1]));
      continue;
    }
    for (const h of hands) {
      rel.subVectors(v, h.wrist);
      const t = rel.dot(h.axis) / h.length;
      if (t < HAND_RAMP[0] || rel.addScaledVector(h.axis, -t * h.length).length() > HAND_RADIUS)
        continue;
      read(k);
      // Only the arm's own vertices: never the trouser leg the hand hangs beside.
      if (weightOf(h.chain) < 0.98) continue;
      raise(k, h.hand, MathUtils.smoothstep(t, HAND_RAMP[0], HAND_RAMP[1]));
      break;
    }
  }
  skinIndex.needsUpdate = true;
  skinWeight.needsUpdate = true;
}
