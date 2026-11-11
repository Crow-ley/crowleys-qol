import { MODULE_ID, I18N } from "../constants.js";
import { RSR_ID, isD20, isDamage, usesRsrFlagRolls, getRolls, getUsedEntries, rulesVersion } from "./rolls.js";
import { reactionSources, useReaction, undoReaction, canUndo, getReaction } from "./reactions.js";

/**
 * ROLL MODIFIER ENGINE
 *
 * Abilities that change a roll after it lands in chat (Bardic Inspiration,
 * Tactical Mind, Sneak Attack, ...) all need the same things: find the roll
 * on screen, show a button, handle the click, and save the changed roll.
 * This file does all of that once.
 *
 * Each ability is a small "modifier" object registered with
 * registerRollModifier(). It only has to answer two questions:
 *   findSource(actor, context)  "Can this actor use me on this roll?"
 *   use({ message, rollIndex, actor, source })  "Do it."
 *
 * Modifier fields:
 *   id          Unique name, also used to remember it was used.
 *   rollType    Which roll it works on: "d20" (the default) or "damage".
 *               "usage" puts the button at the bottom of an activity's own
 *               card (the card a spell or feature posts when it is used),
 *               under every roll made from it. Its rollIndex is -1.
 *   rules       Which dnd5e rules it supports: ["modern"], ["legacy"], or both.
 *   oncePerRoll true if it can only be used once on the same roll.
 *   enabled()   Optional. Return false to hide it (for example a setting is off).
 *   findSource(actor, context)
 *               Return { uuid, name, img, label?, uses?, passive? } of the
 *               effect, item, or actor that grants the ability, or null if
 *               this actor can't use it here. uses is a number drawn as a
 *               badge on the button, for abilities with limited uses.
 *               passive: true draws a faded icon with the label as its
 *               tooltip and nothing to click, for reminders like Nick.
 *               context is { message, roll, rollIndex }.
 *   use({ message, rollIndex, actor, source, event })
 *               Do the work. source is the document from findSource's uuid.
 *               event is the click, so a modifier can react to Shift and co.
 *   usedTooltip(entry)
 *               Optional. Text shown when hovering the "already used" marker.
 *   refund({ message, entryIndex, entry, actor })
 *               Optional. Give back whatever use() spent. The marker for an
 *               entry saved with refundable: true (and not refunded: true)
 *               becomes a button that calls this.
 *   refundTooltip(entry)
 *               Optional. Text shown when hovering that refund button.
 *
 * Reactions (reactions.js, 0.9.0) are drawn in the same row: buttons for a
 * player's own creature on someone else's roll, like Cutting Words.
 */

/** Every registered modifier, by id. */
const MODIFIERS = new Map();

/** How to recognise each kind of roll a modifier can work on. */
const ROLL_TYPES = { d20: isD20, damage: isDamage };

/** CSS class on each clickable button. */
const BUTTON = "crowleys-qol-mod-button";

/** CSS class on a "used" marker that can be clicked to refund. */
const REFUND = "crowleys-qol-mod-refund";

/** Anything of ours that reacts to a click. */
const CLICKABLE = `.${BUTTON}, .${REFUND}`;

/** CSS class on the row that holds our buttons and markers. */
const BOX = "crowleys-qol-mods";

/**
 * Add an ability to the engine. Called from main.js during "init".
 * @param {object} modifier  See the field list at the top of this file.
 */
export function registerRollModifier(modifier) {
  MODIFIERS.set(modifier.id, modifier);
}

/**
 * Functions that add something at the start of every roll row, for every
 * viewer, before the markers and buttons. The advantage engine's card chips
 * use this. Each is called with (message, roll, rollIndex, rollType) and
 * returns a list of elements.
 */
const ROW_EXTRAS = [];

/** Add something drawn at the start of every roll row. Called from main.js during "init". */
export function registerRowExtra(fn) {
  ROW_EXTRAS.push(fn);
}

