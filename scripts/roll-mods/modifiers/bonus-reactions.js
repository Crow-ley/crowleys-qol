import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard, pickOption } from "../../util.js";
import {
  getUsedEntries, isSavingThrow, isAbilityCheck, isSettledD20, rollTarget, visiblyPassed, rollBonus, addBonusToRoll, sourceOf, rolledEntry
} from "../rolls.js";
import { featureItem, changeSpent } from "../items.js";
import { magicalSource, aboutStatus } from "../advantage.js";
import { hitDiceOptions, parseDice, canSpend, diceFormula, spendHitDice } from "../hit-dice.js";
import { rollerOf, reactorsNear, nearestToken, inReach, offeredTo, cannotReact } from "../reactions.js";

// Reactions that add a bonus to a failed check or save (1.2.5, How and Why 7zzr).

const STEEL_FLAG = "steelYourselfUsed";

/** Uses left on the feature's own item. */
const itemUses = feature => feature.system?.uses?.value ?? 0;
const spendItem = feature => changeSpent(feature, 1);

function make(spec) {
  const reaction = {
    id: spec.id,
    rollTypes: ["d20"],
    rules: spec.rules ?? ["modern"],
    enabled: () => setting(spec.setting),

    /** Runs on the GM's side too. */
    appliesTo(message) {
      const kind = isSavingThrow(message) || (spec.checks && isAbilityCheck(message));
      return !!kind && !isSettledD20(message) && (!spec.applies || spec.applies(message));
    },

    findSources({ message, roll, user, used }) {
      if (visiblyPassed(message, roll, user)) return [];
      const roller = rollerOf(message);
      const sources = [];
      const add = actor => {
        const feature = ready(actor);
        if (!feature || taken(used, actor)) return;
        const data = { name: escape(feature.name), actor: escape(actor.name), uses: (spec.uses ?? itemUses)(feature), bonus: spec.shown?.(actor) ?? "" };
        sources.push({ actor, source: sourceOf(feature, game.i18n.format(`${I18N}.BonusReactions.${spec.id}.Use`, data)) });
      };
      if (roller.actor && offeredTo(roller.actor, user)) add(roller.actor);
      if (spec.range && roller.token) {
        for (const { actor } of reactorsNear(roller.token, user, spec.range, actor => actor !== roller.actor && !!featureItem(actor, spec.identifier))) add(actor);
      }
      return sources;
    },

    prepare: spec.prepare,

    /** GM side: check again, roll the bonus onto the failed roll, then spend. */
    async apply({ message, rollIndex, roll, actor, source, data }) {
      const feature = ready(actor);
      if (!feature || feature.uuid !== source.uuid) return false;
      // A roll with no DC counts as failed, as for Indomitable
      const dc = rollTarget(roll);
      if (dc !== null && roll.total >= dc) return false;
      if (roll.options?.[MODULE_ID]?.autoFail?.forced || taken(getUsedEntries(message), actor)) return false;
      const roller = rollerOf(message);
      const own = roller.actor?.uuid === actor.uuid;
      const near = !own && spec.range && roller.token ? nearestToken(actor, roller.token) : null;
      if (!own && !(near && inReach(near.feet, spec.range))) return false;
      const formula = spec.formula(actor, data);
      if (!formula) return false;

      const bonus = await rollBonus(formula, feature.name);
      await addBonusToRoll(message, rollIndex, bonus, rolledEntry(spec.id, feature, bonus, {
        rollType: "d20", actorUuid: actor.uuid, actorName: actor.name
      }));
      // Spent after the roll is saved, so a failure never costs a use
      await (spec.spend ?? spendItem)(feature, actor, data);
      return true;
    },

    usedTooltip(entry) {
      return game.i18n.format(`${I18N}.BonusReactions.Used`, {
        name: escape(entry.name), actor: escape(entry.actorName ?? ""), formula: entry.formula, result: entry.result
      });
    },

    refusedText(source) {
      return game.i18n.format(`${I18N}.BonusReactions.Refused`, { name: source.name });
    }
  };

  /** The feature when this creature can use it now, else null. */
  function ready(actor) {
    const feature = featureItem(actor, spec.identifier);
    if (!feature || cannotReact(actor) || (spec.has && !spec.has(feature))) return null;
    return (spec.uses ?? itemUses)(feature) >= 1 ? feature : null;
  }

  /** Each creature adds its bonus once per roll. */
  function taken(used, actor) {
    return used.some(entry => entry.id === spec.id && entry.actorUuid === actor.uuid);
  }

  return reaction;
}

