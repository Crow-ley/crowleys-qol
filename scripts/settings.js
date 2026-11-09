import { MODULE_ID, I18N } from "./constants.js";
import { CONDITION_RULES, DISTANCE_RULES } from "./roll-mods/advantage.js";

/**
 * Register every setting the module uses.
 * Called once from the "init" hook in main.js, which is the only place
 * Foundry allows settings to be registered.
 */
export function registerSettings() {
  game.settings.register(MODULE_ID, "bardicEnabled", {
    name: `${I18N}.Settings.BardicEnabled.Name`,
    hint: `${I18N}.Settings.BardicEnabled.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: false
  });

  game.settings.register(MODULE_ID, "bardicEffectNames", {
    name: `${I18N}.Settings.BardicEffectNames.Name`,
    hint: `${I18N}.Settings.BardicEffectNames.Hint`,
    scope: "world",
    config: true,
    type: String,
    default: "Bardic Inspiration, Inspired"
  });

  game.settings.register(MODULE_ID, "tacticalMindEnabled", {
    name: `${I18N}.Settings.TacticalMindEnabled.Name`,
    hint: `${I18N}.Settings.TacticalMindEnabled.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: false
  });

  for (const key of ["indomitableEnabled", "peerlessSkillEnabled", "heroicInspirationEnabled", "precisionAttackEnabled"]) {
    const name = key.replace(/Enabled$/, "");
    game.settings.register(MODULE_ID, key, {
      name: `${I18N}.Settings.${name[0].toUpperCase()}${name.slice(1)}Enabled.Name`,
      hint: `${I18N}.Settings.${name[0].toUpperCase()}${name.slice(1)}Enabled.Hint`,
      scope: "world",
      config: true,
      type: Boolean,
      default: true,
      requiresReload: false
    });
  }

  game.settings.register(MODULE_ID, "sneakAttackEnabled", {
    name: `${I18N}.Settings.SneakAttackEnabled.Name`,
    hint: `${I18N}.Settings.SneakAttackEnabled.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: false
  });

  game.settings.register(MODULE_ID, "cunningStrikeEnabled", {
    name: `${I18N}.Settings.CunningStrikeEnabled.Name`,
    hint: `${I18N}.Settings.CunningStrikeEnabled.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: false
  });

  game.settings.register(MODULE_ID, "cunningStrikeAutoSaves", {
    name: `${I18N}.Settings.CunningStrikeAutoSaves.Name`,
    hint: `${I18N}.Settings.CunningStrikeAutoSaves.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    requiresReload: false
  });

  game.settings.register(MODULE_ID, "multiRayEnabled", {
    name: `${I18N}.Settings.MultiRayEnabled.Name`,
    hint: `${I18N}.Settings.MultiRayEnabled.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: false
  });

  game.settings.register(MODULE_ID, "chromaticOrbEnabled", {
    name: `${I18N}.Settings.ChromaticOrbEnabled.Name`,
    hint: `${I18N}.Settings.ChromaticOrbEnabled.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: false
  });

  // One on/off switch per 0.4.0 damage button. The setting key is the
  // language key with a lowercase first letter (DivineSmiteEnabled -> divineSmiteEnabled).
  for (const key of ["DivineSmiteEnabled", "HuntersMarkEnabled", "HexEnabled", "ColossusSlayerEnabled", "SavageAttackerEnabled"]) {
    game.settings.register(MODULE_ID, key[0].toLowerCase() + key.slice(1), {
      name: `${I18N}.Settings.${key}.Name`,
      hint: `${I18N}.Settings.${key}.Hint`,
      scope: "world",
      config: true,
      type: Boolean,
      default: true,
      requiresReload: false
    });
  }

  // Weapon masteries: one multi-select instead of six checkboxes. Foundry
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
    default: masteries,
    requiresReload: false
  });

  game.settings.register(MODULE_ID, "masteryAutoSaves", {
    name: `${I18N}.Settings.MasteryAutoSaves.Name`,
    hint: `${I18N}.Settings.MasteryAutoSaves.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: false
  });

  game.settings.register(MODULE_ID, "npcMasteries", {
    name: `${I18N}.Settings.NpcMasteries.Name`,
    hint: `${I18N}.Settings.NpcMasteries.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    requiresReload: false
  });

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
    default: CONDITION_RULES,
    requiresReload: false
  });

  game.settings.register(MODULE_ID, "autoFailSaves", {
    name: `${I18N}.Settings.AutoFailSaves.Name`,
    hint: `${I18N}.Settings.AutoFailSaves.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: false
  });

  // 0.7.0: switch a Thrown weapon between melee and thrown by distance.
  game.settings.register(MODULE_ID, "autoThrown", {
    name: `${I18N}.Settings.AutoThrown.Name`,
    hint: `${I18N}.Settings.AutoThrown.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: false
  });

  game.settings.register(MODULE_ID, "advantageCardChips", {
    name: `${I18N}.Settings.AdvantageCardChips.Name`,
    hint: `${I18N}.Settings.AdvantageCardChips.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: false
  });

  // 0.8.0: read the plain AC5E flags DDB Importer puts on effects.
  game.settings.register(MODULE_ID, "ac5eFlags", {
    name: `${I18N}.Settings.Ac5eFlags.Name`,
    hint: `${I18N}.Settings.Ac5eFlags.Hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: false
  });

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
 * Choices added to a multi-select setting after it first shipped. A world
 * that saved the setting earlier keeps its saved list, so these would start
 * unticked there. migrateSettings() ticks each batch once.
 *   0.6.0: Sap and Vex in Weapon Mastery Buttons.
 *   0.7.0: the distance rules in Condition Rules.
 */
const ADDED_CHOICES = [
  { flag: "sapVexAdded", setting: "masteries", keys: ["sap", "vex"] },
  { flag: "distanceRulesAdded", setting: "conditionRules", keys: DISTANCE_RULES }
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
