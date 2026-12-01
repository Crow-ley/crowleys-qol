import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard, pickOption } from "../../util.js";
import { isDamageMessage, addRollToMessage, rolledEntry, getRolls, isHealing } from "../rolls.js";
import { registerFeatureOption } from "../feature-options.js";
import { isHurt } from "./colossus-slayer.js";
import { isRaging } from "./rage-upkeep.js";
import { changeSpent, activityAvailable, findLinkedItem } from "../items.js";
import { normalizeDie } from "../dice.js";
import { speakerToken, withinFeet } from "../distance.js";
import {
  rollExtraDamage, weaponOf, isAttackDamage, knownMiss, damageTargets, struckToken, damageTypeLabel,
  usedThisTurn, markUsedThisTurn, currentTurnKey, ownTurn
} from "../damage-bonus.js";

// Strike dice into the hit's own roll (How and Why 7z). `scale` and `byLevel` are PHB 2.2.0 fallbacks.

const DEFINITIONS = [
  {
    id: "divineStrike", setting: "divineStrikeEnabled", icon: "fa-cross",
    identifiers: ["divine-strike", "blessed-strikes-divine-strike"], scale: "scale.cleric.divine-strike",
    byLevel: { class: "cleric", steps: [[1, "1d8"], [14, "2d8"]] },
    types: ["necrotic", "radiant"], flag: "divineStrikeTurn", hit: weaponHit, yourTurn: true
  },
  {
    id: "primalStrike", setting: "primalStrikeEnabled", icon: "fa-bolt",
    identifiers: ["primal-strike", "elemental-fury-primal-strike"], scale: "scale.druid.elemental-fury",
    byLevel: { class: "druid", steps: [[1, "1d8"], [15, "2d8"]] },
    types: ["cold", "fire", "lightning", "thunder"], flag: "primalStrikeTurn", hit: attackHit, yourTurn: true
  },
  {
    id: "dreadfulStrikes", setting: "dreadfulStrikesEnabled", icon: "fa-ghost",
    identifiers: ["dreadful-strikes"], scale: "scale.fey.dreadful-strike",
    byLevel: { class: "ranger", steps: [[1, "1d4"], [11, "1d6"]] },
    types: ["psychic"], flag: "dreadfulStrikesTurn", hit: weaponHit, perTarget: true
  },
  {
    id: "dreadAmbusher", setting: "dreadAmbusherEnabled", icon: "fa-moon",
    identifiers: ["dread-ambusher"], scale: "scale.gloom.dreadful-strike",
    byLevel: { class: "ranger", steps: [[1, "2d6"], [11, "2d8"]] },
    types: ["psychic"], flag: "dreadAmbusherTurn", hit: weaponHit, spends: true
  },
  {
    id: "polarStrikes", setting: "polarStrikesEnabled", icon: "fa-snowflake",
    identifiers: ["frigid-explorer"], scale: "scale.frigid-explorer.die",
    byLevel: { class: "ranger", steps: [[3, "1d4"], [11, "1d6"]] },
    types: ["cold"], flag: "polarStrikesTurn", hit: weaponHit, perTarget: true
  },
  {
    id: "pullOfDeath", setting: "pullOfDeathEnabled", icon: "fa-skull",
    identifiers: ["circle-of-mortality"], scale: "scale.circle-of-mortality.death-die",
    byLevel: { class: "cleric", steps: [[3, "1d4"], [11, "1d6"]] },
    types: ["necrotic"], flag: "pullOfDeathTurn", hit: attackOrSpellHit, gate: aimedAtHurt
  },
  {
    id: "arcaneJolt", setting: "arcaneJoltEnabled", icon: "fa-bolt",
    identifiers: ["arcane-jolt"], scale: "scale.arcane-jolt.dice",
    byLevel: { class: "artificer", steps: [[9, "2d6"], [15, "4d6"]] },
    types: ["force"], flag: "arcaneJoltTurn", hit: magicWeaponHit, spends: true
  },
  {
    id: "lightningLauncher", setting: "lightningLauncherEnabled", icon: "fa-bolt-lightning",
    identifiers: ["lightning-launcher"], scale: "",
    types: ["lightning"], flag: "lightningLauncherTurn", hit: launcherHit, yourTurn: true
  },
  {
    // Tasha's items are 2014, so both rules and the item on the sheet is the gate
    id: "giantsMight", setting: "giantsMightEnabled", icon: "fa-hand-fist",
    identifiers: ["giants-might"], scale: "scale.rune-knight.die",
    weaponType: true, types: [], flag: "giantsMightTurn", hit: weaponHit, yourTurn: true, gate: imbuedMight, rules: ["modern", "legacy"]
  },
  {
    id: "geniesWrath", setting: "geniesWrathEnabled", icon: "fa-hat-wizard",
    identifiers: ["genies-wrath"], scale: "", flat: true,
    types: ["bludgeoning", "thunder", "fire", "cold"], patron: { dao: "bludgeoning", djinni: "thunder", efreeti: "fire", marid: "cold" },
    flag: "geniesWrathTurn", hit: isAttackDamage, yourTurn: true, rules: ["modern", "legacy"]
  },
  {
    // 1.3.4. `build` works the dice out from the sheet; `spends` as a function returns { holder, uses }; `typeOf` fixes the type
    id: "divineFury", setting: "divineFuryEnabled", icon: "fa-fire",
    identifiers: ["divine-fury"], types: ["necrotic", "radiant"], flag: "divineFuryTurn", hit: weaponHit, yourTurn: true,
    gate: (message, actor) => isRaging(actor), build: furyDice
  },
  {
    id: "handOfHarm", setting: "handOfHarmEnabled", icon: "fa-hand",
    identifiers: ["hand-of-harm"], types: ["necrotic"], flag: "handOfHarmTurn", hit: unarmedHit,
    spends: focusHolder, build: harmDice
  },
  {
    id: "psionicStrike", setting: "psionicStrikeEnabled", icon: "fa-brain",
    identifiers: ["psionic-power"], types: ["force"], flag: "psionicStrikeTurn", hit: weaponHit, yourTurn: true,
    match: hasPsionicStrike, spends: itemHolder, gate: withinThirty, build: psionicDice
  },
  {
    id: "celestialRevelation", setting: "celestialRevelationEnabled", icon: "fa-dove",
    identifiers: ["celestial-revelation"], flat: true, types: ["necrotic", "radiant"], flag: "celestialRevelationTurn",
    hit: attackOrSpellHit, yourTurn: true, gate: (message, actor) => !!revelationMarker(actor),
    typeOf: actor => revelationMarker(actor)?.getFlag(MODULE_ID, REVELATION_FLAG)
  }
];

