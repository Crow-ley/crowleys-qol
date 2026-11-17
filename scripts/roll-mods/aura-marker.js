import { MODULE_ID, I18N } from "../constants.js";
import { setting, escape, guard, onPageClick } from "../util.js";
import { rulesVersion } from "./rolls.js";
import { featureItem } from "./items.js";
import { AURA, COURAGE, auraBonus, aurasAroundToken } from "./advantage.js";

// Aura markers (How and Why 7p): a token effect on every creature standing in a paladin's aura.
//   protection  No changes. The save bonus is still worked out when the save is rolled.
//   courage     Adds Frightened to the creature's condition immunities (2024 rules).
// Only the active GM's browser places and removes markers.

/** Token fields that move a token or change who its allies are. */
const TOKEN_KEYS = ["x", "y", "elevation", "width", "height", "disposition", "actorLink", "actorId"];

/** Settings that change whether, or which, markers show. */
const SETTING_KEYS = new Set([
  `${MODULE_ID}.auraMarker`, `${MODULE_ID}.auraOfProtection`, `${MODULE_ID}.auraOfCourage`, "dnd5e.rulesVersion"
]);

/** Item identifiers that make an actor's changes matter to auras. */
const AURA_ITEMS = new Set([AURA, COURAGE, "paladin"]);

/** The marker kinds, in the order they are placed. */
const KINDS = ["protection", "courage"];

/** Fallback images when an aura item has none. */
const IMAGES = {
  protection: "icons/magic/defensive/barrier-shield-dome-deflect-teal.webp",
  courage: "icons/magic/light/explosion-beam-impact-silhouette.webp"
};

const APPLY_ANYWAY = "crowleys-qol-apply-anyway";

/** Is this browser the one that places markers? */
function isMarkerGM() {
  return !!game.users.activeGM?.isSelf;
}

function markersOn() {
  return !!setting("auraMarker");
}

/** Aura of Courage is in play with the 2024 rules and its setting on. */
function courageOn() {
  return rulesVersion() === "modern" && !!setting("auraOfCourage");
}

function hasAura(actor) {
  return !!(featureItem(actor, AURA) ?? featureItem(actor, COURAGE));
}

/** Our marker effects on an actor. */
function markerEffects(actor) {
  return (actor?.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, "auraMarker"));
}

/** Which aura a marker is for. 0.9.1 markers had no kind and were all Protection. */
export function markerKind(effect) {
  return effect.getFlag?.(MODULE_ID, "auraKind") ?? "protection";
}

/** "+3" */
function signed(value) {
  return value >= 0 ? `+${value}` : String(value);
}

/* -------------------------------------------- */
/*  Working out who is in an aura               */
/* -------------------------------------------- */

/** The auras this token stands in: the best Protection and the first Courage, each null when it doesn't apply. */
export function auraFor(token) {
  let protection = null;
  if (setting("auraOfProtection")) {
    for (const { paladin, token: source, feature } of aurasAroundToken(token, AURA)) {
      const bonus = auraBonus(paladin);
      if (!protection || bonus > protection.bonus) {
        protection = { bonus, paladin: source.name, feature: feature.name, img: feature.img, origin: feature.uuid };
      }
    }
  }
  let courage = null;
  if (courageOn()) {
    const [source] = aurasAroundToken(token, COURAGE);
    if (source) courage = { paladin: source.token.name, feature: source.feature.name, img: source.feature.img, origin: source.feature.uuid };
  }
  return { protection, courage };
}

/**
 * The markers each actor on this scene should have, as a Map of actor to { protection, courage }.
 * A linked actor with several tokens gets the best among them. No entry means no markers.
 */
export function wantedMarkers(scene) {
  const wanted = new Map();
  if (!markersOn() || !scene) return wanted;
  // Most scenes have no paladin at all, so check that first
  if (!scene.tokens.some(token => hasAura(token.actor))) return wanted;
  for (const token of scene.tokens) {
    const actor = token.actor;
    if (!actor) continue;
    const { protection, courage } = auraFor(token);
    if (!protection && !courage) continue;
    const entry = wanted.get(actor) ?? { protection: null, courage: null };
    if (protection && (!entry.protection || protection.bonus > entry.protection.bonus)) entry.protection = protection;
    entry.courage ??= courage;
    wanted.set(actor, entry);
  }
  return wanted;
}

