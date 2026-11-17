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
  data: { fields: { SetField: class { constructor(e) { this.element = e; } }, StringField: class { constructor(o) { Object.assign(this, o); } } } },
  dice: { terms: { OperatorTerm: class extends Term {}, Die: class extends Term {} } },
  applications: { api: { DialogV2: { wait: async () => null } } }
};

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
globalThis.CONST = { TOKEN_DISPOSITIONS: { FRIENDLY: 1, HOSTILE: -1, NEUTRAL: 0 }, ACTIVE_EFFECT_SHOW_ICON: { ALWAYS: 2 }, GRID_TYPES: { SQUARE: 1 } };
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
const settingsApi = {
  register(ns, key, data) { registry.set(`${ns}.${key}`, data); },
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
function makeMessage({ id, type = "base", rolls = [], speaker = {}, author = gm, flags = {}, system = {}, content = "" }) {
  const m = flagged({
    id, type, rolls, speaker, author, flags, system, content, isContentVisible: true, whisper: [], blind: false, updates: [], timestamp: Date.now(),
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
Hooks.callAll("init");
check("init ran without errors", errors.length === 0, errors.join(" | "));
check("module.json has a version", /^\d+\.\d+\.\d+$/.test(manifest.version), manifest.version);

const missing = [];
for (const [id, data] of registry) {
  if (!id.startsWith(MODULE_ID) || data.config === false) continue;
  for (const key of [data.name, data.hint]) if (!key || getProperty(lang, key) === undefined) missing.push(`${id}: ${key}`);
}
const shown = [...registry].filter(([id, data]) => id.startsWith(MODULE_ID) && data.config !== false);
check(`settings registered with language keys (${shown.length} shown)`, missing.length === 0, missing.join(", "));
check("recklessAsk is a client setting", registry.get(`${MODULE_ID}.recklessAsk`)?.scope === "client");
check("masteries default lists all eight", registry.get(`${MODULE_ID}.masteries`)?.default.length === 8);
const queries = Object.keys(CONFIG.queries).map(k => k.slice(MODULE_ID.length + 1)).sort();
check(`GM queries registered (${queries.length})`, queries.length >= 20 && queries.includes("masteryUndo") && queries.includes("reaction"), queries.join(","));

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

/* ---------- 5. escaping ---------- */
const { escape } = await load("scripts/util.js");
check("escape() neutralises markup in names", escape('<img src=x onerror="1">') === "&lt;img src=x onerror=&quot;1&quot;&gt;");

check("no unexpected console errors overall", errors.length === 0, errors.join(" | "));
console.error = realError;
let failed = 0;
for (const { name, ok, detail } of results) {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `\n      ${detail}`}`);
}
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
