import { MODULE_ID, I18N } from "../constants.js";
import { setting, escape, guard, onPageClick, immunityChange } from "../util.js";
import { rulesVersion } from "./rolls.js";
import { featureItem } from "./items.js";
import { AURA, COURAGE, DEVOTION, auraBonus, aurasAroundToken, auraReach, auraActive } from "./advantage.js";
import { untilYourNextTurn } from "./modifiers/weapon-masteries.js";
import { currentTurnKey, ownTurn } from "./damage-bonus.js";
import { turnStates, movedForward, turnMembers } from "./initiative-groups.js";
import { registerMoveWatcher, firstEntry } from "./movement.js";
import { withinFeetAt } from "./distance.js";
import { registerFeatureOption } from "./feature-options.js";

// Aura markers (How and Why 7p): token effects for creatures in a paladin's aura, placed by the active GM.

/** Level 7 paladin auras (1.1.3, How and Why 7zzf). */
const WARDING = "aura-of-warding";
const SHIELDING = "aura-of-elemental-shielding";
const ALACRITY = "aura-of-alacrity";

/** Aura of Elemental Shielding's choices, kept in an item flag. */
const SHIELD_TYPES = ["acid", "cold", "fire", "lightning", "thunder"];
const SHIELD_FLAG = "elementalShielding";

/** Token fields that move a token or change who its allies are. */
const TOKEN_KEYS = ["x", "y", "elevation", "width", "height", "disposition", "actorLink", "actorId"];

/** Settings that change whether, or which, markers show. */
const SETTING_KEYS = new Set([
  `${MODULE_ID}.auraMarker`, `${MODULE_ID}.auraOfProtection`, `${MODULE_ID}.auraOfCourage`, `${MODULE_ID}.auraOfDevotion`,
  `${MODULE_ID}.auraOfWarding`, `${MODULE_ID}.auraOfElementalShielding`, `${MODULE_ID}.auraOfAlacrity`, "dnd5e.rulesVersion"
]);

/** Every aura feature a paladin can hold. */
const AURA_FEATURES = [AURA, COURAGE, DEVOTION, WARDING, SHIELDING, ALACRITY];

/** Item identifiers that make an actor's changes matter to auras. */
const AURA_ITEMS = new Set([...AURA_FEATURES, "paladin"]);

/** The marker kinds, in the order they are placed. */
const KINDS = ["protection", "courage", "devotion", "warding", "shielding"];

/** The 2024 auras whose marker has changes: the feature, its setting and what the marker gives. */
const WARDS = {
  courage: { item: COURAGE, setting: "auraOfCourage", changes: () => [immunityChange("frightened")] },
  devotion: { item: DEVOTION, setting: "auraOfDevotion", changes: () => [immunityChange("charmed")] },
  warding: { item: WARDING, setting: "auraOfWarding", changes: () => ["necrotic", "psychic", "radiant"].map(resist) },
  shielding: { item: SHIELDING, setting: "auraOfElementalShielding", changes: aura => aura.types.map(resist) }
};

/** Conditions a marker makes a creature immune to, with the option and flag "Apply anyway" uses. */
const IMMUNITIES = {
  frightened: { kind: "courage", allow: "allowFrightened", anyway: "frightenedAnyway" },
  charmed: { kind: "devotion", allow: "allowCharmed", anyway: "charmedAnyway" }
};

/** Fallback images when an aura item has none. */
const IMAGES = {
  protection: "icons/magic/defensive/barrier-shield-dome-deflect-teal.webp",
  courage: "icons/magic/light/explosion-beam-impact-silhouette.webp",
  devotion: "icons/magic/holy/barrier-shield-winged-cross.webp",
  warding: "icons/magic/defensive/shield-barrier-glowing-triangle-blue.webp",
  shielding: "icons/magic/defensive/shield-barrier-flaming-diamond-orange.webp",
  alacrity: "icons/magic/movement/trail-streak-zigzag-yellow.webp"
};

const APPLY_ANYWAY = "crowleys-qol-apply-anyway";

