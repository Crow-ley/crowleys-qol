/**
 * CARD ROLLS
 *
 * Extra rolls made from an activity's card after it was used: another ray
 * of Scorching Ray, another dart of Magic Missile, a Chromatic Orb leap.
 *
 * Each roll is made with the activity's own rollAttack / rollDamage, the
 * same functions dnd5e's Attack and Damage buttons call, so it spends
 * nothing (no spell slot, no uses). Setting system.origin to the card's
 * message id is how dnd5e links a roll to the card it came from, the same
 * way dnd5e links the first attack it rolls after a spell is cast. dnd5e
 * then shows the roll as a summary row on that card, and RSR shows it in its
 * own section there.
 */

/**
 * Roll attack and damage once (or damage only for an activity without an
 * attack), linked to the activity's card. No roll dialog is shown: Alt
 * gives advantage and Ctrl disadvantage, like dnd5e's own shortcuts.
 *
 * @param {ChatMessage} usage    The activity's card (a "usage" message).
 * @param {object} [options]
 * @param {Event} [options.event]   The click, read only for Alt and Ctrl.
 * @param {object} [options.damage] Extra damage configuration, like Cleave's
 *        `{ ability: "none" }`, which leaves the ability modifier off the damage.
 * @param {object} [options.flags]  Flags to put on the new attack and damage messages.
 * @returns {Promise<boolean>}   false if nothing was rolled (for example the activity is gone).
 */
export async function rollFromCard(usage, { event, damage = {}, flags } = {}) {
  // The scaled activity carries the spell slot level the spell was cast
  // with, so upcast damage (like Chromatic Orb's extra d8s) comes out right.
  const activity = usage.getAssociatedActivity?.({ scaled: true });
  if (!activity) return false;

  const message = { data: { system: { origin: usage.id } } };
  if (flags) message.data.flags = flags;
  const dialog = { configure: false };

  if (activity.type !== "attack") {
    const rolls = await activity.rollDamage({ ...damage }, dialog, message);
    return !!rolls?.length;
  }

  // The click event is never passed to dnd5e: it would take the card from
  // the clicked element, which may be a different message's summary row.
  const attackConfig = {
    advantage: !!event?.altKey,
    disadvantage: !!(event?.ctrlKey || event?.metaKey)
  };
  const attackRolls = await activity.rollAttack(attackConfig, dialog, message);
  const attack = attackRolls?.[0];
  if (!attack) return false;

  // No damage on a miss dnd5e already knows about (a single target with a known AC).
  if (attack.isFailure === true) return true;
  await activity.rollDamage({ ...damage, isCritical: attack.isCritical === true }, dialog, message);
  return true;
}
