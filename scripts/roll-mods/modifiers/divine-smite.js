import { I18N } from "../../constants.js";
import { setting } from "../../util.js";
import { isDamageMessage, addRollToMessage, sourceOf, rolledEntry } from "../rolls.js";
import { rollExtraDamage, isMeleeWeaponHit, knownMiss, damageTargets, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";

// Divine Smite (paladin, 2024): a level 1 spell cast after a melee hit. 2d8 radiant, +1d8 per slot
// level above 1st, +1d8 against a Fiend or Undead. The button adds it to the weapon's damage roll,
// so a critical hit doubles it, and spends the chosen slot.

/** A Bonus Action spell: once per turn in combat. */
const TURN_FLAG = "divineSmiteTurn";

export const divineSmite = {
  id: "divineSmite",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("divineSmiteEnabled"),

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !isMeleeWeaponHit(message) || knownMiss(message)) return null;
    const spell = actor.identifiedItems?.get("divine-smite")?.first();
    if (!spell || usedThisTurn(actor, TURN_FLAG)) return null;
    if (!smiteOptions(actor, spell).length) return null;
    return sourceOf(spell, game.i18n.format(`${I18N}.DivineSmite.Use`, { name: spell.name }));
  },

  async use({ message, rollIndex, actor, source: spell }) {
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.DivineSmite.AlreadyUsed`, { name: spell.name }));
      return;
    }
    const choice = await pickSmite(spell, smiteOptions(actor, spell), targetIsUnholy(message));
    if (!choice) return;

    const roll = await rollExtraDamage(actor, message, rollIndex, `${smiteDice(choice.option.level, choice.unholy)}d8`, {
      type: "radiant", flavor: spell.name
    });
    await addRollToMessage(message, roll, rolledEntry(this.id, spell, roll, { slot: choice.option.label }));

    // Spent after the roll is saved, so a failure never costs a slot
    await choice.option.spend();
    await markUsedThisTurn(actor, TURN_FLAG);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.DivineSmite.Used`, {
      name: entry.name, formula: entry.formula, result: entry.result, slot: entry.slot ?? ""
    });
  }
};

/** 2d8 at level 1, +1d8 per level above, +1d8 against a Fiend or Undead. */
function smiteDice(level, unholy) {
  return 2 + (level - 1) + (unholy ? 1 : 0);
}

/**
 * Every way to pay for a smite now, as { key, level, label, spend }: the free Paladin's Smite use,
 * each spell slot level with a slot left, and Pact Magic.
 */
function smiteOptions(actor, spell) {
  const options = [];

  // Paladin's Smite gives the spell its own use
  const uses = spell.system.uses;
  if (uses?.max && uses.value > 0) {
    options.push({
      key: "free",
      level: spell.system.level || 1,
      label: game.i18n.localize(`${I18N}.DivineSmite.Free`),
      spend: () => spell.update({ "system.uses.spent": (uses.spent ?? 0) + 1 })
    });
  }

  const spells = actor.system.spells ?? {};
  for (let level = 1; level <= 9; level++) {
    const slot = spells[`spell${level}`];
    if (!(slot?.value > 0)) continue;
    options.push({
      key: `spell${level}`,
      level,
      label: game.i18n.format(`${I18N}.DivineSmite.Slot`, { level, left: slot.value }),
      spend: () => actor.update({ [`system.spells.spell${level}.value`]: slot.value - 1 })
    });
  }

  const pact = spells.pact;
  if (pact?.value > 0 && pact.level > 0) {
    options.push({
      key: "pact",
      level: pact.level,
      label: game.i18n.format(`${I18N}.DivineSmite.Pact`, { level: pact.level, left: pact.value }),
      spend: () => actor.update({ "system.spells.pact.value": pact.value - 1 })
    });
  }
  return options;
}

/** Is a target of this hit a Fiend or an Undead? Ticks the box for the player. */
function targetIsUnholy(message) {
  return damageTargets(message).some(target => ["fiend", "undead"].includes(target.system?.details?.type?.value));
}

/** Ask which slot to use, showing the dice each would roll. Returns { option, unholy }, or null. */
async function pickSmite(spell, options, unholy) {
  const { DialogV2 } = foundry.applications.api;
  const rows = options.map((option, index) => `<label class="crowleys-qol-strike">
      <input type="radio" name="slot" value="${option.key}" data-level="${option.level}" ${index === 0 ? "checked" : ""}>
      <span>${option.label}</span>
      <span class="crowleys-qol-strike-cost" data-dice></span>
    </label>`).join("");
  const content = `<p>${game.i18n.localize(`${I18N}.DivineSmite.Pick`)}</p>
    <div class="crowleys-qol-strikes">${rows}</div>
    <label class="crowleys-qol-strike"><input type="checkbox" name="unholy" ${unholy ? "checked" : ""}>
      <span>${game.i18n.localize(`${I18N}.DivineSmite.Unholy`)}</span></label>`;

  const result = await DialogV2.wait({
    window: { title: spell.name, icon: "fa-solid fa-sun" },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog.element;
      const box = root.querySelector('input[name="unholy"]');
      // Each slot's dice follow the Fiend or Undead box
      const update = () => {
        for (const radio of root.querySelectorAll('input[name="slot"]')) {
          radio.closest("label").querySelector("[data-dice]").textContent = `${smiteDice(Number(radio.dataset.level), box.checked)}d8`;
        }
      };
      box.addEventListener("change", update);
      update();
    },
    buttons: [
      {
        action: "smite",
        label: game.i18n.localize(`${I18N}.DivineSmite.Confirm`),
        icon: "fa-solid fa-sun",
        default: true,
        callback: (event, button) => ({
          key: button.form.querySelector('input[name="slot"]:checked')?.value,
          unholy: button.form.querySelector('input[name="unholy"]').checked
        })
      },
      { action: "cancel", label: game.i18n.localize(`${I18N}.CunningStrike.Cancel`) }
    ]
  });
  const option = options.find(entry => entry.key === result?.key);
  return option ? { option, unholy: !!result.unholy } : null;
}
