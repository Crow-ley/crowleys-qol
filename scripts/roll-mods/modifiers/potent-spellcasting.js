import { setting } from "../../util.js";
import { rulesVersion } from "../rolls.js";

// Potent Spellcasting (cleric and druid, 2024; How and Why 7z): the Wisdom modifier on damage from
// the class's cantrips, which the PHB items leave to the player. advantage.js adds it as a damage
// part from dnd5e.preRollDamageV2, with a chip in the damage dialog.

/** Class identifier to the identifier of its Potent Spellcasting item. */
const POTENT = {
  cleric: "blessed-strikes-potent-spellcasting",
  druid: "elemental-fury-potent-spellcasting"
};

/** The reason for this activity's damage roll, as a list of zero or one. */
export function potentReasons(activity) {
  if (!setting("potentSpellcastingEnabled") || rulesVersion() !== "modern") return [];
  const item = activity?.item;
  const actor = activity?.actor;
  if (!actor || item?.type !== "spell" || item.system.level !== 0) return [];

  // The class the cantrip came from, as dnd5e resolves it
  const identifier = POTENT[item.system.classIdentifier];
  const feature = identifier ? actor.identifiedItems?.get(identifier)?.first() : null;
  const mod = actor.system.abilities?.wis?.mod;
  if (!feature || !Number.isFinite(mod) || mod === 0) return [];

  return [{ key: "potent", who: "potent", mode: 0, part: "@abilities.wis.mod", bonus: mod, feature: feature.name }];
}
