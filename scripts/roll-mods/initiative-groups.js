import { MODULE_ID, I18N } from "../constants.js";
import { setting, escape, guard, onPageClick, pickOption } from "../util.js";

// Initiative groups (How and Why 7zi): GM-made groups that roll once and take one turn.

const MARK = "crowleys-qol-group-mark";
const CREATE = "crowleys-qol-group-create";
const ADD = "crowleys-qol-group-add";
const RENAME = "crowleys-qol-group-rename";

/** Targets already wrapped, since libWrapper refuses a second wrapper from one package. */
const wrapped = new Set();

/** One libWrapper WRAPPER (libWrapper is a required module since 1.4.0). Logs and skips when it's missing. */
function wrap(target, fn) {
  if (wrapped.has(target)) return;
  if (!globalThis.libWrapper) {
    console.warn(`${MODULE_ID} | libWrapper is missing, so initiative groups can't wrap ${target}`);
    return;
  }
  libWrapper.register(MODULE_ID, target, fn, "WRAPPER");
  wrapped.add(target);
}

/** Marked combatant ids per combat. This browser only, so nothing is saved. */
const marks = new Map();

/** Group id of each deleted combatant that was in one of ours, read by movedForward(). */
const goneFrom = new Map();

/** Called from main.js during "init", after dnd5e set CONFIG.Combat. */
export function initInitiativeGroups() {
  wrapSort();
  wrapReset();
  wrapTurnEvents();
  Hooks.on("combatTurn", guard("initiative group turn", (combat, data, options) => skipGroup(combat, data, options, true)));
  Hooks.on("combatRound", guard("initiative group round", (combat, data, options) => skipGroup(combat, data, options, false)));
  Hooks.on("combatTurnChange", guard("initiative group effects", expireGroupEffects));
  Hooks.on("updateCombatant", guard("initiative group roll", shareRoll));
  Hooks.on("renderCombatTracker", guard("initiative group tracker", drawTracker));
  Hooks.on("deleteCombatant", guard("initiative group tidy", combatant => {
    noteGone(combatant);
    if (game.users.activeGM?.isSelf) return tidy(combatant.parent);
  }));
  onPageClick(`.${MARK}`, guard("initiative group mark", onMark));
  onPageClick(`.${CREATE}`, guard("initiative group create", onCreateGroup));
  onPageClick(`.${ADD}`, guard("initiative group add", onAdd));
  onPageClick(`.${RENAME}`, guard("initiative group rename", onRename));
}

/* -------------------------------------------- */
/*  Which groups are ours                       */
/* -------------------------------------------- */

const on = () => !!setting("initiativeGroupsEnabled");

function isOurs(group) {
  return !!group?.flags?.[MODULE_ID]?.group;
}

/** The combatant's group, when it is one this module made and the setting is on. */
function groupOf(combatant) {
  const group = combatant?.group;
  return on() && isOurs(group) ? group : null;
}

/** A combat's combatants as an array. */
export function combatantsOf(combat) {
  return combat?.combatants?.contents ?? [...(combat?.combatants?.values?.() ?? [])];
}

function membersOf(combat, group) {
  return combatantsOf(combat).filter(combatant => combatant.group?.id === group.id);
}

