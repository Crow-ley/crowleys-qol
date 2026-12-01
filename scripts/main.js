import { MODULE_ID } from "./constants.js";
import { registerSettings, migrateSettings } from "./settings.js";
import { initTokenHud } from "./token-hud.js";
import { registerRollModifier, registerRowExtra, initRollModifiers } from "./roll-mods/engine.js";
import { initAdvantage, cardChips } from "./roll-mods/advantage.js";
import { initAuraMarker } from "./roll-mods/aura-marker.js";
import { bardicInspiration } from "./roll-mods/modifiers/bardic-inspiration.js";
import { tacticalMind } from "./roll-mods/modifiers/tactical-mind.js";
import { sneakAttack } from "./roll-mods/modifiers/sneak-attack.js";
import { cunningStrike } from "./roll-mods/modifiers/cunning-strike.js";
import { initSocket } from "./socket.js";
import { multiRay } from "./roll-mods/modifiers/multi-ray.js";
import { chromaticOrb } from "./roll-mods/modifiers/chromatic-orb.js";
import { divineSmite } from "./roll-mods/modifiers/divine-smite.js";
import { strikeSpell } from "./roll-mods/modifiers/strike-spells.js";
import { initSmiteSpells } from "./roll-mods/smite-spells.js";
import { huntersMark, hex, spiritShroud } from "./roll-mods/modifiers/mark-and-hex.js";
import { colossusSlayer, initColossusSlayer } from "./roll-mods/modifiers/colossus-slayer.js";
import { savageAttacker } from "./roll-mods/modifiers/savage-attacker.js";
import { peerlessSkill } from "./roll-mods/modifiers/peerless-skill.js";
import { precisionAttack } from "./roll-mods/modifiers/precision-attack.js";
import { indomitable } from "./roll-mods/modifiers/indomitable.js";
import { maneuver, ambush, tacticalAssessment, commandingPresence, initManeuvers } from "./roll-mods/modifiers/maneuvers.js";
import { heroicInspiration } from "./roll-mods/modifiers/heroic-inspiration.js";
import { graze, topple, cleave, slow, push, sap, vex, nick, initMasteryNotes } from "./roll-mods/modifiers/weapon-masteries.js";
import { registerReaction, initReactions } from "./roll-mods/reactions.js";
import { cuttingWords } from "./roll-mods/modifiers/cutting-words.js";
import { countercharm } from "./roll-mods/modifiers/countercharm.js";
import { strokeOfLuck } from "./roll-mods/modifiers/stroke-of-luck.js";
import { shield } from "./roll-mods/modifiers/shield.js";
import { parry } from "./roll-mods/modifiers/parry.js";
import { combatDefense, combatOffense } from "./roll-mods/modifiers/combat-inspiration.js";
import { heatMetal, initHeatMetal } from "./roll-mods/modifiers/heat-metal.js";
import { lateDeclared, initDeclaredReactions } from "./roll-mods/modifiers/declared-reactions.js";
import { firearmReload, firearmReloadCard, initFirearmReload } from "./roll-mods/modifiers/firearm-reload.js";
import { recklessLate } from "./roll-mods/modifiers/reckless-attack.js";
import { studiedAttacks, initAimedAttacks } from "./roll-mods/modifiers/aimed-attacks.js";
import { eldritchStrike, initFeatureMarks } from "./roll-mods/modifiers/feature-marks.js";
import { brutalStrike } from "./roll-mods/modifiers/brutal-strike.js";
import { stunningStrike, initStunningStrike } from "./roll-mods/modifiers/stunning-strike.js";
import { wailsFromTheGrave } from "./roll-mods/modifiers/wails-from-the-grave.js";
import { flashOfGenius, arcaneOmens, spellResistant, steelYourself, sustainedSymbiosis, initBonusReactions } from "./roll-mods/modifiers/bonus-reactions.js";
import { unearthlyScream } from "./roll-mods/modifiers/gathered-whispers.js";
import { runicShield } from "./roll-mods/modifiers/runic-shield.js";
import { prescientIntervention } from "./roll-mods/modifiers/divination-adept.js";
import { sentinelAtDeathsDoor } from "./roll-mods/modifiers/sentinel-at-deaths-door.js";
import { fueledSpellfire } from "./roll-mods/modifiers/fueled-spellfire.js";
import { flusteringStrike } from "./roll-mods/modifiers/flustering-strike.js";
import { flurryStrike, initFlurryOfBlows } from "./roll-mods/modifiers/flurry-of-blows.js";
import { openHand, initOpenHand } from "./roll-mods/modifiers/open-hand.js";
import { eldritchSmite } from "./roll-mods/modifiers/eldritch-smite.js";
import { repellingBlast } from "./roll-mods/modifiers/repelling-blast.js";
import { thornWhip } from "./roll-mods/modifiers/thorn-whip.js";
import { arcaneShot, initArcaneShot } from "./roll-mods/modifiers/arcane-shot.js";
import { curvingShot } from "./roll-mods/modifiers/curving-shot.js";
import { gatheredSwarm } from "./roll-mods/modifiers/gathered-swarm.js";
import { shieldBash } from "./roll-mods/modifiers/shield-bash.js";
import { coldCaster, initColdCaster } from "./roll-mods/modifiers/cold-caster.js";
import { thunderPulse, initThunderPulse } from "./roll-mods/modifiers/thunder-pulse.js";
import { initSaveMoves } from "./roll-mods/save-moves.js";
import {
  divineStrike, primalStrike, dreadfulStrikes, dreadAmbusher, polarStrikes, pullOfDeath, arcaneJolt, lightningLauncher, giantsMight, geniesWrath,
  divineFury, handOfHarm, psionicStrike, celestialRevelation, initGeniesWrath, initCelestialRevelation
} from "./roll-mods/modifiers/strike-dice.js";
import { heavyWeaponMastery, hew, initGreatWeaponMaster } from "./roll-mods/modifiers/great-weapon-master.js";
import { defensiveDuelist } from "./roll-mods/modifiers/defensive-duelist.js";
import { guardedMind, initMageSlayer } from "./roll-mods/modifiers/mage-slayer.js";
import { metamagicDamage, metamagicAttack, metamagicCast, initMetamagic } from "./roll-mods/modifiers/metamagic.js";
import { sculptSpells } from "./roll-mods/modifiers/sculpt-spells.js";
import { initSpared } from "./roll-mods/spared.js";
import { initDamageDice } from "./roll-mods/damage-dice.js";
import { piercer, piercerCritical, crusherPush, crusherCritical, slasher, slasherCritical, initDamageFeats } from "./roll-mods/modifiers/damage-type-feats.js";
import { initTurnPrompts } from "./roll-mods/turn-prompts.js";
import { initMovement } from "./roll-mods/movement.js";
import { initQuietUse } from "./roll-mods/card-rolls.js";
import { initSelfEmanations } from "./roll-mods/self-emanations.js";
import { initConcentrationRegions } from "./roll-mods/concentration-regions.js";
import { initInitiativeGroups } from "./roll-mods/initiative-groups.js";
import { initDropPrompts } from "./roll-mods/damage-prompts.js";
import { initAreaTargets } from "./roll-mods/area-targets.js";
import { instantArea, initInstantAreas } from "./roll-mods/instant-areas.js";
import { initLayOnHands } from "./roll-mods/modifiers/lay-on-hands.js";
import { initRageUpkeep } from "./roll-mods/modifiers/rage-upkeep.js";
import { initSlotRecovery } from "./roll-mods/modifiers/slot-recovery.js";
import { luckyLate, luckyAgainst, initLucky } from "./roll-mods/modifiers/lucky.js";
import { mirrorImage } from "./roll-mods/modifiers/mirror-image.js";
import { armorOfAgathys, fireShield, deathArmor, initRetaliation } from "./roll-mods/modifiers/retaliation.js";
import { interposeShield, initEvasion } from "./roll-mods/modifiers/evasion.js";
import { darkOnesOwnLuck, psiBolsteredKnack, luckyFoot, initAddOns } from "./roll-mods/modifiers/d20-add-ons.js";
import { guidedStrike } from "./roll-mods/modifiers/guided-strike.js";
import { restoreBalanceLate, initRestoreBalance } from "./roll-mods/modifiers/restore-balance.js";
import { repulsionShield, initRepulsionShield } from "./roll-mods/modifiers/repulsion-shield.js";
import { charger } from "./roll-mods/modifiers/charger.js";
import { initMoveDamage } from "./roll-mods/move-damage.js";
import { initGuardianOfFaith } from "./roll-mods/guardian-of-faith.js";
import { wildMagicSurge, initWildMagic } from "./roll-mods/modifiers/wild-magic.js";
import { projectedWard, initArcaneWard } from "./roll-mods/modifiers/arcane-ward.js";
import { initInitiativeSwap } from "./roll-mods/initiative-swap.js";
import { initRecorder } from "./recorder.js";
import { initUndo } from "./roll-mods/undo.js";

