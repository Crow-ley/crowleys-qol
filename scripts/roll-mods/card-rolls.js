// Extra rolls made from an activity's card after it was used: another ray, another dart, an orb's leap.

/**
 * Roll attack and damage once (damage only for an activity with no attack), linked to the card by
 * system.origin. Uses the activity's own rollAttack and rollDamage, so nothing is spent and no
 * dialog opens. Alt gives advantage, Ctrl disadvantage.
 * `damage` is extra damage config, `flags` go on the new messages. False when nothing was rolled.
 */
export async function rollFromCard(usage, { event, damage = {}, flags } = {}) {
  // The scaled activity knows the slot level the spell was cast with
  const activity = usage.getAssociatedActivity?.({ scaled: true });
  if (!activity) return false;

  const message = { data: { system: { origin: usage.id } } };
  if (flags) message.data.flags = flags;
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
