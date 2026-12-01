import { MODULE_ID, I18N } from "./constants.js";
import { forgetSettings } from "./util.js";
import { CONDITION_RULES, DISTANCE_RULES, FEAT_RULES, FEATURE_RULES, TAG_RULES, SAVE_TAG_RULES } from "./roll-mods/advantage.js";
import { MARK_RULES, DECLARED_RULES, AIMED_RULES, BRUTAL_RULES, STUNNING_RULES, CRITICAL_RULES, MANEUVER_RULES, MOCKERY_RULES, CHIP_MARK_RULES, PULSE_RULES, DUEL_RULES } from "./roll-mods/marks.js";
import { TURN_PROMPTS, ADDED_TURN_PROMPTS, SMITE_TURN_PROMPTS, MOVE_TURN_PROMPTS, BOOK_TURN_PROMPTS, GUST_TURN_PROMPTS, REPEAT_TURN_PROMPTS, STEP_TURN_PROMPTS } from "./roll-mods/turn-prompts.js";
import { DROP_PROMPTS, BOOK_DROP_PROMPTS, FEATURE_DROP_PROMPTS } from "./roll-mods/damage-prompts.js";
import { METAMAGIC } from "./roll-mods/modifiers/metamagic.js";
import { registerSettingsMenu } from "./settings-menu.js";
import { redrawCards } from "./roll-mods/engine.js";

const MASTERIES = ["graze", "topple", "cleave", "slow", "push", "sap", "vex", "nick"];