/** Everything the registered extras add to this roll's row. */
function rowExtras(message, rollIndex, rollType) {
  const roll = rollIndex >= 0 ? getRolls(message)[rollIndex] : null;
  const elements = [];
  for (const fn of ROW_EXTRAS) {
    try {
      elements.push(...(fn(message, roll, rollIndex, rollType) ?? []));
    } catch (err) {
      console.error(`${MODULE_ID} | row extra failed`, err);
    }
  }
  return elements;
}

/**
 * Start listening for chat messages being drawn.
 * Called from main.js during "init", after every modifier is registered.
 */
export function initRollModifiers() {
  // Foundry's own hook, for any card dnd5e leaves alone after drawing.
  Hooks.on("renderChatMessageHTML", onRenderChatMessage);
  // dnd5e 6 rewrites many cards AFTER Foundry's hook runs, wiping anything
  // we added there. dnd5e's own hook fires once it has finished.
  Hooks.on("dnd5e.renderChatMessage", onRenderChatMessage);
  Hooks.once("ready", watchForRsrCards);
  listenForButtonClicks();
}

/** The roll type a modifier works on. Older modifiers only had d20 rolls. */
function rollTypeOf(modifier) {
  return modifier?.rollType ?? "d20";
}

/* -------------------------------------------- */
/*  Finding the roll on screen                  */
/* -------------------------------------------- */

/**
 * Plain dnd5e cards. Runs every time Foundry draws a chat message.
 *
 * @param {ChatMessage} message  The chat message document.
 * @param {HTMLElement} html     The message's HTML element.
 */
function onRenderChatMessage(message, element) {
  if (!(element instanceof HTMLElement)) return;

  // dnd5e 6 item cards: an attack or damage roll is its own hidden message,
  // and the item card shows a summary row of it. Each summary row carries
  // that message's id, so decorate it using that message.
  for (const summary of element.querySelectorAll(".card-summary[data-message-id]")) {
    const source = game.messages.get(summary.dataset.messageId);
    if (source) decorateRollsIn(summary, source);
  }

  // RSR cards are handled by watchForRsrCards instead.
  if (usesRsrFlagRolls(message)) return;

  // An activity's own card, for buttons that belong to the whole use.
  if (message.type === "usage") decorateCard(element, message);

  // A standalone roll card (checks, saves, attacks or damage shown on their own).
  decorateRollsIn(element, message);
}

/**
 * Draw a row of "usage" buttons at the very bottom of an activity's card,
 * after its description, its summary rows and any sections RSR adds, so it
 * sits under the newest roll.
 */
function decorateCard(element, message) {
  const content = element.querySelector(".message-content") ?? element;
  if (content.querySelector(`:scope > .${BOX}`)) return;
  if (!message.isContentVisible) return;

  const actor = actorUserCanActFor(message);
  if (!actor) return;
  const buttons = findButtons(message, -1, "usage", getUsedEntries(message), actor);
  if (!buttons.length) return;

  const row = document.createElement("div");
  row.classList.add(BOX, "crowleys-qol-card-row");
  row.append(...buttons);
  content.append(row);
}

/**
 * Find each kind of roll `message` has inside `container` and draw a row
 * of buttons under it.
 */
function decorateRollsIn(container, message) {
  const rolls = getRolls(message);
  // dnd5e draws each roll as its own ".dice-roll" button, in the same order
  // as message.rolls. A damage card draws one for all its damage rolls, and
  // a summary row may only show one, so fall back to the first.
  const rollElements = container.querySelectorAll(".dice-roll");

  for (const [rollType, test] of Object.entries(ROLL_TYPES)) {
    const rollIndex = rolls.findIndex(test);
    if (rollIndex === -1) continue;
    const rollElement = rollElements[rollIndex] ?? rollElements[0];
    if (!rollElement) continue;

    // dnd5e 6 wraps each roll in a "section.icon-row" with a dice icon on
    // the left. Our row goes after that section, outside the roll's own
    // button, so a click on ours is never a click on theirs.
    const section = rollElement.closest(".icon-row");
    const anchor = section && container.contains(section) ? section : rollElement;
    decorateRoll(anchor, message, rollIndex, rollType);
  }
}

