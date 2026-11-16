import { MODULE_ID } from "../constants.js";
import { getRolls, isD20 } from "./rolls.js";
import { inheritDice } from "./damage-dice.js";

/**
 * DAMAGE BONUS HELPERS
 *
 * Shared by every button that adds to a weapon or attack damage roll:
 * Sneak Attack, Cunning Strike, Divine Smite, Hunter's Mark, Hex, Colossus
 * Slayer and Savage Attacker.
 */

/**
 * Roll extra damage dice, ready to add to the card with addRollToMessage().
 * Not saved here. The roll copies the damage roll's critical state, so dnd5e
 * doubles its dice on a crit with the same rules as the weapon.
 *
 * @param {string} formula            Like "3d6".
 * @param {object} [options]
 * @param {string} [options.type]     Damage type. Defaults to the damage roll's own type.
 * @param {string} [options.flavor]   Label for the dice in the breakdown.
 * @returns {Promise<Roll>}
 */
export async function rollExtraDamage(actor, message, rollIndex, formula, { type, flavor } = {}) {
  const baseRoll = getRolls(message)[rollIndex];
  type ??= baseRoll.options.type;

  // Bonus crit dice from features like Brutal Critical only belong on the weapon's roll.
  const critical = foundry.utils.deepClone(baseRoll.options.critical ?? {});
  delete critical.bonusDice;
  delete critical.bonusDamage;

  const DamageRoll = CONFIG.Dice.DamageRoll;
  const roll = new DamageRoll(formula, actor.getRollData(), {
    type,
    types: type ? [type] : [],
    properties: baseRoll.options.properties,
    isCritical: baseRoll.isCritical,
    critical
  });
  // 0.9.15: Great Weapon Fighting and the like reach these dice too
  inheritDice(message, roll);
  await roll.evaluate();
  if (flavor) for (const term of roll.terms) term.options.flavor ??= flavor;
  // No Dice So Nice call here: addRollToMessage() decides whether DSN shows it.
  return roll;
}

/**
 * The attack this damage roll belongs to, if dnd5e can tell us.
 * On dnd5e 6 the attack and damage are separate messages that share an
 * originating message (the item card). dnd5e's own "roll damage" button
 * uses the newest attack from that card the same way.
 * @returns {{ message: ChatMessage, roll: Roll }|null}
 */
export function attackFor(message) {
  const origin = message.getOriginatingMessage?.();
  if (!origin || origin === message) return null;
  const attack = origin.getAssociatedRolls?.("attack")?.at(-1);
  const roll = attack?.rolls?.find(isD20);
  return roll ? { message: attack, roll } : null;
}

/** Did the attack miss an AC dnd5e knew about? No damage bonus applies then. */
export function knownMiss(message) {
  return attackFor(message)?.roll.isFailure === true;
}

/** Is this damage from an attack roll (a weapon swing or a spell attack)? */
export function isAttackDamage(message) {
  return message.getAssociatedActivity?.()?.type === "attack" || !!attackFor(message);
}

/** The weapon this message's roll was made with (Unarmed Strike is a weapon in dnd5e), or null. */
export function weaponOf(message) {
  const item = message.getAssociatedItem?.();
  return item?.type === "weapon" ? item : null;
}

/** "Piercing" for "piercing", or "" when there is no type. */
export function damageTypeLabel(type) {
  const label = CONFIG.DND5E.damageTypes?.[type]?.label;
  return label ? game.i18n.localize(label) : "";
}

/** Is this creature bigger than `size` (a dnd5e size key like "lg")? */
export function sizeAbove(actor, size) {
  const order = Object.keys(CONFIG.DND5E.actorSizes ?? {});
  const mine = order.indexOf(actor?.system.traits?.size);
  const limit = order.indexOf(size);
  return mine !== -1 && limit !== -1 && mine > limit;
}

/**
 * Is this a melee weapon hit? Melee weapon types end in "M" (simpleM,
 * martialM). A thrown melee weapon is a ranged attack, which dnd5e records
 * as the attack mode on the attack message.
 */
export function isMeleeWeaponHit(message) {
  const weapon = weaponOf(message);
  if (!weapon) return false;
  const mode = attackFor(message)?.message?.system?.mode ?? "";
  if (mode === "ranged" || mode.startsWith("thrown")) return false;
  const type = weapon.system.type?.value ?? "";
  return type.endsWith("M") || weapon.identifier === "unarmed-strike";
}

/**
 * The creatures this damage is aimed at: the targets dnd5e saved on the
 * damage roll, or failing that the tokens this user targets now.
 * @returns {Actor[]}
 */
export function damageTargets(message) {
  const saved = (message.system?.targets ?? [])
    .map(target => fromUuidSync(target.token ?? "", { strict: false })?.actor ?? fromUuidSync(target.actor ?? "", { strict: false }))
    .filter(Boolean);
  if (saved.length) return saved;
  return [...(game.user.targets ?? [])].map(token => token.actor).filter(Boolean);
}

/** The spell (or item) with this identifier the actor concentrates on, if any. */
export function concentratingOn(actor, identifier) {
  for (const item of actor.concentration?.items ?? []) {
    if (item.identifier === identifier) return item;
  }
  return null;
}

/**
 * Does this target carry an effect with `status` that this caster put on it
 * with `item`? dnd5e marks effects applied from a concentration spell with
 * flags.dnd5e.dependentOn (the caster's concentration effect) and with
 * system.origin.activity (the activity on the caster's item).
 */
export function hasEffectFrom(target, status, actor, item) {
  const concentration = new Set([...(actor.concentration?.effects ?? [])].map(effect => effect.uuid));
  return target.effects.some(effect => {
    if (!effect.statuses?.has?.(status)) return false;
    if (concentration.has(effect.getFlag?.("dnd5e", "dependentOn"))) return true;
    const origin = effect.system?.origin?.activity ?? effect.origin ?? "";
    return !!item && origin.startsWith(item.uuid);
  });
}

/* -------------------------------------------- */
/*  Once per turn                               */
/* -------------------------------------------- */

/**
 * A key for the current turn of a combat this actor is fighting in, or null
 * when they aren't in one. "Once per turn" means anyone's turn, so a
 * reaction attack on an enemy's turn counts separately.
 *
 * Only a started combat with this actor as a combatant counts. Up to 0.3.1
 * any started combat did, so an encounter left running in the tracker (even
 * one not tied to any scene, which Foundry shows everywhere) locked these
 * abilities for characters who weren't in it.
 */
export function currentTurnKey(actor) {
  const combat = game.combats?.find(c => c.started && c.combatants?.some(combatant =>
    combatant.actor === actor || combatant.actor?.uuid === actor.uuid || combatant.actorId === actor.id));
  if (!combat) return null;
  return `${combat.id}.${combat.round}.${combat.turn}`;
}

/**
 * Has this actor already used the ability saved under `flag` this turn?
 * Always false outside combat.
 * @param {string} flag  Actor flag name under flags.crowleys-qol, like "sneakAttackTurn".
 */
export function usedThisTurn(actor, flag) {
  const key = currentTurnKey(actor);
  return !!key && actor.getFlag(MODULE_ID, flag) === key;
}

/** Remember that this actor used the ability saved under `flag` this turn. */
export async function markUsedThisTurn(actor, flag) {
  const key = currentTurnKey(actor);
  if (key) await actor.setFlag(MODULE_ID, flag, key);
}