/** The settings menu's tabs, in order. Every world setting from register() sits in exactly one. */
export const GROUPS = [
  { id: "artificer", keys: ["repulsionShieldEnabled", "repulsionShieldAutomatic", "arcaneJoltEnabled", "lightningLauncherEnabled", "alchemicalSavantEnabled", "guidedPrecisionEnabled", "arcaneFirearmEnabled", "flashOfGeniusEnabled", "thunderPulseEnabled", "thunderPulseAutomatic"] },
  { id: "barbarian", keys: ["brutalStrikeEnabled", "vitalityOfTheTreeEnabled", "mindlessRageEnabled", "divineFuryEnabled", "wildSurgeEnabled", "wildMagicEruptionTable"] },
  { id: "bard", keys: ["bardicEnabled", "bardicEffectNames", "peerlessSkillEnabled", "cuttingWordsEnabled", "countercharmEnabled", "combatInspirationEnabled", "unfailingInspirationEnabled"] },
  { id: "clericDruid", keys: ["divineStrikeEnabled", "primalStrikeEnabled", "pullOfDeathEnabled", "potentSpellcastingEnabled", "naturalRecoveryEnabled", "sentinelAtDeathsDoorEnabled", "guidedStrikeEnabled"] },
  { id: "fighter", keys: ["tacticalMindEnabled", "indomitableEnabled", "precisionAttackEnabled", "maneuversEnabled", "maneuverAutoSaves", "maneuverChecksEnabled", "giantsMightEnabled", "runicShieldEnabled", "arcaneShotEnabled", "arcaneShotAutoSaves", "curvingShotEnabled", "psionicStrikeEnabled"] },
  { id: "monk", keys: ["stunningStrikeEnabled", "stunningStrikeAutoSaves", "flurryOfBlowsEnabled", "openHandEnabled", "openHandAutoSaves", "handOfHarmEnabled"] },
  {
    id: "paladin",
    keys: [
      "divineSmiteEnabled", "smiteSpellsEnabled", "elementalSmiteEnabled", "smiteAutoSaves", "layOnHandsPoisonEnabled", "auraOfProtection", "auraOfCourage", "auraOfDevotion", "auraOfWarding", "auraOfAlacrity",
      "auraOfElementalShielding", "auraMarker"
    ]
  },
  { id: "ranger", keys: ["huntersMarkEnabled", "colossusSlayerEnabled", "dreadfulStrikesEnabled", "dreadAmbusherEnabled", "polarStrikesEnabled", "bitingColdEnabled", "strikeSpellsEnabled", "strikeAutoSaves", "gatheredSwarmEnabled"] },
  { id: "rogue", keys: ["sneakAttackEnabled", "cunningStrikeEnabled", "cunningStrikeAutoSaves", "studiedAutomatic", "strokeOfLuckEnabled", "surprisingStrikesEnabled", "strikeFearEnabled", "wailsFromTheGraveEnabled", "psiBolsteredKnackEnabled"] },
  { id: "sorcerer", keys: ["metamagic", "elementalAffinityEnabled", "tidesOfChaosEnabled", "restoreBalanceEnabled", "wildMagicSurgeEnabled", "wildMagicSurgeAutomatic", "wildMagicSurgeTable"] },
  { id: "wizard", keys: ["arcaneRecoveryEnabled", "sculptSpellsEnabled", "empoweredEvocationEnabled", "overwhelmingNecrosisEnabled", "arcaneWardEnabled", "projectedWardEnabled"] },
  { id: "warlock", keys: ["hexEnabled", "eldritchSmiteEnabled", "repellingBlastEnabled", "geniesWrathEnabled", "arcaneNecrosisEnabled", "radiantSoulEnabled", "darkOnesOwnLuckEnabled"] },
  { id: "spells", keys: ["multiRayEnabled", "chromaticOrbEnabled", "shieldEnabled", "heatMetalAutoSaves", "heatMetalOnDamage", "spiritShroudEnabled", "thunderwaveEnabled", "gustOfWindEnabled", "lightningLureEnabled", "thornWhipEnabled",
    "mirrorImageEnabled", "armorOfAgathysEnabled", "armorOfAgathysAutomatic", "fireShieldEnabled", "fireShieldAutomatic", "deathArmorEnabled", "deathArmorAutomatic", "deathWardEnabled", "guardianOfFaithPool"] },
  {
    id: "feats",
    keys: [
      "savageAttackerEnabled", "heroicInspirationEnabled", "greatWeaponFightingEnabled", "thrownWeaponFightingEnabled",
      "elementalAdeptEnabled", "healerEnabled", "piercerEnabled", "crusherEnabled", "slasherEnabled",
      "damageFeatsAutoCritical", "slasherAllSpeeds", "greatWeaponMasterEnabled", "defensiveDuelistEnabled", "mageSlayerEnabled",
      "twoWeaponFightingEnabled", "crossbowExpertEnabled", "arcaneOverloadEnabled", "searingSpellfireEnabled", "deathTouchEnabled", "flusteringStrikeEnabled",
      "arcaneOmensEnabled", "spellResistantEnabled", "sustainedSymbiosisEnabled", "fueledSpellfireEnabled", "gatheredWhispersEnabled",
      "divinationAdeptEnabled", "steelYourselfEnabled", "shieldBashEnabled", "telekineticShoveEnabled", "coldCasterEnabled", "coldCasterAutomatic", "luckyEnabled", "luckyFootEnabled", "interposeShieldEnabled", "celestialRevelationEnabled", "chargerEnabled", "initiativeSwapEnabled"
    ]
  },
  { id: "weapons", keys: ["masteries", "masteryAutoSaves", "npcMasteries", "firearmReloadEnabled", "reloadWithoutAmmo"] },
  { id: "advantage", keys: ["conditionRules", "lateAdvantage", "autoFailSaves", "autoThrown", "advantageCardChips", "ac5eFlags"] },
  { id: "areas", keys: ["turnPrompts", "turnPromptsOnEnter", "turnPromptsAutoSaves", "turnPromptsEndOnSave", "selfEmanationsEnabled", "areaTargetsEnabled", "concentrationRegions", "instantAreasEnabled", "instantAreasButton"] },
  { id: "combat", keys: ["initiativeGroupsEnabled", "dropPrompts", "parryEnabled", "evasionEnabled", "avoidanceEnabled"] },
  { id: "tokenHud", keys: ["statusPanelEnabled", "hudStatsEnabled", "conditionIconsEnabled"] },
  { id: "chatCards", keys: ["rollButtonPanel", "inlinePickers", "undoEveryButton", "undoAfterFollowUps", "undoAnyOrder", "undoGMOnly"] }
];

