import { MODULE_ID, I18N } from "../../constants.js";
import { isDamageMessage, addRollToMessage, getUsedEntries, updateUsedEntry, rulesVersion } from "../rolls.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { tokenDocument } from "../distance.js";
import { rollExtraDamage, weaponOf, knownMiss, sizeAbove, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";
import { enchantedBy } from "../items.js";

// 0.9.13: Eldritch Smite on the hit's own roll, with Prone (How and Why 7y).

const IDENTIFIER = "eldritch-smite";
const PACT_BLADE = "pact-of-the-blade";
/** Actor flag: the turn Eldritch Smite was used. */
const TURN_FLAG = "eldritchSmiteTurn";

function on() {
  return game.settings.get(MODULE_ID, "eldritchSmiteEnabled") && rulesVersion() === "modern";
}

/** The actor's item with this identifier, skipping dnd5e's cached copies. */
function featureItem(actor, identifier) {
  const items = actor?.identifiedItems?.get(identifier) ?? actor?.items?.filter(item => item.system?.identifier === identifier) ?? [];
  return [...items].find(item => !item.getFlag?.("dnd5e", "cachedFor")) ?? null;
}

/** The Pact Magic slot, when one is left. */
function pactSlot(actor) {
  const pact = actor?.system?.spells?.pact;
  return pact?.value > 0 && pact.level > 0 ? { level: pact.level, left: pact.value } : null;
}

function isMeleeWeapon(weapon) {
  return String(weapon?.system?.type?.value ?? "").endsWith("M") && weapon.system?.identifier !== "unarmed-strike";
}

/**
 * The weapon bonded by Pact of the Blade's enchantment. With no weapon bonded
 * that way, any melee weapon counts, since the player may track the bond by hand.
 */
function isPactWeapon(actor, weapon) {
  if (!weapon) return false;
  if (enchantedBy(weapon, PACT_BLADE)) return true;
  const bonded = actor.items.some(item => item.type === "weapon" && enchantedBy(item, PACT_BLADE));
  return !bonded && isMeleeWeapon(weapon);
}

/** The creature hit: the first target saved on the damage roll, else the one targeted now. */
function struckToken(message) {
  const saved = (message.system?.targets ?? []).map(target => tokenDocument(target.token)).find(Boolean);
  if (saved) return saved;
  const current = [...(game.user.targets ?? [])].map(token => token.document).filter(Boolean);
  return current.length === 1 ? current[0] : null;
}

export const eldritchSmite = {
  id: "eldritchSmite",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return on();
  },

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || knownMiss(message)) return null;
    if (!isPactWeapon(actor, weaponOf(message))) return null;
    const feature = featureItem(actor, IDENTIFIER);
    const slot = pactSlot(actor);
    if (!feature || !slot || usedThisTurn(actor, TURN_FLAG)) return null;
    return {
      uuid: feature.uuid,
      name: feature.name,
      img: feature.img,
      uses: slot.left,
      label: game.i18n.format(`${I18N}.EldritchSmite.Use`, { name: escape(feature.name), dice: `${1 + slot.level}d8`, left: slot.left })
    };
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
    // Prone straight away on a Huge or smaller target; the marker undoes it
    const target = struckToken(message);
    const prone = !!target?.actor && !sizeAbove(target.actor, "huge");

    const roll = await rollExtraDamage(actor, message, rollIndex, `${1 + slot.level}d8`, { type: "force", flavor: source.name });
    await addRollToMessage(message, roll, {
      id: this.id,
      name: source.name,
      img: source.img,
      text: `+${roll.total}`,
      formula: roll.formula,
      result: roll.total,
      slot: slot.level,
      prone,
      target: target?.name ?? ""
    });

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
      const target = escape(entry.target);
      return game.i18n.format(`${I18N}.EldritchSmite.${entry.refunded ? "Undone" : "Prone"}`, { target });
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

/** Knock the target Prone. Only the warlock's owner may ask, for a saved target, Huge or smaller. */
registerSocketHandler("eldritchSmiteProne", async ({ messageId, target }, user) => {
  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  const actor = message ? ChatMessage.getSpeakerActor(message.speaker) : null;
  if (!message || !isDamageMessage(message) || !actor?.testUserPermission?.(user, "OWNER")) return false;
  const entries = getUsedEntries(message);
  const index = entries.findLastIndex(entry => entry.id === "eldritchSmite" && entry.prone && !entry.proneResult);
  if (index === -1) return false;

  const token = tokenDocument(target) ?? (typeof target === "string" ? await fromUuid(target) : null);
  if (token?.documentName !== "Token" || !token.actor) return false;
  const saved = (message.system?.targets ?? []).map(each => each.token).filter(Boolean);
  if (saved.length && !saved.includes(token.uuid)) return false;

  if (sizeAbove(token.actor, "huge")) {
    await updateUsedEntry(message, index, { proneResult: "tooBig" });
    return false;
  }
  // Already Prone: nothing to place, so nothing to undo
  if (token.actor.statuses?.has("prone")) {
    await updateUsedEntry(message, index, { proneResult: "already" });
    return;
  }
  // A marker of its own with the Prone icon, which is the undo button. Saved first, so a second request does nothing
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
    refundable: true
  });
  await message.update({ [`flags.${MODULE_ID}.used`]: used });
  await token.actor.toggleStatusEffect("prone", { active: true });
});

/** The player's undo: take the Prone off again. The damage and the slot stay. */
registerSocketHandler("eldritchSmiteUndo", async ({ messageId, index }, user) => {
  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  const actor = message ? ChatMessage.getSpeakerActor(message.speaker) : null;
  if (!actor?.testUserPermission?.(user, "OWNER")) return false;
  const entry = getUsedEntries(message)[index];
  if (entry?.id !== "eldritchSmite" || entry.kind !== "prone" || entry.refunded) return false;

  const token = tokenDocument(entry.proneToken) ?? await fromUuid(entry.proneToken);
  if (token?.actor) await token.actor.toggleStatusEffect("prone", { active: false });
  const used = getUsedEntries(message);
  used[index] = { ...used[index], refunded: true };
  if (used[entry.smiteIndex]?.id === "eldritchSmite") used[entry.smiteIndex] = { ...used[entry.smiteIndex], proneResult: "undone" };
  await message.update({ [`flags.${MODULE_ID}.used`]: used });
});

/** dnd5e's Prone condition icon. */
function proneIcon() {
  const status = CONFIG.statusEffects?.find?.(effect => effect.id === "prone");
  return status?.img ?? CONFIG.DND5E?.conditionTypes?.prone?.img ?? "icons/svg/falling.svg";
}

function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}
