import { MODULE_ID, I18N } from "../../constants.js";
import { isDamageMessage, addUsedEntry, getUsedEntries, rulesVersion } from "../rolls.js";
import { markOf } from "../marks.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { tokenDocument } from "../distance.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

// Heat Metal (0.9.8): posts or GM-rolls the PHB "On Damage Save" that carries Heated Metal.

const IDENTIFIER = "heat-metal";
const DROP = "crowleys-qol-heat-drop";
// Flag on a Heated Metal copy: the caster's concentration effect it ends with.
const FROM = "heatMetalFrom";

export const heatMetal = {
  id: "heatMetalSave",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return new Set(game.settings.get(MODULE_ID, "conditionRules") ?? []).has("heatMetal");
  },

  /** The spell, if this is one of its damage cards and it has a save activity with an effect. */
  findSource(actor, { message }) {
    if (!isDamageMessage(message)) return null;
    const item = message.getAssociatedItem?.();
    if (item?.type !== "spell" || item.identifier !== IDENTIFIER) return null;
    if (message.getAssociatedActivity?.()?.type !== "damage") return null;
    if (!saveActivity(item)) return null;
    return {
      uuid: item.uuid,
      name: item.name,
      img: item.img,
      label: game.i18n.format(`${I18N}.HeatMetal.Use`, { name: item.name })
    };
  },

  /** Roll the saves through the GM, or post the save activity's card. */
  async use({ message }) {
    await start(message);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.HeatMetal.${entry.auto ? "UsedAuto" : "Used"}`, { name: entry.name });
  }
};

/** The button's work, also run by the on-damage option. Returns false when nothing was done. */
async function start(message, { quiet = false } = {}) {
  const item = message.getAssociatedItem?.();
  const activity = saveActivity(item);
  if (!activity) return false;

  let auto = false;
  if (game.settings.get(MODULE_ID, "heatMetalAutoSaves")) {
    const targets = targetUuids(message);
    if (targets.length) {
      auto = await askGM("heatMetalSave", { messageId: message.id, activityUuid: activity.uuid, targets });
    } else if (!quiet) {
      ui.notifications.info(game.i18n.format(`${I18N}.HeatMetal.NoTarget`, { name: activity.name }));
    }
  }
  // Nothing is spent here: the activity has no uses, slot or concentration of its own to start
  if (!auto) {
    const targets = savedTargets(message);
    const posted = await activity.use(
      { consume: false, create: { measuredTemplate: false }, concentration: { begin: false } },
      { configure: false },
      targets.length ? { data: { system: { targets } } } : {}
    );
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

/**
 * Option "on damage": the caster's own client starts the save the moment its
 * Heat Metal damage is rolled, so nobody clicks. A roll with no saved target
 * keeps its button, since the save has no one to be for.
 */
async function onDamageCreated(message) {
  if (message.author?.id !== game.user.id) return;
  if (!game.settings.get(MODULE_ID, "heatMetalOnDamage") || !heatMetal.enabled()) return;
  if (!heatMetal.rules.includes(rulesVersion()) || !isDamageMessage(message)) return;
  const item = message.getAssociatedItem?.();
  if (item?.type !== "spell" || item.identifier !== IDENTIFIER || !item.isOwner) return;
  if (message.getAssociatedActivity?.()?.type !== "damage" || !saveActivity(item)) return;
  if (!targetUuids(message).length) return;
  if (getUsedEntries(message).some(entry => entry.id === heatMetal.id)) return;
  await start(message, { quiet: true });
}

/** Register the on-damage hook and the drop button's click. Called from main.js during "init". */
export function initHeatMetal() {
  Hooks.on("createChatMessage", message => {
    onDamageCreated(message).catch(err => console.error(`${MODULE_ID} | Heat Metal: on-damage save failed`, err));
  });
  Hooks.on("preCreateActiveEffect", onPreCreateEffect);
  Hooks.on("deleteActiveEffect", onDeleteEffect);
  // One capture listener on the page, like the engine's buttons
  window.addEventListener("click", event => {
    const button = event.target instanceof Element && event.target.closest(`.${DROP}`);
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    onDropClick(button).catch(err => console.error(`${MODULE_ID} | Heat Metal: drop failed`, err));
  }, true);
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
    await message.update({ content: `<p>${foundry.utils.escapeHTML(game.i18n.localize(`${I18N}.HeatMetal.Dropped`))}</p>` });
  }
}

/** The spell's save activity that carries the effect. */
function saveActivity(item) {
  return item?.system?.activities?.find(activity => activity.type === "save" && activity.effects?.length) ?? null;
}

/** The targets dnd5e saved on the damage roll, as plain objects. */
function savedTargets(message) {
  return [...(message.system?.targets ?? [])].map(target => target.toObject?.() ?? { ...target });
}

/** Saved targets first, else the tokens this user targets now. */
function targetUuids(message) {
  const saved = (message.system?.targets ?? []).map(target => tokenDocument(target.token)?.uuid).filter(Boolean);
  if (saved.length) return saved;
  return [...(game.user.targets ?? [])].map(token => token.document?.uuid).filter(Boolean);
}

/* -------------------------------------------- */
/*  GM side of automatic saves                  */
/* -------------------------------------------- */

// GM side: re-checks ownership, activity and message; DC comes from the activity.
registerSocketHandler("heatMetalSave", async ({ messageId, activityUuid, targets }, user) => {
  const activity = typeof activityUuid === "string" ? await fromUuid(activityUuid) : null;
  const actor = activity?.actor;
  if (activity?.type !== "save" || activity.item?.identifier !== IDENTIFIER) return false;
  if (!actor?.testUserPermission?.(user, "OWNER")) return false;

  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  if (!message || !isDamageMessage(message) || message.getAssociatedItem?.()?.uuid !== activity.item.uuid) return false;

  const ability = activity.save.ability?.first?.() ?? [...(activity.save.ability ?? [])][0];
  const dc = activity.save.dc.value;
  if (!ability || !Number.isFinite(dc)) return false;

  // The saved targets win; a request's own list only counts when the roll saved none
  const saved = targetUuids(message);
  const list = saved.length ? saved : (Array.isArray(targets) ? targets.filter(uuid => typeof uuid === "string") : []);

  for (const uuid of list.slice(0, 10)) {
    const document = await fromUuid(uuid);
    const target = document?.actor ?? document;
    if (!(target instanceof Actor)) continue;

    const rolls = await target.rollSavingThrow({ ability, target: dc }, { configure: false }, {});
    const roll = rolls?.[0];
    if (!roll) continue;
    const failed = roll.total < dc;
    for (const profile of activity.applicableEffects ?? []) {
      // A profile with onSave set also applies on a success; Heated Metal's does not
      if (!failed && !profile.onSave) continue;
      const effect = (await profile.getEffect?.()) ?? activity.item.effects.get(profile._id);
      const applied = effect ? await applyEffect(effect, target, activity, message) : null;
      if (applied && failed) await noteDrop(target, applied, activity);
    }
  }
  return true;
});

// Copy the effect like dnd5e's tray, ending at the caster's next turn start.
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

// The caster's concentration effect on this spell, or null.
function concentrationOf(activity) {
  const item = activity?.item;
  const effect = [...(item?.actor?.concentration?.effects ?? [])].find(each => each.getFlag("dnd5e", "item")?.id === item.id);
  return effect?.uuid ?? null;
}

// A new Heated Metal remembers which concentration it came from, from the card's tray or from us.
function onPreCreateEffect(effect) {
  if (effect.parent?.documentName !== "Actor" || markOf(effect)?.key !== "heatMetal") return;
  if (effect.getFlag(MODULE_ID, FROM)) return;
  const [itemUuid, activityId] = String(effect.system?.origin?.activity ?? "").split(".Activity.");
  const item = itemUuid ? fromUuidSync(itemUuid, { strict: false }) : null;
  const from = concentrationOf(item?.system?.activities?.get(activityId));
  if (from) effect.updateSource({ [`flags.${MODULE_ID}.${FROM}`]: from });
}

// The active GM removes every Heated Metal tied to a concentration effect that just ended.
function onDeleteEffect(effect) {
  if (!game.users.activeGM?.isSelf || !effect.statuses?.has(CONFIG.specialStatusEffects.CONCENTRATING)) return;
  const actors = new Set(game.actors.contents);
  for (const scene of game.scenes) for (const token of scene.tokens) if (token.actor) actors.add(token.actor);
  for (const actor of actors) {
    const ids = actor.effects.filter(each => each.getFlag(MODULE_ID, FROM) === effect.uuid).map(each => each.id);
    if (ids.length) actor.deleteEmbeddedDocuments("ActiveEffect", ids).catch(() => {});
  }
}

// The rules let a creature that fails drop the object instead; whoever runs it can say so here.
async function noteDrop(target, effect, activity) {
  if (!effect?.uuid) return;
  try {
    const names = { target: foundry.utils.escapeHTML(target.name), caster: foundry.utils.escapeHTML(activity.actor.name) };
    const text = game.i18n.format(`${I18N}.HeatMetal.Failed`, names);
    const button = game.i18n.localize(`${I18N}.HeatMetal.DropButton`);
    await ChatMessage.implementation.create({
      speaker: ChatMessage.getSpeaker({ actor: activity.actor }),
      whisper: game.users.filter(user => target.testUserPermission(user, "OWNER")).map(user => user.id),
      content: `<p>${text}</p><button type="button" class="${DROP}" data-effect="${effect.uuid}">${button}</button>`
    });
  } catch (err) {
    // The effect is already on; a missing note must not make the player's client post the card too
    console.error(`${MODULE_ID} | Heat Metal: could not post the drop note`, err);
  }
}