function resist(type) {
  return { key: "system.traits.dr.value", type: "add", value: type };
}

function isMarkerGM() {
  return !!game.users.activeGM?.isSelf;
}

function markersOn() {
  return !!setting("auraMarker");
}

function protectionOn() {
  return markersOn() && !!setting("auraOfProtection");
}

/** 2024 rules and the aura's setting on. Courage's marker also needs the marker setting. */
function wardKindOn(kind) {
  if (rulesVersion() !== "modern" || !setting(WARDS[kind].setting)) return false;
  return kind !== "courage" || markersOn();
}

function alacrityOn() {
  return rulesVersion() === "modern" && !!setting("auraOfAlacrity");
}

function hasAura(actor) {
  return AURA_FEATURES.some(identifier => featureItem(actor, identifier));
}

function markerEffects(actor) {
  return (actor?.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, "auraMarker"));
}

/** Which aura a marker is for. 0.9.1 markers had no kind and were all Protection. */
function markerKind(effect) {
  return effect.getFlag?.(MODULE_ID, "auraKind") ?? "protection";
}

/** Our markers and Alacrity effects, which effect hooks skip. */
function ownEffect(effect) {
  return !!(effect.getFlag?.(MODULE_ID, "auraMarker") || effect.getFlag?.(MODULE_ID, "alacrity"));
}

/** "+3" */
function signedNumber(value) {
  return value >= 0 ? `+${value}` : String(value);
}

function conditionLabel(status) {
  const config = CONFIG.DND5E?.conditionTypes?.[status];
  const label = config?.name ?? config?.label;
  return label ? game.i18n.localize(label) : status.capitalize();
}

function damageLabel(type) {
  const label = CONFIG.DND5E?.damageTypes?.[type]?.label;
  return label ? game.i18n.localize(label) : type.capitalize();
}

/** The damage type the paladin picked (feature-options.js). dnd5e keeps all five of the item's effects on, so they can't say. */
function shieldTypes(feature) {
  const type = feature?.getFlag?.(MODULE_ID, SHIELD_FLAG);
  return SHIELD_TYPES.includes(type) ? [type] : [];
}

/* -------------------------------------------- */
/*  Working out who is in an aura               */
/* -------------------------------------------- */

function auraInfo(source) {
  return { paladin: source.token.name, feature: source.feature.name, img: source.feature.img, origin: source.feature.uuid };
}

function noAuras() {
  return Object.fromEntries(KINDS.map(kind => [kind, null]));
}

/** The auras this token stands in, by kind, each null when it doesn't apply. */
function auraFor(token) {
  const found = noAuras();
  if (protectionOn()) {
    for (const source of aurasAroundToken(token, AURA)) {
      const bonus = auraBonus(source.paladin);
      if (!found.protection || bonus > found.protection.bonus) found.protection = { ...auraInfo(source), bonus };
    }
  }
  for (const kind of ["courage", "devotion", "warding"]) {
    if (!wardKindOn(kind)) continue;
    const [source] = aurasAroundToken(token, WARDS[kind].item);
    if (source) found[kind] = auraInfo(source);
  }
  if (wardKindOn("shielding")) {
    // Two genie paladins with different choices give both
    const types = new Set();
    for (const source of aurasAroundToken(token, SHIELDING)) {
      const own = shieldTypes(source.feature);
      if (!own.length) continue;
      found.shielding ??= auraInfo(source);
      for (const type of own) types.add(type);
    }
    if (found.shielding) found.shielding.types = SHIELD_TYPES.filter(type => types.has(type));
  }
  return found;
}

/** Map of actor to its auras by kind. A linked actor gets its best token's. */
function wantedMarkers(scene) {
  const wanted = new Map();
  if (!scene) return wanted;
  if (!protectionOn() && !Object.keys(WARDS).some(wardKindOn)) return wanted;
  // Most scenes have no paladin at all, so check that first
  if (!scene.tokens.some(token => hasAura(token.actor))) return wanted;
  for (const token of scene.tokens) {
    const actor = token.actor;
    if (!actor) continue;
    const found = auraFor(token);
    if (!KINDS.some(kind => found[kind])) continue;
    const entry = wanted.get(actor) ?? noAuras();
    if (found.protection && (!entry.protection || found.protection.bonus > entry.protection.bonus)) entry.protection = found.protection;
    for (const kind of KINDS.slice(1)) entry[kind] ??= found[kind];
    wanted.set(actor, entry);
  }
  return wanted;
}

