import { MODULE_ID } from "../../constants.js";
import { rulesVersion } from "../rolls.js";

/**
 * POTENT SPELLCASTING (cleric and druid, 2024 rules, 0.9.14)
 *
 * Adds the Wisdom modifier to damage from the class's cantrips. The PHB
 * items leave it to the player (the cleric's note says to type it into the
 * damage bonus, the druid's says it is not automated). advantage.js calls
 * potentReasons() from dnd5e.preRollDamageV2 and adds the result as a damage
 * part, with a chip in the damage dialog that turns it off for one roll.
 */

/** Class identifier to the identifier of its Potent Spellcasting item. */
const POTENT = {
  cleric: "blessed-strikes-potent-spellcasting",
  druid: "elemental-fury-potent-spellcasting"
};

/**
 * The reason for this damage roll, as a list of zero or one.
 * @param {Activity} activity  The activity rolling damage.
 */
export function potentReasons(activity) {
  if (!game.settings.get(MODULE_ID, "potentSpellcastingEnabled") || rulesVersion() !== "modern") return [];
  const item = activity?.item;
  const actor = activity?.actor;
  if (!actor || item?.type !== "spell" || item.system.level !== 0) return [];

  // The class the cantrip came from, as dnd5e resolves it.
  const identifier = POTENT[item.system.classIdentifier];
  const feature = identifier ? actor.identifiedItems?.get(identifier)?.first() : null;
  const mod = actor.system.abilities?.wis?.mod;
  if (!feature || !Number.isFinite(mod) || mod === 0) return [];

  return [{
    key: "potent", who: "potent", mode: 0,
    part: "@abilities.wis.mod", bonus: mod, feature: feature.name
  }];
}