/** Artificer 7: the Intelligence modifier (minimum +1) on a failed check or save within 30 ft. */
export const flashOfGenius = make({
  id: "flashOfGenius", identifier: "flash-of-genius", setting: "flashOfGeniusEnabled", checks: true, range: 30,
  shown: intBonus,
  formula: actor => String(intBonus(actor))
});

/** Arcane Omens (origin feat): 1d4 on a failed save within 30 ft. */
export const arcaneOmens = make({
  id: "arcaneOmens", identifier: "arcane-omens", setting: "arcaneOmensEnabled", range: 30,
  formula: () => "1d4"
});

/** Spell Resistant (feat): 1d6 on the creature's own failed save against a spell or a Magical item. */
export const spellResistant = make({
  id: "spellResistant", identifier: "spell-resistant", setting: "spellResistantEnabled",
  applies: message => !!magicalSource(message),
  formula: () => "1d6"
});

/** Steel Yourself (Survivor feat): the proficiency bonus on the creature's own failed save against Charmed or Frightened, once per Long Rest. */
export const steelYourself = make({
  id: "steelYourself", identifier: "survivor", setting: "steelYourselfEnabled",
  applies: message => {
    const actor = rollerOf(message).actor;
    return !!actor && !!aboutStatus(actor, message, ["charmed", "frightened"]);
  },
  has: feature => [...(feature.system?.activities ?? [])].some(activity => /steel/i.test(activity.name ?? "")),
  uses: feature => (feature.getFlag(MODULE_ID, STEEL_FLAG) ? 0 : 1),
  spend: feature => feature.setFlag(MODULE_ID, STEEL_FLAG, true),
  shown: actor => actor.system.attributes?.prof ?? 0,
  formula: actor => (actor.system.attributes?.prof > 0 ? String(actor.system.attributes.prof) : null)
});

/** Sustained Symbiosis (Symbiotic Being): spend a Hit Die and add it to the creature's own failed save. */
export const sustainedSymbiosis = make({
  id: "sustainedSymbiosis", identifier: "symbiotic-being", setting: "sustainedSymbiosisEnabled",
  has: feature => hitDiceOptions(feature.actor, 1).length > 0,
  async prepare({ actor, source }) {
    const options = hitDiceOptions(actor, 1);
    if (options.length < 2) return options.length ? { dice: options[0].value } : null;
    const dice = await pickOption({
      title: source.name, icon: "fa-dice-d20", options, confirm: game.i18n.localize(`${I18N}.BonusReactions.Spend`),
      intro: game.i18n.localize(`${I18N}.BonusReactions.PickDie`)
    });
    return dice ? { dice } : null;
  },
  formula: (actor, data) => {
    const dice = parseDice(data?.dice, 1);
    return dice && canSpend(actor, dice) ? diceFormula(dice) : null;
  },
  async spend(feature, actor, data) {
    await spendHitDice(actor, parseDice(data.dice, 1));
    await changeSpent(feature, 1);
  }
});

function intBonus(actor) {
  return Math.max(1, actor.system.abilities?.int?.mod ?? 0);
}

/** Steel Yourself comes back on a Long Rest. restCompleted fires on the browser that ran the rest, which owns the actor. */
export function initBonusReactions() {
  Hooks.on("dnd5e.restCompleted", guard("Steel Yourself after a rest", (actor, result) => {
    if (!result?.longRest || !actor?.isOwner) return;
    const feature = featureItem(actor, "survivor");
    if (feature?.getFlag(MODULE_ID, STEEL_FLAG)) return feature.setFlag(MODULE_ID, STEEL_FLAG, false);
  }));
}