/** A marker's data. The auraKey flag sums up what it shows, so an unchanged marker isn't written again. */
function markerData(kind, aura) {
  const bonus = kind === "protection" ? signedNumber(aura.bonus) : "";
  const types = aura.types ?? [];
  const key = [kind, aura.paladin, aura.feature, bonus, aura.img, types.join(",")].join("|");
  const values = { feature: aura.feature, paladin: aura.paladin, bonus, types: types.map(damageLabel).join(", ") };
  return {
    name: game.i18n.format(`${I18N}.AuraMarker.${kind.capitalize()}Name`, values),
    img: aura.img || IMAGES[kind],
    origin: aura.origin ?? null,
    description: game.i18n.format(`${I18N}.AuraMarker.${kind.capitalize()}Description`, {
      ...values, feature: escape(aura.feature), paladin: escape(aura.paladin)
    }),
    // Foundry draws an effect with no duration on the token only when showIcon is ALWAYS
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    system: { changes: WARDS[kind]?.changes(aura) ?? [] },
    flags: { [MODULE_ID]: { auraMarker: true, auraKind: kind, auraKey: key } }
  };
}

/** Give this actor the markers in `wanted` and take away the rest. */
async function syncAuraMarkers(actor, wanted) {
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
    else if (keep.getFlag(MODULE_ID, "auraKey") !== data.flags[MODULE_ID].auraKey) await updateMarker(keep, data);
  }
  await deleteMarkers(actor, remove);
  if (create.length) await actor.createEmbeddedDocuments("ActiveEffect", create);
}

/** Rewrite a marker, unless a refresh or another module deleted it meanwhile. */
async function updateMarker(effect, data) {
  if (effect.parent?.effects?.has && !effect.parent.effects.has(effect.id)) return;
  try {
    await effect.update(data);
  } catch (err) {
    if (!/does not exist/i.test(err?.message ?? "")) throw err;
  }
}

/** Delete markers by id, skipping any someone else already deleted. */
async function deleteMarkers(actor, ids) {
  const present = ids.filter(id => actor.effects.has?.(id) ?? actor.effects.some(effect => effect.id === id));
  if (present.length) await actor.deleteEmbeddedDocuments("ActiveEffect", present);
}

function standsOn(scene, actor) {
  return !!scene?.tokens.some(token => token.actorLink && token.actorId === actor.id);
}

/** The one scene that decides an actor's markers: its token's, else the GM's viewed scene, the active one, or the first it stands on. */
function homeScene(actor) {
  if (actor.isToken) return actor.token?.parent ?? null;
  // A table can play on a scene that was never activated
  if (standsOn(game.scenes.viewed, actor)) return game.scenes.viewed;
  if (standsOn(game.scenes.active, actor)) return game.scenes.active;
  return game.scenes.find(scene => standsOn(scene, actor)) ?? null;
}

/** Bring a scene's markers up to date. `extra` holds linked actors that just lost a token here. */
async function refreshScene(scene, extra = []) {
  if (!isMarkerGM() || !scene) return;
  const wanted = wantedMarkers(scene);
  const actors = new Set(scene.tokens.map(token => token.actor).filter(Boolean));
  for (const actor of extra) if (actor) actors.add(actor);
  for (const actor of actors) {
    // No marker and none wanted: syncMarker would do nothing, so skip the home scene lookup
    if (!wanted.has(actor) && !extra.includes(actor) && !markerEffects(actor).length) continue;
    // A linked actor on several scenes is synced only by its home scene, so scenes never fight over it
    const home = homeScene(actor);
    if (home && home.id !== scene.id) {
      if (extra.includes(actor)) schedule(home);
      continue;
    }
    try {
      await syncAuraMarkers(actor, wanted.get(actor) ?? null);
    } catch (err) {
      console.error(`${MODULE_ID} | aura marker on ${actor.name} failed`, err);
    }
  }
  try {
    await enterAlacrity(scene);
  } catch (err) {
    console.error(`${MODULE_ID} | Aura of Alacrity failed`, err);
  }
}

