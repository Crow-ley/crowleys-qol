import { MODULE_ID, I18N } from "../constants.js";
import { rollTarget, rulesVersion } from "./rolls.js";
import { gapIn, withinFeet } from "./distance.js";
import { ac5eReasons, consumeOnce, initAc5eFlags } from "./ac5e-flags.js";
import { potentReasons } from "./modifiers/potent-spellcasting.js";
import { damageDiceReasons } from "./damage-dice.js";
import { MARK_RULES, DECLARED_RULES, AIMED_RULES, BRUTAL_RULES, STUNNING_RULES, CRITICAL_RULES, addMarkReasons, useUpMarks, initMarks } from "./marks.js";
import { declaredOffers, spendOffers } from "./modifiers/declared-reactions.js";
import { recklessReasons, asksReckless, onRecklessRoll } from "./modifiers/reckless-attack.js";
import { onStudiedRoll } from "./modifiers/aimed-attacks.js";
import { brutalReasons, asksBrutal, linkBrutal } from "./modifiers/brutal-strike.js";

/**
 * ADVANTAGE ENGINE (0.6.0)
 *
 * Gives d20 rolls the advantage or disadvantage the rules call for, in the
 * cases dnd5e 6 leaves out. dnd5e already handles the roller's own
 * conditions on ability checks and saves (Poisoned checks, Restrained Dex
 * saves, Dodging) and Active Effects that grant advantage. It never looks at
 * the target of an attack, and it defines "disadvantage on attack rolls" for
 * Poisoned and legacy Exhaustion without ever reading it.
 *
 * How it works:
 *   1. Before any d20 roll, dnd5e calls the "dnd5e.preRollD20TestV2" hook
 *      with the roll's settings. We work out the reasons that apply (the
 *      attacker is Blinded, the target is Restrained, ...) and set the
 *      roll's own advantage/disadvantage options. dnd5e then turns those
 *      into advantage, disadvantage, or a normal roll when both apply.
 *   2. The reasons are stored in roll.options["crowleys-qol"]. Roll options
 *      are saved with the chat message, so the card can show them later.
 *   3. The roll dialog shows each reason as a chip. Clicking one turns it
 *      off for this roll (the rules have exceptions the module can't see,
 *      like "while the source of fear is in sight").
 *   4. The chat card shows the reasons as small chips under the roll.
 *
 * Ready Set Roll's quick rolls skip the dialog but still call the same
 * hook, so the reasons apply there too. Only the dialog chips are missing.
 *
 * Saving throws: a Paralyzed, Stunned, Unconscious or Petrified creature
 * fails Strength and Dexterity saves. dnd5e has no such idea, so the save
 * is rolled as normal and its total is then set to one below the DC, which
 * makes dnd5e (and its damage tray) treat it as failed.
 *
 * Distance rules (0.7.0) measure between the attacker's token and the one
 * target with distance.js: a Prone target close or far, long range and out
 * of range, an enemy next to a ranged attacker, and the automatic Critical
 * Hit on a Paralyzed or Unconscious creature within 5 feet. Dodging and
 * Hiding read dnd5e's own statuses of those names.
 *
 * AC5E flags (0.8.0, ac5e-flags.js) add reasons from effects made for
 * Automated Conditions 5e: advantage, disadvantage, a bonus formula added to
 * the roll as an extra part, and a lower critical threshold. Damage rolls
 * get the bonus too, through dnd5e.preRollDamageV2.
 *
 * Aura of Protection (0.8.3) adds a paladin's Charisma modifier to the saves
 * of allies within 10 feet (30 from level 18) as a bonus part, the same way.
 * dnd5e's item only gives the paladin their own bonus.
 */

const ADVANTAGE = 1;
const DISADVANTAGE = -1;

/** Every condition rule, in the order the setting lists them. */
export const CONDITION_RULES = [
  "blinded", "frightened", "grappled", "invisible", "poisoned", "prone", "restrained",
  "paralyzed", "petrified", "stunned", "unconscious", "exhaustion", "encumbered",
  // 0.7.0
  "dodging", "hiding", "proneDistance", "autoCrit", "longRange", "nearbyFoe",
  // 0.9.7
  "sharpshooter", "packTactics",
  // 0.9.8, marks that spells leave (marks.js)
  ...MARK_RULES,
  // 0.9.9, Protection, Warding Flare and Shadowy Dodge
  ...DECLARED_RULES,
  // 0.9.10, Reckless Attack, Steady Aim and Studied Attacks
  ...AIMED_RULES,
  // 0.9.11, Staggering and Sundering Blow
  ...BRUTAL_RULES,
  // 0.9.12, Stunning Strike on a success
  ...STUNNING_RULES,
  // 0.9.16, Crusher and Slasher on a Critical Hit
  ...CRITICAL_RULES
];

/** Rules added in 0.7.0. settings.js ticks them once in worlds with an older saved list. */
export const DISTANCE_RULES = ["dodging", "hiding", "proneDistance", "autoCrit", "longRange", "nearbyFoe"];

/** Rules added in 0.9.7, ticked once the same way. */
export const FEAT_RULES = ["sharpshooter", "packTactics"];

/** An attack within 5 feet of a creature with one of these is a Critical Hit if it hits. */
const AUTO_CRIT = ["paralyzed", "unconscious"];

/** A creature with one of these fails Strength and Dexterity saves. */
const AUTO_FAIL = ["paralyzed", "petrified", "stunned", "unconscious"];

/** Attacks against a creature with one of these have advantage. */
const TARGET_ADVANTAGE = ["blinded", "paralyzed", "petrified", "restrained", "stunned", "unconscious"];

/** CSS classes. */
const CHIP = "crowleys-qol-chip";
const DIALOG_ROW = "crowleys-qol-dialog-chips";
const CARD_ROW = "crowleys-qol-card-chips";

/* -------------------------------------------- */
/*  Settings and small helpers                  */
/* -------------------------------------------- */

/** Is this condition rule ticked in the "Condition Rules" setting? */
function ruleOn(key) {
  return new Set(game.settings.get(MODULE_ID, "conditionRules") ?? []).has(key);
}

/** Is this mastery ticked in the "Weapon Mastery Buttons" setting? */
function masteryOn(key) {
  return new Set(game.settings.get(MODULE_ID, "masteries") ?? []).has(key);
}

/**
 * Does the actor have this condition? Same rules as dnd5e's own
 * hasConditionEffect: a condition the actor is immune to never counts, and
 * "exhaustion-3" means Exhaustion level 3 or higher.
 */
function has(actor, status) {
  if (!actor) return false;
  const [id, level] = status.split("-");
  if (actor.system.traits?.ci?.value?.has?.(id)) return false;
  if (level) return Number(level) <= (actor.system.conditions?.[id] ?? actor.system.attributes?.[id] ?? 0);
  return actor.statuses?.has(id) ?? false;
}

/**
 * "Restrained" for "restrained", from dnd5e's own list of conditions.
 * Dodging and Hiding are dnd5e statuses, not conditions, so they come from
 * its list of status effects instead.
 */
function conditionName(status) {
  const [id, level] = status.split("-");
  const config = CONFIG.DND5E.conditionTypes?.[id] ?? CONFIG.DND5E.statusEffects?.[id];
  const name = config ? game.i18n.localize(config.name ?? config.label ?? id) : id;
  return level ? `${name} ${level}` : name;
}

/** The rule key a status belongs to in the setting ("exhaustion-3" is "exhaustion"). */
function ruleKey(status) {
  return status.split("-")[0];
}

/**
 * The creatures grappling this actor, read from where each Grappled effect
 * came from. dnd5e's Grapple activity sets the effect's origin to the
 * grappler's item. A Grappled status set from the token HUD has no origin,
 * so its grappler is unknown (null).
 * @returns {(Actor|null)[]}
 */
function grapplers(actor) {
  const found = [];
  for (const effect of actor.appliedEffects ?? actor.effects ?? []) {
    if (!effect.statuses?.has("grappled")) continue;
    let origin = null;
    try {
      origin = effect.origin ? fromUuidSync(effect.origin, { strict: false }) : null;
    } catch {
      origin = null;
    }
    found.push(origin?.documentName === "Actor" ? origin : origin?.actor ?? null);
  }
  return found;
}

/** An active effect of ours on the actor, for Sap and Vex. */
function masteryEffects(actor, key) {
  return (actor?.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, "mastery") === key && effect.active !== false && !effect.disabled);
}

/** Is `token` (a TokenDocument) the creature this Vex effect was set up against? */
function vexMatches(effect, token) {
  const flags = effect.flags?.[MODULE_ID] ?? {};
  if (!token) return false;
  return flags.target === token.uuid || (!!flags.targetActor && flags.targetActor === token.actor?.uuid);
}

