import { MODULE_ID, I18N } from "../constants.js";
import { escape } from "../util.js";
import { RSR_ID, isD20, isDamage, usesRsrFlagRolls, getRolls, getUsedEntries, rulesVersion } from "./rolls.js";
import { reactionSources, useReaction, undoReaction, canUndo, getReaction } from "./reactions.js";

// Roll modifier engine: buttons under chat card rolls. The fields are in CLAUDE.md.

const MODIFIERS = new Map();

/** Functions that add elements at the start of every roll row. */
const ROW_EXTRAS = [];

const ROLL_TYPES = { d20: isD20, damage: isDamage };

const BUTTON = "crowleys-qol-mod-button";
const REFUND = "crowleys-qol-mod-refund";
const CLICKABLE = `.${BUTTON}, .${REFUND}`;
const BOX = "crowleys-qol-mods";
const RSR_ROLLS = ".rsr-multiroll, .rsr-damage";

/** Buttons this browser drew. Only those are honoured on a click, since a chat message can fake the HTML. */
const DRAWN = new Set();

function drawnKey({ modifier, messageId, rollIndex, sourceUuid, actorUuid = "" }) {
  return [modifier, messageId, rollIndex, sourceUuid, actorUuid].join("|");
}

/** Add an ability. Called from main.js during "init". Buttons appear in registration order. */
export function registerRollModifier(modifier) {
  MODIFIERS.set(modifier.id, modifier);
}

/** `fn(message, roll, rollIndex, rollType)` returns elements drawn first in every roll row, for every viewer. */
export function registerRowExtra(fn) {
  ROW_EXTRAS.push(fn);
}

/** Called from main.js during "init", after every modifier is registered. */
export function initRollModifiers() {
  // dnd5e fires this last for every card, after it has rebuilt the card's HTML
  Hooks.on("dnd5e.renderChatMessage", onRenderChatMessage);
  Hooks.once("ready", watchForRsrCards);
  listenForButtonClicks();
}

/** Older modifiers have no rollType and work on d20 rolls. */
function rollTypeOf(modifier) {
  return modifier?.rollType ?? "d20";
}

/* -------------------------------------------- */
/*  Finding the roll on screen                  */
/* -------------------------------------------- */

function onRenderChatMessage(message, element) {
  if (!(element instanceof HTMLElement)) return;

  // An attack or damage roll is its own message, shown on the item card as a summary row
  for (const summary of element.querySelectorAll(".card-summary[data-message-id]")) {
    const source = game.messages.get(summary.dataset.messageId);
    if (source) decorateRollsIn(summary, source);
  }

  // RSR cards are handled by watchForRsrCards
  if (usesRsrFlagRolls(message)) return;
  if (message.type === "usage") decorateCard(element, message);
  decorateRollsIn(element, message);
}

/** A row of "usage" buttons at the bottom of an activity's own card, under its newest roll. */
function decorateCard(element, message) {
  const content = element.querySelector(".message-content") ?? element;
  if (content.querySelector(`:scope > .${BOX}`)) return;
  if (!message.isContentVisible) return;

  const actor = ownedActor(message);
  if (!actor) return;
  const viaGM = !message.canUserModify(game.user, "update");
  const buttons = findButtons(message, null, -1, "usage", getUsedEntries(message), actor, viaGM);
  if (!buttons.length) return;

  const row = document.createElement("div");
  row.classList.add(BOX, "crowleys-qol-card-row");
  row.append(...buttons);
  content.append(row);
}

/** Draw a row under each kind of roll `message` has inside `container`. */
function decorateRollsIn(container, message) {
  const rolls = getRolls(message);
  if (!rolls.length) return;
  // dnd5e draws each roll as a ".dice-roll", in the order of message.rolls
  const rollElements = container.querySelectorAll(".dice-roll");
  if (!rollElements.length) return;

  for (const [rollType, test] of Object.entries(ROLL_TYPES)) {
    const rollIndex = rolls.findIndex(test);
    if (rollIndex === -1) continue;
    // A damage card or a summary row may draw one element for several rolls
    const rollElement = rollElements[rollIndex] ?? rollElements[0];
    // The row goes after dnd5e's "section.icon-row", never inside its roll button
    const section = rollElement.closest(".icon-row");
    const anchor = section && container.contains(section) ? section : rollElement;
    decorateRoll(anchor, message, rollIndex, rollType);
  }
}

/** RSR builds its sections after the render hooks have finished, so watch the page for them. */
function watchForRsrCards() {
  if (!game.modules.get(RSR_ID)?.active) return;

  const scan = node => {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.matches(RSR_ROLLS)) decorateRsrRoll(node);
    for (const found of node.querySelectorAll(RSR_ROLLS)) decorateRsrRoll(found);
  };
  new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(scan);
  }).observe(document.body, { childList: true, subtree: true });

  // Catch anything already on screen
  scan(document.body);
}

