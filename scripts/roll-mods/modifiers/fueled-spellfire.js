import { I18N } from "../../constants.js";
import { setting, escape, pickOption } from "../../util.js";
import { getRolls, isDamageMessage, isDamage, isHealing, addRollToMessage, rolledEntry, sourceOf } from "../rolls.js";
import { featureItem } from "../items.js";
import { knownMiss, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";
import { inheritFeatureResist } from "../damage-dice.js";
import { hitDiceOptions, parseDice, canSpend, diceFormula, spendHitDice } from "../hit-dice.js";

// Fueled Spellfire (Spellfire Adept feat, Heroes of Faerûn, 1.2.5): up to two Hit Dice onto a spell's Radiant damage, once per turn.

const IDENTIFIER = "spellfire-adept";
const TURN_FLAG = "fueledSpellfireTurn";

export const fueledSpellfire = {
  id: "fueledSpellfire",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("fueledSpellfireEnabled"),

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || message.getAssociatedItem?.()?.type !== "spell" || knownMiss(message)) return null;
    const feature = featureItem(actor, IDENTIFIER);
    if (!feature || radiantIndex(message) === -1 || usedThisTurn(actor, TURN_FLAG) || !hitDiceOptions(actor, 1).length) return null;
    return sourceOf(feature, game.i18n.format(`${I18N}.FueledSpellfire.Use`, { name: escape(feature.name) }));
  },

  async use({ message, actor, source: feature }) {
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.FueledSpellfire.AlreadyUsed`, { name: feature.name }));
      return;
    }
    const options = hitDiceOptions(actor, 2);
    const picked = options.length === 1 ? options[0].value : await pickOption({
      title: feature.name, icon: "fa-fire", options, confirm: game.i18n.localize(`${I18N}.FueledSpellfire.Confirm`),
      intro: game.i18n.localize(`${I18N}.FueledSpellfire.Pick`)
    });
    const dice = parseDice(picked, 2);
    const index = radiantIndex(message);
    if (!dice || index === -1) return;
    // Another browser may have spent a die since the picker opened
    if (!canSpend(actor, dice)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.FueledSpellfire.NoDice`, { name: feature.name }));
      return;
    }

    // Hit Dice aren't the spell's dice, so a Critical Hit doesn't double them
    const properties = [...(getRolls(message)[index].options?.properties ?? [])];
    const roll = new CONFIG.Dice.DamageRoll(diceFormula(dice), {}, { type: "radiant", types: ["radiant"], properties });
    // Searing Spellfire, on the same feat, lets these dice ignore Radiant resistance too
    inheritFeatureResist(actor, roll);
    await roll.evaluate();
    for (const term of roll.terms) term.options.flavor ??= feature.name;
    await addRollToMessage(message, roll, rolledEntry(this.id, feature, roll));
    // Spent after the roll is saved, so a failure never costs a die
    await spendHitDice(actor, dice);
    await markUsedThisTurn(actor, TURN_FLAG);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.FueledSpellfire.Used`, { name: escape(entry.name), formula: entry.formula, result: entry.result });
  }
};

/** The first Radiant damage roll on the card, or -1. */
function radiantIndex(message) {
  return getRolls(message).findIndex(roll => isDamage(roll) && !isHealing(roll)
    && (roll.options?.type === "radiant" || roll.options?.types?.includes?.("radiant")));
}
