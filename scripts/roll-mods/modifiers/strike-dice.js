import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, pickOption } from "../../util.js";
import { isDamageMessage, addRollToMessage, rolledEntry } from "../rolls.js";
import { featureItem, changeSpent, activityAvailable } from "../items.js";
import {
  rollExtraDamage, weaponOf, isAttackDamage, knownMiss, damageTargets,
  usedThisTurn, markUsedThisTurn, currentTurnKey
} from "../damage-bonus.js";

// Strike dice (2024, How and Why 7z): Divine Strike, Primal Strike, Dreadful Strikes and Dread
// Ambusher each add a scale value of dice to a hit once per turn. The PHB posts them as separate
// cards. These buttons put the dice into the hit's own roll, so a Critical Hit doubles them.
// Dreadful Strikes is once per turn for each target. Dread Ambusher spends a use.
// PHB 3.0.0 dropped the scale values for level-gated damage activities; `scale` is the 2.2.0 fallback.
// `byLevel` is the rule's dice by class level, for a 2.2.0 feature next to a 3.0.0 class or subclass.

const DEFINITIONS = [
  {
    id: "divineStrike", setting: "divineStrikeEnabled", icon: "fa-cross",
    identifiers: ["divine-strike", "blessed-strikes-divine-strike"], scale: "scale.cleric.divine-strike",
    byLevel: { class: "cleric", steps: [[1, "1d8"], [14, "2d8"]] },
    types: ["necrotic", "radiant"], flag: "divineStrikeTurn", hit: weaponHit
  },
  {
    id: "primalStrike", setting: "primalStrikeEnabled", icon: "fa-bolt",
    identifiers: ["primal-strike", "elemental-fury-primal-strike"], scale: "scale.druid.elemental-fury",
    byLevel: { class: "druid", steps: [[1, "1d8"], [15, "2d8"]] },
    types: ["cold", "fire", "lightning", "thunder"], flag: "primalStrikeTurn", hit: attackHit
  },
  {
    id: "dreadfulStrikes", setting: "dreadfulStrikesEnabled", icon: "fa-ghost",
    identifiers: ["dreadful-strikes"], scale: "scale.fey.dreadful-strike",
    byLevel: { class: "ranger", steps: [[1, "1d4"], [11, "1d6"]] },
    types: ["psychic"], flag: "dreadfulStrikesTurn", hit: weaponHit, perTarget: true
  },
  {
    id: "dreadAmbusher", setting: "dreadAmbusherEnabled", icon: "fa-moon",
    identifiers: ["dread-ambusher"], scale: "scale.gloom.dreadful-strike",
    byLevel: { class: "ranger", steps: [[1, "2d6"], [11, "2d8"]] },
    types: ["psychic"], flag: "dreadAmbusherTurn", hit: weaponHit, spends: true
  }
];

function weaponHit(message) {
  return !!weaponOf(message);
}

/** A weapon or Wild Shape form hit: any attack that isn't a spell. */
function attackHit(message) {
  return !!weaponOf(message) || (isAttackDamage(message) && message.getAssociatedItem?.()?.type !== "spell");
}

/** The scale value's dice like "1d8", or "" when the actor has none yet. */
function scaleDice(actor, path) {
  const value = foundry.utils.getProperty(actor.getRollData(), path);
  const formula = String(value?.formula ?? value ?? "");
  return /^\d*d\d+$/.test(formula) ? formula : "";
}

/** The rule's dice for the actor's level in the class, or "" without the class. */
function levelDice(actor, { class: cls, steps }) {
  const level = actor.classes?.[cls]?.system?.levels ?? 0;
  return steps.filter(([min]) => level >= min).at(-1)?.[1] ?? "";
}

/** Fixed dice like "2d8" from an activity's first damage part, or "". */
function activityDice(activity) {
  const part = activity?.damage?.parts?.[0];
  if (!part) return "";
  if (part.custom?.enabled) {
    const formula = String(part.custom.formula ?? "").trim();
    return /^\d*d\d+$/.test(formula) ? formula : "";
  }
  return part.number > 0 && part.denomination > 0 ? `${part.number}d${part.denomination}` : "";
}

/** The unlocked damage activity with fixed dice and the highest level gate (3.0.0 data), or null. */
function bestActivity(feature, actor) {
  let best = null;
  for (const activity of feature.system.activities ?? []) {
    if (activity.type !== "damage" || !activityAvailable(activity, actor)) continue;
    const dice = activityDice(activity);
    const min = activity.visibility?.level?.min ?? 0;
    if (dice && (!best || min > best.min)) best = { activity, dice, min };
  }
  return best;
}

/** Whoever holds Dread Ambusher's uses: its activity (2.2.0) or the item (3.0.0's itemUses). */
function useHolder(feature, chosen) {
  const consumes = (activity, type) => activity?.consumption?.targets?.some(target => target.type === type
    && (type !== "itemUses" || !target.target || target.target === feature.id));
  const activities = [chosen, ...(feature.system.activities ?? [])].filter(Boolean);
  const activity = activities.find(each => consumes(each, "activityUses"));
  if (activity) return activity.uses?.max ? { holder: activity, uses: activity.uses } : { holder: feature, uses: feature.system.uses };
  return activities.some(each => consumes(each, "itemUses")) ? { holder: feature, uses: feature.system.uses } : null;
}

