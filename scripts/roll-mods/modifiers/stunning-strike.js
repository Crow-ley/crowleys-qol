import { MODULE_ID, I18N } from "../../constants.js";
import { isDamageMessage, isSavingThrow, addUsedEntry, getUsedEntries, updateUsedEntry, rulesVersion } from "../rolls.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { tokenDocument } from "../distance.js";
import { weaponOf, knownMiss, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";
import { findLinkedItem, changeSpent } from "../items.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

// 0.9.12: Stunning Strike, with the success half the PHB item leaves out (How and Why 7x).

const IDENTIFIER = "stunning-strike";
/** Actor flag: the turn Stunning Strike was used. */
const TURN_FLAG = "stunningStrikeTurn";
/** Flag on a posted save card: the damage message it came from. */
const CARD_FLAG = "stunningFrom";

function on() {
  return game.settings.get(MODULE_ID, "stunningStrikeEnabled") && rulesVersion() === "modern";
}

/** The actor's item with this identifier, skipping dnd5e's cached copies. */
function featureItem(actor) {
  const items = actor?.identifiedItems?.get(IDENTIFIER) ?? actor?.items?.filter(item => item.system?.identifier === IDENTIFIER) ?? [];
  return [...items].find(item => !item.getFlag?.("dnd5e", "cachedFor")) ?? null;
}

/** The feature's save activity. */
function saveActivity(feature) {
  return feature?.system?.activities?.find(activity => activity.type === "save") ?? null;
}

/** Monk's Focus, through the activity's consumption target. */
function focusItem(actor, feature) {
  const item = findLinkedItem(actor, feature, "monks-focus");
  return item?.system?.uses ? item : null;
}

function focusLeft(item) {
  return Number(item?.system?.uses?.value ?? 0);
}

/** Unarmed Strike, or a Simple melee or Light Martial melee weapon (2024 Monk weapons). */
function isMonkWeapon(weapon) {
  if (!weapon) return false;
  if (weapon.identifier === "unarmed-strike" || weapon.system?.identifier === "unarmed-strike") return true;
  const type = weapon.system?.type?.value;
  if (type === "simpleM") return true;
  return type === "martialM" && !!weapon.system?.properties?.has?.("lgt");
}

/** The creature hit: the first target saved on the damage roll, else the one targeted now. */
function struckToken(message) {
  const saved = (message.system?.targets ?? []).map(target => tokenDocument(target.token)).find(Boolean);
  if (saved) return saved;
  const current = [...(game.user.targets ?? [])].map(token => token.document).filter(Boolean);
  return current.length === 1 ? current[0] : null;
}

export const stunningStrike = {
  id: "stunningStrike",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return on();
  },

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !isMonkWeapon(weaponOf(message)) || knownMiss(message)) return null;
    const feature = featureItem(actor);
    if (!feature || !saveActivity(feature) || usedThisTurn(actor, TURN_FLAG)) return null;
    const focus = focusItem(actor, feature);
    if (!focus || focusLeft(focus) < 1) return null;
    return {
      uuid: feature.uuid,
      name: feature.name,
      img: feature.img,
      uses: focusLeft(focus),
      label: game.i18n.format(`${I18N}.Stunning.Use`, { name: escape(feature.name), uses: focusLeft(focus) })
    };
  },

  async use({ message, actor, source }) {
    const feature = featureItem(actor);
    const activity = saveActivity(feature);
    const focus = focusItem(actor, feature);
    if (!activity || !focus) return;
    if (usedThisTurn(actor, TURN_FLAG)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Stunning.AlreadyUsed`, { name: source.name }));
      return;
    }
    if (focusLeft(focus) < 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Stunning.NoFocus`, { name: source.name }));
      return;
    }
    const target = struckToken(message);
    if (!target) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Stunning.NeedTarget`, { name: source.name }));
      return;
    }

    const auto = game.settings.get(MODULE_ID, "stunningStrikeAutoSaves");
    await addUsedEntry(message, {
      id: this.id,
      name: feature.name,
      img: feature.img,
      text: game.i18n.localize(`${I18N}.Stunning.${auto ? "Rolled" : "Posted"}`),
      target: target.name,
      auto
    });
    await changeSpent(focus, 1);
    await markUsedThisTurn(actor, TURN_FLAG);

    if (auto && await askGM("stunningStrikeSave", { messageId: message.id, target: target.uuid })) return;
    // No GM, or the setting is off: the PHB card, which spends nothing more
    const targets = [...(message.system?.targets ?? [])].map(each => each.toObject?.() ?? { ...each });
    await activity.use(
      { consume: false },
      { configure: false },
      { data: { system: targets.length ? { targets } : {}, flags: { [MODULE_ID]: { [CARD_FLAG]: message.id } } } }
    );
  },

  usedTooltip(entry) {
    const values = { name: escape(entry.name), target: escape(entry.target) };
    if (entry.result) return game.i18n.format(`${I18N}.Stunning.Result.${entry.result}`, values);
    return game.i18n.format(`${I18N}.Stunning.${entry.auto ? "UsedAuto" : "Used"}`, values);
  }
};

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

/** The newest Stunning Strike entry on a damage message that has no result yet. */
function openEntry(message) {
  return getUsedEntries(message).findLastIndex(entry => entry.id === "stunningStrike" && !entry.result);
}

/** GM rolls the save. Only the monk's owner may ask, against the roll's saved target. */
registerSocketHandler("stunningStrikeSave", async ({ messageId, target }, user) => {
  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  const actor = message ? ChatMessage.getSpeakerActor(message.speaker) : null;
  if (!message || !isDamageMessage(message) || !actor?.testUserPermission?.(user, "OWNER")) return false;
  const index = openEntry(message);
  if (index === -1 || getUsedEntries(message)[index].rolling) return false;
  const activity = saveActivity(featureItem(actor));
  if (!activity) return false;

  const token = tokenDocument(target) ?? (typeof target === "string" ? await fromUuid(target) : null);
  if (token?.documentName !== "Token" || !token.actor) return false;
  const saved = (message.system?.targets ?? []).map(each => each.token).filter(Boolean);
  if (saved.length && !saved.includes(token.uuid)) return false;

  const ability = activity.save.ability?.first?.() ?? [...(activity.save.ability ?? [])][0] ?? "con";
  const dc = activity.save.dc.value;
  if (!Number.isFinite(dc)) return false;
  // Marked first, so a second request finds nothing to do
  await updateUsedEntry(message, index, { rolling: true });

  const rolls = await token.actor.rollSavingThrow({ ability, target: dc }, { configure: false }, {});
  const roll = rolls?.[0];
  if (!roll) return false;
  const result = await applyOutcome(activity, token.actor, roll.total >= dc, message);
  await updateUsedEntry(message, index, { result });
});

/**
 * Card mode: a save rolled from our posted card. The active GM applies the
 * outcome, once per creature.
 */
async function onSaveMessage(message) {
  if (!game.users.activeGM?.isSelf || !on() || !isSavingThrow(message)) return;
  const card = message.getOriginatingMessage?.();
  const damageId = card && card !== message ? card.getFlag(MODULE_ID, CARD_FLAG) : null;
  if (!damageId) return;
  const activity = card.getAssociatedActivity?.();
  if (activity?.type !== "save" || activity.item?.system?.identifier !== IDENTIFIER) return;

  const saver = ChatMessage.getSpeakerActor(message.speaker);
  if (!saver) return;
  const done = card.getFlag(MODULE_ID, "stunningDone") ?? [];
  if (done.includes(saver.uuid)) return;
  // Only the creature the card is for, when it saved one
  const targets = (card.system?.targets ?? []).map(each => each.actor ?? fromUuidSync(each.token ?? "", { strict: false })?.actor?.uuid);
  if (targets.length && !targets.includes(saver.uuid)) return;

  const roll = message.rolls?.[0];
  const dc = roll?.options?.target ?? activity.save.dc.value;
  if (!roll || !Number.isFinite(dc)) return;
  await card.setFlag(MODULE_ID, "stunningDone", [...done, saver.uuid]);
  const result = await applyOutcome(activity, saver, roll.total >= dc, card);

  const damage = game.messages.get(damageId);
  const index = damage ? openEntry(damage) : -1;
  if (index !== -1) await updateUsedEntry(damage, index, { result });
}

/**
 * Failure: Stunned. Success: half Speed and the Advantage mark. Both last
 * until the start of the monk's next turn.
 * @returns {Promise<"stunned"|"slowed">}
 */
async function applyOutcome(activity, target, saved, card) {
  const effects = await activityEffects(activity);
  const stunned = effects.find(effect => effect.statuses?.has("stunned")) ?? null;
  const slowed = effects.find(effect => effect !== stunned) ?? null;
  if (saved) await placeEffect(activity, target, slowed, "slowed", card);
  else await placeEffect(activity, target, stunned, "stunned", card);
  return saved ? "slowed" : "stunned";
}

/** The effects the activity applies, read like dnd5e's tray. */
async function activityEffects(activity) {
  const list = [];
  for (const profile of activity.applicableEffects ?? activity.effects ?? []) {
    const effect = (await profile.getEffect?.()) ?? profile.effect ?? activity.item?.effects?.get(profile._id);
    if (effect) list.push(effect);
  }
  return list;
}

/** Copy the PHB effect onto the target, or build a plain one when the item has none. */
async function placeEffect(activity, target, source, kind, card) {
  const monk = activity.actor;
  const name = game.i18n.localize(`${I18N}.Stunning.Effect.${kind}`);
  const base = source?.toObject() ?? { name, img: activity.item?.img ?? null };
  delete base._id;
  if (!source) {
    base.system = kind === "stunned"
      ? { changes: [] }
      : { changes: [{ key: "system.attributes.movement.multiplier", type: "multiply", value: "0.5" }] };
    if (kind === "stunned") base.statuses = ["stunned"];
  }
  const data = foundry.utils.mergeObject(base, {
    disabled: false,
    transfer: false,
    origin: activity.uuid,
    ...untilYourNextTurn(monk, "turnStart"),
    _stats: { duplicateSource: source?.uuid ?? null, compendiumSource: null },
    system: { origin: { item: activity.item?.uuid ?? null, activity: activity.uuid, message: card?.uuid ?? null } },
    flags: { [MODULE_ID]: { stunning: kind, ...(kind === "slowed" ? { mark: "stunningStrike" } : {}) } }
  });
  if (CONST.ACTIVE_EFFECT_SHOW_ICON?.ALWAYS !== undefined) data.showIcon = CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS;
  if (data.system?.changes?.length && ActiveEffect.implementation.forApplication) {
    data.system.changes = await ActiveEffect.implementation.forApplication(data.system.changes, activity, target);
  }

  // A new Stunning Strike starts the old one over; the tray's copy counts too
  const old = target.effects.filter(effect => effect.getFlag(MODULE_ID, "stunning") === kind
    || (source && effect._stats?.duplicateSource === source.uuid)).map(effect => effect.id);
  if (old.length) await target.deleteEmbeddedDocuments("ActiveEffect", old);
  return ActiveEffect.implementation.create(data, { parent: target });
}

/** Watch saves rolled from the posted card. Called from main.js during "init". */
export function initStunningStrike() {
  Hooks.on("createChatMessage", message => {
    onSaveMessage(message).catch(err => console.error(`${MODULE_ID} | Stunning Strike: applying the save result failed`, err));
  });
}

function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}