/* -------------------------------------------- */
/*  Distance helpers (0.7.0)                    */
/* -------------------------------------------- */

/**
 * Is this creature Dodging? dnd5e's own rule: Dodging ends while you are
 * Incapacitated or your Speed is 0 (Grappled, Paralyzed and so on).
 */
function isDodging(actor) {
  if (!has(actor, "dodging") || has(actor, "incapacitated")) return false;
  return ![...(CONFIG.DND5E.conditionEffects?.noMovement ?? [])].some(status => has(actor, status));
}

/**
 * The attacker's token on the scene. A token's own actor (an unlinked NPC)
 * knows its token. A linked actor can have several, so the one this user
 * has selected wins, then the first on the scene being viewed.
 * @returns {TokenDocument|null}
 */
function attackerToken(actor) {
  if (!actor) return null;
  if (actor.isToken) return actor.token ?? null;
  const controlled = (globalThis.canvas?.tokens?.controlled ?? []).find(token => token.actor === actor);
  if (controlled) return controlled.document;
  return actor.getActiveTokens?.(false, true)?.[0] ?? null;
}

/** Within 5 feet. gapIn and withinFeet live in distance.js since 0.9.0. */
function within5(a, b) {
  return withinFeet(a, b, 5);
}

/** "30 ft", using dnd5e's own formatting when it is there. */
function formatDistance(value, units) {
  const rounded = Math.round(value * 10) / 10;
  try {
    return globalThis.dnd5e?.utils?.formatLength?.(rounded, units) ?? `${rounded} ${units ?? ""}`.trim();
  } catch {
    return `${rounded} ${units ?? ""}`.trim();
  }
}

/** Is this a ranged attack (a ranged weapon, a thrown one, or a ranged spell)? */
function isRangedAttack(activity, mode) {
  const type = activity?.getActionType?.(mode) ?? activity?.actionType ?? "";
  return type.startsWith("r");
}

/**
 * How far this attack can reach, in its own units.
 *   normal  Normal range, or reach for a melee attack.
 *   long    Long range (the same as normal when there is none).
 * A weapon reads its own range unless the activity overrides it: a ranged
 * or thrown attack uses range and long range, a melee one its reach (5 feet
 * unless the weapon says more). Spells and other attacks use the activity's
 * range, and a melee spell (Touch) counts as 5 feet. Returns null when
 * there is nothing to measure against, like a range of Self.
 * @returns {{ normal: number, long: number, units: string }|null}
 */
function attackRange(activity, mode) {
  if (!activity) return null;
  const ranged = isRangedAttack(activity, mode);
  const item = activity.item;
  const lengths = CONFIG.DND5E.movementUnits ?? {};
  const convert = globalThis.dnd5e?.utils?.convertLength;
  const fiveFeet = units => (convert ? convert(5, "ft", units, { strict: false }) : 5);

  if (item?.type === "weapon" && !activity.range?.override) {
    const { value, long, reach, units } = item.system.range ?? {};
    if (!units || !(units in lengths)) return null;
    if (!ranged) {
      const limit = reach || fiveFeet(units);
      return { normal: limit, long: limit, units };
    }
    if (!value) return null;
    return { normal: value, long: Math.max(long || 0, value), units };
  }

  const range = activity.range ?? {};
  if (range.units === "touch") return { normal: 5, long: 5, units: "ft" };
  if (!range.units || !(range.units in lengths)) return null;
  if (!ranged) {
    const limit = range.reach || range.value || fiveFeet(range.units);
    return { normal: limit, long: limit, units: range.units };
  }
  if (!range.value) return null;
  // dnd5e copies long range into value for activities, so there is only one number here.
  return { normal: range.value, long: range.value, units: range.units };
}

/** Does the actor own an item with this identifier? */
function hasFeature(actor, identifier) {
  return !!actor?.items?.some(item => item.system?.identifier === identifier);
}

/** Sharpshooter (0.9.7): the rule is on, the actor has the feat and this is a weapon attack. */
function sharpshooterApplies(actor, activity) {
  return ruleOn("sharpshooter") && activity?.item?.type === "weapon" && hasFeature(actor, "sharpshooter");
}

/**
 * The first creature that gives Pack Tactics (0.9.7): an ally of the
 * attacker, within 5 feet of the target, that isn't Incapacitated or dead.
 * An ally is a token with the attacker's disposition, other than the
 * attacker and the target, and not hidden from players.
 * @returns {TokenDocument|null}
 */
function packAlly(token, target) {
  if (!token?.parent || target.parent !== token.parent) return null;
  for (const other of token.parent.tokens) {
    if (other === token || other === target || other.hidden || other.disposition !== token.disposition) continue;
    const ally = other.actor;
    if (!ally || has(ally, "incapacitated") || has(ally, "dead")) continue;
    if (within5(other, target)) return other;
  }
  return null;
}

/**
 * The first enemy within 5 feet of a ranged attacker, or null. An enemy is
 * a token whose disposition is the opposite of the attacker's (friendly
 * against hostile), that the attacker could see (not hidden from players,
 * not Invisible or Hiding) and that isn't Incapacitated or dead.
 * Crossbow Expert ignores this with a crossbow (2024) or any ranged weapon
 * (2014), and 2024 Spell Sniper with a spell.
 * @returns {TokenDocument|null}
 */
function nearbyFoe(actor, token, activity) {
  if (!token?.parent) return null;
  const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;
  const enemy = token.disposition === FRIENDLY ? HOSTILE : token.disposition === HOSTILE ? FRIENDLY : null;
  if (enemy === null) return null;

  const feat = identifier => hasFeature(actor, identifier);
  const modern = rulesVersion() === "modern";
  const spell = (activity?.actionType ?? "").endsWith("sak");
  if (spell && modern && feat("spell-sniper")) return null;
  if (!spell && feat("crossbow-expert")) {
    if (!modern) return null;
    const base = activity?.item?.system?.type?.baseItem ?? "";
    if (base.includes("crossbow")) return null;
  }

  for (const other of token.parent.tokens) {
    if (other === token || other.disposition !== enemy || other.hidden) continue;
    const foe = other.actor;
    if (!foe || has(foe, "incapacitated") || has(foe, "dead") || has(foe, "invisible") || has(foe, "hiding")) continue;
    if (within5(token, other)) return other;
  }
  return null;
}

/* -------------------------------------------- */
/*  Working out the reasons                     */
/* -------------------------------------------- */

/**
 * The reasons an attack roll gets advantage or disadvantage.
 * A reason is { key, mode, who, status?, target?, effect? }:
 *   key     The rule's key in the setting, or "sap" / "vex".
 *   mode    1 for advantage, -1 for disadvantage.
 *   who     "self" (the attacker's condition), "target" or "mastery".
 *   status  The condition, for drawing its name.
 *   target  The target's name, for target reasons and Vex.
 *   effect  The uuid of a Sap or Vex effect, which the roll uses up.
 * Since 0.7.0 also:
 *   who "range" (long range, or `out: true` for out of range), "foe" (an
 *   enemy next to a ranged attacker, `foe` is its name), "crit" (a hit is
 *   a Critical Hit; mode 0, so it changes no advantage).
 *   Since 0.9.7 who "pack" (Pack Tactics, `ally` is the nearby ally's name) and
 *   who "feat" (Sharpshooter skipped a long range or nearby foe reason; mode 0, `kind` "long" or "foe").
 *   Since 0.9.8 who "mark" (a spell's effect, see marks.js; `spell` is its name).
 *   Since 0.9.9 who "offer" (the GM's hint that a creature could react, off until clicked).
 *   near     For a Prone target: within 5 feet or not.
 *   consume  "hiding": the attacker's Hiding comes off after the attack.
 *   distance, normal, limit  Formatted distances for the chip's text.
 * @param {Actor} actor               The attacker.
 * @param {TokenDocument|null} target  The one targeted creature, or null.
 * @param {string} ability            The attack's ability, for Heavily Encumbered.
 * @param {object} [options]
 * @param {Activity} [options.activity]  The attack activity, for range.
 * @param {string} [options.mode]        The attack mode (thrown, ranged, ...).
 * @param {TokenDocument} [options.token] The attacker's token, found if not given.
 */
