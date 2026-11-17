import { MODULE_ID, I18N } from "../../constants.js";
import { setting, ruleOn, escape } from "../../util.js";
import { isAttackMessage, rollModeIntoD20, rulesVersion, sourceOf } from "../rolls.js";
import { featureItem } from "../items.js";
import { markOf } from "../marks.js";
import { usedThisTurn, markUsedThisTurn, ownTurn } from "../damage-bonus.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

// Reckless Attack, declared on the first Strength attack of the turn (How and Why 7v).

const IDENTIFIER = "reckless-attack";
const ADVANTAGE = 1;
/** Actor flag: the turn Reckless was last asked about. */
const TURN_FLAG = "recklessTurn";

export function recklessItem(actor) {
  return featureItem(actor, IDENTIFIER);
}

/** The Reckless effect on the actor, placed by us or turned on by hand. */
export function recklessEffect(actor) {
  return actor?.appliedEffects?.find(effect => !effect.disabled && effect.active !== false && markOf(effect)?.key === "reckless") ?? null;
}

/** 2024: any attack using Strength. 2014: melee weapon attacks using Strength. */
export function strengthAttack(activity, ability, mode) {
  if ((ability ?? activity?.ability) !== "str") return false;
  if (rulesVersion() === "modern") return true;
  return (activity?.getActionType?.(mode) ?? activity?.actionType) === "mwak";
}

/**
 * The barbarian's own reasons for an attack: Advantage while Reckless is on, else a chip that is off
 * until clicked. In combat that chip is offered on their own turn, once per turn.
 */
export function recklessReasons(actor, activity, ability, mode) {
  if (!ruleOn("reckless") || !strengthAttack(activity, ability, mode)) return [];
  const item = recklessItem(actor);
  const effect = recklessEffect(actor);
  if (effect) return [{ key: "reckless", mode: ADVANTAGE, who: "reckless", feature: item?.name ?? effect.name }];
  if (!item || !ownTurn(actor) || usedThisTurn(actor, TURN_FLAG)) return [];
  return [{ key: "reckless", mode: ADVANTAGE, who: "reckless", feature: item.name, ask: true, off: true }];
}

/** Is one of dnd5e's skip-dialog keys held on this roll? */
export function skipKeyHeld(config) {
  const pressed = globalThis.dnd5e?.utils?.areKeysPressed;
  const event = config?.event;
  return !!pressed && !!event && ["skipDialogNormal", "skipDialogAdvantage", "skipDialogDisadvantage"].some(key => pressed(event, key));
}

/** Does this attack want the dialog opened to ask about Reckless? A key held to skip the dialog wins. */
export function asksReckless(reasons, config) {
  if (!reasons.some(reason => reason.who === "reckless" && reason.ask)) return false;
  return setting("recklessAsk") && !skipKeyHeld(config);
}

/** Put Reckless on the barbarian until the start of their next turn. */
export async function placeReckless(actor) {
  const item = recklessItem(actor);
  if (!item || !actor.isOwner || recklessEffect(actor)) return;
  // The 2024 item carries a "Reckless" effect. The 2014 one has none.
  const source = item.effects.contents[0] ?? null;
  const base = source?.toObject() ?? {
    name: item.name,
    img: item.img,
    description: game.i18n.format(`${I18N}.Reckless.Effect`, { actor: escape(actor.name), feature: escape(item.name) })
  };
  const data = foundry.utils.mergeObject(base, {
    disabled: false,
    transfer: false,
    ...untilYourNextTurn(actor, "turnStart"),
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    _stats: { duplicateSource: source?.uuid ?? null, compendiumSource: null },
    system: { origin: { item: item.uuid } },
    flags: { [MODULE_ID]: { reckless: true } }
  });
  await ActiveEffect.implementation.create(data, { parent: actor });
}

/** dnd5e.rollAttackV2: remember the question was asked this turn, and place Reckless when the chip was on. */
export async function onRecklessRoll(rolls, actor) {
  const reason = rolls?.[0]?.options?.[MODULE_ID]?.reasons?.find(each => each.who === "reckless" && each.ask);
  if (!reason || !actor?.isOwner) return;
  await markUsedThisTurn(actor, TURN_FLAG);
  if (!reason.off) await placeReckless(actor);
}

/** The late button (setting lateAdvantage): Reckless after the roll, on an attack where it was asked and left off. */
export const recklessLate = {
  id: "recklessLate",
  rollType: "d20",
  rules: ["modern", "legacy"],
  oncePerRoll: true,
  enabled: () => setting("lateAdvantage") && ruleOn("reckless"),

  findSource(actor, { message, roll }) {
    if (!isAttackMessage(message) || recklessEffect(actor)) return null;
    const asked = roll?.options?.[MODULE_ID]?.reasons?.some(reason => reason.who === "reckless" && reason.ask && reason.off);
    if (!asked || roll.options?.advantageMode === CONFIG.Dice.D20Roll.ADV_MODE.ADVANTAGE) return null;
    const item = recklessItem(actor);
    return item ? sourceOf(item, game.i18n.format(`${I18N}.Reckless.Late`, { name: escape(item.name) })) : null;
  },

  async use({ message, rollIndex, actor, source }) {
    const info = await rollModeIntoD20(message, rollIndex, ADVANTAGE, info => ({
      id: this.id,
      name: source.name,
      img: source.img,
      text: String(info.kept),
      previous: info.previous,
      rolled: info.rolled,
      kept: info.kept,
      cancelled: info.cancelled
    }));
    if (info) await placeReckless(actor);
  },

  usedTooltip(entry) {
    const data = { name: escape(entry.name), previous: entry.previous, rolled: entry.rolled, kept: entry.kept };
    return game.i18n.format(`${I18N}.Reckless.${entry.cancelled ? "LateUsedCancelled" : "LateUsed"}`, data);
  }
};