/* -------------------------------------------- */
/*  Aura of Alacrity                            */
/* -------------------------------------------- */

/** Token ids inside an Alacrity aura at each scene's last refresh, to tell entering from staying. */
const insideAlacrity = new Map();

/** The paladin whose Aura of Alacrity this token stands in. Allies only: the paladin's own Speed is the item's effect. */
function alacritySource(token) {
  return aurasAroundToken(token, ALACRITY).find(source => source.token !== token && source.paladin !== token.actor) ?? null;
}

/** The started combat this token's actor fights in, on the token's scene. */
function combatFor(token) {
  const actor = token.actor;
  if (!actor) return null;
  return game.combats?.find(combat => combat.started && combat.getCombatantsByActor?.(actor)?.length
    && (!combat.scene || combat.scene.id === token.parent?.id)) ?? null;
}

/** Tokens that came inside an Alacrity aura since the last refresh get its Speed. The first refresh of a scene only notes who is in. */
async function enterAlacrity(scene) {
  if (!alacrityOn()) {
    insideAlacrity.delete(scene.id);
    return;
  }
  const inside = new Map();
  for (const token of scene.tokens) {
    const source = alacritySource(token);
    if (source) inside.set(token.id, { token, source });
  }
  const before = insideAlacrity.get(scene.id);
  insideAlacrity.set(scene.id, new Set(inside.keys()));
  if (!before) return;
  for (const [id, { token, source }] of inside) {
    if (!before.has(id)) await grantAlacrity(token, source);
  }
}

/** +10 ft Speed until the end of the ally's next turn, once per turn, in combat only. */
async function grantAlacrity(token, source) {
  const actor = token.actor;
  if (!actor || !combatFor(token)) return;
  const key = currentTurnKey(actor);
  const existing = actor.effects.find(effect => effect.getFlag?.(MODULE_ID, "alacrity"));
  if (key && existing?.getFlag(MODULE_ID, "alacrityTurn") === key) return;
  const timing = untilYourNextTurn(actor, "turnEnd");
  // 2 turns covers this turn and the next; on another's turn the ally's next turnEnd is the first
  if (!ownTurn(actor) && timing.duration.units === "turns") timing.duration.value = 1;
  // A run-out grant stays in combat with expired set, and an update would keep it off
  timing.duration.expired = false;
  const values = { feature: source.feature.name, paladin: source.token.name };
  const data = {
    name: game.i18n.format(`${I18N}.AuraMarker.AlacrityName`, values),
    img: source.feature.img || IMAGES.alacrity,
    origin: source.feature.uuid ?? null,
    description: game.i18n.format(`${I18N}.AuraMarker.AlacrityDescription`, { feature: escape(values.feature), paladin: escape(values.paladin) }),
    ...timing,
    system: { changes: [{ key: "system.attributes.movement.bonus", type: "add", value: 10 }] },
    flags: { [MODULE_ID]: { alacrity: true, alacrityTurn: key } }
  };
  if (existing) await existing.update(data);
  else await actor.createEmbeddedDocuments("ActiveEffect", [data]);
}

/** An ally's paladin with a working Aura of Alacrity, as an aurasAroundToken() source. */
function alacrityPaladin(token, other) {
  const paladin = other.actor;
  if (!paladin || other === token || paladin === token.actor || other.disposition !== token.disposition || !auraActive(paladin)) return null;
  const feature = featureItem(paladin, ALACRITY);
  return feature ? { paladin, token: other, feature } : null;
}

