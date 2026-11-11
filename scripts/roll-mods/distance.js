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

/**
 * Where a token really is: its saved data. While Foundry v14 animates a move,
 * it copies the animated position into the TokenDocument on every frame
 * (Token#animateFrame merges the animation data into this.document), so
 * token.x and token.y are somewhere along the way. token._source already
 * holds the destination (0.9.3). Falls back to the token itself for plain
 * objects in tests.
 */
export function savedPosition(token) {
  return token?._source ?? token;
}

/** The centre of a token, in canvas pixels, at its saved position. */
export function tokenCenter(token) {
  const size = token.parent.grid.size;
  const { x, y, width, height } = savedPosition(token);
  return { x: x + (width * size) / 2, y: y + (height * size) / 2 };
}

/**
 * How far apart two tokens are, in the scene's units (usually feet), counted
 * the way the 5e rules count it on a grid: the distance between the nearest
 * squares the two tokens cover, using the scene's own diagonal rule. Two
 * tokens side by side are 5 feet apart. On a gridless scene it is the gap
 * between their edges, treating each token as a circle.
 *
 * Elevation is ignored. Tokens on different scenes are infinitely far apart.
 * Both tokens are measured at their saved positions (savedPosition), so a
 * token still sliding to where it was moved counts as already there.
 * @returns {number}
 */
export function gapBetween(a, b) {
  if (!a || !b || a.parent !== b.parent) return Infinity;
  const grid = a.parent.grid;

  if (grid.isGridless) {
    const ca = tokenCenter(a);
    const cb = tokenCenter(b);
    const pixels = Math.hypot(ca.x - cb.x, ca.y - cb.y) - ((savedPosition(a).width + savedPosition(b).width) * grid.size) / 2;
    return Math.max(0, pixels) / grid.size * grid.distance;
  }

  // getOccupiedGridSpaceOffsets(data) reads data.x, data.y, size and level
  // before the document's own (animated) values.
  let best = Infinity;
  for (const p of a.getOccupiedGridSpaceOffsets(a._source ?? {})) {
    for (const q of b.getOccupiedGridSpaceOffsets(b._source ?? {})) {
      const distance = grid.measurePath([grid.getCenterPoint(p), grid.getCenterPoint(q)]).distance;
      if (distance < best) best = distance;
    }
  }
  return best;
}

/**
 * The gap between two tokens (see gapBetween) in `units`, a dnd5e length
 * unit like "ft" or "m". The scene measures in its own units, which can
 * differ from a weapon's. Null when they can't be measured.
 * Moved here from advantage.js in 0.9.0 so reactions measure the same way.
 */
export function gapIn(a, b, units) {
  const gap = gapBetween(a, b);
  if (!Number.isFinite(gap)) return null;
  const from = a.parent?.grid?.units;
  const convert = globalThis.dnd5e?.utils?.convertLength;
  if (!convert || !from || !units || from === units) return gap;
  try {
    return convert(gap, from, units, { strict: false });
  } catch {
    return gap;
  }
}

/**
 * Within this many feet. Half a foot of slack covers metric scenes, where
 * one 1.5 m square is 4.92 feet and two are 9.84.
 */
export function withinFeet(a, b, feet) {
  const gap = gapIn(a, b, "ft");
  return gap !== null && gap <= feet + 0.5;
}
