import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { getUsedEntries, isDamageMessage, isDamage, isHealing, halveDamage, restoreHalved, sourceOf } from "../rolls.js";
import { tokenDocument } from "../distance.js";
import { featureItem, changeSpent } from "../items.js";
import { attackFor, knownMiss } from "../damage-bonus.js";
import { isBloodied } from "../advantage.js";
import { reactorsNear, nearestToken, inReach, isHostile, offeredTo, cannotReact, targetActor } from "../reactions.js";

// Sentinel at Death's Door (Grave cleric 6, Horrors Within, 1.2.5): halve a hit's damage on the cleric or a Bloodied creature within 60 ft.
// Critical Hit dice are halved with the rest (owner, 2026-11-26); riders a Critical Hit triggers are the table's to cancel.

const IDENTIFIER = "sentinel-at-deaths-door";
const RANGE = 60;

export const sentinelAtDeathsDoor = {
  id: "sentinelAtDeathsDoor",
  rollTypes: ["damage"],
  rules: ["modern"],
  enabled: () => setting("sentinelAtDeathsDoorEnabled"),

  /** Damage from an attack roll. Runs on the GM's side too. */
  appliesTo(message, roll) {
    return isDamageMessage(message) && isDamage(roll) && !isHealing(roll) && !!attackFor(message);
  },

  findSources({ message, user, used }) {
    if (taken(used) || knownMiss(message, user)) return [];
    const found = new Map();
    const add = actor => {
      if (found.has(actor)) return;
      const feature = ready(actor);
      const label = game.i18n.format(`${I18N}.SentinelDeathsDoor.Use`, { name: escape(feature.name), actor: escape(actor.name), uses: feature.system.uses.value });
      found.set(actor, { actor, source: sourceOf(feature, label) });
    };
    for (const { victim, token } of victims(message)) {
      if (ready(victim) && offeredTo(victim, user)) add(victim);
      if (!token || !isBloodied(victim)) continue;
      for (const { actor, token: own } of reactorsNear(token, user, RANGE, actor => actor !== victim && !!ready(actor))) {
        if (!isHostile(own, token)) add(actor);
      }
    }
    return [...found.values()];
  },

  /** GM side: check again, halve the card, then spend. */
  async apply({ message, actor, source }) {
    const feature = ready(actor);
    if (!feature || feature.uuid !== source.uuid || taken(getUsedEntries(message)) || knownMiss(message, null)) return false;
    if (!victims(message).some(entry => protects(actor, entry))) return false;
    const entry = await halveDamage(message, ({ before, after }) => ({
      id: this.id,
      name: feature.name,
      img: feature.img,
      text: `${before}→${after}`,
      before,
      after,
      rollType: "damage",
      actorUuid: actor.uuid,
      actorName: actor.name,
      refundable: true,
      refunded: false
    }));
    if (!entry) return false;
    await changeSpent(feature, 1);
    return true;
  },

  /** GM side: the damage comes back and so does the use, while the rolls are as it left them. */
  async undo({ message, entryIndex, entry, actor }) {
    if (!(await restoreHalved(message, entryIndex, entry))) return false;
    const feature = featureItem(actor, IDENTIFIER);
    if (feature) await changeSpent(feature, -1);
    return true;
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.SentinelDeathsDoor.${entry.refunded ? "Undone" : "Used"}`, {
      name: escape(entry.name), actor: escape(entry.actorName ?? ""), before: entry.before, after: entry.after
    });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.SentinelDeathsDoor.Undo`, { name: escape(entry.name), actor: escape(entry.actorName ?? "") });
  }
};

/** The creatures the damage is for, from the damage card's saved targets, else the attack's. */
function victims(message) {
  const saved = message.system?.targets?.length ? message.system.targets : (attackFor(message)?.message?.system?.targets ?? []);
  return saved.map(descriptor => ({ victim: targetActor(descriptor), token: tokenDocument(descriptor.token) })).filter(entry => entry.victim);
}

/** The cleric itself, or a Bloodied creature within 60 ft that isn't the cleric's foe. */
function protects(actor, { victim, token }) {
  if (victim === actor) return true;
  if (!token || !isBloodied(victim)) return false;
  const near = nearestToken(actor, token);
  return !!near && inReach(near.feet, RANGE) && !isHostile(near.token, token);
}

function ready(actor) {
  const feature = featureItem(actor, IDENTIFIER);
  if (!feature || cannotReact(actor)) return null;
  return (feature.system.uses?.value ?? 0) >= 1 ? feature : null;
}

/** One halving per damage card. */
function taken(used) {
  return used.some(entry => entry.id === sentinelAtDeathsDoor.id && !entry.refunded);
}
