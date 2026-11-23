import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isDamageMessage, sourceOf } from "../rolls.js";
import { isMeleeWeaponHit, knownMiss, damageTargets, usedThisTurn } from "../damage-bonus.js";
import { TURN_FLAG, familyOn, payOptions, spellChoices, elementalOptions, pickCast, castOnHit, entryTooltip, spellItem } from "../smite-spells.js";

// The Smite icon (1.1.5, How and Why 7zzh): Divine Smite and the smite spells in one picker, dice into the hit's own roll.

export const divineSmite = {
  // The id stays from 0.4.0, so older entries keep their markers
  id: "divineSmite",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("divineSmiteEnabled") || familyOn("smite"),

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || knownMiss(message) || usedThisTurn(actor, TURN_FLAG)) return null;
    const choices = smiteChoices(actor, message);
    if (!choices.length) return null;
    const first = choices[0];
    const label = choices.length > 1
      ? game.i18n.format(`${I18N}.Smite.Use`, { names: escape(choices.map(choice => choice.item.name).join(", ")) })
      : game.i18n.format(`${I18N}.${first.divine ? "DivineSmite" : "Smite"}.${first.divine ? "Use" : "UseOne"}`, { name: escape(first.item.name) });
    return sourceOf(first.item, label);
  },

  async use({ message, rollIndex, actor, source }) {
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.DivineSmite.AlreadyUsed`, { name: source.name }));
      return;
    }
    const choices = smiteChoices(actor, message);
    if (!choices.length) return;
    const pick = await pickCast({
      title: game.i18n.localize(`${I18N}.Smite.Title`),
      icon: "fa-solid fa-sun",
      choices,
      unholy: targetIsUnholy(message),
      elemental: elementalOptions(actor)
    });
    if (!pick) return;
    await castOnHit(this.id, {
      message, rollIndex, actor, item: pick.choice.item, option: pick.option, unholy: pick.unholy, elemental: pick.elemental
    });
  },

  usedTooltip: entryTooltip
};

/** Divine Smite with a way to pay, then each smite spell the paladin can cast. Melee hits only. */
function smiteChoices(actor, message) {
  if (!isMeleeWeaponHit(message)) return [];
  const list = [];
  // Skips the copy a Cast activity keeps of the spell
  const spell = setting("divineSmiteEnabled") ? spellItem(actor, "divine-smite") : null;
  if (spell) {
    // Paladin's Smite gives the spell its own use
    const options = payOptions(actor, spell, game.i18n.localize(`${I18N}.DivineSmite.Free`));
    if (options.length) list.push({ key: "divine-smite", item: spell, divine: true, options, ends: null });
  }
  return [...list, ...spellChoices(actor, message, "smite")];
}

/** Is a target of this hit a Fiend or an Undead? Ticks the box for the player. */
function targetIsUnholy(message) {
  return damageTargets(message).some(target => ["fiend", "undead"].includes(target.system?.details?.type?.value));
}
