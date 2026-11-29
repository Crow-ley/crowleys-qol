import { I18N } from "../../constants.js";
import { setting, guard, escape } from "../../util.js";
import {
  getRolls, isSavingThrow, rollTarget, rulesVersion, sourceOf, addUsedEntry, updateUsedEntry, getUsedEntries, visiblyPassed
} from "../rolls.js";
import { featureItem } from "../items.js";
import { castCard } from "../spared.js";
import { holdsShield } from "../marks.js";

// Evasion and Avoidance take no damage on a save for half and half on a failure; Interpose Shield (2024) takes none on a pass (How and Why 7zzu).

/** `abilities`: the saves they cover, or null for any. */
const RULES = [
  { identifier: "evasion", enabled: "evasionEnabled", abilities: ["dex"] },
  { identifier: "avoidance", enabled: "avoidanceEnabled", abilities: null }
];
const SHIELD_MASTER = "shield-master";
const INTERPOSE = "interposeShield";

export function initEvasion() {
  Hooks.on("dnd5e.preCalculateDamage", guard("Evasion", evadedDamage));
}

const abilityOf = (message, roll) => message.system?.ability ?? roll?.options?.ability;
const incapacitated = actor => !!actor?.statuses?.has("incapacitated");

/** The actor's enabled Evasion-type features. */
const activeRules = actor => RULES.filter(each => setting(each.enabled) && featureItem(actor, each.identifier));

/** The rule that covers a save of this ability, unless the actor is Incapacitated. */
function covering(rules, actor, ability) {
  if (incapacitated(actor)) return null;
  return rules.find(each => !each.abilities || each.abilities.includes(ability)) ?? null;
}

/** The actor's newest save rolled from this cast card, with its result: `{ message, roll, success }`. */
function saveFrom(card, actor) {
  const saves = (card?.getAssociatedRolls?.("save") ?? [])
    .filter(save => (save.getAssociatedActor?.()?.uuid ?? ChatMessage.getSpeakerActor(save.speaker)?.uuid) === actor.uuid)
    .sort((a, b) => b.timestamp - a.timestamp);
  for (const message of saves) {
    const roll = getRolls(message)[0];
    const target = rollTarget(roll);
    if (!roll || target === null) continue;
    return { message, roll, success: message.system?.forceSuccess === true || roll.total >= target };
  }
  return null;
}

/** Does the cast card deal damage, with half on a pass? A save with no damage parts carries the default "half" too. */
function halfOnSave(card) {
  const damage = card?.getAssociatedActivity?.()?.damage;
  return damage?.onSave === "half" && damage.parts?.length > 0;
}

/** An Interpose Shield used on this save, from a message its roller (or a GM) wrote. */
function interposed(save, actor) {
  const author = save.message.author;
  if (!author?.isGM && !actor.testUserPermission?.(author, "OWNER")) return false;
  return getUsedEntries(save.message).some(entry => entry.id === INTERPOSE && !entry.refunded);
}

/** On a save for half damage, a success takes none and, with Evasion, a failure takes half. */
function evadedDamage(actor, damages, options) {
  const multiplier = options?.multiplier ?? 1;
  const message = options?.originatingMessage;
  if (multiplier !== 0.5 && multiplier !== 1) return;
  if (message?.system?.onSave !== "half") return;
  const rules = activeRules(actor);
  const shield = setting("interposeShieldEnabled") && rulesVersion() === "modern" && featureItem(actor, SHIELD_MASTER);
  if (!rules.length && !shield) return;
  const card = castCard(message);
  const save = saveFrom(card, actor);
  if (!save) return;
  const ability = abilityOf(save.message, save.roll);
  if (covering(rules, actor, ability)) {
    if (save.success && multiplier === 0.5) {
      options.multiplier = 0;
      return;
    }
    if (!save.success && multiplier === 1) {
      options.multiplier = 0.5;
      return;
    }
  }
  if (shield && save.success && multiplier === 0.5 && ability === "dex" && interposed(save, actor)) options.multiplier = 0;
}

/** Shield Master's Interpose Shield: a button under a passed Dexterity save for half damage. It uses the Reaction, which dnd5e doesn't track. */
export const interposeShield = {
  id: INTERPOSE,
  rules: ["modern"],
  oncePerRoll: true,
  againAfterRefund: true,
  enabled: () => setting("interposeShieldEnabled"),

  findSource(actor, { message, roll }) {
    if (!isSavingThrow(message) || abilityOf(message, roll) !== "dex" || !visiblyPassed(message, roll)) return null;
    if (!halfOnSave(castCard(message)) || covering(activeRules(actor), actor, "dex")) return null;
    const feature = featureItem(actor, SHIELD_MASTER);
    if (!feature || !holdsShield(actor) || incapacitated(actor)) return null;
    return sourceOf(feature, game.i18n.format(`${I18N}.InterposeShield.Use`, { name: escape(feature.name) }));
  },

  async use({ message, rollIndex, actor, source: feature }) {
    if (!holdsShield(actor) || incapacitated(actor)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.InterposeShield.Refused`, { name: feature.name }));
      return;
    }
    await addUsedEntry(message, {
      id: this.id, name: feature.name, img: feature.img, text: "0", rollIndex, actorUuid: actor.uuid, refundable: true, refunded: false
    });
  },

  async refund({ message, entryIndex }) {
    await updateUsedEntry(message, entryIndex, { refunded: true });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.InterposeShield.Used`, { name: escape(entry.name) });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.InterposeShield.Undo`, { name: escape(entry.name) });
  }
};