/** Everyone who acts on this combatant's turn: its whole group, or just itself. */
export function turnMembers(combat, combatant) {
  const group = groupOf(combatant);
  if (!group) return combatant ? [combatant] : [];
  const members = membersOf(combat, group);
  const order = combat.turns ?? [];
  return members.sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/** Is it this actor's group's turn? damage-bonus.js asks, so group mates count as on their own turn. */
export function sharesTurn(combat, actor) {
  const current = combat?.combatant;
  if (!actor || !groupOf(current)) return false;
  return turnMembers(combat, current).some(each => each.actor === actor || (each.actor?.uuid && each.actor.uuid === actor.uuid));
}

/* -------------------------------------------- */
/*  Initiative                                  */
/* -------------------------------------------- */

/** Mean rounded to nearest (owner's choice). With the Dex tiebreaker the highest decimal is kept. */
export function averaged(values) {
  const rolled = values.filter(Number.isFinite);
  if (!rolled.length) return null;
  const wholes = rolled.map(Math.floor);
  const mean = Math.round(wholes.reduce((sum, value) => sum + value, 0) / wholes.length);
  // Read live: dnd5e's setting isn't ours, so the cache never hears it change
  if (!game.settings.get("dnd5e", "initiativeDexTiebreaker")) return mean;
  const fraction = Math.max(...rolled.map(value => value - Math.floor(value)));
  return Math.round((mean + fraction) * 100) / 100;
}

/** Our own member updates carry this option, so shareRoll() ignores them. */
const SYNC = `${MODULE_ID}.sync`;

/**
 * Roll All, Roll NPCs and a row's d20 roll one member, and dnd5e copies it onto the group only.
 * The other members stay stale until a reload, so the roll is written onto them here.
 */
export async function shareRoll(combatant, changed, options, userId) {
  if (!on() || options?.[SYNC] || !changed || !("initiative" in changed) || !sharesFor(userId)) return;
  const group = groupOf(combatant);
  const combat = combatant.parent;
  if (!group || !combat) return;
  const value = changed.initiative;
  const stale = membersOf(combat, group).filter(member => member !== combatant && (member._source?.initiative ?? member.initiative) !== value);
  if (stale.length) {
    await combat.updateEmbeddedDocuments("Combatant", stale.map(member => ({ _id: member.id, initiative: value })),
      { turnEvents: false, [SYNC]: true });
  }
  // dnd5e's copy onto the group is refused for a player, who doesn't own it
  if (userId !== game.userId && (group._source?.initiative ?? group.initiative) !== value) {
    await group.update({ initiative: value }, { [SYNC]: true });
  }
}

/** A GM's own update, or the active GM for a player's, since a player can't write the other members. */
function sharesFor(userId) {
  if (!game.user.isGM) return false;
  if (userId === game.userId) return true;
  const by = game.users.get?.(userId);
  return !!by && !by.isGM && !!game.users.activeGM?.isSelf;
}

/** Ties between groups compare their leaders, so mixed groups stay together. No hook exists for this. */
// dnd5e's Combat5e defines its own _sortCombatants, so it's wrapped there. Core calls it unbound, as a sort comparator.
export function wrapSort() {
  wrap("CONFIG.Combat.documentClass.prototype._sortCombatants", function(original, a, b) {
    const groupA = groupOf(a);
    const groupB = groupOf(b);
    if (on() && (groupA || groupB) && groupA !== groupB && a.initiative === b.initiative) {
      const leaderA = groupA?.activeCombatant ?? a;
      const leaderB = groupB?.activeCombatant ?? b;
      return original(leaderA, leaderB) || String(groupA?.id ?? a.id).localeCompare(String(groupB?.id ?? b.id));
    }
    return original(a, b);
  });
}

/** Reset Initiative clears only the combatants, so our groups are cleared first. */
export function wrapReset() {
  wrap("foundry.documents.Combat.prototype.resetAll", async function(original, ...args) {
    try {
      await clearGroups(this);
    } catch (err) {
      console.error(`${MODULE_ID} | initiative group reset failed`, err);
    }
    return original(...args);
  });
}

/** Core copies a group's value onto its members, and dnd5e's Roll All skips a member that has one. */
async function clearGroups(combat) {
  if (!game.user.isGM || !combat) return;
  const stale = [...(combat.groups ?? [])].filter(group => isOurs(group) && (group._source?.initiative ?? group.initiative) != null);
  if (!stale.length) return;
  await combat.updateEmbeddedDocuments("CombatantGroup", stale.map(group => ({ _id: group.id, initiative: null })), { [SYNC]: true });
}

/* -------------------------------------------- */
/*  One turn per group                          */
/* -------------------------------------------- */

/** Core passes the turn update through these hooks, so moving the number here skips group mates. */
export function skipGroup(combat, data, options, isTurn) {
  if (raising || !on() || !data || typeof data.turn !== "number") return;
  const turns = combat.turns ?? [];
  const backwards = (options?.direction ?? 1) < 0;
  if (backwards) {
    const start = firstOfRun(turns, data.turn);
    if (start !== data.turn) setTurn(combat, data, options, data.round ?? combat.round, start);
    return;
  }
  // A new round already starts at the top
  if (!isTurn) return;
  const group = groupOf(turns[combat.turn]);
  if (!group || groupOf(turns[data.turn]) !== group) return;
  let next = alive(combat, lastOfRun(turns, combat.turn) + 1);
  let round = combat.round;
  if (next >= turns.length) {
    round += 1;
    next = alive(combat, 0);
    if (next >= turns.length) next = 0;
  }
  setTurn(combat, data, options, round, next);
  // Core only fires combatRound when its own nextRound runs, so a group ending the round fires it here
  if (round !== combat.round && !raising) {
    raising = true;
    try {
      Hooks.callAll("combatRound", combat, data, options);
    } finally {
      raising = false;
    }
  }
}

// True while skipGroup() fires combatRound itself, so its own listener ignores that call
let raising = false;

function firstOfRun(turns, index) {
  const group = groupOf(turns[index]);
  if (!group) return index;
  while (index > 0 && groupOf(turns[index - 1]) === group) index--;
  return index;
}

function lastOfRun(turns, index) {
  const group = groupOf(turns[index]);
  while (index + 1 < turns.length && groupOf(turns[index + 1]) === group) index++;
  return index;
}

/** Core's Skip Defeated setting, applied from this index on. */
function alive(combat, index) {
  const turns = combat.turns ?? [];
  if (!combat.settings?.skipDefeated) return index;
  while (index < turns.length && turns[index].isDefeated) index++;
  return index;
}

function setTurn(combat, data, options, round, turn) {
  data.round = round;
  data.turn = turn;
  if (options && typeof combat.getTimeDelta === "function") {
    options.worldTime = { delta: combat.getTimeDelta(combat.round, combat.turn, round, turn) };
  }
}

/* -------------------------------------------- */
/*  Effects that end on a member's turn         */
/* -------------------------------------------- */

/** Core only expires the current or previous combatant's effects, so the GM ends group mates'. */
async function expireGroupEffects(combat, prior, now) {
  if (!game.users.activeGM?.isSelf || !combat?.started || !on()) return;
  const { previous, current } = turnStates(prior, now);
  if (!movedForward(previous, current, combat)) return;
  // Read before any await, since a fast second Next Turn moves combat.combatant
  const ended = previous.round >= 1 ? combat.combatants.get(previous.combatantId) : null;
  const started = combat.combatants.get(current.combatantId) ?? null;
  const endMates = groupOf(ended) && claimTurn(combat, previous, "effects.turnEnd") ? turnMembers(combat, ended) : [];
  const startMates = groupOf(started) && claimTurn(combat, current, "effects.turnStart") ? turnMembers(combat, started) : [];
  for (const member of endMates) if (member !== ended) await expire(combat, member, "turnEnd");
  for (const member of startMates) if (member !== started) await expire(combat, member, "turnStart");
}

/** Core's prior state for each turn change, keyed by its `current` object. Core reuses one `previous` object. */
const priorStates = new WeakMap();

/** Wraps core's internal _manageTurnEvents to record `previous` before a fast second change overwrites it. */
export function wrapTurnEvents() {
  wrap("foundry.documents.Combat.prototype._manageTurnEvents", function(original, ...args) {
    if (this.current && this.previous) priorStates.set(this.current, { ...this.previous });
    return original(...args);
  });
}

/** The change a combatTurnChange hook reports, with the recorded prior state when there is one. */
export function turnStates(previous, current) {
  const recorded = current && typeof current === "object" ? priorStates.get(current) : null;
  return { previous: recorded ?? (previous ? { ...previous } : previous), current: current ? { ...current } : current };
}

const claimed = new Set();

/** True the first time `what` runs for this combat state, so one turn change is never handled twice. */
export function claimTurn(combat, state, what) {
  const key = [what, combat?.id, state?.round, state?.turn, state?.combatantId].join("|");
  if (claimed.has(key)) return false;
  if (claimed.size > 500) claimed.clear();
  claimed.add(key);
  return true;
}

/** Only forward moves count, so going back a turn repeats nothing. */
export function movedForward(previous, current, combat = null) {
  if (!previous || !current) return false;
  if (current.round > previous.round || (current.round === previous.round && current.turn > previous.turn)) return true;
  return !!combat && replacedCurrent(combat, previous, current);
}

/** Deleting the current combatant starts the next one's turn in the same round, often at the same index. */
function replacedCurrent(combat, previous, current) {
  if (current.round !== previous.round || !previous.combatantId || !current.combatantId) return false;
  if (current.combatantId === previous.combatantId || combat.combatants?.get?.(previous.combatantId)) return false;
  // A group mate taking over is still the group's turn
  const group = groupOf(combat.combatants?.get?.(current.combatantId));
  return !group || goneFrom.get(previous.combatantId) !== group.id;
}

function noteGone(combatant) {
  const group = groupOf(combatant);
  if (!group) return;
  if (goneFrom.size > 100) goneFrom.clear();
  goneFrom.set(combatant.id, group.id);
}

/** The combatant an effect's timing follows, worked out the way core does. */
function effectCombatant(combat, effect) {
  const start = effect.start ?? {};
  const startCombat = start.combat?.id ?? start.combat;
  if (startCombat === combat.id) return combat.combatants.get(start.combatant?.id ?? start.combatant) ?? null;
  return combat.getCombatantsByActor?.(effect.actor ?? "")?.[0] ?? null;
}

async function expire(combat, combatant, event) {
  for (const effect of combatant.actor?.effects ?? []) {
    const duration = effect.duration ?? {};
    if (duration.expiry !== event || duration.expired) continue;
    if (effectCombatant(combat, effect) !== combatant) continue;
    const remaining = effect.updateDuration?.()?.remaining ?? duration.remaining;
    if (!(remaining <= 0)) continue;
    const action = CONFIG.ActiveEffect?.expiryAction;
    if (action === "delete") await effect.delete();
    else if (action === "update") await effect.update({ "duration.expired": true });
  }
}

/* -------------------------------------------- */
/*  Changing groups                             */
/* -------------------------------------------- */

function groupName(combat, members) {
  const names = members.map(member => member.token?.name ?? member.name);
  if (names.length && names.every(name => name === names[0])) return game.i18n.format("DND5E.COMBAT.Group.Title", { name: names[0] });
  const taken = new Set((combat.groups ?? []).map(group => group.name));
  let number = 1;
  while (taken.has(game.i18n.format(`${I18N}.InitiativeGroups.Name`, { number }))) number++;
  return game.i18n.format(`${I18N}.InitiativeGroups.Name`, { number });
}

/** { value, late }: the roll before joining. `late` joined after the start and isn't averaged. */
function ownRoll(member) {
  return member.flags?.[MODULE_ID]?.ownInitiative ?? null;
}

/** A member's own roll, or its current value for a group made before 0.11.0 saved them. */
function rollOf(member) {
  const own = ownRoll(member);
  return own ? own.value : member.initiative;
}

/** Each member's own roll stays saved, even when it moves between groups. Only `late` changes. */
function joining(member, late) {
  const own = ownRoll(member);
  const value = own && isOurs(member.group) ? own.value : member.initiative;
  return { value: Number.isFinite(value) ? value : null, late };
}

/** Members carry the group's value too, since dnd5e copies a member's initiative onto its group. */
async function setMembers(combat, members, groupId, initiative, { late = false, keep = [] } = {}) {
  if (!members.length) return;
  await combat.updateEmbeddedDocuments("Combatant", members.map(member => {
    const change = { _id: member.id, group: groupId, initiative };
    if (!keep.includes(member)) change[`flags.${MODULE_ID}.ownInitiative`] = joining(member, late);
    return change;
  }), { turnEvents: false });
}

/** Averages the group again from the members' own rolls. Nothing changes when none of them rolled alone. */
async function reaverage(combat, group) {
  const members = membersOf(combat, group);
  if (members.length < 2) return;
  const initiative = averaged(members.filter(member => !ownRoll(member)?.late).map(rollOf));
  if (initiative === null || initiative === group.initiative) return;
  await combat.updateEmbeddedDocuments("Combatant",
    members.map(member => ({ _id: member.id, initiative })), { turnEvents: false });
  await group.update({ initiative });
}

/** Our groups the members are in now, which they may be about to leave. */
function groupsOf(members) {
  return [...new Set(members.map(member => groupOf(member)).filter(Boolean))];
}

/** After members move, the groups they left are averaged again and any group under two is dissolved. */
async function afterMove(combat, left) {
  const exists = group => combat.groups?.get?.(group.id) ?? [...(combat.groups ?? [])].includes(group);
  for (const group of left) if (exists(group)) await reaverage(combat, group);
  await tidy(combat);
}

export async function createGroup(combat, members) {
  const left = groupsOf(members);
  const initiative = averaged(members.map(rollOf));
  const [group] = await combat.createEmbeddedDocuments("CombatantGroup", [{
    name: groupName(combat, members), initiative, flags: { [MODULE_ID]: { group: true } }
  }]);
  if (!group) return null;
  await setMembers(combat, members, group.id, initiative);
  await afterMove(combat, left);
  return group;
}

/** Once combat has started a newcomer takes the group's value, so the group keeps its place. Before that, all are averaged again. */
export async function addToGroup(combat, members, group) {
  const left = groupsOf(members).filter(each => each !== group);
  const current = membersOf(combat, group).filter(member => !members.includes(member));
  const held = heldValue(group, current);
  const late = combat.started && Number.isFinite(held);
  const counted = [...current.filter(member => !ownRoll(member)?.late), ...members];
  const initiative = late ? held : averaged(counted.map(rollOf));
  await setMembers(combat, [...current, ...members], group.id, initiative, { late, keep: current });
  if (group.initiative !== initiative) await group.update({ initiative });
  await afterMove(combat, left);
}

/** The group's value, or its members' when dnd5e blanked the group's (it copies a member update with no initiative onto it). */
function heldValue(group, members) {
  if (Number.isFinite(group.initiative)) return group.initiative;
  return members.map(member => member.initiative).find(Number.isFinite) ?? null;
}

/** Leaving gives back the combatant's own roll, or keeps the group's value when it never rolled alone. */
function leaving(member) {
  const own = ownRoll(member);
  const initiative = Number.isFinite(own?.value) ? own.value : (member.initiative ?? null);
  return { _id: member.id, group: null, initiative, [`flags.${MODULE_ID}.ownInitiative`]: null };
}

/** The ones left behind are averaged again from their own rolls (the owner's choice). */
export async function leaveGroup(combat, members) {
  if (!members.length) return;
  const left = groupsOf(members);
  await combat.updateEmbeddedDocuments("Combatant", members.map(leaving), { turnEvents: false });
  await afterMove(combat, left);
}

/** A group of one is no group: its last member gets its own roll back and the group is deleted. */
async function tidy(combat) {
  if (!combat) return;
  const empty = [];
  for (const group of combat.groups ?? []) {
    if (!isOurs(group)) continue;
    const members = membersOf(combat, group);
    if (members.length >= 2) continue;
    if (members.length === 1) await combat.updateEmbeddedDocuments("Combatant", [leaving(members[0])], { turnEvents: false });
    empty.push(group.id);
  }
  if (empty.length) await combat.deleteEmbeddedDocuments("CombatantGroup", empty);
}

async function renameGroup(group) {
  const name = await foundry.applications.api.DialogV2.prompt({
    window: { title: label("RenameTitle"), icon: "fa-solid fa-pen" },
    content: `<input type="text" name="name" value="${escape(group.name)}" aria-label="${escape(label("RenameTitle"))}" autofocus>`,
    ok: { label: label("RenameConfirm"), callback: (event, button) => button.form.elements.name.value },
    rejectClose: false
  });
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (trimmed && trimmed !== group.name) await group.update({ name: trimmed });
}

/* -------------------------------------------- */
/*  The tracker                                 */
/* -------------------------------------------- */

function markedIn(combat) {
  if (!marks.has(combat.id)) marks.set(combat.id, new Set());
  return marks.get(combat.id);
}

function label(key) {
  return game.i18n.localize(`${I18N}.InitiativeGroups.${key}`);
}

function iconButton(classes, text) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = classes;
  button.dataset.tooltip = text;
  button.setAttribute("aria-label", text);
  return button;
}

