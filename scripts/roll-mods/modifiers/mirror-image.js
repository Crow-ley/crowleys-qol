import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { getUsedEntries, addUsedEntry, isAttackMessage, resultKnown, misses, rollBonus, sourceOf } from "../rolls.js";
import { reactorsAmongTargets, targetIndexesOf, changeTargetAC, restoreTargetAC, rollerOf } from "../reactions.js";
import { sourceItem } from "../marks.js";

// Mirror Image (2024; How and Why 7zzt): a d6 per duplicate when the caster is hit. On a 3 or higher
// a duplicate takes the hit, so the GM side shows the attack as a miss and one duplicate goes.

const IDENTIFIER = "mirror-image";
/** The change each PHB "Duplicate" effect makes. */
const DUPLICATE_KEY = "flags.dnd-players-handbook.mirrorImages";

function changesOf(effect) {
  return effect?.system?.changes ?? effect?.changes ?? [];
}

export function isDuplicate(effect) {
  return changesOf(effect).some(change => change.key === DUPLICATE_KEY);
}

/** The caster's duplicates still up: the tray's copies on the actor, or the spell's own effects turned on. Core keeps a run-out one in combat with expired set. */
export function duplicates(actor) {
  return [...(actor?.appliedEffects ?? [])].filter(effect => !effect.disabled && !effect.duration?.expired && isDuplicate(effect));
}

/** The Mirror Image spell behind the actor's duplicates. */
function spellFor(actor, dups = duplicates(actor)) {
  for (const effect of dups) {
    const item = sourceItem(effect);
    if (item?.actor === actor) return item;
  }
  return [...(actor.identifiedItems?.get(IDENTIFIER) ?? [])][0] ?? null;
}

/** Blinded, Blindsight or Truesight: the attacker isn't fooled. dnd5e 6.1 keeps senses under `ranges`. */
export function seesThrough(attacker) {
  if (!attacker) return false;
  if (attacker.statuses?.has("blinded")) return true;
  const senses = attacker.system?.attributes?.senses ?? {};
  const range = key => Number(senses.ranges?.[key] ?? senses[key]) || 0;
  return range("blindsight") > 0 || range("truesight") > 0;
}

function usedBy(used, actor) {
  return used.some(entry => entry.id === mirrorImage.id && entry.actorUuid === actor.uuid && !entry.refunded);
}

/** The actor's target indexes the attack hits by the saved AC. */
function hitIndexes(message, roll, actor) {
  return targetIndexesOf(message, actor).filter(index => {
    const ac = message.system.targets[index]?.ac;
    return Number.isFinite(ac) && !misses(roll, ac);
  });
}

export const mirrorImage = {
  id: "mirrorImage",
  rollTypes: ["d20"],
  rules: ["modern"],
  enabled: () => setting("mirrorImageEnabled"),

  appliesTo(message) {
    return isAttackMessage(message) && (message.system?.targets?.length ?? 0) > 0;
  },

  findSources({ message, roll, user, used }) {
    if (seesThrough(rollerOf(message).actor)) return [];
    const known = resultKnown(user);
    const sources = [];
    // Duplicates aren't a reaction, so an Incapacitated caster keeps them
    for (const { actor, indexes } of reactorsAmongTargets(message, user, actor => duplicates(actor).length > 0, { allForGM: true, anyState: true })) {
      if (usedBy(used, actor)) continue;
      // A miss this user can see needs no duplicate. A hidden result shows the button anyway.
      const targets = indexes.map(index => message.system.targets[index]);
      if (known && targets.every(target => !Number.isFinite(target?.ac) || misses(roll, target.ac))) continue;
      const dups = duplicates(actor);
      const spell = spellFor(actor, dups);
      if (!spell) continue;
      const label = game.i18n.format(`${I18N}.MirrorImage.Use`, { name: escape(spell.name), actor: escape(actor.name), count: dups.length });
      sources.push({ actor, source: sourceOf(spell, label, { uses: dups.length }) });
    }
    return sources;
  },

  /** GM side: roll a d6 per duplicate. On any 3 or higher the hit goes to a duplicate. */
  async apply({ message, roll, actor, source }) {
    const dups = duplicates(actor);
    if (!dups.length || spellFor(actor, dups) !== source) return false;
    if (usedBy(getUsedEntries(message), actor) || seesThrough(rollerOf(message).actor)) return false;
    // A miss has nothing to send to a duplicate
    const indexes = hitIndexes(message, roll, actor);
    if (!indexes.length) return false;

    const dice = await rollBonus(`${dups.length}d6`, source.name);
    const results = dice.dice[0]?.results.map(result => result.result) ?? [];
    const diverted = results.some(result => result >= 3);
    const entry = {
      id: this.id, name: source.name, img: source.img, text: results.join(" "), rollType: "d20",
      actorUuid: actor.uuid, actorName: actor.name, results, diverted
    };
    if (!diverted) {
      await addUsedEntry(message, entry);
      return true;
    }
    // Just over the total, so dnd5e draws a miss. A Critical Hit hits any AC, so its AC is blanked.
    const delta = Math.max(...indexes.map(index => roll.total - message.system.targets[index].ac + 1));
    const duplicate = dups[0];
    const saved = await changeTargetAC(message, indexes, delta, { ...entry, duplicate: duplicate.uuid, refundable: true, refunded: false }, { miss: roll.isCritical === true });
    if (!saved) return false;
    // Turned off, not deleted: the tray turns it back on at the next cast, as it does for the item's own effects
    await duplicate.update({ disabled: true });
    return true;
  },

  /** GM side: the hit stands again and the duplicate comes back. */
  async undo({ message, entryIndex, entry, actor }) {
    if (!(await restoreTargetAC(message, entryIndex, entry))) return false;
    const duplicate = typeof entry.duplicate === "string" ? fromUuidSync(entry.duplicate, { strict: false }) : null;
    // The entry sits on a message its author can edit: only a duplicate of this caster
    const owner = duplicate?.parent?.documentName === "Item" ? duplicate.parent.actor : duplicate?.parent;
    if (owner === actor && isDuplicate(duplicate) && duplicate.disabled) await duplicate.update({ disabled: false });
    return true;
  },

  usedTooltip(entry) {
    const data = { name: escape(entry.name), actor: escape(entry.actorName ?? ""), dice: (entry.results ?? []).join(", ") };
    return game.i18n.format(`${I18N}.MirrorImage.${entry.diverted ? "Diverted" : "Held"}`, data);
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.MirrorImage.Undo`, { name: escape(entry.name), actor: escape(entry.actorName ?? "") });
  },

  refusedText(source) {
    return game.i18n.format(`${I18N}.MirrorImage.Refused`, { name: escape(source.name) });
  }
};
