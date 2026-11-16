import { MODULE_ID, I18N } from "./constants.js";
import { CONDITION_RULES, DISTANCE_RULES, FEAT_RULES } from "./roll-mods/advantage.js";
import { MARK_RULES, DECLARED_RULES, AIMED_RULES, BRUTAL_RULES, STUNNING_RULES, CRITICAL_RULES } from "./roll-mods/marks.js";

/**
 * Register every setting the module uses, in the order the settings menu
 * shows them. Called once from the "init" hook in main.js, which is the only
 * place Foundry allows settings to be registered.
 */
export function registerSettings() {
  toggle("bardicEnabled");
  game.settings.register(MODULE_ID, "bardicEffectNames", {
    name: `${I18N}.Settings.BardicEffectNames.Name`,
    hint: `${I18N}.Settings.BardicEffectNames.Hint`,
    scope: "world",
    config: true,
    type: String,
    default: "Bardic Inspiration, Inspired"
  });

  // One switch per button.
  for (const key of [
    "tacticalMindEnabled", "indomitableEnabled", "peerlessSkillEnabled", "heroicInspirationEnabled",
    "precisionAttackEnabled", "sneakAttackEnabled", "cunningStrikeEnabled"
  ]) toggle(key);
  // 0.9.0: the first reaction on someone else's roll.
  toggle("cuttingWordsEnabled");
  // 0.9.6: Shield on an attack against the caster.
  toggle("shieldEnabled");
  // 0.9.17: the monster's Parry, and both halves of Combat Inspiration.
  toggle("parryEnabled");
  toggle("combatInspirationEnabled");
  toggle("cunningStrikeAutoSaves", false);
  // 0.9.8: the GM's browser rolls Heat Metal's save and applies Heated Metal.
  toggle("heatMetalAutoSaves", false);
  // 0.9.8: start that save when the damage is rolled, with no click.
  toggle("heatMetalOnDamage", false);
  for (const key of [
    "multiRayEnabled", "chromaticOrbEnabled", "divineSmiteEnabled", "huntersMarkEnabled", "hexEnabled",
    "colossusSlayerEnabled", "savageAttackerEnabled"
  ]) toggle(key);
  // 0.9.11: Brutal Strike icon under a Reckless hit that gave up Advantage.
  toggle("brutalStrikeEnabled");
  // 0.9.12: Stunning Strike icon under a monk's hit, and who rolls its save.
  toggle("stunningStrikeEnabled");
  toggle("stunningStrikeAutoSaves", false);
  // 0.9.13: Eldritch Smite and Repelling Blast icons for warlocks.
  toggle("eldritchSmiteEnabled");
  toggle("repellingBlastEnabled");
  // 0.9.14: strike dice buttons and the Wisdom modifier on cleric and druid cantrips.
  for (const key of ["divineStrikeEnabled", "primalStrikeEnabled", "dreadfulStrikesEnabled", "dreadAmbusherEnabled", "potentSpellcastingEnabled"]) toggle(key);
  // 0.9.15: damage dice from fighting styles, Elemental Adept and Healer.
  for (const key of ["greatWeaponFightingEnabled", "thrownWeaponFightingEnabled", "elementalAdeptEnabled", "healerEnabled"]) toggle(key);
  // 0.9.16: Piercer, Crusher and Slasher icons, and their Critical Hit parts without a click.
  for (const key of ["piercerEnabled", "crusherEnabled", "slasherEnabled"]) toggle(key);
  toggle("damageFeatsAutoCritical", false);
  toggle("slasherAllSpeeds", false);
  // 0.9.9: reload icon under a firearm's attack.
  toggle("firearmReloadEnabled");
  // Reloading Steinhardt's barrels with that icon takes no bullets.
  toggle("reloadWithoutAmmo", false);

  // Weapon masteries: one multi-select instead of eight checkboxes. Foundry
  // draws a SetField setting with choices as a list of checkboxes. Labels are
  // dnd5e's own mastery names. Sap and Vex joined in 0.6.0. A world that
  // saved this setting before then keeps its saved list, so migrateSettings()
  // ticks them once.
  const masteries = ["graze", "topple", "cleave", "slow", "push", "sap", "vex", "nick"];
  game.settings.register(MODULE_ID, "masteries", {
    name: `${I18N}.Settings.Masteries.Name`,
    hint: `${I18N}.Settings.Masteries.Hint`,
    scope: "world",
    config: true,
    type: new foundry.data.fields.SetField(new foundry.data.fields.StringField({
      choices: () => Object.fromEntries(masteries.map(key => [key, { label: `DND5E.WEAPON.Mastery.${key.capitalize()}` }]))
    })),
    default: masteries
  });
  toggle("masteryAutoSaves");
  toggle("npcMasteries", false);

  // 0.6.0 advantage engine: one checkbox per condition rule, like the
  // masteries list. Each label says what the rule does.
  game.settings.register(MODULE_ID, "conditionRules", {
    name: `${I18N}.Settings.ConditionRules.Name`,
    hint: `${I18N}.Settings.ConditionRules.Hint`,
    scope: "world",
    config: true,
    type: new foundry.data.fields.SetField(new foundry.data.fields.StringField({
      choices: () => Object.fromEntries(CONDITION_RULES.map(key => [key, { label: `${I18N}.Settings.ConditionRules.${key.capitalize()}` }]))
    })),
    default: CONDITION_RULES
  });
  // 0.9.9: reaction buttons that add Disadvantage to an attack already rolled
  toggle("lateAdvantage", false);
  // 0.9.10: Studied Attacks marks a miss even when players can't see hit or miss
  toggle("studiedAutomatic", false);
  // 0.9.10: each player chooses whether the attack dialog opens to ask about Reckless
  game.settings.register(MODULE_ID, "recklessAsk", {
    name: `${I18N}.Settings.RecklessAsk.Name`,
    hint: `${I18N}.Settings.RecklessAsk.Hint`,
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
  toggle("autoFailSaves");
  // 0.7.0: switch a Thrown weapon between melee and thrown by distance.
  toggle("autoThrown");
  toggle("advantageCardChips");
  // 0.8.0: read the plain AC5E flags DDB Importer puts on effects.
  toggle("ac5eFlags");
  // 0.8.3: Aura of Protection on allies' saves.
  toggle("auraOfProtection");
  // 0.9.1: a token icon on creatures in the aura (aura-marker.js).
  toggle("auraMarker");
  // 0.8.5: Aura of Courage ignores Frightened for allies in the aura.
  toggle("auraOfCourage");

  // Hidden: has migrateSettings() already added each batch of new choices
  // in this world? One flag per batch (see ADDED_CHOICES).
  for (const { flag } of ADDED_CHOICES) {
    game.settings.register(MODULE_ID, flag, {
      scope: "world",
      config: false,
      type: Boolean,
      default: false
    });
  }
}

/**
 * An on/off world setting. Its language keys are Settings.<Key>.Name and
 * .Hint, where Key is the setting key with a capital first letter
 * (divineSmiteEnabled reads Settings.DivineSmiteEnabled).
 */
function toggle(key, value = true) {
  const Key = key[0].toUpperCase() + key.slice(1);
  game.settings.register(MODULE_ID, key, {
    name: `${I18N}.Settings.${Key}.Name`,
    hint: `${I18N}.Settings.${Key}.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: value
  });
}

/**
 * Choices added to a multi-select setting after it first shipped. A world
 * that saved the setting earlier keeps its saved list, so these would start
 * unticked there. migrateSettings() ticks each batch once.
 *   0.6.0: Sap and Vex in Weapon Mastery Buttons.
 *   0.7.0: the distance rules in Condition Rules.
 *   0.9.7: Sharpshooter and Pack Tactics in Condition Rules.
 *   0.9.8: the spell marks in Condition Rules.
 *   0.9.9: Protection, Warding Flare and Shadowy Dodge in Condition Rules.
 *   0.9.10: Reckless Attack, Steady Aim and Studied Attacks in Condition Rules.
 *   0.9.11: Staggering and Sundering Blow in Condition Rules.
 *   0.9.12: Stunning Strike in Condition Rules.
 *   0.9.16: Crusher and Slasher in Condition Rules.
 */
const ADDED_CHOICES = [
  { flag: "sapVexAdded", setting: "masteries", keys: ["sap", "vex"] },
  { flag: "distanceRulesAdded", setting: "conditionRules", keys: DISTANCE_RULES },
  { flag: "featRulesAdded", setting: "conditionRules", keys: FEAT_RULES },
  { flag: "markRulesAdded", setting: "conditionRules", keys: MARK_RULES },
  { flag: "declaredRulesAdded", setting: "conditionRules", keys: DECLARED_RULES },
  { flag: "aimedRulesAdded", setting: "conditionRules", keys: AIMED_RULES },
  { flag: "brutalRulesAdded", setting: "conditionRules", keys: BRUTAL_RULES },
  { flag: "stunningRulesAdded", setting: "conditionRules", keys: STUNNING_RULES },
  { flag: "criticalRulesAdded", setting: "conditionRules", keys: CRITICAL_RULES }
];

/**
 * One-time fixes to saved settings, run on "ready" by the active GM only,
 * since only a GM may change world settings. Each batch's flag stops it
 * happening again, so a GM who unticks one of them later keeps that choice.
 */
export async function migrateSettings() {
  if (!game.users.activeGM?.isSelf) return;
  for (const { flag, setting, keys } of ADDED_CHOICES) {
    if (game.settings.get(MODULE_ID, flag)) continue;
    const saved = new Set(game.settings.get(MODULE_ID, setting) ?? []);
    const missing = keys.filter(key => !saved.has(key));
    if (missing.length) {
      for (const key of missing) saved.add(key);
      await game.settings.set(MODULE_ID, setting, saved);
    }
    await game.settings.set(MODULE_ID, flag, true);
  }
}
