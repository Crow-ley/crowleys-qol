/**
 * DISTANCE HELPERS
 *
 * Measuring between tokens for rules like Cleave's "within 5 feet of the
 * first creature". The later range rules (long range, a foe next to a ranged
 * attacker) use the same measurement.
 */

/** The token a chat message was spoken by, if it still exists. */
export function speakerToken(message) {
  const { scene, token } = message.speaker ?? {};
  return game.scenes.get(scene)?.tokens.get(token) ?? null;
}

/** A token document from a UUID, or from a token placeable. */
export function tokenDocument(value) {
  if (!value) return null;
  if (typeof value === "string") {
    const doc = fromUuidSync(value, { strict: false });
    return doc?.documentName === "Token" ? doc : null;
  }
  return value.document ?? (value.documentName === "Token" ? value : null);
}

/** The centre of a token, in canvas pixels. */
export function tokenCenter(token) {
  const size = token.parent.grid.size;
  return { x: token.x + (token.width * size) / 2, y: token.y + (token.height * size) / 2 };
}

/**
 * How far apart two tokens are, in the scene's units (usually feet), counted
 * the way the 5e rules count it on a grid: the distance between the nearest
 * squares the two tokens cover, using the scene's own diagonal rule. Two
 * tokens side by side are 5 feet apart. On a gridless scene it is the gap
 * between their edges, treating each token as a circle.
 *
 * Elevation is ignored. Tokens on different scenes are infinitely far apart.
 * @returns {number}
 */
export function gapBetween(a, b) {
  if (!a || !b || a.parent !== b.parent) return Infinity;
  const grid = a.parent.grid;

  if (grid.isGridless) {
    const ca = tokenCenter(a);
    const cb = tokenCenter(b);
    const pixels = Math.hypot(ca.x - cb.x, ca.y - cb.y) - ((a.width + b.width) * grid.size) / 2;
    return Math.max(0, pixels) / grid.size * grid.distance;
  }

  let best = Infinity;
  for (const p of a.getOccupiedGridSpaceOffsets()) {
    for (const q of b.getOccupiedGridSpaceOffsets()) {
      const distance = grid.measurePath([grid.getCenterPoint(p), grid.getCenterPoint(q)]).distance;
      if (distance < best) best = distance;
    }
  }
  return best;
}
