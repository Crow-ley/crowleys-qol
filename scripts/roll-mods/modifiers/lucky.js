import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard } from "../../util.js";
import {
  getUsedEntries, isAttackMessage, isAbilityCheck, isSavingThrow, isSettledD20, visiblyPassed, resultKnown, misses,
  rollModeIntoD20, rulesVersion, sourceOf
} from "../rolls.js";
import { reactorsAmongTargets, targetIndexesOf, rollerOf } from "../reactions.js";
import { featureItem, changeSpent } from "../items.js";

// Lucky (origin feat, 2024; How and Why 7zzt): a Luck Point for Advantage on your own D20 Test,
// or for Disadvantage on an attack against you.

const IDENTIFIER = "lucky";
const ADVANTAGE = 1;
const DISADVANTAGE = -1;

function luckyOn() {
  return setting("luckyEnabled") && rulesVersion() === "modern";
}

/** The actor's Lucky feat with a Luck Point left. A Lucky without uses (Halfling's, a monster's) doesn't count. */
export function luckItem(actor) {
  const item = featureItem(actor, IDENTIFIER);
  const uses = item?.system?.uses;
  return item && uses?.max && uses.value > 0 ? item : null;
}

/** An off tag in the holder's own d20 dialog. Turned on, it gives Advantage and spends a point. */
export function luckyReasons(actor) {
  if (!luckyOn()) return [];
  const item = luckItem(actor);
  return item ? [{ key: "lucky", mode: ADVANTAGE, who: "lucky", feature: item.name, item: item.uuid, off: true }] : [];
}

/** A grey tag in the GM's attack dialog when the one target could spend a point. */
export function luckyOffers(attacker, target) {
  if (!luckyOn() || !game.user?.isGM) return [];
  const holder = target?.actor;
  const item = holder && holder !== attacker ? luckItem(holder) : null;
  if (!item) return [];
  return [{
    key: "lucky", mode: DISADVANTAGE, who: "offer", by: holder.name, feature: item.name, off: true,
    offer: { key: "lucky", actor: holder.uuid, item: item.uuid, target: target.name }
  }];
}

/** dnd5e.postD20TestRollConfiguration: the dialog was confirmed with the Lucky tag on. */
async function spendLuckyPoint(rolls) {
  const reason = rolls?.[0]?.options?.[MODULE_ID]?.reasons?.find(each => each.who === "lucky" && !each.off);
  if (!reason || typeof reason.item !== "string") return;
  const item = await fromUuid(reason.item);
  if (item?.isOwner && (item.system?.uses?.value ?? 0) > 0) await changeSpent(item, 1);
}

function modeIs(roll, mode) {
  const { ADV_MODE } = CONFIG.Dice.D20Roll;
  return roll?.options?.advantageMode === (mode > 0 ? ADV_MODE.ADVANTAGE : ADV_MODE.DISADVANTAGE);
}

function lateEntry(id, item, info, extra = {}) {
  return {
    id, name: item.name, img: item.img, text: String(info.kept), previous: info.previous, rolled: info.rolled, kept: info.kept,
    cancelled: info.cancelled, ...extra
  };
}

function lateTooltip(entry, kind) {
  const data = { name: escape(entry.name), actor: escape(entry.actorName ?? ""), previous: entry.previous, rolled: entry.rolled, kept: entry.kept };
  return game.i18n.format(`${I18N}.Lucky.${entry.cancelled ? "LateCancelled" : kind}`, data);
}

/** Setting lateAdvantage: Advantage on the holder's own rolled D20 Test. */
export const luckyLate = {
  id: "luckyLate",
  rollType: "d20",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => luckyOn() && setting("lateAdvantage"),

  findSource(actor, { message, roll }) {
    if (isSettledD20(message) || modeIs(roll, ADVANTAGE)) return null;
    if (!isAttackMessage(message) && !isAbilityCheck(message) && !isSavingThrow(message)) return null;
    if (roll.options?.[MODULE_ID]?.reasons?.some(reason => reason.who === "lucky" && !reason.off)) return null;
    if (visiblyPassed(message, roll)) return null;
    const item = luckItem(actor);
    if (!item) return null;
    const uses = item.system.uses.value;
    return sourceOf(item, game.i18n.format(`${I18N}.Lucky.Late`, { name: escape(item.name), uses }), { uses });
  },

  async use({ message, rollIndex, actor }) {
    // Another browser may have spent the last point since the button was drawn
    const item = luckItem(actor);
    if (!item) return ui.notifications.warn(game.i18n.format(`${I18N}.Lucky.NoPoints`, { actor: actor.name }));
    const info = await rollModeIntoD20(message, rollIndex, ADVANTAGE, info => lateEntry(this.id, item, info));
    if (info) await changeSpent(item, 1);
  },

  usedTooltip(entry) {
    return lateTooltip(entry, "LateUsed");
  }
};

/** Setting lateAdvantage: Disadvantage on a rolled attack against the holder. Lucky is no reaction, so an Incapacitated holder can use it. */
export const luckyAgainst = {
  id: "luckyAgainst",
  rollTypes: ["d20"],
  rules: ["modern"],
  enabled: () => luckyOn() && setting("lateAdvantage"),

  appliesTo(message, roll) {
    return isAttackMessage(message) && (message.system?.targets?.length ?? 0) > 0 && !modeIs(roll, DISADVANTAGE);
  },

  findSources({ message, roll, user, used }) {
    if (used.some(entry => entry.id === this.id && !entry.refunded)) return [];
    const roller = rollerOf(message).actor;
    const known = resultKnown(user);
    const sources = [];
    const found = reactorsAmongTargets(message, user, actor => actor !== roller && !!luckItem(actor), { anyState: true });
    for (const { actor, indexes } of found) {
      const targets = indexes.map(index => message.system.targets[index]);
      if (known && targets.every(target => !Number.isFinite(target?.ac) || misses(roll, target.ac))) continue;
      const item = luckItem(actor);
      const label = game.i18n.format(`${I18N}.Lucky.Against`, { name: escape(item.name), actor: escape(actor.name), uses: item.system.uses.value });
      sources.push({ actor, source: sourceOf(item, label, { uses: item.system.uses.value }) });
    }
    return sources;
  },

  /** GM side: the holder is a target, has a point and the attack has no Disadvantage yet. */
  async apply({ message, rollIndex, roll, actor, source }) {
    const item = luckItem(actor);
    if (!item || item.id !== source.id || modeIs(roll, DISADVANTAGE)) return false;
    if (getUsedEntries(message).some(entry => entry.id === this.id && !entry.refunded)) return false;
    if (!targetIndexesOf(message, actor).length || rollerOf(message).actor === actor) return false;
    const info = await rollModeIntoD20(message, rollIndex, DISADVANTAGE, info => lateEntry(this.id, item, info, {
      rollType: "d20", actorUuid: actor.uuid, actorName: actor.name
    }));
    if (!info) return false;
    await changeSpent(item, 1);
    return true;
  },

  usedTooltip(entry) {
    return lateTooltip(entry, "AgainstUsed");
  },

  refusedText(item) {
    return game.i18n.format(`${I18N}.Lucky.Refused`, { name: escape(item.name) });
  }
};

/** Called from main.js during "init". */
export function initLucky() {
  Hooks.on("dnd5e.postD20TestRollConfiguration", guard("Lucky: spending a Luck Point", spendLuckyPoint));
}
