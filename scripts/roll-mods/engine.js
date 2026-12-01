import { MODULE_ID, I18N } from "../constants.js";
import { clearPickerAnchor, escape, setPickerAnchor, setting } from "../util.js";
import {
  RSR_ID, isD20, isDamage, isHealing, usesRsrFlagRolls, getRolls, getUsedEntries, rulesVersion, isAttackMessage, isAbilityCheck, isSavingThrow
} from "./rolls.js";
import { reactionSources, useReaction, undoReaction, canUndo, getReaction } from "./reactions.js";
import { finishClick, gmOnlyUndo, liveUndo, mayUndo, startClick, undoEntry, undoOn } from "./undo.js";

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
// The large layout (setting rollButtonPanel): one panel at the bottom of the card, a section per roll
const PANEL = "crowleys-qol-panel";
const SECTION = "crowleys-qol-panel-section";
const WIDE = "crowleys-qol-wide";
const SECTION_ICONS = { d20: "fa-dice-d20", damage: "fa-burst", healing: "fa-heart", usage: "fa-wand-sparkles" };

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
  const wide = buttonPanelOn();
  if (wide ? sectionsOf(content, message, "usage").length : content.querySelector(`:scope > .${BOX}`)) return;
  if (!message.isContentVisible) return;

  const actor = ownedActor(message);
  if (!actor) return;
  const viaGM = !message.canUserModify(game.user, "update");
  const used = getUsedEntries(message);
  // A card button's used entry is drawn only while it can be undone
  const markers = used.flatMap((entry, index) => entryRollType(entry) === "usage" && entry.id !== "undone"
    ? [makeUsedMarker(entry, index, message, viaGM ? null : actor, wide)] : []).filter(marker => marker.tagName === "BUTTON");
  const buttons = [...markers, ...findButtons(message, null, -1, "usage", used, actor, viaGM, wide)];
  if (!buttons.length) return;
  if (wide) return placeInPanel(content, message, "usage", buttons);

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

