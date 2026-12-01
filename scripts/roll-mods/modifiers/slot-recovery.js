import { I18N } from "../../constants.js";
import { setting, escape, guard } from "../../util.js";
import { changeSpent } from "../items.js";

// Arcane Recovery and Natural Recovery (1.1.4, How and Why 7zzg): the activity spends its use,
// then a picker restores the slots. One rule for both: half the class level, no slot of level 6+.

const FEATURES = [
  { identifier: "arcane-recovery", classId: "wizard", setting: "arcaneRecoveryEnabled" },
  { identifier: "natural-recovery", classId: "druid", setting: "naturalRecoveryEnabled" }
];
const MAX_LEVEL = 5;

/** The table row for either feature's slot-recovery activity. Natural Recovery's Cast Spell isn't one. */
export function recoveryOf(activity) {
  const item = activity?.item;
  const row = FEATURES.find(each => each.identifier === item?.system?.identifier);
  if (!row || activity.type !== "utility") return null;
  const name = activity.name ?? "";
  return activity.activation?.type === "shortRest" || (/recover/i.test(name) && !/cast/i.test(name)) ? row : null;
}

/** Levels of slots the feature may restore: half the class level, rounded up. */
export function recoveryBudget(actor, row) {
  const levels = Number(actor?.classes?.[row.classId]?.system?.levels) || 0;
  return Math.ceil(levels / 2);
}

/** Expended slots of level 1 to 5, as { level, used } with the number each level has spent. */
export function expendedSlots(actor) {
  const found = [];
  for (let level = 1; level <= MAX_LEVEL; level++) {
    const slot = actor?.system?.spells?.[`spell${level}`];
    const used = Math.max(0, (Number(slot?.max) || 0) - (Number(slot?.value) || 0));
    if (used > 0) found.push({ level, used });
  }
  return found;
}

/** The picked counts ({ level: count }) cleaned: whole numbers, levels 1 to 5, no more than expended. Null when empty or over budget. */
export function checkPick(picked, expended, budget) {
  const clean = {};
  let total = 0;
  for (const { level, used } of expended) {
    const count = Math.floor(Number(picked?.[level]) || 0);
    if (count < 0 || count > used) return null;
    if (count) clean[level] = count;
    total += count * level;
  }
  return total > 0 && total <= budget ? clean : null;
}

function warnRecovery(key, data = {}) {
  ui.notifications.warn(game.i18n.format(`${I18N}.SlotRecovery.${key}`, data));
}

/** The counts the player typed, keyed by level. */
function readCounts(form) {
  const counts = {};
  for (const input of form?.querySelectorAll?.("input[data-level]") ?? []) counts[input.dataset.level] = Number(input.value) || 0;
  return counts;
}

/** Keep the running total and the Recover button in step with the inputs. */
function wire(element, budget) {
  const inputs = [...element.querySelectorAll("input[data-level]")];
  const total = element.querySelector("[data-total]");
  const button = element.querySelector('button[data-action="recover"]');
  const update = () => {
    const sum = inputs.reduce((all, input) => all + (Number(input.dataset.level) * (Number(input.value) || 0)), 0);
    if (total) {
      total.textContent = String(sum);
      total.classList.toggle("crowleys-qol-over", sum > budget);
    }
    if (button) button.disabled = sum < 1 || sum > budget;
  };
  for (const input of inputs) input.addEventListener("input", update);
  update();
}

/** The picker: one number box per level with an expended slot. Returns { level: count } or null when cancelled. */
export async function pickSlots({ item, budget, expended }) {
  const rows = expended.map(({ level, used }) => `<label class="crowleys-qol-strike">
      <span>${escape(game.i18n.format(`${I18N}.SlotRecovery.Level`, { level }))}</span>
      <input type="number" class="crowleys-qol-slot-count" min="0" max="${used}" step="1" value="0" data-level="${level}">
      <span class="crowleys-qol-strike-cost">${escape(game.i18n.format(`${I18N}.SlotRecovery.Expended`, { count: used }))}</span>
    </label>`).join("");
  const intro = game.i18n.format(`${I18N}.SlotRecovery.Intro`, { budget, total: `<strong data-total>0</strong>` });
  const label = game.i18n.localize(`${I18N}.SlotRecovery.Confirm`);
  const picked = await foundry.applications.api.DialogV2.wait({
    window: { title: item.name, icon: "fa-solid fa-hand-sparkles" },
    content: `<p>${intro}</p><div class="crowleys-qol-strikes">${rows}</div>`,
    rejectClose: false,
    render: (event, dialog) => wire(dialog.element, budget),
    buttons: [
      { action: "recover", label, icon: "fa-solid fa-hand-sparkles", default: true, callback: (event, button) => readCounts(button.form) },
      { action: "cancel", label: game.i18n.localize(`${I18N}.Picker.Cancel`) }
    ]
  });
  return picked && typeof picked === "object" ? picked : null;
}

/** Give the use back after a cancelled pick, for each thing the activity consumes. */
async function refundUse(activity) {
  for (const target of activity.consumption?.targets ?? []) {
    const amount = Number(target.value) || 1;
    if (target.type === "itemUses" && (!target.target || target.target === activity.item.id)) await changeSpent(activity.item, -amount);
    else if (target.type === "activityUses" && activity.uses) {
      await activity.update({ "uses.spent": Math.max(0, (activity.uses.spent ?? 0) - amount) });
    }
  }
}

/** dnd5e.preUseActivity: nothing is spent when there is nothing to recover. */
function checkRecoveryUse(activity) {
  const row = recoveryOf(activity);
  if (!row || !setting(row.setting)) return;
  const actor = activity.item.actor;
  if (!recoveryBudget(actor, row)) {
    warnRecovery("NoLevels", { feature: activity.item.name });
    return false;
  }
  if (!expendedSlots(actor).length) {
    warnRecovery("NoSlots", { feature: activity.item.name });
    return false;
  }
}

/** dnd5e.postUseActivity: the use is spent, so pick the slots. A cancel gives the use back. */
async function onRecoveryUse(activity, config) {
  const row = recoveryOf(activity);
  if (!row || !setting(row.setting)) return;
  const item = activity.item;
  const actor = item.actor;
  if (!actor?.isOwner) return;
  const budget = recoveryBudget(actor, row);
  const expended = expendedSlots(actor);
  const refundable = config?.consume !== false;
  const picked = budget && expended.length ? checkPick(await pickSlots({ item, budget, expended }), expended, budget) : null;
  if (!picked) {
    if (refundable) await refundUse(activity);
    return;
  }
  const updates = {};
  for (const [level, count] of Object.entries(picked)) {
    const slot = actor.system.spells[`spell${level}`];
    updates[`system.spells.spell${level}.value`] = Math.min(slot.max, slot.value + count);
  }
  await actor.update(updates);
  const list = Object.entries(picked).map(([level, count]) => `${count} × ${game.i18n.format(`${I18N}.SlotRecovery.Level`, { level })}`).join(", ");
  await ChatMessage.implementation.create({
    content: game.i18n.format(`${I18N}.SlotRecovery.Done`, { actor: escape(actor.name), feature: escape(item.name), slots: escape(list) }),
    speaker: ChatMessage.implementation.getSpeaker({ actor })
  });
}

export function initSlotRecovery() {
  Hooks.on("dnd5e.preUseActivity", guard("checking slot recovery", checkRecoveryUse));
  Hooks.on("dnd5e.postUseActivity", guard("slot recovery", onRecoveryUse));
}