/** movement.js watcher: an ally moved into an Alacrity aura (even passing through), or a paladin's aura moved onto allies. */
async function onMoveAlacrity({ token, path }) {
  if (!isMarkerGM() || !alacrityOn() || !token.actor) return;
  const others = [...(token.parent?.tokens ?? [])];
  const entered = (other, feet) => firstEntry(path, spot => withinFeetAt(token, spot, other, feet)) > 0;
  for (const other of others) {
    // The ally walked into the paladin's aura
    const source = alacrityPaladin(token, other);
    if (source && entered(other, auraReach(source.paladin))) enqueue(() => grantAlacrity(token, source), "Aura of Alacrity failed");
    // The paladin walked the aura onto the ally
    const reached = alacrityPaladin(other, token);
    if (reached && entered(other, auraReach(token.actor))) enqueue(() => grantAlacrity(other, reached), "Aura of Alacrity failed");
  }
}

/** A creature (or its initiative group) starting its turn inside an Alacrity aura. */
function onAlacrityTurn(combat, prior, now) {
  if (!isMarkerGM() || !alacrityOn() || !combat?.started) return;
  const { previous, current } = turnStates(prior, now);
  if (!movedForward(previous, current, combat)) return;
  for (const member of turnMembers(combat, combat.combatant)) {
    const token = member.token;
    if (!token?.parent) continue;
    const source = alacritySource(token);
    if (source) enqueue(() => grantAlacrity(token, source), "Aura of Alacrity failed");
  }
}

/* -------------------------------------------- */
/*  Scheduling                                  */
/* -------------------------------------------- */

/** One debounced refresh per scene, plus the actors waiting to be cleared. */
const pending = new Map();

/** Every marker write, for all scenes, runs one after another, since one actor can stand on several scenes. */
let queue = Promise.resolve();

function enqueue(task, failed) {
  queue = queue.then(task).catch(err => console.error(`${MODULE_ID} | ${failed}`, err));
  return queue;
}