export function attackReasons(actor, target, ability, { activity = null, mode = null, token = undefined } = {}) {
  const reasons = [];
  const self = (status, mode) => {
    if (ruleOn(ruleKey(status)) && has(actor, status)) reasons.push({ key: ruleKey(status), mode, who: "self", status });
  };

  // dnd5e's own lists of "disadvantage on attack rolls", which dnd5e defines
  // but never reads: Poisoned, legacy Exhaustion 3, and Heavily Encumbered
  // on Strength, Dexterity and Constitution attacks.
  for (const status of CONFIG.DND5E.conditionEffects?.attackDisadvantage ?? []) self(status, DISADVANTAGE);
  if (CONFIG.DND5E.abilities?.[ability]?.type === "physical") {
    for (const status of CONFIG.DND5E.conditionEffects?.physicalAttackDisadvantage ?? []) {
      if (ruleOn("encumbered") && has(actor, status)) reasons.push({ key: "encumbered", mode: DISADVANTAGE, who: "self", status });
    }
  }

  // The attacker's own conditions.
  for (const status of ["blinded", "prone", "restrained"]) self(status, DISADVANTAGE);
  reasons.push(...frightenedReasons(actor));
  self("invisible", ADVANTAGE);

  // 2024 Grappled: disadvantage on attacks against anyone but the grappler.
  if (rulesVersion() === "modern" && ruleOn("grappled") && has(actor, "grappled")) {
    const sources = grapplers(actor);
    const atGrappler = !!target?.actor && sources.some(source => source && source.uuid === target.actor.uuid);
    if (!atGrappler) reasons.push({ key: "grappled", mode: DISADVANTAGE, who: "self", status: "grappled" });
  }

  // The target's conditions. Only with exactly one target, since a single
  // roll can't have advantage against one creature and not another.
  const victim = target?.actor;
  if (victim) {
    for (const status of TARGET_ADVANTAGE) {
      if (ruleOn(status) && has(victim, status)) reasons.push({ key: status, mode: ADVANTAGE, who: "target", status, target: target.name });
    }
    if (ruleOn("invisible") && has(victim, "invisible")) {
      reasons.push({ key: "invisible", mode: DISADVANTAGE, who: "target", status: "invisible", target: target.name });
    }
  }

  // Weapon masteries. Sap: disadvantage on this creature's next attack.
  // Vex: advantage on the attacker's next attack against that creature.
  if (masteryOn("sap")) {
    for (const effect of masteryEffects(actor, "sap")) reasons.push({ key: "sap", mode: DISADVANTAGE, who: "mastery", effect: effect.uuid });
  }
  if (masteryOn("vex") && target) {
    for (const effect of masteryEffects(actor, "vex")) {
      if (vexMatches(effect, target)) reasons.push({ key: "vex", mode: ADVANTAGE, who: "mastery", effect: effect.uuid, target: target.name });
    }
  }

  // Dodging and Hiding (0.7.0). Hiding counts like being unseen, and in the
  // 2024 rules it ends when you attack, so the attack uses it up.
  if (ruleOn("hiding") && has(actor, "hiding")) {
    reasons.push({ key: "hiding", mode: ADVANTAGE, who: "self", status: "hiding", consume: "hiding" });
  }
  if (victim && ruleOn("hiding") && has(victim, "hiding")) {
    reasons.push({ key: "hiding", mode: DISADVANTAGE, who: "target", status: "hiding", target: target.name });
  }
  if (victim && ruleOn("dodging") && isDodging(victim)) {
    reasons.push({ key: "dodging", mode: DISADVANTAGE, who: "target", status: "dodging", target: target.name });
  }

  reasons.push(...distanceReasons(actor, target, activity, mode, token === undefined ? attackerToken(actor) : token));
  return addMarkReasons(reasons, actor, target, "attack", ruleOn);
}

/**
 * The reasons that depend on how far apart the tokens are (0.7.0). Nothing
 * is added when the attacker has no token on the target's scene.
 */
function distanceReasons(actor, target, activity, mode, token) {
  const reasons = [];
  if (!token) return reasons;
  const victim = target?.actor;
  const sameScene = !!victim && target.parent === token.parent;

  if (sameScene) {
    const close = within5(token, target);

    // Prone target: Advantage from within 5 feet, Disadvantage from farther.
    if (ruleOn("proneDistance") && has(victim, "prone")) {
      reasons.push({ key: "proneDistance", mode: close ? ADVANTAGE : DISADVANTAGE, who: "target", status: "prone", target: target.name, near: close });
    }

    // Paralyzed or Unconscious within 5 feet: a hit is a Critical Hit.
    const helpless = AUTO_CRIT.find(status => has(victim, status));
    if (ruleOn("autoCrit") && close && helpless) {
      reasons.push({ key: "autoCrit", mode: 0, who: "crit", status: helpless, target: target.name });
    }

    // Pack Tactics: an ally next to the target.
    if (ruleOn("packTactics") && hasFeature(actor, "pack-tactics")) {
      const ally = packAlly(token, target);
      if (ally) reasons.push({ key: "packTactics", mode: ADVANTAGE, who: "pack", target: target.name, ally: ally.name });
    }

    // Long range and out of range.
    const range = ruleOn("longRange") ? attackRange(activity, mode) : null;
    const gap = range ? gapIn(token, target, range.units) : null;
    if (range && gap !== null) {
      const distance = formatDistance(gap, range.units);
      if (gap > range.long + 0.01) {
        reasons.push({ key: "longRange", mode: 0, who: "range", out: true, target: target.name, distance, limit: formatDistance(range.long, range.units) });
      } else if (gap > range.normal + 0.01 && isRangedAttack(activity, mode)) {
        const normal = formatDistance(range.normal, range.units);
        if (sharpshooterApplies(actor, activity)) {
          reasons.push({ key: "sharpshooter", mode: 0, who: "feat", kind: "long", target: target.name, distance, normal });
        } else {
          reasons.push({ key: "longRange", mode: DISADVANTAGE, who: "range", target: target.name, distance, normal });
        }
      }
    }
  }

  // An enemy within 5 feet of a ranged attacker.
  if (ruleOn("nearbyFoe") && activity && isRangedAttack(activity, mode)) {
    const foe = nearbyFoe(actor, token, activity);
    if (foe && rulesVersion() === "modern" && sharpshooterApplies(actor, activity)) {
      reasons.push({ key: "sharpshooter", mode: 0, who: "feat", kind: "foe", foe: foe.name });
    } else if (foe) {
      reasons.push({ key: "nearbyFoe", mode: DISADVANTAGE, who: "foe", foe: foe.name });
    }
  }
  return reasons;
}

/**
 * The reasons an ability check (skills and tools too) gets disadvantage.
 * dnd5e already handles Poisoned and Exhaustion here. Frightened is missing.
 */
export function checkReasons(actor) {
  return addMarkReasons(frightenedReasons(actor), actor, null, "check", ruleOn);
}

/* -------------------------------------------- */
/*  Aura of Protection (0.8.3)                  */
/* -------------------------------------------- */

/** The feature's identifier on dnd5e's Paladin items, 2024 and 2014. */
export const AURA = "aura-of-protection";
/** Aura of Courage (0.8.5), paladin level 10. */
export const COURAGE = "aura-of-courage";

/**
 * How far a paladin's aura reaches, in feet: 10, or 30 from Paladin level 18
 * (Aura Expansion in 2024, Aura Improvements in 2014). A class item keeps
 * its level in system.levels.
 */
function auraReach(paladin) {
  return (paladin.classes?.paladin?.system?.levels ?? 0) >= 18 ? 30 : 10;
}

/** The bonus an aura gives: the paladin's Charisma modifier, at least +1. */
export function auraBonus(paladin) {
  return Math.max(1, paladin.system.abilities?.cha?.mod ?? 0);
}

/**
 * How much of the roller's own aura dnd5e already put in the roll. The PHB
 * Aura of Protection item carries a "Protected" effect that adds
 * @abilities.cha.mod to every save of the paladin who owns it (key
 * system.bonuses.abilities.save), and only to them. While an effect on the
 * aura item changes that key, the roll already holds the Charisma
 * modifier, so it is taken off what we add. 0 for anyone else.
 */
function ownAuraInRoll(actor) {
  for (const effect of actor.appliedEffects ?? []) {
    if (effect.parent?.system?.identifier !== AURA) continue;
    const changes = effect.system?.changes ?? effect.changes ?? [];
    if (changes.some(change => change.key === "system.bonuses.abilities.save")) {
      return actor.system.abilities?.cha?.mod ?? 0;
    }
  }
  return 0;
}

/**
 * Every paladin whose aura the roller stands in (0.8.5, shared by Aura of
 * Protection and Aura of Courage). Measured from the roller's token, found
 * the way the distance rules find it (attackerToken).
 * @returns {{ paladin: Actor, token: TokenDocument, feature: Item }[]}
 */
function aurasAround(actor, identifier) {
  return aurasAroundToken(attackerToken(actor), identifier);
}

/**
 * Every paladin whose aura this token stands in (0.9.1, split out of
 * aurasAround so the aura marker can ask about any token on the GM's side).
 * A token on the same scene with the same disposition counts when its actor
 * has the feature `identifier`, isn't Incapacitated or dead, and `token` is
 * within its reach. A paladin is always inside their own aura.
 * @param {TokenDocument|null} token
 * @returns {{ paladin: Actor, token: TokenDocument, feature: Item }[]}
 */
