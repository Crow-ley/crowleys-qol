import { MODULE_ID, I18N } from "./constants.js";
import { setting, guard, iconFor } from "./util.js";

// The token HUD: a searchable status panel, and AC with passive Perception for owners.

/** Modules that rebuild the status palette themselves, with the setting that turns that part on. */
export const PALETTE_MODULES = [
  { id: "monks-little-details", setting: "alter-hud" },
  { id: "niks-dnd5e-tweaks", setting: "enableConditionHud", personal: "clientConditionHud" }
];

// Clear all leaves these: ending concentration ends its spell, and Bloodied follows hit points
const KEEP = new Set(["concentrating", "bloodied"]);

// The search survives the redraw every toggle causes, for the same token
const memory = { token: null, text: "", focused: false, scroll: 0 };

function otherSetting(namespace, key) {
  try {
    return setting(key, namespace);
  } catch {
    return undefined;
  }
}

/** The active module that already changes the palette, if any. */
export function paletteTakenBy() {
  for (const { id, setting: key, personal } of PALETTE_MODULES) {
    const module = game.modules.get(id);
    if (!module?.active) continue;
    const mine = personal ? otherSetting(id, personal) : undefined;
    if (mine === "on" || (mine !== "off" && otherSetting(id, key))) return module;
  }
  return null;
}

export function panelOn() {
  return !!(setting("statusPanelEnabled") && setting("statusPanelShown")) && !paletteTakenBy();
}

function statsOn() {
  return !!(setting("hudStatsEnabled") && setting("hudStatsShown"));
}

function hudText(key) {
  return game.i18n.localize(`${I18N}.TokenHud.${key}`);
}

function element(tag, className, content = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = content;
  return node;
}

/** Wraps one of core's icons in a row. The row takes over the icon's action, so dnd5e's own toggle runs. */
function statusRow(img) {
  const name = img.dataset.tooltipText || img.dataset.statusId;
  const row = element("div", "crowleys-qol-status");
  for (const cls of ["active", "overlay"]) if (img.classList.contains(cls)) row.classList.add(cls);
  row.dataset.action = "effect";
  row.dataset.statusId = img.dataset.statusId;
  row.dataset.search = name.toLocaleLowerCase(game.i18n.lang);
  img.removeAttribute("data-action");
  img.removeAttribute("data-tooltip-text");
  row.append(img, element("span", "crowleys-qol-status-name", name));
  return row;
}

function filter(list, query) {
  const wanted = query.trim().toLocaleLowerCase(game.i18n.lang);
  for (const row of list.children) row.hidden = !!wanted && !row.dataset.search.includes(wanted);
}

/** The effects Clear all deletes: enabled ones on the actor itself with a status the panel lists. */
export function clearable(actor, statusIds) {
  return actor.effects.filter(effect => {
    if (effect.disabled) return false;
    const statuses = [...(effect.statuses ?? [])];
    return statuses.some(id => statusIds.has(id)) && !statuses.some(id => KEEP.has(id));
  });
}

export async function clearAll(actor, statusIds) {
  const ids = clearable(actor, statusIds).map(effect => effect.id);
  if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
}

/** One concentration ends at once; with several, dnd5e's own dialog asks which. */
async function endConcentration(actor) {
  const effects = actor.concentration?.effects;
  if (!effects?.size) return;
  if (effects.size === 1) return actor.endConcentration(effects.first());
  const ask = CONFIG.ActiveEffect.documentClass.endConcentrationDialog;
  return ask ? ask.call(CONFIG.ActiveEffect.documentClass, actor, effects) : actor.endConcentration();
}

/** With `iconOnly` the label is the tooltip, so the header stays on one line. */
function button(className, icon, label, onClick, iconOnly = false) {
  const node = element("button", `crowleys-qol-status-button ${className}`);
  node.type = "button";
  node.append(icon);
  if (iconOnly) {
    node.dataset.tooltipText = label;
    node.setAttribute("aria-label", label);
  } else node.append(element("span", "", label));
  node.addEventListener("click", event => {
    event.preventDefault();
    guard(label, onClick)();
  });
  return node;
}

