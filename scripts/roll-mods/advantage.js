import { MODULE_ID, I18N } from "../constants.js";
import { setting, ticked, ruleOn, guard, escape } from "../util.js";
import { forceTotal, rollTarget, rulesVersion } from "./rolls.js";
import { gapIn, withinFeet, oneTarget } from "./distance.js";
import { featureItem } from "./items.js";
import { hasEffectFrom } from "./damage-bonus.js";
import { ac5eReasons, consumeOnce, initAc5eFlags } from "./ac5e-flags.js";
import { potentReasons } from "./modifiers/potent-spellcasting.js";
import { breakerReasons } from "./modifiers/mage-slayer.js";
import { metamagicSaveReasons, distantCovers } from "./modifiers/metamagic.js";
import { sculptSaveReasons } from "./modifiers/sculpt-spells.js";
import { strikeSaveReasons } from "./smite-spells.js";
import { damageDiceReasons } from "./damage-dice.js";
import { MARK_RULES, DECLARED_RULES, AIMED_RULES, BRUTAL_RULES, STUNNING_RULES, CRITICAL_RULES, MANEUVER_RULES, MOCKERY_RULES, CHIP_MARK_RULES, PULSE_RULES, DUEL_RULES, addMarkReasons, useUpMarks, initMarks, aimedAt, sourceItem } from "./marks.js";
import { eldritchStrikeReasons, onEldritchStrikeRoll } from "./modifiers/feature-marks.js";
import { sharesTurn } from "./initiative-groups.js";
import { declaredOffers, spendOffers } from "./modifiers/declared-reactions.js";
import { recklessReasons, asksReckless, onRecklessRoll } from "./modifiers/reckless-attack.js";
import { luckyReasons, luckyOffers } from "./modifiers/lucky.js";
import { tidesReasons } from "./modifiers/d20-add-ons.js";
import { restoreOffers } from "./modifiers/restore-balance.js";
import { onStudiedRoll } from "./modifiers/aimed-attacks.js";
import { brutalReasons, asksBrutal, linkBrutal } from "./modifiers/brutal-strike.js";

// Advantage engine (How and Why 7j to 7n): reasons set on dnd5e.preRollD20TestV2, shown as tags.

const ADVANTAGE = 1;
const DISADVANTAGE = -1;

/** Feature rules added in 1.1.1 that aren't marks. */
export const FEATURE_RULES = ["grappler", "assassinate", "psychicDefenses"];

/** Feature rules added in 1.2.4. */
export const TAG_RULES = ["streetJustice", "lastStand", "strikeFear"];

/** Save tags added in 1.2.5. */
export const SAVE_TAG_RULES = ["brave", "feyAncestry", "dwarvenResilience", "magicResistance"];

/** Every condition rule, in the order the setting lists them. */
export const CONDITION_RULES = [
  "blinded", "frightened", "grappled", "invisible", "poisoned", "prone", "restrained",
  "paralyzed", "petrified", "stunned", "unconscious", "exhaustion", "encumbered",
  "dodging", "hiding", "proneDistance", "autoCrit", "longRange", "nearbyFoe",
  "sharpshooter", "packTactics",
  ...MARK_RULES, ...DECLARED_RULES, ...AIMED_RULES, ...BRUTAL_RULES, ...STUNNING_RULES, ...CRITICAL_RULES, ...MANEUVER_RULES, ...MOCKERY_RULES,
  ...CHIP_MARK_RULES, ...FEATURE_RULES, ...TAG_RULES, ...SAVE_TAG_RULES, ...PULSE_RULES, ...DUEL_RULES
];

// Rules added after 0.6.0. settings.js ticks each batch once in worlds with an older saved list.
export const DISTANCE_RULES = ["dodging", "hiding", "proneDistance", "autoCrit", "longRange", "nearbyFoe"];
export const FEAT_RULES = ["sharpshooter", "packTactics"];

/** An attack within 5 feet of a creature with one of these is a Critical Hit if it hits. */
const AUTO_CRIT = ["paralyzed", "unconscious"];

/** A creature with one of these fails Strength and Dexterity saves. */
const AUTO_FAIL = ["paralyzed", "petrified", "stunned", "unconscious"];

/** Attacks against a creature with one of these have advantage. */
const TARGET_ADVANTAGE = ["blinded", "paralyzed", "petrified", "restrained", "stunned", "unconscious"];

const CHIP = "crowleys-qol-chip";
const DIALOG_ROW = "crowleys-qol-dialog-chips";
const CARD_ROW = "crowleys-qol-card-chips";

/* -------------------------------------------- */
/*  Small helpers                               */
/* -------------------------------------------- */

/** dnd5e's hasConditionEffect rules: immunity wins, "exhaustion-3" means level 3 or more. */
function has(actor, status) {
  if (!actor) return false;
  const [id, level] = status.split("-");
  if (actor.system.traits?.ci?.value?.has?.(id)) return false;
  if (level) return Number(level) <= (actor.system.conditions?.[id] ?? actor.system.attributes?.[id] ?? 0);
  return actor.statuses?.has(id) ?? false;
}

/** "Restrained" for "restrained". Dodging and Hiding are dnd5e statuses, not conditions. */
function conditionName(status) {
  const [id, level] = status.split("-");
  const config = CONFIG.DND5E.conditionTypes?.[id] ?? CONFIG.DND5E.statusEffects?.[id];
  const name = config ? game.i18n.localize(config.name ?? config.label ?? id) : id;
  return level ? `${name} ${level}` : name;
}

/** The rule key a status belongs to ("exhaustion-3" is "exhaustion"). */
function ruleKey(status) {
  return status.split("-")[0];
}

/** From each Grappled effect's origin. A status set from the token HUD has none (null). */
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

function masteryEffects(actor, key) {
  return (actor?.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, "mastery") === key && effect.active !== false && !effect.disabled);
}


/* -------------------------------------------- */
/*  Distance helpers                            */
/* -------------------------------------------- */

/** dnd5e's own rule: Dodging ends while Incapacitated or at Speed 0. */
function isDodging(actor) {
  if (!has(actor, "dodging") || has(actor, "incapacitated")) return false;
  return ![...(CONFIG.DND5E.conditionEffects?.noMovement ?? [])].some(status => has(actor, status));
}

/** An unlinked actor's own token, else this user's selected one, else the first on the scene. */
function attackerToken(actor) {
  if (!actor) return null;
  if (actor.isToken) return actor.token ?? null;
  const controlled = (globalThis.canvas?.tokens?.controlled ?? []).find(token => token.actor === actor);
  if (controlled) return controlled.document;
  return actor.getActiveTokens?.(false, true)?.[0] ?? null;
}

function within5(a, b) {
  return withinFeet(a, b, 5);
}

/** "30 ft", in dnd5e's own formatting when it is there. */
function formatDistance(value, units) {
  const rounded = Math.round(value * 10) / 10;
  try {
    return globalThis.dnd5e?.utils?.formatLength?.(rounded, units) ?? `${rounded} ${units ?? ""}`.trim();
  } catch {
    return `${rounded} ${units ?? ""}`.trim();
  }
}

/** A ranged weapon, a thrown one or a ranged spell. */
function isRangedAttack(activity, mode) {
  const type = activity?.getActionType?.(mode) ?? activity?.actionType ?? "";
  return type.startsWith("r");
}

/** { normal, long, units }, or null for Self. Melee is reach or 5 ft, Touch is 5 ft. */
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
  // dnd5e copies long range into value for activities, so there is only one number
  return { normal: range.value, long: range.value, units: range.units };
}

