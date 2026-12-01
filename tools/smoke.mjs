// Smoke test: loads the whole module with stubbed Foundry globals, then tries the engine, the
// settings cache and the GM handlers' checks. Run `npm test` in this folder. Not part of the module.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const repo = process.argv[2] ?? fileURLToPath(new URL("..", import.meta.url));
const MODULE_ID = "crowleys-qol";
const lang = JSON.parse(readFileSync(join(repo, "lang/en.json"), "utf8"));
const manifest = JSON.parse(readFileSync(join(repo, "module.json"), "utf8"));
const load = file => import(pathToFileURL(join(repo, file)).href);
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail });
const tick = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));

/* ---------- DOM ---------- */
const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true });
globalThis.requestAnimationFrame = fn => dom.window.requestAnimationFrame(fn);
globalThis.getComputedStyle = element => dom.window.getComputedStyle(element);
for (const key of ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "MouseEvent"]) globalThis[key] = dom.window[key];

/* ---------- Foundry primitives ---------- */
String.prototype.capitalize = function() { return this.charAt(0).toUpperCase() + this.slice(1); };
Set.prototype.first = function() { return this.values().next().value; };
Set.prototype.find = function(fn) { for (const v of this) if (fn(v)) return v; };
Set.prototype.some = function(fn) { for (const v of this) if (fn(v)) return true; return false; };
Set.prototype.filter = function(fn) { return new Set([...this].filter(fn)); };
Math.clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const getProperty = (obj, path) => path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
const setProperty = (obj, path, value) => {
  const keys = path.split(".");
  const last = keys.pop();
  let o = obj;
  for (const k of keys) o = o[k] ??= {};
  o[last] = value;
  return true;
};
// The module logs caught errors with console.error, so every one counts as a failure here
const errors = [];
const realError = console.error;
console.error = (...args) => { errors.push(args.map(String).join(" ")); };

class Term { constructor(data = {}) { Object.assign(this, { options: {} }, data); } }
globalThis.foundry = {
  utils: {
    escapeHTML: s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    deepClone: v => (v && typeof v === "object" ? JSON.parse(JSON.stringify(v)) : v),
    debounce: (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; },
    mergeObject: (a, b) => { for (const [k, v] of Object.entries(b)) { if (v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object") foundry.utils.mergeObject(a[k], v); else a[k] = v; } return a; },
    getProperty, setProperty,
    hasProperty: (obj, path) => getProperty(obj, path) !== undefined
  },
  data: { fields: (() => {
    class DataField { constructor(o = {}) { Object.assign(this, o); } }
    return { DataField, SetField: class extends DataField { constructor(e) { super(); this.element = e; } }, StringField: class extends DataField {}, BooleanField: class extends DataField {} };
  })() },
  dice: { terms: { OperatorTerm: class extends Term {}, Die: class extends Term {}, NumericTerm: class extends Term { get total() { return this.number; } } } },
  applications: { api: { DialogV2: { wait: async () => null }, CategoryBrowser: class {} } }
};
// Foundry v14: a field set to ForcedDeletion is deleted
foundry.data.operators = { ForcedDeletion: class ForcedDeletion {} };

// Every die rolls a 4
class Roll {
  constructor(formula = "", data = {}, options = {}) {
    this.formula = formula; this.options = options; this._evaluated = false;
    const faces = Number(String(formula).split("d")[1]) || 0;
    this.terms = [new Term({ faces, total: 4, results: [{ result: 4, active: true }], modifiers: [] })];
    this._total = 4;
  }
  get total() { return this._total; }
  get dice() { return this.terms.filter(t => t.faces); }
  _evaluateTotal() {
    return this.terms.reduce((sum, term) => sum + (term.results
      ? term.results.filter(r => r.active).reduce((t, r) => t + (r.count ?? r.result), 0)
      : Number(term.number ?? term.total ?? 0)), 0);
  }
  async evaluate() { this._evaluated = true; return this; }
  toJSON() { return { class: this.constructor.name, formula: this.formula, total: this._total, options: this.options, evaluated: true }; }
  static fromTerms(terms, options = {}) { const r = new this("", {}, options); r.terms = terms; r.formula = "joined"; return r; }
  static fromData(data) { const r = new this(data.formula, {}, data.options); r._total = data.total; return r; }
  static validate() { return true; }
}
class D20Roll extends Roll {}
D20Roll.ADV_MODE = { NORMAL: 0, ADVANTAGE: 1, DISADVANTAGE: -1 };
class DamageRoll extends Roll {}
globalThis.Roll = Roll;
globalThis.Actor = class {};
globalThis.CONST = { TOKEN_DISPOSITIONS: { FRIENDLY: 1, HOSTILE: -1, NEUTRAL: 0 }, ACTIVE_EFFECT_SHOW_ICON: { NONE: 0, CONDITIONAL: 1, ALWAYS: 2 }, GRID_TYPES: { SQUARE: 1 } };
globalThis.CONFIG = {
  Dice: { D20Roll, DamageRoll }, queries: {}, statusEffects: [], specialStatusEffects: { CONCENTRATING: "concentrating" },
  DND5E: { conditionTypes: {}, statusEffects: {}, conditionEffects: {}, abilities: {}, weaponMasteries: {}, damageTypes: {}, healingTypes: { healing: {}, temphp: {} }, actorSizes: { tiny: {}, sm: {}, med: {}, lg: {}, huge: {}, grg: {} }, movementUnits: { ft: {} }, creatureTypes: {} }
};

/* ---------- Hooks ---------- */
const hooks = {};
globalThis.Hooks = {
  on(name, fn) { (hooks[name] ??= []).push(fn); },
  once(name, fn) { (hooks[name] ??= []).push(fn); },
  callAll(name, ...args) { for (const fn of hooks[name] ?? []) fn(...args); },
  call(name, ...args) { for (const fn of hooks[name] ?? []) if (fn(...args) === false) return false; return true; }
};

/* ---------- game ---------- */
const registry = new Map();
const store = new Map();
let getCalls = 0;
const menus = new Map();
const settingsApi = {
  settings: registry,
  menus,
  register(ns, key, data) { registry.set(`${ns}.${key}`, { ...data, namespace: ns, key }); },
  registerMenu(ns, key, data) { menus.set(`${ns}.${key}`, data); },
  get(ns, key) {
    getCalls++;
    const id = `${ns}.${key}`;
    const config = registry.get(id);
    if (!config) throw new Error(`setting ${id} not registered`);
    const value = store.has(id) ? store.get(id) : config.default;
    return config.type instanceof foundry.data.fields.SetField ? new Set(value) : value;
  },
  async set(ns, key, value) {
    const id = `${ns}.${key}`;
    store.set(id, value instanceof Set ? [...value] : value);
    registry.get(id)?.onChange?.(value);
    Hooks.callAll("updateSetting", { key: id });
  }
};
registry.set("dnd5e.rulesVersion", { default: "modern" });
registry.set("dnd5e.attackRollVisibility", { default: "all" });
registry.set("dnd5e.challengeVisibility", { default: "all" });

const gm = { id: "gm", name: "GM", isGM: true, isSelf: true, targets: new Set() };
const player = { id: "p1", name: "Player", isGM: false, isSelf: false };
const docs = new Map();
globalThis.fromUuidSync = uuid => docs.get(uuid) ?? null;
globalThis.fromUuid = async uuid => docs.get(uuid) ?? null;
const messages = new Map();
messages.contents = [];
const created = [];
const notes = [];
globalThis.game = {
  settings: settingsApi,
  i18n: {
    localize: key => getProperty(lang, key) ?? key,
    format: (key, data = {}) => String(getProperty(lang, key) ?? key).replace(/\{(\w+)\}/g, (m, k) => (k in data ? data[k] : m)),
    has: key => getProperty(lang, key) !== undefined
  },
  modules: new Map([[MODULE_ID, { version: manifest.version, active: true }]]),
  system: { id: "dnd5e" },
  users: { activeGM: gm, some: fn => [gm, player].some(fn), filter: fn => [gm, player].filter(fn) },
  user: gm, userId: "gm",
  messages, scenes: Object.assign([], { get: () => undefined, some: () => false }), actors: Object.assign([], { contents: [] }), combats: [],
  time: { worldTime: 0 }
};
globalThis.ui = { notifications: { warn: m => notes.push(["warn", m]), info: m => notes.push(["info", m]), error: m => notes.push(["error", m]) }, chat: {} };
globalThis.canvas = { scene: null, tokens: { controlled: [] } };
globalThis.ChatMessage = {
  getSpeakerActor: speaker => docs.get(`Actor.${speaker?.actor}`) ?? null,
  getSpeaker: () => ({}),
  implementation: { create: async data => { created.push(data); return makeMessage({ id: `c${created.length}`, ...data, author: gm }); }, getSpeaker: () => ({}) }
};
globalThis.ActiveEffect = { implementation: { create: async data => { created.push({ effect: data }); return { id: "new" }; } } };

function flagged(target) {
  target.getFlag = function(scope, key) { return getProperty(this.flags ?? {}, `${scope}.${key}`); };
  target.setFlag = async function(scope, key, value) { setProperty(this.flags ??= {}, `${scope}.${key}`, value); };
  return target;
}
function makeMessage({ id, type = "base", rolls = [], speaker = {}, author = gm, flags = {}, system = {}, content = "", whisper = [] }) {
  const m = flagged({
    id, type, rolls, speaker, author, flags, system, content, isContentVisible: true, whisper, blind: false, updates: [], timestamp: Date.now(),
    canUserModify: () => true,
    async update(data) { this.updates.push(data); for (const [k, v] of Object.entries(data)) if (k !== "rolls") setProperty(this, k, v); return this; },
    getOriginatingMessage() { return this; }, getAssociatedItem() { return null; }, getAssociatedActivity() { return null; }, getAssociatedRolls() { return []; },
    toObject() { return { speaker: this.speaker, whisper: [], blind: false, system: this.system }; }
  });
  messages.set(id, m);
  return m;
}
function makeActor(id, name) {
  const actor = flagged({
    uuid: `Actor.${id}`, id, name, documentName: "Actor", type: "character", isOwner: true, flags: {}, effects: [], items: [],
    identifiedItems: new Map(), statuses: new Set(), classes: {},
    system: { attributes: { inspiration: false }, abilities: {}, scale: {}, traits: {}, spells: {} },
    testUserPermission: () => true, getRollData() { return {}; }
  });
  Object.defineProperty(actor, "appliedEffects", { get() { return this.effects.filter(e => !e.deleted); } });
  docs.set(actor.uuid, actor);
  return actor;
}
// A chat card the way dnd5e 6 draws a roll
function card(id) {
  const li = document.createElement("li");
  li.className = "chat-message";
  li.dataset.messageId = id;
  li.innerHTML = `<div class="message-content"><section class="icon-row"><button class="dice-roll">17</button></section></div>`;
  document.body.append(li);
  return li;
}
const click = el => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

/* ---------- 1. load and init ---------- */
await load("scripts/main.js");
check("module files link and load", true);
const { instantArea } = await load("scripts/roll-mods/instant-areas.js");
Hooks.callAll("init");
check("init ran without errors", errors.length === 0, errors.join(" | "));
check("module.json has a version", /^\d+\.\d+\.\d+$/.test(manifest.version), manifest.version);

const missing = [];
for (const [id, data] of registry) {
  if (!id.startsWith(MODULE_ID) || !data.name) continue;
  for (const key of [data.name, data.hint]) if (!key || getProperty(lang, key) === undefined) missing.push(`${id}: ${key}`);
}
const shown = [...registry].filter(([id, data]) => id.startsWith(MODULE_ID) && data.name);
check(`settings registered with language keys (${shown.length} named)`, missing.length === 0, missing.join(", "));
check("recklessAsk is a client setting", registry.get(`${MODULE_ID}.recklessAsk`)?.scope === "client");
const inlineSetting = registry.get(`${MODULE_ID}.inlinePickers`);
check("choices on the card are a world setting, on by default", inlineSetting?.scope === "world" && inlineSetting.default === true && !inlineSetting.config);
// The tests below answer pickers through the DialogV2 stub; section 5b turns this back on
await game.settings.set(MODULE_ID, "inlinePickers", false);check("masteries default lists all eight", registry.get(`${MODULE_ID}.masteries`)?.default.length === 8);
const queries = Object.keys(CONFIG.queries).map(k => k.slice(MODULE_ID.length + 1)).sort();
check(`GM queries registered (${queries.length})`, queries.length >= 20 && queries.includes("masteryUndo") && queries.includes("reaction"), queries.join(","));

/* ---------- 1b. settings menu, export and import ---------- */
{
  const menuMod = await load("scripts/settings-menu.js");
  const { GROUPS } = await load("scripts/settings.js");
  const keys = menuMod.menuKeys();
  const named = [...registry].filter(([id, data]) => id.startsWith(MODULE_ID) && data.name && data.scope === "world").map(([id]) => id.slice(MODULE_ID.length + 1));
  const extra = named.filter(key => keys.filter(k => k === key).length !== 1);
  check("every world setting sits in exactly one menu group", extra.length === 0 && keys.length === named.length, extra.join(", "));
  const unlabelled = GROUPS.filter(group => !game.i18n.has(`CROWLEYS_QOL.SettingsMenu.Groups.${group.id}`));
  check("every menu group has a label", unlabelled.length === 0, unlabelled.map(g => g.id).join(", "));
  const listed = [...registry].filter(([id, data]) => id.startsWith(MODULE_ID) && data.config).map(([id]) => id);
  check("only the three client settings stay in Foundry's own list",
    listed.sort().join() === ["hudStatsShown", "recklessAsk", "statusPanelShown"].map(k => `${MODULE_ID}.${k}`).join(), listed.join());
  check("settings menu registered, GM only", menus.get(`${MODULE_ID}.settingsMenu`)?.restricted === true);

  const saved = new Map(store);
  const exported = menuMod.exportData();
  check("export holds every menu setting and every migration flag",
    exported.kind === "crowleys-qol-settings" && Object.keys(exported.settings).length === keys.length
      && Array.isArray(exported.settings.masteries) && Object.values(exported.flags).length >= 9);

  check("import refuses a file that isn't ours", menuMod.readImport(null) === null && menuMod.readImport([]) === null
    && menuMod.readImport({ settings: {} }) === null && menuMod.readImport({ kind: "crowleys-qol-settings", settings: [] }) === null);

  const file = JSON.parse(JSON.stringify(exported));
  Object.assign(file.settings, {
    bardicEnabled: false,
    sneakAttackEnabled: "yes",
    bardicEffectNames: "Inspired",
    masteries: ["graze", "explode"],
    dropPrompts: ["deathBurst", "deathBurst"],
    recklessAsk: false,
    distanceRulesAdded: false,
    notASetting: true,
    ["__proto__"]: { isGM: true }
  });
  file.settings = JSON.parse(JSON.stringify(file.settings).replace('"notASetting"', '"__proto__":{"polluted":true},"notASetting"'));
  file.flags.madeUpFlag = true;
  const result = menuMod.readImport(file);
  const applied = Object.fromEntries(result.apply);
  const skippedKeys = result.skipped.map(s => `${s.key}:${s.reason}`).sort();
  check("import takes valid values", applied.bardicEnabled === false && applied.bardicEffectNames === "Inspired"
    && applied.dropPrompts.join() === "deathBurst,strengthOfTheGrave,unholyResuscitation,relentlessEndurance,giftOfTheProtectors,darkOnesBlessing,knockOut,moveMark,bloodthirst", JSON.stringify(applied.dropPrompts));
  check("import skips and reports unknown keys and bad values",
    ["__proto__:Unknown", "distanceRulesAdded:Unknown", "madeUpFlag:Unknown", "masteries: explode:BadChoice", "notASetting:Unknown", "recklessAsk:Unknown", "sneakAttackEnabled:BadValue"]
      .every(k => skippedKeys.includes(k)) && !("sneakAttackEnabled" in applied) && !("recklessAsk" in applied) && !({}).polluted,
    skippedKeys.join(", "));
  // N31: one unknown choice only drops itself
  check("import keeps a list's known choices and names the one it dropped (N31)", applied.masteries?.includes("graze") && !applied.masteries.includes("explode"), JSON.stringify(applied.masteries));
  const unknownOnly = menuMod.readImport({ kind: "crowleys-qol-settings", settings: { masteries: ["explode"], conditionRules: [] }, flags: {} });
  check("a list of only unknown choices is skipped whole, an empty list is taken (N31)",
    !unknownOnly.apply.some(([key]) => key === "masteries") && unknownOnly.apply.some(([key, value]) => key === "conditionRules" && Array.isArray(value)),
    JSON.stringify(unknownOnly));

  const old = { kind: "crowleys-qol-settings", settings: { conditionRules: ["blinded"] }, flags: { sapVexAdded: true } };
  const oldRules = Object.fromEntries(menuMod.readImport(old).apply).conditionRules;
  check("a file from before newer rule batches gets them ticked", oldRules.includes("blinded") && oldRules.length > 5, oldRules.join());

  game.user = player;
  const before = store.get(`${MODULE_ID}.bardicEnabled`);
  const playerCount = await menuMod.applyImport(result);
  game.user = gm;
  check("a player can't import world settings", playerCount === 0 && store.get(`${MODULE_ID}.bardicEnabled`) === before);

  const { setting } = await load("scripts/util.js");
  setting("bardicEnabled");
  const count = await menuMod.applyImport(result);
  check("a GM import saves the values and empties the settings cache", count === result.apply.length && setting("bardicEnabled") === false
    && setting("bardicEffectNames") === "Inspired");
  store.clear();
  for (const [k, v] of saved) store.set(k, v);
  await game.settings.set(MODULE_ID, "bardicEnabled", saved.has(`${MODULE_ID}.bardicEnabled`) ? saved.get(`${MODULE_ID}.bardicEnabled`) : true);
  store.clear();
  for (const [k, v] of saved) store.set(k, v);
}

/* ---------- 2. the engine draws and uses a button ---------- */
const bard = makeActor("a1", "Mira");
const effect = flagged({ uuid: "Actor.a1.ActiveEffect.e1", name: "Bardic Inspiration", img: "bi.webp", flags: { [MODULE_ID]: { die: "1d8" } }, description: "", parent: bard, deleted: false, async delete() { this.deleted = true; } });
bard.effects.push(effect);
docs.set(effect.uuid, effect);
const d20 = new D20Roll("1d20", {}, { target: 20 });
d20._total = 17;
const msg = makeMessage({ id: "m1", type: "check", rolls: [d20], speaker: { actor: "a1" }, system: { type: "skill" } });

const el1 = card("m1");
Hooks.callAll("dnd5e.renderChatMessage", msg, el1);
const button = el1.querySelector('.crowleys-qol-mod-button[data-modifier="bardicInspiration"]');
check("Bardic Inspiration button drawn under the roll", !!button, el1.innerHTML);
check("row sits after the icon-row section, outside the roll button", el1.querySelector(".icon-row + .crowleys-qol-mods") && !el1.querySelector(".dice-roll .crowleys-qol-mods"));
Hooks.callAll("dnd5e.renderChatMessage", msg, el1);
check("drawing twice leaves one row", el1.querySelectorAll(".crowleys-qol-mods").length === 1);
check("no findSource errors while drawing", errors.length === 0, errors.join(" | "));

const callsAfterFirst = getCalls;
Hooks.callAll("dnd5e.renderChatMessage", msg, card("m1"));
check(`settings cache: a second card reads no setting again (reads so far: ${callsAfterFirst})`, getCalls === callsAfterFirst, `grew to ${getCalls}`);

// A forged button naming a document this browser never offered
const victim = flagged({ uuid: "Actor.a1.Item.sword", name: "Sword", parent: bard, deleted: false, async delete() { this.deleted = true; } });
docs.set(victim.uuid, victim);
const forged = document.createElement("button");
forged.className = "crowleys-qol-mod-button";
Object.assign(forged.dataset, { modifier: "bardicInspiration", messageId: "m1", rollIndex: "0", sourceUuid: victim.uuid });
card("m1").querySelector(".message-content").append(forged);
click(forged);
await tick();
check("forged button is removed and does nothing", !forged.isConnected && !victim.deleted && msg.updates.length === 0);

click(button);
await tick();
const update = msg.updates[0] ?? {};
const used = update[`flags.${MODULE_ID}.used`] ?? [];
check("real button: roll saved with the bonus and a used entry", Array.isArray(update.rolls) && update.rolls[0].total === 21 && used[0]?.id === "bardicInspiration" && used[0].text === "+4" && used[0].formula === "1d8", JSON.stringify(update));
check("real button: the effect was spent after the save", effect.deleted === true);
check("no errors from the click", errors.length === 0, errors.join(" | "));

/* ---------- 3. a setting change empties the cache ---------- */
effect.deleted = false;
const msg2 = makeMessage({ id: "m2", type: "check", rolls: [d20], speaker: { actor: "a1" }, system: { type: "skill" } });
await game.settings.set(MODULE_ID, "bardicEnabled", false);
const el2 = card("m2");
Hooks.callAll("dnd5e.renderChatMessage", msg2, el2);
check("turning a setting off hides its button on the next draw", !el2.querySelector('[data-modifier="bardicInspiration"]'));
const { rulesVersion } = await load("scripts/roll-mods/rolls.js");
store.set("dnd5e.rulesVersion", "legacy");
Hooks.callAll("updateSetting", { key: "dnd5e.rulesVersion" });
check("a dnd5e setting change is seen through the hook", rulesVersion() === "legacy");
store.delete("dnd5e.rulesVersion");
Hooks.callAll("updateSetting", { key: "dnd5e.rulesVersion" });

/* ---------- 3b. the large button panel ---------- */
{
  const engine = await load("scripts/roll-mods/engine.js");
  const panelSetting = registry.get(`${MODULE_ID}.rollButtonPanel`);
  check("the panel layout is a world setting, off by default", panelSetting?.scope === "world" && panelSetting.default === false && !panelSetting.config);
  await game.settings.set(MODULE_ID, "bardicEnabled", true);
  await game.settings.set(MODULE_ID, "rollButtonPanel", true);
  effect.deleted = false;

  // A plain dnd5e check card, with an Advantage tag on the roll
  const tagged = new D20Roll("1d20", {}, { target: 20, [MODULE_ID]: { reasons: [{ key: "poisoned", mode: -1, who: "self", status: "poisoned" }], base: {} } });
  tagged._total = 17;
  const pMsg = makeMessage({ id: "pm1", type: "check", rolls: [tagged], speaker: { actor: "a1" }, system: { type: "skill" } });
  const pCard = card("pm1");
  Hooks.callAll("dnd5e.renderChatMessage", pMsg, pCard);
  const content = pCard.querySelector(".message-content");
  const panel = content.lastElementChild;
  const wide = panel?.querySelector('.crowleys-qol-panel-section[data-roll-type="d20"] .crowleys-qol-mod-button.crowleys-qol-wide[data-modifier="bardicInspiration"]');
  check("panel: the button is a wide row in a panel at the bottom of the card", panel?.classList.contains("crowleys-qol-panel") && !!wide, pCard.innerHTML);
  check("panel: the wide button shows the name and the hover text without its lead-in",
    wide?.querySelector(".crowleys-qol-wide-title")?.textContent === "Bardic Inspiration"
      && wide.querySelector(".crowleys-qol-wide-text")?.textContent === "Roll the die and add it to this total"
      && wide.dataset.tooltip.startsWith("Use Bardic Inspiration"), wide?.outerHTML);
  check("panel: the divider names the roll", panel?.querySelector(".crowleys-qol-panel-divider")?.textContent === "Ability check");
  const inline = pCard.querySelector(".icon-row + .crowleys-qol-mods");
  check("panel: tags stay next to the roll, buttons don't", !!inline?.querySelector(".crowleys-qol-chip") && !inline.querySelector(".crowleys-qol-mod-button"), pCard.innerHTML);
  Hooks.callAll("dnd5e.renderChatMessage", pMsg, pCard);
  check("panel: drawing twice leaves one section and one tag row",
    pCard.querySelectorAll(".crowleys-qol-panel-section").length === 1 && pCard.querySelectorAll(".crowleys-qol-mods").length === 1);

  click(wide.querySelector(".crowleys-qol-wide-title"));
  await tick();
  const pUsed = pMsg.updates[0]?.[`flags.${MODULE_ID}.used`] ?? [];
  check("panel: a click on the wide button uses it", pUsed[0]?.id === "bardicInspiration" && effect.deleted === true, JSON.stringify(pMsg.updates));

  const undoCard = card("pm1");
  Hooks.callAll("dnd5e.renderChatMessage", pMsg, undoCard);
  const undoRow = undoCard.querySelector('.crowleys-qol-panel .crowleys-qol-mod-refund.crowleys-qol-wide[data-action="undo"]');
  check("panel: with every button's undo on, the used marker is a wide undo button", undoRow?.textContent.includes("Click to undo"), undoCard.innerHTML);
  undoCard.remove();
  await game.settings.set(MODULE_ID, "undoEveryButton", false);
  const usedCard = card("pm1");
  Hooks.callAll("dnd5e.renderChatMessage", pMsg, usedCard);
  const usedRow = usedCard.querySelector(".crowleys-qol-panel .crowleys-qol-mod-used.crowleys-qol-wide");
  check("panel: the used marker is a wide row in the panel", usedRow?.querySelector(".crowleys-qol-wide-text")?.textContent === "Used: +4"
    && !usedCard.querySelector('.crowleys-qol-panel [data-modifier="bardicInspiration"].crowleys-qol-mod-button'), usedCard.innerHTML);
  await game.settings.set(MODULE_ID, "undoEveryButton", true);

  // A refundable entry: the undo is a wide button, and a click runs the modifier's refund
  const refunds = [];
  engine.registerRollModifier({
    id: "panelTest", rollType: "d20",
    findSource: () => ({ uuid: bard.uuid, name: "Panel Test", img: "pt.webp", label: "Use Panel Test: do a thing", uses: 2 }),
    use: async () => {},
    refund: async ({ entryIndex }) => { refunds.push(entryIndex); },
    refundTooltip: () => "Undo Panel Test: put it back"
  });
  const rMsg = makeMessage({ id: "pm2", type: "save", rolls: [d20], speaker: { actor: "a1" },
    flags: { [MODULE_ID]: { used: [{ id: "panelTest", name: "Panel Test", img: "pt.webp", text: "+1", refundable: true }] } } });
  const rCard = card("pm2");
  Hooks.callAll("dnd5e.renderChatMessage", rMsg, rCard);
  const undo = rCard.querySelector('.crowleys-qol-panel .crowleys-qol-mod-refund.crowleys-qol-wide[data-modifier="panelTest"]');
  const offer = rCard.querySelector('.crowleys-qol-panel .crowleys-qol-mod-button.crowleys-qol-wide[data-modifier="panelTest"]');
  check("panel: an undo is a wide button with the trimmed undo text", undo?.querySelector(".crowleys-qol-wide-text")?.textContent === "Put it back", rCard.innerHTML);
  check("panel: uses left show on the wide button", offer?.querySelector(".crowleys-qol-badge")?.textContent === "2");
  check("panel: a save is named as one", rCard.querySelector(".crowleys-qol-panel-divider")?.textContent === "Saving throw");
  click(undo);
  await tick();
  check("panel: a click on the undo runs the refund", refunds.join() === "0");

  // An attack shown as a summary row on its activity's card: the section goes in the outer card's panel
  const child = makeMessage({ id: "pm3", type: "attack", rolls: [d20], speaker: { actor: "a1" } });
  const usage = makeMessage({ id: "pm4", type: "usage", speaker: { actor: "a1" } });
  const uCard = document.createElement("li");
  uCard.className = "chat-message";
  uCard.dataset.messageId = "pm4";
  uCard.innerHTML = `<div class="message-content"><div class="card-summary" data-message-id="pm3"><section class="icon-row"><button class="dice-roll">17</button></section></div><div class="tray"></div></div>`;
  document.body.append(uCard);
  Hooks.callAll("dnd5e.renderChatMessage", usage, uCard);
  const uPanel = uCard.querySelector(".message-content > .crowleys-qol-panel");
  check("panel: a summary row's buttons go in the outer card's panel, at its end",
    !!uPanel?.querySelector('.crowleys-qol-panel-section[data-roll-message-id="pm3"] [data-modifier="panelTest"]')
      && uCard.querySelector(".message-content").lastElementChild === uPanel && !uCard.querySelector(".card-summary .crowleys-qol-panel"), uCard.innerHTML);
  check("panel: an attack is named as one", uPanel?.querySelector(".crowleys-qol-panel-divider")?.textContent === "Attack roll");

  // RSR swaps dnd5e's roll for its own section after render: still one section, and the panel moves back to the end
  const rsrMsg = makeMessage({ id: "pm5", type: "check", rolls: [d20], speaker: { actor: "a1" }, system: { type: "skill" } });
  const rsrCard = card("pm5");
  Hooks.callAll("dnd5e.renderChatMessage", rsrMsg, rsrCard);
  const rsrContent = rsrCard.querySelector(".message-content");
  rsrContent.querySelector(".icon-row").remove();
  const rsrSection = document.createElement("div");
  rsrSection.dataset.rsrMessageId = "pm5";
  rsrSection.innerHTML = `<div class="rsr-multiroll"></div>`;
  rsrContent.append(rsrSection);
  engine.decorateRsrRoll(rsrSection.querySelector(".rsr-multiroll"));
  engine.decorateRsrRoll(rsrSection.querySelector(".rsr-multiroll"));
  check("panel on an RSR card: one section for the roll, panel last",
    rsrCard.querySelectorAll(".crowleys-qol-panel").length === 1 && rsrCard.querySelectorAll('.crowleys-qol-panel-section[data-roll-message-id="pm5"]').length === 1
      && rsrContent.lastElementChild.classList.contains("crowleys-qol-panel"), rsrCard.innerHTML);

  // The card's own buttons get a section too, named "This card" when no item is found
  const usageUses = [];
  engine.registerRollModifier({
    id: "panelUsage", rollType: "usage",
    findSource: () => ({ uuid: bard.uuid, name: "Next Ray", img: "ray.webp", label: "Use Next Ray: roll the next ray" }),
    use: async ({ rollIndex }) => { usageUses.push(rollIndex); }
  });
  const usageMsg = makeMessage({ id: "pm6", type: "usage", speaker: { actor: "a1" } });
  const usageCard = card("pm6");
  Hooks.callAll("dnd5e.renderChatMessage", usageMsg, usageCard);
  Hooks.callAll("dnd5e.renderChatMessage", usageMsg, usageCard);
  const usageSections = usageCard.querySelectorAll('.crowleys-qol-panel-section[data-roll-type="usage"]');
  check("panel: a usage card's buttons get one section, named This card",
    usageSections.length === 1 && usageSections[0].querySelector(".crowleys-qol-panel-divider")?.textContent === "This card"
      && !usageCard.querySelector(".crowleys-qol-card-row"), usageCard.innerHTML);
  click(usageSections[0].querySelector('.crowleys-qol-wide[data-modifier="panelUsage"]'));
  await tick();
  check("panel: a click on a usage button runs it", usageUses.join() === "-1");

  // A real click through the engine: a picker the use opens sits under the clicked button, and the click lets go of it after
  const { pickOption: clickPick, waitOnCard: clickWait } = await load("scripts/util.js");
  await game.settings.set(MODULE_ID, "inlinePickers", true);
  const answers = [];
  engine.registerRollModifier({
    id: "panelPick", rollType: "usage",
    findSource: () => ({ uuid: bard.uuid, name: "Pick", img: "pick.webp", label: "Pick: choose one" }),
    use: async () => {
      answers.push(await clickPick({ title: "P", icon: "fa-x", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }], confirm: "Go" }));
      answers.push(await clickWait({ window: { title: "W" }, content: "<p>w</p>", buttons: [{ action: "ok", label: "OK", default: true }] }));
    }
  });
  const pickCard = card("pm6");
  Hooks.callAll("dnd5e.renderChatMessage", usageMsg, pickCard);
  const pickButton = pickCard.querySelector('.crowleys-qol-wide[data-modifier="panelPick"]');
  click(pickButton);
  await tick();
  const firstList = pickCard.querySelector(".crowleys-qol-inline-pick");
  check("a real click: the picker opens on the card right under the clicked button", firstList?.previousElementSibling === pickButton, pickCard.innerHTML);
  firstList?.querySelectorAll(".crowleys-qol-inline-option")[1]?.click();
  await tick();
  const secondList = pickCard.querySelector(".crowleys-qol-inline-pick");
  check("a second picker in the same use opens there too", !!secondList?.querySelector("form") && secondList.previousElementSibling === pickButton);
  secondList?.querySelector('[data-choice="ok"]')?.click();
  await tick();
  check("both answers reach the use", answers.join() === "b,ok", answers.join());
  const clickWaitBefore = foundry.applications.api.DialogV2.wait;
  let dialogsAfter = 0;
  foundry.applications.api.DialogV2.wait = async () => { dialogsAfter++; return null; };
  await clickPick({ title: "P", icon: "fa-x", options: [{ value: "a", label: "A" }], confirm: "Go" });
  foundry.applications.api.DialogV2.wait = clickWaitBefore;
  check("after the click the button lets go, so a later picker opens the dialog", dialogsAfter === 1 && !pickCard.querySelector(".crowleys-qol-inline-pick"));
  engine.registerRollModifier({ id: "panelPick", rollType: "usage", enabled: () => false, findSource: () => null, use: async () => {} });
  await game.settings.set(MODULE_ID, "inlinePickers", false);

  // A reminder is a wide row with nothing to click
  engine.registerRollModifier({
    id: "panelHint", rollType: "d20",
    findSource: () => ({ uuid: bard.uuid, name: "Nick", img: "nick.webp", label: "Nick: no other Light weapon is equipped", passive: true }),
    use: async () => {}
  });
  const hintCard = card("pm2");
  Hooks.callAll("dnd5e.renderChatMessage", rMsg, hintCard);
  const hint = hintCard.querySelector(".crowleys-qol-panel .crowleys-qol-mod-reminder.crowleys-qol-wide");
  check("panel: a reminder is a wide row that isn't a button", hint?.tagName === "SPAN" && hint.querySelector(".crowleys-qol-wide-text")?.textContent === "No other Light weapon is equipped", hintCard.innerHTML);

  // A reaction for a viewer who doesn't own the roller: a wide button naming the reacting creature
  const { registerReaction } = await load("scripts/roll-mods/reactions.js");
  const prepared = [];
  registerReaction({
    id: "panelReaction", rollTypes: ["d20"], enabled: () => true,
    appliesTo: () => true,
    findSources: () => [{ actor: bard, source: { uuid: effect.uuid, name: "Panel Ward", img: "ward.webp", label: "Panel Ward (Mira): ward the roll" } }],
    prepare: async () => { prepared.push(1); return null; },
    apply: async () => false
  });
  const foe = makeActor("g9", "Ogre");
  foe.isOwner = false;
  const foeMsg = makeMessage({ id: "pm7", type: "attack", rolls: [d20], speaker: { actor: "g9" } });
  const foeCard = card("pm7");
  Hooks.callAll("dnd5e.renderChatMessage", foeMsg, foeCard);
  const ward = foeCard.querySelector('.crowleys-qol-panel .crowleys-qol-mod-button.crowleys-qol-wide[data-reaction="panelReaction"]');
  check("panel: a reaction on someone else's roll is a wide button titled with the creature",
    ward?.querySelector(".crowleys-qol-wide-title")?.textContent === "Panel Ward (Mira)" && ward.querySelector(".crowleys-qol-wide-text")?.textContent === "Ward the roll"
      && !foeCard.querySelector('[data-modifier="panelTest"]'), foeCard.innerHTML);
  click(ward);
  await tick();
  check("panel: a click on the reaction reaches it", prepared.length === 1);
  registerReaction({ id: "panelReaction", rollTypes: ["d20"], enabled: () => false, appliesTo: () => false, findSources: () => [], apply: async () => false });
  for (const id of ["panelUsage", "panelHint"]) engine.registerRollModifier({ id, rollType: id === "panelUsage" ? "usage" : "d20", enabled: () => false, findSource: () => null, use: async () => {} });

  // Turning it off draws the cards on screen again
  const redrawn = [];
  ui.chat.updateMessage = message => redrawn.push(message.id);
  await game.settings.set(MODULE_ID, "rollButtonPanel", false);
  delete ui.chat.updateMessage;
  check("changing the layout redraws the cards on screen", ["pm1", "pm2", "pm4", "pm5"].every(id => redrawn.includes(id)), redrawn.join());
  const backCard = card("pm2");
  Hooks.callAll("dnd5e.renderChatMessage", rMsg, backCard);
  check("with the panel off, the icon row is back", !backCard.querySelector(".crowleys-qol-panel") && !!backCard.querySelector('.icon-row + .crowleys-qol-mods [data-modifier="panelTest"]'));
  engine.registerRollModifier({ id: "panelTest", rollType: "d20", enabled: () => false, findSource: () => null, use: async () => {} });
  check("panel: no console errors", errors.length === 0, errors.join(" | "));
  // Back to how section 3 left things
  await game.settings.set(MODULE_ID, "bardicEnabled", false);
  effect.deleted = false;
}

/* ---------- 4. GM handlers refuse what a player could forge ---------- */
const ask = (action, data, user = player) => CONFIG.queries[`${MODULE_ID}.${action}`](data, { user });
const token = flagged({ uuid: "Scene.s.Token.t1", documentName: "Token", name: "Goblin", x: 500, y: 500, flags: {}, moves: [], actor: makeActor("g1", "Goblin"),
  async update(data) { this.moves.push(data); for (const [k, v] of Object.entries(data)) setProperty(this, k, v); } });
docs.set(token.uuid, token);

// A note posted by a player, pointed at from the player's own attack message
const forgedNote = makeMessage({ id: "n1", author: player, flags: { [MODULE_ID]: { text: "x", undo: { kind: "push", token: token.uuid, from: { x: 0, y: 0 }, attack: "atk", key: "push" } } } });
const attack = makeMessage({ id: "atk", type: "attack", author: player, speaker: { actor: "a1" }, flags: { [MODULE_ID]: { undoNote: { push: "n1" } } } });
await ask("masteryUndo", { messageId: "atk", key: "push" });
check("masteryUndo ignores a note a player wrote", token.moves.length === 0 && !forgedNote.flags[MODULE_ID].undone);

const realNote = makeMessage({ id: "n2", author: gm, flags: { [MODULE_ID]: { text: "x", undo: { kind: "push", token: token.uuid, from: { x: 100, y: 200 }, attack: "atk", key: "push" } } } });
attack.flags[MODULE_ID].undoNote.push = "n2";
token.flags[MODULE_ID] = { pushedFrom: { x: 100, y: 200 }, pushedTo: { x: 500, y: 500 } };
await ask("masteryUndo", { messageId: "atk", key: "push" });
check("masteryUndo carries out a GM's note", token.moves.length === 1 && token.x === 100 && token.y === 200 && realNote.flags[MODULE_ID].undone === true, JSON.stringify(token.moves));

// A forged used entry asking to move a token that was never pushed
token.moves.length = 0;
const dmg = makeMessage({ id: "d1", type: "damage", author: player, speaker: { actor: "a1" }, flags: { [MODULE_ID]: { used: [
  { id: "repellingBlast", pushed: { token: token.uuid, from: { x: 9, y: 9 }, spaces: 2 }, refundable: true }
] } } });
await ask("repellingUndo", { messageId: "d1", index: 0 });
check("repellingUndo won't move a token to a spot the GM never saved", token.moves.length === 0);
token.flags[MODULE_ID] = { pushedFrom: { x: 9, y: 9 } };
dmg.flags[MODULE_ID].used[0].refunded = false;
await ask("repellingUndo", { messageId: "d1", index: 0 });
check("repellingUndo moves it back when the spot matches the token's own flag", token.moves.length === 1 && token.x === 9 && token.flags[MODULE_ID].pushedFrom === null, JSON.stringify(token.moves));

const before = created.length;
const refused = await ask("cunningStrikeSave", { actorUuid: bard.uuid, activityUuid: "x", strike: "trip", targets: [token.uuid] });
check("cunningStrikeSave refuses while its setting is off", refused === false && created.length === before);
check("stunningStrikeSave refuses while its setting is off", (await ask("stunningStrikeSave", { messageId: "d1", target: token.uuid })) === false);
check("heatMetalSave refuses while its setting is off", (await ask("heatMetalSave", { messageId: "d1", activityUuid: "x", targets: [] })) === false);
bard.testUserPermission = user => user.id !== "p2";
check("a user who doesn't own the roller is refused", (await ask("brutalUndo", { messageId: "d1", index: 0 }, { ...player, id: "p2" })) === false);
bard.testUserPermission = () => true;

// Review fixes: a mastery that did nothing answers false and stays free
token.moves.length = 0;
const pushAtk = makeMessage({ id: "pushatk", type: "attack", author: player, speaker: { actor: "a1" }, system: { mastery: "push", targets: [{ token: token.uuid }] } });
const pushFirst = await ask("masteryPush", { messageId: "pushatk", target: token.uuid, distance: 10 });
const pushAgain = await ask("masteryPush", { messageId: "pushatk", target: token.uuid, distance: 10 });
check("masteryPush with no attacker token refuses and leaves pushDone unset, also on a retry",
  pushFirst === false && pushAgain === false && !pushAtk.getFlag(MODULE_ID, "pushDone") && token.moves.length === 0, JSON.stringify({ pushFirst, pushAgain }));

const other = flagged({ uuid: "Scene.s.Token.t2", documentName: "Token", name: "Ogre", flags: {}, actor: makeActor("o1", "Ogre") });
docs.set(other.uuid, other);
const slowAtk = makeMessage({ id: "slowatk", type: "attack", author: player, speaker: { actor: "a1" }, system: { mastery: "slow", targets: [{ token: token.uuid }] } });
const slowBefore = created.length;
check("masterySlow refuses a creature that isn't one of the attack's targets",
  (await ask("masterySlow", { messageId: "slowatk", target: other.uuid })) === false && created.length === slowBefore && !slowAtk.getFlag(MODULE_ID, "slowDone"));
const slowSent = await ask("masterySlow", { messageId: "slowatk", target: token.uuid });
check("masterySlow on the attack's target places the effect, then sets slowDone",
  slowSent === true && created.slice(slowBefore).some(c => c.effect?.flags?.[MODULE_ID]?.mastery === "slow") && slowAtk.getFlag(MODULE_ID, "slowDone") === true);
check("masterySlow refuses a second request", (await ask("masterySlow", { messageId: "slowatk", target: token.uuid })) === false);

// masteryUndo: the player's own attack pointed at a GM note for another attack
token.moves.length = 0;
makeMessage({ id: "n3", author: gm, flags: { [MODULE_ID]: { text: "x", undo: { kind: "push", token: token.uuid, from: { x: 1, y: 1 }, attack: "elsewhere", key: "push" } } } });
const undoAtk = makeMessage({ id: "undoatk", type: "attack", author: player, speaker: { actor: "a1" }, flags: { [MODULE_ID]: { undoNote: { push: "n3" } } } });
check("masteryUndo refuses a GM note that belongs to another attack",
  (await ask("masteryUndo", { messageId: "undoatk", key: "push" })) === false && token.moves.length === 0);
makeMessage({ id: "n4", author: gm, flags: { [MODULE_ID]: { text: "x", undo: { kind: "push", token: token.uuid, from: { x: 1, y: 1 }, attack: "undoatk", key: "push" } } } });
undoAtk.flags[MODULE_ID].undoNote.slow = "n4";
check("masteryUndo refuses a GM note for another mastery", (await ask("masteryUndo", { messageId: "undoatk", key: "slow" })) === false && token.moves.length === 0);

// pushBack: a token that walked off after the push isn't snapped back
const walked = makeMessage({ id: "d2", type: "damage", author: player, speaker: { actor: "a1" }, flags: { [MODULE_ID]: { used: [
  { id: "repellingBlast", pushed: { token: token.uuid, from: { x: 9, y: 9 }, spaces: 2 }, refundable: true }
] } } });
token.flags[MODULE_ID] = { pushedFrom: { x: 9, y: 9 }, pushedTo: { x: 60, y: 60 } };
token.x = 300; token.y = 300; token.moves.length = 0;
await ask("repellingUndo", { messageId: "d2", index: 0 });
check("repellingUndo won't move a token that has walked off the spot it was pushed to", token.moves.length === 0);
check("a refused repellingUndo leaves the push used", walked.flags[MODULE_ID].used[0].refunded !== true);
token.x = 60; token.y = 60;
walked.flags[MODULE_ID].used[0].refunded = false;
await ask("repellingUndo", { messageId: "d2", index: 0 });
check("repellingUndo moves it back while it still stands where it was pushed", token.moves.length === 1 && token.x === 9 && token.flags[MODULE_ID].pushedTo === null);

// Eldritch Smite's undo removes only a Prone the smite placed
await game.settings.set(MODULE_ID, "eldritchSmiteEnabled", true);
token.actor.system.traits.size = "med";
const smiteToggles = [];
const proneDeleted = [];
const proneOf = (flags = {}) => flagged({ id: "prone", flags, documentName: "ActiveEffect", async delete() { proneDeleted.push(this); },
  async setFlag(scope, key, value) { setProperty(this.flags, `${scope}.${key}`, value); } });
token.actor.toggleStatusEffect = async (id, { active }) => { smiteToggles.push({ id, active }); return active ? proneOf() : false; };
token.actor.effects = [proneOf()];
const forgedSmite = makeMessage({ id: "smite1", type: "damage", author: player, speaker: { actor: "a1" }, system: { targets: [{ token: other.uuid }] },
  flags: { [MODULE_ID]: { used: [{ id: "eldritchSmite", kind: "prone", proneToken: token.uuid, refundable: true }] } } });
check("eldritchSmiteUndo refuses an old-style entry naming a creature the damage wasn't aimed at",
  (await ask("eldritchSmiteUndo", { messageId: "smite1", index: 0 })) === false && !smiteToggles.length);
forgedSmite.flags[MODULE_ID].used[0].flagged = true;
await ask("eldritchSmiteUndo", { messageId: "smite1", index: 0 });
check("eldritchSmiteUndo leaves a Prone that this smite didn't place", !smiteToggles.length && !proneDeleted.length);
// makeItem() is declared in section 6, after its counter, so these items are built by hand
const ownItem = (identifier, activities = []) => {
  const item = flagged({ uuid: `${bard.uuid}.Item.${identifier}`, name: identifier, img: "", actor: bard, flags: {}, system: { identifier, activities } });
  for (const activity of activities) activity.item = item;
  bard.identifiedItems.set(identifier, new Set([item]));
};
ownItem("eldritch-smite");
token.actor.effects = [];
const realSmite = makeMessage({ id: "smite2", type: "damage", author: player, speaker: { actor: "a1" }, system: { targets: [{ token: token.uuid }] },
  flags: { [MODULE_ID]: { used: [{ id: "eldritchSmite", prone: true }] } } });
const smiteProne = await ask("eldritchSmiteProne", { messageId: "smite2", target: token.uuid });
const placedProne = smiteToggles.at(-1);
check("eldritchSmiteProne knocks the target Prone and marks the entry flagged",
  smiteProne === true && placedProne?.active === true && getProperty(realSmite.flags, `${MODULE_ID}.used`)[1]?.flagged === true);
token.actor.effects = [proneOf({ [MODULE_ID]: { eldritchSmite: "smite2" } })];
await ask("eldritchSmiteUndo", { messageId: "smite2", index: 1 });
check("eldritchSmiteUndo deletes the Prone this smite placed", proneDeleted.length === 1 && getProperty(realSmite.flags, `${MODULE_ID}.used`)[1].refunded === true);
token.actor.effects = [];
bard.identifiedItems.delete("eldritch-smite");
await game.settings.set(MODULE_ID, "eldritchSmiteEnabled", false);

// Cunning Strike's automatic saves are tied to a damage roll that used the strike
await game.settings.set(MODULE_ID, "cunningStrikeEnabled", true);
await game.settings.set(MODULE_ID, "cunningStrikeAutoSaves", true);
const tripActivity = { type: "save", name: "Trip", save: { ability: new Set(["dex"]), dc: { value: 14 } }, applicableEffects: [] };
ownItem("cunning-strike", [tripActivity]);
const strikeSaves = [];
token.actor.rollSavingThrow = async config => { strikeSaves.push(config); return [{ total: 20 }]; };
const strikeDmg = makeMessage({ id: "cs1", type: "damage", author: player, speaker: { actor: "a1" }, system: { targets: [{ token: token.uuid }] },
  flags: { [MODULE_ID]: { used: [{ id: "cunningStrike", strikes: ["Trip"] }] } } });
check("cunningStrikeSave refuses a request with no damage message (the old shape)",
  (await ask("cunningStrikeSave", { actorUuid: bard.uuid, activityUuid: "x", strike: "trip", targets: [token.uuid] })) === false && !strikeSaves.length);
check("cunningStrikeSave refuses a creature the damage wasn't aimed at",
  (await ask("cunningStrikeSave", { messageId: "cs1", strike: "trip", targets: [other.uuid] })) === false && !strikeSaves.length);
check("cunningStrikeSave refuses a strike the roll didn't use",
  (await ask("cunningStrikeSave", { messageId: "cs1", strike: "poison", targets: [token.uuid] })) === false && !strikeSaves.length);
const strikeSent = await ask("cunningStrikeSave", { messageId: "cs1", strike: "trip", targets: [token.uuid, token.uuid] });
check("cunningStrikeSave rolls each saved target once, with the activity's DC",
  strikeSent === true && strikeSaves.length === 1 && strikeSaves[0].ability === "dex" && strikeSaves[0].target === 14, JSON.stringify(strikeSaves));
check("cunningStrikeSave refuses the same strike a second time",
  (await ask("cunningStrikeSave", { messageId: "cs1", strike: "trip", targets: [token.uuid] })) === false && strikeSaves.length === 1);
bard.identifiedItems.delete("cunning-strike");
delete token.actor.rollSavingThrow;
await game.settings.set(MODULE_ID, "cunningStrikeAutoSaves", false);
await game.settings.set(MODULE_ID, "cunningStrikeEnabled", false);

// A tick past the limit replaces the oldest pick (Cunning Strike, Brutal Strike)
{
  const { replaceOldestTick } = await load("scripts/util.js");
  const box = (value, cost = 1) => { const b = { value, checked: false, dataset: { cost }, listeners: [] }; b.addEventListener = (type, fn) => b.listeners.push(fn); return b; };
  const tick = (b, on = true) => { b.checked = on; b.listeners.forEach(fn => fn()); };
  const picked = list => list.filter(b => b.checked).map(b => b.value).join(",");
  const one = ["poison", "trip", "withdraw"].map(v => box(v));
  replaceOldestTick(one, ticked => ticked.length <= 1);
  tick(one[1]); tick(one[2]);
  check("with one allowed, a second tick replaces the first", picked(one) === "withdraw", picked(one));
  const two = ["a", "b", "c"].map(v => box(v));
  replaceOldestTick(two, ticked => ticked.length <= 2);
  tick(two[0]); tick(two[1]); tick(two[2]);
  check("with two allowed, a third tick replaces the oldest", picked(two) === "b,c", picked(two));
  tick(two[1], false); tick(two[0]);
  check("unticking takes a box out of the order", picked(two) === "a,c", picked(two));
  const dice = [box("cheap", 1), box("dear", 2)];
  replaceOldestTick(dice, ticked => ticked.reduce((s, b) => s + b.dataset.cost, 0) <= 2);
  tick(dice[0]); tick(dice[1]);
  check("a pick that costs too many dice with the others drops the oldest", picked(dice) === "dear", picked(dice));
}

/* ---------- 5. escaping ---------- */
const { escape } = await load("scripts/util.js");
check("escape() neutralises markup in names", escape('<img src=x onerror="1">') === "&lt;img src=x onerror=&quot;1&quot;&gt;");
const { guard } = await load("scripts/util.js");
const named = guard("test handler", x => x + 1);
check("guard() names its handler for profilers and still returns", named.name === `${MODULE_ID}: test handler` && named(1) === 2);

// pickOption(): Divine Smite style rows; the confirm button reads the ticked row, Cancel gives null
const { pickOption } = await load("scripts/util.js");
const api = foundry.applications.api;
const realWait = api.DialogV2.wait;
let picker = null;
const answer = pickValue => async config => {
  picker = config;
  const form = dom.window.document.createElement("form");
  form.innerHTML = config.content;
  if (pickValue === "cancel") return "cancel";
  form.querySelector(`input[name="pick"][value="${pickValue}"]`).checked = true;
  return config.buttons[0].callback(null, { form });
};
const pushRows = { title: "Push", icon: "fa-hand", options: [{ value: 5, label: "5 ft" }, { value: 10, label: '<b>10</b> ft', detail: "2 spaces" }], initial: 10, confirm: "Push" };
api.DialogV2.wait = answer("5");
check("pickOption returns the ticked row's value with its own type", (await pickOption(pushRows)) === 5);
check("pickOption ticks the initial row and escapes labels", /value="10" checked/.test(picker.content) && picker.content.includes("&lt;b&gt;10&lt;/b&gt; ft") && picker.content.includes("2 spaces"));
api.DialogV2.wait = answer("cancel");
check("pickOption gives null on Cancel", (await pickOption(pushRows)) === null);
api.DialogV2.wait = realWait;

/* ---------- 5a. fake RSR: duplicate rolls ---------- */
// RSR's activity quick roll on, as at the owner's table. RSR's init-time preUseActivity flags the card, our keepQuiet()
// runs after it, then RSR rolls what its flag still allows and dnd5e what subsequentActions allows. Every roll, ours
// from rollFromCard() included, lands on the card's `rolled` list, so a check counts what the card ended with.
const { keepQuiet: rsrKeepQuiet, useQuietly: dupUseQuietly, freeUse: dupFreeUse, rollFromCard: dupRollFromCard, quickRolled: dupQuickRolled } = await load("scripts/roll-mods/card-rolls.js");
function fakeRsr(activity, { prefix = `rsr-${activity.id ?? "act"}`, author = gm, makeCard = null, onUse = null } = {}) {
  let count = 0;
  const original = { use: activity.use, rollAttack: activity.rollAttack, rollDamage: activity.rollDamage };
  const landOn = (message, entry) => messages.get(message?.data?.system?.origin)?.rolled?.push(entry);
  activity.use = async (usage = {}, dialog = {}, message = {}) => {
    message.data ??= {};
    message.data.flags ??= {};
    message.data.flags.rsreforged = { ...message.data.flags.rsreforged, quickRoll: true };
    rsrKeepQuiet(activity, usage, dialog, message);
    onUse?.(usage, dialog, message);
    const card = makeCard?.(message) ?? makeMessage({ id: `${prefix}-card${++count}`, type: "usage", author, system: message.data.system ?? {} });
    card.flags = foundry.utils.mergeObject(card.flags ?? {}, foundry.utils.deepClone(message.data.flags));
    card.rolled = [];
    card.getAssociatedActivity = () => activity;
    card.getAssociatedRolls = type => card.rolled.filter(entry => entry.type === type);
    const rsr = card.flags.rsreforged.quickRoll;
    const dnd = usage.subsequentActions !== false;
    // RSR rolls the attack and every damage part; dnd5e only opens the activity's own roll
    if (activity.type === "attack" && (rsr || dnd)) card.rolled.push({ type: "attack", by: rsr ? "rsr" : "dnd5e", mode: activity.item?.getFlag?.("dnd5e", `last.${activity.id}.attackMode`) ?? null });
    if (activity.damage?.parts?.length && (rsr || (dnd && activity.type === "damage"))) card.rolled.push({ type: "damage", by: rsr ? "rsr" : "dnd5e" });
    return { message: card };
  };
  activity.rollAttack = async (config = {}, dialog, message) => {
    landOn(message, { type: "attack", by: "module", mode: config.attackMode ?? null });
    if (original.rollAttack) return original.rollAttack(config, dialog, message);
    const roll = new D20Roll("1d20");
    roll._total = 18;
    return [roll];
  };
  activity.rollDamage = async (config = {}, dialog, message) => {
    landOn(message, { type: "damage", by: "module", mode: config.attackMode ?? null });
    return original.rollDamage ? original.rollDamage(config, dialog, message) : [new DamageRoll("1d6")];
  };
  return { restore: () => Object.assign(activity, original) };
}
const rollsOn = (card, type) => (card?.rolled ?? []).filter(entry => !type || entry.type === type);
{
  const saveCard = { id: "dupsave", type: "save", damage: { parts: [{ number: 1, denomination: 8 }] } };
  fakeRsr(saveCard);
  const loud = (await dupUseQuietly(saveCard, dupFreeUse())).message;
  check("fake RSR: a quiet card with damage still gets RSR's damage roll", rollsOn(loud, "damage").length === 1 && rollsOn(loud)[0].by === "rsr");
  const quiet = (await dupUseQuietly(saveCard, dupFreeUse(), {}, { noRolls: true })).message;
  check("fake RSR: a noRolls card ends with no roll at all", rollsOn(quiet).length === 0 && !dupQuickRolled(quiet));
  const swing = { id: "dupswing", type: "attack", damage: { parts: [{ number: 1, denomination: 6 }] } };
  fakeRsr(swing);
  const card = (await dupUseQuietly(swing, dupFreeUse())).message;
  if (!dupQuickRolled(card)) await dupRollFromCard(card);
  check("fake RSR: a card RSR rolled, checked with quickRolled(), ends with one attack and one damage",
    rollsOn(card, "attack").length === 1 && rollsOn(card, "damage").length === 1, JSON.stringify(card.rolled));
  const unchecked = (await dupUseQuietly(swing, dupFreeUse())).message;
  await dupRollFromCard(unchecked);
  check("fake RSR: rolling from a card without that check doubles it, so the checks below can fail",
    rollsOn(unchecked, "attack").length === 2, JSON.stringify(unchecked.rolled));
}

// Every place that posts an activity's card, and what that card may roll. A new one fails here until it's listed.
// noRolls: the card rolls nothing (a save card after a hit, or a card we roll from ourselves). A world's item can hold
// damage the book's doesn't (the owner's maneuvers did), so every save card after a hit is noRolls.
// quickRolled: we roll from the card only when RSR hasn't (quickRolled() or its flag, checked in the same function).
// rolls: the card's own rolls are the point and we add none. nothing: a card with nothing to roll (a move, a reload, a spell).
const CARD_POSTS = {
  "roll-mods/card-rolls.js:useQuietly": "self",
  "roll-mods/damage-prompts.js:moveMark": "nothing",            // Move Mark and Curse New Creature
  "roll-mods/damage-prompts.js:postBurst": "rolls",             // Death Burst's save card deals the damage
  "roll-mods/modifiers/arcane-shot.js:startShotSave": "noRolls",
  "roll-mods/modifiers/cunning-strike.js:startStrike": "noRolls", // Cunning Strike and Devious Strikes saves
  "roll-mods/modifiers/curving-shot.js:use": "quickRolled",
  "roll-mods/modifiers/firearm-reload.js:use": "nothing",        // Reload
  "roll-mods/modifiers/flurry-of-blows.js:onFlurryUse": "quickRolled",
  "roll-mods/modifiers/flustering-strike.js:use": "noRolls",     // Fairy Trickster's saves
  "roll-mods/modifiers/gathered-swarm.js:use": "noRolls",        // Gathered Swarm's save
  "roll-mods/modifiers/great-weapon-master.js:use": "quickRolled", // Hew
  "roll-mods/modifiers/heat-metal.js:start": "noRolls",          // On Damage Save
  "roll-mods/modifiers/maneuvers.js:startManeuverSave": "noRolls",
  "roll-mods/modifiers/open-hand.js:use": "noRolls",             // Push and Topple saves
  "roll-mods/modifiers/shield-bash.js:use": "noRolls",           // Shield Master's save
  "roll-mods/modifiers/shield.js:prepare": "nothing",            // the Shield spell
  "roll-mods/modifiers/stunning-strike.js:use": "noRolls",
  "roll-mods/modifiers/wails-from-the-grave.js:use": "quickRolled",
  "roll-mods/modifiers/weapon-masteries.js:use": "noRolls",      // Nick
  "roll-mods/smite-spells.js:postSaveCard": "noRolls",           // on the hit; Hail of Thorns' card rolls once (checked with the strike spells)
  "roll-mods/turn-prompts.js:postSave": "rolls"                  // automatic saves roll only when rsrRollsDamage() says RSR won't
};
{
  const { readdirSync } = await import("node:fs");
  const walk = dir => readdirSync(join(repo, dir), { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? walk(`${dir}/${entry.name}`) : entry.name.endsWith(".js") ? [`${dir}/${entry.name}`] : []);
  const found = [];
  const broken = [];
  for (const file of walk("scripts")) {
    // Comments blanked out, so a mention of activity.use() in one isn't a call
    const src = readFileSync(join(repo, file), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, text => text.replace(/[^\n]/g, " "))
      .replace(/\/\/.*$/gm, text => " ".repeat(text.length));
    const starts = [...src.matchAll(/^(?:export\s+)?(?:async\s+)?function\s+(\w+)|^\s+(?:async\s+)?(\w+)\s*\([^)]*\)\s*\{/gm)]
      .filter(match => !["if", "for", "while", "switch", "catch"].includes(match[2]));
    for (const call of src.matchAll(/\b(useQuietly|[\w.?]+\.use)\(/g)) {
      if (/^(button|modifier)\.use$/.test(call[1])) continue;
      if (src.slice(Math.max(0, call.index - 16), call.index).includes("function ")) continue;
      const at = starts.filter(start => start.index < call.index).pop();
      const key = `${file.slice("scripts/".length)}:${at ? at[1] || at[2] : "?"}`;
      found.push(key);
      const kind = CARD_POSTS[key];
      const body = src.slice(at?.index ?? 0, starts.find(start => start.index > call.index)?.index ?? src.length);
      const args = src.slice(call.index, src.indexOf(");", call.index));
      if (!kind) broken.push(`${key} isn't listed`);
      else if (kind === "noRolls" && !args.includes("noRolls")) broken.push(`${key} posts without noRolls`);
      else if (kind === "quickRolled" && !/quickRolled\(|"rsreforged", "quickRoll"/.test(body)) broken.push(`${key} rolls without checking RSR's quick roll`);
    }
  }
  const gone = Object.keys(CARD_POSTS).filter(key => !found.includes(key));
  check("every card the module posts is listed with what it may roll, and keeps to it", !broken.length && !gone.length,
    [...broken, ...gone.map(key => `${key} no longer posts a card`)].join("; "));
}

/* ---------- 5b. choices on the card ---------- */
{
  const { setPickerAnchor, clearPickerAnchor } = await load("scripts/util.js");
  const doc = dom.window.document;
  await game.settings.set(MODULE_ID, "inlinePickers", true);
  let dialogs = 0;
  api.DialogV2.wait = async () => { dialogs++; return null; };

  // A card with a row of small icons and one in the wide panel
  const card = doc.createElement("div");
  card.classList.add("chat-message");
  card.innerHTML = `<div class="crowleys-qol-mods"><button class="crowleys-qol-mod-button" id="small"></button></div><p id="next">rest</p>
    <div class="crowleys-qol-panel"><div class="crowleys-qol-panel-buttons"><button id="wide"></button><button id="wide2"></button></div></div>`;
  doc.body.append(card);
  const small = card.querySelector("#small");
  const wide = card.querySelector("#wide");
  const openBox = () => card.querySelector(".crowleys-qol-inline-pick");
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));

  setPickerAnchor(small);
  let pending = pickOption(pushRows);
  await tick();
  const box = openBox();
  check("a picker from a card button opens on the card, under the button's row, with no dialog",
    !!box && box.previousElementSibling === small.closest(".crowleys-qol-mods") && dialogs === 0);
  check("its rows are escaped and the suggested one is marked",
    box?.innerHTML.includes("&lt;b&gt;10&lt;/b&gt; ft") && box.querySelector(".crowleys-qol-inline-initial")?.dataset.index === "1" && box.textContent.includes("2 spaces"));
  box.querySelectorAll(".crowleys-qol-inline-option")[1].click();
  check("picking a row gives its value with its own type and closes the list", (await pending) === 10 && !openBox());

  pending = pickOption(pushRows);
  await tick();
  openBox().querySelector(".crowleys-qol-inline-cancel").click();
  check("Cancel on the card gives null and closes the list", (await pending) === null && !openBox());

  pending = pickOption(pushRows);
  await tick();
  openBox().dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  check("Escape closes the list as Cancel", (await pending) === null && !openBox());

  // A second picker closes the first as cancelled
  const first = pickOption(pushRows);
  await tick();
  const second = pickOption({ ...pushRows, title: "Again" });
  await tick();
  check("a new picker cancels the one still open", (await first) === null && card.querySelectorAll(".crowleys-qol-inline-pick").length === 1);
  openBox().querySelector(".crowleys-qol-inline-option").click();
  check("and the new one still answers", (await second) === 5);

  // The wide panel: the list goes right under the clicked button, with the box read on pick
  clearPickerAnchor(small);
  setPickerAnchor(wide);
  pending = pickOption({ title: "M", icon: "fa-x", options: [{ value: "trip", label: "Trip" }], confirm: "Go", checkbox: { label: "R", checked: false } });
  await tick();
  check("a wide panel button gets the list right under it", openBox()?.previousElementSibling === wide && openBox()?.nextElementSibling?.id === "wide2");
  openBox().querySelector(".crowleys-qol-inline-check input").checked = true;
  openBox().querySelector(".crowleys-qol-inline-option").click();
  const boxed = await pending;
  check("the list's box is read when a row is picked", boxed?.value === "trip" && boxed.checked === true, JSON.stringify(boxed));

  // A row's cost is a pill and what it does is a line under the name
  pending = pickOption({ title: "M", icon: "fa-x", options: [{ value: "trip", label: "Trip", detail: "1d8", text: "Str save or Prone" }], confirm: "Go" });
  await tick();
  const tripRow = openBox()?.querySelector(".crowleys-qol-inline-option");
  check("a row shows its name, a cost pill and a line saying what it does",
    tripRow?.querySelector(".crowleys-qol-inline-name")?.textContent === "Trip" && tripRow.querySelector(".crowleys-qol-inline-detail")?.textContent === "1d8"
    && tripRow.querySelector(".crowleys-qol-inline-text")?.textContent === "Str save or Prone");
  tripRow?.click();
  await pending;

  // A card redrawn while the list is open cancels it
  pending = pickOption(pushRows);
  await tick();
  openBox().remove();
  await new Promise(resolve => setTimeout(resolve, 600));
  check("a list removed by a card redraw counts as Cancel", (await pending) === null);

  // waitOnCard(): a dialog's own form and buttons on the card
  const { waitOnCard } = await load("scripts/util.js");
  let rendered = null;
  const formConfig = {
    window: { title: "Smite", icon: "fa-solid fa-sun" },
    content: `<label><input type="radio" name="slot" value="a" checked>A</label><label><input type="radio" name="slot" value="b">B</label>`,
    render: (event, dialog) => { rendered = dialog.element; },
    buttons: [
      { action: "cast", label: "Cast", default: true, callback: (event, button) => button.form.querySelector('input[name="slot"]:checked')?.value },
      { action: "later", label: "Later" },
      { action: "cancel", label: "Cancel" }
    ]
  };
  pending = waitOnCard(formConfig);
  await tick();
  check("a dialog from a card button opens on the card under the button, its render getting the form",
    openBox()?.previousElementSibling === wide && rendered?.tagName === "FORM" && openBox().contains(rendered) && dialogs === 0);
  rendered.querySelector('input[value="b"]').checked = true;
  openBox().querySelector('[data-choice="cast"]').click();
  check("its main button runs the callback with button.form, as in the dialog", (await pending) === "b" && !openBox());
  pending = waitOnCard(formConfig);
  await tick();
  check("a plain Cancel button isn't drawn on the card, since the x does it", !openBox().querySelector('[data-choice="cancel"]'));
  openBox().querySelector('[data-choice="later"]').click();
  check("a button with no callback answers its action", (await pending) === "later");
  pending = waitOnCard(formConfig);
  await tick();
  openBox().querySelector(".crowleys-qol-inline-cancel").click();
  check("the x answers null, like closing the dialog", (await pending) === null);
  pending = waitOnCard(formConfig);
  await tick();
  rendered.querySelector("input").dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  check("Enter presses the main button", (await pending) === "a");

  // The chat log scrolls so the whole menu shows, even below the fold (owner, 2026-11-30)
  const scrolledTo = async height => {
    const log = doc.createElement("ol");
    log.style.overflowY = "auto";
    Object.defineProperty(log, "scrollHeight", { value: height });
    Object.defineProperty(log, "clientHeight", { value: 400 });
    // A browser stops scrolling at the end
    let at = 0;
    Object.defineProperty(log, "scrollTop", { get: () => at, set: value => { at = Math.max(0, Math.min(value, height - 400)); } });
    log.getBoundingClientRect = () => ({ top: 0, bottom: 400 });
    doc.body.append(log);
    log.append(card);
    const open = pickOption(pushRows);
    await tick();
    // Like a real box, it moves up as the log scrolls
    openBox().getBoundingClientRect = () => ({ top: 350 - log.scrollTop, bottom: 520 - log.scrollTop });
    await new Promise(resolve => setTimeout(resolve, 250));
    const top = log.scrollTop;
    openBox().querySelector(".crowleys-qol-inline-cancel").click();
    await open;
    doc.body.append(card);
    log.remove();
    return top;
  };
  // 400 px log: Foundry's fade is the bottom 20 px, plus 40 for its jump button
  let scrolled = await scrolledTo(900);
  check("a menu below the fold scrolls the log until its bottom clears Foundry's fade", scrolled === 180, String(scrolled));
  scrolled = await scrolledTo(620);
  check("near the end of the log it scrolls all the way down, so the fade goes", scrolled === 220, String(scrolled));

  // No button, or the setting off: the dialog as before
  clearPickerAnchor(wide);
  await waitOnCard(formConfig);
  check("waitOnCard with no clicked button opens the dialog", dialogs === 1 && !openBox());
  dialogs = 0;
  check("clearPickerAnchor() only clears its own button", (setPickerAnchor(small), clearPickerAnchor(wide), (await (async () => { const p = pickOption(pushRows); await tick(); const b = openBox(); b?.querySelector(".crowleys-qol-inline-cancel").click(); await p; return !!b; })())));
  clearPickerAnchor(small);
  await pickOption(pushRows);
  check("with no clicked button the dialog opens", dialogs === 1 && !openBox());
  setPickerAnchor(small);
  await game.settings.set(MODULE_ID, "inlinePickers", false);
  await pickOption(pushRows);
  check("with the setting off the dialog opens", dialogs === 2 && !openBox());
  small.remove();
  await game.settings.set(MODULE_ID, "inlinePickers", true);
  await pickOption(pushRows);
  check("a button no longer on the page falls back to the dialog", dialogs === 3 && !openBox());
  clearPickerAnchor(small);
  await game.settings.set(MODULE_ID, "inlinePickers", false);
  card.remove();
  api.DialogV2.wait = realWait;
}

/* ---------- 6. PHB 2.2.0 and 3.0.0 item data ---------- */
const { activityAvailable, profileEffect } = await load("scripts/roll-mods/items.js");
const { strikeInfo } = await load("scripts/roll-mods/modifiers/strike-dice.js");
const { brutalDice, blowActivity, availableBlows, activityEffect } = await load("scripts/roll-mods/modifiers/brutal-strike.js");
const { MARKS, markOf } = await load("scripts/roll-mods/marks.js");
const { huntersMarkDie } = await load("scripts/roll-mods/modifiers/mark-and-hex.js");

let itemCount = 0;
function makeItem(actor, identifier, { activities = [], effects = [], uses = {} } = {}) {
  const id = `i${++itemCount}`;
  const item = flagged({ id, uuid: `${actor.uuid}.Item.${id}`, name: identifier, img: "", actor, flags: {}, system: { identifier, activities, uses } });
  item.effects = Object.assign([...effects], { get: key => effects.find(e => e._id === key), contents: effects });
  for (const activity of activities) activity.item = item;
  actor.identifiedItems.set(identifier, new Set([item]));
  return item;
}
const gate = (min = null, max = null, identifier = "") => ({ level: { min, max }, identifier });
const damage = (id, number, denomination, extra = {}) => ({ id, type: "damage", damage: { parts: [{ number, denomination, custom: { enabled: false } }] }, ...extra });
const scaled = (id, formula, extra = {}) => ({ id, type: "damage", damage: { parts: [{ custom: { enabled: true, formula } }] }, ...extra });

// Level gates
const gated = makeActor("lg", "Gated");
gated.classes = { cleric: { system: { levels: 7 } } };
gated.system.details = { level: 7 };
check("level gate: no visibility.level is always available", activityAvailable({ visibility: { level: {} } }, gated) && activityAvailable({}, gated));
check("level gate: class level below min is locked, at max is open",
  !activityAvailable({ visibility: gate(14, null, "cleric") }, gated) && activityAvailable({ visibility: gate(null, 7, "cleric") }, gated));
check("level gate: no class identifier reads the character level", activityAvailable({ visibility: gate(5) }, gated) && !activityAvailable({ visibility: gate(8) }, gated));

// Divine Strike: 3.0.0 level-gated activities
const cleric3 = makeActor("c3", "Cleric 3.0.0");
cleric3.classes = { cleric: { system: { levels: 7 } } };
makeItem(cleric3, "divine-strike", { activities: [damage("ds1", 1, 8, { visibility: gate() }), damage("ds2", 2, 8, { visibility: gate(14, null, "cleric") })] });
check("3.0.0 Divine Strike at level 7 rolls 1d8", strikeInfo(cleric3, "divineStrike")?.dice === "1d8", strikeInfo(cleric3, "divineStrike")?.dice);
cleric3.classes.cleric.system.levels = 14;
check("3.0.0 Divine Strike at level 14 rolls 2d8", strikeInfo(cleric3, "divineStrike")?.dice === "2d8", strikeInfo(cleric3, "divineStrike")?.dice);

// Divine Strike: 2.2.0 scale value on the class
const cleric2 = makeActor("c2", "Cleric 2.2.0");
cleric2.getRollData = () => ({ scale: { cleric: { "divine-strike": { formula: "2d8" } } } });
makeItem(cleric2, "blessed-strikes-divine-strike", { activities: [scaled("old", "@scale.cleric.divine-strike")] });
check("2.2.0 Divine Strike reads the class scale value", strikeInfo(cleric2, "divineStrike")?.dice === "2d8", strikeInfo(cleric2, "divineStrike")?.dice);

// Dread Ambusher: 3.0.0 uses on the item, 2.2.0 uses on the activity
const ranger3 = makeActor("r3", "Ranger 3.0.0");
ranger3.classes = { ranger: { system: { levels: 11 } } };
const itemUses = { type: "itemUses", value: "1", target: "" };
const ambusher3 = makeItem(ranger3, "dread-ambusher", { uses: { value: 2, max: 2, spent: 0 }, activities: [
  damage("da1", 2, 6, { visibility: gate(null, 10, "ranger"), consumption: { targets: [itemUses] } }),
  damage("da2", 2, 8, { visibility: gate(11, null, "ranger"), consumption: { targets: [itemUses] } })
] });
const info3 = strikeInfo(ranger3, "dreadAmbusher");
check("3.0.0 Dread Ambusher: 2d8 at level 11, uses from the item", info3?.dice === "2d8" && info3?.holder?.holder === ambusher3 && info3.holder.uses.value === 2, JSON.stringify(info3?.dice));

const ranger2 = makeActor("r2", "Ranger 2.2.0");
ranger2.getRollData = () => ({ scale: { gloom: { "dreadful-strike": { formula: "2d6" } } } });
const oldActivity = scaled("old", "@scale.gloom.dreadful-strike", { uses: { max: 3, value: 3, spent: 0 }, consumption: { targets: [{ type: "activityUses", value: "1" }] } });
makeItem(ranger2, "dread-ambusher", { activities: [oldActivity] });
const info2 = strikeInfo(ranger2, "dreadAmbusher");
check("2.2.0 Dread Ambusher: scale dice, uses from the activity", info2?.dice === "2d6" && info2?.holder?.holder === oldActivity, JSON.stringify(info2?.dice));

// A 2.2.0 Dread Ambusher next to a 3.0.0 subclass: the scale value is gone, so the rule's dice by level
const rangerMixed = makeActor("rm", "Ranger mixed");
rangerMixed.classes = { ranger: { system: { levels: 11 } } };
rangerMixed.getRollData = () => ({ scale: { ranger: {} } });
const mixedActivity = scaled("old", "@scale.gloom.dreadful-strike", { uses: { max: 3, value: 3, spent: 0 }, consumption: { targets: [{ type: "activityUses", value: "1" }] } });
makeItem(rangerMixed, "dread-ambusher", { activities: [mixedActivity] });
const infoMixed = strikeInfo(rangerMixed, "dreadAmbusher");
check("mixed Dread Ambusher: 2d8 by ranger level, uses from the activity", infoMixed?.dice === "2d8" && infoMixed?.holder?.holder === mixedActivity, JSON.stringify(infoMixed?.dice));
rangerMixed.classes = {};
check("strike dice need the class for the level fallback", strikeInfo(rangerMixed, "dreadAmbusher")?.dice === "", JSON.stringify(strikeInfo(rangerMixed, "dreadAmbusher")?.dice));

// Effect profiles: compendium uuid (3.0.0) and embedded id (2.2.0), never the deprecated getter
const compendiumEffect = { uuid: "Compendium.dnd5e.effects.ActiveEffect.prone", name: "Prone", inCompendium: true };
docs.set(compendiumEffect.uuid, compendiumEffect);
const noGetter = profile => Object.defineProperty(profile, "effect", { get() { throw new Error("deprecated profile.effect read"); } });
const remote = noGetter({ _id: "x", uuid: compendiumEffect.uuid, getEffect: () => fromUuid(compendiumEffect.uuid) });
const embedded = { _id: "e1", name: "Dazed" };
const holderItem = { effects: { get: id => (id === "e1" ? embedded : undefined) } };
check("profileEffect resolves a compendium effect", (await profileEffect(remote, holderItem)) === compendiumEffect);
check("profileEffect resolves an embedded effect without getEffect", (await profileEffect({ _id: "e1" }, holderItem)) === embedded);
check("profileEffect gives null for a missing effect", (await profileEffect({ _id: "gone", getEffect: () => undefined }, holderItem)) === null);

// Cunning Strike: 3.0.0's compendium conditions are "conditional" with no duration, so Foundry hides them
const { iconFor } = await load("scripts/util.js");
check("a condition with no duration shows on the token", iconFor({ statuses: new Set(["prone"]), showIcon: 1, isTemporary: false }) === 2);
check("a timed condition keeps its own icon setting", iconFor({ statuses: new Set(["prone"]), showIcon: 1, isTemporary: true }) === 1);
check("an effect with no condition keeps its own icon setting", iconFor({ statuses: new Set(), showIcon: 1, isTemporary: false }) === 1);
{
  const { showConditionIcon } = await load("scripts/token-hud.js");
  const applied = (extra = {}) => ({ parent: { documentName: "Actor" }, statuses: new Set(["prone"]), showIcon: 1, isTemporary: false,
    updateSource(data) { Object.assign(this, data); }, ...extra });
  const tray = applied();
  showConditionIcon(tray);
  check("a condition applied from a card's tray shows on the token", tray.showIcon === 2);
  const onItem = applied({ parent: { documentName: "Item" } });
  showConditionIcon(onItem);
  check("an effect on an item is left alone", onItem.showIcon === 1);
  await game.settings.set(MODULE_ID, "conditionIconsEnabled", false);
  const off = applied();
  showConditionIcon(off);
  check("with Show Conditions on the Token off, the tray's copy is left alone", off.showIcon === 1);
  await game.settings.set(MODULE_ID, "conditionIconsEnabled", true);
}

// Brutal Strike: blows and dice in both editions
const sundering = MARKS.find(mark => mark.key === "sunderingBlow");
const staggering = MARKS.find(mark => mark.key === "staggeringBlow");
const barb3 = makeActor("b3", "Barbarian 3.0.0");
barb3.classes = { barbarian: { system: { levels: 13 } } };
barb3.system.scale = { "brutal-strike": { damage: { formula: "1d10" } } };
const sundered = { _id: "Q0ou16II1WEcCdyW", name: "Sundered" };
const brutal3 = makeItem(barb3, "brutal-strike", { effects: [sundered], activities: [
  { id: "vcAdrcmUKQWA68QT", type: "utility", visibility: gate(13, null, "barbarian"), effects: [] },
  { id: "MP1qQsApCj19F2M5", type: "utility", visibility: gate(13, null, "barbarian"),
    effects: [{ _id: "tUyuyTQGmpUqMcFe", getEffect: () => undefined }, { _id: "Q0ou16II1WEcCdyW", getEffect: () => sundered }] }
] });
makeItem(barb3, "improved-brutal-strike");
check("3.0.0 Brutal Strike: Staggering found on the Brutal Strike item", blowActivity(barb3, staggering)?.item === brutal3);
check("3.0.0 Brutal Strike: Improved blows offered at level 13", availableBlows(barb3).length === 4);
check("3.0.0 Sundering Blow skips the missing effect", (await activityEffect(blowActivity(barb3, sundering)?.activity)) === sundered);
check("3.0.0 Brutal Strike dice from the feature's scale value", brutalDice(barb3) === "1d10");

const barb2 = makeActor("b2", "Barbarian 2.2.0");
barb2.classes = { barbarian: { system: { levels: 17 } } };
barb2.system.scale = { barbarian: { "brutal-strike": { formula: "2d10" } } };
makeItem(barb2, "brutal-strike");
const improved2 = makeItem(barb2, "improved-brutal-strike", { activities: [{ id: "I30qGlPDcyKwz65H", type: "utility", effects: [] }] });
check("2.2.0 Brutal Strike: Staggering found on the Improved item", blowActivity(barb2, staggering)?.item === improved2);
check("2.2.0 Brutal Strike dice from the class scale value", brutalDice(barb2) === "2d10");
const barb5 = makeActor("b5", "Barbarian 5");
barb5.classes = { barbarian: { system: { levels: 5 } } };
check("Brutal Strike below level 13 offers two blows", availableBlows(barb5).length === 2);

// marks.js: tray effects from either edition's activity
const trayEffect = activityId => ({ name: "Sundered", flags: {}, system: { origin: { activity: `Actor.b.Item.i.Activity.${activityId}` } } });
check("markOf matches 2.2.0 and 3.0.0 Sundering Blow activities",
  markOf(trayEffect("UmRlsf4QWW98I4FS"))?.key === "sunderingBlow" && markOf(trayEffect("MP1qQsApCj19F2M5"))?.key === "sunderingBlow");

// The caster's concentration effect names the spell as origin, but isn't the spell's mark
const heatOrigin = "Actor.c.Item.phbsplHeatMetal0";
check("an effect from Heat Metal is its mark", markOf({ name: "Heated Metal", flags: {}, statuses: new Set(), origin: heatOrigin })?.key === "heatMetal");
check("the caster's Heat Metal concentration is no mark", markOf({ name: "Concentrating: Heat Metal", flags: {}, statuses: new Set(["concentrating"]), origin: heatOrigin }) === null);

// Hunter's Mark die
const hunter = makeActor("h1", "Hunter");
check("Hunter's Mark is 1d6 without Foe Slayer", huntersMarkDie(hunter) === "1d6");
hunter.system.scale = { ranger: { "hunters-mark": { formula: "1d10", die: "d10" } } };
check("2.2.0 Hunter's Mark reads the ranger scale value", huntersMarkDie(hunter) === "1d10");
hunter.system.scale = {};
makeItem(hunter, "foe-slayer");
check("3.0.0 Foe Slayer makes Hunter's Mark 1d10", huntersMarkDie(hunter) === "1d10");

// Sneak Attack spends the 3.0.0 item's per-turn use, only in combat
const { markSneakAttackUsed } = await load("scripts/roll-mods/modifiers/sneak-attack.js");
const rogueItem = (actor, max) => {
  const item = makeItem(actor, "sneak-attack", { uses: { max, value: max || 0, spent: 0 } });
  item.update = async data => { item.system.uses.spent = data["system.uses.spent"]; };
  return item;
};
const rogue3 = makeActor("ro3", "Rogue 3.0.0");
const sneak3 = rogueItem(rogue3, 1);
await markSneakAttackUsed(rogue3);
check("Sneak Attack outside combat leaves the item's use alone", sneak3.system.uses.spent === 0);
const rogue2 = makeActor("ro2", "Rogue 2.2.0");
const sneak2 = rogueItem(rogue2, 0);
game.combats.push({ id: "cb", round: 1, turn: 0, started: true, combatants: [{ actor: rogue3 }, { actor: rogue2 }] });
await markSneakAttackUsed(rogue3);
await markSneakAttackUsed(rogue2);
check("3.0.0 Sneak Attack spends the item's use in combat", sneak3.system.uses.spent === 1);
check("2.2.0 Sneak Attack item without uses is left alone", sneak2.system.uses.spent === 0);
game.combats.length = 0;

/* ---------- 7. turn prompts (0.10.0) ---------- */
const { findSources, promptActivity, edgeDistance } = await load("scripts/roll-mods/turn-prompts.js");
check("turnPrompt GM query registered", queries.includes("turnPrompt"));
check("turnPrompts default ticks every feature", registry.get(`${MODULE_ID}.turnPrompts`)?.default.length === 47);

// A gridless scene: 100 px squares of 5 ft
const scene = { grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [], regions: [] };
function sceneToken(id, actor, x, y, disposition = -1) {
  const t = flagged({ uuid: `Scene.s.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scene, x, y, width: 1, height: 1, disposition, hidden: false, flags: {}, texture: { src: "" } });
  t._source = { x, y, width: 1, height: 1 };
  scene.tokens.push(t);
  docs.set(t.uuid, t);
  return t;
}
function spell(actor, identifier, activities, level = 2) {
  const item = makeItem(actor, identifier, { activities });
  Object.assign(item, { type: "spell", identifier });
  item.system.level = level;
  item.scaledClone = scaling => ({ system: { activities: { get: id => ({ ...activities.find(a => a.id === id), scaledBy: scaling }) } } });
  for (const activity of activities) Object.assign(activity, { uuid: `${item.uuid}.Activity.${activity.id}`, actor });
  for (const activity of activities) docs.set(activity.uuid, activity);
  docs.set(item.uuid, item);
  (actor._items ??= new Map()).set(item.id, item);
  actor.items = Object.assign([...actor._items.values()], { get: id => actor._items.get(id) });
  return item;
}
function concentrate(actor, item, scaling = 0) {
  const effect = flagged({ flags: { dnd5e: { item: { id: item.id }, scaling } } });
  actor.concentration = { effects: new Set([...(actor.concentration?.effects ?? []), effect]) };
  return effect;
}

const druid = makeActor("dr", "Druid");
const goblin = makeActor("gb", "Goblin");
const ally = makeActor("al", "Ally");
const druidToken = sceneToken("tdr", druid, 0, 0, 1);
const goblinToken = sceneToken("tgb", goblin, 100, 0, -1);
const allyToken = sceneToken("tal", ally, 0, 100, 1);
const useCalls = [];
const usageCard = makeMessage({ id: "usage1", type: "usage" });
const moonSave = { id: "ms", type: "save", save: { ability: new Set(["con"]), dc: { value: 14 } }, damage: { parts: [{}] },
  async use(usage, dialog, message) { useCalls.push({ usage, dialog, message }); return { message: usageCard }; } };
const moonbeam = spell(druid, "moonbeam", [moonSave]);
concentrate(druid, moonbeam, 1);
const moonRegion = { flags: { dnd5e: { item: moonbeam.uuid, spellLevel: 3 } }, tokens: new Set([goblinToken]), polygons: [] };
scene.regions.push(moonRegion);

const moonRow = { key: "moonbeam", identifier: "moonbeam", find: "region" };
const foundMoon = findSources(moonRow, goblinToken, goblin);
check("Moonbeam: a creature inside the spell's region is found, with the cast scaling", foundMoon.length === 1 && foundMoon[0].caster === druid && foundMoon[0].scaling === 1);
check("Moonbeam: a creature outside the region is not", findSources(moonRow, allyToken, ally).length === 0);

// Turn change: the goblin's turn ends
const combatants = new Map([["cG", { id: "cG", token: goblinToken, actor: goblin }], ["cA", { id: "cA", token: allyToken, actor: ally }]]);
const combat = { id: "cb1", started: true, round: 1, turn: 1, combatants, combatant: combatants.get("cA") };
const promptCount = () => created.filter(data => data.flags?.[MODULE_ID]?.turnPrompt).length;
const recordCreated = () => { messages.contents = [...messages.values()]; };
Hooks.callAll("combatTurnChange", combat, { round: 1, turn: 0, combatantId: "cG" }, { round: 1, turn: 1, combatantId: "cA" });
await tick();
recordCreated();
const prompt = created.find(data => data.flags?.[MODULE_ID]?.turnPrompt?.key === "moonbeam");
check("turn end in Moonbeam whispers a prompt to the GM and the caster's player",
  prompt && prompt.whisper.includes("gm") && prompt.whisper.includes("p1") && prompt.flags[MODULE_ID].turnPrompt.timing === "turnEnd"
  && prompt.content.includes("Goblin ends its turn in Druid's moonbeam.") && prompt.content.includes("crowleys-qol-turn-prompt"), prompt?.content);
Hooks.callAll("combatTurnChange", combat, { round: 1, turn: 0, combatantId: "cG" }, { round: 1, turn: 1, combatantId: "cA" });
await tick();
check("the same turn change twice posts one prompt", promptCount() === 1);
Hooks.callAll("combatTurnChange", combat, { round: 1, turn: 1, combatantId: "cA" }, { round: 1, turn: 0, combatantId: "cG" });
await tick();
check("going back a turn posts nothing", promptCount() === 1);

// Pressing the prompt
let aimed = null;
canvas.tokens.setTargets = ids => { aimed = [...ids]; };
canvas.scene = scene;
const promptMessage = [...messages.values()].find(m => m.flags?.[MODULE_ID]?.turnPrompt?.key === "moonbeam");
const forgedPrompt = makeMessage({ id: "fp", author: player, flags: { [MODULE_ID]: { turnPrompt: { ...promptMessage.flags[MODULE_ID].turnPrompt } } } });
check("turnPrompt refuses a prompt a player wrote", (await ask("turnPrompt", { messageId: forgedPrompt.id })) === false && useCalls.length === 0);
druid.testUserPermission = user => user.id !== "p2";
check("turnPrompt refuses a player who doesn't own the caster", (await ask("turnPrompt", { messageId: promptMessage.id }, { ...player, id: "p2" })) === false && useCalls.length === 0);
druid.testUserPermission = () => true;
check("a refused prompt targets nothing", aimed === null);
const pressed = await ask("turnPrompt", { messageId: promptMessage.id });
canvas.scene = null;
check("turnPrompt targets the creature on the GM's browser, for animation modules", JSON.stringify(aimed) === JSON.stringify(["tgb"]), JSON.stringify(aimed));
const call = useCalls[0];
check("turnPrompt posts the save card for the creature, spending nothing, at the cast level",
  pressed === true && call?.usage.consume === false && call.usage.spell?.slot === "spell3" && call.usage.concentration.begin === false
  && call.message.data.system.targets[0]?.token === goblinToken.uuid && call.message.data.system.scaling === 1, JSON.stringify(call?.usage));
const { keepQuiet } = await load("scripts/roll-mods/card-rolls.js");
const rsrDialog = { configure: true };
keepQuiet(moonSave, call?.usage, rsrDialog);
const castDialog = { configure: true };
keepQuiet(moonSave, { consume: false }, castDialog);
check("the prompt's use is marked quiet, so a dialog RSR opened for a leveled spell is closed again",
  call?.usage[MODULE_ID]?.quiet === true && call.dialog.configure === false && rsrDialog.configure === false && castDialog.configure === true);
check("a used prompt is marked done and refuses a second press",
  promptMessage.flags[MODULE_ID].turnPrompt.done === true && (await ask("turnPrompt", { messageId: promptMessage.id })) === false && useCalls.length === 1);

const unsent = makeMessage({ id: "us", author: gm, whisper: ["gm"], flags: { [MODULE_ID]: { turnPrompt: { ...promptMessage.flags[MODULE_ID].turnPrompt, done: false } } } });
check("turnPrompt refuses a player the prompt wasn't whispered to", (await ask("turnPrompt", { messageId: unsent.id })) === false && useCalls.length === 1);

// Automatic saves: the GM rolls the creature's save linked to the card, then the damage
await game.settings.set(MODULE_ID, "turnPromptsAutoSaves", true);
const saves = [];
const damageCalls = [];
goblin.rollSavingThrow = async (config, dialog, message) => { saves.push({ config, message }); return []; };
usageCard.getAssociatedActivity = () => ({ ...moonSave, messageSources: {}, type: "save",
  async rollDamage(config, dialog, message) { damageCalls.push(message); return [new DamageRoll("2d10")]; } });
const autoPrompt = makeMessage({ id: "ap", author: gm, whisper: ["gm", "p1"], flags: { [MODULE_ID]: { turnPrompt: { ...promptMessage.flags[MODULE_ID].turnPrompt, done: false } } } });
await ask("turnPrompt", { messageId: autoPrompt.id });
check("automatic saves: the save is rolled against the DC and linked to the card",
  saves[0]?.config.ability === "con" && saves[0].config.target === 14 && saves[0].message.data.system.origin === "usage1", JSON.stringify(saves[0]));
check("automatic saves: damage is rolled from the card for the same creature",
  damageCalls[0]?.data.system.origin === "usage1" && damageCalls[0].data.system.targets[0]?.token === goblinToken.uuid);
usageCard.flags.rsreforged = { quickRoll: true };
const rsrPrompt = makeMessage({ id: "rp", author: gm, whisper: ["gm", "p1"], flags: { [MODULE_ID]: { turnPrompt: { ...promptMessage.flags[MODULE_ID].turnPrompt, done: false } } } });
await ask("turnPrompt", { messageId: rsrPrompt.id });
check("automatic saves: an RSR quick-roll card is left to roll its own damage", damageCalls.length === 1);
await game.settings.set(MODULE_ID, "turnPromptsAutoSaves", false);

// The caster stopped concentrating: the leftover region prompts nothing
druid.concentration = { effects: new Set() };
check("a region whose caster no longer concentrates is ignored", findSources(moonRow, goblinToken, goblin).length === 0);

// Spirit Guardians: within 15 ft, not the caster's side
const cleric = makeActor("cl", "Cleric");
sceneToken("tcl", cleric, 300, 0, 1);
const guardians = spell(cleric, "spirit-guardians", [{ id: "sg", type: "save" }], 3);
concentrate(cleric, guardians);
const sgRow = { key: "spiritGuardians", identifier: "spirit-guardians", find: "emanation", feet: 15 };
check("Spirit Guardians: a hostile creature within 15 ft is found", findSources(sgRow, goblinToken, goblin).some(f => f.caster === cleric));
check("Spirit Guardians: a creature on the caster's side is left out", !findSources(sgRow, allyToken, ally).some(f => f.caster === cleric));
const farGoblin = sceneToken("tfg", makeActor("fg", "Far Goblin"), 800, 0, -1);
check("Spirit Guardians: a creature 20 ft away is left out", !findSources(sgRow, farGoblin, farGoblin.actor).some(f => f.caster === cleric));

// Wall of Fire: in or within 10 ft of the wall
const wizard = makeActor("wz", "Wizard");
const wall = spell(wizard, "wall-of-fire", [{ id: "wf", type: "save" }], 4);
concentrate(wizard, wall);
scene.regions.push({ flags: { dnd5e: { item: wall.uuid } }, tokens: new Set(), polygons: [{ points: [1000, -500, 1001, -500, 1001, 500, 1000, 500] }] });
const wallRow = { key: "wallOfFire", identifier: "wall-of-fire", find: "region", feet: 10 };
const nearToken = sceneToken("tnear", makeActor("nr", "Near"), 700, -50);
const farToken = sceneToken("tfar", makeActor("fr", "Far"), 600, -50);
check("edgeDistance measures to the nearest edge", edgeDistance([0, 0, 10, 0, 10, 10, 0, 10], { x: 5, y: -3 }) === 3);
check("Wall of Fire: a creature 10 ft from the wall is found", findSources(wallRow, nearToken, nearToken.actor).length === 1);
check("Wall of Fire: a creature 15 ft from the wall is not", findSources(wallRow, farToken, farToken.actor).length === 0);

// Activities picked by type, for both PHB editions
const wall3 = { system: { activities: [{ id: "a", type: "save" }, { id: "b", type: "save" }, { id: "c", type: "damage" }] } };
const wall2 = { system: { activities: [{ id: "a", type: "save" }, { id: "b", type: "save" }] } };
check("3.0.0 Wall of Fire rolls its damage activity, 2.2.0 its save's damage", promptActivity(wall3, "damage")?.id === "c" && promptActivity(wall2, "damage")?.id === "a");
const heat = { system: { activities: [{ id: "x", type: "damage", activation: { type: "action" } }, { id: "y", type: "damage", activation: { type: "bonus" } }] } };
check("Reheat is the bonus action damage activity", promptActivity(heat, "reheat")?.id === "y");

// Heroic Warrior: Heroic Inspiration at the start of the Champion's turn
const champion = makeActor("ch", "Champion");
makeItem(champion, "heroic-warrior");
const championToken = sceneToken("tch", champion, 2000, 2000, 1);
champion.update = async data => { champion.system.attributes.inspiration = data["system.attributes.inspiration"]; };
combatants.set("cC", { id: "cC", token: championToken, actor: champion });
combat.combatant = combatants.get("cC");
Hooks.callAll("combatTurnChange", combat, { round: 1, turn: 1, combatantId: "cA" }, { round: 1, turn: 2, combatantId: "cC" });
await tick();
check("Heroic Warrior turns Heroic Inspiration on at the start of the turn", champion.system.attributes.inspiration === true);

/* ---------- 8. self emanations (0.10.1) ---------- */
check("selfEmanationsEnabled is on by default", registry.get(`${MODULE_ID}.selfEmanationsEnabled`)?.default === true);
CONFIG.DND5E.areaTargetTypes = { radius: { template: "emanation" }, cylinder: { template: "circle" } };
let canCreateRegions = true;
CONFIG.Region = { documentClass: { canUserCreate: () => canCreateRegions } };
CONST.REGION_VISIBILITY = { ALWAYS: 2 };
const placed = [];
const postCreated = [];
Hooks.on("dnd5e.postCreateMeasuredTemplate", (activity, regions) => postCreated.push(regions));
const auraScene = { id: "aura", grid: { size: 100, distance: 5, units: "ft" },
  createEmbeddedDocuments: async (type, data) => { placed.push({ type, data }); return data; } };
const casterToken = { id: "tsg", uuid: "Scene.aura.Token.tsg", parent: auraScene, hidden: false,
  _source: { x: 200, y: 300, width: 1, height: 1, shape: 0, level: "L1" } };
const guardiansItem = { name: "Spirit Guardians", uuid: "Actor.cl.Item.sg" };
const emanation = (template, range = "self", token = casterToken) => ({
  uuid: "Actor.cl.Item.sg.Activity.a1", item: guardiansItem, target: { template }, range: { units: range },
  getUsageToken: () => token, getRollData: () => ({ item: { level: 4 } })
});
const placement = () => ({ color: "#f00", shapes: [{ type: "emanation", size: 15 }] });
const preCreate = activity => Hooks.call("dnd5e.preCreateMeasuredTemplate", activity, placement());
canvas.scene = auraScene;

check("a Self emanation skips dnd5e's placement", preCreate(emanation({ type: "radius" })) === false);
await tick();
const region = placed[0]?.data[0];
check("its region is attached to the caster's token with a 15 ft radius",
  placed[0]?.type === "Region" && region.attachment.token === "tsg" && region.shapes[0].radius === 300
  && region.shapes[0].base.x === 200 && region.shapes[0].base.type === "token" && region.levels[0] === "L1", JSON.stringify(region));
check("its region keeps dnd5e's flags, so turn prompts find it",
  region?.flags.dnd5e.item === guardiansItem.uuid && region.flags.dnd5e.activity === "Actor.cl.Item.sg.Activity.a1"
  && region.flags.dnd5e.origin === casterToken.uuid && region.flags.dnd5e.spellLevel === 4 && region.restriction.enabled === true);
check("dnd5e's post create hook still fires", postCreated[0]?.[0] === region);
check("a Stationary emanation is left to dnd5e", preCreate(emanation({ type: "radius", stationary: true })) === true);
check("an emanation with a range is left to dnd5e", preCreate(emanation({ type: "radius" }, "ft")) === true);
check("a cylinder is left to dnd5e", preCreate(emanation({ type: "cylinder" })) === true);
check("a caster on another scene is left to dnd5e", preCreate(emanation({ type: "radius" }, "self", { ...casterToken, parent: {} })) === true);
canCreateRegions = false;
check("a user who can't create regions is left to dnd5e", preCreate(emanation({ type: "radius" })) === true);
canCreateRegions = true;
await game.settings.set(MODULE_ID, "selfEmanationsEnabled", false);
check("with the setting off, dnd5e places it", preCreate(emanation({ type: "radius" })) === true);
await game.settings.set(MODULE_ID, "selfEmanationsEnabled", true);
await tick();
check("only the one Self emanation was created", placed.length === 1);
canvas.scene = null;

/* ---------- 9. concentration regions (0.10.2) ---------- */
check("concentrationRegions is on by default", registry.get(`${MODULE_ID}.concentrationRegions`)?.default === true);
const removed = [];
const regionScene = (id, regions) => ({ id, regions, tokens: [], deleteEmbeddedDocuments: async (type, ids) => { removed.push({ scene: id, type, ids }); } });
const placedRegion = (id, item, origin) => ({ id, flags: { dnd5e: { item, origin } } });
const savedScenes = game.scenes;
game.scenes = [
  regionScene("sa", [
    placedRegion("mine", moonbeam.uuid, druidToken.uuid),
    placedRegion("theirs", "Actor.al.Item.other", allyToken.uuid),
    { id: "plain", flags: {} },
    placedRegion("stolen", moonbeam.uuid, allyToken.uuid)
  ]),
  regionScene("sb", [placedRegion("far", moonbeam.uuid, "Scene.gone.Token.x")]),
  regionScene("sc", [{ id: "none", flags: {} }, placedRegion("orphan", "Actor.al.Item.other", undefined)])
];
const concentrationEffect = (flag = { id: moonbeam.id, uuid: moonbeam.uuid }, statuses = ["concentrating"]) =>
  flagged({ documentName: "ActiveEffect", uuid: "Actor.druid.ActiveEffect.conc", parent: druid, statuses: new Set(statuses), flags: { dnd5e: { item: flag } } });
const dropped = async effect => { Hooks.callAll("deleteActiveEffect", effect, {}, "gm"); await tick(); };

await dropped(concentrationEffect());
check("ending concentration deletes that spell's regions on every scene",
  removed.length === 2 && removed[0].scene === "sa" && removed[1].scene === "sb" && removed[0].type === "Region", JSON.stringify(removed));
check("it keeps another caster's region, a region with no spell and a region placed from another actor's token",
  removed[0].ids.length === 1 && removed[0].ids[0] === "mine" && removed[1].ids[0] === "far");

removed.length = 0;
await dropped(concentrationEffect({ id: moonbeam.id }));
check("an effect saved without the item's uuid is matched through the actor's item", removed.length === 2);

removed.length = 0;
await dropped(concentrationEffect({ id: "other", uuid: "Actor.al.Item.other" }));
check("an effect naming another actor's item deletes nothing", removed.length === 0, JSON.stringify(removed));

removed.length = 0;
await dropped(concentrationEffect(undefined, ["prone"]));
check("an effect that isn't concentration deletes nothing", removed.length === 0);

const second = concentrationEffect();
druid.effects = [second];
await dropped(concentrationEffect());
check("a second concentration on the same spell keeps the regions", removed.length === 0);
druid.effects = [];

await game.settings.set(MODULE_ID, "concentrationRegions", false);
await dropped(concentrationEffect());
check("with the setting off, nothing is deleted", removed.length === 0);
await game.settings.set(MODULE_ID, "concentrationRegions", true);

game.users.activeGM = { isSelf: false };
await dropped(concentrationEffect());
check("a client that isn't the active GM deletes nothing", removed.length === 0);
game.users.activeGM = gm;
game.scenes = savedScenes;

/* ---------- 10. initiative groups (0.11.0) ---------- */
const groupsApi = await load("scripts/roll-mods/initiative-groups.js");
const { ownTurn } = await load("scripts/roll-mods/damage-bonus.js");
check("initiativeGroupsEnabled is on by default", registry.get(`${MODULE_ID}.initiativeGroupsEnabled`)?.default === true);
registry.set("dnd5e.initiativeDexTiebreaker", { default: false });
check("averaged initiative rounds to the nearest whole number and skips unrolled members",
  groupsApi.averaged([12, 15, null]) === 14 && groupsApi.averaged([12, 15, 16]) === 14 && groupsApi.averaged([null]) === null);
await game.settings.set("dnd5e", "initiativeDexTiebreaker", true);
check("with dnd5e's Dex tiebreaker on, the highest member's decimal is kept", groupsApi.averaged([14.12, 15.03]) === 15.12);
await game.settings.set("dnd5e", "initiativeDexTiebreaker", false);

// A combat the way core and dnd5e prepare it: members point at their group and carry its initiative
function groupCombat(started = true) {
  const groups = [];
  const all = [];
  const fight = {
    id: `gc${Math.random()}`, started, round: 1, turn: 0, settings: {}, groups, turns: all,
    combatants: Object.assign(all, { get: id => all.find(each => each.id === id) }),
    calls: [],
    async createEmbeddedDocuments(type, data) {
      this.calls.push({ type, data });
      return data.map(each => {
        const made = { id: `g${groups.length + 1}`, members: new Set(), ...each, async update(change) { Object.assign(this, change); } };
        groups.push(made);
        return made;
      });
    },
    async updateEmbeddedDocuments(type, updates) {
      this.calls.push({ type, updates });
      for (const change of updates) {
        const member = all.find(each => each.id === change._id);
        if ("group" in change) member.group = groups.find(each => each.id === change.group) ?? null;
        if ("initiative" in change) member.initiative = change.initiative;
        for (const [key, value] of Object.entries(change)) if (key.startsWith("flags.")) setProperty(member, key, value);
      }
    },
    async deleteEmbeddedDocuments(type, ids) {
      this.calls.push({ type, ids });
      for (const id of ids) groups.splice(groups.findIndex(each => each.id === id), 1);
    }
  };
  fight.add = (id, name, initiative = null, group = null) => {
    const member = { id, name, initiative, group, flags: {}, isDefeated: false, actor: makeActor(`act-${id}`, name), token: null, parent: fight };
    all.push(member);
    return member;
  };
  return fight;
}
const ours = (id, extra = {}) => ({ id, name: id, initiative: 15, flags: { [MODULE_ID]: { group: true } }, ...extra });

// One turn per group
const turnFight = groupCombat();
const g1 = ours("g1");
const g2 = ours("g2");
turnFight.add("a", "A", 15, g1);
turnFight.add("b", "B", 15, g1);
turnFight.add("x", "X", 12);
turnFight.add("d", "D", 9, g2);
turnFight.add("e", "E", 9, g2);
const step = (turn, data, direction = 1, isTurn = true) => {
  turnFight.turn = turn;
  const update = { round: 1, ...data };
  groupsApi.skipGroup(turnFight, update, { direction }, isTurn);
  return update;
};
check("Next Turn on a group skips its other members", step(0, { turn: 1 }).turn === 2);
check("Next Turn into a group lands on its first member", step(2, { turn: 3 }).turn === 3);
let captureRounds = false;
const roundsFired = [];
Hooks.on("combatRound", (combat, data) => { if (captureRounds) roundsFired.push(data.round); });
captureRounds = true;
const wrapped = step(3, { turn: 4 });
captureRounds = false;
check("Next Turn on the last group starts the next round", wrapped.turn === 0 && wrapped.round === 2);
check("a group that ends the round fires combatRound once, since core's nextRound never ran (N30)", roundsFired.join() === "2", roundsFired.join());
check("Previous Turn into a group goes back to its first member", step(2, { turn: 1 }, -1).turn === 0);
check("Previous Round into a group at the end goes to its first member", step(0, { turn: 4 }, -1, false).turn === 3);
turnFight.settings.skipDefeated = true;
turnFight.turns[2].isDefeated = true;
check("Skip Defeated still applies after a group", step(0, { turn: 1 }).turn === 3);
turnFight.turns[2].isDefeated = false;
turnFight.settings.skipDefeated = false;
const foreign = { id: "gf", flags: {} };
turnFight.turns[0].group = foreign;
turnFight.turns[1].group = foreign;
check("a group another module made is left alone", step(0, { turn: 1 }).turn === 1);
turnFight.turns[0].group = g1;
turnFight.turns[1].group = g1;
await game.settings.set(MODULE_ID, "initiativeGroupsEnabled", false);
check("with the setting off, every combatant keeps its own turn", step(0, { turn: 1 }).turn === 1);
await game.settings.set(MODULE_ID, "initiativeGroupsEnabled", true);

// Effects that end on a group mate's turn: core only checks the current combatant, so the GM ends them
CONFIG.ActiveEffect = { expiryAction: "delete" };
const timed = (combatantId, expiry, remaining) => ({ start: { combat: turnFight.id, combatant: combatantId }, duration: { expiry, remaining },
  updateDuration() { return { remaining }; }, deleted: false, async delete() { this.deleted = true; } });
const mateStart = timed("b", "turnStart", 0);
const mateRunning = timed("b", "turnStart", 2);
const leaderStart = timed("a", "turnStart", 0);
const mateEnd = timed("e", "turnEnd", 0);
turnFight.turns[1].actor.effects = [mateStart, mateRunning];
turnFight.turns[0].actor.effects = [leaderStart];
turnFight.turns[4].actor.effects = [mateEnd];
turnFight.turn = 0;
turnFight.combatant = turnFight.turns[0];
turnFight.round = 2;
Hooks.callAll("combatTurnChange", turnFight, { round: 1, turn: 3, combatantId: "d" }, { round: 2, turn: 0, combatantId: "a" });
await tick();
check("a group mate's turn start effect ends when the group's turn starts, a running one stays",
  mateStart.deleted && !mateRunning.deleted && !leaderStart.deleted);
check("a group mate's turn end effect ends when the group's turn ends", mateEnd.deleted);
turnFight.round = 1;

// Group mates count as on their own turn for once-per-turn features
turnFight.turn = 0;
turnFight.combatant = turnFight.turns[0];
game.combats.push(turnFight);
check("a group mate is on its own turn, a creature outside the group is not",
  ownTurn(turnFight.turns[1].actor) === true && ownTurn(turnFight.turns[2].actor) === false);
// N4: the same creature left in a second started combat, where it is acting
const outsider = turnFight.turns[2];
game.combats.push({ id: "n4", started: true, round: 3, turn: 0, combatants: [outsider], combatant: outsider });
check("N4: a creature in two started combats is on its turn when either one says so", ownTurn(outsider.actor) === true);
{
  const { currentTurnKey } = await load("scripts/roll-mods/damage-bonus.js");
  check("N4: its once-per-turn key comes from the combat where it acts", currentTurnKey(outsider.actor)?.startsWith("n4.3."), currentTurnKey(outsider.actor));
}
game.combats.length = 0;

// N3: a move core refuses outright leaves no push flags behind
{
  const { pushBack } = await load("scripts/roll-mods/modifiers/weapon-masteries.js");
  const stuck = flagged({ uuid: "Scene.n3.Token.stuck", documentName: "Token", name: "Goblin", x: 600, y: 0, flags: {}, writes: [],
    async move(waypoint) { await this.update(Object.fromEntries(Object.entries(waypoint).filter(([k]) => k.startsWith("flags.")))); return false; },
    async update(data) { this.writes.push(data); for (const [k, v] of Object.entries(data)) setProperty(this, k, v); this._source = { x: this.x, y: this.y, flags: this.flags }; } });
  stuck.flags[MODULE_ID] = { pushedFrom: { x: 500, y: 0 }, pushedTo: { x: 600, y: 0 } };
  stuck._source = { x: 600, y: 0, flags: stuck.flags };
  docs.set(stuck.uuid, stuck);
  const back = await pushBack(stuck.uuid, { x: 500, y: 0 });
  check("N3: a refused move puts the push flags back as they were", back === false && stuck.x === 600
    && stuck.flags[MODULE_ID].pushedFrom?.x === 500 && stuck.flags[MODULE_ID].pushedTo?.x === 600, JSON.stringify(stuck.writes));
  docs.delete(stuck.uuid);
}

// A stand-in for libWrapper's WRAPPER: the path is read when registered, `wrapped` keeps the caller's `this`
globalThis.libWrapper = {
  registered: [],
  register(pkg, target, fn, type) {
    const parts = target.split(".");
    const key = parts.pop();
    const holder = parts.reduce((at, part) => at?.[part], globalThis);
    const original = holder[key];
    if (this.registered.some(each => each.target === target && each.holder === holder)) throw new Error(`already wrapped: ${target}`);
    this.registered.push({ pkg, target, type, holder });
    holder[key] = function(...args) { return fn.call(this, (...inner) => original.apply(this, inner), ...args); };
  }
};

// Ties: dnd5e sorts by name, which would split a mixed group
CONFIG.Combat = { documentClass: class { _sortCombatants(a, b) { return (b.initiative - a.initiative) || a.name.localeCompare(b.name); } } };
groupsApi.wrapSort();
const tied = ours("gt");
const unit = (id, name, group) => ({ id, name, initiative: 15, group });
const zed = unit("z", "Zed", tied);
const bob = unit("bb", "Bob", tied);
tied.activeCombatant = bob;
const order = [zed, unit("m", "Mmm"), bob, unit("aa", "Aaa")].sort(CONFIG.Combat.documentClass.prototype._sortCombatants).map(each => each.name);
check("a tied group stays together, placed by its leader", order.join(",") === "Aaa,Bob,Zed,Mmm", order.join(","));
check("the sort is wrapped through libWrapper as a WRAPPER for this module",
  libWrapper.registered.some(each => each.target === "CONFIG.Combat.documentClass.prototype._sortCombatants" && each.pkg === MODULE_ID && each.type === "WRAPPER"));
await game.settings.set(MODULE_ID, "initiativeGroupsEnabled", false);
const plainOrder = [zed, unit("m", "Mmm"), bob, unit("aa", "Aaa")].sort(CONFIG.Combat.documentClass.prototype._sortCombatants).map(each => each.name);
check("with Initiative Groups off, members sort like any others (N1)", plainOrder.join(",") === "Aaa,Bob,Mmm,Zed", plainOrder.join(","));
await game.settings.set(MODULE_ID, "initiativeGroupsEnabled", true);
// N27: dnd5e's own setting is read live, since only our settings empty the cache
store.set("dnd5e.initiativeDexTiebreaker", false);
const flat = groupsApi.averaged([14.2, 10.5]);
store.set("dnd5e.initiativeDexTiebreaker", true);
const fractional = groupsApi.averaged([14.2, 10.5]);
store.delete("dnd5e.initiativeDexTiebreaker");
check("averaged() follows a change to dnd5e's tiebreaker setting without a reload (N27)", flat === 12 && fractional === 12.5, `${flat} ${fractional}`);

// Making and changing groups
const makeFight = groupCombat(false);
const [ma, mb, mc] = [makeFight.add("ma", "Orc", 12), makeFight.add("mb", "Wolf", 15), makeFight.add("mc", "Pet")];
const made = await groupsApi.createGroup(makeFight, [ma, mb, mc]);
check("Create group averages the rolls it has onto every member",
  made?.name === "Group 1" && made.initiative === 14 && [ma, mb, mc].every(each => each.group === made && each.initiative === 14), JSON.stringify(made));
const late = makeFight.add("md", "Late Wolf", 20);
await groupsApi.addToGroup(makeFight, [late], made);
check("before combat starts, joining averages again", made.initiative === 16 && late.initiative === 16 && ma.initiative === 16);
makeFight.started = true;
const later = makeFight.add("me", "Later Wolf", 3);
await groupsApi.addToGroup(makeFight, [later], made);
check("after combat starts, a newcomer takes the group's value", made.initiative === 16 && later.initiative === 16);
// F6: dnd5e blanks the group's value when a member updates without one (a defeated toggle)
made.initiative = null;
const blanked = makeFight.add("mf", "Blank Wolf", 2);
await groupsApi.addToGroup(makeFight, [blanked], made);
check("F6: with the group's value blanked, a newcomer still takes the members' value and the group gets it back",
  blanked.initiative === 16 && made.initiative === 16 && ma.initiative === 16, `${blanked.initiative} ${made.initiative}`);
await groupsApi.leaveGroup(makeFight, [blanked]);
await groupsApi.leaveGroup(makeFight, [later]);
check("leaving a group gives back the combatant's own roll", later.group === null && later.initiative === 3 && made.initiative === 16);
const pair = await groupsApi.createGroup(makeFight, [ma, mb]);
check("a member can move to a new group with its own roll, which gets the next free name",
  pair?.name === "Group 2" && ma.group === pair && pair.initiative === 14 && made.initiative === 20, `${pair?.initiative} ${made.initiative}`);
await groupsApi.leaveGroup(makeFight, [mb]);
check("a group left with one member is deleted, and the member goes back to its own turn",
  ma.group === null && ma.initiative === 12 && mb.initiative === 15 && !makeFight.groups.includes(pair) && makeFight.groups.includes(made));
const rolledFight = groupCombat(true);
const rolled = [rolledFight.add("r1", "Ogre", 10), rolledFight.add("r2", "Troll", 14), rolledFight.add("r3", "Hag", 18)];
const trio = await groupsApi.createGroup(rolledFight, rolled);
await groupsApi.leaveGroup(rolledFight, [rolled[2]]);
check("ungrouping one of three gives it back its roll and averages the other two again",
  trio.initiative === 12 && rolled[2].initiative === 18 && rolled[2].group === null && rolled[0].initiative === 12 && rolled[1].initiative === 12,
  `${trio.initiative} ${rolled.map(r => r.initiative)}`);

// Roll NPCs on a group made before anyone rolled: dnd5e rolls the nominated member and copies it onto the group only
const npcFight = groupCombat(false);
const npcs = [npcFight.add("n1", "Goblin A"), npcFight.add("n2", "Goblin B"), npcFight.add("n3", "Goblin C")];
const lone = npcFight.add("n4", "Ogre");
const mob = await groupsApi.createGroup(npcFight, npcs);
check("a group made before anyone rolled has no value", mob.initiative === null && npcs.every(each => each.initiative === null));
const dnd5eRolls = (member, value, userId = "gm", options = { turnEvents: false }) => {
  member.initiative = value;
  mob.initiative = value;
  Hooks.callAll("updateCombatant", member, { initiative: value }, options, userId);
  return tick();
};
npcFight.calls.length = 0;
await dnd5eRolls(npcs[0], 17);
check("Roll NPCs on a group gives every member the rolled value", npcs.every(each => each.initiative === 17) && lone.initiative === null,
  npcs.map(each => each.initiative).join(","));
const shared = npcFight.calls.find(call => call.type === "Combatant");
check("only the members that were behind are written", shared?.updates.length === 2 && !shared.updates.some(change => change._id === "n1"));
npcFight.calls.length = 0;
await dnd5eRolls(npcs[2], 9);
check("rolling a different member's own row moves the whole group", npcs.every(each => each.initiative === 9));
npcFight.calls.length = 0;
await dnd5eRolls(npcs[1], 9);
check("a roll the members already hold writes nothing", npcFight.calls.length === 0);
await dnd5eRolls(npcs[0], 4, "gm", { turnEvents: false, "crowleys-qol.sync": true });
check("our own member updates are not copied again", npcs[1].initiative === 9 && npcs[2].initiative === 9);
await dnd5eRolls(npcs[0], 6, "p1");
check("another user's roll is left to that user's client", npcs[1].initiative === 9);
game.user = player;
await dnd5eRolls(npcs[0], 7);
game.user = gm;
check("a player's client copies nothing", npcs[1].initiative === 9);
await game.settings.set(MODULE_ID, "initiativeGroupsEnabled", false);
await dnd5eRolls(npcs[0], 8);
check("with the setting off a roll isn't copied", npcs[1].initiative === 9);
await game.settings.set(MODULE_ID, "initiativeGroupsEnabled", true);
await dnd5eRolls(npcs[0], 5);
check("with the setting back on it copies again", npcs.every(each => each.initiative === 5));
lone.initiative = 11;
Hooks.callAll("updateCombatant", lone, { initiative: 11 }, { turnEvents: false }, "gm");
await tick();
check("a combatant outside any group is left alone", npcs.every(each => each.initiative === 5));

// The tracker: Mark, Create and Add for the GM only
const trackerFight = groupCombat(false);
const [ta, tb] = [trackerFight.add("ta", "Bandit", 10), trackerFight.add("tb", "Bandit Captain", 14)];
trackerFight.add("tc", "Guard", 8, null);
function trackerHtml() {
  const root = document.createElement("section");
  root.innerHTML = `<div class="encounter-controls"><div class="control-buttons left flexrow"></div></div>
    <ol class="combat-tracker">${trackerFight.turns.map(each => `<li class="combatant" data-combatant-id="${each.id}">
      <div class="combatant-controls"><div class="token-effects"></div></div></li>`).join("")}
    ${trackerFight.groups.map(group => `<li class="combatant combatant-group" data-group-key="${group.id}">
      <div class="group-header"><div class="token-name"><strong class="name">dnd5e's name</strong></div></div></li>`).join("")}</ol>`;
  document.body.append(root);
  return root;
}
const trackerApp = { viewed: trackerFight };
let redraws = 0;
ui.combat = { viewed: trackerFight, render() { redraws++; } };
let trackerRoot = trackerHtml();
Hooks.callAll("renderCombatTracker", trackerApp, trackerRoot);
check("the tracker gets a Mark button on each row and Create and Add next to Roll All",
  trackerRoot.querySelectorAll(".crowleys-qol-group-mark").length === 3
  && trackerRoot.querySelector(".control-buttons .crowleys-qol-group-create") && trackerRoot.querySelector(".control-buttons .crowleys-qol-group-add"));
Hooks.callAll("renderCombatTracker", trackerApp, trackerRoot);
check("drawing the tracker twice adds nothing twice", trackerRoot.querySelectorAll(".crowleys-qol-group-mark").length === 3);
const rowMark = id => trackerRoot.querySelector(`[data-combatant-id="${id}"] .crowleys-qol-group-mark`);
click(rowMark("ta"));
click(trackerRoot.querySelector(".crowleys-qol-group-create"));
await tick();
check("Create with one marked combatant warns and makes nothing", trackerFight.groups.length === 0 && notes.some(([, m]) => m.includes("at least two")));
click(rowMark("tb"));
trackerRoot.remove();
trackerRoot = trackerHtml();
Hooks.callAll("renderCombatTracker", trackerApp, trackerRoot);
check("marked rows show the Mark button lit", rowMark("ta").classList.contains("active") && rowMark("tb").classList.contains("active") && !rowMark("tc").classList.contains("active"));
click(trackerRoot.querySelector(".crowleys-qol-group-create"));
await tick();
check("Create groups the marked combatants", trackerFight.groups.length === 1 && ta.group === trackerFight.groups[0] && tb.group === ta.group && ta.initiative === 12);
trackerRoot.remove();
trackerRoot = trackerHtml();
Hooks.callAll("renderCombatTracker", trackerApp, trackerRoot);
check("a grouped row's button takes it out of the group", rowMark("ta").classList.contains("fa-object-ungroup") && rowMark("tc").classList.contains("fa-tag"));
const groupHeader = trackerRoot.querySelector(".combatant-group .group-header");
check("our group's row shows its own name with a rename button",
  groupHeader?.querySelector(".crowleys-qol-group-title .name")?.textContent === "Group 1" && groupHeader.querySelector(".crowleys-qol-group-rename"));
Hooks.callAll("renderCombatTracker", trackerApp, trackerRoot);
check("drawing again adds no second rename button", trackerRoot.querySelectorAll(".crowleys-qol-group-rename").length === 1);
let promptContent = "";
foundry.applications.api.DialogV2.prompt = async ({ content }) => { promptContent = content; return "  Bandits  "; };
click(groupHeader.querySelector(".crowleys-qol-group-rename"));
await tick();
check("rename asks with the current name and saves the new one", trackerFight.groups[0].name === "Bandits" && promptContent.includes('value="Group 1"'), promptContent);
foundry.applications.api.DialogV2.prompt = async () => null;
click(groupHeader.querySelector(".crowleys-qol-group-rename"));
await tick();
check("closing the rename box keeps the name", trackerFight.groups[0].name === "Bandits");
click(rowMark("tc"));
foundry.applications.api.DialogV2.wait = async () => trackerFight.groups[0].id;
click(trackerRoot.querySelector(".crowleys-qol-group-add"));
await tick();
check("Add asks which group and adds the marked combatants", trackerFight.turns[2].group === trackerFight.groups[0]);
foundry.applications.api.DialogV2.wait = async () => null;
click(rowMark("ta"));
await tick();
check("clicking a member's button takes it out of the group", ta.group === null && tb.group === trackerFight.groups[0]);
trackerRoot.remove();
game.user = player;
trackerRoot = trackerHtml();
Hooks.callAll("renderCombatTracker", trackerApp, trackerRoot);
check("players get no group buttons", !trackerRoot.querySelector(".crowleys-qol-group-mark") && !trackerRoot.querySelector(".crowleys-qol-group-create"));
game.user = gm;
trackerRoot.remove();
ui.combat = undefined;

// Turn prompts cover the whole group with one prompt
const goblin2 = makeActor("gb2", "Goblin Two");
const goblin2Token = sceneToken("tgb2", goblin2, 100, 100, -1);
moonRegion.tokens.add(goblin2Token);
concentrate(druid, moonbeam, 1);
const pack = ours("gp");
const packFight = {
  id: "cbg", started: true, round: 1, turn: 2,
  combatants: new Map([
    ["p1", { id: "p1", token: goblinToken, actor: goblin, group: pack }],
    ["p2", { id: "p2", token: goblin2Token, actor: goblin2, group: pack }],
    ["pa", { id: "pa", token: allyToken, actor: ally }]
  ])
};
packFight.turns = [...packFight.combatants.values()];
packFight.combatant = packFight.combatants.get("pa");
const promptsBefore = promptCount();
Hooks.callAll("combatTurnChange", packFight, { round: 1, turn: 0, combatantId: "p1" }, { round: 1, turn: 2, combatantId: "pa" });
await tick();
recordCreated();
const packPrompts = created.filter(data => data.flags?.[MODULE_ID]?.turnPrompt?.combat === "cbg" && data.flags[MODULE_ID].turnPrompt.key === "moonbeam");
const packData = packPrompts[0]?.flags[MODULE_ID].turnPrompt;
check("a group ending its turn in Moonbeam gets one prompt naming every member",
  promptCount() > promptsBefore && packPrompts.length === 1 && packData.targets.length === 2
  && packPrompts[0].content.includes("Goblin, Goblin Two end their turn in Druid"), packPrompts[0]?.content);
const packMessage = [...messages.values()].find(m => m.flags?.[MODULE_ID]?.turnPrompt?.combat === "cbg" && m.flags[MODULE_ID].turnPrompt.key === "moonbeam");
await game.settings.set(MODULE_ID, "turnPromptsAutoSaves", true);
saves.length = 0;
goblin2.rollSavingThrow = async (config, dialog, message) => { saves.push({ config, message, who: "two" }); return []; };
delete usageCard.flags.rsreforged;
const callsBefore = useCalls.length;
await ask("turnPrompt", { messageId: packMessage.id });
const packCall = useCalls[callsBefore];
check("pressing it posts one save card targeting the whole group",
  packCall?.message.data.system.targets.map(t => t.token).join(",") === `${goblinToken.uuid},${goblin2Token.uuid}`);
check("automatic saves roll a save for each member", saves.length === 2 && saves.some(s => s.who === "two"));
await game.settings.set(MODULE_ID, "turnPromptsAutoSaves", false);
druid.concentration = { effects: new Set() };

/* ---------- 11. prompts at 0 hit points (0.10.3) ---------- */
await load("scripts/roll-mods/damage-prompts.js");
check("dropPrompt and dropReport GM queries registered", queries.includes("dropPrompt") && queries.includes("dropReport"));
check("dropPrompts default ticks every feature", registry.get(`${MODULE_ID}.dropPrompts`)?.default.length === 11);
const dropCount = () => created.filter(data => data.flags?.[MODULE_ID]?.dropPrompt).length;
const dropMessage = key => [...messages.values()].reverse().find(m => m.flags?.[MODULE_ID]?.dropPrompt?.key === key);
function hurtable(actor, value, max = value) {
  actor.system.attributes.hp = { value, max, temp: 0 };
  actor.update = async data => { for (const [k, v] of Object.entries(data)) setProperty(actor, k, v); };
  return actor;
}
// The three hooks dnd5e's applyDamage fires, with the same options object
async function applyDamage(actor, amount, types = ["slashing"], options = {}) {
  const hp = actor.system.attributes.hp;
  Hooks.call("dnd5e.calculateDamage", actor, types.map(type => ({ value: amount / types.length, type })), options);
  Hooks.call("dnd5e.preApplyDamage", actor, amount, {}, options);
  hp.value = Math.max(0, hp.value - amount);
  Hooks.callAll("dnd5e.applyDamage", actor, amount, options);
  await tick();
}

const zombie = hurtable(makeActor("zb", "Zombie"), 10, 22);
zombie.token = sceneToken("tzb", zombie, 4000, 0, -1);
const fortitudeItem = makeItem(zombie, "undead-fortitude");
docs.set(fortitudeItem.uuid, fortitudeItem);
await applyDamage(zombie, 12);
const fortitude = dropMessage("undeadFortitude");
check("Undead Fortitude: dropping to 0 whispers the GM a save prompt at DC 5 plus the damage",
  fortitude?.flags[MODULE_ID].dropPrompt.dc === 17 && fortitude.whisper.includes("gm") && fortitude.content.includes("crowleys-qol-drop-prompt"), fortitude?.content);
const dropsBefore = dropCount();
hurtable(zombie, 10, 22);
await applyDamage(zombie, 12, ["radiant"]);
check("Undead Fortitude: radiant damage prompts nothing", dropCount() === dropsBefore);
const critCard = makeMessage({ id: "crit", type: "damage", rolls: [Object.assign(new DamageRoll("2d6"), { options: { isCritical: true } })] });
hurtable(zombie, 10, 22);
await applyDamage(zombie, 12, ["slashing"], { origin: critCard });
check("Undead Fortitude: a Critical Hit prompts nothing", dropCount() === dropsBefore);
hurtable(zombie, 20, 22);
await applyDamage(zombie, 5);
check("damage that leaves hit points prompts nothing", dropCount() === dropsBefore);

zombie.system.attributes.hp.value = 0;
const forgedDrop = makeMessage({ id: "fd", author: player, whisper: ["gm", "p1"], flags: { [MODULE_ID]: { dropPrompt: { ...fortitude.flags[MODULE_ID].dropPrompt } } } });
check("dropPrompt refuses a prompt a player wrote", (await ask("dropPrompt", { messageId: forgedDrop.id })) === false);
zombie.testUserPermission = user => user.isGM;
check("dropPrompt refuses a player who doesn't own the creature", (await ask("dropPrompt", { messageId: fortitude.id })) === false);
const zombieSaves = [];
zombie.rollSavingThrow = async config => { zombieSaves.push(config); return [{ total: 18, isSuccess: true }]; };
check("dropPrompt: the GM's browser rolls the Constitution save and sets 1 hit point on a success",
  (await ask("dropPrompt", { messageId: fortitude.id }, gm)) === true && zombieSaves[0]?.ability === "con" && zombieSaves[0].target === 17
  && zombie.system.attributes.hp.value === 1 && fortitude.flags[MODULE_ID].dropPrompt.done === true, JSON.stringify(zombieSaves));
check("a used drop prompt refuses a second press", (await ask("dropPrompt", { messageId: fortitude.id }, gm)) === false);
const healed = makeMessage({ id: "hl", author: gm, whisper: ["gm"], flags: { [MODULE_ID]: { dropPrompt: { ...fortitude.flags[MODULE_ID].dropPrompt, done: false } } } });
check("dropPrompt refuses once the creature is above 0 hit points", (await ask("dropPrompt", { messageId: healed.id }, gm)) === false && zombieSaves.length === 1);

// Death Burst: the save card aimed at creatures within 5 ft
const mephit = hurtable(makeActor("mp", "Magma Mephit"), 8);
mephit.token = sceneToken("tmp", mephit, 6000, 0, -1);
const nextTo = sceneToken("tnx", makeActor("nx", "Next To"), 6100, 0, 1);
sceneToken("tfa", makeActor("fa", "Far Away"), 6400, 0, 1);
const burstCalls = [];
const burst = { id: "db", type: "save", target: { template: { size: "5" } },
  async use(usage, dialog, message) { burstCalls.push({ usage, dialog, message }); return { message: makeMessage({ id: "burstcard", type: "usage" }) }; } };
const burstItem = makeItem(mephit, "death-burst", { activities: [burst] });
docs.set(burstItem.uuid, burstItem);
await applyDamage(mephit, 9);
const burstPrompt = dropMessage("deathBurst");
check("Death Burst: dropping to 0 whispers the GM a prompt", !!burstPrompt);
await ask("dropPrompt", { messageId: burstPrompt?.id }, gm);
const burstTargets = burstCalls[0]?.message.data.system.targets.map(t => t.token) ?? [];
check("Death Burst: the save card is posted quietly, spending nothing, at creatures within 5 ft",
  burstCalls[0]?.usage.consume === false && burstCalls[0].usage[MODULE_ID]?.quiet === true && burstCalls[0].dialog.configure === false
  && burstTargets.length === 1 && burstTargets[0] === nextTo.uuid, JSON.stringify(burstTargets));

// Relentless Rage: only while raging, for the barbarian's player
const barbarian = hurtable(makeActor("bb", "Barbarian"), 6, 50);
barbarian.token = sceneToken("tbb", barbarian, 8000, 0, 1);
barbarian.classes = { barbarian: { system: { levels: 5 } } };
const relentless = makeItem(barbarian, "relentless-rage", { activities: [{ id: "rs", type: "save", save: { dc: { value: 15 } } }], uses: { max: 20, spent: 1 } });
docs.set(relentless.uuid, relentless);
relentless.update = async data => { for (const [k, v] of Object.entries(data)) setProperty(relentless, k, v); };
const rageItem = Object.assign(makeItem(barbarian, "rage"), { documentName: "Item" });
const rageEffect = { parent: rageItem, disabled: false, flags: {} };
let count = dropCount();
await applyDamage(barbarian, 8);
check("Relentless Rage: no prompt when not raging", dropCount() === count);
barbarian.effects = [rageEffect];
hurtable(barbarian, 6, 50);
await applyDamage(barbarian, 80);
check("Relentless Rage: no prompt when the leftover damage kills outright", dropCount() === count);
hurtable(barbarian, 6, 50);
game.users.get = id => [gm, player].find(user => user.id === id);
game.user = player;
const rageReport = applyDamage(barbarian, 8);
// The GM's browser sees the player's hit point update before the report arrives
Hooks.callAll("updateActor", barbarian, { system: { attributes: { hp: { value: 0 } } } }, { dnd5e: { hp: { value: 6, temp: 0 } } }, "p1");
await rageReport;
game.user = gm;
delete game.users.get;
const ragePrompt = dropMessage("relentlessRage");
check("Relentless Rage: damage applied on the player's browser reaches the GM and whispers both",
  ragePrompt?.whisper.includes("p1") && ragePrompt.whisper.includes("gm") && ragePrompt.flags[MODULE_ID].dropPrompt.dc === 15, ragePrompt?.content);
const rageSaves = [];
barbarian.rollSavingThrow = async config => { rageSaves.push(config); return [{ total: 16, isSuccess: true }]; };
check("Relentless Rage: the player's press rolls DC 15, spends a use and sets twice the Barbarian level",
  (await ask("dropPrompt", { messageId: ragePrompt?.id })) === true && rageSaves[0]?.target === 15
  && relentless.system.uses.spent === 2 && barbarian.system.attributes.hp.value === 10, JSON.stringify(rageSaves));
check("dropReport refuses a creature above 0 hit points", (await ask("dropReport", { actorUuid: barbarian.uuid, amount: 5 })) === false);
barbarian.testUserPermission = user => user.isGM;
barbarian.system.attributes.hp.value = 0;
check("dropReport refuses a player who doesn't own the creature", (await ask("dropReport", { actorUuid: barbarian.uuid, amount: 5 })) === false);
barbarian.testUserPermission = () => true;

await game.settings.set(MODULE_ID, "dropPrompts", []);
count = dropCount();
hurtable(zombie, 10, 22);
await applyDamage(zombie, 12);
check("with every drop prompt unticked, nothing is posted", dropCount() === count);
await game.settings.set(MODULE_ID, "dropPrompts", ["undeadFortitude", "deathBurst", "relentlessRage", "strengthOfTheGrave", "unholyResuscitation"]);

// Strength of the Grave and Unholy Resuscitation (1.2.2)
{
  const sorc = hurtable(makeActor("sg-sorc", "Shadow Sorcerer"), 4, 30);
  sorc.token = sceneToken("tsg", sorc, 9000, 0, 1);
  sorc.classes = { sorcerer: { system: { levels: 6 } } };
  sorc.system.abilities = { cha: { mod: 4 } };
  const grave = makeItem(sorc, "power-of-shadow", { activities: [{ id: "sg", type: "save" }], uses: { max: 1, spent: 0 } });
  grave.update = async data => { for (const [k, v] of Object.entries(data)) setProperty(grave, k, v); };
  docs.set(grave.uuid, grave);
  const before = dropCount();
  await applyDamage(sorc, 100);
  check("Strength of the Grave: damage that kills outright prompts nothing", dropCount() === before);
  hurtable(sorc, 4, 30);
  await applyDamage(sorc, 9);
  const prompt = dropMessage("strengthOfTheGrave");
  check("Strength of the Grave: dropping to 0 whispers a Charisma save at DC 5 plus the damage", prompt?.flags[MODULE_ID].dropPrompt.dc === 14, prompt?.content);
  const saves = [];
  sorc.rollSavingThrow = async config => { saves.push(config); return [{ total: 20, isSuccess: true }]; };
  check("Strength of the Grave: the press rolls Charisma, sets Charisma modifier plus Sorcerer level and spends the use",
    (await ask("dropPrompt", { messageId: prompt?.id }, gm)) === true && saves[0]?.ability === "cha" && saves[0].target === 14
    && sorc.system.attributes.hp.value === 10 && grave.system.uses.spent === 1, JSON.stringify(saves));
  const again = dropCount();
  hurtable(sorc, 4, 30);
  await applyDamage(sorc, 9);
  check("Strength of the Grave: nothing is offered once the use is spent", dropCount() === again);
  grave.system.uses.spent = 0;
  hurtable(sorc, 4, 30);
  await applyDamage(sorc, 9, ["radiant"]);
  const radiantPrompt = dropMessage("strengthOfTheGrave");
  check("Strength of the Grave: radiant damage still prompts, as the item text has no exception", radiantPrompt !== prompt);
  sorc.rollSavingThrow = async () => [{ total: 3, isSuccess: false }];
  await ask("dropPrompt", { messageId: radiantPrompt?.id }, gm);
  check("Strength of the Grave: a failed save spends nothing", grave.system.uses.spent === 0 && sorc.system.attributes.hp.value === 0);

  // Necrotic Husk: the save card with the activity's own costs
  const lock = hurtable(makeActor("uh-lock", "Undead Warlock"), 5, 30);
  lock.token = sceneToken("tuh", lock, 30000, 0, 1);
  const near = sceneToken("tuhn", makeActor("uh-near", "Near"), 30100, 0, -1);
  sceneToken("tuhf", makeActor("uh-far", "Far"), 33000, 0, -1);
  const huskCalls = [];
  const husk = { id: "uh", type: "save", target: { template: { size: "30" } },
    async use(usage, dialog, message) {
      // dnd5e 6.1.1 does `config.consume.action ??=`, which throws on a boolean true
      if (usage.consume === true) throw new TypeError("Cannot create property 'action' on boolean 'true'");
      huskCalls.push({ usage, message }); return { message: makeMessage({ id: "huskcard", type: "usage" }) }; } };
  const huskItem = makeItem(lock, "necrotic-husk", { activities: [husk], uses: { max: 1, spent: 0 } });
  docs.set(huskItem.uuid, huskItem);
  await applyDamage(lock, 8);
  const huskPrompt = dropMessage("unholyResuscitation");
  check("Unholy Resuscitation: dropping to 0 whispers the GM a prompt", !!huskPrompt);
  await ask("dropPrompt", { messageId: huskPrompt?.id }, gm);
  const huskTargets = huskCalls[0]?.message.data.system.targets.map(t => t.token) ?? [];
  check("Unholy Resuscitation: the card spends its own costs, places nothing and aims at creatures within 30 ft",
    huskCalls[0]?.usage.consume?.resources === true &&huskCalls[0].usage.create.measuredTemplate === false && huskCalls[0].usage.subsequentActions === false
    && huskTargets.length === 1 && huskTargets[0] === near.uuid, JSON.stringify(huskTargets));
  huskItem.system.uses.spent = 1;
  const spentCount = dropCount();
  hurtable(lock, 5, 30);
  await applyDamage(lock, 8);
  check("Unholy Resuscitation: nothing is offered once the use is spent", dropCount() === spentCount);
}

/* ---------- 12. area targets (1.0.0) ---------- */
check("areaTargetsEnabled is on by default", registry.get(`${MODULE_ID}.areaTargetsEnabled`)?.default === true);
const targetScene = { id: "ts", tokens: [] };
const areaToken = (id, disposition, { inside = true, visible = true, dead = false } = {}) => {
  const actor = { uuid: `Actor.${id}`, statuses: new Set(dead ? ["dead"] : []), system: { attributes: { ac: { value: 13 } } } };
  const token = { id, uuid: `Scene.ts.Token.${id}`, name: id, parent: targetScene, disposition, actor,
    object: { visible }, texture: { src: `${id}.png` }, testInsideRegion: () => inside };
  targetScene.tokens.push(token);
  docs.set(token.uuid, token);
  return token;
};
const areaCaster = areaToken("wiz", 1);
areaToken("orc", -1);
areaToken("ogre", -1);
areaToken("ally", 1);
areaToken("cat", 0);
areaToken("far", -1, { inside: false });
areaToken("hid", -1, { visible: false });
areaToken("corpse", -1, { dead: true });
CONFIG.specialStatusEffects.DEFEATED = "dead";
let targeted = null;
canvas.tokens.setTargets = ids => { targeted = [...ids].sort(); };
const areaActivity = (affects = {}, range = "ft") => ({
  uuid: "Actor.wiz.Item.fb.Activity.s1", target: { affects }, range: { units: range },
  getUsageToken: () => areaCaster, actor: { prototypeToken: { disposition: 1 } }
});
const areaRegion = { parent: targetScene, flags: { dnd5e: { origin: areaCaster.uuid } } };
const castCard = makeMessage({ id: "cast", type: "usage", system: { activity: { uuid: "Actor.wiz.Item.fb.Activity.s1" }, targets: [{ token: "old" }] } });
castCard.isAuthor = true;
messages.contents.push(castCard);
const placeArea = (activity, regions = [areaRegion]) => Hooks.callAll("dnd5e.postCreateMeasuredTemplate", activity, regions);
canvas.scene = targetScene;

placeArea(areaActivity({ type: "creature" }));
await tick();
check("Fireball targets every visible, living creature inside, the caster too",
  JSON.stringify(targeted) === JSON.stringify(["ally", "cat", "ogre", "orc", "wiz"]), JSON.stringify(targeted));
check("the cast card's saved targets are replaced",
  castCard.updates.at(-1)?.["system.targets"]?.map(t => t.token).sort().join() === "Scene.ts.Token.ally,Scene.ts.Token.cat,Scene.ts.Token.ogre,Scene.ts.Token.orc,Scene.ts.Token.wiz"
  && castCard.updates.at(-1)["system.targets"][0].ac === 13, JSON.stringify(castCard.updates.at(-1)));
placeArea(areaActivity({ type: "creature", choice: true }, "self"));
check("creatures of your choice: only hostile ones", JSON.stringify(targeted) === JSON.stringify(["ogre", "orc"]), JSON.stringify(targeted));
placeArea(areaActivity({ type: "enemy" }));
check("enemies only: hostile ones", JSON.stringify(targeted) === JSON.stringify(["ogre", "orc"]), JSON.stringify(targeted));
placeArea(areaActivity({ type: "ally" }));
check("allies only: the caster's side", JSON.stringify(targeted) === JSON.stringify(["ally", "wiz"]), JSON.stringify(targeted));
placeArea(areaActivity({}, "self"));
check("a Self area leaves the caster out", !targeted.includes("wiz") && targeted.includes("orc"), JSON.stringify(targeted));
targeted = null;
placeArea(areaActivity({ type: "space" }));
check("an area for a space targets nothing", targeted === null);
placeArea(areaActivity({ type: "creature" }), [{ parent: { tokens: [] } }]);
check("an area on another scene targets nothing", targeted === null);
const otherCast = castCard.updates.length;
castCard.isAuthor = false;
placeArea(areaActivity({ type: "creature" }));
await tick();
check("someone else's cast card is left alone", castCard.updates.length === otherCast);
castCard.isAuthor = true;
await game.settings.set(MODULE_ID, "areaTargetsEnabled", false);
targeted = null;
placeArea(areaActivity({ type: "creature" }));
check("with the setting off, nothing is targeted", targeted === null);
await game.settings.set(MODULE_ID, "areaTargetsEnabled", true);

// A hidden token whose drawn flag lags the canvas refresh
const stale = areaToken("stale", -1);
stale.hidden = true;
placeArea(areaActivity({ type: "enemy" }));
const gmSees = targeted.includes("stale");
game.user = player;
placeArea(areaActivity({ type: "enemy" }));
game.user = gm;
check("a hidden token is targeted for a GM, never for a player, even before the canvas refreshes",
  gmSees && !targeted.includes("stale"), JSON.stringify(targeted));
targetScene.tokens.splice(targetScene.tokens.indexOf(stale), 1);

// The card follows later target changes until the next activity card or turn
const realTimeout = globalThis.setTimeout, realClear = globalThis.clearTimeout;
let timers = [];
globalThis.setTimeout = fn => timers.push(fn);
globalThis.clearTimeout = id => { if (id) timers[id - 1] = null; };
const wait = async () => { const run = timers.filter(Boolean); timers = []; run.forEach(fn => fn()); await new Promise(resolve => realTimeout(resolve, 30)); };
const cardTargets = () => castCard.updates.at(-1)?.["system.targets"]?.map(t => t.name).sort().join();
const retarget = names => {
  gm.targets = new Set(targetScene.tokens.filter(t => names.includes(t.id)).map(document => ({ document })));
  Hooks.callAll("targetToken", gm, {}, true);
};
placeArea(areaActivity({ type: "creature", choice: true }));
retarget(["orc", "ogre", "ally"]);
retarget(["orc", "ogre", "ally", "cat"]);
await wait();
check("a target added after placing goes onto the card, once for a burst", cardTargets() === "ally,cat,ogre,orc", cardTargets());
let followCount = castCard.updates.length;
Hooks.callAll("targetToken", player, {}, true);
await wait();
check("another user's targeting leaves the card alone", castCard.updates.length === followCount);
Hooks.callAll("createChatMessage", { id: "nextUse", type: "usage", isAuthor: true, flags: {}, system: {} }, {}, "gm");
retarget(["orc"]);
await wait();
check("after the next activity card, the old card stops following", castCard.updates.length === followCount);
placeArea(areaActivity({ type: "creature", choice: true }));
followCount = castCard.updates.length;
Hooks.callAll("combatTurnChange", { combatant: null }, {}, {});
retarget(["orc"]);
await wait();
check("after the turn changes, the card stops following", castCard.updates.length === followCount);
gm.targets = new Set();
canvas.scene = null;

/* ---------- 13. instant areas (1.0.0) ---------- */
globalThis.setTimeout = realTimeout;
globalThis.clearTimeout = realClear;
check("instantAreasEnabled and instantAreasButton are on by default",
  registry.get(`${MODULE_ID}.instantAreasEnabled`)?.default === true && registry.get(`${MODULE_ID}.instantAreasButton`)?.default === true);
check("both sit in the settings menu's Areas group",
  (await load("scripts/settings.js")).GROUPS.find(g => g.id === "areas").keys.includes("instantAreasButton"));
const sorcerer = makeActor("sorc", "Sorcerer");
const rival = makeActor("rival", "Rival");
const instantSpell = (actor, id, duration) => {
  const activity = { uuid: `${actor.uuid}.Item.${id}.Activity.a`, actor, duration, item: { system: { properties: new Set() } } };
  docs.set(activity.uuid, activity);
  return activity;
};
const fireball = instantSpell(sorcerer, "fireball", { units: "inst" });
const cloudkill = instantSpell(sorcerer, "cloudkill", { units: "minute", value: 10, concentration: true });
const wallOfFire = instantSpell(sorcerer, "wall", { units: "minute", value: 1 });
const rivalBolt = instantSpell(rival, "bolt", { units: "inst" });
const instantRemoved = [];
const area = (id, activity, card) => ({ id, uuid: `Scene.is.Region.${id}`, name: id, flags: { dnd5e: { activity: activity.uuid }, [MODULE_ID]: { card } } });
const instantScene = { id: "is", regions: [], deleteEmbeddedDocuments: async (type, ids) => { instantRemoved.push({ type, ids }); } };
const resetAreas = () => {
  instantRemoved.length = 0;
  instantScene.regions = [area("fb", fireball, "fbcard"), area("ck", cloudkill, "ckcard"), area("wf", wallOfFire), area("rb", rivalBolt, "forged"), { id: "plain", flags: {} }];
};
const sorcCombatant = { id: "c1", actor: sorcerer };
const instantCombat = { started: true, scene: instantScene, combatants: new Map([["c1", sorcCombatant]]) };
const endTurn = async (combatantId = "c1", next = { round: 1, turn: 1 }) => {
  Hooks.callAll("combatTurnChange", instantCombat, { round: 1, turn: 0, combatantId }, next);
  await tick();
};

resetAreas();
await endTurn();
check("the caster's turn end removes their instant area only",
  instantRemoved.length === 1 && instantRemoved[0].type === "Region" && instantRemoved[0].ids.join() === "fb", JSON.stringify(instantRemoved));
resetAreas();
await endTurn("c1", { round: 1, turn: 0 });
check("moving the turn back removes nothing", instantRemoved.length === 0);
await game.settings.set(MODULE_ID, "instantAreasEnabled", false);
await endTurn();
check("with the setting off, the turn end removes nothing", instantRemoved.length === 0);
await game.settings.set(MODULE_ID, "instantAreasEnabled", true);
game.users.activeGM = { isSelf: false };
await endTurn();
check("a client that isn't the active GM removes nothing", instantRemoved.length === 0);
game.users.activeGM = gm;

// The cast card's button
const fireballCard = makeMessage({ id: "fbcard", type: "usage", author: player, speaker: { actor: "sorc" }, system: { activity: { uuid: fireball.uuid } } });
fireballCard.isAuthor = true;
messages.contents.push(fireballCard);
const placing = [{ flags: { dnd5e: { activity: fireball.uuid } } }];
Hooks.call("dnd5e.createMeasuredTemplate", fireball, placing);
const placingCloud = [{ flags: {} }];
Hooks.call("dnd5e.createMeasuredTemplate", cloudkill, placingCloud);
check("placing an instant area tags it with the caster's newest cast card, a lasting one gets nothing",
  placing[0].flags[MODULE_ID]?.card === "fbcard" && !placingCloud[0].flags[MODULE_ID], JSON.stringify(placing));
canvas.scene = instantScene;
resetAreas();
check("the button shows on the card while its area is on the scene", instantArea.findSource(sorcerer, { message: fireballCard })?.uuid === "Scene.is.Region.fb");
instantScene.regions[0].flags[MODULE_ID].card = "older";
check("an area placed for another cast isn't the card's", instantArea.findSource(sorcerer, { message: fireballCard }) === null);
instantScene.regions[0].flags[MODULE_ID].card = "fbcard";
const cloudCard = makeMessage({ id: "ckcard", type: "usage", author: player, speaker: { actor: "sorc" }, system: { activity: { uuid: cloudkill.uuid } } });
check("a concentration spell's card gets no button", instantArea.findSource(sorcerer, { message: cloudCard }) === null);

game.scenes = [instantScene];
check("clearInstantArea removes the card's area for its owner",
  (await ask("clearInstantArea", { messageId: "fbcard" })) === true && instantRemoved.at(-1)?.ids.join() === "fb", JSON.stringify(instantRemoved));
resetAreas();
sorcerer.testUserPermission = user => user.id !== "p2";
check("clearInstantArea refuses a user who doesn't own the caster",
  (await ask("clearInstantArea", { messageId: "fbcard" }, { ...player, id: "p2" })) === false && instantRemoved.length === 0);
sorcerer.testUserPermission = () => true;
// A card the player wrote, edited to point at someone else's spell
const forgedCard = makeMessage({ id: "forged", type: "usage", author: player, speaker: { actor: "sorc" }, system: { activity: { uuid: rivalBolt.uuid } } });
check("clearInstantArea refuses a card pointing at another creature's area",
  (await ask("clearInstantArea", { messageId: "forged" })) === false && instantRemoved.length === 0, JSON.stringify(instantRemoved));
check("clearInstantArea refuses a concentration spell's area",
  (await ask("clearInstantArea", { messageId: "ckcard" })) === false && instantRemoved.length === 0);
await game.settings.set(MODULE_ID, "instantAreasButton", false);
check("clearInstantArea refuses while its setting is off", (await ask("clearInstantArea", { messageId: "fbcard" })) === false && instantRemoved.length === 0);
await game.settings.set(MODULE_ID, "instantAreasButton", true);
game.scenes = savedScenes;
canvas.scene = null;

/* ---------- 14. Dice So Nice on RSR quick rolls (1.0.1) ---------- */
{
  const rollsMod = await load("scripts/roll-mods/rolls.js");
  const thrown = [];
  game.dice3d = { showForRoll: async (roll, ...rest) => { thrown.push({ roll, messageId: rest[4] }); return true; } };
  const rsrFlags = () => ({ rsreforged: { workflowVersion: 2, parentId: "usage1", quickRoll: true } });
  const child = makeMessage({ id: "rsrdmg", type: "damage", rolls: [new DamageRoll("1d8")], speaker: { actor: "a1" }, flags: rsrFlags() });
  const extra = new DamageRoll("4d8");
  await rollsMod.addRollToMessage(child, extra, { id: "eldritchSmite" });
  const first = child.updates[0] ?? {};
  check("an added roll on an RSR quick roll saves with Dice So Nice's skip flag and throws only itself",
    first["flags.dice-so-nice.skip"] === true && first.rolls?.length === 2 && thrown.length === 1 && thrown[0].roll === extra && thrown[0].messageId === "rsrdmg",
    JSON.stringify({ first, thrown: thrown.length }));
  check("the skip flag stays on afterwards", child.updates.length === 1 && child.getFlag("dice-so-nice", "skip") === true);

  // A 0.9.13 card cleared the flag again; a later used entry, like Eldritch Smite's Prone, sets it back
  child.flags["dice-so-nice"].skip = false;
  await rollsMod.updateUsedEntry(child, 0, { proneResult: "prone" });
  check("a used-entry write to an RSR quick roll sets the skip flag again",
    child.updates.at(-1)["flags.dice-so-nice.skip"] === true && thrown.length === 1, JSON.stringify(child.updates.at(-1)));
  await rollsMod.addUsedEntry(child, { id: "x" });
  check("no second skip write once it is on", !("flags.dice-so-nice.skip" in child.updates.at(-1)));

  const lone = makeMessage({ id: "rsrcheck", type: "check", rolls: [new D20Roll("1d20", {}, { rsreforgedAlternates: [{ result: 9 }] })], speaker: { actor: "a1" } });
  await rollsMod.addUsedEntry(lone, { id: "x" });
  check("a check holding RSR's extra d20 gets the skip flag too", lone.updates[0]["flags.dice-so-nice.skip"] === true);

  const plain = makeMessage({ id: "plaindmg", type: "damage", rolls: [new DamageRoll("1d8")], speaker: { actor: "a1" } });
  await rollsMod.addRollToMessage(plain, new DamageRoll("1d6"), { id: "y" });
  check("a plain dnd5e card is left to Dice So Nice", !("flags.dice-so-nice.skip" in plain.updates[0]) && thrown.length === 1);

  // The GM side: Eldritch Smite's Prone marker on an RSR card
  await game.settings.set(MODULE_ID, "eldritchSmiteEnabled", true);
  makeItem(bard, "eldritch-smite");
  const smite = makeMessage({ id: "rsrsmite", type: "damage", author: player, rolls: [new DamageRoll("1d8")], speaker: { actor: "a1" },
    flags: { ...rsrFlags(), [MODULE_ID]: { used: [{ id: "eldritchSmite", prone: true }] } } });
  const proneTarget = flagged({ uuid: "Scene.s.Token.pt", documentName: "Token", name: "Orc", actor: makeActor("orc", "Orc") });
  proneTarget.actor.system.traits.size = "med";
  proneTarget.actor.toggleStatusEffect = async () => {};
  docs.set(proneTarget.uuid, proneTarget);
  const proneSent = await ask("eldritchSmiteProne", { messageId: "rsrsmite", target: proneTarget.uuid });
  const proneWrite = smite.updates.at(-1) ?? {};
  check("Eldritch Smite's Prone marker write carries the skip flag",
    proneSent === true && proneWrite["flags.dice-so-nice.skip"] === true && proneWrite[`flags.${MODULE_ID}.used`]?.length === 2, JSON.stringify({ proneSent, proneWrite }));
  bard.identifiedItems.delete("eldritch-smite");
  await game.settings.set(MODULE_ID, "eldritchSmiteEnabled", false);
  delete game.dice3d;
}

/* ---------- 15. aura markers on a party spread over several scenes (1.0.3) ---------- */
{
  const grid = { isGridless: false, size: 100, distance: 5, units: "ft", getCenterPoint: p => p, measurePath: () => ({ distance: 0 }) };
  const writes = { create: 0, delete: 0 };
  const markerActor = (id, name) => {
    const actor = makeActor(id, name);
    actor.createEmbeddedDocuments = async (type, list) => {
      await tick(5);
      writes.create += list.length;
      for (const data of list) actor.effects.push(flagged({ id: `e${writes.create}`, ...data }));
    };
    // Like the server: deleting an id that is already gone throws
    actor.deleteEmbeddedDocuments = async (type, ids) => {
      await tick(5);
      for (const id of ids) if (!actor.effects.some(effect => effect.id === id)) throw new Error(`ActiveEffect "${id}" does not exist!`);
      writes.delete += ids.length;
      actor.effects = actor.effects.filter(effect => !ids.includes(effect.id));
    };
    return actor;
  };
  const deja = markerActor("deja", "Deja");
  const paladin = markerActor("pal", "Aldric");
  paladin.system.abilities.cha = { mod: 3 };
  makeItem(paladin, "aura-of-protection");
  const sceneOf = id => ({ id, grid, tokens: [] });
  const place = (scene, actor) => scene.tokens.push({ id: `${scene.id}-${actor.id}`, actorLink: true, actorId: actor.id, actor, disposition: 1,
    parent: scene, _source: {}, getOccupiedGridSpaceOffsets: () => [{ i: 0, j: 0 }] });
  const [sa, sb, sc] = ["sa", "sb", "sc"].map(sceneOf);
  for (const scene of [sa, sb, sc]) place(scene, deja);
  const savedScenes = game.scenes;
  game.scenes = Object.assign([sb, sc, sa], { get: id => [sa, sb, sc].find(s => s.id === id), active: null });
  const refreshAll = async () => { Hooks.callAll("updateSetting", { key: `${MODULE_ID}.auraMarker` }); await tick(400); };
  const before = errors.length;

  deja.effects = [flagged({ id: "old", flags: { [MODULE_ID]: { auraMarker: true, auraKind: "protection", auraKey: "x" } } })];
  await refreshAll();
  check("a stale marker on an actor standing on three scenes is deleted once, with no error",
    writes.delete === 1 && deja.effects.length === 0 && errors.length === before, errors.slice(before).join(" | "));

  place(sa, paladin);
  game.scenes.active = sa;
  writes.create = writes.delete = 0;
  await refreshAll();
  await refreshAll();
  const kept = deja.effects.filter(effect => effect.getFlag(MODULE_ID, "auraMarker"));
  check("the active scene decides: scenes with no paladin leave its marker alone",
    kept.length === 1 && writes.create === 2 && writes.delete === 0 && errors.length === before, JSON.stringify(writes));

  game.scenes.active = sb;
  writes.create = writes.delete = 0;
  Hooks.callAll("updateScene", sb, { active: true });
  await tick(400);
  check("a new active scene with no paladin takes the marker off",
    deja.effects.length === 0 && writes.delete === 1 && errors.length === before, JSON.stringify(writes));

  // The table plays on sc, which was never activated
  place(sc, paladin);
  game.scenes.viewed = sc;
  await refreshAll();
  check("the viewed scene decides when it isn't the active one",
    deja.effects.filter(effect => effect.getFlag(MODULE_ID, "auraMarker")).length === 1 && errors.length === before, JSON.stringify(writes));
  game.scenes = savedScenes;
}

/* ---------- 16. Nick's extra attack button (1.0.4) ---------- */
{
  const { nick } = await load("scripts/roll-mods/modifiers/weapon-masteries.js");
  const light = id => ({ id, name: id, type: "weapon", uuid: `Item.${id}`, system: {
    equipped: true, properties: new Set(["lgt"]), attackModes: [{ value: "offhand" }], activities: [{ type: "attack" }] } });
  const scimitar = light("scim");
  const dagger = light("dag");
  const fighter = makeActor("nickfighter", "Nick Fighter");
  fighter.items = [scimitar, dagger];
  const nickCard = (id, flags = {}) => {
    const m = makeMessage({ id, type: "attack", speaker: { actor: "nickfighter" }, system: { mastery: "nick" }, flags });
    m.getAssociatedItem = () => scimitar;
    return m;
  };
  check("Nick is a button while another equipped Light weapon is free", nick.findSource(fighter, { message: nickCard("n1") })?.passive !== true);
  check("Nick is only a reminder on the extra attack itself",
    nick.findSource(fighter, { message: nickCard("n2", { [MODULE_ID]: { nick: true } }) })?.passive === true);
  dagger.system.equipped = false;
  check("Nick is only a reminder with no other equipped Light weapon", nick.findSource(fighter, { message: nickCard("n3") })?.passive === true);
  dagger.system.equipped = true;
}

/* ---------- 17. Battle Master maneuvers (1.0.5) ---------- */
{
  const { maneuver, ambush, tacticalAssessment } = await load("scripts/roll-mods/modifiers/maneuvers.js");
  const { addMarkReasons } = await load("scripts/roll-mods/marks.js");
  const fighter = makeActor("bm", "Battle Master");
  fighter.system.scale = { "battle-master": { superiority: { die: "d8", formula: "4d8" } } };
  const spentCalls = [];
  const dice = makeItem(fighter, "combat-superiority", { uses: { value: 2, spent: 2, max: 4 } });
  dice.update = async data => { spentCalls.push(data); };
  const save = (ability, dc) => ({ type: "save", save: { ability: new Set([ability]), dc: { value: dc } }, applicableEffects: [] });
  const tripItem = makeItem(fighter, "trip-attack", { activities: [save("str", 15)] });
  const distracting = makeItem(fighter, "distracting-strike", { activities: [{ type: "damage" }] });
  makeItem(fighter, "sweeping-attack", { activities: [{ type: "damage" }] });
  const goading = makeItem(fighter, "goading-attack", { activities: [save("wis", 15)] });
  goading.documentName = "Item";
  docs.set(goading.uuid, goading);
  makeItem(fighter, "ambush");
  makeItem(fighter, "tactical-assessment");

  const goblinM = makeActor("gobm", "Goblin");
  goblinM.system.attributes.ac = { value: 12 };
  goblinM.system.traits.size = "sm";
  const toggled = [];
  goblinM.toggleStatusEffect = async (id, { active }) => { toggled.push({ id, active }); };
  goblinM.rollSavingThrow = async () => [{ total: 5 }];
  const orc = makeActor("orcm", "Orc");
  orc.system.attributes.ac = { value: 14 };
  const tok = (id, actor) => { const t = { documentName: "Token", id, uuid: `Scene.sm.Token.${id}`, name: actor.name, actor }; docs.set(t.uuid, t); return t; };
  const gobToken = tok("gobm", goblinM);
  const orcToken = tok("orcm", orc);
  const fighterToken = tok("bm", fighter);

  const weapon = { type: "weapon", name: "Longsword", system: { type: { value: "martialM" }, properties: new Set() } };
  const attackRoll = new D20Roll("1d20", {}, {});
  attackRoll._total = 15;
  const attackMsg = makeMessage({ id: "mnvatk", type: "attack", rolls: [attackRoll], speaker: { actor: "bm" }, system: { mode: "oneHanded" } });
  const usage = makeMessage({ id: "mnvuse", type: "usage", speaker: { actor: "bm" } });
  usage.getAssociatedRolls = kind => (kind === "attack" ? [attackMsg] : []);
  const hitMsg = () => {
    const m = makeMessage({
      id: `mnvdmg${++itemCount}`, type: "damage", rolls: [new DamageRoll("1d8", {}, { type: "slashing" })],
      speaker: { actor: "bm" }, author: player, system: { targets: [{ token: gobToken.uuid, actor: goblinM.uuid }] }
    });
    m.getAssociatedItem = () => weapon;
    m.getOriginatingMessage = () => usage;
    return m;
  };

  const hit = hitMsg();
  check("Maneuver shows under a Battle Master's weapon hit with dice left", maneuver.findSource(fighter, { message: hit })?.uses === 2);
  attackMsg.flags[MODULE_ID] = { used: [{ id: "precisionAttack" }] };
  check("Maneuver hides once Precision Attack was used on the attack (one per attack)", maneuver.findSource(fighter, { message: hit }) === null);
  attackMsg.flags[MODULE_ID] = {};
  dice.system.uses.value = 0;
  check("Maneuver hides with no dice and no Relentless", maneuver.findSource(fighter, { message: hit }) === null);
  makeItem(fighter, "relentless");
  check("Relentless keeps the button with no dice left", !!maneuver.findSource(fighter, { message: hit }));
  dice.system.uses.value = 2;

  // pickOption's Relentless box
  api.DialogV2.wait = answer("trip");
  const pickedBox = await pickOption({ title: "M", icon: "fa-x", options: [{ value: "trip", label: "Trip" }], confirm: "Go", checkbox: { label: "R", checked: true, locked: true } });
  check("pickOption with a locked box returns the value and the box's state", pickedBox?.value === "trip" && pickedBox.checked === true, JSON.stringify(pickedBox));
  api.DialogV2.wait = realWait;

  // GM side: automatic saves
  const tripEntry = { id: "maneuver", maneuver: "trip", formula: "1d8", name: "trip-attack" };
  const tripHit = hitMsg();
  tripHit.flags[MODULE_ID] = { used: [{ ...tripEntry }] };
  check("maneuverSave refuses while its setting is off", (await ask("maneuverSave", { messageId: tripHit.id, target: gobToken.uuid })) === false);
  await game.settings.set(MODULE_ID, "maneuverAutoSaves", true);
  fighter.testUserPermission = () => false;
  check("maneuverSave refuses a user who doesn't own the fighter", (await ask("maneuverSave", { messageId: tripHit.id, target: gobToken.uuid })) === false);
  fighter.testUserPermission = () => true;
  check("maneuverSave refuses a creature that isn't the hit's target", (await ask("maneuverSave", { messageId: tripHit.id, target: orcToken.uuid })) === false);
  const tripResult = await ask("maneuverSave", { messageId: tripHit.id, target: gobToken.uuid });
  check("maneuverSave rolls the save and knocks a failed creature Prone",
    tripResult === true && toggled.some(t => t.id === "prone" && t.active) && getProperty(tripHit.flags, `${MODULE_ID}.used`)[0].result === "prone",
    JSON.stringify({ tripResult, toggled, used: getProperty(tripHit.flags, `${MODULE_ID}.used`) }));
  check("maneuverSave refuses a second request for the same maneuver", (await ask("maneuverSave", { messageId: tripHit.id, target: gobToken.uuid })) === false);
  await game.settings.set(MODULE_ID, "maneuverAutoSaves", false);

  // Distracting Strike's mark
  const distractHit = hitMsg();
  distractHit.flags[MODULE_ID] = { used: [{ id: "maneuver", maneuver: "distracting", formula: "1d8" }] };
  const before = created.length;
  await ask("maneuverMark", { messageId: distractHit.id, target: gobToken.uuid });
  const placed = created.slice(before).map(c => c.effect).find(Boolean);
  check("maneuverMark places a Distracting Strike mark on the target",
    placed?.flags?.[MODULE_ID]?.mark === "distractingStrike" && placed.system?.origin?.item === distracting.uuid, JSON.stringify(placed));
  check("maneuverMark refuses without an open entry", (await ask("maneuverMark", { messageId: hitMsg().id, target: gobToken.uuid })) === false);

  // Sweeping Attack on the GM's side
  const swept = [];
  // Sweeping creates its card directly (N12), so the whisper and blind it copies are checked here too
  const realCreate = ChatMessage.implementation.create;
  ChatMessage.implementation.create = async data => { swept.push(data); };
  const sweepHit = hitMsg();
  sweepHit.whisper = ["gm"];
  sweepHit.blind = true;
  sweepHit.flags[MODULE_ID] = { used: [{ id: "maneuver", maneuver: "sweeping", formula: "1d12" }] };
  check("maneuverSweep refuses a die that isn't the fighter's", (await ask("maneuverSweep", { messageId: sweepHit.id, target: orcToken.uuid })) === false && !swept.length);
  sweepHit.flags[MODULE_ID].used[0].formula = "1d8";
  check("maneuverSweep refuses the first target as the second creature", (await ask("maneuverSweep", { messageId: sweepHit.id, target: gobToken.uuid })) === false);
  await ask("maneuverSweep", { messageId: sweepHit.id, target: orcToken.uuid });
  check("maneuverSweep posts damage for a second creature the attack total would hit",
    swept.length === 1 && swept[0].type === "damage" && swept[0].system.targets[0]?.token === orcToken.uuid
      && getProperty(sweepHit.flags, `${MODULE_ID}.used`)[0].result === "swept", JSON.stringify(swept));
  check("Sweeping's damage card keeps the attack's whisper and blind, whatever the GM's chat mode (N12)",
    swept[0].whisper?.join() === "gm" && swept[0].blind === true && swept[0].rolls?.length === 1, JSON.stringify(swept[0]));
  const missHit = hitMsg();
  missHit.flags[MODULE_ID] = { used: [{ id: "maneuver", maneuver: "sweeping", formula: "1d8" }] };
  orc.system.attributes.ac.value = 20;
  await ask("maneuverSweep", { messageId: missHit.id, target: orcToken.uuid });
  check("maneuverSweep deals nothing when the attack total misses the second creature",
    swept.length === 1 && getProperty(missHit.flags, `${MODULE_ID}.used`)[0].result === "sweepMissed");

  // Review fixes: the item name is escaped in the GM-written flavor
  orc.system.attributes.ac.value = 14;
  const sweepItem = fighter.identifiedItems.get("sweeping-attack").first();
  sweepItem.name = "<img src=x>";
  const markupHit = hitMsg();
  markupHit.flags[MODULE_ID] = { used: [{ id: "maneuver", maneuver: "sweeping", formula: "1d8" }] };
  await ask("maneuverSweep", { messageId: markupHit.id, target: orcToken.uuid });
  check("maneuverSweep escapes the maneuver's name in the damage card's flavor", swept.at(-1)?.flavor === "&lt;img src=x&gt;", swept.at(-1)?.flavor);
  sweepItem.name = "sweeping-attack";

  // Review fixes: Sweeping Attack spends the die only once the GM's browser took it
  api.DialogV2.wait = answer("sweeping");
  game.user.targets = new Set([{ document: orcToken }]);
  const spentBefore = spentCalls.length;
  const refusedSweep = hitMsg();
  game.users.activeGM = null;
  await maneuver.use({ message: refusedSweep, rollIndex: 0, actor: fighter, event: { shiftKey: true } });
  game.users.activeGM = gm;
  check("a refused Sweeping Attack spends nothing and marks its entry refused",
    spentCalls.length === spentBefore && getProperty(refusedSweep.flags, `${MODULE_ID}.used`)?.[0]?.result === "refused"
      && getProperty(refusedSweep.flags, `${MODULE_ID}.used`)[0].refunded === true && maneuver.againAfterRefund === true,
    JSON.stringify({ spent: spentCalls.length - spentBefore, used: getProperty(refusedSweep.flags, `${MODULE_ID}.used`) }));
  const takenSweep = hitMsg();
  await maneuver.use({ message: takenSweep, rollIndex: 0, actor: fighter, event: { shiftKey: true } });
  check("an accepted Sweeping Attack spends the die after the GM answers",
    spentCalls.length === spentBefore + 1 && getProperty(takenSweep.flags, `${MODULE_ID}.used`)?.[0]?.result === "swept",
    JSON.stringify({ spent: spentCalls.length - spentBefore, used: getProperty(takenSweep.flags, `${MODULE_ID}.used`) }));
  game.user.targets = new Set();
  api.DialogV2.wait = realWait;
  ChatMessage.implementation.create = realCreate;

  // Goading Attack: Disadvantage on the goaded creature's attacks against anyone but the fighter
  const goaded = flagged({
    uuid: "Actor.gobm.ActiveEffect.goad", disabled: false, active: true, statuses: new Set(),
    flags: { [MODULE_ID]: { mark: "goadingAttack" } }, system: { origin: { item: goading.uuid } }
  });
  goblinM.effects = [goaded];
  const vsFighter = addMarkReasons([], goblinM, fighterToken, "attack");
  const vsOrc = addMarkReasons([], goblinM, orcToken, "attack");
  check("Goading Attack leaves attacks against the fighter alone", !vsFighter.some(r => r.key === "goadingAttack"), JSON.stringify(vsFighter));
  check("Goading Attack gives Disadvantage against anyone else", vsOrc.some(r => r.key === "goadingAttack" && r.mode === -1), JSON.stringify(vsOrc));
  goblinM.effects = [];

  // N15: a grouped combatant's averaged initiative doesn't match the roll, so Ambush says so
  const ambushFeature = fighter.identifiedItems.get("ambush").first();
  const initCombatant = { id: "n15c", actor: fighter, initiative: 12.5, isOwner: true, updates: [], async update(data) { this.updates.push(data); } };
  game.combats.push({ combatants: [initCombatant] });
  const initRoll = () => { const r = new D20Roll("1d20"); r._total = 15; return r; };
  dice.system.uses.value = 2;
  const warnsBefore = notes.length;
  await ambush.use({ message: makeMessage({ id: "n15a", type: "check", rolls: [initRoll()], speaker: { actor: "bm" }, system: { type: "initiative" } }), rollIndex: 0, actor: fighter, source: ambushFeature, event: {} });
  check("Ambush tells the player when the tracker's initiative doesn't match the roll (N15)", notes.length === warnsBefore + 1 && !initCombatant.updates.length, JSON.stringify(notes.slice(warnsBefore)));
  initCombatant.initiative = 15;
  await ambush.use({ message: makeMessage({ id: "n15b", type: "check", rolls: [initRoll()], speaker: { actor: "bm" }, system: { type: "initiative" } }), rollIndex: 0, actor: fighter, source: ambushFeature, event: {} });
  check("Ambush still raises a combatant whose initiative is the roll", initCombatant.updates.length === 1 && initCombatant.updates[0].initiative === 19, JSON.stringify(initCombatant.updates));
  game.combats.pop();

  // N13: Sweeping's reach is measured in feet on a metric scene
  const metric = { grid: { isGridless: true, size: 100, distance: 1.5, units: "m" }, tokens: [] };
  globalThis.dnd5e = { utils: { convertLength: (value, from, to) => (from === "m" && to === "ft" ? value * 3.28084 : value) } };
  const metricToken = (id, x) => { const t = flagged({ documentName: "Token", id, uuid: `Scene.met.Token.${id}`, name: id, actor: goblinM, parent: metric, x, y: 0, width: 1, height: 1, flags: {} }); t._source = { x, y: 0, width: 1, height: 1 }; docs.set(t.uuid, t); return t; };
  const metricFirst = metricToken("mfirst", 0);
  const nearSecond = metricToken("mnear", 100);
  const farSecond = metricToken("mfar", 300);
  const metricHit = hitMsg();
  metricHit.system.targets = [{ token: metricFirst.uuid, actor: goblinM.uuid }];
  api.DialogV2.wait = answer("sweeping");
  dice.system.uses.value = 2;
  game.user.targets = new Set([{ document: farSecond }]);
  const tooFarBefore = notes.length;
  await maneuver.use({ message: metricHit, rollIndex: 0, actor: fighter, event: {} });
  check("Sweeping refuses a second creature three metric squares (9.8 ft) away (N13)", notes.length === tooFarBefore + 1 && !getProperty(metricHit.flags, `${MODULE_ID}.used`)?.length, JSON.stringify(notes.slice(tooFarBefore)));
  game.user.targets = new Set([{ document: nearSecond }]);
  const nearBefore = notes.length;
  await maneuver.use({ message: metricHit, rollIndex: 0, actor: fighter, event: {} });
  check("Sweeping accepts one metric square (4.9 ft) away (N13)", getProperty(metricHit.flags, `${MODULE_ID}.used`)?.length === 1 && notes.length === nearBefore, JSON.stringify(notes.slice(nearBefore)));
  game.user.targets = new Set();
  api.DialogV2.wait = realWait;
  delete globalThis.dnd5e;

  // The die is already in the hit, so the posted save card must not roll its own damage (RSR's quick roll)
  const tripSave = [...tripItem.system.activities].find(a => a.type === "save");
  const tripUses = [];
  tripSave.damage = { parts: [{ number: 1, denomination: 8 }] };
  const tripRsr = fakeRsr(tripSave, { prefix: "mnv", author: player, onUse: (usage, dialog, message) => tripUses.push({ usage, message }) });
  api.DialogV2.wait = answer("trip");
  dice.system.uses.value = 2;
  await maneuver.use({ message: hitMsg(), rollIndex: 0, actor: fighter, event: {} });
  check("a maneuver's save card is posted with no quick roll, so its die isn't rolled twice",
    tripUses[0]?.usage?.[MODULE_ID]?.noRolls === true && !!tripUses[0]?.message?.data?.flags?.[MODULE_ID]?.maneuverFrom, JSON.stringify(tripUses[0]?.usage));
  check("duplicate rolls: with RSR's quick roll on, a maneuver's save card ends with no roll (its die is in the hit)",
    !!messages.get("mnv-card1") && rollsOn(messages.get("mnv-card1")).length === 0, JSON.stringify(messages.get("mnv-card1")?.rolled));
  api.DialogV2.wait = realWait;
  tripRsr.restore();
  delete tripSave.use;
  delete tripSave.damage;

  // Ambush and Tactical Assessment
  const checkMsg = (skill, type = "ability") => makeMessage({ id: `mnvchk${++itemCount}`, type: "check", rolls: [new D20Roll("1d20")], speaker: { actor: "bm" }, system: { skill, type } });
  check("Ambush shows on a Stealth check", !!ambush.findSource(fighter, { message: checkMsg("ste"), roll: new D20Roll("1d20") }));
  check("Ambush shows on an Initiative roll", !!ambush.findSource(fighter, { message: checkMsg(null, "initiative"), roll: new D20Roll("1d20") }));
  check("Ambush hides on an Athletics check", ambush.findSource(fighter, { message: checkMsg("ath"), roll: new D20Roll("1d20") }) === null);
  check("Tactical Assessment shows on an Insight check", !!tacticalAssessment.findSource(fighter, { message: checkMsg("ins"), roll: new D20Roll("1d20") }));
}

/* ---------- 18. Great Weapon Master, Defensive Duelist, Mage Slayer (1.0.6) ---------- */
{
  const { heavyWeaponMastery, hew } = await load("scripts/roll-mods/modifiers/great-weapon-master.js");
  const { defensiveDuelist } = await load("scripts/roll-mods/modifiers/defensive-duelist.js");
  const { guardedMind, breakerReasons } = await load("scripts/roll-mods/modifiers/mage-slayer.js");
  const { getReaction } = await load("scripts/roll-mods/reactions.js");
  const tokenFor = (id, actor) => { const t = { documentName: "Token", id, uuid: `Scene.gw.Token.${id}`, name: actor.name, actor }; t.document = t; docs.set(t.uuid, t); return t; };

  /* Great Weapon Master */
  const brute = makeActor("gwm", "Brute");
  brute.system.attributes.prof = 3;
  const gwmItem = makeItem(brute, "great-weapon-master");
  gwmItem.type = "feat";
  const maul = { type: "weapon", name: "Maul", system: { type: { value: "martialM" }, properties: new Set(["hvy", "two"]), activities: [{ type: "attack" }] } };
  const dagger = { type: "weapon", name: "Dagger", system: { type: { value: "simpleM" }, properties: new Set(["fin", "lgt"]), activities: [{ type: "attack" }] } };
  const foe = makeActor("gwfoe", "Foe");
  foe.system.attributes.hp = { value: 20, max: 20 };
  const foeToken = tokenFor("gwfoe", foe);
  const swing = (weapon, { critical = false } = {}) => {
    const roll = new DamageRoll("2d6", {}, { type: "bludgeoning" });
    roll.isCritical = critical;
    const m = makeMessage({ id: `gwd${++itemCount}`, type: "damage", rolls: [roll], speaker: { actor: "gwm" }, system: { targets: [{ token: foeToken.uuid, actor: foe.uuid }] } });
    m.getAssociatedItem = () => weapon;
    m.getAssociatedActivity = () => ({ type: "attack" });
    return { message: m, roll };
  };
  const heavySwing = swing(maul);
  const heavySource = heavyWeaponMastery.findSource(brute, heavySwing);
  check("Heavy Weapon Mastery shows under a Heavy weapon hit with the proficiency bonus", heavySource?.label?.includes("+3"), JSON.stringify(heavySource));
  check("Heavy Weapon Mastery hides for a weapon without the Heavy property", heavyWeaponMastery.findSource(brute, swing(dagger)) === null);
  check("Heavy Weapon Mastery hides without the feat", heavyWeaponMastery.findSource(makeActor("nogwm", "Plain"), heavySwing) === null);
  const gwmBefore = created.length;
  const addedRolls = [];
  heavySwing.message.update = async data => { addedRolls.push(data); };
  await heavyWeaponMastery.use({ message: heavySwing.message, rollIndex: 0, actor: brute, source: gwmItem });
  const gwmUpdate = addedRolls[0] ?? {};
  check("Heavy Weapon Mastery adds one extra damage roll and a used entry",
    gwmUpdate.rolls?.length === 2 && gwmUpdate[`flags.${MODULE_ID}.used`]?.[0]?.id === "heavyWeaponMastery", JSON.stringify(gwmUpdate).slice(0, 200));

  const plainHit = swing(maul);
  check("Hew hides on an ordinary melee hit", hew.findSource(brute, plainHit) === null);
  const critSource = hew.findSource(brute, swing(maul, { critical: true }));
  check("Hew shows on a melee Critical Hit and says it takes the bonus action", critSource?.label?.includes("bonus action"), JSON.stringify(critSource));
  foe.system.attributes.hp.value = 0;
  check("Hew hides when the target was already at 0 hit points", hew.findSource(brute, swing(maul)) === null);
  // The damage is rolled first, then the tray drops the creature
  const killingBlow = swing(maul);
  killingBlow.message.timestamp -= 5;
  Hooks.callAll("updateActor", foe, { system: { attributes: { hp: { value: 0 } } } }, {}, "gm");
  check("Hew shows once the target drops to 0 after the damage", !!hew.findSource(brute, killingBlow));
  // The redraw read chatLog(), whose copy lasts until the next tick
  await tick();
  foe.system.attributes.hp.value = 20;
  check("Hew hides on a ranged weapon hit", hew.findSource(brute, (() => { const s = swing(maul, { critical: true }); s.message.getOriginatingMessage = () => ({ getAssociatedRolls: () => [{ system: { mode: "ranged" }, rolls: [new D20Roll("1d20")] }] }); return s; })()) === null);
  game.user.targets = new Set();
  const hewCard = swing(maul, { critical: true });
  await hew.use({ message: hewCard.message, actor: brute, source: gwmItem, event: {} });
  check("Hew warns when no creature is targeted", notes.some(([, m]) => String(m).includes("target one creature")), JSON.stringify(notes.slice(-2)));
  game.user.targets = new Set([foeToken]);
  const hewUsed = [];
  hewCard.message.update = async data => { hewUsed.push(data); };
  maul.system.activities[0].use = async () => ({ message: { getAssociatedRolls: () => [{}] } });
  await hew.use({ message: hewCard.message, actor: brute, source: gwmItem, event: {} });
  const hewEntry = hewUsed[0]?.[`flags.${MODULE_ID}.used`]?.[0];
  check("Hew posts the weapon's card and records the used entry", hewEntry?.id === "hew" && hewEntry.target === "Foe" && hewEntry.weapon === "Maul", JSON.stringify(hewUsed));
  check("Hew's used marker mentions the bonus action", hew.usedTooltip(hewEntry).includes("bonus action"));
  game.user.targets = new Set();

  /* Defensive Duelist */
  const duelist = makeActor("dd", "Duelist");
  duelist.system.attributes.prof = 3;
  const duelEffect = { _id: "eff", toObject: () => ({ _id: "eff", name: "Defensive Duelist", system: { changes: [{ key: "system.attributes.ac.bonus", value: "@prof" }] }, duration: {}, flags: {} }) };
  const duelFeat = makeItem(duelist, "defensive-duelist", { effects: [duelEffect] });
  duelFeat.type = "feat";
  duelFeat.effects.contents = [duelEffect];
  const rapier = { type: "weapon", name: "Rapier", system: { equipped: true, properties: new Set(["fin"]) } };
  duelist.items = [rapier];
  duelist.deleteEmbeddedDocuments = async (kind, ids) => { duelist.deletedIds = ids; };
  const duelToken = tokenFor("dd", duelist);
  const hitRoll = new D20Roll("1d20", {}, { target: 14 });
  hitRoll._total = 15;
  const incoming = () => {
    const m = makeMessage({ id: `ddm${++itemCount}`, type: "attack", rolls: [hitRoll], speaker: { actor: "gwfoe" }, system: { mode: "oneHanded", targets: [{ token: duelToken.uuid, actor: duelist.uuid, ac: 14 }] } });
    m.getAssociatedActivity = () => ({ getActionType: () => "mwak" });
    return m;
  };
  const attackOn = incoming();
  const duelSources = defensiveDuelist.findSources({ message: attackOn, roll: hitRoll, user: player, used: [] });
  check("Defensive Duelist is offered against a melee hit with a Finesse weapon in hand",
    duelSources.length === 1 && duelSources[0].source.label.includes("17"), JSON.stringify(duelSources.map(s => s.source.label)));
  rapier.system.properties = new Set(["lgt"]);
  check("Defensive Duelist hides without a Finesse weapon", defensiveDuelist.findSources({ message: attackOn, roll: hitRoll, user: player, used: [] }).length === 0);
  rapier.system.properties = new Set(["fin"]);
  const rangedOn = incoming();
  rangedOn.system.mode = "ranged";
  check("Defensive Duelist hides on a ranged attack", !defensiveDuelist.appliesTo(rangedOn));
  check("Defensive Duelist is a registered reaction", !!getReaction("defensiveDuelist"));

  const effectsBefore = created.length;
  const okDuel = await defensiveDuelist.apply({ message: attackOn, actor: duelist, source: duelFeat });
  const duelEntry = getProperty(attackOn.flags, `${MODULE_ID}.used`)?.[0];
  check("Defensive Duelist raises the saved AC by the proficiency bonus",
    okDuel === true && attackOn.system.targets[0].ac === 17 && duelEntry?.id === "defensiveDuelist" && duelEntry.refundable === true, JSON.stringify(attackOn.system.targets));
  const placedDuel = created.slice(effectsBefore).map(c => c.effect).find(Boolean);
  check("Defensive Duelist places the feat's effect until the next turn, tagged with the attack",
    placedDuel?.flags?.[MODULE_ID]?.defensiveDuelist === attackOn.id && placedDuel.duration?.expiry === "turnStart" && !placedDuel._id, JSON.stringify(placedDuel));
  check("Defensive Duelist refuses a second use on the same attack", (await defensiveDuelist.apply({ message: attackOn, actor: duelist, source: duelFeat })) === false);
  duelist.effects = [flagged({ id: "live", active: true, flags: { [MODULE_ID]: { defensiveDuelist: attackOn.id } } })];
  check("Defensive Duelist hides while its effect is still up", defensiveDuelist.findSources({ message: incoming(), roll: hitRoll, user: player, used: [] }).length === 0);
  await defensiveDuelist.undo({ message: attackOn, entryIndex: 0, entry: duelEntry, actor: duelist });
  check("Defensive Duelist's undo puts the AC back and removes the effect", attackOn.system.targets[0].ac === 14 && duelist.deletedIds?.[0] === "live", JSON.stringify({ ac: attackOn.system.targets[0].ac, ids: duelist.deletedIds }));
  duelist.effects = [];
  const forgedFeat = makeItem(makeActor("dd2", "Faker"), "great-weapon-master");
  forgedFeat.type = "feat";
  check("Defensive Duelist refuses a source that isn't the feat", (await defensiveDuelist.apply({ message: incoming(), actor: duelist, source: forgedFeat })) === false);

  /* Mage Slayer: Guarded Mind */
  const slayer = makeActor("ms", "Slayer");
  const slayerFeat = makeItem(slayer, "mage-slayer", { uses: { value: 1, max: 1, spent: 0 } });
  slayerFeat.type = "feat";
  const spentCalls = [];
  slayerFeat.update = async data => { spentCalls.push(data); };
  const failedSave = ability => {
    const roll = new D20Roll("1d20", {}, { target: 14 });
    roll._total = 8;
    return { roll, message: makeMessage({ id: `msv${++itemCount}`, type: "save", rolls: [roll], speaker: { actor: "ms" }, system: { ability, type: "ability" } }) };
  };
  const wisSave = failedSave("wis");
  const guardSource = guardedMind.findSource(slayer, wisSave);
  check("Guarded Mind shows on a failed Wisdom save", guardSource?.uses === 1 && guardSource.label.includes("14"), JSON.stringify(guardSource));
  check("Guarded Mind hides on a Dexterity save", guardedMind.findSource(slayer, failedSave("dex")) === null);
  check("Guarded Mind hides on a concentration save", guardedMind.findSource(slayer, failedSave("con")) === null);
  const passed = failedSave("int");
  passed.roll._total = 16;
  check("Guarded Mind hides on a save that already succeeded", guardedMind.findSource(slayer, passed) === null);
  slayerFeat.system.uses.value = 0;
  check("Guarded Mind hides with no use left", guardedMind.findSource(slayer, wisSave) === null);
  slayerFeat.system.uses.value = 1;

  const saveUpdates = [];
  wisSave.message.update = async data => { saveUpdates.push(data); setProperty(wisSave.message, "flags", { ...wisSave.message.flags, [MODULE_ID]: { used: data[`flags.${MODULE_ID}.used`] } }); };
  await guardedMind.use({ message: wisSave.message, rollIndex: 0, actor: slayer, source: slayerFeat });
  const savedRoll = saveUpdates[0]?.rolls?.[0];
  const guardEntry = saveUpdates[0]?.[`flags.${MODULE_ID}.used`]?.[0];
  check("Guarded Mind sets the save's total to the DC and keeps the old roll", savedRoll?.total === 14 && guardEntry?.before?.total === 8 && guardEntry.refundable === true, JSON.stringify(saveUpdates[0]).slice(0, 240));
  check("Guarded Mind spends the feat's use after saving the roll", spentCalls[0]?.["system.uses.spent"] === 1, JSON.stringify(spentCalls));
  wisSave.message.rolls = [Roll.fromData(savedRoll)];
  wisSave.message.rolls[0].formula = savedRoll.formula;
  await guardedMind.refund({ message: wisSave.message, entryIndex: 0, entry: guardEntry, actor: slayer });
  const undoUpdate = saveUpdates.at(-1);
  check("Guarded Mind's undo restores the roll and gives the use back",
    undoUpdate?.rolls?.[0]?.total === 8 && undoUpdate[`flags.${MODULE_ID}.used`]?.[0]?.refunded === true && spentCalls.at(-1)?.["system.uses.spent"] === 0, JSON.stringify({ undoUpdate, spentCalls }).slice(0, 300));
  wisSave.message.rolls = [Object.assign(new D20Roll("1d20", {}, { target: 14 }), { _total: 19, formula: "changed" })];
  const refusedCount = saveUpdates.length;
  await guardedMind.refund({ message: wisSave.message, entryIndex: 0, entry: guardEntry, actor: slayer });
  check("Guarded Mind's undo is refused once the roll changed", saveUpdates.length === refusedCount);

  /* Mage Slayer: Concentration Breaker */
  const caster = makeActor("cb", "Caster");
  caster.concentration = { effects: new Set(["fx"]) };
  const hitFromSlayer = makeMessage({ id: "cbhit", type: "damage", speaker: { actor: "ms" } });
  hitFromSlayer.getAssociatedActor = () => slayer;
  Hooks.call("dnd5e.preApplyDamage", caster, 6, {}, { origin: hitFromSlayer });
  const promptDoc = { type: "prompt", system: { buttons: [{ type: "concentration" }] }, speaker: { actor: "cb" }, updateSource(data) { this.updated = data; } };
  Hooks.call("preCreateChatMessage", promptDoc, {}, {}, "gm");
  const marked = promptDoc.updated?.flags?.[MODULE_ID]?.concentrationBreaker;
  check("a Mage Slayer's hit marks the concentration prompt that follows", marked?.by === slayer.uuid, JSON.stringify(promptDoc.updated));
  const otherPrompt = { type: "prompt", system: { buttons: [{ type: "concentration" }] }, speaker: { actor: "cb" }, updateSource(data) { this.updated = data; } };
  Hooks.call("preCreateChatMessage", otherPrompt, {}, {}, "gm");
  check("the mark is used up by one prompt", !otherPrompt.updated);
  Hooks.call("dnd5e.preApplyDamage", caster, 6, {}, { origin: { getAssociatedActor: () => caster } });
  const selfPrompt = { type: "prompt", system: { buttons: [{ type: "concentration" }] }, speaker: { actor: "cb" }, updateSource(data) { this.updated = data; } };
  Hooks.call("preCreateChatMessage", selfPrompt, {}, {}, "gm");
  check("damage from a creature without Mage Slayer marks nothing", !selfPrompt.updated);

  // N10: damage that never reached the actor leaves no note for a later prompt
  Hooks.call("dnd5e.preApplyDamage", caster, 6, {}, { origin: hitFromSlayer });
  Hooks.callAll("dnd5e.applyDamage", caster, 6, {});
  const lateBreaker = { type: "prompt", system: { buttons: [{ type: "concentration" }] }, speaker: { actor: "cb" }, updateSource(data) { this.updated = data; } };
  Hooks.call("preCreateChatMessage", lateBreaker, {}, {}, "gm");
  check("a note left over once the damage was applied marks no later prompt (N10)", !lateBreaker.updated);
  Hooks.call("dnd5e.preApplyDamage", caster, 6, {}, { origin: hitFromSlayer });
  Hooks.call("preCreateChatMessage", Object.assign({ type: "prompt", system: { buttons: [{ type: "concentration" }] }, speaker: { actor: "cb" }, updateSource(data) { this.updated = data; } }), {}, {}, "gm");

  const breakerPrompt = makeMessage({ id: "cbprompt", type: "prompt", speaker: { actor: "cb" }, flags: { [MODULE_ID]: { concentrationBreaker: marked } } });
  messages.contents = [...messages.values()];
  const reasons = breakerReasons(caster);
  check("the next concentration save gets a Disadvantage tag", reasons.length === 1 && reasons[0].mode === -1 && reasons[0].who === "breaker" && reasons[0].by === "Slayer", JSON.stringify(reasons));
  makeMessage({ id: "cbsave", type: "save", speaker: { actor: "cb" }, system: { ability: "con", type: "concentration" } });
  messages.contents = [...messages.values()];
  await tick();
  check("a later concentration save answers the prompt, so the next one is normal", breakerReasons(caster).length === 0);
  messages.delete("cbsave");
  breakerPrompt.flags[MODULE_ID].concentrationBreaker = { by: "Actor.nobody", name: "Nobody" };
  messages.contents = [...messages.values()];
  check("a mark naming a creature without Mage Slayer gives nothing", breakerReasons(caster).length === 0);
  breakerPrompt.flags[MODULE_ID].concentrationBreaker = marked;
  breakerPrompt.author = player;
  slayer.testUserPermission = () => false;
  check("a mark written by someone who doesn't own the Mage Slayer gives nothing", breakerReasons(caster).length === 0);
  slayer.testUserPermission = () => true;
  await game.settings.set(MODULE_ID, "mageSlayerEnabled", false);
  check("Concentration Breaker is off with its setting", breakerReasons(caster).length === 0 && guardedMind.findSource(slayer, failedSave("wis")) !== null && !guardedMind.enabled());
  await game.settings.set(MODULE_ID, "mageSlayerEnabled", true);
  for (const id of ["cbprompt", "cbhit"]) messages.delete(id);
  messages.contents = [...messages.values()];
}

/* ---------- 19. Sorcerer Metamagic (1.0.7) ---------- */
{
  const { metamagicDamage, metamagicAttack, metamagicCast, metamagicSaveReasons, distantCovers } = await load("scripts/roll-mods/modifiers/metamagic.js");
  const Die = foundry.dice.terms.Die;
  // A damage roll whose dice survive a copy through toJSON and fromData
  class SpellRoll extends DamageRoll {
    toJSON() { return { ...super.toJSON(), dice: this.terms.map(t => ({ faces: t.faces, results: t.results.map(r => ({ ...r })), modifiers: t.modifiers ?? [] })) }; }
    static fromData(data) {
      const r = new SpellRoll(data.formula, {}, foundry.utils.deepClone(data.options));
      r._total = data.total;
      r.terms = data.dice.map(d => new Die({ ...d }));
      return r;
    }
  }
  const spellRoll = (values, type = "fire") => {
    const r = new SpellRoll("4d6", {}, { type });
    r.terms = [new Die({ faces: 6, results: values.map(result => ({ result, active: true })), modifiers: [] })];
    r._total = values.reduce((a, b) => a + b, 0);
    return r;
  };
  // Answers for each dialog in turn
  const queue = [];
  const queued = async config => (queue.length ? answer(queue.shift())(config) : null);
  api.DialogV2.wait = queued;
  // Rerolled dice come up 5, one term per die in the formula
  const RealRoll = globalThis.Roll;
  globalThis.Roll = class extends RealRoll {
    constructor(formula, ...rest) {
      super(formula, ...rest);
      this.terms = String(formula).split("+").map(part => part.trim()).filter(Boolean)
        .map(part => new Term({ faces: Number(part.split("d")[1]) || 0, total: 5, results: [{ result: 5, active: true }] }));
    }
  };

  const sorc = makeActor("sorc7", "Sorcerer");
  sorc.system.abilities.cha = { mod: 3 };
  const font = makeItem(sorc, "font-of-magic", { uses: { value: 5, max: 5, spent: 0 } });
  const fontUpdates = [];
  font.update = async data => { fontUpdates.push(data); };
  for (const id of ["empowered-spell", "transmuted-spell", "seeking-spell", "distant-spell", "heightened-spell", "careful-spell", "extended-spell"]) makeItem(sorc, id);
  const fireball = { id: "fb7", type: "spell", name: "Fireball", system: { duration: { units: "inst" } } };
  const spellMessage = (id, type, rolls, extra = {}) => {
    const m = makeMessage({ id, type, rolls, speaker: { actor: "sorc7" }, author: player, ...extra });
    m.getAssociatedItem = () => fireball;
    m.getAssociatedActor = () => sorc;
    const saved = [];
    m.update = async data => { saved.push(data); if (data[`flags.${MODULE_ID}.used`]) setProperty(m.flags, `${MODULE_ID}.used`, data[`flags.${MODULE_ID}.used`]); };
    m.saved = saved;
    return m;
  };

  /* Empowered and Transmuted under spell damage */
  const fire = spellRoll([1, 5, 2, 6]);
  const dmg = spellMessage("mm-dmg", "damage", [fire]);
  const dmgSource = metamagicDamage.findSource(sorc, { message: dmg, roll: fire });
  check("Metamagic shows under spell damage with the Sorcery Points as a badge", dmgSource?.uses === 5, JSON.stringify(dmgSource));
  const weaponHit = spellMessage("mm-w", "damage", [fire]);
  weaponHit.getAssociatedItem = () => ({ type: "weapon" });
  check("Metamagic hides under weapon damage", metamagicDamage.findSource(sorc, { message: weaponHit, roll: fire }) === null);
  queue.push("empowered", "2");
  await metamagicDamage.use({ message: dmg, rollIndex: 0, actor: sorc });
  const empowered = dmg.saved[0];
  const empEntry = empowered?.[`flags.${MODULE_ID}.used`]?.[0];
  check("Empowered Spell rerolls the chosen number of lowest dice and the new rolls stand",
    empowered?.rolls?.[0]?.total === 21 && empEntry?.option === "empowered" && empEntry.from === "1, 2" && empEntry.to === "5, 5", JSON.stringify(empowered).slice(0, 300));
  check("Empowered Spell spends 1 Sorcery Point after saving the roll", fontUpdates[0]?.["system.uses.spent"] === 1, JSON.stringify(fontUpdates));

  // Piercer swaps a die the same way, through swapDieResults() in rolls.js (review audit, roll internals)
  const { piercer } = await load("scripts/roll-mods/modifiers/damage-type-feats.js");
  const stab = spellRoll([1, 4], "piercing");
  const stabMsg = spellMessage("pierce-dmg", "damage", [stab]);
  await piercer.use({ message: stabMsg, actor: sorc, source: makeItem(sorc, "piercer") });
  const pierced = stabMsg.saved[0]?.rolls?.[0];
  const piercedEntry = stabMsg.saved[0]?.[`flags.${MODULE_ID}.used`]?.[0];
  check("Piercer rerolls the lowest piercing die and the total is worked out again from the dice",
    pierced?.total === 8 && piercedEntry?.from === 1 && piercedEntry.to === 4, JSON.stringify(stabMsg.saved[0]).slice(0, 300));

  const fire2 = spellRoll([3, 3]);
  const dmg2 = spellMessage("mm-dmg2", "damage", [fire2]);
  queue.push("transmuted", "cold");
  await metamagicDamage.use({ message: dmg2, rollIndex: 0, actor: sorc });
  check("Transmuted Spell changes the roll's damage type", dmg2.saved[0]?.rolls?.[0]?.options?.type === "cold", JSON.stringify(dmg2.saved[0]).slice(0, 200));

  const radiant = spellMessage("mm-dmg3", "damage", [spellRoll([2], "radiant")]);
  const shown = [];
  api.DialogV2.wait = async config => { shown.push(config.content); return null; };
  await metamagicDamage.use({ message: radiant, rollIndex: 0, actor: sorc });
  check("Transmuted Spell isn't offered for radiant damage", !shown.join("").includes('value="transmuted"'), shown.join("").slice(0, 300));
  api.DialogV2.wait = queued;

  /* Seeking and Distant under a spell attack */
  const missRoll = new D20Roll("1d20", {}, { target: 15 });
  missRoll._total = 8;
  const missed = spellMessage("mm-atk", "attack", [missRoll]);
  check("Seeking Spell is offered under a missed spell attack", !!metamagicAttack.findSource(sorc, { message: missed, roll: missRoll }));
  const hitRoll7 = new D20Roll("1d20", {}, { target: 15 });
  hitRoll7._total = 18;
  check("Seeking Spell hides under a hit", metamagicAttack.findSource(sorc, { message: spellMessage("mm-hit", "attack", [hitRoll7]), roll: hitRoll7 }) === null);
  const outReason = gap => ({ key: "longRange", mode: 0, who: "range", out: true, target: "Goblin", distance: `${gap} ft`, limit: "60 ft", gap, long: 60, units: "ft", touch: false });
  const farRoll = new D20Roll("1d20", {}, { target: 15, [MODULE_ID]: { reasons: [outReason(100)] } });
  farRoll._total = 18;
  const far = spellMessage("mm-far", "attack", [farRoll]);
  check("Distant Spell is offered when the target is inside twice the range", !!metamagicAttack.findSource(sorc, { message: far, roll: farRoll }));
  check("the out-of-range warning names Distant Spell when it would cover it",
    distantCovers(sorc, { item: fireball }, outReason(100))?.system?.identifier === "distant-spell" && distantCovers(sorc, { item: fireball }, outReason(130)) === null);
  const tooFar = new D20Roll("1d20", {}, { target: 15, [MODULE_ID]: { reasons: [outReason(130)] } });
  tooFar._total = 18;
  check("Distant Spell hides past twice the range", metamagicAttack.findSource(sorc, { message: spellMessage("mm-far2", "attack", [tooFar]), roll: tooFar }) === null);
  await metamagicAttack.use({ message: far, rollIndex: 0, actor: sorc });
  const distantReason = far.saved[0]?.rolls?.[0]?.options?.[MODULE_ID]?.reasons?.[0];
  check("Distant Spell turns the out-of-range tag into a Distant Spell tag", distantReason?.distant === true && distantReason.feature === "distant-spell", JSON.stringify(far.saved[0]).slice(0, 300));

  /* Careful, Heightened and Extended on the cast card */
  const goblin = makeActor("gob7", "Goblin");
  const orc = makeActor("orc7", "Orc");
  const castCard = id => {
    const m = spellMessage(id, "usage", [], { system: { targets: [{ actor: goblin.uuid, token: "Scene.s.Token.g", name: "Goblin" }, { actor: orc.uuid, token: "Scene.s.Token.o", name: "Orc" }] } });
    m.getAssociatedActivity = () => ({ type: "save", duration: { units: "inst" } });
    m.getAssociatedRolls = () => [];
    return m;
  };
  const careful = castCard("mm-card");
  check("Metamagic shows on a save spell's cast card", !!metamagicCast.findSource(sorc, { message: careful }));
  queue.push("careful", "0");
  await metamagicCast.use({ message: careful, actor: sorc });
  const carefulEntry = careful.saved[0]?.[`flags.${MODULE_ID}.used`]?.[0];
  check("Careful Spell records the chosen creatures on the card", carefulEntry?.option === "careful" && carefulEntry.targets?.length === 1 && carefulEntry.targets[0].actor === goblin.uuid, JSON.stringify(careful.saved));
  check("one Metamagic option per casting: the card offers no more", metamagicCast.findSource(sorc, { message: careful }) === null);
  const fromCard = card => ({ data: { system: { origin: card.id } } });
  const carefulReasons = metamagicSaveReasons(goblin, fromCard(careful));
  check("a Careful creature's save from the card succeeds automatically", carefulReasons.length === 1 && carefulReasons[0].succeed === true, JSON.stringify(carefulReasons));
  check("a creature that wasn't chosen gets no Careful tag", metamagicSaveReasons(orc, fromCard(careful)).length === 0);

  const failing = new D20Roll("1d20", {}, { target: 15, [MODULE_ID]: { reasons: carefulReasons } });
  (await load("scripts/roll-mods/advantage.js")).wrapForcedRolls([failing]);
  await failing.evaluate();
  check("the save's total is raised to the DC", failing.total === 15 && failing.options[MODULE_ID].reasons[0].rolled === 4, String(failing.total));

  const hit = makeMessage({ id: "mm-cdmg", type: "damage" });
  hit.getOriginatingMessage = () => careful;
  const halfFor = actor => { const options = { multiplier: 0.5, origin: hit }; Hooks.call("dnd5e.preCalculateDamage", actor, [], options); return options.multiplier; };
  check("a Careful creature takes no damage where it would take half", halfFor(goblin) === 0 && halfFor(orc) === 0.5);

  sorc.testUserPermission = () => false;
  check("Careful entries on a card its author couldn't have spent are ignored", metamagicSaveReasons(goblin, fromCard(careful)).length === 0 && halfFor(goblin) === 0.5);
  sorc.testUserPermission = () => true;

  const heightened = castCard("mm-card2");
  queue.push("heightened", orc.uuid);
  await metamagicCast.use({ message: heightened, actor: sorc });
  const heightReasons = metamagicSaveReasons(orc, fromCard(heightened));
  check("Heightened Spell gives the chosen creature Disadvantage on saves from the card", heightReasons.length === 1 && heightReasons[0].mode === -1, JSON.stringify(heightReasons));
  check("Heightened Spell costs 2 Sorcery Points", fontUpdates.at(-1)?.["system.uses.spent"] === 2, JSON.stringify(fontUpdates));

  const longSpell = { id: "hp7", type: "spell", name: "Hold Person", system: { duration: { units: "minute" } } };
  const concentrating = flagged({ id: "conc", name: "Concentrating", flags: { dnd5e: { item: { id: "hp7" } } } });
  sorc.items = Object.assign([longSpell], { get: id => (id === "hp7" ? longSpell : null) });
  sorc.concentration = { effects: new Set([concentrating]) };
  const extendCard = castCard("mm-card3");
  extendCard.getAssociatedItem = () => longSpell;
  extendCard.getAssociatedActivity = () => ({ type: "utility", duration: { units: "minute" } });
  queue.push("extended");
  await metamagicCast.use({ message: extendCard, actor: sorc });
  const extendedReasons = metamagicSaveReasons(sorc, {}, { concentration: true });
  check("Extended Spell marks the concentration, and concentration saves get Advantage",
    concentrating.flags[MODULE_ID]?.extended === "mm-card3" && extendedReasons.length === 1 && extendedReasons[0].mode === 1, JSON.stringify(extendedReasons));
  check("an ordinary save gets no Extended tag", metamagicSaveReasons(sorc, {}).length === 0);

  await game.settings.set(MODULE_ID, "metamagic", []);
  check("Metamagic is off with nothing ticked", !metamagicDamage.enabled() && metamagicSaveReasons(goblin, fromCard(careful)).length === 0);
  await game.settings.set(MODULE_ID, "metamagic", ["empowered", "transmuted", "seeking", "distant", "heightened", "careful", "extended"]);
  globalThis.Roll = RealRoll;
  api.DialogV2.wait = realWait;
}

/* ---------- 20. Flurry of Blows and Open Hand Technique (1.0.8) ---------- */
{
  const { flurryStrike, flurryStrikes } = await load("scripts/roll-mods/modifiers/flurry-of-blows.js");
  const { openHand } = await load("scripts/roll-mods/modifiers/open-hand.js");
  const monk = makeActor("ohm", "Open Hand Monk");
  const foe = makeActor("ohfoe", "Bandit");
  const toggled = [];
  foe.toggleStatusEffect = async (id, { active }) => { toggled.push({ id, active }); foe.statuses.add(id); };
  foe.rollSavingThrow = async () => [{ total: 3 }];
  const foeToken = { documentName: "Token", id: "ohfoe", uuid: "Scene.oh.Token.ohfoe", name: "Bandit", actor: foe };
  docs.set(foeToken.uuid, foeToken);
  const otherToken = { documentName: "Token", id: "ohother", uuid: "Scene.oh.Token.ohother", name: "Other", actor: makeActor("ohother", "Other") };
  docs.set(otherToken.uuid, otherToken);

  const focus = makeItem(monk, "monks-focus", { activities: [
    { id: "2ghJTBhilLrFn9xT", type: "utility", name: "Flurry of Blows" },
    { id: "r0ou3Al6Dn3tgUC6", type: "utility", name: "Flurry of Blows (Heightened)" },
    { id: "7xj7b6e8tDznDSrE", type: "utility", name: "Patient Defense (Focus Point)" }
  ] });
  const [flurry, heightened, patient] = focus.system.activities;
  check("Flurry of Blows grants two strikes, the Heightened activity three, other Focus activities none",
    flurryStrikes(flurry) === 2 && flurryStrikes(heightened) === 3 && flurryStrikes(patient) === null);

  // The posted Unarmed Strike card and its strike rolls
  const strikeRolls = [];
  let usedWith = null;
  const unarmedAttack = { type: "attack" };
  const unarmed = makeItem(monk, "unarmed-strike", { activities: [unarmedAttack] });
  const flurryMsg = makeMessage({ id: "flurrycard", type: "usage", speaker: { actor: "ohm" } });
  flurryMsg.getAssociatedItem = () => unarmed;
  flurryMsg.getAssociatedRolls = kind => (kind === "attack" ? strikeRolls : []);
  flurryMsg.getAssociatedActivity = () => ({
    type: "attack",
    rollAttack: async (config, dialog, message) => { const r = new D20Roll("1d20"); r._total = 18; strikeRolls.push(message); return [r]; },
    rollDamage: async () => [new DamageRoll("1d6")]
  });
  unarmedAttack.use = async (usage, dialog, message) => {
    usedWith = { usage, message };
    setProperty(flurryMsg.flags, `${MODULE_ID}.flurry`, message.data.flags[MODULE_ID].flurry);
    return { message: flurryMsg };
  };
  gm.targets = new Set([{ document: foeToken }]);
  Hooks.callAll("dnd5e.postUseActivity", flurry);
  await tick();
  check("using Flurry of Blows posts the Unarmed Strike card with nothing spent and rolls the first strike",
    usedWith?.usage?.consume === false && flurryMsg.getFlag(MODULE_ID, "flurry")?.total === 2 && strikeRolls.length === 1
      && strikeRolls[0].data.flags[MODULE_ID].flurryFrom === "flurrycard", JSON.stringify({ usedWith, strikeRolls }));
  check("the Flurry card's button counts the strike left", flurryStrike.findSource(monk, { message: flurryMsg })?.uses === 1);
  await flurryStrike.use({ message: flurryMsg, actor: monk, event: { shiftKey: true } });
  check("a Shift-click rolls the rest and stops at the total", strikeRolls.length === 2 && flurryStrike.findSource(monk, { message: flurryMsg }) === null);
  // With RSR's quick roll the card's own attack is the first strike
  const flurryUse = unarmedAttack.use;
  fakeRsr(unarmedAttack, { prefix: "flurry", makeCard: () => makeMessage({ id: "flurry-rsr", type: "usage", speaker: { actor: "ohm" } }) });
  Hooks.callAll("dnd5e.postUseActivity", flurry);
  await tick();
  check("duplicate rolls: with RSR's quick roll on, a Flurry card ends with one attack, RSR's",
    rollsOn(messages.get("flurry-rsr"), "attack").length === 1 && rollsOn(messages.get("flurry-rsr"))[0].by === "rsr", JSON.stringify(messages.get("flurry-rsr")?.rolled));
  Object.assign(unarmedAttack, { use: flurryUse });
  delete unarmedAttack.rollAttack;
  delete unarmedAttack.rollDamage;
  gm.targets = new Set();
  const plainCard = makeMessage({ id: "plainunarmed", type: "usage", speaker: { actor: "ohm" } });
  plainCard.getAssociatedItem = () => unarmed;
  check("an ordinary Unarmed Strike card gets no Flurry button", flurryStrike.findSource(monk, { message: plainCard }) === null);

  // Open Hand Technique under a Flurry hit
  const addled = { _id: "uQ474o5Wsv3sEAJK", name: "Addled", toObject() { return { _id: this._id, name: "Addled", system: { changes: [] } }; }, uuid: "Item.oht.ActiveEffect.addled" };
  const technique = makeItem(monk, "open-hand-technique", { activities: [
    { id: "1jdSaWanuRrdkVs3", type: "utility", name: "Addle", applicableEffects: [addled] },
    { id: "XoaS0RtDCGAqrQsf", type: "save", name: "Push", save: { ability: new Set(["str"]), dc: { value: 15 } } },
    { id: "5Qgc0K3TfuonkPIG", type: "save", name: "Topple", save: { ability: new Set(["dex"]), dc: { value: 15 } } }
  ] });
  const hit = (flags = { [MODULE_ID]: { flurryFrom: "flurrycard" } }) => makeMessage({
    id: `ohdmg${++itemCount}`, type: "damage", rolls: [new DamageRoll("1d6", {}, { type: "bludgeoning" })], speaker: { actor: "ohm" },
    author: player, flags, system: { targets: [{ token: foeToken.uuid, actor: foe.uuid }] }
  });
  check("Open Hand shows under a Flurry hit", !!openHand.findSource(monk, { message: hit() }));
  check("Open Hand hides under an ordinary Unarmed Strike hit", openHand.findSource(monk, { message: hit({}) }) === null);

  // GM side: Addle
  const addleHit = hit();
  check("openHandAddle refuses while the setting is off", await (async () => {
    await game.settings.set(MODULE_ID, "openHandEnabled", false);
    const refused = (await ask("openHandAddle", { messageId: addleHit.id, target: foeToken.uuid })) === false;
    await game.settings.set(MODULE_ID, "openHandEnabled", true);
    return refused;
  })());
  check("openHandAddle refuses a hit that wasn't a Flurry strike", (await ask("openHandAddle", { messageId: hit({}).id, target: foeToken.uuid })) === false);
  check("openHandAddle refuses a creature that isn't the hit's target", (await ask("openHandAddle", { messageId: addleHit.id, target: otherToken.uuid })) === false);
  monk.testUserPermission = () => false;
  check("openHandAddle refuses a user who doesn't own the monk", (await ask("openHandAddle", { messageId: addleHit.id, target: foeToken.uuid })) === false);
  monk.testUserPermission = () => true;
  const before = created.length;
  const addleResult = await ask("openHandAddle", { messageId: addleHit.id, target: foeToken.uuid });
  const placed = created.slice(before).map(c => c.effect).find(Boolean);
  const addleEntry = getProperty(addleHit.flags, `${MODULE_ID}.used`)?.[0];
  check("openHandAddle places a copy of Addled on the target with an undo",
    addleResult === true && placed?.name === "Addled" && placed.flags?.[MODULE_ID]?.openHandFrom === addleHit.id
      && addleEntry?.result === "addled" && addleEntry.refundable === true, JSON.stringify({ placed, addleEntry }));
  check("one technique per hit: Addle twice is refused and the icon is gone",
    (await ask("openHandAddle", { messageId: addleHit.id, target: foeToken.uuid })) === false && openHand.findSource(monk, { message: addleHit }) === null);

  // Undo
  let deleted = false;
  foe.effects = Object.assign([], { get: id => (id === "new" ? flagged({ id: "new", flags: { [MODULE_ID]: { openHandFrom: addleHit.id } }, delete: async () => { deleted = true; } }) : null) });
  await ask("openHandUndo", { messageId: addleHit.id, index: 0 });
  check("openHandUndo takes Addled off and the icon comes back",
    deleted && getProperty(addleHit.flags, `${MODULE_ID}.used`)[0].refunded === true && !!openHand.findSource(monk, { message: addleHit }));
  check("openHandUndo refuses an entry already undone", (await ask("openHandUndo", { messageId: addleHit.id, index: 0 })) === false);
  foe.effects = [];

  // GM side: Topple with automatic saves
  const toppleHit = hit();
  toppleHit.flags[MODULE_ID].used = [{ id: "openHand", technique: "topple", name: "Topple" }];
  check("openHandSave refuses while its setting is off", (await ask("openHandSave", { messageId: toppleHit.id, target: foeToken.uuid })) === false);
  await game.settings.set(MODULE_ID, "openHandAutoSaves", true);
  const toppleResult = await ask("openHandSave", { messageId: toppleHit.id, target: foeToken.uuid });
  check("openHandSave rolls the save and knocks a failed creature Prone",
    toppleResult === true && toggled.some(t => t.id === "prone" && t.active) && getProperty(toppleHit.flags, `${MODULE_ID}.used`)[0].result === "prone",
    JSON.stringify({ toppleResult, toggled }));
  check("openHandSave refuses a second request for the same hit", (await ask("openHandSave", { messageId: toppleHit.id, target: foeToken.uuid })) === false);
  await game.settings.set(MODULE_ID, "openHandAutoSaves", false);

  // Push undo only moves the token back to the spot pushToken() saved
  const moves = [];
  foeToken.flags = { [MODULE_ID]: { pushedFrom: { x: 100, y: 100 } } };
  flagged(foeToken);
  foeToken.update = async data => { moves.push(data); };
  const pushHit = hit();
  pushHit.flags[MODULE_ID].used = [{ id: "openHand", technique: "push", result: "pushed", refundable: true, pushed: { token: foeToken.uuid, from: { x: 0, y: 0 }, spaces: 3 } }];
  check("openHandUndo refuses a push whose saved spot doesn't match", (await ask("openHandUndo", { messageId: pushHit.id, index: 0 })) === false && !moves.length);
  pushHit.flags[MODULE_ID].used[0].pushed.from = { x: 100, y: 100 };
  await ask("openHandUndo", { messageId: pushHit.id, index: 0 });
  check("openHandUndo moves a pushed creature back", moves.length === 1 && moves[0].x === 100 && getProperty(pushHit.flags, `${MODULE_ID}.used`)[0].refunded === true);
}

/* ---------- 21. Sculpt Spells (1.0.9) ---------- */
{
  const { sculptSpells, sculptSaveReasons } = await load("scripts/roll-mods/modifiers/sculpt-spells.js");
  const wizard = makeActor("wiz9", "Evoker");
  wizard.prototypeToken = { disposition: 1 };
  makeItem(wizard, "sculpt-spells");
  const ally = makeActor("ally9", "Fighter");
  const foe = makeActor("foe9", "Ogre");
  const token = (id, disposition) => { const t = { uuid: `Scene.s.Token.${id}`, documentName: "Token", disposition }; docs.set(t.uuid, t); return t; };
  token("a9", 1);
  token("f9", -1);
  const spell = (school, level) => ({ type: "spell", name: school === "evo" ? "Fireball" : "Hypnotic Pattern", system: { school, level: 3 }, getRollData: () => ({ item: { level } }) });
  const sculptCard = (id, { school = "evo", level = 4, activity = "save", author = player } = {}) => {
    const m = makeMessage({ id, type: "usage", speaker: { actor: "wiz9" }, author, system: { targets: [
      { actor: wizard.uuid, token: "Scene.s.Token.w9", name: "Evoker" },
      { actor: ally.uuid, token: "Scene.s.Token.a9", name: "Fighter" },
      { actor: foe.uuid, token: "Scene.s.Token.f9", name: "Ogre" }
    ] } });
    m.getAssociatedItem = () => spell(school, level);
    m.getAssociatedActivity = () => ({ type: activity });
    m.getAssociatedActor = () => wizard;
    return m;
  };

  const fireballCard = sculptCard("sc-card");
  const source = sculptSpells.findSource(wizard, { message: fireballCard });
  check("Sculpt Spells shows on an Evocation save spell's cast card", !!source && source.label.includes("5"), JSON.stringify(source));
  check("Sculpt Spells hides on another school's spell", sculptSpells.findSource(wizard, { message: sculptCard("sc-ench", { school: "enc" }) }) === null);
  check("Sculpt Spells hides on a spell with no save", sculptSpells.findSource(wizard, { message: sculptCard("sc-atk", { activity: "attack" }) }) === null);
  check("Sculpt Spells hides for a caster without the feature", sculptSpells.findSource(ally, { message: fireballCard }) === null);

  let shownPicker = null;
  api.DialogV2.wait = async config => {
    shownPicker = config;
    const form = dom.window.document.createElement("form");
    form.innerHTML = config.content;
    return config.buttons[0].callback(null, { form });
  };
  await sculptSpells.use({ message: fireballCard, actor: wizard });
  check("the picker leaves the caster out and starts with allies ticked",
    !shownPicker.content.includes(">Evoker<") && /value="0" checked/.test(shownPicker.content) && !/value="1" checked/.test(shownPicker.content), shownPicker?.content);
  check("the limit is 1 plus the level the spell was cast at", shownPicker.content.includes("up to 5"), shownPicker?.content);
  const sculptEntry = getProperty(fireballCard.flags, `${MODULE_ID}.used`)?.[0];
  check("Sculpt Spells records the chosen creatures on the card", sculptEntry?.id === "sculptSpells" && sculptEntry.targets?.length === 1 && sculptEntry.targets[0].actor === ally.uuid, JSON.stringify(fireballCard.flags));
  check("the card offers Sculpt Spells only once", sculptSpells.findSource(wizard, { message: fireballCard }) === null);

  const fromCard = card => ({ data: { system: { origin: card.id } } });
  const reasons = sculptSaveReasons(ally, fromCard(fireballCard));
  check("a sculpted creature's save from the card succeeds automatically", reasons.length === 1 && reasons[0].succeed === true && reasons[0].who === "sculpt", JSON.stringify(reasons));
  check("a creature that wasn't chosen gets no Sculpt tag", sculptSaveReasons(foe, fromCard(fireballCard)).length === 0);

  const dmg = makeMessage({ id: "sc-dmg", type: "damage" });
  dmg.getOriginatingMessage = () => fireballCard;
  const halfFor = actor => { const options = { multiplier: 0.5, originatingMessage: dmg }; Hooks.call("dnd5e.preCalculateDamage", actor, [], options); return options.multiplier; };
  check("a sculpted creature takes no damage where it would take half", halfFor(ally) === 0 && halfFor(foe) === 0.5);

  wizard.testUserPermission = () => false;
  check("Sculpt entries on a card its author couldn't have made are ignored", sculptSaveReasons(ally, fromCard(fireballCard)).length === 0 && halfFor(ally) === 0.5);
  wizard.testUserPermission = () => true;

  const cantrip = sculptCard("sc-cantrip", { level: 0 });
  api.DialogV2.wait = answer("1");
  await sculptSpells.use({ message: cantrip, actor: wizard });
  check("more creatures than 1 plus the spell's level are refused", !getProperty(cantrip.flags, `${MODULE_ID}.used`)?.length);

  await game.settings.set(MODULE_ID, "sculptSpellsEnabled", false);
  check("Sculpt Spells is off with its setting", !sculptSpells.enabled() && sculptSaveReasons(ally, fromCard(fireballCard)).length === 0 && halfFor(ally) === 0.5);
  await game.settings.set(MODULE_ID, "sculptSpellsEnabled", true);
  api.DialogV2.wait = realWait;
}

/* ---------- 22. Vicious Mockery and more turn prompts (1.0.11) ---------- */
{
  const { addMarkReasons, useUpMarks, markOf } = await load("scripts/roll-mods/marks.js");
  const { findSources, promptActivity, ADDED_TURN_PROMPTS } = await load("scripts/roll-mods/turn-prompts.js");
  const { ADDED_CHOICES } = await load("scripts/settings.js");

  check("older worlds get the new turn prompts and the Vicious Mockery rule ticked once",
    ADDED_CHOICES.some(b => b.setting === "turnPrompts" && b.keys.length === 8 && b.keys.every(k => ADDED_TURN_PROMPTS.includes(k)))
    && ADDED_CHOICES.some(b => b.setting === "conditionRules" && b.keys.includes("viciousMockery")));

  // Vicious Mockery: the PHB Mocked effect on the target, matched by its source item
  const bard = makeActor("vm-bard", "Bard");
  const mockery = makeItem(bard, "vicious-mockery");
  Object.assign(mockery, { documentName: "Item", name: "Vicious Mockery" });
  docs.set(mockery.uuid, mockery);
  const ogre = makeActor("vm-ogre", "Ogre");
  const deleted = [];
  const mocked = flagged({
    uuid: "Actor.vm-ogre.ActiveEffect.mock", documentName: "ActiveEffect", disabled: false, active: true, isOwner: true, statuses: new Set(), flags: {},
    system: { origin: { item: mockery.uuid } }, async delete() { deleted.push(this.uuid); }
  });
  ogre.effects = [mocked];
  check("the Mocked effect is read as the viciousMockery mark", markOf(mocked)?.key === "viciousMockery");
  const onAttack = addMarkReasons([], ogre, null, "attack");
  const reason = onAttack.find(r => r.key === "viciousMockery");
  check("Vicious Mockery gives the mocked creature's attack Disadvantage, used up by it",
    reason?.mode === -1 && reason.effect === mocked.uuid && reason.by === "Bard", JSON.stringify(onAttack));
  check("Vicious Mockery leaves checks and saves alone",
    !addMarkReasons([], ogre, null, "check").length && !addMarkReasons([], ogre, null, "save").length);
  docs.set(mocked.uuid, mocked);
  await useUpMarks([mocked.uuid]);
  check("the attack deletes the Mocked effect", deleted.includes(mocked.uuid));

  // markUsed and ac5eOnce: the GM side needs a sender who owns the creature that rolled (review audit, GM checks)
  deleted.length = 0;
  mocked.isOwner = false;
  check("markUsed refuses a request that names no roller", (await ask("markUsed", { uuids: [mocked.uuid] })) === false && !deleted.length);
  bard.testUserPermission = () => false;
  check("markUsed refuses a roller the sender doesn't own", (await ask("markUsed", { uuids: [mocked.uuid], roller: bard.uuid })) === false && !deleted.length);
  bard.testUserPermission = () => true;
  await ask("markUsed", { uuids: [mocked.uuid], roller: bard.uuid });
  check("markUsed uses up the mark for the owner of the roller", deleted.includes(mocked.uuid));
  const sent = [];
  const realQuery = gm.query;
  const realSelf = game.users.activeGM;
  game.users.activeGM = { ...gm, isSelf: false, query: async (action, data) => { sent.push({ action, data }); return true; } };
  await useUpMarks([mocked.uuid], bard);
  game.users.activeGM = realSelf;
  gm.query = realQuery;
  check("a mark the roller can't delete goes to the GM with the roller named", sent[0]?.action.endsWith("markUsed") && sent[0].data.roller === bard.uuid, JSON.stringify(sent));
  check("ac5eOnce refuses a request that names no roller", (await ask("ac5eOnce", { uuids: [mocked.uuid] })) === false);
  mocked.isOwner = true;
  ogre.effects = [];

  // A scene of 5 ft squares, 100 px each
  const scn = { grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [], regions: [] };
  const place = (id, actor, x, y, disposition = -1) => {
    const t = flagged({ uuid: `Scene.s2.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scn, x, y, width: 1, height: 1, disposition, hidden: false, flags: {} });
    t._source = { x, y, width: 1, height: 1 };
    scn.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };
  const castSpell = (actor, identifier, activities, level) => {
    const item = makeItem(actor, identifier, { activities });
    Object.assign(item, { type: "spell", identifier, name: identifier, documentName: "Item" });
    item.system.level = level;
    item.scaledClone = () => ({ system: { activities: { get: id => activities.find(a => a.id === id) } } });
    for (const activity of activities) Object.assign(activity, { uuid: `${item.uuid}.Activity.${activity.id}`, actor });
    for (const activity of activities) docs.set(activity.uuid, activity);
    docs.set(item.uuid, item);
    return item;
  };
  const hold = (actor, ...items) => {
    actor.items = Object.assign([...items], { get: id => items.find(i => i.id === id) });
    actor.concentration = { effects: new Set(items.map(item => flagged({ flags: { dnd5e: { item: { id: item.id }, scaling: 0 } } }))) };
  };

  // Activities: the later-turn one when the PHB keeps the cast one first
  const thornActs = [{ id: "cw", type: "save", activation: { type: "action" } }, { id: "tv", type: "save", activation: { type: "" } }];
  const vitalityActs = [{ id: "ca", type: "heal", activation: { type: "action" } }, { id: "st", type: "heal", activation: { type: "" } }];
  check("Wall of Thorns prompts its Traversal Save, not the Create Wall save", promptActivity({ system: { activities: thornActs } }, "save", { trigger: true })?.id === "tv");
  check("Aura of Vitality rolls its Start of Turn Heal", promptActivity({ system: { activities: vitalityActs } }, "heal", { trigger: true })?.id === "st");
  check("rows without trigger keep the first activity of the type", promptActivity({ system: { activities: thornActs } }, "save")?.id === "cw");

  // Region spells
  const mage = makeActor("vm-mage", "Mage");
  const imp = makeActor("vm-imp", "Imp");
  const impToken = place("imp", imp, 0, 0);
  const tentacles = castSpell(mage, "black-tentacles", [{ id: "bt", type: "save" }], 4);
  const cloud = castSpell(mage, "stinking-cloud", [{ id: "sv", type: "save" }], 3);
  hold(mage, tentacles, cloud);
  scn.regions.push({ flags: { dnd5e: { item: tentacles.uuid } }, tokens: new Set([impToken]), polygons: [] });
  scn.regions.push({ flags: { dnd5e: { item: cloud.uuid } }, tokens: new Set([impToken]), polygons: [] });
  check("Evard's Black Tentacles: a creature in its region is found",
    findSources({ identifier: "black-tentacles", find: "region" }, impToken, imp).some(f => f.item === tentacles));
  check("Stinking Cloud: a creature in its region is found",
    findSources({ identifier: "stinking-cloud", find: "region" }, impToken, imp).some(f => f.item === cloud));

  // Flaming Sphere: within 5 ft of the summoned sphere
  const druid = makeActor("vm-druid", "Druid");
  place("druid", druid, 900, 900, 1);
  const sphereSpell = castSpell(druid, "flaming-sphere", [{ id: "sm", type: "summon" }, { id: "fs", type: "save" }], 2);
  hold(druid, sphereSpell);
  const sphere = makeActor("vm-sphere", "Flaming Sphere");
  sphere.flags = { dnd5e: { summon: { origin: sphereSpell.uuid } } };
  const sphereToken = place("sphere", sphere, 100, 0, 1);
  const sphereRow = { identifier: "flaming-sphere", find: "summon", feet: 5 };
  check("Flaming Sphere: a creature within 5 ft of the sphere is found", findSources(sphereRow, impToken, imp).some(f => f.caster === druid && f.target === impToken));
  const farImp = place("farimp", makeActor("vm-far", "Far Imp"), 400, 0);
  check("Flaming Sphere: a creature 15 ft away is not", findSources(sphereRow, farImp, farImp.actor).length === 0);
  check("Flaming Sphere: the sphere itself is not", findSources(sphereRow, sphereToken, sphere).length === 0);
  check("Flaming Sphere: the save activity is prompted, not the summon", promptActivity(sphereSpell, "save")?.id === "fs");

  // Caster's own turn: Call Lightning and Aura of Vitality while concentrating
  const stormUses = [];
  const healRolls = [];
  const strikeCard = makeMessage({ id: "vm-strike", type: "usage" });
  const strike = { id: "ls", type: "save", save: { ability: new Set(["dex"]), dc: { value: 15 } }, damage: { parts: [{}] },
    async use(usage, dialog, message) { stormUses.push({ usage, message }); return { message: strikeCard }; } };
  const cleric = makeActor("vm-cleric", "Cleric");
  const clericToken = place("cleric", cleric, 2000, 2000, 1);
  const lightning = castSpell(cleric, "call-lightning", [strike, { id: "cs", type: "utility" }], 3);
  const heal = { id: "st", type: "heal", activation: { type: "" }, async rollDamage(config, dialog, message) { healRolls.push(message); return [new DamageRoll("2d6")]; } };
  const vitality = castSpell(cleric, "aura-of-vitality", [{ id: "ca", type: "heal", activation: { type: "action" } }, heal], 3);
  hold(cleric, lightning, vitality);
  const own = findSources({ identifier: "call-lightning", find: "own" }, clericToken, cleric);
  check("Call Lightning: the concentrating caster is found, with no target", own.length === 1 && own[0].caster === cleric && own[0].target === null);
  check("a caster not concentrating on the spell gets nothing", findSources({ identifier: "call-lightning", find: "own" }, impToken, imp).length === 0);

  const before = created.length;
  const cbt = new Map([["vmI", { id: "vmI", token: impToken, actor: imp }], ["vmC", { id: "vmC", token: clericToken, actor: cleric }]]);
  const fight = { id: "vm-cb", started: true, round: 1, turn: 1, combatants: cbt, combatant: cbt.get("vmC") };
  Hooks.callAll("combatTurnChange", fight, { round: 1, turn: 0, combatantId: "vmI" }, { round: 1, turn: 1, combatantId: "vmC" });
  await tick();
  messages.contents = [...messages.values()];
  const posted = created.slice(before).map(data => data.flags?.[MODULE_ID]?.turnPrompt).filter(Boolean);
  const keys = posted.map(p => `${p.key}:${p.timing}`);
  check("turn end in the Black Tentacles posts its prompt, the start-of-turn Stinking Cloud does not", keys.includes("blackTentacles:turnEnd") && !keys.includes("stinkingCloud:turnEnd"), keys.join(","));
  check("turn end near the Flaming Sphere posts its prompt", keys.includes("flamingSphere:turnEnd"), keys.join(","));
  check("the caster's turn start posts Call Lightning and Aura of Vitality prompts with no target",
    posted.some(p => p.key === "callLightning" && p.timing === "turnStart" && !p.targets.length)
    && posted.some(p => p.key === "auraOfVitality" && p.activity === heal.uuid), JSON.stringify(posted));

  const promptFor = key => [...messages.values()].find(m => m.flags?.[MODULE_ID]?.turnPrompt?.key === key && m.flags[MODULE_ID].turnPrompt.combat === "vm-cb");
  check("Call Lightning's press posts the strike's save card, spending nothing",
    (await ask("turnPrompt", { messageId: promptFor("callLightning")?.id })) === true && stormUses[0]?.usage.consume === false
    && stormUses[0].usage.create.measuredTemplate === false && stormUses[0].message.data.system.targets.length === 0, JSON.stringify(stormUses[0]?.usage));
  check("Aura of Vitality's press rolls the healing", (await ask("turnPrompt", { messageId: promptFor("auraOfVitality")?.id })) === true && healRolls.length === 1);

  await game.settings.set(MODULE_ID, "turnPrompts", new Set(["moonbeam"]));
  check("an unticked row's prompt is refused", (await ask("turnPrompt", { messageId: promptFor("flamingSphere")?.id })) === false);
  await game.settings.set(MODULE_ID, "turnPrompts", new Set(registry.get(`${MODULE_ID}.turnPrompts`).default));
}

/* ---------- 23. Countercharm and Stroke of Luck (1.0.12) ---------- */
{
  const { countercharm } = await load("scripts/roll-mods/modifiers/countercharm.js");
  const { strokeOfLuck } = await load("scripts/roll-mods/modifiers/stroke-of-luck.js");
  const { getReaction } = await load("scripts/roll-mods/reactions.js");

  // A d20 term that survives a copy through toJSON and fromData
  class D20Die extends Term {
    toJSON() { return { faces: this.faces, total: this.total, results: this.results.map(r => ({ ...r })), modifiers: this.modifiers ?? [] }; }
    static fromData(data) { D20Die.last = new D20Die({ ...data }); return D20Die.last; }
  }
  const d20 = (total, results, options = {}) => {
    const roll = new D20Roll("1d20", {}, options);
    roll.terms[0] = new D20Die({ faces: 20, total: results.find(r => r.active !== false).result, results, modifiers: [] });
    roll._total = total;
    return roll;
  };

  /* Stroke of Luck */
  const rogue = makeActor("sl", "Rogue");
  const luck = makeItem(rogue, "stroke-of-luck", { uses: { value: 1, max: 1, spent: 0 } });
  luck.type = "feat";
  const luckSpent = [];
  luck.update = async data => { luckSpent.push(data); };
  const luckMessage = (type, system, roll) => makeMessage({ id: `sl${++itemCount}`, type, rolls: [roll], speaker: { actor: "sl" }, system });
  const failedAttack = luckMessage("attack", {}, d20(8, [{ result: 8, active: true }], { target: 14 }));
  const luckRoll = failedAttack.rolls[0];

  check("Stroke of Luck shows under a failed attack", strokeOfLuck.findSource(rogue, { message: failedAttack, roll: luckRoll })?.uses === 1);
  check("Stroke of Luck shows under a failed check and save",
    !!strokeOfLuck.findSource(rogue, { message: luckMessage("check", { type: "skill" }, luckRoll), roll: luckRoll })
    && !!strokeOfLuck.findSource(rogue, { message: luckMessage("save", { ability: "dex", type: "ability" }, luckRoll), roll: luckRoll }));
  check("Stroke of Luck shows when there is no DC to compare", !!strokeOfLuck.findSource(rogue, { message: failedAttack, roll: d20(8, [{ result: 8, active: true }]) }));
  const passedRoll = d20(16, [{ result: 16, active: true }], { target: 14 });
  check("Stroke of Luck hides under a roll that succeeded", strokeOfLuck.findSource(rogue, { message: luckMessage("save", { type: "ability" }, passedRoll), roll: passedRoll }) === null);
  const natural = d20(20, [{ result: 20, active: true }], { target: 30 });
  natural.isCritical = true;
  check("Stroke of Luck hides on a natural 20", strokeOfLuck.findSource(rogue, { message: luckMessage("attack", {}, natural), roll: natural }) === null);
  check("Stroke of Luck skips initiative and death saves",
    strokeOfLuck.findSource(rogue, { message: luckMessage("check", { type: "initiative" }, luckRoll), roll: luckRoll }) === null
    && strokeOfLuck.findSource(rogue, { message: luckMessage("save", { type: "death" }, luckRoll), roll: luckRoll }) === null);
  check("Stroke of Luck skips damage cards", strokeOfLuck.findSource(rogue, { message: luckMessage("damage", {}, luckRoll), roll: luckRoll }) === null);

  game.user = player;
  await game.settings.set("dnd5e", "attackRollVisibility", "none");
  const hiddenHit = d20(16, [{ result: 16, active: true }], { target: 14 });
  check("Stroke of Luck stays on an attack when the player can't see hit or miss", !!strokeOfLuck.findSource(rogue, { message: luckMessage("attack", {}, hiddenHit), roll: hiddenHit }));
  await game.settings.set("dnd5e", "attackRollVisibility", "all");
  check("Stroke of Luck hides on a visible hit", strokeOfLuck.findSource(rogue, { message: luckMessage("attack", {}, hiddenHit), roll: hiddenHit }) === null);
  const secretSave = luckMessage("save", { type: "ability" }, hiddenHit);
  secretSave.shouldDisplayChallenge = false;
  check("Stroke of Luck stays on a save whose DC the player can't see", !!strokeOfLuck.findSource(rogue, { message: secretSave, roll: hiddenHit }));
  game.user = gm;

  luck.system.uses.value = 0;
  check("Stroke of Luck hides with no use left", strokeOfLuck.findSource(rogue, { message: failedAttack, roll: luckRoll }) === null);
  luck.system.uses.value = 1;
  check("Stroke of Luck hides for a creature without the feature", strokeOfLuck.findSource(makeActor("nsl", "Plain"), { message: failedAttack, roll: luckRoll }) === null);

  const luckUpdates = [];
  const origUpdate = failedAttack.update;
  failedAttack.update = async data => { luckUpdates.push(data); return origUpdate.call(failedAttack, data); };
  await strokeOfLuck.use({ message: failedAttack, rollIndex: 0, actor: rogue, source: luck });
  const luckEntry = luckUpdates[0]?.[`flags.${MODULE_ID}.used`]?.[0];
  check("Stroke of Luck sets the d20 to 20 and saves the total", luckUpdates[0]?.rolls?.[0]?.total === 20 && D20Die.last?.results[0].result === 20, JSON.stringify(luckUpdates[0]).slice(0, 200));
  check("Stroke of Luck keeps the old roll for an undo", luckEntry?.id === "strokeOfLuck" && luckEntry.before?.total === 8 && luckEntry.refundable === true && luckEntry.previous === 8, JSON.stringify(luckEntry));
  check("Stroke of Luck spends the use after saving the roll", luckSpent[0]?.["system.uses.spent"] === 1, JSON.stringify(luckSpent));

  // Advantage: only the kept die becomes the 20, and the modifier stays
  const advRoll = d20(10, [{ result: 3, active: false, discarded: true }, { result: 8, active: true }], { target: 14 });
  const advMessage = luckMessage("save", { ability: "str", type: "ability" }, advRoll);
  const advUpdates = [];
  advMessage.update = async data => { advUpdates.push(data); };
  await strokeOfLuck.use({ message: advMessage, rollIndex: 0, actor: rogue, source: luck });
  const keptDie = D20Die.last;
  check("with advantage only the kept die becomes 20 and the bonus stays", advUpdates[0]?.rolls?.[0]?.total === 22
    && keptDie.results[0].result === 3 && keptDie.results[1].result === 20, JSON.stringify(keptDie.results));

  failedAttack.rolls = [Roll.fromData(luckUpdates[0].rolls[0])];
  failedAttack.rolls[0].formula = luckUpdates[0].rolls[0].formula;
  await strokeOfLuck.refund({ message: failedAttack, entryIndex: 0, entry: luckEntry, actor: rogue });
  const luckUndo = luckUpdates.at(-1);
  check("Stroke of Luck's undo restores the roll and gives the use back", luckUndo?.rolls?.[0]?.total === 8 && luckUndo[`flags.${MODULE_ID}.used`]?.[0]?.refunded === true && luckSpent.at(-1)?.["system.uses.spent"] === 0, JSON.stringify({ luckUndo, luckSpent }).slice(0, 300));
  failedAttack.rolls = [Object.assign(d20(19, [{ result: 19, active: true }]), { formula: "changed" })];
  const luckCount = luckUpdates.length;
  await strokeOfLuck.refund({ message: failedAttack, entryIndex: 0, entry: luckEntry, actor: rogue });
  check("Stroke of Luck's undo is refused once the roll changed", luckUpdates.length === luckCount);

  luck.system.uses.value = 0;
  const noteCount = notes.length;
  await strokeOfLuck.use({ message: luckMessage("attack", {}, d20(8, [{ result: 8, active: true }])), rollIndex: 0, actor: rogue, source: luck });
  check("Stroke of Luck warns instead of acting when the use was spent meanwhile", notes.length === noteCount + 1);
  luck.system.uses.value = 1;
  await game.settings.set(MODULE_ID, "strokeOfLuckEnabled", false);
  check("Stroke of Luck is off with its setting", !strokeOfLuck.enabled());
  await game.settings.set(MODULE_ID, "strokeOfLuckEnabled", true);

  /* Countercharm */
  const scn = { grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [] };
  scn.tokens = Object.assign([], { get: id => scn.tokens.find(t => t.id === id) });
  const place = (id, actor, x) => {
    const t = flagged({ uuid: `Scene.cc.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scn, x, y: 0, width: 1, height: 1, disposition: 1, hidden: false, flags: {} });
    t._source = { x, y: 0, width: 1, height: 1 };
    scn.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };
  const realScenes = game.scenes.get;
  game.scenes.get = id => (id === "cc" ? scn : realScenes(id));

  const bard = makeActor("cc-bard", "Bard");
  const charm = makeItem(bard, "countercharm");
  charm.type = "feat";
  docs.set(charm.uuid, charm);
  const ally = makeActor("cc-ally", "Ally");
  const farAlly = makeActor("cc-far", "Far");
  place("bard", bard, 0);
  const allyToken = place("ally", ally, 500);
  const farToken = place("far", farAlly, 1000);

  const effect = status => { const e = { uuid: `Effect.${status}`, statuses: new Set([status]) }; docs.set(e.uuid, e); return e; };
  const charmedEffect = effect("charmed");
  const proneEffect = effect("prone");
  const saveFrom = (actor, token, { total = 8, effects = [charmedEffect], type = "save", options = { target: 14 } } = {}) => {
    const roll = d20(total, [{ result: total, active: true }], { ...options });
    const m = makeMessage({ id: `cc${++itemCount}`, type, rolls: [roll], speaker: { actor: actor.id, scene: "cc", token: token.id }, system: { ability: "wis", type: "ability" } });
    m.getAssociatedActivity = () => ({ applicableEffects: effects.map(e => ({ uuid: e.uuid })) });
    return { message: m, roll };
  };

  const charmedSave = saveFrom(ally, allyToken);
  check("Countercharm applies to a save from a card that applies Charmed", countercharm.appliesTo(charmedSave.message));
  check("Countercharm applies to Frightened too", countercharm.appliesTo(saveFrom(ally, allyToken, { effects: [effect("frightened")] }).message));
  check("Countercharm skips a save whose card applies something else", !countercharm.appliesTo(saveFrom(ally, allyToken, { effects: [proneEffect] }).message));
  check("Countercharm skips a save with no readable cause", !countercharm.appliesTo(saveFrom(ally, allyToken, { effects: [] }).message));
  check("Countercharm skips attacks and death saves", !countercharm.appliesTo(saveFrom(ally, allyToken, { type: "attack" }).message) && !countercharm.appliesTo((() => { const s = saveFrom(ally, allyToken); s.message.system.type = "death"; return s.message; })()));
  check("Countercharm is a registered reaction", !!getReaction("countercharm"));

  const offered = (saving, user = player, used = []) => countercharm.findSources({ message: saving.message, roll: saving.roll, user, used });
  check("a bard within 30 ft is offered the button", offered(charmedSave).length === 1 && offered(charmedSave)[0].actor === bard);
  check("a bard more than 30 ft away is not", offered(saveFrom(farAlly, farToken)).length === 0);
  check("a bard is offered the button on their own save", offered(saveFrom(bard, scn.tokens[0])).length === 1);
  const passedSave = saveFrom(ally, allyToken, { total: 16 });
  check("Countercharm hides under a save that visibly succeeded", offered(passedSave).length === 0);
  passedSave.message.shouldDisplayChallenge = false;
  game.user = player;
  check("with the DC hidden the button shows on every such save", offered(passedSave).length === 1);
  game.user = gm;
  check("a roll already countered shows no second button", offered(charmedSave, player, [{ id: "countercharm" }]).length === 0);

  bard.testUserPermission = user => user.isGM;
  check("the GM is offered a bard no player owns", offered(charmedSave, gm).length === 1);
  bard.testUserPermission = () => true;
  check("the GM is not offered a bard a player owns", offered(charmedSave, gm).length === 0);
  bard.statuses = new Set(["incapacitated"]);
  check("an incapacitated bard can't react", offered(charmedSave).length === 0);
  bard.statuses = new Set();

  const sendReaction = (saving, extra = {}) => ask("reaction", {
    id: "countercharm", messageId: saving.message.id, rollIndex: 0, actorUuid: bard.uuid, sourceUuid: charm.uuid, data: {}, ...extra
  });
  const reroll = saveFrom(ally, allyToken);
  const rerollUpdates = [];
  const rerollBase = reroll.message.update;
  reroll.message.update = async data => { rerollUpdates.push(data); return rerollBase.call(reroll.message, data); };
  check("the GM side rerolls with Advantage", (await sendReaction(reroll)) === true && rerollUpdates[0]?.rolls?.[0]?.options?.advantageMode === 1, JSON.stringify(rerollUpdates[0]?.rolls?.[0]?.options));
  const counterEntry = rerollUpdates[0]?.[`flags.${MODULE_ID}.used`]?.[0];
  check("the used entry names the bard and cannot be refunded", counterEntry?.id === "countercharm" && counterEntry.actorUuid === bard.uuid && !counterEntry.refundable, JSON.stringify(counterEntry));
  check("a second Countercharm on the same save is refused", (await sendReaction(reroll)) === false);

  const disadvantaged = saveFrom(ally, allyToken, { options: { target: 14, advantageMode: -1 } });
  const disUpdates = [];
  disadvantaged.message.update = async data => { disUpdates.push(data); };
  await sendReaction(disadvantaged);
  check("Advantage cancels the save's Disadvantage", disUpdates[0]?.rolls?.[0]?.options?.advantageMode === 0, JSON.stringify(disUpdates[0]?.rolls?.[0]?.options));

  // N5: Advantage and Disadvantage that already cancelled still cancel the new Advantage
  const bothModes = saveFrom(ally, allyToken, { options: { target: 14, advantage: true, disadvantage: true, advantageMode: 0 } });
  const bothUpdates = [];
  bothModes.message.update = async data => { bothUpdates.push(data); };
  await sendReaction(bothModes);
  check("Countercharm's Advantage doesn't beat a Disadvantage that had cancelled an Advantage (N5)", bothUpdates[0]?.rolls?.[0]?.options?.advantageMode === 0, JSON.stringify(bothUpdates[0]?.rolls?.[0]?.options));
  const forcedFail = saveFrom(ally, allyToken, { options: { target: 14, [MODULE_ID]: { autoFail: { forced: true } } } });
  check("the GM side refuses an automatically failed save (N7)", (await sendReaction(forcedFail)) === false);

  check("the GM side refuses a save that succeeded", (await sendReaction(saveFrom(ally, allyToken, { total: 16 }))) === false);
  check("the GM side refuses a save beyond 30 ft", (await sendReaction(saveFrom(farAlly, farToken))) === false);
  check("the GM side refuses a save whose card applies nothing readable", (await sendReaction(saveFrom(ally, allyToken, { effects: [proneEffect] }))) === false);
  const fakeFeat = makeItem(ally, "countercharm");
  docs.set(fakeFeat.uuid, fakeFeat);
  check("the GM side refuses a feature on another creature", (await sendReaction(saveFrom(ally, allyToken), { sourceUuid: fakeFeat.uuid })) === false);
  await game.settings.set(MODULE_ID, "countercharmEnabled", false);
  check("Countercharm is off with its setting", (await sendReaction(saveFrom(ally, allyToken))) === false);
  await game.settings.set(MODULE_ID, "countercharmEnabled", true);
  game.scenes.get = realScenes;
}

/* ---------- 24. Heroic Inspiration on rolls the GM made (1.1.0) ---------- */
{
  class HeroDie extends Term {}
  const heroRoll = (total = 6) => {
    const roll = new D20Roll("1d20", {}, { target: 14 });
    roll.terms[0] = new HeroDie({ faces: 20, total, results: [{ result: total, active: true }], modifiers: [] });
    roll._total = total;
    return roll;
  };
  const hero = makeActor("hi", "Hero");
  hero.system.attributes.inspiration = true;
  const spends = [];
  hero.update = async data => { spends.push(data); if ("system.attributes.inspiration" in data) hero.system.attributes.inspiration = data["system.attributes.inspiration"]; };
  const gmRolled = (extra = {}) => {
    const m = makeMessage({ id: `hi${++itemCount}`, type: "save", rolls: [heroRoll()], speaker: { actor: "hi" }, system: { ability: "dex", type: "ability" }, ...extra });
    m.canUserModify = user => user.isGM;
    return m;
  };

  // The engine draws the button for a player who can't edit the message
  await game.settings.set(MODULE_ID, "bardicEnabled", true);
  game.user = player;
  const shownMsg = gmRolled();
  const shownCard = card(shownMsg.id);
  Hooks.callAll("dnd5e.renderChatMessage", shownMsg, shownCard);
  const heroButton = shownCard.querySelector('[data-modifier="heroicInspiration"]');
  check("a player sees Heroic Inspiration on a roll the GM made for their character", !!heroButton, shownCard.innerHTML);
  const bardMsg = makeMessage({ id: `hi${++itemCount}`, type: "check", rolls: [heroRoll()], speaker: { actor: "a1" }, system: { type: "skill" } });
  bardMsg.canUserModify = user => user.isGM;
  bard.effects.forEach(e => { e.deleted = false; });
  const bardCard = card(bardMsg.id);
  Hooks.callAll("dnd5e.renderChatMessage", bardMsg, bardCard);
  check("other modifiers stay hidden on a roll the player can't edit", !bardCard.querySelector('[data-modifier="bardicInspiration"]'));

  // The click goes through the GM query, which rerolls and then spends
  const shownUpdates = [];
  const shownBase = shownMsg.update;
  shownMsg.update = async data => { shownUpdates.push(data); return shownBase.call(shownMsg, data); };
  click(heroButton);
  await tick();
  const heroEntry = shownUpdates[0]?.[`flags.${MODULE_ID}.used`]?.[0];
  check("the player's click rerolls the d20 through the GM", Array.isArray(shownUpdates[0]?.rolls) && heroEntry?.id === "heroicInspiration" && heroEntry.previous === 6, JSON.stringify(shownUpdates[0]).slice(0, 200));
  check("inspiration is spent after the roll is saved", hero.system.attributes.inspiration === false && spends.length === 1);
  game.user = gm;

  const send = (message, extra = {}, user = player) => ask("heroicInspiration", { messageId: message.id, rollIndex: 0, ...extra }, user);
  check("the GM side refuses with no inspiration", (await send(gmRolled())) === false);
  hero.system.attributes.inspiration = true;
  check("the GM side refuses a roll already rerolled", (await send(shownMsg)) === false);
  hero.testUserPermission = user => user.isGM;
  check("the GM side refuses a player who doesn't own the character", (await send(gmRolled())) === false);
  hero.testUserPermission = () => true;
  const blind = gmRolled();
  blind.blind = true;
  check("the GM side refuses a roll the player can't see", (await send(blind)) === false);
  const whispered = gmRolled({ whisper: ["gm"] });
  check("the GM side refuses a roll whispered to someone else", (await send(whispered)) === false);
  check("the GM side refuses a death save", (await send(gmRolled({ system: { type: "death" } }))) === false);
  check("the GM side refuses initiative", (await send(gmRolled({ type: "check", system: { type: "initiative" } }))) === false);
  check("the GM side refuses a roll index that isn't a d20", (await send(gmRolled(), { rollIndex: 3 })) === false && (await send(gmRolled(), { rollIndex: "0" })) === false);
  const damage = gmRolled({ type: "damage" });
  damage.rolls = [new Roll("1d6")];
  check("the GM side refuses a damage roll", (await send(damage)) === false);
  const forcedFail = gmRolled();
  forcedFail.rolls[0].options[MODULE_ID] = { autoFail: { forced: true } };
  check("the GM side refuses a save that failed automatically", (await send(forcedFail)) === false);
  check("the GM side refuses a message that doesn't exist", (await send({ id: "nope" })) === false);
  await game.settings.set(MODULE_ID, "heroicInspirationEnabled", false);
  check("the GM side refuses with the setting off", (await send(gmRolled())) === false);
  await game.settings.set(MODULE_ID, "heroicInspirationEnabled", true);
  check("inspiration was never spent by a refused request", hero.system.attributes.inspiration === true && spends.length === 1);
  check("a valid request is carried out", (await send(gmRolled())) === true && hero.system.attributes.inspiration === false);
}

/* ---------- 1.1.0 review tidy-ups: Heat Metal early return, shared chat log copy ---------- */
{
  // Heat Metal: only the Heat Metal concentration ends in a scan of every actor and scene
  let scans = 0;
  const savedActors = game.actors;
  game.actors = Object.defineProperty([], "contents", { get() { scans++; return []; } });
  const heatItems = { hm: { identifier: "heat-metal" }, mb: { identifier: "moonbeam" } };
  const conc = id => flagged({
    uuid: `Actor.heat.ActiveEffect.${id}`, documentName: "ActiveEffect", statuses: new Set(["concentrating"]),
    parent: { items: { get: key => heatItems[key] ?? null } }, flags: { dnd5e: { item: { id } } }
  });
  const ended = effect => { Hooks.callAll("deleteActiveEffect", effect, {}, "gm"); };
  const heatRules = [...game.settings.get(MODULE_ID, "conditionRules")];
  if (!heatRules.includes("heatMetal")) await game.settings.set(MODULE_ID, "conditionRules", [...heatRules, "heatMetal"]);
  game.users.activeGM = gm;
  ended(conc("mb"));
  check("another spell's concentration ending doesn't scan actors", scans === 0, String(scans));
  ended(conc("hm"));
  check("Heat Metal's concentration ending still scans actors", scans === 1, String(scans));
  await game.settings.set(MODULE_ID, "conditionRules", heatRules.filter(rule => rule !== "heatMetal"));
  ended(conc("hm"));
  check("with the Heat Metal rule off nothing is scanned", scans === 1, String(scans));
  await game.settings.set(MODULE_ID, "conditionRules", heatRules);
  game.actors = savedActors;

  // chatLog(): one copy of the log per tick, a new one after a message arrives
  const { chatLog } = await load("scripts/util.js");
  let copies = 0;
  const savedContents = Object.getOwnPropertyDescriptor(game.messages, "contents");
  Object.defineProperty(game.messages, "contents", { configurable: true, get() { copies++; return [1, 2, 3]; } });
  const first = chatLog();
  const again = chatLog();
  check("chatLog() makes one copy for repeated reads in a tick", first === again && copies === 1, String(copies));
  Hooks.callAll("createChatMessage", {});
  chatLog();
  check("a new message makes chatLog() copy again", copies === 2, String(copies));
  await tick();
  chatLog();
  check("chatLog() copies again after the tick", copies === 3, String(copies));
  Object.defineProperty(game.messages, "contents", savedContents);
}

/* ---------- 1.1.0 fixes: card rolls, hit checks, turn keys, reactions ---------- */
{
  const { freeUse, quickRolled, rollFromCard } = await load("scripts/roll-mods/card-rolls.js");
  check("freeUse() stops dnd5e rolling the card's attack by itself", freeUse().subsequentActions === false);
  check("quickRolled() reads RSR's quick roll flag",
    quickRolled(flagged({ flags: { rsreforged: { quickRoll: true } } })) && !quickRolled(flagged({ flags: {} })));

  // rollFromCard() uses dnd5e's hit test: a natural 20 hits, a natural 1 misses
  const cardAttack = (total, extra = {}) => {
    const state = { damaged: 0 };
    const roll = Object.assign(new D20Roll("1d20", {}, { target: 15 }), { _total: total, ...extra });
    state.usage = { id: "u111", getAssociatedActivity: () => ({
      type: "attack", rollAttack: async () => [roll], rollDamage: async () => { state.damaged++; return [new DamageRoll("1d6")]; }
    }) };
    return state;
  };
  const nat20 = cardAttack(12, { isCritical: true });
  await rollFromCard(nat20.usage);
  check("a natural 20 below the AC still rolls damage from the card", nat20.damaged === 1);
  const nat1 = cardAttack(16, { isFumble: true });
  await rollFromCard(nat1.usage);
  check("a natural 1 at the AC rolls no damage from the card", nat1.damaged === 0);
  const miss = cardAttack(10);
  const hit = cardAttack(15);
  await rollFromCard(miss.usage);
  await rollFromCard(hit.usage);
  check("an ordinary miss rolls no damage from the card and a hit does", miss.damaged === 0 && hit.damaged === 1);

  // attackFor(): the attack made before the damage, not the newest on the card
  const { attackFor, knownMiss, currentTurnKey } = await load("scripts/roll-mods/damage-bonus.js");
  const attackAt = (id, timestamp, total, extra = {}) => Object.assign(
    makeMessage({ id, type: "attack", rolls: [Object.assign(new D20Roll("1d20", {}, { target: 15 }), { _total: total, ...extra })] }), { timestamp });
  const origin111 = makeMessage({ id: "o111", type: "usage" });
  const firstHit = attackAt("a111", 1000, 18);
  const secondMiss = attackAt("b111", 3000, 5);
  origin111.getAssociatedRolls = () => [firstHit, secondMiss];
  const damageAt = timestamp => {
    const m = Object.assign(makeMessage({ id: `d111-${timestamp}`, type: "damage" }), { timestamp });
    m.getOriginatingMessage = () => origin111;
    return m;
  };
  check("attackFor() picks the attack made before the damage", attackFor(damageAt(2000))?.message === firstHit && attackFor(damageAt(4000))?.message === secondMiss);
  check("knownMiss() judges each damage by its own attack", !knownMiss(damageAt(2000)) && knownMiss(damageAt(4000)));
  origin111.getAssociatedRolls = () => [attackAt("c111", 5000, 12, { isCritical: true })];
  check("knownMiss() counts a natural 20 below the AC as a hit", !knownMiss(damageAt(6000)));

  // The once-per-turn key follows the acting combatant, not the turn index
  const fighter = makeActor("turnkey", "Fighter");
  const savedCombats = game.combats;
  const savedTime = game.time;
  game.time ??= { worldTime: 0 };
  const combat = {
    id: "cmb", started: true, round: 2, turn: 3, combatant: { id: "cbF", actor: fighter }, combatants: [{ actor: fighter }],
    getCombatantsByActor: actor => (actor === fighter ? [{ id: "cbF" }] : [])
  };
  game.combats = [combat];
  const keyBefore = currentTurnKey(fighter);
  combat.turn = 2;
  check("the turn key stays the same when an earlier combatant is deleted mid-turn", keyBefore === currentTurnKey(fighter) && keyBefore.includes("cbF"), keyBefore);
  const { untilYourNextTurn } = await load("scripts/roll-mods/modifiers/weapon-masteries.js");
  check("untilYourNextTurn() in combat counts turns", untilYourNextTurn(fighter, "turnStart").duration.units === "turns");
  combat.combatant = { id: "cbG", actor: makeActor("turnkey2", "Other") };
  check("the next creature's turn gives a new key", currentTurnKey(fighter) !== keyBefore);
  game.combats = [];
  check("untilYourNextTurn() outside combat lasts one round of world time", untilYourNextTurn(fighter, "turnStart").duration.units === "rounds");
  game.combats = savedCombats;
  game.time = savedTime;

  // Bardic Inspiration stays off rolls dnd5e already counted
  const { bardicInspiration } = await load("scripts/roll-mods/modifiers/bardic-inspiration.js");
  const { setting } = await load("scripts/util.js");
  const inspired = makeActor("bi111", "Inspired");
  inspired.effects.push(flagged({ name: setting("bardicEffectNames").split(",")[0].trim(), flags: {} }));
  const plainSave = makeMessage({ id: "bsave111", type: "save", system: {} });
  const deathSave = makeMessage({ id: "bdeath111", type: "save", system: { type: "death" } });
  const initiative = makeMessage({ id: "binit111", type: "check", system: { type: "initiative" } });
  check("Bardic Inspiration is offered on an ordinary save", !!bardicInspiration.findSource(inspired, { message: plainSave }));
  check("Bardic Inspiration isn't offered on a death save or initiative",
    bardicInspiration.findSource(inspired, { message: deathSave }) === null && bardicInspiration.findSource(inspired, { message: initiative }) === null);

  // An attack rolled before Shield or Defensive Duelist went up
  const { predatesBonus } = await load("scripts/roll-mods/reactions.js");
  const wizard = makeActor("wiz111", "Wizard");
  wizard.system.attributes.ac = { value: 18 };
  const earlier = makeMessage({ id: "early111", type: "attack", system: { targets: [{ actor: wizard.uuid, ac: 13 }] } });
  const later = makeMessage({ id: "late111", type: "attack", system: { targets: [{ actor: wizard.uuid, ac: 18 }] } });
  check("an attack whose saved AC lacks the +5 is found", predatesBonus(earlier, wizard, 5) === true);
  check("an attack rolled after the bonus went up is left alone", predatesBonus(later, wizard, 5) === false);
}

/* ---------- 1.1.0 forced Critical Hit recheck, every mark effect, ability change in the attack dialog ---------- */
{
  const { recheckForcedCrit } = await load("scripts/roll-mods/advantage.js");
  const { addMarkReasons } = await load("scripts/roll-mods/marks.js");
  const savedRules = [...game.settings.get(MODULE_ID, "conditionRules")];
  await game.settings.set(MODULE_ID, "conditionRules", [...new Set([...savedRules, "autoCrit", "studiedAttacks", "reckless"])]);

  // ADV-1: a saved attack roll with the auto-crit tag, as rollsUpdate() writes it
  const critRoll = ({ natural, total, target = 15, threshold = 20, off = false }) => ({
    class: "D20Roll", formula: "1d20 + 5", total, evaluated: true,
    options: { target, criticalSuccess: threshold, criticalFailure: 1, [MODULE_ID]: { reasons: [{ key: "autoCrit", mode: 0, who: "crit", status: "paralyzed", ...(off ? { off: true } : {}) }] } },
    terms: [{ class: "D20Die", faces: 20, number: 1, options: { criticalSuccess: threshold }, results: [{ result: natural, active: true }] }]
  });
  const critOf = data => data.terms[0].options.criticalSuccess;
  const reasonOf = data => data.options[MODULE_ID].reasons[0];

  const missed = critRoll({ natural: 8, total: 13 });
  recheckForcedCrit(missed);
  check("a miss is no forced Critical Hit and keeps its threshold", critOf(missed) === 20 && !reasonOf(missed).forced && reasonOf(missed).before === 20, JSON.stringify(missed.options));
  // Precision Attack: the bonus lifts the total over the AC
  missed.total = 17;
  const critMessage = makeMessage({ id: "adv111crit", type: "attack" });
  const raised = { rolls: [JSON.stringify(missed)] };
  Hooks.call("preUpdateChatMessage", critMessage, raised, {}, "gm");
  const lifted = JSON.parse(raised.rolls[0]);
  check("a miss turned into a hit by a module write becomes a Critical Hit",
    critOf(lifted) === 8 && lifted.options.criticalSuccess === 8 && reasonOf(lifted).forced === true, JSON.stringify(lifted.options));
  // Cutting Words: the total drops below the AC again
  lifted.total = 12;
  const lowered = { rolls: [JSON.stringify(lifted)] };
  Hooks.call("preUpdateChatMessage", critMessage, lowered, {}, "gm");
  const dropped = JSON.parse(lowered.rolls[0]);
  check("a forced Critical Hit pushed below the AC loses it and gets its old threshold back",
    critOf(dropped) === 20 && dropped.options.criticalSuccess === 20 && reasonOf(dropped).forced === false, JSON.stringify(dropped.options));

  const champion = critRoll({ natural: 12, total: 13, threshold: 19 });
  recheckForcedCrit(champion);
  champion.total = 16;
  recheckForcedCrit(champion);
  const championForced = critOf(champion) === 12;
  champion.total = 14;
  recheckForcedCrit(champion);
  check("a lower threshold (Improved Critical) comes back when the forced crit is cleared", championForced && critOf(champion) === 19, JSON.stringify(champion.options));

  const fumble = critRoll({ natural: 1, total: 30 });
  recheckForcedCrit(fumble);
  check("a natural 1 is never forced critical", critOf(fumble) === 20 && !reasonOf(fumble).forced);
  const natural = critRoll({ natural: 20, total: 25 });
  recheckForcedCrit(natural);
  check("a natural 20 stays an ordinary Critical Hit", critOf(natural) === 20 && !reasonOf(natural).forced);
  const clickedOff = critRoll({ natural: 8, total: 17, off: true });
  check("a crit tag clicked off changes nothing", recheckForcedCrit(clickedOff) === false && critOf(clickedOff) === 20);

  const plain = JSON.stringify({ class: "D20Roll", total: 17, options: { target: 15 }, terms: [{ faces: 20, options: {}, results: [{ result: 12, active: true }] }] });
  const plainChanges = { rolls: [plain] };
  Hooks.call("preUpdateChatMessage", critMessage, plainChanges, {}, "gm");
  check("rolls with no auto-crit tag pass through untouched", plainChanges.rolls[0] === plain);
  const rsrRoll = critRoll({ natural: 9, total: 16 });
  Hooks.call("preUpdateChatMessage", critMessage, { flags: { rsreforged: { rolls: [rsrRoll] } } }, {}, "gm");
  check("rolls kept in RSR's flag get the same check", critOf(rsrRoll) === 9 && reasonOf(rsrRoll).forced === true, JSON.stringify(rsrRoll.options));

  // The evaluate wrap uses the same check (the stub d20 rolls a 4)
  const wrapped = new D20Roll("1d20", {}, { target: 4, criticalSuccess: 20, [MODULE_ID]: { reasons: [{ key: "autoCrit", mode: 0, who: "crit" }] } });
  (await load("scripts/roll-mods/advantage.js")).wrapForcedRolls([wrapped]);
  await wrapped.evaluate();
  check("the evaluate wrap forces a Critical Hit on a hit",
    wrapped.options.criticalSuccess === 4 && wrapped.terms[0].options.criticalSuccess === 4 && wrapped.options[MODULE_ID].reasons[0].forced === true, JSON.stringify(wrapped.options));

  // ADV-2: two Studied Attacks marks, one per missed creature
  const fighter = makeActor("adv111-ftr", "Fighter");
  const tokenA = { uuid: "Scene.s.Token.ga", name: "Goblin A", actor: makeActor("adv111-ga", "Goblin A") };
  const tokenB = { uuid: "Scene.s.Token.gb", name: "Goblin B", actor: makeActor("adv111-gb", "Goblin B") };
  const studied = (id, token) => flagged({
    uuid: `Actor.adv111-ftr.ActiveEffect.${id}`, disabled: false, active: true, statuses: new Set(), system: {},
    flags: { [MODULE_ID]: { mark: "studiedAttacks", target: token.uuid, targetActor: token.actor.uuid } }
  });
  const markA = studied("sa", tokenA);
  const markB = studied("sb", tokenB);
  fighter.effects = [markA, markB];
  const vsB = addMarkReasons([], fighter, tokenB, "attack").filter(r => r.key === "studiedAttacks");
  check("a second Studied Attacks mark counts against its own creature", vsB.length === 1 && vsB[0].effect === markB.uuid, JSON.stringify(vsB));
  const vsA = addMarkReasons([], fighter, tokenA, "attack").filter(r => r.key === "studiedAttacks");
  check("the first Studied Attacks mark still counts against the first creature", vsA.length === 1 && vsA[0].effect === markA.uuid, JSON.stringify(vsA));
  fighter.effects = [markA, markB, studied("sb2", tokenB)];
  const twice = addMarkReasons([], fighter, tokenB, "attack").filter(r => r.key === "studiedAttacks");
  check("two matching effects of one mark row still give one reason", twice.length === 1 && twice[0].effect === markB.uuid, JSON.stringify(twice));
  fighter.effects = [];

  // ADV-3: switching the dialog's ability redoes the Reckless tag
  const barbarian = makeActor("adv111-brb", "Barbarian");
  barbarian.effects = [flagged({ uuid: "Actor.adv111-brb.ActiveEffect.rk", disabled: false, active: true, statuses: new Set(), system: {}, flags: { [MODULE_ID]: { mark: "reckless" } } })];
  const rapier = { actor: barbarian, item: { name: "Rapier", type: "weapon", system: { properties: new Set(), range: {} } }, ability: "str", range: {}, getActionType: () => "mwak" };
  const pre = { hookNames: ["attack", "d20Test"], subject: rapier, ability: "str", rolls: [{ options: {} }] };
  Hooks.call("dnd5e.preRollD20TestV2", pre, {}, {});
  const data = pre.rolls[0].options[MODULE_ID];
  check("a Strength attack with Reckless on gets Advantage and remembers its ability",
    data?.ability === "str" && data.reasons.some(r => r.who === "reckless" && r.mode === 1), JSON.stringify(data));
  const app = { config: { rolls: pre.rolls }, render: async () => {} };
  const build = ability => {
    const built = { options: { attackMode: data.mode, ability } };
    Hooks.callAll("dnd5e.postBuildAttackRollConfig", pre, built, 0, { app });
    return built;
  };
  build("str");
  check("an unchanged ability leaves the attack reasons alone", data.reasons.some(r => r.who === "reckless") && pre.rolls[0].options.advantage === true);
  const toDex = build("dex");
  check("switching the dialog to Dexterity drops the Reckless Advantage",
    data.ability === "dex" && !data.reasons.some(r => r.who === "reckless") && pre.rolls[0].options.advantage === false && toDex.options[MODULE_ID]?.ability === "dex", JSON.stringify(data));
  build("str");
  check("switching back to Strength brings Reckless back", data.reasons.some(r => r.who === "reckless" && r.mode === 1) && pre.rolls[0].options.advantage === true, JSON.stringify(data));
  await tick();
  barbarian.effects = [];
  await game.settings.set(MODULE_ID, "conditionRules", savedRules);
}

/* ---------- 1.1.0 Reset Initiative, a deleted current combatant, Call Lightning's targets ---------- */
{
  const groupsApi = await load("scripts/roll-mods/initiative-groups.js");
  const savedCombat = CONFIG.Combat;

  // Reset Initiative: our groups are cleared first, so core can't copy their old value back
  const order = [];
  const Base = class { async resetAll() { order.push("core"); for (const each of this.combatants) each.initiative = null; return this; } };
  const savedDocuments = foundry.documents;
  foundry.documents = { ...savedDocuments, Combat: Base };
  groupsApi.wrapReset();
  groupsApi.wrapReset();
  const ourGroup = { id: "rg1", initiative: 14, flags: { [MODULE_ID]: { group: true } } };
  const otherGroup = { id: "rg2", initiative: 9, flags: {} };
  const resetFight = Object.assign(new Base(), {
    groups: [ourGroup, otherGroup], combatants: [{ id: "r1", initiative: 14 }, { id: "r2", initiative: 14 }], calls: [],
    async updateEmbeddedDocuments(type, updates, options) {
      order.push(type);
      this.calls.push({ type, updates, options });
      for (const change of updates) Object.assign(this.groups.find(group => group.id === change._id), change);
    }
  });
  await resetFight.resetAll();
  const groupCall = resetFight.calls[0];
  check("Reset Initiative clears our group first, once, as our own write",
    order.join() === "CombatantGroup,core" && ourGroup.initiative === null && groupCall?.updates.length === 1
    && groupCall.options[`${MODULE_ID}.sync`] === true && resetFight.combatants.every(each => each.initiative === null), order.join());
  check("Reset Initiative leaves another module's group alone", otherGroup.initiative === 9);
  order.length = 0;
  await resetFight.resetAll();
  check("a group already cleared writes nothing on the next reset", order.join() === "core", order.join());
  ourGroup.initiative = 14;
  order.length = 0;
  game.user = player;
  await resetFight.resetAll();
  game.user = gm;
  check("a player's client leaves the group to the GM", ourGroup.initiative === 14 && order.join() === "core", order.join());
  CONFIG.Combat = savedCombat;
  foundry.documents = savedDocuments;

  // movedForward(): a deleted current combatant hands the turn on in the same round
  const { movedForward } = groupsApi;
  const live = new Map([["n", { id: "n" }], ["p", { id: "p" }]]);
  const turnFight = { combatants: live };
  check("deleting the current combatant counts as a forward move",
    movedForward({ round: 2, turn: 1, combatantId: "gone" }, { round: 2, turn: 1, combatantId: "n" }, turnFight)
    && movedForward({ round: 2, turn: 3, combatantId: "gone" }, { round: 2, turn: 1, combatantId: "n" }, turnFight));
  check("without the combat the old rule stands", !movedForward({ round: 2, turn: 1, combatantId: "gone" }, { round: 2, turn: 1, combatantId: "n" }));
  check("Previous Turn is still not forward", !movedForward({ round: 2, turn: 1, combatantId: "n" }, { round: 2, turn: 0, combatantId: "p" }, turnFight));
  check("a new current combatant while the old one is still there is not forward",
    !movedForward({ round: 2, turn: 1, combatantId: "p" }, { round: 2, turn: 1, combatantId: "n" }, turnFight));
  const mob = { id: "s111-mob", flags: { [MODULE_ID]: { group: true } } };
  live.set("ma2", { id: "ma2", group: mob });
  Hooks.callAll("deleteCombatant", { id: "ma1", group: mob, parent: turnFight }, {}, "gm");
  await tick();
  check("a group mate taking over after a deletion is still the group's turn",
    !movedForward({ round: 2, turn: 3, combatantId: "ma1" }, { round: 2, turn: 3, combatantId: "ma2" }, turnFight));

  // Turn prompts after the current combatant is deleted
  const scn = { documentName: "Scene", grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [], regions: [] };
  const place = (id, actor, x, hidden = false) => {
    const t = flagged({ uuid: `Scene.s111.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scn, x, y: 0, width: 1, height: 1, disposition: -1, hidden, flags: {} });
    t._source = { x, y: 0, width: 1, height: 1 };
    scn.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };
  const uses = [];
  const strikeCard = makeMessage({ id: "s111-card", type: "usage" });
  const strike = { id: "ls", type: "save", save: { ability: new Set(["dex"]), dc: { value: 15 } }, damage: { parts: [{}] },
    async use(usage, dialog, message) { uses.push(message); return { message: strikeCard }; } };
  const druid = makeActor("s111-druid", "Storm Champion");
  makeItem(druid, "heroic-warrior");
  const lightning = makeItem(druid, "call-lightning", { activities: [strike] });
  Object.assign(lightning, { type: "spell", identifier: "call-lightning", name: "Call Lightning", documentName: "Item" });
  lightning.system.level = 3;
  Object.assign(strike, { uuid: `${lightning.uuid}.Activity.ls`, actor: druid });
  docs.set(strike.uuid, strike);
  docs.set(lightning.uuid, lightning);
  druid.items = Object.assign([lightning], { get: id => (id === lightning.id ? lightning : undefined) });
  druid.concentration = { effects: new Set([flagged({ flags: { dnd5e: { item: { id: lightning.id }, scaling: 0 } } })]) };
  druid.update = async data => { druid.system.attributes.inspiration = data["system.attributes.inspiration"]; };
  const druidToken = place("druid", druid, 0);
  const cbt = new Map([["s111D", { id: "s111D", token: druidToken, actor: druid }]]);
  const fight = { id: "s111-cb", started: true, round: 2, turn: 1, combatants: cbt, combatant: cbt.get("s111D") };
  const before = created.length;
  Hooks.callAll("combatTurnChange", fight, { round: 2, turn: 1, combatantId: "s111-gone" }, { round: 2, turn: 1, combatantId: "s111D" });
  await tick();
  messages.contents = [...messages.values()];
  const posted = created.slice(before).map(data => data.flags?.[MODULE_ID]?.turnPrompt).filter(Boolean);
  check("after the current combatant is deleted, the next one's turn start prompts are posted",
    posted.some(p => p.key === "callLightning" && p.timing === "turnStart"), JSON.stringify(posted));
  check("after the current combatant is deleted, Heroic Warrior still fires", druid.system.attributes.inspiration === true);

  // Call Lightning: the presser's own targets go on the card
  const promptMsg = [...messages.values()].find(m => m.flags?.[MODULE_ID]?.turnPrompt?.key === "callLightning" && m.flags[MODULE_ID].turnPrompt.combat === "s111-cb");
  const data = promptMsg?.flags[MODULE_ID].turnPrompt ?? {};
  const wolf = place("wolf", makeActor("s111-wolf", "Wolf"), 300);
  const lurker = place("lurker", makeActor("s111-lurker", "Lurker"), 400, true);
  const loose = flagged({ uuid: "Actor.s111-loose.Token.x", documentName: "Token", name: "Loose", actor: makeActor("s111-loose", "Loose"), parent: null });
  docs.set(loose.uuid, loose);
  let aimed = null;
  canvas.tokens.setTargets = ids => { aimed = [...ids]; };
  canvas.scene = scn;
  const sent = await ask("turnPrompt", { messageId: promptMsg?.id, targets: [wolf.uuid, wolf.uuid, lurker.uuid, loose.uuid, 7, "Actor.nobody"] });
  const tokensOn = n => (uses[n]?.data.system.targets ?? []).map(t => t.token).join();
  check("Call Lightning's press targets the presser's tokens on a scene, once each, without a player's hidden ones",
    sent === true && tokensOn(0) === wolf.uuid && JSON.stringify(aimed) === JSON.stringify(["wolf"]), tokensOn(0));
  const gmCopy = makeMessage({ id: "s111-gm", author: gm, whisper: ["gm", "p1"], flags: { [MODULE_ID]: { turnPrompt: { ...data, done: false } } } });
  await ask("turnPrompt", { messageId: gmCopy.id, targets: [wolf.uuid, lurker.uuid] }, gm);
  check("a GM's press keeps a hidden token the GM targeted", tokensOn(1) === `${wolf.uuid},${lurker.uuid}`, tokensOn(1));
  const savedCopy = makeMessage({ id: "s111-saved", author: gm, whisper: ["gm", "p1"],
    flags: { [MODULE_ID]: { turnPrompt: { ...data, done: false, target: lurker.uuid, targets: [lurker.uuid] } } } });
  await ask("turnPrompt", { messageId: savedCopy.id, targets: [wolf.uuid] }, gm);
  check("a prompt that names its creatures ignores the presser's targets", tokensOn(2) === lurker.uuid, tokensOn(2));
  canvas.scene = null;
}

/* ---------- 1.1.0 fixes: rerolled saves, carried Metamagic, Precision Attack's Relentless, Heat Metal targets ---------- */
{
  const { precisionAttack } = await load("scripts/roll-mods/modifiers/precision-attack.js");
  const { metamagicDamage, metamagicAttack } = await load("scripts/roll-mods/modifiers/metamagic.js");
  const { openHand } = await load("scripts/roll-mods/modifiers/open-hand.js");
  const tok = (id, actor) => { const t = flagged({ documentName: "Token", id, uuid: `Scene.cls.Token.${id}`, name: actor.name, actor, flags: {} }); docs.set(t.uuid, t); return t; };
  const failedSave = total => { const r = new D20Roll("1d20", {}, { target: 15 }); r._total = total; return r; };
  const usedOf = message => getProperty(message.flags, `${MODULE_ID}.used`) ?? [];

  /* B7: a maneuver's failed save that a reroll turns into a success */
  const fighter = makeActor("cls-bm", "Battle Master");
  makeItem(fighter, "combat-superiority", { uses: { value: 2, spent: 2, max: 4 } });
  makeItem(fighter, "menacing-attack", { activities: [{ type: "save", save: { ability: new Set(["wis"]), dc: { value: 15 } }, applicableEffects: [] }] });
  const ogre = makeActor("cls-ogre", "Ogre");
  const ogreToken = tok("cls-ogre", ogre);
  const deletedIds = [];
  ogre.deleteEmbeddedDocuments = async (type, ids) => { deletedIds.push(...ids); ogre.effects = ogre.effects.filter(e => !ids.includes(e.id)); };
  ogre.toggleStatusEffect = async id => {
    const made = flagged({ id: `st-${id}`, statuses: new Set([id]), flags: {}, async update(data) { for (const [k, v] of Object.entries(data)) setProperty(this, k, v); } });
    ogre.effects.push(made);
    return made;
  };
  let saveMsg = null;
  ogre.rollSavingThrow = async (config, dialog, message) => {
    const roll = failedSave(9);
    saveMsg = makeMessage({ id: `cls-save${++itemCount}`, type: "save", rolls: [roll], author: gm, speaker: { actor: "cls-ogre" }, flags: message?.data?.flags ?? {} });
    messages.contents = [...messages.values()];
    return [roll];
  };
  const menaceHit = makeMessage({
    id: "cls-menace", type: "damage", rolls: [new DamageRoll("1d8", {}, { type: "slashing" })], author: player, speaker: { actor: "cls-bm" },
    system: { targets: [{ token: ogreToken.uuid, actor: ogre.uuid }] }, flags: { [MODULE_ID]: { used: [{ id: "maneuver", maneuver: "menacing", formula: "1d8" }] } }
  });
  await game.settings.set(MODULE_ID, "maneuverAutoSaves", true);
  await tick();
  await ask("maneuverSave", { messageId: menaceHit.id, target: ogreToken.uuid });
  const menaceEntry = usedOf(menaceHit)[0];
  check("a GM-rolled maneuver save links back to its entry",
    saveMsg?.getFlag(MODULE_ID, "maneuverSaveFor")?.damage === menaceHit.id && menaceEntry?.result === "frightened" && menaceEntry.holder === ogre.uuid,
    JSON.stringify({ flags: saveMsg?.flags, menaceEntry }));
  check("the Frightened we turned on carries the damage message's flag", ogre.effects[0]?.flags?.[MODULE_ID]?.maneuverFrom === menaceHit.id);
  saveMsg.rolls[0]._total = 17;
  Hooks.callAll("updateChatMessage", saveMsg, { rolls: [] });
  await tick();
  check("a reroll that succeeds takes Frightened back and records it",
    deletedIds.includes("st-frightened") && usedOf(menaceHit)[0].result === "rerolled" && usedOf(menaceHit)[0].failedWith === "frightened",
    JSON.stringify({ deletedIds, entry: usedOf(menaceHit)[0] }));
  Hooks.callAll("updateChatMessage", saveMsg, { rolls: [] });
  await tick();
  check("the take-back happens once", deletedIds.length === 1, JSON.stringify(deletedIds));

  // A save the player wrote can't claim the GM's link
  const forgedHit = makeMessage({
    id: "cls-forged", type: "damage", author: player, speaker: { actor: "cls-bm" },
    flags: { [MODULE_ID]: { used: [{ id: "maneuver", maneuver: "menacing", result: "frightened", holder: ogre.uuid, dc: 15 }] } }
  });
  ogre.effects.push(flagged({ id: "kept", flags: { [MODULE_ID]: { maneuver: "menacing", maneuverFrom: "cls-forged" } } }));
  const forgedSave = makeMessage({ id: "cls-fsave", type: "save", rolls: [failedSave(20)], author: player, flags: { [MODULE_ID]: { maneuverSaveFor: { damage: "cls-forged", index: 0 } } } });
  Hooks.callAll("updateChatMessage", forgedSave, { rolls: [] });
  await tick();
  check("a player-written save with a copied link takes nothing back", !deletedIds.includes("kept") && usedOf(forgedHit)[0].result === "frightened");
  await game.settings.set(MODULE_ID, "maneuverAutoSaves", false);

  /* B7: Open Hand Topple in card mode, then a reroll that succeeds */
  const monk = makeActor("cls-monk", "Monk");
  const bandit = makeActor("cls-bandit", "Bandit");
  const banditToken = tok("cls-bandit", bandit);
  let prone = null;
  bandit.toggleStatusEffect = async id => {
    prone = flagged({ id: "bandit-prone", statuses: new Set([id]), flags: {}, deleted: false,
      async update(data) { for (const [k, v] of Object.entries(data)) setProperty(this, k, v); }, async delete() { this.deleted = true; } });
    return prone;
  };
  bandit.effects = Object.assign([], { get: id => (prone?.id === id ? prone : null) });
  const toppleActivity = { id: "5Qgc0K3TfuonkPIG", type: "save", name: "Topple", save: { ability: new Set(["dex"]), dc: { value: 15 } } };
  makeItem(monk, "open-hand-technique", { activities: [toppleActivity] });
  toppleActivity.actor = monk;
  const flurry = makeMessage({ id: "cls-flurry", type: "usage", speaker: { actor: "cls-monk" }, flags: { [MODULE_ID]: { flurry: { total: 2 } } } });
  flurry.getAssociatedItem = () => ({ identifier: "unarmed-strike" });
  const strike = makeMessage({
    id: "cls-strike", type: "damage", rolls: [new DamageRoll("1d6", {}, { type: "bludgeoning" })], author: player, speaker: { actor: "cls-monk" },
    system: { targets: [{ token: banditToken.uuid, actor: bandit.uuid }] },
    flags: { [MODULE_ID]: { flurryFrom: "cls-flurry", used: [{ id: "openHand", technique: "topple", name: "Topple" }] } }
  });
  const toppleCard = makeMessage({ id: "cls-topple", type: "usage", author: player, speaker: { actor: "cls-monk" },
    system: { targets: [{ token: banditToken.uuid, actor: bandit.uuid }] }, flags: { [MODULE_ID]: { openHandFrom: "cls-strike" } } });
  toppleCard.getAssociatedActivity = () => toppleActivity;
  const banditSave = makeMessage({ id: "cls-bsave", type: "save", rolls: [failedSave(8)], author: player, speaker: { actor: "cls-bandit" } });
  banditSave.getOriginatingMessage = () => toppleCard;
  Hooks.callAll("createChatMessage", banditSave);
  await tick();
  const toppled = usedOf(strike)[0];
  check("a failed Topple save from the card knocks Prone and remembers the save",
    toppled?.result === "prone" && toppled.saveId === "cls-bsave" && prone?.flags?.[MODULE_ID]?.openHandTopple === "cls-strike", JSON.stringify(toppled));
  banditSave.rolls[0]._total = 16;
  Hooks.callAll("updateChatMessage", banditSave, { rolls: [] });
  await tick();
  check("Countercharm-style success on the same save takes the Prone back",
    prone.deleted === true && usedOf(strike)[0].result === "rerolled" && usedOf(strike)[0].refundable === false, JSON.stringify(usedOf(strike)[0]));
  check("the hit still counts as its one technique", openHand.findSource(monk, { message: strike }) === null);

  /* B16: Precision Attack with Relentless */
  const master = makeActor("cls-pa", "Precision");
  master.system.scale = { "battle-master": { superiority: { die: "d8", formula: "4d8" } } };
  const paFeature = makeItem(master, "precision-attack");
  const paDice = makeItem(master, "combat-superiority", { uses: { value: 0, spent: 4, max: 4 } });
  const paSpent = [];
  paDice.update = async data => { paSpent.push(data); };
  const paMiss = () => {
    const r = failedSave(10);
    return { roll: r, message: makeMessage({ id: `cls-pa${++itemCount}`, type: "attack", rolls: [r], author: player, speaker: { actor: "cls-pa" } }) };
  };
  const first = paMiss();
  check("Precision Attack hides with no dice and no Relentless", precisionAttack.findSource(master, first) === null);
  makeItem(master, "relentless");
  const relentSource = precisionAttack.findSource(master, first);
  check("Relentless offers Precision Attack with no dice left", !!relentSource && relentSource.uses === 0, JSON.stringify(relentSource));
  const fight = { id: "cls-fight", started: true, round: 1, turn: 0, combatant: { id: "cx" }, combatants: [{ actor: master }] };
  game.combats.push(fight);
  await precisionAttack.use({ message: first.message, rollIndex: 0, actor: master, source: paFeature, event: {} });
  const paEntry = first.message.updates.at(-1)?.[`flags.${MODULE_ID}.used`]?.at(-1);
  check("Relentless rolls a d8, spends no die and uses up the turn",
    paEntry?.relentless === true && paEntry.formula === "1d8" && !paSpent.length && master.getFlag(MODULE_ID, "relentlessTurn") === "cls-fight.1.cx",
    JSON.stringify({ paEntry, paSpent }));
  check("Relentless is once per turn for Precision Attack too", precisionAttack.findSource(master, paMiss()) === null);
  paDice.system.uses.value = 2;
  master.flags[MODULE_ID].relentlessTurn = null;
  const shifted = paMiss();
  await precisionAttack.use({ message: shifted.message, rollIndex: 0, actor: master, source: paFeature, event: { shiftKey: true } });
  check("Shift-click uses Relentless while dice are left", !paSpent.length && shifted.message.updates.at(-1)?.[`flags.${MODULE_ID}.used`]?.at(-1)?.relentless === true);
  const plain = paMiss();
  await precisionAttack.use({ message: plain.message, rollIndex: 0, actor: master, source: paFeature, event: {} });
  check("a plain click still spends a Superiority Die", paSpent.length === 1, JSON.stringify(paSpent));
  game.combats.splice(game.combats.indexOf(fight), 1);

  /* N11: with no AC shown, a maneuver already on the damage keeps Precision Attack away */
  paDice.system.uses.value = 2;
  const noAcRoll = new D20Roll("1d20", {}, {});
  noAcRoll._total = 10;
  const noAcUsage = makeMessage({ id: "n11u", type: "usage" });
  const noAcAttack = makeMessage({ id: "n11a", type: "attack", rolls: [noAcRoll], author: player, speaker: { actor: "cls-pa" } });
  noAcAttack.getOriginatingMessage = () => noAcUsage;
  noAcAttack.timestamp = 5;
  const noAcDamage = makeMessage({ id: "n11d", type: "damage", flags: { [MODULE_ID]: { used: [{ id: "maneuver" }] } } });
  noAcDamage.getOriginatingMessage = () => noAcUsage;
  noAcDamage.timestamp = 6;
  noAcUsage.getAssociatedRolls = kind => (kind === "attack" ? [noAcAttack] : [noAcDamage]);
  check("Precision Attack hides with no AC once a maneuver was used on the damage (N11)", precisionAttack.findSource(master, { roll: noAcRoll, message: noAcAttack }) === null);
  noAcDamage.flags[MODULE_ID] = {};
  check("Precision Attack shows with no AC when the damage carries no maneuver", !!precisionAttack.findSource(master, { roll: noAcRoll, message: noAcAttack }));

  /* B11: Transmuted and Distant carry to every ray of the casting */
  const sorc = makeActor("cls-sorc", "Sorcerer");
  sorc.system.abilities.cha = { mod: 3 };
  const font = makeItem(sorc, "font-of-magic", { uses: { value: 5, max: 5, spent: 0 } });
  const fontSpent = [];
  font.update = async data => { fontSpent.push(data); };
  for (const id of ["transmuted-spell", "distant-spell"]) makeItem(sorc, id);
  const ray = { id: "sr", type: "spell", name: "Scorching Ray" };
  const castingCard = () => {
    const c = makeMessage({ id: `cls-raycard${++itemCount}`, type: "usage", speaker: { actor: "cls-sorc" } });
    c.damage = [];
    c.attacks = [];
    c.getAssociatedRolls = kind => (kind === "damage" ? c.damage : kind === "attack" ? c.attacks : []);
    return c;
  };
  let rayCard = castingCard();
  const rayMessage = (type, rolls) => {
    const m = makeMessage({ id: `cls-ray${++itemCount}`, type, rolls, author: player, speaker: { actor: "cls-sorc" } });
    const from = rayCard;
    m.getAssociatedItem = () => ray;
    m.getOriginatingMessage = () => from;
    (type === "damage" ? from.damage : from.attacks).push(m);
    return m;
  };
  const fireRoll = () => new DamageRoll("2d6", {}, { type: "fire" });
  const ray1 = rayMessage("damage", [fireRoll()]);
  const ray2 = rayMessage("damage", [fireRoll()]);
  api.DialogV2.wait = answer("cold");
  await metamagicDamage.use({ message: ray2, rollIndex: 0, actor: sorc });
  api.DialogV2.wait = realWait;
  const carried1 = ray1.updates.at(-1);
  check("Transmuted on one ray converts the rays already rolled, at no cost",
    carried1?.rolls?.[0]?.options?.type === "cold" && carried1[`flags.${MODULE_ID}.used`]?.at(-1)?.carried === true && fontSpent.length === 1,
    JSON.stringify({ carried1, fontSpent }).slice(0, 300));
  game.user = player;
  const ray3 = rayMessage("damage", [fireRoll()]);
  Hooks.callAll("createChatMessage", ray3);
  await tick();
  const carried3 = ray3.updates.at(-1);
  check("a later ray's damage is converted when it is posted", carried3?.rolls?.[0]?.options?.type === "cold" && carried3[`flags.${MODULE_ID}.used`]?.at(-1)?.cost === 0,
    JSON.stringify(carried3).slice(0, 300));
  check("the carried entry has its own hover text", metamagicDamage.usedTooltip(carried3[`flags.${MODULE_ID}.used`].at(-1)).includes("No Sorcery Point"));
  const updatesBefore = ray3.updates.length;
  Hooks.callAll("updateChatMessage", ray3, { rolls: [] });
  await tick();
  check("a converted ray isn't converted again", ray3.updates.length === updatesBefore);
  game.user = gm;

  const outReason = gap => ({ key: "longRange", mode: 0, who: "range", out: true, gap, long: 60, units: "ft", touch: false });
  const farAttack = () => { const r = new D20Roll("1d20", {}, { target: 15, [MODULE_ID]: { reasons: [outReason(100)] } }); r._total = 18; return r; };
  // One option per casting, so Distant gets a casting of its own
  rayCard = castingCard();
  const atk1 = rayMessage("attack", [farAttack()]);
  await metamagicAttack.use({ message: atk1, rollIndex: 0, actor: sorc });
  game.user = player;
  const atk2 = rayMessage("attack", [farAttack()]);
  Hooks.callAll("createChatMessage", atk2);
  await tick();
  const atk2Reason = atk2.updates.at(-1)?.rolls?.[0]?.options?.[MODULE_ID]?.reasons?.[0];
  check("Distant on one ray covers a later ray's attack", atk2Reason?.distant === true && fontSpent.length === 2, JSON.stringify({ atk2Reason, fontSpent }));
  game.user = gm;

  /* B12: Heat Metal's GM side never uses the GM's own targets, and rolls once */
  const heatRules = [...game.settings.get(MODULE_ID, "conditionRules")];
  await game.settings.set(MODULE_ID, "conditionRules", [...heatRules, "heatMetal"]);
  await game.settings.set(MODULE_ID, "heatMetalAutoSaves", true);
  const caster = makeActor("cls-heat", "Caster");
  const heatItem = { uuid: "Actor.cls-heat.Item.hm", identifier: "heat-metal" };
  const heatSave = { uuid: "Actor.cls-heat.Item.hm.Activity.s", type: "save", item: heatItem, actor: caster, save: { ability: new Set(["con"]), dc: { value: 14 } }, applicableEffects: [] };
  docs.set(heatSave.uuid, heatSave);
  const heatRolls = [];
  const saver = name => {
    const actor = Object.setPrototypeOf(makeActor(`cls-${name}`, name), Actor.prototype);
    actor.rollSavingThrow = async () => { heatRolls.push(name); return [{ total: 20 }]; };
    return tok(`cls-${name}`, actor);
  };
  const tokenA = saver("A");
  const tokenB = saver("B");
  const heatDamage = (targets = []) => {
    const m = makeMessage({ id: `cls-heatdmg${++itemCount}`, type: "damage", author: player, speaker: { actor: "cls-heat" }, system: { targets } });
    m.getAssociatedItem = () => heatItem;
    return m;
  };
  gm.targets = new Set([{ document: tokenB }]);
  const unsaved = heatDamage();
  const heatSent = await ask("heatMetalSave", { messageId: unsaved.id, activityUuid: heatSave.uuid, targets: [tokenA.uuid] });
  check("with no saved targets the player's list is used, never the GM's targets", heatSent === true && heatRolls.join() === "A", heatRolls.join());
  check("a second request for the same damage roll is refused",
    (await ask("heatMetalSave", { messageId: unsaved.id, activityUuid: heatSave.uuid, targets: [tokenA.uuid] })) === false && heatRolls.length === 1);
  check("an actor uuid in the request isn't taken as a token",
    (await ask("heatMetalSave", { messageId: heatDamage().id, activityUuid: heatSave.uuid, targets: [tokenA.actor.uuid] })) === false && heatRolls.length === 1);
  await ask("heatMetalSave", { messageId: heatDamage([{ token: tokenB.uuid }]).id, activityUuid: heatSave.uuid, targets: [tokenA.uuid] });
  check("the damage roll's saved targets win over the request's list", heatRolls.join() === "A,B", heatRolls.join());
  gm.targets = new Set();
  await game.settings.set(MODULE_ID, "heatMetalAutoSaves", false);
  await game.settings.set(MODULE_ID, "conditionRules", heatRules);
}

/* ---------- 1.1.0 risks: roll writes one at a time, RSR's extra d20 (R6, R7) ---------- */
{
  const { addUsedEntry, rerollD20, rollModeIntoD20, setD20, withRollLock, getUsedEntries } = await load("scripts/roll-mods/rolls.js");
  // A message whose update takes a moment, like a server round trip
  const slow = makeMessage({ id: "lock111", type: "save" });
  slow.update = async function(data) { await tick(5); this.updates.push(data); for (const [k, v] of Object.entries(data)) if (k !== "rolls") setProperty(this, k, v); return this; };
  await Promise.all([addUsedEntry(slow, { id: "first" }), addUsedEntry(slow, { id: "second" })]);
  check("two changes to one message at once keep both entries", getUsedEntries(slow).map(e => e.id).join() === "first,second", JSON.stringify(getUsedEntries(slow)));
  const order = [];
  await Promise.all([
    withRollLock("lock111b", async () => { await tick(5); order.push(1); }),
    withRollLock("lock111b", async () => { order.push(2); })
  ]);
  check("writes to one message wait their turn", order.join() === "1,2", order.join());
  let failedFirst = false;
  await withRollLock("lock111c", async () => { throw new Error("x"); }).catch(() => { failedFirst = true; });
  check("a failed write doesn't block the next one", failedFirst && (await withRollLock("lock111c", async () => "ok")) === "ok");

  class AltDie extends Term {
    toJSON() { return { faces: this.faces, total: this.total, results: this.results.map(r => ({ ...r })), modifiers: this.modifiers ?? [], options: this.options }; }
    static fromData(data) { return new AltDie({ ...data }); }
  }
  const altRoll = (natural, alternates) => {
    const roll = new D20Roll("1d20", {}, { target: 15, advantageMode: 0, rsreforgedAlternates: alternates });
    roll.terms[0] = new AltDie({ faces: 20, total: natural, results: [{ result: natural, active: true }], modifiers: [], options: {} });
    roll._total = natural;
    return roll;
  };
  const savedOf = m => m.updates.at(-1)?.rolls?.[0];

  const rerolled = makeMessage({ id: "alt111a", type: "save", rolls: [altRoll(6, [{ result: 18, active: true }])] });
  await rerollD20(rerolled, 0, info => ({ id: "test", ...info }));
  check("a reroll drops RSR's extra d20 rolled with the old die", savedOf(rerolled)?.options && !("rsreforgedAlternates" in savedOf(rerolled).options), JSON.stringify(savedOf(rerolled)?.options));

  const lucky = makeMessage({ id: "alt111b", type: "attack", rolls: [altRoll(6, [{ result: 18, active: true }])] });
  await setD20(lucky, 0, 20, info => ({ id: "test", ...info }));
  check("setting the d20 to 20 drops RSR's extra d20 too", !("rsreforgedAlternates" in (savedOf(lucky)?.options ?? { rsreforgedAlternates: 1 })));

  const late = makeMessage({ id: "alt111c", type: "attack", rolls: [altRoll(6, [{ result: 18, active: true }])] });
  const lateInfo = await rollModeIntoD20(late, 0, 1, info => ({ id: "test", ...info }));
  check("late Advantage uses RSR's stored extra d20 instead of a new die", lateInfo?.rolled === 18 && lateInfo.kept === 18, JSON.stringify(lateInfo));
  check("late Advantage drops the stored extra d20 once it is used", !("rsreforgedAlternates" in (savedOf(late)?.options ?? { rsreforgedAlternates: 1 })));
}

/* ---------- 1.1.0 Shield in one click, with an undo ---------- */
{
  const { getReaction } = await load("scripts/roll-mods/reactions.js");
  const shieldReaction = getReaction("shield");
  const mage = makeActor("sh111", "Mage");
  const uses = [];
  const castCard = makeMessage({ id: "shcast111", type: "usage", author: player });
  castCard.uuid = "ChatMessage.shcast111";
  const activity = {
    type: "utility", uuid: "Actor.sh111.Item.shield.Activity.cast", activation: { type: "reaction" }, requiresSpellSlot: true, consumption: {}, effects: [],
    async use(usage, dialog) { uses.push({ usage, dialog }); return { message: castCard }; }
  };
  const spell = flagged({
    id: "shield", uuid: "Actor.sh111.Item.shield", name: "Shield", img: "shield.webp", type: "spell", flags: {},
    system: { identifier: "shield", level: 1, canPrepare: false, activities: { size: 1, contents: [activity], find: fn => [activity].find(fn) } }
  });
  mage.identifiedItems = new Map([["shield", new Set([spell])]]);
  mage.system.spells = { spell1: { value: 0, max: 2, level: 1 }, spell2: { value: 1, max: 1, level: 2 }, pact: { value: 1, max: 1, level: 1 } };
  const attack = makeMessage({ id: "shatk111", type: "attack", system: { targets: [{ actor: mage.uuid, ac: 12 }] } });
  const savedGM = game.users.activeGM;
  game.users.activeGM = gm;

  const prepared = await shieldReaction.prepare({ message: attack, actor: mage, source: spell });
  check("Shield casts with no dialog, spending the lowest slot that can", uses[0]?.dialog?.configure === false && uses[0]?.usage?.spell?.slot === "spell2" && prepared?.slot === "spell2" && prepared.castId === "shcast111", JSON.stringify({ uses, prepared }));
  mage.system.spells = { spell1: { value: 0, max: 2, level: 1 }, spell2: { value: 0, max: 1, level: 2 }, pact: { value: 1, max: 1, level: 1 } };
  await shieldReaction.prepare({ message: attack, actor: mage, source: spell });
  check("Shield spends the pact slot only when no other slot is left", uses[1]?.usage?.spell?.slot === "pact", JSON.stringify(uses[1]));

  // The undo, through the GM query the marker sends
  mage.system.spells.spell2 = { value: 0, max: 1, level: 2 };
  const slotUpdates = [];
  mage.update = async data => { slotUpdates.push(data); };
  const deleted = [];
  mage.deleteEmbeddedDocuments = async (type, ids) => { deleted.push(...ids); };
  mage.effects = [flagged({ id: "shfx", name: "Shield", flags: {}, system: { origin: { message: castCard.uuid } } })];
  castCard.flags[MODULE_ID] = { shieldFor: attack.id };
  attack.system.targets = [{ actor: mage.uuid, ac: 17 }];
  attack.flags[MODULE_ID] = { used: [
    { id: "shield", name: "Shield", actorUuid: mage.uuid, actorName: "Mage", acChanges: [{ index: 0, before: 12, after: 17 }], castId: castCard.id, slot: "spell2", refundable: true, refunded: false },
    { id: "parry", actorUuid: mage.uuid, refundable: true }
  ] };
  check("the Shield marker is an undo button", typeof shieldReaction.undo === "function" && shieldReaction.refundTooltip(attack.flags[MODULE_ID].used[0]).includes("undo"));
  check("an undo pointed at another reaction's entry changes nothing", (await ask("reactionUndo", { messageId: attack.id, entryIndex: 1 })) === false && attack.system.targets[0].ac === 17 && !slotUpdates.length);
  const owns = mage.testUserPermission;
  mage.testUserPermission = () => false;
  check("an undo from a player who doesn't own the caster is refused", (await ask("reactionUndo", { messageId: attack.id, entryIndex: 0 })) === false && attack.system.targets[0].ac === 17 && !slotUpdates.length);
  mage.testUserPermission = owns;
  const undone = await ask("reactionUndo", { messageId: attack.id, entryIndex: 0 });
  check("the owner's undo puts the AC back, removes the effect and returns the slot",
    undone === true && attack.system.targets[0].ac === 12 && deleted.includes("shfx") && slotUpdates[0]?.["system.spells.spell2.value"] === 1 && castCard.getFlag(MODULE_ID, "shieldUndone") === true,
    JSON.stringify({ undone, targets: attack.system.targets, deleted, slotUpdates }));
  check("an entry already undone can't be undone again", (await ask("reactionUndo", { messageId: attack.id, entryIndex: 0 })) === false && slotUpdates.length === 1);
  game.users.activeGM = savedGM;
}

/* ---------- 1.1.0 risks R3, R4, R8, R9: masteries and declared marks ---------- */
{
  const { nick, cleave } = await load("scripts/roll-mods/modifiers/weapon-masteries.js");
  const scn = { grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [] };
  const other = { grid: scn.grid, tokens: [] };
  const place = (id, actor, x, scene = scn) => {
    const t = flagged({ uuid: `Scene.r111.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scene, x, y: 0, width: 1, height: 1, disposition: -1, hidden: false, flags: {}, moves: [],
      async update(data) { this.moves.push(data); for (const [k, v] of Object.entries(data)) setProperty(this, k, v); this._source = { x: this.x, y: this.y, width: 1, height: 1 }; } });
    t._source = { x, y: 0, width: 1, height: 1 };
    scene.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };

  /* R4: the player's Push undo checks the token's own flags, the GM's button doesn't */
  const pusher = makeActor("r111-pusher", "Pusher");
  const pushed = place("pushed", makeActor("r111-gob", "Goblin"), 700);
  pushed.flags[MODULE_ID] = { pushedFrom: { x: 500, y: 0 }, pushedTo: { x: 600, y: 0 } };
  const pushAttack = makeMessage({ id: "r111-atk", type: "attack", author: player, speaker: { actor: "r111-pusher" },
    flags: { [MODULE_ID]: { undoNote: { push: "r111-note" }, used: [{ id: "masteryPush", refundable: true }] } } });
  const pushNote = makeMessage({ id: "r111-note", author: gm, flags: { [MODULE_ID]: { text: "x",
    undo: { kind: "push", token: pushed.uuid, from: { x: 500, y: 0 }, attack: "r111-atk", key: "push" } } } });
  const walked = await ask("masteryUndo", { messageId: "r111-atk", key: "push" });
  check("R4: the player's Push undo refuses a creature that moved since the push",
    walked === false && pushed.moves.length === 0 && !pushNote.flags[MODULE_ID].undone && !pushAttack.flags[MODULE_ID].used[0].refunded, JSON.stringify({ walked, moves: pushed.moves }));
  Object.assign(pushed, { x: 600, _source: { x: 600, y: 0, width: 1, height: 1 } });
  const stood = await ask("masteryUndo", { messageId: "r111-atk", key: "push" });
  check("R4: it moves the creature back while it stands where it was pushed to",
    stood === true && pushed.x === 500 && pushNote.flags[MODULE_ID].undone === true && pushAttack.flags[MODULE_ID].used[0].refunded === true, JSON.stringify({ stood, moves: pushed.moves }));

  pushed.flags[MODULE_ID] = { pushedFrom: { x: 100, y: 0 }, pushedTo: { x: 200, y: 0 } };
  const gmNote = makeMessage({ id: "r111-gmnote", author: gm, flags: { [MODULE_ID]: { text: "x",
    undo: { kind: "push", token: pushed.uuid, from: { x: 300, y: 0 }, attack: "r111-atk", key: "push" } } } });
  const li = card("r111-gmnote");
  li.querySelector(".message-content").insertAdjacentHTML("beforeend", `<button type="button" class="crowleys-qol-undo">Undo</button>`);
  click(li.querySelector(".crowleys-qol-undo"));
  await tick();
  check("R4: the GM's own Undo button still moves the creature back", pushed.x === 300 && gmNote.flags[MODULE_ID].undone === true, JSON.stringify(pushed.moves.at(-1)));

  /* R8: Nick puts back the attack mode dnd5e remembered */
  const nickFighter = makeActor("r111-nick", "Nick Fighter");
  const attackLog = [];
  const damageLog = [];
  const useLog = [];
  const lightWeapon = (id, before) => {
    const item = flagged({ id, name: id, type: "weapon", uuid: `Item.${id}`, isOwner: true, flags: before ? { dnd5e: { last: { act: { attackMode: before } } } } : {},
      system: { equipped: true, properties: new Set(["lgt"]), attackModes: [{ value: "oneHanded" }, { value: "offhand" }] } });
    item.unsetFlag = async function(scope, key) { const path = key.split("."); const last = path.pop(); delete getProperty(this.flags[scope], path.join("."))?.[last]; };
    const activity = { id: "act", type: "attack", item,
      // Like dnd5e: the roll's attack mode is saved on the weapon
      rollAttack: async (config, dialog, message) => { attackLog.push({ config, message }); await item.setFlag("dnd5e", "last.act.attackMode", config.attackMode); return [new D20Roll("1d20")]; },
      rollDamage: async config => { damageLog.push(config); return [new DamageRoll("1d6")]; },
      use: async usage => { useLog.push(usage); const posted = makeMessage({ id: `r111-card-${id}`, type: "usage", author: player }); posted.getAssociatedActivity = () => activity; return { message: posted }; } };
    item.system.activities = [activity];
    return item;
  };
  const scim = lightWeapon("r111-scim");
  const dagger = lightWeapon("r111-dag", "oneHanded");
  for (const weapon of [scim, dagger]) {
    const activity = weapon.system.activities[0];
    activity.damage = { parts: [{ number: 1, denomination: 6 }] };
    const logUse = activity.use;
    fakeRsr(activity, { prefix: `nick-${weapon.id}`, author: player, onUse: usage => logUse(usage) });
  }
  nickFighter.items = [scim, dagger];
  const nickAttack = makeMessage({ id: "r111-nickatk", type: "attack", author: player, speaker: { actor: "r111-nick" }, system: { mastery: "nick" } });
  const nickTarget = place("nicktarget", makeActor("r111-orc", "Orc"), 100);
  gm.targets = new Set([{ document: nickTarget }]);
  await nick.use({ message: nickAttack, actor: nickFighter, source: scim, event: {} });
  check("R8: Nick rolls the extra attack off-hand",
    attackLog.length === 1 && attackLog[0].config.attackMode === "offhand", JSON.stringify(attackLog.map(a => a.config)));
  check("R8: the weapon's remembered attack mode is put back after Nick's roll", dagger.getFlag("dnd5e", "last.act.attackMode") === "oneHanded", JSON.stringify(dagger.flags));
  check("Nick's card is posted with no quick roll, so RSR can't roll it in the weapon's own mode", useLog[0]?.[MODULE_ID]?.noRolls === true, JSON.stringify(useLog[0]));
  check("Nick's damage is rolled off-hand, so dnd5e leaves a positive modifier off", damageLog[0]?.attackMode === "offhand", JSON.stringify(damageLog));
  const nickCard = messages.get("nick-r111-dag-card1"); // the extra attack is made with the other Light weapon
  check("duplicate rolls: with RSR's quick roll on, Nick's card ends with one attack and one damage, both ours and off-hand",
    rollsOn(nickCard, "attack").length === 1 && rollsOn(nickCard, "damage").length === 1 && rollsOn(nickCard).every(entry => entry.by === "module" && entry.mode === "offhand"),
    JSON.stringify(nickCard?.rolled));
  nickFighter.items = [dagger, scim];
  await nick.use({ message: makeMessage({ id: "r111-nickatk2", type: "attack", author: player, speaker: { actor: "r111-nick" }, system: { mastery: "nick" } }), actor: nickFighter, source: dagger, event: {} });
  check("R8: a weapon with no remembered mode is left with none", attackLog.length === 2 && scim.getFlag("dnd5e", "last.act.attackMode") === undefined, JSON.stringify(scim.flags));

  /* R9: Cleave's attack lists only the second creature */
  const cleaver = makeActor("r111-cleave", "Cleaver");
  cleaver.system.abilities.str = { mod: 3 };
  const foeA = place("foeA", makeActor("r111-a", "Goblin A"), 100);
  const foeB = place("foeB", makeActor("r111-b", "Goblin B"), 200);
  foeA.actor.system.attributes.ac = { value: 12 };
  foeB.actor.system.attributes.ac = { value: 15 };
  const axe = { id: "r111-axe", uuid: "Item.r111-axe", name: "Greataxe", type: "weapon", system: { properties: new Set(), type: { value: "martialM" } } };
  const cleaveCalls = [];
  const usage = makeMessage({ id: "r111-usage", type: "usage", author: player, speaker: { actor: "r111-cleave" } });
  usage.getAssociatedActivity = () => ({ type: "attack",
    rollAttack: async (config, dialog, message) => { cleaveCalls.push({ kind: "attack", config, message }); return [Object.assign(new D20Roll("1d20", {}, { target: config.target }), { _total: 16 })]; },
    rollDamage: async (config, dialog, message) => { cleaveCalls.push({ kind: "damage", config, message }); return [new DamageRoll("1d12")]; } });
  const cleaveAttack = makeMessage({ id: "r111-cleaveatk", type: "attack", author: player, speaker: { actor: "r111-cleave" }, system: { mastery: "cleave", ability: "str", targets: [{ token: foeA.uuid }] } });
  cleaveAttack.getOriginatingMessage = () => usage;
  gm.targets = new Set([{ document: foeA }, { document: foeB }]);
  await cleave.use({ message: cleaveAttack, actor: cleaver, source: axe, event: { shiftKey: true } });
  const [cleaveRoll, cleaveDamage] = cleaveCalls;
  const listed = call => (call?.message?.data?.system?.targets ?? []).map(t => t.token).join();
  check("R9: Cleave's attack is aimed at the second creature alone, with its AC",
    cleaveRoll?.kind === "attack" && listed(cleaveRoll) === foeB.uuid && cleaveRoll.config.target === 15, JSON.stringify(cleaveRoll?.config));
  check("R9: Cleave's damage lists only the second creature, with no modifier",
    cleaveDamage?.kind === "damage" && listed(cleaveDamage) === foeB.uuid && cleaveDamage.config.ability === "none", JSON.stringify(cleaveDamage?.config));
  gm.targets = new Set();

  /* N19, N20, N21, N23: Slow and Topple undo, Graze's card, Nick off-hand, Push from the saved spot and onto no one */
  const undoFrom = (note, id) => {
    const li = card(id);
    li.querySelector(".message-content").insertAdjacentHTML("beforeend", `<button type="button" class="crowleys-qol-undo">Undo</button>`);
    click(li.querySelector(".crowleys-qol-undo"));
    return tick();
  };
  const slowTarget = place("slowtarget", makeActor("n19-gob", "Goblin"), 900);
  const slowFx = flagged({ id: "slowfx", flags: { [MODULE_ID]: { mastery: "slow", source: "Actor.other-attacker" } }, deleted: false, async delete() { this.deleted = true; } });
  slowTarget.actor.effects = Object.assign([slowFx], { get: id => (id === "slowfx" ? slowFx : undefined) });
  const slowNote = makeMessage({ id: "n19-note", author: gm, flags: { [MODULE_ID]: { text: "x",
    undo: { kind: "effect", holder: slowTarget.uuid, effect: "slowfx", previous: null, source: "Actor.first-attacker", attack: "n19-atk", key: "slow" } } } });
  makeMessage({ id: "n19-atk", type: "attack", author: player, speaker: { actor: "r111-pusher" }, flags: { [MODULE_ID]: { used: [{ id: "masterySlow", refundable: true }] } } });
  await undoFrom(slowNote, "n19-note");
  check("N19: an undo leaves a Slow another attacker restarted since", slowFx.deleted === false && slowNote.flags[MODULE_ID].undone === true);
  slowNote.flags[MODULE_ID].undone = false;
  slowFx.flags[MODULE_ID].source = "Actor.first-attacker";
  await undoFrom(slowNote, "n19-note");
  check("N19: an undo removes the Slow its own attacker placed", slowFx.deleted === true);

  const proneTarget = place("pronetarget", makeActor("n19-prone", "Prone Goblin"), 950);
  const proneIds = [];
  const mine = flagged({ id: "mine", statuses: new Set(["prone"]), flags: { [MODULE_ID]: { toppleFrom: "n19-topple" } } });
  const theirs = flagged({ id: "theirs", statuses: new Set(["prone"]), flags: {} });
  proneTarget.actor.effects = [mine, theirs];
  proneTarget.actor.deleteEmbeddedDocuments = async (type, ids) => { proneIds.push(...ids); };
  const toppleNote = makeMessage({ id: "n19-tnote", author: gm, flags: { [MODULE_ID]: { text: "x",
    undo: { kind: "topple", token: proneTarget.uuid, attack: "n19-topple", key: "topple" } } } });
  makeMessage({ id: "n19-topple", type: "attack", author: player, speaker: { actor: "r111-pusher" } });
  await undoFrom(toppleNote, "n19-tnote");
  check("N19: Topple's undo removes only the Prone it placed", proneIds.join() === "mine", proneIds.join());

  const grazeCard = makeMessage({ id: "n20-graze", type: "damage", author: player, flags: { [MODULE_ID]: { mastery: "graze" } } });
  const grazeWeapon = { type: "weapon", name: "Greatsword", system: { type: { value: "martialM" }, properties: new Set() } };
  grazeCard.getAssociatedItem = () => grazeWeapon;
  const { isMeleeWeaponHit } = await load("scripts/roll-mods/damage-bonus.js");
  check("N20: Graze's damage card isn't a melee weapon hit, so no smite is offered", isMeleeWeaponHit(grazeCard) === false);
  grazeCard.flags[MODULE_ID] = {};
  check("N20: the same card without the flag is one", isMeleeWeaponHit(grazeCard) === true);

  const offhandAtk = makeMessage({ id: "n21-off", type: "attack", author: player, speaker: { actor: "r111-nick" }, system: { mastery: "nick", mode: "offhand" } });
  const nickBlade = nickFighter.items[0];
  offhandAtk.getAssociatedItem = () => nickBlade;
  const nickSource = nick.findSource(nickFighter, { message: offhandAtk });
  check("N21: Nick under an attack made off-hand is only the reminder", nickSource?.passive === true, JSON.stringify(nickSource));
  const handAtk = makeMessage({ id: "n21-main", type: "attack", author: player, speaker: { actor: "r111-nick" }, system: { mastery: "nick", mode: "oneHanded" } });
  handAtk.getAssociatedItem = () => nickBlade;
  check("N21: Nick under a main-hand attack stays a button", nick.findSource(nickFighter, { message: handAtk }) && !nick.findSource(nickFighter, { message: handAtk }).passive);

  const { pushToken } = await load("scripts/roll-mods/modifiers/weapon-masteries.js");
  const pushScene = { grid: scn.grid, tokens: [] };
  canvas.scene = pushScene;
  CONFIG.Canvas = { polygonBackends: { move: { testCollision: () => false } } };
  const shover = place("shover", makeActor("n23-a", "Shover"), 0, pushScene);
  const shoved = place("shoved", makeActor("n23-b", "Shoved"), 100, pushScene);
  const blocker = place("blocker", makeActor("n23-c", "Blocker"), 300, pushScene);
  shoved.x = 123;
  const landed = await pushToken(shover, shoved, 2);
  check("N23: Push saves the spot the token stands on, not its animated position", landed?.from?.x === 100, JSON.stringify(landed));
  check("Push stops short of a square another creature holds", landed?.spaces === 1 && shoved._source.x === 200, JSON.stringify({ landed, x: shoved._source.x }));
  pushScene.tokens.splice(pushScene.tokens.indexOf(blocker), 1);
  shoved._source.x = 100;
  const open = await pushToken(shover, shoved, 2);
  check("Push goes the full distance when the square is free", open?.spaces === 2 && shoved._source.x === 300, JSON.stringify(open));
  const second = place("blocker2", makeActor("n23-d", "Blocker 2"), 200, pushScene);
  const third = place("blocker3", makeActor("n23-e", "Blocker 3"), 300, pushScene);
  shoved._source.x = 100;
  const walled = await pushToken(shover, shoved, 2);
  check("Push with both squares held moves nothing", walled?.spaces === 0, JSON.stringify(walled));
  second.actor.statuses = new Set(["dead"]);
  const pastCorpse = await pushToken(shover, shoved, 1);
  check("a dead creature's square doesn't hold a pushed one", pastCorpse?.spaces === 1, JSON.stringify(pastCorpse));
  // v14 takes the movement action from the waypoint, never from the update data (Foundry run F7)
  const moved = [];
  shoved.move = async destination => { moved.push(destination); const { action, ...rest } = destination; return shoved.update(rest); };
  pushScene.tokens.splice(pushScene.tokens.indexOf(second), 1);
  pushScene.tokens.splice(pushScene.tokens.indexOf(third), 1);
  shoved._source.x = 100;
  const forced = await pushToken(shover, shoved, 1);
  check("Push moves the token as forced movement (fall, which slides) with its pushed flags", forced?.spaces === 1 && moved[0]?.action === "fall"
    && moved[0].x === 200 && moved[0][`flags.${MODULE_ID}.pushedFrom`]?.x === 100 && shoved._source.x === 200, JSON.stringify(moved));
  delete shoved.move;
  canvas.scene = null;
  delete CONFIG.Canvas;

  /* R3: declaredMark checks the scene and range of the creature it marks */
  const savedRules = game.settings.get(MODULE_ID, "conditionRules");
  await game.settings.set(MODULE_ID, "conditionRules", [...new Set([...savedRules, "wardingFlare", "protection"])]);
  const cleric = makeActor("r111-cleric", "Cleric");
  const flare = makeItem(cleric, "warding-flare");
  flare.system.activities.contents = [];
  place("cleric", cleric, 0);
  const near = place("nearfoe", makeActor("r111-near", "Near Orc"), 500);
  const far = place("farfoe", makeActor("r111-far", "Far Orc"), 1500);
  const away = place("awayfoe", makeActor("r111-away", "Away Orc"), 100, other);
  const useCard = id => {
    const m = makeMessage({ id, type: "usage", author: player, speaker: { actor: "r111-cleric" } });
    m.getAssociatedActor = () => cleric;
    m.getAssociatedItem = () => flare;
    return m;
  };
  const marks = () => created.filter(c => c.effect?.flags?.[MODULE_ID]?.declared).length;
  const before = marks();
  check("R3: Warding Flare refuses a creature 70 ft away", (await ask("declaredMark", { key: "wardingFlare", messageId: useCard("r111-flare1").id, holder: far.uuid })) === false && marks() === before);
  check("R3: Warding Flare refuses a creature on another scene", (await ask("declaredMark", { key: "wardingFlare", messageId: useCard("r111-flare2").id, holder: away.uuid })) === false && marks() === before);
  const flareCard = useCard("r111-flare3");
  await ask("declaredMark", { key: "wardingFlare", messageId: flareCard.id, holder: near.uuid });
  check("R3: Warding Flare marks a creature 20 ft away", marks() === before + 1 && flareCard.getFlag(MODULE_ID, "declaredMark") === near.uuid);

  const guard = makeActor("r111-guard", "Guard");
  const protection = makeItem(guard, "protection");
  protection.system.activities.contents = [];
  guard.system.attributes.ac = { equippedShield: true };
  place("guard", guard, 0);
  const protectCard = id => { const m = useCard(id); m.getAssociatedActor = () => guard; m.getAssociatedItem = () => protection; return m; };
  check("R3: Protection refuses an ally 20 ft away", (await ask("declaredMark", { key: "protection", messageId: protectCard("r111-prot1").id, holder: near.uuid })) === false && marks() === before + 1);
  guard.system.attributes.ac = {};
  check("R3: Protection refuses a protector with no shield", (await ask("declaredMark", { key: "protection", messageId: protectCard("r111-prot2").id, holder: nickTarget.uuid })) === false && marks() === before + 1);
  await game.settings.set(MODULE_ID, "conditionRules", savedRules);
}


/* ---------- 1.1.0 risks R2, R11 to R15: drop reports, recast areas, prompt targets, fast turns, player initiative, RSR manual damage ---------- */
{
  const groups = await load("scripts/roll-mods/initiative-groups.js");
  const { stopFollowing } = await load("scripts/roll-mods/area-targets.js");
  const savedGet = game.users.get;
  game.users.get = id => [gm, player].find(user => user.id === id);

  // R2: a player's drop report needs a drop the GM saw, once, and its numbers can only make it harder
  const zed = hurtable(makeActor("r2-zb", "Zombie"), 0, 22);
  zed.token = sceneToken("r2-tzb", zed, 9000, 0, -1);
  const zedFortitude = makeItem(zed, "undead-fortitude");
  docs.set(zedFortitude.uuid, zedFortitude);
  const seenDrop = (userId = "p1", before = 10) => Hooks.callAll("updateActor", zed,
    { system: { attributes: { hp: { value: zed.system.attributes.hp.value } } } }, { dnd5e: { hp: { value: before, temp: 0 } } }, userId);
  let drops = dropCount();
  check("R2: a report with no drop the GM saw is refused", (await ask("dropReport", { actorUuid: zed.uuid, amount: 1 })) === false && dropCount() === drops);
  seenDrop();
  check("R2: a drop the GM saw is reported once", (await ask("dropReport", { actorUuid: zed.uuid, amount: 1 })) === true && dropCount() === drops + 1);
  check("R2: the DC uses at least the hit points the GM saw lost, not the player's amount",
    dropMessage("undeadFortitude")?.flags[MODULE_ID].dropPrompt.dc === 15, dropMessage("undeadFortitude")?.flags[MODULE_ID].dropPrompt.dc);
  check("R2: a second report for the same drop is refused", (await ask("dropReport", { actorUuid: zed.uuid, amount: 1 })) === false && dropCount() === drops + 1);
  seenDrop("gm");
  check("R2: a drop a GM made can't be reported by the player", (await ask("dropReport", { actorUuid: zed.uuid, amount: 1 })) === false);
  drops = dropCount();
  seenDrop();
  const radiantCard = makeMessage({ id: "r2-radiant", type: "damage", rolls: [Object.assign(new DamageRoll("2d6"), { options: { type: "radiant" } })] });
  await ask("dropReport", { actorUuid: zed.uuid, amount: 12, radiant: false, messageId: radiantCard.id });
  check("R2: radiant damage on the named card is read by the GM, whatever the report says", dropCount() === drops);
  seenDrop();
  zed.system.attributes.hp.value = 4;
  seenDrop();
  zed.system.attributes.hp.value = 0;
  check("R2: healing above 0 clears a drop nobody reported", (await ask("dropReport", { actorUuid: zed.uuid, amount: 12 })) === false);

  // R11: a recast's region is marked with its own concentration, so ending the old one keeps it
  const conjurer = makeActor("r11-dr", "Conjurer");
  const cloud = spell(conjurer, "cloudkill", [{ id: "ck", type: "save" }], 5);
  const conc = (id, createdTime) => flagged({ id, uuid: `Actor.r11-dr.ActiveEffect.${id}`, documentName: "ActiveEffect", parent: conjurer, statuses: new Set(["concentrating"]),
    flags: { dnd5e: { item: { id: cloud.id, uuid: cloud.uuid } } }, _stats: { createdTime } });
  const oldConc = conc("r11-old", 1);
  const newConc = conc("r11-new", 2);
  conjurer.concentration = { effects: new Set([oldConc]) };
  const firstPlace = [{ flags: { dnd5e: { item: cloud.uuid } } }];
  Hooks.call("dnd5e.createMeasuredTemplate", cloud.system.activities[0], firstPlace);
  conjurer.concentration = { effects: new Set([oldConc, newConc]) };
  const secondPlace = [{ flags: { dnd5e: { item: cloud.uuid } } }];
  Hooks.call("dnd5e.createMeasuredTemplate", cloud.system.activities[0], secondPlace);
  check("R11: each placed area is marked with the newest concentration on its spell",
    firstPlace[0].flags[MODULE_ID]?.concentration === "r11-old" && secondPlace[0].flags[MODULE_ID]?.concentration === "r11-new", JSON.stringify([firstPlace, secondPlace]));
  const gone = [];
  const savedScenes = game.scenes;
  const marked = (id, by) => ({ id, flags: { dnd5e: { item: cloud.uuid }, ...(by ? { [MODULE_ID]: { concentration: by } } : {}) } });
  game.scenes = [{ id: "r11", regions: [marked("first", "r11-old"), marked("second", "r11-new"), marked("legacy")], async deleteEmbeddedDocuments(type, ids) { gone.push(...ids); } }];
  conjurer.effects = [newConc];
  Hooks.callAll("deleteActiveEffect", oldConc, {}, "gm");
  await tick();
  check("R11: ending the old concentration on a recast removes the old area only", gone.join() === "first", gone.join());
  gone.length = 0;
  conjurer.effects = [];
  Hooks.callAll("deleteActiveEffect", newConc, {}, "gm");
  await tick();
  check("R11: ending the recast's concentration removes its area and an unmarked one", gone.sort().join() === "legacy,second", gone.join());
  game.scenes = savedScenes;

  // R12: pressing a prompt stops the GM's area card from following the targets it sets
  const fireCard = makeMessage({ id: "r12-cast", type: "usage", system: { activity: { uuid: "Actor.wiz.Item.fb.Activity.s1" }, targets: [] } });
  fireCard.isAuthor = true;
  messages.contents = [...messages.values()];
  await tick();
  const savedSetTargets = canvas.tokens.setTargets;
  let aimedAt = null;
  canvas.tokens.setTargets = ids => {
    aimedAt = [...ids];
    gm.targets = new Set([...targetScene.tokens, ...extra].filter(t => ids.includes(t.id)).map(document => ({ document })));
    Hooks.callAll("targetToken", gm, {}, true);
  };
  const bandit = flagged({ id: "r12t", uuid: "Scene.ts.Token.r12t", documentName: "Token", name: "Bandit", actor: makeActor("r12-b", "Bandit"),
    parent: targetScene, disposition: -1, hidden: false, flags: {}, object: { visible: true }, texture: { src: "" } });
  docs.set(bandit.uuid, bandit);
  const extra = [bandit];
  canvas.scene = targetScene;
  placeArea(areaActivity({ type: "creature" }));
  await tick(150);
  const fireUpdates = fireCard.updates.length;
  check("R12: the area card took the placed targets", fireUpdates > 0);
  const banditPrompt = makeMessage({ id: "r12-prompt", author: gm, whisper: ["gm", "p1"],
    flags: { [MODULE_ID]: { turnPrompt: { ...promptMessage.flags[MODULE_ID].turnPrompt, done: false, target: bandit.uuid, targets: [bandit.uuid] } } } });
  await ask("turnPrompt", { messageId: banditPrompt.id }, gm);
  await tick(150);
  check("R12: a prompt press targets its creature and leaves the area card's targets alone",
    JSON.stringify(aimedAt) === JSON.stringify(["r12t"]) && fireCard.updates.length === fireUpdates, `${JSON.stringify(aimedAt)} ${fireCard.updates.length - fireUpdates}`);
  placeArea(areaActivity({ type: "creature" }));
  await tick(150);
  const afterPlace = fireCard.updates.length;
  stopFollowing();
  Hooks.callAll("targetToken", gm, {}, true);
  await tick(150);
  check("R12: stopFollowing() ends the following straight away", fireCard.updates.length === afterPlace);
  canvas.tokens.setTargets = savedSetTargets;
  canvas.scene = null;

  // R13: core reuses its `previous` object, so the prior state is recorded when the turn events start
  const savedCombat = CONFIG.Combat;
  class Fight { _manageTurnEvents() { return this.current; } }
  const savedDocuments = foundry.documents;
  foundry.documents = { ...savedDocuments, Combat: Fight };
  groups.wrapTurnEvents();
  const fast = new Fight();
  const shared = { round: 1, turn: 0, combatantId: "a" };
  fast.previous = shared;
  fast.current = { round: 1, turn: 1, combatantId: "b" };
  const firstCurrent = fast._manageTurnEvents();
  Object.assign(shared, { round: 1, turn: 1, combatantId: "b" });
  fast.current = { round: 1, turn: 2, combatantId: "c" };
  const secondCurrent = fast._manageTurnEvents();
  check("R13: a second fast change can't overwrite the first change's prior state",
    groups.turnStates(shared, firstCurrent).previous.combatantId === "a" && groups.turnStates(shared, secondCurrent).previous.combatantId === "b");
  check("R13: with nothing recorded, the hook's own previous is used", groups.turnStates({ round: 3, turn: 0 }, { round: 3, turn: 1 }).previous.round === 3);
  CONFIG.Combat = savedCombat;
  foundry.documents = savedDocuments;

  const hero = makeActor("r13-hero", "Hero");
  makeItem(hero, "heroic-warrior");
  hero.update = async data => { hero.system.attributes.inspiration = data["system.attributes.inspiration"]; };
  const later = makeActor("r13-later", "Later");
  makeItem(later, "heroic-warrior");
  later.update = async data => { later.system.attributes.inspiration = data["system.attributes.inspiration"]; };
  const quick = new Map([
    ["r13-x", { id: "r13-x", token: sceneToken("r13-tx", makeActor("r13-x", "Ended"), 30000, 0, 1), actor: docs.get("Actor.r13-x") }],
    ["r13-h", { id: "r13-h", token: sceneToken("r13-th", hero, 31000, 0, 1), actor: hero }],
    ["r13-l", { id: "r13-l", token: sceneToken("r13-tl", later, 32000, 0, 1), actor: later }]
  ]);
  // A second Next Turn has already moved combat.combatant on
  const quickFight = { id: "r13-cb", started: true, round: 1, turn: 2, combatants: quick, combatant: quick.get("r13-l") };
  Hooks.callAll("combatTurnChange", quickFight, { round: 1, turn: 0, combatantId: "r13-x" }, { round: 1, turn: 1, combatantId: "r13-h" });
  await tick();
  check("R13: turn start prompts go to the combatant the change named, not the live one",
    hero.system.attributes.inspiration === true && later.system.attributes.inspiration === false);
  hero.system.attributes.inspiration = false;
  Hooks.callAll("combatTurnChange", quickFight, { round: 1, turn: 0, combatantId: "r13-x" }, { round: 1, turn: 1, combatantId: "r13-h" });
  await tick();
  check("R13: the same turn change is handled once", hero.system.attributes.inspiration === false);

  const mobFight = groupCombat();
  const mob = ours("r13-g");
  mobFight.add("m1", "M1", 10, mob);
  mobFight.add("m2", "M2", 10, mob);
  mobFight.add("o", "O", 5);
  const mateStarts = { start: { combat: mobFight.id, combatant: "m2" }, duration: { expiry: "turnStart", remaining: 0 },
    updateDuration() { return { remaining: 0 }; }, deleted: false, async delete() { this.deleted = true; } };
  mobFight.turns[1].actor.effects = [mateStarts];
  mobFight.round = 2;
  mobFight.combatant = mobFight.turns[2];
  Hooks.callAll("combatTurnChange", mobFight, { round: 1, turn: 2, combatantId: "o" }, { round: 2, turn: 0, combatantId: "m1" });
  await tick();
  check("R13: group mates' turn start effects follow the change, not the live combatant", mateStarts.deleted);

  // R14: the active GM shares a player's initiative roll across the group
  const playerFight = groupCombat();
  const pets = ours("r14-g", { initiative: null, async update(change) { Object.assign(this, change); } });
  const petA = playerFight.add("q1", "Wolf A", null, pets);
  const petB = playerFight.add("q2", "Wolf B", null, pets);
  petA.initiative = 14;
  Hooks.callAll("updateCombatant", petA, { initiative: 14 }, {}, "p1");
  await tick();
  check("R14: a player's roll for a group member reaches the other members and the group", petB.initiative === 14 && pets.initiative === 14,
    `${petB.initiative} ${pets.initiative}`);
  game.users.activeGM = { isSelf: false };
  petA.initiative = 3;
  Hooks.callAll("updateCombatant", petA, { initiative: 3 }, {}, "p1");
  await tick();
  game.users.activeGM = gm;
  check("R14: only the active GM shares it", petB.initiative === 14);
  petA.initiative = 7;
  Hooks.callAll("updateCombatant", petA, { initiative: 7 }, { "crowleys-qol.sync": true }, "p1");
  await tick();
  check("R14: our own writes are still not copied again", petB.initiative === 14);

  // R15: RSR's Roll Damage Manually leaves the damage to us
  await game.settings.set(MODULE_ID, "turnPromptsAutoSaves", true);
  usageCard.flags.rsreforged = { quickRoll: true };
  const pressAuto = async id => {
    const note = makeMessage({ id, author: gm, whisper: ["gm", "p1"], flags: { [MODULE_ID]: { turnPrompt: { ...promptMessage.flags[MODULE_ID].turnPrompt, done: false } } } });
    await ask("turnPrompt", { messageId: note.id }, gm);
  };
  const rolledBefore = damageCalls.length;
  registry.set("rsreforged.manualDamageMode", { default: 2 });
  await pressAuto("r15-all");
  check("R15: with RSR's manual damage set to all, the prompt rolls the card's damage", damageCalls.length === rolledBefore + 1);
  registry.set("rsreforged.manualDamageMode", { default: 1 });
  await pressAuto("r15-attacks");
  check("R15: manual damage for attacks only still leaves a save's damage to RSR", damageCalls.length === rolledBefore + 1);
  usageCard.flags.rsreforged = { quickRoll: true, manualDamage: true };
  await pressAuto("r15-flag");
  check("R15: a card RSR flagged for manual damage gets its damage rolled", damageCalls.length === rolledBefore + 2);
  registry.delete("rsreforged.manualDamageMode");
  delete usageCard.flags.rsreforged;
  await game.settings.set(MODULE_ID, "turnPromptsAutoSaves", false);

  game.users.get = savedGet;
}

/* ---------- 1.1.0 risks: buttons on hidden results (R5), the Hunter's Prey option (R10) ---------- */
{
  const { knownMiss } = await load("scripts/roll-mods/damage-bonus.js");
  const { visiblyPassed, shownTarget, rerollD20 } = await load("scripts/roll-mods/rolls.js");
  const { rollFromCard } = await load("scripts/roll-mods/card-rolls.js");
  const { guardedMind } = await load("scripts/roll-mods/modifiers/mage-slayer.js");
  const { colossusSlayer } = await load("scripts/roll-mods/modifiers/colossus-slayer.js");
  const savedUser = game.user;

  // R5: a miss the player can't see counts as a hit for damage buttons
  const missRoll = Object.assign(new D20Roll("1d20", {}, { target: 15 }), { _total: 9 });
  const missAttack = makeMessage({ id: "r5atk", type: "attack", rolls: [missRoll] });
  const missOrigin = makeMessage({ id: "r5use", type: "usage" });
  missOrigin.getAssociatedRolls = () => [missAttack];
  const missDamage = makeMessage({ id: "r5dmg", type: "damage" });
  missDamage.getOriginatingMessage = () => missOrigin;
  await game.settings.set("dnd5e", "attackRollVisibility", "none");
  check("a hidden miss doesn't hide damage buttons for a player", knownMiss(missDamage, player) === false);
  check("the GM still sees the miss", knownMiss(missDamage, gm) === true);
  game.user = player;
  let rolledDamage = 0;
  await rollFromCard({ id: "r5card", getAssociatedActivity: () => ({ type: "attack", rollAttack: async () => [missRoll], rollDamage: async () => { rolledDamage++; return [new DamageRoll("1d6")]; } }) });
  check("a card attack rolls its damage when the player can't see the miss", rolledDamage === 1);
  await game.settings.set("dnd5e", "attackRollVisibility", "all");
  game.user = savedUser;

  // R5: failure-only buttons on a save whose DC is hidden
  const passRoll = Object.assign(new D20Roll("1d20", {}, { target: 14, ability: "wis" }), { _total: 18 });
  const secret = makeMessage({ id: "r5save", type: "save", rolls: [passRoll], system: { ability: "wis" } });
  secret.shouldDisplayChallenge = false;
  game.user = player;
  check("a passed save with a hidden DC isn't visibly passed", visiblyPassed(secret, passRoll) === false && shownTarget(secret, passRoll) === null);
  secret.shouldDisplayChallenge = true;
  check("a passed save with a shown DC is visibly passed", visiblyPassed(secret, passRoll) === true && shownTarget(secret, passRoll) === 14);
  secret.shouldDisplayChallenge = false;

  const slayer = makeActor("r5ms", "Slayer");
  const feat = makeItem(slayer, "mage-slayer", { uses: { value: 1, max: 1, spent: 0 } });
  const spent = [];
  feat.update = async data => { spent.push(data); };
  const label = guardedMind.findSource(slayer, { message: secret, roll: passRoll })?.label ?? "";
  check("Guarded Mind shows on a hidden passed save without naming the DC", !!label && !label.includes("14"), label);
  await guardedMind.use({ message: secret, rollIndex: 0, actor: slayer, source: feat });
  const entry = secret.updates.at(-1)?.[`flags.${MODULE_ID}.used`]?.at(-1);
  check("Guarded Mind on a hidden save that had passed leaves the roll and spends the use",
    entry?.hidden === true && !("rolls" in (secret.updates.at(-1) ?? {})) && spent.length === 1 && !String(entry.text).includes("14"), JSON.stringify({ entry, spent }));
  game.user = savedUser;

  // Indomitable on a hidden save that had passed keeps the higher total
  const high = Object.assign(new D20Roll("1d20", {}, { target: 10 }), { _total: 19 });
  high.terms[0] = new Term({ faces: 20, total: 18, results: [{ result: 18, active: true }], modifiers: [] });
  const kept = makeMessage({ id: "r5indom", type: "save", rolls: [high] });
  const keptInfo = await rerollD20(kept, 0, info => ({ id: "test", ...info }), { keepHigher: true });
  check("a reroll that keeps the higher total leaves a better roll alone", keptInfo.kept === true && keptInfo.total === 19 && kept.updates.at(-1)?.rolls?.[0]?.total === 19, JSON.stringify(keptInfo));

  // R10: the Hunter's Prey option
  const ranger = makeActor("r10", "Ranger");
  const prey = makeItem(ranger, "hunters-prey");
  prey.identifier = "hunters-prey";
  const sword = { type: "weapon", name: "Longsword", system: { properties: new Set() } };
  const hit = makeMessage({ id: "r10dmg", type: "damage", rolls: [new DamageRoll("1d8")] });
  hit.getAssociatedItem = () => sword;
  game.user.targets = new Set();
  check("Colossus Slayer shows when no option was chosen", !!colossusSlayer.findSource(ranger, { message: hit }));
  await prey.setFlag(MODULE_ID, "huntersPrey", "horde");
  check("Colossus Slayer hides for a Horde Breaker hunter", colossusSlayer.findSource(ranger, { message: hit }) === null);
  await prey.setFlag(MODULE_ID, "huntersPrey", "colossus");
  check("Colossus Slayer shows for a Colossus Slayer hunter", !!colossusSlayer.findSource(ranger, { message: hit }));

  const asked = [];
  api.DialogV2.wait = async config => { asked.push(config.content); return answer("horde")(config); };
  ranger.isOwner = true;
  Hooks.callAll("dnd5e.restCompleted", ranger, {}, { type: "short" });
  await tick();
  check("a finished rest asks whether to change the option and saves the answer", asked.length === 1 && prey.getFlag(MODULE_ID, "huntersPrey") === "horde", JSON.stringify({ asked: asked.length, flag: prey.flags }));
  ranger.isOwner = false;
  Hooks.callAll("dnd5e.restCompleted", ranger, {}, { type: "long" });
  await tick();
  check("a browser that doesn't own the ranger isn't asked", asked.length === 1);
  const added = makeItem(makeActor("r10b", "Scout"), "hunters-prey");
  added.identifier = "hunters-prey";
  added.parent = { documentName: "Actor" };
  Hooks.callAll("createItem", added, {}, game.user.id);
  await tick();
  check("adding Hunter's Prey asks for the option", asked.length === 2 && added.getFlag(MODULE_ID, "huntersPrey") === "horde");
  api.DialogV2.wait = realWait;
}

/* ---------- 1.1.0 Foundry run: conditions linked to an effect compendium ---------- */
{
  const { appliesStatus } = await load("scripts/roll-mods/advantage.js");
  // A PHB class feature (Menacing Attack) links Frightened to dnd5e's compendium; the index entry has statuses as an array
  const linked = "Compendium.dnd5e.effects.ActiveEffect.frightened00000";
  docs.set(linked, { _id: "frightened00000", name: "Frightened", statuses: ["frightened"] });
  const menace = makeMessage({ id: "run-menace", type: "usage" });
  menace.getAssociatedActivity = () => ({ type: "save", effects: [{ _id: "inuLhvJdROREMOTE", uuid: linked }], item: { effects: new Map() } });
  const fearSave = makeMessage({ id: "run-fearsave", type: "save" });
  fearSave.getOriginatingMessage = () => menace;
  check("a condition linked to an effect compendium counts as applied (Countercharm, Aura of Courage)", appliesStatus(fearSave, ["frightened", "charmed"]) === true);
  check("a linked condition the save isn't about doesn't count", appliesStatus(fearSave, ["charmed"]) === false);
  docs.set(linked, { _id: "frightened00000", name: "Frightened" });
  check("an index entry without statuses still reads as none", appliesStatus(fearSave, ["frightened"]) === false);
  docs.delete(linked);
}

/* ---------- 1.1.0 nits: forced results, tags, engine refunds, settings menu and the smaller fixes ---------- */
{
  const { wrapForcedRolls, cardChips } = await load("scripts/roll-mods/advantage.js");
  const forced = (extra, total = 19) => {
    const roll = new D20Roll("1d20", {}, { target: 15, [MODULE_ID]: extra });
    roll._total = total;
    return roll;
  };

  // N2: Careful or Sculpt wins over an automatic failure, so the creature's own result stands
  const spared = forced({ autoFail: {}, reasons: [{ succeed: true, who: "metamagic", feature: "Careful Spell", mode: 0 }] });
  wrapForcedRolls([spared]);
  await spared.evaluate();
  check("a spared creature that is also auto-failed keeps its own total, with no failure tag (N2)",
    spared.total === 19 && !spared.options[MODULE_ID].autoFail.forced && !spared.options[MODULE_ID].reasons[0].forced, JSON.stringify(spared.options[MODULE_ID]));
  const lowSpared = forced({ autoFail: {}, reasons: [{ succeed: true, who: "metamagic", feature: "Careful Spell", mode: 0 }] }, 6);
  wrapForcedRolls([lowSpared]);
  await lowSpared.evaluate();
  check("a spared creature that rolled low is raised to the DC and records the real roll (N2)", lowSpared.total === 15 && lowSpared.options[MODULE_ID].reasons[0].rolled === 6, JSON.stringify(lowSpared.options[MODULE_ID]));
  const plainFail = forced({ autoFail: {} });
  wrapForcedRolls([plainFail]);
  await plainFail.evaluate();
  check("an auto-failed save with no Careful reason still drops to one below the DC", plainFail.total === 14 && plainFail.options[MODULE_ID].autoFail.forced === true);

  // N3: Distant Spell's tag names the feature, not "Out of range"
  const distantRoll = forced({ reasons: [{ who: "range", out: true, distant: true, feature: "Distant Spell", mode: 0 }] });
  const distantChip = cardChips(makeMessage({ id: "n3m", type: "attack" }), distantRoll, 0, "d20")[0]?.textContent ?? "";
  check("the card tag after Distant Spell reads the feature's name (N3)", distantChip.includes("Distant Spell") && !distantChip.includes(game.i18n.localize("CROWLEYS_QOL.Advantage.OutOfRange")), distantChip);
  const outRoll = forced({ reasons: [{ who: "range", out: true, mode: 0 }] });
  check("an out of range tag with no Distant Spell still says so", (cardChips(makeMessage({ id: "n3n", type: "attack" }), outRoll, 0, "d20")[0]?.textContent ?? "").includes(game.i18n.localize("CROWLEYS_QOL.Advantage.OutOfRange")));

  // N4: Faerie Fire's Invisible immunity follows its Condition Rules tick
  const fire = () => ({ flags: { [MODULE_ID]: { mark: "faerieFire" } }, system: { changes: [] }, updateSource(data) { this.updated = data; } });
  const ruleSet = await game.settings.get(MODULE_ID, "conditionRules");
  const withFire = fire();
  Hooks.call("preCreateActiveEffect", withFire);
  check("Faerie Fire's effect grants Invisible immunity while its rule is ticked", !!withFire.updated?.["system.changes"]?.some(change => change.value === "invisible"), JSON.stringify(withFire.updated));
  await game.settings.set(MODULE_ID, "conditionRules", [...ruleSet].filter(key => key !== "faerieFire"));
  const withoutFire = fire();
  Hooks.call("preCreateActiveEffect", withoutFire);
  check("unticking Faerie Fire leaves a new effect without the immunity (N4)", !withoutFire.updated);
  await game.settings.set(MODULE_ID, "conditionRules", [...ruleSet]);

  // N34: every mark row belongs to one batch list, so a new row can't land in an old batch
  const marksApi = await load("scripts/roll-mods/marks.js");
  const batches = ["MARK_RULES", "DECLARED_RULES", "AIMED_RULES", "BRUTAL_RULES", "STUNNING_RULES", "CRITICAL_RULES", "MANEUVER_RULES", "MOCKERY_RULES", "CHIP_MARK_RULES", "PULSE_RULES", "DUEL_RULES"].flatMap(name => marksApi[name]);
  const rowKeys = marksApi.MARKS.map(mark => mark.key);
  check("every mark row sits in exactly one migration batch (N34)", batches.length === rowKeys.length && rowKeys.every(key => batches.filter(each => each === key).length === 1),
    rowKeys.filter(key => batches.filter(each => each === key).length !== 1).join());

  // N6: a refund that restores the roll frees a button with againAfterRefund, and no other
  const { registerRollModifier } = await load("scripts/roll-mods/engine.js");
  const refundActor = makeActor("n6", "Refunder");
  const source = () => ({ uuid: refundActor.uuid, name: "X", img: "x.webp", label: "X" });
  registerRollModifier({ id: "nitAgain", oncePerRoll: true, againAfterRefund: true, findSource: source, async use() {} });
  registerRollModifier({ id: "nitOnce", oncePerRoll: true, findSource: source, async use() {} });
  const refundRoll = new D20Roll("1d20", {}, {});
  refundRoll._total = 9;
  const refunded = makeMessage({ id: "n6m", type: "check", rolls: [refundRoll], speaker: { actor: "n6" }, system: { type: "skill" },
    flags: { [MODULE_ID]: { used: [{ id: "nitAgain", name: "X", refundable: true, refunded: true }, { id: "nitOnce", name: "X", refundable: true, refunded: true }] } } });
  const refundedRow = card("n6m");
  Hooks.callAll("dnd5e.renderChatMessage", refunded, refundedRow);
  check("a refunded modifier with againAfterRefund shows its button again (N6)", !!refundedRow.querySelector('.crowleys-qol-mod-button[data-modifier="nitAgain"]'), refundedRow.innerHTML);
  check("one without it stays hidden after a refund", !refundedRow.querySelector('.crowleys-qol-mod-button[data-modifier="nitOnce"]'));
  const stillUsed = makeMessage({ id: "n6n", type: "check", rolls: [refundRoll], speaker: { actor: "n6" }, system: { type: "skill" },
    flags: { [MODULE_ID]: { used: [{ id: "nitAgain", name: "X", refundable: true, refunded: false }] } } });
  const usedRow = card("n6n");
  Hooks.callAll("dnd5e.renderChatMessage", stillUsed, usedRow);
  check("an entry that wasn't refunded still hides the button", !usedRow.querySelector('.crowleys-qol-mod-button[data-modifier="nitAgain"]'));
  const { strokeOfLuck } = await load("scripts/roll-mods/modifiers/stroke-of-luck.js");
  const { guardedMind } = await load("scripts/roll-mods/modifiers/mage-slayer.js");
  const { maneuver } = await load("scripts/roll-mods/modifiers/maneuvers.js");
  check("Stroke of Luck, Guarded Mind and a refused Sweeping Attack come back after a refund", strokeOfLuck.againAfterRefund && guardedMind.againAfterRefund && maneuver.againAfterRefund);

  // N8, N9: Heroic Inspiration warns once with no GM, and escapes the name in its hover
  const { heroicInspiration } = await load("scripts/roll-mods/modifiers/heroic-inspiration.js");
  const hero = makeActor("n8", "Hero");
  hero.system.attributes.inspiration = true;
  const heroMessage = makeMessage({ id: "n8m", type: "check", rolls: [forced({})], speaker: { actor: "n8" }, system: { type: "skill" } });
  heroMessage.canUserModify = () => false;
  const savedGM = game.users.activeGM;
  game.users.activeGM = null;
  const heroNotes = notes.length;
  await heroicInspiration.use({ message: heroMessage, rollIndex: 0, actor: hero });
  game.users.activeGM = savedGM;
  check("Heroic Inspiration with no GM online shows one warning, not two (N8)", notes.length === heroNotes + 1, JSON.stringify(notes.slice(heroNotes)));
  check("Heroic Inspiration's used hover escapes the name (N9)", heroicInspiration.usedTooltip({ name: "<img src=x>", previous: 3, result: 9 }).includes("&lt;img src=x&gt;"));

  // N18: Open Hand's undo obeys the setting
  const monk = makeActor("n18", "Monk");
  const openEntry = () => ({ id: "openHand", name: "Open Hand", refundable: true, refunded: false });
  const undoMsg = makeMessage({ id: "n18m", type: "damage", speaker: { actor: "n18" }, flags: { [MODULE_ID]: { used: [openEntry()] } } });
  await game.settings.set(MODULE_ID, "openHandEnabled", false);
  check("Open Hand's undo is refused with Open Hand off (N18)", (await ask("openHandUndo", { messageId: "n18m", index: 0 })) === false && undoMsg.flags[MODULE_ID].used[0].refunded === false);
  await game.settings.set(MODULE_ID, "openHandEnabled", true);
  check("with it on the owner's undo goes through", (await ask("openHandUndo", { messageId: "n18m", index: 0 })) === true && undoMsg.flags[MODULE_ID].used[0].refunded === true);

  // N24: an unlinked token with a twin in combat isn't in that combat itself
  const { currentTurnKey } = await load("scripts/roll-mods/damage-bonus.js");
  const twin = { actor: { uuid: "Scene.s.Token.t1.Actor.base" }, actorId: "base" };
  const fightWithTwin = { id: "n24", started: true, round: 1, turn: 0, combatant: { id: "k" }, combatants: [twin] };
  game.combats.push(fightWithTwin);
  const outsider = { id: "base", uuid: "Scene.s.Token.t2.Actor.base", isToken: true };
  const linked = { id: "base", uuid: "Actor.base", isToken: false };
  check("an unlinked token whose twin fights counts as out of combat (N24)", currentTurnKey(outsider) === null);
  check("a linked actor still matches its combatant by actor id", currentTurnKey(linked) === "n24.1.k");
  game.combats.pop();

  // N29: a player's browser reports a drop only when a feature could prompt
  const dropper = makeActor("n29", "Zombie");
  dropper.system.attributes.hp = { value: 0, max: 22 };
  const savedUser = game.user;
  game.user = player;
  game.users.activeGM = null;
  const before29 = notes.length;
  Hooks.callAll("dnd5e.applyDamage", dropper, 5, { "crowleys-qol": { drops: { [dropper.uuid]: { before: 5, temp: 0, types: [] } } } });
  await tick();
  check("a drop to 0 with no feature to prompt sends nothing and shows no 'no GM' warning (N29)", notes.length === before29, JSON.stringify(notes.slice(before29)));
  makeItem(dropper, "undead-fortitude");
  Hooks.callAll("dnd5e.applyDamage", dropper, 5, { "crowleys-qol": { drops: { [dropper.uuid]: { before: 5, temp: 0, types: [] } } } });
  await tick();
  check("with Undead Fortitude it tries to report (N29)", notes.length === before29 + 1, JSON.stringify(notes.slice(before29)));
  game.users.activeGM = savedGM;
  game.user = savedUser;

  // N28: an old prompt for a concentration spell ends with the concentration
  const druid = makeActor("n28", "Druid");
  druid.concentration = { items: new Set() };
  const moon = { type: "spell", uuid: "Actor.n28.Item.moon", name: "Moonbeam", system: { properties: new Set(["concentration"]) } };
  const rolled28 = [];
  const moonActivity = { uuid: `${moon.uuid}.Activity.dmg`, type: "damage", actor: druid, item: moon, async rollDamage() { rolled28.push(1); return [1]; } };
  docs.set(moonActivity.uuid, moonActivity);
  const prompt28 = id => makeMessage({ id, author: gm, whisper: ["gm"], flags: { [MODULE_ID]: { turnPrompt: { key: "moonbeam", use: "damage", activity: moonActivity.uuid, targets: [], text: "Moonbeam prompt", done: false } } } });
  const stale = prompt28("n28a");
  const staleResult = await ask("turnPrompt", { messageId: "n28a" }, gm);
  check("a prompt for a spell the caster no longer concentrates on does nothing and closes itself (N28)",
    staleResult === false && !rolled28.length && stale.flags[MODULE_ID].turnPrompt.done === true && String(stale.content).includes(game.i18n.localize("CROWLEYS_QOL.TurnPrompts.Ended")), JSON.stringify(stale.content));
  druid.concentration.items.add(moon);
  prompt28("n28b");
  const liveResult = await ask("turnPrompt", { messageId: "n28b" }, gm);
  check("the same prompt runs while the caster still concentrates", liveResult === true && rolled28.length === 1, String(liveResult));

  // N32: the menu has one id, and saving writes only what this window changed
  const menuMod = await load("scripts/settings-menu.js");
  check("the settings menu window has a fixed id (N32)", menus.get(`${MODULE_ID}.settingsMenu`).type.DEFAULT_OPTIONS.id === "crowleys-qol-settings");
  await game.settings.set(MODULE_ID, "sneakAttackEnabled", true);
  await game.settings.set(MODULE_ID, "bardicEnabled", true);
  const windowState = { loaded: { sneakAttackEnabled: true, bardicEnabled: true } };
  // Another window turned Sneak Attack off after this one opened
  await game.settings.set(MODULE_ID, "sneakAttackEnabled", false);
  await menuMod.saveForm.call(windowState, null, null, { object: { [`${MODULE_ID}.sneakAttackEnabled`]: true, [`${MODULE_ID}.bardicEnabled`]: false } });
  check("saving doesn't put back a setting this window left untouched (N32)", store.get(`${MODULE_ID}.sneakAttackEnabled`) === false);
  check("saving does write what this window changed", store.get(`${MODULE_ID}.bardicEnabled`) === false);
  await game.settings.set(MODULE_ID, "sneakAttackEnabled", true);
  await game.settings.set(MODULE_ID, "bardicEnabled", true);

  // N31, migration: a stored list holding a removed choice no longer stops the batch
  const migrate = await load("scripts/settings.js");
  await game.settings.set(MODULE_ID, "markRulesAdded", false);
  store.set(`${MODULE_ID}.conditionRules`, ["blinded", "removedLongAgo"]);
  await migrate.migrateSettings();
  const migrated = store.get(`${MODULE_ID}.conditionRules`);
  check("migration drops a choice this version doesn't know and still ticks the batch (N31)", migrated.includes("faerieFire") && !migrated.includes("removedLongAgo") && store.get(`${MODULE_ID}.markRulesAdded`) === true, JSON.stringify(migrated));
  store.set(`${MODULE_ID}.conditionRules`, [...ruleSet]);

  // Reaction labels: Shield and Defensive Duelist redraw the other attacks against that creature
  const target26 = makeActor("n26", "Wizard");
  const redrawn = [];
  ui.chat.updateMessage = message => redrawn.push(message.id);
  makeMessage({ id: "n26a", type: "attack", system: { targets: [{ actor: target26.uuid }] } });
  makeMessage({ id: "n26b", type: "attack", system: { targets: [{ actor: "Actor.someone-else" }] } });
  messages.contents = [...messages.values()];
  Hooks.callAll("createActiveEffect", flagged({ parent: target26, flags: { [MODULE_ID]: { defensiveDuelist: "x" } } }));
  check("a Defensive Duelist effect redraws the attacks aimed at its creature, no others", redrawn.join() === "n26a", redrawn.join());
  redrawn.length = 0;
  Hooks.callAll("createActiveEffect", flagged({ parent: target26, flags: {} }));
  check("an unrelated effect redraws nothing", !redrawn.length);
  delete ui.chat.updateMessage;

  // Topple's Prone is flagged to the attack, and Graze's hover hides a miss the player can't see
  const toppler = makeActor("n19t", "Toppler");
  toppler.system.abilities.str = { mod: 3 };
  toppler.system.attributes.prof = 2;
  const prey = makeActor("n19p", "Prey");
  const preyToken = flagged({ documentName: "Token", id: "n19p", uuid: "Scene.n19.Token.p", name: "Prey", actor: prey, flags: {} });
  docs.set(preyToken.uuid, preyToken);
  const proneEffect = flagged({ id: "n19prone", statuses: new Set(["prone"]), flags: {}, async update(data) { for (const [k, v] of Object.entries(data)) setProperty(this, k, v); } });
  prey.rollSavingThrow = async () => [{ total: 1 }];
  prey.toggleStatusEffect = async () => proneEffect;
  await game.settings.set(MODULE_ID, "masteryAutoSaves", true);
  makeMessage({ id: "n19atk", type: "attack", author: player, speaker: { actor: "n19t" }, system: { mastery: "topple", ability: "str" } });
  await ask("masteryTopple", { messageId: "n19atk", target: preyToken.uuid });
  check("an automatic Topple flags the Prone it placed with its attack (N19)", proneEffect.flags[MODULE_ID]?.toppleFrom === "n19atk", JSON.stringify(proneEffect.flags));

  const { graze } = await load("scripts/roll-mods/modifiers/weapon-masteries.js");
  const grazeRoll = new D20Roll("1d20", {}, { target: 12 });
  grazeRoll._total = 5;
  const grazeAttack = makeMessage({ id: "n19g", type: "attack", author: player, speaker: { actor: "n19t" }, rolls: [grazeRoll], system: { mastery: "graze", ability: "str" } });
  grazeAttack.getAssociatedItem = () => ({ type: "weapon", name: "Greatsword", uuid: "Item.gs", system: { type: { value: "martialM" }, properties: new Set() } });
  const seen = graze.findSource(toppler, { message: grazeAttack, roll: grazeRoll })?.label ?? "";
  check("Graze's hover says the attack missed when the user can see that", seen.includes("the attack missed") && !seen.includes("if the attack missed"), seen);
  store.set("dnd5e.attackRollVisibility", "none");
  Hooks.callAll("updateSetting", { key: "dnd5e.attackRollVisibility" });
  game.user = player;
  const hidden = graze.findSource(toppler, { message: grazeAttack, roll: grazeRoll })?.label ?? "";
  game.user = savedUser;
  store.delete("dnd5e.attackRollVisibility");
  Hooks.callAll("updateSetting", { key: "dnd5e.attackRollVisibility" });
  check("with the result hidden, the hover only says 'if the attack missed'", hidden.includes("if the attack missed") && !/: the attack missed/.test(hidden), hidden);
}

/* ---------- 25. Marks and tags (1.1.1) ---------- */
{
  const { addMarkReasons, markOf, CHIP_MARK_RULES } = await load("scripts/roll-mods/marks.js");
  const { CONDITION_RULES, FEATURE_RULES } = await load("scripts/roll-mods/advantage.js");
  const { ADDED_CHOICES } = await load("scripts/settings.js");
  const { eldritchStrike, onEldritchStrikeRoll, eldritchStrikeReasons, quietFeint } = await load("scripts/roll-mods/modifiers/feature-marks.js");
  const { maneuver } = await load("scripts/roll-mods/modifiers/maneuvers.js");
  const savedRules = [...await game.settings.get(MODULE_ID, "conditionRules")];
  await game.settings.set(MODULE_ID, "conditionRules", [...new Set([...savedRules, ...CHIP_MARK_RULES, ...FEATURE_RULES])]);

  const batch = ADDED_CHOICES.find(b => b.flag === "chipRulesAdded");
  check("older worlds get the eight 1.1.1 rules ticked once", batch?.setting === "conditionRules" && batch.keys.length === 8
    && [...CHIP_MARK_RULES, ...FEATURE_RULES].every(key => batch.keys.includes(key) && CONDITION_RULES.includes(key)));
  const unlabelled = CONDITION_RULES.filter(key => getProperty(lang, `CROWLEYS_QOL.Settings.ConditionRules.${key.capitalize()}`) === undefined);
  check("every Condition Rules tick has a label", !unlabelled.length, unlabelled.join());

  // An item a feature mark came from, and a token for an actor
  const feature = (actor, identifier) => {
    const item = makeItem(actor, identifier);
    Object.assign(item, { documentName: "Item", name: identifier, type: "feat" });
    docs.set(item.uuid, item);
    return item;
  };
  const tokenOf = actor => {
    const t = flagged({ documentName: "Token", id: actor.id, uuid: `Scene.mc.Token.${actor.id}`, name: actor.name, actor, flags: {} });
    docs.set(t.uuid, t);
    return t;
  };
  const markFrom = (holder, item, id, extra = {}) => flagged({
    uuid: `${holder.uuid}.ActiveEffect.${id}`, name: extra.name ?? item.name, disabled: false, active: true, isOwner: true, statuses: new Set(extra.statuses ?? []), flags: extra.flags ?? {},
    system: { origin: { item: item.uuid } }, async delete() {}
  });

  const paladin = makeActor("mc-pal", "Paladin");
  const fighter = makeActor("mc-ftr", "Fighter");
  const ogre = makeActor("mc-ogre", "Ogre");
  const ogreToken = tokenOf(ogre);
  const palToken = tokenOf(paladin);
  const ftrToken = tokenOf(fighter);

  // Vow of Enmity: only the paladin's attacks
  const vow = feature(paladin, "vow-of-enmity");
  ogre.effects = [markFrom(ogre, vow, "vow")];
  check("the Vow of Enmity effect is read as its mark", markOf(ogre.effects[0])?.key === "vowOfEnmity");
  check("Vow of Enmity gives the paladin Advantage against the vowed creature",
    addMarkReasons([], paladin, ogreToken, "attack").some(r => r.key === "vowOfEnmity" && r.mode === 1 && !r.effect));
  check("Vow of Enmity gives nobody else Advantage", !addMarkReasons([], fighter, ogreToken, "attack").some(r => r.key === "vowOfEnmity"));

  // Feinting Attack: the fighter's next attack, used up by it
  const feint = feature(fighter, "feinting-attack");
  ogre.effects = [markFrom(ogre, feint, "feint")];
  const feintReason = addMarkReasons([], fighter, ogreToken, "attack").find(r => r.key === "feintingAttack");
  check("Feinting Attack gives the fighter's next attack Advantage, used up by it", feintReason?.mode === 1 && feintReason.effect === ogre.effects[0].uuid, JSON.stringify(feintReason));
  check("Feinting Attack gives the paladin nothing", !addMarkReasons([], paladin, ogreToken, "attack").some(r => r.key === "feintingAttack"));
  // The feint rolls nothing of its own; the Maneuver button adds the die to the hit (test pass 1.2.0, B4)
  const rsrUse = () => ({ usage: { subsequentActions: true }, message: { data: { flags: { rsreforged: { quickRoll: true } } } } });
  const feintSetup = rsrUse();
  quietFeint({ item: feint }, feintSetup.usage, {}, feintSetup.message);
  check("using Feinting Attack rolls no die, on plain dnd5e or with RSR's quick roll",
    feintSetup.usage.subsequentActions === false && feintSetup.message.data.flags.rsreforged.quickRoll === false);
  const vowUse = rsrUse();
  quietFeint({ item: vow }, vowUse.usage, {}, vowUse.message);
  check("other features keep their own rolls", vowUse.usage.subsequentActions === true && vowUse.message.data.flags.rsreforged.quickRoll === true);
  await game.settings.set(MODULE_ID, "conditionRules", savedRules.filter(key => key !== "feintingAttack"));
  const offUse = rsrUse();
  quietFeint({ item: feint }, offUse.usage, {}, offUse.message);
  await game.settings.set(MODULE_ID, "conditionRules", [...new Set([...savedRules, ...CHIP_MARK_RULES, ...FEATURE_RULES])]);
  check("with the Feinting Attack rule off, the PHB activity rolls its die as before", offUse.usage.subsequentActions === true);

  // Clairvoyant Combatant: both ways from one effect on the bonded creature
  const warlock = makeActor("mc-wlk", "Warlock");
  const wlkToken = tokenOf(warlock);
  const bond = feature(warlock, "clairvoyant-combatant");
  ogre.effects = [markFrom(ogre, bond, "bond")];
  check("Clairvoyant Combatant gives the warlock Advantage against the bonded creature",
    addMarkReasons([], warlock, ogreToken, "attack").some(r => r.key === "clairvoyantCombatant" && r.mode === 1));
  const bonded = addMarkReasons([], ogre, wlkToken, "attack").find(r => r.key === "clairvoyantCombatant");
  check("Clairvoyant Combatant gives the bonded creature Disadvantage against the warlock", bonded?.mode === -1 && bonded.selfSide && bonded.by === "Warlock", JSON.stringify(bonded));
  check("the bonded creature's attacks on anyone else are untouched", !addMarkReasons([], ogre, palToken, "attack").some(r => r.key === "clairvoyantCombatant"));

  // Multiattack Defense: Disadvantage only against the ranger
  const ranger = makeActor("mc-rgr", "Ranger");
  const rgrToken = tokenOf(ranger);
  const tactics = feature(ranger, "defensive-tactics");
  tactics.system.activities = [{ id: "mad", effects: [] }];
  ogre.effects = [markFrom(ogre, tactics, "mad", { name: "Multiattack Defense" })];
  const vsRanger = addMarkReasons([], ogre, rgrToken, "attack").find(r => r.key === "multiattackDefense");
  check("Multiattack Defense gives the attacker Disadvantage against the ranger, named after the effect", vsRanger?.mode === -1 && vsRanger.spell === "Multiattack Defense", JSON.stringify(vsRanger));
  check("Multiattack Defense leaves attacks on others alone", !addMarkReasons([], ogre, palToken, "attack").some(r => r.key === "multiattackDefense"));
  ogre.effects = [];

  // Multiattack Defense placed on every hit, on the active GM's browser
  const hitRoll = new D20Roll("1d20", {}, {});
  hitRoll._total = 15;
  const attackOn = (id, ac) => makeMessage({ id, type: "attack", rolls: [hitRoll], speaker: { actor: "mc-ogre" }, system: { targets: [{ token: rgrToken.uuid, actor: ranger.uuid, ac }] } });
  let before = created.length;
  Hooks.callAll("createChatMessage", attackOn("mc-hit", 12));
  await tick();
  const placedMad = created.slice(before).map(c => c.effect).find(Boolean);
  check("a hit on a Hunter with Multiattack Defense marks the attacker", placedMad?.flags?.[MODULE_ID]?.mark === "multiattackDefense" && placedMad.flags[MODULE_ID].by === ranger.uuid, JSON.stringify(placedMad));
  before = created.length;
  Hooks.callAll("createChatMessage", attackOn("mc-miss", 18));
  await tick();
  check("a miss marks nobody", created.length === before);
  await tactics.setFlag(MODULE_ID, "defensiveTactics", "escape");
  Hooks.callAll("createChatMessage", attackOn("mc-escape", 12));
  await tick();
  check("a Hunter who chose Escape the Horde marks nobody", created.length === before);
  await tactics.setFlag(MODULE_ID, "defensiveTactics", "multiattack");
  game.users.activeGM = { ...gm, isSelf: false };
  Hooks.callAll("createChatMessage", attackOn("mc-notgm", 12));
  await tick();
  game.users.activeGM = gm;
  check("only the active GM's browser places it", created.length === before);
  // A mark from an earlier turn stays in combat with duration.expired set (test pass 1.2.0, B2)
  const madFlags = { [MODULE_ID]: { mark: "multiattackDefense", by: ranger.uuid } };
  ogre.effects = [markFrom(ogre, tactics, "mad-old", { flags: madFlags })];
  ogre.effects[0].duration = { expired: true };
  ogre.deleteEmbeddedDocuments = async (type, ids) => { ogre.effects = ogre.effects.filter(effect => !ids.includes(effect.id)); };
  Hooks.callAll("createChatMessage", attackOn("mc-next-turn", 12));
  await tick();
  check("an expired Multiattack Defense mark doesn't stop a new one", created.slice(before).some(c => c.effect?.flags?.[MODULE_ID]?.mark === "multiattackDefense"));
  before = created.length;
  ogre.effects = [markFrom(ogre, tactics, "mad-live", { flags: madFlags })];
  Hooks.callAll("createChatMessage", attackOn("mc-same-turn", 12));
  await tick();
  check("a live Multiattack Defense mark isn't placed twice", created.length === before);
  ogre.effects = [];

  // Grappler: Advantage against a creature the attacker grapples
  const grappler = makeActor("mc-grp", "Wrestler");
  feature(grappler, "grappler");
  ogre.statuses = new Set(["grappled"]);
  ogre.effects = [flagged({ uuid: "Actor.mc-ogre.ActiveEffect.grab", disabled: false, active: true, statuses: new Set(["grappled"]), origin: grappler.uuid, flags: {} })];
  const club = actor => ({ actor, item: { name: "Club", type: "weapon", system: { properties: new Set(), range: {} } }, ability: "str", range: {}, getActionType: () => "mwak" });
  const attack = actor => {
    const pre = { hookNames: ["attack", "d20Test"], subject: club(actor), ability: "str", rolls: [{ options: {} }] };
    Hooks.call("dnd5e.preRollD20TestV2", pre, {}, {});
    return pre.rolls[0].options[MODULE_ID]?.reasons ?? [];
  };
  game.user.targets = new Set([{ document: ogreToken }]);
  check("Grappler gives Advantage against a creature it grapples", attack(grappler).some(r => r.key === "grappler" && r.mode === 1 && r.who === "feature"));
  ogre.effects[0].origin = fighter.uuid;
  check("Grappler gives nothing against a creature someone else grapples", !attack(grappler).some(r => r.key === "grappler"));
  ogre.statuses = new Set();
  ogre.effects = [];

  // Assassinate: round one, a creature that hasn't taken its turn
  const rogue = makeActor("mc-rog", "Rogue");
  feature(rogue, "assassinate");
  const rogueCombatant = { tokenId: "mc-rog", actor: rogue };
  const ogreCombatant = { tokenId: "mc-ogre", actor: ogre };
  const fight = { started: true, round: 1, turn: 0, turns: [rogueCombatant, ogreCombatant], combatants: [rogueCombatant, ogreCombatant], combatant: rogueCombatant };
  game.combats.push(fight);
  check("Assassinate gives Advantage in round one against a creature yet to act", attack(rogue).some(r => r.key === "assassinate" && r.mode === 1));
  fight.turns = [ogreCombatant, rogueCombatant];
  fight.turn = 1;
  fight.combatant = rogueCombatant;
  check("Assassinate gives nothing against a creature that already acted", !attack(rogue).some(r => r.key === "assassinate"));
  fight.round = 2;
  fight.turns = [rogueCombatant, ogreCombatant];
  fight.turn = 0;
  check("Assassinate gives nothing in round two", !attack(rogue).some(r => r.key === "assassinate"));
  // A creature that joined in round 2 hasn't taken a turn until its slot comes (test pass 1.2.0, N4)
  ogreCombatant.roundJoined = 2;
  check("Assassinate counts a creature that joined this round and hasn't acted", attack(rogue).some(r => r.key === "assassinate"));
  fight.round = 3;
  check("the round after it joined, Assassinate stops", !attack(rogue).some(r => r.key === "assassinate"));
  game.combats.pop();

  // Psychic Defenses: saves to avoid or end Charmed or Frightened
  const sorcerer = makeActor("mc-sor", "Sorcerer");
  feature(sorcerer, "psychic-defenses");
  const charm = feature(warlock, "charm-person");
  charm.type = "spell";
  const charmEffect = "Compendium.test.effects.ActiveEffect.charmed0000000";
  docs.set(charmEffect, { statuses: new Set(["charmed"]) });
  const charmCard = makeMessage({ id: "mc-charm", type: "usage", speaker: { actor: "mc-wlk" } });
  charmCard.getAssociatedItem = () => charm;
  charmCard.getAssociatedActivity = () => ({ type: "save", effects: [{ uuid: charmEffect }], item: charm });
  const save = (actor, origin) => {
    const pre = { hookNames: ["savingThrow", "d20Test"], subject: actor, ability: "wis", rolls: [{ options: {} }] };
    Hooks.call("dnd5e.preRollD20TestV2", pre, {}, { data: { system: { origin } } });
    return pre.rolls[0].options[MODULE_ID]?.reasons ?? [];
  };
  check("Psychic Defenses gives Advantage on a save against being Charmed", save(sorcerer, "mc-charm").some(r => r.key === "psychicDefenses" && r.mode === 1 && r.why === "PsychicAvoid"));
  const plainCard = makeMessage({ id: "mc-plain", type: "usage", speaker: { actor: "mc-wlk" } });
  plainCard.getAssociatedItem = () => charm;
  check("Psychic Defenses stays off a save that has nothing to do with it", !save(sorcerer, "mc-plain").some(r => r.key === "psychicDefenses"));
  sorcerer.effects = [markFrom(sorcerer, charm, "charmed", { statuses: ["charmed"] })];
  check("Psychic Defenses gives Advantage on a save that can end the spell's Charmed", save(sorcerer, "mc-plain").some(r => r.key === "psychicDefenses" && r.why === "PsychicEnd"));
  sorcerer.effects = [];

  // Eldritch Strike: automatic on a visible weapon hit, a button when hidden
  const strike = feature(fighter, "eldritch-strike");
  const sword = { actor: fighter, item: { type: "weapon", name: "Longsword" } };
  const struck = new D20Roll("1d20", {}, { target: 12 });
  struck._total = 16;
  before = created.length;
  await onEldritchStrikeRoll([struck], sword);
  const placedStrike = created.slice(before).map(c => c.effect).find(Boolean);
  check("a weapon hit the player can see marks the creature for Eldritch Strike",
    placedStrike?.flags?.[MODULE_ID]?.mark === "eldritchStrike" && placedStrike.flags[MODULE_ID].targetActor === ogre.uuid, JSON.stringify(placedStrike));
  const missRoll = new D20Roll("1d20", {}, { target: 18 });
  missRoll._total = 9;
  before = created.length;
  await onEldritchStrikeRoll([missRoll], sword);
  await onEldritchStrikeRoll([struck], { actor: fighter, item: { type: "spell" } });
  check("a miss or a spell attack places nothing", created.length === before);

  const strikeAttack = makeMessage({ id: "mc-strike", type: "attack", rolls: [struck], speaker: { actor: "mc-ftr" }, system: { targets: [{ token: ogreToken.uuid, actor: ogre.uuid, name: "Ogre" }] } });
  strikeAttack.getAssociatedItem = () => sword.item;
  check("with the result shown there is no Eldritch Strike button", eldritchStrike.findSource(fighter, { message: strikeAttack }) === null);
  store.set("dnd5e.attackRollVisibility", "none");
  Hooks.callAll("updateSetting", { key: "dnd5e.attackRollVisibility" });
  game.user = player;
  before = created.length;
  await onEldritchStrikeRoll([struck], sword);
  check("with the result hidden nothing is placed on its own", created.length === before);
  const button = eldritchStrike.findSource(fighter, { message: strikeAttack });
  check("with the result hidden the Eldritch Strike button shows", !!button?.label?.includes("Ogre"), JSON.stringify(button));
  await eldritchStrike.use({ message: strikeAttack, actor: fighter, source: button });
  check("the button places the mark and records it", created.at(-1)?.effect?.flags?.[MODULE_ID]?.mark === "eldritchStrike"
    && strikeAttack.updates.some(u => u[`flags.${MODULE_ID}.used`]?.some?.(e => e.id === "eldritchStrike")), JSON.stringify(strikeAttack.updates));
  game.user = gm;
  store.delete("dnd5e.attackRollVisibility");
  Hooks.callAll("updateSetting", { key: "dnd5e.attackRollVisibility" });

  // The save against the fighter's spell
  const fireBolt = feature(fighter, "fire-bolt");
  fireBolt.type = "spell";
  const boltCard = makeMessage({ id: "mc-bolt", type: "usage", speaker: { actor: "mc-ftr" } });
  boltCard.getAssociatedItem = () => fireBolt;
  const strikeMark = flagged({ uuid: "Actor.mc-ftr.ActiveEffect.es", disabled: false, active: true, statuses: new Set(), system: { origin: { item: strike.uuid } },
    flags: { [MODULE_ID]: { mark: "eldritchStrike", target: ogreToken.uuid, targetActor: ogre.uuid } } });
  fighter.effects = [strikeMark];
  const fromCard = { data: { system: { origin: "mc-bolt" } } };
  const esReason = eldritchStrikeReasons(ogre, fromCard)[0];
  check("the struck creature's save against the fighter's spell has Disadvantage, used up by it", esReason?.mode === -1 && esReason.effect === strikeMark.uuid && esReason.by === "Fighter", JSON.stringify(esReason));
  check("the Eldritch Strike tag reaches the save through the advantage engine", save(ogre, "mc-bolt").some(r => r.key === "eldritchStrike"));
  check("another creature's save is untouched", !eldritchStrikeReasons(paladin, fromCard).length);
  const sneakCard = makeMessage({ id: "mc-feat", type: "usage", speaker: { actor: "mc-ftr" } });
  sneakCard.getAssociatedItem = () => strike;
  check("a save against something that isn't a spell is untouched", !eldritchStrikeReasons(ogre, { data: { system: { origin: "mc-feat" } } }).length);
  fighter.effects = [];
  ogre.effects = [markFrom(ogre, strike, "phbstruck")];
  check("the PHB Struck effect on the creature counts too", eldritchStrikeReasons(ogre, fromCard)[0]?.effect === ogre.effects[0].uuid);
  ogre.effects = [];

  // Feinting: on a feinted hit the picker adds the paid die and spends nothing
  fighter.system.scale = { "battle-master": { superiority: { die: "d8", formula: "4d8" } } };
  const dice = makeItem(fighter, "combat-superiority", { uses: { value: 0, spent: 4, max: 4 } });
  const spent = [];
  dice.update = async data => { spent.push(data); };
  const feintRoll = new D20Roll("1d20", {}, { [MODULE_ID]: { reasons: [{ key: "feintingAttack", mode: 1, who: "mark" }] } });
  feintRoll._total = 17;
  const feintAttack = makeMessage({ id: "mc-fatk", type: "attack", rolls: [feintRoll], speaker: { actor: "mc-ftr" } });
  const feintUse = makeMessage({ id: "mc-fuse", type: "usage", speaker: { actor: "mc-ftr" } });
  feintUse.getAssociatedRolls = kind => (kind === "attack" ? [feintAttack] : []);
  const feintHit = makeMessage({ id: "mc-fdmg", type: "damage", rolls: [new DamageRoll("1d8", {}, { type: "slashing" })], speaker: { actor: "mc-ftr" },
    system: { targets: [{ token: ogreToken.uuid, actor: ogre.uuid }] } });
  feintHit.getAssociatedItem = () => ({ type: "weapon", name: "Longsword", system: { type: { value: "martialM" }, properties: new Set() } });
  feintHit.getOriginatingMessage = () => feintUse;
  const feintSource = maneuver.findSource(fighter, { message: feintHit });
  check("a feinted hit shows the Feinting die with no dice left", !!feintSource && feintSource.uuid === feint.uuid, JSON.stringify(feintSource));
  await maneuver.use({ message: feintHit, rollIndex: 0, actor: fighter, event: {} });
  const feintEntry = getProperty(feintHit.flags, `${MODULE_ID}.used`)?.at(-1);
  check("the Feinting die goes into the hit and spends nothing more", feintEntry?.maneuver === "feinting" && feintEntry.paid === true && !spent.length, JSON.stringify({ feintEntry, spent }));
  feintRoll.options[MODULE_ID].reasons[0].off = true;
  check("an attack whose Feinting tag was clicked off isn't feinted", maneuver.findSource(fighter, { message: feintHit }) === null);

  // featureMark: what the GM places for a player, and the forged requests it refuses (test pass 1.2.0, N11)
  const fmGrid = { isGridless: false, size: 100, distance: 5, units: "ft", getCenterPoint: p => p, measurePath: ([a, b]) => ({ distance: Math.abs(a.i - b.i) * 5 }) };
  const fmScene = { id: "fm", grid: fmGrid, tokens: [] };
  const fmPlace = (actor, pos) => {
    const t = flagged({ documentName: "Token", id: `fm-${actor.id}`, uuid: `Scene.fm.Token.fm-${actor.id}`, name: actor.name, actor, parent: fmScene, _source: {}, pos, flags: {} });
    t.getOccupiedGridSpaceOffsets = () => [{ i: t.pos, j: 0 }];
    fmScene.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };
  const fmPaladin = fmPlace(paladin, 0);
  const fmNear = fmPlace(ogre, 4);
  const fmFar = fmPlace(makeActor("mc-far", "Far Ogre"), 10);
  ogre.effects = [];
  let fmCount = 0;
  const vowCard = (extra = {}) => {
    const m = makeMessage({ id: `mc-vow${++fmCount}`, type: "usage", speaker: { actor: paladin.id } });
    Object.assign(m, { getAssociatedActor: () => paladin, getAssociatedItem: () => vow, getAssociatedActivity: () => null }, extra);
    return m;
  };
  const vowed = () => created.slice(fmBefore).some(c => c.effect?.flags?.[MODULE_ID]?.mark === "vowOfEnmity" && c.effect.flags[MODULE_ID].by === paladin.uuid);
  let fmBefore = created.length;
  const goodCard = vowCard();
  check("featureMark places the vow on a creature within 30 ft", (await ask("featureMark", { key: "vowOfEnmity", messageId: goodCard.id, holder: fmNear.uuid })) === true && vowed());
  check("featureMark claims the card, so a second request is refused",
    (await ask("featureMark", { key: "vowOfEnmity", messageId: goodCard.id, holder: fmNear.uuid })) === false && goodCard.getFlag(MODULE_ID, "featureMark") === fmNear.uuid);
  delete goodCard.flags[MODULE_ID].featureMark;
  check("clearing the card's flag doesn't buy a second mark (R6)", (await ask("featureMark", { key: "vowOfEnmity", messageId: goodCard.id, holder: fmNear.uuid })) === false);
  fmBefore = created.length;
  check("featureMark refuses a key that isn't a placed mark", (await ask("featureMark", { key: "bogus", messageId: vowCard().id, holder: fmNear.uuid })) === false);
  check("featureMark refuses a key that doesn't match the card's feature", (await ask("featureMark", { key: "feintingAttack", messageId: vowCard().id, holder: fmNear.uuid })) === false);
  check("featureMark refuses a card that isn't a usage card", (await ask("featureMark", { key: "vowOfEnmity", messageId: vowCard({ type: "attack" }).id, holder: fmNear.uuid })) === false);
  check("featureMark refuses a card older than 10 minutes",
    (await ask("featureMark", { key: "vowOfEnmity", messageId: vowCard({ timestamp: Date.now() - 11 * 60 * 1000 }).id, holder: fmNear.uuid })) === false);
  check("featureMark refuses a creature out of reach", (await ask("featureMark", { key: "vowOfEnmity", messageId: vowCard().id, holder: fmFar.uuid })) === false);
  check("featureMark refuses the paladin's own token", (await ask("featureMark", { key: "vowOfEnmity", messageId: vowCard().id, holder: fmPaladin.uuid })) === false);
  check("featureMark refuses a holder that isn't a token uuid", (await ask("featureMark", { key: "vowOfEnmity", messageId: vowCard().id, holder: ogre.uuid })) === false);
  paladin.testUserPermission = () => false;
  check("featureMark refuses a sender who doesn't own the paladin", (await ask("featureMark", { key: "vowOfEnmity", messageId: vowCard().id, holder: fmNear.uuid })) === false);
  paladin.testUserPermission = () => true;
  check("none of the refused requests placed a mark", !vowed());
  // A player's vow goes through the GM even on a creature they own, so older vows anywhere end (test pass 1.2.0, N6)
  game.user = player;
  player.targets = new Set([{ document: fmNear }]);
  const ownedVowCard = vowCard();
  fmBefore = created.length;
  Hooks.callAll("dnd5e.postUseActivity", { item: vow }, {}, { message: ownedVowCard });
  await tick();
  game.user = gm;
  delete player.targets;
  check("a player's vow on a creature they own is placed by the GM", ownedVowCard.getFlag(MODULE_ID, "featureMark") === fmNear.uuid && vowed());
  ogre.effects = [];

  game.user.targets = new Set();
  await game.settings.set(MODULE_ID, "conditionRules", savedRules);
}

/* ---------- 26. Damage parts (1.1.2) ---------- */
{
  const { damageDiceReasons } = await load("scripts/roll-mods/damage-dice.js");
  const { surprisingStrikes, withSurprising, sneakAttack } = await load("scripts/roll-mods/modifiers/sneak-attack.js");
  const { GROUPS } = await load("scripts/settings.js");
  const keys = ["twoWeaponFightingEnabled", "crossbowExpertEnabled", "surprisingStrikesEnabled", "empoweredEvocationEnabled"];
  check("the four 1.1.2 settings are registered and each sits in one settings tab",
    keys.every(key => registry.has(`${MODULE_ID}.${key}`) && GROUPS.filter(group => group.keys.includes(key)).length === 1));
  const tab = key => GROUPS.find(group => group.keys.includes(key))?.id;
  check("they sit in the Feats, Rogue and Wizard tabs", tab(keys[0]) === "feats" && tab(keys[1]) === "feats" && tab(keys[2]) === "rogue" && tab(keys[3]) === "wizard");
  const missing = ["TwoWeaponFighting", "CrossbowExpert", "EmpoweredEvocation"].flatMap(name => ["Chip", "Why"].map(kind => `DamageDice.${name}.${kind}`))
    .filter(key => getProperty(lang, `CROWLEYS_QOL.${key}`) === undefined);
  check("every new tag has its text", !missing.length, missing.join());

  const feat = (actor, identifier) => {
    const item = makeItem(actor, identifier);
    Object.assign(item, { documentName: "Item", name: identifier, type: "feat" });
    return item;
  };
  const weapon = (props, baseItem = "", ammunition = "") => ({ type: "weapon", name: "Weapon", system: { properties: new Set(props), type: { baseItem }, ammunition: { type: ammunition } } });
  const offhand = (actor, item, { mode = "offhand", parts = ["1d6"], mod = 3 } = {}) => damageDiceReasons({
    subject: { actor, item, ability: "dex", getActionType: () => "mwak" }, attackMode: mode, rolls: [{ parts, data: { mod }, options: { type: "piercing" } }]
  }, { data: { system: {} } });
  const legacy = async on => {
    if (on) store.set("dnd5e.rulesVersion", "legacy"); else store.delete("dnd5e.rulesVersion");
    Hooks.callAll("updateSetting", { key: "dnd5e.rulesVersion" });
  };

  // Two-Weapon Fighting
  const duelist = makeActor("p1", "Two Blades");
  duelist.system.abilities = { dex: { mod: 3 } };
  feat(duelist, "two-weapon-fighting");
  const twf = offhand(duelist, weapon(["lgt"]))[0];
  check("Two-Weapon Fighting adds the modifier to an off-hand attack", twf?.key === "twoWeaponFighting" && twf.part === "@mod" && twf.bonus === 3 && twf.who === "dice", JSON.stringify(twf));
  check("a thrown off-hand attack counts too", offhand(duelist, weapon(["lgt", "thr"]), { mode: "thrown-offhand" })[0]?.key === "twoWeaponFighting");
  check("a main-hand attack gets nothing", !offhand(duelist, weapon(["lgt"]), { mode: "oneHanded" }).length);
  check("a roll that already has the modifier (a negative one) gets nothing", !offhand(duelist, weapon(["lgt"]), { parts: ["1d6", "@mod"], mod: -1 }).length);
  check("a modifier of 0 gets nothing", !offhand(duelist, weapon(["lgt"]), { mod: 0 }).length);
  await game.settings.set(MODULE_ID, "twoWeaponFightingEnabled", false);
  check("Two-Weapon Fighting's setting turns it off", !offhand(duelist, weapon(["lgt"])).length);
  await game.settings.set(MODULE_ID, "twoWeaponFightingEnabled", true);
  const plain = makeActor("p2", "No Style");
  check("without the feat there is nothing", !offhand(plain, weapon(["lgt"])).length);

  // Crossbow Expert
  const shooter = makeActor("p3", "Crossbow Expert");
  shooter.system.abilities = { dex: { mod: 4 } };
  feat(shooter, "crossbow-expert");
  const handCrossbow = weapon(["lgt", "amm"], "handcrossbow", "crossbowBolt");
  const ce = offhand(shooter, handCrossbow, { mod: 4 })[0];
  check("Crossbow Expert adds the modifier to an off-hand Light crossbow", ce?.key === "crossbowExpert" && ce.part === "@mod" && ce.bonus === 4, JSON.stringify(ce));
  check("a crossbow found only by its ammunition counts", offhand(shooter, weapon(["lgt"], "", "crossbowBolt"))[0]?.key === "crossbowExpert");
  check("a heavy crossbow has no Light property, so nothing", !offhand(shooter, weapon(["amm", "hvy"], "heavycrossbow", "crossbowBolt")).length);
  check("a Light weapon that is not a crossbow gets nothing from it", !offhand(shooter, weapon(["lgt"], "dagger")).length);
  check("the main-hand shot gets nothing", !offhand(shooter, handCrossbow, { mode: "ranged" }).length);
  feat(shooter, "two-weapon-fighting");
  const both = offhand(shooter, handCrossbow);
  check("with both feats the modifier is added once", both.length === 1 && both[0].key === "twoWeaponFighting", JSON.stringify(both));
  shooter.identifiedItems.delete("two-weapon-fighting");
  await legacy(true);
  check("Crossbow Expert is 2024 only", !offhand(shooter, handCrossbow).length);
  await legacy(false);
  await game.settings.set(MODULE_ID, "crossbowExpertEnabled", false);
  check("Crossbow Expert's setting turns it off", !offhand(shooter, handCrossbow).length);
  await game.settings.set(MODULE_ID, "crossbowExpertEnabled", true);

  // Empowered Evocation
  const evoker = makeActor("p4", "Evoker");
  evoker.system.abilities = { int: { mod: 5 } };
  feat(evoker, "empowered-evocation");
  const bolt = (extra = {}) => ({ type: "spell", name: "Fire Bolt", system: { level: 0, school: "evo", classIdentifier: "wizard", ...extra } });
  const cast = (item, { type = "fire", origin = "ee-cast" } = {}) => damageDiceReasons({
    subject: { actor: evoker, item, getActionType: () => "rsak" }, rolls: [{ parts: ["1d10"], data: {}, options: { type } }]
  }, { data: { system: { origin } } });
  const first = cast(bolt())[0];
  check("Empowered Evocation adds the Intelligence modifier to a Wizard Evocation spell", first?.key === "empoweredEvocation" && first.part === "@abilities.int.mod" && first.bonus === 5, JSON.stringify(first));
  check("a spell of another school gets nothing", !cast(bolt({ school: "enc" })).length);
  check("a spell from another class gets nothing", !cast(bolt({ classIdentifier: "sorcerer" })).length);
  check("a spell that only heals gets nothing", !cast(bolt(), { type: "healing" }).length);
  const ray = makeMessage({ id: "ee-cast", type: "usage", speaker: { actor: "p4" } });
  const earlier = off => new DamageRoll("1d10", {}, { type: "fire", [MODULE_ID]: { reasons: [{ key: "empoweredEvocation", off }] } });
  // dnd5e returns the cast's damage messages, not their rolls (Foundry run F2)
  const damageOf = (id, ...rolls) => makeMessage({ id, type: "damage", rolls, speaker: { actor: "p4" } });
  ray.getAssociatedRolls = () => [damageOf("ee-dmg-a", earlier(false))];
  check("a later roll of the same cast doesn't get it again", !cast(bolt({ level: 2 })).length);
  ray.getAssociatedRolls = () => [damageOf("ee-dmg-b", new DamageRoll("1d10", {}, { type: "fire" })), damageOf("ee-dmg-c", earlier(false))];
  check("an earlier damage message further back still counts", !cast(bolt({ level: 2 })).length);
  ray.getAssociatedRolls = () => [damageOf("ee-dmg-d", earlier(true))];
  check("the next roll offers it when the tag was clicked off", cast(bolt({ level: 2 }))[0]?.key === "empoweredEvocation");
  // dnd5e's own Damage button: no origin yet, the card is where the click landed (1.2.4 test pass F5)
  ray.getAssociatedRolls = () => [damageOf("ee-dmg-e", earlier(false))];
  const clicked = { subject: { actor: evoker, item: bolt({ level: 2 }), getActionType: () => "rsak" }, rolls: [{ parts: ["1d10"], data: {}, options: { type: "fire" } }],
    event: { target: { closest: () => ({ dataset: { messageId: "ee-cast" } }) } } };
  check("a roll from the card's own Damage button doesn't carry it again", !damageDiceReasons(clicked, { data: { system: {} } }).length);
  check("with no card known the first roll still gets it", damageDiceReasons({ ...clicked, event: undefined }, { data: { system: {} } })[0]?.key === "empoweredEvocation");
  ray.getAssociatedRolls = () => [];
  await legacy(true);
  check("Empowered Evocation is 2024 only", !cast(bolt()).length);
  await legacy(false);
  await game.settings.set(MODULE_ID, "empoweredEvocationEnabled", false);
  check("Empowered Evocation's setting turns it off", !cast(bolt()).length);
  await game.settings.set(MODULE_ID, "empoweredEvocationEnabled", true);

  // Surprising Strikes
  const assassin = makeActor("p5", "Assassin");
  assassin.classes = { rogue: { system: { levels: 5 } } };
  feat(assassin, "assassinate");
  const roundOne = { id: "ss-cb", round: 1, turn: 0, started: true, combatants: [{ actor: assassin }] };
  check("outside combat Surprising Strikes adds nothing", surprisingStrikes(assassin) === 0 && withSurprising(assassin, "3d6") === "3d6");
  game.combats.push(roundOne);
  check("in round 1 it adds the Rogue level", surprisingStrikes(assassin) === 5);
  check("the level joins the Sneak Attack roll", withSurprising(assassin, "3d6") === "3d6 + 5");
  check("it still applies when Cunning Strike spent every die", withSurprising(assassin, "") === "5");
  roundOne.round = 2;
  check("round 2 adds nothing", surprisingStrikes(assassin) === 0 && withSurprising(assassin, "3d6") === "3d6");
  roundOne.round = 1;
  const thief = makeActor("p6", "Thief");
  thief.classes = { rogue: { system: { levels: 5 } } };
  roundOne.combatants.push({ actor: thief });
  check("a rogue without Assassinate gets nothing", surprisingStrikes(thief) === 0);
  await game.settings.set(MODULE_ID, "surprisingStrikesEnabled", false);
  check("Surprising Strikes' setting turns it off", surprisingStrikes(assassin) === 0);
  await game.settings.set(MODULE_ID, "surprisingStrikesEnabled", true);
  await legacy(true);
  check("Surprising Strikes is 2024 only", surprisingStrikes(assassin) === 0);
  await legacy(false);
  game.combats.length = 0;
  const tip = sneakAttack.usedTooltip({ name: "Sneak Attack", formula: "3d6 + 5", result: 17, type: "piercing", surprising: 5 });
  check("the used marker says what Surprising Strikes added", tip.includes("5") && tip.includes("Surprising Strikes"), tip);
  check("a Sneak Attack without it has no extra sentence", !sneakAttack.usedTooltip({ name: "Sneak Attack", formula: "3d6", result: 12, type: "piercing" }).includes("Surprising"));
}

/* ---------- 27. Spellfire Flare blasts (1.1.2) ---------- */
{
  const { multiRay } = await load("scripts/roll-mods/modifiers/multi-ray.js");
  const caster = makeActor("sf1", "Spellfire Caster");
  const card = makeMessage({ id: "sf-card", type: "usage", speaker: { actor: "sf1" } });
  const flare = { id: "sf", type: "spell", name: "Spellfire Flare", uuid: "Actor.sf1.Item.sf", img: "", identifier: "spellfire-flare", getRollData: () => ({ item: { level: 3 } }) };
  let attacks = [{}];
  card.getAssociatedItem = () => flare;
  card.getAssociatedActivity = () => ({ type: "attack" });
  card.getAssociatedRolls = kind => (kind === "attack" ? attacks : []);
  const source = multiRay.findSource(caster, { message: card });
  check("Spellfire Flare cast at level 3 has 2 of 3 blasts left after the first", source?.uses === 2, JSON.stringify(source));
  check("its button names a blast", source?.label?.includes("blast"), source?.label);
  attacks = [{}, {}, {}];
  check("no button once every blast is rolled", multiRay.findSource(caster, { message: card }) === null);
}

/* ---------- 28. Paladin auras at level 7 (1.1.3) ---------- */
{
  const { cardChips } = await load("scripts/roll-mods/advantage.js");
  // Tokens stand on a line; each step is 5 ft
  const grid = { isGridless: false, size: 100, distance: 5, units: "ft", getCenterPoint: p => p, measurePath: ([a, b]) => ({ distance: Math.abs(a.i - b.i) * 5 }) };
  const effectsOf = actor => {
    actor.createEmbeddedDocuments = async (type, list) => {
      for (const data of list) {
        const effect = flagged({ id: `ae${++itemCount}`, ...foundry.utils.deepClone(data), statuses: new Set(data.statuses ?? []) });
        effect.update = async changes => { Object.assign(effect, foundry.utils.deepClone(changes)); };
        actor.effects.push(effect);
      }
    };
    actor.deleteEmbeddedDocuments = async (type, ids) => { actor.effects = actor.effects.filter(effect => !ids.includes(effect.id)); };
    return actor;
  };
  const paladin = effectsOf(makeActor("pal7", "Seren"));
  const ally = effectsOf(makeActor("ally7", "Tobin"));
  const foe = effectsOf(makeActor("foe7", "Ghoul"));
  const scene = { id: "s7", grid, tokens: [], regions: [] };
  const place = (actor, pos, disposition = 1) => {
    const token = { id: `t-${actor.id}`, name: actor.name, actorLink: true, actorId: actor.id, actor, disposition, parent: scene, _source: {}, pos };
    // A spot on a move path carries x; a saved position here is only pos
    token.getOccupiedGridSpaceOffsets = data => [{ i: data?.x ?? token.pos, j: 0 }];
    scene.tokens.push(token);
    return token;
  };
  const palToken = place(paladin, 0);
  const allyToken = place(ally, 1);
  place(foe, 1, -1);
  const savedScenes = game.scenes;
  game.scenes = Object.assign([scene], { get: id => (id === scene.id ? scene : undefined), active: scene });
  const refresh = async () => { Hooks.callAll("updateSetting", { key: `${MODULE_ID}.auraOfDevotion` }); await tick(300); };
  const marker = (actor, kind) => actor.effects.find(effect => effect.getFlag(MODULE_ID, "auraKind") === kind);
  const values = (effect, key) => (effect?.system?.changes ?? []).filter(change => change.key === key).map(change => change.value);

  makeItem(paladin, "aura-of-devotion");
  await refresh();
  check("Aura of Devotion gives an ally Charmed immunity", values(marker(ally, "devotion"), "system.traits.ci.value").join() === "charmed", JSON.stringify(marker(ally, "devotion")));
  check("the paladin gets Devotion's immunity too", !!marker(paladin, "devotion"));
  check("a hostile creature in the aura gets nothing", !marker(foe, "devotion"));

  // A new Charmed effect is refused, with a line that can apply it anyway
  const charm = (statuses, changes = []) => flagged({
    name: "Charm Person", parent: ally, statuses: new Set(statuses), system: { changes }, flags: {},
    toObject() { return { name: this.name, statuses: [...this.statuses], system: { changes } }; },
    updateSource(data) { this.updated = data; }
  });
  const before = created.length;
  const refused = Hooks.call("preCreateActiveEffect", charm(["charmed"]), {}, {}, game.user.id);
  await tick();
  const line = created.slice(before).find(data => data.flags?.[MODULE_ID]?.immunityRefused);
  check("a Charmed effect on a creature in Aura of Devotion is refused", refused === false);
  check("the refusal line names Charmed and keeps the effect for Apply anyway",
    line?.flags[MODULE_ID].immunityRefused.status === "charmed" && line.content.includes("Charmed") && line.content.includes("crowleys-qol-apply-anyway"), JSON.stringify(line));
  check("Apply anyway's option lets the Charmed effect through", Hooks.call("preCreateActiveEffect", charm(["charmed"]), {}, { [MODULE_ID]: { allowCharmed: true } }, game.user.id) === true);
  // The token HUD finds a condition by its fixed id, so Apply anyway keeps it (Foundry run F8)
  CONFIG.statusEffects.charmed = { id: "charmed", _id: "dnd5echarmed0000" };
  const lineMessage = game.messages.get(`c${created.indexOf(line) + 1}`);
  const lineCard = document.createElement("div");
  lineCard.dataset.messageId = lineMessage?.id ?? "";
  lineCard.innerHTML = lineMessage?.content ?? "";
  document.body.append(lineCard);
  lineCard.querySelector(".crowleys-qol-apply-anyway")?.click();
  await tick(20);
  const anyway = ally.effects.find(effect => effect.getFlag(MODULE_ID, "charmedAnyway"));
  check("Apply anyway gives a lone Charmed effect the condition's fixed id", anyway?._id === "dnd5echarmed0000", JSON.stringify(anyway));
  ally.effects = ally.effects.filter(effect => effect !== anyway);
  lineCard.remove();
  delete CONFIG.statusEffects.charmed;
  const mixed = charm(["charmed", "prone"]);
  check("an effect with another status keeps it and loses Charmed", Hooks.call("preCreateActiveEffect", mixed, {}, {}, game.user.id) === true && mixed.updated?.statuses?.join() === "prone");
  check("Devotion leaves Frightened alone", Hooks.call("preCreateActiveEffect", charm(["frightened"]), {}, {}, game.user.id) === true);
  await tick();

  const chipRoll = new D20Roll("1d20", {}, { [MODULE_ID]: { reasons: [{ key: "devotionImmune", who: "immune", status: "charmed", mode: 0, paladin: "Seren", feature: "Aura of Devotion" }] } });
  const chip = cardChips(makeMessage({ id: "dev-save", type: "save" }), chipRoll, 0, "d20")[0]?.textContent ?? "";
  check("a save tag reads Immune to Charmed", chip.includes("Immune to Charmed"), chip);

  makeItem(paladin, "aura-of-warding");
  await refresh();
  check("Aura of Warding gives Necrotic, Psychic and Radiant resistance",
    values(marker(ally, "warding"), "system.traits.dr.value").join() === "necrotic,psychic,radiant", JSON.stringify(marker(ally, "warding")));

  allyToken.pos = 3;
  await refresh();
  check("leaving the 10 ft aura takes the markers off", !marker(ally, "devotion") && !marker(ally, "warding"));
  allyToken.pos = 1;

  const genie = makeItem(paladin, "aura-of-elemental-shielding");
  // dnd5e keeps every effect on an activity enabled, so all five read as on (Foundry run F1); the item flag decides
  const shield = type => ({ disabled: false, system: { changes: [{ key: "system.traits.dr.value", value: type, type: "add" }] } });
  genie.effects = ["acid", "cold", "fire", "lightning", "thunder"].map(shield);
  genie.flags[MODULE_ID] = { elementalShielding: "cold" };
  await refresh();
  check("Aura of Elemental Shielding gives the type the paladin picked", values(marker(ally, "shielding"), "system.traits.dr.value").join() === "cold"
    && marker(ally, "shielding").name.includes("Cold"), JSON.stringify(marker(ally, "shielding")));
  genie.flags[MODULE_ID] = { elementalShielding: "fire" };
  await refresh();
  check("switching the paladin's choice changes the ally's resistance", values(marker(ally, "shielding"), "system.traits.dr.value").join() === "fire");
  genie.flags[MODULE_ID] = { elementalShielding: "poison" };
  await refresh();
  check("a pick that isn't one of the five gives no Shielding marker", !marker(ally, "shielding"));
  genie.flags[MODULE_ID] = {};
  await refresh();
  check("no type picked gives no Shielding marker, even with all five effects on", !marker(ally, "shielding"));
  // The dropdown's setFlag updates the item, which refreshes the paladin's auras
  genie.parent ??= paladin;
  genie.flags[MODULE_ID] = { elementalShielding: "lightning" };
  Hooks.callAll("updateItem", genie, { flags: { [MODULE_ID]: { elementalShielding: "lightning" } } }, {}, "gm");
  await tick(300);
  check("picking a type in the dropdown moves the ally's marker to it", values(marker(ally, "shielding"), "system.traits.dr.value").join() === "lightning", JSON.stringify(marker(ally, "shielding")));
  genie.flags[MODULE_ID] = {};
  await refresh();
  check("lang: the Elemental Shielding pick texts exist", ["Pick", "RestPick", "Confirm", "Legend", "Label", "None", "acid", "cold", "fire", "lightning", "thunder"]
    .every(key => getProperty(lang, `CROWLEYS_QOL.AuraMarker.Shielding.${key}`)));

  await game.settings.set(MODULE_ID, "auraOfWarding", false);
  await tick(300);
  check("Aura of Warding's setting takes its marker off", !marker(ally, "warding") && !!marker(ally, "devotion"));
  await game.settings.set(MODULE_ID, "auraOfWarding", true);
  await game.settings.set(MODULE_ID, "auraMarker", false);
  await tick(300);
  check("the level 7 markers don't need the marker setting", !!marker(ally, "warding") && !!marker(ally, "devotion"));
  await game.settings.set(MODULE_ID, "auraMarker", true);
  store.set("dnd5e.rulesVersion", "legacy");
  Hooks.callAll("updateSetting", { key: "dnd5e.rulesVersion" });
  await tick(300);
  check("the level 7 markers are 2024 only", !marker(ally, "devotion") && !marker(ally, "warding"));
  store.delete("dnd5e.rulesVersion");
  Hooks.callAll("updateSetting", { key: "dnd5e.rulesVersion" });
  await tick(300);

  // Aura of Alacrity: entering, or starting a turn inside, gives +10 ft until the end of the ally's next turn
  const alacrityOf = actor => actor.effects.find(effect => effect.getFlag(MODULE_ID, "alacrity"));
  makeItem(paladin, "aura-of-alacrity");
  const allyCombatant = { id: "cAlly", actor: ally, token: allyToken, tokenId: allyToken.id };
  const palCombatant = { id: "cPal", actor: paladin, token: palToken, tokenId: palToken.id };
  const fight = {
    id: "f7", started: true, round: 1, turn: 0, scene, combatant: palCombatant, turns: [palCombatant, allyCombatant],
    combatants: Object.assign([palCombatant, allyCombatant], { get: id => [palCombatant, allyCombatant].find(each => each.id === id) }),
    getCombatantsByActor: actor => [palCombatant, allyCombatant].filter(each => each.actor === actor)
  };
  game.combats.push(fight);
  allyToken.pos = 4;
  await refresh();
  check("standing outside the aura gives no Alacrity", !alacrityOf(ally));
  allyToken.pos = 2;
  await refresh();
  const entered = alacrityOf(ally);
  check("entering the aura on the paladin's turn gives +10 ft Speed",
    values(entered, "system.attributes.movement.bonus").join() === "10" && entered?.getFlag(MODULE_ID, "alacrityTurn") === "f7.1.cPal", JSON.stringify(entered));
  check("on someone else's turn it lasts to the ally's next turn end", entered?.duration?.value === 1 && entered?.duration?.expiry === "turnEnd"
    && entered?.start?.combatant === "cAlly", JSON.stringify(entered?.duration));
  check("the paladin doesn't get the ally's Alacrity", !alacrityOf(paladin));
  allyToken.pos = 4;
  await refresh();
  allyToken.pos = 2;
  await refresh();
  check("entering again on the same turn changes nothing", ally.effects.filter(effect => effect.getFlag(MODULE_ID, "alacrity")).length === 1 && alacrityOf(ally).duration.value === 1);

  fight.turn = 1;
  fight.combatant = allyCombatant;
  // Core keeps a run-out effect in combat with expired set (test pass 1.2.0, B3)
  alacrityOf(ally).duration.expired = true;
  Hooks.callAll("combatTurnChange", fight, { round: 1, turn: 0, combatantId: "cPal" }, { round: 1, turn: 1, combatantId: "cAlly" });
  await tick(100);
  const started = alacrityOf(ally);
  check("starting its turn inside restarts Alacrity for this turn and the next",
    started?.getFlag(MODULE_ID, "alacrityTurn") === "f7.1.cAlly" && started.duration.value === 2, JSON.stringify(started?.duration));
  check("restarting a run-out Alacrity switches it back on", started?.duration?.expired === false, JSON.stringify(started?.duration));
  check("the turn start reuses the effect", ally.effects.filter(effect => effect.getFlag(MODULE_ID, "alacrity")).length === 1);

  // A move path that crosses the aura counts, even when it ends outside (test pass 1.2.0, R3)
  ally.effects = ally.effects.filter(effect => !effect.getFlag(MODULE_ID, "alacrity"));
  allyToken.pos = 4;
  const walk = (token, xs) => Hooks.callAll("moveToken", token, { recorded: true, method: "dragging", origin: { x: xs[0] }, passed: { waypoints: xs.slice(1).map(x => ({ x })) } });
  walk(allyToken, [4, 3, 2, 1, 2, 3, 4]);
  await tick(100);
  check("an ally walking straight through the aura gets Alacrity", values(alacrityOf(ally), "system.attributes.movement.bonus").join() === "10");
  ally.effects = ally.effects.filter(effect => !effect.getFlag(MODULE_ID, "alacrity"));
  walk(allyToken, [4, 5, 6]);
  await tick(100);
  check("a move that stays outside the aura gives nothing", !alacrityOf(ally));
  walk(palToken, [0, 1, 2]);
  await tick(100);
  check("the paladin walking up to an ally gives it Alacrity", !!alacrityOf(ally) && !alacrityOf(paladin));
  ally.effects = ally.effects.filter(effect => !effect.getFlag(MODULE_ID, "alacrity"));
  game.combats.splice(game.combats.indexOf(fight), 1);
  allyToken.pos = 4;
  await refresh();
  allyToken.pos = 2;
  await refresh();
  check("outside combat Alacrity gives nothing", !alacrityOf(ally));
  game.scenes = savedScenes;
}

/* ---------- 29. Sheet upkeep (1.1.4) ---------- */
{
  const { GROUPS } = await load("scripts/settings.js");
  const keys = ["layOnHandsPoisonEnabled", "vitalityOfTheTreeEnabled", "mindlessRageEnabled", "arcaneRecoveryEnabled", "naturalRecoveryEnabled"];
  check("the five 1.1.4 settings are registered, on by default, and each sits in one settings tab",
    keys.every(key => registry.has(`${MODULE_ID}.${key}`) && registry.get(`${MODULE_ID}.${key}`).default === true && GROUPS.filter(group => group.keys.includes(key)).length === 1));
  const tab = key => GROUPS.find(group => group.keys.includes(key))?.id;
  check("they sit in the Paladin, Barbarian, Wizard and Cleric and Druid tabs",
    tab(keys[0]) === "paladin" && tab(keys[1]) === "barbarian" && tab(keys[2]) === "barbarian" && tab(keys[3]) === "wizard" && tab(keys[4]) === "clericDruid");

  // Actors that keep their own effects, items and updates
  const withUpdates = actor => {
    const apply = (doc, updates) => {
      for (const [key, value] of Object.entries(updates)) {
        const gone = key.match(/^(.*)\.-=(.*)$/);
        if (gone) delete getProperty(doc, gone[1])?.[gone[2]];
        else if (value instanceof foundry.data.operators.ForcedDeletion) delete getProperty(doc, key.split(".").slice(0, -1).join("."))?.[key.split(".").at(-1)];
        else setProperty(doc, key, value);
      }
    };
    actor.update = async updates => { apply(actor, updates); };
    actor.createEmbeddedDocuments = async (type, list) => {
      for (const data of list) {
        const effect = flagged({ id: `se${++itemCount}`, parent: actor, ...foundry.utils.deepClone(data), statuses: new Set(data.statuses ?? []) });
        effect.update = async changes => { Object.assign(effect, foundry.utils.deepClone(changes)); effect.statuses = new Set(changes.statuses ?? effect.statuses); };
        actor.effects.push(effect);
      }
    };
    actor.deleteEmbeddedDocuments = async (type, ids) => { actor.effects = actor.effects.filter(effect => !ids.includes(effect.id)); };
    actor.apply = apply;
    return actor;
  };
  const status = (actor, ...statuses) => {
    const effect = flagged({ id: `st${++itemCount}`, parent: actor, name: statuses.join("+"), statuses: new Set(statuses), disabled: false, flags: {} });
    effect.update = async changes => { effect.statuses = new Set(changes.statuses ?? effect.statuses); };
    actor.effects.push(effect);
    return effect;
  };
  const feature = (actor, identifier, activities = []) => {
    const item = makeItem(actor, identifier, { activities });
    Object.assign(item, { documentName: "Item", type: "feat", parent: actor });
    item.update = async updates => { actor.apply(item, updates); };
    docs.set(item.uuid, item);
    return item;
  };
  const token = (actor, id) => {
    const doc = { id, uuid: `Scene.s.Token.${id}`, name: actor.name, documentName: "Token", actor, parent: null };
    docs.set(doc.uuid, doc);
    return doc;
  };
  const target = (...docsList) => { game.user.targets = new Set(docsList.map(document => ({ document }))); };
  const ask = (action, data, user) => CONFIG.queries[`${MODULE_ID}.${action}`](data, { user });
  const usage = (id, activity, actor, targets = []) => {
    const message = makeMessage({ id, type: "usage", system: { targets: targets.map(each => ({ token: each.uuid })) } });
    message.getAssociatedActivity = () => activity;
    message.getAssociatedActor = () => actor;
    return message;
  };

  /* ----- Lay on Hands ----- */
  const paladin = withUpdates(makeActor("loh-pal", "Seren"));
  const ally = withUpdates(makeActor("loh-ally", "Tobin"));
  const stranger = withUpdates(makeActor("loh-foe", "Ghoul"));
  stranger.isOwner = false;
  const heal = { id: "gXZh9aGHcywV9huC", type: "heal", name: "" };
  const poison = { id: "K6UeXQwTyDHWvis8", type: "utility", name: "Remove Poison" };
  feature(paladin, "lay-on-hands", [heal, poison]);
  const { isRemovePoison } = await load("scripts/roll-mods/modifiers/lay-on-hands.js");
  check("only the Remove Poison activity counts", isRemovePoison(poison) && !isRemovePoison(heal)
    && isRemovePoison({ ...poison, id: "old", name: "Remove Poison", item: poison.item }) && !isRemovePoison({ ...poison, item: { system: { identifier: "other" } } }));
  const use = async (activity, results = {}) => { Hooks.callAll("dnd5e.postUseActivity", activity, {}, results); await tick(); };

  target();
  status(paladin, "poisoned");
  status(paladin, "charmed");
  await use(poison);
  check("Remove Poison with no target cures the paladin", !paladin.effects.some(effect => effect.statuses.has("poisoned")) && paladin.effects.some(effect => effect.statuses.has("charmed")));
  const allyToken = token(ally, "loh-t1");
  const strangerToken = token(stranger, "loh-t2");
  status(ally, "poisoned", "prone");
  target(allyToken);
  await use(poison);
  check("a targeted creature you own is cured and keeps its other statuses", [...ally.effects[0].statuses].join() === "prone" && ally.effects.length === 1);
  target(allyToken, strangerToken);
  check("two targets stop the use before anything is spent", Hooks.call("dnd5e.preUseActivity", poison) === false);
  target(allyToken);
  check("one target or none is allowed", Hooks.call("dnd5e.preUseActivity", poison) === true && Hooks.call("dnd5e.preUseActivity", heal) === true);

  status(stranger, "poisoned");
  target(strangerToken);
  const card = usage("loh-card", poison, paladin, [strangerToken]);
  await use(poison, { message: card });
  check("a creature the player doesn't own is cured through the GM", !stranger.effects.some(effect => effect.statuses.has("poisoned")));
  check("the card remembers its cure", card.getFlag(MODULE_ID, "layOnHandsDone") === strangerToken.uuid);

  // Forged requests
  const bystander = { id: "p9", name: "Bystander", isGM: false };
  paladin.testUserPermission = user => user.isGM || user.id === "p1";
  const reset = () => { stranger.effects.length = 0; status(stranger, "poisoned"); };
  const refused = async (label, data, user = player) => {
    reset();
    const ok = await ask("layOnHandsPoison", data, user);
    check(`Lay on Hands refuses ${label}`, ok === false && stranger.effects.some(effect => effect.statuses.has("poisoned")));
  };
  await refused("a card already used", { messageId: card.id, token: strangerToken.uuid });
  const fresh = usage("loh-fresh", poison, paladin, [strangerToken]);
  await refused("a user who doesn't own the paladin", { messageId: fresh.id, token: strangerToken.uuid }, bystander);
  await refused("a creature the card didn't target", { messageId: fresh.id, token: allyToken.uuid });
  await refused("a message that isn't a use card", { messageId: makeMessage({ id: "loh-roll", type: "base" }).id, token: strangerToken.uuid });
  const wrong = usage("loh-heal", heal, paladin, [strangerToken]);
  await refused("the heal activity", { messageId: wrong.id, token: strangerToken.uuid });
  const old = usage("loh-old", poison, paladin, [strangerToken]);
  old.timestamp = Date.now() - 11 * 60 * 1000;
  await refused("a card older than ten minutes", { messageId: old.id, token: strangerToken.uuid });
  await refused("a message that doesn't exist", { messageId: "nope", token: strangerToken.uuid });
  await refused("no token", { messageId: fresh.id });
  reset();
  check("a real request from the paladin's player works", await ask("layOnHandsPoison", { messageId: fresh.id, token: strangerToken.uuid }, player) === true
    && !stranger.effects.some(effect => effect.statuses.has("poisoned")));
  // The card's flag is its author's to clear; the GM remembers the card too (test pass 1.2.0, R6)
  delete fresh.flags[MODULE_ID].layOnHandsDone;
  check("clearing the card's flag doesn't buy a second cure", await ask("layOnHandsPoison", { messageId: fresh.id, token: strangerToken.uuid }, player) === false);
  await game.settings.set(MODULE_ID, "layOnHandsPoisonEnabled", false);
  reset();
  const off = usage("loh-off", poison, paladin, [strangerToken]);
  check("with the setting off a request is refused and a use isn't checked",
    await ask("layOnHandsPoison", { messageId: off.id, token: strangerToken.uuid }, player) === false && Hooks.call("dnd5e.preUseActivity", poison) === true);
  await game.settings.set(MODULE_ID, "layOnHandsPoisonEnabled", true);
  target();

  /* ----- Arcane Recovery and Natural Recovery ----- */
  const { recoveryOf, recoveryBudget, expendedSlots, checkPick } = await load("scripts/roll-mods/modifiers/slot-recovery.js");
  const wizard = withUpdates(makeActor("wiz", "Elowen"));
  wizard.classes = { wizard: { system: { levels: 5 } } };
  wizard.system.spells = { spell1: { value: 1, max: 4 }, spell2: { value: 0, max: 3 }, spell3: { value: 2, max: 2 }, spell6: { value: 0, max: 1 } };
  const recover = { id: "r1", type: "utility", name: "Recover", activation: { type: "shortRest" }, consumption: { targets: [{ type: "itemUses", value: "1", target: "" }] } };
  const arcane = feature(wizard, "arcane-recovery", [recover]);
  arcane.system.uses = { spent: 1, max: 1 };
  const row = recoveryOf(recover);
  check("Arcane Recovery's activity is found, and a budget is half the class level rounded up",
    row?.identifier === "arcane-recovery" && recoveryBudget(wizard, row) === 3
    && [1, 2, 3, 4, 5, 6, 7].map(levels => recoveryBudget({ classes: { wizard: { system: { levels } } } }, row)).join() === "1,1,2,2,3,3,4");
  check("a class with no levels has no budget", recoveryBudget({ classes: {} }, row) === 0);
  const expended = expendedSlots(wizard);
  check("expended slots skip full slots and level 6 and up", expended.map(each => `${each.level}:${each.used}`).join() === "1:3,2:3", JSON.stringify(expended));
  check("a pick within the budget and the expended count is kept", JSON.stringify(checkPick({ 1: 1, 2: 1 }, expended, 3)) === JSON.stringify({ 1: 1, 2: 1 }));
  check("a pick over the budget, over the expended count, negative, empty or for level 6 is refused",
    checkPick({ 2: 2 }, expended, 3) === null && checkPick({ 1: 4 }, expended, 9) === null && checkPick({ 1: -1, 2: 1 }, expended, 9) === null
    && checkPick({}, expended, 3) === null && checkPick({ 6: 1 }, expended, 9) === null && checkPick({ 1: 1.7 }, expended, 3)?.[1] === 1);

  // A real form the dialog's button reads
  const answer = counts => async config => {
    const form = document.createElement("form");
    form.innerHTML = Object.keys(counts).map(level => `<input data-level="${level}" value="${counts[level]}">`).join("");
    return config.buttons[0].callback({}, { form });
  };
  const realWait = foundry.applications.api.DialogV2.wait;
  const useRecover = async (activity, wait, config = {}) => {
    foundry.applications.api.DialogV2.wait = wait;
    Hooks.callAll("dnd5e.postUseActivity", activity, config, {});
    await tick();
    foundry.applications.api.DialogV2.wait = realWait;
  };
  const before = created.length;
  await useRecover(recover, answer({ 1: 1, 2: 1, 3: 0 }));
  check("the picked slots are restored and the use stays spent", wizard.system.spells.spell1.value === 2 && wizard.system.spells.spell2.value === 1
    && wizard.system.spells.spell3.value === 2 && arcane.system.uses.spent === 1, JSON.stringify(wizard.system.spells));
  check("a chat line names what was restored", created.slice(before).some(data => data.content?.includes("Elowen") && data.content.includes("1 × Level 1") && data.content.includes("1 × Level 2")));
  wizard.system.spells.spell1.value = 1;
  wizard.system.spells.spell2.value = 0;
  await useRecover(recover, async () => null);
  check("closing the picker gives the use back", arcane.system.uses.spent === 0 && wizard.system.spells.spell2.value === 0);
  arcane.system.uses.spent = 1;
  await useRecover(recover, answer({ 1: 3, 2: 3 }));
  check("a pick over budget from a tampered dialog restores nothing and gives the use back",
    wizard.system.spells.spell1.value === 1 && wizard.system.spells.spell2.value === 0 && arcane.system.uses.spent === 0);
  arcane.system.uses.spent = 1;
  await useRecover(recover, async () => null, { consume: false });
  check("an activity that spent nothing gives nothing back", arcane.system.uses.spent === 1);
  arcane.system.uses.spent = 0;
  check("using it with no class levels or nothing expended is refused before anything is spent",
    Hooks.call("dnd5e.preUseActivity", recover) === true
    && (() => { wizard.system.spells = { spell1: { value: 4, max: 4 } }; return Hooks.call("dnd5e.preUseActivity", recover); })() === false
    && (() => { wizard.system.spells = { spell1: { value: 0, max: 4 } }; wizard.classes = {}; return Hooks.call("dnd5e.preUseActivity", recover); })() === false);
  wizard.classes = { wizard: { system: { levels: 5 } } };
  await game.settings.set(MODULE_ID, "arcaneRecoveryEnabled", false);
  check("with the setting off nothing is checked", Hooks.call("dnd5e.preUseActivity", recover) === true);
  await game.settings.set(MODULE_ID, "arcaneRecoveryEnabled", true);

  // Natural Recovery keeps its uses on the activity, and its Cast Spell activity is left alone
  const druid = withUpdates(makeActor("dru", "Fern"));
  druid.classes = { druid: { system: { levels: 6 } } };
  druid.system.spells = { spell1: { value: 0, max: 4 }, spell2: { value: 0, max: 3 } };
  const natural = { id: "n1", type: "utility", name: "Recover Spell Slots", activation: { type: "shortRest" }, consumption: { targets: [{ type: "activityUses", value: "1" }] }, uses: { spent: 1 } };
  const cast = { id: "n2", type: "utility", name: "Cast Spell", activation: { type: "" }, consumption: { targets: [{ type: "activityUses", value: "1" }] } };
  feature(druid, "natural-recovery", [natural, cast]);
  natural.update = async updates => { natural.uses.spent = updates["uses.spent"]; };
  check("Natural Recovery's Recover Spell Slots is found and Cast Spell is not", recoveryOf(natural)?.classId === "druid" && recoveryOf(cast) === null);
  await useRecover(natural, answer({ 1: 1, 2: 1 }));
  check("a Druid restores up to half the Druid level", druid.system.spells.spell1.value === 1 && druid.system.spells.spell2.value === 1 && natural.uses.spent === 1);
  druid.system.spells.spell1.value = 0;
  await useRecover(natural, async () => null);
  check("a cancelled Natural Recovery gives the activity's use back", natural.uses.spent === 0);
  await useRecover(cast, answer({ 1: 1 }));
  check("Cast Spell opens no picker", druid.system.spells.spell1.value === 0);

  /* ----- Rage upkeep ----- */
  const { isRaging, isLifeGiving } = await load("scripts/roll-mods/modifiers/rage-upkeep.js");
  const barbarian = withUpdates(makeActor("barb", "Brunhild"));
  const rage = feature(barbarian, "rage");
  const mindless = feature(barbarian, "mindless-rage");
  const surge = { id: "v1", type: "heal", name: "Vitality Surge", target: { affects: { type: "self" } } };
  const lgf = { id: "v2", type: "heal", name: "Life-Giving Force", target: { affects: { type: "creature" } } };
  feature(barbarian, "vitality-of-the-tree", [surge, lgf]);
  const rageEffect = (parent = barbarian) => flagged({ id: `rg${++itemCount}`, uuid: `${parent.uuid}.ActiveEffect.rg${itemCount}`, parent, disabled: false, duration: { expired: false }, statuses: new Set(), flags: {}, system: { origin: { item: rage.uuid } } });
  const immunity = () => barbarian.effects.filter(effect => effect.getFlag(MODULE_ID, "mindlessRage"));
  const started = async effect => { Hooks.callAll("createActiveEffect", effect, {}, "gm"); await tick(); };
  const ended = async (effect, hook = "deleteActiveEffect", changes = {}) => { Hooks.callAll(hook, effect, changes, "gm"); await tick(); };

  const startedRage = rageEffect();
  barbarian.effects.push(startedRage);
  const charmed = status(barbarian, "charmed");
  const scared = status(barbarian, "frightened", "prone");
  status(barbarian, "poisoned");
  await started(startedRage);
  const placed = immunity()[0];
  check("Rage ends Charmed and Frightened and leaves other conditions", !barbarian.effects.includes(charmed) && [...scared.statuses].join() === "prone" && barbarian.effects.some(effect => effect.statuses.has("poisoned")));
  check("Rage turns Mindless Rage's immunity on", placed?.system.changes.map(change => `${change.type}:${change.key}:${change.value}`).join()
    === "add:system.traits.ci.value:charmed,add:system.traits.ci.value:frightened" && placed.name === mindless.name, placed?.name);
  await started(startedRage);
  check("a second start adds no second immunity", immunity().length === 1);
  check("isRaging sees the effect and ignores one that is going", isRaging(barbarian) && !isRaging(barbarian, startedRage));

  // A new Charmed is refused with an Apply anyway line, like Aura of Courage
  const newCharm = () => flagged({
    name: "Charm Person", parent: barbarian, statuses: new Set(["charmed"]), system: { changes: [] }, flags: {},
    toObject() { return { name: this.name, statuses: [...this.statuses], system: { changes: [] } }; }, updateSource() {}
  });
  const lines = created.length;
  check("a new Charmed or Frightened effect is refused while Raging", Hooks.call("preCreateActiveEffect", newCharm(), {}, {}, game.user.id) === false);
  await tick();
  check("the refusal line offers Apply anyway", created.slice(lines).some(data => data.flags?.[MODULE_ID]?.immunityRefused?.status === "charmed" && data.content.includes("crowleys-qol-apply-anyway")));
  check("Apply anyway's option lets it through", Hooks.call("preCreateActiveEffect", newCharm(), {}, { [MODULE_ID]: { allowCharmed: true } }, game.user.id) === true);

  // Rage ends: disabled, expired, or deleted
  startedRage.disabled = true;
  await ended(startedRage, "updateActiveEffect", { disabled: true });
  check("disabling Rage takes the immunity off", immunity().length === 0);
  startedRage.disabled = false;
  await started(startedRage);
  startedRage.duration.expired = true;
  await ended(startedRage, "updateActiveEffect", { duration: { expired: true } });
  check("an expired Rage takes the immunity off", immunity().length === 0 && !isRaging(barbarian));
  startedRage.duration.expired = false;
  await started(startedRage);
  const second = rageEffect();
  barbarian.effects.push(second);
  barbarian.effects = barbarian.effects.filter(effect => effect !== startedRage);
  await ended(startedRage);
  check("deleting one Rage effect keeps the immunity while another runs", immunity().length === 1);
  barbarian.effects = barbarian.effects.filter(effect => effect !== second);
  await ended(second);
  check("deleting the last Rage effect takes it off", immunity().length === 0);

  // The item's own effect, and a player's browser
  const own = rageEffect(rage);
  rage.effects = [own];
  await started(own);
  check("a Rage effect on the item starts it too", immunity().length === 1);
  own.disabled = true;
  await ended(own, "updateActiveEffect", { disabled: true });
  check("and ends it", immunity().length === 0);
  const savedGM = game.users.activeGM;
  game.users.activeGM = { id: "other", isSelf: false };
  await started(rageEffect());
  check("only the active GM's browser places the immunity", immunity().length === 0);
  game.users.activeGM = savedGM;
  await game.settings.set(MODULE_ID, "mindlessRageEnabled", false);
  await started(rageEffect());
  check("with the setting off Rage places no immunity", immunity().length === 0);
  await game.settings.set(MODULE_ID, "mindlessRageEnabled", true);
  barbarian.effects.length = 0;

  // Vitality of the Tree
  check("Life-Giving Force counts and Vitality Surge doesn't", isLifeGiving(lgf) && !isLifeGiving(surge) && !isLifeGiving({ ...lgf, item: { system: { identifier: "other" } } }));
  const hp = actor => withUpdates(Object.assign(actor, { system: { ...actor.system, attributes: { hp: { temp: 0, value: 10, max: 20 } } } }));
  const friend = hp(makeActor("tree-ally", "Pip"));
  const bystanderActor = hp(makeActor("tree-by", "Rook"));
  const grant = (actor, activity, temp) => {
    const message = makeMessage({ id: `tree-${++itemCount}`, type: "usage" });
    message.getAssociatedActivity = () => activity;
    const updates = { "system.attributes.hp.temp": temp };
    Hooks.call("dnd5e.preApplyDamage", actor, -temp, updates, { originatingMessage: activity ? message : null });
    actor.apply(actor, updates);
    return updates;
  };
  const noted = actor => actor.getFlag(MODULE_ID, "lifeGiving")?.by;
  grant(friend, surge, 6);
  check("Vitality Surge's temporary hit points are not noted", noted(friend) === undefined && friend.system.attributes.hp.temp === 6);
  friend.system.attributes.hp.temp = 0;
  grant(friend, lgf, 7);
  check("Life-Giving Force's temporary hit points are noted with the barbarian", noted(friend) === barbarian.uuid && friend.system.attributes.hp.temp === 7);
  grant(friend, lgf, 3);
  check("a smaller grant that doesn't take effect changes nothing", noted(friend) === barbarian.uuid);
  // Temporary hit points raised on the sheet replace Life-Giving Force's (test pass 1.2.0, N8)
  const sheetRaise = { system: { attributes: { hp: { temp: 12 } } } };
  Hooks.call("preUpdateActor", friend, sheetRaise, {}, "gm");
  const sheetLower = { system: { attributes: { hp: { temp: 3 } } } };
  Hooks.call("preUpdateActor", friend, sheetLower, {}, "gm");
  check("raising temporary hit points outside applyDamage drops the note, lowering them keeps it",
    sheetRaise.flags?.[MODULE_ID]?.lifeGiving instanceof foundry.data.operators.ForcedDeletion && !sheetLower.flags);
  grant(friend, null, 12);
  check("a bigger grant from another source drops the note", noted(friend) === undefined && friend.system.attributes.hp.temp === 12);
  friend.system.attributes.hp.temp = 0;
  // RSR's apply buttons call applyTempHP(), a plain update that names no message (Foundry run F3)
  const rsrGrant = makeMessage({ id: "tree-rsr", type: "damage", rolls: [Object.assign(new DamageRoll("1d6 + 5", {}, { type: "temphp" }), { _total: 9 })] });
  rsrGrant.getAssociatedActivity = () => lgf;
  recordCreated();
  await tick();
  const rsrApply = { system: { attributes: { hp: { temp: 9 } } } };
  Hooks.call("preUpdateActor", friend, rsrApply, {}, "gm");
  check("RSR applying Life-Giving Force's temporary hit points notes the barbarian", rsrApply.flags?.[MODULE_ID]?.lifeGiving?.by === barbarian.uuid, JSON.stringify(rsrApply.flags));
  const rsrOther = { system: { attributes: { hp: { temp: 8 } } } };
  Hooks.call("preUpdateActor", friend, rsrOther, {}, "gm");
  check("a direct update of another amount isn't taken for Life-Giving Force", !rsrOther.flags?.[MODULE_ID]?.lifeGiving?.by);
  rsrGrant.getAssociatedActivity = () => surge;
  const rsrSurge = { system: { attributes: { hp: { temp: 9 } } } };
  Hooks.call("preUpdateActor", friend, rsrSurge, {}, "gm");
  check("a Vitality Surge roll of the same amount isn't taken for it", !rsrSurge.flags?.[MODULE_ID]?.lifeGiving?.by);
  rsrGrant.getAssociatedActivity = () => null;
  await game.settings.set(MODULE_ID, "vitalityOfTheTreeEnabled", false);
  grant(friend, lgf, 7);
  check("with the setting off nothing is noted", noted(friend) === undefined);
  await game.settings.set(MODULE_ID, "vitalityOfTheTreeEnabled", true);
  friend.system.attributes.hp.temp = 0;
  grant(friend, lgf, 7);
  friend.system.attributes.hp.temp = 4;
  bystanderActor.system.attributes.hp.temp = 5;
  const other = withUpdates(makeActor("barb2", "Other barbarian"));
  const otherFriend = hp(makeActor("tree-ally2", "Wren"));
  otherFriend.apply(otherFriend, { "flags.crowleys-qol.lifeGiving": { by: other.uuid }, "system.attributes.hp.temp": 5 });
  const savedActors = game.actors.contents;
  game.actors.contents = [barbarian, friend, bystanderActor, otherFriend];
  // Unlinked tokens: only one whose own data carries the flag has its token actor built (test pass 1.2.0, R4)
  const goblinTemp = hp(makeActor("tree-gob", "Goblin"));
  goblinTemp.apply(goblinTemp, { "flags.crowleys-qol.lifeGiving": { by: barbarian.uuid }, "system.attributes.hp.temp": 6 });
  let builtActors = 0;
  const unlinked = (actor, flags) => ({ actorLink: false, _source: { delta: { flags } }, get actor() { builtActors++; return actor; } });
  const savedTreeScenes = game.scenes;
  game.scenes = [{ tokens: [unlinked(goblinTemp, { [MODULE_ID]: { lifeGiving: { by: barbarian.uuid } } }), unlinked(makeActor("tree-other", "Other"), {})] }];
  const notesBefore = notes.length;
  const raging2 = rageEffect();
  await started(raging2);
  barbarian.effects.length = 0;
  await ended(raging2);
  game.scenes = savedTreeScenes;
  check("Rage ending reaches an unlinked token with the note and builds no other token actor", goblinTemp.system.attributes.hp.temp === 0 && builtActors === 1, `built ${builtActors}`);
  check("when Rage ends what is left of Life-Giving Force's temporary hit points vanishes", friend.system.attributes.hp.temp === 0 && noted(friend) === undefined);
  check("another creature's temporary hit points are left alone", bystanderActor.system.attributes.hp.temp === 5 && otherFriend.system.attributes.hp.temp === 5 && noted(otherFriend) === other.uuid);
  check("the GM is told", notes.slice(notesBefore).some(([kind, text]) => kind === "info" && text.includes("Pip") && text.includes("Brunhild")));
  game.actors.contents = savedActors;
  check("lang: every new text exists", ["LayOnHands.OneTarget", "LayOnHands.Refused", "RageUpkeep.MindlessEffect", "RageUpkeep.Vanished", "SlotRecovery.Intro", "SlotRecovery.Done", "SlotRecovery.NoSlots"]
    .every(key => getProperty(lang, `CROWLEYS_QOL.${key}`)));
  game.user.targets = new Set();
}

/* ---------- 30. Smite and strike spells (1.1.5) ---------- */
{
  const { GROUPS } = await load("scripts/settings.js");
  const { divineSmite } = await load("scripts/roll-mods/modifiers/divine-smite.js");
  const { strikeSpell } = await load("scripts/roll-mods/modifiers/strike-spells.js");
  const { payOptions, spellDice, pickCast, strikeSaveReasons, entryTooltip, elementalOptions, onBanishClick } = await load("scripts/roll-mods/smite-spells.js");
  const { findSources } = await load("scripts/roll-mods/turn-prompts.js");
  const ask = (action, data, user = player) => CONFIG.queries[`${MODULE_ID}.${action}`](data, { user });
  const tab = key => GROUPS.filter(group => group.keys.includes(key)).map(group => group.id).join();
  const fresh = { smiteSpellsEnabled: true, elementalSmiteEnabled: true, strikeSpellsEnabled: true, turnPromptsEndOnSave: true, smiteAutoSaves: false, strikeAutoSaves: false };
  check("the 1.1.5 settings are registered with their defaults",
    Object.entries(fresh).every(([key, value]) => registry.get(`${MODULE_ID}.${key}`)?.default === value));
  check("they sit in the Paladin, Ranger and Areas tabs",
    tab("smiteSpellsEnabled") === "paladin" && tab("elementalSmiteEnabled") === "paladin" && tab("smiteAutoSaves") === "paladin"
    && tab("strikeSpellsEnabled") === "ranger" && tab("strikeAutoSaves") === "ranger" && tab("turnPromptsEndOnSave") === "areas");

  // A paladin who keeps its own items, updates and concentration
  const pal = makeActor("pal", "Paladin");
  const palItems = new Map();
  pal.items = Object.assign([], { get: id => palItems.get(id) });
  pal.system.spells = { spell1: { value: 2, max: 2 }, spell2: { value: 1, max: 1 }, pact: { value: 0, level: 0 } };
  pal.system.attributes.concentration = { limit: 1 };
  const palUpdates = [];
  pal.update = async data => { palUpdates.push(data); for (const [key, value] of Object.entries(data)) setProperty(pal, key, value); };
  pal.concentration = { effects: new Set() };
  const begun = [];
  // dnd5e's createConcentrationEffectData() throws for an activity whose duration has no concentration
  pal.beginConcentrating = async (activity, data) => {
    if (!activity.duration?.concentration) throw new Error("You may not begin concentrating on this item!");
    begun.push(data);
    const effect = flagged({ id: `conc${begun.length}`, uuid: `Actor.pal.ActiveEffect.conc${begun.length}`, name: activity.item.name, flags: { dnd5e: { item: { id: activity.item.id } } } });
    pal.concentration.effects.add(effect);
    return effect;
  };
  const ended = [];
  pal.endConcentration = async effect => { ended.push(effect); pal.concentration.effects.delete(effect); };

  const effectDoc = (id, name, statuses = []) => ({
    documentName: "ActiveEffect", uuid: `Compendium.phb.Item.x.ActiveEffect.${id}`, inCompendium: true, statuses: new Set(statuses),
    toObject: () => ({ _id: id, name, statuses: [...statuses], duration: { value: 60, units: "seconds" }, system: { changes: [] }, flags: {} })
  });
  const part = (number, faces, type) => ({ number, denomination: faces, types: new Set([type]), formula: `${number}d${faces}`, scaledFormula: n => `${number + n}d${faces}` });
  const smiteSpell = (actor, identifier, level, { damage = null, save = null, effects = [], saveEffects = [], concentration = false, uses = {} } = {}) => {
    const activities = [];
    if (damage) activities.push({ id: `${identifier}-d`, type: "damage", activation: { type: "bonus" }, duration: { concentration }, damage: { parts: [damage] }, applicableEffects: effects });
    if (save) activities.push({ id: `${identifier}-s`, type: "save", activation: { type: "" }, save: { ability: new Set([save]), dc: { value: 15 } }, applicableEffects: saveEffects,
      async use(usage, dialog, message) { cards.push({ usage, dialog, message, identifier }); return { message: castCard(identifier, message) }; } });
    const item = makeItem(actor, identifier, { activities, uses });
    Object.assign(item, { type: "spell", documentName: "Item", parent: actor });
    Object.assign(item.system, { level, canPrepare: true, prepared: 1, properties: new Set(concentration ? ["concentration"] : []) });
    item.update = async data => { for (const [key, value] of Object.entries(data)) setProperty(item, key, value); };
    for (const activity of activities) Object.assign(activity, { uuid: `${item.uuid}.Activity.${activity.id}`, actor });
    for (const activity of activities) docs.set(activity.uuid, activity);
    docs.set(item.uuid, item);
    palItems.set(item.id, item);
    return item;
  };
  const cards = [];
  let cardCount = 0;
  const castCard = (identifier, data) => {
    const card = makeMessage({ id: `smcard${++cardCount}`, type: "usage", author: gm, system: data.data.system, flags: foundry.utils.deepClone(data.data.flags) });
    const item = pal.identifiedItems.get(identifier)?.first() ?? ranger.identifiedItems.get(identifier)?.first();
    card.getAssociatedActivity = () => item.system.activities.find(a => a.type === "save");
    card.getAssociatedItem = () => item;
    return card;
  };

  const divine = smiteSpell(pal, "divine-smite", 1, { damage: part(2, 8, "radiant"), uses: { max: 1, value: 1, spent: 0 } });
  const searing = smiteSpell(pal, "searing-smite", 1, { damage: part(1, 6, "fire"), save: "con", effects: [effectDoc("seared", "Seared")] });
  const thunder = smiteSpell(pal, "thunderous-smite", 1, { damage: part(2, 6, "thunder"), save: "str", saveEffects: [effectDoc("prone", "Prone", ["prone"])] });
  const wrath = smiteSpell(pal, "wrathful-smite", 1, { damage: part(1, 6, "necrotic"), save: "wis", saveEffects: [effectDoc("fear", "Frightened", ["frightened"])] });
  const shining = smiteSpell(pal, "shining-smite", 2, { damage: part(2, 6, "radiant"), concentration: true, effects: [effectDoc("shine", "Shining", ["marked"])] });
  const stagger = smiteSpell(pal, "staggering-smite", 4, { damage: part(4, 6, "psychic"), save: "wis" });

  // A goblin hit by a longsword
  const gob = makeActor("smgob", "Goblin");
  gob.system.attributes.hp = { value: 7, max: 7 };
  gob.system.traits.size = "sm";
  gob.rollSavingThrow = async () => [{ total: 5 }];
  const gobDeleted = [];
  gob.deleteEmbeddedDocuments = async (type, ids) => { gobDeleted.push(...ids); gob.effects = gob.effects.filter(effect => !ids.includes(effect.id)); };
  const tok = (id, actor) => { const t = { documentName: "Token", id, uuid: `Scene.sm.Token.${id}`, name: actor.name, actor, hidden: false }; docs.set(t.uuid, t); return t; };
  const gobToken = tok("smgob", gob);
  const orc = makeActor("smorc", "Orc");
  const orcToken = tok("smorc", orc);
  const longsword = { type: "weapon", name: "Longsword", system: { type: { value: "martialM" }, properties: new Set() } };
  const longbow = { type: "weapon", name: "Longbow", system: { type: { value: "martialR" }, properties: new Set() } };
  let hitCount = 0;
  const hit = (actor, weapon = longsword, target = gobToken) => {
    const m = makeMessage({ id: `smhit${++hitCount}`, type: "damage", author: player, rolls: [new DamageRoll("1d8", {}, { type: "slashing" })],
      speaker: { actor: actor.id }, system: { targets: target ? [{ token: target.uuid, actor: target.actor.uuid }] : [] } });
    m.getAssociatedItem = () => weapon;
    return m;
  };
  const created0 = () => created.length;
  const effectsSince = at => created.slice(at).map(each => each.effect).filter(Boolean);

  // The icon and its choices
  const first = hit(pal);
  const source = divineSmite.findSource(pal, { message: first });
  check("the Smite icon lists Divine Smite and every smite spell the paladin can cast with a slot of its level",
    !!source && source.label.includes("Divine Smite") === false && ["divine-smite", "searing-smite", "thunderous-smite", "wrathful-smite", "shining-smite"].every(name => source.label.includes(name))
    && !source.label.includes("staggering-smite"), source?.label);
  check("the Smite icon stays off a ranged hit", divineSmite.findSource(pal, { message: hit(pal, longbow) }) === null);
  wrath.system.prepared = 0;
  check("an unprepared smite spell isn't listed", !divineSmite.findSource(pal, { message: first }).label.includes("wrathful-smite"));
  wrath.system.prepared = 1;
  await game.settings.set(MODULE_ID, "smiteSpellsEnabled", false);
  check("with smite spells off the icon is Divine Smite alone, as before", /^Use divine-smite/.test(divineSmite.findSource(pal, { message: first })?.label ?? ""));
  await game.settings.set(MODULE_ID, "smiteSpellsEnabled", true);

  // Paying
  const shiningPay = payOptions(pal, shining);
  check("a level 2 spell offers only slots of level 2 or higher", shiningPay.map(each => each.key).join() === "spell2");
  pal.system.spells.pact = { value: 1, level: 3 };
  check("Pact Magic counts when its level is high enough, and a spell's own use is free", payOptions(pal, shining).map(each => each.key).join() === "spell2,pact"
    && payOptions(pal, divine, "Free").map(each => each.key).join() === "free,spell1,spell2,pact");
  pal.system.spells.pact = { value: 0, level: 0 };
  // A slot spent elsewhere while the picker was open is counted (test pass 1.2.0, N7)
  const savedSpell2 = { ...pal.system.spells.spell2 };
  pal.system.spells.spell2 = { value: 3, max: 3 };
  const stalePay = payOptions(pal, shining)[0];
  pal.system.spells.spell2 = { value: 1, max: 3 };
  const payBefore = palUpdates.length;
  await stalePay.spend();
  check("a slot is spent from the count at the time it is spent", palUpdates[payBefore]?.["system.spells.spell2.value"] === 0, JSON.stringify(palUpdates[payBefore]));
  pal.system.spells.spell2 = savedSpell2;
  check("the dice scale from the damage activity", spellDice(thunder, 1)?.formula === "3d6" && spellDice(thunder, 1)?.type === "thunder" && spellDice(shining, 0)?.formula === "2d6");

  // The picker: every slot row is in the form, and a slot ticked for another spell falls back
  const api = foundry.applications.api;
  const realWait = api.DialogV2.wait;
  const pick = (spell, slot, extra = {}) => async config => {
    const form = document.createElement("form");
    form.innerHTML = config.content;
    form.querySelector(`input[name="spell"][value="${spell}"]`).checked = true;
    const row = form.querySelector(`input[name="slot"][value="${slot}"]`);
    if (row) row.checked = true;
    if (extra.elemental) form.querySelector('select[name="elemental"]').value = extra.elemental;
    if (extra.unholy) form.querySelector('input[name="unholy"]').checked = true;
    return config.buttons[0].callback(null, { form });
  };
  const choices = [
    { key: "divine-smite", item: divine, divine: true, options: payOptions(pal, divine, "Free"), ends: null },
    { key: "thunderous-smite", item: thunder, def: { follow: "save" }, options: payOptions(pal, thunder), ends: null }
  ];
  api.DialogV2.wait = pick("thunderous-smite", "thunderous-smite|spell2");
  const picked = await pickCast({ title: "Smite", icon: "fa-sun", choices });
  check("the picker returns the spell and slot ticked", picked?.choice.key === "thunderous-smite" && picked.option.key === "spell2" && picked.unholy === false);
  api.DialogV2.wait = pick("thunderous-smite", "divine-smite|free");
  check("a slot row of another spell falls back to the picked spell's first slot", (await pickCast({ title: "Smite", icon: "fa-sun", choices }))?.option.key === "spell1");
  api.DialogV2.wait = realWait;

  // Divine Smite through the picker: same dice as before, the free use spent
  const dsHit = hit(pal);
  api.DialogV2.wait = pick("divine-smite", "divine-smite|free", { unholy: true });
  await divineSmite.use({ message: dsHit, rollIndex: 0, actor: pal, source });
  api.DialogV2.wait = realWait;
  const dsEntry = getProperty(dsHit.flags, `${MODULE_ID}.used`)?.[0];
  check("Divine Smite still rolls 3d8 radiant for a Fiend or Undead at level 1 and spends its free use",
    dsEntry?.formula === "3d8" && dsEntry.type === "radiant" && dsEntry.slot === "Free (Paladin's Smite)" && divine.system.uses.spent === 1, JSON.stringify(dsEntry));
  check("an entry from 0.4.0 still has its tooltip", entryTooltip({ id: "divineSmite", name: "Divine Smite", formula: "2d8", result: 8, slot: "Level 1 slot" }).includes("2d8 rolled 8"));

  // Searing Smite: dice into the hit, the slot spent, the Seared effect placed by the GM
  // dnd5e gives an effect with no duration the activity's own, here the spell's minute (test pass 1.2.0, R5)
  searing.system.activities[0].getAppliedEffectChanges = () => ({ duration: { value: 1, units: "minutes" } });
  const seHit = hit(pal);
  const before = created0();
  api.DialogV2.wait = pick("searing-smite", "searing-smite|spell2");
  await divineSmite.use({ message: seHit, rollIndex: 0, actor: pal, source });
  api.DialogV2.wait = realWait;
  const seEntry = getProperty(seHit.flags, `${MODULE_ID}.used`)?.[0];
  const seared = effectsSince(before)[0];
  check("Searing Smite at level 2 adds 2d6 fire to the hit and spends the level 2 slot",
    seEntry?.formula === "2d6" && seEntry.type === "fire" && seHit.updates.some(update => update.rolls?.length === 2) && pal.system.spells.spell2.value === 0, JSON.stringify(seEntry));
  check("the Seared effect goes on the creature hit, carrying the cast level and its source for the turn prompt",
    seared?.name === "Seared" && seared.flags[MODULE_ID].smite === "searing-smite" && seared.flags.dnd5e.spellLevel === 2 && seared.flags.dnd5e.scaling === 1
    && seared.system.origin.activity === searing.system.activities[0].uuid && seEntry.done === true && seEntry.outcomes?.[0]?.result === "placed", JSON.stringify(seared));
  check("the Seared effect lasts the spell's minute, as the tray would place it", seared?.duration?.value === 1 && seared.duration.units === "minutes", JSON.stringify(seared?.duration));
  check("smiteEffect refuses a second request for the same hit", (await ask("smiteEffect", { messageId: seHit.id, target: gobToken.uuid })) === false);
  pal.system.spells.spell2.value = 1;

  // smiteEffect: forged requests
  const openHit = (spell, extra = {}) => {
    const m = hit(pal);
    m.flags[MODULE_ID] = { used: [{ id: "divineSmite", name: spell, spell, follow: "place", level: 1, ...extra }] };
    return m;
  };
  pal.testUserPermission = () => false;
  check("smiteEffect refuses a user who doesn't own the caster", (await ask("smiteEffect", { messageId: openHit("searing-smite").id, target: gobToken.uuid })) === false);
  pal.testUserPermission = () => true;
  check("smiteEffect refuses a creature that isn't the hit's target", (await ask("smiteEffect", { messageId: openHit("searing-smite").id, target: orcToken.uuid })) === false);
  check("smiteEffect refuses a spell the caster doesn't have", (await ask("smiteEffect", { messageId: openHit("blinding-smite").id, target: gobToken.uuid })) === false);
  check("smiteEffect refuses with no open entry", (await ask("smiteEffect", { messageId: hit(pal).id, target: gobToken.uuid })) === false);
  await game.settings.set(MODULE_ID, "smiteSpellsEnabled", false);
  check("smiteEffect refuses while smite spells are off", (await ask("smiteEffect", { messageId: openHit("searing-smite").id, target: gobToken.uuid })) === false);
  await game.settings.set(MODULE_ID, "smiteSpellsEnabled", true);

  // The cast level on an entry is the player's to edit, so the GM keeps it between the spell's level and 9
  const tall = openHit("searing-smite", { level: 40 });
  const tallBefore = created0();
  await ask("smiteEffect", { messageId: tall.id, target: gobToken.uuid });
  const low = openHit("searing-smite", { level: -3 });
  await ask("smiteEffect", { messageId: low.id, target: gobToken.uuid });
  const [tallEffect, lowEffect] = effectsSince(tallBefore);
  check("a forged cast level is kept between the spell's level and 9", tallEffect?.flags.dnd5e.spellLevel === 9 && lowEffect?.flags.dnd5e.spellLevel === 1);

  // A spell is listed only when the activity its step needs is there
  const broken = smiteSpell(pal, "wrathful-smite", 1, { damage: part(1, 6, "necrotic") });
  check("a smite spell with no save activity isn't offered", !divineSmite.findSource(pal, { message: hit(pal) }).label.includes("wrathful-smite"));
  pal.identifiedItems.set("wrathful-smite", new Set([wrath]));
  palItems.delete(broken.id);

  // Shining Smite: concentration begins, and the effect depends on it
  const shHit = hit(pal);
  const shBefore = created0();
  api.DialogV2.wait = pick("shining-smite", "shining-smite|spell2");
  await divineSmite.use({ message: shHit, rollIndex: 0, actor: pal, source });
  api.DialogV2.wait = realWait;
  const shine = effectsSince(shBefore)[0];
  check("Shining Smite begins concentration on its concentration activity, one level above its own", begun.at(-1)?.["flags.dnd5e.scaling"] === 0 && begun.length === 1);
  check("its Shining effect ends with that concentration", shine?.flags?.dnd5e?.dependentOn === "Actor.pal.ActiveEffect.conc1", JSON.stringify(shine?.flags));

  // Saves: the card when the setting is off
  const thHit = hit(pal);
  api.DialogV2.wait = pick("thunderous-smite", "thunderous-smite|spell1");
  await divineSmite.use({ message: thHit, rollIndex: 0, actor: pal, source });
  api.DialogV2.wait = realWait;
  const thCard = cards.at(-1);
  const thEntry = getProperty(thHit.flags, `${MODULE_ID}.used`)?.[0];
  check("Thunderous Smite posts its save card for the creature hit, spending nothing, and the entry remembers the card",
    thCard?.identifier === "thunderous-smite" && thCard.usage.consume === false && thCard.message.data.system.targets[0]?.token === gobToken.uuid
    && thCard.message.data.flags[MODULE_ID].smiteFrom === thHit.id && thEntry?.card === `smcard${cardCount}` && thEntry.formula === "2d6", JSON.stringify(thEntry));
  check("smiteSave refuses while its setting is off", (await ask("smiteSave", { messageId: thHit.id, targets: [gobToken.uuid] })) === false);

  // A save rolled from the card: the active GM applies a failure, once
  const cardMessage = messages.get(thEntry.card);
  const saveFrom = (actor, total, id) => {
    const roll = new D20Roll("1d20", {}, { target: 15 });
    roll._total = total;
    const save = makeMessage({ id, type: "save", author: player, rolls: [roll], speaker: { actor: actor.id } });
    save.getOriginatingMessage = () => cardMessage;
    return save;
  };
  const cardBefore = created0();
  const failed = saveFrom(gob, 4, "smsave1");
  Hooks.callAll("createChatMessage", failed);
  await tick();
  const prone = effectsSince(cardBefore)[0];
  check("a failed save from the card knocks the creature Prone", prone?.statuses?.includes("prone") && getProperty(thHit.flags, `${MODULE_ID}.used`)[0].outcomes?.[0]?.result === "prone",
    JSON.stringify(getProperty(thHit.flags, `${MODULE_ID}.used`)[0]));
  Hooks.callAll("createChatMessage", saveFrom(gob, 3, "smsave2"));
  await tick();
  check("a second save by the same creature applies nothing more", effectsSince(cardBefore).length === 1);

  // The failure rerolled to a success takes the Prone back
  gob.effects.push(flagged({ id: "smprone", flags: { [MODULE_ID]: { smite: "thunderous-smite", smiteFrom: thHit.id } } }));
  failed.rolls[0]._total = 18;
  Hooks.callAll("updateChatMessage", failed, { rolls: [] });
  await tick();
  check("a save rerolled to a success removes what the failure placed", gobDeleted.includes("smprone")
    && getProperty(thHit.flags, `${MODULE_ID}.used`)[0].outcomes[0].result === "rerolled");

  // Saves rolled by the GM
  await game.settings.set(MODULE_ID, "smiteAutoSaves", true);
  const openSave = (spell, extra = {}) => {
    const m = hit(pal);
    m.flags[MODULE_ID] = { used: [{ id: "divineSmite", name: spell, spell, follow: "save", level: 1, ...extra }] };
    return m;
  };
  pal.testUserPermission = () => false;
  check("smiteSave refuses a user who doesn't own the caster", (await ask("smiteSave", { messageId: openSave("wrathful-smite").id, targets: [gobToken.uuid] })) === false);
  pal.testUserPermission = () => true;
  check("smiteSave refuses a creature that isn't the hit's target", (await ask("smiteSave", { messageId: openSave("wrathful-smite").id, targets: [orcToken.uuid] })) === false);
  check("smiteSave refuses two creatures for a one-target spell", (await ask("smiteSave", { messageId: openSave("wrathful-smite").id, targets: [gobToken.uuid, orcToken.uuid] })) === false);
  check("smiteSave refuses a step of the wrong kind", (await ask("smiteSave", { messageId: openHit("searing-smite").id, targets: [gobToken.uuid] })) === false);
  const wrHit = openSave("wrathful-smite");
  const wrBefore = created0();
  const wrSent = await ask("smiteSave", { messageId: wrHit.id, targets: [gobToken.uuid] });
  const fear = effectsSince(wrBefore)[0];
  check("smiteSave rolls the save and places Wrathful Smite's Frightened on a failure",
    wrSent === true && fear?.statuses?.includes("frightened") && getProperty(wrHit.flags, `${MODULE_ID}.used`)[0].outcomes?.[0]?.result === "effect", JSON.stringify(fear));
  check("smiteSave refuses a second request", (await ask("smiteSave", { messageId: wrHit.id, targets: [gobToken.uuid] })) === false);

  // Staggering Smite: the item has no effect, so a Stunned one is built until the end of the paladin's next turn
  const stHit = openSave("staggering-smite", { level: 4 });
  const stBefore = created0();
  await ask("smiteSave", { messageId: stHit.id, targets: [gobToken.uuid] });
  const stun = effectsSince(stBefore)[0];
  check("Staggering Smite stuns until the end of the paladin's next turn", stun?.statuses?.includes("stunned") && stun.duration?.expiry === "turnEnd", JSON.stringify(stun));

  // Banishing Smite: only at 50 Hit Points or fewer, with a GM note that can change it
  const banish = smiteSpell(pal, "banishing-smite", 5, { damage: part(5, 10, "force"), save: "cha", concentration: true, saveEffects: [effectDoc("ban", "Banished", ["incapacitated"])] });
  gob.system.attributes.hp.value = 60;
  const banConc = flagged({ id: "concBan", uuid: "Actor.pal.ActiveEffect.concBan", flags: { dnd5e: { item: { id: banish.id } } } });
  pal.concentration.effects.add(banConc);
  const bnHit = openSave("banishing-smite", { level: 5 });
  const bnBefore = created0();
  await ask("smiteSave", { messageId: bnHit.id, targets: [gobToken.uuid] });
  const note = created.slice(bnBefore).find(each => each.flags?.[MODULE_ID]?.banishNote);
  const banResult = message => getProperty(message.flags, `${MODULE_ID}.used`)[0].outcomes?.[0]?.result;
  // The rule checks after the hit's damage, so above 50 the creature waits for it (test pass 1.2.0, R9)
  check("a failed save above 50 Hit Points waits for the hit's damage, with a GM note to banish anyway",
    !effectsSince(bnBefore).length && banResult(bnHit) === "waiting"
    && note?.flags[MODULE_ID].banishNote.applied === false && note.whisper.includes("gm") && note.content.includes("crowleys-qol-banish"), JSON.stringify(note));
  check("while it waits, the paladin keeps concentrating", pal.concentration.effects.has(banConc));
  // As in Foundry: preApplyDamage, then the update's updateActor, then dnd5e.applyDamage
  const trayApply = (message, value, before) => {
    const options = { originatingMessage: message };
    Hooks.call("dnd5e.preApplyDamage", gob, before - value, {}, options);
    gob.system.attributes.hp.value = value;
    Hooks.callAll("updateActor", gob, { system: { attributes: { hp: { value } } } }, { dnd5e: { hp: { value: before, temp: 0 } } }, "gm");
    Hooks.callAll("dnd5e.applyDamage", gob, before - value, options);
  };
  messages.contents = [...messages.values()];
  await tick(5);
  trayApply(hit(pal), 58, 60);
  await tick(50);
  check("damage from another hit through the tray changes nothing", banResult(bnHit) === "waiting");
  gob.system.attributes.hp.value = 60;
  const noteMessage = [...messages.values()].find(m => m.flags?.[MODULE_ID]?.banishNote?.damage === bnHit.id);
  gob.system.attributes.hp.value = 55;
  messages.contents = [...messages.values()];
  // chatLog() keeps its copy until the next tick
  await tick(5);
  Hooks.callAll("dnd5e.applyDamage", gob, 5, { originatingMessage: bnHit });
  await tick(50);
  check("the hit's damage leaves it above 50: not banished, the concentration ends and the note says so (N5)",
    banResult(bnHit) === "tooHealthy" && !effectsSince(bnBefore).length && ended.includes(banConc) && !pal.concentration.effects.has(banConc)
    && noteMessage.content.includes("still has 55"), noteMessage.content);
  const begunBefore = begun.length;
  const button = { disabled: false, closest: () => ({ dataset: { messageId: noteMessage.id } }) };
  game.user = player;
  const playerClick = created0();
  await onBanishClick(button);
  game.user = gm;
  check("a player can't use the GM's note", created0() === playerClick);
  const clickBefore = created0();
  await onBanishClick(button);
  check("the GM's note banishes the creature anyway", effectsSince(clickBefore)[0]?.statuses?.includes("incapacitated") && noteMessage.flags[MODULE_ID].banishNote.applied === true
    && getProperty(bnHit.flags, `${MODULE_ID}.used`)[0].outcomes[0].result === "banished");
  check("banishing anyway begins the concentration again", begun.length === begunBefore + 1 && pal.concentration.effects.size === 1);
  await onBanishClick(button);
  check("bringing it back ends the concentration", pal.concentration.effects.size === 0 && noteMessage.flags[MODULE_ID].banishNote.applied === false);
  const forgedNote = makeMessage({ id: "smforged", author: player, flags: { [MODULE_ID]: { banishNote: { damage: bnHit.id, holder: gob.uuid, applied: false } } } });
  const forgedBefore = created0();
  await onBanishClick({ disabled: false, closest: () => ({ dataset: { messageId: forgedNote.id } }) });
  check("a note a player wrote does nothing", created0() === forgedBefore);
  gob.system.attributes.hp.value = 40;
  const bn2 = openSave("banishing-smite", { level: 5 });
  const bn2Before = created0();
  await ask("smiteSave", { messageId: bn2.id, targets: [gobToken.uuid] });
  check("damage applied before the save: at 50 Hit Points or fewer a failed save banishes at once, with a note to bring it back",
    effectsSince(bn2Before)[0]?.statuses?.includes("incapacitated") && created.slice(bn2Before).some(each => each.flags?.[MODULE_ID]?.banishNote?.applied === true));

  // Damage applied after the save brings it to 50 or fewer: banished then
  gob.system.attributes.hp.value = 60;
  const bn3 = openSave("banishing-smite", { level: 5 });
  await ask("smiteSave", { messageId: bn3.id, targets: [gobToken.uuid] });
  const bn3Note = [...messages.values()].find(m => m.flags?.[MODULE_ID]?.banishNote?.damage === bn3.id);
  const bn3Before = created0();
  gob.system.attributes.hp.value = 30;
  messages.contents = [...messages.values()];
  // chatLog() keeps its copy until the next tick
  await tick(5);
  Hooks.callAll("dnd5e.applyDamage", gob, 30, { originatingMessage: bn3 });
  await tick(50);
  check("damage applied after the save that brings it to 50 or fewer banishes it, and the note says so",
    banResult(bn3) === "banished" && effectsSince(bn3Before)[0]?.statuses?.includes("incapacitated")
    && bn3Note.flags[MODULE_ID].banishNote.applied === true && bn3Note.content.includes("brought"), bn3Note.content);

  // A save rerolled to a success while it waits: nothing happens when the damage lands
  gob.system.attributes.hp.value = 60;
  const bn4 = openSave("banishing-smite", { level: 5 });
  await ask("smiteSave", { messageId: bn4.id, targets: [gobToken.uuid] });
  const bn4Roll = new D20Roll("1d20", {}, { target: 15 });
  bn4Roll._total = 18;
  const bn4Save = makeMessage({ id: "smbn4-save", type: "save", author: gm, rolls: [bn4Roll], speaker: { actor: gob.id },
    flags: { [MODULE_ID]: { smiteSaveFor: { damage: bn4.id, index: 0 } } } });
  Hooks.callAll("updateChatMessage", bn4Save, { rolls: [] });
  await tick();
  const bn4Before = created0();
  gob.system.attributes.hp.value = 30;
  Hooks.callAll("dnd5e.applyDamage", gob, 30, { originatingMessage: bn4 });
  await tick();
  check("a waiting creature whose save is rerolled to a success isn't banished when the damage lands",
    banResult(bn4) === "rerolled" && !effectsSince(bn4Before).length, JSON.stringify(getProperty(bn4.flags, `${MODULE_ID}.used`)[0].outcomes));
  // RSR's apply buttons pass no message: the hit point drop itself is heard on the active GM's browser (Foundry run F5)
  gob.system.attributes.hp.value = 60;
  const bn5 = openSave("banishing-smite", { level: 5 });
  await ask("smiteSave", { messageId: bn5.id, targets: [gobToken.uuid] });
  messages.contents = [...messages.values()];
  await tick(5);
  const hpUpdate = (value, before) => Hooks.callAll("updateActor", gob, { system: { attributes: { hp: { value } } } }, { dnd5e: { hp: { value: before, temp: 0 } } }, "gm");
  gob.system.attributes.hp.value = 70;
  hpUpdate(70, 60);
  await tick(50);
  check("healing while it waits changes nothing", banResult(bn5) === "waiting");
  const bn5Before = created0();
  gob.system.attributes.hp.value = 35;
  hpUpdate(35, 70);
  await tick(50);
  check("a hit point drop with no damage message (RSR's apply buttons) banishes at 50 or fewer",
    banResult(bn5) === "banished" && effectsSince(bn5Before)[0]?.statuses?.includes("incapacitated"), JSON.stringify(getProperty(bn5.flags, `${MODULE_ID}.used`)[0].outcomes));
  Hooks.callAll("dnd5e.applyDamage", gob, 5, { originatingMessage: bn5 });
  await tick(50);
  check("dnd5e's own hook after that banishes nothing twice", effectsSince(bn5Before).length === 1);
  gob.system.attributes.hp.value = 60;
  const bn6 = openSave("banishing-smite", { level: 5 });
  await ask("smiteSave", { messageId: bn6.id, targets: [gobToken.uuid] });
  messages.contents = [...messages.values()];
  await tick(5);
  game.users.activeGM = { isSelf: false };
  gob.system.attributes.hp.value = 30;
  hpUpdate(30, 60);
  await tick(50);
  game.users.activeGM = gm;
  check("only the active GM's browser checks a hit point drop", banResult(bn6) === "waiting");
  gob.system.attributes.hp.value = 80;
  hpUpdate(80, 30);
  gob.system.attributes.hp.value = 55;
  hpUpdate(55, 80);
  await tick(50);
  check("a drop that leaves it above 50 is too healthy", banResult(bn6) === "tooHealthy");

  // A success has nothing to hold, so the paladin's concentration ends (Foundry run F6)
  pal.concentration.effects.add(banConc);
  ended.length = 0;
  gob.rollSavingThrow = async () => [{ total: 20 }];
  const bn7 = openSave("banishing-smite", { level: 5 });
  await ask("smiteSave", { messageId: bn7.id, targets: [gobToken.uuid] });
  check("a successful save against Banishing Smite ends the paladin's concentration", banResult(bn7) === "savedEnded" && ended.includes(banConc));
  gob.rollSavingThrow = async () => [{ total: 5 }];

  gob.system.attributes.hp.value = 7;
  await game.settings.set(MODULE_ID, "smiteAutoSaves", false);

  // The ranger's strike spells
  const ranger = makeActor("rng", "Ranger");
  ranger.items = Object.assign([], { get: () => null });
  ranger.system.spells = { spell1: { value: 2, max: 2 } };
  ranger.update = async data => { for (const [key, value] of Object.entries(data)) setProperty(ranger, key, value); };
  const rItem = (identifier, save, saveEffects = [], concentration = false) => {
    const activity = { id: `${identifier}-s`, type: "save", activation: { type: "action" }, save: { ability: new Set([save]), dc: { value: 14 } }, applicableEffects: saveEffects,
      async use(usage, dialog, message) { cards.push({ usage, dialog, message, identifier }); return { message: castCard(identifier, message) }; } };
    const item = makeItem(ranger, identifier, { activities: [activity] });
    Object.assign(item, { type: "spell", documentName: "Item", parent: ranger });
    Object.assign(item.system, { level: 1, canPrepare: true, prepared: 1, properties: new Set(concentration ? ["concentration"] : []) });
    Object.assign(activity, { uuid: `${item.uuid}.Activity.${activity.id}`, actor: ranger });
    return item;
  };
  rItem("ensnaring-strike", "str", [effectDoc("ens", "Ensnared", ["restrained"])], true);
  rItem("hail-of-thorns", "dex");
  // Like the PHB items: Ensnaring's save holds the start-of-turn 1d6, Hail's the 1d10 its card deals
  for (const [identifier, faces] of [["ensnaring-strike", 6], ["hail-of-thorns", 10]]) {
    const activity = ranger.identifiedItems.get(identifier).first().system.activities.find(a => a.type === "save");
    activity.damage = { parts: [{ number: 1, denomination: faces }] };
    fakeRsr(activity, { prefix: identifier, author: player, onUse: (usage, dialog, message) => cards.push({ usage, dialog, message, identifier }),
      makeCard: message => castCard(identifier, message) });
  }
  check("a ranger's melee hit offers Ensnaring Strike only", /ensnaring-strike/.test(strikeSpell.findSource(ranger, { message: hit(ranger) })?.label ?? "")
    && !strikeSpell.findSource(ranger, { message: hit(ranger) }).label.includes("hail-of-thorns"));
  check("a Ranged weapon hit offers Hail of Thorns too", strikeSpell.findSource(ranger, { message: hit(ranger, longbow) })?.label.includes("hail-of-thorns"));
  check("the Smite icon doesn't offer the ranger's spells", divineSmite.findSource(ranger, { message: hit(ranger) }) === null);

  const unarmed = { type: "weapon", name: "Unarmed Strike", system: { identifier: "unarmed-strike", type: { value: "simpleM" }, properties: new Set() } };
  check("Ensnaring Strike isn't offered on an Unarmed Strike, which the rules don't count as a weapon", strikeSpell.findSource(ranger, { message: hit(ranger, unarmed) }) === null);
  const enHit = hit(ranger, longbow);
  api.DialogV2.wait = pick("ensnaring-strike", "ensnaring-strike|spell1");
  await strikeSpell.use({ message: enHit, rollIndex: 0, actor: ranger, source: {} });
  api.DialogV2.wait = realWait;
  const enEntry = getProperty(enHit.flags, `${MODULE_ID}.used`)?.[0];
  check("Ensnaring Strike adds no dice, spends the slot and posts its save card",
    enEntry?.id === "strikeSpell" && !enEntry.formula && ranger.system.spells.spell1.value === 1 && cards.at(-1)?.identifier === "ensnaring-strike" && enEntry.card, JSON.stringify(enEntry));
  const ensCard = messages.get(enEntry.card);
  check("duplicate rolls: with RSR's quick roll on, Ensnaring Strike's card on the hit rolls no damage (it comes at the start of a turn)",
    !!ensCard && rollsOn(ensCard).length === 0, JSON.stringify(ensCard?.rolled));
  const big = makeActor("smogre", "Ogre");
  big.system.traits.size = "lg";
  const config = { data: { system: { origin: ensCard.id } } };
  check("a Large creature saving from an Ensnaring Strike card gets Advantage", strikeSaveReasons(big, config)[0]?.why === "EnsnaringLarge"
    && strikeSaveReasons(gob, config).length === 0);

  // The GM's roll: Advantage for a Large creature through the save's link, and a success ends the spell's concentration
  const linkMessage = hit(ranger);
  linkMessage.flags[MODULE_ID] = { used: [{ id: "strikeSpell", name: "Ensnaring Strike", spell: "ensnaring-strike", follow: "save", level: 1 }] };
  const linked = { data: { flags: { [MODULE_ID]: { smiteSaveFor: { damage: linkMessage.id, index: 0 } } } } };
  check("a Large creature gets Advantage on the save the GM rolls for Ensnaring Strike", strikeSaveReasons(big, linked)[0]?.why === "EnsnaringLarge");
  await game.settings.set(MODULE_ID, "strikeAutoSaves", true);
  const ensItem = ranger.identifiedItems.get("ensnaring-strike").first();
  const ensConc = flagged({ id: "rconc", flags: { dnd5e: { item: { id: ensItem.id } } } });
  ranger.items = Object.assign([], { get: id => (id === ensItem.id ? ensItem : null) });
  ranger.concentration = { effects: new Set([ensConc]) };
  const rangerEnded = [];
  ranger.endConcentration = async effect => { rangerEnded.push(effect); };
  gob.rollSavingThrow = async () => [{ total: 20 }];
  await ask("smiteSave", { messageId: linkMessage.id, targets: [gobToken.uuid] });
  check("a success against Ensnaring Strike ends the ranger's concentration on it",
    rangerEnded[0] === ensConc && getProperty(linkMessage.flags, `${MODULE_ID}.used`)[0].outcomes?.[0]?.result === "savedEnded");
  // A failure rerolled to a success ends the spell too (test pass 1.2.0, B5)
  rangerEnded.length = 0;
  const ensFailed = hit(ranger);
  ensFailed.flags[MODULE_ID] = { used: [{
    id: "strikeSpell", name: "Ensnaring Strike", spell: "ensnaring-strike", follow: "save", level: 1, done: true, dc: 14,
    outcomes: [{ holder: gob.uuid, name: "Goblin", result: "effect" }]
  }] };
  const ensRoll = new D20Roll("1d20", {}, { target: 14 });
  ensRoll._total = 6;
  const ensSave = makeMessage({ id: "smens-save", type: "save", author: gm, rolls: [ensRoll], speaker: { actor: gob.id },
    flags: { [MODULE_ID]: { smiteSaveFor: { damage: ensFailed.id, index: 0 } } } });
  gob.effects.push(flagged({ id: "smens", flags: { [MODULE_ID]: { smite: "ensnaring-strike", smiteFrom: ensFailed.id } } }));
  ensRoll._total = 18;
  Hooks.callAll("updateChatMessage", ensSave, { rolls: [] });
  await tick();
  check("an Ensnaring Strike save rerolled to a success takes Restrained back and ends the concentration",
    gobDeleted.includes("smens") && rangerEnded[0] === ensConc && getProperty(ensFailed.flags, `${MODULE_ID}.used`)[0].outcomes[0].result === "rerolledEnded",
    JSON.stringify(getProperty(ensFailed.flags, `${MODULE_ID}.used`)[0].outcomes));
  gob.rollSavingThrow = async () => [{ total: 5 }];
  ranger.concentration = { effects: new Set() };
  await game.settings.set(MODULE_ID, "strikeAutoSaves", false);

  // Hail of Thorns: the creature hit and each creature within 5 feet
  const near = makeActor("smnear", "Kobold");
  const hailScene = { tokens: [] };
  const sceneTok = (id, actor, x) => { const t = { documentName: "Token", id, uuid: `Scene.h.Token.${id}`, name: actor.name, actor, parent: hailScene, x, y: 0, width: 1, height: 1, hidden: false, _source: { x, y: 0, width: 1, height: 1 } }; hailScene.tokens.push(t); docs.set(t.uuid, t); return t; };
  hailScene.grid = { isGridless: true, size: 100, distance: 5, units: "ft" };
  const hailTarget = sceneTok("hgob", gob, 0);
  sceneTok("hnear", near, 100);
  sceneTok("hfar", orc, 500);
  const hailHit = hit(ranger, longbow, hailTarget);
  api.DialogV2.wait = pick("hail-of-thorns", "hail-of-thorns|spell1");
  await strikeSpell.use({ message: hailHit, rollIndex: 0, actor: ranger, source: {} });
  api.DialogV2.wait = realWait;
  const hailTargets = cards.at(-1)?.message.data.system.targets.map(each => each.token) ?? [];
  check("Hail of Thorns' card names the creature hit and the one within 5 feet, not the one further off",
    hailTargets.includes(hailTarget.uuid) && hailTargets.includes("Scene.h.Token.hnear") && !hailTargets.includes("Scene.h.Token.hfar"), JSON.stringify(hailTargets));
  const hailEntry = getProperty(hailHit.flags, `${MODULE_ID}.used`)?.[0];
  check("duplicate rolls: with RSR's quick roll on, Hail of Thorns' card rolls its damage once",
    rollsOn(messages.get(hailEntry?.card), "damage").length === 1, JSON.stringify(messages.get(hailEntry?.card)?.rolled));
  check("smiteAreaSaves refuses while its setting is off", (await ask("smiteAreaSaves", { messageId: hailHit.id, card: hailEntry.card })) === false);
  await game.settings.set(MODULE_ID, "strikeAutoSaves", true);
  check("smiteAreaSaves refuses a card that isn't the entry's", (await ask("smiteAreaSaves", { messageId: hailHit.id, card: thEntry.card })) === false);
  const hailCard = messages.get(hailEntry.card);
  const honest = hailCard.system.targets;
  hailCard.system = { ...hailCard.system, targets: [...honest, { token: "Scene.h.Token.hfar", actor: orc.uuid }] };
  check("smiteAreaSaves refuses a card edited to name a creature further than 5 feet from the one hit",
    (await ask("smiteAreaSaves", { messageId: hailHit.id, card: hailEntry.card })) === false);
  hailCard.system = { ...hailCard.system, targets: honest };
  const savesAsked = [];
  gob.rollSavingThrow = async (cfg, dialog, message) => { savesAsked.push(message?.data?.system?.origin); return [{ total: 5 }]; };
  near.rollSavingThrow = gob.rollSavingThrow;
  check("smiteAreaSaves rolls each creature's save from the card", (await ask("smiteAreaSaves", { messageId: hailHit.id, card: hailEntry.card })) === true
    && savesAsked.length === 2 && savesAsked.every(origin => origin === hailEntry.card));
  check("smiteAreaSaves refuses a second request", (await ask("smiteAreaSaves", { messageId: hailHit.id, card: hailEntry.card })) === false);
  await game.settings.set(MODULE_ID, "strikeAutoSaves", false);
  gob.rollSavingThrow = async () => [{ total: 5 }];

  // Elemental Smite after Divine Smite
  pal.system.spells.spell1.value = 2;
  // The PHB 3.0.0 identifier, while HoF's activities still link "channel-divinity" (test pass 1.2.0, B1)
  const channel = makeItem(pal, "channel-divinity-paladin", { uses: { value: 1, spent: 1, max: 2 } });
  const channelUpdates = [];
  channel.update = async data => { channelUpdates.push(data); };
  const elemental = makeItem(pal, "elemental-smite", { activities: [
    { type: "check", name: "Dao's Crush", applicableEffects: [effectDoc("crush", "Crushed", ["grappled", "restrained"])], consumption: { targets: [{ type: "itemUses", target: "channel-divinity" }] } },
    { type: "utility", name: "Djinni's Escape", applicableEffects: [] },
    { type: "damage", name: "Efreeti's Fury", damage: { parts: [part(2, 4, "fire")] } },
    { type: "save", name: "Marid's Surge", save: { ability: new Set(["str"]), dc: { value: 15 } }, applicableEffects: [] }
  ] });
  Object.assign(elemental, { type: "feat", documentName: "Item" });
  for (const activity of elemental.system.activities) Object.assign(activity, { uuid: `${elemental.uuid}.Activity.${activity.type}`, actor: pal });
  check("Elemental Smite offers its four options while a Channel Divinity use is left", elementalOptions(pal).map(each => each.value).join() === "crush,escape,fury,surge");
  const otherPal = makeActor("sm-otherpal", "Other Paladin");
  makeItem(otherPal, "elemental-smite", { activities: [{ type: "check", name: "Dao's Crush" }] });
  check("Elemental Smite needs a Channel Divinity item", elementalOptions(otherPal).length === 0);
  makeItem(otherPal, "channel-divinity", { uses: { value: 1, spent: 0, max: 1 } });
  check("a Channel Divinity identified plain channel-divinity still counts", elementalOptions(otherPal).map(each => each.value).join() === "crush");
  // A Cast activity keeps its own copy of the spell, which isn't the paladin's Divine Smite (test pass 1.2.0, N3)
  const cachedPal = makeActor("sm-cached", "Cached Paladin");
  cachedPal.system.spells = {};
  const cachedCopy = makeItem(cachedPal, "divine-smite", { uses: { max: 1, value: 1, spent: 0 } });
  Object.assign(cachedCopy, { type: "spell", documentName: "Item" });
  Object.assign(cachedCopy.system, { level: 1 });
  cachedCopy.flags.dnd5e = { cachedFor: "Actor.sm-cached.Item.wand.Activity.cast" };
  check("Divine Smite skips a Cast activity's cached copy of the spell", divineSmite.findSource(cachedPal, { message: hit(cachedPal) }) === null);
  delete cachedCopy.flags.dnd5e;
  check("the same spell without the cache flag is offered", !!divineSmite.findSource(cachedPal, { message: hit(cachedPal) }));
  const elHit = hit(pal);
  const elBefore = created0();
  api.DialogV2.wait = pick("divine-smite", "divine-smite|spell1", { elemental: "crush" });
  await divineSmite.use({ message: elHit, rollIndex: 0, actor: pal, source });
  api.DialogV2.wait = realWait;
  const elEntries = getProperty(elHit.flags, `${MODULE_ID}.used`) ?? [];
  check("Dao's Crush follows the Divine Smite: Channel Divinity spent and the Crushed effect placed",
    elEntries.length === 2 && elEntries[1].option === "crush" && channelUpdates.at(-1)?.["system.uses.spent"] === 2
    && effectsSince(elBefore).some(effect => effect.name === "Crushed" && effect.flags[MODULE_ID].smite === "elemental-smite.crush"), JSON.stringify(elEntries));
  // Efreeti's Fury: 2d4 fire into the hit, and 2d4 to the one other creature targeted
  pal.system.spells.spell1.value = 2;
  game.user.targets = new Set([{ document: gobToken }, { document: orcToken }]);
  const furyHit = hit(pal);
  const furyBefore = created0();
  api.DialogV2.wait = pick("divine-smite", "divine-smite|spell1", { elemental: "fury" });
  await divineSmite.use({ message: furyHit, rollIndex: 0, actor: pal, source });
  api.DialogV2.wait = realWait;
  game.user.targets = new Set();
  const furyEntry = (getProperty(furyHit.flags, `${MODULE_ID}.used`) ?? [])[1];
  check("Efreeti's Fury adds 2d4 fire to the hit and deals 2d4 to the other creature targeted",
    furyEntry?.formula === "2d4" && furyEntry.type === "fire" && furyEntry.second === "Orc"
    && created.slice(furyBefore).some(data => data.type === "damage" && data.system?.targets?.[0]?.token === orcToken.uuid), JSON.stringify(furyEntry));

  // Marid's Surge with the GM rolling: other creatures must be within 10 feet of the paladin
  await game.settings.set(MODULE_ID, "smiteAutoSaves", true);
  const surgeHit = () => {
    const m = hit(pal);
    m.flags[MODULE_ID] = { used: [{ id: "divineSmite", name: "elemental-smite", spell: "elemental-smite", option: "surge", follow: "save" }] };
    return m;
  };
  check("smiteSave refuses a Marid's Surge creature that isn't the target and isn't near the paladin",
    (await ask("smiteSave", { messageId: surgeHit().id, targets: [gobToken.uuid, orcToken.uuid] })) === false);
  const surge = surgeHit();
  const surgeBefore = created0();
  await ask("smiteSave", { messageId: surge.id, targets: [gobToken.uuid] });
  check("Marid's Surge knocks a failed creature Prone", effectsSince(surgeBefore).some(effect => effect.statuses?.includes("prone"))
    && getProperty(surge.flags, `${MODULE_ID}.used`)[0].outcomes?.[0]?.result === "prone");
  // In combat an entry counts only when the cast marked this turn (test pass 1.2.0, R1)
  const smiteFight = { id: "smf", started: true, round: 2, turn: 0, combatant: { id: "cPal", actor: pal }, combatants: [{ id: "cPal", actor: pal }] };
  game.combats.push(smiteFight);
  check("in combat smiteSave refuses an entry when no smite was cast this turn", (await ask("smiteSave", { messageId: surgeHit().id, targets: [gobToken.uuid] })) === false);
  await pal.setFlag(MODULE_ID, "divineSmiteTurn", "smf.2.cPal");
  check("in combat smiteSave accepts it after this turn's cast", (await ask("smiteSave", { messageId: surgeHit().id, targets: [gobToken.uuid] })) === true);
  game.combats.splice(game.combats.indexOf(smiteFight), 1);
  await game.settings.set(MODULE_ID, "smiteAutoSaves", false);
  pal.system.spells.spell1.value = 2;
  check("Elemental Smite isn't offered after a smite spell", (await (async () => {
    const h = hit(pal);
    api.DialogV2.wait = pick("searing-smite", "searing-smite|spell1", { elemental: "fury" });
    await divineSmite.use({ message: h, rollIndex: 0, actor: pal, source });
    api.DialogV2.wait = realWait;
    return (getProperty(h.flags, `${MODULE_ID}.used`) ?? []).length === 1;
  })()));

  // Turn prompts for the lasting parts
  const blindItem = smiteSpell(pal, "blinding-smite", 3, { damage: part(3, 8, "radiant"), save: "con" });
  const blinded = flagged({ id: "blinded1", disabled: false, flags: { dnd5e: { spellLevel: 3 } }, system: { origin: { activity: blindItem.system.activities[0].uuid } } });
  gob.effects.push(blinded);
  const blindRow = { key: "blindingSmite", identifier: "blinding-smite", find: "effect" };
  const foundBlind = findSources(blindRow, gobToken, gob);
  check("Blinding Smite's effect on a creature is found for its end-of-turn save", foundBlind.length === 1 && foundBlind[0].caster === pal && foundBlind[0].item === blindItem);
  // The caster's own Concentrating effect comes from the spell too (Foundry run F4)
  const ownConcentration = flagged({ id: "concblind", disabled: false, statuses: new Set(["concentrating"]), flags: {}, system: { origin: { activity: blindItem.system.activities[0].uuid } } });
  pal.effects.push(ownConcentration);
  check("the caster's own concentration on the spell prompts nothing", findSources(blindRow, gobToken, pal).length === 0);
  pal.effects.splice(pal.effects.indexOf(ownConcentration), 1);

  // A success on the prompt's save ends the spell on that creature
  const promptCard = makeMessage({ id: "smprompt", type: "usage", author: gm, flags: { [MODULE_ID]: { turnPromptKey: "blindingSmite" } } });
  promptCard.getAssociatedItem = () => blindItem;
  promptCard.getAssociatedActivity = () => blindItem.system.activities[1];
  const promptSave = (total, card = promptCard) => {
    const roll = new D20Roll("1d20", {}, { target: 15 });
    roll._total = total;
    const save = makeMessage({ id: `smps${total}${card.id}`, type: "save", author: player, rolls: [roll], speaker: { actor: gob.id } });
    save.getOriginatingMessage = () => card;
    return save;
  };
  gobDeleted.length = 0;
  Hooks.callAll("createChatMessage", promptSave(9));
  await tick();
  check("a failed repeat save leaves Blinding Smite's effect", !gobDeleted.includes("blinded1"));
  const forgedCard = makeMessage({ id: "smpromptf", type: "usage", author: player, flags: { [MODULE_ID]: { turnPromptKey: "blindingSmite" } } });
  forgedCard.getAssociatedItem = () => blindItem;
  Hooks.callAll("createChatMessage", promptSave(19, forgedCard));
  await tick();
  check("a card a player wrote ends nothing", !gobDeleted.includes("blinded1"));
  await game.settings.set(MODULE_ID, "turnPromptsEndOnSave", false);
  Hooks.callAll("createChatMessage", promptSave(18));
  await tick();
  check("with the setting off a success ends nothing", !gobDeleted.includes("blinded1"));
  await game.settings.set(MODULE_ID, "turnPromptsEndOnSave", true);
  Hooks.callAll("createChatMessage", promptSave(17));
  await tick();
  check("a successful repeat save ends Blinding Smite's effect on that creature", gobDeleted.includes("blinded1"));

  check("lang: every outcome, Elemental Smite and marker text exists",
    ["placed", "noEffect", "saved", "savedEnded", "prone", "pushedProne", "effect", "stunned", "banished", "tooHealthy", "returned", "rerolled", "rerolledMoved", "rerolledEnded", "waiting"].every(key => getProperty(lang, `CROWLEYS_QOL.Smite.Outcome.${key}`))
    && ["crush", "escape", "fury", "surge"].every(key => getProperty(lang, `CROWLEYS_QOL.Smite.Elemental.${key}`))
    && ["Banished", "TooHealthy", "Waiting", "BanishedAfter", "GMBanished", "GMReturned", "Apply", "Undo"].every(key => getProperty(lang, `CROWLEYS_QOL.Smite.Banish.${key}`))
    && ["Free", "SaveOnly", "EndsConcentration", "ElementalPick", "ElementalNone", "NeedTarget", "NoDamage", "NotApplied", "NoChannel", "Cast", "CastOn", "Rolled",
      "Rolling", "Posted", "Waiting", "AreaPosted", "AreaRolled", "PickSpell", "Title", "Effect.stunned", "Effect.prone"].every(key => getProperty(lang, `CROWLEYS_QOL.Smite.${key}`)));
  check("lang: every new text exists", ["Smite.Use", "Smite.UseOne", "Smite.Outcome.pushedProne", "Smite.Banish.Apply", "Smite.Elemental.fury", "StrikeSpells.Use",
    "TurnPrompts.Text.Blinded", "TurnPrompts.Text.EnsnaredGroup", "Advantage.Why.EnsnaringLarge", "Settings.TurnPrompts.WrathfulSmite"]
    .every(key => getProperty(lang, `CROWLEYS_QOL.${key}`)));
  game.user.targets = new Set();
}

/* ---------- 31. Movement tracking: entering an area (1.2.0) ---------- */
{
  const { GROUPS, ADDED_CHOICES } = await load("scripts/settings.js");
  const { firstEntry, movePath, moveStamp } = await load("scripts/roll-mods/movement.js");
  const { gapAt, withinFeetAt } = await load("scripts/roll-mods/distance.js");
  const { MOVE_TURN_PROMPTS } = await load("scripts/roll-mods/turn-prompts.js");
  const ask = (action, data, user = player) => CONFIG.queries[`${MODULE_ID}.${action}`](data, { user });
  const tab = key => GROUPS.filter(group => group.keys.includes(key)).map(group => group.id).join();
  check("Entering an Area is on by default, in the Areas tab", registry.get(`${MODULE_ID}.turnPromptsOnEnter`)?.default === true && tab("turnPromptsOnEnter") === "areas");
  check("Web, Sleet Storm and Storm of Radiance are ticked once in older worlds",
    ADDED_CHOICES.some(b => b.flag === "movePromptsAdded" && b.setting === "turnPrompts" && b.keys.join() === "web,sleetStorm,stormOfRadiance")
    && MOVE_TURN_PROMPTS.every(key => registry.get(`${MODULE_ID}.turnPrompts`).default.includes(key)));

  // Path helpers
  const path = [{ x: 0 }, { x: 100 }, { x: 200 }, { x: 300 }, { x: 200 }, { x: 300 }];
  check("firstEntry finds the first square that is inside after one that isn't", firstEntry(path, spot => spot.x >= 300) === 3);
  check("firstEntry: starting inside and staying inside is no entry", firstEntry([{ x: 300 }, { x: 400 }], spot => spot.x >= 300) === -1);
  check("firstEntry: leaving and coming back counts", firstEntry([{ x: 300 }, { x: 200 }, { x: 300 }], spot => spot.x >= 300) === 2);
  check("movePath puts the start first", movePath({ origin: { x: 1 }, passed: { waypoints: [{ x: 2 }] } }).map(s => s.x).join() === "1,2");
  // Gridless scenes get points along each segment, so a straight walk through an area counts (test pass 1.2.0, R2)
  const gridlessToken = { parent: { grid: { isGridless: true, size: 100 } } };
  const straight = movePath({ origin: { x: 0, y: 0, elevation: 0 }, passed: { waypoints: [{ x: 400, y: 0, elevation: 0, action: "walk" }] } }, gridlessToken);
  check("a gridless walk gets a point every half grid space", straight.map(s => s.x).join() === "0,50,100,150,200,250,300,350,400" && straight[1].intermediate === true,
    straight.map(s => s.x).join());
  check("a straight gridless walk through an area enters it", firstEntry(straight, spot => spot.x >= 150 && spot.x <= 250) > 0);
  CONFIG.Token ??= {};
  CONFIG.Token.movement ??= { actions: {} };
  CONFIG.Token.movement.actions.blink = { teleport: true };
  const blinked = movePath({ origin: { x: 0, y: 0 }, passed: { waypoints: [{ x: 400, y: 0, action: "blink" }] } }, gridlessToken);
  check("a gridless teleport gets no points in between", blinked.length === 2);
  check("a square grid keeps Foundry's own squares", movePath({ origin: { x: 0, y: 0 }, passed: { waypoints: [{ x: 400, y: 0 }] } }, { parent: { grid: { isGridless: false, size: 100 } } }).length === 2);

  // A gridless scene of 100 px squares, 5 ft each
  const mscene = { id: "mv", documentName: "Scene", grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [], regions: [] };
  const place = (id, actor, x, y, disposition = -1) => {
    const t = flagged({ uuid: `Scene.mv.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: mscene, x, y, width: 1, height: 1, disposition, hidden: false, flags: {} });
    t._source = { x, y, width: 1, height: 1, _movementHistory: [] };
    t.testInsideRegion = (region, spot) => region.contains(spot);
    mscene.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };
  check("gapAt measures from a square on the path, not where the token stands", (() => {
    const a = place("ga", makeActor("mv-ga", "A"), 0, 0);
    const b = place("gb", makeActor("mv-gb", "B"), 500, 0);
    const near = gapAt(a, { x: 400, y: 0 }, b) === 0 && withinFeetAt(a, { x: 300, y: 0 }, b, 5);
    mscene.tokens.length = 0;
    return near && !withinFeetAt(a, { x: 0, y: 0 }, b, 15);
  })());

  const druid = makeActor("mv-druid", "Druid");
  const goblin = makeActor("mv-gob", "Goblin");
  druid.testUserPermission = user => user.isGM || user.id === "p1";
  const druidToken = place("druid", druid, 2000, 2000, 1);
  const gobToken = place("gob", goblin, 0, 0, -1);
  const moonUses = [];
  const moonSave = { id: "mvms", type: "save", save: { ability: new Set(["con"]), dc: { value: 13 } },
    async use(usage, dialog, message) { moonUses.push({ usage, message }); return { message: makeMessage({ id: `mvcard${moonUses.length}`, type: "usage" }) }; } };
  const moon = spell(druid, "moonbeam", [moonSave], 2);
  Object.assign(moon, { name: "Moonbeam" });
  concentrate(druid, moon);
  // The beam covers x 300 to 399
  mscene.regions.push({ flags: { dnd5e: { item: moon.uuid } }, tokens: new Set(), contains: spot => spot.x >= 300 && spot.x < 400 });

  const fighters = new Map([["mvG", { id: "mvG", token: gobToken, actor: goblin }], ["mvD", { id: "mvD", token: druidToken, actor: druid }]]);
  fighters.find = fn => [...fighters.values()].find(fn);
  const fight = { id: "mv-cb", started: true, round: 2, turn: 0, combatants: fighters, combatant: fighters.get("mvG"), turns: [...fighters.values()] };
  // Foundry's token.combatant reads only the combat this browser views, so it is left empty here
  for (const each of fighters.values()) Object.assign(each, { tokenId: each.token.id, sceneId: "mv", isDefeated: false, combatant: null });
  const otherFight = { id: "mv-other", started: true, round: 1, turn: 0, combatants: Object.assign(new Map(), { find: () => undefined }) };
  game.combats.push(otherFight, fight);

  let moveCount = 0;
  const move = (token, xs, { method = "dragging", recorded = true, before = token._source._movementHistory.length } = {}) => {
    const origin = { x: token._source.x, y: token._source.y, width: 1, height: 1 };
    const waypoints = xs.map(x => ({ x, y: origin.y, width: 1, height: 1, action: "walk" }));
    const id = `mvm${++moveCount}`;
    token._source.x = xs.at(-1);
    token._source._movementHistory = [...token._source._movementHistory.slice(0, before), origin, ...waypoints].map(w => ({ ...w, movementId: id }));
    Hooks.callAll("moveToken", token, { id, method, recorded, origin, passed: { waypoints }, history: { recorded: { waypoints: Array(before).fill({}) } } });
  };
  const undo = (token, length) => {
    token._source._movementHistory = token._source._movementHistory.slice(0, length);
    const origin = { x: token._source.x, y: 0 };
    token._source.x = token._source._movementHistory.at(-1)?.x ?? 0;
    Hooks.callAll("moveToken", token, { id: `mvu${++moveCount}`, method: "undo", recorded: false, origin, passed: { waypoints: [{ x: token._source.x, y: 0, action: "displace" }] } });
  };
  const settle = async () => { await tick(); messages.contents = [...messages.values()]; Hooks.callAll("createChatMessage", {}); };
  const entryNotes = () => [...messages.values()].filter(m => m.flags?.[MODULE_ID]?.turnPrompt?.timing === "enter" && m.flags[MODULE_ID].turnPrompt.combat === "mv-cb");

  move(gobToken, [100, 200, 300]);
  await settle();
  const first = entryNotes()[0];
  const firstData = first?.flags[MODULE_ID].turnPrompt;
  check("walking into Moonbeam whispers a prompt to the GM and the caster's player",
    entryNotes().length === 1 && first.whisper.includes("gm") && first.whisper.includes("p1") && firstData.key === "moonbeam"
    && first.content.includes("Goblin moved into Druid's Moonbeam.") && firstData.targets[0] === gobToken.uuid && firstData.combatantId === "mvG", first?.content);
  check("the prompt remembers the move, for an undo",
    first?.flags[MODULE_ID].moved?.token === gobToken.uuid && first.flags[MODULE_ID].moved.before === 0 && first.flags[MODULE_ID].moved.flag === "turnPrompt");

  move(gobToken, [200, 300]);
  await settle();
  check("entering again on the same turn prompts nothing new", entryNotes().length === 1);

  undo(gobToken, 4);
  await settle();
  check("undoing a later move leaves the earlier prompt", !first.flags[MODULE_ID].moved.takenBack && !firstData.done);

  undo(gobToken, 0);
  await settle();
  check("undoing the move that entered takes its prompt back",
    first.flags[MODULE_ID].moved.takenBack === true && first.flags[MODULE_ID].turnPrompt.done === true
    && first.content.includes("<s>") && first.content.includes("Taken back: Goblin's move was undone."), first.content);
  check("a taken-back prompt can't be pressed", (await ask("turnPrompt", { messageId: first.id })) === false && moonUses.length === 0);

  move(gobToken, [100, 200, 300]);
  await settle();
  const second = entryNotes().find(m => m !== first);
  check("walking in again after the undo prompts again", entryNotes().length === 2 && !!second);
  // Dragged back out by hand: it really moved, so the prompt stays
  move(gobToken, [200]);
  await settle();
  check("dragging back out by hand keeps the prompt", !second.flags[MODULE_ID].moved.takenBack);

  // Pressing it: the existing turnPrompt handler runs it
  check("the entry prompt's press posts the save card for the creature",
    (await ask("turnPrompt", { messageId: second.id })) === true && moonUses[0]?.message.data.system.targets[0]?.token === gobToken.uuid);
  undo(gobToken, 0);
  await settle();
  check("undoing after the press only notes it", second.flags[MODULE_ID].moved.takenBack === true && second.content.includes("was undone after this prompt was run"));

  const forged = makeMessage({ id: "mv-forged", author: player, whisper: ["gm", "p1"], flags: { [MODULE_ID]: { turnPrompt: { ...firstData, done: false } } } });
  check("an entry prompt a player wrote is refused", (await ask("turnPrompt", { messageId: forged.id })) === false && moonUses.length === 1);
  const offNote = makeMessage({ id: "mv-off", author: gm, whisper: ["gm", "p1"], flags: { [MODULE_ID]: { turnPrompt: { ...firstData, done: false } } } });
  await game.settings.set(MODULE_ID, "turnPromptsOnEnter", false);
  check("an entry prompt is refused while Entering an Area is off", (await ask("turnPrompt", { messageId: offNote.id })) === false && moonUses.length === 1);

  // Off, not recorded, legacy rules, a player's browser: nothing
  const count = () => entryNotes().length;
  let had = count();
  gobToken._source.x = 0;
  move(gobToken, [300]);
  await settle();
  check("with the setting off, entering prompts nothing", count() === had);
  await game.settings.set(MODULE_ID, "turnPromptsOnEnter", true);
  fight.round = 3;
  gobToken._source.x = 0;
  move(gobToken, [300], { recorded: false });
  await settle();
  check("a move Foundry didn't record (no started combat) prompts nothing", count() === had);
  fight.started = false;
  gobToken._source.x = 0;
  move(gobToken, [300]);
  await settle();
  fight.started = true;
  check("a combat that hasn't started prompts nothing", count() === had);
  fighters.get("mvG").sceneId = "elsewhere";
  gobToken._source.x = 0;
  move(gobToken, [300]);
  await settle();
  fighters.get("mvG").sceneId = "mv";
  check("a combatant on another scene with the same token id doesn't count", count() === had);
  gm.isSelf = false;
  gobToken._source.x = 0;
  move(gobToken, [300]);
  await settle();
  gm.isSelf = true;
  check("only the active GM's browser posts", count() === had);
  store.set("dnd5e.rulesVersion", "legacy");
  Hooks.callAll("updateSetting", { key: "dnd5e.rulesVersion" });
  gobToken._source.x = 0;
  move(gobToken, [300]);
  await settle();
  store.delete("dnd5e.rulesVersion");
  Hooks.callAll("updateSetting", { key: "dnd5e.rulesVersion" });
  check("2014 rules: entering prompts nothing", count() === had);

  // A new turn: entering counts again, and the creature's own turn end then skips Moonbeam
  fight.round = 4;
  gobToken._source.x = 0;
  move(gobToken, [300]);
  await settle();
  check("a new turn's entry prompts again", count() === had + 1);
  had = count();
  const before = created.length;
  fight.turn = 1;
  fight.combatant = fighters.get("mvD");
  Hooks.callAll("combatTurnChange", fight, { round: 4, turn: 0, combatantId: "mvG" }, { round: 4, turn: 1, combatantId: "mvD" });
  await settle();
  const ends = created.slice(before).map(d => d.flags?.[MODULE_ID]?.turnPrompt).filter(p => p?.key === "moonbeam" && p.timing === "turnEnd");
  check("Moonbeam's save is once per turn: no turn-end prompt after entering on that turn", ends.length === 0, JSON.stringify(ends));
  fight.turn = 0;
  fight.combatant = fighters.get("mvG");

  // Concentration gone: the leftover region prompts nothing
  const held = druid.concentration;
  druid.concentration = { effects: new Set() };
  fight.round = 5;
  gobToken._source.x = 0;
  move(gobToken, [300]);
  await settle();
  druid.concentration = held;
  check("a region whose caster stopped concentrating prompts nothing", count() === had);

  // Spirit Guardians: walking into the 15 ft, and the caster walking up to creatures
  const cleric = makeActor("mv-cleric", "Cleric");
  const clericToken = place("cleric", cleric, 1000, 0, 1);
  fighters.set("mvC", { id: "mvC", token: clericToken, actor: cleric, tokenId: "cleric", sceneId: "mv", isDefeated: false });
  const guardians = spell(cleric, "spirit-guardians", [{ id: "mvsg", type: "save" }], 3);
  Object.assign(guardians, { name: "Spirit Guardians" });
  concentrate(cleric, guardians);
  const guardNotes = () => [...messages.values()].filter(m => m.flags?.[MODULE_ID]?.turnPrompt?.key === "spiritGuardians" && m.flags[MODULE_ID].turnPrompt.timing === "enter");
  fight.round = 6;
  gobToken._source.x = 400;
  move(gobToken, [500, 600, 700]);
  await settle();
  check("walking into Spirit Guardians' 15 ft prompts", guardNotes().length === 1 && guardNotes()[0].content.includes("Goblin moved into Cleric's Spirit Guardians."), guardNotes()[0]?.content);
  const ally = place("ally", makeActor("mv-ally", "Ally"), 1800, 0, 1);
  const orc = place("orc", makeActor("mv-orc", "Orc"), 1800, 100, -1);
  fight.round = 7;
  move(clericToken, [1200, 1400, 1600]);
  await settle();
  const reached = guardNotes().filter(m => m.content.includes("moved Spirit Guardians onto"));
  check("the caster walking up to a creature prompts for it, not for the caster's side",
    reached.length === 1 && reached[0].content.includes("Cleric moved Spirit Guardians onto Orc.") && reached[0].flags[MODULE_ID].turnPrompt.targets[0] === orc.uuid
    && !guardNotes().some(m => m.flags[MODULE_ID].turnPrompt.targets.includes(ally.uuid)), reached.map(m => m.content).join(" | "));
  // Several creatures reached in one move: one prompt for all of them (test pass 1.2.0, N2)
  const kobold = place("kobold", makeActor("mv-kobold", "Kobold"), 1800, -100, -1);
  fight.round = 8;
  clericToken._source.x = 1000;
  const reachedBefore = reached.length;
  move(clericToken, [1200, 1400, 1600]);
  await settle();
  const reachedNow = guardNotes().filter(m => m.content.includes("moved Spirit Guardians onto")).slice(reachedBefore);
  check("a caster reaching two creatures in one move gets one prompt naming both",
    reachedNow.length === 1 && reachedNow[0].flags[MODULE_ID].turnPrompt.targets.length === 2
    && [orc.uuid, kobold.uuid].every(uuid => reachedNow[0].flags[MODULE_ID].turnPrompt.targets.includes(uuid)), reachedNow.map(m => m.content).join(" | "));

  // Wall of Fire: entry means the wall, not the 10 ft band
  const mage = makeActor("mv-mage", "Mage");
  place("mage", mage, 3000, 3000, 1);
  const wall = spell(mage, "wall-of-fire", [{ id: "mvwf", type: "damage" }], 4);
  concentrate(mage, wall);
  mscene.regions.push({ flags: { dnd5e: { item: wall.uuid } }, tokens: new Set(), contains: spot => spot.y >= 900 && spot.y < 1000 });
  const wallNotes = () => [...messages.values()].filter(m => m.flags?.[MODULE_ID]?.turnPrompt?.key === "wallOfFire");
  fight.round = 8;
  Object.assign(gobToken._source, { x: 0, y: 700 });
  const walk = (token, spots) => {
    const origin = { x: token._source.x, y: token._source.y, width: 1, height: 1 };
    const waypoints = spots.map(([x, y]) => ({ x, y, width: 1, height: 1, action: "walk" }));
    Object.assign(token._source, { x: spots.at(-1)[0], y: spots.at(-1)[1] });
    Hooks.callAll("moveToken", token, { id: `mvm${++moveCount}`, method: "dragging", recorded: true, origin, passed: { waypoints }, history: { recorded: { waypoints: [] } } });
  };
  walk(gobToken, [[0, 800]]);
  await settle();
  check("Wall of Fire: coming within 10 ft prompts nothing", wallNotes().length === 0);
  walk(gobToken, [[0, 900]]);
  await settle();
  check("Wall of Fire: stepping into the wall prompts", wallNotes().length === 1);

  // A push (displace) into an area still counts: a creature pushed in has entered it
  fight.round = 9;
  Object.assign(gobToken._source, { x: 0, y: 0 });
  const pushed = { id: `mvm${++moveCount}`, method: "api", recorded: true, origin: { x: 0, y: 0 }, passed: { waypoints: [{ x: 300, y: 0, action: "displace" }] }, history: { recorded: { waypoints: [] } } };
  gobToken._source.x = 300;
  had = count();
  Hooks.callAll("moveToken", gobToken, pushed);
  await settle();
  check("a creature pushed into Moonbeam gets the prompt", count() === had + 1);

  check("moveStamp keys on the combatant whose turn it is", moveStamp(gobToken, pushed, fight).combatantId === "mvG");
  const gridded = { getOccupiedGridSpaceOffsets: data => [data] , _source: { x: 5, y: 6, elevation: 30, width: 1, height: 1, depth: 1, level: "L1" }, parent: null };
  const seen = [];
  gridded.parent = { grid: { isGridless: false, getCenterPoint: o => o, measurePath: () => ({ distance: 0 }) } };
  gridded.getOccupiedGridSpaceOffsets = data => { seen.push(data); return [data]; };
  const other = { parent: gridded.parent, _source: { x: 0, y: 0 }, getOccupiedGridSpaceOffsets: data => [data] };
  gapAt(gridded, { x: 100, y: 200 }, other);
  check("gapAt keeps the saved elevation, depth and level when the spot leaves them out",
    seen[0]?.x === 100 && seen[0].y === 200 && seen[0].elevation === 30 && seen[0].depth === 1 && seen[0].level === "L1", JSON.stringify(seen[0]));
  game.combats.splice(game.combats.indexOf(otherFight), 1);
  game.combats.splice(game.combats.indexOf(fight), 1);
  check("lang: the movement texts exist", ["TurnPrompts.Text.Entered", "TurnPrompts.Text.Reached", "Movement.Undone", "Movement.UndoneAfter", "Settings.TurnPromptsOnEnter.Name",
    "Settings.TurnPrompts.Web", "Settings.TurnPrompts.SleetStorm", "Settings.TurnPrompts.StormOfRadiance"].every(key => getProperty(lang, `CROWLEYS_QOL.${key}`)));
}

/* ---------- 32. Prompt rows from other books (1.2.2) ---------- */
{
  const { findSources, promptActivity, BOOK_TURN_PROMPTS } = await load("scripts/roll-mods/turn-prompts.js");
  const { ADDED_CHOICES } = await load("scripts/settings.js");
  const lookup = key => getProperty(lang, `CROWLEYS_QOL.${key}`);
  check("the nine book rows and two drop rows are ticked once in older worlds",
    BOOK_TURN_PROMPTS.length === 9
    && ADDED_CHOICES.some(b => b.flag === "bookPromptsAdded" && b.setting === "turnPrompts" && b.keys === BOOK_TURN_PROMPTS)
    && ADDED_CHOICES.some(b => b.flag === "bookDropPromptsAdded" && b.setting === "dropPrompts" && b.keys.join() === "strengthOfTheGrave,unholyResuscitation"));
  check("lang: every book row has a setting name",
    BOOK_TURN_PROMPTS.every(key => lookup(`Settings.TurnPrompts.${key[0].toUpperCase()}${key.slice(1)}`))
    && lookup("Settings.DropPrompts.StrengthOfTheGrave") && lookup("Settings.DropPrompts.UnholyResuscitation"));
  check("lang: the book rows' texts exist, with group forms",
    ["Festering", "FesteringSave", "Doubting", "Hampered", "Caustic"].every(k => lookup(`TurnPrompts.Text.${k}`) && lookup(`TurnPrompts.Text.${k}Group`))
    && lookup("TurnPrompts.Text.ElementalSuffusion") && lookup("DropPrompts.Text.StrengthOfTheGrave") && lookup("DropPrompts.Text.UnholyResuscitation"));

  // "Special" activation counts as the later-turn activity, after the empty one
  const festering = [{ id: "cast", type: "save", activation: { type: "action" } }, { id: "dmg", type: "damage", activation: { type: "special" } }, { id: "rep", type: "save", activation: { type: "special" } }];
  check("Festering Blast: the repeat save is prompted by trigger, the ongoing damage by type",
    promptActivity({ system: { activities: festering } }, "save", { trigger: true })?.id === "rep"
    && promptActivity({ system: { activities: festering } }, "damage")?.id === "dmg"
    && promptActivity({ system: { activities: festering } }, "save")?.id === "cast");
  check("an empty activation type still wins over special",
    promptActivity({ system: { activities: [{ id: "s", type: "save", activation: { type: "special" } }, { id: "e", type: "save", activation: { type: "" } }] } }, "save", { trigger: true })?.id === "e");
  check("Elemental Suffusion prompts its Per Turn Save, not the Cast and Save",
    promptActivity({ system: { activities: [{ id: "c", type: "save", activation: { type: "action" } }, { id: "p", type: "save", activation: { type: "special" } }] } }, "save", { trigger: true })?.id === "p");

  // Grave Ground: only the caster's enemies
  const scn = { grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [], regions: [] };
  const place = (id, actor, disposition, x = 0) => {
    const t = flagged({ uuid: `Scene.s32.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scn, x, y: 0, width: 1, height: 1, disposition, hidden: false, flags: {} });
    t._source = { x, y: 0, width: 1, height: 1 };
    scn.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };
  const necro = makeActor("gg-necro", "Necromancer");
  place("necro", necro, 1);
  const friend = place("friend", makeActor("gg-friend", "Skeleton"), 1, 100);
  const foe = place("foe", makeActor("gg-foe", "Bandit"), -1, 100);
  const spell = makeItem(necro, "grave-ground", { activities: [{ id: "gs", type: "save" }] });
  Object.assign(spell, { type: "spell", documentName: "Item", name: "Grave Ground" });
  spell.system.level = 5;
  docs.set(spell.uuid, spell);
  necro.items = Object.assign([spell], { get: id => (id === spell.id ? spell : undefined) });
  necro.concentration = { effects: new Set([flagged({ flags: { dnd5e: { item: { id: spell.id }, scaling: 0 } } })]) };
  scn.regions.push({ flags: { dnd5e: { item: spell.uuid } }, tokens: new Set([friend, foe]), polygons: [] });
  const ground = { identifier: "grave-ground", find: "region", foes: true };
  check("Grave Ground: a hostile creature in the region is found", findSources(ground, foe, foe.actor).some(f => f.item === spell));
  check("Grave Ground: a creature on the caster's side is not", findSources(ground, friend, friend.actor).length === 0);
  check("a row without foes finds the caster's side too", findSources({ identifier: "grave-ground", find: "region" }, friend, friend.actor).length === 1);

  // Cacophonic Shield: within 10 ft of the concentrating caster, not on the caster's side
  const bard = makeActor("cs-bard", "Bard");
  place("bard", bard, 1, 5000);
  const farFoe = place("farfoe", makeActor("cs-far", "Far Bandit"), -1, 5100);
  const farFriend = place("farfriend", makeActor("cs-friend", "Far Ally"), 1, 5100);
  const shield = makeItem(bard, "cacophonic-shield", { activities: [{ id: "cs", type: "save" }] });
  Object.assign(shield, { type: "spell", documentName: "Item", name: "Cacophonic Shield" });
  docs.set(shield.uuid, shield);
  bard.items = Object.assign([shield], { get: id => (id === shield.id ? shield : undefined) });
  bard.concentration = { effects: new Set([flagged({ flags: { dnd5e: { item: { id: shield.id }, scaling: 0 } } })]) };
  const emanation = { identifier: "cacophonic-shield", find: "emanation", feet: 10 };
  check("Cacophonic Shield: a hostile creature within 10 ft is found", findSources(emanation, farFoe, farFoe.actor).some(f => f.item === shield));
  check("Cacophonic Shield: a creature on the caster's side is not", findSources(emanation, farFriend, farFriend.actor).length === 0);
}

/* ---------- 27. Dice and damage rows (1.2.3) ---------- */
{
  const { damageDiceReasons } = await load("scripts/roll-mods/damage-dice.js");
  const { polarStrikes, pullOfDeath, arcaneJolt, lightningLauncher, giantsMight, geniesWrath, strikeInfo } = await load("scripts/roll-mods/modifiers/strike-dice.js");
  const { spiritShroud } = await load("scripts/roll-mods/modifiers/mark-and-hex.js");
  const { GROUPS } = await load("scripts/settings.js");
  const keys = [
    "polarStrikesEnabled", "pullOfDeathEnabled", "arcaneJoltEnabled", "lightningLauncherEnabled", "giantsMightEnabled", "geniesWrathEnabled",
    "spiritShroudEnabled", "alchemicalSavantEnabled", "guidedPrecisionEnabled", "arcaneFirearmEnabled", "arcaneOverloadEnabled",
    "bitingColdEnabled", "arcaneNecrosisEnabled", "overwhelmingNecrosisEnabled", "searingSpellfireEnabled", "deathTouchEnabled"
  ];
  check("the 16 1.2.3 settings are registered and each sits in one settings tab",
    keys.every(key => registry.has(`${MODULE_ID}.${key}`) && GROUPS.filter(group => group.keys.includes(key)).length === 1));
  const tab = key => GROUPS.find(group => group.keys.includes(key))?.id;
  check("they sit in the Artificer, Ranger, Cleric, Fighter, Warlock, Wizard, Spells and Feats tabs",
    tab("arcaneJoltEnabled") === "artificer" && tab("guidedPrecisionEnabled") === "artificer" && tab("polarStrikesEnabled") === "ranger"
    && tab("pullOfDeathEnabled") === "clericDruid" && tab("giantsMightEnabled") === "fighter" && tab("geniesWrathEnabled") === "warlock"
    && tab("overwhelmingNecrosisEnabled") === "wizard" && tab("spiritShroudEnabled") === "spells" && tab("deathTouchEnabled") === "feats");
  const missing = [
    ...["BitingCold", "ArcaneNecrosis", "OverwhelmingNecrosis", "SearingSpellfire", "DeathTouch", "AlchemicalSavant", "GuidedPrecision", "ArcaneFirearm", "ArcaneOverload"]
      .flatMap(name => ["Chip", "Why"].map(kind => `DamageDice.${name}.${kind}`)),
    ...["polarStrikes", "pullOfDeath", "arcaneJolt", "lightningLauncher", "giantsMight", "geniesWrath"].map(name => `StrikeDice.${name}.Name`),
    ...["Pick", "Confirm", "Legend", "Label", "None", "dao", "djinni", "efreeti", "marid"].map(name => `StrikeDice.geniesWrath.Patron.${name}`),
    ...["Use", "Used", "Pick", "Confirm"].map(name => `SpiritShroud.${name}`),
    ...keys.flatMap(key => ["Name", "Hint"].map(kind => `Settings.${key.capitalize()}.${kind}`)),
    "SettingsMenu.Groups.artificer"
  ].filter(key => getProperty(lang, `CROWLEYS_QOL.${key}`) === undefined);
  check("every 1.2.3 text exists", !missing.length, missing.join());

  const feature = (actor, identifier, extra = {}) => {
    const item = makeItem(actor, identifier, extra);
    Object.assign(item, { documentName: "Item", type: "feat", isOwner: true, update: async () => {} });
    docs.set(item.uuid, item);
    return item;
  };
  const target = (id, hp, max) => {
    const actor = makeActor(id, id);
    actor.system.attributes.hp = { value: hp, max };
    const token = { documentName: "Token", id, uuid: `Scene.d123.Token.${id}`, name: id, actor };
    token.document = token;
    docs.set(token.uuid, token);
    return token;
  };
  const hit = (weapon, { type = "slashing", spell = false, foe, item } = {}) => {
    const m = makeMessage({ id: `d123-${++itemCount}`, type: "damage", rolls: [new DamageRoll("1d8", {}, { type })], speaker: { actor: "d123" },
      system: { targets: foe ? [{ token: foe.uuid, actor: foe.actor.uuid }] : [] } });
    m.getAssociatedItem = () => item ?? weapon;
    m.getAssociatedActivity = () => ({ type: spell ? "save" : "attack" });
    return { message: m, roll: m.rolls[0] };
  };
  const sword = (extra = {}) => ({ type: "weapon", name: "Sword", identifier: "sword", system: { properties: new Set(), magicalBonus: 0, ...extra } });
  const spellItem = (extra = {}) => ({ type: "spell", name: "Spell", identifier: "spell", system: { level: 1, school: "evo", classIdentifier: "wizard", ...extra } });

  // Strike dice: where each row finds its dice
  const walker = makeActor("d123", "Winter Walker");
  walker.system.attributes.prof = 3;
  walker.getRollData = () => ({ scale: { "frigid-explorer": { die: { formula: "1d4" } }, "circle-of-mortality": { "death-die": { formula: "1d6" } }, "arcane-jolt": { dice: { formula: "2d6" } }, "rune-knight": { die: { formula: "1d8" } } } });
  feature(walker, "frigid-explorer");
  check("Polar Strikes reads the Winter Walker's die", strikeInfo(walker, "polarStrikes")?.dice === "1d4", JSON.stringify(strikeInfo(walker, "polarStrikes")));
  feature(walker, "circle-of-mortality");
  check("Pull of Death reads the Grave cleric's die", strikeInfo(walker, "pullOfDeath")?.dice === "1d6");
  const jolt = feature(walker, "arcane-jolt", { uses: { value: 2, max: 2, spent: 0 }, activities: [{ id: "j1", type: "damage", damage: { parts: [{ number: 2, denomination: 6, custom: { enabled: true, formula: "@scale.arcane-jolt.dice" } }] }, consumption: { targets: [{ type: "itemUses", value: "1", target: "" }] } }] });
  const joltInfo = strikeInfo(walker, "arcaneJolt");
  check("Arcane Jolt reads its dice and spends the item's use", joltInfo?.dice === "2d6" && joltInfo.holder?.holder === jolt, JSON.stringify(joltInfo?.dice));
  feature(walker, "lightning-launcher", { activities: [{ id: "l1", type: "damage", damage: { parts: [{ number: 1, denomination: 6, custom: { enabled: false } }] } }] });
  check("Lightning Launcher reads its Extra Damage activity", strikeInfo(walker, "lightningLauncher")?.dice === "1d6");
  const might = feature(walker, "giants-might");
  check("Giant's Might reads the Rune Knight's die", strikeInfo(walker, "giantsMight")?.dice === "1d8");
  feature(walker, "genies-wrath");
  const wrath = strikeInfo(walker, "geniesWrath");
  check("Genie's Wrath is the proficiency bonus, rolled as @prof", wrath?.dice === "3" && wrath.formula === "@prof", JSON.stringify(wrath));

  // Buttons
  const hurt = target("hurt", 5, 20);
  const whole = target("whole", 20, 20);
  check("Polar Strikes shows on a weapon hit", !!polarStrikes.findSource(walker, hit(sword(), { foe: hurt })));
  check("Polar Strikes hides under a spell", polarStrikes.findSource(walker, hit(null, { spell: true, item: spellItem() })) === null);
  check("Pull of Death shows against a creature missing hit points", !!pullOfDeath.findSource(walker, hit(sword(), { foe: hurt })));
  check("Pull of Death hides against a creature at full hit points", pullOfDeath.findSource(walker, hit(sword(), { foe: whole })) === null);
  check("Pull of Death covers a spell's damage", !!pullOfDeath.findSource(walker, hit(null, { spell: true, item: spellItem(), foe: hurt })));
  const healing = hit(null, { spell: true, item: spellItem(), foe: hurt });
  healing.message.rolls[0].options.type = "healing";
  check("Pull of Death skips a healing spell", pullOfDeath.findSource(walker, healing) === null);
  check("Arcane Jolt hides with a plain weapon", arcaneJolt.findSource(walker, hit(sword(), { foe: hurt })) === null);
  check("Arcane Jolt shows with a magic weapon and a use left", !!arcaneJolt.findSource(walker, hit(sword({ properties: new Set(["mgc"]) }), { foe: hurt })));
  check("Arcane Jolt shows with a weapon bonus", !!arcaneJolt.findSource(walker, hit(sword({ magicalBonus: 1 }), { foe: hurt })));
  jolt.system.uses.value = 0;
  check("Arcane Jolt hides with no use left", arcaneJolt.findSource(walker, hit(sword({ properties: new Set(["mgc"]) }), { foe: hurt })) === null);
  jolt.system.uses.value = 2;
  const launcher = { ...sword(), name: "Launcher", identifier: "lightning-launcher" };
  check("Lightning Launcher shows only for its own weapon", !!lightningLauncher.findSource(walker, hit(launcher, { foe: hurt })) && lightningLauncher.findSource(walker, hit(sword(), { foe: hurt })) === null);
  check("Giant's Might hides while its effect is off", giantsMight.findSource(walker, hit(sword(), { foe: hurt })) === null);
  walker.effects = [{ disabled: false, origin: `${might.uuid}.Activity.x`, system: {} }];
  check("Giant's Might shows while an effect of the feature is on", !!giantsMight.findSource(walker, hit(sword(), { foe: hurt })));
  walker.effects = [];
  check("Giant's Might and Genie's Wrath register for both rules", giantsMight.rules.length === 2 && geniesWrath.rules.length === 2 && polarStrikes.rules.length === 1);
  check("Genie's Wrath shows on an attack hit", !!geniesWrath.findSource(walker, hit(sword(), { foe: hurt })));
  check("Genie's Wrath shows on a spell attack hit", !!geniesWrath.findSource(walker, hit(null, { foe: hurt, item: spellItem() })));  await game.settings.set(MODULE_ID, "geniesWrathEnabled", false);
  check("Genie's Wrath's setting turns it off", !geniesWrath.enabled());
  await game.settings.set(MODULE_ID, "geniesWrathEnabled", true);

  // Spirit Shroud
  const caster = makeActor("d123s", "Shrouded");
  const shroud = feature(caster, "spirit-shroud");
  shroud.type = "spell";
  shroud.system.level = 3;
  shroud.identifier = "spirit-shroud";
  caster.concentration = { items: new Set([shroud]), effects: new Set([{ origin: shroud.uuid, getFlag: (scope, key) => (key === "scaling" ? 2 : undefined) }]) };
  const shroudHit = hit(sword(), { foe: hurt });
  const shroudSource = spiritShroud.findSource(caster, shroudHit);
  check("Spirit Shroud adds one d8 per two slot levels above 3rd", shroudSource?.label?.includes("2d8"), JSON.stringify(shroudSource?.label));
  // dnd5e 6.1.1 stores the slot increase as a plain number (a 7th-level cast is 4)
  caster.concentration = { items: new Set([shroud]), effects: new Set([{ origin: shroud.uuid, getFlag: (scope, key) => (key === "scaling" ? 4 : undefined) }]) };
  check("Spirit Shroud reads a 7th-level cast as 3d8", spiritShroud.findSource(caster, shroudHit)?.label?.includes("3d8"));
  caster.concentration = { items: new Set(), effects: new Set() };
  check("Spirit Shroud needs concentration", spiritShroud.findSource(caster, shroudHit) === null);

  // Damage parts and ignored resistance
  const roller = makeActor("d123r", "Roller");
  roller.system.abilities = { int: { mod: 4 } };
  roller.system.attributes.prof = 3;
  const config = (item, type = "fire", actor = roller) => ({ subject: { actor, item, getActionType: () => "rsak" }, rolls: [{ parts: ["1d10"], data: {}, options: { type } }] });
  const reasonsOf = (item, type, origin = "d123-cast") => damageDiceReasons(config(item, type), { data: { system: { origin } } });
  const find = (list, key) => list.find(reason => reason.key === key);

  feature(roller, "alchemical-savant");
  const savant = find(reasonsOf(spellItem(), "fire"), "alchemicalSavant");
  check("Alchemical Savant adds the Intelligence modifier to a fire spell", savant?.part === "4" && savant.bonus === 4 && savant.who === "dice", JSON.stringify(savant));
  check("Alchemical Savant leaves out lightning", !find(reasonsOf(spellItem(), "lightning"), "alchemicalSavant"));
  check("Alchemical Savant covers a healing roll", !!find(reasonsOf(spellItem(), "healing"), "alchemicalSavant"));
  roller.system.abilities.int.mod = -1;
  check("Alchemical Savant is at least +1", find(reasonsOf(spellItem(), "fire"), "alchemicalSavant")?.part === "1");
  roller.system.abilities.int.mod = 4;

  const precision = feature(roller, "guided-precision", { uses: { value: 1, max: 1, spent: 0 } });
  const guided = find(reasonsOf(spellItem(), "fire"), "guidedPrecision");
  check("Guided Precision adds the Intelligence modifier and names the use to spend", guided?.part === "@abilities.int.mod" && guided.spend === precision.uuid, JSON.stringify(guided));
  check("Guided Precision skips a healing roll", !find(reasonsOf(spellItem(), "healing"), "guidedPrecision"));
  precision.system.uses.value = 0;
  check("Guided Precision is gone once the turn's use is spent", !find(reasonsOf(spellItem(), "fire"), "guidedPrecision"));
  precision.system.uses.value = 1;

  feature(roller, "arcane-firearm");
  check("Arcane Firearm adds 1d8 to an Artificer spell", find(reasonsOf(spellItem({ classIdentifier: "artificer" }), "fire"), "arcaneFirearm")?.part === "1d8");
  check("Arcane Firearm skips other classes' spells", !find(reasonsOf(spellItem({ classIdentifier: "wizard" }), "fire"), "arcaneFirearm"));

  const overload = feature(roller, "arcane-overload", { uses: { value: 1, max: 1, spent: 0 } });
  const surge = find(reasonsOf(spellItem(), "fire"), "arcaneOverload");
  check("Arcane Overload adds the proficiency bonus to an Evocation spell and names the use", surge?.part === "@prof" && surge.bonus === 3 && surge.spend === overload.uuid, JSON.stringify(surge));
  check("Arcane Overload skips other schools", !find(reasonsOf(spellItem({ school: "abj" }), "fire"), "arcaneOverload"));

  // Ignore Resistance
  const cold = makeActor("d123c", "Winter");
  feature(cold, "frigid-explorer");
  const damageOf = (actor, item, type) => damageDiceReasons({ subject: { actor, item, getActionType: () => "mwak" }, rolls: [{ parts: [], data: {}, options: { type } }] }, { data: { system: {} } });
  const biting = find(damageOf(cold, sword(), "cold"), "bitingCold");
  check("Biting Cold tags a weapon's Cold damage as ignoring resistance", biting?.resist === true && biting.damageType === "cold" && !biting.dice, JSON.stringify(biting));
  check("Biting Cold leaves other types alone", !find(damageOf(cold, sword(), "fire"), "bitingCold"));
  check("Biting Cold covers Ranger spells, not Wizard ones",
    !!find(damageOf(cold, spellItem({ classIdentifier: "ranger" }), "cold"), "bitingCold") && !find(damageOf(cold, spellItem({ classIdentifier: "wizard" }), "cold"), "bitingCold"));
  await game.settings.set(MODULE_ID, "bitingColdEnabled", false);
  check("Biting Cold's setting turns it off", !find(damageOf(cold, sword(), "cold"), "bitingCold"));
  await game.settings.set(MODULE_ID, "bitingColdEnabled", true);

  const necro = makeActor("d123n", "Necromancer");
  feature(necro, "grave-power");
  feature(necro, "touch-of-death");
  feature(necro, "spellfire-adept");
  check("Overwhelming Necrosis covers Wizard spells, not weapons", !!find(damageOf(necro, spellItem(), "necrotic"), "overwhelmingNecrosis") && !find(damageOf(necro, sword(), "necrotic"), "overwhelmingNecrosis"));
  check("Death Touch covers Chill Touch only", !!find(damageOf(necro, { ...spellItem(), identifier: "chill-touch" }, "necrotic"), "deathTouch") && !find(damageOf(necro, spellItem(), "necrotic"), "deathTouch"));
  check("Searing Spellfire covers any radiant damage", !!find(damageOf(necro, spellItem(), "radiant"), "searingSpellfire") && !find(damageOf(necro, spellItem(), "fire"), "searingSpellfire"));

  // A die a feature adds (Polar Strikes) ignores resistance too
  const { inheritFeatureResist } = await load("scripts/roll-mods/damage-dice.js");
  const ignores = roll => (roll.options.properties ?? []).includes(`${MODULE_ID}-ignoreResistance`);
  const polar = new DamageRoll("1d4", {}, { type: "cold" });
  inheritFeatureResist(cold, polar);
  check("an added cold die ignores resistance for a Biting Cold ranger", ignores(polar));
  const fireDie = new DamageRoll("1d4", {}, { type: "fire" });
  inheritFeatureResist(cold, fireDie);
  check("an added die of another type doesn't", !ignores(fireDie));
  const plainDie = new DamageRoll("1d4", {}, { type: "cold" });
  inheritFeatureResist(makeActor("d123p", "Plain"), plainDie);
  check("an actor without the feature gets nothing", !ignores(plainDie));
  const radiantDie = new DamageRoll("1d8", {}, { type: "radiant" });
  inheritFeatureResist(necro, radiantDie);
  check("a Spellfire Adept's added radiant die ignores resistance", ignores(radiantDie));

  // Spending the use after the roll
  let spent = 0;
  precision.system.uses = { value: 1, max: 1, spent: 0 };
  precision.update = async data => { spent = data["system.uses.spent"]; };
  Hooks.callAll("dnd5e.rollDamageV2", [{ options: { [MODULE_ID]: { reasons: [{ key: "guidedPrecision", spend: precision.uuid }] } } }]);
  await tick();
  check("a rolled damage roll spends the feature's use", spent === 1, String(spent));
  spent = 0;
  Hooks.callAll("dnd5e.rollDamageV2", [{ options: { [MODULE_ID]: { reasons: [{ key: "guidedPrecision", spend: precision.uuid, off: true }] } } }]);
  await tick();
  check("a tag switched off spends nothing", spent === 0);
}

/* ---------- 1.2.4: tags and hit riders ---------- */
{
  const { TAG_RULES, CONDITION_RULES } = await load("scripts/roll-mods/advantage.js");
  const { ADDED_CHOICES, GROUPS } = await load("scripts/settings.js");
  const { keepsDie } = await load("scripts/roll-mods/modifiers/bardic-inspiration.js");
  const { STRIKES } = await load("scripts/roll-mods/modifiers/cunning-strike.js");
  const { wailsFromTheGrave } = await load("scripts/roll-mods/modifiers/wails-from-the-grave.js");
  const { flusteringStrike } = await load("scripts/roll-mods/modifiers/flustering-strike.js");

  const keys = ["unfailingInspirationEnabled", "strikeFearEnabled", "wailsFromTheGraveEnabled", "flusteringStrikeEnabled"];
  check("the four 1.2.4 settings are registered and each sits in one settings tab",
    keys.every(key => registry.has(`${MODULE_ID}.${key}`) && GROUPS.filter(group => group.keys.includes(key)).length === 1));
  const tab = key => GROUPS.find(group => group.keys.includes(key))?.id;
  check("they sit in the Bard, Rogue and Feats tabs", tab("unfailingInspirationEnabled") === "bard" && tab("strikeFearEnabled") === "rogue"
    && tab("wailsFromTheGraveEnabled") === "rogue" && tab("flusteringStrikeEnabled") === "feats");
  const batch = ADDED_CHOICES.find(b => b.flag === "tagRulesAdded");
  check("older worlds get the three 1.2.4 rules ticked once", batch?.setting === "conditionRules" && batch.keys.length === 3
    && TAG_RULES.every(key => batch.keys.includes(key) && CONDITION_RULES.includes(key)));
  const missing = [
    "Wails.Use", "Wails.NeedTarget", "Wails.TooFar", "Wails.NoUses", "Wails.Used", "Flustering.Use", "Flustering.NoUses", "Flustering.NeedTarget",
    "Flustering.Posted", "Flustering.Used", "BardicInspiration.Kept", "CunningStrike.Effects.terrify", "Advantage.Why.StreetJustice", "Advantage.Why.LastStand",
    "Advantage.Why.StrikeFear", ...keys.flatMap(key => ["Name", "Hint"].map(kind => `Settings.${key.capitalize()}.${kind}`))
  ].filter(key => getProperty(lang, `CROWLEYS_QOL.${key}`) === undefined);
  check("every 1.2.4 text exists", !missing.length, missing.join());

  const rules = [...await game.settings.get(MODULE_ID, "conditionRules")];
  await game.settings.set(MODULE_ID, "conditionRules", [...new Set([...rules, ...TAG_RULES])]);
  const feature = (actor, identifier, extra = {}) => {
    const item = makeItem(actor, identifier, extra);
    Object.assign(item, { documentName: "Item", type: "feat" });
    docs.set(item.uuid, item);
    return item;
  };
  const side = (actor, disposition) => { actor.prototypeToken = { disposition }; return actor; };
  const club = actor => ({ actor, item: { name: "Club", type: "weapon", system: { properties: new Set(), range: {} } }, ability: "str", range: {}, getActionType: () => "mwak" });
  const attack = actor => {
    const pre = { hookNames: ["attack", "d20Test"], subject: club(actor), ability: "str", rolls: [{ options: {} }] };
    Hooks.call("dnd5e.preRollD20TestV2", pre, {}, {});
    return pre.rolls[0].options[MODULE_ID]?.reasons ?? [];
  };

  // Last Stand
  const commandant = side(makeActor("t4-cmd", "Commandant"), 1);
  feature(commandant, "purple-dragon-commandant");
  commandant.system.attributes.hp = { value: 20, effectiveMax: 40, pct: 50, bloodied: 50 };
  check("Last Stand gives Advantage while Bloodied", attack(commandant).some(r => r.key === "lastStand" && r.mode === 1 && r.who === "feature"));
  commandant.system.attributes.hp = { value: 21, effectiveMax: 40, pct: 52, bloodied: 50 };
  check("Last Stand gives nothing above half", !attack(commandant).some(r => r.key === "lastStand"));
  const plain = side(makeActor("t4-plain", "Plain"), 1);
  plain.system.attributes.hp = { value: 1, effectiveMax: 40, pct: 2, bloodied: 50 };
  check("Last Stand needs the feat", !attack(plain).some(r => r.key === "lastStand"));

  // Street Justice and Strike Fear, against a grappled or frightened creature
  const holder = side(makeActor("t4-hold", "Holder"), 1);
  feature(holder, "street-justice");
  const friend = side(makeActor("t4-friend", "Friend"), 1);
  const foe = side(makeActor("t4-foe", "Foe"), -1);
  const victim = makeActor("t4-victim", "Victim");
  const victimToken = flagged({ documentName: "Token", id: "t4-victim", uuid: "Scene.t4.Token.t4-victim", name: "Victim", actor: victim, flags: {} });
  docs.set(victimToken.uuid, victimToken);
  victim.statuses = new Set(["grappled"]);
  victim.effects = [flagged({ uuid: "Actor.t4-victim.ActiveEffect.grab", disabled: false, active: true, statuses: new Set(["grappled"]), origin: holder.uuid, flags: {} })];
  game.user.targets = new Set([{ document: victimToken }]);
  check("Street Justice gives an ally Advantage against a creature the holder grapples", attack(friend).some(r => r.key === "streetJustice" && r.mode === 1));
  check("Street Justice gives nothing to a creature on the other side", !attack(foe).some(r => r.key === "streetJustice"));
  check("Street Justice is for allies, not the holder", !attack(holder).some(r => r.key === "streetJustice"));
  victim.effects[0].origin = friend.uuid;
  check("Street Justice needs the grappler to have the feat", !attack(friend).some(r => r.key === "streetJustice"));
  victim.statuses = new Set();
  victim.effects = [];

  const rogue = side(makeActor("t4-rog", "Scion"), 1);
  const fear = feature(rogue, "strike-fear");
  victim.statuses = new Set(["frightened"]);
  victim.effects = [flagged({ uuid: "Actor.t4-victim.ActiveEffect.fright", disabled: false, active: true, statuses: new Set(["frightened"]), origin: `${fear.uuid}.Activity.terrify`, flags: {} })];
  check("Strike Fear gives Advantage against a creature its Terrify frightened", attack(rogue).some(r => r.key === "strikeFear" && r.mode === 1));
  victim.effects[0].origin = "Actor.other.Item.x";
  check("Strike Fear gives nothing against a creature frightened by something else", !attack(rogue).some(r => r.key === "strikeFear"));
  victim.statuses = new Set();
  victim.effects = [];
  game.user.targets = new Set();
  check("Terrify joins the Cunning Strike options for 1d6", STRIKES.some(s => s.key === "terrify" && s.item === "strike-fear" && s.cost === 1));

  // Unfailing Inspiration: the die stays on a failed roll
  const bard = makeActor("t4-bard", "Eloquent");
  feature(bard, "unfailing-inspiration");
  const dieHolder = makeActor("t4-die", "Inspired");
  const gift = flagged({ uuid: "Actor.t4-die.ActiveEffect.gift", origin: bard.uuid, flags: {} });
  const save = makeMessage({ id: "t4-save", type: "save", system: {} });
  const failing = { total: 10, options: { target: 15 } };
  check("Unfailing Inspiration keeps the die when the roll still fails", keepsDie(save, failing, 3, gift, dieHolder) === true);
  check("Unfailing Inspiration spends the die when the roll now passes", keepsDie(save, failing, 5, gift, dieHolder) === false);
  check("Unfailing Inspiration spends the die with no DC shown", keepsDie(save, { total: 10, options: {} }, 3, gift, dieHolder) === false);
  check("a bard without the feature gets the usual spend", keepsDie(save, failing, 3, flagged({ uuid: "x", origin: plain.uuid, flags: {} }), dieHolder) === false);
  const swing = makeMessage({ id: "t4-swing", type: "attack", system: {} });
  const miss = { total: 12, options: { target: 15 }, isCritical: false, isFumble: false };
  check("Unfailing Inspiration keeps the die on a missed attack", keepsDie(swing, miss, 2, gift, dieHolder) === true);
  check("Unfailing Inspiration spends the die on a hit", keepsDie(swing, miss, 4, gift, dieHolder) === false);
  await game.settings.set(MODULE_ID, "unfailingInspirationEnabled", false);
  check("its setting turns it off", keepsDie(save, failing, 3, gift, dieHolder) === false);
  await game.settings.set(MODULE_ID, "unfailingInspirationEnabled", true);

  // Wails from the Grave
  const phantom = makeActor("t4-ph", "Phantom");
  const wails = feature(phantom, "wails-from-the-grave", { uses: { value: 2, max: 2, spent: 0 }, activities: [{ id: "w1", type: "damage" }] });
  const sneakHit = makeMessage({ id: "t4-sneak", type: "damage", system: {}, flags: { [MODULE_ID]: { used: [{ id: "sneakAttack" }] } } });
  const plainHit = makeMessage({ id: "t4-plainhit", type: "damage", system: {} });
  check("Wails is offered under a Sneak Attack hit", !!wailsFromTheGrave.findSource(phantom, { message: sneakHit }));
  check("Wails isn't offered under a hit with no Sneak Attack", wailsFromTheGrave.findSource(phantom, { message: plainHit }) === null);
  wails.system.uses = { value: 0, max: 2, spent: 2 };
  check("Wails isn't offered with no uses left", wailsFromTheGrave.findSource(phantom, { message: sneakHit }) === null);

  // Flustering Strike
  const trickster = makeActor("t4-fae", "Trickster");
  const fae = feature(trickster, "fairy-trickster", { uses: { value: 2, max: 2, spent: 0 }, activities: [
    { id: "f1", type: "save", save: { dc: { value: 13 } } }, { id: "f2", type: "save", save: { dc: { value: 15 } } }
  ] });
  const swung = makeMessage({ id: "t4-fhit", type: "damage", system: {} });
  swung.getAssociatedActivity = () => ({ type: "attack" });
  check("Flustering Strike is offered under an attack hit", !!flusteringStrike.findSource(trickster, { message: swung }));
  const noAttack = makeMessage({ id: "t4-fnone", type: "damage", system: {} });
  check("Flustering Strike isn't offered under damage with no attack roll", flusteringStrike.findSource(trickster, { message: noAttack }) === null);
  // The use is spent only after the card is posted (N3)
  const faeActivity = [...fae.system.activities].find(a => a.id === "f2");
  let usedAtPost = null;
  faeActivity.use = async () => { usedAtPost = fae.system.uses.value; throw new Error("card failed"); };
  fae.update = async data => { fae.system.uses.spent = data["system.uses.spent"]; fae.system.uses.value = fae.system.uses.max - fae.system.uses.spent; };
  const fairyFoe = { documentName: "Token", id: "t4-fairyFoe", uuid: "Scene.t4.Token.fairyFoe", name: "Foe", actor: makeActor("t4-fairyFoe", "Foe") };
  fairyFoe.document = fairyFoe;
  docs.set(fairyFoe.uuid, fairyFoe);
  const struck = makeMessage({ id: "t4-fuse", type: "damage", system: { targets: [{ token: fairyFoe.uuid, actor: fairyFoe.actor.uuid }] } });
  struck.getAssociatedActivity = () => ({ type: "attack" });
  await flusteringStrike.use({ message: struck, actor: trickster, source: { name: "Flustering Strike" } }).catch(() => {});
  check("Flustering Strike spends nothing when its card fails", usedAtPost === 2 && fae.system.uses.value === 2, `${usedAtPost} ${fae.system.uses.value}`);
  fae.system.uses = { value: 0, max: 2, spent: 2 };
  check("Flustering Strike isn't offered with no uses left", flusteringStrike.findSource(trickster, { message: swung }) === null);
  await game.settings.set(MODULE_ID, "conditionRules", rules);
}

/* ---------- 1.2.5: bonus reactions and save tags ---------- */
{
  const { SAVE_TAG_RULES, CONDITION_RULES } = await load("scripts/roll-mods/advantage.js");
  const { ADDED_CHOICES, GROUPS } = await load("scripts/settings.js");
  const { getReaction } = await load("scripts/roll-mods/reactions.js");
  const { flashOfGenius, arcaneOmens, spellResistant, steelYourself, sustainedSymbiosis } = await load("scripts/roll-mods/modifiers/bonus-reactions.js");
  const { unearthlyScream } = await load("scripts/roll-mods/modifiers/gathered-whispers.js");
  const { runicShield } = await load("scripts/roll-mods/modifiers/runic-shield.js");
  const { prescientIntervention } = await load("scripts/roll-mods/modifiers/divination-adept.js");
  const { sentinelAtDeathsDoor } = await load("scripts/roll-mods/modifiers/sentinel-at-deaths-door.js");
  const { fueledSpellfire } = await load("scripts/roll-mods/modifiers/fueled-spellfire.js");
  const { hitDiceOptions, parseDice, canSpend, diceFormula } = await load("scripts/roll-mods/hit-dice.js");

  const keys = [
    "flashOfGeniusEnabled", "arcaneOmensEnabled", "spellResistantEnabled", "sustainedSymbiosisEnabled", "fueledSpellfireEnabled",
    "gatheredWhispersEnabled", "runicShieldEnabled", "divinationAdeptEnabled", "sentinelAtDeathsDoorEnabled", "steelYourselfEnabled"
  ];
  check("the ten 1.2.5 settings are registered and each sits in one settings tab",
    keys.every(key => registry.has(`${MODULE_ID}.${key}`) && GROUPS.filter(group => group.keys.includes(key)).length === 1));
  const tab = key => GROUPS.find(group => group.keys.includes(key))?.id;
  check("class features sit in their class tabs", tab("flashOfGeniusEnabled") === "artificer" && tab("runicShieldEnabled") === "fighter"
    && tab("sentinelAtDeathsDoorEnabled") === "clericDruid" && tab("arcaneOmensEnabled") === "feats");
  const batch = ADDED_CHOICES.find(b => b.flag === "saveTagRulesAdded");
  check("older worlds get the four 1.2.5 save tags ticked once", batch?.setting === "conditionRules" && batch.keys.length === 4
    && SAVE_TAG_RULES.every(key => batch.keys.includes(key) && CONDITION_RULES.includes(key)));
  check("the 1.2.5 reactions are registered", ["flashOfGenius", "arcaneOmens", "spellResistant", "steelYourself", "sustainedSymbiosis",
    "unearthlyScream", "runicShield", "prescientIntervention", "sentinelAtDeathsDoor"].every(id => !!getReaction(id)));
  const missing = [
    ...["flashOfGenius", "arcaneOmens", "spellResistant", "steelYourself", "sustainedSymbiosis"].map(id => `BonusReactions.${id}.Use`),
    "BonusReactions.Used", "BonusReactions.Refused", "Prescient.UsedAdvantage", "Prescient.UsedDisadvantage", "Prescient.UsedCancelled",
    "SentinelDeathsDoor.Undone", "UnearthlyScream.UndoNoAC", "UnearthlyScream.UsedNoAC",
    ...["Brave", "FeyAncestry", "Poison"].flatMap(why => [`Advantage.Why.${why}Avoid`, `Advantage.Why.${why}End`]), "Advantage.Why.MagicResistance",
    ...SAVE_TAG_RULES.map(key => `Settings.ConditionRules.${key.capitalize()}`),
    ...keys.flatMap(key => ["Name", "Hint"].map(kind => `Settings.${key.capitalize()}.${kind}`))
  ].filter(key => getProperty(lang, `CROWLEYS_QOL.${key}`) === undefined);
  check("every 1.2.5 text exists", !missing.length, missing.join());

  const feature = (actor, identifier, extra = {}) => {
    const item = makeItem(actor, identifier, extra);
    Object.assign(item, { documentName: "Item", type: "feat" });
    item.update = async data => {
      if ("system.uses.spent" in data) { item.system.uses.spent = data["system.uses.spent"]; item.system.uses.value = item.system.uses.max - item.system.uses.spent; }
    };
    docs.set(item.uuid, item);
    return item;
  };
  const uses = (value, max = value) => ({ value, max, spent: max - value });

  /* Save tags */
  const rules = [...await game.settings.get(MODULE_ID, "conditionRules")];
  await game.settings.set(MODULE_ID, "conditionRules", [...new Set([...rules, ...SAVE_TAG_RULES])]);
  const effectWith = status => { const uuid = `Compendium.test.effects.ActiveEffect.${status}125`; docs.set(uuid, { statuses: new Set([status]) }); return uuid; };
  const sourceCard = (id, item, status) => {
    const m = makeMessage({ id, type: "usage", speaker: {} });
    m.getAssociatedItem = () => item;
    m.getAssociatedActivity = () => ({ type: "save", effects: status ? [{ uuid: effectWith(status) }] : [], item });
    return m;
  };
  const caster = makeActor("b5-caster", "Caster");
  const fear = feature(caster, "cause-fear");
  fear.type = "spell";
  const plainItem = feature(caster, "venom-spit");
  plainItem.system.properties = new Set();
  const wand = feature(caster, "wand-of-binding");
  wand.type = "equipment";
  wand.system.properties = new Set(["mgc"]);
  sourceCard("b5-fear", fear, "frightened");
  sourceCard("b5-charm", fear, "charmed");
  sourceCard("b5-poison", plainItem, "poisoned");
  sourceCard("b5-plain", plainItem, null);
  sourceCard("b5-wand", wand, null);
  const saveTags = (actor, origin) => {
    const pre = { hookNames: ["savingThrow", "d20Test"], subject: actor, ability: "wis", rolls: [{ options: {} }] };
    Hooks.call("dnd5e.preRollD20TestV2", pre, {}, { data: { system: { origin } } });
    return pre.rolls[0].options[MODULE_ID]?.reasons ?? [];
  };
  const fearFrom = holder => flagged({
    uuid: `${holder.uuid}.ActiveEffect.scared`, name: "Scared", disabled: false, active: true, statuses: new Set(["frightened"]), flags: {},
    system: { origin: { item: fear.uuid } }, async delete() {}
  });
  const halfling = makeActor("b5-half", "Halfling");
  feature(halfling, "brave");
  check("Brave gives Advantage on a save against being Frightened", saveTags(halfling, "b5-fear").some(r => r.key === "brave" && r.mode === 1 && r.why === "BraveAvoid"));
  check("Brave stays off a save against being Charmed", !saveTags(halfling, "b5-charm").some(r => r.key === "brave"));
  check("Brave stays off a save that has nothing to do with Frightened", !saveTags(halfling, "b5-plain").some(r => r.key === "brave"));
  halfling.effects = [fearFrom(halfling)];
  check("Brave gives Advantage on a save that can end the spell's Frightened", saveTags(halfling, "b5-charm").some(r => r.key === "brave" && r.why === "BraveEnd"));
  halfling.effects = [fearFrom(halfling)];
  check("Brave says it can end the condition when the save's card applies it and the creature already has it",
    saveTags(halfling, "b5-fear").some(r => r.key === "brave" && r.why === "BraveEnd"));
  halfling.effects = [];
  const khoravar = makeActor("b5-kho", "Khoravar");
  feature(khoravar, "fey-ancestry");
  check("Fey Ancestry gives Advantage against being Charmed", saveTags(khoravar, "b5-charm").some(r => r.key === "feyAncestry" && r.why === "FeyAncestryAvoid"));
  const traveller = makeActor("b5-belt", "Traveller");
  const belt = feature(traveller, "belt-of-dwarvenkind");
  Object.assign(belt.system, { equipped: false, attunement: "required", attuned: true });
  check("a magic item that isn't worn gives no tag", !saveTags(traveller, "b5-poison").some(r => r.key === "dwarvenResilience"));
  belt.system.equipped = true;
  check("a worn, attuned Belt of Dwarvenkind gives Advantage against being Poisoned", saveTags(traveller, "b5-poison").some(r => r.key === "dwarvenResilience" && r.why === "PoisonAvoid"));
  belt.system.attuned = false;
  check("an item that needs attunement gives nothing until attuned", !saveTags(traveller, "b5-poison").some(r => r.key === "dwarvenResilience"));
  const golem = makeActor("b5-mr", "Golem");
  feature(golem, "magic-resistance");
  check("Magic Resistance gives Advantage on a save from a spell", saveTags(golem, "b5-fear").some(r => r.key === "magicResistance" && r.mode === 1));
  check("Magic Resistance counts an item with the Magical property", saveTags(golem, "b5-wand").some(r => r.key === "magicResistance"));
  check("Magic Resistance stays off a save from a plain feature", !saveTags(golem, "b5-plain").some(r => r.key === "magicResistance"));
  const wearer = makeActor("b5-mantle", "Wearer");
  const mantle = feature(wearer, "mantle-of-spell-resistance");
  Object.assign(mantle.system, { equipped: true, attunement: "required", attuned: true });
  check("the Mantle of Spell Resistance counts spells", saveTags(wearer, "b5-fear").some(r => r.key === "magicResistance"));
  check("the Mantle of Spell Resistance skips a magic item's effect", !saveTags(wearer, "b5-wand").some(r => r.key === "magicResistance"));
  await game.settings.set(MODULE_ID, "conditionRules", [...new Set([...rules, ...SAVE_TAG_RULES])].filter(key => key !== "brave"));
  check("unticking Brave in Condition Rules turns its tag off", !saveTags(halfling, "b5-fear").some(r => r.key === "brave"));
  await game.settings.set(MODULE_ID, "conditionRules", [...new Set([...rules, ...SAVE_TAG_RULES])]);

  /* A scene and d20 rolls */
  class D20Die extends Term {
    toJSON() { return { faces: this.faces, total: this.total, results: this.results.map(r => ({ ...r })), modifiers: this.modifiers ?? [] }; }
    static fromData(data) { return new D20Die({ ...data }); }
  }
  const d20 = (total, options = {}) => {
    const roll = new D20Roll("1d20", {}, options);
    roll.terms[0] = new D20Die({ faces: 20, total, results: [{ result: total, active: true }], modifiers: [] });
    roll._total = total;
    return roll;
  };
  const scn = { grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [] };
  scn.tokens = Object.assign([], { get: id => scn.tokens.find(t => t.id === id) });
  const place = (id, actor, x, disposition = 1) => {
    const t = flagged({ uuid: `Scene.b5.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scn, x, y: 0, width: 1, height: 1, disposition, hidden: false, flags: {} });
    t._source = { x, y: 0, width: 1, height: 1 };
    scn.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };
  const realScenes = game.scenes.get;
  game.scenes.get = id => (id === "b5" ? scn : realScenes(id));
  const rollMessage = (type, actor, token, roll, extra = {}) => {
    const m = makeMessage({ id: `b5m${++itemCount}`, type, rolls: [roll], speaker: { actor: actor.id, scene: "b5", token: token.id }, system: { ability: "wis", type: "ability", ...extra.system } });
    if (extra.origin) m.getOriginatingMessage = () => messages.get(extra.origin);
    return m;
  };
  const send = (reaction, message, actor, source, data = {}, user = player) => ask("reaction", {
    id: reaction.id, messageId: message.id, rollIndex: 0, actorUuid: actor.uuid, sourceUuid: source.uuid, data
  }, user);
  const offers = (reaction, message, user = player) => reaction.findSources({
    message, roll: message.rolls[0], rollIndex: 0, rollType: message.rolls[0] instanceof D20Roll ? "d20" : "damage", user, used: []
  });

  /* Flash of Genius and Arcane Omens */
  const artificer = makeActor("b5-art", "Artificer");
  artificer.system.abilities.int = { mod: 3 };
  const flash = feature(artificer, "flash-of-genius", { uses: uses(3) });
  const friend = makeActor("b5-friend", "Friend");
  const far = makeActor("b5-far", "Far");
  place("art", artificer, 0);
  const friendToken = place("friend", friend, 500);
  const farToken = place("far", far, 1500);
  const failedCheck = () => rollMessage("check", friend, friendToken, d20(8, { target: 10 }), { system: { type: "skill" } });
  check("Flash of Genius applies to a failed check and save", flashOfGenius.appliesTo(failedCheck()) && flashOfGenius.appliesTo(rollMessage("save", friend, friendToken, d20(8, { target: 10 }))));
  check("Flash of Genius skips initiative and death saves", !flashOfGenius.appliesTo(rollMessage("check", friend, friendToken, d20(8), { system: { type: "initiative" } }))
    && !flashOfGenius.appliesTo(rollMessage("save", friend, friendToken, d20(8), { system: { type: "death" } })));
  check("an artificer within 30 ft is offered Flash of Genius", offers(flashOfGenius, failedCheck()).some(s => s.actor === artificer));
  check("a creature beyond 30 ft is not", offers(flashOfGenius, rollMessage("check", far, farToken, d20(8, { target: 10 }), { system: { type: "skill" } })).length === 0);
  const noDC = rollMessage("check", friend, friendToken, d20(8), { system: { type: "skill" } });
  check("a roll with no DC still gets the button, as for Indomitable", offers(flashOfGenius, noDC).length === 1);
  check("a roll that visibly succeeded gets no button", offers(flashOfGenius, rollMessage("check", friend, friendToken, d20(12, { target: 10 }), { system: { type: "skill" } })).length === 0);
  const flashed = failedCheck();
  // The stub rolls every formula as 4
  check("the GM side adds the Intelligence modifier", (await send(flashOfGenius, flashed, artificer, flash)) === true && flashed.updates[0]?.rolls?.[0]?.total === 12,
    JSON.stringify(flashed.updates[0]?.rolls?.[0]));
  check("Flash of Genius spends a use after the roll", flash.system.uses.value === 2);
  check("the bonus rolled is the Intelligence modifier", flashed.updates[0]?.[`flags.${MODULE_ID}.used`]?.[0]?.formula === "3");
  check("the same artificer can't add it twice to one roll", (await send(flashOfGenius, flashed, artificer, flash)) === false);
  check("the GM side refuses a roll that succeeded", (await send(flashOfGenius, rollMessage("save", friend, friendToken, d20(14, { target: 10 })), artificer, flash)) === false);
  check("the GM side refuses a creature beyond 30 ft", (await send(flashOfGenius, rollMessage("save", far, farToken, d20(8, { target: 10 })), artificer, flash)) === false);
  flash.system.uses = uses(0, 3);
  check("Flash of Genius isn't offered with no use left", offers(flashOfGenius, failedCheck()).length === 0);

  const seer = makeActor("b5-seer", "Seer");
  const omens = feature(seer, "arcane-omens", { uses: uses(2) });
  place("seer", seer, 0);
  check("Arcane Omens is for saves only", !arcaneOmens.appliesTo(failedCheck()) && arcaneOmens.appliesTo(rollMessage("save", friend, friendToken, d20(8, { target: 10 }))));
  const omened = rollMessage("save", friend, friendToken, d20(8, { target: 10 }));
  check("Arcane Omens rolls 1d4 onto a failed save within 30 ft", (await send(arcaneOmens, omened, seer, omens)) === true && omened.updates[0]?.rolls?.[0]?.total === 12 && omens.system.uses.value === 1);
  check("the GM side takes a save with no DC as failed", (await send(arcaneOmens, rollMessage("save", friend, friendToken, d20(8)), seer, omens)) === true && omens.system.uses.value === 0);

  /* Spell Resistant and Steel Yourself, on the creature's own save */
  const mage = makeActor("b5-sr", "Resistant");
  const resist = feature(mage, "spell-resistant", { uses: uses(2) });
  const mageToken = place("sr", mage, 2000);
  const ownSave = (actor, token, origin) => rollMessage("save", actor, token, d20(8, { target: 12 }), { origin });
  check("Spell Resistant applies to a save from a spell card", spellResistant.appliesTo(ownSave(mage, mageToken, "b5-fear")));
  check("Spell Resistant applies to a save from a Magical item", spellResistant.appliesTo(ownSave(mage, mageToken, "b5-wand")));
  check("Spell Resistant skips a save from a plain feature", !spellResistant.appliesTo(ownSave(mage, mageToken, "b5-plain")));
  check("Spell Resistant is offered only on the creature's own save", offers(spellResistant, ownSave(mage, mageToken, "b5-fear")).length === 1
    && offers(spellResistant, ownSave(friend, friendToken, "b5-fear")).length === 0);
  const resisted = ownSave(mage, mageToken, "b5-fear");
  check("Spell Resistant adds 1d6 and spends a use", (await send(spellResistant, resisted, mage, resist)) === true && resisted.updates[0]?.rolls?.[0]?.total === 12 && resist.system.uses.value === 1
    && resisted.updates[0]?.[`flags.${MODULE_ID}.used`]?.[0]?.formula === "1d6");

  const survivor = makeActor("b5-surv", "Survivor");
  const steel = feature(survivor, "survivor", { activities: [{ id: "sy", name: "Steel Yourself", type: "utility" }] });
  survivor.system.attributes.prof = 3;
  const survivorToken = place("surv", survivor, 2500);
  check("Steel Yourself applies to a save against Charmed or Frightened", steelYourself.appliesTo(ownSave(survivor, survivorToken, "b5-fear")));
  check("Steel Yourself skips other saves", !steelYourself.appliesTo(ownSave(survivor, survivorToken, "b5-poison")));
  const steeled = ownSave(survivor, survivorToken, "b5-charm");
  check("Steel Yourself adds the Proficiency Bonus", (await send(steelYourself, steeled, survivor, steel)) === true && steeled.updates[0]?.rolls?.[0]?.total === 12);
  check("the bonus rolled is the Proficiency Bonus", steeled.updates[0]?.[`flags.${MODULE_ID}.used`]?.[0]?.formula === "3");
  check("Steel Yourself is then spent until a Long Rest", steel.flags[MODULE_ID]?.steelYourselfUsed === true && offers(steelYourself, ownSave(survivor, survivorToken, "b5-fear")).length === 0);
  Hooks.callAll("dnd5e.restCompleted", survivor, { longRest: false });
  await tick();
  check("a Short Rest leaves it spent", steel.flags[MODULE_ID]?.steelYourselfUsed === true);
  Hooks.callAll("dnd5e.restCompleted", survivor, { longRest: true });
  await tick();
  check("a Long Rest gives it back", steel.flags[MODULE_ID]?.steelYourselfUsed === false && offers(steelYourself, ownSave(survivor, survivorToken, "b5-fear")).length === 1);
  const plainSurvivor = makeActor("b5-surv2", "Other Survivor");
  feature(plainSurvivor, "survivor");
  check("an item called Survivor without Steel Yourself gives no button", offers(steelYourself, ownSave(plainSurvivor, place("surv2", plainSurvivor, 3000), "b5-fear")).length === 0);

  /* Hit Dice and Sustained Symbiosis */
  const fighterClass = { id: "cls-f", system: { hd: { denomination: "d10", value: 2, spent: 1 } } };
  const wizardClass = { id: "cls-w", system: { hd: { denomination: "d6", value: 1, spent: 0 } } };
  const host = makeActor("b5-host", "Host");
  host.system.attributes.hd = { bySize: { d10: 2, d6: 1 }, classes: new Set([fighterClass, wizardClass]) };
  const hdUpdates = [];
  host.updateEmbeddedDocuments = async (type, updates) => { hdUpdates.push(...updates); };
  check("Hit Dice options list one die of each size, then pairs", hitDiceOptions(host, 2).map(o => o.value).join("|") === "d10|d6|d10,d10|d10,d6", hitDiceOptions(host, 2).map(o => o.value).join("|"));
  check("a single-die pick lists sizes only", hitDiceOptions(host, 1).map(o => o.label).join() === "1d10,1d6");
  check("two dice of one size read as 2d10", diceFormula(["d10", "d10"]) === "2d10" && diceFormula(["d10", "d6"]) === "1d10 + 1d6");
  check("a forged die size or too many dice are refused", parseDice("d100", 1) === null && parseDice("d10,d10", 1) === null && parseDice("d10", 1)?.[0] === "d10");
  check("dice the actor doesn't have can't be spent", !canSpend(host, ["d6", "d6"]) && canSpend(host, ["d10", "d6"]));
  const symbiote = feature(host, "symbiotic-being", { uses: uses(2) });
  const hostToken = place("host", host, 3500);
  const symbiosis = ownSave(host, hostToken, "b5-plain");
  check("Sustained Symbiosis is offered on the creature's own failed save", offers(sustainedSymbiosis, symbiosis).length === 1);
  check("the GM side refuses a die the creature doesn't have", (await send(sustainedSymbiosis, symbiosis, host, symbiote, { dice: "d12" })) === false);
  check("Sustained Symbiosis rolls the Hit Die onto the save", (await send(sustainedSymbiosis, symbiosis, host, symbiote, { dice: "d10" })) === true && symbiosis.updates[0]?.rolls?.[0]?.total === 12);
  check("it spends that Hit Die and a use", hdUpdates.some(u => u._id === "cls-f" && u["system.hd.spent"] === 2) && symbiote.system.uses.value === 1, JSON.stringify(hdUpdates));
  host.system.attributes.hd = { bySize: {}, classes: new Set() };
  check("no Hit Dice left, no button", offers(sustainedSymbiosis, ownSave(host, hostToken, "b5-plain")).length === 0);

  /* Unearthly Scream */
  const haunted = makeActor("b5-gw", "Haunted");
  haunted.system.attributes.prof = 2;
  const screamActivity = { id: "UXNlglsSGecujPQD", name: "Unearthly Scream", type: "utility", uses: { value: 2, max: 2, spent: 0 } };
  screamActivity.update = async data => { screamActivity.uses.spent = data["uses.spent"]; screamActivity.uses.value = 2 - data["uses.spent"]; };
  const whispers = feature(haunted, "gathered-whispers", { activities: [screamActivity] });
  const hauntedToken = place("gw", haunted, 4000);
  const ogre = makeActor("b5-ogre", "Ogre");
  const ogreToken = place("ogre", ogre, 4100, -1);
  const swing = (total, targets, target = 14) => rollMessage("attack", ogre, ogreToken, d20(total, { target }), { system: { targets } });
  const atHaunted = () => swing(15, [{ token: hauntedToken.uuid, actor: haunted.uuid, name: "Haunted", ac: 14 }]);
  check("Unearthly Scream is offered to the creature that was hit", offers(unearthlyScream, atHaunted()).some(s => s.actor === haunted));
  check("Unearthly Scream isn't offered on a visible miss", offers(unearthlyScream, swing(10, [{ token: hauntedToken.uuid, actor: haunted.uuid, ac: 14 }])).length === 0);
  const screamed = atHaunted();
  check("the GM side raises the saved AC by the Proficiency Bonus", (await send(unearthlyScream, screamed, haunted, whispers)) === true
    && screamed.updates[0]?.["system.targets"]?.[0]?.ac === 16 && screamActivity.uses.value === 1, JSON.stringify(screamed.updates[0]?.["system.targets"]));
  const screamEntry = screamed.updates[0]?.[`flags.${MODULE_ID}.used`]?.[0];
  check("a second scream on that attack is refused", (await send(unearthlyScream, screamed, haunted, whispers)) === false);
  check("its undo puts the AC back and gives the use back", (await unearthlyScream.undo({ message: screamed, entryIndex: 0, entry: screamEntry, actor: haunted })) === true
    && screamed.updates.at(-1)?.["system.targets"]?.[0]?.ac === 14 && screamActivity.uses.value === 2);

  /* Runic Shield */
  const knight = makeActor("b5-rk", "Rune Knight");
  const runic = feature(knight, "runic-shield", { uses: uses(2) });
  const knightToken = place("rk", knight, 4500);
  const ally = makeActor("b5-ally", "Ally");
  const allyToken = place("ally", ally, 4400);
  const atAlly = (total = 16) => swing(total, [{ token: allyToken.uuid, actor: ally.uuid, name: "Ally", ac: 14 }]);
  check("a Rune Knight within 60 ft of the creature hit is offered Runic Shield", offers(runicShield, atAlly()).some(s => s.actor === knight));
  check("Runic Shield isn't offered on a visible miss", offers(runicShield, atAlly(10)).length === 0);
  check("Runic Shield isn't offered when the knight is the one hit", !offers(runicShield, swing(16, [{ token: knightToken.uuid, actor: knight.uuid, ac: 14 }])).some(s => s.actor === knight));
  const pal = makeActor("b5-pal", "Pal");
  const palToken = place("pal", pal, 4300, 1);
  const allyAttack = rollMessage("attack", pal, palToken, d20(16, { target: 14 }), { system: { targets: [{ token: allyToken.uuid, actor: ally.uuid, ac: 14 }] } });
  check("Runic Shield isn't offered against an attacker on the knight's side", offers(runicShield, allyAttack).length === 0);
  const shielded = atAlly();
  check("the GM side makes the attacker reroll and spends a use", (await send(runicShield, shielded, knight, runic)) === true
    && shielded.updates[0]?.[`flags.${MODULE_ID}.used`]?.[0]?.id === "runicShield" && runic.system.uses.value === 1);
  check("one Runic Shield per attack", (await send(runicShield, shielded, knight, runic)) === false);

  /* Prescient Intervention */
  const diviner = makeActor("b5-div", "Diviner");
  const adept = feature(diviner, "divination-adept", { uses: uses(1) });
  place("div", diviner, 4200);
  await game.settings.set(MODULE_ID, "lateAdvantage", false);
  check("Prescient Intervention needs the late advantage setting", !prescientIntervention.enabled());
  await game.settings.set(MODULE_ID, "lateAdvantage", true);
  check("with it on, the feat's setting turns it on", prescientIntervention.enabled());
  check("a diviner within 60 ft is offered it under an attack", offers(prescientIntervention, atAlly()).some(s => s.actor === diviner));
  const foreseen = atAlly();
  check("a forged mode is refused", (await send(prescientIntervention, foreseen, diviner, adept, { mode: 5 })) === false);
  check("Disadvantage is added after the roll and the use is spent", (await send(prescientIntervention, foreseen, diviner, adept, { mode: -1 })) === true
    && foreseen.updates.at(-1)?.rolls?.[0]?.options?.advantageMode === -1 && adept.system.uses.value === 0, JSON.stringify(foreseen.updates.at(-1)?.rolls?.[0]?.options));
  check("with the use spent it isn't offered", offers(prescientIntervention, atAlly()).length === 0);
  await game.settings.set(MODULE_ID, "lateAdvantage", false);

  /* Sentinel at Death's Door */
  const cleric = makeActor("b5-grave", "Grave Cleric");
  const sentinel = feature(cleric, "sentinel-at-deaths-door", { uses: uses(2) });
  const clericToken = place("grave", cleric, 4600);
  const hitCard = makeMessage({ id: "b5-hitcard", type: "usage", speaker: {} });
  const hitAttack = atAlly();
  hitCard.getAssociatedRolls = kind => (kind === "attack" ? [hitAttack] : []);
  const wound = (value, type = "slashing") => { const r = new DamageRoll("1d8", {}, { type }); r._total = value; return r; };
  const damageOn = (victim, token, rolls, card = hitCard) => {
    const m = makeMessage({ id: `b5d${++itemCount}`, type: "damage", rolls, speaker: { actor: ogre.id, scene: "b5", token: ogreToken.id },
      system: { targets: [{ token: token.uuid, actor: victim.uuid, ac: 14 }] } });
    m.getOriginatingMessage = () => card;
    return m;
  };
  ally.system.attributes.hp = { value: 30, effectiveMax: 40, pct: 75, bloodied: 50 };
  check("Sentinel at Death's Door isn't offered for a creature above half", offers(sentinelAtDeathsDoor, damageOn(ally, allyToken, [wound(7)])).length === 0);
  ally.system.attributes.hp = { value: 15, effectiveMax: 40, pct: 37, bloodied: 50 };
  check("it is offered for a Bloodied ally within 60 ft", offers(sentinelAtDeathsDoor, damageOn(ally, allyToken, [wound(7)])).some(s => s.actor === cleric));
  check("it is offered for the cleric's own hit", offers(sentinelAtDeathsDoor, damageOn(cleric, clericToken, [wound(7)])).some(s => s.actor === cleric));
  const halved = damageOn(ally, allyToken, [wound(7), wound(4, "fire")]);
  check("the GM side halves the whole card, rounded down", (await send(sentinelAtDeathsDoor, halved, cleric, sentinel)) === true
    && halved.updates[0]?.rolls?.reduce((sum, r) => sum + r.total, 0) === 5 && sentinel.system.uses.value === 1, JSON.stringify(halved.updates[0]?.rolls?.map(r => r.total)));
  const halfEntry = halved.updates[0]?.[`flags.${MODULE_ID}.used`]?.[0];
  check("the used entry says what the damage became", halfEntry?.before === 11 && halfEntry.after === 5 && halfEntry.refundable === true, JSON.stringify(halfEntry));
  halved.rolls = halved.updates[0].rolls.map(r => DamageRoll.fromData(r));
  halved.rolls.forEach((r, i) => { r.formula = halfEntry.halved.find(h => h.index === i)?.afterFormula ?? r.formula; });
  check("one halving per damage card", (await send(sentinelAtDeathsDoor, halved, cleric, sentinel)) === false);
  check("its undo restores the rolls and the use", (await sentinelAtDeathsDoor.undo({ message: halved, entryIndex: 0, entry: halfEntry, actor: cleric })) === true
    && halved.updates.at(-1)?.rolls?.reduce((sum, r) => sum + r.total, 0) === 11 && sentinel.system.uses.value === 2);
  const missedCard = makeMessage({ id: "b5-misscard", type: "usage", speaker: {} });
  const missAttack = atAlly(10);
  missedCard.getAssociatedRolls = kind => (kind === "attack" ? [missAttack] : []);
  check("the GM side refuses damage from a miss", (await send(sentinelAtDeathsDoor, damageOn(ally, allyToken, [wound(7)], missedCard), cleric, sentinel)) === false);

  /* Fueled Spellfire */
  const adeptCaster = makeActor("b5-sf", "Spellfire");
  const spellfire = feature(adeptCaster, "spellfire-adept");
  adeptCaster.system.attributes.hd = { bySize: { d8: 1 }, classes: new Set([{ id: "cls-c", system: { hd: { denomination: "d8", value: 1, spent: 0 } } }]) };
  const sfUpdates = [];
  adeptCaster.updateEmbeddedDocuments = async (type, updates) => { sfUpdates.push(...updates); };
  const bolt = feature(adeptCaster, "guiding-bolt");
  bolt.type = "spell";
  const spellDamage = (item, type) => {
    const m = makeMessage({ id: `b5sf${++itemCount}`, type: "damage", rolls: [wound(9, type)], speaker: { actor: adeptCaster.id } });
    m.getAssociatedItem = () => item;
    return m;
  };
  check("Fueled Spellfire shows under a spell's Radiant damage", !!fueledSpellfire.findSource(adeptCaster, { message: spellDamage(bolt, "radiant") }));
  check("Fueled Spellfire skips other damage types", fueledSpellfire.findSource(adeptCaster, { message: spellDamage(bolt, "fire") }) === null);
  check("Fueled Spellfire skips damage that isn't from a spell", fueledSpellfire.findSource(adeptCaster, { message: spellDamage(plainItem, "radiant") }) === null);
  const fueled = spellDamage(bolt, "radiant");
  await fueledSpellfire.use({ message: fueled, actor: adeptCaster, source: spellfire });
  const added = fueled.updates[0]?.rolls;
  check("one Hit Die left is spent without a picker and added as Radiant damage", added?.length === 2 && added[1].options?.type === "radiant"
    && sfUpdates.some(u => u._id === "cls-c" && u["system.hd.spent"] === 1), JSON.stringify(added?.map(r => r.options)));
  check("Searing Spellfire lets the Hit Dice ignore Radiant resistance too", added?.[1]?.options?.properties?.includes(`${MODULE_ID}-ignoreResistance`), JSON.stringify(added?.[1]?.options));
  game.scenes.get = realScenes;
  await game.settings.set(MODULE_ID, "conditionRules", rules);
}

/* ---------- 1.2.6: Arcane Shot and moving riders ---------- */
{
  const { ADDED_CHOICES, GROUPS } = await load("scripts/settings.js");
  const { PULSE_RULES, markOf } = await load("scripts/roll-mods/marks.js");
  const { CONDITION_RULES } = await load("scripts/roll-mods/advantage.js");
  const { pullToken, moveToken, COMPASS } = await load("scripts/roll-mods/modifiers/weapon-masteries.js");
  const { arcaneShot } = await load("scripts/roll-mods/modifiers/arcane-shot.js");
  const { curvingShot } = await load("scripts/roll-mods/modifiers/curving-shot.js");
  const { gatheredSwarm } = await load("scripts/roll-mods/modifiers/gathered-swarm.js");
  const { shieldBash } = await load("scripts/roll-mods/modifiers/shield-bash.js");
  const { coldCaster } = await load("scripts/roll-mods/modifiers/cold-caster.js");
  const { thunderPulse } = await load("scripts/roll-mods/modifiers/thunder-pulse.js");
  const { thornWhip } = await load("scripts/roll-mods/modifiers/thorn-whip.js");

  const keys = [
    "arcaneShotEnabled", "arcaneShotAutoSaves", "curvingShotEnabled", "gatheredSwarmEnabled", "thunderwaveEnabled", "gustOfWindEnabled",
    "lightningLureEnabled", "thornWhipEnabled", "telekineticShoveEnabled", "shieldBashEnabled", "coldCasterEnabled", "coldCasterAutomatic",
    "thunderPulseEnabled", "thunderPulseAutomatic"
  ];
  check("the fourteen 1.2.6 settings are registered and each sits in one settings tab",
    keys.every(key => registry.has(`${MODULE_ID}.${key}`) && GROUPS.filter(group => group.keys.includes(key)).length === 1));
  const batch = ADDED_CHOICES.find(b => b.flag === "pulseRulesAdded");
  check("older worlds get the Thunder Pulse rule ticked once", batch?.setting === "conditionRules" && batch.keys.join() === "thunderPulse"
    && PULSE_RULES.every(key => CONDITION_RULES.includes(key)));
  const missing = [
    "Settings.ConditionRules.ThunderPulse", "Moves.Way.prone", "Moves.Way.nw", "Moves.OutOfReach", "ArcaneShot.Detail.bursting", "ArcaneShot.Result.rerolled",
    "GatheredSwarm.Used.self", "ShieldBash.Used", "ThornWhip.UndoRefused", "CurvingShot.TooFar", "ColdCaster.EffectText", "ThunderPulse.Effect",
    ...keys.flatMap(key => ["Name", "Hint"].map(kind => `Settings.${key.capitalize()}.${kind}`))
  ].filter(key => getProperty(lang, `CROWLEYS_QOL.${key}`) === undefined);
  check("every 1.2.6 text exists", !missing.length, missing.join());

  const scn = { id: "m6", grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [] };
  scn.tokens = Object.assign([], { get: id => scn.tokens.find(t => t.id === id) });
  const place = (id, actor, x, y = 0) => {
    const t = flagged({ uuid: `Scene.m6.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scn, x, y, width: 1, height: 1,
      disposition: -1, hidden: false, isOwner: true, flags: {}, moves: [],
      async update(data) { this.moves.push(data); for (const [k, v] of Object.entries(data)) setProperty(this, k, v); this._source = { x: this.x, y: this.y, width: 1, height: 1 }; } });
    t._source = { x, y, width: 1, height: 1 };
    actor.getActiveTokens = () => [t];
    actor.toggleStatusEffect = async (status, { active }) => { if (active) actor.statuses.add(status); else actor.statuses.delete(status); };
    scn.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };
  const realScenes = game.scenes.get;
  game.scenes.get = id => (id === "m6" ? scn : realScenes(id));
  canvas.scene = scn;
  CONFIG.Canvas = { polygonBackends: { move: { testCollision: () => false } } };
  const at = token => token._source.x;

  /* The mover */
  const puller = place("puller", makeActor("m6-puller", "Puller"), 0, 900);
  const pulled = place("pulled", makeActor("m6-pulled", "Pulled"), 400, 900);
  const p1 = await pullToken(puller, pulled, 2);
  check("a pull moves the creature toward the puller", p1?.spaces === 2 && at(pulled) === 200, JSON.stringify(p1));
  pulled._source.x = 100; pulled.x = 100;
  const p2 = await pullToken(puller, pulled, 2);
  check("a pull never carries the creature through or onto the puller", p2?.spaces === 0 && at(pulled) === 100, JSON.stringify(p2));
  const p3 = await moveToken(pulled, COMPASS.s, 1);
  check("a compass step moves one space that way", p3?.spaces === 1 && pulled._source.y === 1000 && at(pulled) === 100, JSON.stringify(pulled._source));

  /* Failed saves from a card */
  const wizard = makeActor("m6-wiz", "Wizard");
  place("wiz", wizard, 0);
  const ogre = makeActor("m6-ogre", "Ogre");
  const ogreTok = place("ogre", ogre, 200);
  const saveCard = (id, actor, identifier, { author = gm, targets = [ogreTok], flags = {} } = {}) => {
    const activity = { type: "save", item: { name: identifier, system: { identifier }, actor }, actor, save: { dc: { value: 15 } } };
    const c = makeMessage({ id, type: "usage", author, speaker: { actor: actor.id, scene: "m6", token: actor.getActiveTokens()[0].id }, flags,
      system: { targets: targets.map(t => ({ token: t.uuid, actor: t.actor.uuid, name: t.name })) } });
    c.getAssociatedActivity = () => activity;
    return c;
  };
  const saveRoll = (id, actor, from, total) => {
    const r = new D20Roll("1d20", {}, { target: 15 });
    r._total = total;
    const m = makeMessage({ id, type: "save", rolls: [r], speaker: { actor: actor.id }, system: {} });
    m.getOriginatingMessage = () => from;
    return m;
  };
  const fire = async m => { Hooks.callAll("createChatMessage", m, {}, "gm"); await tick(); };

  const wave = saveCard("m6-wave", wizard, "thunderwave");
  await fire(saveRoll("m6-pass", ogre, wave, 16));
  check("a passed save from a Thunderwave card moves nothing", at(ogreTok) === 200);
  const failed = saveRoll("m6-fail", ogre, wave, 9);
  await fire(failed);
  check("a failed save from a Thunderwave card pushes 10 ft away from the caster", at(ogreTok) === 400, JSON.stringify(ogreTok._source));
  await fire(saveRoll("m6-again", ogre, wave, 9));
  check("each creature is moved once per card", at(ogreTok) === 400);
  failed.rolls[0]._total = 18;
  Hooks.callAll("updateChatMessage", failed, { rolls: [] }, {}, "gm");
  await tick();
  check("a failed save rerolled to a success takes the push back", at(ogreTok) === 200, JSON.stringify(ogreTok._source));

  const stranger = makeActor("m6-stranger", "Stranger");
  place("stranger", stranger, 1200);
  stranger.testUserPermission = user => user.isGM;
  await fire(saveRoll("m6-forged", ogre, saveCard("m6-forgedcard", stranger, "thunderwave", { author: player }), 3));
  check("a card a player wrote for a caster they don't own moves nothing", at(ogreTok) === 200);
  const elsewhere = makeActor("m6-else", "Elsewhere");
  place("else", elsewhere, 1500);
  await fire(saveRoll("m6-other", elsewhere, wave, 3));
  check("a creature that isn't among the card's targets isn't moved", at(scn.tokens.get("else")) === 1500);

  const goblin = makeActor("m6-gob", "Goblin");
  const gobTok = place("gob", goblin, 300, 300);
  const psion = makeActor("m6-psion", "Psion");
  place("psion", psion, 0, 300);
  await fire(saveRoll("m6-tk0", goblin, saveCard("m6-tkcard0", psion, "telekinetic", { targets: [gobTok] }), 3));
  check("a shove card with no way picked moves nothing", at(gobTok) === 300);
  await fire(saveRoll("m6-tk1", goblin, saveCard("m6-tkcard1", psion, "telekinetic", { targets: [gobTok], flags: { [MODULE_ID]: { moveWay: "toward" } } }), 3));
  check("Telekinetic's shove moves 5 ft toward the feat's user", at(gobTok) === 200, JSON.stringify(gobTok._source));
  await fire(saveRoll("m6-tk2", goblin, saveCard("m6-tkcard2", psion, "telekinetic", { targets: [gobTok], flags: { [MODULE_ID]: { moveWay: "n" } } }), 3));
  check("a way the row doesn't offer is ignored", at(gobTok) === 200 && gobTok._source.y === 300);

  const knight = makeActor("m6-knight", "Knight");
  place("knight", knight, 0, 600);
  const brute = makeActor("m6-brute", "Brute");
  const bruteTok = place("brute", brute, 100, 600);
  await fire(saveRoll("m6-bash", brute, saveCard("m6-bashcard", knight, "shield-master", { targets: [bruteTok], flags: { [MODULE_ID]: { moveWay: "prone" } } }), 3));
  check("Shield Bash's Prone choice knocks the creature Prone on a failed save", brute.statuses.has("prone") && at(bruteTok) === 100);

  const lure = makeActor("m6-lure", "Lurer");
  place("lure", lure, 0, 1200);
  const fish = makeActor("m6-fish", "Fish");
  const fishTok = place("fish", fish, 600, 1200);
  const notesBefore = created.length;
  await fire(saveRoll("m6-lure-save", fish, saveCard("m6-lurecard", lure, "lightning-lure", { targets: [fishTok] }), 3));
  check("Lightning Lure pulls 10 ft and tells the GM when the creature is still out of reach", at(fishTok) === 400
    && created.slice(notesBefore).some(data => String(data.content ?? "").includes("takes no damage")));

  /* Thorn Whip */
  const druid = makeActor("m6-druid", "Druid");
  const druidTok = place("druid", druid, 2000, 0);
  const wolf = makeActor("m6-wolf", "Wolf");
  const wolfTok = place("wolf", wolf, 2400, 0);
  const whipSpell = { type: "spell", name: "Thorn Whip", img: "", uuid: "Item.m6-whip", system: { identifier: "thorn-whip" } };
  const whip = makeMessage({ id: "m6-whip", type: "attack", author: player, speaker: { actor: druid.id, scene: "m6", token: druidTok.id },
    system: { targets: [{ token: wolfTok.uuid, actor: wolf.uuid }] } });
  whip.getAssociatedItem = () => whipSpell;
  druid.testUserPermission = user => user.isGM;
  check("thornWhip refuses a player who doesn't own the caster", (await ask("thornWhip", { messageId: "m6-whip", target: wolfTok.uuid, distance: 10 })) === false && at(wolfTok) === 2400);
  druid.testUserPermission = () => true;
  check("thornWhip refuses a creature that isn't a saved target", (await ask("thornWhip", { messageId: "m6-whip", target: ogreTok.uuid, distance: 10 })) === false && at(ogreTok) === 200);
  await ask("thornWhip", { messageId: "m6-whip", target: wolfTok.uuid, distance: 10 });
  const whipEntry = getProperty(whip, `flags.${MODULE_ID}.used`)?.[0];
  check("thornWhip pulls the target 10 ft and saves an undo", at(wolfTok) === 2200 && whipEntry?.refundable === true, JSON.stringify(whipEntry));
  check("one pull per attack", (await ask("thornWhip", { messageId: "m6-whip", target: wolfTok.uuid, distance: 10 })) === false);
  await ask("thornWhipUndo", { messageId: "m6-whip", index: 0 });
  check("thornWhipUndo moves it back", at(wolfTok) === 2400);
  check("Thorn Whip's button shows under a hit with the spell", !!thornWhip.findSource(druid, { message: makeMessage({ id: "m6-whip2", type: "attack" }), roll: new D20Roll("1d20") }) === false
    && !!thornWhip.findSource(druid, { message: Object.assign(makeMessage({ id: "m6-whip3", type: "attack" }), { getAssociatedItem: () => whipSpell }), roll: new D20Roll("1d20") }));

  /* Arcane Shot */
  const archer = makeActor("m6-archer", "Archer");
  const archerTok = place("archer", archer, 0, 1500);
  const target = makeActor("m6-target", "Target");
  const targetTok = place("target", target, 500, 1500);
  const shot = makeItem(archer, "arcane-shot", { uses: { value: 2, max: 2, spent: 0 } });
  shot.update = async data => { shot.system.uses.spent = data["system.uses.spent"]; shot.system.uses.value = 2 - shot.system.uses.spent; };
  const blindEffect = { documentName: "ActiveEffect", uuid: "Compendium.test.Item.shadow.ActiveEffect.e", statuses: new Set(["blinded"]), showIcon: 1, inCompendium: true,
    toObject() { return { _id: "e", name: "Shadow Shot", statuses: ["blinded"], duration: { expiry: "targetEnd" } }; } };
  const shadowSave = { type: "save", uuid: `${archer.uuid}.Item.shadow.Activity.s`, save: { ability: new Set(["wis"]), dc: { value: 14 } }, applicableEffects: [blindEffect], actor: archer };
  const shadow = makeItem(archer, "shadow-shot", { activities: [shadowSave] });
  shadowSave.item = shadow;
  const bow = { type: "weapon", name: "Longbow", uuid: "Item.m6-bow", system: { identifier: "longbow", type: { value: "martialR" }, properties: new Set(["amm"]) } };
  const hitWith = (id, weapon) => {
    const m = makeMessage({ id, type: "damage", author: player, rolls: [new DamageRoll("1d8", {}, { type: "piercing" })], speaker: { actor: archer.id, scene: "m6", token: archerTok.id },
      system: { targets: [{ token: targetTok.uuid, actor: target.uuid }] } });
    m.getAssociatedItem = () => weapon;
    m.getAssociatedActivity = () => ({ type: "attack" });
    return m;
  };
  check("Arcane Shot shows under an Ammunition weapon's hit", !!arcaneShot.findSource(archer, { message: hitWith("m6-as1", bow) }));
  const sword = { ...bow, system: { ...bow.system, type: { value: "martialM" }, properties: new Set() } };
  check("Arcane Shot skips a melee weapon", arcaneShot.findSource(archer, { message: hitWith("m6-as2", sword) }) === null);
  const shotHit = hitWith("m6-as3", bow);
  await game.settings.set(MODULE_ID, "arcaneShotAutoSaves", true);
  check("arcaneShotSave refuses a damage roll with no open Arcane Shot", (await ask("arcaneShotSave", { messageId: shotHit.id, target: targetTok.uuid })) === false);
  shotHit.flags[MODULE_ID] = { used: [{ id: "arcaneShot", option: "shadow", name: "Shadow Shot" }] };
  archer.testUserPermission = user => user.isGM;
  check("arcaneShotSave refuses a player who doesn't own the archer", (await ask("arcaneShotSave", { messageId: shotHit.id, target: targetTok.uuid })) === false);
  archer.testUserPermission = () => true;
  const saveRollFor = new D20Roll("1d20", {}, { target: 14 });
  saveRollFor._total = 6;
  target.rollSavingThrow = async () => [saveRollFor];
  const effectsBefore = created.length;
  await ask("arcaneShotSave", { messageId: shotHit.id, target: targetTok.uuid });
  const placed = created.slice(effectsBefore).map(data => data.effect).filter(Boolean);
  check("a failed save places the option's effect with its own duration", placed.length === 1 && placed[0].flags?.[MODULE_ID]?.arcaneShot === "shadow"
    && placed[0].duration?.expiry === "targetEnd" && placed[0].origin === shadowSave.uuid, JSON.stringify(placed));
  check("the entry records the failed save", getProperty(shotHit, `flags.${MODULE_ID}.used`)?.[0]?.result === "failed");
  await game.settings.set(MODULE_ID, "arcaneShotAutoSaves", false);

  /* Curving Shot */
  makeItem(archer, "curving-shot");
  const missed = makeMessage({ id: "m6-miss", type: "attack", author: player, speaker: { actor: archer.id } });
  missed.getAssociatedItem = () => bow;
  const missRoll = new D20Roll("1d20", {}, { target: 18 });
  missRoll._total = 9;
  check("Curving Shot shows under a missed Ammunition attack", !!curvingShot.findSource(archer, { message: missed, roll: missRoll }));
  const hitRoll = new D20Roll("1d20", {}, { target: 5 });
  hitRoll._total = 12;
  check("Curving Shot stays off a hit", curvingShot.findSource(archer, { message: missed, roll: hitRoll }) === null);

  /* F1 (1.3.0 test pass): the ricochet's attack puts the arrow back */
  const { spendNoAmmo, onFreeAmmo } = await load("scripts/roll-mods/card-rolls.js");
  const ricochet = { uuid: "Actor.m6-archer.Item.bow.Activity.atk", actor: { items: { get: id => (id === "arrows" ? { system: { quantity: 22 } } : undefined) } } };
  const spend = () => ({ id: "arrows", quantity: 21, destroy: false });
  spendNoAmmo(ricochet);
  const free = spend();
  onFreeAmmo([], { subject: ricochet, ammoUpdate: free });
  check("Curving Shot's attack leaves the arrows as they were", free.quantity === 22 && free.destroy === false);
  const normal = spend();
  onFreeAmmo([], { subject: ricochet, ammoUpdate: normal });
  check("the next attack from that activity spends an arrow again", normal.quantity === 21);

  /* Gathered Swarm and Shield Bash */
  const ranger = makeActor("m6-ranger", "Ranger");
  makeItem(ranger, "gathered-swarm");
  const rangerHit = hitWith("m6-gs", sword);
  rangerHit.speaker = { actor: ranger.id };
  check("Gathered Swarm shows under an attack hit", !!gatheredSwarm.findSource(ranger, { message: rangerHit }));
  const basher = makeActor("m6-basher", "Basher");
  makeItem(basher, "shield-master", { activities: [{ type: "save", name: "Shield Bash" }] });
  const bashHit = hitWith("m6-sb", sword);
  bashHit.speaker = { actor: basher.id };
  check("Shield Bash needs an equipped shield", shieldBash.findSource(basher, { message: bashHit }) === null);
  basher.system.attributes.ac = { equippedShield: true };
  check("Shield Bash shows under a melee hit with a shield", !!shieldBash.findSource(basher, { message: bashHit }));

  /* Cold Caster */
  const frost = makeActor("m6-frost", "Frost Mage");
  const frostTok = place("frost", frost, 3000);
  makeItem(frost, "cold-caster");
  const chilled = makeActor("m6-chilled", "Chilled");
  const chilledTok = place("chilled", chilled, 3200);
  const coldHit = makeMessage({ id: "m6-cold", type: "damage", author: player, rolls: [new DamageRoll("1d10", {}, { type: "cold" })],
    speaker: { actor: frost.id, scene: "m6", token: frostTok.id }, system: { targets: [{ token: chilledTok.uuid, actor: chilled.uuid }] } });
  coldHit.getAssociatedActivity = () => ({ type: "attack" });
  check("Cold Caster shows under a Cold damage hit", !!coldCaster.findSource(frost, { message: coldHit }));
  const fireHit = makeMessage({ id: "m6-fire", type: "damage", rolls: [new DamageRoll("1d10", {}, { type: "fire" })], speaker: { actor: frost.id } });
  fireHit.getAssociatedActivity = () => ({ type: "attack" });
  check("Cold Caster skips other damage types", coldCaster.findSource(frost, { message: fireHit }) === null);
  frost.testUserPermission = user => user.isGM;
  check("coldCaster refuses a player who doesn't own the caster", (await ask("coldCaster", { messageId: "m6-cold", target: chilledTok.uuid })) === false);
  frost.testUserPermission = () => true;
  const frostBefore = created.length;
  await ask("coldCaster", { messageId: "m6-cold", target: chilledTok.uuid });
  const frostbite = created.slice(frostBefore).map(data => data.effect).find(Boolean);
  check("coldCaster places Frostbite with -1d4 on saves", frostbite?.flags?.[MODULE_ID]?.frostbite === frost.uuid
    && frostbite.system?.changes?.[0]?.value === "-1d4", JSON.stringify(frostbite));
  check("one Frostbite per hit", (await ask("coldCaster", { messageId: "m6-cold", target: chilledTok.uuid })) === false);
  const deleted = [];
  chilled.effects = [flagged({ id: "fb", flags: { [MODULE_ID]: { frostbite: frost.uuid } }, _stats: { createdTime: 1 } })];
  chilled.deleteEmbeddedDocuments = async (type, ids) => { deleted.push(...ids); };
  await fire(saveRoll("m6-chill-save", chilled, null, 12));
  check("Frostbite ends once the creature rolls a save", deleted.includes("fb"));

  /* Thunder Pulse */
  const armorer = makeActor("m6-armor", "Armorer");
  const armorTok = place("armor", armorer, 3500);
  const pulse = { type: "weapon", name: "Thunder Pulse", img: "", uuid: `${armorer.uuid}.Item.pulse`, actor: armorer,
    system: { identifier: "thunder-pulse", type: { value: "simpleM" }, properties: new Set() } };
  const struck = makeActor("m6-struck", "Struck");
  const struckTok = place("struck", struck, 3600);
  const pulseHit = makeMessage({ id: "m6-pulse", type: "damage", author: player, rolls: [new DamageRoll("1d8", {}, { type: "thunder" })],
    speaker: { actor: armorer.id, scene: "m6", token: armorTok.id }, system: { targets: [{ token: struckTok.uuid, actor: struck.uuid }] } });
  pulseHit.getAssociatedItem = () => pulse;
  pulseHit.getAssociatedActivity = () => ({ type: "attack", uuid: `${pulse.uuid}.Activity.a`, applicableEffects: [] });
  const rules = [...await game.settings.get(MODULE_ID, "conditionRules")];
  await game.settings.set(MODULE_ID, "conditionRules", rules.filter(key => key !== "thunderPulse"));
  check("Thunder Pulse needs its Condition Rules tick", thunderPulse.enabled() === false
    && (await ask("thunderPulse", { messageId: "m6-pulse", target: struckTok.uuid })) === false);
  await game.settings.set(MODULE_ID, "conditionRules", [...new Set([...rules, "thunderPulse"])]);
  check("Thunder Pulse shows under the pulse's hit", thunderPulse.enabled() && !!thunderPulse.findSource(armorer, { message: pulseHit }));
  armorer.testUserPermission = user => user.isGM;
  check("thunderPulse refuses a player who doesn't own the armorer", (await ask("thunderPulse", { messageId: "m6-pulse", target: struckTok.uuid })) === false);
  armorer.testUserPermission = () => true;
  const pulseBefore = created.length;
  await ask("thunderPulse", { messageId: "m6-pulse", target: struckTok.uuid });
  const mark = created.slice(pulseBefore).map(data => data.effect).find(Boolean);
  check("thunderPulse places the mark that marks.js reads", mark?.flags?.[MODULE_ID]?.mark === "thunderPulse" && markOf(mark)?.key === "thunderPulse", JSON.stringify(mark));
  await game.settings.set(MODULE_ID, "conditionRules", rules);

  /* Review cases */
  const { keepQuiet } = await load("scripts/roll-mods/card-rolls.js");
  const usage = { [MODULE_ID]: { quiet: true, noRolls: true } };
  const dialog = { configure: true };
  const cardData = { data: { flags: { rsreforged: { quickRoll: true } } } };
  keepQuiet({}, usage, dialog, cardData);
  check("a noRolls card rolls nothing by itself, RSR's quick roll included", usage.subsequentActions === false && dialog.configure === false
    && cardData.data.flags.rsreforged.quickRoll === false);

  const shotCard = makeMessage({ id: "m6-shotcard", type: "usage", author: player, speaker: { actor: archer.id }, flags: { [MODULE_ID]: { arcaneShotFrom: "m6-as4" } },
    system: { targets: [{ token: targetTok.uuid, actor: target.uuid }] } });
  shotCard.getAssociatedActivity = () => shadowSave;
  const shotHit2 = hitWith("m6-as4", bow);
  shotHit2.flags[MODULE_ID] = { used: [{ id: "arcaneShot", option: "shadow", name: "Shadow Shot" }] };
  const cardBefore = created.length;
  const cardSave = saveRoll("m6-shotsave", target, shotCard, 5);
  cardSave.rolls[0].options.target = 14;
  await fire(cardSave);
  check("a failed save from a posted Arcane Shot card places the effect", created.slice(cardBefore).some(data => data.effect?.flags?.[MODULE_ID]?.arcaneShot === "shadow")
    && getProperty(shotHit2, `flags.${MODULE_ID}.used`)?.[0]?.saveId === "m6-shotsave", JSON.stringify(getProperty(shotHit2, `flags.${MODULE_ID}.used`)));

  druid.testUserPermission = user => user.isGM;
  wolfTok._source.x = 2200; wolfTok.x = 2200;
  wolfTok.flags[MODULE_ID] = { pushedFrom: { x: 2400, y: 0 }, pushedTo: { x: 2200, y: 0 } };
  whip.flags[MODULE_ID].used[0].refunded = false;
  check("thornWhipUndo refuses a player who doesn't own the caster", (await ask("thornWhipUndo", { messageId: "m6-whip", index: 0 })) === false && at(wolfTok) === 2200);
  druid.testUserPermission = () => true;

  const crowd = saveCard("m6-crowd", wizard, "thunderwave", { targets: [] });
  const imp = place("imp", makeActor("m6-imp", "Imp"), 100, 2000);
  const elf = place("elf", makeActor("m6-elf", "Elf"), 0, 2200);
  wizard.getActiveTokens = () => [scn.tokens.get("wiz")];
  Hooks.callAll("createChatMessage", saveRoll("m6-crowd1", imp.actor, crowd, 3), {}, "gm");
  Hooks.callAll("createChatMessage", saveRoll("m6-crowd2", elf.actor, crowd, 3), {}, "gm");
  await tick(80);
  const doneList = crowd.flags[MODULE_ID]?.moveDone ?? [];
  check("two saves from one card at once both move and both stay recorded", doneList.length === 2 && doneList.every(each => each.moved), JSON.stringify(doneList));

  const { GUST_TURN_PROMPTS } = await load("scripts/roll-mods/turn-prompts.js");
  check("Gust of Wind's end-of-turn prompt is a turnPrompts tick added once", GUST_TURN_PROMPTS.join() === "gustOfWind"
    && ADDED_CHOICES.some(b => b.flag === "gustPromptAdded" && b.setting === "turnPrompts")
    && getProperty(lang, "CROWLEYS_QOL.Settings.TurnPrompts.GustOfWind") !== undefined);

  game.scenes.get = realScenes;
  canvas.scene = null;
  delete CONFIG.Canvas;
}

/* ---------- 1.3.0: Lucky, Mirror Image and retaliation spells ---------- */
{
  const { GROUPS } = await load("scripts/settings.js");
  const { getReaction } = await load("scripts/roll-mods/reactions.js");
  const { luckyReasons, luckyOffers, luckyLate, luckyAgainst } = await load("scripts/roll-mods/modifiers/lucky.js");
  const { spendOffers } = await load("scripts/roll-mods/modifiers/declared-reactions.js");
  const { mirrorImage, duplicates } = await load("scripts/roll-mods/modifiers/mirror-image.js");
  const { armorOfAgathys, fireShield, deathArmor, wardType } = await load("scripts/roll-mods/modifiers/retaliation.js");

  const keys = ["luckyEnabled", "mirrorImageEnabled", "armorOfAgathysEnabled", "armorOfAgathysAutomatic", "fireShieldEnabled", "fireShieldAutomatic", "deathArmorEnabled", "deathArmorAutomatic"];
  check("the eight 1.3.0 settings are registered and each sits in one settings tab",
    keys.every(key => registry.has(`${MODULE_ID}.${key}`) && GROUPS.filter(group => group.keys.includes(key)).length === 1));
  check("the 1.3.0 reactions are registered", ["luckyAgainst", "mirrorImage", "armorOfAgathys", "fireShield", "deathArmor"].every(id => !!getReaction(id)));
  const missing = [
    "Advantage.OfferWhy.lucky", "Advantage.LuckyWhy", ...["Late", "LateUsed", "Against", "AgainstUsed", "LateCancelled", "NoPoints", "Refused"].map(k => `Lucky.${k}`),
    ...["Use", "Diverted", "Held", "Undo", "Refused"].map(k => `MirrorImage.${k}`),
    ...["Agathys", "FireShield", "DeathArmor"].flatMap(row => [`Retaliation.${row}.Use`, `Retaliation.${row}.Used`]), "Retaliation.Agathys.Effect", "Retaliation.Refused",
    ...keys.flatMap(key => ["Name", "Hint"].map(kind => `Settings.${key.capitalize()}.${kind}`))
  ].filter(key => getProperty(lang, `CROWLEYS_QOL.${key}`) === undefined);
  check("every 1.3.0 text exists", !missing.length, missing.join());

  class D20Die extends Term {
    toJSON() { return { faces: this.faces, total: this.total, results: this.results.map(r => ({ ...r })), modifiers: this.modifiers ?? [] }; }
    static fromData(data) { return new D20Die({ ...data }); }
  }
  const d20 = (total, options = {}) => {
    const roll = new D20Roll("1d20", {}, options);
    roll.terms[0] = new D20Die({ faces: 20, total, results: [{ result: total, active: true }], modifiers: [] });
    roll._total = total;
    return roll;
  };
  const scn = { grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [] };
  scn.tokens = Object.assign([], { get: id => scn.tokens.find(t => t.id === id) });
  const place = (id, actor, x, disposition = 1) => {
    const t = flagged({ uuid: `Scene.b13.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scn, x, y: 0, width: 1, height: 1, disposition, hidden: false, flags: {} });
    t._source = { x, y: 0, width: 1, height: 1 };
    scn.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };
  const realScenes = game.scenes.get;
  game.scenes.get = id => (id === "b13" ? scn : realScenes(id));
  const ask = (action, data, user = player) => CONFIG.queries[`${MODULE_ID}.${action}`](data, { user });
  const send = (reaction, message, actor, source, data = {}, user = player) => ask("reaction", {
    id: reaction.id, messageId: message.id, rollIndex: 0, actorUuid: actor.uuid, sourceUuid: source.uuid, data
  }, user);
  const offers = (reaction, message, user = player) => reaction.findSources({ message, roll: message.rolls[0], rollIndex: 0, rollType: "d20", user, used: [] });
  const feature = (actor, identifier, extra = {}) => {
    const item = makeItem(actor, identifier, extra);
    Object.assign(item, { documentName: "Item", type: "feat", isOwner: true });
    item.update = async data => {
      if ("system.uses.spent" in data) { item.system.uses.spent = data["system.uses.spent"]; item.system.uses.value = item.system.uses.max - item.system.uses.spent; }
    };
    docs.set(item.uuid, item);
    return item;
  };
  const effectOn = (actor, id, data = {}) => {
    const effect = flagged({ id, uuid: `${actor.uuid}.ActiveEffect.${id}`, parent: actor, disabled: false, flags: {}, system: { changes: [] }, _stats: {}, ...data });
    effect.update = async changes => { for (const [k, v] of Object.entries(changes)) setProperty(effect, k, v); };
    actor.effects.push(effect);
    docs.set(effect.uuid, effect);
    return effect;
  };
  const melee = { getActionType: () => "mwak" };
  const attack = (attacker, token, total, targets, { activity = melee, critical = false } = {}) => {
    const roll = d20(total, { target: targets[0]?.ac });
    roll.isCritical = critical;
    const m = makeMessage({ id: `b13m${++itemCount}`, type: "attack", rolls: [roll], speaker: { actor: attacker.id, scene: "b13", token: token.id }, system: { targets } });
    m.getAssociatedActivity = () => activity;
    return m;
  };
  const used = message => getProperty(message, `flags.${MODULE_ID}.used`) ?? [];
  const orc = makeActor("b13-orc", "Orc");
  const orcToken = place("orc", orc, 0, -1);

  /* Lucky */
  const lucky = makeActor("b13-lucky", "Lucky");
  const luck = feature(lucky, "lucky", { uses: { value: 2, max: 2, spent: 0 } });
  const luckyToken = place("lucky", lucky, 100);
  const tag = luckyReasons(lucky)[0];
  check("Lucky draws an off Advantage tag in the holder's own dialog", tag?.who === "lucky" && tag.mode === 1 && tag.off === true && tag.item === luck.uuid);
  const halfling = makeActor("b13-half", "Halfling");
  feature(halfling, "lucky");
  check("a Lucky with no Luck Points (a Halfling's or a monster's) draws no tag", luckyReasons(halfling).length === 0);
  const offer = luckyOffers(orc, luckyToken)[0];
  check("the GM's attack dialog gets a grey Disadvantage offer for a Lucky target", offer?.who === "offer" && offer.key === "lucky" && offer.mode === -1 && offer.off === true);
  check("no offer when the holder attacks", luckyOffers(lucky, luckyToken).length === 0);
  Hooks.callAll("dnd5e.postD20TestRollConfiguration", [{ options: { [MODULE_ID]: { reasons: [{ ...tag }] } } }]);
  await tick(10);
  check("an off Lucky tag spends nothing", luck.system.uses.value === 2);
  Hooks.callAll("dnd5e.postD20TestRollConfiguration", [{ options: { [MODULE_ID]: { reasons: [{ ...tag, off: false }] } } }]);
  await tick(10);
  check("rolling with the Lucky tag on spends a Luck Point", luck.system.uses.value === 1);
  await spendOffers([{ ...offer, off: false }]);
  check("the GM's offer turned on spends the holder's point", luck.system.uses.value === 0);
  luck.system.uses = { value: 2, max: 2, spent: 0 };

  check("the late Lucky buttons wait for Allow Advantage and Disadvantage After the Roll", !luckyLate.enabled() && !luckyAgainst.enabled());
  await game.settings.set(MODULE_ID, "lateAdvantage", true);
  const save = makeMessage({ id: "b13-save", type: "save", rolls: [d20(6, { target: 14 })], speaker: { actor: lucky.id }, system: { type: "ability" } });
  check("Lucky shows under the holder's own failed save", !!luckyLate.findSource(lucky, { message: save, roll: save.rolls[0] }));
  const onRoll = d20(6, { target: 14, [MODULE_ID]: { reasons: [{ ...tag, off: false }] } });
  check("no late Lucky when the tag was already on", luckyLate.findSource(lucky, { message: save, roll: onRoll }) === null);
  const death = makeMessage({ id: "b13-death", type: "save", rolls: [d20(6)], speaker: { actor: lucky.id }, system: { type: "death" } });
  check("no late Lucky under a death save", luckyLate.findSource(lucky, { message: death, roll: death.rolls[0] }) === null);
  await luckyLate.use({ message: save, rollIndex: 0, actor: lucky });
  check("the late button adds Advantage and spends a point", save.updates[0]?.rolls?.[0]?.options?.advantageMode === 1 && luck.system.uses.value === 1,
    JSON.stringify(save.updates[0]?.rolls?.[0]?.options));

  const atLucky = (total = 15) => attack(orc, orcToken, total, [{ token: luckyToken.uuid, actor: lucky.uuid, name: "Lucky", ac: 14 }]);
  check("Lucky is offered under an attack that hits the holder", offers(luckyAgainst, atLucky()).some(s => s.actor === lucky));
  check("no Lucky under a visible miss", offers(luckyAgainst, atLucky(10)).length === 0);
  const unlucky = atLucky();
  const other = feature(orc, "lucky", { uses: { value: 1, max: 1, spent: 0 } });
  check("luckyAgainst refuses another creature's feat", (await send(luckyAgainst, unlucky, lucky, other)) === false);
  const bystander = makeActor("b13-by", "Bystander");
  const byLuck = feature(bystander, "lucky", { uses: { value: 1, max: 1, spent: 0 } });
  check("luckyAgainst refuses a holder the attack doesn't target", (await send(luckyAgainst, unlucky, bystander, byLuck)) === false);
  check("luckyAgainst gives the attack Disadvantage and spends a point", (await send(luckyAgainst, unlucky, lucky, luck)) === true
    && unlucky.updates.at(-1)?.rolls?.[0]?.options?.advantageMode === -1 && luck.system.uses.value === 0);
  check("one Lucky per attack", (await send(luckyAgainst, unlucky, lucky, luck)) === false);
  await game.settings.set(MODULE_ID, "lateAdvantage", false);

  /* Mirror Image */
  const mage = makeActor("b13-mage", "Mage");
  const mirror = feature(mage, "mirror-image");
  mirror.type = "spell";
  const mageToken = place("mage", mage, 100);
  const dupe = id => effectOn(mage, id, { system: { changes: [{ key: "flags.dnd-players-handbook.mirrorImages", value: 1 }], origin: { item: mirror.uuid } } });
  const dups = ["dA", "dB", "dC"].map(dupe);
  const atMage = (total = 15, extra = {}) => attack(orc, orcToken, total, [{ token: mageToken.uuid, actor: mage.uuid, name: "Mage", ac: 13 }], extra);
  check("Mirror Image counts the duplicates that are up", duplicates(mage).length === 3);
  dups[0].duration = { expired: true };
  check("a duplicate that ran out in combat doesn't count", duplicates(mage).length === 2);
  dups[0].duration = {};
  check("Mirror Image is offered under a hit on the caster", offers(mirrorImage, atMage()).some(s => s.actor === mage && s.source.uses === 3));
  check("no Mirror Image under a visible miss", offers(mirrorImage, atMage(9)).length === 0);
  orc.statuses.add("blinded");
  check("no Mirror Image against a Blinded attacker", offers(mirrorImage, atMage()).length === 0);
  orc.statuses.delete("blinded");
  orc.system.attributes.senses = { ranges: { truesight: 60 } };
  check("no Mirror Image against Truesight", offers(mirrorImage, atMage()).length === 0);
  orc.system.attributes.senses = { blindsight: 10 };
  check("the older senses shape counts too", offers(mirrorImage, atMage()).length === 0);
  orc.system.attributes.senses = {};
  const diverted = atMage(15);
  check("a forged source is refused", (await send(mirrorImage, diverted, mage, luck)) === false);
  check("the GM side sends the hit to a duplicate on a 3 or higher", (await send(mirrorImage, diverted, mage, mirror)) === true
    && diverted.updates[0]?.["system.targets"]?.[0]?.ac === 16 && duplicates(mage).length === 2, JSON.stringify(diverted.updates[0]?.["system.targets"]));
  const imageEntry = used(diverted)[0];
  check("its entry records the dice and an undo", imageEntry?.diverted === true && imageEntry.refundable === true && imageEntry.results?.length >= 1, JSON.stringify(imageEntry));
  check("one Mirror Image roll per attack", (await send(mirrorImage, diverted, mage, mirror)) === false);
  check("the undo lands the hit again and brings the duplicate back", (await mirrorImage.undo({ message: diverted, entryIndex: 0, entry: imageEntry, actor: mage })) === true
    && diverted.updates.at(-1)?.["system.targets"]?.[0]?.ac === 13 && duplicates(mage).length === 3);
  const crit = atMage(21, { critical: true });
  check("a Critical Hit sent to a duplicate blanks the AC so dnd5e shows a miss", (await send(mirrorImage, crit, mage, mirror)) === true
    && crit.updates[0]?.["system.targets"]?.[0]?.ac === null);
  dups.forEach(effect => { effect.disabled = false; });
  const realRoll = globalThis.Roll;
  globalThis.Roll = class extends realRoll { constructor(...args) { super(...args); this.terms[0].results = [{ result: 2, active: true }, { result: 1, active: true }, { result: 2, active: true }]; } };
  const held = atMage(15);
  const heldDone = await send(mirrorImage, held, mage, mirror);
  globalThis.Roll = realRoll;
  check("all d6s under 3: the hit stands, the roll is recorded and nothing is undone", heldDone === true && used(held)[0]?.diverted === false
    && !("system.targets" in (held.updates[0] ?? {})) && duplicates(mage).length === 3 && !used(held)[0]?.refundable, JSON.stringify(used(held)));
  // A Dice So Nice animation that never ends (window not drawing frames) must not hold the reaction
  dups.forEach(effect => { effect.disabled = false; });
  game.dice3d = { showForRoll: () => new Promise(() => {}) };
  const hung = atMage(15);
  const hungDone = await send(mirrorImage, hung, mage, mirror);
  check("a dice animation that never ends doesn't stop the reaction", hungDone === true && used(hung)[0]?.id === "mirrorImage", String(hungDone));
  check("the busy key is cleared: a repeat is refused by the rule, not left pending", (await send(mirrorImage, hung, mage, mirror)) === false && used(hung).length === 1);
  dups.forEach(effect => { effect.disabled = false; });
  const hungNext = atMage(15);
  check("a later reaction on another attack still goes through", (await send(mirrorImage, hungNext, mage, mirror)) === true && used(hungNext).length === 1);
  delete game.dice3d;
  // A hidden window shows the roll but doesn't wait for it (N4)
  const { showDice } = await load("scripts/roll-mods/rolls.js");
  let shownHidden = 0;
  game.dice3d = { showForRoll: () => { shownHidden++; return new Promise(() => {}); } };
  Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  const hiddenStart = Date.now();
  await showDice({}, game.user, true);
  delete document.hidden;
  check("a hidden window shows the dice and returns at once", shownHidden === 1 && Date.now() - hiddenStart < 1000);
  // One use left reads in the singular (N5)
  const pluralStrings = [];
  (function walk(node) { for (const v of Object.values(node)) typeof v === "string" ? pluralStrings.push(v) : walk(v); })(lang.CROWLEYS_QOL);
  check("no string says \"uses left\" after a number placeholder", !pluralStrings.some(text => /\{(uses|left)\} uses left/.test(text)));
  await game.settings.set("dnd5e", "attackRollVisibility", "none");
  check("with hit or miss hidden the button shows on a miss", offers(mirrorImage, atMage(9)).length === 1);
  check("but the GM side refuses a miss", (await send(mirrorImage, atMage(9), mage, mirror)) === false);
  await game.settings.set("dnd5e", "attackRollVisibility", "all");

  /* Armor of Agathys */
  const warlock = makeActor("b13-wl", "Warlock");
  const frostRolls = [];
  const frost = { id: "dnd5eactivity200", type: "damage", rollDamage: async (...args) => { frostRolls.push({ scaling: 0, args }); } };
  const cast = { id: "dnd5eactivity000", type: "heal", uuid: "cast" };
  const agathys = feature(warlock, "armor-of-agathys", { activities: [cast, frost] });
  agathys.type = "spell";
  agathys.system.level = 1;
  agathys.system.activities = Object.assign([cast, frost], { get: id => [cast, frost].find(a => a.id === id) });
  agathys.scaledClone = scaling => ({ system: { activities: { get: () => ({ ...frost, rollDamage: async (...args) => { frostRolls.push({ scaling, args }); } }) } } });
  const warlockToken = place("wl", warlock, 100);
  const before = created.length;
  Hooks.callAll("dnd5e.postUseActivity", cast, {}, { message: { uuid: "card", system: { scaling: 2 } } });
  await tick(10);
  const markerData = created.slice(before).find(entry => entry.effect?.flags?.[MODULE_ID]?.agathys)?.effect;
  check("casting Armor of Agathys places the marker with its scaling", markerData?.flags?.dnd5e?.scaling === 2 && markerData.system.origin.item === agathys.uuid, JSON.stringify(markerData));
  const marker = effectOn(warlock, "agathys", { ...markerData, flags: markerData?.flags ?? {} });
  const atWarlock = (total = 15, extra = {}) => attack(orc, orcToken, total, [{ token: warlockToken.uuid, actor: warlock.uuid, name: "Warlock", ac: 13 }], extra);
  check("the Cold damage button shows under a melee hit", offers(armorOfAgathys, atWarlock()).some(s => s.actor === warlock));
  check("not under a ranged attack", !armorOfAgathys.appliesTo(atWarlock(15, { activity: { getActionType: () => "rwak" } })));
  check("not under a visible miss", offers(armorOfAgathys, atWarlock(9)).length === 0);
  const frosted = atWarlock();
  check("the GM side refuses a source that isn't the marker", (await send(armorOfAgathys, frosted, warlock, agathys)) === false);
  check("the GM side rolls the spell's damage at the attacker, at the cast level", (await send(armorOfAgathys, frosted, warlock, marker)) === true
    && frostRolls.length === 1 && frostRolls[0].scaling === 2 && frostRolls[0].args[2]?.data?.system?.targets?.[0]?.token === orcToken.uuid, JSON.stringify(frostRolls[0]?.args?.[2]));
  check("one Armor of Agathys per attack", (await send(armorOfAgathys, frosted, warlock, marker)) === false && frostRolls.length === 1);
  const lastHit = atWarlock();
  lastHit.timestamp = Date.now() - 1000;
  Hooks.callAll("updateActor", warlock, { system: { attributes: { hp: { temp: 0 } } } }, { dnd5e: { hp: { temp: 3 } } });
  await tick(10);
  check("running out of Temporary Hit Points ends the marker", marker.disabled === true && Number.isFinite(marker.flags[MODULE_ID].agathysEnded));
  check("the hit that took the last ones still retaliates", offers(armorOfAgathys, lastHit).length === 1);
  const after = atWarlock();
  after.timestamp = Date.now() + 1000;
  check("a later hit doesn't", offers(armorOfAgathys, after).length === 0);
  marker.disabled = false;
  delete marker.flags[MODULE_ID].agathysEnded;
  Hooks.callAll("updateActor", warlock, { system: { attributes: { hp: { temp: 0 } } } }, { dnd5e: { hp: { temp: 0 } } });
  await tick(10);
  check("temp hit points still at 0 from before the heal is applied leave it up", marker.disabled === false);

  /* Fire Shield */
  const pyro = makeActor("b13-pyro", "Pyromancer");
  const eruptions = [];
  const eruption = { id: "ZNDW6cWg63TV9nKO", type: "damage", rollDamage: async (...args) => { eruptions.push(args); } };
  const shieldSpell = feature(pyro, "fire-shield", { activities: [eruption] });
  shieldSpell.system.activities = Object.assign([eruption], { get: id => (id === eruption.id ? eruption : null) });
  const warm = effectOn(pyro, "warm", { name: "Warm Shield", system: { changes: [{ key: "system.traits.dr.value", value: "cold" }], origin: { item: shieldSpell.uuid } } });
  check("Warm Shield burns with Fire and Chill Shield with Cold", wardType(warm) === "fire" && wardType({ system: { changes: [{ key: "system.traits.dr.value", value: "fire" }] } }) === "cold");
  const pyroToken = place("pyro", pyro, 300);
  const atPyro = () => attack(orc, orcToken, 15, [{ token: pyroToken.uuid, actor: pyro.uuid, name: "Pyro", ac: 12 }]);
  check("no Flame Eruption when the attacker is more than 5 feet away", offers(fireShield, atPyro()).length === 0);
  pyroToken.x = 100; pyroToken._source.x = 100;
  check("Flame Eruption shows for a melee hit from within 5 feet", offers(fireShield, atPyro()).some(s => s.actor === pyro));
  warm.duration = { expired: true };
  check("no Flame Eruption once the shield ran out", offers(fireShield, atPyro()).length === 0);
  warm.duration = {};
  const burned = atPyro();
  check("the GM side rolls it with the shield's damage type", (await send(fireShield, burned, pyro, warm)) === true && eruptions[0]?.[0]?.[MODULE_ID]?.damageType === "fire");
  const typed = { [MODULE_ID]: { damageType: "fire" }, rolls: [{ options: { types: ["cold", "fire"], type: "cold" } }] };
  Hooks.callAll("dnd5e.preRollDamageV2", typed, {}, {});
  check("the roll takes that type over dnd5e's first one", typed.rolls[0].options.type === "fire");

  /* Death Armor and the automatic setting */
  const priest = makeActor("b13-priest", "Priest");
  const necro = [];
  const retaliate = { id: "XLHZl29jf5VvPgsb", type: "damage", rollDamage: async (...args) => { necro.push(args); } };
  const armorSpell = feature(priest, "death-armor", { activities: [retaliate] });
  armorSpell.system.activities = Object.assign([retaliate], { get: id => (id === retaliate.id ? retaliate : null) });
  const ward = makeActor("b13-ward", "Ward");
  const wardToken = place("ward", ward, 100);
  effectOn(ward, "death", { system: { changes: [], origin: { item: armorSpell.uuid } } });
  const atWard = () => attack(orc, orcToken, 15, [{ token: wardToken.uuid, actor: ward.uuid, name: "Ward", ac: 12 }]);
  check("Death Armor shows on the creature it was cast on", offers(deathArmor, atWard()).some(s => s.actor === ward));
  await game.settings.set(MODULE_ID, "deathArmorAutomatic", true);
  const autoHit = atWard();
  Hooks.callAll("createChatMessage", autoHit, {}, "gm");
  await tick(20);
  Hooks.callAll("updateChatMessage", autoHit, { rolls: [] }, {}, "gm");
  await tick(20);
  check("the automatic setting rolls the caster's damage once on the GM's browser", necro.length === 1 && used(autoHit).filter(e => e.id === "deathArmor").length === 1, String(necro.length));
  await game.settings.set(MODULE_ID, "deathArmorAutomatic", false);
  Hooks.callAll("createChatMessage", atWard(), {}, "gm");
  await tick(20);
  check("with the setting off a new hit waits for the click", necro.length === 1);
  check("deathArmor refuses another creature's effect as its source", (await send(deathArmor, atWard(), ward, warm)) === false);

  game.scenes.get = realScenes;
}

/* ---------- 1.3.1: Evasion, Avoidance and Interpose Shield ---------- */
{
  const { GROUPS } = await load("scripts/settings.js");
  const { interposeShield } = await load("scripts/roll-mods/modifiers/evasion.js");
  const keys = ["evasionEnabled", "avoidanceEnabled", "interposeShieldEnabled"];
  check("the three 1.3.1 settings are registered and each sits in one settings tab",
    keys.every(key => registry.has(`${MODULE_ID}.${key}`) && GROUPS.filter(group => group.keys.includes(key)).length === 1));
  const missing = [
    ...["Use", "Used", "Undo", "Refused"].map(k => `InterposeShield.${k}`),
    ...keys.flatMap(key => ["Name", "Hint"].map(kind => `Settings.${key.capitalize()}.${kind}`))
  ].filter(key => getProperty(lang, `CROWLEYS_QOL.${key}`) === undefined);
  check("every 1.3.1 text exists", !missing.length, missing.join());

  let n = 0;
  const saves = [];
  const cast = makeMessage({ id: "e131-cast", type: "usage" });
  cast.getAssociatedActivity = () => ({ damage: { parts: [{}], onSave: "half" } });
  cast.getAssociatedRolls = kind => (kind === "save" ? saves : []);
  const dmg = makeMessage({ id: "e131-dmg", type: "damage", system: { onSave: "half" } });
  dmg.getOriginatingMessage = () => cast;
  const saveBy = (actor, total, { ability = "dex", forced = false, author = player } = {}) => {
    const roll = new D20Roll("1d20", {}, { target: 15, ability });
    roll._total = total;
    const save = makeMessage({ id: `e131-save${++n}`, type: "save", author, rolls: [roll], speaker: { actor: actor.id }, system: { ability, forceSuccess: forced } });
    save.getOriginatingMessage = () => cast;
    save.timestamp = Date.now() + n;
    saves.push(save);
    return save;
  };
  const multiplierFor = (actor, multiplier, message = dmg) => {
    const options = { multiplier, originatingMessage: message };
    Hooks.call("dnd5e.preCalculateDamage", actor, [], options);
    return options.multiplier;
  };
  const withFeature = (id, identifier) => {
    const actor = makeActor(id, id);
    makeItem(actor, identifier);
    return actor;
  };

  // Evasion
  const rogue = withFeature("e131-rogue", "evasion");
  saveBy(rogue, 18);
  check("Evasion: a passed Dexterity save for half takes no damage", multiplierFor(rogue, 0.5) === 0);
  saves.length = 0;
  saveBy(rogue, 9);
  check("Evasion: a failed one takes half", multiplierFor(rogue, 1) === 0.5);
  check("a half the table already picked stays half", multiplierFor(rogue, 0.5) === 0.5);
  saves.length = 0;
  saveBy(rogue, 18, { ability: "con" });
  check("Evasion leaves a Constitution save alone", multiplierFor(rogue, 0.5) === 0.5);
  saves.length = 0;
  saveBy(rogue, 9, { ability: "con" });
  check("and a failed Constitution one takes full damage", multiplierFor(rogue, 1) === 1);
  saves.length = 0;
  saveBy(rogue, 9, { forced: true });
  check("a save forced to succeed counts as a pass", multiplierFor(rogue, 0.5) === 0);
  saves.length = 0;
  check("no save rolled from the card changes nothing", multiplierFor(rogue, 0.5) === 0.5 && multiplierFor(rogue, 1) === 1);
  saveBy(rogue, 18);
  const flat = makeMessage({ id: "e131-flat", type: "damage", system: { onSave: "none" } });
  flat.getOriginatingMessage = () => cast;
  check("a card that takes nothing on a pass isn't a save for half", multiplierFor(rogue, 1, flat) === 1);
  rogue.statuses.add("incapacitated");
  check("an Incapacitated creature gets no benefit", multiplierFor(rogue, 0.5) === 0.5);
  rogue.statuses.delete("incapacitated");
  await game.settings.set(MODULE_ID, "evasionEnabled", false);
  check("Evasion is off with its setting", multiplierFor(rogue, 0.5) === 0.5);
  await game.settings.set(MODULE_ID, "evasionEnabled", true);
  const plain = makeActor("e131-plain", "Plain");
  saveBy(plain, 18);
  check("a creature without the feature is unchanged", multiplierFor(plain, 0.5) === 0.5);

  // Avoidance covers any save
  saves.length = 0;
  const beast = withFeature("e131-beast", "avoidance");
  saveBy(beast, 18, { ability: "con" });
  check("Avoidance: a passed save of any ability takes none", multiplierFor(beast, 0.5) === 0);
  saves.length = 0;
  saveBy(beast, 9, { ability: "wis" });
  check("and a failed one takes half", multiplierFor(beast, 1) === 0.5);
  await game.settings.set(MODULE_ID, "avoidanceEnabled", false);
  check("Avoidance is off with its setting", multiplierFor(beast, 1) === 1);
  await game.settings.set(MODULE_ID, "avoidanceEnabled", true);

  // Interpose Shield
  saves.length = 0;
  const knight = withFeature("e131-knight", "shield-master");
  knight.system.attributes.ac = { equippedShield: { id: "shield" } };
  const passed = saveBy(knight, 18);
  const source = interposeShield.findSource(knight, { message: passed, roll: passed.rolls[0] });
  check("Interpose Shield shows under a passed Dexterity save for half while a shield is held", source?.name === "shield-master");
  check("without the button used a pass still takes half", multiplierFor(knight, 0.5) === 0.5);
  await interposeShield.use({ message: passed, rollIndex: 0, actor: knight, source: { name: "Shield Master", img: "" } });
  const entry = getProperty(passed.flags, `${MODULE_ID}.used`)?.[0];
  check("using it saves an entry", entry?.id === "interposeShield" && entry.refundable === true && entry.actorUuid === knight.uuid, JSON.stringify(entry));
  check("then the pass takes no damage", multiplierFor(knight, 0.5) === 0);
  check("a failed save isn't helped", multiplierFor(knight, 1) === 1);
  knight.testUserPermission = () => false;
  check("an entry on a save its roller couldn't have made is ignored", multiplierFor(knight, 0.5) === 0.5);
  knight.testUserPermission = () => true;
  await interposeShield.refund({ message: passed, entryIndex: 0, entry, actor: knight });
  check("undo puts the damage back", getProperty(passed.flags, `${MODULE_ID}.used`)[0].refunded === true && multiplierFor(knight, 0.5) === 0.5);
  check("N1: after an undo the button comes back", interposeShield.oncePerRoll && interposeShield.againAfterRefund === true);
  await interposeShield.use({ message: passed, rollIndex: 0, actor: knight, source: { name: "Shield Master", img: "" } });
  check("N1: pressing it again takes the damage away again", multiplierFor(knight, 0.5) === 0);
  await interposeShield.refund({ message: passed, entryIndex: 1, entry: getProperty(passed.flags, `${MODULE_ID}.used`)[1], actor: knight });
  await game.settings.set(MODULE_ID, "interposeShieldEnabled", false);
  check("Interpose Shield is off with its setting", !interposeShield.enabled());
  await game.settings.set(MODULE_ID, "interposeShieldEnabled", true);

  const offerFor = (actor, total, extra = {}) => {
    const save = saveBy(actor, total, extra);
    return interposeShield.findSource(actor, { message: save, roll: save.rolls[0] });
  };
  check("no button for a failed save", offerFor(knight, 9) === null);
  check("no button for a Constitution save", offerFor(knight, 18, { ability: "con" }) === null);
  knight.statuses.add("incapacitated");
  check("no button while Incapacitated", offerFor(knight, 18) === null);
  knight.statuses.delete("incapacitated");
  knight.system.attributes.ac = {};
  check("no button without a shield", offerFor(knight, 18) === null);
  knight.system.attributes.ac = { equippedShield: { id: "shield" } };
  cast.getAssociatedActivity = () => ({ damage: { parts: [{}], onSave: "none" } });
  check("no button on a save that takes nothing when passed anyway", offerFor(knight, 18) === null);
  cast.getAssociatedActivity = () => ({ damage: { parts: [], onSave: "half" } });
  check("no button on a save that deals no damage (Grease, Web)", offerFor(knight, 18) === null);
  cast.getAssociatedActivity = () => ({ damage: { parts: [{}], onSave: "half" } });
  makeItem(knight, "evasion");
  check("no button when Evasion already covers the save", offerFor(knight, 18) === null);
  knight.identifiedItems.delete("evasion");
  check("the button is back without it", offerFor(knight, 18)?.name === "shield-master");
  check("no button for a creature without Shield Master", offerFor(plain, 18) === null);
}

/* ---------- 1.3.2: Relentless Endurance, Gift, Dark One's Blessing, knock-out, mark move, Death Ward, Bloodthirst ---------- */
{
  const all = ["undeadFortitude", "deathBurst", "relentlessRage", "strengthOfTheGrave", "unholyResuscitation",
    "relentlessEndurance", "giftOfTheProtectors", "darkOnesBlessing", "knockOut", "moveMark", "bloodthirst"];
  await game.settings.set(MODULE_ID, "dropPrompts", all);
  const setAttrs = (actor, extra = {}) => Object.assign(actor.system.attributes.hp, { effectiveMax: actor.system.attributes.hp.max, ...extra });
  const track = item => { item.documentName = "Item"; item.update = async data => { for (const [k, v] of Object.entries(data)) setProperty(item, k, v); }; docs.set(item.uuid, item); return item; };

  const { FEATURE_DROP_PROMPTS } = await load("scripts/roll-mods/damage-prompts.js");
  const { ADDED_CHOICES } = await load("scripts/settings.js");
  check("the 1.3.2 rows are one batch ticked once in older worlds",
    ADDED_CHOICES.some(b => b.flag === "featureDropPromptsAdded" && b.setting === "dropPrompts" && b.keys.join() === FEATURE_DROP_PROMPTS.join()) && FEATURE_DROP_PROMPTS.length === 6);
  const missingText = FEATURE_DROP_PROMPTS.filter(key => !game.i18n.has(`CROWLEYS_QOL.Settings.DropPrompts.${key.capitalize()}`)
    || !game.i18n.has(`CROWLEYS_QOL.DropPrompts.Text.${key.capitalize()}`));
  check("every new row has a setting label and a prompt text", missingText.length === 0, missingText.join(", "));
  check("Death Ward has its own setting, on by default", registry.get(`${MODULE_ID}.deathWardEnabled`)?.default === true);

  // Relentless Endurance (Orc)
  const orc = hurtable(makeActor("re-orc", "Orc"), 5, 30);
  orc.token = sceneToken("tre", orc, 50000, 0, 1);
  const endure = track(makeItem(orc, "relentless-endurance", { uses: { max: 1, spent: 0 } }));
  let before = dropCount();
  await applyDamage(orc, 80);
  check("Relentless Endurance: damage that kills outright prompts nothing", dropCount() === before);
  hurtable(orc, 5, 30);
  await applyDamage(orc, 8);
  const enduring = dropMessage("relentlessEndurance");
  check("Relentless Endurance: dropping to 0 whispers the Orc's player and the GM",
    !!enduring && enduring.whisper.includes("p1") && enduring.whisper.includes("gm") && enduring.flags[MODULE_ID].dropPrompt.dc === null, enduring?.content);
  check("a prompt a player wrote is refused", (await ask("dropPrompt", { messageId: makeMessage({ id: "re-forged", author: player, whisper: ["gm"], flags: { [MODULE_ID]: { dropPrompt: { ...enduring.flags[MODULE_ID].dropPrompt } } } }).id })) === false);
  check("Relentless Endurance: the press leaves 1 hit point and spends the use",
    (await ask("dropPrompt", { messageId: enduring.id }, gm)) === true && orc.system.attributes.hp.value === 1 && endure.system.uses.spent === 1);
  check("a used prompt refuses a second press", (await ask("dropPrompt", { messageId: enduring.id }, gm)) === false);
  before = dropCount();
  hurtable(orc, 5, 30);
  await applyDamage(orc, 8);
  check("Relentless Endurance: nothing is offered once the use is spent", dropCount() === before);

  // Gift of the Protectors: the PHB item spends the Protect activity's own use
  const lock = hurtable(makeActor("gp-lock", "Tome Warlock"), 10, 10);
  const lockToken = sceneToken("tgp", lock, 51000, 0, 1);
  const protect = { id: "protect", type: "utility", uses: { max: 1, spent: 0, value: 1 }, consumption: { targets: [{ type: "activityUses" }] },
    async update(data) { this.uses.spent = data["uses.spent"]; this.uses.value = this.uses.max - this.uses.spent; } };
  const gift = track(makeItem(lock, "gift-of-the-protectors", { activities: [protect], uses: { max: 3, spent: 1 } }));
  const fighter = hurtable(makeActor("gp-fighter", "Fighter"), 4, 40);
  const fighterToken = sceneToken("tgpf", fighter, 51500, 0, 1);
  fighter.token = fighterToken;
  const ogre = hurtable(makeActor("gp-ogre", "Ogre"), 4, 40);
  ogre.token = sceneToken("tgpo", ogre, 51800, 0, -1);
  before = dropCount();
  await applyDamage(ogre, 9);
  check("Gift of the Protectors: a creature on the other side gets no prompt", dropMessage("giftOfTheProtectors") === undefined && dropCount() === before);
  before = dropCount();
  await applyDamage(fighter, 50);
  check("Gift of the Protectors: an ally killed outright gets no prompt (Foundry run F1)", dropMessage("giftOfTheProtectors") === undefined && dropCount() === before);
  hurtable(fighter, 4, 40);
  await applyDamage(fighter, 9);
  const giftPrompt = dropMessage("giftOfTheProtectors");
  const giftData = giftPrompt?.flags[MODULE_ID].dropPrompt;
  check("Gift of the Protectors: an ally's drop whispers the warlock's players, naming the warlock and the ally",
    giftData?.actor === lock.uuid && giftData.victim === fighter.uuid && giftPrompt.whisper.includes("gm")
    && giftData.text.includes("Tome Warlock") && giftData.text.includes("Fighter"), giftData?.text);
  lock.testUserPermission = user => user.isGM;
  fighter.testUserPermission = () => true;
  check("a player who owns the ally but not the warlock can't press it", (await ask("dropPrompt", { messageId: giftPrompt.id })) === false);
  lock.testUserPermission = () => true;
  const standing = makeMessage({ id: "gp-up", author: gm, whisper: ["gm"], flags: { [MODULE_ID]: { dropPrompt: { ...giftData } } } });
  fighter.system.attributes.hp.value = 3;
  check("the ally above 0 hit points refuses the press", (await ask("dropPrompt", { messageId: standing.id }, gm)) === false && protect.uses.spent === 0);
  fighter.system.attributes.hp.value = 0;
  check("Gift of the Protectors: the warlock's press leaves the ally at 1 hit point and spends the Protect use, not a name",
    (await ask("dropPrompt", { messageId: giftPrompt.id }, gm)) === true && fighter.system.attributes.hp.value === 1
    && protect.uses.spent === 1 && gift.system.uses.spent === 1);
  before = dropCount();
  hurtable(fighter, 4, 40);
  await applyDamage(fighter, 9);
  check("Gift of the Protectors: nothing is offered once the Protect use is spent", dropCount() === before);
  const spentOld = makeMessage({ id: "gp-old", author: gm, whisper: ["gm"], flags: { [MODULE_ID]: { dropPrompt: { ...giftData } } } });
  fighter.system.attributes.hp.value = 0;
  check("a prompt pressed after the use was spent elsewhere is refused", (await ask("dropPrompt", { messageId: spentOld.id }, gm)) === false);

  // The Tasha's item keeps its single use on the item
  const old = hurtable(makeActor("gp-old", "Old Warlock"), 10, 10);
  sceneToken("tgpt", old, 53000, 0, 1);
  const oldGift = track(makeItem(old, "gift-of-the-protectors", { activities: [{ id: "use", type: "utility", consumption: { targets: [{ type: "itemUses" }] } }], uses: { max: 1, spent: 0 } }));
  const squire = hurtable(makeActor("gp-squire", "Squire"), 4, 20);
  squire.token = sceneToken("tgps", squire, 53200, 0, 1);
  await applyDamage(squire, 9);
  const oldPrompt = [...messages.values()].reverse().find(m => m.flags?.[MODULE_ID]?.dropPrompt?.actor === old.uuid);
  check("the Tasha's Gift is offered by its item use", !!oldPrompt);
  await ask("dropPrompt", { messageId: oldPrompt?.id }, gm);
  check("and spends the item's use", oldGift.system.uses.spent === 1 && squire.system.attributes.hp.value === 1);

  // Dark One's Blessing
  const fiend = hurtable(makeActor("do-fiend", "Fiend Warlock"), 20, 20);
  fiend.system.abilities = { cha: { mod: 3 } };
  fiend.classes = { warlock: { system: { levels: 5 } } };
  const fiendToken = sceneToken("tdo", fiend, 55000, 0, 1);
  track(makeItem(fiend, "dark-ones-blessing"));
  const temps = [];
  fiend.applyTempHP = async amount => { temps.push(amount); };
  const near = hurtable(makeActor("do-near", "Goblin Near"), 4, 10);
  near.token = sceneToken("tdon", near, 55300, 0, -1);
  const far = hurtable(makeActor("do-far", "Goblin Far"), 4, 10);
  far.token = sceneToken("tdof", far, 56500, 0, -1);
  await applyDamage(far, 9);
  check("Dark One's Blessing: an enemy beyond 10 feet struck by someone else prompts nothing", dropMessage("darkOnesBlessing") === undefined);
  await applyDamage(near, 9);
  const blessing = dropMessage("darkOnesBlessing");
  check("Dark One's Blessing: an enemy within 10 feet whispers the warlock's player", blessing?.flags[MODULE_ID].dropPrompt.actor === fiend.uuid && blessing.whisper.includes("p1"), blessing?.content);
  check("the press gives Charisma modifier plus Warlock level temporary hit points",
    (await ask("dropPrompt", { messageId: blessing.id }, gm)) === true && temps.join() === "8", temps.join());
  const savedScenes = game.scenes;
  game.scenes = Object.assign([], { some: () => false, get: id => (id === "s" ? { tokens: { get: tid => scene.tokens.find(token => token.id === tid) } } : undefined) });
  const blow = makeMessage({ id: "do-blow", type: "damage", speaker: { scene: "s", token: "tdo" } });
  hurtable(far, 4, 10);
  await applyDamage(far, 9, ["slashing"], { origin: blow });
  check("Dark One's Blessing: an enemy the warlock dropped counts at any distance", dropMessage("darkOnesBlessing") !== blessing);
  const ally2 = hurtable(makeActor("do-ally", "Friendly Guard"), 4, 10);
  ally2.token = sceneToken("tdoa", ally2, 55100, 0, 1);
  const prompts = dropCount();
  await applyDamage(ally2, 9);
  check("Dark One's Blessing: an ally's drop prompts nothing for it", dropMessage("darkOnesBlessing")?.flags[MODULE_ID].dropPrompt.victim !== ally2.uuid && dropCount() >= prompts);

  // Knock out (2024): a melee drop
  const brute = hurtable(makeActor("ko-brute", "Brute"), 30, 30);
  const bruteToken = sceneToken("tko", brute, 57000, 0, 1);
  const goblinKo = hurtable(makeActor("ko-gob", "Goblin"), 4, 10);
  goblinKo.token = sceneToken("tkog", goblinKo, 57100, 0, -1);
  const koEffects = [];
  ActiveEffect.implementation.fromStatusEffect = async status => ({ id: "dnd5eunconscious", status, data: null, updateSource(data) { this.data = data; } });
  const realCreate = ActiveEffect.implementation.create;
  ActiveEffect.implementation.create = async (effect, options) => { koEffects.push({ effect, options }); return { id: "ko" }; };
  const melee = { system: { mode: "oneHand" }, rolls: [new D20Roll("1d20")], getAssociatedActivity: () => ({ getActionType: () => "mwak" }) };
  const strike = (id, attack, tokenId = "tko") => {
    const hit = makeMessage({ id, type: "damage", speaker: { scene: "s", token: tokenId } });
    hit.getOriginatingMessage = () => ({ getAssociatedRolls: () => [attack] });
    return hit;
  };
  await applyDamage(goblinKo, 9, ["slashing"], { origin: strike("ko-hit", melee) });
  const knock = dropMessage("knockOut");
  check("Knock out: a melee drop whispers the attacker's player and the GM, the holder being the attacker",
    knock?.flags[MODULE_ID].dropPrompt.actor === brute.uuid && knock.flags[MODULE_ID].dropPrompt.victim === goblinKo.uuid && knock.whisper.includes("p1") && knock.whisper.includes("gm"), knock?.content);
  check("Knock out: it needs no item", knock?.flags[MODULE_ID].dropPrompt.item === null);
  check("Knock out: a player who owns neither can't press it", await (async () => { brute.testUserPermission = user => user.isGM; const r = await ask("dropPrompt", { messageId: knock.id }); brute.testUserPermission = () => true; return r === false; })());
  check("Knock out: the press leaves 1 hit point and adds Unconscious for a Short Rest",
    (await ask("dropPrompt", { messageId: knock.id })) === true && goblinKo.system.attributes.hp.value === 1
    && koEffects[0]?.effect.status === "unconscious" && koEffects[0].effect.data.duration.value === 3600 && koEffects[0].effect.data.flags[MODULE_ID].knockOut === true
    && koEffects[0].options.parent === goblinKo, JSON.stringify(koEffects[0]?.effect));
  check("Knock out: the effect keeps dnd5e's fixed id so the token HUD can turn it off", koEffects[0]?.options.keepId === true);
  check("Knock out: a second press is refused", (await ask("dropPrompt", { messageId: knock.id })) === false);
  // A creature dnd5e already marked Unconscious keeps that effect, minus the flag that makes dnd5e delete it
  hurtable(goblinKo, 4, 10);
  await applyDamage(goblinKo, 9, ["slashing"], { origin: strike("ko-hit2", melee) });
  const converted = [];
  goblinKo.effects = [{ id: "dnd5eunconscious", async update(data) { converted.push(data); } }];
  const knock2 = [...messages.values()].reverse().find(m => m.flags?.[MODULE_ID]?.dropPrompt?.key === "knockOut" && m !== knock);
  const created = koEffects.length;
  await ask("dropPrompt", { messageId: knock2?.id });
  check("Knock out: an existing Unconscious effect is changed, not doubled, and loses dnd5e's autoDowned flag",
    koEffects.length === created && converted[0]?.["flags.dnd5e.-=autoDowned"] === null && converted[0].flags[MODULE_ID].knockOut === true && goblinKo.system.attributes.hp.value === 1, JSON.stringify(converted));
  goblinKo.effects = [];
  const ranged = { ...melee, system: { mode: "ranged" }, getAssociatedActivity: () => ({ getActionType: () => "rwak" }) };
  const knocks = dropCount();
  hurtable(goblinKo, 4, 10);
  await applyDamage(goblinKo, 9, ["piercing"], { origin: strike("ko-arrow", ranged) });
  check("Knock out: a ranged attack's drop offers none", dropCount() === knocks);
  await applyDamage(goblinKo, 9, ["fire"], {});
  hurtable(goblinKo, 4, 10);
  await applyDamage(goblinKo, 9, ["fire"], { origin: makeMessage({ id: "ko-spell", type: "damage" }) });
  check("Knock out: damage with no attack roll behind it offers none", dropCount() === knocks);
  store.set("dnd5e.rulesVersion", "legacy");
  Hooks.callAll("updateSetting", { key: "dnd5e.rulesVersion" });
  hurtable(goblinKo, 4, 10);
  await applyDamage(goblinKo, 9, ["slashing"], { origin: strike("ko-legacy", melee) });
  check("Knock out: 2024 rules only", dropCount() === knocks);
  store.set("dnd5e.rulesVersion", "modern");
  Hooks.callAll("updateSetting", { key: "dnd5e.rulesVersion" });
  // Waking when hit points come back
  const sleeper = { id: "z", getFlag: (scope, key) => (scope === MODULE_ID && key === "knockOut" ? true : undefined) };
  const woke = [];
  goblinKo.effects = [sleeper];
  goblinKo.deleteEmbeddedDocuments = async (type, ids) => { woke.push(...ids); };
  Hooks.callAll("updateActor", goblinKo, { system: { attributes: { hp: { value: 1 } } } }, { dnd5e: { hp: { value: 1 } } }, "gm");
  check("a knocked-out creature that is hit again doesn't wake", woke.length === 0);
  Hooks.callAll("updateActor", goblinKo, { system: { attributes: { hp: { value: 1 } } } }, { dnd5e: { hp: { value: 0 } }, [MODULE_ID]: { knockOut: true } }, "gm");
  check("the knock-out's own update from 0 doesn't wake it", woke.length === 0);
  Hooks.callAll("updateActor", goblinKo, { system: { attributes: { hp: { value: 6 } } } }, { dnd5e: { hp: { value: 1 } } }, "gm");
  check("Knock out: regaining hit points ends it", woke.join() === "z");
  goblinKo.effects = [];
  ActiveEffect.implementation.create = realCreate;
  game.scenes = savedScenes;

  // Hunter's Mark: the mark moves when its target drops
  const ranger = hurtable(makeActor("hm-ranger", "Ranger"), 20, 20);
  sceneToken("thm", ranger, 58000, 0, 1);
  const markCalls = [];
  const markCard = makeMessage({ id: "hm-card", type: "usage" });
  const moveActivity = { id: "NQtVK0T5uwfMPGQL", type: "utility", name: "Move Mark", async use(usage, dialog, message) { markCalls.push({ usage, dialog, message }); return { message: markCard }; } };
  const markSpell = spell(ranger, "hunters-mark", [moveActivity], 1);
  const concentration = flagged({ uuid: "Actor.hm-ranger.ActiveEffect.conc", documentName: "ActiveEffect", parent: ranger });
  docs.set(concentration.uuid, concentration);
  ranger.concentration = { items: new Set([markSpell]), effects: new Set([concentration]) };
  const quarry = hurtable(makeActor("hm-quarry", "Quarry"), 4, 10);
  quarry.token = sceneToken("thmq", quarry, 58300, 0, -1);
  quarry.effects = [{ statuses: new Set(["marked"]), getFlag: (scope, key) => (scope === "dnd5e" && key === "dependentOn" ? concentration.uuid : undefined) }];
  await applyDamage(quarry, 9);
  const moveNote = dropMessage("moveMark");
  check("Hunter's Mark: the marked creature dropping whispers the ranger's player",
    moveNote?.flags[MODULE_ID].dropPrompt.actor === ranger.uuid && moveNote.flags[MODULE_ID].dropPrompt.item === markSpell.uuid && moveNote.whisper.includes("p1"), moveNote?.content);
  check("the press posts the spell's own Move Mark card and spends nothing",
    (await ask("dropPrompt", { messageId: moveNote.id })) === true && markCalls.length === 1 && markCalls[0].usage.consume === false && markCalls[0].usage.concentration.begin === false);
  check("a second press is refused", (await ask("dropPrompt", { messageId: moveNote.id })) === false && markCalls.length === 1);
  const lapsed = hurtable(makeActor("hm-lapsed", "Lapsed"), 4, 10);
  lapsed.token = sceneToken("thml", lapsed, 58600, 0, -1);
  lapsed.effects = quarry.effects;
  ranger.concentration = { items: new Set(), effects: new Set() };
  const moves = dropCount();
  await applyDamage(lapsed, 9);
  check("Hunter's Mark: nothing is offered once the ranger stops concentrating", dropCount() === moves);
  ranger.concentration = { items: new Set([markSpell]), effects: new Set([concentration]) };
  hurtable(lapsed, 4, 10);
  await applyDamage(lapsed, 9);
  const staleNote = dropMessage("moveMark");
  ranger.concentration = { items: new Set(), effects: new Set() };
  check("a Move Mark prompt pressed after concentration ended is refused", (await ask("dropPrompt", { messageId: staleNote.id })) === false && markCalls.length === 1);

  // Death Ward
  const warded = hurtable(makeActor("dw", "Warded"), 6, 20);
  warded.token = sceneToken("tdw", warded, 60000, 0, 1);
  const wardSpell = Object.assign(makeItem(warded, "death-ward"), { documentName: "Item" });
  docs.set(wardSpell.uuid, wardSpell);
  let wardDeleted = 0;
  const wardEffect = { uuid: "Actor.dw.ActiveEffect.w", parent: warded, origin: wardSpell.uuid, disabled: false, duration: { expired: false }, async delete() { wardDeleted++; warded.effects = []; } };
  warded.effects = [wardEffect];
  const wardHit = async (amount, hp = warded.system.attributes.hp) => {
    const updates = { "system.attributes.hp.value": Math.max(0, hp.value - amount) };
    const options = {};
    Hooks.call("dnd5e.calculateDamage", warded, [{ value: amount, type: "slashing" }], options);
    Hooks.call("dnd5e.preApplyDamage", warded, amount, updates, options);
    hp.value = updates["system.attributes.hp.value"];
    Hooks.callAll("dnd5e.applyDamage", warded, amount, options);
    await tick();
    return updates["system.attributes.hp.value"];
  };
  let lines = [...messages.values()].length;
  check("Death Ward: damage that leaves hit points changes nothing", (await wardHit(3)) === 3 && wardDeleted === 0);
  warded.system.attributes.hp.value = 6;
  const held = await wardHit(20);
  check("Death Ward: damage that would reach 0 leaves 1 hit point and ends the effect", held === 1 && warded.system.attributes.hp.value === 1 && wardDeleted === 1);
  const wardLine = [...messages.values()].slice(lines).find(m => m.content.includes("Death Ward"));
  check("Death Ward: a whisper says so and no 0 hit point prompt follows", !!wardLine && wardLine.whisper.includes("gm"), wardLine?.content);
  warded.effects = [wardEffect];
  wardEffect.disabled = true;
  warded.system.attributes.hp.value = 6;
  check("Death Ward: a disabled effect does nothing", (await wardHit(20)) === 0);
  wardEffect.disabled = false;
  wardEffect.duration.expired = true;
  warded.system.attributes.hp.value = 6;
  check("Death Ward: an expired effect does nothing", (await wardHit(20)) === 0);
  wardEffect.duration.expired = false;
  await game.settings.set(MODULE_ID, "deathWardEnabled", false);
  warded.system.attributes.hp.value = 6;
  check("Death Ward: off with its setting", (await wardHit(20)) === 0);
  await game.settings.set(MODULE_ID, "deathWardEnabled", true);
  warded.effects = [];
  warded.system.attributes.hp.value = 6;
  check("Death Ward: a creature without it drops as usual", (await wardHit(20)) === 0);
  // RSR's apply buttons: one options object, every preApplyDamage before any applyDamage
  warded.effects = [wardEffect];
  const plain = hurtable(makeActor("dw2", "Plain"), 9, 20);
  warded.system.attributes.hp.value = 6;
  const sharedHit = {};
  const wardUpdates = { "system.attributes.hp.value": 0 };
  const plainUpdates = { "system.attributes.hp.value": 0 };
  Hooks.call("dnd5e.calculateDamage", warded, [{ value: 20, type: "slashing" }], sharedHit);
  Hooks.call("dnd5e.calculateDamage", plain, [{ value: 20, type: "radiant" }], sharedHit);
  Hooks.call("dnd5e.preApplyDamage", warded, 20, wardUpdates, sharedHit);
  Hooks.call("dnd5e.preApplyDamage", plain, 20, plainUpdates, sharedHit);
  const wardDeletedBefore = wardDeleted;
  warded.system.attributes.hp.value = wardUpdates["system.attributes.hp.value"];
  plain.system.attributes.hp.value = 0;
  Hooks.callAll("dnd5e.applyDamage", warded, 20, sharedHit);
  Hooks.callAll("dnd5e.applyDamage", plain, 20, sharedHit);
  await tick();
  const drops = sharedHit[MODULE_ID]?.drops ?? {};
  check("shared options: each creature keeps its own hit points, damage types and ward",
    drops[warded.uuid]?.before === 6 && drops[plain.uuid]?.before === 9 && drops[warded.uuid]?.types?.[0] === "slashing"
    && drops[plain.uuid]?.types?.[0] === "radiant" && !!drops[warded.uuid]?.ward && !drops[plain.uuid]?.ward
    && warded.system.attributes.hp.value === 1 && wardDeleted === wardDeletedBefore + 1, JSON.stringify(drops));

  // A drop made on a player's own browser reaches the warlock through the GM's browser
  protect.uses.spent = 0;
  protect.uses.value = 1;
  const pupil = hurtable(makeActor("gp-pupil", "Pupil"), 6, 20);
  pupil.token = sceneToken("tgpp", pupil, 51700, 0, 1);
  const giftsBefore = [...messages.values()].filter(m => m.flags?.[MODULE_ID]?.dropPrompt?.key === "giftOfTheProtectors").length;
  game.users.get = id => [gm, player].find(user => user.id === id);
  game.user = player;
  await applyDamage(pupil, 9);
  Hooks.callAll("updateActor", pupil, { system: { attributes: { hp: { value: 0 } } } }, { dnd5e: { hp: { value: 6, temp: 0 } } }, "p1");
  await tick();
  game.user = gm;
  delete game.users.get;
  const giftsAfter = [...messages.values()].filter(m => m.flags?.[MODULE_ID]?.dropPrompt?.key === "giftOfTheProtectors");
  check("Gift of the Protectors: a drop applied on the player's browser prompts the warlock once, from the GM's browser",
    giftsAfter.length === giftsBefore + 1 && giftsAfter.at(-1).flags[MODULE_ID].dropPrompt.victim === pupil.uuid && giftsAfter.at(-1).whisper.includes("gm"));

  // Bloodthirst
  const rogue = hurtable(makeActor("bt-rogue", "Scion"), 12, 12);
  const rogueToken = sceneToken("tbt", rogue, 62000, 0, 1);
  const thirst = track(makeItem(rogue, "bloodthirst", { uses: { max: 2, spent: 0 } }));
  const victim = hurtable(makeActor("bt-ogre", "Ogre"), 30, 30);
  victim.token = sceneToken("tbto", victim, 62300, 0, -1);
  setAttrs(victim);
  const bloody = (actor, from, to) => {
    actor.system.attributes.hp.value = to;
    Hooks.callAll("updateActor", actor, { system: { attributes: { hp: { value: to } } } }, { dnd5e: { hp: { value: from, temp: 0 } } }, "gm");
    return tick();
  };
  before = dropCount();
  await bloody(victim, 30, 20);
  check("Bloodthirst: damage that leaves the enemy above half prompts nothing", dropCount() === before);
  await bloody(victim, 20, 12);
  const thirsty = dropMessage("bloodthirst");
  check("Bloodthirst: the hit that makes an enemy Bloodied whispers the rogue's player and the GM",
    thirsty?.flags[MODULE_ID].dropPrompt.actor === rogue.uuid && thirsty.flags[MODULE_ID].dropPrompt.victim === victim.uuid && thirsty.whisper.includes("p1"), thirsty?.content);
  before = dropCount();
  await bloody(victim, 12, 8);
  check("Bloodthirst: an enemy that was already Bloodied prompts nothing", dropCount() === before);
  await bloody(victim, 8, 0);
  check("Bloodthirst: an enemy dropped to 0 isn't Bloodied but killed", dropCount() === before);
  await bloody(victim, 12, 14);
  check("Bloodthirst: healing prompts nothing", dropCount() === before);
  check("Bloodthirst: the press spends a use",
    (await ask("dropPrompt", { messageId: thirsty.id }, gm)) === true && thirst.system.uses.spent === 1);
  victim.system.attributes.hp.value = 30;
  await bloody(victim, 30, 12);
  check("Bloodthirst: a second Bloodied crossing prompts again while uses remain", dropMessage("bloodthirst") !== thirsty);
  thirst.system.uses.spent = 2;
  before = dropCount();
  await bloody(victim, 30, 12);
  check("Bloodthirst: no prompt once the uses are spent", dropCount() === before);
  thirst.system.uses.spent = 0;
  rogueToken.x = 70000;
  rogueToken._source.x = 70000;
  await bloody(victim, 30, 12);
  check("Bloodthirst: no prompt for a rogue more than 30 feet away", dropCount() === before);
  rogueToken.x = 62000;
  rogueToken._source.x = 62000;
  rogue.statuses.add("incapacitated");
  await bloody(victim, 30, 12);
  check("Bloodthirst: no prompt for an Incapacitated rogue", dropCount() === before);
  rogue.statuses.delete("incapacitated");
  const friend = hurtable(makeActor("bt-friend", "Friendly"), 30, 30);
  friend.token = sceneToken("tbtf", friend, 62200, 0, 1);
  setAttrs(friend);
  await bloody(friend, 30, 12);
  check("Bloodthirst: only enemies of the rogue count", dropCount() === before);
  game.users.activeGM = { isSelf: false };
  await bloody(victim, 30, 12);
  game.users.activeGM = gm;
  check("Bloodthirst: only the active GM's browser prompts", dropCount() === before);
  await game.settings.set(MODULE_ID, "dropPrompts", all.filter(key => key !== "bloodthirst"));
  await bloody(victim, 30, 12);
  check("Bloodthirst: off when unticked", dropCount() === before);
  await game.settings.set(MODULE_ID, "dropPrompts", all.filter(key => key !== "giftOfTheProtectors" && key !== "darkOnesBlessing" && key !== "knockOut"));
  protect.uses.spent = 0;
  protect.uses.value = 1;
  hurtable(fighter, 4, 40);
  hurtable(goblinKo, 4, 10);
  hurtable(near, 4, 10);
  await applyDamage(fighter, 9);
  await applyDamage(near, 9);
  check("Gift, Dark One's Blessing and knock out are off when unticked", dropCount() === before);
  await game.settings.set(MODULE_ID, "dropPrompts", all);
}

/* ---------- 1.3.3: repeat saves and Heroism ---------- */
{
  const { findSources, promptActivity, REPEAT_TURN_PROMPTS, TURN_PROMPTS } = await load("scripts/roll-mods/turn-prompts.js");
  const { ADDED_CHOICES } = await load("scripts/settings.js");
  const lookup = key => getProperty(lang, `CROWLEYS_QOL.${key}`);
  const source = readFileSync(join(repo, "scripts/roll-mods/turn-prompts.js"), "utf8");
  const rowOf = key => source.split(/\r?\n/).find(line => line.includes(`{ key: "${key}", identifier:`)) ?? "";

  check("the ten repeat rows are turnPrompts ticks, added once in older worlds",
    REPEAT_TURN_PROMPTS.length === 10 && REPEAT_TURN_PROMPTS.every(key => TURN_PROMPTS.includes(key))
    && ADDED_CHOICES.some(b => b.flag === "repeatPromptsAdded" && b.setting === "turnPrompts" && b.keys === REPEAT_TURN_PROMPTS)
    && registry.has(`${MODULE_ID}.repeatPromptsAdded`));
  check("lang: every repeat row has a setting name",
    REPEAT_TURN_PROMPTS.every(key => lookup(`Settings.TurnPrompts.${key[0].toUpperCase()}${key.slice(1)}`)));
  check("lang: the repeat texts exist, with group forms",
    ["RepeatSave", "Haunted", "Heroism"].every(k => lookup(`TurnPrompts.Text.${k}`) && lookup(`TurnPrompts.Text.${k}Group`)));

  const identifiers = {
    holdPerson: "hold-person", holdMonster: "hold-monster", blindnessDeafness: "blindness-deafness", slow: "slow",
    hideousLaughter: "tashas-hideous-laughter", confusion: "confusion", crownOfMadness: "crown-of-madness",
    rayOfEnfeeblement: "ray-of-enfeeblement", phantasmalKiller: "phantasmal-killer", heroism: "heroism"
  };
  check("each row names its spell's identifier and finds the effect on the target",
    Object.entries(identifiers).every(([key, id]) => rowOf(key).includes(`identifier: "${id}"`) && rowOf(key).includes('find: "effect"')));
  check("every save row ends at turn end with endsOnSave, Heroism heals at turn start",
    Object.keys(identifiers).filter(key => key !== "heroism").every(key => rowOf(key).includes("when: END") && rowOf(key).includes('use: "save"') && rowOf(key).includes("endsOnSave: true"))
    && rowOf("heroism").includes("when: START") && rowOf("heroism").includes('use: "heal"'));

  // The PHB items hold one save activity (action) or one heal activity, so the type picks it
  const cast = { id: "s", type: "save", activation: { type: "action" } };
  check("the PHB save and Heroism's heal activity are the ones prompted",
    promptActivity({ system: { activities: [cast] } }, "save")?.id === "s"
    && promptActivity({ system: { activities: [{ id: "h", type: "heal", activation: { type: "action" } }] } }, "heal")?.id === "h");

  // Hold Person on a goblin: the effect finds the caster, and a success ends it
  const wiz = makeActor("rp-wiz", "Wizard");
  const gob = makeActor("rp-gob", "Goblin");
  const hold = makeItem(wiz, "hold-person", { activities: [{ ...cast, uuid: "Actor.rp-wiz.Item.x.Activity.s", actor: wiz }] });
  Object.assign(hold, { type: "spell", documentName: "Item" });
  hold.system.level = 2;
  docs.set(hold.uuid, hold);
  const activityUuid = `${hold.uuid}.Activity.s`;
  hold.system.activities[0].uuid = activityUuid;
  docs.set(activityUuid, hold.system.activities[0]);
  const gobToken = { documentName: "Token", id: "rp-gt", uuid: "Scene.rp.Token.gt", name: "Goblin", actor: gob, hidden: false };
  docs.set(gobToken.uuid, gobToken);
  const held = flagged({ id: "held1", disabled: false, flags: { dnd5e: { spellLevel: 2 } }, system: { origin: { activity: activityUuid }, changes: [] } });
  const brief = flagged({ id: "brief1", disabled: false, flags: {}, system: { origin: { activity: activityUuid }, changes: [] } });
  gob.effects.push(held);
  const deleted = [];
  gob.deleteEmbeddedDocuments = async (type, ids) => { deleted.push(...ids); gob.effects = gob.effects.filter(effect => !ids.includes(effect.id)); };

  const holdRow = { key: "holdPerson", identifier: "hold-person", find: "effect" };
  const foundHold = findSources(holdRow, gobToken, gob);
  check("Hold Person's effect on a creature is found for its end-of-turn save", foundHold.length === 1 && foundHold[0].caster === wiz && foundHold[0].item === hold);
  check("a creature with no Hold Person effect finds nothing", findSources(holdRow, gobToken, makeActor("rp-clean", "Clean")).length === 0);

  // Ray of Enfeeblement's success effect changes nothing, so its row skips it
  gob.effects.splice(0, gob.effects.length, brief);
  const rayRow = { key: "rayOfEnfeeblement", identifier: "hold-person", find: "effect", changes: true };
  check("a row with `changes` skips an effect that changes nothing", findSources(rayRow, gobToken, gob).length === 0);
  check("a row without it still finds that effect", findSources(holdRow, gobToken, gob).length === 1);
  brief.system.changes = [{ key: "system.bonuses.mwak.damage", value: "- 1d8" }];
  check("a row with `changes` finds an effect that changes something", findSources(rayRow, gobToken, gob).length === 1);
  gob.effects.splice(0, gob.effects.length, held);

  // A success on the prompt's save ends the spell on that creature, a failure leaves it
  const promptCard = makeMessage({ id: "rp-card", type: "usage", author: gm, flags: { [MODULE_ID]: { turnPromptKey: "holdPerson" } } });
  promptCard.getAssociatedItem = () => hold;
  promptCard.getAssociatedActivity = () => ({ save: { dc: { value: 15 } } });
  const saveFrom = total => {
    const roll = new D20Roll("1d20", {}, { target: 15 });
    roll._total = total;
    const save = makeMessage({ id: `rp-save${total}`, type: "save", author: player, rolls: [roll], speaker: { actor: gob.id } });
    save.getOriginatingMessage = () => promptCard;
    return save;
  };
  Hooks.callAll("createChatMessage", saveFrom(9));
  await tick();
  check("a failed repeat save leaves Hold Person on", !deleted.includes("held1"));
  Hooks.callAll("createChatMessage", saveFrom(17));
  await tick();
  check("a successful repeat save ends Hold Person on that creature", deleted.includes("held1"));
}

/* ---------- 1.3.4: strike dice (Divine Fury, Hand of Harm, Psionic Strike, Celestial Revelation, Radiant Soul) ---------- */
{
  const { divineFury, handOfHarm, psionicStrike, celestialRevelation, strikeInfo } = await load("scripts/roll-mods/modifiers/strike-dice.js");
  const { damageDiceReasons } = await load("scripts/roll-mods/damage-dice.js");
  const { currentTurnKey } = await load("scripts/roll-mods/damage-bonus.js");
  const { GROUPS } = await load("scripts/settings.js");
  const lookup = key => getProperty(lang, `CROWLEYS_QOL.${key}`);
  const keys = ["divineFuryEnabled", "handOfHarmEnabled", "psionicStrikeEnabled", "celestialRevelationEnabled", "radiantSoulEnabled", "elementalAffinityEnabled"];
  const tab = key => GROUPS.filter(group => group.keys.includes(key)).map(group => group.id).join();

  check("the six 1.3.4 settings are registered, on by default, each in one tab",
    keys.every(key => registry.get(`${MODULE_ID}.${key}`)?.default === true && GROUPS.filter(group => group.keys.includes(key)).length === 1));
  check("they sit in the Barbarian, Monk, Fighter, Feats, Warlock and Sorcerer tabs",
    tab("divineFuryEnabled") === "barbarian" && tab("handOfHarmEnabled") === "monk" && tab("psionicStrikeEnabled") === "fighter"
    && tab("celestialRevelationEnabled") === "feats" && tab("radiantSoulEnabled") === "warlock" && tab("elementalAffinityEnabled") === "sorcerer");
  const missing = [
    ...["divineFury", "handOfHarm", "psionicStrike", "celestialRevelation"].map(name => `StrikeDice.${name}.Name`),
    "StrikeDice.celestialRevelation.Marker", "DamageDice.RadiantSoul.Chip", "DamageDice.RadiantSoul.Why", "DamageDice.ElementalAffinity.Chip", "DamageDice.ElementalAffinity.Why",
    ...["Pick", "Confirm", "Legend", "Label", "None", "acid", "cold", "fire", "lightning", "poison"].map(name => `DamageDice.AffinityType.${name}`),
    ...keys.flatMap(key => ["Name", "Hint"].map(kind => `Settings.${key.capitalize()}.${kind}`))
  ].filter(key => lookup(key) === undefined);
  check("every 1.3.4 text exists", !missing.length, missing.join());

  const feat = (actor, identifier, extra = {}) => {
    const item = makeItem(actor, identifier, extra);
    Object.assign(item, { documentName: "Item", type: "feat", isOwner: true, update: async () => {} });
    docs.set(item.uuid, item);
    return item;
  };
  const unarmed = { type: "weapon", name: "Unarmed Strike", identifier: "unarmed-strike", system: { properties: new Set() } };
  const sword = { type: "weapon", name: "Sword", identifier: "sword", system: { properties: new Set() } };
  const spell = { type: "spell", name: "Spell", identifier: "spell", system: { level: 1, school: "evo", classIdentifier: "wizard" } };
  const hitWith = (item, { type = "slashing", targets = [] } = {}) => {
    const m = makeMessage({ id: `s134-${++itemCount}`, type: "damage", rolls: [new DamageRoll("1d8", {}, { type })], speaker: { actor: "s134" }, system: { targets } });
    m.getAssociatedItem = () => item;
    m.getAssociatedActivity = () => ({ type: item.type === "spell" ? "save" : "attack" });
    return { message: m, roll: m.rolls[0] };
  };
  const inCombat = actor => {
    const fight = { id: `s134cb${++itemCount}`, started: true, round: 1, turn: 0, combatant: { id: "s134c", actor }, combatants: [{ actor }] };
    game.combats.push(fight);
    return fight;
  };
  const endCombat = () => { game.combats.length = 0; };

  // Divine Fury
  const zealot = makeActor("s134z", "Zealot");
  zealot.classes = { barbarian: { system: { levels: 7 } } };
  const rageItem = feat(zealot, "rage");
  feat(zealot, "divine-fury");
  const furyInfo = strikeInfo(zealot, "divineFury");
  check("Divine Fury is 1d6 plus half the Barbarian level, rounded down", furyInfo?.dice === "1d6 + 3" && furyInfo.formula === "1d6 + 3", JSON.stringify(furyInfo?.dice));
  zealot.classes.barbarian.system.levels = 1;
  check("Divine Fury at level 1 is 1d6 alone", strikeInfo(zealot, "divineFury")?.dice === "1d6");
  zealot.classes.barbarian.system.levels = 7;
  check("Divine Fury hides while not raging", divineFury.findSource(zealot, hitWith(sword)) === null);
  const rageEffect = flagged({ id: "s134r", uuid: `${zealot.uuid}.ActiveEffect.s134r`, parent: zealot, disabled: false, duration: { expired: false }, statuses: new Set(), flags: {}, system: { origin: { item: rageItem.uuid } } });
  zealot.effects.push(rageEffect);
  check("Divine Fury shows on a weapon hit while raging", !!divineFury.findSource(zealot, hitWith(sword)));
  check("Divine Fury shows on an Unarmed Strike hit", !!divineFury.findSource(zealot, hitWith(unarmed)));
  check("Divine Fury hides under a spell", divineFury.findSource(zealot, hitWith(spell)) === null);
  check("Divine Fury is a 2024 rule", divineFury.rules.join() === "modern");
  rageEffect.duration.expired = true;
  check("Divine Fury hides once the Rage has run out", divineFury.findSource(zealot, hitWith(sword)) === null);
  rageEffect.duration.expired = false;
  inCombat(zealot);
  await zealot.setFlag(MODULE_ID, "divineFuryTurn", currentTurnKey(zealot));
  check("Divine Fury hides after its use this turn", divineFury.findSource(zealot, hitWith(sword)) === null);
  endCombat();

  // Hand of Harm
  const monk = makeActor("s134m", "Monk");
  monk.items = new Map();
  monk.system.abilities = { wis: { mod: 3 } };
  monk.getRollData = () => ({ scale: { monk: { die: { die: "d8", formula: "1d8" } } } });
  const focus = feat(monk, "monks-focus", { uses: { value: 3, max: 5, spent: 2 } });
  const harm = feat(monk, "hand-of-harm", { activities: [{ id: "h1", type: "damage", consumption: { targets: [{ type: "itemUses", value: "1", target: "feat:monks-focus" }] } }] });
  const harmInfo = strikeInfo(monk, "handOfHarm");
  check("Hand of Harm is one Martial Arts die plus the Wisdom modifier", harmInfo?.dice === "1d8 + 3", JSON.stringify(harmInfo?.dice));
  check("Hand of Harm spends the Focus item, not its own uses", harmInfo?.holder?.holder === focus);
  check("Hand of Harm shows under an Unarmed Strike hit", !!handOfHarm.findSource(monk, hitWith(unarmed)));
  check("Hand of Harm hides under a weapon or a spell", handOfHarm.findSource(monk, hitWith(sword)) === null && handOfHarm.findSource(monk, hitWith(spell)) === null);
  monk.system.abilities.wis.mod = -1;
  check("Hand of Harm subtracts a negative modifier", strikeInfo(monk, "handOfHarm")?.dice === "1d8 - 1");
  monk.system.abilities.wis.mod = 3;
  focus.system.uses.value = 0;
  check("Hand of Harm hides with no Focus Point left", handOfHarm.findSource(monk, hitWith(unarmed)) === null);
  focus.system.uses.value = 3;
  check("Hand of Harm shows on any turn, not only the monk's own", handOfHarm.yourTurn !== true && !!handOfHarm.findSource(monk, hitWith(unarmed)));

  // Psionic Strike: a Soulknife's item has the same identifier
  const psi = makeActor("s134p", "Psi Warrior");
  psi.system.abilities = { int: { mod: 2 } };
  psi.getRollData = () => ({ scale: { "psi-warrior": { die: { die: "d8", formula: "6d8", number: 6 } } } });
  const soulknife = feat(psi, "psionic-power", { activities: [{ id: "w1", type: "utility", name: "Psychic Whispers" }], uses: { value: 6, max: 6, spent: 0 } });
  const warrior = feat(psi, "psionic-power", {
    activities: [
      { id: "FxJXB4BPlBnJLF7q", type: "damage", name: "Psionic Strike", consumption: { targets: [{ type: "itemUses", value: "1", target: "" }] } },
      { id: "t1", type: "utility", name: "Telekinetic Movement", consumption: { targets: [{ type: "activityUses", value: "1" }] }, uses: { value: 1, max: 1, spent: 0 } }
    ],
    uses: { value: 6, max: 6, spent: 0 }
  });
  psi.identifiedItems.set("psionic-power", new Set([soulknife, warrior]));
  const psiInfo = strikeInfo(psi, "psionicStrike");
  check("Psionic Strike finds the Psi Warrior's item, not the Soulknife's", psiInfo?.feature === warrior, psiInfo?.feature?.id);
  check("Psionic Strike is one Energy Die plus the Intelligence modifier", psiInfo?.dice === "1d8 + 2", JSON.stringify(psiInfo?.dice));
  check("Psionic Strike spends the item's Energy Dice, not Telekinetic Movement's use", psiInfo?.holder?.holder === warrior);
  check("Psionic Strike shows on a weapon hit, not a spell", !!psionicStrike.findSource(psi, hitWith(sword)) && psionicStrike.findSource(psi, hitWith(spell)) === null);
  warrior.system.uses.value = 0;
  check("Psionic Strike hides with no Energy Die left", psionicStrike.findSource(psi, hitWith(sword)) === null);
  warrior.system.uses.value = 6;
  const onlySoulknife = makeActor("s134s", "Soulknife");
  onlySoulknife.getRollData = () => ({ scale: { soulknife: { die: { die: "d8" } } } });
  feat(onlySoulknife, "psionic-power", { activities: [{ id: "w1", type: "utility", name: "Psychic Whispers" }] });
  check("a Soulknife alone gets no Psionic Strike", strikeInfo(onlySoulknife, "psionicStrike") === null && psionicStrike.findSource(onlySoulknife, hitWith(sword)) === null);

  // Psionic Strike reaches 30 feet: a gridless scene of 100 px squares, 5 ft each
  const savedScenes = game.scenes;
  const pscene = { id: "s134sc", documentName: "Scene", grid: { isGridless: true, size: 100, distance: 5, units: "ft" } };
  const pToken = (id, actor, x) => {
    const t = flagged({ uuid: `Scene.s134sc.Token.${id}`, id, documentName: "Token", name: id, actor, parent: pscene, x, y: 0, width: 1, height: 1, hidden: false, flags: {} });
    t._source = { x, y: 0, width: 1, height: 1 };
    docs.set(t.uuid, t);
    return t;
  };
  const archer = pToken("s134a", psi, 0);
  const nearFoe = pToken("s134n", makeActor("s134nf", "Near"), 600);
  const farFoe = pToken("s134f", makeActor("s134ff", "Far"), 900);
  const tokens = [archer, nearFoe, farFoe];
  pscene.tokens = Object.assign(tokens, { get: id => tokens.find(t => t.id === id) });
  game.scenes = Object.assign([pscene], { get: id => (id === pscene.id ? pscene : null) });
  const aimed = foe => {
    const shot = hitWith(sword, { targets: [{ token: foe.uuid, actor: foe.actor.uuid }] });
    shot.message.speaker = { scene: pscene.id, token: archer.id, actor: "s134p" };
    return shot;
  };
  check("Psionic Strike shows on a target 25 feet away", !!psionicStrike.findSource(psi, aimed(nearFoe)));
  check("Psionic Strike hides on a target 40 feet away", psionicStrike.findSource(psi, aimed(farFoe)) === null);
  game.scenes = savedScenes;

  // Celestial Revelation: a 1 minute marker placed when a transformation is used
  const aasimar = makeActor("s134a2", "Aasimar");
  aasimar.system.attributes.prof = 3;
  aasimar.deleteEmbeddedDocuments = async (type, ids) => { aasimar.effects = aasimar.effects.filter(effect => !ids.includes(effect.id)); };
  const revelation = feat(aasimar, "celestial-revelation", { activities: [
    { id: "LP871kJdn8h4YNYZ", type: "utility", name: "Heavenly Wings", uuid: "Actor.s134a2.Activity.w" },
    { id: "CbkwF9PTlPUvnv7Q", type: "save", name: "Necrotic Shroud", uuid: "Actor.s134a2.Activity.n" }
  ], uses: { value: 1, max: 1, spent: 0 } });
  revelation.actor = aasimar;
  const revInfo = strikeInfo(aasimar, "celestialRevelation");
  check("Celestial Revelation is the proficiency bonus, rolled as @prof", revInfo?.dice === "3" && revInfo.formula === "@prof", `${revInfo?.dice} ${revInfo?.formula}`);
  check("Celestial Revelation hides before a transformation", celestialRevelation.findSource(aasimar, hitWith(sword)) === null);

  const transform = async activity => { Hooks.callAll("dnd5e.postUseActivity", { ...activity, item: revelation }, {}, {}); await tick(); };
  const before = created.length;
  await transform(revelation.system.activities[1]);
  const placed = created.slice(before).map(each => each.effect).find(effect => effect?.flags?.[MODULE_ID]?.revelation);
  check("using Necrotic Shroud places a 60 second necrotic marker", placed?.flags[MODULE_ID].revelation === "necrotic" && placed.duration.value === 60 && placed.duration.units === "seconds", JSON.stringify(placed?.flags));
  const marker = type => flagged({ id: `s134k${type}`, parent: aasimar, disabled: false, duration: { expired: false }, flags: { [MODULE_ID]: { revelation: type } } });
  const necroticMarker = marker("necrotic");
  aasimar.effects.push(necroticMarker);
  check("Celestial Revelation shows on a weapon hit while marked", !!celestialRevelation.findSource(aasimar, hitWith(sword)));
  check("Celestial Revelation covers a spell's damage too", !!celestialRevelation.findSource(aasimar, hitWith(spell)));
  necroticMarker.duration.expired = true;
  check("Celestial Revelation hides once the marker has run out", celestialRevelation.findSource(aasimar, hitWith(sword)) === null);
  necroticMarker.duration.expired = false;
  necroticMarker.disabled = true;
  check("Celestial Revelation hides when the player turns the marker off", celestialRevelation.findSource(aasimar, hitWith(sword)) === null);
  necroticMarker.disabled = false;
  await game.settings.set(MODULE_ID, "celestialRevelationEnabled", false);
  const quiet = created.length;
  await transform(revelation.system.activities[0]);
  check("with the setting off a transformation places no marker", created.length === quiet);
  await game.settings.set(MODULE_ID, "celestialRevelationEnabled", true);
  const wings = created.length;
  await transform(revelation.system.activities[0]);
  check("Heavenly Wings and the other forms place a radiant marker", created.slice(wings).some(each => each.effect?.flags?.[MODULE_ID]?.revelation === "radiant"));
  const otherFeature = feat(aasimar, "rage");
  const other = created.length;
  Hooks.callAll("dnd5e.postUseActivity", { id: "x", name: "Rage", item: otherFeature }, {}, {});
  await tick();
  check("another feature's use places nothing", created.length === other);

  // Radiant Soul: Charisma on the first Radiant or Fire roll of a spell, once per turn
  const warlock = makeActor("s134w", "Celestial");
  warlock.system.abilities = { cha: { mod: 4 } };
  feat(warlock, "radiant-soul");
  const castOf = (item, type = "radiant", origin = "s134-cast") => damageDiceReasons({ subject: { actor: warlock, item, getActionType: () => "rsak" }, rolls: [{ parts: ["2d8"], data: {}, options: { type } }] }, { data: { system: { origin } } });
  const soulOf = list => list.find(reason => reason.key === "radiantSoul");
  const soul = soulOf(castOf(spell));
  check("Radiant Soul adds the Charisma modifier to a Radiant spell roll", soul?.part === "@abilities.cha.mod" && soul.bonus === 4 && soul.who === "dice", JSON.stringify(soul));
  check("Radiant Soul covers Fire too and skips Cold", !!soulOf(castOf(spell, "fire")) && !soulOf(castOf(spell, "cold")));
  check("Radiant Soul skips a weapon's damage", !soulOf(damageDiceReasons({ subject: { actor: warlock, item: sword, getActionType: () => "mwak" }, rolls: [{ parts: [], data: {}, options: { type: "radiant" } }] }, { data: { system: {} } })));
  const wrongFirst = damageDiceReasons({ subject: { actor: warlock, item: spell, getActionType: () => "rsak" }, rolls: [{ parts: [], data: {}, options: { type: "cold" } }, { parts: [], data: {}, options: { type: "fire" } }] }, { data: { system: {} } });
  check("Radiant Soul needs the first roll to be Radiant or Fire, since the part goes on it", !soulOf(wrongFirst));
  check("the mark names the turn flag and the actor", soul?.mark === "radiantSoulTurn" && soul.markActor === warlock.uuid);
  warlock.system.abilities.cha.mod = 0;
  check("Radiant Soul skips a Charisma modifier of 0", !soulOf(castOf(spell)));
  warlock.system.abilities.cha.mod = 4;
  await game.settings.set(MODULE_ID, "radiantSoulEnabled", false);
  check("Radiant Soul's setting turns it off", !soulOf(castOf(spell)));
  await game.settings.set(MODULE_ID, "radiantSoulEnabled", true);

  // Elemental Affinity: a tag only for a sheet without the type sub-item
  const dragon = makeActor("s134d", "Draconic");
  dragon.system.abilities = { cha: { mod: 3 } };
  const affinityItem = feat(dragon, "elemental-affinity");
  const affinityOf = (type = "fire", castItem = spell) => damageDiceReasons({ subject: { actor: dragon, item: castItem, getActionType: () => "rsak" }, rolls: [{ parts: [], data: {}, options: { type } }] }, { data: { system: {} } }).find(reason => reason.key === "elementalAffinity");
  check("Elemental Affinity gives no tag before a type is chosen", !affinityOf("fire"));
  await affinityItem.setFlag(MODULE_ID, "affinityType", "fire");
  const affinity = affinityOf("fire");
  check("Elemental Affinity adds the Charisma modifier to a roll of the chosen type", affinity?.part === "@abilities.cha.mod" && affinity.bonus === 3 && affinity.damageType === "fire", JSON.stringify(affinity));
  check("Elemental Affinity skips other types and weapons", !affinityOf("cold") && !affinityOf("fire", sword));
  const subItem = feat(dragon, "elemental-affinity-fire");
  check("Elemental Affinity gives way to a sheet with the type sub-item", !affinityOf("fire"));
  dragon.identifiedItems.delete("elemental-affinity-fire");
  check("Elemental Affinity is back once the sub-item is gone", !!affinityOf("fire") && !!subItem);
  await game.settings.set(MODULE_ID, "elementalAffinityEnabled", false);
  check("Elemental Affinity's setting turns it off", !affinityOf("fire"));
  await game.settings.set(MODULE_ID, "elementalAffinityEnabled", true);

  inCombat(warlock);
  Hooks.callAll("dnd5e.rollDamageV2", [{ options: { [MODULE_ID]: { reasons: [{ key: "radiantSoul", mark: "radiantSoulTurn", markActor: warlock.uuid, off: true }] } } }]);
  await tick();
  check("a tag switched off marks no turn", !!soulOf(castOf(spell)));
  Hooks.callAll("dnd5e.rollDamageV2", [{ options: { [MODULE_ID]: { reasons: [{ key: "radiantSoul", mark: "radiantSoulTurn", markActor: warlock.uuid }] } } }]);
  await tick();
  check("a rolled damage roll marks the turn, and a second spell goes without", warlock.getFlag(MODULE_ID, "radiantSoulTurn") === currentTurnKey(warlock) && !soulOf(castOf(spell)));
  endCombat();
}

/* ---------- 1.3.5: d20 add-ons and marks ---------- */
{
  const { GROUPS, ADDED_CHOICES } = await load("scripts/settings.js");
  const { getReaction } = await load("scripts/roll-mods/reactions.js");
  const { darkOnesOwnLuck, psiBolsteredKnack, luckyFoot, tidesReasons } = await load("scripts/roll-mods/modifiers/d20-add-ons.js");
  const { guidedStrike } = await load("scripts/roll-mods/modifiers/guided-strike.js");
  const { restoreOffers, restoreBalanceLate } = await load("scripts/roll-mods/modifiers/restore-balance.js");
  const { repulsionShield, shieldOf } = await load("scripts/roll-mods/modifiers/repulsion-shield.js");
  const { MARKS, DUEL_RULES, addMarkReasons } = await load("scripts/roll-mods/marks.js");

  const keys = ["guidedStrikeEnabled", "darkOnesOwnLuckEnabled", "psiBolsteredKnackEnabled", "tidesOfChaosEnabled", "restoreBalanceEnabled", "luckyFootEnabled", "repulsionShieldEnabled", "repulsionShieldAutomatic"];
  check("the eight 1.3.5 settings are registered and each sits in one settings tab",
    keys.every(key => registry.has(`${MODULE_ID}.${key}`) && GROUPS.filter(group => group.keys.includes(key)).length === 1));
  check("Repulsion Shield without the click starts off", registry.get(`${MODULE_ID}.repulsionShieldAutomatic`)?.default === false);
  check("the 1.3.5 reactions are registered", ["guidedStrike", "restoreBalanceLate", "repulsionShield"].every(id => !!getReaction(id)));
  check("Compelled Duel's rule is its own migration batch", ADDED_CHOICES.some(batch => batch.flag === "duelRulesAdded" && batch.keys.join() === DUEL_RULES.join()) && DUEL_RULES.includes("compelledDuel"));
  const missing = [
    "Advantage.Why.MarkCompelled", "Advantage.OfferWhy.restoreBalance", "Advantage.TidesWhy", "Settings.ConditionRules.CompelledDuel",
    ...["UseDC", "UseNoDC", "Spent", "NotSpent", "Refunded", "Refund", "Name", "Prompt"].map(k => `AddOns.Knack.${k}`),
    "AddOns.Luck.Use", "AddOns.Luck.Used", "AddOns.Foot.Use", "AddOns.Foot.Used", "AddOns.NoUses",
    ...["UseOwn", "UseOther", "Used", "Refused"].map(k => `GuidedStrike.${k}`),
    ...["Use", "Used", "Refused"].map(k => `RestoreBalance.${k}`),
    ...["Use", "Used", "Undone", "Undo", "Refused"].map(k => `RepulsionShield.${k}`),
    ...keys.flatMap(key => ["Name", "Hint"].map(kind => `Settings.${key.capitalize()}.${kind}`))
  ].filter(key => getProperty(lang, `CROWLEYS_QOL.${key}`) === undefined);
  check("every 1.3.5 text exists", !missing.length, missing.join());

  class D20Die extends Term {
    toJSON() { return { faces: this.faces, total: this.total, results: this.results.map(r => ({ ...r })), modifiers: this.modifiers ?? [] }; }
    static fromData(data) { return new D20Die({ ...data }); }
  }
  const d20 = (total, options = {}, results = [{ result: total, active: true }]) => {
    const roll = new D20Roll("1d20", {}, options);
    roll.terms[0] = new D20Die({ faces: 20, total, results, modifiers: [] });
    roll._total = total;
    return roll;
  };
  const scn = { id: "b135", grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [] };
  scn.tokens = Object.assign([], { get: id => scn.tokens.find(t => t.id === id) });
  const place = (id, actor, x, disposition = 1) => {
    const t = flagged({ uuid: `Scene.b135.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scn, x, y: 0, width: 1, height: 1, disposition, hidden: false, flags: {}, moves: [],
      async update(data) { this.moves.push(data); for (const [k, v] of Object.entries(data)) setProperty(this, k, v); this._source = { x: this.x, y: this.y, width: 1, height: 1 }; } });
    t._source = { x, y: 0, width: 1, height: 1 };
    scn.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };
  const realScenes = game.scenes.get;
  game.scenes.get = id => (id === "b135" ? scn : realScenes(id));
  const ask = (action, data, user = player) => CONFIG.queries[`${MODULE_ID}.${action}`](data, { user });
  const send = (reaction, message, actor, source, data = {}, user = player) => ask("reaction", {
    id: reaction.id, messageId: message.id, rollIndex: 0, actorUuid: actor.uuid, sourceUuid: source.uuid, data
  }, user);
  const offers = (reaction, message, user = player) => reaction.findSources({ message, roll: message.rolls[0], rollIndex: 0, rollType: "d20", user, used: [] });
  const feature = (actor, identifier, extra = {}) => {
    const item = makeItem(actor, identifier, extra);
    Object.assign(item, { documentName: "Item", type: "feat", isOwner: true });
    item.update = async data => {
      if ("system.uses.spent" in data) { item.system.uses.spent = data["system.uses.spent"]; item.system.uses.value = item.system.uses.max - item.system.uses.spent; }
    };
    docs.set(item.uuid, item);
    return item;
  };
  const uses = (value, max = value) => ({ value, max, spent: max - value });
  const used = message => getProperty(message, `flags.${MODULE_ID}.used`) ?? [];
  const melee = { getActionType: () => "mwak" };
  const attack = (attacker, token, total, targets, { activity = melee } = {}) => {
    const roll = d20(total, { target: targets[0]?.ac });
    const m = makeMessage({ id: `b135m${++itemCount}`, type: "attack", rolls: [roll], speaker: { actor: attacker.id, scene: "b135", token: token.id }, system: { targets } });
    m.getAssociatedActivity = () => activity;
    return m;
  };
  const roll135 = (type, actor, total, target, system = {}, options = {}) =>
    makeMessage({ id: `b135r${++itemCount}`, type, rolls: [d20(total, { target, ...options })], speaker: { actor: actor.id }, system: { type: "ability", ...system } });

  /* Dark One's Own Luck */
  const fiend = makeActor("b135-fiend", "Fiend Warlock");
  const luck = feature(fiend, "dark-ones-own-luck", { uses: uses(2) });
  const fiendSave = roll135("save", fiend, 9, 14);
  check("Dark One's Own Luck shows under the warlock's own failed save", !!darkOnesOwnLuck.findSource(fiend, { message: fiendSave, roll: fiendSave.rolls[0] }));
  const fiendCheck = roll135("check", fiend, 9, null);
  check("and under a check with no DC", !!darkOnesOwnLuck.findSource(fiend, { message: fiendCheck, roll: fiendCheck.rolls[0] }));
  const passed = roll135("save", fiend, 18, 14);
  check("not under a save that visibly passed", darkOnesOwnLuck.findSource(fiend, { message: passed, roll: passed.rolls[0] }) === null);
  const fiendAttack = makeMessage({ id: "b135-fatk", type: "attack", rolls: [d20(9)], speaker: { actor: fiend.id } });
  check("not under an attack", darkOnesOwnLuck.findSource(fiend, { message: fiendAttack, roll: fiendAttack.rolls[0] }) === null);
  await darkOnesOwnLuck.use({ message: fiendSave, rollIndex: 0, actor: fiend });
  check("the button adds 1d10 to the roll and spends a use", fiendSave.updates.length === 1 && used(fiendSave)[0]?.id === "darkOnesOwnLuck" && luck.system.uses.value === 1);
  luck.system.uses = uses(0, 2);
  check("no button with no uses left", darkOnesOwnLuck.findSource(fiend, { message: fiendCheck, roll: fiendCheck.rolls[0] }) === null);

  /* Psi-Bolstered Knack */
  const soulknife = makeActor("b135-soul", "Soulknife");
  soulknife.system.skills = { ste: { value: 1 }, ath: { value: 0 } };
  soulknife.system.tools = { thief: { value: 1 } };
  soulknife.system.scale = { soulknife: { die: { die: "d8" } } };
  const warrior = feature(soulknife, "psionic-power", { uses: uses(4), activities: [{ id: "FxJXB4BPlBnJLF7q", name: "Psionic Strike" }] });
  const power = feature(soulknife, "psionic-power", { uses: uses(4), activities: [{ id: "lPsbFldwEL8ElBGY", name: "Psi-Bolstered Knack" }] });
  soulknife.identifiedItems.set("psionic-power", new Set([warrior, power]));
  const stealth = (total, target = 14, system = { skill: "ste" }) => roll135("check", soulknife, total, target, system);
  const knackOf = message => psiBolsteredKnack.findSource(soulknife, { message, roll: message.rolls[0] });
  check("the Knack shows under a failed proficient skill check, from the Soulknife's Psionic Power", knackOf(stealth(9))?.uuid === power.uuid);
  check("and under a proficient tool check", !!knackOf(stealth(9, 14, { tool: "thief" })));
  check("not under a skill without proficiency", knackOf(stealth(9, 14, { skill: "ath" })) === null);
  check("not under a plain ability check", knackOf(stealth(9, 14, { skill: null })) === null);
  check("not under a check that succeeded", knackOf(stealth(15)) === null);
  const knackShort = stealth(9, 20);
  await psiBolsteredKnack.use({ message: knackShort, rollIndex: 0, actor: soulknife });
  const shortEntry = used(knackShort)[0];
  check("a die that leaves the check failed is not spent", shortEntry?.spent === false && shortEntry.formula === "1d8" && power.system.uses.value === 4, JSON.stringify(shortEntry));
  const knackMade = stealth(9, 12);
  await psiBolsteredKnack.use({ message: knackMade, rollIndex: 0, actor: soulknife });
  check("a die that makes the check succeed is spent from Psionic Power", used(knackMade)[0]?.spent === true && power.system.uses.value === 3 && warrior.system.uses.value === 4);
  const knackOpen = stealth(9, null);
  await psiBolsteredKnack.use({ message: knackOpen, rollIndex: 0, actor: soulknife });
  const openEntry = used(knackOpen)[0];
  check("with no DC it is spent and refundable", openEntry?.spent === true && openEntry.refundable === true && power.system.uses.value === 2);
  await psiBolsteredKnack.refund({ message: knackOpen, entryIndex: 0, entry: openEntry, actor: soulknife });
  check("the refund gives the die back", power.system.uses.value === 3 && used(knackOpen)[0]?.refunded === true);
  let refused = false;
  try { await psiBolsteredKnack.refund({ message: knackOpen, entryIndex: 0, entry: { ...openEntry, itemUuid: warrior.uuid }, actor: soulknife }); } catch { refused = true; }
  check("a refund naming another item is refused", refused && warrior.system.uses.value === 4);

  /* Lucky Foot */
  const footed = makeActor("b135-foot", "Footed");
  const foot = feature(footed, "lucky-foot", { uses: uses(1) });
  foot.type = "consumable";
  const ones = roll135("save", footed, 1, 12);
  check("Lucky Foot shows under a save that rolled a 1", !!luckyFoot.findSource(footed, { message: ones, roll: ones.rolls[0] }));
  const twos = roll135("save", footed, 2, 12);
  check("not under a save that rolled a 2", luckyFoot.findSource(footed, { message: twos, roll: twos.rolls[0] }) === null);
  const deathOne = roll135("save", footed, 1, 10, { type: "death" });
  check("not under a death save", luckyFoot.findSource(footed, { message: deathOne, roll: deathOne.rolls[0] }) === null);
  await luckyFoot.use({ message: ones, rollIndex: 0, actor: footed });
  check("the reroll replaces the d20 and the foot's one use is spent", ones.updates.length === 1 && used(ones)[0]?.previous === 1 && foot.system.uses.value === 0);
  const onesAgain = roll135("check", footed, 1, 12);
  check("a spent foot shows no button", luckyFoot.findSource(footed, { message: onesAgain, roll: onesAgain.rolls[0] }) === null);

  /* Tides of Chaos */
  const wild = makeActor("b135-wild", "Wild Sorcerer");
  const tides = feature(wild, "tides-of-chaos", { uses: uses(1) });
  const tide = tidesReasons(wild)[0];
  check("Tides of Chaos draws an off Advantage tag in the holder's own dialog", tide?.who === "tides" && tide.mode === 1 && tide.off === true && tide.item === tides.uuid);
  Hooks.callAll("dnd5e.postD20TestRollConfiguration", [{ options: { [MODULE_ID]: { reasons: [{ ...tide }] } } }]);
  await tick(10);
  check("an off Tides tag spends nothing", tides.system.uses.value === 1);
  Hooks.callAll("dnd5e.postD20TestRollConfiguration", [{ options: { [MODULE_ID]: { reasons: [{ ...tide, off: false }] } } }]);
  await tick(10);
  check("rolling with the Tides tag on spends its use, and a spent feature draws no tag", tides.system.uses.value === 0 && tidesReasons(wild).length === 0);
  const tideSave = { hookNames: ["savingThrow", "d20Test"], subject: wild, ability: "dex", rolls: [{ options: {} }] };
  tides.system.uses = uses(1);
  Hooks.call("dnd5e.preRollD20TestV2", tideSave, {}, {});
  check("the tag reaches the save dialog", tideSave.rolls[0].options[MODULE_ID]?.reasons?.some(r => r.who === "tides"));

  /* Restore Balance */
  const clock = makeActor("b135-clock", "Clockwork");
  const balance = feature(clock, "restore-balance", { uses: uses(2) });
  const clockToken = place("clock", clock, 0);
  const rogue = makeActor("b135-rogue", "Rogue");
  const rogueToken = place("rogue", rogue, 500, -1);
  const farRogue = makeActor("b135-far", "Far Rogue");
  const farToken = place("far", farRogue, 1400, -1);
  check("the GM gets a Restore Balance tag for a roll with Advantage within 60 ft",
    restoreOffers(rogue, rogueToken, [], true).some(r => r.key === "restoreBalance" && r.even === true && r.off === true && r.mode === 0 && r.offer.item === balance.uuid));
  check("and for a roll whose tag could give Disadvantage", restoreOffers(rogue, rogueToken, [{ mode: -1, off: true }], false).length === 1);
  check("no tag for a roll with neither", restoreOffers(rogue, rogueToken, [], false).length === 0);
  check("no tag beyond 60 ft", restoreOffers(farRogue, farToken, [], true).length === 0);
  check("the sorcerer's own roll counts", restoreOffers(clock, clockToken, [], true).length === 1);
  game.user = player;
  check("players get no Restore Balance tag", restoreOffers(rogue, rogueToken, [], true).length === 0);
  game.user = gm;

  // The dialog: turning the tag on takes the Advantage away
  rogue.getActiveTokens = () => [rogueToken];
  const balanced = { hookNames: ["savingThrow", "d20Test"], subject: rogue, ability: "dex", rolls: [{ options: { advantage: true } }] };
  Hooks.call("dnd5e.preRollD20TestV2", balanced, {}, {});
  const options = balanced.rolls[0].options;
  const index = options[MODULE_ID]?.reasons?.findIndex(r => r.key === "restoreBalance");
  check("the save dialog of a creature with Advantage carries the tag", index >= 0 && options.advantage === true);
  const element = document.createElement("div");
  element.innerHTML = `<div class="window-content"><div class="dialog-buttons"></div></div>`;
  const app = { config: { rolls: [balanced.rolls[0]] }, element, rebuild() {}, render: async () => {} };
  Hooks.callAll("renderD20RollConfigurationDialog", app, element);
  const chips = element.querySelectorAll("button.crowleys-qol-chip");
  chips[index]?.click();
  check("clicking the tag on drops Advantage and picks the normal button",
    options.advantage === false && options.disadvantage === false && options.advantageMode === 0, JSON.stringify({ a: options.advantage, d: options.disadvantage, m: options.advantageMode, n: chips.length }));
  Hooks.callAll("dnd5e.postD20TestRollConfiguration", [balanced.rolls[0]]);
  await tick(10);
  check("rolling with the tag on spends the sorcerer's use", balance.system.uses.value === 1);
  chips[index]?.click();
  check("clicking it off gives the Advantage back", options.advantage === true && options.advantageMode === 1);
  delete rogue.getActiveTokens;

  check("the late Restore Balance button waits for Allow Advantage and Disadvantage After the Roll", !restoreBalanceLate.enabled());
  await game.settings.set(MODULE_ID, "lateAdvantage", true);
  const advSave = (actor, token, mode = 1) => makeMessage({
    id: `b135s${++itemCount}`, type: "save", speaker: { actor: actor.id, scene: "b135", token: token.id }, system: { type: "ability" },
    rolls: [d20(15, { target: 14, advantageMode: mode }, [{ result: 15, active: true }, { result: 3, active: false, discarded: true }])]
  });
  const rogueAdv = advSave(rogue, rogueToken);
  check("Restore Balance's late button only goes under a roll with Advantage or Disadvantage",
    restoreBalanceLate.appliesTo(rogueAdv, rogueAdv.rolls[0]) && !restoreBalanceLate.appliesTo(rogueAdv, d20(15, { advantageMode: 0 })));
  check("it is offered to the sorcerer within 60 ft", offers(restoreBalanceLate, rogueAdv).some(s => s.actor === clock));
  const farAdv = advSave(farRogue, farToken);
  check("not beyond 60 ft", offers(restoreBalanceLate, farAdv).length === 0);
  check("the GM side refuses a forged source", (await send(restoreBalanceLate, rogueAdv, clock, luck)) === false);
  check("the GM side refuses a sorcerer out of range", (await send(restoreBalanceLate, farAdv, clock, balance)) === false);
  check("the GM side puts the first d20 back and spends a use", (await send(restoreBalanceLate, rogueAdv, clock, balance)) === true
    && rogueAdv.updates.at(-1)?.rolls?.[0]?.options?.advantageMode === 0 && balance.system.uses.value === 0, JSON.stringify(rogueAdv.updates.at(-1)?.rolls?.[0]?.options));
  balance.system.uses = uses(2);
  check("one Restore Balance per roll", (await send(restoreBalanceLate, rogueAdv, clock, balance)) === false);
  await game.settings.set(MODULE_ID, "lateAdvantage", false);

  /* Compelled Duel */
  const rules = [...await game.settings.get(MODULE_ID, "conditionRules")];
  await game.settings.set(MODULE_ID, "conditionRules", [...new Set([...rules, ...DUEL_RULES])]);
  const paladin = makeActor("b135-pal", "Paladin");
  const duelSpell = feature(paladin, "compelled-duel");
  duelSpell.type = "spell";
  const paladinToken = place("pal", paladin, 100);
  const bard = makeActor("b135-bard", "Bard");
  const bardToken = place("bard", bard, 200);
  const dueled = makeActor("b135-duel", "Dueled");
  const compelled = flagged({ id: "cd1", uuid: `${dueled.uuid}.ActiveEffect.cd1`, parent: dueled, name: "Compelled", disabled: false, flags: {}, statuses: new Set(),
    system: { changes: [], origin: { activity: `${duelSpell.uuid}.Activity.dnd5eactivity000` } }, _stats: { duplicateSource: `${duelSpell.uuid}.ActiveEffect.FqWUxRHs4LAj7IIb` } });
  dueled.effects.push(compelled);
  check("the Compelled Duel row reads the PHB spell", MARKS.some(row => row.key === "compelledDuel" && row.notVs && row.on === "self"));
  const duelAt = target => addMarkReasons([], dueled, target, "attack").find(r => r.key === "compelledDuel");
  check("the dueled creature's attack on someone else has Disadvantage", duelAt(bardToken)?.mode === -1, JSON.stringify(addMarkReasons([], dueled, bardToken, "attack")));
  check("its attack on the caster doesn't, with the tray's copy of the effect", !duelAt(paladinToken));
  await game.settings.set(MODULE_ID, "conditionRules", rules.filter(key => key !== "compelledDuel"));
  check("unticking the rule turns it off", !duelAt(bardToken));
  await game.settings.set(MODULE_ID, "conditionRules", rules);

  /* Guided Strike */
  const war = makeActor("b135-war", "War Cleric");
  war.items = Object.assign([], { get: () => null });
  const guided = feature(war, "guided-strike", { activities: [{ id: "dnd5eactivity000", consumption: { targets: [{ type: "itemUses", target: "feat:channel-divinity-cleric" }] } }] });
  const channel = feature(war, "channel-divinity-cleric", { uses: uses(2) });
  const warToken = place("war", war, 2000);
  const ogre = makeActor("b135-ogre", "Ogre");
  const ogreToken = place("ogre", ogre, 2100, -1);
  const fighter = makeActor("b135-fighter", "Fighter");
  const fighterToken = place("fighter", fighter, 2300, 1);
  const goblin = makeActor("b135-gob", "Goblin");
  const goblinToken = place("gob", goblin, 2200, -1);
  const vsOgre = () => [{ token: ogreToken.uuid, actor: ogre.uuid, name: "Ogre", ac: 15 }];
  const ownMiss = attack(war, warToken, 10, vsOgre());
  check("Guided Strike shows under the cleric's own miss", offers(guidedStrike, ownMiss).some(s => s.actor === war && s.source.uuid === guided.uuid));
  check("not under a visible hit", offers(guidedStrike, attack(war, warToken, 16, vsOgre())).length === 0);
  const fumble = attack(war, warToken, 1, vsOgre());
  fumble.rolls[0].isFumble = true;
  check("not under a natural 1", !guidedStrike.appliesTo(fumble, fumble.rolls[0]));
  const allyMiss = attack(fighter, fighterToken, 10, vsOgre());
  check("it shows under an ally's miss within 30 ft", offers(guidedStrike, allyMiss).some(s => s.actor === war));
  const foeMiss = attack(goblin, goblinToken, 10, [{ token: fighterToken.uuid, actor: fighter.uuid, name: "Fighter", ac: 15 }]);
  check("not under a hostile creature's miss", !offers(guidedStrike, foeMiss).some(s => s.actor === war));
  await game.settings.set("dnd5e", "attackRollVisibility", "none");
  check("with hit and miss hidden it shows under a hit too", offers(guidedStrike, attack(war, warToken, 16, vsOgre())).some(s => s.actor === war));
  await game.settings.set("dnd5e", "attackRollVisibility", "all");
  check("the GM side refuses a forged source", (await send(guidedStrike, allyMiss, war, channel)) === false);
  check("the GM side refuses a hostile creature's attack", (await send(guidedStrike, foeMiss, war, guided)) === false);
  const farFighter = makeActor("b135-farf", "Far Fighter");
  const farFighterToken = place("farf", farFighter, 2900, 1);
  check("the GM side refuses an ally beyond 30 ft", (await send(guidedStrike, attack(farFighter, farFighterToken, 10, vsOgre()), war, guided)) === false);
  war.statuses.add("incapacitated");
  check("an Incapacitated cleric can't take the Reaction", (await send(guidedStrike, allyMiss, war, guided)) === false);
  war.statuses.delete("incapacitated");
  check("the GM side refuses a hit the player could see", (await send(guidedStrike, attack(fighter, fighterToken, 16, vsOgre()), war, guided)) === false);
  check("the GM side adds +10 to the ally's attack and spends Channel Divinity", (await send(guidedStrike, allyMiss, war, guided)) === true
    && used(allyMiss)[0]?.formula === "10" && channel.system.uses.value === 1, JSON.stringify(used(allyMiss)[0]));
  check("one Guided Strike per attack", (await send(guidedStrike, allyMiss, war, guided)) === false && channel.system.uses.value === 1);
  check("the cleric's own miss works the same", (await send(guidedStrike, ownMiss, war, guided)) === true && channel.system.uses.value === 0);
  check("no button once Channel Divinity is spent", offers(guidedStrike, attack(war, warToken, 10, vsOgre())).length === 0);

  /* Repulsion Shield */
  const knight = makeActor("b135-knight", "Knight");
  const shield = feature(knight, "repulsion-shield", { uses: uses(4) });
  shield.type = "equipment";
  shield.system.equipped = true;
  const infusion = feature(knight, "repulsion-shield");
  knight.identifiedItems.set("repulsion-shield", new Set([infusion, shield]));
  check("the held shield is found, not Tasha's infusion feat with the same identifier", shieldOf(knight) === shield);
  const knightToken = place("knight", knight, 4000);
  const brute = makeActor("b135-brute", "Brute");
  const bruteToken = place("brute", brute, 4100, -1);
  const atKnight = (total = 16, extra) => attack(brute, bruteToken, total, [{ token: knightToken.uuid, actor: knight.uuid, name: "Knight", ac: 15 }], extra);
  check("Repulsion Shield is offered under a melee hit from within 5 ft", offers(repulsionShield, atKnight()).some(s => s.actor === knight && s.source.uuid === shield.uuid));
  check("not under a visible miss", offers(repulsionShield, atKnight(10)).length === 0);
  check("not under a ranged attack", !repulsionShield.appliesTo(atKnight(16, { activity: { getActionType: () => "rwak" } })));
  brute.system.traits.size = "huge";
  check("not against a Huge attacker", offers(repulsionShield, atKnight()).length === 0);
  brute.system.traits.size = "lg";
  shield.system.equipped = false;
  check("not while the shield isn't held", offers(repulsionShield, atKnight()).length === 0);
  shield.system.equipped = true;
  const archer = makeActor("b135-archer", "Archer");
  const archerToken = place("archer", archer, 4400, -1);
  const fromAfar = attack(archer, archerToken, 16, [{ token: knightToken.uuid, actor: knight.uuid, name: "Knight", ac: 15 }]);
  check("not from 15 ft away", offers(repulsionShield, fromAfar).length === 0);
  check("the GM side refuses an attacker more than 5 ft away", (await send(repulsionShield, fromAfar, knight, shield)) === false && shield.system.uses.value === 4);
  check("the GM side refuses a forged source", (await send(repulsionShield, atKnight(), knight, infusion)) === false);
  const bystander = makeActor("b135-by", "Bystander");
  const byShield = feature(bystander, "repulsion-shield", { uses: uses(4) });
  byShield.type = "equipment";
  byShield.system.equipped = true;
  check("the GM side refuses a holder the attack doesn't target", (await send(repulsionShield, atKnight(), bystander, byShield)) === false);
  const notViewing = atKnight();
  check("with the GM on another scene nothing is pushed or spent", (await send(repulsionShield, notViewing, knight, shield)) === false && shield.system.uses.value === 4 && used(notViewing).length === 0);
  // The archer stood where the push lands
  scn.tokens.splice(scn.tokens.indexOf(archerToken), 1);
  canvas.scene = scn;
  CONFIG.Canvas = { polygonBackends: { move: { testCollision: () => false } } };
  const shoved = atKnight();
  check("the GM side pushes the attacker 15 ft and spends a charge", (await send(repulsionShield, shoved, knight, shield)) === true
    && bruteToken._source.x === 4400 && shield.system.uses.value === 3, JSON.stringify({ x: bruteToken._source.x, moves: bruteToken.moves }));
  const shoveEntry = used(shoved)[0];
  check("its entry is an undo with the spot it came from", shoveEntry?.refundable === true && shoveEntry.pushed?.from?.x === 4100 && shoveEntry.pushed.spaces === 3, JSON.stringify(shoveEntry));
  check("one push per attack", (await send(repulsionShield, shoved, knight, shield)) === false);
  const undo = (entryIndex, user = player) => ask("reactionUndo", { messageId: shoved.id, entryIndex }, user);
  const forged = attack(archer, archerToken, 16, [{ token: knightToken.uuid, actor: knight.uuid, name: "Knight", ac: 15 }]);
  await forged.setFlag(MODULE_ID, "used", [{ ...shoveEntry }]);
  check("an undo entry copied onto another attacker's message is refused", (await ask("reactionUndo", { messageId: forged.id, entryIndex: 0 })) === false && shield.system.uses.value === 3);
  check("the undo moves the attacker back and gives the charge back", (await undo(0)) === true && bruteToken._source.x === 4100 && shield.system.uses.value === 4 && used(shoved)[0]?.refunded === true);
  check("a second undo is refused", (await undo(0)) === false);

  // Without the click: the active GM's browser pushes on the hit
  const autoBefore = shield.system.uses.value;
  const quietHit = atKnight();
  Hooks.callAll("createChatMessage", quietHit);
  await tick();
  check("with the automatic setting off nothing happens on its own", used(quietHit).length === 0 && shield.system.uses.value === autoBefore);
  await game.settings.set(MODULE_ID, "repulsionShieldAutomatic", true);
  const autoMiss = atKnight(10);
  Hooks.callAll("createChatMessage", autoMiss);
  await tick();
  check("with it on, never on a miss", used(autoMiss).length === 0);
  const autoHit = atKnight();
  Hooks.callAll("createChatMessage", autoHit);
  await tick();
  check("with it on, the GM's browser pushes and spends on the hit", used(autoHit)[0]?.id === "repulsionShield" && shield.system.uses.value === autoBefore - 1);
  await game.settings.set(MODULE_ID, "repulsionShieldAutomatic", false);
  canvas.scene = null;
  delete CONFIG.Canvas;
  game.scenes.get = realScenes;
}

/* ---------- 1.3.6: movement (Spike Growth, Booming Blade, Charger, Guardian of Faith, Trampling Charge) ---------- */
{
  const { GROUPS, ADDED_CHOICES } = await load("scripts/settings.js");
  const { STEP_TURN_PROMPTS, findSources } = await load("scripts/roll-mods/turn-prompts.js");
  const { straightRun, recordedPath } = await load("scripts/roll-mods/movement.js");
  const { charger, charged } = await load("scripts/roll-mods/modifiers/charger.js");
  const { currentTurnKey } = await load("scripts/roll-mods/damage-bonus.js");
  const ask = (action, data, user = player) => CONFIG.queries[`${MODULE_ID}.${action}`](data, { user });
  const tab = key => GROUPS.filter(group => group.keys.includes(key)).map(group => group.id).join();
  const used = message => getProperty(message, `flags.${MODULE_ID}.used`) ?? [];

  check("Charger and the Guardian pool are registered, on, in the Feats and Spells tabs",
    registry.get(`${MODULE_ID}.chargerEnabled`)?.default === true && registry.get(`${MODULE_ID}.guardianOfFaithPool`)?.default === true
    && tab("chargerEnabled") === "feats" && tab("guardianOfFaithPool") === "spells");
  check("the four 1.3.6 turnPrompts rows are one migration batch, ticked by default",
    ADDED_CHOICES.some(b => b.flag === "stepPromptsAdded" && b.keys.join() === "spikeGrowth,boomingBlade,guardianOfFaith,tramplingCharge")
    && STEP_TURN_PROMPTS.every(key => registry.get(`${MODULE_ID}.turnPrompts`).default.includes(key)));
  check("charger and chargerUndo GM queries are registered", !!CONFIG.queries[`${MODULE_ID}.charger`] && !!CONFIG.queries[`${MODULE_ID}.chargerUndo`]);
  const missing = [
    ...["SpikeGrowth", "BoomingBlade", "GuardianOfFaith", "TramplingCharge"].map(k => `Settings.TurnPrompts.${k}`),
    ...["Guardian", "GuardianGroup", "Trampled", "TrampledGroup", "SpikeGrowth", "BoomingBlade"].map(k => `TurnPrompts.Text.${k}`),
    ...["Use", "Bonus", "Push", "Confirm", "Added", "Pushed", "Blocked", "BlockedShort", "NotApplied", "UndoRequest", "Undone"].map(k => `Charger.${k}`),
    "Guardian.Spent", "Guardian.Dismiss", "Guardian.Dismissed",
    ...["chargerEnabled", "guardianOfFaithPool"].flatMap(key => ["Name", "Hint"].map(kind => `Settings.${key.capitalize()}.${kind}`))
  ].filter(key => getProperty(lang, `CROWLEYS_QOL.${key}`) === undefined);
  check("every 1.3.6 text exists", !missing.length, missing.join());

  // A gridless scene of 100 px spaces, 5 ft each
  const scn = { id: "s136", name: "Field", documentName: "Scene", grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, regions: [] };
  scn.tokens = Object.assign([], { get: id => scn.tokens.find(t => t.id === id) });
  const place = (id, actor, x, y = 0, disposition = -1) => {
    const t = flagged({ uuid: `Scene.s136.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scn, x, y, width: 1, height: 1, disposition, hidden: false, flags: {}, moves: [],
      async update(data) { this.moves.push(data); for (const [k, v] of Object.entries(data)) setProperty(this, k, v); Object.assign(this._source, { x: this.x, y: this.y }); } });
    t._source = { x, y, width: 1, height: 1, _movementHistory: [] };
    t.testInsideRegion = (region, spot) => region.contains(spot);
    scn.tokens.push(t);
    docs.set(t.uuid, t);
    return t;
  };
  const realScenes = game.scenes.get;
  game.scenes.get = id => (id === "s136" ? scn : realScenes(id));
  game.scenes.push(scn);
  const fighters = new Map();
  fighters.find = fn => [...fighters.values()].find(fn);
  fighters.some = fn => [...fighters.values()].some(fn);
  const fight = { id: "s136cb", started: true, round: 1, turn: 0, combatants: fighters, combatant: null };
  const join = (key, token) => {
    const c = { id: key, token, actor: token.actor, tokenId: token.id, sceneId: "s136", isDefeated: false };
    fighters.set(key, c);
    return c;
  };
  game.combats.push(fight);
  let moveCount = 0;
  const move = (token, spots, { action = "walk" } = {}) => {
    const origin = { x: token._source.x, y: token._source.y, width: 1, height: 1, action: "walk" };
    const waypoints = spots.map(([x, y]) => ({ x, y, width: 1, height: 1, action }));
    const id = `s136m${++moveCount}`;
    const before = token._source._movementHistory.length;
    const last = token._source._movementHistory.at(-1);
    const start = last && last.x === origin.x && last.y === origin.y ? [] : [{ ...origin, action: before ? "displace" : "walk" }];
    token._source._movementHistory = [...token._source._movementHistory, ...[...start, ...waypoints].map(w => ({ ...w, movementId: id }))];
    Object.assign(token._source, { x: spots.at(-1)[0], y: spots.at(-1)[1] });
    Hooks.callAll("moveToken", token, { id, method: "dragging", recorded: true, origin, passed: { waypoints }, history: { recorded: { waypoints: Array(before).fill({}) } } });
  };
  const undo = (token, length) => {
    token._source._movementHistory = token._source._movementHistory.slice(0, length);
    const at = token._source._movementHistory.at(-1) ?? { x: 0, y: 0 };
    Object.assign(token._source, { x: at.x, y: at.y });
    Hooks.callAll("moveToken", token, { id: `s136u${++moveCount}`, method: "undo", recorded: false, origin: at, passed: { waypoints: [{ ...at, action: "displace" }] } });
  };
  const settle = async () => { await tick(); messages.contents = [...messages.values()]; Hooks.callAll("createChatMessage", {}); };
  CONFIG.Token ??= {};
  CONFIG.Token.movement ??= { actions: {} };
  CONFIG.Token.movement.actions.displace = { teleport: true };
  const notesOf = key => [...messages.values()].filter(m => m.flags?.[MODULE_ID]?.turnPrompt?.key === key);

  /* straightRun */
  const runner = place("runner", makeActor("s136-run", "Runner"), 0, 0, 1);
  runner._source._movementHistory = [{ x: 0, y: 0, action: "walk" }, { x: 100, y: 0, action: "walk" }, { x: 200, y: 0, action: "walk" }];
  check("straightRun reads a straight 10 ft stretch from the record", straightRun(runner)?.feet === 10 && straightRun(runner).start.x === 0);
  runner._source._movementHistory = [{ x: 0, y: 300, action: "walk" }, { x: 0, y: 0, action: "walk" }, { x: 100, y: 0, action: "walk" }, { x: 200, y: 0, action: "walk" }];
  check("a bend ends the straight stretch", straightRun(runner)?.feet === 10 && straightRun(runner).start.y === 0);
  runner._source._movementHistory = [{ x: 0, y: 0, action: "walk" }, { x: 100, y: 0, action: "fall" }, { x: 200, y: 0, action: "walk" }];
  check("a push in the middle doesn't count as the creature's own run", straightRun(runner)?.feet === 5);
  runner._source._movementHistory = [];
  check("no record, no run", straightRun(runner) === null);
  runner._source._movementHistory = [{ x: 0, y: 0, action: "walk" }, { x: 300, y: 0, action: "walk" }];
  check("recordedPath adds a point every space on a gridless record", recordedPath(runner).length === 4);

  /* Charger */
  const knight = makeActor("s136-kn", "Knight");
  knight.system.traits.size = "med";
  const kTok = place("knight", knight, 0, 0, 1);
  const ogre = makeActor("s136-og", "Ogre");
  ogre.system.traits.size = "lg";
  const oTok = place("ogre", ogre, 300, 0, -1);
  const feat = makeItem(knight, "charger");
  Object.assign(feat, { name: "Charger", type: "feat" });
  docs.set(feat.uuid, feat);
  const kc = join("s136k", kTok);
  join("s136o", oTok);
  fight.combatant = kc;
  const sword = { type: "weapon", name: "Sword", system: { properties: new Set() } };
  const hit = (total = 18, activityType = "mwak") => {
    const atk = makeMessage({ id: `s136a${++itemCount}`, type: "attack", rolls: [new D20Roll("1d20", {}, { target: 12 })], speaker: { actor: knight.id, scene: "s136", token: kTok.id } });
    atk.rolls[0]._total = total;
    atk.getAssociatedActivity = () => ({ type: "attack", getActionType: () => activityType });
    const usage = makeMessage({ id: `s136c${itemCount}`, type: "usage" });
    usage.getAssociatedRolls = kind => (kind === "attack" ? [atk] : []);
    const m = makeMessage({ id: `s136d${itemCount}`, type: "damage", rolls: [new DamageRoll("1d8", {}, { type: "slashing" })], speaker: { actor: knight.id, scene: "s136", token: kTok.id },
      system: { targets: [{ token: oTok.uuid, actor: ogre.uuid, name: "Ogre" }] } });
    m.getAssociatedItem = () => sword;
    m.getAssociatedActivity = () => ({ type: "attack" });
    m.getOriginatingMessage = () => usage;
    return m;
  };
  check("no Charger icon without a run first", charger.findSource(knight, { message: hit() }) === null);
  move(kTok, [[100, 0], [200, 0]]);
  await settle();
  check("a straight 10 ft run at the target counts as a charge", charged(kTok, oTok));
  const charge = hit();
  check("the Charger icon shows under a melee weapon hit after the run", !!charger.findSource(knight, { message: charge }));
  check("not under a visible miss", charger.findSource(knight, { message: hit(5) }) === null);
  check("not under a ranged attack", charger.findSource(knight, { message: hit(18, "rwak") }) === null);
  check("Charger is a 2024 rule", charger.rules.join() === "modern");
  // Running past the side doesn't close on the target
  const passer = place("passer", makeActor("s136-ps", "Passer"), 200, 500, 1);
  passer._source._movementHistory = [{ x: 0, y: 500, action: "walk" }, { x: 100, y: 500, action: "walk" }, { x: 200, y: 500, action: "walk" }];
  const farOff = place("faroff", makeActor("s136-fo", "Far"), 100, 900, -1);
  check("a run that doesn't close on the target isn't a charge", !charged(passer, farOff));
  const stranger = { ...player, id: "p9" };
  knight.testUserPermission = user => user.isGM || user.id === "p1";
  check("the push refuses a user who doesn't own the attacker", (await ask("charger", { messageId: charge.id, target: oTok.uuid }, stranger)) === false);
  check("the push refuses a token the hit didn't save as a target", (await ask("charger", { messageId: charge.id, target: passer.uuid })) === false);
  canvas.scene = scn;
  CONFIG.Canvas = { polygonBackends: { move: { testCollision: () => false } } };
  check("the GM side pushes the target 10 ft", (await ask("charger", { messageId: charge.id, target: oTok.uuid })) !== false
    && oTok._source.x === 500 && used(charge)[0]?.refundable === true && used(charge)[0].pushed.spaces === 2, JSON.stringify({ x: oTok._source.x, used: used(charge) }));
  check("one charge per hit", (await ask("charger", { messageId: charge.id, target: oTok.uuid })) === false);
  const huge = makeActor("s136-hg", "Giant");
  huge.system.traits.size = "huge";
  const hTok = place("giant", huge, 300, 0, -1);
  const atGiant = hit();
  atGiant.system.targets = [{ token: hTok.uuid, actor: huge.uuid, name: "Giant" }];
  check("the GM side refuses to push a creature two sizes larger", (await ask("charger", { messageId: atGiant.id, target: hTok.uuid })) === false && hTok._source.x === 300);
  scn.tokens.splice(scn.tokens.indexOf(hTok), 1);
  const forged = hit();
  forged.speaker = { actor: ogre.id, scene: "s136", token: oTok.id };
  ogre.testUserPermission = user => user.isGM;
  await forged.setFlag(MODULE_ID, "used", [{ ...used(charge)[0] }]);
  check("an undo entry copied onto a hit by a creature the player doesn't own is refused", (await ask("chargerUndo", { messageId: forged.id, index: 0 })) === false && oTok._source.x === 500);
  check("the undo moves the target back", (await ask("chargerUndo", { messageId: charge.id, index: 0 })) !== false && oTok._source.x === 300 && used(charge)[0]?.refunded === true);
  // The button's picker returns the value itself (Foundry run 2026-11-28, F2)
  api.DialogV2.wait = answer("push");
  await charger.use({ message: charge, rollIndex: 0, actor: knight, source: feat });
  api.DialogV2.wait = realWait;
  check("picking Push on the button pushes the target", oTok._source.x === 500 && used(charge).at(-1)?.pushed?.spaces === 2, JSON.stringify({ x: oTok._source.x, used: used(charge) }));
  await ask("chargerUndo", { messageId: charge.id, index: used(charge).length - 1 });
  await knight.setFlag(MODULE_ID, "chargerTurn", currentTurnKey(knight));
  check("once per turn", charger.findSource(knight, { message: hit() }) === null);
  await knight.setFlag(MODULE_ID, "chargerTurn", null);
  fight.combatant = fighters.get("s136o");
  check("only on the knight's own turn", charger.findSource(knight, { message: hit() }) === null);
  fight.combatant = kc;
  await game.settings.set(MODULE_ID, "chargerEnabled", false);
  check("off with its setting", charger.findSource(knight, { message: hit() }) === null);
  await game.settings.set(MODULE_ID, "chargerEnabled", true);
  canvas.scene = null;

  /* Spike Growth */
  const druid = makeActor("s136-dr", "Druid");
  druid.testUserPermission = user => user.isGM || user.id === "p1";
  place("druid", druid, 3000, 3000, 1);
  const rolled = [];
  const spikeHit = { id: "s136sg", type: "damage", damage: { parts: [{ number: 2, denomination: 4, toObject() { return { number: 2, denomination: 4 }; } }] },
    async rollDamage(config, dialog, message) { rolled.push({ parts: this.damage.parts.map(p => p.number), message }); return [{}]; } };
  const spikes = spell(druid, "spike-growth", [spikeHit], 2);
  spikes.name = "Spike Growth";
  spikes.clone = data => {
    const parts = data[`system.activities.${spikeHit.id}.damage.parts`];
    return { system: { activities: { get: () => ({ ...spikeHit, damage: { parts } }) } } };
  };
  concentrate(druid, spikes);
  // The thorns cover x 1000 to 1399
  scn.regions.push({ flags: { dnd5e: { item: spikes.uuid } }, tokens: new Set(), contains: spot => spot.x >= 1000 && spot.x < 1400 && spot.y === 0 });
  const wolf = makeActor("s136-wf", "Wolf");
  const wolfOwner = { ...player, id: "p3", name: "Wolf Player" };
  wolf.testUserPermission = user => user.isGM || user.id === "p3";
  const usersBefore = game.users.filter;
  game.users.filter = fn => [gm, player, wolfOwner].filter(fn);
  const wTok = place("wolf", wolf, 800, 0, -1);
  const wc = join("s136w", wTok);
  fight.combatant = wc;
  fight.round = 2;
  move(wTok, [[900, 0], [1000, 0], [1100, 0]]);
  await settle();
  const spikeNote = notesOf("spikeGrowth")[0];
  const spikeData = spikeNote?.flags[MODULE_ID].turnPrompt;
  check("walking into Spike Growth whispers one prompt to the GM, the caster's player and the mover's player",
    notesOf("spikeGrowth").length === 1 && spikeData.steps === 2 && spikeData.timing === "move"
    && ["gm", "p1", "p3"].every(id => spikeNote.whisper.includes(id)) && spikeNote.content.includes("10 ft") && spikeNote.content.includes("4d4"), spikeNote?.content);
  move(wTok, [[1200, 0], [1300, 0]]);
  await settle();
  check("moving on inside adds to the same prompt", notesOf("spikeGrowth").length === 1 && spikeNote.flags[MODULE_ID].turnPrompt.steps === 4 && spikeNote.content.includes("8d4"), spikeNote.content);
  undo(wTok, 4);
  await settle();
  check("an undo takes the undone spaces off the count", spikeNote.flags[MODULE_ID].turnPrompt.steps === 2 && !spikeNote.flags[MODULE_ID].moved.takenBack, JSON.stringify(spikeNote.flags[MODULE_ID].turnPrompt.steps));
  move(wTok, [[1200, 0], [1300, 0]], { action: "fall" });
  await settle();
  check("a push through the thorns counts too", spikeNote.flags[MODULE_ID].turnPrompt.steps === 4);
  check("a player who owns neither creature can't roll it", (await ask("turnPrompt", { messageId: spikeNote.id }, stranger)) === false && rolled.length === 0);
  check("the mover's player rolls it once, with the dice times the spaces",
    (await ask("turnPrompt", { messageId: spikeNote.id }, wolfOwner)) === true && rolled.length === 1 && rolled[0].parts[0] === 8
    && rolled[0].message.data.system.targets[0]?.token === wTok.uuid, JSON.stringify(rolled[0]?.parts));
  move(wTok, [[1200, 0]]);
  await settle();
  const second = notesOf("spikeGrowth").find(m => m !== spikeNote);
  check("moving again after the roll starts a new prompt for the new spaces only", !!second && second.flags[MODULE_ID].turnPrompt.steps === 1, JSON.stringify(second?.flags[MODULE_ID].turnPrompt));
  const forgedSpike = makeMessage({ id: "s136-fsg", author: player, whisper: ["gm", "p3"], flags: { [MODULE_ID]: { turnPrompt: { ...spikeData, done: false } } } });
  check("a move prompt a player wrote is refused", (await ask("turnPrompt", { messageId: forgedSpike.id }, wolfOwner)) === false && rolled.length === 1);
  const unsent = makeMessage({ id: "s136-usg", author: gm, whisper: ["gm"], flags: { [MODULE_ID]: { turnPrompt: { ...spikeData, done: false } } } });
  check("the mover's player can't roll a prompt not whispered to them", (await ask("turnPrompt", { messageId: unsent.id }, wolfOwner)) === false && rolled.length === 1);
  const enterSpike = makeMessage({ id: "s136-esg", author: gm, whisper: ["gm", "p3"], flags: { [MODULE_ID]: { turnPrompt: { ...spikeData, timing: "enter", done: false } } } });
  check("only a move prompt lets the mover's player press", (await ask("turnPrompt", { messageId: enterSpike.id }, wolfOwner)) === false);

  /* Booming Blade */
  const blade = makeActor("s136-bb", "Bladesinger");
  blade.testUserPermission = user => user.isGM || user.id === "p1";
  place("blade", blade, 3000, 0, 1);
  const boomRolls = [];
  const boomHit = { id: "s136bh", type: "damage", effects: [], damage: { parts: [] } };
  const boomMove = { id: "s136bm", type: "damage", effects: [{ _id: "e1" }], damage: { parts: [] }, async rollDamage() { boomRolls.push(true); return [{}]; } };
  const boom = spell(blade, "booming-blade", [boomHit, boomMove], 0);
  boom.name = "Booming Blade";
  const orc = makeActor("s136-orc", "Orc");
  const orcTok = place("orc", orc, 2000, 0, -1);
  const oc = join("s136orc", orcTok);
  const energy = flagged({ id: "be1", uuid: `${orc.uuid}.ActiveEffect.be1`, parent: orc, disabled: false, statuses: new Set(), flags: {}, origin: boom.uuid, system: { origin: { item: boom.uuid } }, _stats: { modifiedTime: 0 } });
  orc.effects.push(energy);
  docs.set(energy.uuid, energy);
  orc.deleteEmbeddedDocuments = async (type, ids) => { for (const id of ids) orc.effects.splice(orc.effects.findIndex(e => e.id === id), 1); };
  fight.combatant = oc;
  move(orcTok, [[2100, 0]], { action: "fall" });
  await settle();
  check("Booming Blade: a push isn't a willing move", notesOf("boomingBlade").length === 0);
  move(orcTok, [[2200, 0]]);
  await settle();
  const boomNote = notesOf("boomingBlade")[0];
  check("Booming Blade: moving 5 ft prompts the move damage", notesOf("boomingBlade").length === 1 && boomNote.flags[MODULE_ID].turnPrompt.activity === boomMove.uuid
    && boomNote.content.includes("Orc moved while sheathed in Bladesinger's Booming Blade."), boomNote?.content);
  move(orcTok, [[2300, 0]]);
  await settle();
  check("Booming Blade: one prompt, however far it goes", notesOf("boomingBlade").length === 1);
  check("Booming Blade: the press rolls the damage and ends the spell on it", (await ask("turnPrompt", { messageId: boomNote.id })) === true && boomRolls.length === 1 && orc.effects.length === 0);
  // The effect ran out on the caster's turn before anyone pressed
  const lateEnergy = flagged({ id: "be2", uuid: `${orc.uuid}.ActiveEffect.be2`, parent: orc, disabled: false, statuses: new Set(), flags: {}, origin: boom.uuid, system: { origin: { item: boom.uuid } } });
  orc.effects.push(lateEnergy);
  docs.set(lateEnergy.uuid, lateEnergy);
  fight.round = 5;
  move(orcTok, [[2400, 0]]);
  await settle();
  const lateNote = notesOf("boomingBlade").find(m => m !== boomNote);
  docs.delete(lateEnergy.uuid);
  orc.effects.length = 0;
  check("Booming Blade: a note whose effect ended is closed, not rolled", !!lateNote && (await ask("turnPrompt", { messageId: lateNote.id })) === false
    && boomRolls.length === 1 && lateNote.flags[MODULE_ID].turnPrompt.done === true);

  // N2: casting posts the move damage activity, which mustn't roll until the creature moves
  const { quietBoom } = await load("scripts/roll-mods/move-damage.js");
  const boomUse = () => ({ usage: { subsequentActions: true }, message: { data: { flags: { rsreforged: { quickRoll: true } } } } });
  for (const activity of [boomHit, boomMove]) activity.item = boom;
  const quietCast = boomUse();
  quietBoom(boomMove, quietCast.usage, {}, quietCast.message);
  check("N2: Booming Blade's cast doesn't roll its move damage", quietCast.usage.subsequentActions === false && quietCast.message.data.flags.rsreforged.quickRoll === false);
  const hitCast = boomUse();
  quietBoom(boomHit, hitCast.usage, {}, hitCast.message);
  check("N2: its other damage activity still rolls", hitCast.usage.subsequentActions === true && hitCast.message.data.flags.rsreforged.quickRoll === true);
  const ticks = game.settings.get(MODULE_ID, "turnPrompts");
  await game.settings.set(MODULE_ID, "turnPrompts", ticks.filter(k => k !== "boomingBlade"));
  const offCast = boomUse();
  quietBoom(boomMove, offCast.usage, {}, offCast.message);
  check("N2: with its turn prompt off the cast rolls as before", offCast.usage.subsequentActions === true);
  await game.settings.set(MODULE_ID, "turnPrompts", ticks);

  /* Guardian of Faith */
  const cleric = makeActor("s136-cl", "Cleric");
  cleric.testUserPermission = user => user.isGM || user.id === "p1";
  place("cleric", cleric, 5000, 5000, 1);
  const gSave = { id: "s136gs", type: "save", save: { ability: new Set(["dex"]), dc: { value: 15 } } };
  const gof = spell(cleric, "guardian-of-faith", [{ id: "s136gsum", type: "summon" }, gSave], 4);
  gof.name = "Guardian of Faith";
  const guardian = makeActor("s136-gd", "Guardian");
  guardian.flags.dnd5e = { summon: { origin: gof.uuid } };
  const pool = { system: { uses: { max: "60", spent: 0 } }, async update(data) { this.system.uses.spent = data["system.uses.spent"]; } };
  guardian.items = [pool];
  const gTok = place("guard", guardian, 4000, 0, 1);
  gTok.delete = async () => { gTok.deleted = true; };
  const bandit = makeActor("s136-bd", "Bandit");
  const bTok = place("bandit", bandit, 4100, 0, -1);
  const friend = place("friend", makeActor("s136-fr", "Friend"), 4100, 100, 1);
  const gRow = { key: "guardianOfFaith", identifier: "guardian-of-faith", find: "guardian", feet: 10 };
  check("Guardian of Faith reaches an enemy within 10 ft at its turn start", findSources(gRow, bTok, bandit).some(f => f.caster === cleric && f.item === gof));
  check("not the cleric's side", findSources(gRow, friend, friend.actor).length === 0);
  const far = place("far", makeActor("s136-far", "Far"), 4500, 0, -1);
  check("not an enemy 25 ft away", findSources(gRow, far, far.actor).length === 0);
  const fc = join("s136far", far);
  fight.combatant = fc;
  fight.round = 3;
  move(far, [[4300, 0], [4200, 0]]);
  await settle();
  const gNotes = notesOf("guardianOfFaith").filter(m => m.flags[MODULE_ID].turnPrompt.timing === "enter");
  check("walking within 10 ft of the guardian prompts its save", gNotes.length === 1 && gNotes[0].flags[MODULE_ID].turnPrompt.activity === gSave.uuid, gNotes[0]?.content);
  // Its damage: counted from dnd5e's tray, then from a plain hit point drop
  const gDamage = makeMessage({ id: "s136gdm", type: "damage", system: { targets: [{ token: bTok.uuid, actor: bandit.uuid }] } });
  gDamage.getAssociatedItem = () => gof;
  Hooks.callAll("dnd5e.preApplyDamage", bandit, 20, {}, { originatingMessage: gDamage });
  Hooks.callAll("dnd5e.applyDamage", bandit, 20, { originatingMessage: gDamage });
  await tick();
  check("the tray's 20 damage is counted on the guardian's own use tracker", pool.system.uses.spent === 20);
  Hooks.callAll("dnd5e.applyDamage", bandit, 20, { originatingMessage: gDamage });
  await tick();
  check("the same hit isn't counted twice", pool.system.uses.spent === 20);
  // A second GM's tray: the active GM counts the drop instead, so the hit isn't counted on both (Foundry run F3)
  const gDamageX = makeMessage({ id: "s136gdmx", type: "damage", system: { targets: [{ token: bTok.uuid, actor: bandit.uuid }] } });
  gDamageX.getAssociatedItem = () => gof;
  game.users.activeGM = { isSelf: false };
  Hooks.callAll("dnd5e.applyDamage", bandit, 20, { originatingMessage: gDamageX });
  await tick();
  game.users.activeGM = gm;
  check("a GM browser that isn't the active GM counts no tray damage itself", pool.system.uses.spent === 20 && !gDamageX.flags?.[MODULE_ID]?.guardianCounted);
  messages.delete?.(gDamageX.id);
  const gDamage2 = makeMessage({ id: "s136gdm2", type: "damage", system: { targets: [{ token: far.uuid, actor: far.actor.uuid }] } });
  gDamage2.getAssociatedItem = () => gof;
  messages.contents = [...messages.values()];
  far.actor.system.attributes.hp = { value: 10, temp: 0 };
  Hooks.callAll("updateActor", far.actor, { system: { attributes: { hp: { value: 10 } } } }, { dnd5e: { hp: { value: 30, temp: 0 } } });
  await tick();
  check("an apply button with no message (RSR) counts the hit point drop", pool.system.uses.spent === 40);
  const guarded = { name: "Guarded Area", actor: guardian, system: { identifier: "guarded-area" } };
  const gDamageOwn = makeMessage({ id: "s136gdo", type: "damage", system: { targets: [{ token: bTok.uuid, actor: bandit.uuid }] } });
  gDamageOwn.getAssociatedItem = () => guarded;
  Hooks.callAll("dnd5e.applyDamage", bandit, 5, { originatingMessage: gDamageOwn });
  await tick();
  check("damage from the guardian's own Guarded Area save counts too", pool.system.uses.spent === 45);
  const gDamage3 = makeMessage({ id: "s136gdm3", type: "damage", system: { targets: [{ token: bTok.uuid, actor: bandit.uuid }] } });
  gDamage3.getAssociatedItem = () => gof;
  const beforeNotes = created.length;
  Hooks.callAll("dnd5e.applyDamage", bandit, 20, { originatingMessage: gDamage3 });
  await tick();
  const vanish = created.slice(beforeNotes).find(d => d.flags?.[MODULE_ID]?.guardianVanish);
  check("at 60 the GM gets a note with a Dismiss button, the token stays", pool.system.uses.spent === 60 && !!vanish && vanish.whisper.join() === "gm" && !gTok.deleted, JSON.stringify(vanish?.content));
  const vanishNote = [...messages.values()].find(m => m.flags?.[MODULE_ID]?.guardianVanish && m.author === gm);
  const li = document.createElement("li");
  li.dataset.messageId = vanishNote?.id ?? "";
  li.innerHTML = `<button class="crowleys-qol-guardian-dismiss"></button>`;
  document.body.append(li);
  game.user = player;
  click(li.querySelector("button"));
  await tick();
  check("a player's click dismisses nothing", !gTok.deleted);
  game.user = gm;
  click(li.querySelector("button"));
  await tick();
  check("the GM's click dismisses the guardian", gTok.deleted === true && vanishNote?.flags[MODULE_ID].guardianVanish.done === true);
  li.remove();

  /* Trampling Charge */
  const centaur = makeActor("s136-ce", "Centaur");
  const trample = makeItem(centaur, "trampling-charge", { activities: [{ id: "s136ts", type: "save", target: { affects: { special: "Medium or smaller creatures" } } }] });
  Object.assign(trample, { name: "Trampling Charge", type: "feat" });
  for (const a of trample.system.activities) Object.assign(a, { uuid: `${trample.uuid}.Activity.${a.id}`, actor: centaur });
  docs.set(trample.uuid, trample);
  CONFIG.DND5E ??= {};
  CONFIG.DND5E.actorSizes ??= { tiny: {}, sm: {}, med: {}, lg: {}, huge: {}, grg: {} };
  const cTok = place("centaur", centaur, 0, 2000, -1);
  const cc = join("s136ce", cTok);
  const elf = makeActor("s136-elf", "Elf");
  elf.system.traits.size = "med";
  const elfTok = place("elf", elf, 200, 2000, 1);
  const troll = makeActor("s136-tr", "Troll");
  troll.system.traits.size = "lg";
  place("troll", troll, 300, 2000, 1);
  fight.combatant = cc;
  fight.round = 4;
  move(cTok, [[100, 2000], [200, 2000], [300, 2000], [400, 2000]]);
  await settle();
  check("Trampling Charge prompts nothing until it was used this turn", notesOf("tramplingCharge").length === 0);
  const config = { data: {} };
  Hooks.callAll("dnd5e.preCreateUsageMessage", { item: trample, actor: centaur }, config);
  check("the use card is stamped with its turn as it is made", config.data.flags?.[MODULE_ID]?.trampleTurn === currentTurnKey(centaur));
  const tCard = makeMessage({ id: "s136tc", type: "usage", flags: config.data.flags });
  tCard.getAssociatedItem = () => trample;
  messages.contents = [...messages.values()];
  cTok._source.x = 0;
  move(cTok, [[100, 2000], [200, 2000], [300, 2000], [400, 2000]]);
  await settle();
  const tNotes = notesOf("tramplingCharge");
  check("moving through a Medium creature's space after the use prompts its save, not the Large one's",
    tNotes.length === 1 && tNotes[0].flags[MODULE_ID].turnPrompt.targets.join() === elfTok.uuid && tNotes[0].content.includes("Centaur moved through Elf's space"), tNotes.map(m => m.content).join(" | "));
  cTok._source.x = 0;
  move(cTok, [[100, 2000], [200, 2000], [300, 2000]]);
  await settle();
  check("each creature is targeted once", notesOf("tramplingCharge").length === 1);

  // A square grid: Foundry records every square, and a shared square is a gap of 0
  scn.grid = { isGridless: false, size: 100, distance: 5, units: "ft", getCenterPoint: o => ({ x: o.j * 100 + 50, y: o.i * 100 + 50 }),
    measurePath: ([p, q]) => ({ distance: (Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) / 100) * 5 }) };
  for (const t of scn.tokens) t.getOccupiedGridSpaceOffsets = data => [{ i: Math.round((data.y ?? t._source.y) / 100), j: Math.round((data.x ?? t._source.x) / 100) }];
  fight.round = 6;
  fight.combatant = cc;
  cTok._source = { x: 0, y: 3000, width: 1, height: 1, _movementHistory: [] };
  elfTok._source = { ...elfTok._source, x: 200, y: 3100 };
  const goblinSq = makeActor("s136-gsq", "Grid Goblin");
  goblinSq.system.traits.size = "sm";
  const gSq = place("gsq", goblinSq, 200, 3000, 1);
  gSq.getOccupiedGridSpaceOffsets = data => [{ i: Math.round((data.y ?? gSq._source.y) / 100), j: Math.round((data.x ?? gSq._source.x) / 100) }];
  const stamp = { data: {} };
  Hooks.callAll("dnd5e.preCreateUsageMessage", { item: trample, actor: centaur }, stamp);
  const sqCard = makeMessage({ id: "s136tc2", type: "usage", flags: stamp.data.flags });
  sqCard.getAssociatedItem = () => trample;
  messages.contents = [...messages.values()];
  move(cTok, [[100, 3000], [200, 3000], [300, 3000]]);
  await settle();
  const sqNote = notesOf("tramplingCharge").find(m => m.flags[MODULE_ID].turnPrompt.round === 6);
  check("square grid: Trampling Charge names the creature whose square it crossed, not the one beside the path",
    sqNote?.flags[MODULE_ID].turnPrompt.targets.join() === gSq.uuid, JSON.stringify(sqNote?.flags[MODULE_ID].turnPrompt.targets));
  const sqWolf = place("sqwolf", makeActor("s136-sqw", "Grid Wolf"), 800, 0, -1);
  sqWolf.getOccupiedGridSpaceOffsets = data => [{ i: Math.round((data.y ?? sqWolf._source.y) / 100), j: Math.round((data.x ?? sqWolf._source.x) / 100) }];
  const sqc = join("s136sqw", sqWolf);
  fight.combatant = sqc;
  move(sqWolf, [[900, 0], [1000, 0], [1100, 0], [1200, 0]]);
  await settle();
  const sqSpike = notesOf("spikeGrowth").find(m => m.flags[MODULE_ID].turnPrompt.targets[0] === sqWolf.uuid);
  check("square grid: Spike Growth counts each square reached inside", sqSpike?.flags[MODULE_ID].turnPrompt.steps === 3, JSON.stringify(sqSpike?.flags[MODULE_ID].turnPrompt.steps));

  game.users.filter = usersBefore;
  game.combats.splice(game.combats.indexOf(fight), 1);
  game.scenes.get = realScenes;
  game.scenes.splice(game.scenes.indexOf(scn), 1);
  delete CONFIG.Canvas;
}

/* ---------- 1.4.0: Wild Magic Surge, Arcane Ward, Projected Ward, Initiative Swap ---------- */
{
  const { GROUPS } = await load("scripts/settings.js");
  const { getReaction } = await load("scripts/roll-mods/reactions.js");
  const { wildMagicSurge, slotSpent, surgeOnRage, drawTable } = await load("scripts/roll-mods/modifiers/wild-magic.js");
  const { projectedWard, wardCreated, rewriteUpdates, quietDdbWard } = await load("scripts/roll-mods/modifiers/arcane-ward.js");
  const { canSwapNow, swapPartners, early } = await load("scripts/roll-mods/initiative-swap.js");
  const tab = key => GROUPS.filter(group => group.keys.includes(key)).map(group => group.id).join();
  const ask = (action, data, user = player) => CONFIG.queries[`${MODULE_ID}.${action}`](data, { user });

  check("the six 1.4.0 settings sit in their tabs, the automatic surge off",
    tab("wildMagicSurgeEnabled") === "sorcerer" && tab("wildMagicSurgeAutomatic") === "sorcerer" && tab("wildSurgeEnabled") === "barbarian"
    && tab("arcaneWardEnabled") === "wizard" && tab("projectedWardEnabled") === "wizard" && tab("initiativeSwapEnabled") === "feats"
    && registry.get(`${MODULE_ID}.wildMagicSurgeAutomatic`)?.default === false && registry.get(`${MODULE_ID}.arcaneWardEnabled`)?.default === true);
  check("projectedWardSpend and initiativeSwap GM queries and the Projected Ward reaction are registered",
    !!CONFIG.queries[`${MODULE_ID}.projectedWardSpend`] && !!CONFIG.queries[`${MODULE_ID}.initiativeSwap`] && !!getReaction("projectedWard"));
  const missing = [
    ...["Use", "ThisTurn", "Flavor", "Surged", "Calm", "TidesFlavor", "TidesUsed", "RageFlavor", "NoTable"].map(k => `WildMagic.${k}`),
    ...["Absorbed", "ProjectedAbsorbed", "Created", "Restored", "Marker", "MarkerText", "ProjectUse", "NoneInRange", "ProjectPick", "ProjectConfirm",
      "ProjectWaiting", "ProjectTook", "ProjectUndo", "ProjectUndone"].map(k => `ArcaneWard.${k}`),
    ...["Button", "Title", "Pick", "Confirm", "NoAllies", "Refused", "Done"].map(k => `InitiativeSwap.${k}`)
  ].filter(key => getProperty(lang, `CROWLEYS_QOL.${key}`) === undefined);
  check("every 1.4.0 text exists", !missing.length, missing.join());

  const feature = (actor, identifier, extra = {}) => {
    const item = makeItem(actor, identifier, extra);
    Object.assign(item, { documentName: "Item", type: "feat", isOwner: true });
    item.update = async data => {
      if ("system.uses.spent" in data) { item.system.uses.spent = data["system.uses.spent"]; item.system.uses.value = item.system.uses.max - item.system.uses.spent; }
    };
    item.unsetFlag = async (scope, key) => { delete item.flags[scope]?.[key]; };
    docs.set(item.uuid, item);
    return item;
  };
  const uses = (value, max = value) => ({ value, max, spent: max - value });
  const sent = () => created.length;

  /* Wild Magic Surge */
  const realToMessage = Roll.prototype.toMessage;
  const realEvaluate = Roll.prototype.evaluate;
  const d20s = [];
  Roll.prototype.toMessage = async function(data) { d20s.push({ total: this.total, ...data }); };
  const drawn = [];
  const surgeTable = { name: "Wild Magic Surge", roll: async () => ({ roll: { total: 50 }, results: [{ id: "r1" }] }), toMessage: async (results, options) => { drawn.push(options); } };
  game.tables = { getName: name => (name === surgeTable.name ? surgeTable : null) };

  const sorcerer = makeActor("w140-sorc", "Sorcerer");
  sorcerer.system.spells = { spell1: { level: 1, value: 2 }, spell2: { level: 2, value: 1 }, pact: { level: 3, value: 1 } };
  const surge = feature(sorcerer, "wild-magic-surge");
  const castOf = (actor, { level = 1, cls = "sorcerer", school = "evo", requires = true } = {}) => {
    const item = makeItem(actor, `spell-${++itemCount}`);
    Object.assign(item, { type: "spell", documentName: "Item" });
    Object.assign(item.system, { level, classIdentifier: cls, school });
    actor.identifiedItems.delete(item.system.identifier);
    return { item, requiresSpellSlot: requires, consumption: { spellSlot: true } };
  };
  const usage = id => makeMessage({ id, type: "usage", speaker: { actor: sorcerer.id } });
  const cast = async (activity, config, card) => { Hooks.callAll("dnd5e.postUseActivity", activity, config, { message: card }); await tick(); };

  const bolt = castOf(sorcerer);
  check("slotSpent reads the slot dnd5e spent", slotSpent(bolt, { consume: { spellSlot: true }, spell: { slot: "spell2" } }) === 2
    && slotSpent(bolt, { consume: { spellSlot: true }, spell: { slot: "pact" } }) === 3 && slotSpent(bolt, { consume: true }) === 1);
  check("a cast that spends no slot doesn't count (freeUse(), a cantrip, a linked cast)",
    slotSpent(bolt, { consume: false }) === 0 && slotSpent(castOf(sorcerer, { level: 0 }), { consume: true }) === 0
    && slotSpent(castOf(sorcerer, { requires: false }), { consume: true }) === 0);

  const c1 = usage("w140-c1");
  await cast(bolt, { consume: { spellSlot: true }, spell: { slot: "spell1" } }, c1);
  check("a Sorcerer slot spell marks its card and offers the d20", c1.flags[MODULE_ID]?.surge?.level === 1 && !!wildMagicSurge.findSource(sorcerer, { message: c1 }));
  const c2 = usage("w140-c2");
  await cast(castOf(sorcerer, { cls: "wizard" }), { consume: { spellSlot: true }, spell: { slot: "spell1" } }, c2);
  check("a Wizard spell offers nothing", !c2.flags[MODULE_ID]?.surge && !wildMagicSurge.findSource(sorcerer, { message: c2 }));
  await wildMagicSurge.use({ message: c1, actor: sorcerer });
  const calm = c1.flags[MODULE_ID]?.used?.at(-1);
  check("the button rolls the d20 in chat, and a 4 is no surge", d20s.length === 1 && calm?.result === 4 && calm.surged === false && !drawn.length,
    JSON.stringify(calm));
  check("once rolled, the card offers no second d20", !wildMagicSurge.findSource(sorcerer, { message: c1 }));
  const stale = usage("w140-stale");
  await cast(bolt, { consume: { spellSlot: true }, spell: { slot: "spell1" } }, stale);
  stale.flags[MODULE_ID].surge.at -= 2 * 60 * 1000;
  check("outside combat an old card's chance has passed", !wildMagicSurge.findSource(sorcerer, { message: stale }));
  stale.flags[MODULE_ID].surge = { level: 1, turn: "an-old-turn", at: Date.now() };
  check("in combat a card from another turn offers nothing", !wildMagicSurge.findSource(sorcerer, { message: stale }));

  Roll.prototype.evaluate = async function() { this._total = 20; this._evaluated = true; return this; };
  const c3 = usage("w140-c3");
  await cast(bolt, { consume: { spellSlot: true }, spell: { slot: "spell1" } }, c3);
  await wildMagicSurge.use({ message: c3, actor: sorcerer });
  check("a 20 rolls the Wild Magic Surge table as the sorcerer", c3.flags[MODULE_ID].used.at(-1)?.surged === true && drawn.length === 1);
  Roll.prototype.evaluate = realEvaluate;

  // A GM's own table, named in the setting
  const chaosTable = { name: "Chaos Table", roll: surgeTable.roll, toMessage: async (results, options) => { drawn.push({ ...options, chaos: true }); } };
  game.tables = { getName: name => ({ [surgeTable.name]: surgeTable, [chaosTable.name]: chaosTable })[name] ?? null };
  await game.settings.set(MODULE_ID, "wildMagicSurgeTable", "Chaos Table");
  await drawTable(sorcerer);
  check("the table named in the setting is the one drawn", drawn.at(-1)?.chaos === true);
  await game.settings.set(MODULE_ID, "wildMagicSurgeTable", "No Such Table");
  await drawTable(sorcerer);
  check("a setting that names no table falls back to the Wild Magic Surge table", drawn.at(-1)?.chaos !== true);
  await game.settings.set(MODULE_ID, "wildMagicSurgeTable", "");
  game.tables = { getName: name => (name === surgeTable.name ? surgeTable : null) };

  await game.settings.set(MODULE_ID, "wildMagicSurgeAutomatic", true);
  const c4 = usage("w140-c4");
  await cast(bolt, { consume: { spellSlot: true }, spell: { slot: "spell1" } }, c4);
  check("with the setting on, the d20 rolls on the cast and the card needs no button",
    c4.flags[MODULE_ID]?.used?.[0]?.id === "wildMagicSurge" && !c4.flags[MODULE_ID]?.surge && d20s.length === 3);
  await game.settings.set(MODULE_ID, "wildMagicSurgeAutomatic", false);

  const tides = feature(sorcerer, "tides-of-chaos", { uses: uses(0, 1) });
  const c5 = usage("w140-c5");
  const drawnBefore = drawn.length;
  await cast(bolt, { consume: { spellSlot: true }, spell: { slot: "spell1" } }, c5);
  check("a spent Tides of Chaos rolls the table and comes back, with no d20",
    drawn.length === drawnBefore + 1 && tides.system.uses.spent === 0 && c5.flags[MODULE_ID]?.used?.[0]?.tides === true && !c5.flags[MODULE_ID]?.surge && d20s.length === 3);

  game.tables = { getName: () => null };
  tides.system.uses = uses(0, 1);
  await cast(bolt, { consume: { spellSlot: true }, spell: { slot: "spell1" } }, usage("w140-c6"));
  check("Tides of Chaos comes back on the cast even when no table is found", tides.system.uses.spent === 0 && notes.at(-1)?.[1]?.includes("Wild Magic Surge"));
  const notesBefore = notes.length;
  const barbarian = makeActor("w140-barb", "Wild Barbarian");
  feature(barbarian, "wild-surge");
  await surgeOnRage(barbarian);
  check("Wild Surge with no table found warns once and posts nothing", notes.length === notesBefore + 1 && notes.at(-1)[1].includes("Wild Magic Eruption"));
  const eruption = { name: "Wild Magic Eruption", roll: async () => ({ roll: { total: 3 }, results: [{ id: "e3" }] }), toMessage: async (r, o) => { drawn.push(o); } };
  game.tables = { getName: name => (name === eruption.name ? eruption : null) };
  const barbarian2 = makeActor("w140-barb2", "Second Barbarian");
  feature(barbarian2, "wild-surge");
  const before = drawn.length;
  await surgeOnRage(barbarian2);
  await surgeOnRage(barbarian2);
  check("Wild Surge rolls the Eruption table once when Rage starts, in public", drawn.length === before + 1 && drawn.at(-1).messageOptions?.messageMode === "public");
  Roll.prototype.toMessage = realToMessage;
  delete game.tables;

  /* Arcane Ward */
  const wizard = makeActor("w140-wiz", "Abjurer");
  wizard.system.attributes.hp = { value: 20, max: 20, temp: 0, damage: 0 };
  wizard.system._source = { attributes: { hp: { tempmax: 0 } } };
  wizard.system.spells = { spell1: { level: 1, value: 2 }, spell2: { level: 2, value: 2 } };
  const markerEffects = [];
  wizard.effects = markerEffects;
  wizard.createEmbeddedDocuments = async (type, list) => { for (const data of list) markerEffects.push(flagged({ ...data, id: `m${markerEffects.length}`, async update(d) { Object.assign(this, d); } })); };
  wizard.deleteEmbeddedDocuments = async (type, ids) => { for (const id of ids) markerEffects.splice(markerEffects.findIndex(e => e.id === id), 1); };
  const createWard = { id: "Hha69hPMTYWhDE4A", name: "Create Ward", uses: { max: 1, spent: 0 }, async update(data) { this.uses.spent = data["uses.spent"]; } };
  const ward = feature(wizard, "arcane-ward", { activities: [createWard], uses: { max: 14, spent: 0, value: 14 } });
  const hpUpdates = (actor, amount) => {
    const hp = actor.system.attributes.hp;
    const deltaTemp = Math.min(hp.temp, amount);
    return { "system.attributes.hp.temp": hp.temp - deltaTemp, "system.attributes.hp.tempmax": 0, "system.attributes.hp.value": hp.value - (amount - deltaTemp) };
  };
  const hurt = async (actor, amount, options = {}) => {
    const updates = hpUpdates(actor, amount);
    Hooks.call("dnd5e.preApplyDamage", actor, amount, updates, options);
    actor.system.attributes.hp.value = updates["system.attributes.hp.value"];
    actor.system.attributes.hp.temp = updates["system.attributes.hp.temp"];
    Hooks.callAll("dnd5e.applyDamage", actor, amount, options);
    await tick();
    return updates;
  };
  check("a fresh PHB item with full uses is no ward until it is made", !wardCreated(ward));
  await hurt(wizard, 5);
  check("before the ward is made, the wizard takes the damage", wizard.system.attributes.hp.value === 15 && ward.system.uses.spent === 0);
  wizard.system.attributes.hp.value = 20;

  const shieldSpell = castOf(wizard, { cls: "wizard", school: "abj" });
  ward.system.uses = uses(0, 14);
  await cast(shieldSpell, { consume: { spellSlot: true }, spell: { slot: "spell1" } }, null);
  check("the first Abjuration slot spell makes the ward at full and spends Create Ward", ward.system.uses.value === 14 && createWard.uses.spent === 1 && wardCreated(ward));
  const options = {};
  const first = await hurt(wizard, 10, options);
  check("the ward takes 10 damage first", first["system.attributes.hp.value"] === 20 && ward.system.uses.value === 4 && options[MODULE_ID]?.wards?.[wizard.uuid]?.absorbed === 10,
    JSON.stringify({ first, uses: ward.system.uses }));
  check("the wizard and the GM are told how much the ward has left", created.at(-1)?.content?.includes("4 of 14"), created.at(-1)?.content);
  wizard.system.attributes.hp.temp = 3;
  await hurt(wizard, 10);
  check("past the ward, temporary hit points go before hit points", ward.system.uses.value === 0 && wizard.system.attributes.hp.temp === 0 && wizard.system.attributes.hp.value === 17);
  await hurt(wizard, 2);
  check("a ward at 0 takes nothing", wizard.system.attributes.hp.value === 15);
  // RSR applies to every target with one options object, each preApplyDamage before any applyDamage
  const twin = makeActor("w140-twin", "Second Abjurer");
  twin.system.attributes.hp = { value: 20, max: 20, temp: 0, damage: 0 };
  twin.system._source = { attributes: { hp: { tempmax: 0 } } };
  const twinWard = feature(twin, "arcane-ward", { activities: [{ id: "Hha69hPMTYWhDE4A", name: "Create Ward", uses: { max: 1, spent: 1 } }], uses: uses(6, 10) });
  const bystander = makeActor("w140-by", "Bystander");
  bystander.system.attributes.hp = { value: 20, max: 20, temp: 0, damage: 0 };
  bystander.system._source = { attributes: { hp: { tempmax: 0 } } };
  ward.system.uses = uses(5, 14);
  wizard.system.attributes.hp.value = 20;
  const shared = {};
  const sets = [wizard, twin, bystander].map(actor => { const u = hpUpdates(actor, 8); Hooks.call("dnd5e.preApplyDamage", actor, 8, u, shared); return u; });
  for (const [n, actor] of [wizard, twin, bystander].entries()) actor.system.attributes.hp.value = sets[n]["system.attributes.hp.value"];
  for (const actor of [wizard, twin, bystander]) Hooks.callAll("dnd5e.applyDamage", actor, 8, shared);
  await tick();
  check("one shared options object: each ward pays its own share and the bystander's damage is untouched",
    ward.system.uses.value === 0 && twinWard.system.uses.value === 0 && wizard.system.attributes.hp.value === 17 && twin.system.attributes.hp.value === 18
    && bystander.system.attributes.hp.value === 12 && !shared[MODULE_ID]?.wards?.[bystander.uuid],
    JSON.stringify({ w: ward.system.uses, t: twinWard.system.uses, hp: [wizard, twin, bystander].map(a => a.system.attributes.hp.value) }));
  wizard.system.attributes.hp.value = 15;
  const twice = { "system.attributes.hp.temp": 0, "system.attributes.hp.tempmax": 0, "system.attributes.hp.value": 5 };
  rewriteUpdates({ system: { attributes: { hp: { value: 10, temp: 0, damage: 0 } }, _source: { attributes: { hp: { tempmax: 0 } } } } }, 5, 3, twice);
  check("rewriteUpdates leaves what the ward didn't take", twice["system.attributes.hp.value"] === 8);

  await cast(castOf(wizard, { cls: "wizard", school: "abj" }), { consume: { spellSlot: true }, spell: { slot: "spell2" } }, null);
  check("a later Abjuration slot spell restores twice the slot level", ward.system.uses.value === 4 && created.at(-1)?.content?.includes("regains 4"));
  await cast(castOf(wizard, { cls: "wizard", school: "evo" }), { consume: { spellSlot: true }, spell: { slot: "spell2" } }, null);
  await cast(castOf(wizard, { cls: "wizard", school: "abj" }), { consume: false }, null);
  check("an Evocation spell or a cast with no slot restores nothing", ward.system.uses.value === 4);

  Hooks.callAll("updateItem", ward, { system: { uses: { spent: 10 } } }, {}, game.userId);
  await tick();
  check("the wizard's token shows the ward's hit points", markerEffects.length === 1 && markerEffects[0].name.endsWith("(4/14)") && markerEffects[0].showIcon === 2,
    JSON.stringify(markerEffects.map(e => e.name)));
  Hooks.callAll("updateItem", ward, { system: { uses: { spent: 10 } } }, {}, "someone-else");
  await tick();
  check("another browser's update draws no second icon", markerEffects.length === 1);
  ward.system.uses = uses(0, 14);
  Hooks.callAll("updateItem", ward, { system: { uses: { spent: 14 } } }, {}, game.userId);
  await tick();
  check("at 0 the icon goes", markerEffects.length === 0);

  const flagWizard = makeActor("w140-wiz2", "Old Abjurer");
  const flagWard = feature(flagWizard, "arcane-ward", { uses: uses(0, 10) });
  await cast(castOf(flagWizard, { cls: "wizard", school: "abj" }), { consume: { spellSlot: true }, spell: { slot: "spell1" } }, null);
  check("an item with no Create Ward activity is made through our flag", wardCreated(flagWard) && flagWard.system.uses.value === 10);
  Hooks.callAll("dnd5e.restCompleted", flagWizard, { longRest: true }, {});
  await tick();
  check("a Long Rest clears the flag", !wardCreated(flagWard));

  // DDB Importer's own Arcane Ward would take the damage again, so ours turns it off (Foundry run F4)
  registry.set("ddb-importer.allow-arcane-ward-enhancer", { default: true, namespace: "ddb-importer", key: "allow-arcane-ward-enhancer" });
  game.modules.set("ddb-importer", { active: true });
  check("with DDB Importer's enhancer on, the active GM turns it off", (await quietDdbWard()) === true && game.settings.get("ddb-importer", "allow-arcane-ward-enhancer") === false);
  await game.settings.set("ddb-importer", "allow-arcane-ward-enhancer", true);
  await tick();
  check("turned on again mid-session, it goes off again", game.settings.get("ddb-importer", "allow-arcane-ward-enhancer") === false);
  await game.settings.set(MODULE_ID, "arcaneWardEnabled", false);
  await game.settings.set("ddb-importer", "allow-arcane-ward-enhancer", true);
  await tick();
  check("with our Arcane Ward off, DDB Importer's stays on", game.settings.get("ddb-importer", "allow-arcane-ward-enhancer") === true);
  await game.settings.set(MODULE_ID, "arcaneWardEnabled", true);
  await tick();
  game.users.activeGM = { isSelf: false };
  await game.settings.set("ddb-importer", "allow-arcane-ward-enhancer", true);
  check("only the active GM changes it", (await quietDdbWard()) === false && game.settings.get("ddb-importer", "allow-arcane-ward-enhancer") === true);
  game.users.activeGM = gm;
  await quietDdbWard();
  game.modules.delete("ddb-importer");

  /* Projected Ward */
  const scn = { grid: { isGridless: true, size: 100, distance: 5, units: "ft" }, tokens: [] };
  scn.tokens = Object.assign([], { get: id => scn.tokens.find(t => t.id === id) });
  const place = (id, actor, x, disposition = 1) => {
    const t = flagged({ uuid: `Scene.w140.Token.${id}`, id, documentName: "Token", name: actor.name, actor, parent: scn, x, y: 0, width: 1, height: 1, disposition, hidden: false, flags: {} });
    t._source = { x, y: 0, width: 1, height: 1 };
    scn.tokens.push(t);
    docs.set(t.uuid, t);
    actor.getActiveTokens = () => [t];
    return t;
  };
  const realScenes = game.scenes.get;
  game.scenes.get = id => (id === "w140" ? scn : realScenes(id));
  const projector = feature(wizard, "projected-ward");
  const wizToken = place("wiz", wizard, 0);
  const fighter = makeActor("w140-ftr", "Fighter");
  fighter.system.attributes.hp = { value: 30, max: 30, temp: 0, damage: 0 };
  fighter.system._source = { attributes: { hp: { tempmax: 0 } } };
  const fighterToken = place("ftr", fighter, 400);
  const scout = makeActor("w140-sct", "Scout");
  const scoutToken = place("sct", scout, 1000);
  const orc = makeActor("w140-orc", "Orc");
  const orcToken = place("orc", orc, 600, -1);
  const hit = (victim, token) => {
    const r = new DamageRoll("1d12", {}, { type: "slashing" });
    r._total = 9;
    return makeMessage({ id: `w140d${++itemCount}`, type: "damage", rolls: [r], speaker: { actor: orc.id, scene: "w140", token: orcToken.id },
      system: { targets: [{ token: token.uuid, actor: victim.uuid, ac: 15 }] } });
  };
  const offers = message => projectedWard.findSources({ message, roll: message.rolls[0], rollIndex: 0, rollType: "damage", user: player, used: [] });
  const send = (message, data, user = player) => ask("reaction", { id: "projectedWard", messageId: message.id, rollIndex: 0, actorUuid: wizard.uuid, sourceUuid: projector.uuid, data }, user);

  ward.system.uses = uses(0, 14);
  check("with the ward at 0, Projected Ward isn't offered", offers(hit(fighter, fighterToken)).length === 0);
  ward.system.uses = uses(12, 14);
  const onFighter = hit(fighter, fighterToken);
  check("a creature 20 ft away can be warded", offers(onFighter).some(s => s.actor === wizard));
  check("a creature 50 ft away can't", offers(hit(scout, scoutToken)).length === 0);
  check("the wizard's own damage needs no projection", offers(hit(wizard, wizToken)).length === 0);
  check("a forged target beyond 30 ft is refused", (await send(onFighter, { target: scoutToken.uuid })) === false && !ward.flags[MODULE_ID]?.projectedWard);
  check("the GM side puts the projection on the wizard's item", (await send(onFighter, { target: fighterToken.uuid })) === true
    && ward.flags[MODULE_ID]?.projectedWard?.target === fighter.uuid && onFighter.flags[MODULE_ID]?.used?.at(-1)?.target === fighter.uuid);
  check("one projection per damage card", (await send(onFighter, { target: fighterToken.uuid })) === false);

  check("projectedWardSpend refuses a creature with no projection", (await ask("projectedWardSpend", { wizardUuid: wizard.uuid, targetUuid: scout.uuid, amount: 5 })) === false);
  check("projectedWardSpend refuses more than the ward has", (await ask("projectedWardSpend", { wizardUuid: wizard.uuid, targetUuid: fighter.uuid, amount: 40 })) === false);
  fighter.testUserPermission = user => user.isGM;
  check("projectedWardSpend refuses a player who doesn't own the warded creature", (await ask("projectedWardSpend", { wizardUuid: wizard.uuid, targetUuid: fighter.uuid, amount: 5 })) === false
    && ward.system.uses.value === 12);
  fighter.testUserPermission = () => true;

  await hurt(fighter, 9, { originatingMessage: onFighter });
  check("the warded creature's damage goes to the wizard's ward", fighter.system.attributes.hp.value === 30 && ward.system.uses.value === 3 && !ward.flags[MODULE_ID]?.projectedWard,
    JSON.stringify({ hp: fighter.system.attributes.hp, uses: ward.system.uses }));
  const took = onFighter.flags[MODULE_ID].used.at(-1);
  check("its card entry says what it took and has no undo", took.absorbed === 9 && took.refundable === false);
  await hurt(fighter, 9, { originatingMessage: onFighter });
  check("the next damage isn't warded again", fighter.system.attributes.hp.value === 21);

  ward.system.uses = uses(12, 14);
  const second = hit(fighter, fighterToken);
  await send(second, { target: fighterToken.uuid });
  const waiting = second.flags[MODULE_ID].used.at(-1);
  check("an undo before any damage takes the projection back", (await projectedWard.undo({ message: second, entryIndex: 0, entry: waiting, actor: wizard })) === true
    && !ward.flags[MODULE_ID]?.projectedWard && second.flags[MODULE_ID].used[0].refunded === true);
  const third = hit(fighter, fighterToken);
  await send(third, { target: fighterToken.uuid });
  check("projectedWardSpend from the warded creature's owner spends the wizard's ward", (await ask("projectedWardSpend", { wizardUuid: wizard.uuid, targetUuid: fighter.uuid, amount: 5 })) === true
    && ward.system.uses.value === 7 && !ward.flags[MODULE_ID]?.projectedWard);
  // A player paying for a GM's damage card can't mark its entry, so the GM pays (Foundry run 2026-11-28, F5)
  ward.system.uses = uses(14, 14);
  const fourth = hit(fighter, fighterToken);
  await send(fourth, { target: fighterToken.uuid });
  let firstAsk = true;
  fourth.canUserModify = () => { const ok = !firstAsk; firstAsk = false; return ok; };
  fighter.system.attributes.hp.value = 30;
  await hurt(fighter, 6, { originatingMessage: fourth });
  const paid = fourth.flags[MODULE_ID].used.at(-1);
  check("a payment the browser can't mark on the card goes through the GM, which marks it", paid.absorbed === 6 && paid.refundable === false && ward.system.uses.value === 8 && fighter.system.attributes.hp.value === 30,
    JSON.stringify({ paid, uses: ward.system.uses }));
  game.scenes.get = realScenes;

  /* Initiative Swap */
  const swapper = makeActor("w140-alert", "Alert Rogue");
  feature(swapper, "alert");
  const row = (id, actor, initiative, disposition = 1, extra = {}) => {
    const c = { id, actor, name: actor.name, initiative, token: { disposition }, hidden: false, isDefeated: false, group: null, ...extra };
    fightSwap.combatants.set(id, c);
    return c;
  };
  const fightSwap = flagged({ id: "w140cb", started: false, round: 0, turn: null, flags: {}, combatants: new Map(), turns: [], updatesSeen: [],
    async updateEmbeddedDocuments(type, list) { this.updatesSeen.push(list); for (const { _id, initiative } of list) this.combatants.get(_id).initiative = initiative; } });
  Object.defineProperty(fightSwap.combatants, "contents", { get() { return [...this.values()]; } });
  game.combats.push(fightSwap);
  game.combats.get = id => game.combats.find(c => c.id === id);
  const holder = row("h", swapper, 5);
  const friend = row("f", makeActor("w140-friend", "Friend"), 18);
  row("e", makeActor("w140-foe", "Foe"), 12, -1);
  row("g", makeActor("w140-mob", "Grouped"), 14, 1, { group: { id: "grp" } });
  const dazed = makeActor("w140-dazed", "Dazed");
  dazed.statuses = new Set(["incapacitated"]);
  row("d", dazed, 9);
  check("Initiative Swap is offered with willing allies only: no foe, no group member, nobody Incapacitated",
    canSwapNow(fightSwap, holder) && swapPartners(fightSwap, holder).map(c => c.id).join() === "f");
  swapper.testUserPermission = user => user.isGM;
  check("initiativeSwap refuses a player who doesn't own the holder", (await ask("initiativeSwap", { combatId: fightSwap.id, holderId: "h", allyId: "f" })) === false);
  swapper.testUserPermission = () => true;
  check("initiativeSwap refuses a foe", (await ask("initiativeSwap", { combatId: fightSwap.id, holderId: "h", allyId: "e" })) === false && holder.initiative === 5);
  check("initiativeSwap refuses a holder without Alert", (await ask("initiativeSwap", { combatId: fightSwap.id, holderId: "f", allyId: "h" })) === false);
  check("the GM's browser swaps the two values and posts a line", (await ask("initiativeSwap", { combatId: fightSwap.id, holderId: "h", allyId: "f" })) === true
    && holder.initiative === 18 && friend.initiative === 5 && fightSwap.flags[MODULE_ID]?.initiativeSwaps?.includes("h"));
  check("the swap is once per combat", (await ask("initiativeSwap", { combatId: fightSwap.id, holderId: "h", allyId: "f" })) === false && !canSwapNow(fightSwap, holder));
  fightSwap.flags = {};
  Object.assign(fightSwap, { started: true, round: 1, turn: 0, turns: [holder, friend] });
  check("in round 1 a creature whose turn has come can't swap", !early(fightSwap, holder) && early(fightSwap, friend));
  fightSwap.turns = [friend, holder];
  fightSwap.round = 2;
  check("after round 1 nobody can swap", !canSwapNow(fightSwap, holder));
  game.combats.splice(game.combats.indexOf(fightSwap), 1);
}

/* ---------- Token HUD: status panel and AC badges ---------- */
{
  const { drawPanel, drawStats, clearable, paletteTakenBy, panelOn } = await load("scripts/token-hud.js");
  const hudRoot = () => {
    const root = document.createElement("form");
    root.innerHTML = `<div class="col middle"><div class="attribute bar2"></div><div class="attribute bar1"><input type="text" name="bar1" value="20"></div></div>
      <div class="col right"><div class="palette status-effects" data-palette="effects">
        <img class="effect-control active" src="b.svg" data-action="effect" data-tooltip-text="Blinded" data-status-id="blinded">
        <img class="effect-control" src="c.svg" data-action="effect" data-tooltip-text="Charmed" data-status-id="charmed">
        <img class="effect-control active" src="k.svg" data-action="effect" data-tooltip-text="Concentrating" data-status-id="concentrating">
        <i class="fa-solid fa-mask" data-action="other-module"></i></div></div>`;
    return root;
  };
  const hero = makeActor("hud-hero", "Hero");
  hero.system.attributes.ac = { value: 17 };
  hero.system.skills = { prc: { passive: 14 } };
  const effect = (id, statuses, extra = {}) => ({ id, statuses: new Set(statuses), disabled: false, ...extra });
  hero.effects = [effect("e1", ["blinded"]), effect("e2", ["concentrating"]), effect("e3", ["charmed"], { disabled: true }), effect("e4", []), effect("e5", ["blinded", "concentrating"])];
  hero.concentration = { effects: new Set([hero.effects[1]]) };
  const hud = { actor: hero, document: { id: "tok-hud", getBarAttribute: bar => (bar === "bar1" ? { attribute: "attributes.hp" } : null) } };

  check("the status panel is on by default", panelOn());
  const root = hudRoot();
  drawPanel(hud, root);
  const rows = [...root.querySelectorAll(".crowleys-qol-status")];
  check("each core icon becomes a named row that keeps core's effect action",
    rows.length === 3 && rows.every(r => r.dataset.action === "effect") && rows[0].dataset.statusId === "blinded"
    && rows[0].classList.contains("active") && rows[0].textContent.includes("Blinded") && !root.querySelector("img[data-action]"));
  check("another module's icon in the palette is kept", !!root.querySelector('.crowleys-qol-status-extra > [data-action="other-module"]'));
  check("the panel has a search box, Clear all and End concentration",
    !!root.querySelector(".crowleys-qol-status-search input:not([name])") && !!root.querySelector(".crowleys-qol-status-clear:not(:disabled)")
    && !!root.querySelector(".crowleys-qol-status-concentration"));
  const search = root.querySelector(".crowleys-qol-status-search input");
  search.value = "char";
  search.dispatchEvent(new window.Event("input"));
  check("search hides rows whose name doesn't match", rows.map(r => r.hidden).join() === "true,false,true");
  const again = hudRoot();
  drawPanel(hud, again);
  check("the search survives the HUD's redraw for the same token",
    again.querySelector(".crowleys-qol-status-search input").value === "char" && again.querySelectorAll(".crowleys-qol-status:not([hidden])").length === 1);
  drawPanel(hud, again);
  check("drawing twice adds nothing", again.querySelectorAll(".crowleys-qol-status").length === 3);
  Hooks.callAll("closeTokenHUD");
  const reopened = hudRoot();
  drawPanel(hud, reopened);
  check("closing the HUD clears the search", reopened.querySelector(".crowleys-qol-status-search input").value === "");
  const ids = new Set(["blinded", "charmed", "concentrating"]);
  check("Clear all takes enabled status effects and leaves anything with Concentrating", clearable(hero, ids).map(e => e.id).join() === "e1");

  game.modules.set("monks-little-details", { id: "monks-little-details", title: "Monk's Little Details", active: true });
  registry.set("monks-little-details.alter-hud", { default: false });
  check("Monk's Little Details with its HUD change off leaves the panel on", !paletteTakenBy() && panelOn());
  store.set("monks-little-details.alter-hud", true);
  Hooks.callAll("updateSetting", { key: "monks-little-details.alter-hud" });
  check("Monk's Little Details changing the palette turns the panel off", paletteTakenBy()?.id === "monks-little-details" && !panelOn());
  game.modules.delete("monks-little-details");
  game.modules.set("niks-dnd5e-tweaks", { id: "niks-dnd5e-tweaks", active: true });
  check("a module whose setting isn't registered doesn't count", !paletteTakenBy());
  registry.set("niks-dnd5e-tweaks.enableConditionHud", { default: false });
  registry.set("niks-dnd5e-tweaks.clientConditionHud", { default: "on" });
  Hooks.callAll("updateSetting", { key: "niks-dnd5e-tweaks.clientConditionHud" });
  check("Nik's personal On overrides its world setting", paletteTakenBy()?.id === "niks-dnd5e-tweaks");
  game.modules.delete("niks-dnd5e-tweaks");
  Hooks.callAll("updateSetting", { key: "niks-dnd5e-tweaks.clientConditionHud" });

  const statsRoot = hudRoot();
  drawStats(hud, statsRoot);
  const stats = statsRoot.querySelector(".crowleys-qol-hud-stats");
  check("an owner sees AC and passive Perception at the top while HP is the bottom bar",
    stats?.classList.contains("top") && !stats.classList.contains("past-bar") && stats.textContent.includes("17") && stats.textContent.includes("14"));
  hud.document.getBarAttribute = bar => (bar === "bar2" ? { attribute: "attributes.hp" } : null);
  const flipped = hudRoot();
  drawStats(hud, flipped);
  check("with HP as the top bar the badges go below the bottom bar", flipped.querySelector(".crowleys-qol-hud-stats")?.className.includes("bottom past-bar"));
  hero.isOwner = false;
  const hidden = hudRoot();
  drawStats(hud, hidden);
  check("someone who doesn't own the creature sees no AC", !hidden.querySelector(".crowleys-qol-hud-stats"));
  hero.isOwner = true;
  const cart = makeActor("hud-cart", "Cart");
  const none = hudRoot();
  drawStats({ actor: cart, document: hud.document }, none);
  check("a creature with no AC or Perception gets no badges", !none.querySelector(".crowleys-qol-hud-stats"));
}

/* ---------- 30. every button has an undo (1.4.0) ---------- */
{
  foundry.utils.flattenObject ??= function flatten(obj, prefix = "") {
    const flat = {};
    for (const [k, v] of Object.entries(obj)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === "object" && !Array.isArray(v) && v.constructor === Object && Object.keys(v).length) Object.assign(flat, flatten(v, key));
      else flat[key] = v;
    }
    return flat;
  };
  foundry.utils.randomID ??= () => Math.random().toString(36).slice(2, 12);
  const engine = await load("scripts/roll-mods/engine.js");
  const rolls = await load("scripts/roll-mods/rolls.js");
  const undoMod = await load("scripts/roll-mods/undo.js");
  const socket = await load("scripts/socket.js");
  const optionOf = key => registry.get(`${MODULE_ID}.${key}`);
  check("every button's undo is a world setting, on by default, its options off", optionOf("undoEveryButton")?.default === true
    && optionOf("undoAfterFollowUps")?.default === false && optionOf("undoAnyOrder")?.default === false && optionOf("undoGMOnly")?.default === false);
  await game.settings.set(MODULE_ID, "undoEveryButton", true);

  const applyData = (target, data) => {
    for (const [k, v] of Object.entries(data)) {
      const gone = k.match(/^(.*)\.-=([^.]+)$/) ?? (v instanceof foundry.data.operators.ForcedDeletion ? k.match(/^(.*)\.([^.]+)$/) : null);
      if (gone) {
        const parent = getProperty(target, gone[1]);
        if (parent) delete parent[gone[2]];
      } else setProperty(target, k, v);
    }
  };
  const undoDoc = (uuid, documentName, source) => {
    const doc = {
      uuid, documentName, name: uuid, img: "x.webp", _source: source, deleted: false, allow: null,
      canUserModify(user, action) { return this.allow ? this.allow(user, action) : true; },
      testUserPermission(user) { return this.allow ? this.allow(user, "update") : true; },
      async update(data, options = {}) { Hooks.callAll(`preUpdate${documentName}`, this, data, options, game.user.id); applyData(this._source, data); return this; },
      getFlag(scope, key) { return getProperty(this._source.flags ?? {}, `${scope}.${key}`); },
      async delete() { this.deleted = true; docs.delete(uuid); }
    };
    docs.set(uuid, doc);
    return doc;
  };
  // A full stub actor, since every real modifier looks at the card too
  const rogue = makeActor("u-rogue", "Undo Rogue");
  Object.assign(rogue, { _source: { flags: rogue.flags }, allow: null, update: undoDoc("Actor.u-rogue-x", "Actor", {}).update });
  rogue.testUserPermission = user => (rogue.allow ? rogue.allow(user) : true);
  rogue.documentName = "Actor";
  const dice = undoDoc("Actor.u-rogue.Item.dice", "Item", { system: { uses: { spent: 0 } } });
  const undoMessage = (id, author = gm) => {
    const roll = new DamageRoll("1d8", {}, { type: "piercing" });
    const m = makeMessage({ id, type: "damage", rolls: [roll], speaker: { actor: "u-rogue" }, author });
    m.update = async function(data) {
      this.updates.push(data);
      for (const [k, v] of Object.entries(data)) {
        if (k === "rolls") this.rolls = v.map(d => DamageRoll.fromData(d));
        else applyData(this, { [k]: v });
      }
      return this;
    };
    return m;
  };
  let extra = 0;
  const addDice = id => async ({ message }) => {
    const roll = new DamageRoll("1d6", {}, { type: "piercing" });
    roll._total = 10 + ++extra;
    await rolls.addRollToMessage(message, roll, { id, name: id, img: "x.webp", text: `+${roll.total}` });
    await dice.update({ "system.uses.spent": dice._source.system.uses.spent + 1 });
    await rogue.update({ [`flags.${MODULE_ID}.undoTestTurn`]: "c.1.x" });
  };
  engine.registerRollModifier({ id: "undoTest", rollType: "damage", oncePerRoll: true, findSource: () => ({ uuid: dice.uuid, name: "Undo Test", img: "x.webp" }), use: addDice("undoTest") });
  engine.registerRollModifier({ id: "undoLater", rollType: "damage", oncePerRoll: true, findSource: () => ({ uuid: dice.uuid, name: "Undo Later", img: "y.webp" }), use: addDice("undoLater") });
  const press = async (message, selector) => {
    const li = card(message.id);
    Hooks.callAll("dnd5e.renderChatMessage", message, li);
    const button = li.querySelector(selector);
    if (button) click(button);
    await tick(60);
    li.remove();
    return !!button;
  };
  const useTest = message => press(message, '[data-modifier="undoTest"].crowleys-qol-mod-button');

  // The generic path: the card's dice, the item's use and the once-per-turn flag all come back
  const u1 = undoMessage("undo1");
  await useTest(u1);
  const entry = rolls.getUsedEntries(u1)[0];
  check("a used button keeps what it changed for its undo", u1.rolls.length === 2 && entry?.undo?.rolls?.length === 1 && entry.undo.changes.length === 2
    && dice._source.system.uses.spent === 1, JSON.stringify(entry?.undo));
  check("the used marker is an undo button", await press(u1, '[data-action="undo"][data-modifier="undoTest"]'));
  check("undo puts the card's dice back and gives back the use and the turn",
    u1.rolls.length === 1 && dice._source.system.uses.spent === 0 && rogue._source.flags[MODULE_ID]?.undoTestTurn === undefined
      && rolls.getUsedEntries(u1)[0]?.id === "undone", JSON.stringify(rolls.getUsedEntries(u1)));
  const again = card("undo1");
  Hooks.callAll("dnd5e.renderChatMessage", u1, again);
  check("after an undo the button is back and the old marker is gone",
    !!again.querySelector('[data-modifier="undoTest"].crowleys-qol-mod-button') && !again.querySelector(".crowleys-qol-mod-used"), again.innerHTML);
  again.remove();

  // Newest first, unless the GM allows any order
  const u2 = undoMessage("undo2");
  await useTest(u2);
  await press(u2, '[data-modifier="undoLater"].crowleys-qol-mod-button');
  const laterTotal = u2.rolls[2]?.total;
  notes.length = 0;
  await undoMod.undoEntry(u2, 0);
  check("an older button can't be undone after a newer one changed the card",
    u2.rolls.length === 3 && notes.some(([, m]) => m.includes("changed after it")) && dice._source.system.uses.spent === 2);
  await game.settings.set(MODULE_ID, "undoAnyOrder", true);
  await undoMod.undoEntry(u2, 0);
  check("with Undo in Any Order, only that button's own roll comes off",
    u2.rolls.length === 2 && u2.rolls[1].total === laterTotal && rolls.getUsedEntries(u2)[0].id === "undone" && rolls.getUsedEntries(u2)[1].id === "undoLater",
    JSON.stringify(u2.rolls.map(r => r.total)));
  await game.settings.set(MODULE_ID, "undoAnyOrder", false);

  // Something followed: damage applied, or a save rolled from the card
  const u3 = undoMessage("undo3");
  await useTest(u3);
  u3.flags[MODULE_ID].appliedAt = Date.now() + 1000;
  notes.length = 0;
  await undoMod.undoEntry(u3, 0);
  check("undo is refused once damage was applied from the card", u3.rolls.length === 2 && notes.some(([, m]) => m.includes("already followed")));
  await game.settings.set(MODULE_ID, "undoAfterFollowUps", true);
  const notesBefore = created.length;
  await undoMod.undoEntry(u3, 0);
  check("with Undo After Something Followed it goes through and the GM gets a whisper",
    u3.rolls.length === 1 && created.slice(notesBefore).some(data => data.whisper?.includes("gm") && data.content.includes("was undone")));
  await game.settings.set(MODULE_ID, "undoAfterFollowUps", false);
  const u4 = undoMessage("undo4");
  await useTest(u4);
  const save = makeMessage({ id: "undo4save", type: "save", rolls: [new D20Roll("1d20")] });
  save.timestamp = Date.now() + 1000;
  save.getOriginatingMessage = () => u4;
  messages.contents = [u4, save];
  check("a roll made from the card counts as following it", undoMod.followedSince(u4, rolls.getUsedEntries(u4)[0]));
  messages.contents = [];

  // Who may undo
  const u5 = undoMessage("undo5", player);
  await useTest(u5);
  const e5 = rolls.getUsedEntries(u5)[0];
  check("the clicker may undo, and so may the GM", undoMod.mayUndo(u5, e5, player) && undoMod.mayUndo(u5, e5, gm));
  await game.settings.set(MODULE_ID, "undoGMOnly", true);
  const query = CONFIG.queries[`${MODULE_ID}.undoEntry`];
  check("with Only the GM Can Undo a player can't, the GM can", !undoMod.mayUndo(u5, e5, player) && undoMod.mayUndo(u5, e5, gm)
    && (await query({ messageId: "undo5", entryIndex: 0 }, { user: player })) === false && u5.rolls.length === 2);
  await game.settings.set(MODULE_ID, "undoGMOnly", false);
  rogue.allow = user => user.isGM;
  check("a player who doesn't own the roller can't undo through the GM",
    (await query({ messageId: "undo5", entryIndex: 0 }, { user: player })) === false && u5.rolls.length === 2);
  rogue.allow = null;

  // A forged change: the GM only puts back what the card's author could change
  const boss = undoDoc("Actor.u-boss", "Actor", { system: { hp: 1 } });
  boss.allow = user => user.isGM;
  const forgedEntries = rolls.getUsedEntries(u5);
  forgedEntries[0].undo.changes.push({ uuid: "Actor.u-boss", path: "system.hp", had: true, before: 999, after: 1, gone: false });
  u5.flags[MODULE_ID].used = forgedEntries;
  check("a GM undo skips a forged change to a creature the author can't edit",
    (await query({ messageId: "undo5", entryIndex: 0 }, { user: gm })) === true && boss._source.system.hp === 1 && u5.rolls.length === 1);

  // The GM's own records: a player's click that the GM's browser carried out
  flagged(gm);
  gm.update = async data => { applyData(gm, data); };
  game.users.get = id => [gm, player].find(user => user.id === id);
  const goblin = undoDoc("Actor.u-goblin", "Actor", { flags: {} });
  socket.registerSocketHandler("undoSmokeGM", async () => { await goblin.update({ [`flags.${MODULE_ID}.marked`]: true }); });
  socket.initSocket();
  const answer = await CONFIG.queries[`${MODULE_ID}.undoSmokeGM`]({ targetUuid: "Actor.u-goblin", _undoRecord: true }, { user: player });
  const recordId = answer?.record;
  const recordKey = String(recordId).split(".")[1];
  check("a recorded request keeps the GM's changes on the GM's own User document", answer?.done === true && typeof recordId === "string"
    && gm.flags[MODULE_ID]?.undoRecords?.[recordKey]?.user === "p1", JSON.stringify(answer));
  check("an unrecorded request answers as before", (await CONFIG.queries[`${MODULE_ID}.undoSmokeGM`]({}, { user: player })) === true);
  const u6 = undoMessage("undo6", player);
  game.user = player;
  await useTest(u6);
  game.user = gm;
  const e6 = rolls.getUsedEntries(u6);
  e6[0].undo.gm = [recordId];
  u6.flags[MODULE_ID].used = e6;
  const stranger = { id: "p2", name: "Other", isGM: false };
  rogue.allow = user => user.id !== "p2";
  check("someone else's record is never spent", (await query({ messageId: "undo6", entryIndex: 0 }, { user: stranger })) === false
    && goblin._source.flags[MODULE_ID].marked === true);
  rogue.allow = null;
  game.user = player;
  await undoMod.undoEntry(u6, 0);
  game.user = gm;
  check("the clicker's undo puts back what the GM's browser changed, then forgets the record",
    u6.rolls.length === 1 && goblin._source.flags[MODULE_ID]?.marked === undefined && !gm.flags[MODULE_ID].undoRecords[recordKey]);
  // Two clicks recorded at once each keep only their own creatures' changes
  const recorder = await load("scripts/recorder.js");
  const other = undoDoc("Actor.u-other", "Actor", { flags: {} });
  const recA = recorder.startRecording({ actors: new Set([rogue.uuid]), tokens: new Set(), messages: new Set() });
  const recB = recorder.startRecording({ actors: new Set([other.uuid]), tokens: new Set(), messages: new Set() });
  await dice.update({ "system.uses.spent": 5 });
  await other.update({ [`flags.${MODULE_ID}.x`]: 1 });
  recorder.stopRecording(recA);
  recorder.stopRecording(recB);
  check("overlapping recordings each keep only the changes tied to their click",
    recA.changes.length === 1 && recA.changes[0].uuid === dice.uuid && recB.changes.length === 1 && recB.changes[0].uuid === other.uuid,
    JSON.stringify([recA.changes, recB.changes]));
  await dice.update({ "system.uses.spent": 0 });

  // Their own undo first, then the rest
  const ownCalls = [];
  engine.registerRollModifier({
    id: "undoOwn", rollType: "damage", findSource: () => ({ uuid: dice.uuid, name: "Undo Own", img: "o.webp" }),
    use: async ({ message }) => {
      const roll = new DamageRoll("1d4", {}, { type: "fire" });
      await rolls.addRollToMessage(message, roll, { id: "undoOwn", name: "Undo Own", img: "o.webp", refundable: true });
      await dice.update({ "system.uses.spent": 1 });
    },
    refund: async ({ message, entryIndex }) => { ownCalls.push(entryIndex); await rolls.updateUsedEntry(message, entryIndex, { refunded: true }); }
  });
  const u7 = undoMessage("undo7");
  await press(u7, '[data-modifier="undoOwn"].crowleys-qol-mod-button');
  await press(u7, '[data-action="undo"][data-modifier="undoOwn"]');
  check("a feature's own undo runs first, then the card and the use come back", ownCalls.join() === "0" && u7.rolls.length === 1
    && dice._source.system.uses.spent === 0 && rolls.getUsedEntries(u7)[0].id === "undone");

  // A reaction: the GM's browser writes the entry and its undo
  const { registerReaction } = await load("scripts/roll-mods/reactions.js");
  registerReaction({
    id: "undoReact", rollTypes: ["damage"], appliesTo: () => true, findSources: () => [],
    apply: async ({ message }) => {
      await rolls.addUsedEntry(message, { id: "undoReact", name: "Undo React", img: "r.webp", actorUuid: rogue.uuid });
      await goblin.update({ [`flags.${MODULE_ID}.reacted`]: true });
    }
  });
  const u8 = undoMessage("undo8");
  u8.system.targets = [{ actor: goblin.uuid }];
  game.users.get = id => [gm, player].find(user => user.id === id);
  dice.actor = rogue;
  const reacted = await CONFIG.queries[`${MODULE_ID}.reaction`]({
    id: "undoReact", messageId: "undo8", rollIndex: 0, actorUuid: rogue.uuid, sourceUuid: dice.uuid, data: {}, _undoRecord: true
  }, { user: player });
  const e8 = rolls.getUsedEntries(u8)[0];
  check("a reaction carried out by the GM gets its undo on the GM's side", reacted?.done === true && e8?.undo?.by === "p1" && e8.undo.gm.length === 1,
    JSON.stringify([reacted, e8]));
  await undoMod.undoEntry(u8, 0);
  check("undoing the reaction puts back what the GM's browser changed",
    goblin._source.flags[MODULE_ID]?.reacted === undefined && rolls.getUsedEntries(u8)[0]?.id === "undone");
  delete game.users.get;

  // Foundry run: what was spent comes back before the card, so the redraw already sees it
  const order = [];
  const uOrder = undoMessage("undo10");
  await useTest(uOrder);
  const realDice = dice.update;
  dice.update = async function(data, options) { order.push("item"); return realDice.call(this, data, options); };
  const realCard = uOrder.update;
  uOrder.update = async function(data) { if ("rolls" in data) order.push("card"); return realCard.call(this, data); };
  await undoMod.undoEntry(uOrder, 0);
  dice.update = realDice;
  check("undo gives back what was spent before it puts the card back", order.join() === "item,card", order.join());

  // Foundry run: a posted card with a save rolled from it stays, since RSR deletes a card's rolls with it
  await game.settings.set(MODULE_ID, "undoAfterFollowUps", true);
  const uKeep = undoMessage("undo11");
  const posted = undoDoc("ChatMessage.undo11card", "ChatMessage", {});
  const lonely = undoDoc("ChatMessage.undo11lone", "ChatMessage", {});
  engine.registerRollModifier({
    id: "undoPost", rollType: "damage", findSource: () => ({ uuid: dice.uuid, name: "Undo Post", img: "p.webp" }),
    use: async ({ message }) => {
      await rolls.addUsedEntry(message, { id: "undoPost", name: "Undo Post", img: "p.webp" });
      for (const doc of [posted, lonely]) Hooks.callAll("createChatMessage", doc, {}, game.user.id);
    }
  });
  // The recorder ties a new card to the click by its speaker
  posted.speaker = lonely.speaker = { actor: "u-rogue" };
  await press(uKeep, '[data-modifier="undoPost"].crowleys-qol-mod-button');
  const fromCard = makeMessage({ id: "undo11save", type: "save", rolls: [new D20Roll("1d20")] });
  fromCard.timestamp = Date.now() + 1000;
  fromCard.getOriginatingMessage = () => ({ id: "undo11card" });
  messages.contents = [uKeep, fromCard];
  await undoMod.undoEntry(uKeep, 0);
  messages.contents = [];
  await game.settings.set(MODULE_ID, "undoAfterFollowUps", false);
  check("a card the click posted is kept once a save came from it, a card with none is deleted",
    !posted.deleted && lonely.deleted && rolls.getUsedEntries(uKeep)[0]?.id === "undone", JSON.stringify(rolls.getUsedEntries(uKeep)[0]?.undo?.created));

  // A damage stamp only from someone who owns a creature that took it
  const stamp = CONFIG.queries[`${MODULE_ID}.undoApplied`];
  const u9 = undoMessage("undo9");
  await useTest(u9);
  boss.allow = user => user.isGM;
  check("a damage stamp from a player who owns no creature that took it is refused",
    (await stamp({ messageId: "undo9", actorUuid: boss.uuid }, { user: player })) === false && !u9.flags[MODULE_ID].appliedAt);
  check("an owner's damage stamp blocks the undo", (await stamp({ messageId: "undo9", actorUuid: rogue.uuid }, { user: player })) === true
    && undoMod.followedSince(u9, rolls.getUsedEntries(u9)[0]));
  check("the undo section logged no errors", errors.length === 0, errors.join(" | "));
}

check("no unexpected console errors overall", errors.length === 0, errors.join(" | "));
console.error = realError;
let failed = 0;
for (const { name, ok, detail } of results) {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `\n      ${detail}`}`);
}
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