export function aurasAroundToken(token, identifier) {
  const found = [];
  if (!token?.parent) return found;
  const actor = token.actor;
  for (const other of token.parent.tokens) {
    if (other.disposition !== token.disposition) continue;
    const paladin = other.actor;
    const feature = paladin?.items?.find(item => item.system?.identifier === identifier);
    if (!feature || has(paladin, "incapacitated") || has(paladin, "dead")) continue;
    const self = other === token || (!!actor && paladin === actor);
    if (!self && !withinFeet(token, other, auraReach(paladin))) continue;
    found.push({ paladin, token: other, feature });
  }
  return found;
}

/**
 * Frightened disadvantage on an attack or check (0.8.5). dnd5e's 2024
 * Aura of Courage makes allies in the aura immune to Frightened, but its
 * item only carries a note. With the setting on and a paladin's aura around
 * the roller, the disadvantage is replaced by a chip saying why. The
 * Frightened effect itself stays on the creature. Courage is a 2024 feature
 * and reads the same in 2014, but only 2024 allies are covered by the
 * immunity, so the rules setting decides.
 */
function frightenedReasons(actor) {
  if (!ruleOn("frightened")) return [];
  const frightened = has(actor, "frightened");
  // 0.9.2: the Aura of Courage marker (aura-marker.js) makes the creature
  // immune, so dnd5e takes "frightened" out of its statuses and has() says
  // no. The Frightened effect is still on it, and the chip should still say
  // why it does nothing.
  const warded = !frightened && courageMarked(actor) && frightenedEffect(actor);
  if (!frightened && !warded) return [];
  // A Frightened effect someone chose to "Apply anyway" (0.9.5) gets past the aura.
  const forced = (actor?.effects ?? []).some(effect => effect.getFlag?.(MODULE_ID, "frightenedAnyway") && !effect.disabled);
  if (!forced && rulesVersion() === "modern" && game.settings.get(MODULE_ID, "auraOfCourage")) {
    const [source] = aurasAround(actor, COURAGE);
    if (source) {
      return [{ key: "courage", mode: 0, who: "courage", status: "frightened", paladin: source.token.name, feature: source.feature.name }];
    }
  }
  return frightened ? [{ key: "frightened", mode: DISADVANTAGE, who: "self", status: "frightened" }] : [];
}

/**
 * Does the spell or feature that asked for this save give the Frightened
 * condition on a failure (0.9.4)? dnd5e's save button on an activity card
 * rolls with message system.origin set to that card (SaveActivity
 * #rollSave), so the card's activity tells which effects it applies. An
 * effect profile is found by uuid or on the activity's own item, read
 * synchronously because this runs inside a hook that can't wait.
 * @param {object} [message]  The roll's message config from preRollD20TestV2.
 */
function frightensOnFail(message) {
  const originId = message?.data?.system?.origin;
  const origin = originId ? game.messages?.get(originId) : null;
  let activity = null;
  try {
    activity = origin?.getAssociatedActivity?.() ?? null;
  } catch {
    activity = null;
  }
  for (const profile of activity?.applicableEffects ?? activity?.effects ?? []) {
    let effect = null;
    try {
      effect = profile.uuid ? fromUuidSync(profile.uuid, { strict: false }) : activity.item?.effects?.get(profile._id);
    } catch {
      effect = null;
    }
    if (effect?.statuses?.has("frightened")) return true;
  }
  return false;
}

/**
 * A chip on a save against something that would frighten the roller, when an
 * Aura of Courage makes them immune (0.9.4, 2024 rules). It changes nothing
 * on the roll. The Frightened effect itself is refused when it is applied
 * (aura-marker.js).
 */
function courageImmuneReasons(actor, message) {
  if (rulesVersion() !== "modern" || !game.settings.get(MODULE_ID, "auraOfCourage")) return [];
  if (!frightensOnFail(message)) return [];
  const [source] = aurasAround(actor, COURAGE);
  if (!source) return [];
  return [{ key: "courageImmune", mode: 0, who: "immune", status: "frightened", paladin: source.token.name, feature: source.feature.name }];
}

/** Does the actor carry our Aura of Courage marker (0.9.2)? */
function courageMarked(actor) {
  return (actor?.effects ?? []).some(effect => effect.getFlag?.(MODULE_ID, "auraKind") === "courage");
}

/** Is a Frightened effect on the actor, even one an immunity has silenced? */
function frightenedEffect(actor) {
  return (actor?.effects ?? []).some(effect => !effect.disabled && effect.statuses?.has("frightened"));
}

/**
 * Aura of Protection on a save: the best aura the roller stands in. A
 * token on the roller's scene with the same disposition counts when its
 * actor has the feature, isn't Incapacitated or dead, and the roller is
 * within its reach. The paladin is always inside their own aura. Auras
 * don't stack (the creature picks one), so the highest wins.
 * @returns {object[]}  One bonus reason ({ who: "aura", part, ... }), or none.
 */
export function auraReasons(actor) {
  if (!game.settings.get(MODULE_ID, "auraOfProtection")) return [];

  let best = null;
  for (const { paladin, token: other, feature } of aurasAround(actor, AURA)) {
    const bonus = auraBonus(paladin);
    if (!best || bonus > best.bonus) best = { bonus, paladin: other.name, feature: feature.name };
  }
  if (!best) return [];

  // A paladin whose own effect is on already has their modifier in the
  // roll. Only the rest is added: nothing when their own aura is the best,
  // the difference when a stronger one is nearby, and +1 more when their
  // modifier is 0 (the effect adds the bare modifier, the aura is at least +1).
  const own = ownAuraInRoll(actor);
  const added = best.bonus - own;
  if (added <= 0) return [];
  return [{ key: "auraOfProtection", mode: 0, who: "aura", part: String(added), ...best, own }];
}

/**
 * Does this save fail automatically? Strength and Dexterity saves of a
 * Paralyzed, Petrified, Stunned or Unconscious creature do, in both rules.
 * @returns {{ status: string }|null}
 */
export function autoFailFor(actor, ability) {
  if (!game.settings.get(MODULE_ID, "autoFailSaves")) return null;
  if (!["str", "dex"].includes(ability)) return null;
  const status = AUTO_FAIL.find(status => has(actor, status));
  return status ? { status } : null;
}

/* -------------------------------------------- */
/*  Applying them to the roll                   */
/* -------------------------------------------- */

/**
 * Set a roll's advantage and disadvantage options from its reasons. `base`
 * is what the roll had before we touched it (from dnd5e, an Active Effect,
 * or a key held by Ready Set Roll), so turning off all our reasons gives
 * back exactly that.
 */
function applyReasons(options) {
  const data = options?.[MODULE_ID];
  if (!data) return;
  const active = (data.reasons ?? []).filter(reason => !reason.off);
  // AC5E critical thresholds (0.8.0): the lowest one wins, and with all of
  // them off the roll's own threshold comes back.
  if (data.base && "criticalSuccess" in data.base) {
    const base = data.base.criticalSuccess;
    const thresholds = active.filter(reason => reason.threshold).map(reason => reason.threshold);
    if (thresholds.length) options.criticalSuccess = Math.min(Number.isFinite(base) ? base : 20, ...thresholds);
    else if (Number.isFinite(base)) options.criticalSuccess = base;
    else delete options.criticalSuccess;
  }
  // Damage rolls have no advantage.
  if (data.damage) return;
  // Brutal Strike (0.9.11) gives up every Advantage on the roll
  const forgo = active.some(reason => reason.forgo);
  options.advantage = !forgo && (!!data.base?.advantage || active.some(reason => reason.mode > 0));
  options.disadvantage = !!data.base?.disadvantage || active.some(reason => reason.mode < 0);
}

/**
 * Put the AC5E bonus formulas (0.8.0) into a roll's parts: one part for
 * each bonus reason that isn't off. data.parts remembers what we added, so
 * this can run again after a chip is clicked and only changes our own parts.
 * @param {object} roll  A roll config ({ parts, data, options }).
 */
function applyParts(roll) {
  const data = roll?.options?.[MODULE_ID];
  if (!data) return;
  const parts = [...(roll.parts ?? [])];
  for (const part of data.parts ?? []) {
    const index = parts.lastIndexOf(part);
    if (index >= 0) parts.splice(index, 1);
  }
  const added = (data.reasons ?? []).filter(reason => reason.part && !reason.off).map(reason => reason.part);
  if (!added.length && !data.parts?.length) return;
  roll.parts = [...parts, ...added];
  data.parts = added;
}

