import { MODULE_ID, I18N } from "../../constants.js";
import { setting, ruleOn, escape, guard, onPageClick } from "../../util.js";
import { isDamageMessage, addUsedEntry, getUsedEntries, rulesVersion, sourceOf, updateRollMessage } from "../rolls.js";
import { markOf } from "../marks.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { tokenDocument, userTargets } from "../distance.js";
import { untilYourNextTurn } from "./weapon-masteries.js";
import { profileEffect, concentrationItem } from "../items.js";
import { useQuietly, freeUse } from "../card-rolls.js";

// Heat Metal (How and Why 7s): posts or GM-rolls the PHB "On Damage Save" that carries Heated Metal.

const IDENTIFIER = "heat-metal";
const DROP = "crowleys-qol-heat-drop";
/** Flag on a Heated Metal copy: the caster's concentration effect it ends with. */
const FROM = "heatMetalFrom";
/** Flag on a damage message the GM already rolled the saves for. */
const DONE_FLAG = "heatMetalDone";
const heatBusy = new Set();

export const heatMetal = {
  id: "heatMetalSave",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => ruleOn("heatMetal"),

  /** The spell, if this is one of its damage cards and it has a save activity with an effect. */
  findSource(actor, { message }) {
    if (!isDamageMessage(message)) return null;
    const item = message.getAssociatedItem?.();
    if (item?.type !== "spell" || item.identifier !== IDENTIFIER) return null;
    if (message.getAssociatedActivity?.()?.type !== "damage") return null;
    if (!saveActivity(item)) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.HeatMetal.Use`, { name: escape(item.name) }));
  },

  async use({ message }) {
    await start(message);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.HeatMetal.${entry.auto ? "UsedAuto" : "Used"}`, { name: escape(entry.name) });
  }
};

/** The button's work, also run by the on-damage option: the GM rolls the saves, or the save card is posted. */
async function start(message, { quiet = false } = {}) {
  const item = message.getAssociatedItem?.();
  const activity = saveActivity(item);
  if (!activity) return false;

  let auto = false;
  if (setting("heatMetalAutoSaves")) {
    const targets = targetUuids(message);
    if (targets.length) {
      auto = await askGM("heatMetalSave", { messageId: message.id, activityUuid: activity.uuid, targets });
    } else if (!quiet) {
      ui.notifications.info(game.i18n.format(`${I18N}.HeatMetal.NoTarget`, { name: activity.name }));
    }
  }
  // Nothing is spent: the activity has no uses, slot or concentration of its own to start
  if (!auto) {
    const targets = [...(message.system?.targets ?? [])].map(target => target.toObject?.() ?? { ...target });
    const posted = await useQuietly(activity, freeUse(), targets.length ? { data: { system: { targets } } } : {});
    if (!posted) return false;
  }
  await addUsedEntry(message, {
    id: heatMetal.id,
    name: item.name,
    img: item.img,
    text: game.i18n.localize(`${I18N}.HeatMetal.${auto ? "Rolled" : "Posted"}`),
    auto
  });
  return true;
}

/** Setting heatMetalOnDamage: the caster's browser starts the save with no click. */
async function onDamageCreated(message) {
  if (message.author?.id !== game.user.id) return;
  if (!setting("heatMetalOnDamage") || !heatMetal.enabled()) return;
  if (!heatMetal.rules.includes(rulesVersion()) || !isDamageMessage(message)) return;
  const item = message.getAssociatedItem?.();
  if (item?.type !== "spell" || item.identifier !== IDENTIFIER || !item.isOwner) return;
  if (message.getAssociatedActivity?.()?.type !== "damage" || !saveActivity(item)) return;
  if (!targetUuids(message).length) return;
  if (getUsedEntries(message).some(entry => entry.id === heatMetal.id)) return;
  await start(message, { quiet: true });
}

export function initHeatMetal() {
  Hooks.on("createChatMessage", guard("Heat Metal: on-damage save", onDamageCreated));
  Hooks.on("preCreateActiveEffect", onPreCreateEffect);
  Hooks.on("deleteActiveEffect", onDeleteEffect);
  onPageClick(`.${DROP}`, guard("Heat Metal: drop", onDropClick));
}