/**
 * RSR cards. RSR builds its attack, check and damage sections after
 * Foundry's render hooks have already finished, so a render hook never sees
 * them. Instead we watch the page for RSR's totals being added.
 */
function watchForRsrCards() {
  if (!game.modules.get(RSR_ID)?.active) return;

  const scan = node => {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    for (const found of [node, ...node.querySelectorAll(".rsr-multiroll, .rsr-damage")]) {
      if (found.matches(".rsr-multiroll")) decorateRsrRoll(found, found, "d20");
      else if (found.matches(".rsr-damage")) decorateRsrRoll(found, found.closest(".dice-roll") ?? found, "damage");
    }
  };

  const observer = new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(scan);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  // Catch anything already on screen.
  scan(document.body);
}

/**
 * Decorate one RSR roll.
 * @param {HTMLElement} found    RSR's ".rsr-multiroll" (d20) or ".rsr-damage" element.
 * @param {HTMLElement} anchor   The element our row goes after.
 * @param {string} rollType      "d20" or "damage".
 */
function decorateRsrRoll(found, anchor, rollType) {
  // RSR sections carry the id of the message that owns the roll.
  // On dnd5e 6 that is the separate attack/check/damage message, not the item card.
  const host = found.closest("[data-rsr-message-id], [data-message-id]");
  const id = host?.dataset.rsrMessageId ?? host?.dataset.messageId;
  const message = game.messages.get(id);
  if (!message) return;

  const rollIndex = getRolls(message).findIndex(ROLL_TYPES[rollType]);
  if (rollIndex === -1) return;
  // RSR's row wins over one drawn under dnd5e's layout. See decorateRoll.
  decorateRoll(anchor, message, rollIndex, rollType, { replace: true });
}

/* -------------------------------------------- */
/*  Drawing the buttons                         */
/* -------------------------------------------- */

/**
 * Draw a row under a roll: a faded marker for each modifier already used on
 * it, then a button for each modifier this user can still use. The row
 * wraps onto a second line when there are many.
 *
 * @param {HTMLElement} anchor  The element the row goes after.
 * @param {string} rollType     "d20" or "damage". Only modifiers for that kind of roll are shown.
 * @param {object} [options]
 * @param {boolean} [options.replace]  Remove any other row for this roll in
 *   the same chat card instead of giving way to it. RSR's rows use this.
 */
function decorateRoll(anchor, message, rollIndex, rollType, { replace = false } = {}) {
  // Never draw twice after the same roll.
  if (anchor.nextElementSibling?.classList.contains(BOX)) return;

  // Never draw two rows for the same roll in one card either. On a check or
  // save, RSR swaps dnd5e's roll row for its own section AFTER our render
  // hook has drawn a row under dnd5e's. RSR removes its old roll row but not
  // ours, which is left at the bottom of the card, and the RSR watcher then
  // draws a second row under RSR's total. So RSR's row removes the stray one,
  // and a dnd5e row gives way if an RSR row is already there.
  const card = anchor.closest(".chat-message") ?? anchor.parentElement;
  const others = [...(card?.querySelectorAll(`.${BOX}[data-roll-type="${rollType}"]`) ?? [])]
    .filter(row => row.dataset.rollMessageId === message.id);
  if (others.length) {
    if (!replace) return;
    others.forEach(row => row.remove());
  }

  // Hidden rolls (blind GM rolls etc.) show "???" to players. Leave them alone.
  if (!message.isContentVisible) return;

  // Keep each entry's position in the full list: refund buttons store it.
  const used = getUsedEntries(message);
  const actor = actorUserCanActFor(message);
  const markers = used
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entryRollType(entry) === rollType)
    .map(({ entry, index }) => makeUsedMarker(entry, index, message, actor));
  // The roller's own buttons, then reactions from other creatures (0.9.0),
  // which don't need the roller's owner or the right to edit the message.
  const buttons = actor ? findButtons(message, rollIndex, rollType, used, actor) : [];
  buttons.push(...reactionButtons(message, rollIndex, rollType, used));
  const extras = rowExtras(message, rollIndex, rollType);
  if (!markers.length && !buttons.length && !extras.length) return;

  const row = document.createElement("div");
  row.classList.add(BOX);
  // Which roll the row belongs to, for the duplicate check above.
  row.dataset.rollMessageId = message.id;
  row.dataset.rollType = rollType;
  row.append(...extras, ...markers, ...buttons);
  anchor.after(row);
}

