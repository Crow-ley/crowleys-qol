import { I18N } from "../../constants.js";
import { setting, escape, guard } from "../../util.js";
import { getRolls, getUsedEntries, addUsedEntry, updateUsedEntry, isAttackMessage, isD20, resultKnown, misses, rollsChanged, withRollLock, sourceOf } from "../rolls.js";
import { reactorsAmongTargets, targetIndexesOf, targetActor, nearestToken, inReach, rollerOf, cannotReact } from "../reactions.js";
import { changeSpent } from "../items.js";
import { sizeAbove } from "../damage-bonus.js";
import { isMelee } from "./parry.js";
import { recordedUse } from "../undo.js";
import { pushToken, pushBack, feet } from "./weapon-masteries.js";

// Repulsion Shield (Forge of the Artificer; How and Why 7zzy): when a Large or smaller creature within 5 ft
// hits the holder with a melee attack, a charge and the Reaction push it up to 15 ft straight away.

const SPACES = 3;
const text = (key, data = {}) => game.i18n.format(`${I18N}.RepulsionShield.${key}`, data);

/** The actor's shields. Tasha's infusion feat shares the identifier, so only equipment with charges counts. */
function shields(actor) {
  return [...(actor?.identifiedItems?.get("repulsion-shield") ?? [])].filter(item => item.type === "equipment" && item.system?.uses);
}

/** The held shield with a charge left. */
export function shieldOf(actor) {
  return shields(actor).find(item => item.system.equipped && (item.system.uses.value ?? 0) >= 1) ?? null;
}

/** The holder's token next to the attacker, or null. */
function besideAttacker(actor, attackerToken) {
  const near = attackerToken ? nearestToken(actor, attackerToken) : null;
  return near && inReach(near.feet, 5) ? near.token : null;
}

function hitsHolder(message, roll, actor) {
  return targetIndexesOf(message, actor).some(index => {
    const ac = message.system.targets[index]?.ac;
    return Number.isFinite(ac) && !misses(roll, ac);
  });
}

function repulsionUsedBy(message, actor) {
  return getUsedEntries(message).some(entry => entry.id === repulsionShield.id && entry.actorUuid === actor.uuid);
}

/** GM side, for a click and for the automatic setting. False when nothing moved, so the charge stays. */
async function repel(message, actor) {
  if (!setting("repulsionShieldEnabled") || !isAttackMessage(message) || !isMelee(message)) return false;
  const roll = getRolls(message).find(isD20);
  const attacker = rollerOf(message);
  if (!roll || !attacker.token || !attacker.actor || attacker.actor === actor) return false;
  const shield = shieldOf(actor);
  if (!shield || cannotReact(actor) || sizeAbove(attacker.actor, "lg") || repulsionUsedBy(message, actor)) return false;
  if (!hitsHolder(message, roll, actor)) return false;
  const holder = besideAttacker(actor, attacker.token);
  if (!holder) return false;

  const pushed = await pushToken(holder, attacker.token, SPACES);
  if (!pushed?.spaces) return false;
  await addUsedEntry(message, {
    id: repulsionShield.id, name: shield.name, img: shield.img, text: feet(pushed.spaces * 5), rollType: "d20",
    actorUuid: actor.uuid, actorName: actor.name, target: attacker.token.name,
    pushed: { token: attacker.token.uuid, from: pushed.from, spaces: pushed.spaces }, refundable: true
  });
  // Spent after the push is saved
  await changeSpent(shield, 1);
  return true;
}

export const repulsionShield = {
  id: "repulsionShield",
  rollTypes: ["d20"],
  rules: ["modern", "legacy"],
  enabled: () => setting("repulsionShieldEnabled"),

  appliesTo(message) {
    return isAttackMessage(message) && (message.system?.targets?.length ?? 0) > 0 && isMelee(message);
  },

  findSources({ message, roll, user, used }) {
    const attacker = rollerOf(message);
    if (!attacker.token || !attacker.actor || sizeAbove(attacker.actor, "lg")) return [];
    const known = resultKnown(user);
    const sources = [];
    for (const { actor, indexes } of reactorsAmongTargets(message, user, actor => !!shieldOf(actor))) {
      if (actor === attacker.actor || used.some(entry => entry.id === this.id && entry.actorUuid === actor.uuid)) continue;
      const targets = indexes.map(index => message.system.targets[index]);
      if (known && targets.every(target => !Number.isFinite(target?.ac) || misses(roll, target.ac))) continue;
      if (!besideAttacker(actor, attacker.token)) continue;
      const shield = shieldOf(actor);
      const label = text("Use", { name: escape(shield.name), actor: escape(actor.name), attacker: escape(attacker.token.name), uses: shield.system.uses.value });
      sources.push({ actor, source: sourceOf(shield, label, { uses: shield.system.uses.value }) });
    }
    return sources;
  },

  async apply({ message, actor, source }) {
    const shield = shieldOf(actor);
    if (!shield || shield.uuid !== source.uuid) return false;
    return repel(message, actor);
  },

  /** GM side: back to the spot the push saved, and the charge comes back. */
  async undo({ message, entryIndex, entry, actor }) {
    // The entry sits on the attacker's message, so it must name this attack's attacker and a targeted holder
    if (!entry.pushed?.spaces || entry.pushed.token !== rollerOf(message).token?.uuid || !targetIndexesOf(message, actor).length) return false;
    if (!(await pushBack(entry.pushed.token, entry.pushed.from))) return false;
    await updateUsedEntry(message, entryIndex, { refunded: true });
    // Found on the actor again, never from the entry, which the attacker's player can edit
    const shield = shields(actor)[0];
    if (shield && (shield.system.uses.spent ?? 0) > 0) await changeSpent(shield, -1);
    return true;
  },

  usedTooltip(entry) {
    const data = { name: escape(entry.name), actor: escape(entry.actorName ?? ""), target: escape(entry.target ?? ""), distance: (entry.pushed?.spaces ?? 0) * 5 };
    return text(entry.refunded ? "Undone" : "Used", data);
  },

  refundTooltip(entry) {
    return text("Undo", { name: escape(entry.name), target: escape(entry.target ?? "") });
  },

  refusedText(source) {
    return text("Refused", { name: escape(source.name) });
  }
};

/** The active GM's browser pushes without the click (setting repulsionShieldAutomatic). */
async function onRepulsionAttack(message) {
  if (!game.users.activeGM?.isSelf || !setting("repulsionShieldEnabled") || !setting("repulsionShieldAutomatic")) return;
  if (!isAttackMessage(message) || !isMelee(message)) return;
  const holders = new Set((message.system?.targets ?? []).map(targetActor).filter(actor => !!shieldOf(actor)));
  for (const actor of holders) {
    // The same lock as a click on the button
    await withRollLock(`reaction.${message.id}`, () => recordedUse(message, () => repel(message, actor), { actor }));
  }
}

/** Called from main.js during "init". */
export function initRepulsionShield() {
  Hooks.on("createChatMessage", guard("Repulsion Shield: automatic", onRepulsionAttack));
  Hooks.on("updateChatMessage", guard("Repulsion Shield: automatic", (message, changes) => {
    if (rollsChanged(changes)) return onRepulsionAttack(message);
  }));
}