/** "It dropped the object": take Heated Metal off the creature again. */
async function onDropClick(button) {
  button.disabled = true;
  const effect = await fromUuid(button.dataset.effect);
  if (!effect?.isOwner || markOf(effect)?.key !== "heatMetal") {
    ui.notifications.warn(game.i18n.localize(`${I18N}.HeatMetal.DropGone`));
    return;
  }
  await effect.delete();
  const message = game.messages.get(button.closest("[data-message-id]")?.dataset.messageId);
  if (message?.canUserModify(game.user, "update")) {
    await message.update({ content: `<p>${escape(game.i18n.localize(`${I18N}.HeatMetal.Dropped`))}</p>` });
  }
}

/** The spell's save activity that carries the effect. */
function saveActivity(item) {
  return item?.system?.activities?.find(activity => activity.type === "save" && activity.effects?.length) ?? null;
}

/** The token uuids the damage roll saved. */
function savedTargets(message) {
  return (message.system?.targets ?? []).map(target => tokenDocument(target.token)?.uuid).filter(Boolean);
}

/** Saved targets first, else the tokens this user targets now. Client side only. */
function targetUuids(message) {
  const saved = savedTargets(message);
  return saved.length ? saved : userTargets().map(token => token.uuid);
}

/* -------------------------------------------- */
/*  GM side of automatic saves                  */
/* -------------------------------------------- */

/** The user must own the caster, and the activity and message must be this spell's. The DC comes from the activity. */
registerSocketHandler("heatMetalSave", async ({ messageId, activityUuid, targets }, user) => {
  if (!setting("heatMetalAutoSaves") || !ruleOn("heatMetal")) return false;
  const activity = typeof activityUuid === "string" ? await fromUuid(activityUuid) : null;
  const actor = activity?.actor;
  if (activity?.type !== "save" || activity.item?.identifier !== IDENTIFIER) return false;
  if (!actor?.testUserPermission?.(user, "OWNER")) return false;

  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  if (!message || !isDamageMessage(message) || message.getAssociatedItem?.()?.uuid !== activity.item.uuid) return false;

  const ability = activity.save.ability?.first?.() ?? [...(activity.save.ability ?? [])][0];
  const dc = activity.save.dc.value;
  if (!ability || !Number.isFinite(dc)) return false;
  // Once per damage roll, also against a second click from another browser
  if (message.getFlag(MODULE_ID, DONE_FLAG) || heatBusy.has(message.id)) return false;

  // The saved targets win. A request's own list only counts when the roll saved none, never the GM's own targets.
  const saved = savedTargets(message);
  const asked = Array.isArray(targets) ? targets.filter(uuid => typeof uuid === "string") : [];
  const list = [...new Set(saved.length ? saved : asked)].slice(0, 10);
  const tokens = [];
  for (const uuid of list) {
    const token = await fromUuid(uuid);
    if (token?.documentName === "Token" && token.actor instanceof Actor) tokens.push(token);
  }
  if (!tokens.length) return false;

  heatBusy.add(message.id);
  try {
    await updateRollMessage(message, { [`flags.${MODULE_ID}.${DONE_FLAG}`]: true });
    for (const token of tokens) await rollFor(token.actor, { ability, dc, activity, message });
  } finally {
    heatBusy.delete(message.id);
  }
  return true;
});

/** Roll one creature's save and place Heated Metal on a failure. */
async function rollFor(target, { ability, dc, activity, message }) {
  const rolls = await target.rollSavingThrow({ ability, target: dc }, { configure: false }, {});
  const roll = rolls?.[0];
  if (!roll) return;
  const failed = roll.total < dc;
  for (const profile of activity.applicableEffects ?? []) {
    // A profile with onSave set also applies on a success. Heated Metal's does not.
    if (!failed && !profile.onSave) continue;
    const effect = await profileEffect(profile, activity.item);
    const applied = effect ? await applyEffect(effect, target, activity, message) : null;
    if (applied && failed) await noteDrop(target, applied, activity);
  }
}