export function drawPanel(hud, root) {
  const palette = root.querySelector('.palette[data-palette="effects"]');
  const actor = hud.actor;
  if (!palette || palette.classList.contains("crowleys-qol-status-panel")) return;
  if (memory.token !== hud.document?.id) Object.assign(memory, { token: hud.document?.id, text: "", focused: false, scroll: 0 });

  const list = element("div", "crowleys-qol-status-list");
  const others = [];
  for (const child of [...palette.children]) {
    if (child.matches("img.effect-control[data-status-id]")) list.append(statusRow(child));
    else others.push(child);
  }
  const statusIds = new Set([...list.children].map(row => row.dataset.statusId));

  const head = element("div", "crowleys-qol-status-head");
  const buttons = element("div", "crowleys-qol-status-buttons");
  if (actor?.concentration?.effects?.size) {
    const source = list.querySelector('[data-status-id="concentrating"] img')?.getAttribute("src") ?? CONFIG.statusEffects?.concentrating?.img;
    const icon = source ? Object.assign(document.createElement("img"), { src: source, alt: "" }) : element("i", "fa-solid fa-brain");
    buttons.append(button("crowleys-qol-status-concentration", icon, hudText("EndConcentration"), () => endConcentration(actor), true));
  }
  const clear = button("crowleys-qol-status-clear", element("i", "fa-solid fa-circle-xmark"), hudText("ClearAll"), () => clearAll(actor, statusIds));
  clear.disabled = !actor || !clearable(actor, statusIds).length;
  clear.dataset.tooltipText = hudText("ClearAllHint");
  buttons.append(clear);
  head.append(element("span", "crowleys-qol-status-title", hudText("StatusEffects")), buttons);

  const searchBox = element("label", "crowleys-qol-status-search");
  const input = document.createElement("input");
  input.type = "search";
  input.placeholder = hudText("Search");
  input.setAttribute("aria-label", hudText("Search"));
  input.value = memory.text;
  // No name, and no change or Enter reaches the HUD's form, which would submit it
  input.addEventListener("change", event => event.stopPropagation());
  input.addEventListener("keydown", event => { if (event.key === "Enter") event.preventDefault(); });
  input.addEventListener("input", () => {
    memory.text = input.value;
    filter(list, input.value);
  });
  input.addEventListener("focus", () => { memory.focused = true; });
  input.addEventListener("blur", () => { memory.focused = false; });
  searchBox.append(element("i", "fa-solid fa-magnifying-glass"), input);

  const top = element("div", "crowleys-qol-status-top");
  top.append(head, searchBox);
  palette.classList.add("crowleys-qol-status-panel");
  palette.replaceChildren(top, list);
  if (others.length) {
    const extra = element("div", "crowleys-qol-status-extra");
    extra.append(...others);
    palette.append(extra);
  }
  filter(list, memory.text);
  list.addEventListener("scroll", () => { memory.scroll = list.scrollTop; }, { passive: true });
  list.scrollTop = memory.scroll;
  // Core shows the palette after the render hooks, and a hidden input can't take focus
  if (memory.focused) requestAnimationFrame(() => input.focus({ preventScroll: true }));
}

/** AC and passive Perception at the top, or the bottom when hit points are the top bar. Owners only. */
export function drawStats(hud, root) {
  const actor = hud.actor;
  const middle = root.querySelector(".col.middle");
  if (!actor?.isOwner || !middle || middle.querySelector(".crowleys-qol-hud-stats")) return;
  const values = [
    ["ac", "fa-shield-halved", actor.system?.attributes?.ac?.value, "ArmorClass"],
    ["pp", "fa-eye", actor.system?.skills?.prc?.passive, "PassivePerception"]
  ].filter(([, , value]) => Number.isFinite(value));
  if (!values.length) return;

  const hpOnTop = hud.document?.getBarAttribute?.("bar2")?.attribute === "attributes.hp";
  const beside = hpOnTop ? "bar1" : "bar2";
  const box = element("div", `crowleys-qol-hud-stats ${hpOnTop ? "bottom" : "top"}`);
  if (middle.querySelector(`.attribute.${beside} input`)) box.classList.add("past-bar");
  for (const [key, icon, value, label] of values) {
    const badge = element("div", `crowleys-qol-hud-stat ${key}`);
    badge.dataset.tooltipText = hudText(label);
    badge.setAttribute("aria-label", hudText(label));
    badge.append(element("i", `fa-solid ${icon}`), element("span", "", String(value)));
    box.append(badge);
  }
  middle.append(box);
}

function onRender(hud, html) {
  const root = html instanceof HTMLElement ? html : hud.element;
  if (!root) return;
  if (statsOn()) drawStats(hud, root);
  if (panelOn()) drawPanel(hud, root);
}

/** Tells the GM once why the panel stepped aside. */
function noteConflict() {
  if (!game.user.isGM || !setting("statusPanelEnabled")) return;
  const other = paletteTakenBy();
  if (!other) return;
  const message = game.i18n.format(`${I18N}.TokenHud.SteppedAside`, { module: other.title ?? other.id });
  console.log(`${MODULE_ID} | ${message}`);
  ui.notifications.info(message);
}

/** dnd5e's effects tray copies a condition with no duration as it is, so core leaves it off the token. */
export function showConditionIcon(effect) {
  if (!setting("conditionIconsEnabled") || effect.parent?.documentName !== "Actor") return;
  const showIcon = iconFor(effect);
  if (showIcon !== effect.showIcon) effect.updateSource({ showIcon });
}

export function initTokenHud() {
  Hooks.on("preCreateActiveEffect", guard("condition icon", showConditionIcon));
  Hooks.on("renderTokenHUD", guard("Token HUD", onRender));
  Hooks.once("ready", noteConflict);
  Hooks.on("closeTokenHUD", () => { memory.token = null; });
}