/** A marker's data. The auraKey flag sums up what it shows, so an unchanged marker isn't written again. */
export function markerData(kind, aura) {
  const Kind = kind === "courage" ? "Courage" : "Protection";
  const bonus = kind === "protection" ? signed(aura.bonus) : "";
  const key = [kind, aura.paladin, aura.feature, bonus, aura.img].join("|");
  const data = {
    name: game.i18n.format(`${I18N}.AuraMarker.${Kind}Name`, { feature: aura.feature, paladin: aura.paladin, bonus }),
    img: aura.img || IMAGES[kind],
    origin: aura.origin ?? null,
    description: game.i18n.format(`${I18N}.AuraMarker.${Kind}Description`, {
      feature: escape(aura.feature), paladin: escape(aura.paladin), bonus
    }),
    // Foundry draws an effect with no duration on the token only when showIcon is ALWAYS
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    system: { changes: [] },
    flags: { [MODULE_ID]: { auraMarker: true, auraKind: kind, auraKey: key } }
  };
  // A Set field's "add" is a union in Foundry v14, so the other immunities stay
  if (kind === "courage") data.system.changes.push({ key: "system.traits.ci.value", type: "add", value: "frightened" });
  return data;
}

/** Give this actor the markers in `wanted` and take away the rest. */
async function syncMarker(actor, wanted) {
  const existing = markerEffects(actor);
  const remove = [];
  const create = [];
  for (const kind of KINDS) {
    const [keep, ...extra] = existing.filter(effect => markerKind(effect) === kind);
    remove.push(...extra.map(effect => effect.id));
    const aura = wanted?.[kind] ?? null;
    if (!aura) {
      if (keep) remove.push(keep.id);
      continue;
    }
    const data = markerData(kind, aura);
    if (!keep) create.push(data);
    else if (keep.getFlag(MODULE_ID, "auraKey") !== data.flags[MODULE_ID].auraKey) await keep.update(data);
  }
  if (remove.length) await actor.deleteEmbeddedDocuments("ActiveEffect", remove);
  if (create.length) await actor.createEmbeddedDocuments("ActiveEffect", create);
}