/**
 * The actor who made this roll, if the current user may change the roll for
 * them. Otherwise null, and the user only sees markers.
 * @returns {Actor|null}
 */
function actorUserCanActFor(message) {
  // Only the people who own the roller should see buttons for their own roll.
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  if (!actor?.isOwner) return null;

  // We have to edit the message to change its total. Players can only edit
  // messages they created, so skip messages this user isn't allowed to edit.
  if (!message.canUserModify(game.user, "update")) return null;
  return actor;
}

/**
 * Build a button for every modifier the current user could use on this roll.
 * @returns {HTMLButtonElement[]}
 */
function findButtons(message, rollIndex, rollType, used, actor) {
  const rules = rulesVersion();
  const roll = rollIndex >= 0 ? getRolls(message)[rollIndex] : null;
  const context = { message, roll, rollIndex };
  const buttons = [];
  // A save that failed automatically (Paralyzed and co, see advantage.js)
  // can't be saved by a bonus or a reroll, so it gets no buttons.
  if (roll?.options?.[MODULE_ID]?.autoFail?.forced) return buttons;

  for (const modifier of MODIFIERS.values()) {
    if (rollTypeOf(modifier) !== rollType) continue;
    if (modifier.rules && !modifier.rules.includes(rules)) continue;
    if (modifier.enabled && !modifier.enabled()) continue;
    if (modifier.oncePerRoll && used.some(entry => entry.id === modifier.id)) continue;

    let source = null;
    try {
      source = modifier.findSource(actor, context);
    } catch (err) {
      console.error(`${MODULE_ID} | ${modifier.id}: findSource failed`, err);
    }
    if (!source) continue;
    buttons.push(source.passive ? makeReminder(source) : makeButton(modifier, message, rollIndex, source));
  }
  return buttons;
}

/**
 * Which row a used entry's marker goes in. Reactions save it on the entry,
 * since one reaction can work on d20 and damage rolls. Older entries go by
 * their modifier.
 */
function entryRollType(entry) {
  return entry.rollType ?? rollTypeOf(MODIFIERS.get(entry.id));
}

/** A button for every reaction this user's creatures could use on this roll. */
function reactionButtons(message, rollIndex, rollType, used) {
  // A save that failed automatically gets nothing, like the roller's own buttons.
  const roll = rollIndex >= 0 ? getRolls(message)[rollIndex] : null;
  if (roll?.options?.[MODULE_ID]?.autoFail?.forced) return [];
  return reactionSources(message, rollIndex, rollType, used).map(({ reaction, actor, source }) =>
    makeButton(reaction, message, rollIndex, source, { reaction: reaction.id, actorUuid: actor.uuid }));
}

/** A faded icon that only explains something on hover. Nothing to click. */
function makeReminder(source) {
  const label = source.label ?? source.name;
  const marker = document.createElement("span");
  marker.classList.add("crowleys-qol-mod-used", "crowleys-qol-mod-reminder");
  marker.dataset.tooltip = label;
  marker.setAttribute("aria-label", label);

  const img = document.createElement("img");
  img.src = source.img;
  img.alt = "";
  marker.append(img);
  return marker;
}

