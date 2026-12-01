import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { USED, isDamageMessage, addRollToMessage, getUsedEntries, updateUsedEntry, updateRollMessage, rulesVersion, sourceOf, rolledEntry } from "../rolls.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken } from "../../socket.js";
import { tokenDocument } from "../distance.js";
import { rollExtraDamage, weaponOf, knownMiss, sizeAbove, struckToken, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";
import { featureItem, enchantedBy } from "../items.js";

// Eldritch Smite on the hit's own roll, with Prone (How and Why 7y).

const IDENTIFIER = "eldritch-smite";
const PACT_BLADE = "pact-of-the-blade";
const TURN_FLAG = "eldritchSmiteTurn";

function eldritchSmiteOn() {
  return setting("eldritchSmiteEnabled") && rulesVersion() === "modern";
}

/** The Pact Magic slot, when one is left. */
function pactSlot(actor) {
  const pact = actor?.system?.spells?.pact;
  return pact?.value > 0 && pact.level > 0 ? { level: pact.level, left: pact.value } : null;
}

function isMeleeWeapon(weapon) {
  return String(weapon?.system?.type?.value ?? "").endsWith("M") && weapon.system?.identifier !== "unarmed-strike";
}

/** Bonded by Pact of the Blade, or any melee weapon when none is. */
function isPactWeapon(actor, weapon) {
  if (!weapon) return false;
  if (enchantedBy(weapon, PACT_BLADE)) return true;
  const bonded = actor.items.some(item => item.type === "weapon" && enchantedBy(item, PACT_BLADE));
  return !bonded && isMeleeWeapon(weapon);
}

export const eldritchSmite = {
  id: "eldritchSmite",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: eldritchSmiteOn,

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || knownMiss(message)) return null;
    if (!isPactWeapon(actor, weaponOf(message))) return null;
    const feature = featureItem(actor, IDENTIFIER);
    const slot = pactSlot(actor);
    if (!feature || !slot || usedThisTurn(actor, TURN_FLAG)) return null;
    const label = game.i18n.format(`${I18N}.EldritchSmite.Use`, { name: escape(feature.name), dice: `${1 + slot.level}d8`, left: slot.left });
    return sourceOf(feature, label, { uses: slot.left });
  },

  async use({ message, rollIndex, actor, source }) {
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.EldritchSmite.AlreadyUsed`, { name: source.name }));
      return;
    }
    const slot = pactSlot(actor);
    if (!slot) {
      ui.notifications.warn(game.i18n.format(`${I18N}.EldritchSmite.NoSlot`, { name: source.name }));
      return;
    }
    // Prone straight away on a Huge or smaller target. Its marker undoes it.
    const target = struckToken(message);
    const prone = !!target?.actor && !sizeAbove(target.actor, "huge");

    const roll = await rollExtraDamage(actor, message, rollIndex, `${1 + slot.level}d8`, { type: "force", flavor: source.name });
    await addRollToMessage(message, roll, rolledEntry(this.id, source, roll, { slot: slot.level, prone, target: target?.name ?? "" }));

    // Spent after the roll is saved, so a failure never costs the slot
    const pact = actor.system.spells.pact;
    await actor.update({ "system.spells.pact.value": Math.max(0, pact.value - 1) });
    await markUsedThisTurn(actor, TURN_FLAG);

    if (!prone) return;
    const sent = await askGM("eldritchSmiteProne", { messageId: message.id, target: target.uuid });
    if (!sent) ui.notifications.warn(game.i18n.format(`${I18N}.EldritchSmite.NotProne`, { name: source.name }));
  },

  usedTooltip(entry) {
    if (entry.kind === "prone") {
      return game.i18n.format(`${I18N}.EldritchSmite.${entry.refunded ? "Undone" : "Prone"}`, { target: escape(entry.target) });
    }
    const values = { name: escape(entry.name), formula: entry.formula ?? "", result: entry.result ?? "", level: entry.slot ?? "", target: escape(entry.target) };
    const used = game.i18n.format(`${I18N}.EldritchSmite.Used`, values);
    const key = { prone: "Prone", already: "Already", tooBig: "TooBig", undone: "Undone" }[entry.proneResult];
    return key ? `${used} ${game.i18n.format(`${I18N}.EldritchSmite.${key}`, values)}` : used;
  },

  refund({ message, entryIndex }) {
    return askGM("eldritchSmiteUndo", { messageId: message.id, index: entryIndex });
  },

  refundTooltip(entry) {
    return game.i18n.format(`${I18N}.EldritchSmite.UndoRequest`, { name: escape(entry.name), target: escape(entry.target) });
  }
};

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

/** Knock the target Prone for the warlock's owner: a saved target, Huge or smaller. */
registerSocketHandler("eldritchSmiteProne", async ({ messageId, target }, user) => {
  const found = eldritchSmiteOn() ? ownSpeaker(messageId, user) : null;
  if (!found || !isDamageMessage(found.message) || !featureItem(found.actor, IDENTIFIER)) return false;
  const { message } = found;
  const entries = getUsedEntries(message);
  const index = entries.findLastIndex(entry => entry.id === "eldritchSmite" && entry.prone && !entry.proneResult);
  if (index === -1) return false;
  const token = await requestedToken(message, target);
  if (!token) return false;

  if (sizeAbove(token.actor, "huge")) {
    await updateUsedEntry(message, index, { proneResult: "tooBig" });
    return false;
  }
  // Already Prone: nothing to place, so nothing to undo
  if (token.actor.statuses?.has("prone")) {
    await updateUsedEntry(message, index, { proneResult: "already" });
    return;
  }
  // A marker of its own with the Prone icon is the undo button. Saved first, so a second request does nothing.
  const used = getUsedEntries(message);
  used[index] = { ...used[index], proneResult: "prone" };
  used.push({
    id: "eldritchSmite",
    kind: "prone",
    name: entries[index].name,
    img: proneIcon(),
    text: game.i18n.localize(`${I18N}.EldritchSmite.ProneText`),
    target: token.name,
    proneToken: token.uuid,
    smiteIndex: index,
    // The Prone effect carries this message's id, and the undo removes only that one
    flagged: true,
    refundable: true
  });
  await updateRollMessage(message, { [USED]: used });
  const effect = await token.actor.toggleStatusEffect("prone", { active: true });
  if (effect?.documentName === "ActiveEffect") await effect.setFlag(MODULE_ID, "eldritchSmite", message.id);
});

/** The player's undo: take the Prone off again. The damage and the slot stay. */
registerSocketHandler("eldritchSmiteUndo", async ({ messageId, index }, user) => {
  const found = ownSpeaker(messageId, user);
  if (!found) return false;
  const { message } = found;
  const entry = getUsedEntries(message)[index];
  if (entry?.id !== "eldritchSmite" || entry.kind !== "prone" || entry.refunded) return false;

  if (entry.flagged) {
    // The entry is player-editable, so only a Prone this smite placed comes off
    const token = tokenDocument(entry.proneToken) ?? await fromUuid(entry.proneToken);
    const effect = token?.actor?.effects.find(each => each.getFlag(MODULE_ID, "eldritchSmite") === message.id);
    if (effect) await effect.delete();
  } else {
    // Entries from older builds: at least a creature this damage was aimed at
    const token = await requestedToken(message, entry.proneToken);
    if (!token) return false;
    await token.actor.toggleStatusEffect("prone", { active: false });
  }
  const used = getUsedEntries(message);
  used[index] = { ...used[index], refunded: true };
  if (used[entry.smiteIndex]?.id === "eldritchSmite") used[entry.smiteIndex] = { ...used[entry.smiteIndex], proneResult: "undone" };
  await updateRollMessage(message, { [USED]: used });
});

function proneIcon() {
  const status = CONFIG.statusEffects?.find?.(effect => effect.id === "prone");
  return status?.img ?? CONFIG.DND5E?.conditionTypes?.prone?.img ?? "icons/svg/falling.svg";
}
