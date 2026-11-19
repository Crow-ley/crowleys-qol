// Finding an actor's features and spending their uses.

/** The actor's item with this identifier, skipping the copies dnd5e keeps for an item's Cast activity. */
export function featureItem(actor, identifier) {
  for (const item of actor?.identifiedItems?.get(identifier) ?? []) {
    if (!item.getFlag("dnd5e", "cachedFor")) return item;
  }
  return null;
}

/**
 * The item a feature spends uses of, like Second Wind for Tactical Mind. The PHB feature's activity
 * has a consumption target naming it by item id, compendium UUID or identifier.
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

/** The item a concentration effect was begun for, from the item id dnd5e saves on the effect. */
export function concentrationItem(actor, effect) {
  return actor?.items?.get(effect?.getFlag?.("dnd5e", "item")?.id) ?? null;
}

/** That item's uuid, as dnd5e saves it on the effect and on regions it places (flags.dnd5e.item). */
export function concentrationItemUuid(effect) {
  return effect?.getFlag?.("dnd5e", "item")?.uuid ?? concentrationItem(effect?.parent, effect)?.uuid ?? null;
}

/** Does `item` carry an applied enchantment from a feature with this identifier? */
export function enchantedBy(item, identifier) {
  return !!item?.effects?.some(effect => {
    const applied = effect.isAppliedEnchantment ?? (effect.type === "enchantment" && effect.transfer);
    if (!applied || effect.disabled || !effect.origin) return false;
    return enchantmentSource(item, effect.origin)?.system?.identifier === identifier;
  });
}

/** The item behind an enchantment's origin, which dnd5e sets to the enchant activity's uuid. */
function enchantmentSource(item, origin) {
  const found = fromUuidSync(origin, { strict: false });
  const source = found?.item ?? (found?.documentName === "Item" ? found : null);
  if (source) return source;
  const id = origin.match(/Item\.([^.]+)/)?.[1];
  return id ? item.actor?.items?.get(id) ?? null : null;
}

/** Is the activity inside its level gate for this actor? Read by hand, since dnd5e 6.0 may lack `isHidden`. */
export function activityAvailable(activity, actor = activity?.actor) {
  const visibility = activity?.visibility;
  const { min = null, max = null } = visibility?.level ?? {};
  if (min === null && max === null) return true;
  const id = visibility.identifier;
  const level = id ? actor?.classes?.[id]?.system?.levels ?? 0 : actor?.system?.details?.level ?? 0;
  return level >= (min ?? -Infinity) && level <= (max ?? Infinity);
}

/** The effect an activity's effect profile points at, embedded or in a compendium, or null. */
export async function profileEffect(profile, item) {
  if (!profile) return null;
  if (profile.documentName === "ActiveEffect") return profile;
  try {
    if (typeof profile.getEffect === "function") return (await profile.getEffect()) ?? null;
    return (profile.uuid ? await fromUuid(profile.uuid) : item?.effects?.get(profile._id)) ?? null;
  } catch {
    return null;
  }
}

/** Add `amount` to an item's spent uses, kept between 0 and its max. */
export async function changeSpent(item, amount) {
  const { spent = 0, max = 0 } = item.system.uses;
  const value = Math.clamp(spent + amount, 0, Math.max(max, 0));
  await item.update({ "system.uses.spent": value });
}
