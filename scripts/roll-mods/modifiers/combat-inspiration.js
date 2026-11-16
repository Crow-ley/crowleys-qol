import { MODULE_ID, I18N } from "../../constants.js";
import { getRolls, getUsedEntries, isAttackMessage, isDamageMessage, rulesVersion, rollBonus, addRollToMessage } from "../rolls.js";
import { normalizeDie } from "../dice.js";
import { reactorsAmongTargets, targetIndexesOf, changeTargetAC, cannotReact } from "../reactions.js";
import { isAttackDamage, knownMiss, weaponOf } from "../damage-bonus.js";
import { inspirationEffect, resolveDieFormula, knownDie } from "./bardic-inspiration.js";
import { attackVisibility, resultKnown, misses } from "./shield.js";

/**
 * COMBAT INSPIRATION (College of Valor bard, both rules) (0.9.17)
 *
 * A creature holding a Bardic Inspiration die from a Valor bard can spend it
 * in two more ways. The PHB item is description only.
 *   Defense: a reaction when an attack roll hits it (2014: when one is made
 *            against it). The die is rolled and added to its AC against that
 *            attack. A reaction button under the attack, like Shield; the GM
 *            side rolls the die, raises the saved AC and removes the effect.
 *   Offense: right after hitting with an attack roll (2014: a weapon damage
 *            roll). A button under the holder's own damage adds the die as a
 *            new roll of the hit's damage type, never doubled on a Critical
 *            Hit (the owner's choice), then removes the effect.
 *
 * The bard is found through the effect's origin. When it can't be found the
 * buttons still show (the owner's choice); they hide only when the bard is
 * known and has no Combat Inspiration. No undo for Defense: the die is spent.
 * See How and Why 7zc.
 */

/** The feature's identifier on the bard. */
const IDENTIFIER = "combat-inspiration";

/** Dice the GM side accepts from the player when the effect names none. */
const DICE = ["1d6", "1d8", "1d10", "1d12"];

/* -------------------------------------------- */
/*  Defense                                     */
/* -------------------------------------------- */

