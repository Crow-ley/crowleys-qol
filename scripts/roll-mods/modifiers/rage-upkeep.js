import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard, dropStatuses } from "../../util.js";
import { featureItem } from "../items.js";
import { sourceItem } from "../marks.js";

// Rage upkeep (1.1.4, How and Why 7zzg): what two Barbarian features do when Rage starts and ends.
// Mindless Rage: Charmed and Frightened immunity while raging, and both conditions end when Rage starts.
// Vitality of the Tree: Life-Giving Force's temporary hit points vanish when Rage ends.

const RAGE = "rage";
const MINDLESS = "mindless-rage";
const VITALITY = "vitality-of-the-tree";
const LIFE_FLAG = "lifeGiving";
const IMMUNE_FLAG = "mindlessRage";

const isGM = () => !!game.users.activeGM?.isSelf;

/** The actor whose Rage this effect is: an applied copy on the actor, or the item's own effect. */
function rageActor(effect) {
  if (sourceItem(effect)?.system?.identifier !== RAGE) return null;
  const parent = effect.parent;
  const actor = parent?.documentName === "Actor" ? parent : parent?.parent;
  return actor?.documentName === "Actor" ? actor : null;
}

/** An enabled Rage effect that has not run out. */
function rageOn(effect) {
  return !effect.disabled && !effect.duration?.expired;
}

/** Is the actor raging, not counting `except` (an effect that is going away)? */
export function isRaging(actor, except = null) {
  return (actor?.appliedEffects ?? actor?.effects ?? []).some(effect => effect !== except && effect.id !== except?.id && rageOn(effect) && rageActor(effect) === actor);
}

/* -------------------------------------------- */
/*  Mindless Rage                               */
/* -------------------------------------------- */

function immune(status) {
  return { key: "system.traits.ci.value", type: "add", value: status };
}

/** The immunity effect on the actor, if Rage already placed it. */
function immunityOf(actor) {
  return (actor.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, IMMUNE_FLAG));
}

async function startMindlessRage(actor, feature) {
  // Charmed and Frightened end first, so the immunity below has nothing to refuse
  await dropStatuses(actor, ["charmed", "frightened"]);
  if (immunityOf(actor).length) return;
  await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: feature.name,
    img: feature.img,
    origin: feature.uuid,
    description: game.i18n.format(`${I18N}.RageUpkeep.MindlessEffect`, { feature: escape(feature.name) }),
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    system: { changes: [immune("charmed"), immune("frightened")] },
    flags: { [MODULE_ID]: { [IMMUNE_FLAG]: true } }
  }]);
}

/* -------------------------------------------- */
/*  Vitality of the Tree                        */
/* -------------------------------------------- */

/** Life-Giving Force is the heal activity aimed at another creature. Vitality Surge's temporary hit points stay. */
export function isLifeGiving(activity) {
  return activity?.item?.system?.identifier === VITALITY && activity.type === "heal"
    && !/surge/i.test(activity.name ?? "") && activity.target?.affects?.type !== "self";
}

/** The barbarian whose Life-Giving Force card is applying this healing, or null. */
function lifeGivingFrom(options) {
  const origin = options?.originatingMessage ?? options?.origin;
  const message = typeof origin === "string" ? game.messages.get(origin) : origin;
  const activity = message?.getAssociatedActivity?.() ?? null;
  return isLifeGiving(activity) ? activity.item.actor ?? null : null;
}

/** dnd5e.preApplyDamage: a temporary hit point grant that takes effect is noted on the creature, or an older note is dropped. */
function onPreApplyDamage(actor, amount, updates, options) {
  const path = "system.attributes.hp.temp";
  if (!(path in (updates ?? {}))) return;
  if (!(updates[path] > (actor.system?.attributes?.hp?.temp ?? 0))) return;
  const barbarian = setting("vitalityOfTheTreeEnabled") ? lifeGivingFrom(options) : null;
  if (barbarian) updates[`flags.${MODULE_ID}.${LIFE_FLAG}`] = { by: barbarian.uuid };
  // A larger grant from anything else replaces the temporary hit points, so they no longer vanish with Rage
  else if (actor.getFlag?.(MODULE_ID, LIFE_FLAG)) updates[`flags.${MODULE_ID}.-=${LIFE_FLAG}`] = null;
}

/** Every actor the GM could hold a flag on: world actors and unlinked tokens. */
function everyActor() {
  const found = new Set(game.actors?.contents ?? game.actors ?? []);
  for (const scene of game.scenes ?? []) {
    for (const token of scene.tokens ?? []) if (!token.actorLink && token.actor) found.add(token.actor);
  }
  return found;
}

async function vanishTemporary(barbarian) {
  const names = [];
  for (const actor of everyActor()) {
    if (actor.getFlag?.(MODULE_ID, LIFE_FLAG)?.by !== barbarian.uuid) continue;
    const temp = actor.system?.attributes?.hp?.temp ?? 0;
    await actor.update({ ...(temp > 0 ? { "system.attributes.hp.temp": 0 } : {}), [`flags.${MODULE_ID}.-=${LIFE_FLAG}`]: null });
    if (temp > 0) names.push(actor.name);
  }
  if (names.length) {
    ui.notifications.info(game.i18n.format(`${I18N}.RageUpkeep.Vanished`, { barbarian: barbarian.name, names: names.join(", ") }));
  }
}

/* -------------------------------------------- */
/*  Hooks                                       */
/* -------------------------------------------- */

async function rageStarted(actor) {
  const feature = setting("mindlessRageEnabled") ? featureItem(actor, MINDLESS) : null;
  if (feature) await startMindlessRage(actor, feature);
}

/** Cleans up whatever the settings say, so turning one off mid-Rage still ends it with the Rage. */
async function rageEnded(actor, except) {
  if (isRaging(actor, except)) return;
  const ids = immunityOf(actor).map(effect => effect.id);
  if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  await vanishTemporary(actor);
}

function onCreate(effect) {
  const actor = isGM() ? rageActor(effect) : null;
  if (actor && rageOn(effect)) return rageStarted(actor);
}

function onUpdate(effect, changes) {
  const actor = isGM() ? rageActor(effect) : null;
  if (!actor || !(foundry.utils.hasProperty(changes, "disabled") || foundry.utils.hasProperty(changes, "duration.expired"))) return;
  return rageOn(effect) ? rageStarted(actor) : rageEnded(actor, effect);
}

function onDelete(effect) {
  const actor = isGM() ? rageActor(effect) : null;
  if (actor) return rageEnded(actor, effect);
}

export function initRageUpkeep() {
  Hooks.on("createActiveEffect", guard("Rage starting", onCreate));
  Hooks.on("updateActiveEffect", guard("Rage changing", onUpdate));
  Hooks.on("deleteActiveEffect", guard("Rage ending", onDelete));
  Hooks.on("dnd5e.preApplyDamage", guard("Life-Giving Force", onPreApplyDamage));
}