/**
 * One clickable image button, with a uses-left badge when the ability has one.
 * `extra` adds more data- attributes, like a reaction's id and actor.
 */
function makeButton(modifier, message, rollIndex, source, extra = {}) {
  const label = source.label ?? source.name;

  const button = document.createElement("button");
  button.type = "button";
  button.classList.add(BUTTON);
  button.dataset.tooltip = label;
  button.setAttribute("aria-label", label);

  // Everything the click needs is written onto the button itself, because
  // dnd5e 6 can copy a card's HTML after we draw it, and a copy keeps
  // attributes but loses any click listener attached to the original.
  button.dataset.modifier = modifier.id;
  button.dataset.messageId = message.id;
  button.dataset.rollIndex = String(rollIndex);
  button.dataset.sourceUuid = source.uuid;
  Object.assign(button.dataset, extra);

  const img = document.createElement("img");
  img.src = source.img;
  img.alt = "";
  button.append(img);

  if (Number.isFinite(source.uses)) {
    const badge = document.createElement("span");
    badge.classList.add("crowleys-qol-badge");
    badge.textContent = String(source.uses);
    button.append(badge);
  }
  return button;
}

/**
 * After a modifier has been used, show a faded copy of its image with what
 * it did (like "+5"), so the table can see what happened.
 *
 * If the entry can still be refunded and this user may act for the roller,
 * the marker is a button instead, carrying the same data- attributes as the
 * use buttons so the page-level click listener can handle it.
 */
function makeUsedMarker(entry, index, message, actor) {
  const reaction = getReaction(entry.id);
  const modifier = MODIFIERS.get(entry.id) ?? reaction;
  // A reaction's undo belongs to the owner of the creature that reacted,
  // not to whoever made the roll.
  const canRefund = reaction
    ? canUndo(entry)
    : !!actor && !!modifier?.refund && entry.refundable && !entry.refunded;

  const marker = document.createElement(canRefund ? "button" : "span");
  marker.classList.add("crowleys-qol-mod-used");
  marker.dataset.tooltip = (canRefund ? modifier.refundTooltip?.(entry) : modifier?.usedTooltip?.(entry))
    ?? entry.name ?? "";

  const img = document.createElement("img");
  img.src = entry.img;
  img.alt = "";

  const text = document.createElement("span");
  text.textContent = entry.text ?? "";

  marker.append(img, text);

  if (canRefund) {
    marker.type = "button";
    marker.classList.add(REFUND);
    marker.setAttribute("aria-label", marker.dataset.tooltip);
    marker.dataset.action = "refund";
    marker.dataset.modifier = modifier.id;
    marker.dataset.messageId = message.id;
    marker.dataset.entryIndex = String(index);

    const icon = document.createElement("i");
    icon.classList.add("fa-solid", "fa-rotate-left");
    marker.append(icon);
  }
  return marker;
}

/* -------------------------------------------- */
/*  Clicks                                      */
/* -------------------------------------------- */

/**
 * One listener for the whole page, added once at startup.
 *
 * It listens in the "capture" phase on window, which runs before any
 * listener on the chat card itself, so nothing on the card can react to a
 * click meant for us.
 */
