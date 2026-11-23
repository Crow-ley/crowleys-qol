import { I18N } from "../../constants.js";
import { escape } from "../../util.js";
import { isDamageMessage, sourceOf } from "../rolls.js";
import { knownMiss, usedThisTurn } from "../damage-bonus.js";
import { TURN_FLAG, familyOn, spellChoices, pickCast, castOnHit, entryTooltip } from "../smite-spells.js";

// The ranger's strike spells (1.1.5, How and Why 7zzh): Hail of Thorns and Ensnaring Strike from their own icon.

export const strikeSpell = {
  id: "strikeSpell",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => familyOn("strike"),

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || knownMiss(message) || usedThisTurn(actor, TURN_FLAG)) return null;
    const choices = spellChoices(actor, message, "strike");
    if (!choices.length) return null;
    return sourceOf(choices[0].item, game.i18n.format(`${I18N}.StrikeSpells.Use`, { names: escape(choices.map(choice => choice.item.name).join(", ")) }));
  },

  async use({ message, rollIndex, actor, source }) {
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.DivineSmite.AlreadyUsed`, { name: source.name }));
      return;
    }
    const choices = spellChoices(actor, message, "strike");
    if (!choices.length) return;
    const pick = await pickCast({ title: game.i18n.localize(`${I18N}.StrikeSpells.Title`), icon: "fa-solid fa-leaf", choices });
    if (pick) await castOnHit(this.id, { message, rollIndex, actor, item: pick.choice.item, option: pick.option });
  },

  usedTooltip: entryTooltip
};
