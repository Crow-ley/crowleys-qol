import { MODULE_ID } from "../constants.js";

// Extra rolls made from an activity's card after it was used: another ray, another dart, an orb's leap.

/**
 * Use an activity with no dialog. RSR's preUseActivity hook opens dnd5e's cast dialog for every
 * leveled spell, so keepQuiet() closes it again for uses marked here.
 */
export function useQuietly(activity, usage = {}, message = {}) {
  return activity.use({ ...usage, [MODULE_ID]: { quiet: true } }, { configure: false }, message);
}

/** dnd5e.preUseActivity handler. Registered on "ready", after every module's own "init" hooks. */
export function keepQuiet(activity, usage, dialog) {
  if (usage?.[MODULE_ID]?.quiet && dialog) dialog.configure = false;
}

/** Called from main.js during "init". */
export function initQuietUse() {
  Hooks.once("ready", () => Hooks.on("dnd5e.preUseActivity", keepQuiet));
}

/**
 * Roll attack and damage once (damage only for an activity with no attack), linked to the card by
 * system.origin. Uses the activity's own rollAttack and rollDamage, so nothing is spent and no
 * dialog opens. Alt gives advantage, Ctrl disadvantage.
 * `damage` is extra damage config, `flags` go on the new messages, `targets` replace the user's own. False when nothing was rolled.
 */
export async function rollFromCard(usage, { event, damage = {}, flags, targets } = {}) {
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