/** Register every setting. Called from "init". */
export function registerSettings() {
  toggles(["bardicEnabled"]);
  register("bardicEffectNames", { type: String, default: "Bardic Inspiration, Inspired" });
  register("wildMagicSurgeTable", { type: String, default: "" });
  register("wildMagicEruptionTable", { type: String, default: "" });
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
  toggles(["flurryOfBlowsEnabled", "openHandEnabled"]);
  toggles(["openHandAutoSaves"], false);
  toggles(["maneuversEnabled", "maneuverChecksEnabled"]);
  toggles(["maneuverAutoSaves"], false);
  toggles([
    "eldritchSmiteEnabled", "repellingBlastEnabled", "divineStrikeEnabled", "primalStrikeEnabled",
    "dreadfulStrikesEnabled", "dreadAmbusherEnabled", "potentSpellcastingEnabled", "greatWeaponFightingEnabled",
    "thrownWeaponFightingEnabled", "elementalAdeptEnabled", "healerEnabled", "piercerEnabled", "crusherEnabled",
    "slasherEnabled"
  ]);
  toggles(["damageFeatsAutoCritical", "slasherAllSpeeds"], false);
  toggles(["greatWeaponMasterEnabled", "defensiveDuelistEnabled", "mageSlayerEnabled"]);
  toggles(["sculptSpellsEnabled", "countercharmEnabled", "strokeOfLuckEnabled", "unfailingInspirationEnabled", "strikeFearEnabled", "wailsFromTheGraveEnabled", "flusteringStrikeEnabled"]);
  toggles([
    "polarStrikesEnabled", "pullOfDeathEnabled", "arcaneJoltEnabled", "lightningLauncherEnabled", "giantsMightEnabled", "geniesWrathEnabled",
    "spiritShroudEnabled", "alchemicalSavantEnabled", "guidedPrecisionEnabled", "arcaneFirearmEnabled", "arcaneOverloadEnabled",
    "bitingColdEnabled", "arcaneNecrosisEnabled", "overwhelmingNecrosisEnabled", "searingSpellfireEnabled", "deathTouchEnabled"
  ]);
  toggles(["divineFuryEnabled", "handOfHarmEnabled", "psionicStrikeEnabled", "celestialRevelationEnabled", "radiantSoulEnabled", "elementalAffinityEnabled"]);
  toggles(["twoWeaponFightingEnabled", "crossbowExpertEnabled", "surprisingStrikesEnabled", "empoweredEvocationEnabled"]);
  choices("metamagic", METAMAGIC, key => `${I18N}.Settings.Metamagic.${key.capitalize()}`);
  toggles(["firearmReloadEnabled"]);
  toggles(["reloadWithoutAmmo"], false);
  choices("turnPrompts", TURN_PROMPTS, key => `${I18N}.Settings.TurnPrompts.${key.capitalize()}`);
  toggles(["turnPromptsAutoSaves"], false);
  toggles(["selfEmanationsEnabled", "areaTargetsEnabled", "concentrationRegions", "initiativeGroupsEnabled"]);
  toggles(["instantAreasEnabled", "instantAreasButton"]);
  choices("dropPrompts", DROP_PROMPTS, key => `${I18N}.Settings.DropPrompts.${key.capitalize()}`);

  // Labels are dnd5e's own mastery names
  choices("masteries", MASTERIES, key => `DND5E.WEAPON.Mastery.${key.capitalize()}`);
  toggles(["masteryAutoSaves"]);
  toggles(["npcMasteries"], false);
  choices("conditionRules", CONDITION_RULES, key => `${I18N}.Settings.ConditionRules.${key.capitalize()}`);
  toggles(["lateAdvantage", "studiedAutomatic"], false);
  // Each player chooses whether the attack dialog opens to ask about Reckless. The only one in Foundry's own list
  register("recklessAsk", { scope: "client", config: true, type: Boolean, default: true });
  toggles([
    "autoFailSaves", "autoThrown", "advantageCardChips", "ac5eFlags", "auraOfProtection", "auraMarker", "auraOfCourage"
  ]);
  toggles(["auraOfDevotion", "auraOfWarding", "auraOfAlacrity", "auraOfElementalShielding"]);
  toggles(["layOnHandsPoisonEnabled", "vitalityOfTheTreeEnabled", "mindlessRageEnabled", "arcaneRecoveryEnabled", "naturalRecoveryEnabled"]);
  toggles(["smiteSpellsEnabled", "elementalSmiteEnabled", "strikeSpellsEnabled", "turnPromptsEndOnSave"]);
  toggles(["smiteAutoSaves", "strikeAutoSaves"], false);
  toggles(["turnPromptsOnEnter"]);
  toggles([
    "flashOfGeniusEnabled", "arcaneOmensEnabled", "spellResistantEnabled", "sustainedSymbiosisEnabled", "fueledSpellfireEnabled",
    "gatheredWhispersEnabled", "runicShieldEnabled", "divinationAdeptEnabled", "sentinelAtDeathsDoorEnabled", "steelYourselfEnabled"
  ]);
  toggles([
    "arcaneShotEnabled", "curvingShotEnabled", "gatheredSwarmEnabled", "thunderwaveEnabled", "gustOfWindEnabled", "lightningLureEnabled",
    "thornWhipEnabled", "telekineticShoveEnabled", "shieldBashEnabled", "coldCasterEnabled", "thunderPulseEnabled"
  ]);
  toggles(["arcaneShotAutoSaves", "coldCasterAutomatic", "thunderPulseAutomatic"], false);
  toggles(["luckyEnabled", "mirrorImageEnabled", "armorOfAgathysEnabled", "fireShieldEnabled", "deathArmorEnabled", "deathWardEnabled"]);
  toggles(["armorOfAgathysAutomatic", "fireShieldAutomatic", "deathArmorAutomatic"], false);
  toggles(["evasionEnabled", "avoidanceEnabled", "interposeShieldEnabled"]);
  toggles([
    "guidedStrikeEnabled", "darkOnesOwnLuckEnabled", "psiBolsteredKnackEnabled", "tidesOfChaosEnabled", "restoreBalanceEnabled", "luckyFootEnabled", "repulsionShieldEnabled"
  ]);
  toggles(["repulsionShieldAutomatic"], false);
  toggles(["chargerEnabled", "guardianOfFaithPool"]);
  toggles(["wildMagicSurgeEnabled", "wildSurgeEnabled", "arcaneWardEnabled", "projectedWardEnabled", "initiativeSwapEnabled"]);
  toggles(["wildMagicSurgeAutomatic"], false);
  toggles(["statusPanelEnabled", "hudStatsEnabled", "conditionIconsEnabled"]);
  // Cards already in chat are drawn again in the new layout
  register("rollButtonPanel", { type: Boolean, default: false, onChange: () => { forgetSettings(); redrawCards(); } });
  // Each player can keep core's palette or hide the badges on their own screen
  register("inlinePickers", { type: Boolean, default: true });
  // Every button's undo, and how far it reaches (How and Why 8d)
  register("undoEveryButton", { type: Boolean, default: true, onChange: () => { forgetSettings(); redrawCards(); } });
  register("undoGMOnly", { type: Boolean, default: false, onChange: () => { forgetSettings(); redrawCards(); } });
  toggles(["undoAfterFollowUps", "undoAnyOrder"], false);
  register("statusPanelShown", { scope: "client", config: true, type: Boolean, default: true });
  register("hudStatsShown", { scope: "client", config: true, type: Boolean, default: true });

  // Hidden: has migrateSettings() added each batch of new choices in this world?
  for (const { flag } of ADDED_CHOICES) {
    game.settings.register(MODULE_ID, flag, { scope: "world", config: false, type: Boolean, default: false });
  }
  // dnd5e's and other modules' settings are cached too (util.js), and those have no onChange of ours
  for (const hook of ["createSetting", "updateSetting", "deleteSetting", "clientSettingChanged"]) Hooks.on(hook, forgetSettings);
  registerSettingsMenu();
}