/** Refresh a scene a moment from now. A dragged token sends several updates, which become one refresh. */
function schedule(scene, extra = null) {
  if (!scene || !isMarkerGM()) return;
  let entry = pending.get(scene.id);
  if (!entry) {
    entry = { actors: new Set() };
    entry.run = foundry.utils.debounce(() => {
      const actors = [...entry.actors];
      entry.actors.clear();
      enqueue(() => refreshScene(game.scenes.get(scene.id) ?? scene, actors), "aura markers failed");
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
    if (!game.scenes.some(scene => standsOn(scene, actor))) await deleteMarkers(actor, markers.map(effect => effect.id));
  }
}

/* -------------------------------------------- */
/*  Hooks                                       */
/* -------------------------------------------- */

/** An effect change that could switch a paladin's aura on or off (Incapacitated, dead). */
function onEffectChange(effect) {
  if (!isMarkerGM() || ownEffect(effect)) return;
  const parent = effect.parent;
  if (parent?.documentName === "Item") return;
  if (parent?.documentName === "Actor" && hasAura(parent)) scheduleActor(parent);
}

/** An item change that could add, remove or resize an aura. */
function onAuraItemChange(item) {
  const actor = item.parent;
  if (actor?.documentName === "Actor" && AURA_ITEMS.has(item.system?.identifier)) scheduleActor(actor);
}

/** The immunity marker that keeps this status off the actor, if any. Mindless Rage's effect (rage-upkeep.js) counts too. */
function wardAgainst(actor, status) {
  const kind = IMMUNITIES[status].kind;
  return markerEffects(actor).find(other => markerKind(other) === kind && !other.disabled)
    ?? actor.effects.find(other => other.getFlag?.(MODULE_ID, "mindlessRage") && !other.disabled) ?? null;
}

/** dnd5e ignores condition immunities, so Frightened (Courage) and Charmed (Devotion) are refused here. */
function onPreCreateEffect(effect, data, options, userId) {
  if (userId !== game.user.id) return;
  if (effect.getFlag?.(MODULE_ID, "auraMarker")) return;
  const actor = effect.parent;
  if (actor?.documentName !== "Actor" || !effect.statuses?.size) return;
  // "Apply anyway" creates the effect with an allow option for its status
  const warded = [];
  for (const [status, info] of Object.entries(IMMUNITIES)) {
    if (!effect.statuses.has(status) || options?.[MODULE_ID]?.[info.allow]) continue;
    const marker = wardAgainst(actor, status);
    if (marker) warded.push({ status, marker });
  }
  if (!warded.length) return;

  const rest = [...effect.statuses].filter(status => !warded.some(each => each.status === status));
  const changes = effect.system?.changes ?? effect.changes ?? [];
  const refuse = !rest.length && !changes.length;
  // The effect as it was asked for, for "Apply anyway"
  const original = effect.toObject();
  delete original._id;
  for (const { status, marker } of warded) {
    announceImmune(actor, original, marker, refuse, status).catch(err => console.error(`${MODULE_ID} | immunity note failed`, err));
  }
  if (refuse) return false;
  effect.updateSource({ statuses: rest });
}

/** Chat line saying the creature shrugged off a condition, with an "Apply anyway" button. */
async function announceImmune(actor, original, marker, refused, status) {
  const condition = conditionLabel(status);
  const values = { actor: escape(actor.name), effect: escape(original.name), marker: escape(marker.name), condition };
  const text = game.i18n.format(`${I18N}.AuraMarker.${refused ? "Refused" : "Stripped"}`, values);
  const label = game.i18n.localize(`${I18N}.AuraMarker.ApplyAnyway`);
  const hint = escape(game.i18n.format(`${I18N}.AuraMarker.ApplyAnywayHint`, { condition }));
  const button = `<button type="button" class="${APPLY_ANYWAY}" data-tooltip="${hint}"><i class="fa-solid fa-person-rays"></i> ${label}</button>`;
  ui.notifications?.info(game.i18n.format(`${I18N}.AuraMarker.RefusedNote`, { actor: actor.name, effect: original.name, marker: marker.name, condition }));
  // Courage keeps the 0.9.4 flag name, so older lines and newer ones read the same way
  const flag = status === "frightened" ? "frightenedRefused" : "immunityRefused";
  await ChatMessage.implementation.create({
    content: text + button,
    speaker: ChatMessage.implementation.getSpeaker({ actor }),
    flags: { [MODULE_ID]: { [flag]: { actor: actor.uuid, mode: refused ? "refused" : "stripped", status, text, data: original } } }
  });
}

/** The refusal flag on a chat line and where it sits. Lines from before 1.1.3 are all Frightened. */
function refusalOf(message) {
  for (const flag of ["immunityRefused", "frightenedRefused"]) {
    const info = message?.getFlag?.(MODULE_ID, flag);
    if (info) return { flag, info, status: IMMUNITIES[info.status] ? info.status : "frightened" };
  }
  return null;
}

/** Applied anyway: priority 100 runs after the marker's "add". */
function override(status) {
  return { key: "system.traits.ci.value", type: "subtract", value: status, priority: 100 };
}

/** Does this effect look like the one the chat line is about? Same name and origin. */
function sameEffect(effect, data) {
  return effect.name === data.name && (effect.origin ?? null) === (data.origin ?? null);
}

/** The condition's own id, when the refused effect was that condition alone and the actor has no effect with it yet. */
function statusId(data, status, actor) {
  const id = CONFIG.statusEffects?.[status]?._id;
  const statuses = [...(data.statuses ?? [])];
  if (!id || statuses.length !== 1 || statuses[0] !== status || actor.effects.get?.(id)) return null;
  return id;
}

/** Recreate the refused effect, or give a stripped one its condition back. */
async function onApplyAnyway(button) {
  const message = game.messages.get(button.closest("[data-message-id]")?.dataset.messageId);
  const refusal = refusalOf(message);
  if (!refusal || refusal.info.applied) return;
  const { flag, info, status } = refusal;
  const { allow, anyway } = IMMUNITIES[status];
  const condition = conditionLabel(status);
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
      const already = actor.effects.find(effect => sameEffect(effect, info.data) && effect.statuses.has(status));
      if (!already) {
        const data = foundry.utils.deepClone(info.data);
        data.system ??= {};
        data.system.changes = [...(data.system.changes ?? []), override(status)];
        foundry.utils.setProperty(data, `flags.${MODULE_ID}.${anyway}`, true);
        // The token HUD's toggle finds a condition only by its fixed id
        const fixed = statusId(data, status, actor);
        if (fixed) data._id = fixed;
        await actor.createEmbeddedDocuments("ActiveEffect", [data], { keepId: !!fixed, [MODULE_ID]: { [allow]: true } });
      }
    } else {
      const effect = actor.effects.find(other => sameEffect(other, info.data));
      if (!effect) {
        ui.notifications.warn(game.i18n.format(`${I18N}.AuraMarker.ApplyAnywayGone`, { actor: actor.name, effect: name, condition }));
        button.disabled = false;
        return;
      }
      if (!effect.statuses.has(status)) {
        const changes = effect.toObject().system?.changes ?? [];
        await effect.update({
          statuses: [...effect.statuses, status],
          "system.changes": [...changes, override(status)],
          [`flags.${MODULE_ID}.${anyway}`]: true
        });
      }
    }
    ui.notifications.info(game.i18n.format(`${I18N}.AuraMarker.ApplyAnywayDone`, { actor: actor.name, effect: name, condition }));
    if (message.canUserModify(game.user, "update")) {
      const by = game.i18n.format(`${I18N}.AuraMarker.AppliedAnyway`, { user: escape(game.user.name) });
      await message.update({ content: info.text + by, [`flags.${MODULE_ID}.${flag}.applied`]: true });
    }
  } catch (err) {
    console.error(`${MODULE_ID} | apply anyway failed`, err);
    ui.notifications.error(game.i18n.format(`${I18N}.RollMods.Error`, { name: game.i18n.localize(`${I18N}.AuraMarker.ApplyAnyway`) }));
    button.disabled = false;
  }
}

