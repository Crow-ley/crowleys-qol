/**
 * ITEM HELPERS
 *
 * Several class features spend a use of a different feature: Tactical Mind
 * spends Second Wind, Peerless Skill spends Bardic Inspiration and Precision
 * Attack spends a Superiority Die from Combat Superiority. These two helpers
 * find that other item and change its spent uses.
 */

/**
 * Find the item a feature spends uses of.
 *
 * The Player's Handbook features have an activity whose consumption target
 * points at the other item. The target can be an item id, a compendium UUID,
 * or an identifier, so try each. If nothing matches, fall back to looking the
 * item up by its identifier.
 *
 * @param {Actor} actor
 * @param {Item} feature              The feature that spends the uses.
 * @param {string} fallbackIdentifier Identifier of the item to use when the
 *                                    feature doesn't point at one, like "second-wind".
 * @returns {Item|null}
 */
export function findLinkedItem(actor, feature, fallbackIdentifier) {
  for (const activity of feature.system.activities ?? []) {
    for (const target of activity.consumption?.targets ?? []) {
      if (target.type !== "itemUses" || !target.target) continue;
      const id = target.target;
      const item = actor.items.get(id)
        ?? (id.includes(".") ? actor.sourcedItems?.get(id)?.first() : null)
        ?? actor.identifiedItems?.get(id)?.first();
      if (item?.system.uses) return item;
    }
  }
  return actor.identifiedItems?.get(fallbackIdentifier)?.first() ?? null;
}

/**
 * Does `item` carry an active enchantment from a feature with this identifier?
 * dnd5e sets an applied enchantment's `origin` to the enchant activity's uuid (0.9.13).
 */
export function enchantedBy(item, identifier) {
  return !!item?.effects?.some(effect => {
    const applied = effect.isAppliedEnchantment ?? (effect.type === "enchantment" && effect.transfer);
    if (!applied || effect.disabled || !effect.origin) return false;
    return enchantmentSource(item, effect.origin)?.system?.identifier === identifier;
  });
}

/** The item behind an enchant activity uuid, or the actor's item with that id. */
function enchantmentSource(item, origin) {
  const found = fromUuidSync(origin, { strict: false });
  const source = found?.item ?? (found?.documentName === "Item" ? found : null);
  if (source) return source;
  const id = origin.match(/Item\.([^.]+)/)?.[1];
  return id ? item.actor?.items?.get(id) ?? null : null;
}

/** Add `amount` to an item's spent uses, kept between 0 and its max. */
export async function changeSpent(item, amount) {
  const { spent = 0, max = 0 } = item.system.uses;
  const value = Math.clamp(spent + amount, 0, Math.max(max, 0));
  await item.update({ "system.uses.spent": value });
}