/** A world setting shown in our menu (settings-menu.js). Its language keys are Settings.<Key>.Name and .Hint. */
function register(key, data) {
  const Key = key[0].toUpperCase() + key.slice(1);
  game.settings.register(MODULE_ID, key, {
    name: `${I18N}.Settings.${Key}.Name`,
    hint: `${I18N}.Settings.${Key}.Hint`,
    scope: "world",
    config: false,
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

/** Choices added after release. migrateSettings() ticks each batch once in older worlds. */
export const ADDED_CHOICES = [
  { flag: "sapVexAdded", setting: "masteries", keys: ["sap", "vex"] },
  { flag: "distanceRulesAdded", setting: "conditionRules", keys: DISTANCE_RULES },
  { flag: "featRulesAdded", setting: "conditionRules", keys: FEAT_RULES },
  { flag: "markRulesAdded", setting: "conditionRules", keys: MARK_RULES },
  { flag: "declaredRulesAdded", setting: "conditionRules", keys: DECLARED_RULES },
  { flag: "aimedRulesAdded", setting: "conditionRules", keys: AIMED_RULES },
  { flag: "brutalRulesAdded", setting: "conditionRules", keys: BRUTAL_RULES },
  { flag: "stunningRulesAdded", setting: "conditionRules", keys: STUNNING_RULES },
  { flag: "criticalRulesAdded", setting: "conditionRules", keys: CRITICAL_RULES },
  { flag: "maneuverRulesAdded", setting: "conditionRules", keys: MANEUVER_RULES },
  { flag: "mockeryRulesAdded", setting: "conditionRules", keys: MOCKERY_RULES },
  { flag: "chipRulesAdded", setting: "conditionRules", keys: [...CHIP_MARK_RULES, ...FEATURE_RULES] },
  { flag: "tagRulesAdded", setting: "conditionRules", keys: TAG_RULES },
  { flag: "saveTagRulesAdded", setting: "conditionRules", keys: SAVE_TAG_RULES },
  { flag: "pulseRulesAdded", setting: "conditionRules", keys: PULSE_RULES },
  { flag: "duelRulesAdded", setting: "conditionRules", keys: DUEL_RULES },
  { flag: "turnPromptsAdded", setting: "turnPrompts", keys: ADDED_TURN_PROMPTS },
  { flag: "smitePromptsAdded", setting: "turnPrompts", keys: SMITE_TURN_PROMPTS },
  { flag: "movePromptsAdded", setting: "turnPrompts", keys: MOVE_TURN_PROMPTS },
  { flag: "bookPromptsAdded", setting: "turnPrompts", keys: BOOK_TURN_PROMPTS },
  { flag: "gustPromptAdded", setting: "turnPrompts", keys: GUST_TURN_PROMPTS },
  { flag: "repeatPromptsAdded", setting: "turnPrompts", keys: REPEAT_TURN_PROMPTS },
  { flag: "stepPromptsAdded", setting: "turnPrompts", keys: STEP_TURN_PROMPTS },
  { flag: "bookDropPromptsAdded", setting: "dropPrompts", keys: BOOK_DROP_PROMPTS },
  { flag: "featureDropPromptsAdded", setting: "dropPrompts", keys: FEATURE_DROP_PROMPTS }
];

/** The keys a multi-select setting accepts, or null when they can't be read. */
function choiceKeys(setting) {
  let choices = game.settings.settings?.get(`${MODULE_ID}.${setting}`)?.type?.element?.choices;
  if (typeof choices === "function") choices = choices();
  return choices ? new Set(Object.keys(choices)) : null;
}

/** Run on "ready" by the active GM. Each batch's flag stops a repeat, so a later untick sticks. */
export async function migrateSettings() {
  if (!game.users.activeGM?.isSelf) return;
  for (const { flag, setting, keys } of ADDED_CHOICES) {
    if (game.settings.get(MODULE_ID, flag)) continue;
    // A choice a later version removed would make the save throw, so only known ones are kept
    const allowed = choiceKeys(setting);
    const saved = new Set([...(game.settings.get(MODULE_ID, setting) ?? [])].filter(key => !allowed || allowed.has(key)));
    const missing = keys.filter(key => !saved.has(key));
    if (missing.length) {
      for (const key of missing) saved.add(key);
      await game.settings.set(MODULE_ID, setting, saved);
    }
    await game.settings.set(MODULE_ID, flag, true);
  }
}
