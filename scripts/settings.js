import { MODULE_ID, I18N } from "./constants.js";
import { forgetSettings } from "./util.js";
import { CONDITION_RULES, DISTANCE_RULES, FEAT_RULES } from "./roll-mods/advantage.js";
import { MARK_RULES, DECLARED_RULES, AIMED_RULES, BRUTAL_RULES, STUNNING_RULES, CRITICAL_RULES } from "./roll-mods/marks.js";
import { TURN_PROMPTS } from "./roll-mods/turn-prompts.js";
import { DROP_PROMPTS } from "./roll-mods/damage-prompts.js";

const MASTERIES = ["graze", "topple", "cleave", "slow", "push", "sap", "vex", "nick"];

/** Register every setting, in the order the settings menu shows them. Called from "init". */
export function registerSettings() {
  toggles(["bardicEnabled"]);
  register("bardicEffectNames", { type: String, default: "Bardic Inspiration, Inspired" });
  toggles([
    "tacticalMindEnabled", "indomitableEnabled", "peerlessSkillEnabled", "heroicInspirationEnabled",
    "precisionAttackEnabled", "sneakAttackEnabled", "cunningStrikeEnabled", "cuttingWordsEnabled",
    "shieldEnabled", "parryEnabled", "combatInspirationEnabled"
  ]);
  toggles(["cunningStrikeAutoSaves", "heatMetalAutoSaves", "heatMetalOnDamage"], false);
  toggles([
    "multiRayEnabled", "chromaticOrbEnabled", "divineSmiteEnabled", "huntersMarkEnabled", "hexEnabled",
    "colossusSlayerEnabled", "savageAttackerEnabled", "brutalStrikeEnabled", "stunningStrikeEnabled"
  ]);
  toggles(["stunningStrikeAutoSaves"], false);
  toggles([
    "eldritchSmiteEnabled", "repellingBlastEnabled", "divineStrikeEnabled", "primalStrikeEnabled",
    "dreadfulStrikesEnabled", "dreadAmbusherEnabled", "potentSpellcastingEnabled", "greatWeaponFightingEnabled",
    "thrownWeaponFightingEnabled", "elementalAdeptEnabled", "healerEnabled", "piercerEnabled", "crusherEnabled",
    "slasherEnabled"
  ]);
  toggles(["damageFeatsAutoCritical", "slasherAllSpeeds"], false);
  toggles(["firearmReloadEnabled"]);
  toggles(["reloadWithoutAmmo"], false);
  choices("turnPrompts", TURN_PROMPTS, key => `${I18N}.Settings.TurnPrompts.${key.capitalize()}`);
  toggles(["turnPromptsAutoSaves"], false);
  toggles(["selfEmanationsEnabled", "areaTargetsEnabled", "concentrationRegions", "initiativeGroupsEnabled"]);
  choices("dropPrompts", DROP_PROMPTS, key => `${I18N}.Settings.DropPrompts.${key.capitalize()}`);

  // Labels are dnd5e's own mastery names
  choices("masteries", MASTERIES, key => `DND5E.WEAPON.Mastery.${key.capitalize()}`);
  toggles(["masteryAutoSaves"]);
  toggles(["npcMasteries"], false);
  choices("conditionRules", CONDITION_RULES, key => `${I18N}.Settings.ConditionRules.${key.capitalize()}`);
  toggles(["lateAdvantage", "studiedAutomatic"], false);
  // Each player chooses whether the attack dialog opens to ask about Reckless
  register("recklessAsk", { scope: "client", type: Boolean, default: true });
  toggles([
    "autoFailSaves", "autoThrown", "advantageCardChips", "ac5eFlags", "auraOfProtection", "auraMarker", "auraOfCourage"
  ]);

  // Hidden: has migrateSettings() added each batch of new choices in this world?
  for (const { flag } of ADDED_CHOICES) {
    game.settings.register(MODULE_ID, flag, { scope: "world", config: false, type: Boolean, default: false });
  }
  // dnd5e's settings are cached too (util.js), and those have no onChange of ours
  for (const hook of ["createSetting", "updateSetting", "deleteSetting"]) Hooks.on(hook, forgetSettings);
}

/** A world setting shown in the menu. Its language keys are Settings.<Key>.Name and .Hint. */
function register(key, data) {
  const Key = key[0].toUpperCase() + key.slice(1);
  game.settings.register(MODULE_ID, key, {
    name: `${I18N}.Settings.${Key}.Name`,
    hint: `${I18N}.Settings.${Key}.Hint`,
    scope: "world",
    config: true,
    onChange: forgetSettings,
    ...data
  });
}

function toggles(keys, value = true) {
  for (const key of keys) register(key, { type: Boolean, default: value });
}

/** A multi-select: Foundry draws a SetField with choices as a list of checkboxes. */
function choices(key, keys, label) {
  const { SetField, StringField } = foundry.data.fields;
  register(key, {
    type: new SetField(new StringField({ choices: () => Object.fromEntries(keys.map(each => [each, { label: label(each) }])) })),
    default: keys
  });
}

/**
 * Choices added to a multi-select after it shipped. A world that saved the setting earlier keeps its
 * saved list, so migrateSettings() ticks each batch once.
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

/** Run on "ready" by the active GM. Each batch's flag stops a repeat, so a later untick sticks. */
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
