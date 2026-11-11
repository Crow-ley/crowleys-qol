import { MODULE_ID, I18N } from "../constants.js";
import { rulesVersion } from "./rolls.js";
import { AURA, COURAGE, auraBonus, aurasAroundToken } from "./advantage.js";

/**
 * AURA MARKER (0.9.1)
 *
 * A token icon on every creature standing in a paladin's Aura of Protection,
 * so players can see who is covered. The marker is an Active Effect with no
 * changes: it only shows where the aura reaches. The save bonus itself is
 * still worked out when the save is rolled (auraReasons in advantage.js), so
 * the marker can never add the bonus twice or apply a stale one.
 *
 * Only the active GM's browser places and removes markers, since players
 * can't edit actors they don't own. With no GM logged in nothing changes on
 * the tokens, and the roll bonus still works.
 *
 * Whenever something that could move an aura changes (a token moves, is
 * added or removed, a paladin's Charisma, level, aura item or Incapacitated
 * status changes, or a setting changes), the scene is worked out again a
 * moment later. Each actor on it gets one marker naming the best paladin, or
 * loses its marker.
 */

/** Token fields that move a token or change who its allies are. */
const TOKEN_KEYS = ["x", "y", "elevation", "width", "height", "disposition", "actorLink", "actorId"];

/** Settings that change whether, or which, markers show. */
const SETTING_KEYS = new Set([
  `${MODULE_ID}.auraMarker`, `${MODULE_ID}.auraOfProtection`, `${MODULE_ID}.auraOfCourage`, "dnd5e.rulesVersion"
]);

/** Item identifiers that make an actor's changes matter to auras. */
const AURA_ITEMS = new Set([AURA, COURAGE, "paladin"]);

/** Is this browser the one that places markers? */
function isMarkerGM() {
  return !!game.users.activeGM?.isSelf;
}

/** Should markers show at all? Both the marker and the aura bonus must be on. */
function markersOn() {
  return !!game.settings.get(MODULE_ID, "auraMarker") && !!game.settings.get(MODULE_ID, "auraOfProtection");
}

/** Does this actor have an Aura of Protection? */
function isPaladin(actor) {
  return !!actor?.items?.some(item => item.system?.identifier === AURA);
}

/** Our marker effects on an actor. */
function markerEffects(actor) {
  return (actor?.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, "auraMarker"));
}

/** "+3" */
function signed(value) {
  return value >= 0 ? `+${value}` : String(value);
}

/* -------------------------------------------- */
/*  Working out who is in an aura               */
/* -------------------------------------------- */

/**
 * The best Aura of Protection this token stands in, and the first Aura of
 * Courage when that rule is on, or null when it is in no aura.
 * @returns {{ bonus: number, paladin: string, feature: string, img: string, origin: string,
 *   courage: { paladin: string, feature: string }|null }|null}
 */
export function auraFor(token) {
  let best = null;
  for (const { paladin, token: source, feature } of aurasAroundToken(token, AURA)) {
    const bonus = auraBonus(paladin);
    if (!best || bonus > best.bonus) {
      best = { bonus, paladin: source.name, feature: feature.name, img: feature.img, origin: feature.uuid };
    }
  }
  if (!best) return null;
  best.courage = null;
  if (rulesVersion() === "modern" && game.settings.get(MODULE_ID, "auraOfCourage")) {
    const [courage] = aurasAroundToken(token, COURAGE);
    if (courage) best.courage = { paladin: courage.token.name, feature: courage.feature.name };
  }
  return best;
}

/**
 * The marker each actor on this scene should have. A linked actor with
 * several tokens on the scene is marked when any of them is in an aura, with
 * the best one. Actors with no entry should have no marker.
 * @returns {Map<Actor, object>}
 */
