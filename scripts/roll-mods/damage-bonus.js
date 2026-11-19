import { MODULE_ID } from "../constants.js";
import { getRolls, isD20 } from "./rolls.js";
import { tokenDocument, userTargets, oneTarget } from "./distance.js";
import { inheritDice } from "./damage-dice.js";
import { sharesTurn } from "./initiative-groups.js";

// Shared by every button that adds to a weapon or attack damage roll.

/**
 * Roll extra damage dice, ready for addRollToMessage(). The roll copies the damage roll's critical
 * state, so dnd5e doubles its dice on a crit. `type` defaults to the damage roll's own type.
 */
export async function rollExtraDamage(actor, message, rollIndex, formula, { type, flavor } = {}) {
  const baseRoll = getRolls(message)[rollIndex];
  type ??= baseRoll.options.type;

  // Bonus crit dice like Brutal Critical belong on the weapon's roll only
  const critical = foundry.utils.deepClone(baseRoll.options.critical ?? {});
  delete critical.bonusDice;
  delete critical.bonusDamage;

  const roll = new CONFIG.Dice.DamageRoll(formula, actor.getRollData(), {
    type,
    types: type ? [type] : [],
    properties: baseRoll.options.properties,
    isCritical: baseRoll.isCritical,
    critical
  });
  // Great Weapon Fighting and the like reach these dice too
  inheritDice(message, roll);
  await roll.evaluate();
  if (flavor) for (const term of roll.terms) term.options.flavor ??= flavor;
  // No Dice So Nice call: addRollToMessage() decides whether it shows
  return roll;
}

/** The newest attack from the same item card as this damage roll: { message, roll }, or null. */
export function attackFor(message) {
  const origin = message.getOriginatingMessage?.();
  if (!origin || origin === message) return null;
  const attack = origin.getAssociatedRolls?.("attack")?.at(-1);
  const roll = attack?.rolls?.find(isD20);
  return roll ? { message: attack, roll } : null;
}

/** Did the attack miss an AC dnd5e knew about? */
export function knownMiss(message) {
  return attackFor(message)?.roll.isFailure === true;
}

/** Is this damage from an attack roll (a weapon swing or a spell attack)? */
export function isAttackDamage(message) {
  return message.getAssociatedActivity?.()?.type === "attack" || !!attackFor(message);
}

/** The weapon this message's roll was made with, or null. Unarmed Strike is a weapon in dnd5e. */
export function weaponOf(message) {
  const item = message.getAssociatedItem?.();
  return item?.type === "weapon" ? item : null;
}

/** "Piercing" for "piercing", or "" with no type. */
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

/** A melee weapon hit: a simpleM or martialM weapon or Unarmed Strike, not thrown. */
export function isMeleeWeaponHit(message) {
  const weapon = weaponOf(message);
  if (!weapon) return false;
  const mode = attackFor(message)?.message?.system?.mode ?? "";
  if (mode === "ranged" || mode.startsWith("thrown")) return false;
  const type = weapon.system.type?.value ?? "";
  return type.endsWith("M") || weapon.identifier === "unarmed-strike";
}

/** The actors this damage is aimed at: the targets saved on the roll, else this user's targets. */
export function damageTargets(message) {
  const saved = (message.system?.targets ?? [])
    .map(target => fromUuidSync(target.token ?? "", { strict: false })?.actor ?? fromUuidSync(target.actor ?? "", { strict: false }))
    .filter(Boolean);
  if (saved.length) return saved;
  return userTargets().map(token => token.actor).filter(Boolean);
}

/** The token hit: the first target saved on the roll, else the one targeted now. */
export function struckToken(message) {
  return (message.system?.targets ?? []).map(target => tokenDocument(target.token)).find(Boolean) ?? oneTarget();
}

/** The spell with this identifier the actor concentrates on, if any. */
export function concentratingOn(actor, identifier) {
  for (const item of actor.concentration?.items ?? []) {
    if (item.identifier === identifier) return item;
  }
  return null;
}

/**
 * Does this target carry an effect with `status` that this caster put on it with `item`? dnd5e marks
 * such effects with flags.dnd5e.dependentOn (the concentration effect) and system.origin.activity.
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
/*  Turns                                       */
/* -------------------------------------------- */

/** The started combat this actor fights in, or undefined. One left running for others doesn't count. */
function combatOf(actor) {
  return game.combats?.find(c => c.started && c.combatants?.some(combatant =>
    combatant.actor === actor || combatant.actor?.uuid === actor.uuid || combatant.actorId === actor.id));
}

/** Outside combat always. In combat, only on the actor's own turn, or its initiative group's (0.11.0). */
export function ownTurn(actor) {
  const combat = combatOf(actor);
  const current = combat?.combatant?.actor;
  return !combat || current === actor || current?.uuid === actor.uuid || sharesTurn(combat, actor);
}

/** A key for the current turn of the actor's combat, or null outside one. Any creature's turn counts. */
export function currentTurnKey(actor) {
  const combat = combatOf(actor);
  return combat ? `${combat.id}.${combat.round}.${combat.turn}` : null;
}

/** Has the actor used the ability saved under this actor flag this turn? Always false outside combat. */
export function usedThisTurn(actor, flag) {
  const key = currentTurnKey(actor);
  return !!key && actor.getFlag(MODULE_ID, flag) === key;
}

export async function markUsedThisTurn(actor, flag) {
  const key = currentTurnKey(actor);
  if (key) await actor.setFlag(MODULE_ID, flag, key);
}