/**
 * dnd5e.preRollD20TestV2: every attack, check, skill, tool and save calls
 * this before its dialog opens. Initiative is left alone: dnd5e handles its
 * conditions and the combat tracker can roll it without this hook.
 */
function onPreRoll(config, dialog, message) {
  const names = new Set((config.hookNames ?? []).map(name => String(name).toLowerCase()));
  if (names.has("initiativedialog")) return;

  let actor;
  let reasons = [];
  let autoFail = null;
  let mode;
  if (names.has("attack")) {
    actor = config.subject?.actor;
    if (actor?.documentName !== "Actor") return;
    const picked = pickAttackMode(config.subject, config.attackMode ?? null);
    if (picked) config.attackMode = picked;
    mode = config.attackMode ?? config.rolls?.[0]?.options?.attackMode ?? null;
    reasons = reasonsForAttack(config.subject, config.ability ?? config.subject?.ability, mode);
    warnOutOfRange(reasons, config.subject);
    reasons.push(...ac5eReasons("attack", actor, singleTarget()));
    // 0.9.10: open the dialog to ask about Reckless, even on an RSR quick roll (0.9.11: or Brutal Strike)
    if (asksReckless(reasons, config) || asksBrutal(reasons, config)) dialog.configure = true;
  } else if (names.has("savingthrow")) {
    actor = config.subject;
    if (actor?.documentName !== "Actor") return;
    autoFail = autoFailFor(actor, config.ability);
    const own = [...auraReasons(actor), ...courageImmuneReasons(actor, message), ...ac5eReasons("save", actor)];
    // 0.9.11: Staggering Blow
    reasons = addMarkReasons(own, actor, null, "save", ruleOn);
  } else if (names.has("abilitycheck")) {
    actor = config.subject;
    if (actor?.documentName !== "Actor") return;
    reasons = [...checkReasons(actor), ...ac5eReasons("check", actor)];
  } else return;

  // Attacks always keep the attack mode the reasons were worked out for, so
  // a change of mode in the dialog (a dagger thrown instead of stabbed) can
  // work them out again (see onPostBuildAttack).
  if (!reasons.length && !autoFail && mode === undefined) return;
  const thresholds = reasons.some(reason => reason.threshold);
  for (const roll of config.rolls ?? []) {
    roll.options ??= {};
    const base = { advantage: !!roll.options.advantage, disadvantage: !!roll.options.disadvantage };
    // The roll's own critical threshold, kept only when an AC5E flag may change it.
    if (thresholds) base.criticalSuccess = roll.options.criticalSuccess ?? null;
    roll.options[MODULE_ID] = {
      reasons: foundry.utils.deepClone(reasons),
      base,
      ...(autoFail ? { autoFail: { ...autoFail } } : {}),
      ...(mode !== undefined ? { mode } : {})
    };
    applyReasons(roll.options);
    applyParts(roll);
  }
}

/**
 * dnd5e.preRollDamageV2 (0.8.0): AC5E damage bonuses, from the attacker's
 * own effects and (grants) from the one target's. The bonus goes into the
 * first damage roll as an extra part, so a Critical Hit doubles its dice
 * and a flavour like [radiant] gives it that damage type.
 */
function onPreDamage(config) {
  const actor = config.subject?.actor;
  if (actor?.documentName !== "Actor") return;
  const roll = config.rolls?.[0];
  if (!roll) return;
  // 0.9.14: Potent Spellcasting adds the Wisdom modifier to a cleric or druid cantrip
  // 0.9.15: fighting styles, Elemental Adept and Healer (damage-dice.js)
  const reasons = [...ac5eReasons("damage", actor, singleTarget()), ...potentReasons(config.subject), ...damageDiceReasons(config)];
  if (!reasons.length) return;
  roll.options ??= {};
  roll.options[MODULE_ID] = { reasons: foundry.utils.deepClone(reasons), base: {}, damage: true };
  applyParts(roll);
}

/**
 * Thrown or melee, picked from the distance (0.7.0, the owner's idea). A
 * weapon with the Thrown property (a dagger, a handaxe) can be stabbed or
 * thrown, and dnd5e starts from the mode used last time. When the one
 * target is out of reach, this picks Thrown (Off-Hand Throw after an
 * off-hand attack). When it is within reach, it picks the melee mode again.
 * The dialog's Attack Mode list shows the pick, so the player can still
 * change it. Weapons that can only be thrown, like darts, are left alone.
 * Setting config.attackMode here works for the dialog and for quick rolls:
 * both read it when building the roll.
 * @returns {string|null}  The mode to use, or null to leave it as it is.
 */
function pickAttackMode(activity, current) {
  if (!game.settings.get(MODULE_ID, "autoThrown")) return null;
  const item = activity?.item;
  if (item?.type !== "weapon" || !item.system.properties?.has?.("thr")) return null;
  const modes = (item.system.attackModes ?? []).map(option => option.value).filter(Boolean);
  const melee = modes.filter(value => !value.startsWith("thrown") && value !== "ranged");
  if (!modes.includes("thrown") || !melee.length) return null;

  const target = singleTarget();
  const token = attackerToken(activity.actor);
  if (!target || !token || target.parent !== token.parent) return null;
  const reach = attackRange(activity, melee[0]);
  const gap = reach ? gapIn(token, target, reach.units) : null;
  if (gap === null) return null;

  const thrown = current?.startsWith("thrown") ?? false;
  const offhand = current === "offhand" || current === "thrown-offhand";
  if (gap > reach.normal + 0.01) {
    if (thrown) return null;
    return offhand && modes.includes("thrown-offhand") ? "thrown-offhand" : "thrown";
  }
  if (!thrown) return null;
  if (offhand && modes.includes("offhand")) return "offhand";
  return melee.find(value => value !== "offhand") ?? melee[0];
}

/** The one targeted creature, or null when none or several are targeted. */
function singleTarget() {
  const targets = [...(game.user.targets ?? [])].map(token => token.document).filter(Boolean);
  return targets.length === 1 ? targets[0] : null;
}

/** All the reasons for an attack made with this activity in this mode. */
function reasonsForAttack(activity, ability, mode) {
  const target = singleTarget();
  const reasons = attackReasons(activity.actor, target, ability, { activity, mode });
  // 0.9.10: Reckless Attack on the barbarian's own Strength attacks
  reasons.push(...recklessReasons(activity.actor, activity, ability, mode));
  // 0.9.11: Brutal Strike, off until the barbarian gives up Advantage for it
  reasons.push(...brutalReasons(activity.actor, activity, ability, mode, reasons));
  // 0.9.9: grey chips for the GM when a creature could react
  return [...reasons, ...declaredOffers(activity.actor, target, attackerToken(activity.actor))];
}

/** Tell the player the target is out of range. The roll still goes ahead (the owner's choice). */
function warnOutOfRange(reasons, activity) {
  const out = reasons.find(reason => reason.out);
  if (!out) return;
  ui.notifications?.warn(game.i18n.format(`${I18N}.Advantage.OutOfRangeWarn`, {
    target: out.target ?? "", distance: out.distance ?? "", limit: out.limit ?? "", item: activity?.item?.name ?? ""
  }));
}

/** Same reason, for keeping a reason clicked off when the list is worked out again. */
function sameReason(a, b) {
  return a.key === b.key && a.who === b.who && a.status === b.status && a.target === b.target && a.mode === b.mode
    && a.uuid === b.uuid && a.kind === b.kind && a.by === b.by;
}

/**
 * The dialog's advantageMode from the roll's options. dnd5e turned
 * advantage/disadvantage into advantageMode before the dialog opened, and
 * the highlighted button reads advantageMode.
 */
function setAdvantageMode(options, config) {
  const { ADV_MODE } = CONFIG.Dice.D20Roll;
  const advantage = options.advantage || config?.advantage;
  const disadvantage = options.disadvantage || config?.disadvantage;
  options.advantageMode = advantage && !disadvantage ? ADV_MODE.ADVANTAGE
    : disadvantage && !advantage ? ADV_MODE.DISADVANTAGE : ADV_MODE.NORMAL;
}

/**
 * dnd5e.postBuildAttackRollConfig: the attack dialog rebuilt its rolls,
 * after a change in the form or before rolling. When the attack mode
 * changed, the range rules may change (a thrown dagger has a range, a
 * stabbing one has reach), so the reasons are worked out again for the
 * new mode, keeping any the player clicked off. They go into the dialog's
 * own settings (app.config) and into the roll being built now.
 */
