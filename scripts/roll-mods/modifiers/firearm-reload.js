import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isAttackMessage, addUsedEntry } from "../rolls.js";

// Firearm reload (both rules, How and Why 7u): a reload icon under the newest attack made with a
// firearm that has shots spent. Two kinds of weapon count:
//   - dnd5e's Reload or Firearm property with item uses (the DMG firearms). The click runs the
//     weapon's own Reload activity, Shift for the bonus action one, or refills the uses directly.
//   - Steinhardt's Guide Barrel or Artillery weapons, only while that module is on. The click opens
//     its own reload, or with reloadWithoutAmmo sets its emptyBarrels flag to 0.

const SGEH_ID = "sgeh-monkeydm";
const IMG = "icons/weapons/ammunition/ammunition-bullets-round.webp";
/** How many recent messages to search for a weapon's newest attack. */
const LOOKBACK = 50;

function enabled() {
  return setting("firearmReloadEnabled");
}

/** Steinhardt's flags mean nothing while its module is off. */
function isBarrelWeapon(item) {
  return !!game.modules.get(SGEH_ID)?.active && ["brl", "art"].some(key => item.system.properties?.has(key));
}

/** Loaded and total shots as { kind: "uses"|"barrel", loaded, max }, or null when the weapon doesn't track them. */
export function shotsOf(item) {
  if (item?.type !== "weapon") return null;
  if (isBarrelWeapon(item)) {
    // Steinhardt's own defaults when a flag is missing
    const max = Number(item.getFlag(SGEH_ID, "barrelCount") ?? 1);
    const empty = Number(item.getFlag(SGEH_ID, "emptyBarrels") ?? 1);
    return { kind: "barrel", loaded: Math.max(0, max - empty), max };
  }
  const properties = item.system.properties;
  if (!properties?.has("rel") && !properties?.has("fir")) return null;
  const max = Number(item.system.uses?.max);
  if (!(max > 0)) return null;
  return { kind: "uses", loaded: Number(item.system.uses.value) || 0, max };
}

function itemUuidOf(message) {
  return message.system?.item?.uuid ?? message.getFlag("dnd5e", "item.uuid");
}

/** An attack, or a use with no attack roll like Spread Fire's save, which carries the icon on its own card. */
function isShotCard(message) {
  if (isAttackMessage(message)) return true;
  return message.type === "usage" && !!message.system?.activity?.type && message.system.activity.type !== "attack";
}

/** The newest card that fired this weapon. */
function latestShotWith(item) {
  const messages = game.messages.contents;
  const stop = Math.max(0, messages.length - LOOKBACK);
  for (let i = messages.length - 1; i >= stop; i--) {
    const message = messages[i];
    if (isShotCard(message) && itemUuidOf(message) === item.uuid) return message;
  }
  return null;
}

/** Activities that give the weapon's own uses back, like the DMG's "Reload (Action)". */
function reloadActivities(item) {
  return (item.system.activities?.contents ?? []).filter(activity => activity.consumption?.targets?.some(target =>
    target.type === "itemUses" && (!target.target || target.target === item.id) && Number(target.value) < 0));
}

function byActivation(activities, type) {
  return activities.find(activity => activity.activation?.type === type);
}

function labelFor(item, shots) {
  const data = { name: item.name, loaded: shots.loaded, max: shots.max };
  if (shots.kind === "barrel") {
    return game.i18n.format(`${I18N}.FirearmReload.${setting("reloadWithoutAmmo") ? "UseBarrelFree" : "UseBarrel"}`, data);
  }
  const activities = reloadActivities(item);
  const action = byActivation(activities, "action");
  const bonus = byActivation(activities, "bonus");
  if (action && bonus) return game.i18n.format(`${I18N}.FirearmReload.UseShift`, { ...data, action: action.name, bonus: bonus.name });
  const only = action ?? bonus ?? activities[0];
  if (only) return game.i18n.format(`${I18N}.FirearmReload.UseActivity`, { ...data, activity: only.name });
  return game.i18n.format(`${I18N}.FirearmReload.UseDirect`, data);
}

/** The weapon, when this is the newest card that fired it and it has shots spent. */
function reloadSource(actor, message) {
  const item = message.getAssociatedItem?.();
  if (!item || item.actor?.uuid !== actor.uuid) return null;
  const shots = shotsOf(item);
  if (!shots || shots.loaded >= shots.max) return null;
  if (latestShotWith(item)?.id !== message.id) return null;
  return { uuid: item.uuid, name: item.name, img: IMG, uses: shots.loaded, label: labelFor(item, shots) };
}

