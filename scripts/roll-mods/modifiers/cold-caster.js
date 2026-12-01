import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard } from "../../util.js";
import { getRolls, isDamageMessage, isSavingThrow, addUsedEntry, getUsedEntries, rulesVersion, sourceOf } from "../rolls.js";
import { featureItem } from "../items.js";
import { knownMiss, struckToken, isAttackDamage, usedThisTurn, markUsedThisTurn, autoUseOnDamage } from "../damage-bonus.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken } from "../../socket.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

// Cold Caster's Frostbite (Heroes of Faerûn; How and Why 7zzs): once per turn on a Cold hit,
// the target subtracts 1d4 from its next save before the end of the caster's next turn.

const TURN_FLAG = "coldCasterTurn";
/** On the target's effect: the caster's actor uuid. */
const FLAG = "frostbite";

function coldCasterOn() {
  return setting("coldCasterEnabled") && rulesVersion() === "modern";
}

function coldHit(message) {
  return isDamageMessage(message) && isAttackDamage(message) && getRolls(message).some(roll => roll.options?.type === "cold");
}

export const coldCaster = {
  id: "coldCaster",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: coldCasterOn,

  findSource(actor, { message }) {
    const item = featureItem(actor, "cold-caster");
    if (!item || !coldHit(message) || knownMiss(message) || usedThisTurn(actor, TURN_FLAG) || !struckToken(message)) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.ColdCaster.Use`, { name: escape(item.name) }));
  },

  async use({ message, source: item }) {
    const target = struckToken(message);
    if (!target) return ui.notifications.warn(game.i18n.format(`${I18N}.ColdCaster.NeedTarget`, { name: item.name }));
    if (!await askGM("coldCaster", { messageId: message.id, target: target.uuid })) {
      ui.notifications.warn(game.i18n.format(`${I18N}.ColdCaster.NotApplied`, { name: item.name }));
    }
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.ColdCaster.Used`, { name: escape(entry.name), target: escape(entry.target ?? "") });
  }
};

/** GM side: the target is rarely the caster's own creature. */
registerSocketHandler("coldCaster", async ({ messageId, target }, user) => {
  const found = coldCasterOn() ? ownSpeaker(messageId, user) : null;
  if (!found) return false;
  const { message, actor } = found;
  const item = featureItem(actor, "cold-caster");
  // Only a miss the player could see: a refusal would give a hidden one away
  if (!item || !coldHit(message) || knownMiss(message, user) || usedThisTurn(actor, TURN_FLAG)) return false;
  if (getUsedEntries(message).some(entry => entry.id === "coldCaster")) return false;
  const token = await requestedToken(message, target);
  if (!token?.actor) return false;

  const holder = token.actor;
  const old = holder.effects.filter(effect => effect.getFlag?.(MODULE_ID, FLAG) === actor.uuid).map(effect => effect.id);
  if (old.length) await holder.deleteEmbeddedDocuments("ActiveEffect", old);
  await ActiveEffect.implementation.create({
    name: game.i18n.localize(`${I18N}.ColdCaster.Effect`),
    img: item.img,
    origin: item.uuid,
    disabled: false,
    transfer: false,
    description: game.i18n.format(`${I18N}.ColdCaster.EffectText`, { name: escape(actor.name) }),
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    // dnd5e 6.1 reads this old key as system.rolls.ability.save.bonus
    system: { changes: [{ key: "system.bonuses.abilities.save", type: "add", value: "-1d4" }] },
    ...untilYourNextTurn(actor, "turnEnd"),
    flags: { [MODULE_ID]: { [FLAG]: actor.uuid, frostbiteFrom: message.id } }
  }, { parent: holder });
  await addUsedEntry(message, { id: "coldCaster", name: item.name, img: item.img, target: token.name, text: token.name });
  await markUsedThisTurn(actor, TURN_FLAG);
});

/** The penalty is for one save: the active GM ends the effect once a save is rolled with it. */
async function onSave(message) {
  if (!game.users.activeGM?.isSelf || !isSavingThrow(message)) return;
  const saver = ChatMessage.getSpeakerActor(message.speaker);
  const ids = (saver?.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, FLAG)
    && !(effect._stats?.createdTime > message.timestamp)).map(effect => effect.id);
  if (ids.length) await saver.deleteEmbeddedDocuments("ActiveEffect", ids);
}

/** Called from main.js during "init". */
export function initColdCaster() {
  Hooks.on("createChatMessage", guard("Cold Caster: ending Frostbite", onSave));
  autoUseOnDamage(coldCaster, "coldCasterAutomatic");
}
