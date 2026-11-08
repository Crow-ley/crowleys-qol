import { MODULE_ID, I18N } from "./constants.js";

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
}
