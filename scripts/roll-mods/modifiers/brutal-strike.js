import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { addRollToMessage, getUsedEntries, updateUsedEntry, isDamageMessage, rulesVersion, sourceOf, rolledEntry } from "../rolls.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken } from "../../socket.js";
import { speakerToken } from "../distance.js";
import { featureItem, profileEffect } from "../items.js";
import { rollExtraDamage, attackFor, damageTypeLabel, struckToken, usedThisTurn, markUsedThisTurn, ownTurn } from "../damage-bonus.js";
import { MARKS } from "../marks.js";
import { recklessEffect, strengthAttack, skipKeyHeld } from "./reckless-attack.js";
import { untilYourNextTurn, pushToken, pushBack } from "./weapon-masteries.js";

// Brutal Strike: Advantage given up on a Reckless turn for extra damage and an effect (How and Why 7w).

const IDENTIFIER = "brutal-strike";
const IMPROVED = "improved-brutal-strike";
/** Actor flag: the turn Brutal Strike was used. */
const TURN_FLAG = "brutalStrikeTurn";
/** The PHB "Hamstrung" effect on the Brutal Strike item. */
const HAMSTRUNG_ID = "bg9jWpPRIJ0Q2vPY";

/** The options. `mark` is the marks.js row an Improved one places. */
const BLOWS = [
  { key: "forceful" },
  { key: "hamstring" },
  { key: "staggering", improved: true, mark: "staggeringBlow" },
  { key: "sundering", improved: true, mark: "sunderingBlow" }
];

function on() {
  return setting("brutalStrikeEnabled") && rulesVersion() === "modern";
}

function barbarianLevel(actor) {
  return actor?.classes?.barbarian?.system?.levels ?? 0;
}

/** Two different effects from level 17. */
function maxBlows(actor) {
  return barbarianLevel(actor) >= 17 ? 2 : 1;
}

/** The scale value, 1d10 or 2d10: on the feature in PHB 3.0.0, on the class in 2.2.0. */
export function brutalDice(actor) {
  const scale = actor?.system?.scale ?? {};
  for (const value of [scale[IDENTIFIER]?.damage, scale.barbarian?.[IDENTIFIER]]) {
    const formula = String(value?.formula ?? "");
    if (/^\d*d\d+$/.test(formula)) return formula;
  }
  return barbarianLevel(actor) >= 17 ? "2d10" : "1d10";
}

/** An Improved blow's activity and its item: Brutal Strike in 3.0.0, Improved Brutal Strike in 2.2.0. */
export function blowActivity(actor, row) {
  for (const item of [featureItem(actor, IDENTIFIER), featureItem(actor, IMPROVED)]) {
    const activity = [...(item?.system?.activities ?? [])].find(each => row.activities.includes(each.id));
    if (activity) return { item, activity };
  }
  return null;
}

/** Options the barbarian has: the Improved two from level 13. */
export function availableBlows(actor) {
  const improved = barbarianLevel(actor) >= 13 || !!featureItem(actor, IMPROVED);
  return BLOWS.filter(blow => !blow.improved || improved);
}

/**
 * The attack dialog's chip, off until clicked: it gives up every Advantage for Brutal Strike.
 * Offered while Reckless is on or being asked about, on the barbarian's own turn, once per turn.
 */
export function brutalReasons(actor, activity, ability, mode, reasons) {
  if (!on() || !strengthAttack(activity, ability, mode)) return [];
  const item = featureItem(actor, IDENTIFIER);
  if (!item) return [];
  const reckless = reasons.some(reason => reason.who === "reckless") || !!recklessEffect(actor);
  if (!reckless || !ownTurn(actor) || usedThisTurn(actor, TURN_FLAG)) return [];
  return [{ key: "brutalStrike", mode: 0, who: "brutal", feature: item.name, forgo: true, off: true }];
}

/** Open the dialog for the chip, like Reckless (same client setting). */
export function asksBrutal(reasons, config) {
  if (!reasons.some(reason => reason.who === "brutal")) return false;
  return setting("recklessAsk") && !skipKeyHeld(config);
}

/** Dialog clicks: Brutal Strike on declares Reckless, Reckless off drops Brutal Strike. */
export function linkBrutal(reasons, changed) {
  const brutal = reasons.find(reason => reason.who === "brutal");
  const ask = reasons.find(reason => reason.who === "reckless" && reason.ask);
  if (!brutal || !ask) return;
  if (changed === brutal && !brutal.off) ask.off = false;
  if (changed === ask && ask.off) brutal.off = true;
}

/**
 * Did this attack give up its Advantage for Brutal Strike? The chip was on, or the Reckless chip
 * was clicked off, and it was rolled normal with no Disadvantage.
 */