function onPostBuildAttack(process, config, index, { app } = {}) {
  if (!app) return;
  const source = app.config?.rolls?.[index];
  const data = source?.options?.[MODULE_ID];
  const mode = config.options?.attackMode ?? null;
  if (!data || !("mode" in data) || data.mode === mode) return;

  // AC5E reasons don't depend on the attack mode, and their bonus parts are
  // already in the roll, so they are kept as they were.
  const reasons = [
    ...reasonsForAttack(process.subject, config.options?.ability ?? process.ability, mode),
    ...(data.reasons ?? []).filter(reason => reason.who === "ac5e")
  ];
  for (const reason of reasons) {
    const old = data.reasons?.find(each => sameReason(each, reason));
    // Keep what was clicked, off or (for the GM's hints) on
    if (old) reason.off = old.off;
  }
  if (!data.reasons?.some(reason => reason.out)) warnOutOfRange(reasons, process.subject);
  Object.assign(data, { reasons, mode });
  applyReasons(source.options);
  setAdvantageMode(source.options, app.config);

  config.options[MODULE_ID] = foundry.utils.deepClone(data);
  applyReasons(config.options);
  setAdvantageMode(config.options, app.config);

  // The dialog only redraws its formulas after a change. Redraw the buttons
  // too, after this rebuild finishes, so the chips and the highlighted
  // button follow.
  setTimeout(() => {
    Promise.resolve(app.render({ parts: ["buttons"] })).catch(() => {});
  }, 0);
}

/**
 * dnd5e.postD20TestRollConfiguration: the rolls are built (after the
 * dialog, if there was one) but not rolled yet. For a save that fails
 * automatically, wrap this one roll's evaluate() so the total is lowered
 * right after the dice land and before dnd5e posts the card. Patching the
 * roll object itself, not the class, keeps every other roll untouched.
 */
function onPostConfiguration(rolls) {
  // AC5E effects with "once" are used up now (0.8.0). The dialog is closed
  // and the roll is going ahead.
  consumeOnce(rolls).catch(err => console.error(`${MODULE_ID} | using up an AC5E "once" effect failed`, err));
  for (const roll of rolls ?? []) {
    const data = roll.options?.[MODULE_ID];
    const fail = data?.autoFail && !data.autoFail.off;
    const crit = data?.reasons?.some(reason => reason.who === "crit" && !reason.off);
    if (!fail && !crit) continue;
    const evaluate = roll.evaluate;
    roll.evaluate = async function(...args) {
      const result = await evaluate.apply(this, args);
      if (fail) forceFail(this);
      if (crit) forceCrit(this);
      return result;
    };
  }
}

/**
 * Turn a hit into a Critical Hit (0.7.0), for an attack within 5 feet of a
 * Paralyzed or Unconscious creature. dnd5e calls an attack critical when
 * the d20 reaches the roll's criticalSuccess threshold (20, or 19 with
 * Improved Critical). Lowering the threshold to what the d20 rolled, on the
 * roll and on its d20, makes dnd5e and Ready Set Roll both treat it as a
 * critical: the card says so and damage defaults to Critical. Only a hit
 * against a known AC counts. A miss or a natural 1 is left alone.
 */
export function forceCrit(roll) {
  const reason = roll.options?.[MODULE_ID]?.reasons?.find(reason => reason.who === "crit" && !reason.off);
  if (!reason || roll.isCritical || roll.isFumble) return;
  const ac = rollTarget(roll);
  const d20 = roll.d20 ?? roll.terms?.[0];
  if (ac === null || roll.total < ac || !Number.isFinite(d20?.total)) return;
  roll.options.criticalSuccess = d20.total;
  d20.options ??= {};
  d20.options.criticalSuccess = d20.total;
  reason.forced = true;
}

/**
 * Lower an evaluated save's total to one below its DC. Like
 * addBonusToRoll in rolls.js this sets the roll's internal `_total`, since
 * Foundry has no public way to change a finished roll's total. Without a
 * DC there is nothing to compare with: the card still says it fails.
 */
export function forceFail(roll) {
  const fail = roll.options?.[MODULE_ID]?.autoFail;
  if (!fail) return;
  fail.rolled = roll.total;
  fail.forced = true;
  const dc = rollTarget(roll);
  if (dc !== null && roll.total >= dc) roll._total = dc - 1;
}

/**
 * dnd5e.rollAttackV2: the attack was rolled. Sap and Vex last for one
 * attack, so their effects are removed now. The roller owns the attacking
 * actor, so it may delete effects on it.
 */
async function onRollAttack(rolls, { subject } = {}) {
  const used = new Set();
  const marks = new Set();
  let unhide = false;
  // Hints the GM turned on spend their feature's cost (0.9.9)
  await spendOffers(rolls?.[0]?.options?.[MODULE_ID]?.reasons ?? []);
  for (const roll of rolls ?? []) {
    for (const reason of roll.options?.[MODULE_ID]?.reasons ?? []) {
      if (reason.off) continue;
      if (reason.effect) (reason.who === "mark" ? marks : used).add(reason.effect);
      if (reason.consume === "hiding") unhide = true;
    }
  }
  for (const uuid of used) {
    const effect = await fromUuid(uuid);
    if (effect?.isOwner) await effect.delete();
  }
  // Guiding Bolt sits on the target, so the GM may have to remove it.
  if (marks.size) await useUpMarks([...marks]);
  const actor = subject?.actor;
  // 0.9.10: Reckless placed or declined; a missed fighter's Studied Attacks mark
  await onRecklessRoll(rolls, actor);
  await onStudiedRoll(rolls, actor);
  // Attacking gives away a hidden attacker (0.7.0, the owner's choice).
  if (unhide && actor?.isOwner && actor.statuses?.has("hiding")) {
    await actor.toggleStatusEffect("hiding", { active: false });
  }
}

/** dnd5e.rollSavingThrow: once-only marks behind the save are used up. */
async function onRollSave(rolls) {
  const uuids = new Set();
  for (const roll of rolls ?? []) {
    for (const reason of roll.options?.[MODULE_ID]?.reasons ?? []) {
      if (!reason.off && reason.who === "mark" && reason.effect) uuids.add(reason.effect);
    }
  }
  if (uuids.size) await useUpMarks([...uuids]);
}

/* -------------------------------------------- */
/*  Drawing the chips                           */
/* -------------------------------------------- */

/** "+1d4" or "-1d4". */
function signed(formula) {
  return /^[-+]/.test(formula) ? formula : `+${formula}`;
}

/** Chip text for an AC5E reason: "Bane -1d4", "Goblin: Faerie Fire", "Hexblade's Curse: crit 19+". */
function ac5eText(reason) {
  let text = reason.source ?? "";
  if (reason.kind === "bonus") text = game.i18n.format(`${I18N}.Advantage.Ac5eBonus`, { effect: text, formula: signed(reason.part ?? "") });
  else if (reason.kind === "criticalThreshold") text = game.i18n.format(`${I18N}.Advantage.Ac5eCrit`, { effect: text, threshold: reason.threshold });
  return reason.grants ? game.i18n.format(`${I18N}.Advantage.Target`, { target: reason.target ?? "", condition: text }) : text;
}

/** Hover text for an AC5E reason. */
function ac5eTooltip(reason) {
  const from = reason.grants
    ? game.i18n.format(`${I18N}.Advantage.Why.Ac5eTarget`, { target: reason.target ?? "", effect: reason.source ?? "" })
    : game.i18n.format(`${I18N}.Advantage.Why.Ac5eSelf`, { effect: reason.source ?? "" });
  let text;
  if (reason.kind === "bonus") text = game.i18n.format(`${I18N}.Advantage.Ac5eBonusWhy`, { formula: signed(reason.part ?? ""), why: from });
  else if (reason.kind === "criticalThreshold") text = game.i18n.format(`${I18N}.Advantage.Ac5eCritWhy`, { threshold: reason.threshold, why: from });
  else text = game.i18n.format(`${I18N}.Advantage.${reason.mode > 0 ? "Advantage" : "Disadvantage"}`, { why: from });
  return reason.once ? `${text} ${game.i18n.localize(`${I18N}.Advantage.Ac5eOnce`)}` : text;
}

/** Chip text for Aura of Protection: "Aura of Protection (Aldric) +3". */
function auraText(reason) {
  return game.i18n.format(`${I18N}.Advantage.Aura`, { feature: reason.feature ?? "", paladin: reason.paladin ?? "", formula: signed(reason.part ?? "") });
}

/** Hover text for Aura of Protection, saying when the roller's own aura was already counted. */
function auraTooltip(reason) {
  const values = { feature: reason.feature ?? "", paladin: reason.paladin ?? "", formula: signed(reason.part ?? ""), bonus: signed(String(reason.bonus ?? "")), own: reason.own ?? 0 };
  return game.i18n.format(`${I18N}.Advantage.${reason.own ? "AuraOwnWhy" : "AuraWhy"}`, values);
}

