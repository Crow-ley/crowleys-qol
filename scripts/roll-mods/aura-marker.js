import { MODULE_ID, I18N } from "../constants.js";
import { rulesVersion } from "./rolls.js";
import { AURA, COURAGE, auraBonus, aurasAroundToken } from "./advantage.js";

/**
 * AURA MARKERS (0.9.1, Aura of Courage 0.9.2)
 *
 * Token icons on every creature standing in a paladin's aura, so players can
 * see what covers them. Each aura that applies gets its own Active Effect:
 *
 *   protection  "In Aura of Protection (Aldric) +3". No changes: it only
 *               shows where the aura reaches. The save bonus is still worked
 *               out when the save is rolled (auraReasons in advantage.js), so
 *               the marker can never add the bonus twice or apply a stale one.
 *   courage     "In Aura of Courage (Aldric)" (2024 rules). It adds Frightened
 *               to the creature's condition immunities
 *               (system.traits.ci.value), which is what the feature says.
 *               dnd5e then drops the Frightened status while it is on, and
 *               the sheet lists the immunity.
 *
 * Only the active GM's browser places and removes markers, since players
 * can't edit actors they don't own. With no GM logged in nothing changes on
 * the tokens; the roll-time checks still work.
 *
 * Whenever something that could move an aura changes (a token moves, is
 * added or removed, a paladin's Charisma, level, aura item or Incapacitated
 * status changes, or a setting changes), the scene is worked out again a
 * moment later.
 */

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

/** Is this browser the one that places markers? */
function isMarkerGM() {
  return !!game.users.activeGM?.isSelf;
}

/** Should markers show at all? */
function markersOn() {
  return !!game.settings.get(MODULE_ID, "auraMarker");
}

/** Is the Aura of Courage rule in play (2024 rules, setting on)? */
function courageOn() {
  return rulesVersion() === "modern" && !!game.settings.get(MODULE_ID, "auraOfCourage");
}

