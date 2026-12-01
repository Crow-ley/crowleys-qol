import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { getUsedEntries, isAttackMessage, isD20, resultKnown, misses, rollBonus, addBonusToRoll, sourceOf, rolledEntry } from "../rolls.js";
import { rollerOf, reactorsNear, nearestToken, inReach, offeredTo, cannotReact, isHostile } from "../reactions.js";
import { featureItem, findLinkedItem, changeSpent } from "../items.js";

// Guided Strike (War Domain 3, 2024; How and Why 7zzy): +10 on a missed attack by the cleric,
// or by a creature within 30 ft that isn't hostile to the cleric (that one takes the Reaction).

const RANGE = 30;
const text = (key, data = {}) => game.i18n.format(`${I18N}.GuidedStrike.${key}`, data);

function clericChannel(actor, feature) {
  const item = findLinkedItem(actor, feature, "channel-divinity-cleric") ?? featureItem(actor, "channel-divinity");
  return item?.system?.uses ? item : null;
}

/** The feature and the Channel Divinity it spends, while a use is left. */
function guidedStrikeReady(actor) {
  const feature = featureItem(actor, "guided-strike");
  const channel = feature ? clericChannel(actor, feature) : null;
  return channel && (channel.system.uses.value ?? 0) >= 1 ? { feature, channel } : null;
}

/** This user can see the attack hit every target. */
function knownHit(message, roll, user) {
  if (!resultKnown(user)) return false;
  const targets = message.system?.targets ?? [];
  return targets.length > 0 && targets.every(target => Number.isFinite(target?.ac) && !misses(roll, target.ac));
}

/** For another creature's attack: in reach, not hostile, able to react. */
function helps(actor, rollerToken) {
  if (cannotReact(actor) || !rollerToken) return false;
  const near = nearestToken(actor, rollerToken);
  return !!near && inReach(near.feet, RANGE) && !isHostile(near.token, rollerToken);
}

export const guidedStrike = {
  id: "guidedStrike",
  rollTypes: ["d20"],
  rules: ["modern"],
  enabled: () => setting("guidedStrikeEnabled"),

  // A natural 1 misses whatever the bonus
  appliesTo(message, roll) {
    return isAttackMessage(message) && isD20(roll) && roll.isFumble !== true && roll.isCritical !== true;
  },

  findSources({ message, roll, user, used }) {
    if (used.some(entry => entry.id === this.id) || knownHit(message, roll, user)) return [];
    const roller = rollerOf(message);
    const sources = [];
    const add = (actor, own) => {
      const found = guidedStrikeReady(actor);
      if (!found) return;
      const label = text(own ? "UseOwn" : "UseOther", { name: escape(found.feature.name), actor: escape(actor.name), uses: found.channel.system.uses.value });
      sources.push({ actor, source: sourceOf(found.feature, label) });
    };
    if (roller.actor && offeredTo(roller.actor, user)) add(roller.actor, true);
    if (roller.token) {
      const near = reactorsNear(roller.token, user, RANGE, actor => actor !== roller.actor && !!guidedStrikeReady(actor) && !cannotReact(actor));
      for (const { actor, token } of near) if (!isHostile(token, roller.token)) add(actor, false);
    }
    return sources;
  },

  /** GM side. A hit the user couldn't see still takes the bonus, so a refusal never gives the result away. */
  async apply({ message, rollIndex, roll, actor, source, user }) {
    const found = guidedStrikeReady(actor);
    if (!found || found.feature.uuid !== source.uuid) return false;
    if (getUsedEntries(message).some(entry => entry.id === this.id) || knownHit(message, roll, user)) return false;
    const roller = rollerOf(message);
    const own = roller.actor?.uuid === actor.uuid;
    if (!own && !helps(actor, roller.token)) return false;

    const bonus = await rollBonus("10", found.feature.name);
    await addBonusToRoll(message, rollIndex, bonus, rolledEntry(this.id, found.feature, bonus, {
      rollType: "d20", actorUuid: actor.uuid, actorName: actor.name
    }));
    // Spent after the roll is saved, so a failure never costs a use
    await changeSpent(found.channel, 1);
    return true;
  },

  usedTooltip(entry) {
    return text("Used", { name: escape(entry.name), actor: escape(entry.actorName ?? "") });
  },

  refusedText(source) {
    return text("Refused", { name: escape(source.name) });
  }
};