/** A Mark button on each row (Leave for a group member), and Create and Add next to Roll All. GM only. */
function drawTracker(app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const combat = app?.viewed;
  if (!root || !combat || !game.user.isGM || !on()) return;
  const marked = markedIn(combat);

  for (const row of root.querySelectorAll(".combatant[data-combatant-id]")) {
    const combatant = combat.combatants.get(row.dataset.combatantId);
    const controls = row.querySelector(".combatant-controls");
    if (!combatant || !controls || controls.querySelector(`.${MARK}`)) continue;
    const grouped = !!groupOf(combatant);
    const isMarked = !grouped && marked.has(combatant.id);
    const icon = grouped ? "fa-object-ungroup" : "fa-tag";
    const button = iconButton(`inline-control combatant-control icon fa-solid ${icon} ${MARK}`, label(grouped ? "Leave" : isMarked ? "Unmark" : "Mark"));
    if (isMarked) button.classList.add("active");
    controls.insertBefore(button, controls.querySelector(".token-effects"));
  }

  const bar = root.querySelector(".encounter-controls .control-buttons");
  if (bar && !bar.querySelector(`.${CREATE}`)) {
    bar.append(
      iconButton(`inline-control combat-control icon fa-solid fa-object-group ${CREATE}`, label("Create")),
      iconButton(`inline-control combat-control icon fa-solid fa-layer-group ${ADD}`, label("Add"))
    );
  }

  // dnd5e draws each group as one collapsible row. Ours show their own name with a rename button, and the whole group is active together.
  for (const group of combat.groups ?? []) {
    if (!isOurs(group)) continue;
    const row = root.querySelector(`.combatant-group[data-group-key="${group.id}"]`);
    if (!row) continue;
    const name = row.querySelector(".group-header .name");
    if (name) {
      name.textContent = group.name;
      if (!name.parentElement.classList.contains("crowleys-qol-group-title")) {
        const title = document.createElement("div");
        title.className = "crowleys-qol-group-title";
        name.before(title);
        title.append(name, iconButton(`inline-control icon fa-solid fa-pen ${RENAME}`, label("Rename")));
      }
    }
    if (!row.classList.contains("active")) continue;
    const children = row.querySelectorAll(".combatant[data-combatant-id]");
    children.forEach(child => child.classList.add("active"));
    const count = row.querySelector(".group-numbers");
    if (count) {
      const rule = new Intl.PluralRules(game.i18n.lang).select(children.length);
      count.textContent = game.i18n.format(`DND5E.COMBATANT.Counted.${rule}`, { number: children.length });
    }
  }
}