function brutalForgone(roll) {
  const data = roll?.options?.[MODULE_ID];
  if (!data) return false;
  const reasons = data.reasons ?? [];
  const chip = reasons.some(reason => reason.who === "brutal" && !reason.off);
  const recklessOff = reasons.some(reason => reason.who === "reckless" && !reason.ask && reason.off);
  if (!chip && !recklessOff) return false;
  if (data.base?.disadvantage || reasons.some(reason => !reason.off && reason.mode < 0)) return false;
  return (roll.options.advantageMode ?? 0) === CONFIG.Dice.D20Roll.ADV_MODE.NORMAL;
}

/** The Brutal Strike item when this damage roll qualifies. */
function brutalFor(actor, message) {
  if (!isDamageMessage(message)) return null;
  const item = featureItem(actor, IDENTIFIER);
  if (!item) return null;
  const attack = attackFor(message)?.roll;
  // Not on a miss against a known AC
  if (!attack || !brutalForgone(attack) || attack.isFailure === true) return null;
  return usedThisTurn(actor, TURN_FLAG) ? null : item;
}

function blowName(key) {
  return game.i18n.localize(`${I18N}.Brutal.Blows.${key}.Name`);
}

export const brutalStrike = {
  id: "brutalStrike",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: on,

  findSource(actor, { message }) {
    const item = brutalFor(actor, message);
    if (!item) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.Brutal.Use`, { name: escape(item.name), formula: brutalDice(actor), max: maxBlows(actor) }));
  },

  async use({ message, rollIndex, actor, source }) {
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Brutal.AlreadyUsed`, { name: source.name }));
      return;
    }
    const target = struckToken(message);
    if (!target) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Brutal.NeedTarget`, { name: source.name }));
      return;
    }
    const blows = await pickBlows(source, availableBlows(actor), maxBlows(actor), target.name, brutalDice(actor));
    if (!blows) return;

    const roll = await rollExtraDamage(actor, message, rollIndex, brutalDice(actor), { flavor: source.name });
    await addRollToMessage(message, roll, rolledEntry(this.id, source, roll, { type: roll.options.type, blows, target: target.name }));
    await markUsedThisTurn(actor, TURN_FLAG);
    // The GM's browser reads the chosen effects from the entry just saved
    const sent = await askGM("brutalStrike", { messageId: message.id, target: target.uuid });
    if (!sent) ui.notifications.warn(game.i18n.format(`${I18N}.Brutal.NotApplied`, { name: source.name }));
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Brutal.Used`, {
      name: escape(entry.name),
      formula: entry.formula ?? "",
      result: entry.result ?? "",
      type: damageTypeLabel(entry.type),
      blows: blowList(entry)
    });
  },

  refund({ message, entryIndex }) {
    return askGM("brutalUndo", { messageId: message.id, index: entryIndex });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.Brutal.UndoRequest`, { name: escape(entry.name), blows: blowList(entry), target: escape(entry.target) });
  }
};

/** "Forceful Blow (pushed 15 ft), Hamstring Blow" for a tooltip. */
function blowList(entry) {
  return (entry.blows ?? []).map(key => {
    const name = blowName(key);
    if (key !== "forceful" || !entry.pushed) return name;
    const note = entry.pushed.spaces
      ? game.i18n.format(`${I18N}.Brutal.Pushed`, { distance: entry.pushed.spaces * 5 })
      : game.i18n.localize(`${I18N}.Brutal.Blocked`);
    return `${name} (${note})`;
  }).join(", ");
}

/** Ask which effects to use: one, or two different ones from level 17. Null if closed. */
async function pickBlows(feature, blows, max, target, formula) {
  const { DialogV2 } = foundry.applications.api;
  // Like Divine Smite's menu: the name, a short summary on the right, the full rule on hover
  const rows = blows.map(blow => `<label class="crowleys-qol-strike" data-tooltip="${escape(game.i18n.localize(`${I18N}.Brutal.Blows.${blow.key}.Text`))}">
      <input type="checkbox" name="blow" value="${blow.key}">
      <span>${escape(blowName(blow.key))}</span>
      <span class="crowleys-qol-strike-cost">${escape(game.i18n.localize(`${I18N}.Brutal.Blows.${blow.key}.Short`))}</span>
    </label>`).join("");
  const content = `<p>${escape(game.i18n.format(`${I18N}.Brutal.Pick`, { max, target, formula }))}</p>
    <div class="crowleys-qol-strikes">${rows}</div>`;

  const keys = await DialogV2.wait({
    window: { title: feature.name, icon: "fa-solid fa-hammer" },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog.element ?? event?.target?.element;
      const boxes = [...root.querySelectorAll('input[name="blow"]')];
      const update = () => {
        const ticked = boxes.filter(box => box.checked).length;
        for (const box of boxes) if (!box.checked) box.disabled = ticked >= max;
      };
      boxes.forEach(box => box.addEventListener("change", update));
      update();
    },
    buttons: [
      {
        action: "strike",
        label: game.i18n.localize(`${I18N}.Brutal.Confirm`),
        icon: "fa-solid fa-hammer",
        default: true,
        callback: (event, button) => [...button.form.querySelectorAll('input[name="blow"]:checked')].map(box => box.value)
      },
      { action: "cancel", label: game.i18n.localize(`${I18N}.Brutal.Cancel`) }
    ]
  });
  if (!Array.isArray(keys) || !keys.length) return null;
  const chosen = blows.filter(blow => keys.includes(blow.key)).map(blow => blow.key);
  return chosen.length && chosen.length <= max ? chosen : null;
}

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

/** Carry out the effects saved on the newest unapplied Brutal Strike entry, for the barbarian's owner. */
registerSocketHandler("brutalStrike", async ({ messageId, target }, user) => {
  const found = on() ? ownSpeaker(messageId, user) : null;
  if (!found || !isDamageMessage(found.message) || !featureItem(found.actor, IDENTIFIER)) return false;
  const { message, actor } = found;
  const entries = getUsedEntries(message);
  const index = entries.findLastIndex(entry => entry.id === "brutalStrike" && !entry.applied);
  if (index === -1) return false;
  const token = await requestedToken(message, target);
  if (!token) return false;

  // Allowed effects only, no repeats, never more than the barbarian's limit
  const allowed = availableBlows(actor).map(blow => blow.key);
  const blows = [...new Set(entries[index].blows ?? [])].filter(key => allowed.includes(key)).slice(0, maxBlows(actor));
  // Marked first, so a second request finds nothing to do
  await updateUsedEntry(message, index, { applied: true, blows });

  const placed = [];
  let pushed = null;
  for (const key of blows) {
    if (key === "forceful") {
      const attacker = speakerToken(message);
      if (attacker && attacker.parent === token.parent) {
        const result = await pushToken(attacker, token, 3);
        if (result) pushed = { token: token.uuid, from: result.from, spaces: result.spaces };
      }
    } else {
      const effect = await placeBlow(key, actor, token.actor, message);
      if (effect) placed.push({ holder: token.actor.uuid, id: effect.id });
    }
  }
  await updateUsedEntry(message, index, { pushed, placed, refundable: !!pushed?.spaces || placed.length > 0 });
});

/** Put Hamstrung, Staggered or Sundered on the target until the barbarian's next turn. */
async function placeBlow(key, actor, holder, message) {
  const blow = BLOWS.find(each => each.key === key);
  const row = blow?.mark ? MARKS.find(mark => mark.key === blow.mark) : null;
  const found = row ? blowActivity(actor, row) : null;
  const item = found?.item ?? featureItem(actor, row ? IMPROVED : IDENTIFIER);
  const activity = found?.activity ?? null;
  const source = row ? await activityEffect(activity) : item?.effects?.get(HAMSTRUNG_ID) ?? item?.effects?.contents?.[0] ?? null;

  const base = source?.toObject() ?? { name: blowName(key), img: item?.img ?? null };
  delete base._id;
  // No PHB effect to copy: Hamstring Blow's -15 feet the way Slow does it
  if (!source && key === "hamstring") {
    base.system = { changes: [{ key: "system.attributes.movement.bonus", type: "add", value: "-15" }] };
  }
  const data = foundry.utils.mergeObject(base, {
    disabled: false,
    transfer: false,
    ...untilYourNextTurn(actor, "turnStart"),
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    _stats: { duplicateSource: source?.uuid ?? null, compendiumSource: null },
    system: { origin: { item: item?.uuid ?? null, activity: activity?.uuid ?? null } },
    flags: { [MODULE_ID]: { brutal: key, brutalFrom: message.id, ...(row ? { mark: row.key } : {}) } }
  });

  // One of each at a time: a new blow starts it over
  const old = holder.effects.filter(effect => effect.getFlag(MODULE_ID, "brutal") === key).map(effect => effect.id);
  if (old.length) await holder.deleteEmbeddedDocuments("ActiveEffect", old);
  return ActiveEffect.implementation.create(data, { parent: holder });
}

/** The first effect the activity applies that still exists (3.0.0's Sundering Blow lists a missing one). */
export async function activityEffect(activity) {
  for (const profile of activity?.applicableEffects ?? activity?.effects ?? []) {
    const effect = await profileEffect(profile, activity.item);
    if (effect) return effect;
  }
  return null;
}

/** The player's undo: push the target back and remove what Brutal Strike placed. The damage stays. */
registerSocketHandler("brutalUndo", async ({ messageId, index }, user) => {
  const found = ownSpeaker(messageId, user);
  if (!found) return false;
  const { message } = found;
  const entry = getUsedEntries(message)[index];
  if (entry?.id !== "brutalStrike" || !entry.applied || entry.refunded) return false;

  if (entry.pushed?.spaces) await pushBack(entry.pushed.token, entry.pushed.from);
  for (const { holder, id } of entry.placed ?? []) {
    const doc = await fromUuid(holder);
    const effect = doc?.effects?.get(id);
    // Only effects this Brutal Strike placed
    if (effect?.getFlag(MODULE_ID, "brutalFrom") === message.id) await effect.delete();
  }
  await updateUsedEntry(message, index, { refunded: true });
});