export const combatDefense = {
  id: "combatDefense",
  rollTypes: ["d20"],
  rules: ["modern", "legacy"],

  enabled() {
    return game.settings.get(MODULE_ID, "combatInspirationEnabled");
  },

  appliesTo(message) {
    return isAttackMessage(message) && (message.system?.targets?.length ?? 0) > 0;
  },

  findSources({ message, roll, user, used }) {
    const known = resultKnown(user);
    if (known && roll?.isCritical) return [];
    const sources = [];
    // The GM gets it on player characters too, as with Shield.
    for (const { actor, indexes } of reactorsAmongTargets(message, user, actor => !!combatDie(actor), { allForGM: true })) {
      if (alreadyDefended(actor, used)) continue;
      const effect = combatDie(actor);
      const targets = indexes.map(index => message.system.targets[index]).filter(target => Number.isFinite(target?.ac));
      if (!targets.length) continue;
      if (known && targets.every(target => misses(roll, target.ac))) continue;
      sources.push({
        actor,
        source: {
          uuid: effect.uuid,
          name: effect.name,
          img: effect.img,
          label: game.i18n.format(`${I18N}.CombatInspiration.DefenseUse`, {
            name: escape(effect.name), actor: escape(actor.name), ac: targets[0].ac
          })
        }
      });
    }
    return sources;
  },

  /** Player side: which die. Asks only when the effect and the bard name none. */
  async prepare({ actor, source }) {
    if (!game.users.activeGM) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.Socket.NoGM`));
      return null;
    }
    const formula = await resolveDieFormula(source, actor);
    return formula ? { formula } : null;
  },

  /** GM side: check again, roll the die, raise the AC, then remove the effect. */
  async apply({ message, actor, source, data }) {
    if (source.documentName !== "ActiveEffect" || source.uuid !== combatDie(actor)?.uuid) return false;
    if (cannotReact(actor) || alreadyDefended(actor, getUsedEntries(message))) return false;
    const picked = normalizeDie(data.formula);
    const formula = knownDie(source, actor) ?? (DICE.includes(picked) ? picked : null);
    if (!formula) return false;
    const indexes = targetIndexesOf(message, actor);
    if (!indexes.length) return false;

    const die = await rollBonus(formula, game.i18n.localize(`${I18N}.CombatInspiration.Flavor`));
    const entry = await changeTargetAC(message, indexes, die.total, {
      id: this.id,
      name: game.i18n.localize(`${I18N}.CombatInspiration.Name`),
      img: source.img,
      text: `+${die.total}`,
      rollType: "d20",
      actorUuid: actor.uuid,
      actorName: actor.name,
      formula,
      result: die.total
    });
    if (!entry) return false;
    // Spent after the attack is saved, so a failure never costs the die.
    await source.delete();
    return true;
  },

  usedTooltip(entry) {
    const change = entry.acChanges?.[0];
    const actor = entry.actorUuid ? fromUuidSync(entry.actorUuid, { strict: false }) : null;
    const showAC = game.user.isGM || !!actor?.isOwner || attackVisibility() === "all";
    const data = { actor: escape(entry.actorName ?? ""), formula: entry.formula, result: entry.result };
    if (showAC && change) return game.i18n.format(`${I18N}.CombatInspiration.DefenseUsed`, { ...data, before: change.before, after: change.after });
    return game.i18n.format(`${I18N}.CombatInspiration.DefenseUsedNoAC`, data);
  },

  refusedText() {
    return game.i18n.localize(`${I18N}.CombatInspiration.Refused`);
  }
};

/** Did this creature already use Defense on this attack? */
function alreadyDefended(actor, used) {
  return used.some(entry => entry.id === combatDefense.id && entry.actorUuid === actor.uuid);
}

/* -------------------------------------------- */
/*  Offense                                     */
/* -------------------------------------------- */

export const combatOffense = {
  id: "combatOffense",
  rollType: "damage",
  rules: ["modern", "legacy"],
  oncePerRoll: true,

  enabled() {
    return game.settings.get(MODULE_ID, "combatInspirationEnabled");
  },

  findSource(actor, { message }) {
    if (!isDamageMessage(message) || !isAttackDamage(message) || knownMiss(message)) return null;
    // 2014 says a weapon damage roll
    if (rulesVersion() === "legacy" && !weaponOf(message)) return null;
    if (!getRolls(message).some(roll => roll.options?.type && !isHealing(roll))) return null;
    const effect = combatDie(actor);
    if (!effect) return null;
    return {
      uuid: effect.uuid,
      name: game.i18n.localize(`${I18N}.CombatInspiration.Name`),
      img: effect.img,
      label: game.i18n.format(`${I18N}.CombatInspiration.OffenseUse`, { name: escape(effect.name) })
    };
  },

  async use({ message, actor, source: effect }) {
    const formula = await resolveDieFormula(effect, actor);
    if (!formula) return;
    const base = getRolls(message).find(roll => roll.options?.type && !isHealing(roll));
    const type = base?.options?.type;
    const flavor = game.i18n.localize(`${I18N}.CombatInspiration.Flavor`);
    // Not a critical roll, so dnd5e never doubles it
    const roll = new CONFIG.Dice.DamageRoll(formula, {}, {
      type, types: type ? [type] : [], properties: base?.options?.properties ?? []
    });
    await roll.evaluate();
    for (const term of roll.terms) term.options.flavor ??= flavor;
    await addRollToMessage(message, roll, {
      id: this.id,
      name: game.i18n.localize(`${I18N}.CombatInspiration.Name`),
      img: effect.img,
      text: `+${roll.total}`,
      formula,
      result: roll.total
    });
    // The die is spent once the damage is saved.
    await effect.delete();
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.CombatInspiration.OffenseUsed`, { formula: entry.formula, result: entry.result });
  }
};

/* -------------------------------------------- */
/*  Shared                                      */
/* -------------------------------------------- */

/**
 * The holder's Bardic Inspiration effect, when it can be spent this way: the
 * bard who gave it has Combat Inspiration, or the bard can't be found.
 * @returns {ActiveEffect|null}
 */
function combatDie(actor) {
  const effect = inspirationEffect(actor);
  if (!effect || effect.parent !== actor) return null;
  const bard = giverOf(effect);
  if (bard && !bard.identifiedItems?.get(IDENTIFIER)?.size) return null;
  return effect;
}

/**
 * The bard who gave the effect. dnd5e's effects tray records the bard's
 * activity in system.origin and the effect it copied in _stats; older
 * effects carry the bard's item in `origin`. Compendium uuids lead nowhere.
 * @returns {Actor|null}
 */
function giverOf(effect) {
  const origin = effect.system?.origin ?? {};
  const uuids = [origin.actor, origin.item, origin.activity, effect._stats?.duplicateSource, effect.origin];
  for (const uuid of uuids) {
    if (typeof uuid !== "string" || !uuid || uuid.startsWith("Compendium.")) continue;
    let doc = null;
    try {
      doc = fromUuidSync(uuid, { strict: false });
    } catch {
      doc = null;
    }
    const actor = doc?.documentName === "Actor" ? doc : (doc?.actor ?? doc?.parent?.actor ?? doc?.item?.actor ?? null);
    if (actor?.documentName === "Actor" && actor !== effect.parent) return actor;
  }
  return null;
}

/** Is this a healing or temporary hit point roll? */
function isHealing(roll) {
  const type = roll?.options?.type;
  return !!type && type in (CONFIG.DND5E.healingTypes ?? {});
}

/** Names go into labels, which Foundry draws as HTML. */
function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}