function weaponHit(message) {
  return !!weaponOf(message);
}

/** A weapon or Wild Shape form hit: any attack that isn't a spell. */
function attackHit(message) {
  return !!weaponOf(message) || (isAttackDamage(message) && message.getAssociatedItem?.()?.type !== "spell");
}

/** A weapon or spell damage roll that isn't healing (Pull of Death). */
function attackOrSpellHit(message) {
  if (attackHit(message)) return true;
  if (message.getAssociatedItem?.()?.type !== "spell") return false;
  return !isHealing(getRolls(message)[0]);
}

/** Pull of Death needs a target missing hit points, when the targets are known. */
function aimedAtHurt(message) {
  const targets = damageTargets(message);
  return !targets.length || targets.some(isHurt);
}

/** A weapon with the magical property or a bonus (Arcane Jolt). */
function magicWeaponHit(message) {
  const weapon = weaponOf(message);
  return !!weapon && (!!weapon.system.properties?.has("mgc") || Number(weapon.system.magicalBonus) > 0);
}

/** A hit with the Armorer's launcher, which is itself the feature item. */
function launcherHit(message) {
  return weaponOf(message)?.identifier === "lightning-launcher";
}

/** A weapon hit with an Unarmed Strike (Hand of Harm). */
function unarmedHit(message) {
  return weaponOf(message)?.identifier === "unarmed-strike";
}

/** Psionic Strike reaches a target within 30 feet of the fighter, when both tokens are known. */
function withinThirty(message) {
  const from = speakerToken(message);
  const to = struckToken(message);
  return !from || !to || from.parent !== to.parent || withinFeet(from, to, 30);
}

/** Giant's Might works while an effect its activity applied is on. */
function imbuedMight(message, actor, feature) {
  return actor.appliedEffects.some(effect => !effect.disabled
    && String(effect.system?.origin?.activity ?? effect.origin ?? "").startsWith(feature.uuid));
}

/** The scale value's dice like "1d8", or "" when the actor has none yet. */
function scaleDice(actor, path) {
  const value = foundry.utils.getProperty(actor.getRollData(), path);
  const formula = String(value?.formula ?? value ?? "");
  return /^\d*d\d+$/.test(formula) ? formula : "";
}

