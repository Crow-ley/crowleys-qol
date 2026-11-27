import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, pickOption } from "../../util.js";
import { getUsedEntries, isAttackMessage, isAbilityCheck, isSavingThrow, isSettledD20, rollModeIntoD20, sourceOf } from "../rolls.js";
import { featureItem, changeSpent } from "../items.js";
import { rollerOf, reactorsNear, nearestToken, inReach, offeredTo, cannotReact } from "../reactions.js";

// Divination Adept (feat, 1.2.5): Prescient Intervention gives a D20 Test within 60 ft Advantage or Disadvantage. After the roll, so only with lateAdvantage.

const IDENTIFIER = "divination-adept";
const RANGE = 60;

export const prescientIntervention = {
  id: "prescientIntervention",
  rollTypes: ["d20"],
  rules: ["modern"],
  enabled: () => setting("lateAdvantage") && setting("divinationAdeptEnabled"),

  appliesTo(message) {
    return (isAttackMessage(message) || isAbilityCheck(message) || isSavingThrow(message)) && !isSettledD20(message);
  },

  findSources({ message, user, used }) {
    if (taken(used)) return [];
    const roller = rollerOf(message);
    const sources = [];
    const add = actor => {
      const feature = ready(actor);
      if (feature) sources.push({ actor, source: sourceOf(feature, game.i18n.format(`${I18N}.Prescient.Use`, { name: escape(feature.name), actor: escape(actor.name) })) });
    };
    if (roller.actor && offeredTo(roller.actor, user)) add(roller.actor);
    if (roller.token) for (const { actor } of reactorsNear(roller.token, user, RANGE, actor => actor !== roller.actor && !!ready(actor))) add(actor);
    return sources;
  },

  async prepare({ source }) {
    const mode = await pickOption({
      title: source.name, icon: "fa-eye", confirm: game.i18n.localize(`${I18N}.Prescient.Confirm`),
      options: [
        { value: 1, label: game.i18n.localize(`${I18N}.Prescient.Advantage`) },
        { value: -1, label: game.i18n.localize(`${I18N}.Prescient.Disadvantage`) }
      ]
    });
    return mode === null ? null : { mode };
  },

  /** GM side: check again, add the second d20, then spend the use. */
  async apply({ message, rollIndex, roll, actor, source, data }) {
    const mode = Number(data.mode);
    if ((mode !== 1 && mode !== -1) || roll.options?.[MODULE_ID]?.autoFail?.forced) return false;
    const feature = ready(actor);
    if (!feature || feature.uuid !== source.uuid || taken(getUsedEntries(message))) return false;
    const roller = rollerOf(message);
    const own = roller.actor?.uuid === actor.uuid;
    const near = !own && roller.token ? nearestToken(actor, roller.token) : null;
    if (!own && !(near && inReach(near.feet, RANGE))) return false;

    const info = await rollModeIntoD20(message, rollIndex, mode, info => ({
      id: this.id,
      name: feature.name,
      img: feature.img,
      text: mode > 0 ? "+adv" : "+dis",
      mode,
      ...info,
      rollType: "d20",
      actorUuid: actor.uuid,
      actorName: actor.name
    }));
    // The roll already had that mode: nothing changed, nothing spent
    if (!info) return false;
    await changeSpent(feature, 1);
    return true;
  },

  usedTooltip(entry) {
    const key = entry.cancelled ? "UsedCancelled" : entry.mode > 0 ? "UsedAdvantage" : "UsedDisadvantage";
    return game.i18n.format(`${I18N}.Prescient.${key}`, {
      name: escape(entry.name), actor: escape(entry.actorName ?? ""), previous: entry.previous, rolled: entry.rolled, kept: entry.kept
    });
  },

  refusedText(source) {
    return game.i18n.format(`${I18N}.Prescient.Refused`, { name: source.name });
  }
};

function ready(actor) {
  const feature = featureItem(actor, IDENTIFIER);
  if (!feature || cannotReact(actor)) return null;
  return (feature.system.uses?.value ?? 0) >= 1 ? feature : null;
}

/** One Prescient Intervention per roll. */
function taken(used) {
  return used.some(entry => entry.id === prescientIntervention.id);
}
