import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard } from "../../util.js";
import {
  getUsedEntries, isAttackMessage, isAbilityCheck, isSavingThrow, isSettledD20, rollModeIntoD20, sourceOf
} from "../rolls.js";
import { rollerOf, reactorsNear, nearestToken, inReach, offeredTo, cannotReact } from "../reactions.js";
import { featureItem, changeSpent } from "../items.js";

// Restore Balance (Clockwork Soul 3, 2024; How and Why 7zzy): a creature within 60 ft rolls a d20
// with neither Advantage nor Disadvantage. A grey tag in the GM's dialog before the roll, or a
// button under the rolled d20 with Allow Advantage and Disadvantage After the Roll.

const RANGE = 60;
const text = (key, data = {}) => game.i18n.format(`${I18N}.RestoreBalance.${key}`, data);

/** The feature when this creature can use it now, else null. */
function restoreBalanceReady(actor) {
  const item = featureItem(actor, "restore-balance");
  if (!item || cannotReact(actor) || !((item.system.uses?.value ?? 0) >= 1)) return null;
  return item;
}

/** The roller itself, or within 60 ft of its token. */
function reaches(actor, roller, rollerToken) {
  if (actor === roller) return true;
  const near = rollerToken ? nearestToken(actor, rollerToken) : null;
  return !!near && inReach(near.feet, RANGE);
}

/**
 * Grey tags for the GM when the roll has Advantage or Disadvantage, or a tag could give it one.
 * `even` makes applyReasons() drop both.
 */
export function restoreOffers(roller, token, reasons, hasMode) {
  if (!setting("restoreBalanceEnabled") || !game.user?.isGM || !roller) return [];
  if (!hasMode && !reasons.some(reason => reason.mode)) return [];
  const offers = [];
  const seen = new Set();
  const consider = actor => {
    if (!actor || seen.has(actor)) return;
    seen.add(actor);
    const item = restoreBalanceReady(actor);
    if (!item || !reaches(actor, roller, token)) return;
    offers.push({
      key: "restoreBalance", mode: 0, even: true, who: "offer", by: actor.name, feature: item.name, off: true,
      offer: { key: "restoreBalance", actor: actor.uuid, item: item.uuid, target: roller.name }
    });
  };
  consider(roller);
  for (const each of token?.parent?.tokens ?? []) consider(each.actor);
  return offers;
}

/** dnd5e.postD20TestRollConfiguration on the GM's browser: each tag that was on spends a use. */
async function spendOffer(rolls) {
  if (!game.user?.isGM) return;
  const reasons = rolls?.[0]?.options?.[MODULE_ID]?.reasons ?? [];
  for (const reason of reasons) {
    if (reason.key !== "restoreBalance" || reason.who !== "offer" || reason.off || typeof reason.offer?.item !== "string") continue;
    const item = await fromUuid(reason.offer.item);
    if ((item?.system?.uses?.value ?? 0) > 0) await changeSpent(item, 1);
  }
}

function hasMode(roll) {
  const mode = roll?.options?.advantageMode;
  return Number.isFinite(mode) && mode !== CONFIG.Dice.D20Roll.ADV_MODE.NORMAL;
}

/** Setting lateAdvantage: a rolled d20 with Advantage or Disadvantage goes back to its first die. */
export const restoreBalanceLate = {
  id: "restoreBalanceLate",
  rollTypes: ["d20"],
  rules: ["modern"],
  enabled: () => setting("restoreBalanceEnabled") && setting("lateAdvantage"),

  appliesTo(message, roll) {
    const kind = isAttackMessage(message) || isAbilityCheck(message) || isSavingThrow(message);
    return kind && !isSettledD20(message) && hasMode(roll);
  },

  findSources({ message, user, used }) {
    if (used.some(entry => entry.id === this.id)) return [];
    const roller = rollerOf(message);
    const sources = [];
    const add = actor => {
      const item = restoreBalanceReady(actor);
      if (!item) return;
      const label = text("Use", { name: escape(item.name), actor: escape(actor.name), uses: item.system.uses.value });
      sources.push({ actor, source: sourceOf(item, label, { uses: item.system.uses.value }) });
    };
    if (roller.actor && offeredTo(roller.actor, user)) add(roller.actor);
    if (roller.token) for (const { actor } of reactorsNear(roller.token, user, RANGE, actor => actor !== roller.actor && !!restoreBalanceReady(actor))) add(actor);
    return sources;
  },

  /** GM side: check again, put the first d20 back, then spend. */
  async apply({ message, rollIndex, roll, actor, source }) {
    const item = restoreBalanceReady(actor);
    if (!item || item.uuid !== source.uuid || !hasMode(roll)) return false;
    if (getUsedEntries(message).some(entry => entry.id === this.id)) return false;
    const roller = rollerOf(message);
    if (!reaches(actor, roller.actor, roller.token)) return false;
    // The opposite mode cancels, and the first d20 rolled stands
    const opposite = roll.options.advantageMode > 0 ? -1 : 1;
    const info = await rollModeIntoD20(message, rollIndex, opposite, info => ({
      id: this.id, name: item.name, img: item.img, text: String(info.kept), rollType: "d20",
      actorUuid: actor.uuid, actorName: actor.name, previous: info.previous, kept: info.kept
    }));
    if (!info) return false;
    await changeSpent(item, 1);
    return true;
  },

  usedTooltip(entry) {
    return text("Used", { name: escape(entry.name), actor: escape(entry.actorName ?? ""), previous: entry.previous, kept: entry.kept });
  },

  refusedText(source) {
    return text("Refused", { name: escape(source.name) });
  }
};

/** Called from main.js during "init". */
export function initRestoreBalance() {
  Hooks.on("dnd5e.postD20TestRollConfiguration", guard("Restore Balance: spending a use", spendOffer));
}