/** Chip or hover text for a damage dice feat (0.9.15). */
function diceText(reason, kind) {
  const label = CONFIG.DND5E.damageTypes?.[reason.damageType]?.label;
  const type = label ? game.i18n.localize(label) : reason.damageType ?? "";
  return game.i18n.format(`${I18N}.DamageDice.${reason.key.capitalize()}.${kind}`, { feature: reason.feature ?? "", type });
}

/** Short text on a chip: "Poisoned", "Goblin: Restrained", "Vex". */
function chipText(reason, { card = false } = {}) {
  if (reason.who === "ac5e") return ac5eText(reason);
  if (reason.who === "aura") return auraText(reason);
  if (reason.who === "potent") return game.i18n.format(`${I18N}.Advantage.Potent`, { feature: reason.feature ?? "", bonus: signed(String(reason.bonus ?? "")) });
  if (reason.who === "dice") return diceText(reason, "Chip");
  if (reason.who === "courage") return game.i18n.format(`${I18N}.Advantage.Courage`, { feature: reason.feature ?? "", paladin: reason.paladin ?? "" });
  if (reason.who === "immune") return game.i18n.format(`${I18N}.Advantage.CourageImmune`, { feature: reason.feature ?? "", paladin: reason.paladin ?? "" });
  if (reason.who === "mastery") return game.i18n.localize(CONFIG.DND5E.weaponMasteries?.[reason.key]?.label ?? reason.key);
  if (reason.who === "range") return game.i18n.localize(`${I18N}.Advantage.${reason.out ? "OutOfRange" : "LongRange"}`);
  if (reason.who === "foe") return game.i18n.format(`${I18N}.Advantage.NearbyFoe`, { foe: reason.foe ?? "" });
  if (reason.who === "pack") return game.i18n.localize(`${I18N}.Advantage.PackTactics`);
  if (reason.who === "feat") return game.i18n.localize(`${I18N}.Advantage.Sharpshooter`);
  if (reason.who === "mark") return reason.target ? game.i18n.format(`${I18N}.Advantage.Target`, { target: reason.target, condition: reason.spell ?? "" }) : reason.spell ?? "";
  if (reason.who === "offer") return game.i18n.format(`${I18N}.Advantage.${card ? "OfferUsed" : "Offer"}`, { feature: reason.feature ?? "", by: reason.by ?? "" });
  if (reason.who === "reckless") return reason.feature ?? "";
  if (reason.who === "brutal") return game.i18n.format(`${I18N}.Advantage.${card ? "BrutalUsed" : "Brutal"}`, { feature: reason.feature ?? "" });
  if (reason.who === "crit") return game.i18n.localize(`${I18N}.Advantage.${card ? "CritHit" : "CritIfHit"}`);
  if (reason.key === "proneDistance") {
    return game.i18n.format(`${I18N}.Advantage.${reason.near ? "ProneNear" : "ProneFar"}`, { target: reason.target ?? "" });
  }
  const name = conditionName(reason.status);
  return reason.who === "target"
    ? game.i18n.format(`${I18N}.Advantage.Target`, { target: reason.target ?? "", condition: name })
    : name;
}

/** Hover text on a chip: "Disadvantage: you are Poisoned." */
function chipTooltip(reason) {
  if (reason.who === "ac5e") return ac5eTooltip(reason);
  if (reason.who === "aura") return auraTooltip(reason);
  if (reason.who === "potent") return game.i18n.format(`${I18N}.Advantage.PotentWhy`, { feature: reason.feature ?? "", bonus: signed(String(reason.bonus ?? "")) });
  if (reason.who === "dice") return diceText(reason, "Why");
  if (reason.who === "courage") return game.i18n.format(`${I18N}.Advantage.CourageWhy`, { feature: reason.feature ?? "", paladin: reason.paladin ?? "" });
  if (reason.who === "immune") return game.i18n.format(`${I18N}.Advantage.CourageImmuneWhy`, { feature: reason.feature ?? "", paladin: reason.paladin ?? "" });
  if (reason.who === "mark") return markTooltip(reason);
  if (reason.who === "offer") {
    return game.i18n.format(`${I18N}.Advantage.OfferWhy.${reason.key}`, { feature: reason.feature ?? "", by: reason.by ?? "", target: reason.offer?.target ?? "" });
  }
  if (reason.who === "reckless") return game.i18n.format(`${I18N}.Advantage.${reason.ask ? "RecklessAsk" : "RecklessWhy"}`, { feature: reason.feature ?? "" });
  if (reason.who === "brutal") return game.i18n.format(`${I18N}.Advantage.BrutalWhy`, { feature: reason.feature ?? "" });
  // Reasons that change no advantage say only why.
  if (reason.who === "feat") {
    return game.i18n.format(`${I18N}.Advantage.Sharpshooter${reason.kind === "foe" ? "Foe" : "Long"}Why`, { target: reason.target ?? "", distance: reason.distance ?? "", normal: reason.normal ?? "", foe: reason.foe ?? "" });
  }
  if (reason.who === "crit") {
    return game.i18n.format(`${I18N}.Advantage.CritWhy`, { target: reason.target ?? "", condition: conditionName(reason.status) });
  }
  if (reason.out) {
    return game.i18n.format(`${I18N}.Advantage.OutOfRangeWhy`, { target: reason.target ?? "", distance: reason.distance ?? "", limit: reason.limit ?? "" });
  }
  const mode = reason.mode > 0 ? "Advantage" : "Disadvantage";
  let why;
  if (reason.key === "proneDistance") {
    why = game.i18n.format(`${I18N}.Advantage.Why.${reason.near ? "ProneNear" : "ProneFar"}`, { target: reason.target ?? "" });
  } else if (reason.who === "range") {
    why = game.i18n.format(`${I18N}.Advantage.Why.LongRange`, { target: reason.target ?? "", distance: reason.distance ?? "", normal: reason.normal ?? "" });
  } else if (reason.who === "foe") {
    why = game.i18n.format(`${I18N}.Advantage.Why.NearbyFoe`, { foe: reason.foe ?? "" });
  } else if (reason.who === "pack") {
    why = game.i18n.format(`${I18N}.Advantage.Why.PackTactics`, { ally: reason.ally ?? "", target: reason.target ?? "" });
  } else if (reason.who === "mastery") {
    why =game.i18n.format(`${I18N}.Advantage.Why.${reason.key === "sap" ? "Sap" : "Vex"}`, { target: reason.target ?? "" });
  } else if (reason.who === "target") {
    why = game.i18n.format(`${I18N}.Advantage.Why.Target`, { target: reason.target ?? "", condition: conditionName(reason.status) });
  } else {
    why = game.i18n.format(`${I18N}.Advantage.Why.Self`, { condition: conditionName(reason.status) });
  }
  return game.i18n.format(`${I18N}.Advantage.${mode}`, { why });
}

/** Hover text for a spell's mark (0.9.8). */
function markTooltip(reason) {
  const values = { spell: reason.spell ?? "", target: reason.target ?? "", by: reason.guard ?? reason.by ?? "" };
  if (reason.outlinedSelf) return game.i18n.format(`${I18N}.Advantage.MarkOutlinedWhy`, values);
  // Sundering Blow: a bonus, used up by this attack
  if (reason.part) return game.i18n.format(`${I18N}.Advantage.MarkBonusWhy`, { ...values, bonus: signed(reason.part) });
  let why;
  if (reason.guard) {
    why = game.i18n.format(`${I18N}.Advantage.Why.MarkGuard`, values);
  } else if (reason.studied) {
    why = game.i18n.format(`${I18N}.Advantage.Why.MarkStudied`, values);
  } else if (reason.key === "stunningStrike") {
    why = game.i18n.format(`${I18N}.Advantage.Why.MarkStunning`, values);
  } else if (reason.key === "crusher" || reason.key === "slasher") {
    why = game.i18n.format(`${I18N}.Advantage.Why.${reason.key === "crusher" ? "MarkCrusher" : "MarkSlasher"}`, values);
  } else if (reason.key === "reckless" || reason.key === "steadyAim") {
    why = game.i18n.format(`${I18N}.Advantage.Why.${reason.key === "reckless" ? "MarkReckless" : "MarkSteady"}`, values);
  } else if (reason.by) {
    why = game.i18n.format(`${I18N}.Advantage.Why.MarkBy`, values);
  } else if (reason.type) {
    const type = CONFIG.DND5E.creatureTypes?.[reason.type];
    why = game.i18n.format(`${I18N}.Advantage.Why.MarkType`, { ...values, type: type ? game.i18n.localize(type.label) : reason.type });
  } else {
    why = game.i18n.format(`${I18N}.Advantage.Why.${reason.target ? "MarkTarget" : "MarkSelf"}`, values);
  }
  const parts = [game.i18n.format(`${I18N}.Advantage.${reason.mode > 0 ? "Advantage" : "Disadvantage"}`, { why })];
  if (reason.cancels) parts.push(game.i18n.format(`${I18N}.Advantage.MarkNoInvisible`, values));
  if (reason.effect) parts.push(game.i18n.localize(`${I18N}.Advantage.MarkOnce`));
  return parts.join(" ");
}