/** Roll modifiers. Buttons appear in this order. */
const MODIFIERS = [
  bardicInspiration, tacticalMind, psiBolsteredKnack, darkOnesOwnLuck, ambush, tacticalAssessment, commandingPresence,
  // Rerolls come after the d20 bonuses, so the bonuses can be added first
  peerlessSkill, precisionAttack, indomitable, strokeOfLuck, guardedMind, metamagicAttack, heroicInspiration, luckyFoot, recklessLate, luckyLate, studiedAttacks, eldritchStrike, curvingShot,
  // Masteries come after the bonuses, so a Graze waits until the attack has had its chance to hit
  nick, graze, topple, cleave, slow, push, sap, vex, repellingBlast, thornWhip,
  // Savage Attacker and Piercer reroll the weapon's own dice, so they come before the add-ons
  savageAttacker, metamagicDamage, piercer, piercerCritical, crusherPush, crusherCritical, slasher, slasherCritical,
  sneakAttack, cunningStrike, wailsFromTheGrave, brutalStrike, stunningStrike, flusteringStrike, openHand, maneuver, arcaneShot, gatheredSwarm, shieldBash, coldCaster, thunderPulse, divineSmite, strikeSpell, eldritchSmite, huntersMark, hex,
  colossusSlayer, divineStrike, primalStrike, dreadfulStrikes, dreadAmbusher, polarStrikes, pullOfDeath, arcaneJolt, lightningLauncher, giantsMight, geniesWrath, divineFury, handOfHarm, psionicStrike, celestialRevelation, spiritShroud, fueledSpellfire,
  heavyWeaponMastery, hew, combatOffense, charger,
  chromaticOrb, multiRay, flurryStrike, heatMetal, firearmReload, firearmReloadCard, metamagicCast, wildMagicSurge, sculptSpells, instantArea, interposeShield
];