function viewedCombat() {
  return ui.combat?.viewed ?? null;
}

function redraw() {
  ui.combat?.render?.();
}

async function onMark(button) {
  const combat = viewedCombat();
  const combatant = combat?.combatants.get(button.closest("[data-combatant-id]")?.dataset.combatantId);
  if (!combatant || !game.user.isGM) return;
  if (groupOf(combatant)) await leaveGroup(combat, [combatant]);
  else {
    const marked = markedIn(combat);
    if (marked.has(combatant.id)) marked.delete(combatant.id);
    else marked.add(combatant.id);
  }
  redraw();
}

async function onRename(button) {
  const combat = viewedCombat();
  const key = button.closest(".combatant-group")?.dataset.groupKey;
  const group = key ? combat?.groups?.get?.(key) ?? [...(combat?.groups ?? [])].find(each => each.id === key) : null;
  if (!group || !isOurs(group) || !game.user.isGM) return;
  await renameGroup(group);
  redraw();
}

/** The marked combatants still in this combat. */
function markedCombatants(combat) {
  const marked = markedIn(combat);
  const found = [...marked].map(id => combat.combatants.get(id)).filter(Boolean);
  marked.clear();
  for (const each of found) marked.add(each.id);
  return found;
}

async function onCreateGroup() {
  const combat = viewedCombat();
  if (!combat || !game.user.isGM) return;
  const members = markedCombatants(combat);
  if (members.length < 2) return ui.notifications.warn(label("NeedTwo"));
  await createGroup(combat, members);
  marks.delete(combat.id);
  redraw();
}

async function onAdd() {
  const combat = viewedCombat();
  if (!combat || !game.user.isGM) return;
  const members = markedCombatants(combat);
  if (!members.length) return ui.notifications.warn(label("NeedOne"));
  const groups = (combat.groups?.contents ?? [...(combat.groups ?? [])]).filter(isOurs);
  if (!groups.length) return ui.notifications.warn(label("NoGroups"));
  const picked = await pickOption({
    title: label("PickTitle"),
    icon: "fa-layer-group",
    options: groups.map(group => ({
      value: group.id, label: group.name,
      detail: game.i18n.format(`${I18N}.InitiativeGroups.Members`, { count: membersOf(combat, group).length })
    })),
    confirm: label("PickConfirm")
  });
  const group = groups.find(each => each.id === picked);
  if (!group) return;
  await addToGroup(combat, members, group);
  marks.delete(combat.id);
  redraw();
}
