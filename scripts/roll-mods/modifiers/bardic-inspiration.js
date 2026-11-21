import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { rollBonus, addBonusToRoll, sourceOf, rolledEntry, isSettledD20 } from "../rolls.js";
import { normalizeDie, searchFlagsForDie, dieFromText, dieFromScale, promptForDie } from "../dice.js";

// Bardic Inspiration (both rules): a button on the d20 rolls of a character holding the effect.
export const bardicInspiration = {
  id: "bardicInspiration",
  rules: ["modern", "legacy"],
  oncePerRoll: true,
  enabled: () => setting("bardicEnabled"),

  findSource(actor, { message } = {}) {
    // dnd5e already counted death saves and initiative
    if (message && isSettledD20(message)) return null;
    const effect = inspirationEffect(actor);
    return effect ? sourceOf(effect, game.i18n.format(`${I18N}.BardicInspiration.Use`, { name: escape(effect.name) })) : null;
  },

  /** Roll the die, add it to the roll and remove the effect. */
  async use({ message, rollIndex, actor, source: effect }) {
    const formula = await resolveDieFormula(effect, actor);
    // The player closed the "which die?" prompt
    if (!formula) return;

    const bonus = await rollBonus(formula, game.i18n.localize(`${I18N}.BardicInspiration.Flavor`));
    await addBonusToRoll(message, rollIndex, bonus, rolledEntry(this.id, effect, bonus, { formula }));
    // Removed after the roll is saved, so a failure never loses the die
    await effect.delete();
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.BardicInspiration.Used`, { name: escape(entry.name), formula: entry.formula, result: entry.result });
  }
};

/** The actor's active Bardic Inspiration effect, by the names in the bardicEffectNames setting. */
export function inspirationEffect(actor) {
  const names = setting("bardicEffectNames").split(",").map(name => name.trim().toLowerCase()).filter(Boolean);
  return actor.appliedEffects?.find(e => names.includes(e.name.toLowerCase()));
}

/** Which die this Bardic Inspiration uses: knownDie(), else ask the player. Null if cancelled. */
export async function resolveDieFormula(effect, actor) {
  return knownDie(effect, actor)
    ?? promptForDie(game.i18n.localize(`${I18N}.BardicInspiration.PromptTitle`));
}

/** From our flag, another module's, the bard's scale value, then the effect's text. */
export function knownDie(effect, actor) {
  return normalizeDie(effect.getFlag(MODULE_ID, "die"))
    ?? searchFlagsForDie(effect.flags)
    ?? dieFromOrigin(effect, actor)
    ?? dieFromText(effect.description)
    ?? dieFromText(effect.name);
}

/** effect.origin usually names the bard's feature item, which leads to the bard's "inspiration" scale value. */
function dieFromOrigin(effect, actor) {
  let origin = null;
  if (effect.origin) {
    try {
      origin = fromUuidSync(effect.origin);
    } catch {
      origin = null;
    }
  }

  // An item on the bard, an activity or effect inside one, the bard, or a bard who inspired themself
  const candidates = [origin?.actor, origin?.parent?.actor, origin instanceof Actor ? origin : null, actor];
  for (const bard of candidates) {
    const formula = dieFromScale(bard, "inspiration");
    if (formula) return formula;
  }
  return null;
}
