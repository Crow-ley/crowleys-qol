import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { getUsedEntries, isAttackMessage, resultKnown, misses, rerollD20, sourceOf } from "../rolls.js";
import { tokenDocument } from "../distance.js";
import { featureItem, changeSpent } from "../items.js";
import { rollerOf, reactorsNear, nearestToken, inReach, isHostile, cannotReact, targetActor } from "../reactions.js";

// Runic Shield (Rune Knight 7, Tasha's, 1.2.5): the attacker rerolls the d20 of a hit on another creature within 60 ft.

const IDENTIFIER = "runic-shield";
const RANGE = 60;

export const runicShield = {
  id: "runicShield",
  rollTypes: ["d20"],
  rules: ["modern", "legacy"],
  enabled: () => setting("runicShieldEnabled"),

  appliesTo(message) {
    return isAttackMessage(message) && (message.system?.targets?.length ?? 0) > 0;
  },

  findSources({ message, roll, user, used }) {
    if (taken(used)) return [];
    const attacker = rollerOf(message);
    if (!attacker.token) return [];
    const known = resultKnown(user);
    const found = new Map();
    for (const descriptor of message.system.targets) {
      // A hit the user can see missed needs no shield; hidden results show the button
      if (known && Number.isFinite(descriptor.ac) && misses(roll, descriptor.ac)) continue;
      const token = tokenDocument(descriptor.token);
      const victim = targetActor(descriptor);
      if (!token || !victim) continue;
      for (const { actor, token: own } of reactorsNear(token, user, RANGE, actor => actor !== victim && !!ready(actor))) {
        if (found.has(actor) || actor === attacker.actor || !isHostile(own, attacker.token)) continue;
        const feature = ready(actor);
        const label = game.i18n.format(`${I18N}.RunicShield.Use`, { name: escape(feature.name), actor: escape(actor.name), uses: feature.system.uses.value });
        found.set(actor, { actor, source: sourceOf(feature, label) });
      }
    }
    return [...found.values()];
  },

  /** GM side: check again, reroll the attack's d20, then spend. */
  async apply({ message, rollIndex, actor, source }) {
    const feature = ready(actor);
    if (!feature || feature.uuid !== source.uuid || taken(getUsedEntries(message))) return false;
    const attacker = rollerOf(message);
    if (!attacker.token || actor === attacker.actor) return false;
    const covers = message.system.targets.some(descriptor => {
      const token = tokenDocument(descriptor.token);
      const near = token && targetActor(descriptor) !== actor ? nearestToken(actor, token) : null;
      return near && inReach(near.feet, RANGE) && isHostile(near.token, attacker.token);
    });
    if (!covers) return false;

    await rerollD20(message, rollIndex, ({ previous, result }) => ({
      id: this.id,
      name: feature.name,
      img: feature.img,
      text: `${previous}→${result}`,
      previous,
      result,
      rollType: "d20",
      actorUuid: actor.uuid,
      actorName: actor.name
    }));
    await changeSpent(feature, 1);
    return true;
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.RunicShield.Used`, {
      name: escape(entry.name), actor: escape(entry.actorName ?? ""), previous: entry.previous, result: entry.result
    });
  }
};

function ready(actor) {
  const feature = featureItem(actor, IDENTIFIER);
  if (!feature || cannotReact(actor)) return null;
  return (feature.system.uses?.value ?? 0) >= 1 ? feature : null;
}

/** One Runic Shield per attack: the new roll stands. */
function taken(used) {
  return used.some(entry => entry.id === runicShield.id);
}
