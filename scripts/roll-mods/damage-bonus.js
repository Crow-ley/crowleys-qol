import { MODULE_ID } from "../constants.js";
import { getRolls, isD20, misses, rollTarget, resultKnown, isDamageMessage, getUsedEntries, rollsChanged } from "./rolls.js";
import { setting, guard } from "../util.js";
import { tokenDocument, userTargets, oneTarget } from "./distance.js";
import { inheritDice, inheritFeatureResist } from "./damage-dice.js";
import { sharesTurn } from "./initiative-groups.js";
import { recordedUse } from "./undo.js";

// Shared by every button that adds to a weapon or attack damage roll.

/** Extra dice with the damage roll's type and critical state, for addRollToMessage(). */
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
  inheritFeatureResist(actor, roll);
  await roll.evaluate();
  if (flavor) for (const term of roll.terms) term.options.flavor ??= flavor;
  // No Dice So Nice call: addRollToMessage() decides whether it shows
  return roll;
}

/** The attack behind this damage roll: the newest one from the same card made before it. { message, roll }, or null. */
export function attackFor(message) {
  const origin = message.getOriginatingMessage?.();
  if (!origin || origin === message) return null;
  const attacks = origin.getAssociatedRolls?.("attack") ?? [];
  // Extra Attack and Flurry roll several attacks from one card
  const before = Number.isFinite(message.timestamp)
    ? attacks.filter(each => !Number.isFinite(each.timestamp) || each.timestamp <= message.timestamp)
    : attacks;
  const attack = (before.length ? before : attacks).at(-1);
  const roll = attack?.rolls?.find(isD20);
  return roll ? { message: attack, roll } : null;
}

/** Did this attack roll miss an AC dnd5e knew about? dnd5e's own test, so a natural 20 hits. */
function attackMissed(roll) {
  const ac = rollTarget(roll);
  return ac !== null && misses(roll, ac);
}

/** Did the attack behind this damage miss an AC dnd5e knew about, as `user` can see? Hidden results count as hits, so buttons give nothing away. */
export function knownMiss(message, user = game.user) {
  if (user && !resultKnown(user)) return false;
  const found = attackFor(message);
  if (!found?.roll) return false;
  return attackMissed(found.roll) || divertedHit(found.message);
}

/** A Critical Hit a duplicate took: changeTargetAC() blanked the saved AC, which dnd5e reads as a miss. */
function divertedHit(attack) {
  return getUsedEntries(attack).some(entry => !entry.refunded && entry.acChanges?.some(change => change.after === null));
}

/** attackMissed() for a miss this user can see. */
export function seenMiss(roll, user = game.user) {
  return !!roll && resultKnown(user) && attackMissed(roll);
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
  // Graze's card is a damage message of the weapon too, but it isn't a hit
  if (!weapon || message.getFlag?.(MODULE_ID, "mastery") === "graze") return false;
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

/** Does the target carry this caster's `status` effect from `item`? Matched by dependentOn or origin. */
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

/**
 * The started combat this actor fights in, or undefined. One left running for others doesn't count.
 * In two of them, the one where it is acting, then the active one (test pass 1.4.0, N4).
 */
function combatOf(actor) {
  const combats = game.combats?.filter(c => c.started && c.combatants?.some(combatant =>
    combatant.actor === actor || combatant.actor?.uuid === actor.uuid || (!actor.isToken && combatant.actorId === actor.id))) ?? [];
  return combats.find(c => acting(c, actor)) ?? combats.find(c => c.active) ?? combats[0];
}

function acting(combat, actor) {
  const current = combat.combatant?.actor;
  return current === actor || current?.uuid === actor.uuid || sharesTurn(combat, actor);
}

/** Outside combat always. In combat, only on the actor's own turn, or its initiative group's (0.11.0). */
export function ownTurn(actor) {
  const combat = combatOf(actor);
  return !combat || acting(combat, actor);
}

export function inFirstRound(actor) {
  return combatOf(actor)?.round === 1;
}

/** A key for the current turn of the actor's combat, or null outside one. Any creature's turn counts. */
export function currentTurnKey(actor) {
  const combat = combatOf(actor);
  // The acting combatant's id, since the turn index moves when the tracker changes mid-turn
  return combat ? `${combat.id}.${combat.round}.${combat.combatant?.id ?? combat.turn}` : null;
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

/** With the setting on, the damage roller's own browser clicks `button` itself whenever it would show. Called during "init". */
export function autoUseOnDamage(button, key) {
  const started = new Set();
  const run = guard(`${button.id}: automatic`, async message => {
    if (!setting(key) || !button.enabled() || !isDamageMessage(message) || message.author?.id !== game.user.id) return;
    const actor = ChatMessage.getSpeakerActor(message.speaker);
    if (!actor?.isOwner || started.has(message.id) || getUsedEntries(message).some(entry => entry.id === button.id)) return;
    const source = button.findSource(actor, { message, roll: getRolls(message)[0], rollIndex: 0 });
    if (!source) return;
    started.add(message.id);
    // Recorded like a click, so the automatic use has an undo too
    await recordedUse(message, () => button.use({ message, rollIndex: 0, actor, source }), { modifier: button, source });
  });
  Hooks.on("createChatMessage", run);
  // RSR adds damage to a card after it is created
  Hooks.on("updateChatMessage", (message, changes) => {
    if (rollsChanged(changes)) run(message);
  });
}