/** The rule's dice for the actor's level in the class, or "" without the class. */
function levelDice(actor, { class: cls, steps } = {}) {
  if (!cls) return "";
  const level = actor.classes?.[cls]?.system?.levels ?? 0;
  return steps.filter(([min]) => level >= min).at(-1)?.[1] ?? "";
}

/** Fixed dice like "2d8" from an activity's first damage part, or "". */
function activityDice(activity) {
  const part = activity?.damage?.parts?.[0];
  if (!part) return "";
  if (part.custom?.enabled) {
    const formula = String(part.custom.formula ?? "").trim();
    return /^\d*d\d+$/.test(formula) ? formula : "";
  }
  return part.number > 0 && part.denomination > 0 ? `${part.number}d${part.denomination}` : "";
}

/** The unlocked damage activity with fixed dice and the highest level gate (3.0.0 data), or null. */
function bestActivity(feature, actor) {
  let best = null;
  for (const activity of feature.system.activities ?? []) {
    if (activity.type !== "damage" || !activityAvailable(activity, actor)) continue;
    const dice = activityDice(activity);
    const min = activity.visibility?.level?.min ?? 0;
    if (dice && (!best || min > best.min)) best = { activity, dice, min };
  }
  return best;
}

/** Whoever holds Dread Ambusher's uses: its activity (2.2.0) or the item (3.0.0's itemUses). */
function useHolder(feature, chosen) {
  const consumes = (activity, type) => activity?.consumption?.targets?.some(target => target.type === type
    && (type !== "itemUses" || !target.target || target.target === feature.id));
  const activities = [chosen, ...(feature.system.activities ?? [])].filter(Boolean);
  const activity = activities.find(each => consumes(each, "activityUses"));
  if (activity) return activity.uses?.max ? { holder: activity, uses: activity.uses } : { holder: feature, uses: feature.system.uses };
  return activities.some(each => consumes(each, "itemUses")) ? { holder: feature, uses: feature.system.uses } : null;
}

/** "1d8 + 3" from dice and a modifier, "1d8" at 0. */
function plus(dice, mod) {
  return mod ? `${dice} ${mod < 0 ? "-" : "+"} ${Math.abs(mod)}` : dice;
}

/** One die of a scale value ("1d8" from the Martial Arts die), or "". */
function scaleDie(actor, path) {
  const value = foundry.utils.getProperty(actor.getRollData(), path);
  return normalizeDie(value?.die) ?? normalizeDie(value?.formula) ?? "";
}

/** Divine Fury: 1d6 plus half the Barbarian level, rounded down (the PHB activity's bonus). */
function furyDice(actor) {
  const dice = plus("1d6", Math.floor((actor.classes?.barbarian?.system?.levels ?? 0) / 2));
  return { dice, formula: dice };
}

/** Hand of Harm: one Martial Arts die plus the Wisdom modifier. */
function harmDice(actor) {
  const die = scaleDie(actor, "scale.monk.die");
  const dice = die && plus(die, actor.system.abilities?.wis?.mod ?? 0);
  return { dice, formula: dice };
}

/** Psionic Strike: one Psi Warrior Energy Die plus the Intelligence modifier. */
function psionicDice(actor) {
  const die = scaleDie(actor, "scale.psi-warrior.die");
  const dice = die && plus(die, actor.system.abilities?.int?.mod ?? 0);
  return { dice, formula: dice };
}

/** Soulknife and Psi Warrior both have a "psionic-power" item: only the Psi Warrior's has a Psionic Strike activity. */
function hasPsionicStrike(item) {
  return [...(item.system.activities ?? [])].some(activity => activity.id === PSIONIC_STRIKE || /^psionic strike$/i.test(activity.name ?? ""));
}

/** Hand of Harm spends a Focus Point: the item its activity consumes from. */
function focusHolder(actor, feature) {
  const focus = findLinkedItem(actor, feature, "monks-focus");
  return focus?.system.uses ? { holder: focus, uses: focus.system.uses } : null;
}

/** The feature's own uses (Psionic Power's Energy Dice). */
function itemHolder(actor, feature) {
  return feature.system.uses ? { holder: feature, uses: feature.system.uses } : null;
}

/** The actor's feature for this row: the first item with an identifier that passes `match`. */
function findFeature(actor, def) {
  for (const identifier of def.identifiers) {
    for (const item of actor?.identifiedItems?.get(identifier) ?? []) {
      if (!item.getFlag("dnd5e", "cachedFor") && (!def.match || def.match(item))) return item;
    }
  }
  return null;
}

