import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { getUsedEntries, isAttackMessage, resultKnown, misses, sourceOf } from "../rolls.js";
import { featureItem } from "../items.js";
import { reactorsAmongTargets, targetIndexesOf, changeTargetAC, restoreTargetAC, cannotReact } from "../reactions.js";
import { shownChange } from "./shield.js";

// Unearthly Scream (Gathered Whispers dark gift, 1.2.5): the proficiency bonus onto the saved AC against one attack.

const IDENTIFIER = "gathered-whispers";

export const unearthlyScream = {
  id: "unearthlyScream",
  rollTypes: ["d20"],
  rules: ["modern"],
  enabled: () => setting("gatheredWhispersEnabled"),

  appliesTo(message) {
    return isAttackMessage(message) && (message.system?.targets?.length ?? 0) > 0;
  },

  findSources({ message, roll, user, used }) {
    const known = resultKnown(user);
    if (known && roll?.isCritical) return [];
    const sources = [];
    for (const { actor, indexes } of reactorsAmongTargets(message, user, each => !!ready(each))) {
      if (alreadyUsed(actor, used)) continue;
      const targets = indexes.map(index => message.system.targets[index]).filter(target => Number.isFinite(target?.ac));
      if (!targets.length || (known && targets.every(target => misses(roll, target.ac)))) continue;
      const { feature, activity } = ready(actor);
      const bonus = actor.system.attributes.prof;
      const label = game.i18n.format(`${I18N}.UnearthlyScream.Use`, {
        name: escape(activity.name || feature.name), actor: escape(actor.name), bonus, uses: activity.uses.value
      });
      sources.push({ actor, source: sourceOf(feature, label) });
    }
    return sources;
  },

  /** GM side: check again, raise the saved AC, then spend the activity's use. */
  async apply({ message, actor, source }) {
    const found = ready(actor);
    if (!found || found.feature.uuid !== source.uuid || alreadyUsed(actor, getUsedEntries(message))) return false;
    const indexes = targetIndexesOf(message, actor);
    if (!indexes.length) return false;
    const bonus = actor.system.attributes.prof;
    const entry = await changeTargetAC(message, indexes, bonus, {
      id: this.id,
      name: found.activity.name || source.name,
      img: source.img,
      text: `+${bonus}`,
      rollType: "d20",
      actorUuid: actor.uuid,
      actorName: actor.name,
      bonus,
      refundable: true,
      refunded: false
    });
    if (!entry) return false;
    await spendActivity(found.activity, 1);
    return true;
  },

  /** GM side: put the AC back and give the use back, while nothing else changed the AC. */
  async undo({ message, entryIndex, entry, actor }) {
    if (!(await restoreTargetAC(message, entryIndex, entry))) return false;
    const activity = screamOf(featureItem(actor, IDENTIFIER));
    if (activity) await spendActivity(activity, -1);
    return true;
  },

  usedTooltip(entry) {
    return tooltip("Used", entry);
  },

  refundTooltip(entry) {
    return tooltip("Undo", entry);
  },

  refusedText(source) {
    return game.i18n.format(`${I18N}.UnearthlyScream.Refused`, { name: source.name });
  }
};

function tooltip(kind, entry) {
  const data = { name: escape(entry.name), actor: escape(entry.actorName), bonus: entry.bonus ?? "" };
  if (entry.refunded) return game.i18n.format(`${I18N}.UnearthlyScream.Undone`, data);
  const change = shownChange(entry);
  if (change) return game.i18n.format(`${I18N}.UnearthlyScream.${kind}`, { ...data, before: change.before, after: change.after });
  return game.i18n.format(`${I18N}.UnearthlyScream.${kind}NoAC`, data);
}

/** The dark gift's Unearthly Scream activity: the PHB-style id, else by name. */
function screamOf(feature) {
  const activities = [...(feature?.system?.activities ?? [])];
  return activities.find(activity => activity.id === "UXNlglsSGecujPQD") ?? activities.find(activity => /scream/i.test(activity.name ?? "")) ?? null;
}

/** { feature, activity } when the creature can scream now, else null. */
function ready(actor) {
  const feature = featureItem(actor, IDENTIFIER);
  const activity = screamOf(feature);
  if (!activity || !(actor.system.attributes?.prof > 0) || cannotReact(actor)) return null;
  return (activity.uses?.value ?? 0) >= 1 ? { feature, activity } : null;
}

function alreadyUsed(actor, used) {
  return used.some(entry => entry.id === unearthlyScream.id && entry.actorUuid === actor.uuid && !entry.refunded);
}

async function spendActivity(activity, amount) {
  const spent = Math.max(0, (activity.uses?.spent ?? 0) + amount);
  await activity.update({ "uses.spent": spent });
}