/** Decorate RSR's ".rsr-multiroll" (d20) or ".rsr-damage" element. Exported for the smoke test. */
export function decorateRsrRoll(found) {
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

/** Tags, used markers, then this user's buttons after `anchor`, or in the card's panel. `replace` drops another row for the roll. */
function decorateRoll(anchor, message, rollIndex, rollType, { replace = false } = {}) {
  if (anchor.nextElementSibling?.classList.contains(BOX)) return;

  // RSR swaps dnd5e's row on checks and saves after we drew, so keep one row and one panel section per roll
  const chat = anchor.closest(".chat-message");
  const card = chat ?? anchor.parentElement;
  const others = card ? sectionsOf(card, message, rollType, `.${BOX}, .${SECTION}`) : [];
  // Without a card around the roll the panel has nowhere to go, so the icon row stays
  const content = buttonPanelOn() ? chat?.querySelector(".message-content") : null;
  if (others.length) {
    if (!replace) return;
    others.forEach(part => part.remove());
  }

  // Hidden rolls show "???" to players
  if (!message.isContentVisible) {
    if (content) placeInPanel(content, message, rollType, []);
    return;
  }
  const wide = !!content;

  const roll = getRolls(message)[rollIndex];
  const used = getUsedEntries(message);
  const owned = ownedActor(message);
  const canEdit = !!owned && message.canUserModify(game.user, "update");
  const actor = canEdit ? owned : null;
  // Each marker keeps its entry's place in the full list, which refund buttons store
  // An undone click leaves no marker
  const markers = used.flatMap((entry, index) =>
    entry.id !== "undone" && entryRollType(entry) === rollType ? [makeUsedMarker(entry, index, message, actor, wide)] : []);
  const buttons = [];
  // A save that failed automatically can't be rescued by a bonus or a reroll
  if (!roll?.options?.[MODULE_ID]?.autoFail?.forced) {
    // Without the right to edit, only modifiers the GM's browser carries out
    if (owned) buttons.push(...findButtons(message, roll, rollIndex, rollType, used, owned, !canEdit, wide));
    // Reactions need neither the roller's owner nor the right to edit the message
    for (const { reaction, actor: reactor, source } of reactionSources(message, roll, rollIndex, rollType, used)) {
      const title = wide && game.i18n.format(`${I18N}.RollMods.Panel.ReactionTitle`, { name: source.name, actor: reactor.name });
      buttons.push(makeButton(reaction, message, rollIndex, source, { reaction: reaction.id, actorUuid: reactor.uuid }, title));
    }
  }
  // Tags describe the roll, so they stay next to it in both layouts
  const extras = rowExtras(message, roll, rollIndex, rollType);
  if (content) {
    if (extras.length) anchor.after(makeRow(message, rollType, extras));
    placeInPanel(content, message, rollType, [...markers, ...buttons]);
    return;
  }
  if (!markers.length && !buttons.length && !extras.length) return;
  anchor.after(makeRow(message, rollType, [...extras, ...markers, ...buttons]));
}

function makeRow(message, rollType, elements) {
  const row = document.createElement("div");
  row.classList.add(BOX);
  row.dataset.rollMessageId = message.id;
  row.dataset.rollType = rollType;
  row.append(...elements);
  return row;
}

/* -------------------------------------------- */
/*  The large panel                             */
/* -------------------------------------------- */

function buttonPanelOn() {
  return !!setting("rollButtonPanel");
}

/** Rows or panel sections already drawn inside `container` for this message's roll type. */
function sectionsOf(container, message, rollType, selector = `.${SECTION}`) {
  return [...container.querySelectorAll(selector)]
    .filter(part => part.dataset.rollMessageId === message.id && part.dataset.rollType === rollType);
}

/** Add a section for this roll to the panel at the bottom of `content`. A panel left with no section goes. */
function placeInPanel(content, message, rollType, elements) {
  let panel = content.querySelector(`:scope > .${PANEL}`);
  if (elements.length) {
    if (!panel) {
      panel = document.createElement("div");
      panel.classList.add(PANEL);
      const header = document.createElement("div");
      header.classList.add("crowleys-qol-panel-header");
      header.textContent = game.i18n.localize(`${I18N}.RollMods.Panel.Header`);
      panel.append(header);
    }
    panel.append(makeSection(message, rollType, elements));
  }
  if (!panel) return;
  if (!panel.querySelector(`.${SECTION}`)) {
    panel.remove();
    return;
  }
  // RSR adds its sections after render, so the panel moves back to the end
  if (content.lastElementChild !== panel) content.append(panel);
}

function makeSection(message, rollType, elements) {
  const { key, icon } = sectionKind(message, rollType);
  const section = document.createElement("section");
  section.classList.add(SECTION);
  section.dataset.rollMessageId = message.id;
  section.dataset.rollType = rollType;

  const divider = document.createElement("div");
  divider.classList.add("crowleys-qol-panel-divider");
  const symbol = document.createElement("i");
  symbol.classList.add("fa-solid", icon);
  const title = document.createElement("span");
  // A usage card is named after its item
  title.textContent = (key === "Card" && message.getAssociatedItem?.()?.name)
    || game.i18n.localize(`${I18N}.RollMods.Panel.${key}`);
  divider.append(symbol, title);

  const list = document.createElement("div");
  list.classList.add("crowleys-qol-panel-buttons");
  list.append(...elements);
  section.append(divider, list);
  return section;
}

/** The divider's language key and icon. A d20 roll is named by its message type. */
function sectionKind(message, rollType) {
  if (rollType === "usage") return { key: "Card", icon: SECTION_ICONS.usage };
  if (rollType === "damage") {
    const healing = isHealing(getRolls(message).find(isDamage));
    return healing ? { key: "Healing", icon: SECTION_ICONS.healing } : { key: "Damage", icon: SECTION_ICONS.damage };
  }
  let key = "Roll";
  if (isAttackMessage(message)) key = "Attack";
  else if (message.type === "save" || isSavingThrow(message)) key = "Save";
  else if (message.type === "check" || isAbilityCheck(message)) key = "Check";
  return { key, icon: SECTION_ICONS.d20 };
}

/** The hover text without its leading "Use <name>:" or "<name> (actor):", or "" when only the name is left. */
export function panelSubtitle(label, name = "") {
  const text = plain(label ?? "").trim();
  let cut = -1;
  // Match the name first, since some names hold a colon of their own
  const at = name ? text.indexOf(name) : -1;
  if (at !== -1 && at <= 4) cut = text.indexOf(": ", at + name.length);
  if (cut === -1 || cut > at + name.length + 40) {
    // Else a short lead-in such as "Smite:" or "Maneuver:"
    cut = text.indexOf(": ");
    if (cut > 40 || text.slice(0, cut).includes(". ")) cut = -1;
  }
  const rest = (cut === -1 ? text : text.slice(cut + 2)).trim();
  if (!rest || rest === name) return "";
  return rest[0].toUpperCase() + rest.slice(1);
}

/** Icon, bold title and a trimmed hover text, for the panel layout. */
function widen(element, img, title, text) {
  element.classList.add(WIDE);
  const copy = document.createElement("span");
  copy.classList.add("crowleys-qol-wide-copy");
  const name = document.createElement("span");
  name.classList.add("crowleys-qol-wide-title");
  name.textContent = title ?? "";
  copy.append(name);
  if (text) {
    const sub = document.createElement("span");
    sub.classList.add("crowleys-qol-wide-text");
    sub.textContent = text;
    copy.append(sub);
  }
  element.append(makeImage(img), copy);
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
function findButtons(message, roll, rollIndex, rollType, used, actor, viaGM = false, wide = false) {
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
    buttons.push(source.passive ? makeReminder(source, wide) : makeButton(modifier, message, rollIndex, source, {}, wide && source.name));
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
function makeReminder(source, wide = false) {
  const label = source.label ?? escape(source.name);
  const marker = document.createElement("span");
  marker.classList.add("crowleys-qol-mod-used", "crowleys-qol-mod-reminder");
  marker.dataset.tooltip = label;
  marker.setAttribute("aria-label", plain(label));
  if (wide) widen(marker, source.img, source.name, panelSubtitle(label, source.name));
  else marker.append(makeImage(source.img));
  return marker;
}

/** One image button, with a uses badge when the ability has one. `extra` adds data- attributes, a `wide` title the panel form. */
function makeButton(modifier, message, rollIndex, source, extra = {}, wide = "") {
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
  if (wide) widen(button, source.img, wide, panelSubtitle(label, source.name));
  else button.append(makeImage(source.img));

  if (Number.isFinite(source.uses)) {
    const badge = document.createElement("span");
    badge.classList.add("crowleys-qol-badge");
    badge.textContent = String(source.uses);
    button.append(badge);
  }
  return button;
}

/** A faded icon of what was used, and a refund button while this user can refund it. */
function makeUsedMarker(entry, index, message, actor, wide = false) {
  const reaction = getReaction(entry.id);
  const modifier = MODIFIERS.get(entry.id) ?? reaction;
  // Every button's undo (setting undoEveryButton) runs the feature's own undo first
  const generic = mayUndo(message, entry);
  // A reaction's undo belongs to the owner of the creature that reacted
  const canRefund = generic || (!gmOnlyUndo() && (reaction
    ? canUndo(entry)
    : !!actor && !!modifier?.refund && entry.refundable && !entry.refunded));

  const marker = document.createElement(canRefund ? "button" : "span");
  marker.classList.add("crowleys-qol-mod-used");
  marker.dataset.tooltip = generic
    ? withUndoText(modifier?.usedTooltip?.(entry) ?? escape(entry.name))
    : (canRefund ? modifier.refundTooltip?.(entry) : modifier?.usedTooltip?.(entry)) ?? escape(entry.name);

  if (wide) {
    const used = entry.text
      ? game.i18n.format(`${I18N}.RollMods.Panel.UsedText`, { text: entry.text })
      : game.i18n.localize(`${I18N}.RollMods.Panel.Used`);
    widen(marker, entry.img, entry.name, canRefund ? panelSubtitle(marker.dataset.tooltip, entry.name) || used : used);
  } else {
    const text = document.createElement("span");
    text.textContent = entry.text ?? "";
    marker.append(makeImage(entry.img), text);
  }

  if (canRefund) {
    marker.type = "button";
    marker.classList.add(REFUND);
    marker.setAttribute("aria-label", plain(marker.dataset.tooltip));
    Object.assign(marker.dataset, { action: generic ? "undo" : "refund", modifier: entry.id, messageId: message.id, entryIndex: String(index) });

    const icon = document.createElement("i");
    icon.classList.add("fa-solid", "fa-rotate-left");
    marker.append(icon);
  }
  return marker;
}

/** A used tooltip and the undo line, as two sentences. */
function withUndoText(text) {
  const base = String(text).trim();
  return `${/[.!?]$/.test(base) ? base : `${base}.`} ${game.i18n.localize(`${I18N}.Undo.Click`)}`;
}

/** Redraw every card on screen, after the layout setting changes. */
export function redrawCards() {
  const ids = new Set([...document.querySelectorAll(".chat-message[data-message-id]")].map(li => li.dataset.messageId));
  for (const id of ids) {
    const message = game.messages.get(id);
    if (message) ui.chat?.updateMessage?.(message);
  }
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
  const entry = ["refund", "undo"].includes(dataset.action) ? getUsedEntries(message)[entryIndex] : null;

  if (dataset.action === "undo") {
    if (entry?.id !== dataset.modifier || !liveUndo(entry)) return null;
    return { name: entry.name, run: () => undoEntry(message, entryIndex, ownUndo(message, entryIndex, entry)) };
  }
  if (dataset.action === "refund") {
    if (gmOnlyUndo()) return null;
    // Someone may have refunded it already on another client
    if (entry?.id !== dataset.modifier || !entry.refundable || entry.refunded) return null;
    // A reaction's undo is carried out by the GM's browser
    if (getReaction(entry.id)) return { name: entry.name, run: () => undoReaction(message, entryIndex, entry) };
  } else if (!DRAWN.has(drawnKey(dataset))) {
    return null;
  } else if (dataset.reaction) {
    const reactor = fromUuidSync(dataset.actorUuid, { strict: false });
    return getReaction(dataset.reaction) ? { name: dataset.reaction, message, record: { actor: reactor }, run: () => useReaction(button, event) } : null;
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
  return { name: source.name ?? modifier.id, message, record: { modifier, source }, run: () => modifier.use({ message, rollIndex, actor, source, event }) };
}

/** The feature's own undo for an entry, as a function, or null when it has none this user can run. */
function ownUndo(message, entryIndex, entry) {
  if (!entry.refundable || entry.refunded) return null;
  const reaction = getReaction(entry.id);
  if (reaction) return reaction.undo ? () => undoReaction(message, entryIndex, entry) : null;
  const modifier = MODIFIERS.get(entry.id);
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  if (!modifier?.refund || !actor || !message.canUserModify(game.user, "update")) return null;
  return () => modifier.refund({ message, entryIndex, entry, actor });
}

/** Ids of the cards with a click still running on this browser. */
const CLICKING = new Set();

/** Handle a click on any modifier button or refund button. */
async function onButtonClick(button, event) {
  if (button.disabled) return;
  const action = clickAction(button, event);
  if (!action) {
    button.remove();
    return;
  }

  // A second click on the same card waits out the first: both would record their undo against one card
  const cardId = action.message?.id;
  if (cardId && CLICKING.has(cardId)) return;
  if (cardId) CLICKING.add(cardId);
  button.disabled = true;
  // A picker this click opens goes under the button
  setPickerAnchor(button);
  // What the click changes is recorded for its undo
  const click = action.record && undoOn() ? startClick(action.message, action.record.actor) : null;
  try {
    await action.run();
  } catch (err) {
    console.error(`${MODULE_ID} | ${button.dataset.modifier} failed`, err);
    ui.notifications.error(game.i18n.format(`${I18N}.RollMods.Error`, { name: action.name ?? "" }));
  } finally {
    if (click) await finishClick(click, action.record).catch(err => console.error(`${MODULE_ID} | undo record failed`, err));
    // A use that stopped early with a warning leaves the button on screen, so make it clickable again
    button.disabled = false;
    clearPickerAnchor(button);
    if (cardId) CLICKING.delete(cardId);
  }
}
