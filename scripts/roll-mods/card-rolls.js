import { MODULE_ID } from "../constants.js";
import { misses, rollTarget, resultKnown } from "./rolls.js";

// Using activities without dialogs, and extra rolls from a card that was already used.

/** Use an activity with no dialog. RSR reopens the cast dialog for leveled spells, so keepQuiet() closes it. */
export function useQuietly(activity, usage = {}, message = {}, { noRolls = false } = {}) {
  return activity.use({ ...usage, [MODULE_ID]: { quiet: true, noRolls } }, { configure: false }, message);
}

/** Usage that spends nothing, places no area, begins no concentration and rolls nothing by itself. */
export function freeUse() {
  // dnd5e would open its own attack or damage roll after posting the card
  return { consume: false, create: { measuredTemplate: false }, concentration: { begin: false }, subsequentActions: false };
}

/** Did RSR quick-roll this card? Its rolls land after activity.use() returns. */
export function quickRolled(card) {
  return !!card?.getFlag?.("rsreforged", "quickRoll");
}

// Registered on "ready" so it runs after RSR's own init-time hook
export function keepQuiet(activity, usage, dialog, message) {
  const quiet = usage?.[MODULE_ID];
  if (quiet?.quiet && dialog) dialog.configure = false;
  // noRolls: a save card whose damage already went into the hit
  if (quiet?.noRolls) noAutoRolls(usage, message);
}

/** In dnd5e.preUseActivity, after RSR's: the card rolls nothing by itself. RSR reads its own card flag, not subsequentActions. */
export function noAutoRolls(usage, message) {
  if (usage) usage.subsequentActions = false;
  const rsr = message?.data?.flags?.rsreforged;
  if (rsr?.quickRoll) rsr.quickRoll = false;
}

// Activities whose next attack spends no ammunition: id -> expiry time. RSR rolls after activity.use() returns.
const FREE_AMMO = new Map();

/** The next attack from this activity uses no ammunition (a ricochet). Clears itself after 15 seconds. */
export function spendNoAmmo(activity) {
  FREE_AMMO.set(activity.uuid, Date.now() + 15000);
}

export function stopSpendingNoAmmo(activity) {
  FREE_AMMO.delete(activity.uuid);
}

/** dnd5e.rollAttackV2: dnd5e commits `ammoUpdate` after this hook, so put the quantity back. */
export function onFreeAmmo(rolls, { subject, ammoUpdate } = {}) {
  const until = FREE_AMMO.get(subject?.uuid);
  if (until === undefined) return;
  FREE_AMMO.delete(subject.uuid);
  if (!ammoUpdate || until < Date.now()) return;
  const spent = subject.actor?.items.get(ammoUpdate.id);
  if (!spent) return;
  ammoUpdate.quantity = spent.system.quantity;
  ammoUpdate.destroy = false;
}

export function initQuietUse() {
  Hooks.once("ready", () => Hooks.on("dnd5e.preUseActivity", keepQuiet));
  Hooks.on("dnd5e.rollAttackV2", onFreeAmmo);
}

/** Another attack and damage linked to the card, spending nothing. Alt advantage, Ctrl disadvantage. */
export async function rollFromCard(usage, { event, attackConfig: extra = {}, damage = {}, flags, targets } = {}) {
  // The scaled activity knows the slot level the spell was cast with
  const activity = usage.getAssociatedActivity?.({ scaled: true });
  if (!activity) return false;

  const message = { data: { system: { origin: usage.id } } };
  if (flags) message.data.flags = flags;
  if (targets) message.data.system.targets = targets;
  const dialog = { configure: false };

  if (activity.type !== "attack") {
    const rolls = await activity.rollDamage({ ...damage }, dialog, message);
    return !!rolls?.length;
  }

  // Never pass the click event to dnd5e: it would read the card from the clicked element
  const attackConfig = {
    ...extra,
    advantage: !!event?.altKey,
    disadvantage: !!(event?.ctrlKey || event?.metaKey)
  };
  const attackRolls = await activity.rollAttack(attackConfig, dialog, message);
  const attack = attackRolls?.[0];
  if (!attack) return false;

  // No damage on a miss this user can see, by dnd5e's own test (a natural 20 hits). Hidden results always roll it.
  const ac = rollTarget(attack);
  if (ac !== null && resultKnown() && misses(attack, ac)) return true;
  await activity.rollDamage({ ...damage, isCritical: attack.isCritical === true }, dialog, message);
  return true;
}
