import { MODULE_ID, I18N } from "../../constants.js";
import { addRollToMessage, getUsedEntries, updateUsedEntry, isDamageMessage, rulesVersion } from "../rolls.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { tokenDocument, speakerToken } from "../distance.js";
import { rollExtraDamage, attackFor, damageTypeLabel, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";
import { MARKS } from "../marks.js";
import { recklessEffect, strengthAttack, skipKeyHeld } from "./reckless-attack.js";
import { untilYourNextTurn, pushToken } from "./weapon-masteries.js";

// 0.9.11: Brutal Strike, Advantage given up on a Reckless turn (How and Why 7w).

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
  return game.settings.get(MODULE_ID, "brutalStrikeEnabled") && rulesVersion() === "modern";
}

/** The actor's item with this identifier, skipping dnd5e's cached copies. */
function featureItem(actor, identifier) {
  const items = actor?.identifiedItems?.get(identifier) ?? actor?.items?.filter(item => item.system?.identifier === identifier) ?? [];
  return [...items].find(item => !item.getFlag?.("dnd5e", "cachedFor")) ?? null;
}

function barbarianLevel(actor) {
  return actor?.classes?.barbarian?.system?.levels ?? 0;
}

/** Two different effects from level 17. */
function maxBlows(actor) {
  return barbarianLevel(actor) >= 17 ? 2 : 1;
}

/** The class scale value, 1d10 or 2d10. */
function brutalDice(actor) {
  const scale = actor?.system?.scale?.barbarian?.[IDENTIFIER];
  const formula = String(scale?.formula ?? "");
  if (/^\d*d\d+$/.test(formula)) return formula;
  return barbarianLevel(actor) >= 17 ? "2d10" : "1d10";
}

/** In combat, only on the barbarian's own turn. */
function ownTurn(actor) {
  const combat = game.combats?.find(c => c.started && c.combatants?.some(each => each.actor === actor || each.actor?.uuid === actor.uuid));
  if (!combat) return true;
  const current = combat.combatant?.actor;
  return current === actor || current?.uuid === actor.uuid;
}

/** Options the barbarian has: the Improved two from level 13. */
function availableBlows(actor) {
  const improved = !!featureItem(actor, IMPROVED);
  return BLOWS.filter(blow => !blow.improved || improved);
}

/**
 * The attack dialog's chip, off until clicked: gives up every Advantage for Brutal Strike.
 * Offered while Reckless is on or being asked about, once per turn.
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
  if (!game.settings.get(MODULE_ID, "recklessAsk")) return false;
  return !skipKeyHeld(config);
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
 * Did this attack give up its Advantage for Brutal Strike? The chip was on, or the
 * Reckless chip was clicked off; rolled normal, with no Disadvantage.
 */
export function brutalForgone(roll) {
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
  if (!attack || !brutalForgone(attack)) return null;
  // A miss against a known AC
  if (attack.isFailure === true) return null;
  if (usedThisTurn(actor, TURN_FLAG)) return null;
  return item;
}

/** The creature hit: the first target saved on the damage roll, else the one targeted now. */
function brutalTarget(message) {
  const saved = (message.system?.targets ?? []).map(target => tokenDocument(target.token)).find(Boolean);
  if (saved) return saved;
  const current = [...(game.user.targets ?? [])].map(token => token.document).filter(Boolean);
  return current.length === 1 ? current[0] : null;
}

function blowName(key) {
  return game.i18n.localize(`${I18N}.Brutal.Blows.${key}.Name`);
}

export const brutalStrike = {
  id: "brutalStrike",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return on();
  },

  findSource(actor, { message }) {
    const item = brutalFor(actor, message);
    if (!item) return null;
    return {
      uuid: item.uuid,
      name: item.name,
      img: item.img,
      label: game.i18n.format(`${I18N}.Brutal.Use`, { name: escape(item.name), formula: brutalDice(actor), max: maxBlows(actor) })
    };
  },

  async use({ message, rollIndex, actor, source }) {
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Brutal.AlreadyUsed`, { name: source.name }));
      return;
    }
    const target = brutalTarget(message);
    if (!target) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Brutal.NeedTarget`, { name: source.name }));
      return;
    }
    const blows = await pickBlows(source, availableBlows(actor), maxBlows(actor), target.name);
    if (!blows) return;

    const roll = await rollExtraDamage(actor, message, rollIndex, brutalDice(actor), { flavor: source.name });
    await addRollToMessage(message, roll, {
      id: this.id,
      name: source.name,
      img: source.img,
      text: `+${roll.total}`,
      formula: roll.formula,
      result: roll.total,
      type: roll.options.type,
      blows,
      target: target.name
    });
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