/** Reactions on someone else's roll, drawn after the roller's own buttons. */
const REACTIONS = [
  cuttingWords, guidedStrike, countercharm, flashOfGenius, arcaneOmens, spellResistant, steelYourself, sustainedSymbiosis,
  shield, mirrorImage, parry, defensiveDuelist, unearthlyScream, runicShield, combatDefense, sentinelAtDeathsDoor, projectedWard, lateDeclared, luckyAgainst, prescientIntervention, restoreBalanceLate,
  armorOfAgathys, fireShield, deathArmor, repulsionShield
];

Hooks.once("init", () => {
  // The version in the console (F12) confirms Foundry loaded the newest files
  console.log(`${MODULE_ID} | Initializing Handy Haversack v${game.modules.get(MODULE_ID)?.version}`);
  registerSettings();
  if (game.system.id !== "dnd5e") return;

  MODIFIERS.forEach(registerRollModifier);
  REACTIONS.forEach(registerReaction);
  initReactions();
  initBonusReactions();
  // Advantage and disadvantage tags at the start of each roll row
  registerRowExtra(cardChips);
  initRollModifiers();
  initRecorder();
  initUndo();
  initMasteryNotes();
  initHeatMetal();
  initDeclaredReactions();
  initAimedAttacks();
  initFeatureMarks();
  initStunningStrike();
  initSmiteSpells();
  initFlurryOfBlows();
  initOpenHand();
  initManeuvers();
  initArcaneShot();
  initSaveMoves();
  initColdCaster();
  initThunderPulse();
  initFirearmReload();
  initAdvantage();
  initDamageDice();
  initDamageFeats();
  initMageSlayer();
  initGreatWeaponMaster();
  initColossusSlayer();
  initGeniesWrath();
  initCelestialRevelation();
  initMetamagic();
  initSpared();
  initEvasion();
  initTurnPrompts();
  initMovement();
  initMoveDamage();
  initGuardianOfFaith();
  initQuietUse();
  initSelfEmanations();
  initAreaTargets();
  initConcentrationRegions();
  initInstantAreas();
  initInitiativeGroups();
  initInitiativeSwap();
  // Before initDropPrompts(): Death Ward reads the hit points the ward leaves
  initArcaneWard();
  initDropPrompts();
  initAuraMarker();
  initTokenHud();
  initLayOnHands();
  initRageUpkeep();
  initSlotRecovery();
  initLucky();
  initRetaliation();
  initAddOns();
  initRestoreBalance();
  initRepulsionShield();
  initWildMagic();
  // Last, since initAdvantage registers the final GM handler
  initSocket();

  // One-time fixes to settings saved by older versions
  Hooks.once("ready", () => {
    migrateSettings().catch(err => console.error(`${MODULE_ID} | settings update failed`, err));
  });
});
