import { MODULE_ID, I18N } from "../../constants.js";
import { isAttackMessage, rollModeIntoD20, rulesVersion } from "../rolls.js";
import { markOf } from "../marks.js";
import { usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

// 0.9.10: Reckless Attack, declared on the first Strength attack of the turn (How and Why 7v).

const IDENTIFIER = "reckless-attack";
const ADVANTAGE = 1;
/** Actor flag: the turn Reckless was last asked about. */
const TURN_FLAG = "recklessTurn";

function ruleOn() {
  return new Set(game.settings.get(MODULE_ID, "conditionRules") ?? []).has("reckless");
}

/** The actor's Reckless Attack item, skipping dnd5e's cached copies. */
export function recklessItem(actor) {
  const items = actor?.identifiedItems?.get(IDENTIFIER) ?? actor?.items?.filter(item => item.system?.identifier === IDENTIFIER) ?? [];
  return [...items].find(item => !item.getFlag?.("dnd5e", "cachedFor")) ?? null;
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

/** The started combat this actor fights in, or null. */
function combatOf(actor) {
  return game.combats?.find(combat => combat.started && combat.combatants?.some(c => c.actor === actor || c.actor?.uuid === actor.uuid)) ?? null;
}

/** In combat, only on the actor's own turn and once per turn. Outside combat, every time. */
function canDeclare(actor) {
  const combat = combatOf(actor);
  if (!combat) return true;
  const current = combat.combatant?.actor;
  if (current !== actor && current?.uuid !== actor.uuid) return false;
  return !usedThisTurn(actor, TURN_FLAG);
}

/**
 * The barbarian's own reasons for an attack: Advantage while Reckless is on,
 * or a chip that is off until clicked on the first Strength attack of the turn.
 */
export function recklessReasons(actor, activity, ability, mode) {
  if (!ruleOn() || !strengthAttack(activity, ability, mode)) return [];
  const item = recklessItem(actor);
  const effect = recklessEffect(actor);
  if (effect) return [{ key: "reckless", mode: ADVANTAGE, who: "reckless", feature: item?.name ?? effect.name }];
  if (!item || !canDeclare(actor)) return [];
  return [{ key: "reckless", mode: ADVANTAGE, who: "reckless", feature: item.name, ask: true, off: true }];
}

/** Is one of dnd5e's skip-dialog keys held on this roll? */
export function skipKeyHeld(config) {
  const pressed = globalThis.dnd5e?.utils?.areKeysPressed;
  const event = config?.event;
  return !!pressed && !!event && ["skipDialogNormal", "skipDialogAdvantage", "skipDialogDisadvantage"].some(key => pressed(event, key));
}

/** Does this attack want the dialog opened to ask about Reckless? */
export function asksReckless(reasons, config) {
  if (!reasons.some(reason => reason.who === "reckless" && reason.ask)) return false;
  if (!game.settings.get(MODULE_ID, "recklessAsk")) return false;
  // A key held to skip the dialog wins
  return !skipKeyHeld(config);
}

/** Put Reckless on the barbarian until the start of their next turn. */
export async function placeReckless(actor) {
  const item = recklessItem(actor);
  if (!item || !actor.isOwner || recklessEffect(actor)) return;
  // The 2024 item carries a "Reckless" effect; the 2014 one has none
  const source = item.effects.contents[0] ?? null;
  const { start, duration } = untilYourNextTurn(actor, "turnStart");
  const base = source?.toObject() ?? {
    name: item.name,
    img: item.img,
    description: game.i18n.format(`${I18N}.Reckless.Effect`, { actor: actor.name, feature: item.name })
  };
  const data = foundry.utils.mergeObject(base, {
    disabled: false,
    transfer: false,
    start,
    duration,
    _stats: { duplicateSource: source?.uuid ?? null, compendiumSource: null },
    system: { origin: { item: item.uuid } },
    flags: { [MODULE_ID]: { reckless: true } }
  });
  if (CONST.ACTIVE_EFFECT_SHOW_ICON?.ALWAYS !== undefined) data.showIcon = CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS;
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

  enabled() {
    return game.settings.get(MODULE_ID, "lateAdvantage") && ruleOn();
  },

  findSource(actor, { message, roll }) {
    if (!isAttackMessage(message) || recklessEffect(actor)) return null;
    const asked = roll?.options?.[MODULE_ID]?.reasons?.some(reason => reason.who === "reckless" && reason.ask && reason.off);
    if (!asked || roll.options?.advantageMode === CONFIG.Dice.D20Roll.ADV_MODE.ADVANTAGE) return null;
    const item = recklessItem(actor);
    if (!item) return null;
    return {
      uuid: item.uuid,
      name: item.name,
      img: item.img,
      label: game.i18n.format(`${I18N}.Reckless.Late`, { name: escape(item.name) })
    };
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
    if (!info) return;
    await placeReckless(actor);
  },

  usedTooltip(entry) {
    const data = { name: escape(entry.name), previous: entry.previous, rolled: entry.rolled, kept: entry.kept };
    return game.i18n.format(`${I18N}.Reckless.${entry.cancelled ? "LateUsedCancelled" : "LateUsed"}`, data);
  }
};

function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}