/** Sharpshooter: the rule is on, the actor has the feat and this is a weapon attack. */
function sharpshooterApplies(actor, activity) {
  return ruleOn("sharpshooter") && activity?.item?.type === "weapon" && !!featureItem(actor, "sharpshooter");
}

/** Pack Tactics: an able ally within 5 ft of the target, other than the attacker. */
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

/** Hit points at or below dnd5e's Bloodied threshold (half by default). */
export function isBloodied(actor) {
  const hp = actor.system?.attributes?.hp;
  if (!hp?.effectiveMax) return false;
  const pct = hp.pct ?? (hp.value / hp.effectiveMax) * 100;
  return pct <= (hp.bloodied ?? 50);
}

/** The Street Justice item of a creature that grapples the victim, when the attacker is another creature on its side. */
function streetJustice(actor, token, victim) {
  for (const source of grapplers(victim)) {
    if (!source || source.uuid === actor.uuid) continue;
    const item = featureItem(source, "street-justice");
    if (!item) continue;
    const holder = source.token ?? source.getActiveTokens?.(false, true)?.[0] ?? source.prototypeToken;
    const mine = token ?? actor.prototypeToken;
    if (holder && mine && holder.disposition === mine.disposition) return item;
  }
  return null;
}

/** An able, visible enemy within 5 ft of a ranged attacker, unless Crossbow Expert or Spell Sniper applies. */
function nearbyFoe(actor, token, activity) {
  if (!token?.parent) return null;
  const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;
  const enemy = token.disposition === FRIENDLY ? HOSTILE : token.disposition === HOSTILE ? FRIENDLY : null;
  if (enemy === null) return null;

  const modern = rulesVersion() === "modern";
  const spell = (activity?.actionType ?? "").endsWith("sak");
  if (spell && modern && featureItem(actor, "spell-sniper")) return null;
  if (!spell && featureItem(actor, "crossbow-expert")) {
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

/** Reasons as { key, mode, who, ... }: mode 1 advantage, -1 disadvantage, 0 a tag only. */
function attackReasons(actor, target, ability, { activity = null, mode = null, token = undefined } = {}) {
  const reasons = [];
  const self = (status, mode) => {
    if (ruleOn(ruleKey(status)) && has(actor, status)) reasons.push({ key: ruleKey(status), mode, who: "self", status });
  };

  // dnd5e defines these attack disadvantage lists but never reads them
  for (const status of CONFIG.DND5E.conditionEffects?.attackDisadvantage ?? []) self(status, DISADVANTAGE);
  if (CONFIG.DND5E.abilities?.[ability]?.type === "physical") {
    for (const status of CONFIG.DND5E.conditionEffects?.physicalAttackDisadvantage ?? []) {
      if (ruleOn("encumbered") && has(actor, status)) reasons.push({ key: "encumbered", mode: DISADVANTAGE, who: "self", status });
    }
  }

  for (const status of ["blinded", "prone", "restrained"]) self(status, DISADVANTAGE);
  reasons.push(...frightenedReasons(actor));
  self("invisible", ADVANTAGE);

  // Last Stand (Purple Dragon Commandant): Advantage while Bloodied
  const lastStand = ruleOn("lastStand") ? featureItem(actor, "purple-dragon-commandant") : null;
  if (lastStand && isBloodied(actor)) {
    reasons.push({ key: "lastStand", mode: ADVANTAGE, who: "feature", feature: lastStand.name, why: "LastStand" });
  }

  // 2024 Grappled: disadvantage on attacks against anyone but the grappler
  if (rulesVersion() === "modern" && ruleOn("grappled") && has(actor, "grappled")) {
    const sources = grapplers(actor);
    const atGrappler = !!target?.actor && sources.some(source => source && source.uuid === target.actor.uuid);
    if (!atGrappler) reasons.push({ key: "grappled", mode: DISADVANTAGE, who: "self", status: "grappled" });
  }

  // The target's conditions, only with exactly one target
  const victim = target?.actor;
  if (victim) {
    for (const status of TARGET_ADVANTAGE) {
      if (ruleOn(status) && has(victim, status)) reasons.push({ key: status, mode: ADVANTAGE, who: "target", status, target: target.name });
    }
    if (ruleOn("invisible") && has(victim, "invisible")) {
      reasons.push({ key: "invisible", mode: DISADVANTAGE, who: "target", status: "invisible", target: target.name });
    }
    // Grappler: Advantage against a creature you grapple
    const grappler = ruleOn("grappler") ? featureItem(actor, "grappler") : null;
    if (grappler && has(victim, "grappled") && grapplers(victim).some(source => source?.uuid === actor.uuid)) {
      reasons.push({ key: "grappler", mode: ADVANTAGE, who: "feature", feature: grappler.name, target: target.name, why: "Grappler" });
    }
    // Street Justice: allies of the holder have Advantage against a creature the holder grapples
    const justice = ruleOn("streetJustice") && has(victim, "grappled") ? streetJustice(actor, token, victim) : null;
    if (justice) {
      reasons.push({ key: "streetJustice", mode: ADVANTAGE, who: "feature", feature: justice.name, target: target.name, why: "StreetJustice" });
    }
    // Strike Fear: Advantage against a creature its Terrify left Frightened
    const fear = ruleOn("strikeFear") ? featureItem(actor, "strike-fear") : null;
    if (fear && hasEffectFrom(victim, "frightened", actor, fear)) {
      reasons.push({ key: "strikeFear", mode: ADVANTAGE, who: "feature", feature: fear.name, target: target.name, why: "StrikeFear" });
    }
    // Assassinate: Advantage in round one against a creature that hasn't taken its turn
    const assassin = ruleOn("assassinate") ? featureItem(actor, "assassinate") : null;
    if (assassin && notYetActed(target)) {
      reasons.push({ key: "assassinate", mode: ADVANTAGE, who: "feature", feature: assassin.name, target: target.name, why: "Assassinate" });
    }
  }

  // Sap: disadvantage on this creature's next attack. Vex: advantage on the next attack against that creature.
  if (ticked("masteries", "sap")) {
    for (const effect of masteryEffects(actor, "sap")) reasons.push({ key: "sap", mode: DISADVANTAGE, who: "mastery", effect: effect.uuid });
  }
  if (ticked("masteries", "vex") && target) {
    for (const effect of masteryEffects(actor, "vex")) {
      if (aimedAt(effect, target)) reasons.push({ key: "vex", mode: ADVANTAGE, who: "mastery", effect: effect.uuid, target: target.name });
    }
  }

  // Hiding counts like being unseen, and the attack uses it up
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
  return addMarkReasons(reasons, actor, target, "attack");
}

/** The reasons that depend on how far apart the tokens are. None when the attacker has no token. */
function distanceReasons(actor, target, activity, mode, token) {
  const reasons = [];
  if (!token) return reasons;
  const victim = target?.actor;
  const sameScene = !!victim && target.parent === token.parent;

  if (sameScene) {
    const close = within5(token, target);

    // Prone target: Advantage from within 5 feet, Disadvantage from farther
    if (ruleOn("proneDistance") && has(victim, "prone")) {
      reasons.push({ key: "proneDistance", mode: close ? ADVANTAGE : DISADVANTAGE, who: "target", status: "prone", target: target.name, near: close });
    }

    // Paralyzed or Unconscious within 5 feet: a hit is a Critical Hit
    const helpless = AUTO_CRIT.find(status => has(victim, status));
    if (ruleOn("autoCrit") && close && helpless) {
      reasons.push({ key: "autoCrit", mode: 0, who: "crit", status: helpless, target: target.name });
    }

    if (ruleOn("packTactics") && featureItem(actor, "pack-tactics")) {
      const ally = packAlly(token, target);
      if (ally) reasons.push({ key: "packTactics", mode: ADVANTAGE, who: "pack", target: target.name, ally: ally.name });
    }

    // Long range and out of range
    const range = ruleOn("longRange") ? attackRange(activity, mode) : null;
    const gap = range ? gapIn(token, target, range.units) : null;
    if (range && gap !== null) {
      const distance = formatDistance(gap, range.units);
      if (gap > range.long + 0.01) {
        // The numbers let Distant Spell check its doubled range later
        reasons.push({
          key: "longRange", mode: 0, who: "range", out: true, target: target.name, distance, limit: formatDistance(range.long, range.units),
          gap, long: range.long, units: range.units, touch: activity?.item?.type !== "weapon" && activity?.range?.units === "touch"
        });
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

  // An enemy within 5 feet of a ranged attacker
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

/** Round 1 of a started combat and this token hasn't taken its turn (one under way counts as taken). Core's roundJoined covers late joiners. */
function notYetActed(token) {
  const joinedNow = c => c.combatants?.some?.(each => each.tokenId === token.id && c.round === (each.roundJoined ?? 1));
  const combat = game.combats?.find(c => c.started && joinedNow(c));
  if (!combat || !token.actor || sharesTurn(combat, token.actor)) return false;
  const index = (combat.turns ?? []).findIndex(each => each.tokenId === token.id);
  return index > (combat.turn ?? 0);
}

/** Save tags for a condition: Advantage to avoid it, or to end one the save's source applied. Items count while worn (and attuned). */
const CONDITION_SAVES = [
  { key: "psychicDefenses", items: ["psychic-defenses"], statuses: ["charmed", "frightened"], why: "Psychic" },
  { key: "brave", items: ["brave"], statuses: ["frightened"], why: "Brave" },
  { key: "feyAncestry", items: ["fey-ancestry"], statuses: ["charmed"], why: "FeyAncestry" },
  {
    key: "dwarvenResilience", statuses: ["poisoned"], why: "Poison",
    items: ["dwarven-resilience", "construct-resilience", "poison-tolerant", "belt-of-dwarvenkind", "periapt-of-health", "necklace-of-adaptation"]
  }
];

/** Magic Resistance and the items that copy it. These four say "against spells" only. */
const MAGIC_RESISTANCE = [
  "magic-resistance", "blessing-of-magic-resistance", "robe-of-the-archmagi", "spellguard-shield", "ebonbane",
  "mantle-of-spell-resistance", "scarab-of-protection", "ring-of-spell-turning", "staff-of-the-magi"
];
const SPELLS_ONLY = new Set(["mantle-of-spell-resistance", "scarab-of-protection", "ring-of-spell-turning", "staff-of-the-magi"]);

/** A feature, or a worn item that is attuned when it needs to be. */
function inUse(item) {
  const system = item.system ?? {};
  if (!("equipped" in system)) return true;
  return !!system.equipped && (system.attunement !== "required" || !!system.attuned);
}

/** The first item of these identifiers the actor has in use. */
function heldItem(actor, identifiers) {
  for (const identifier of identifiers) {
    const item = featureItem(actor, identifier);
    if (item && inUse(item)) return item;
  }
  return null;
}

/** Is this save about these statuses? "end" when it can end one its source applied, else "avoid" when its card applies one, else null. */
export function aboutStatus(actor, message, statuses) {
  const source = saveSourceItem(message);
  const ends = !!source && (actor.appliedEffects ?? []).some(effect => !effect.disabled
    && statuses.some(status => effect.statuses?.has?.(status)) && sourceItem(effect)?.uuid === source.uuid);
  if (ends) return "end";
  return appliesStatus(message, statuses) ? "avoid" : null;
}

/** Psychic Defenses, Brave, Fey Ancestry, Dwarven Resilience and Magic Resistance tags on a save. */
function conditionSaveReasons(actor, message) {
  const reasons = [];
  for (const row of CONDITION_SAVES) {
    const item = ruleOn(row.key) ? heldItem(actor, row.items) : null;
    const about = item ? aboutStatus(actor, message, row.statuses) : null;
    if (about) reasons.push({ key: row.key, mode: ADVANTAGE, who: "feature", feature: item.name, why: `${row.why}${about === "avoid" ? "Avoid" : "End"}` });
  }
  const magic = ruleOn("magicResistance") ? magicalSource(message) : null;
  const resist = magic ? heldItem(actor, MAGIC_RESISTANCE.filter(id => magic === "spell" || !SPELLS_ONLY.has(id))) : null;
  if (resist) reasons.push({ key: "magicResistance", mode: ADVANTAGE, who: "feature", feature: resist.name, why: "MagicResistance" });
  return reasons;
}

/** The reasons for an ability check. dnd5e already handles Poisoned and Exhaustion. */
function checkReasons(actor) {
  return addMarkReasons(frightenedReasons(actor), actor, null, "check");
}

/* -------------------------------------------- */
/*  Paladin auras                               */
/* -------------------------------------------- */

/** The features' identifiers on dnd5e's Paladin items. */
export const AURA = "aura-of-protection";
export const COURAGE = "aura-of-courage";
export const DEVOTION = "aura-of-devotion";

/** 10 feet, or 30 from Paladin level 18. */
export function auraReach(paladin) {
  return (paladin.classes?.paladin?.system?.levels ?? 0) >= 18 ? 30 : 10;
}

/** An aura works while its paladin isn't Incapacitated or dead. */
export function auraActive(paladin) {
  return !has(paladin, "incapacitated") && !has(paladin, "dead");
}

/** The paladin's Charisma modifier, at least +1. */
export function auraBonus(paladin) {
  return Math.max(1, paladin.system.abilities?.cha?.mod ?? 0);
}

/** The paladin's own aura bonus that dnd5e's "Protected" effect already added. */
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

/** Every paladin whose aura the roller stands in, measured from attackerToken(). */
function aurasAround(actor, identifier) {
  return aurasAroundToken(attackerToken(actor), identifier);
}

/** Paladins whose aura this token stands in, as { paladin, token, feature }. */
export function aurasAroundToken(token, identifier) {
  const found = [];
  if (!token?.parent) return found;
  const actor = token.actor;
  for (const other of token.parent.tokens) {
    if (other.disposition !== token.disposition) continue;
    const paladin = other.actor;
    const feature = featureItem(paladin, identifier);
    if (!feature || !auraActive(paladin)) continue;
    const self = other === token || (!!actor && paladin === actor);
    if (!self && !withinFeet(token, other, auraReach(paladin))) continue;
    found.push({ paladin, token: other, feature });
  }
  return found;
}

/** In a 2024 Aura of Courage the Frightened disadvantage becomes an empty tag. */
function frightenedReasons(actor) {
  if (!ruleOn("frightened")) return [];
  const frightened = has(actor, "frightened");
  // The Courage marker makes the creature immune, so has() says no while the effect is still there
  const warded = !frightened && courageMarked(actor) && frightenedEffect(actor);
  if (!frightened && !warded) return [];
  // A Frightened effect someone chose to "Apply anyway" gets past the aura
  const forced = (actor?.effects ?? []).some(effect => effect.getFlag?.(MODULE_ID, "frightenedAnyway") && !effect.disabled);
  if (!forced && rulesVersion() === "modern" && setting("auraOfCourage")) {
    const [source] = aurasAround(actor, COURAGE);
    if (source) {
      return [{ key: "courage", mode: 0, who: "courage", status: "frightened", paladin: source.token.name, feature: source.feature.name }];
    }
  }
  return frightened ? [{ key: "frightened", mode: DISADVANTAGE, who: "self", status: "frightened" }] : [];
}


/** The card a save was rolled from: a roll config's origin id, or a posted save's originating message. */
function saveOrigin(message) {
  const originId = message?.data?.system?.origin;
  return originId ? game.messages?.get(originId) : (message?.getOriginatingMessage?.() ?? null);
}

/** The item behind a save's card, or null. */
export function saveSourceItem(message) {
  try {
    return saveOrigin(message)?.getAssociatedItem?.() ?? null;
  } catch {
    return null;
  }
}

/** "spell" for a save from a spell's card, "magic" for one from an item with the Magical property, else null. */
export function magicalSource(message) {
  const item = saveSourceItem(message);
  if (!item) return null;
  if (item.type === "spell") return "spell";
  return item.system?.properties?.has?.("mgc") ? "magic" : null;
}

/** Does the activity behind this save (a roll config or a posted save) apply one of these statuses? Read synchronously. */
export function appliesStatus(message, statuses) {
  const origin = saveOrigin(message);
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
    if (statuses.some(status => hasStatus(effect, status))) return true;
  }
  return false;
}

/** An effect's statuses are a Set on a document and an array on a compendium index entry. */
function hasStatus(effect, status) {
  const list = effect?.statuses;
  if (list instanceof Set) return list.has(status);
  return Array.isArray(list) && list.includes(status);
}

/** PHB class features link their conditions to effect compendiums, so those indexes carry statuses for appliesStatus(). */
function indexEffectStatuses() {
  const config = CONFIG.ActiveEffect;
  if (config && !config.compendiumIndexFields?.includes("statuses")) {
    config.compendiumIndexFields = [...(config.compendiumIndexFields ?? []), "statuses"];
  }
  // Foundry only loads extra index fields on getIndex()
  Hooks.once("ready", () => {
    for (const pack of game.packs?.filter(each => each.documentName === "ActiveEffect") ?? []) {
      pack.getIndex().catch(err => console.error(`${MODULE_ID} | indexing ${pack.collection} failed`, err));
    }
  });
}

/** Auras that grant immunity to a condition a save could apply: Courage (Frightened), Devotion (Charmed). */
const IMMUNE_AURAS = [
  { key: "courageImmune", item: COURAGE, setting: "auraOfCourage", status: "frightened" },
  { key: "devotionImmune", item: DEVOTION, setting: "auraOfDevotion", status: "charmed" }
];

/** A tag on a save against a condition that an aura the roller stands in makes it immune to. */
function courageImmuneReasons(actor, message) {
  if (rulesVersion() !== "modern") return [];
  const reasons = [];
  for (const { key, item, setting: name, status } of IMMUNE_AURAS) {
    if (!setting(name) || !appliesStatus(message, [status])) continue;
    const [source] = aurasAround(actor, item);
    if (source) reasons.push({ key, mode: 0, who: "immune", status, paladin: source.token.name, feature: source.feature.name });
  }
  return reasons;
}

/** Does the actor carry our Aura of Courage marker? */
function courageMarked(actor) {
  return (actor?.effects ?? []).some(effect => effect.getFlag?.(MODULE_ID, "auraKind") === "courage");
}

/** Is a Frightened effect on the actor, even one an immunity has silenced? */
function frightenedEffect(actor) {
  return (actor?.effects ?? []).some(effect => !effect.disabled && effect.statuses?.has("frightened"));
}

/** Aura of Protection on a save: one bonus reason for the best aura the roller stands in, or none. */
function auraReasons(actor) {
  if (!setting("auraOfProtection")) return [];

  let best = null;
  for (const { paladin, token: other, feature } of aurasAround(actor, AURA)) {
    const bonus = auraBonus(paladin);
    if (!best || bonus > best.bonus) best = { bonus, paladin: other.name, feature: feature.name };
  }
  if (!best) return [];

  // A paladin's own effect already added their modifier, so only the rest is added
  const own = ownAuraInRoll(actor);
  const added = best.bonus - own;
  if (added <= 0) return [];
  return [{ key: "auraOfProtection", mode: 0, who: "aura", part: String(added), ...best, own }];
}

/** Strength and Dexterity saves of a Paralyzed, Petrified, Stunned or Unconscious creature fail. */
function autoFailFor(actor, ability) {
  if (!setting("autoFailSaves")) return null;
  if (!["str", "dex"].includes(ability)) return null;
  const status = AUTO_FAIL.find(status => has(actor, status));
  return status ? { status } : null;
}

/* -------------------------------------------- */
/*  Applying them to the roll                   */
/* -------------------------------------------- */

/** Set a roll's options from its reasons. `base` is what the roll had before, which all-off gives back. */
function applyReasons(options) {
  const data = options?.[MODULE_ID];
  if (!data) return;
  const active = (data.reasons ?? []).filter(reason => !reason.off);
  // AC5E critical thresholds: the lowest one wins
  if (data.base && "criticalSuccess" in data.base) {
    const base = data.base.criticalSuccess;
    const thresholds = active.filter(reason => reason.threshold).map(reason => reason.threshold);
    if (thresholds.length) options.criticalSuccess = Math.min(Number.isFinite(base) ? base : 20, ...thresholds);
    else if (Number.isFinite(base)) options.criticalSuccess = base;
    else delete options.criticalSuccess;
  }
  // Damage rolls have no advantage
  if (data.damage) return;
  // Brutal Strike gives up every Advantage on the roll
  const forgo = active.some(reason => reason.forgo);
  // Restore Balance takes both away
  const even = active.some(reason => reason.even);
  options.advantage = !even && !forgo && (!!data.base?.advantage || active.some(reason => reason.mode > 0));
  options.disadvantage = !even && (!!data.base?.disadvantage || active.some(reason => reason.mode < 0));
}

/** Bonus formulas of the reasons that are on. data.parts tracks ours, so this can run again. */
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

/** dnd5e.preRollD20TestV2: before every attack, check and save. Initiative is left to dnd5e. */
function onPreRoll(config, dialog, message) {
  const names = new Set((config.hookNames ?? []).map(name => String(name).toLowerCase()));
  if (names.has("initiativedialog")) return;

  let actor;
  let reasons = [];
  let autoFail = null;
  let mode;
  let ability;
  if (names.has("attack")) {
    actor = config.subject?.actor;
    if (actor?.documentName !== "Actor") return;
    const picked = pickAttackMode(config.subject, config.attackMode ?? null);
    if (picked) config.attackMode = picked;
    mode = config.attackMode ?? config.rolls?.[0]?.options?.attackMode ?? null;
    ability = config.ability ?? config.subject?.ability ?? null;
    reasons = reasonsForAttack(config.subject, ability, mode);
    warnOutOfRange(reasons, config.subject);
    reasons.push(...ac5eReasons("attack", actor, oneTarget()));
    // Open the dialog to ask about Reckless or Brutal Strike, even on an RSR quick roll
    if (asksReckless(reasons, config) || asksBrutal(reasons, config)) dialog.configure = true;
  } else if (names.has("savingthrow")) {
    actor = config.subject;
    if (actor?.documentName !== "Actor") return;
    autoFail = autoFailFor(actor, config.ability);
    const concentration = names.has("concentration") || !!config.isConcentration;
    const breaker = concentration ? breakerReasons(actor) : [];
    const own = [
      ...auraReasons(actor), ...courageImmuneReasons(actor, message), ...breaker, ...metamagicSaveReasons(actor, message, { concentration }), ...sculptSaveReasons(actor, message),
      ...conditionSaveReasons(actor, message), ...eldritchStrikeReasons(actor, message), ...strikeSaveReasons(actor, message), ...ac5eReasons("save", actor), ...luckyReasons(actor), ...tidesReasons(actor)
    ];
    reasons = addMarkReasons(own, actor, null, "save");
  } else if (names.has("abilitycheck")) {
    actor = config.subject;
    if (actor?.documentName !== "Actor") return;
    reasons = [...checkReasons(actor), ...ac5eReasons("check", actor), ...luckyReasons(actor), ...tidesReasons(actor)];
  } else return;
  const moded = !!config.advantage || !!config.disadvantage || (config.rolls ?? []).some(roll => roll.options?.advantage || roll.options?.disadvantage);
  reasons.push(...restoreOffers(actor, attackerToken(actor), reasons, moded));

  // Attacks always keep the mode the reasons were worked out for (see onPostBuildAttack)
  if (!reasons.length && !autoFail && mode === undefined) return;
  const thresholds = reasons.some(reason => reason.threshold);
  for (const roll of config.rolls ?? []) {
    roll.options ??= {};
    const base = { advantage: !!roll.options.advantage, disadvantage: !!roll.options.disadvantage };
    // The roll's own critical threshold, kept only when an AC5E flag may change it
    if (thresholds) base.criticalSuccess = roll.options.criticalSuccess ?? null;
    roll.options[MODULE_ID] = {
      reasons: foundry.utils.deepClone(reasons),
      base,
      ...(autoFail ? { autoFail: { ...autoFail } } : {}),
      ...(mode !== undefined ? { mode, ability } : {})
    };
    applyReasons(roll.options);
    applyParts(roll);
  }
}

/** dnd5e.preRollDamageV2: bonus parts and dice tags for the first damage roll. */
function onPreDamage(config, dialog, message) {
  const actor = config.subject?.actor;
  if (actor?.documentName !== "Actor") return;
  const roll = config.rolls?.[0];
  if (!roll) return;
  const reasons = [...ac5eReasons("damage", actor, oneTarget()), ...potentReasons(config.subject), ...damageDiceReasons(config, message)];
  if (!reasons.length) return;
  roll.options ??= {};
  roll.options[MODULE_ID] = { reasons: foundry.utils.deepClone(reasons), base: {}, damage: true };
  applyParts(roll);
}

/** Thrown when the one target is out of reach, melee when in reach (setting autoThrown). */
function pickAttackMode(activity, current) {
  if (!setting("autoThrown")) return null;
  const item = activity?.item;
  if (item?.type !== "weapon" || !item.system.properties?.has?.("thr")) return null;
  const modes = (item.system.attackModes ?? []).map(option => option.value).filter(Boolean);
  const melee = modes.filter(value => !value.startsWith("thrown") && value !== "ranged");
  if (!modes.includes("thrown") || !melee.length) return null;

  const target = oneTarget();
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

/** All the reasons for an attack made with this activity in this mode. */
function reasonsForAttack(activity, ability, mode) {
  const target = oneTarget();
  const reasons = attackReasons(activity.actor, target, ability, { activity, mode });
  reasons.push(...recklessReasons(activity.actor, activity, ability, mode));
  reasons.push(...brutalReasons(activity.actor, activity, ability, mode, reasons));
  reasons.push(...luckyReasons(activity.actor), ...tidesReasons(activity.actor));
  // Grey tags for the GM when a creature could react
  return [...reasons, ...declaredOffers(activity.actor, target, attackerToken(activity.actor)), ...luckyOffers(activity.actor, target)];
}

/** Tell the player the target is out of range. The roll still goes ahead (the owner's choice). */
function warnOutOfRange(reasons, activity) {
  const out = reasons.find(reason => reason.out);
  if (!out) return;
  const values = { target: out.target ?? "", distance: out.distance ?? "", limit: out.limit ?? "", item: activity?.item?.name ?? "" };
  const distant = distantCovers(activity?.actor, activity, out);
  const warning = text("OutOfRangeWarn", values);
  ui.notifications?.warn(distant ? `${warning} ${text("OutOfRangeDistant", { feature: distant.name })}` : warning);
}

/** Same reason, for keeping a click when the list is worked out again. */
function sameReason(a, b) {
  return a.key === b.key && a.who === b.who && a.status === b.status && a.target === b.target && a.mode === b.mode
    && a.uuid === b.uuid && a.kind === b.kind && a.by === b.by;
}

/** The dialog's highlighted button reads advantageMode, which dnd5e set before the dialog opened. */
function setAdvantageMode(options, config) {
  const { ADV_MODE } = CONFIG.Dice.D20Roll;
  if (options[MODULE_ID]?.reasons?.some(reason => reason.even && !reason.off)) {
    options.advantageMode = ADV_MODE.NORMAL;
    return;
  }
  const advantage = options.advantage || config?.advantage;
  const disadvantage = options.disadvantage || config?.disadvantage;
  options.advantageMode = advantage && !disadvantage ? ADV_MODE.ADVANTAGE
    : disadvantage && !advantage ? ADV_MODE.DISADVANTAGE : ADV_MODE.NORMAL;
}

/** The attack mode or ability changed in the dialog, so the reasons are redone, keeping clicks. */
function onPostBuildAttack(process, config, index, { app } = {}) {
  if (!app) return;
  const source = app.config?.rolls?.[index];
  const data = source?.options?.[MODULE_ID];
  const mode = config.options?.attackMode ?? null;
  // Same fallback as onPreRoll, so an unchanged ability never counts as a change
  const ability = config.options?.ability ?? process.ability ?? process.subject?.ability ?? null;
  if (!data || !("mode" in data)) return;
  const sameAbility = !("ability" in data) || data.ability === ability;
  if (data.mode === mode && sameAbility) return;

  // AC5E reasons don't depend on the mode and their parts are already in the roll. Restore Balance stays as it was.
  const reasons = [
    ...reasonsForAttack(process.subject, ability, mode),
    ...(data.reasons ?? []).filter(reason => reason.who === "ac5e" || reason.key === "restoreBalance")
  ];
  for (const reason of reasons) {
    const old = data.reasons?.find(each => sameReason(each, reason));
    if (old) reason.off = old.off;
  }
  if (!data.reasons?.some(reason => reason.out)) warnOutOfRange(reasons, process.subject);
  Object.assign(data, { reasons, mode, ability });
  applyReasons(source.options);
  setAdvantageMode(source.options, app.config);

  config.options[MODULE_ID] = foundry.utils.deepClone(data);
  applyReasons(config.options);
  setAdvantageMode(config.options, app.config);

  // The dialog only redraws its formulas, so redraw the buttons once this rebuild finishes
  setTimeout(() => {
    Promise.resolve(app.render({ parts: ["buttons"] })).catch(() => {});
  }, 0);
}

/** Use up "once" effects. */
function onPostConfiguration(rolls, config) {
  consumeOnce(rolls, config?.subject?.actor ?? config?.subject).catch(err => console.error(`${MODULE_ID} | using up an AC5E "once" effect failed`, err));
}

/** Wrap evaluate() for rolls that auto-fail, auto-crit or auto-succeed. Runs after RSR's wrap, which skips a roll already wrapped. */
export function wrapForcedRolls(rolls) {
  for (const roll of rolls ?? []) {
    const data = roll.options?.[MODULE_ID];
    const fail = data?.autoFail && !data.autoFail.off;
    const crit = data?.reasons?.some(reason => reason.who === "crit" && !reason.off);
    const succeed = data?.reasons?.some(reason => reason.succeed && !reason.off);
    if (!fail && !crit && !succeed) continue;
    const evaluate = roll.evaluate;
    roll.evaluate = async function(...args) {
      const result = await evaluate.apply(this, args);
      // Careful Spell and Sculpt Spells win over an automatic failure, so the failure is skipped
      if (fail && !succeed) forceFail(this);
      if (crit) recheckForcedCrit(this);
      if (succeed) forceSucceed(this);
      return result;
    };
  }
}

/** The kept result of a d20 term, from a Roll or its saved JSON, or null. */
function keptD20(term) {
  if (term?.faces !== 20 || !Array.isArray(term.results)) return null;
  const kept = term.results.filter(result => result.active !== false);
  if (!kept.length) return null;
  const total = kept.reduce((sum, result) => sum + Number(result.count ?? result.result), 0);
  return Number.isFinite(total) ? total : null;
}

/** Auto-crit on a Roll or its saved JSON: a hit is a Critical Hit, a miss or natural 1 isn't. True when it changed. */
export function recheckForcedCrit(roll) {
  const reason = roll?.options?.[MODULE_ID]?.reasons?.find(reason => reason.who === "crit" && !reason.off);
  const d20 = roll?.terms?.[0];
  const natural = keptD20(d20);
  if (!reason || natural === null) return false;
  // The threshold before any forcing; cards forced by older builds fall back to 20
  if (!("before" in reason)) reason.before = reason.forced ? null : (roll.options.criticalSuccess ?? null);
  const base = Number(reason.before) || 20;
  const ac = rollTarget(roll);
  const fumble = natural <= (Number(d20.options?.criticalFailure ?? roll.options.criticalFailure) || 1);
  const force = ac !== null && !fumble && roll.total >= ac && natural < base;
  const threshold = force ? natural : base;
  d20.options ??= {};
  const changed = roll.options.criticalSuccess !== threshold || d20.options.criticalSuccess !== threshold || !!reason.forced !== force;
  roll.options.criticalSuccess = threshold;
  d20.options.criticalSuccess = threshold;
  reason.forced = force;
  return changed;
}

/** Every module write to a roll message (bonus, reroll, Cutting Words, undo) redoes the forced Critical Hit. */
function onPreUpdateMessage(message, changes) {
  for (const path of ["rolls", "flags.rsreforged.rolls"]) {
    const list = changes?.[path] ?? foundry.utils.getProperty(changes ?? {}, path);
    if (!Array.isArray(list)) continue;
    list.forEach((entry, index) => {
      const text = typeof entry === "string" ? entry : null;
      // Cheap skip for rolls with no auto-crit reason
      if (text !== null && !text.includes('"who":"crit"')) return;
      const data = text !== null ? JSON.parse(text) : entry;
      if (recheckForcedCrit(data) && text !== null) list[index] = JSON.stringify(data);
    });
  }
}

/** Lower an evaluated save's total to one below its DC. */
function forceFail(roll) {
  const fail = roll.options?.[MODULE_ID]?.autoFail;
  if (!fail) return;
  fail.rolled = roll.total;
  fail.forced = true;
  const dc = rollTarget(roll);
  if (dc !== null && roll.total >= dc) forceTotal(roll, dc - 1);
}

/** Raise a failed save's total to its DC (Careful Spell, Sculpt Spells). */
function forceSucceed(roll) {
  const reason = roll.options?.[MODULE_ID]?.reasons?.find(reason => reason.succeed && !reason.off);
  const dc = rollTarget(roll);
  if (!reason || dc === null || roll.total >= dc) return;
  reason.rolled = roll.total;
  reason.forced = true;
  forceTotal(roll, dc);
}

/** dnd5e.rollAttackV2: the attack was rolled, so what it used up comes off. */
async function onRollAttack(rolls, { subject } = {}) {
  const used = new Set();
  const marks = new Set();
  let unhide = false;
  // Hints the GM turned on spend their feature's cost
  await spendOffers(rolls?.[0]?.options?.[MODULE_ID]?.reasons ?? []);
  for (const roll of rolls ?? []) {
    for (const reason of roll.options?.[MODULE_ID]?.reasons ?? []) {
      if (reason.off) continue;
      if (reason.effect) (reason.who === "mark" ? marks : used).add(reason.effect);
      if (reason.consume === "hiding") unhide = true;
    }
  }
  // Sap and Vex sit on the attacker, who the roller owns
  for (const uuid of used) {
    const effect = await fromUuid(uuid);
    if (effect?.isOwner) await effect.delete();
  }
  if (marks.size) await useUpMarks([...marks], subject?.actor);
  const actor = subject?.actor;
  await onRecklessRoll(rolls, actor);
  await onStudiedRoll(rolls, actor);
  await onEldritchStrikeRoll(rolls, subject);
  // Attacking gives away a hidden attacker (the owner's choice)
  if (unhide && actor?.isOwner && actor.statuses?.has("hiding")) {
    await actor.toggleStatusEffect("hiding", { active: false });
  }
}

/** dnd5e.rollSavingThrow: once-only marks behind the save are used up. */
async function onRollSave(rolls, { subject } = {}) {
  const uuids = new Set();
  for (const roll of rolls ?? []) {
    for (const reason of roll.options?.[MODULE_ID]?.reasons ?? []) {
      if (!reason.off && reason.who === "mark" && reason.effect) uuids.add(reason.effect);
    }
  }
  if (uuids.size) await useUpMarks([...uuids], subject);
}

/* -------------------------------------------- */
/*  Drawing the tags                           */
/* -------------------------------------------- */

const text = (key, data) => game.i18n.format(`${I18N}.Advantage.${key}`, data);

/** "+1d4" or "-1d4". */
function signedFormula(formula) {
  return /^[-+]/.test(formula) ? formula : `+${formula}`;
}

/** Tag text for an AC5E reason: "Bane -1d4", "Goblin: Faerie Fire". */
function ac5eText(reason) {
  let label = reason.source ?? "";
  if (reason.kind === "bonus") label = text("Ac5eBonus", { effect: label, formula: signedFormula(reason.part ?? "") });
  else if (reason.kind === "criticalThreshold") label = text("Ac5eCrit", { effect: label, threshold: reason.threshold });
  return reason.grants ? text("Target", { target: reason.target ?? "", condition: label }) : label;
}

function ac5eTooltip(reason) {
  const from = reason.grants
    ? text("Why.Ac5eTarget", { target: reason.target ?? "", effect: reason.source ?? "" })
    : text("Why.Ac5eSelf", { effect: reason.source ?? "" });
  let tooltip;
  if (reason.kind === "bonus") tooltip = text("Ac5eBonusWhy", { formula: signedFormula(reason.part ?? ""), why: from });
  else if (reason.kind === "criticalThreshold") tooltip = text("Ac5eCritWhy", { threshold: reason.threshold, why: from });
  else tooltip = text(reason.mode > 0 ? "Advantage" : "Disadvantage", { why: from });
  return reason.once ? `${tooltip} ${game.i18n.localize(`${I18N}.Advantage.Ac5eOnce`)}` : tooltip;
}

/** Hover text for Aura of Protection, saying when the roller's own aura was already counted. */
function auraTooltip(reason) {
  const values = { feature: reason.feature ?? "", paladin: reason.paladin ?? "", formula: signedFormula(reason.part ?? ""), bonus: signedFormula(String(reason.bonus ?? "")), own: reason.own ?? 0 };
  return text(reason.own ? "AuraOwnWhy" : "AuraWhy", values);
}

function diceText(reason, kind) {
  const label = CONFIG.DND5E.damageTypes?.[reason.damageType]?.label;
  const type = label ? game.i18n.localize(label) : reason.damageType ?? "";
  const bonus = signedFormula(String(reason.bonus ?? ""));
  return game.i18n.format(`${I18N}.DamageDice.${reason.key.capitalize()}.${kind}`, { feature: reason.feature ?? "", type, bonus });
}

/** Short text on a tag: "Poisoned", "Goblin: Restrained", "Vex". */
function chipText(reason, { card = false } = {}) {
  const feature = reason.feature ?? "";
  const paladin = reason.paladin ?? "";
  switch (reason.who) {
    case "ac5e": return ac5eText(reason);
    case "aura": return text("Aura", { feature, paladin, formula: signedFormula(reason.part ?? "") });
    case "potent": return text("Potent", { feature, bonus: signedFormula(String(reason.bonus ?? "")) });
    case "dice": return diceText(reason, "Chip");
    case "courage": return text("Courage", { feature, paladin });
    case "immune": return text(reason.key === "devotionImmune" ? "DevotionImmune" : "CourageImmune", { feature, paladin });
    case "mastery": return game.i18n.localize(CONFIG.DND5E.weaponMasteries?.[reason.key]?.label ?? reason.key);
    case "range":
      if (reason.distant) return feature;
      return game.i18n.localize(`${I18N}.Advantage.${reason.out ? "OutOfRange" : "LongRange"}`);
    case "foe": return text("NearbyFoe", { foe: reason.foe ?? "" });
    case "pack": return game.i18n.localize(`${I18N}.Advantage.PackTactics`);
    case "feat": return game.i18n.localize(`${I18N}.Advantage.Sharpshooter`);
    case "mark": return reason.target ? text("Target", { target: reason.target, condition: reason.spell ?? "" }) : reason.spell ?? "";
    case "offer": return text(card ? "OfferUsed" : "Offer", { feature, by: reason.by ?? "" });
    case "reckless": return feature;
    case "lucky": return feature;
    case "tides": return feature;
    case "brutal": return text(card ? "BrutalUsed" : "Brutal", { feature });
    case "breaker": return text("Breaker", { feature, by: reason.by ?? "" });
    case "metamagic": return feature;
    case "sculpt": return feature;
    case "feature": return reason.target ? text("Target", { target: reason.target, condition: feature }) : feature;
    case "crit": return game.i18n.localize(`${I18N}.Advantage.${card ? "CritHit" : "CritIfHit"}`);
  }
  if (reason.distant) return feature;
  if (reason.key === "proneDistance") return text(reason.near ? "ProneNear" : "ProneFar", { target: reason.target ?? "" });
  const name = conditionName(reason.status);
  return reason.who === "target" ? text("Target", { target: reason.target ?? "", condition: name }) : name;
}

/** Hover text on a tag: "Disadvantage: you are Poisoned." */
function chipTooltip(reason) {
  const feature = reason.feature ?? "";
  const paladin = reason.paladin ?? "";
  const target = reason.target ?? "";
  const distance = reason.distance ?? "";
  switch (reason.who) {
    case "ac5e": return ac5eTooltip(reason);
    case "aura": return auraTooltip(reason);
    case "potent": return text("PotentWhy", { feature, bonus: signedFormula(String(reason.bonus ?? "")) });
    case "dice": return diceText(reason, "Why");
    case "courage": return text("CourageWhy", { feature, paladin });
    case "immune": return text(reason.key === "devotionImmune" ? "DevotionImmuneWhy" : "CourageImmuneWhy", { feature, paladin });
    case "mark": return markTooltip(reason);
    case "offer": return text(`OfferWhy.${reason.key}`, { feature, by: reason.by ?? "", target: reason.offer?.target ?? "" });
    case "reckless": return text(reason.ask ? "RecklessAsk" : "RecklessWhy", { feature });
    case "lucky": return text("LuckyWhy", { feature });
    case "tides": return text("TidesWhy", { feature });
    case "brutal": return text("BrutalWhy", { feature });
    case "breaker": return text("BreakerWhy", { feature, by: reason.by ?? "" });
    case "metamagic": return metamagicTooltip(reason);
    case "sculpt": return withRolled(text("SculptWhy", { feature, spell: reason.spell ?? "" }), reason);
    case "feature": return text(reason.mode > 0 ? "Advantage" : "Disadvantage", { why: text(`Why.${reason.why}`, { feature, target }) });
    // Reasons that change no advantage say only why
    case "feat": return text(`Sharpshooter${reason.kind === "foe" ? "Foe" : "Long"}Why`, { target, distance, normal: reason.normal ?? "", foe: reason.foe ?? "" });
    case "crit": return text("CritWhy", { target, condition: conditionName(reason.status) });
  }
  if (reason.distant) return text("MetamagicDistantWhy", { feature, target, distance, limit: reason.limit ?? "" });
  if (reason.out) return text("OutOfRangeWhy", { target, distance, limit: reason.limit ?? "" });

  let why;
  if (reason.key === "proneDistance") why = text(`Why.${reason.near ? "ProneNear" : "ProneFar"}`, { target });
  else if (reason.who === "range") why = text("Why.LongRange", { target, distance, normal: reason.normal ?? "" });
  else if (reason.who === "foe") why = text("Why.NearbyFoe", { foe: reason.foe ?? "" });
  else if (reason.who === "pack") why = text("Why.PackTactics", { ally: reason.ally ?? "", target });
  else if (reason.who === "mastery") why = text(`Why.${reason.key === "sap" ? "Sap" : "Vex"}`, { target });
  else if (reason.who === "target") why = text("Why.Target", { target, condition: conditionName(reason.status) });
  else why = text("Why.Self", { condition: conditionName(reason.status) });
  return text(reason.mode > 0 ? "Advantage" : "Disadvantage", { why });
}

function markTooltip(reason) {
  const values = { spell: reason.spell ?? "", target: reason.target ?? "", by: reason.guard ?? reason.by ?? "" };
  if (reason.outlinedSelf) return text("MarkOutlinedWhy", values);
  // Sundering Blow: a bonus, used up by this attack
  if (reason.part) return text("MarkBonusWhy", { ...values, bonus: signedFormula(reason.part) });
  const named = {
    stunningStrike: "MarkStunning", crusher: "MarkCrusher", slasher: "MarkSlasher", reckless: "MarkReckless", steadyAim: "MarkSteady",
    distractingStrike: "MarkDistracting", goadingAttack: "MarkGoading", viciousMockery: "MarkMocked", compelledDuel: "MarkCompelled",
    vowOfEnmity: "MarkVow", feintingAttack: "MarkFeinting", multiattackDefense: "MarkMultiattack", eldritchStrike: "MarkEldritch",
    clairvoyantCombatant: reason.selfSide ? "MarkClairvoyantSelf" : "MarkClairvoyant"
  };
  let why;
  if (reason.guard) why = text("Why.MarkGuard", values);
  else if (reason.studied) why = text("Why.MarkStudied", values);
  else if (named[reason.key]) why = text(`Why.${named[reason.key]}`, values);
  else if (reason.by) why = text("Why.MarkBy", values);
  else if (reason.type) {
    const type = CONFIG.DND5E.creatureTypes?.[reason.type];
    why = text("Why.MarkType", { ...values, type: type ? game.i18n.localize(type.label) : reason.type });
  } else why = text(`Why.${reason.target ? "MarkTarget" : "MarkSelf"}`, values);

  const parts = [text(reason.mode > 0 ? "Advantage" : "Disadvantage", { why })];
  if (reason.cancels) parts.push(text("MarkNoInvisible", values));
  if (reason.effect) parts.push(game.i18n.localize(`${I18N}.Advantage.MarkOnce`));
  return parts.join(" ");
}

function metamagicTooltip(reason) {
  const values = { feature: reason.feature ?? "", spell: reason.spell ?? "" };
  if (reason.key === "heightened") return text("MetamagicHeightenedWhy", values);
  if (reason.key === "extended") return text("MetamagicExtendedWhy", values);
  return withRolled(text("MetamagicCarefulWhy", values), reason);
}

/** A forced success also says what the save rolled before. */
function withRolled(why, reason) {
  return Number.isFinite(reason.rolled) ? `${why} ${text("MetamagicCarefulRolled", { rolled: reason.rolled })}` : why;
}

function failText(fail) {
  return text("AutoFail", { condition: conditionName(fail.status) });
}

/** The tag kind for a reason: adv, dis, crit, warn (out of range), bonus or ward (changes nothing). */
function chipKind(reason) {
  if (reason.who === "crit" || reason.threshold) return "crit";
  if (reason.who === "courage" || reason.who === "immune" || reason.who === "feat" || reason.who === "brutal") return "ward";
  if (reason.part || reason.who === "dice") return "bonus";
  if (reason.who === "mark" && !reason.mode) return "ward";
  if (reason.distant || reason.succeed || reason.even) return "ward";
  if (reason.out) return "warn";
  return reason.mode > 0 ? "adv" : "dis";
}

const CHIP_ICONS = { adv: "fa-arrow-up", dis: "fa-arrow-down", fail: "fa-xmark", crit: "fa-burst", warn: "fa-ruler", bonus: "fa-plus-minus", ward: "fa-shield-halved" };

function makeChip(kind, label, tooltip, { button = false, off = false } = {}) {
  const chip = document.createElement(button ? "button" : "span");
  if (button) chip.type = "button";
  chip.classList.add(CHIP, `${CHIP}-${kind}`);
  if (off) chip.classList.add(`${CHIP}-off`);
  // Core draws data-tooltip as HTML, and these texts carry token and effect names
  chip.dataset.tooltip = escape(tooltip);
  chip.setAttribute("aria-label", tooltip);
  const icon = document.createElement("i");
  icon.classList.add("fa-solid", CHIP_ICONS[kind] ?? "fa-circle-info");
  const span = document.createElement("span");
  span.textContent = label;
  chip.append(icon, span);
  return chip;
}

/** Tags under a roll on the chat card: one per reason that was on, and one for an automatic failure. */
export function cardChips(message, roll, rollIndex, rollType) {
  if (rollType !== "d20" && rollType !== "damage") return [];
  const data = roll?.options?.[MODULE_ID];
  if (!data || !setting("advantageCardChips")) return [];
  // A crit reason only shows when it made the hit critical
  const chips = (data.reasons ?? []).filter(reason => !reason.off && (reason.who !== "crit" || reason.forced))
    .map(reason => makeChip(chipKind(reason), chipText(reason, { card: true }), chipTooltip(reason)));
  if (data.autoFail?.forced) {
    const label = failText(data.autoFail);
    const tooltip = Number.isFinite(data.autoFail.rolled) ? text("AutoFailRolled", { text: label, rolled: data.autoFail.rolled }) : label;
    chips.push(makeChip("fail", label, tooltip));
  }
  if (!chips.length) return [];
  const row = document.createElement("span");
  row.classList.add(CARD_ROW);
  row.append(...chips);
  return [row];
}

/** A row of tags above the roll dialog's buttons. Clicking one turns that reason off or back on. */
function onRenderDialog(app, html) {
  const element = html instanceof HTMLElement ? html : app.element;
  if (!element) return;
  element.querySelector(`.${DIALOG_ROW}`)?.remove();

  const data = (app.config?.rolls ?? []).find(roll => roll.options?.[MODULE_ID])?.options[MODULE_ID];
  if (!data) return;

  const clickable = (chip, index) => {
    chip.addEventListener("click", event => {
      event.preventDefault();
      toggleReason(app, index);
    });
    return chip;
  };
  const chips = (data.reasons ?? []).map((reason, index) =>
    clickable(makeChip(chipKind(reason), chipText(reason), chipTooltip(reason), { button: true, off: reason.off }), index));
  if (data.autoFail) {
    const label = failText(data.autoFail);
    chips.push(clickable(makeChip("fail", label, label, { button: true, off: data.autoFail.off }), "autoFail"));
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

/** Turn one reason (or the automatic failure) off or on in the dialog's own copy of the roll settings. */
function toggleReason(app, index) {
  for (const roll of app.config?.rolls ?? []) {
    const data = roll.options?.[MODULE_ID];
    if (!data) continue;
    const item = index === "autoFail" ? data.autoFail : data.reasons?.[index];
    if (!item) continue;
    item.off = !item.off;
    // Brutal Strike needs Reckless declared
    linkBrutal(data.reasons ?? [], item);
    applyReasons(roll.options);
    applyParts(roll);
    if (!data.damage) setAdvantageMode(roll.options, app.config);
  }
  // rebuild() only redraws the formulas, so redraw the buttons too and keep the default one focused
  app.rebuild?.();
  Promise.resolve(app.render({ parts: ["buttons"] })).then(() => {
    app.element?.querySelector(".dialog-buttons [autofocus]")?.focus();
  }).catch(() => {});
}

export function initAdvantage() {
  Hooks.on("dnd5e.preRollD20TestV2", guard("advantage reasons", onPreRoll));
  Hooks.on("dnd5e.postD20TestRollConfiguration", guard("AC5E once effects", onPostConfiguration));
  // The generic hook fires last, and on "ready" ours is added after RSR's own
  Hooks.once("ready", () => Hooks.on("dnd5e.postRollConfiguration", guard("automatic save failure", wrapForcedRolls)));
  Hooks.on("dnd5e.postBuildAttackRollConfig", guard("attack mode change", onPostBuildAttack));
  Hooks.on("preUpdateChatMessage", guard("forced Critical Hit check", onPreUpdateMessage));
  indexEffectStatuses();
  initMarks();
  Hooks.on("dnd5e.rollAttackV2", guard("using up Sap, Vex, Hiding or a mark", onRollAttack));
  Hooks.on("dnd5e.rollSavingThrow", guard("using up a save mark", onRollSave));
  for (const hook of ["renderD20RollConfigurationDialog", "renderDamageRollConfigurationDialog"]) {
    Hooks.on(hook, guard("roll dialog tags", onRenderDialog));
  }
  Hooks.on("dnd5e.preRollDamageV2", guard("damage bonus", onPreDamage));
  Hooks.on("dnd5e.postDamageRollConfiguration", guard(`using up an AC5E "once" effect`, (rolls, config) => consumeOnce(rolls, config?.subject?.actor ?? config?.subject)));
  initAc5eFlags();
}
