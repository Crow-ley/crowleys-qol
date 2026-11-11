import { MODULE_ID, I18N } from "../../constants.js";
import {
  getRolls, getUsedEntries, isAttackMessage, isAbilityCheck, isDamageMessage, isDamage, rollTarget, rulesVersion,
  rollBonus, subtractFromRoll, restoreRoll
} from "../rolls.js";
import { dieFromScale, normalizeDie, promptForDie } from "../dice.js";
import { findLinkedItem, changeSpent } from "../items.js";
import { rollerOf, reactorsNear, nearestToken, inReach, isHostile, cannotReact } from "../reactions.js";

/**
 * CUTTING WORDS (College of Lore bard, both rules), the first reaction (0.9.0)
 *
 * When a creature the bard can see within 60 feet makes an attack roll, an
 * ability check or a damage roll, the bard spends a Bardic Inspiration use,
 * rolls the die and takes it off that roll.
 *   2024: only on an attack or check that succeeds. A player who can see the
 *         roll already failed gets no button. One who can't tell (dnd5e's
 *         Attack Roll Visibility "none", or a DC they can't see) gets it, and
 *         the use is spent either way: the owner's choice, so the button
 *         never gives the result away.
 *   2014: any attack, check or damage roll, before the GM says whether it
 *         worked. Creatures immune to Charmed are immune to it.
 *
 * Only on rolls by a creature hostile to the bard (opposite token
 * dispositions), the owner's choice. Whether the bard can see the creature,
 * and whether they still have their reaction, is left to the player: dnd5e
 * tracks neither.
 *
 * The player's click only asks. The GM's browser checks everything again,
 * rolls the die (Dice So Nice shows it to everyone), takes it off the roll
 * and then spends the use. On damage it comes off the biggest damage roll on
 * the card and never takes it below 0 (the owner's choice).
 */

/** The feature's identifier in both the 2024 PHB and the 2014 SRD. */
const IDENTIFIER = "cutting-words";

/** How far away the creature may be, in feet. */
const RANGE = 60;

/** Dice the GM side accepts from the player when the bard has no scale value. */
const DICE = ["1d6", "1d8", "1d10", "1d12"];