/** Decorate RSR's ".rsr-multiroll" (d20) or ".rsr-damage" element. */
function decorateRsrRoll(found) {
  const rollType = found.matches(".rsr-multiroll") ? "d20" : "damage";
  const anchor = rollType === "d20" ? found : found.closest(".dice-roll") ?? found;
  // RSR sections carry the id of the message that owns the roll
  const host = found.closest("[data-rsr-message-id], [data-message-id]");
  const message = game.messages.get(host?.dataset.rsrMessageId ?? host?.dataset.messageId);
  if (!message) return;

  const rollIndex = getRolls(message).findIndex(ROLL_TYPES[rollType]);
  if (rollIndex !== -1) decorateRoll(anchor, message, rollIndex, rollType, { replace: true });
}

/* -------------------------------------------- */
/*  Drawing the buttons                         */
/* -------------------------------------------- */

/** Chips, used markers, then this user's buttons after `anchor`. `replace` drops another row for the roll. */
function decorateRoll(anchor, message, rollIndex, rollType, { replace = false } = {}) {
  if (anchor.nextElementSibling?.classList.contains(BOX)) return;

  // RSR swaps dnd5e's row on checks and saves after we drew, so keep one row per roll
  const card = anchor.closest(".chat-message") ?? anchor.parentElement;
  const others = [...(card?.querySelectorAll(`.${BOX}[data-roll-type="${rollType}"]`) ?? [])]
    .filter(row => row.dataset.rollMessageId === message.id);
  if (others.length) {
    if (!replace) return;
    others.forEach(row => row.remove());
  }

  // Hidden rolls show "???" to players
  if (!message.isContentVisible) return;

  const roll = getRolls(message)[rollIndex];
  const used = getUsedEntries(message);
  const owned = ownedActor(message);
  const canEdit = !!owned && message.canUserModify(game.user, "update");
  const actor = canEdit ? owned : null;
  // Each marker keeps its entry's place in the full list, which refund buttons store
  const markers = used.flatMap((entry, index) =>
    entryRollType(entry) === rollType ? [makeUsedMarker(entry, index, message, actor)] : []);
  const buttons = [];
  // A save that failed automatically can't be rescued by a bonus or a reroll
  if (!roll?.options?.[MODULE_ID]?.autoFail?.forced) {
    // Without the right to edit, only modifiers the GM's browser carries out
    if (owned) buttons.push(...findButtons(message, roll, rollIndex, rollType, used, owned, !canEdit));
    // Reactions need neither the roller's owner nor the right to edit the message
    for (const { reaction, actor: reactor, source } of reactionSources(message, roll, rollIndex, rollType, used)) {
      buttons.push(makeButton(reaction, message, rollIndex, source, { reaction: reaction.id, actorUuid: reactor.uuid }));
    }
  }
  const extras = rowExtras(message, roll, rollIndex, rollType);
  if (!markers.length && !buttons.length && !extras.length) return;

  const row = document.createElement("div");
  row.classList.add(BOX);
  row.dataset.rollMessageId = message.id;
  row.dataset.rollType = rollType;
  row.append(...extras, ...markers, ...buttons);
  anchor.after(row);
}

