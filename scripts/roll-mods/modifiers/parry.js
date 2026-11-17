import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { getUsedEntries, isAttackMessage, resultKnown, misses, sourceOf } from "../rolls.js";
import { reactorsAmongTargets, targetIndexesOf, changeTargetAC, restoreTargetAC, cannotReact } from "../reactions.js";
import { shownChange } from "./shield.js";

// Parry (monster feature, both rules), a reaction on a melee attack (How and Why 7zc). The monster
// adds its Proficiency Bonus (2024) or a flat number (2014) to AC against that attack. The item only
// rolls the number, so the GM side raises the saved AC like Shield. Undo puts it back.

/** Shared with the Battle Master's Parry maneuver, which isParryItem() skips. */
const IDENTIFIER = "parry";

/** The 2014 SRD item has no formula, only this number in its text. */
const FALLBACK = 2;

export const parry = {
  id: "parry",
  rollTypes: ["d20"],
  rules: ["modern", "legacy"],
  enabled: () => setting("parryEnabled"),

  /** Melee attack rolls with saved targets. Runs on the GM's side too. */
  appliesTo(message) {
    return isAttackMessage(message) && (message.system?.targets?.length ?? 0) > 0 && isMelee(message);
  },

  findSources({ message, roll, user, used }) {
    const known = resultKnown(user);
    // A Critical Hit hits whatever the AC
    if (known && roll?.isCritical) return [];
    const sources = [];
    for (const { actor, indexes } of reactorsAmongTargets(message, user, actor => !!parryFeature(actor))) {
      if (alreadyParried(actor, used)) continue;
      const feature = parryFeature(actor);
      const bonus = parryBonus(actor, feature);
      if (!bonus) continue;
      const targets = indexes.map(index => message.system.targets[index]).filter(target => Number.isFinite(target?.ac));
      if (!targets.length) continue;
      if (known && targets.every(target => misses(roll, target.ac))) continue;
      const ac = targets[0].ac;
      const label = game.i18n.format(`${I18N}.Parry.Use`, {
        name: escape(feature.name), actor: escape(actor.name), bonus, ac, after: ac + bonus
      });
      sources.push({ actor, source: sourceOf(feature, label) });
    }
    return sources;
  },

  /** GM side: check again and raise the monster's saved AC on the attack. */
  async apply({ message, actor, source }) {
    if (source.system?.identifier !== IDENTIFIER || !isParryItem(source)) return false;
    if (cannotReact(actor) || alreadyParried(actor, getUsedEntries(message))) return false;
    const bonus = parryBonus(actor, source);
    if (!bonus) return false;
    const indexes = targetIndexesOf(message, actor);
    if (!indexes.length) return false;
    const entry = await changeTargetAC(message, indexes, bonus, {
      id: this.id,
      name: source.name,
      img: source.img,
      text: `+${bonus}`,
      rollType: "d20",
      actorUuid: actor.uuid,
      actorName: actor.name,
      bonus,
      refundable: true,
      refunded: false
    });
    return !!entry;
  },

  /** GM side: put the AC back. Refused once something else changed it. */
  undo({ message, entryIndex, entry }) {
    return restoreTargetAC(message, entryIndex, entry);
  },

  usedTooltip(entry) {
    return tooltip("Used", entry);
  },

  refundTooltip(entry) {
    return tooltip("Undo", entry);
  },

  refusedText(source) {
    return game.i18n.format(`${I18N}.Parry.Refused`, { name: source.name });
  }
};

/** Hover text, with the AC numbers only for those allowed to see them. */
function tooltip(kind, entry) {
  const data = { name: escape(entry.name), actor: escape(entry.actorName), bonus: entry.bonus ?? "" };
  if (entry.refunded) return game.i18n.format(`${I18N}.Parry.Undone`, data);
  const change = shownChange(entry);
  if (change) return game.i18n.format(`${I18N}.Parry.${kind}`, { ...data, before: change.before, after: change.after });
  return game.i18n.format(`${I18N}.Parry.${kind}NoAC`, data);
}

/** Read from the activity's action type (mwak or msak), since monster natural weapons aren't simpleM or martialM. */
function isMelee(message) {
  const activity = message.getAssociatedActivity?.();
  const mode = message.system?.mode ?? "";
  if (mode === "ranged" || mode.startsWith("thrown")) return false;
  const type = activity?.getActionType?.(mode) ?? activity?.actionType ?? "";
  return type.startsWith("m");
}

function alreadyParried(actor, used) {
  return used.some(entry => entry.id === parry.id && entry.actorUuid === actor.uuid && !entry.refunded);
}

function parryFeature(actor) {
  return [...(actor.identifiedItems?.get(IDENTIFIER) ?? [])].find(isParryItem) ?? null;
}

/** The Battle Master's maneuver is a class feature with a heal activity. */
function isParryItem(item) {
  if (item.type !== "feat") return false;
  if (item.system.type?.value === "class" || item.system.type?.subtype === "maneuver") return false;
  return !item.system.activities?.some?.(activity => activity.type === "heal");
}

/** The AC bonus: the activity's roll formula (2024: @prof), else "adds N to its AC" in the description, else 2. */
function parryBonus(actor, feature) {
  const formula = feature.system.activities?.find?.(each => each.roll?.formula)?.roll?.formula;
  if (formula) {
    try {
      const roll = new Roll(formula, actor.getRollData());
      if (roll.isDeterministic) {
        const total = roll.evaluateSync().total;
        if (Number.isFinite(total) && total > 0) return total;
      }
    } catch (err) {
      console.warn(`${MODULE_ID} | Parry: could not read the bonus formula "${formula}"`, err);
    }
  }
  const text = feature.system.description?.value ?? "";
  const match = text.match(/adds\s+(\d+)\s+to\s+its\s+AC/i);
  return match ? Number(match[1]) : FALLBACK;
}