export const cuttingWords = {
  id: "cuttingWords",
  rollTypes: ["d20", "damage"],
  rules: ["modern", "legacy"],

  enabled() {
    return game.settings.get(MODULE_ID, "cuttingWordsEnabled");
  },

  /**
   * Attack rolls, ability checks (not initiative) and damage rolls (not
   * healing). Never on a natural 20 or natural 1 attack: neither result can
   * change. Runs on the GM's side too, so nothing here depends on what the
   * user looking at the card can see.
   */
  appliesTo(message, roll, rollType) {
    if (rulesVersion() === "legacy" && immuneToCharm(rollerOf(message).actor)) return false;
    if (rollType === "damage") return isDamageMessage(message) && isDamage(roll) && !isHealing(roll);
    const attack = isAttackMessage(message);
    if (!attack && !isAbilityCheck(message)) return false;
    return !(attack && (roll.isCritical === true || roll.isFumble === true));
  },

  /** A button for each of this user's bards near the roller who can cut. */
  findSources({ message, roll, rollType, user, used }) {
    if (rulesVersion() === "modern" && rollType === "d20" && visiblyFailed(message, roll)) return [];
    const roller = rollerOf(message);
    if (!roller.token) return [];

    const sources = [];
    const hasFeature = actor => !!actor.identifiedItems?.get(IDENTIFIER)?.size;
    for (const { actor, token } of reactorsNear(roller.token, user, RANGE, hasFeature)) {
      const ready = readyToCut(actor, token, roller.token, used, rollType);
      if (!ready) continue;
      const { feature, uses } = ready;
      sources.push({
        actor,
        source: {
          uuid: feature.uuid,
          name: feature.name,
          img: feature.img,
          uses,
          label: game.i18n.format(`${I18N}.CuttingWords.Use`, { name: feature.name, actor: actor.name, uses })
        }
      });
    }
    return sources;
  },

  /** Player side: which die to roll. Asks only when the bard has no scale value. */
  async prepare({ actor }) {
    const formula = dieFromScale(actor, "inspiration", { single: true })
      ?? await promptForDie(game.i18n.localize(`${I18N}.CuttingWords.PromptTitle`));
    return formula ? { formula } : null;
  },

  /** GM side: check again, roll the die, take it off, then spend the use. */
  async apply({ message, rollIndex, rollType, actor, source, data }) {
    if (source.system?.identifier !== IDENTIFIER) return false;
    const roller = rollerOf(message);
    const near = roller.token ? nearestToken(actor, roller.token) : null;
    if (!near || !inReach(near.feet, RANGE)) return false;
    const ready = readyToCut(actor, near.token, roller.token, getUsedEntries(message), rollType);
    if (!ready) return false;

    // The bard's own die when the sheet has it. Otherwise the one the player
    // picked, if it is a die Bardic Inspiration can be.
    const picked = normalizeDie(data.formula);
    const formula = dieFromScale(actor, "inspiration", { single: true }) ?? (DICE.includes(picked) ? picked : null);
    if (!formula) return false;

    const rolls = getRolls(message);
    const index = rollType === "damage" ? biggestDamage(rolls) : rollIndex;
    if (index === -1) return false;
    const floor = rollType === "damage" ? 0 : null;

    const die = await rollBonus(formula, game.i18n.localize(`${I18N}.CuttingWords.Flavor`));
    const before = rolls[index].total;
    const removed = floor === null ? die.total : Math.min(die.total, Math.max(0, before));

    await subtractFromRoll(message, index, die, {
      id: this.id,
      name: ready.feature.name,
      img: ready.feature.img,
      text: `-${removed}`,
      formula,
      result: die.total,
      rollType,
      actorUuid: actor.uuid,
      actorName: actor.name,
      itemUuid: ready.bardic.uuid,
      refundable: true,
      refunded: false
    }, { floor });

    // Spent after the roll is saved, so a failure never costs a use for nothing.
    await changeSpent(ready.bardic, 1);
    return true;
  },

  /**
   * GM side: put the roll back and give the use back. Only while nothing
   * else has changed that roll since: its total and formula must still be
   * what Cutting Words left.
   */
  async undo({ message, entryIndex, entry }) {
    const roll = getRolls(message)[entry.rollIndex];
    if (!roll || !entry.before || roll.total !== entry.after || roll.formula !== entry.afterFormula) return false;
    await restoreRoll(message, entry.rollIndex, entry.before, entryIndex, { refunded: true });
    const bardic = entry.itemUuid ? await fromUuid(entry.itemUuid) : null;
    if (bardic?.system?.uses) await changeSpent(bardic, -1);
    return true;
  },

  usedTooltip(entry) {
    const key = entry.refunded ? "Undone" : "Used";
    return game.i18n.format(`${I18N}.CuttingWords.${key}`, {
      name: entry.name, actor: entry.actorName ?? "", formula: entry.formula, result: entry.result,
      removed: entry.removed ?? entry.result
    });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.CuttingWords.Undo`, {
      name: entry.name, actor: entry.actorName ?? "", formula: entry.formula, result: entry.result,
      removed: entry.removed ?? entry.result
    });
  }
};

/**
 * Can this bard cut this roll? Shared by the button and the GM side.
 * @returns {{ feature: Item, bardic: Item, uses: number }|null}
 */
function readyToCut(actor, token, rollerToken, used, rollType) {
  const feature = actor.identifiedItems?.get(IDENTIFIER)?.first();
  if (!feature || cannotReact(actor) || !isHostile(token, rollerToken)) return null;
  // Once per roll for each bard (a damage card counts as one roll).
  const already = used.some(entry => entry.id === cuttingWords.id && entry.actorUuid === actor.uuid
    && (entry.rollType ?? "d20") === rollType && !entry.refunded);
  if (already) return null;
  const bardic = findLinkedItem(actor, feature, "bardic-inspiration");
  const uses = bardic?.system.uses?.value ?? 0;
  if (uses < 1) return null;
  return { feature, bardic, uses };
}

/** Is this a healing or temporary hit point roll? */
function isHealing(roll) {
  const type = roll?.options?.type;
  return !!type && type in (CONFIG.DND5E.healingTypes ?? {});
}

/** Index of the damage roll with the highest total, or -1. Healing doesn't count. */
function biggestDamage(rolls) {
  let best = -1;
  rolls.forEach((roll, index) => {
    if (!isDamage(roll) || isHealing(roll)) return;
    if (best === -1 || roll.total > rolls[best].total) best = index;
  });
  return best;
}

/** Immune to the Charmed condition (2014 rule). */
function immuneToCharm(actor) {
  return !!actor?.system?.traits?.ci?.value?.has?.("charmed");
}

/**
 * Can this user see whether the roll worked? Attacks follow dnd5e's Attack
 * Roll Visibility (players see hit or miss unless it is "none"), checks its
 * Challenge Visibility (dnd5e's shouldDisplayChallenge). GMs see both.
 */
function resultKnown(message) {
  if (game.user.isGM) return true;
  if (isAttackMessage(message)) return game.settings.get("dnd5e", "attackRollVisibility") !== "none";
  return message.shouldDisplayChallenge ?? true;
}

/** Did the roll fail, and can this user tell? Then 2024 Cutting Words has nothing to do. */
function visiblyFailed(message, roll) {
  const dc = rollTarget(roll);
  if (dc === null || !resultKnown(message)) return false;
  return roll.total < dc;
}