/** Copy the effect like dnd5e's tray, ending at the start of the caster's next turn. */
async function applyEffect(effect, target, activity, card) {
  const { start, duration } = untilYourNextTurn(activity.actor, "turnStart");
  const origin = { activity: activity.uuid, message: card?.uuid };
  const existing = target.effects.find(each => each._stats?.duplicateSource === effect.uuid);
  if (existing) {
    const from = concentrationOf(activity);
    await existing.update({
      disabled: false, start, duration: { ...duration, expired: false }, "system.origin": origin,
      ...(from ? { [`flags.${MODULE_ID}.${FROM}`]: from } : {})
    });
    return existing;
  }
  const data = foundry.utils.mergeObject(effect.toObject(), {
    disabled: false,
    transfer: false,
    origin: activity.uuid,
    start,
    duration,
    _stats: { duplicateSource: effect.uuid, compendiumSource: null },
    system: { origin }
  });
  delete data._id;
  if (data.system?.changes && ActiveEffect.implementation.forApplication) {
    data.system.changes = await ActiveEffect.implementation.forApplication(data.system.changes, activity, target);
  }
  return ActiveEffect.implementation.create(data, { parent: target });
}

/* -------------------------------------------- */
/*  Ending with the caster's concentration      */
/* -------------------------------------------- */

/** The uuid of the caster's concentration effect on this spell, or null. */
function concentrationOf(activity) {
  const item = activity?.item;
  const effect = [...(item?.actor?.concentration?.effects ?? [])].find(each => each.getFlag("dnd5e", "item")?.id === item.id);
  return effect?.uuid ?? null;
}

/** A new Heated Metal remembers which concentration it came from, whether the card's tray or we placed it. */
function onPreCreateEffect(effect) {
  if (effect.parent?.documentName !== "Actor" || markOf(effect)?.key !== "heatMetal") return;
  if (effect.getFlag(MODULE_ID, FROM)) return;
  const [itemUuid, activityId] = String(effect.system?.origin?.activity ?? "").split(".Activity.");
  const item = itemUuid ? fromUuidSync(itemUuid, { strict: false }) : null;
  const from = concentrationOf(item?.system?.activities?.get(activityId));
  if (from) effect.updateSource({ [`flags.${MODULE_ID}.${FROM}`]: from });
}

/** The active GM removes every Heated Metal tied to a concentration effect that just ended. */
function onDeleteEffect(effect) {
  if (!game.users.activeGM?.isSelf || !effect.statuses?.has(CONFIG.specialStatusEffects.CONCENTRATING)) return;
  if (!ruleOn("heatMetal")) return;
  // A missing item still scans, so an effect left behind by a deleted spell is cleaned up
  const item = concentrationItem(effect.parent, effect);
  if (item && item.identifier !== IDENTIFIER) return;
  const actors = new Set(game.actors.contents);
  for (const scene of game.scenes) for (const token of scene.tokens) if (token.actor) actors.add(token.actor);
  for (const actor of actors) {
    const ids = actor.effects.filter(each => each.getFlag(MODULE_ID, FROM) === effect.uuid).map(each => each.id);
    if (ids.length) actor.deleteEmbeddedDocuments("ActiveEffect", ids).catch(() => {});
  }
}

/** The rules let a creature that fails drop the object. Whoever runs it can say so with this whispered button. */
async function noteDrop(target, effect, activity) {
  if (!effect?.uuid) return;
  try {
    const text = game.i18n.format(`${I18N}.HeatMetal.Failed`, { target: escape(target.name), caster: escape(activity.actor.name) });
    const button = game.i18n.localize(`${I18N}.HeatMetal.DropButton`);
    await ChatMessage.implementation.create({
      speaker: ChatMessage.getSpeaker({ actor: activity.actor }),
      whisper: game.users.filter(user => target.testUserPermission(user, "OWNER")).map(user => user.id),
      content: `<p>${text}</p><button type="button" class="${DROP}" data-effect="${effect.uuid}">${button}</button>`
    });
  } catch (err) {
    // The effect is already on. A missing note must not make the player's client post the card too.
    console.error(`${MODULE_ID} | Heat Metal: could not post the drop note`, err);
  }
}
