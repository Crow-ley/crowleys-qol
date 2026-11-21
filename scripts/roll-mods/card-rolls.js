import { MODULE_ID } from "../constants.js";

// Using activities without dialogs, and extra rolls from a card that was already used.

/** Use an activity with no dialog. RSR reopens the cast dialog for leveled spells, so keepQuiet() closes it. */
export function useQuietly(activity, usage = {}, message = {}) {
  return activity.use({ ...usage, [MODULE_ID]: { quiet: true } }, { configure: false }, message);
}

/** Usage that spends nothing, places no area and begins no concentration. */
export function freeUse() {
  return { consume: false, create: { measuredTemplate: false }, concentration: { begin: false } };
}

// Registered on "ready" so it runs after RSR's own init-time hook
export function keepQuiet(activity, usage, dialog) {
  if (usage?.[MODULE_ID]?.quiet && dialog) dialog.configure = false;
}

export function initQuietUse() {
  Hooks.once("ready", () => Hooks.on("dnd5e.preUseActivity", keepQuiet));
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

  // No damage on a miss against a known AC
  if (attack.isFailure === true) return true;
  await activity.rollDamage({ ...damage, isCritical: attack.isCritical === true }, dialog, message);
  return true;
}
