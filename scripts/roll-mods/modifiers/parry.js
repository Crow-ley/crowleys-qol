import { MODULE_ID, I18N } from "../../constants.js";
import { getUsedEntries, isAttackMessage } from "../rolls.js";
import { reactorsAmongTargets, targetIndexesOf, changeTargetAC, restoreTargetAC, cannotReact } from "../reactions.js";
import { attackVisibility, resultKnown, misses } from "./shield.js";

/**
 * PARRY (monster feature, both rules), a reaction on a melee attack (0.9.17)
 *
 * 2024: "hit by a melee attack roll while holding a weapon", the monster adds
 * its Proficiency Bonus to AC against that attack. 2014 (SRD): it adds a flat
 * number, usually 2, against one melee attack that would hit it.
 * The Monster Manual item's activity rolls that number as "Bonus AC", but
 * nothing adds it to the attack, so the card still says hit.
 *
 * Who gets the button follows reactorsAmongTargets(): the GM for monsters no
 * player owns, a player for monsters they own. The GM side raises the
 * monster's saved AC on the attack with changeTargetAC(), like Shield.
 * Holding a weapon and seeing the attacker are left to the GM (the owner's
 * choice). Undo puts the AC back, since nothing was spent.
 *
 * Visibility is Shield's: no button on a miss or a Critical Hit the user can
 * see, and a button on every melee attack when they can't. See How and Why 7zc.
 */

/** The feature's identifier in the 2024 Monster Manual and the 2014 SRD. */
const IDENTIFIER = "parry";

/** The 2014 SRD item has no formula, only this number in its text. */
const FALLBACK = 2;

export const parry = {
  id: "parry",
  rollTypes: ["d20"],
  rules: ["modern", "legacy"],

  enabled() {
    return game.settings.get(MODULE_ID, "parryEnabled");
  },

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
      sources.push({
        actor,
        source: {
          uuid: feature.uuid,
          name: feature.name,
          img: feature.img,
          label: game.i18n.format(`${I18N}.Parry.Use`, {
            name: escape(feature.name), actor: escape(actor.name), bonus, ac, after: ac + bonus
          })
        }
      });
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
  async undo({ message, entryIndex, entry }) {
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

/** Hover text with the AC numbers only for those allowed to see them, as Shield does. */
function tooltip(kind, entry) {
  const change = entry.acChanges?.[0];
  const actor = entry.actorUuid ? fromUuidSync(entry.actorUuid, { strict: false }) : null;
  const showAC = game.user.isGM || !!actor?.isOwner || attackVisibility() === "all";
  const data = { name: escape(entry.name ?? ""), actor: escape(entry.actorName ?? ""), bonus: entry.bonus ?? "" };
  if (entry.refunded) return game.i18n.format(`${I18N}.Parry.Undone`, data);
  if (showAC && change) return game.i18n.format(`${I18N}.Parry.${kind}`, { ...data, before: change.before, after: change.after });
  return game.i18n.format(`${I18N}.Parry.${kind}NoAC`, data);
}

/**
 * Is this a melee attack? Read from the activity's action type for the mode
 * it was rolled in (mwak or msak), since monster natural weapons aren't
 * simpleM or martialM.
 */
function isMelee(message) {
  const activity = message.getAssociatedActivity?.();
  const mode = message.system?.mode ?? "";
  if (mode === "ranged" || mode.startsWith("thrown")) return false;
  const type = activity?.getActionType?.(mode) ?? activity?.actionType ?? "";
  return type.startsWith("m");
}

/** Did this creature already parry this attack? */
function alreadyParried(actor, used) {
  return used.some(entry => entry.id === parry.id && entry.actorUuid === actor.uuid && !entry.refunded);
}

/** The monster's Parry feature, if it has one. */
function parryFeature(actor) {
  return [...(actor.identifiedItems?.get(IDENTIFIER) ?? [])].find(isParryItem) ?? null;
}

/**
 * The Battle Master's Parry maneuver shares the identifier. It is a class
 * feature with a heal activity, so both mark it.
 */
function isParryItem(item) {
  if (item.type !== "feat") return false;
  if (item.system.type?.value === "class" || item.system.type?.subtype === "maneuver") return false;
  return !item.system.activities?.some?.(activity => activity.type === "heal");
}

/**
 * The AC bonus: the reaction activity's roll formula (2024: @prof) with the
 * monster's roll data, else a number from "adds N to its AC" in the
 * description (2014 copies), else 2.
 * @returns {number}
 */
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

/** Names go into tooltips, which Foundry draws as HTML. */
function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}
