import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { getUsedEntries, isSavingThrow, rollTarget, rerollD20, sourceOf } from "../rolls.js";
import { appliesStatus } from "../advantage.js";
import { rollerOf, reactorsNear, nearestToken, inReach, offeredTo, cannotReact } from "../reactions.js";

// Countercharm (bard 7, 2024, How and Why 7zw): reroll a failed save against Charmed or Frightened with Advantage.

const IDENTIFIER = "countercharm";
const RANGE = 30;
const STATUSES = ["charmed", "frightened"];

export const countercharm = {
  id: "countercharm",
  rollTypes: ["d20"],
  rules: ["modern"],
  enabled: () => setting("countercharmEnabled"),

  /** Saves from a card whose activity applies Charmed or Frightened. Runs on the GM's side too. */
  appliesTo(message) {
    return isSavingThrow(message) && appliesStatus(message, STATUSES);
  },

  findSources({ message, roll, user, used }) {
    if (visiblyPassed(message, roll) || taken(used)) return [];
    const roller = rollerOf(message);
    const sources = [];
    const add = actor => {
      const feature = readyBard(actor);
      if (!feature) return;
      sources.push({ actor, source: sourceOf(feature, game.i18n.format(`${I18N}.Countercharm.Use`, { name: escape(feature.name), actor: escape(actor.name) })) });
    };

    // The bard's own save, then every other bard within 30 ft
    if (roller.actor && offeredTo(roller.actor, user)) add(roller.actor);
    if (roller.token) {
      for (const { actor } of reactorsNear(roller.token, user, RANGE, hasFeature)) add(actor);
    }
    return sources;
  },

  /** GM side: check again, reroll with Advantage, and the new roll stands. */
  async apply({ message, rollIndex, roll, actor, source }) {
    if (source.system?.identifier !== IDENTIFIER || !readyBard(actor)) return false;
    // The GM sees the DC, so the roll must really have failed
    const dc = rollTarget(roll);
    if (dc === null || roll.total >= dc) return false;
    // An automatic failure stays a failure, as for Heroic Inspiration
    if (roll.options?.[MODULE_ID]?.autoFail?.forced) return false;
    if (taken(getUsedEntries(message))) return false;

    const roller = rollerOf(message);
    const near = roller.token ? nearestToken(actor, roller.token) : null;
    const reaches = roller.actor?.uuid === actor.uuid || (near && inReach(near.feet, RANGE));
    if (!reaches) return false;

    await rerollD20(message, rollIndex, ({ previous, result, total }) => ({
      id: this.id,
      name: source.name,
      img: source.img,
      text: `${previous}→${result}`,
      previous,
      result,
      total,
      rollType: "d20",
      actorUuid: actor.uuid,
      actorName: actor.name
    }), { advantage: true });
    return true;
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Countercharm.Used`, {
      name: escape(entry.name), actor: escape(entry.actorName ?? ""), previous: entry.previous, result: entry.result
    });
  }
};

function hasFeature(actor) {
  return !!actor.identifiedItems?.get(IDENTIFIER)?.size;
}

/** The actor's Countercharm feature when it can react, else null. Nothing is spent: dnd5e tracks no reactions. */
function readyBard(actor) {
  if (!actor || cannotReact(actor)) return null;
  return actor.identifiedItems?.get(IDENTIFIER)?.first() ?? null;
}

/** One Countercharm per save: the new roll stands. */
function taken(used) {
  return used.some(entry => entry.id === countercharm.id);
}

/** Can this user see that the save succeeded? When the DC is hidden the button shows on every such save. */
function visiblyPassed(message, roll) {
  const target = rollTarget(roll);
  if (target === null) return false;
  const known = game.user.isGM || (message.shouldDisplayChallenge ?? true);
  return known && roll.total >= target;
}
