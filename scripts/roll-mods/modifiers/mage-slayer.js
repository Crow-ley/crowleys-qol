import { MODULE_ID, I18N } from "../../constants.js";
import { setting, guard, chatLog, escape } from "../../util.js";
import {
  getRolls, isSavingThrow, rollTarget, rulesVersion, succeedRoll, restoreRoll, sourceOf, addUsedEntry, visiblyPassed, challengeKnown
} from "../rolls.js";
import { featureItem, changeSpent } from "../items.js";

// Mage Slayer (2024, How and Why 7zr): Guarded Mind on a failed save, Concentration Breaker on a concentration save.

const IDENTIFIER = "mage-slayer";
const MENTAL = ["int", "wis", "cha"];

/** Turns a failed Intelligence, Wisdom or Charisma save into a success, spending the feat's use. */
export const guardedMind = {
  id: "guardedMind",
  rules: ["modern"],
  oncePerRoll: true,
  againAfterRefund: true,
  enabled: () => setting("mageSlayerEnabled"),

  findSource(actor, { message, roll }) {
    if (!isSavingThrow(message) || !MENTAL.includes(message.system?.ability ?? roll?.options?.ability)) return null;
    const dc = rollTarget(roll);
    if (dc === null || visiblyPassed(message, roll)) return null;
    const feature = featureItem(actor, IDENTIFIER);
    const uses = feature?.system.uses?.value ?? 0;
    if (!feature || uses < 1) return null;
    // A hidden DC stays hidden in the label
    const key = challengeKnown(message) ? "Use" : "UseHidden";
    return sourceOf(feature, game.i18n.format(`${I18N}.MageSlayer.${key}`, { name: escape(feature.name), dc }), { uses });
  },

  async use({ message, rollIndex, actor, source: feature }) {
    // Another client may have spent the use since the button was drawn
    if ((feature.system.uses?.value ?? 0) < 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.MageSlayer.NoUses`, { name: feature.name }));
      return;
    }
    const hidden = !challengeKnown(message);
    const original = getRolls(message)[rollIndex];
    const target = rollTarget(original);
    if (hidden && target !== null && original.total >= target) {
      // Shown on a hidden save that had already passed: nothing to change, the use is still spent so nothing leaks
      await addUsedEntry(message, {
        id: this.id, name: feature.name, img: feature.img, text: `${original.total}→✓`, previous: original.total, hidden,
        rollIndex, before: original.toJSON(), after: original.total, afterFormula: original.formula, refundable: true, refunded: false
      });
    } else {
      await succeedRoll(message, rollIndex, ({ previous, dc }) => ({
        id: this.id, name: feature.name, img: feature.img, text: hidden ? `${previous}→✓` : `${previous}→${dc}`, previous, dc, hidden, refundable: true, refunded: false
      }), { flavor: feature.name });
    }
    // Spent after the roll is saved, so a failure never costs a use
    await changeSpent(feature, 1);
  },

  /** Put the roll back and give the use back, while the roll is still as Guarded Mind left it. */
  async refund({ message, entryIndex, entry, actor }) {
    const roll = getRolls(message)[entry.rollIndex];
    if (!roll || !entry.before || roll.total !== entry.after || roll.formula !== entry.afterFormula) {
      ui.notifications.warn(game.i18n.format(`${I18N}.MageSlayer.UndoRefused`, { name: entry.name }));
      return;
    }
    await restoreRoll(message, entry.rollIndex, entry.before, entryIndex, { refunded: true });
    // The actor's own feat, since the entry sits on a message its author can edit
    const feature = featureItem(actor, IDENTIFIER);
    if (feature) await changeSpent(feature, -1);
  },

  usedTooltip(entry) {
    const key = entry.hidden ? "UsedHidden" : "Used";
    return game.i18n.format(`${I18N}.MageSlayer.${key}`, { name: escape(entry.name), previous: entry.previous, dc: entry.dc });
  },

  refundTooltip(entry) {
    const key = entry.hidden ? "UndoHidden" : "Undo";
    return game.i18n.format(`${I18N}.MageSlayer.${key}`, { name: escape(entry.name), previous: entry.previous, dc: entry.dc });
  }
};

/* -------------------------------------------- */
/*  Concentration Breaker                       */
/* -------------------------------------------- */

// dnd5e posts the concentration prompt when hit points drop, and the save it rolls names no prompt.
// So the hit marks the prompt, and the next concentration save finds the newest unanswered marked prompt.

/** Creatures just damaged by a Mage Slayer, by actor uuid. The prompt follows within moments. */
const PENDING = new Map();
const WINDOW = 10000;
const SCAN = 60;
const FLAG = "concentrationBreaker";

export function initMageSlayer() {
  Hooks.on("dnd5e.preApplyDamage", guard("Mage Slayer", noteDamage));
  Hooks.on("preCreateChatMessage", guard("Mage Slayer", markPrompt));
  Hooks.on("dnd5e.applyDamage", guard("Mage Slayer", forgetNote));
}

/** The update and its prompt are done, so a note left over from a cancelled update can't mark a later prompt. */
function forgetNote(actor) {
  PENDING.delete(actor?.uuid);
}

/** Runs on the browser that applies the damage, which also posts the prompt. */
function noteDamage(actor, amount, updates, options) {
  if (!setting("mageSlayerEnabled") || rulesVersion() !== "modern" || !(amount > 0)) return;
  if (!actor.concentration?.effects?.size) return;
  const origin = options?.origin ?? options?.originatingMessage;
  const attacker = origin?.getAssociatedActor?.();
  if (!attacker || attacker.uuid === actor.uuid || !featureItem(attacker, IDENTIFIER)) return;
  PENDING.set(actor.uuid, { by: attacker.uuid, name: attacker.name, until: Date.now() + WINDOW });
}

function markPrompt(message) {
  if (!PENDING.size || message.type !== "prompt") return;
  if (!message.system?.buttons?.some(button => button.type === "concentration")) return;
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  const found = actor ? PENDING.get(actor.uuid) : null;
  if (!found) return;
  PENDING.delete(actor.uuid);
  if (found.until < Date.now()) return;
  message.updateSource({ flags: { [MODULE_ID]: { [FLAG]: { by: found.by, name: found.name } } } });
}

/** The Disadvantage chip for a concentration save, or none. Read from chat, so it needs no write by the roller. */
export function breakerReasons(actor) {
  if (!setting("mageSlayerEnabled") || rulesVersion() !== "modern") return [];
  const messages = chatLog();
  for (let i = messages.length - 1; i >= Math.max(0, messages.length - SCAN); i--) {
    const message = messages[i];
    const marked = message.type === "prompt" ? message.getFlag(MODULE_ID, FLAG) : null;
    const concentrationSave = message.type === "save" && message.system?.type === "concentration";
    if (!marked && !concentrationSave) continue;
    if (ChatMessage.getSpeakerActor(message.speaker)?.uuid !== actor.uuid) continue;
    // An earlier concentration save already answered the marked prompt
    if (!marked) return [];
    const slayer = typeof marked.by === "string" ? fromUuidSync(marked.by, { strict: false }) : null;
    const feature = slayer?.documentName === "Actor" ? featureItem(slayer, IDENTIFIER) : null;
    // The flag sits on a message its author can write, so the Mage Slayer must be theirs
    if (!feature || !(message.author?.isGM || slayer.testUserPermission(message.author, "OWNER"))) return [];
    return [{ key: FLAG, mode: -1, who: "breaker", feature: feature.name, by: slayer.name }];
  }
  return [];
}