/** The actor's strike feature, its dice and (Dread Ambusher) its use holder, or null. */
export function strikeInfo(actor, id) {
  const def = DEFINITIONS.find(each => each.id === id);
  const feature = def && findFeature(actor, def);
  if (!feature) return null;
  if (def.build) {
    const { dice = "", formula = "" } = def.build(actor, feature) ?? {};
    return { feature, dice, formula, holder: typeof def.spends === "function" ? def.spends(actor, feature) : null };
  }
  if (def.flat) {
    // Genie's Wrath and Celestial Revelation: the proficiency bonus, no dice
    const prof = actor.system.attributes?.prof;
    return { feature, dice: prof > 0 ? String(prof) : "", formula: "@prof", holder: null };
  }
  const best = bestActivity(feature, actor);
  const dice = best?.dice || (def.scale && scaleDice(actor, def.scale)) || levelDice(actor, def.byLevel);
  return { feature, dice, formula: dice, holder: def.spends ? useHolder(feature, best?.activity) : null };
}

function spendStrikeUse({ holder, uses }) {
  if (holder.documentName === "Item") return changeSpent(holder, 1);
  return holder.update({ "uses.spent": (uses.spent ?? 0) + 1 });
}

/* Dreadful Strikes: the targets already hit this turn */

function targetIds(message) {
  const ids = damageTargets(message).map(target => target.uuid);
  return ids.length ? ids : ["none"];
}

function usedTargets(actor, flag) {
  const key = currentTurnKey(actor);
  const saved = actor.getFlag(MODULE_ID, flag);
  return key && saved?.turn === key ? saved.targets ?? [] : [];
}

async function markTargets(actor, flag, ids) {
  const key = currentTurnKey(actor);
  if (key) await actor.setFlag(MODULE_ID, flag, { turn: key, targets: [...usedTargets(actor, flag), ...ids] });
}

/** Has this strike no use left this turn for this hit? */
function spentThisTurn(def, actor, message) {
  if (def.perTarget) return targetIds(message).every(id => usedTargets(actor, def.flag).includes(id));
  return usedThisTurn(actor, def.flag);
}

/** Ask which damage type, with the last pick selected. Returns the type, or null. */
async function pickType(def, actor, name, dice) {
  const last = actor.getFlag(MODULE_ID, `${def.id}Type`);
  const type = await pickOption({
    title: name,
    icon: def.icon,
    intro: escape(game.i18n.format(`${I18N}.StrikeDice.Pick`, { name, dice })),
    options: def.types.map(key => ({ value: key, label: game.i18n.localize(CONFIG.DND5E.damageTypes?.[key]?.label ?? key), detail: dice })),
    initial: def.types.includes(last) ? last : def.types[0],
    confirm: game.i18n.localize(`${I18N}.StrikeDice.Confirm`)
  });
  if (type) await actor.setFlag(MODULE_ID, `${def.id}Type`, type);
  return type;
}

const PATRON_FLAG = "patron";

/** The damage type: the hit's own (Giant's Might), the patron's (Genie's Wrath), the only one, or a pick. Null means cancelled. */
async function typeFor(def, actor, feature, name, dice) {
  if (def.weaponType) return undefined;
  if (def.typeOf) return def.typeOf(actor, feature);
  const patron = def.patron?.[feature.getFlag(MODULE_ID, PATRON_FLAG)];
  if (patron) return patron;
  return def.types.length > 1 ? pickType(def, actor, name, dice) : def.types[0];
}

/** Genie's Wrath's patron, asked when the feature is added like Hunter's Prey (feature-options.js). */
export function initGeniesWrath() {
  registerFeatureOption({
    identifier: "genies-wrath", flag: PATRON_FLAG, choices: ["dao", "djinni", "efreeti", "marid"], lang: "StrikeDice.geniesWrath.Patron",
    icon: "fa-hat-wizard", enabled: () => setting("geniesWrathEnabled"), askAfterRest: false
  });
}

/* Celestial Revelation: a 1 minute marker. Only Heavenly Wings and Searing Radiance leave an effect on the Aasimar, and Necrotic Shroud none. */

const REVELATION_FLAG = "revelation";
const NECROTIC_SHROUD = "CbkwF9PTlPUvnv7Q";
const PSIONIC_STRIKE = "FxJXB4BPlBnJLF7q";