/** Under the attack roll. */
export const firearmReload = {
  id: "firearmReload",
  rules: ["modern", "legacy"],
  oncePerRoll: true,
  enabled,

  findSource(actor, { message }) {
    return isAttackMessage(message) ? reloadSource(actor, message) : null;
  },

  async use({ message, source: item, event }) {
    const shots = shotsOf(item);
    if (!shots || shots.loaded >= shots.max) {
      ui.notifications.warn(game.i18n.format(`${I18N}.FirearmReload.Loaded`, { name: item.name }));
      return;
    }

    if (shots.kind === "barrel" && setting("reloadWithoutAmmo")) {
      // Steinhardt's flag. Its loaded ammunition stays as it was.
      await item.setFlag(SGEH_ID, "emptyBarrels", 0);
      await announce(message, item);
    } else if (shots.kind === "barrel") {
      if (!(await barrelReload(message, item, event))) return;
    } else {
      const activities = reloadActivities(item);
      const activity = (event?.shiftKey ? byActivation(activities, "bonus") : byActivation(activities, "action"))
        ?? activities[0];
      // No click event for dnd5e: it would read the wrong card's id from it
      if (activity) await activity.use({}, { configure: false });
      else {
        await item.update({ "system.uses.spent": 0 });
        await announce(message, item);
      }
    }

    // A closed dialog or a refused activity leaves the weapon as it was
    const after = shotsOf(item)?.loaded ?? shots.loaded;
    if (after <= shots.loaded) return;
    await addUsedEntry(message, {
      id: this.id, name: item.name, img: IMG, text: `${after}/${shots.max}`, loaded: after, max: shots.max
    });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.FirearmReload.Used`, { name: entry.name, loaded: entry.loaded, max: entry.max });
  }
};

/** At the bottom of the weapon's own card, for uses with no attack roll. */
export const firearmReloadCard = {
  ...firearmReload,
  id: "firearmReloadCard",
  rollType: "usage",

  findSource(actor, { message }) {
    return isShotCard(message) && !isAttackMessage(message) ? reloadSource(actor, message) : null;
  }
};

/** Steinhardt's own reload, the action behind its "Reload Barrel" card button. False when it isn't available. */
async function barrelReload(message, item, event) {
  const action = dnd5e.dataModels?.chatMessage?.UsageMessageData?.metadata?.actions?.sgehReload;
  const activity = message.getAssociatedActivity?.();
  if (typeof action !== "function" || activity?.item?.id !== item.id) {
    ui.notifications.warn(game.i18n.format(`${I18N}.FirearmReload.NoBarrelReload`, { name: item.name }));
    return false;
  }
  // dnd5e calls these actions on the usage card's data, and it only reads the activity
  const usage = message.getOriginatingMessage?.();
  const system = usage?.type === "usage" && usage.system?.activity ? usage.system : { activity };
  await action.call(system, event, null);
  return true;
}

/** A short chat line when the uses were refilled without an activity card. */
async function announce(message, item) {
  const source = message.toObject();
  await ChatMessage.implementation.create({
    speaker: source.speaker,
    whisper: source.whisper,
    blind: source.blind,
    content: `<p>${game.i18n.format(`${I18N}.FirearmReload.Reloaded`, { name: escape(item.name) })}</p>`
  });
}

/* -------------------------------------------- */
/*  Keeping the icon on the right card          */
/* -------------------------------------------- */

/** Shots change after a card is drawn, so redraw the cards that show the icon and the weapon's newest shot. */
export function initFirearmReload() {
  const pending = new Set();
  const flush = foundry.utils.debounce(() => {
    for (const uuid of pending) refreshCards(uuid);
    pending.clear();
  }, 150);
  const queue = item => {
    if (!enabled() || !item?.isOwner || !shotsOf(item)) return;
    pending.add(item.uuid);
    flush();
  };

  Hooks.on("updateItem", (item, changes) => {
    if (item.type !== "weapon") return;
    if (foundry.utils.hasProperty(changes, "system.uses.spent")
      || foundry.utils.hasProperty(changes, `flags.${SGEH_ID}.emptyBarrels`)) queue(item);
  });
  // A new shot takes the icon away from the weapon's previous card
  Hooks.on("createChatMessage", message => {
    if (isShotCard(message)) queue(message.getAssociatedItem?.());
  });
}

function refreshCards(uuid) {
  const item = fromUuidSync(uuid);
  if (!item) return;
  const ids = new Set();
  const selector = [firearmReload.id, firearmReloadCard.id]
    .map(id => `.crowleys-qol-mod-button[data-modifier="${id}"]`).join(", ");
  for (const button of document.querySelectorAll(selector)) {
    if (button.dataset.sourceUuid !== uuid) continue;
    const id = button.closest(".chat-message[data-message-id]")?.dataset.messageId;
    if (id) ids.add(id);
  }
  const latest = latestShotWith(item);
  // An attack shows as a summary row on its activity's card. A usage card is its own origin.
  if (latest) ids.add(latest.getOriginatingMessage?.()?.id ?? latest.id);

  for (const id of ids) {
    const message = game.messages.get(id);
    // Only cards already drawn: Foundry would add a missing one to the end of the log
    if (!message || !document.querySelector(`.chat-message[data-message-id="${id}"]`)) continue;
    ui.chat?.updateMessage(message);
  }
}
