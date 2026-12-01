// Tokens: finding them and measuring between them.

/** The token a chat message was spoken by, if it still exists. */
export function speakerToken(message) {
  const { scene, token } = message.speaker ?? {};
  return game.scenes.get(scene)?.tokens.get(token) ?? null;
}

/** A token document from a UUID or from a token placeable. */
export function tokenDocument(value) {
  if (!value) return null;
  if (typeof value === "string") {
    const doc = fromUuidSync(value, { strict: false });
    return doc?.documentName === "Token" ? doc : null;
  }
  return value.document ?? (value.documentName === "Token" ? value : null);
}

export function userTargets() {
  return [...(game.user.targets ?? [])].map(token => token.document).filter(Boolean);
}

/** The token uuids a roll saved in system.targets, when those tokens still exist. */
export function savedTargetUuids(message) {
  return (message.system?.targets ?? []).map(target => tokenDocument(target.token)?.uuid).filter(Boolean);
}

/** Tokens as dnd5e saves them in a message's system.targets. */
export function describeTargets(tokens) {
  const field = globalThis.dnd5e?.dataModels?.chatMessage?.fields?.TargetsField;
  if (field) return field.getDescriptors(tokens);
  return tokens.map(token => token?.document ?? token).filter(token => token?.actor).map(token => {
    const ac = token.actor.statuses?.has("coverTotal") ? null : token.actor.system?.attributes?.ac?.value;
    return { actor: token.actor.uuid, ac: ac ?? null, img: token.texture?.src, name: token.name, token: token.uuid };
  });
}

/** The one token this user targets, or null with none or several. */
export function oneTarget() {
  const targets = userTargets();
  return targets.length === 1 ? targets[0] : null;
}

const POSITION = ["x", "y", "elevation", "width", "height", "depth", "shape", "level"];

/** Foundry v14 animates token.x and y mid-move. _source holds where it stops. */
function savedPosition(token) {
  return token?._source ?? token;
}

/** The centre of a token in canvas pixels, at its saved position. */
export function tokenCenter(token) {
  const size = token.parent.grid.size;
  const { x, y, width, height } = savedPosition(token);
  return { x: x + (width * size) / 2, y: y + (height * size) / 2 };
}

/** Gap in scene units between the nearest squares, gridless edge to edge. Other scenes: Infinity. */
export function gapBetween(a, b) {
  return gapAt(a, savedPosition(a), b);
}

/** gapBetween() with `a` standing at `spot` instead, such as a square on its movement path. */
export function gapAt(a, spot, b) {
  if (!a || !b || !spot || a.parent !== b.parent) return Infinity;
  const grid = a.parent.grid;
  const here = savedPosition(a);
  // Foundry falls back to the animated document for any field left out, so start from the saved one
  const at = { ...here };
  for (const key of POSITION) if (spot[key] !== undefined) at[key] = spot[key];

  if (grid.isGridless) {
    const ca = { x: at.x + (at.width * grid.size) / 2, y: at.y + (at.height * grid.size) / 2 };
    const cb = tokenCenter(b);
    const pixels = Math.hypot(ca.x - cb.x, ca.y - cb.y) - ((at.width + savedPosition(b).width) * grid.size) / 2;
    return Math.max(0, pixels) / grid.size * grid.distance;
  }

  // Passing _source makes Foundry read the saved position, not the animated one
  let best = Infinity;
  for (const p of a.getOccupiedGridSpaceOffsets(at)) {
    for (const q of b.getOccupiedGridSpaceOffsets(b._source ?? {})) {
      const distance = grid.measurePath([grid.getCenterPoint(p), grid.getCenterPoint(q)]).distance;
      if (distance < best) best = distance;
    }
  }
  return best;
}

/** Within this many feet of `b` while `a` stands at `spot`. */
export function withinFeetAt(a, spot, b, feet) {
  const gap = gapAt(a, spot, b);
  if (!Number.isFinite(gap)) return false;
  const inFeet = convertUnits(gap, a.parent?.grid?.units, "ft");
  return inFeet <= feet + 0.5;
}

/** gapBetween() in a dnd5e length unit like "ft" or "m". Null when it can't be measured. */
export function gapIn(a, b, units) {
  const gap = gapBetween(a, b);
  if (!Number.isFinite(gap)) return null;
  return convertUnits(gap, a.parent?.grid?.units, units);
}

/** A length in a scene's units, in feet. Null when it isn't a number. */
export function toFeet(value, from) {
  return Number.isFinite(value) ? convertUnits(value, from, "ft") : null;
}

function convertUnits(value, from, units) {
  const convert = globalThis.dnd5e?.utils?.convertLength;
  if (!convert || !from || !units || from === units) return value;
  try {
    return convert(value, from, units, { strict: false });
  } catch {
    return value;
  }
}

/** Within this many feet. Half a foot of slack covers metric squares (1.5 m is 4.92 ft). */
export function withinFeet(a, b, feet) {
  const gap = gapIn(a, b, "ft");
  return gap !== null && gap <= feet + 0.5;
}

/** The actor's own token, else its first active one. */
export function actorToken(actor) {
  return actor.token ?? actor.getActiveTokens?.(false, true)?.[0] ?? null;
}

/** Saved targets first, else the tokens this user targets now. Client side only. */
export function savedOrUserTargets(message) {
  const saved = savedTargetUuids(message);
  return saved.length ? saved : userTargets().map(token => token.uuid);
}