/** The transformation marker that is on and hasn't run out. */
function revelationMarker(actor) {
  return (actor?.effects ?? []).find(effect => effect.getFlag?.(MODULE_ID, REVELATION_FLAG) && !effect.disabled && !effect.duration?.expired) ?? null;
}

/** dnd5e.postUseActivity: using a transformation puts a marker on the Aasimar, which the player deletes when it ends early. */
async function onRevelationUse(activity) {
  const item = activity?.item;
  const actor = item?.actor;
  if (item?.system?.identifier !== "celestial-revelation" || !actor?.isOwner || !setting("celestialRevelationEnabled")) return;
  const old = actor.effects.filter(effect => effect.getFlag(MODULE_ID, REVELATION_FLAG)).map(effect => effect.id);
  if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
  const type = activity.id === NECROTIC_SHROUD || /necrotic/i.test(activity.name ?? "") ? "necrotic" : "radiant";
  await ActiveEffect.implementation.create({
    // Named after the feature, so it never matches the tray's own "Heavenly Wings" effect
    name: `${item.name}: ${activity.name || type}`,
    img: item.img,
    description: game.i18n.format(`${I18N}.StrikeDice.celestialRevelation.Marker`, { feature: escape(item.name), type: damageTypeLabel(type) }),
    duration: { value: 60, units: "seconds" },
    system: { origin: { activity: activity.uuid } },
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    flags: { [MODULE_ID]: { [REVELATION_FLAG]: type } }
  }, { parent: actor });
}

export function initCelestialRevelation() {
  Hooks.on("dnd5e.postUseActivity", guard("placing Celestial Revelation's marker", onRevelationUse));
}

function makeStrike(def) {
  const name = () => game.i18n.localize(`${I18N}.StrikeDice.${def.id}.Name`);
  return {
    id: def.id,
    rollType: "damage",
    rules: def.rules ?? ["modern"],
    oncePerRoll: true,
    enabled: () => setting(def.setting),

    findSource(actor, { message }) {
      if (!isDamageMessage(message) || !def.hit(message) || knownMiss(message)) return null;
      // "Once on each of your turns"
      if (def.yourTurn && !ownTurn(actor)) return null;
      const { feature, dice, holder } = strikeInfo(actor, def.id) ?? {};
      if (!dice || spentThisTurn(def, actor, message) || (def.gate && !def.gate(message, actor, feature))) return null;
      if (def.spends && !(holder?.uses?.value > 0)) return null;
      return {
        uuid: feature.uuid,
        name: name(),
        img: feature.img,
        label: game.i18n.format(`${I18N}.StrikeDice.Use`, { name: escape(name()), dice })
      };
    },

    async use({ message, rollIndex, actor, source: feature }) {
      if (spentThisTurn(def, actor, message)) {
        ui.notifications.warn(game.i18n.format(`${I18N}.StrikeDice.AlreadyUsed`, { name: name() }));
        return;
      }
      const { dice, formula, holder } = strikeInfo(actor, def.id) ?? {};
      if (!dice) return;
      if (def.spends && !(holder?.uses?.value > 0)) {
        ui.notifications.warn(game.i18n.format(`${I18N}.StrikeDice.NoUses`, { name: name() }));
        return;
      }
      const type = await typeFor(def, actor, feature, name(), dice);
      // Closed or cancelled (a weapon-typed strike has no type of its own)
      if (!type && !def.weaponType) return;

      const roll = await rollExtraDamage(actor, message, rollIndex, formula, { type, flavor: name() });
      await addRollToMessage(message, roll, rolledEntry(this.id, { name: name(), img: feature.img }, roll, { type }));

      // Spent after the roll is saved, so a failure never costs a use
      if (holder) await spendStrikeUse(holder);
      if (def.perTarget) await markTargets(actor, def.flag, targetIds(message));
      else await markUsedThisTurn(actor, def.flag);
    },

    usedTooltip(entry) {
      return game.i18n.format(`${I18N}.StrikeDice.Used`, { name: escape(entry.name), formula: entry.formula, result: entry.result });
    }
  };
}

export const [
  divineStrike, primalStrike, dreadfulStrikes, dreadAmbusher, polarStrikes, pullOfDeath, arcaneJolt, lightningLauncher, giantsMight, geniesWrath,
  divineFury, handOfHarm, psionicStrike, celestialRevelation
] = DEFINITIONS.map(makeStrike);