/** The actor's strike feature, its dice and (Dread Ambusher) its use holder, or null. */
export function strikeInfo(actor, id) {
  const def = DEFINITIONS.find(each => each.id === id);
  const feature = def?.identifiers.map(identifier => featureItem(actor, identifier)).find(Boolean);
  if (!feature) return null;
  const best = bestActivity(feature, actor);
  const dice = best?.dice || scaleDice(actor, def.scale) || levelDice(actor, def.byLevel);
  return { feature, dice, holder: def.spends ? useHolder(feature, best?.activity) : null };
}

function spendUse({ holder, uses }) {
  if (holder.documentName === "Item") return changeSpent(holder, 1);
  return holder.update({ "uses.spent": (uses.spent ?? 0) + 1 });
}

/* Dreadful Strikes: the targets already hit this turn */

function targetIds(message) {
  const ids = damageTargets(message).map(target => target.uuid);
  return ids.length ? ids : ["none"];
}

function usedTargets(actor, flag) {
  const key = currentTurnKey(actor);
  const saved = actor.getFlag(MODULE_ID, flag);
  return key && saved?.turn === key ? saved.targets ?? [] : [];
}

async function markTargets(actor, flag, ids) {
  const key = currentTurnKey(actor);
  if (key) await actor.setFlag(MODULE_ID, flag, { turn: key, targets: [...usedTargets(actor, flag), ...ids] });
}

/** Has this strike no use left this turn for this hit? */
function spentThisTurn(def, actor, message) {
  if (def.perTarget) return targetIds(message).every(id => usedTargets(actor, def.flag).includes(id));
  return usedThisTurn(actor, def.flag);
}

/** Ask which damage type, with the last pick selected. Returns the type, or null. */
async function pickType(def, actor, name, dice) {
  const last = actor.getFlag(MODULE_ID, `${def.id}Type`);
  const type = await pickOption({
    title: name,
    icon: def.icon,
    intro: escape(game.i18n.format(`${I18N}.StrikeDice.Pick`, { name, dice })),
    options: def.types.map(key => ({ value: key, label: game.i18n.localize(CONFIG.DND5E.damageTypes?.[key]?.label ?? key), detail: dice })),
    initial: def.types.includes(last) ? last : def.types[0],
    confirm: game.i18n.localize(`${I18N}.StrikeDice.Confirm`)
  });
  if (type) await actor.setFlag(MODULE_ID, `${def.id}Type`, type);
  return type;
}

function make(def) {
  const name = () => game.i18n.localize(`${I18N}.StrikeDice.${def.id}.Name`);
  return {
    id: def.id,
    rollType: "damage",
    rules: ["modern"],
    oncePerRoll: true,
    enabled: () => setting(def.setting),

    findSource(actor, { message }) {
      if (!isDamageMessage(message) || !def.hit(message) || knownMiss(message)) return null;
      const { feature, dice, holder } = strikeInfo(actor, def.id) ?? {};
      if (!dice || spentThisTurn(def, actor, message)) return null;
      if (def.spends && !(holder?.uses?.value > 0)) return null;
      return {
        uuid: feature.uuid,
        name: name(),
        img: feature.img,
        label: game.i18n.format(`${I18N}.StrikeDice.Use`, { name: name(), dice })
      };
    },

    async use({ message, rollIndex, actor, source: feature }) {
      if (spentThisTurn(def, actor, message)) {
        ui.notifications.warn(game.i18n.format(`${I18N}.StrikeDice.AlreadyUsed`, { name: name() }));
        return;
      }
      const { dice, holder } = strikeInfo(actor, def.id) ?? {};
      if (!dice) return;
      if (def.spends && !(holder?.uses?.value > 0)) {
        ui.notifications.warn(game.i18n.format(`${I18N}.StrikeDice.NoUses`, { name: name() }));
        return;
      }
      const type = def.types.length > 1 ? await pickType(def, actor, name(), dice) : def.types[0];
      // Closed or cancelled
      if (!type) return;

      const roll = await rollExtraDamage(actor, message, rollIndex, dice, { type, flavor: name() });
      await addRollToMessage(message, roll, rolledEntry(this.id, { name: name(), img: feature.img }, roll, { type }));

      // Spent after the roll is saved, so a failure never costs a use
      if (holder) await spendUse(holder);
      if (def.perTarget) await markTargets(actor, def.flag, targetIds(message));
      else await markUsedThisTurn(actor, def.flag);
    },

    usedTooltip(entry) {
      return game.i18n.format(`${I18N}.StrikeDice.Used`, { name: entry.name, formula: entry.formula, result: entry.result });
    }
  };
}

export const [divineStrike, primalStrike, dreadfulStrikes, dreadAmbusher] = DEFINITIONS.map(make);