/** Does this actor have one of the auras? */
function hasAura(actor) {
  return !!actor?.items?.some(item => item.system?.identifier === AURA || item.system?.identifier === COURAGE);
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

/**
 * The auras this token stands in: the best Aura of Protection and the first
 * Aura of Courage, each null when it doesn't apply or its setting is off.
 * @returns {{ protection: object|null, courage: object|null }}
 */
export function auraFor(token) {
  let protection = null;
  if (game.settings.get(MODULE_ID, "auraOfProtection")) {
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
 * The markers each actor on this scene should have. A linked actor with
 * several tokens on the scene counts as inside an aura when any of them is,
 * and gets the best Protection bonus among them. Actors with no entry should
 * have no markers.
 * @returns {Map<Actor, { protection: object|null, courage: object|null }>}
 */
export function wantedMarkers(scene) {
  const wanted = new Map();
  if (!markersOn() || !scene) return wanted;
  // Most scenes have no paladin at all, so check that first.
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

/**
 * A marker's data. The key in the flags sums up what it shows, so an
 * unchanged marker is left alone instead of being written again.
 * @param {"protection"|"courage"} kind
 */
export function markerData(kind, aura) {
  const escape = text => foundry.utils.escapeHTML(String(text ?? ""));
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
    // Foundry draws an effect on the token when showIcon is ALWAYS, or when
    // it is CONDITIONAL (the default) and the effect has a duration. The
    // marker has none, so it must be ALWAYS.
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    system: { changes: [] },
    flags: { [MODULE_ID]: { auraMarker: true, auraKind: kind, auraKey: key } }
  };
  // Aura of Courage: Immunity to the Frightened condition. A Set field's
  // "add" change in Foundry v14 is a union, so this adds one entry to the
  // creature's condition immunities without touching the others.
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
  if (actor?.documentName === "Actor" && hasAura(actor)) scheduleActor(actor);
}

/** An item change that could add, remove or resize an aura. */
function onItemChange(item) {
  const actor = item.parent;
  if (actor?.documentName === "Actor" && AURA_ITEMS.has(item.system?.identifier)) scheduleActor(actor);
}

/**
 * preCreateActiveEffect (0.9.4): Aura of Courage gives Immunity to the
 * Frightened condition, but dnd5e applies effects from a spell card (or a
 * token's status menu) without looking at condition immunities. So a new
 * effect that would make a creature carrying our Courage marker Frightened
 * is refused here. An effect that is only Frightened (like the Fear spell's)
 * is not created at all; one that does more keeps the rest and loses the
 * Frightened status. A chat line says so. This runs on the browser of
 * whoever applies the effect, before anything is saved, so no GM is needed.
 * Frightened already on a creature when it walks into the aura is left
 * alone: the feature says it "has no effect" there, which the immunity on
 * the marker does.
 * @returns {false|void}  false stops the effect being created.
 */
function onPreCreateEffect(effect, data, options, userId) {
  if (userId !== game.user.id) return;
  // "Apply anyway" from the chat line (0.9.5) creates the effect with this option.
  if (options?.[MODULE_ID]?.allowFrightened) return;
  if (effect.getFlag?.(MODULE_ID, "auraMarker")) return;
  const actor = effect.parent;
  if (actor?.documentName !== "Actor" || !effect.statuses?.has("frightened")) return;
  const marker = markerEffects(actor).find(other => markerKind(other) === "courage" && !other.disabled);
  if (!marker) return;

  const rest = [...effect.statuses].filter(status => status !== "frightened");
  const changes = effect.system?.changes ?? effect.changes ?? [];
  const refuse = !rest.length && !changes.length;
  // The effect as it was asked for, Frightened included, for "Apply anyway".
  const original = effect.toObject();
  delete original._id;
  announceImmune(actor, original, marker, refuse).catch(err => console.error(`${MODULE_ID} | immunity note failed`, err));
  if (refuse) return false;
  effect.updateSource({ statuses: rest });
}

/** CSS class of the "Apply anyway" button (0.9.5). */
const APPLY_ANYWAY = "crowleys-qol-apply-anyway";

/**
 * Tell the table the creature shrugged the Frightened condition off. The
 * chat line carries an "Apply anyway" button (0.9.5) for when something gets
 * past the immunity or the refusal was a mistake. Its flags keep what is
 * needed to undo the refusal: the target, whether the effect was refused or
 * stripped, and the effect's data as it was asked for.
 */
async function announceImmune(actor, original, marker, refused) {
  const escape = text => foundry.utils.escapeHTML(String(text ?? ""));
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
 * The change an effect applied anyway carries: it takes Frightened back out
 * of the condition immunities while the effect lasts, or the Courage
 * marker's immunity would still make dnd5e ignore it. Foundry sorts changes
 * by priority before applying them, lowest first, and a Set field's
 * "subtract" is a difference, so this runs after the marker's "add" (default
 * priority) and wins.
 */
const OVERRIDE = { key: "system.traits.ci.value", type: "subtract", value: "frightened", priority: 100 };

/** Does this effect look like the one the chat line is about? Same name and origin. */
function sameEffect(effect, data) {
  return effect.name === data.name && (effect.origin ?? null) === (data.origin ?? null);
}

/**
 * "Apply anyway" was clicked (0.9.5). Only the GM or the creature's owners
 * may, since it changes that creature. A refused effect is created as it was
 * asked for, past the immunity check; a stripped one gets Frightened back.
 * Nothing happens twice: a refused effect already on the creature isn't
 * created again, and a stripped one that already has Frightened is left.
 * The chat line then says who applied it, when this user may edit it.
 */
async function onApplyAnyway(button) {
  const message = game.messages.get(button.closest("[data-message-id]")?.dataset.messageId);
  const info = message?.getFlag(MODULE_ID, "frightenedRefused");
  if (!info || info.applied) return;
  const actor = await fromUuid(info.actor);
  const name = info.data?.name ?? "";
  if (!actor?.isOwner) {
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
      const by = game.i18n.format(`${I18N}.AuraMarker.AppliedAnyway`, { user: foundry.utils.escapeHTML(game.user.name) });
      await message.update({ content: info.text + by, [`flags.${MODULE_ID}.frightenedRefused.applied`]: true });
    }
  } catch (err) {
    console.error(`${MODULE_ID} | apply anyway failed`, err);
    ui.notifications.error(game.i18n.format(`${I18N}.RollMods.Error`, { name: game.i18n.localize(`${I18N}.AuraMarker.ApplyAnyway`) }));
    button.disabled = false;
  }
}

/**
 * Only the GM and the creature's owners see "Apply anyway". Run on every
 * render of the chat line, since a message is drawn again when it changes.
 */
function onRenderRefusal(message, html) {
  const info = message.getFlag?.(MODULE_ID, "frightenedRefused");
  if (!info) return;
  const element = html instanceof HTMLElement ? html : html?.[0];
  const button = element?.querySelector(`.${APPLY_ANYWAY}`);
  if (!button) return;
  let actor = null;
  try {
    actor = fromUuidSync(info.actor, { strict: false });
  } catch {
    actor = null;
  }
  if (info.applied || !actor?.isOwner) button.remove();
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
    if ("delta" in changes && hasAura(token.actor)) schedule(token.parent);
  });
  Hooks.on("updateActor", actor => {
    if (hasAura(actor)) scheduleActor(actor);
  });

  for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, onItemChange);
  for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(hook, onEffectChange);
  // Aura of Courage's immunity: refuse new Frightened effects (0.9.4).
  Hooks.on("preCreateActiveEffect", (effect, data, options, userId) => {
    try {
      return onPreCreateEffect(effect, data, options, userId);
    } catch (err) {
      console.error(`${MODULE_ID} | Frightened immunity check failed`, err);
    }
  });
  // "Apply anyway" on the refusal line (0.9.5): hidden from users who can't
  // change the creature, and one capture listener on the page for the click,
  // like the module's other chat buttons.
  for (const hook of ["renderChatMessageHTML", "dnd5e.renderChatMessage"]) {
    Hooks.on(hook, (message, html) => {
      try {
        onRenderRefusal(message, html);
      } catch (err) {
        console.error(`${MODULE_ID} | refusal line render failed`, err);
      }
    });
  }
  window.addEventListener("click", event => {
    const button = event.target instanceof Element && event.target.closest(`.${APPLY_ANYWAY}`);
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    onApplyAnyway(button);
  }, true);
  // A world setting changed for the first time creates its Setting document.
  for (const hook of ["createSetting", "updateSetting"]) Hooks.on(hook, onSettingChange);
}