function listenForButtonClicks() {
  // The browser normally reports the clicked element as event.target. Up to
  // 0.2.x our buttons sat inside dnd5e's own roll button, where something
  // else could end up as event.target. They now sit in their own row, but
  // checking the click's screen position against our buttons in the same
  // chat card keeps clicks working if a card layout changes again. Only that
  // card is checked: up to 0.8.0 every click anywhere measured every button
  // in the whole chat log.
  const isOurs = event => {
    const target = event.target instanceof Element ? event.target : null;
    const direct = target?.closest(CLICKABLE);
    if (direct) return direct;

    const card = target?.closest(".chat-message");
    if (!card) return null;
    for (const button of card.querySelectorAll(CLICKABLE)) {
      const box = button.getBoundingClientRect();
      if (!box.width || !box.height) continue; // hidden copy
      if (event.clientX >= box.left && event.clientX <= box.right
        && event.clientY >= box.top && event.clientY <= box.bottom) return button;
    }
    return null;
  };

  // Swallow the press itself too, in case anything reacts to it.
  for (const type of ["pointerdown", "mousedown"]) {
    window.addEventListener(type, event => {
      if (isOurs(event)) event.stopPropagation();
    }, true);
  }

  window.addEventListener("click", event => {
    const button = isOurs(event);
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    onButtonClick(button, event);
  }, true);
}

/**
 * The used entry behind a refund button, when that entry is a reaction's.
 * @returns {{ message: ChatMessage, entryIndex: number, entry: object }|null}
 */
function reactionEntryOf(button) {
  if (!getReaction(button.dataset.modifier)) return null;
  const message = game.messages.get(button.dataset.messageId);
  const entryIndex = Number(button.dataset.entryIndex);
  const entry = message ? getUsedEntries(message)[entryIndex] : null;
  if (!entry || entry.refunded) return null;
  return { message, entryIndex, entry };
}

/** Handle a click on any modifier button or refund button. */
async function onButtonClick(button, event) {
  if (button.disabled) return;

  // Reactions: the click asks the GM's browser to do the work (reactions.js).
  const reaction = button.dataset.reaction ? getReaction(button.dataset.reaction) : null;
  const refunding = button.dataset.action === "refund";
  const reactionEntry = refunding ? reactionEntryOf(button) : null;
  if (reaction || reactionEntry) {
    button.disabled = true;
    try {
      if (reactionEntry) await undoReaction(reactionEntry.message, reactionEntry.entryIndex, reactionEntry.entry);
      else await useReaction(button, event);
    } catch (err) {
      console.error(`${MODULE_ID} | ${button.dataset.reaction ?? button.dataset.modifier} failed`, err);
      ui.notifications.error(game.i18n.format(`${I18N}.RollMods.Error`, { name: reactionEntry?.entry.name ?? reaction?.id ?? "" }));
    } finally {
      button.disabled = false;
    }
    return;
  }

  const modifier = MODIFIERS.get(button.dataset.modifier);
  const message = game.messages.get(button.dataset.messageId);
  const actor = message ? ChatMessage.getSpeakerActor(message.speaker) : null;
  if (!modifier || !message || !actor) {
    button.remove();
    return;
  }

  let name;
  let run;
  if (button.dataset.action === "refund") {
    const entryIndex = Number(button.dataset.entryIndex);
    const entry = getUsedEntries(message)[entryIndex];
    // Someone may have refunded it already on another client.
    if (!entry || entry.refunded || !modifier.refund) {
      button.remove();
      return;
    }
    name = entry.name ?? modifier.id;
    run = () => modifier.refund({ message, entryIndex, entry, actor });
  } else {
    const source = fromUuidSync(button.dataset.sourceUuid);
    // The ability may have been spent or removed since the button was drawn.
    if (!source) {
      button.remove();
      return;
    }
    const rollIndex = Number(button.dataset.rollIndex);
    name = source.name ?? modifier.id;
    run = () => modifier.use({ message, rollIndex, actor, source, event });
  }

  button.disabled = true;
  try {
    await run();
  } catch (err) {
    console.error(`${MODULE_ID} | ${modifier.id} failed`, err);
    ui.notifications.error(game.i18n.format(`${I18N}.RollMods.Error`, { name }));
  } finally {
    // A use that changed the card redraws it, and this button is gone. One
    // that stopped early (like "target a second creature first") leaves it
    // on screen, so make it clickable again.
    button.disabled = false;
  }
}