/** Ask which effects to use: one, or two different ones from level 17. */
async function pickBlows(feature, blows, max, target) {
  const { DialogV2 } = foundry.applications.api;
  const rows = blows.map(blow => `<label class="crowleys-qol-strike">
      <input type="checkbox" name="blow" value="${blow.key}">
      <span>${escape(blowName(blow.key))}: ${escape(game.i18n.localize(`${I18N}.Brutal.Blows.${blow.key}.Text`))}</span>
    </label>`).join("");
  const content = `<p>${escape(game.i18n.format(`${I18N}.Brutal.Pick`, { max, target }))}</p>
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

/**
 * Carry out the effects saved on the newest unapplied Brutal Strike entry.
 * Only the barbarian's owner may ask, against a creature saved as the roll's target.
 */
registerSocketHandler("brutalStrike", async ({ messageId, target }, user) => {
  const message = game.messages.get(messageId);
  const actor = message ? ChatMessage.getSpeakerActor(message.speaker) : null;
  if (!actor?.testUserPermission?.(user, "OWNER")) return false;
  const entries = getUsedEntries(message);
  const index = entries.findLastIndex(entry => entry.id === "brutalStrike" && !entry.applied);
  if (index === -1) return false;
  const entry = entries[index];

  const token = tokenDocument(target) ?? await fromUuid(target);
  if (token?.documentName !== "Token" || !token.actor) return false;
  const saved = (message.system?.targets ?? []).map(each => each.token).filter(Boolean);
  if (saved.length && !saved.includes(token.uuid)) return false;

  // Allowed effects only, no repeats, never more than the barbarian's limit
  const allowed = availableBlows(actor).map(blow => blow.key);
  const blows = [...new Set(entry.blows ?? [])].filter(key => allowed.includes(key)).slice(0, maxBlows(actor));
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
  const item = featureItem(actor, row ? IMPROVED : IDENTIFIER);
  const activity = row ? item?.system?.activities?.get?.(row.activity) : null;
  const source = row ? activityEffect(activity) : item?.effects?.get(HAMSTRUNG_ID) ?? item?.effects?.contents?.[0] ?? null;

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
    _stats: { duplicateSource: source?.uuid ?? null, compendiumSource: null },
    system: { origin: { item: item?.uuid ?? null, activity: activity?.uuid ?? null } },
    flags: { [MODULE_ID]: { brutal: key, brutalFrom: message.id, ...(row ? { mark: row.key } : {}) } }
  });
  if (CONST.ACTIVE_EFFECT_SHOW_ICON?.ALWAYS !== undefined) data.showIcon = CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS;

  // One of each at a time: a new blow starts it over
  const old = holder.effects.filter(effect => effect.getFlag(MODULE_ID, "brutal") === key).map(effect => effect.id);
  if (old.length) await holder.deleteEmbeddedDocuments("ActiveEffect", old);
  return ActiveEffect.implementation.create(data, { parent: holder });
}

/** The effect an activity applies, like dnd5e's effect tray reads it. */
function activityEffect(activity) {
  const profile = activity?.applicableEffects?.[0] ?? activity?.effects?.[0];
  if (!profile) return null;
  return profile.effect ?? (profile.documentName === "ActiveEffect" ? profile : activity.item?.effects?.get(profile._id) ?? null);
}

/** The player's undo: push the target back and remove what Brutal Strike placed. The damage stays. */
registerSocketHandler("brutalUndo", async ({ messageId, index }, user) => {
  const message = game.messages.get(messageId);
  const actor = message ? ChatMessage.getSpeakerActor(message.speaker) : null;
  if (!actor?.testUserPermission?.(user, "OWNER")) return false;
  const entry = getUsedEntries(message)[index];
  if (entry?.id !== "brutalStrike" || !entry.applied || entry.refunded) return false;

  if (entry.pushed?.spaces) {
    const token = await fromUuid(entry.pushed.token);
    if (token) await token.update({ x: entry.pushed.from.x, y: entry.pushed.from.y, action: "displace" });
  }
  for (const { holder, id } of entry.placed ?? []) {
    const doc = await fromUuid(holder);
    const effect = doc?.effects?.get(id);
    // Only effects this Brutal Strike placed
    if (effect?.getFlag(MODULE_ID, "brutalFrom") === message.id) await effect.delete();
  }
  await updateUsedEntry(message, index, { refunded: true });
});

function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}
