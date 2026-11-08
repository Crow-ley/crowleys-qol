import { MODULE_ID, I18N } from "../../constants.js";
import { isDamageMessage, addRollToMessage } from "../rolls.js";
import { rollExtraDamage, isMeleeWeaponHit, knownMiss, damageTargets, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";

/**
 * DIVINE SMITE (paladin, 2024 rules)
 *
 * In the 2024 rules Divine Smite is a level 1 spell, cast as a Bonus Action
 * right after hitting with a melee weapon or an Unarmed Strike: 2d8 radiant,
 * +1d8 per slot level above 1st, +1d8 against a Fiend or Undead. Paladin's
 * Smite lets the paladin cast it once per Long Rest without a slot.
 *
 * dnd5e posts the spell as its own damage card. This button adds the
 * radiant damage to the weapon's damage roll instead, so it is doubled on a
 * critical hit with the weapon, and spends the chosen slot.
 */

/** A Bonus Action spell: once per turn in combat. */
const TURN_FLAG = "divineSmiteTurn";

export const divineSmite = {
  id: "divineSmite",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return game.settings.get(MODULE_ID, "divineSmiteEnabled");
  },

  /** The paladin's Divine Smite spell, if this is a melee hit and something can pay for it. */
  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !isMeleeWeaponHit(message) || knownMiss(message)) return null;
    const spell = actor.identifiedItems?.get("divine-smite")?.first();
    if (!spell || usedThisTurn(actor, TURN_FLAG)) return null;
    if (!smiteOptions(actor, spell).length) return null;

    return {
      uuid: spell.uuid,
      name: spell.name,
      img: spell.img,
      label: game.i18n.format(`${I18N}.DivineSmite.Use`, { name: spell.name })
    };
  },

  /** Pick a slot, roll the radiant damage onto the weapon roll, then spend the slot. */
  async use({ message, rollIndex, actor, source: spell }) {
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.DivineSmite.AlreadyUsed`, { name: spell.name }));
      return;
    }
    const choice = await pickSmite(spell, smiteOptions(actor, spell), targetIsUnholy(message));
    if (!choice) return; // closed or cancelled

    // 2d8 at level 1, +1d8 per level above, +1d8 against a Fiend or Undead.
    const dice = 2 + (choice.option.level - 1) + (choice.unholy ? 1 : 0);
    const roll = await rollExtraDamage(actor, message, rollIndex, `${dice}d8`, {
      type: "radiant",
      flavor: spell.name
    });
    await addRollToMessage(message, roll, {
      id: this.id,
      name: spell.name,
      img: spell.img,
      text: `+${roll.total}`,
      formula: roll.formula,
      result: roll.total,
      slot: choice.option.label
    });

    // Spent after the roll is saved, so a failure never costs a slot.
    await choice.option.spend();
    await markUsedThisTurn(actor, TURN_FLAG);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.DivineSmite.Used`, {
      name: entry.name,
      formula: entry.formula,
      result: entry.result,
      slot: entry.slot ?? ""
    });
  }
};

/**
 * Every way the paladin can pay for a smite right now: the free Paladin's
 * Smite use, each spell slot level with a slot left, and Pact Magic slots.
 * @returns {{ key: string, level: number, label: string, spend: Function }[]}
 */
function smiteOptions(actor, spell) {
  const options = [];

  // Paladin's Smite gives the spell its own use that recovers on a Long Rest.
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

/** Is a target of this hit a Fiend or an Undead? Used to tick the box for the player. */
function targetIsUnholy(message) {
  return damageTargets(message).some(target => ["fiend", "undead"].includes(target.system?.details?.type?.value));
}

/**
 * Ask which slot to use, with the damage each would do.
 * @returns {Promise<{ option: object, unholy: boolean }|null>}
 */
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
      // Show each slot's dice, updated when the Fiend or Undead box changes.
      const update = () => {
        for (const radio of root.querySelectorAll('input[name="slot"]')) {
          const dice = 2 + (Number(radio.dataset.level) - 1) + (box.checked ? 1 : 0);
          radio.closest("label").querySelector("[data-dice]").textContent = `${dice}d8`;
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