/** Text for the "fails automatically" chip. */
function failText(fail) {
  return game.i18n.format(`${I18N}.Advantage.AutoFail`, { condition: conditionName(fail.status) });
}

/** The chip kind for a reason: "adv", "dis", "crit", "warn" (out of range) or "bonus" (AC5E). */
function chipKind(reason) {
  if (reason.who === "crit" || reason.threshold) return "crit";
  if (reason.who === "courage" || reason.who === "immune" || reason.who === "feat" || reason.who === "brutal") return "ward";
  if (reason.part || reason.who === "dice") return "bonus";
  if (reason.who === "mark" && !reason.mode) return "ward";
  if (reason.out) return "warn";
  return reason.mode > 0 ? "adv" : "dis";
}

/** Each chip kind's icon. */
const CHIP_ICONS = { adv: "fa-arrow-up", dis: "fa-arrow-down", fail: "fa-xmark", crit: "fa-burst", warn: "fa-ruler", bonus: "fa-plus-minus", ward: "fa-shield-halved" };

/** One chip. `kind` is "adv", "dis", "fail", "crit", "warn" or "bonus". */
function makeChip(kind, text, tooltip, { button = false, off = false } = {}) {
  const chip = document.createElement(button ? "button" : "span");
  if (button) chip.type = "button";
  chip.classList.add(CHIP, `${CHIP}-${kind}`);
  if (off) chip.classList.add(`${CHIP}-off`);
  chip.dataset.tooltip = tooltip;
  chip.setAttribute("aria-label", tooltip);
  const icon = document.createElement("i");
  icon.classList.add("fa-solid", CHIP_ICONS[kind] ?? "fa-circle-info");
  const label = document.createElement("span");
  label.textContent = text;
  chip.append(icon, label);
  return chip;
}

/**
 * Chips for the chat card, under a d20 roll: one per reason that was on
 * when the roll was made, and one for an automatic failure. Called by the
 * roll modifier engine for every d20 row it draws.
 * @returns {HTMLElement[]}
 */
export function cardChips(message, roll, rollIndex, rollType) {
  // Damage rows only ever have AC5E bonus chips (0.8.0).
  if (rollType !== "d20" && rollType !== "damage") return [];
  if (!game.settings.get(MODULE_ID, "advantageCardChips")) return [];
  const data = roll?.options?.[MODULE_ID];
  if (!data) return [];
  // A crit reason only shows on the card when it made the hit critical.
  const chips = (data.reasons ?? []).filter(reason => !reason.off && (reason.who !== "crit" || reason.forced))
    .map(reason => makeChip(chipKind(reason), chipText(reason, { card: true }), chipTooltip(reason)));
  if (data.autoFail?.forced) {
    const text = failText(data.autoFail);
    const tooltip = Number.isFinite(data.autoFail.rolled)
      ? game.i18n.format(`${I18N}.Advantage.AutoFailRolled`, { text, rolled: data.autoFail.rolled })
      : text;
    chips.push(makeChip("fail", text, tooltip));
  }
  if (!chips.length) return [];
  const row = document.createElement("span");
  row.classList.add(CARD_ROW);
  row.append(...chips);
  return [row];
}

/**
 * renderD20RollConfigurationDialog: a row of chips above the dialog's
 * Advantage / Normal / Disadvantage buttons. Clicking a chip turns that
 * reason off (or back on) for this roll, and the dialog's highlighted
 * button follows. The button the player clicks still decides the roll.
 */
function onRenderDialog(app, html) {
  const element = html instanceof HTMLElement ? html : app.element;
  if (!element) return;
  element.querySelector(`.${DIALOG_ROW}`)?.remove();

  const data = (app.config?.rolls ?? []).find(roll => roll.options?.[MODULE_ID])?.options[MODULE_ID];
  if (!data) return;

  const chips = (data.reasons ?? []).map((reason, index) => {
    const chip = makeChip(chipKind(reason), chipText(reason), chipTooltip(reason), { button: true, off: reason.off });
    chip.addEventListener("click", event => {
      event.preventDefault();
      toggleReason(app, index);
    });
    return chip;
  });
  if (data.autoFail) {
    const chip = makeChip("fail", failText(data.autoFail), failText(data.autoFail), { button: true, off: data.autoFail.off });
    chip.addEventListener("click", event => {
      event.preventDefault();
      toggleReason(app, "autoFail");
    });
    chips.push(chip);
  }
  if (!chips.length) return;

  const row = document.createElement("div");
  row.classList.add(DIALOG_ROW);
  const hint = document.createElement("p");
  hint.classList.add("hint");
  hint.textContent = game.i18n.localize(`${I18N}.Advantage.DialogHint`);
  row.append(...chips, hint);

  const buttons = element.querySelector(".dialog-buttons, [data-application-part='buttons']");
  if (buttons) buttons.before(row);
  else (element.querySelector(".window-content") ?? element).append(row);
}

/**
 * Turn one reason (or the automatic failure) off or on in the dialog.
 * app.config is the dialog's own copy of the roll settings: it builds the
 * final rolls from it when a button is clicked, so the change carries
 * through to the roll and the card.
 */
function toggleReason(app, index) {
  for (const roll of app.config?.rolls ?? []) {
    const data = roll.options?.[MODULE_ID];
    if (!data) continue;
    const item = index === "autoFail" ? data.autoFail : data.reasons?.[index];
    if (!item) continue;
    item.off = !item.off;
    // Brutal Strike needs Reckless declared (0.9.11)
    linkBrutal(data.reasons ?? [], item);
    applyReasons(roll.options);
    applyParts(roll);
    if (!data.damage) setAdvantageMode(roll.options, app.config);
  }
  // rebuild() remakes the rolls and keeps what was typed in the dialog, but
  // only redraws the formulas. The buttons part is redrawn so the button
  // dnd5e picks as the default (autofocus) follows the change.
  app.rebuild?.();
  Promise.resolve(app.render({ parts: ["buttons"] })).then(() => {
    app.element?.querySelector(".dialog-buttons [autofocus]")?.focus();
  }).catch(() => {});
}

/** Start the advantage engine. Called from main.js during "init". */
export function initAdvantage() {
  Hooks.on("dnd5e.preRollD20TestV2", (config, dialog, message) => {
    try {
      onPreRoll(config, dialog, message);
    } catch (err) {
      console.error(`${MODULE_ID} | advantage reasons failed`, err);
    }
  });
  Hooks.on("dnd5e.postD20TestRollConfiguration", rolls => {
    try {
      onPostConfiguration(rolls);
    } catch (err) {
      console.error(`${MODULE_ID} | automatic save failure failed`, err);
    }
  });
  Hooks.on("dnd5e.postBuildAttackRollConfig", (process, config, index, options) => {
    try {
      onPostBuildAttack(process, config, index, options);
    } catch (err) {
      console.error(`${MODULE_ID} | attack mode change failed`, err);
    }
  });
  initMarks();
  Hooks.on("dnd5e.rollAttackV2", (rolls, data) => {
    onRollAttack(rolls, data).catch(err => console.error(`${MODULE_ID} | using up Sap, Vex, Hiding or Guiding Bolt failed`, err));
  });
  // 0.9.11: a save uses up Staggering Blow
  Hooks.on("dnd5e.rollSavingThrow", rolls => {
    onRollSave(rolls).catch(err => console.error(`${MODULE_ID} | using up a save mark failed`, err));
  });
  // The damage dialog gets the same chips for AC5E damage bonuses (0.8.0).
  for (const hook of ["renderD20RollConfigurationDialog", "renderDamageRollConfigurationDialog"]) {
    Hooks.on(hook, (app, html) => {
      try {
        onRenderDialog(app, html);
      } catch (err) {
        console.error(`${MODULE_ID} | roll dialog chips failed`, err);
      }
    });
  }

  // AC5E flags (0.8.0): damage bonuses, "once" effects on damage rolls, and
  // the GM's side of using up a target's "once" effect.
  Hooks.on("dnd5e.preRollDamageV2", config => {
    try {
      onPreDamage(config);
    } catch (err) {
      console.error(`${MODULE_ID} | AC5E damage bonus failed`, err);
    }
  });
  Hooks.on("dnd5e.postDamageRollConfiguration", rolls => {
    consumeOnce(rolls).catch(err => console.error(`${MODULE_ID} | using up an AC5E "once" effect failed`, err));
  });
  initAc5eFlags();
}