export function wantedMarkers(scene) {
  const wanted = new Map();
  if (!markersOn() || !scene) return wanted;
  // Most scenes have no paladin at all, so check that first.
  if (!scene.tokens.some(token => isPaladin(token.actor))) return wanted;
  for (const token of scene.tokens) {
    const actor = token.actor;
    if (!actor) continue;
    const aura = auraFor(token);
    if (!aura) continue;
    const before = wanted.get(actor);
    if (!before || aura.bonus > before.bonus) wanted.set(actor, aura);
  }
  return wanted;
}

/**
 * The marker's data. The key in the flags sums up what it shows, so an
 * unchanged marker is left alone instead of being written again.
 */
export function markerData(aura) {
  const escape = text => foundry.utils.escapeHTML(String(text ?? ""));
  const bonus = signed(aura.bonus);
  let description = game.i18n.format(`${I18N}.AuraMarker.Description`, {
    feature: escape(aura.feature), paladin: escape(aura.paladin), bonus
  });
  if (aura.courage) {
    description += game.i18n.format(`${I18N}.AuraMarker.Courage`, {
      feature: escape(aura.courage.feature), paladin: escape(aura.courage.paladin)
    });
  }
  const key = [aura.paladin, aura.feature, aura.bonus, aura.img, aura.courage?.paladin ?? "", aura.courage?.feature ?? ""].join("|");
  return {
    name: game.i18n.format(`${I18N}.AuraMarker.Name`, { feature: aura.feature, paladin: aura.paladin, bonus }),
    img: aura.img || "icons/magic/defensive/barrier-shield-dome-deflect-teal.webp",
    origin: aura.origin ?? null,
    description,
    // Foundry draws an effect on the token when showIcon is ALWAYS, or when
    // it is CONDITIONAL (the default) and the effect has a duration. The
    // marker has none, so it must be ALWAYS.
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    flags: { [MODULE_ID]: { auraMarker: true, auraKey: key } }
  };
}

/** Give this actor the marker for `aura`, or take its marker away when `aura` is null. */
async function syncMarker(actor, aura) {
  const existing = markerEffects(actor);
  if (!aura) {
    if (existing.length) await actor.deleteEmbeddedDocuments("ActiveEffect", existing.map(effect => effect.id));
    return;
  }
  const data = markerData(aura);
  const [keep, ...extra] = existing;
  if (extra.length) await actor.deleteEmbeddedDocuments("ActiveEffect", extra.map(effect => effect.id));
  if (!keep) {
    await actor.createEmbeddedDocuments("ActiveEffect", [data]);
  } else if (keep.getFlag(MODULE_ID, "auraKey") !== data.flags[MODULE_ID].auraKey) {
    await keep.update(data);
  }
}

/**
 * Bring a scene's markers up to date. `extra` holds linked actors that just
 * lost a token here (deleted), so their marker can come off too.
 */
async function refreshScene(scene, extra = []) {
  if (!isMarkerGM() || !scene) return;
  const wanted = wantedMarkers(scene);
  const actors = new Set(scene.tokens.map(token => token.actor).filter(Boolean));
  for (const actor of extra) if (actor) actors.add(actor);
  for (const actor of actors) {
    // A linked actor that just left this scene may still stand in an aura
    // on another one, so its other scenes decide its marker.
    const gone = !actor.isToken && !scene.tokens.some(token => token.actor === actor);
    if (gone && game.scenes.some(other => other !== scene && other.tokens.some(token => token.actorLink && token.actorId === actor.id))) {
      scheduleActor(actor);
      continue;
    }
    try {
      await syncMarker(actor, wanted.get(actor) ?? null);
    } catch (err) {
      console.error(`${MODULE_ID} | aura marker on ${actor.name} failed`, err);
    }
  }
}

/* -------------------------------------------- */
/*  Scheduling                                  */
/* -------------------------------------------- */

/** One debounced refresh per scene, plus the actors waiting to be cleared. */
const pending = new Map();

/** The refresh that is running for each scene, so two never overlap. */
const running = new Map();

/**
 * Refresh a scene a moment from now. A token dragged across the map sends
 * several updates; the debounce turns them into one refresh. Refreshes of
 * one scene run one after another, so two can't both create a marker.
 */