/** Bring a scene's markers up to date. `extra` holds linked actors that just lost a token here. */
async function refreshScene(scene, extra = []) {
  if (!isMarkerGM() || !scene) return;
  const wanted = wantedMarkers(scene);
  const actors = new Set(scene.tokens.map(token => token.actor).filter(Boolean));
  for (const actor of extra) if (actor) actors.add(actor);
  for (const actor of actors) {
    // A linked actor that left this scene may still stand in an aura on another one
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

/** The refresh running for each scene, so two never overlap and both create a marker. */
const running = new Map();

/** Refresh a scene a moment from now. A dragged token sends several updates, which become one refresh. */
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

function scheduleAll() {
  for (const scene of game.scenes) schedule(scene);
}

/** Take markers off world actors with no token on any scene, left by a token deleted with no GM logged in. */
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

/** An effect change that could switch a paladin's aura on or off (Incapacitated, dead). Our own markers are skipped. */
function onEffectChange(effect) {
  if (!isMarkerGM() || effect.getFlag?.(MODULE_ID, "auraMarker")) return;
  const actor = effect.parent;
  if (actor?.documentName === "Actor" && hasAura(actor)) scheduleActor(actor);
}

/** An item change that could add, remove or resize an aura. */
function onItemChange(item) {
  const actor = item.parent;
  if (actor?.documentName === "Actor" && AURA_ITEMS.has(item.system?.identifier)) scheduleActor(actor);
}

/**
 * preCreateActiveEffect: dnd5e applies effects without looking at condition immunities, so a new
 * Frightened effect on a creature carrying our Courage marker is refused here, on the browser of
 * whoever applies it. An effect that is only Frightened isn't created. One that does more loses the
 * status. Returning false stops the creation.
 */
function onPreCreateEffect(effect, data, options, userId) {
  if (userId !== game.user.id) return;
  // "Apply anyway" creates the effect with this option
  if (options?.[MODULE_ID]?.allowFrightened) return;
  if (effect.getFlag?.(MODULE_ID, "auraMarker")) return;
  const actor = effect.parent;
  if (actor?.documentName !== "Actor" || !effect.statuses?.has("frightened")) return;
  const marker = markerEffects(actor).find(other => markerKind(other) === "courage" && !other.disabled);
  if (!marker) return;

  const rest = [...effect.statuses].filter(status => status !== "frightened");
  const changes = effect.system?.changes ?? effect.changes ?? [];
  const refuse = !rest.length && !changes.length;
  // The effect as it was asked for, for "Apply anyway"
  const original = effect.toObject();
  delete original._id;
  announceImmune(actor, original, marker, refuse).catch(err => console.error(`${MODULE_ID} | immunity note failed`, err));
  if (refuse) return false;
  effect.updateSource({ statuses: rest });
}

/** A chat line saying the creature shrugged Frightened off, with an "Apply anyway" button and what it needs in flags. */
async function announceImmune(actor, original, marker, refused) {
  const values = { actor: escape(actor.name), effect: escape(original.name), marker: escape(marker.name) };
  const text = game.i18n.format(`${I18N}.AuraMarker.${refused ? "Refused" : "Stripped"}`, values);
  const label = game.i18n.localize(`${I18N}.AuraMarker.ApplyAnyway`);
  const hint = escape(game.i18n.localize(`${I18N}.AuraMarker.ApplyAnywayHint`));
  const button = `<button type="button" class="${APPLY_ANYWAY}" data-tooltip="${hint}"><i class="fa-solid fa-person-rays"></i> ${label}</button>`;
  ui.notifications?.info(game.i18n.format(`${I18N}.AuraMarker.RefusedNote`, { actor: actor.name, effect: original.name }));
  await ChatMessage.implementation.create({
    content: text + button,
    speaker: ChatMessage.implementation.getSpeaker({ actor }),
    flags: { [MODULE_ID]: { frightenedRefused: { actor: actor.uuid, mode: refused ? "refused" : "stripped", text, data: original } } }
  });
}

/**
 * The change an effect applied anyway carries: it takes Frightened back out of the immunities while
 * it lasts. Priority 100 makes it run after the marker's "add".
 */
const OVERRIDE = { key: "system.traits.ci.value", type: "subtract", value: "frightened", priority: 100 };

/** Does this effect look like the one the chat line is about? Same name and origin. */
function sameEffect(effect, data) {
  return effect.name === data.name && (effect.origin ?? null) === (data.origin ?? null);
}

/**
 * "Apply anyway" was clicked by the GM or one of the creature's owners. A refused effect is created
 * as it was asked for. A stripped one gets Frightened back. Nothing happens twice.
 */
async function onApplyAnyway(button) {
  const message = game.messages.get(button.closest("[data-message-id]")?.dataset.messageId);
  const info = message?.getFlag(MODULE_ID, "frightenedRefused");
  if (!info || info.applied) return;
  const actor = await fromUuid(info.actor);
  const name = info.data?.name ?? "";
  // The line's author must own the creature too, or anyone could post one with an effect of their choosing
  if (!actor?.isOwner || !message.author || !actor.testUserPermission(message.author, "OWNER")) {
    ui.notifications.warn(game.i18n.format(`${I18N}.AuraMarker.ApplyAnywayNoPermission`, { actor: actor?.name ?? "" }));
    return;
  }
  button.disabled = true;
  try {
    if (info.mode === "refused") {
      const already = actor.effects.find(effect => sameEffect(effect, info.data) && effect.statuses.has("frightened"));
      if (!already) {
        const data = foundry.utils.deepClone(info.data);
        data.system ??= {};
        data.system.changes = [...(data.system.changes ?? []), { ...OVERRIDE }];
        foundry.utils.setProperty(data, `flags.${MODULE_ID}.frightenedAnyway`, true);
        await actor.createEmbeddedDocuments("ActiveEffect", [data], { [MODULE_ID]: { allowFrightened: true } });
      }
    } else {
      const effect = actor.effects.find(other => sameEffect(other, info.data));
      if (!effect) {
        ui.notifications.warn(game.i18n.format(`${I18N}.AuraMarker.ApplyAnywayGone`, { actor: actor.name, effect: name }));
        button.disabled = false;
        return;
      }
      if (!effect.statuses.has("frightened")) {
        const changes = effect.toObject().system?.changes ?? [];
        await effect.update({
          statuses: [...effect.statuses, "frightened"],
          "system.changes": [...changes, { ...OVERRIDE }],
          [`flags.${MODULE_ID}.frightenedAnyway`]: true
        });
      }
    }
    ui.notifications.info(game.i18n.format(`${I18N}.AuraMarker.ApplyAnywayDone`, { actor: actor.name, effect: name }));
    if (message.canUserModify(game.user, "update")) {
      const by = game.i18n.format(`${I18N}.AuraMarker.AppliedAnyway`, { user: escape(game.user.name) });
      await message.update({ content: info.text + by, [`flags.${MODULE_ID}.frightenedRefused.applied`]: true });
    }
  } catch (err) {
    console.error(`${MODULE_ID} | apply anyway failed`, err);
    ui.notifications.error(game.i18n.format(`${I18N}.RollMods.Error`, { name: game.i18n.localize(`${I18N}.AuraMarker.ApplyAnyway`) }));
    button.disabled = false;
  }
}

/** Only the GM and the creature's owners see "Apply anyway". Runs on every render of the chat line. */
function onRenderRefusal(message, html) {
  const info = message.getFlag?.(MODULE_ID, "frightenedRefused");
  if (!info) return;
  const button = html?.querySelector?.(`.${APPLY_ANYWAY}`);
  if (!button) return;
  const actor = fromUuidSync(info.actor, { strict: false });
  if (info.applied || !actor?.isOwner) button.remove();
}

function onSettingChange(changed) {
  if (!SETTING_KEYS.has(changed.key) || !isMarkerGM()) return;
  scheduleAll();
  // Turned off: also clear actors that have no token anywhere
  if (!markersOn()) clearOrphans().catch(err => console.error(`${MODULE_ID} | clearing aura markers failed`, err));
}

/** Called from main.js during "init". */
export function initAuraMarker() {
  Hooks.once("ready", () => {
    if (!isMarkerGM()) return;
    scheduleAll();
    clearOrphans().catch(err => console.error(`${MODULE_ID} | clearing old aura markers failed`, err));
  });
  // The GM opening a scene, or a new active GM taking over
  Hooks.on("canvasReady", canvas => schedule(canvas.scene));

  Hooks.on("createToken", token => schedule(token.parent));
  Hooks.on("deleteToken", token => schedule(token.parent, token.actorLink ? token.actor : null));
  Hooks.on("updateToken", (token, changes) => {
    if (!isMarkerGM()) return;
    if (TOKEN_KEYS.some(key => key in changes)) return schedule(token.parent);
    // An unlinked paladin's own changes (Charisma, Incapacitated) arrive as token delta updates
    if ("delta" in changes && hasAura(token.actor)) schedule(token.parent);
  });
  Hooks.on("updateActor", actor => {
    if (isMarkerGM() && hasAura(actor)) scheduleActor(actor);
  });

  for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, onItemChange);
  for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(hook, onEffectChange);
  Hooks.on("preCreateActiveEffect", guard("Frightened immunity check", onPreCreateEffect));
  Hooks.on("dnd5e.renderChatMessage", guard("refusal line render", onRenderRefusal));
  onPageClick(`.${APPLY_ANYWAY}`, onApplyAnyway);
  // A world setting changed for the first time creates its Setting document
  for (const hook of ["createSetting", "updateSetting"]) Hooks.on(hook, onSettingChange);
}
