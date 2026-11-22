import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { getUsedEntries, isAttackMessage, resultKnown, misses, sourceOf } from "../rolls.js";
import { featureItem } from "../items.js";
import { reactorsAmongTargets, targetIndexesOf, changeTargetAC, restoreTargetAC, cannotReact, predatesBonus } from "../reactions.js";
import { shownChange } from "./shield.js";
import { isMelee } from "./parry.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

// Defensive Duelist (2024, How and Why 7zr): the GM raises the saved AC by the proficiency bonus and places the PHB effect.

const IDENTIFIER = "defensive-duelist";

export const defensiveDuelist = {
  id: "defensiveDuelist",
  rollTypes: ["d20"],
  rules: ["modern"],
  enabled: () => setting("defensiveDuelistEnabled"),

  /** Melee attack rolls with saved targets. Runs on the GM's side too. */
  appliesTo(message) {
    return isAttackMessage(message) && (message.system?.targets?.length ?? 0) > 0 && isMelee(message);
  },

  findSources({ message, roll, user, used }) {
    const known = resultKnown(user);
    // A Critical Hit hits whatever the AC
    if (known && roll?.isCritical) return [];
    const sources = [];
    for (const { actor, indexes } of reactorsAmongTargets(message, user, each => ready(each) || upFor(each, message))) {
      if (alreadyUsed(actor, used)) continue;
      const up = !ready(actor);
      const targets = indexes.map(index => message.system.targets[index]).filter(target => Number.isFinite(target?.ac));
      if (!targets.length) continue;
      if (known && targets.every(target => misses(roll, target.ac))) continue;
      const feature = featureItem(actor, IDENTIFIER);
      const bonus = actor.system.attributes.prof;
      const ac = targets[0].ac;
      const label = game.i18n.format(`${I18N}.DefensiveDuelist.${up ? "UseUp" : "Use"}`, {
        name: escape(feature.name), actor: escape(actor.name), bonus, ac, after: ac + bonus
      });
      sources.push({ actor, source: sourceOf(feature, label) });
    }
    return sources;
  },

  /** GM side: check again, raise the saved AC, then place the PHB effect until the duelist's next turn. */
  async apply({ message, actor, source }) {
    if (source.type !== "feat" || source.system?.identifier !== IDENTIFIER) return false;
    // Already up from an earlier attack: this one was rolled before it, so it only needs the AC
    const up = !ready(actor);
    if (up && !upFor(actor, message)) return false;
    if (alreadyUsed(actor, getUsedEntries(message))) return false;
    const indexes = targetIndexesOf(message, actor);
    if (!indexes.length) return false;
    const bonus = actor.system.attributes.prof;
    const entry = await changeTargetAC(message, indexes, bonus, {
      id: this.id,
      name: source.name,
      img: source.img,
      text: `+${bonus}`,
      rollType: "d20",
      actorUuid: actor.uuid,
      actorName: actor.name,
      bonus,
      up,
      refundable: true,
      refunded: false
    });
    if (!entry) return false;
    if (up) return true;
    // The AC change is saved first, so a failed effect only warns
    try {
      await placeEffect(actor, source, message);
    } catch (err) {
      console.error(`${MODULE_ID} | Defensive Duelist: could not place the feat's effect`, err);
      ui.notifications.warn(game.i18n.localize(`${I18N}.DefensiveDuelist.EffectFailed`));
    }
    return true;
  },

  /** GM side: put the AC back and take the effect off. Refused once something else changed the AC. */
  async undo({ message, entryIndex, entry, actor }) {
    const done = await restoreTargetAC(message, entryIndex, entry);
    if (!done) return false;
    const ids = (actor.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, "defensiveDuelist") === message.id).map(effect => effect.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
    return true;
  },

  usedTooltip(entry) {
    return tooltip("Used", entry);
  },

  refundTooltip(entry) {
    return tooltip("Undo", entry);
  },

  refusedText(source) {
    return game.i18n.format(`${I18N}.DefensiveDuelist.Refused`, { name: source.name });
  }
};

/** Hover text, with the AC numbers only for those allowed to see them. */
function tooltip(kind, entry) {
  const data = { name: escape(entry.name), actor: escape(entry.actorName), bonus: entry.bonus ?? "" };
  if (entry.refunded) return game.i18n.format(`${I18N}.DefensiveDuelist.Undone`, data);
  const change = shownChange(entry);
  if (change) return game.i18n.format(`${I18N}.DefensiveDuelist.${kind}`, { ...data, before: change.before, after: change.after });
  return game.i18n.format(`${I18N}.DefensiveDuelist.${kind}NoAC`, data);
}

/** The feat, a proficiency bonus, a Finesse weapon in hand, and no Defensive Duelist effect still up. */
function ready(actor) {
  if (!featureItem(actor, IDENTIFIER) || !(actor.system.attributes?.prof > 0) || cannotReact(actor)) return false;
  if (!holdsFinesse(actor)) return false;
  return !effectUp(actor);
}

/** Our Defensive Duelist effect is on the creature. */
function effectUp(actor) {
  return (actor.effects ?? []).some(effect => effect.active && effect.getFlag?.(MODULE_ID, "defensiveDuelist"));
}

/** Our effect is up from an earlier attack, and this one was rolled before it. */
function upFor(actor, message) {
  if (!featureItem(actor, IDENTIFIER) || !effectUp(actor)) return false;
  return predatesBonus(message, actor, actor.system.attributes?.prof ?? 0);
}

function holdsFinesse(actor) {
  return actor.items.some(item => item.type === "weapon" && item.system.equipped && item.system.properties?.has("fin"));
}

function alreadyUsed(actor, used) {
  return used.some(entry => entry.id === defensiveDuelist.id && entry.actorUuid === actor.uuid && !entry.refunded);
}

/** A copy of the feat's own effect on the duelist, ending at the start of their next turn. */
async function placeEffect(actor, feature, message) {
  const effect = feature.effects?.contents?.[0] ?? feature.effects?.[0];
  if (!effect) return;
  const { start, duration } = untilYourNextTurn(actor, "turnStart");
  const data = foundry.utils.mergeObject(effect.toObject(), {
    disabled: false,
    transfer: false,
    origin: feature.uuid,
    start,
    duration,
    flags: { [MODULE_ID]: { defensiveDuelist: message.id } }
  });
  delete data._id;
  await ActiveEffect.implementation.create(data, { parent: actor });
}
