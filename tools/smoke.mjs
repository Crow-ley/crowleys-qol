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
const { iconFor } = await load("scripts/roll-mods/modifiers/cunning-strike.js");
check("a condition with no duration shows on the token", iconFor({ statuses: new Set(["prone"]), showIcon: 1, isTemporary: false }) === 2);
check("a timed condition keeps its own icon setting", iconFor({ statuses: new Set(["prone"]), showIcon: 1, isTemporary: true }) === 1);
check("an effect with no condition keeps its own icon setting", iconFor({ statuses: new Set(), showIcon: 1, isTemporary: false }) === 1);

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
check("turnPrompts default ticks every feature", registry.get(`${MODULE_ID}.turnPrompts`)?.default.length === 9);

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
const promptMessage = [...messages.values()].find(m => m.flags?.[MODULE_ID]?.turnPrompt?.key === "moonbeam");
const forgedPrompt = makeMessage({ id: "fp", author: player, flags: { [MODULE_ID]: { turnPrompt: { ...promptMessage.flags[MODULE_ID].turnPrompt } } } });
check("turnPrompt refuses a prompt a player wrote", (await ask("turnPrompt", { messageId: forgedPrompt.id })) === false && useCalls.length === 0);
druid.testUserPermission = user => user.id !== "p2";
check("turnPrompt refuses a player who doesn't own the caster", (await ask("turnPrompt", { messageId: promptMessage.id }, { ...player, id: "p2" })) === false && useCalls.length === 0);
druid.testUserPermission = () => true;
const pressed = await ask("turnPrompt", { messageId: promptMessage.id });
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
  regionScene("sc", [{ id: "none", flags: {} }])
];
const concentrationEffect = (flag = { id: moonbeam.id, uuid: moonbeam.uuid }, statuses = ["concentrating"]) =>
  flagged({ documentName: "ActiveEffect", parent: druid, statuses: new Set(statuses), flags: { dnd5e: { item: flag } } });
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

/* ---------- 10. prompts at 0 hit points (0.10.3) ---------- */
await load("scripts/roll-mods/damage-prompts.js");
check("dropPrompt and dropReport GM queries registered", queries.includes("dropPrompt") && queries.includes("dropReport"));
check("dropPrompts default ticks every feature", registry.get(`${MODULE_ID}.dropPrompts`)?.default.length === 3);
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
game.user = player;
await applyDamage(barbarian, 8);
game.user = gm;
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
await game.settings.set(MODULE_ID, "dropPrompts", ["undeadFortitude", "deathBurst", "relentlessRage"]);

check("no unexpected console errors overall", errors.length === 0, errors.join(" | "));
console.error = realError;
let failed = 0;
for (const { name, ok, detail } of results) {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `\n      ${detail}`}`);
}
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