function schedule(scene, extra = null) {
  if (!scene || !isMarkerGM()) return;
  let entry = pending.get(scene.id);
  if (!entry) {
    entry = { actors: new Set() };
    entry.run = foundry.utils.debounce(() => {
      const actors = [...entry.actors];
      entry.actors.clear();
      const before = running.get(scene.id) ?? Promise.resolve();
      const next = before.then(() => refreshScene(game.scenes.get(scene.id) ?? scene, actors))
        .catch(err => console.error(`${MODULE_ID} | aura markers failed`, err));
      running.set(scene.id, next);
    }, 150);
    pending.set(scene.id, entry);
  }
  if (extra) entry.actors.add(extra);
  entry.run();
}

/** Refresh every scene this actor has a token on. */
function scheduleActor(actor) {
  if (!actor) return;
  if (actor.isToken) return schedule(actor.token?.parent);
  for (const scene of game.scenes) {
    if (scene.tokens.some(token => token.actorLink && token.actorId === actor.id)) schedule(scene);
  }
}

/** Refresh every scene. */
function scheduleAll() {
  for (const scene of game.scenes) schedule(scene);
}

/**
 * Take markers off world actors that have no token on any scene, left over
 * from a token deleted while no GM was logged in.
 */
async function clearOrphans() {
  for (const actor of game.actors) {
    const markers = markerEffects(actor);
    if (!markers.length) continue;
    const placed = game.scenes.some(scene => scene.tokens.some(token => token.actorLink && token.actorId === actor.id));
    if (!placed) await actor.deleteEmbeddedDocuments("ActiveEffect", markers.map(effect => effect.id));
  }
}

/* -------------------------------------------- */
/*  Hooks                                       */
/* -------------------------------------------- */

/** An effect change that could switch a paladin's aura on or off (Incapacitated, dead). */
function onEffectChange(effect) {
  if (effect.getFlag?.(MODULE_ID, "auraMarker")) return;
  const actor = effect.parent;
  if (actor?.documentName === "Actor" && isPaladin(actor)) scheduleActor(actor);
}

/** An item change that could add, remove or resize an aura. */
function onItemChange(item) {
  const actor = item.parent;
  if (actor?.documentName === "Actor" && AURA_ITEMS.has(item.system?.identifier)) scheduleActor(actor);
}

/** A setting changed. */
function onSettingChange(setting) {
  if (!SETTING_KEYS.has(setting.key) || !isMarkerGM()) return;
  scheduleAll();
  // Turned off: also clear actors that have no token anywhere.
  if (!markersOn()) clearOrphans().catch(err => console.error(`${MODULE_ID} | clearing aura markers failed`, err));
}

/** Start the aura marker. Called from main.js during "init". */
export function initAuraMarker() {
  Hooks.once("ready", () => {
    if (!isMarkerGM()) return;
    scheduleAll();
    clearOrphans().catch(err => console.error(`${MODULE_ID} | clearing old aura markers failed`, err));
  });
  // The GM opening a scene, or a new active GM taking over.
  Hooks.on("canvasReady", canvas => schedule(canvas.scene));

  Hooks.on("createToken", token => schedule(token.parent));
  Hooks.on("deleteToken", token => schedule(token.parent, token.actorLink ? token.actor : null));
  Hooks.on("updateToken", (token, changes) => {
    if (TOKEN_KEYS.some(key => key in changes)) return schedule(token.parent);
    // An unlinked paladin's own changes (Charisma, Incapacitated) arrive as token delta updates.
    if ("delta" in changes && isPaladin(token.actor)) schedule(token.parent);
  });
  Hooks.on("updateActor", actor => {
    if (isPaladin(actor)) scheduleActor(actor);
  });

  for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, onItemChange);
  for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(hook, onEffectChange);
  // A world setting changed for the first time creates its Setting document.
  for (const hook of ["createSetting", "updateSetting"]) Hooks.on(hook, onSettingChange);
}