/** Only the GM and the creature's owners see "Apply anyway". Runs on every render of the chat line. */
function onRenderRefusal(message, html) {
  const refusal = refusalOf(message);
  if (!refusal) return;
  const button = html?.querySelector?.(`.${APPLY_ANYWAY}`);
  if (!button) return;
  const actor = fromUuidSync(refusal.info.actor, { strict: false });
  if (refusal.info.applied || !actor?.isOwner) button.remove();
}

function onSettingChange(changed) {
  if (!SETTING_KEYS.has(changed.key) || !isMarkerGM()) return;
  scheduleAll();
  // Turned off: also clear actors that have no token anywhere
  enqueue(clearOrphans, "clearing aura markers failed");
}

export function initAuraMarker() {
  registerFeatureOption({
    identifier: SHIELDING, flag: SHIELD_FLAG, choices: SHIELD_TYPES, lang: "AuraMarker.Shielding", icon: "fa-shield-halved",
    enabled: () => wardKindOn("shielding")
  });
  Hooks.once("ready", () => {
    if (!isMarkerGM()) return;
    scheduleAll();
    enqueue(clearOrphans, "clearing old aura markers failed");
  });
  // The active scene is a linked actor's home, so a new one moves markers
  Hooks.on("updateScene", (scene, changes) => {
    if (isMarkerGM() && "active" in changes) scheduleAll();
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
  Hooks.on("combatTurnChange", guard("Aura of Alacrity", onAlacrityTurn));
  registerMoveWatcher(onMoveAlacrity);

  for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, onAuraItemChange);
  for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(hook, onEffectChange);
  Hooks.on("preCreateActiveEffect", guard("condition immunity check", onPreCreateEffect));
  Hooks.on("dnd5e.renderChatMessage", guard("refusal line render", onRenderRefusal));
  onPageClick(`.${APPLY_ANYWAY}`, onApplyAnyway);
  // A world setting changed for the first time creates its Setting document
  for (const hook of ["createSetting", "updateSetting"]) Hooks.on(hook, onSettingChange);
}
