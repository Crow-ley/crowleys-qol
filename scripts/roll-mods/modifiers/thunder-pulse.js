import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, ruleOn } from "../../util.js";
import { isDamageMessage, addUsedEntry, getUsedEntries, rulesVersion, sourceOf } from "../rolls.js";
import { profileEffect } from "../items.js";
import { weaponOf, knownMiss, struckToken, isAttackDamage, autoUseOnDamage } from "../damage-bonus.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken } from "../../socket.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

// Thunder Pulse (Forge of the Artificer, Armorer 3; How and Why 7zzs): the struck creature has Disadvantage on attacks
// against anyone but the armorer until the armorer's next turn. The Disadvantage is the thunderPulse row in marks.js.

function thunderPulseOn() {
  return setting("thunderPulseEnabled") && ruleOn("thunderPulse") && rulesVersion() === "modern";
}

function pulseHit(message) {
  const weapon = isDamageMessage(message) ? weaponOf(message) : null;
  return weapon?.system?.identifier === "thunder-pulse" && isAttackDamage(message) ? weapon : null;
}

export const thunderPulse = {
  id: "thunderPulse",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: thunderPulseOn,

  findSource(actor, { message }) {
    const weapon = pulseHit(message);
    if (!weapon || knownMiss(message) || !struckToken(message)) return null;
    return sourceOf(weapon, game.i18n.format(`${I18N}.ThunderPulse.Use`, { name: escape(weapon.name) }));
  },

  async use({ message, source: weapon }) {
    const target = struckToken(message);
    if (!target) return ui.notifications.warn(game.i18n.format(`${I18N}.ThunderPulse.NeedTarget`, { name: weapon.name }));
    if (!await askGM("thunderPulse", { messageId: message.id, target: target.uuid })) {
      ui.notifications.warn(game.i18n.format(`${I18N}.ThunderPulse.NotApplied`, { name: weapon.name }));
    }
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.ThunderPulse.Used`, { name: escape(entry.name), target: escape(entry.target ?? "") });
  }
};

registerSocketHandler("thunderPulse", async ({ messageId, target }, user) => {
  const found = thunderPulseOn() ? ownSpeaker(messageId, user) : null;
  if (!found) return false;
  const { message, actor } = found;
  const weapon = pulseHit(message);
  // Only a miss the player could see: a refusal would give a hidden one away
  if (!weapon || weapon.actor !== actor || knownMiss(message, user)) return false;
  if (getUsedEntries(message).some(entry => entry.id === "thunderPulse")) return false;
  const token = await requestedToken(message, target);
  if (!token?.actor) return false;

  const activity = message.getAssociatedActivity?.();
  const source = await profileEffect((activity?.applicableEffects ?? activity?.effects ?? [])[0], weapon);
  const data = source?.toObject() ?? { name: game.i18n.localize(`${I18N}.ThunderPulse.Effect`), img: weapon.img };
  delete data._id;
  Object.assign(data, untilYourNextTurn(actor, "turnStart"), {
    disabled: false, transfer: false, origin: activity?.uuid ?? weapon.uuid, showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS
  });
  if (source) foundry.utils.setProperty(data, `_stats.${source.inCompendium ? "compendiumSource" : "duplicateSource"}`, source.uuid);
  foundry.utils.setProperty(data, "system.origin", { item: weapon.uuid, activity: activity?.uuid ?? null, message: message.uuid ?? null });
  foundry.utils.setProperty(data, `flags.${MODULE_ID}.mark`, "thunderPulse");
  foundry.utils.setProperty(data, `flags.${MODULE_ID}.thunderPulseFrom`, message.id);
  // A new pulse starts the old one over
  const holder = token.actor;
  const old = holder.effects.filter(effect => effect.getFlag?.(MODULE_ID, "mark") === "thunderPulse"
    && (effect.system?.origin?.item ?? effect.origin ?? "").startsWith(weapon.uuid)).map(effect => effect.id);
  if (old.length) await holder.deleteEmbeddedDocuments("ActiveEffect", old);
  await ActiveEffect.implementation.create(data, { parent: holder });
  await addUsedEntry(message, { id: "thunderPulse", name: weapon.name, img: weapon.img, target: token.name, text: token.name });
});

/** Called from main.js during "init". */
export function initThunderPulse() {
  autoUseOnDamage(thunderPulse, "thunderPulseAutomatic");
}