/** Everything the registered extras add to this roll's row. */
function rowExtras(message, roll, rollIndex, rollType) {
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

/** The roll's actor when this user owns it, else null. */
function ownedActor(message) {
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  return actor?.isOwner ? actor : null;
}

/** A button for every modifier this user could use on this roll. `viaGM` keeps only modifiers with that field. */
function findButtons(message, roll, rollIndex, rollType, used, actor, viaGM = false) {
  const rules = rulesVersion();
  const context = { message, roll, rollIndex };
  const buttons = [];
  for (const modifier of MODIFIERS.values()) {
    if (rollTypeOf(modifier) !== rollType) continue;
    if (viaGM && !modifier.viaGM) continue;
    if (modifier.rules && !modifier.rules.includes(rules)) continue;
    if (modifier.enabled && !modifier.enabled()) continue;
    // againAfterRefund: a refund that restores the roll (Stroke of Luck, Guarded Mind) frees the button
    if (modifier.oncePerRoll && used.some(entry => entry.id === modifier.id && !(modifier.againAfterRefund && entry.refunded))) continue;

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

/** Which row a used entry's marker goes in. Reactions save it on the entry, others go by their modifier. */
function entryRollType(entry) {
  return entry.rollType ?? rollTypeOf(MODIFIERS.get(entry.id));
}

function makeImage(src) {
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  return img;
}

/** Tooltips are HTML (core draws data-tooltip that way), so an aria-label gets the plain text. */
function plain(html) {
  const box = document.createElement("template");
  box.innerHTML = html;
  return box.content.textContent;
}

/** A faded icon that only explains something on hover. */
function makeReminder(source) {
  const label = source.label ?? escape(source.name);
  const marker = document.createElement("span");
  marker.classList.add("crowleys-qol-mod-used", "crowleys-qol-mod-reminder");
  marker.dataset.tooltip = label;
  marker.setAttribute("aria-label", plain(label));
  marker.append(makeImage(source.img));
  return marker;
}

/** One image button, with a uses badge when the ability has one. `extra` adds more data- attributes. */
function makeButton(modifier, message, rollIndex, source, extra = {}) {
  const label = source.label ?? escape(source.name);
  const button = document.createElement("button");
  button.type = "button";
  button.classList.add(BUTTON);
  button.dataset.tooltip = label;
  button.setAttribute("aria-label", plain(label));

  // The click reads everything from the button: dnd5e can copy a card's HTML, which drops listeners
  Object.assign(button.dataset, {
    modifier: modifier.id, messageId: message.id, rollIndex: String(rollIndex), sourceUuid: source.uuid, ...extra
  });
  DRAWN.add(drawnKey(button.dataset));
  button.append(makeImage(source.img));

  if (Number.isFinite(source.uses)) {
    const badge = document.createElement("span");
    badge.classList.add("crowleys-qol-badge");
    badge.textContent = String(source.uses);
    button.append(badge);
  }
  return button;
}

/** A faded icon of what was used, and a refund button while this user can refund it. */
function makeUsedMarker(entry, index, message, actor) {
  const reaction = getReaction(entry.id);
  const modifier = MODIFIERS.get(entry.id) ?? reaction;
  // A reaction's undo belongs to the owner of the creature that reacted
  const canRefund = reaction
    ? canUndo(entry)
    : !!actor && !!modifier?.refund && entry.refundable && !entry.refunded;

  const marker = document.createElement(canRefund ? "button" : "span");
  marker.classList.add("crowleys-qol-mod-used");
  marker.dataset.tooltip = (canRefund ? modifier.refundTooltip?.(entry) : modifier?.usedTooltip?.(entry))
    ?? escape(entry.name);

  const text = document.createElement("span");
  text.textContent = entry.text ?? "";
  marker.append(makeImage(entry.img), text);

  if (canRefund) {
    marker.type = "button";
    marker.classList.add(REFUND);
    marker.setAttribute("aria-label", plain(marker.dataset.tooltip));
    Object.assign(marker.dataset, { action: "refund", modifier: modifier.id, messageId: message.id, entryIndex: String(index) });

    const icon = document.createElement("i");
    icon.classList.add("fa-solid", "fa-rotate-left");
    marker.append(icon);
  }
  return marker;
}

/* -------------------------------------------- */
/*  Clicks                                      */
/* -------------------------------------------- */

/** One capture-phase listener on window, which runs before any listener on the chat card itself. */
function listenForButtonClicks() {
  // If a layout hides the button, match the click position within the clicked card
  const isOurs = event => {
    const target = event.target instanceof Element ? event.target : null;
    const direct = target?.closest(CLICKABLE);
    if (direct) return direct;

    const card = target?.closest(".chat-message");
    if (!card) return null;
    for (const button of card.querySelectorAll(CLICKABLE)) {
      const box = button.getBoundingClientRect();
      // A hidden copy
      if (!box.width || !box.height) continue;
      if (event.clientX >= box.left && event.clientX <= box.right
        && event.clientY >= box.top && event.clientY <= box.bottom) return button;
    }
    return null;
  };

  // Swallow the press itself too, in case anything reacts to it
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

/** What a click on a button should run, as { name, run }, or null when the button is stale or not ours. */
function clickAction(button, event) {
  const { dataset } = button;
  const message = game.messages.get(dataset.messageId);
  if (!message) return null;
  const entryIndex = Number(dataset.entryIndex);
  const entry = dataset.action === "refund" ? getUsedEntries(message)[entryIndex] : null;

  if (dataset.action === "refund") {
    // Someone may have refunded it already on another client
    if (entry?.id !== dataset.modifier || !entry.refundable || entry.refunded) return null;
    // A reaction's undo is carried out by the GM's browser
    if (getReaction(entry.id)) return { name: entry.name, run: () => undoReaction(message, entryIndex, entry) };
  } else if (!DRAWN.has(drawnKey(dataset))) {
    return null;
  } else if (dataset.reaction) {
    return getReaction(dataset.reaction) ? { name: dataset.reaction, run: () => useReaction(button, event) } : null;
  }

  const modifier = MODIFIERS.get(dataset.modifier);
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  if (!modifier || !actor) return null;
  if (entry) {
    if (!modifier.refund) return null;
    return { name: entry.name ?? modifier.id, run: () => modifier.refund({ message, entryIndex, entry, actor }) };
  }
  // The ability may have been spent or removed since the button was drawn
  const source = fromUuidSync(dataset.sourceUuid);
  if (!source) return null;
  const rollIndex = Number(dataset.rollIndex);
  return { name: source.name ?? modifier.id, run: () => modifier.use({ message, rollIndex, actor, source, event }) };
}

/** Handle a click on any modifier button or refund button. */
async function onButtonClick(button, event) {
  if (button.disabled) return;
  const action = clickAction(button, event);
  if (!action) {
    button.remove();
    return;
  }

  button.disabled = true;
  try {
    await action.run();
  } catch (err) {
    console.error(`${MODULE_ID} | ${button.dataset.modifier} failed`, err);
    ui.notifications.error(game.i18n.format(`${I18N}.RollMods.Error`, { name: action.name ?? "" }));
  } finally {
    // A use that stopped early with a warning leaves the button on screen, so make it clickable again
    button.disabled = false;
  }
}
