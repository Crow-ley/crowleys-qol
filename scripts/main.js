import { MODULE_ID } from "./constants.js";
import { registerSettings, migrateSettings } from "./settings.js";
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
import { huntersMark, hex } from "./roll-mods/modifiers/mark-and-hex.js";
import { colossusSlayer } from "./roll-mods/modifiers/colossus-slayer.js";
import { savageAttacker } from "./roll-mods/modifiers/savage-attacker.js";
import { peerlessSkill } from "./roll-mods/modifiers/peerless-skill.js";
import { precisionAttack } from "./roll-mods/modifiers/precision-attack.js";
import { indomitable } from "./roll-mods/modifiers/indomitable.js";
import { heroicInspiration } from "./roll-mods/modifiers/heroic-inspiration.js";
import { graze, topple, cleave, slow, push, sap, vex, nick, initMasteryNotes } from "./roll-mods/modifiers/weapon-masteries.js";
import { registerReaction } from "./roll-mods/reactions.js";
import { cuttingWords } from "./roll-mods/modifiers/cutting-words.js";
import { shield } from "./roll-mods/modifiers/shield.js";
import { parry } from "./roll-mods/modifiers/parry.js";
import { combatDefense, combatOffense } from "./roll-mods/modifiers/combat-inspiration.js";
import { heatMetal, initHeatMetal } from "./roll-mods/modifiers/heat-metal.js";
import { lateDeclared, initDeclaredReactions } from "./roll-mods/modifiers/declared-reactions.js";
import { firearmReload, firearmReloadCard, initFirearmReload } from "./roll-mods/modifiers/firearm-reload.js";
import { recklessLate } from "./roll-mods/modifiers/reckless-attack.js";
import { studiedAttacks, initAimedAttacks } from "./roll-mods/modifiers/aimed-attacks.js";
import { brutalStrike } from "./roll-mods/modifiers/brutal-strike.js";
import { stunningStrike, initStunningStrike } from "./roll-mods/modifiers/stunning-strike.js";
import { eldritchSmite } from "./roll-mods/modifiers/eldritch-smite.js";
import { repellingBlast } from "./roll-mods/modifiers/repelling-blast.js";
import { divineStrike, primalStrike, dreadfulStrikes, dreadAmbusher } from "./roll-mods/modifiers/strike-dice.js";
import { initDamageDice } from "./roll-mods/damage-dice.js";
import { piercer, piercerCritical, crusherPush, crusherCritical, slasher, slasherCritical, initDamageFeats } from "./roll-mods/modifiers/damage-type-feats.js";

/**
 * Entry point. Foundry loads this file because it is listed under
 * "esmodules" in module.json.
 *
 * "init" runs once, early, before the world data finishes loading.
 * It is the right place to register settings and hook listeners.
 */
Hooks.once("init", () => {
  // Printing the version makes it easy to confirm in the console (F12)
  // that Foundry loaded the newest files and not a cached copy.
  console.log(`${MODULE_ID} | Initializing Crowley's QoL v${game.modules.get(MODULE_ID)?.version}`);
  registerSettings();

  // Every feature in this module is for dnd5e. If the world uses a
  // different system, do nothing at all.
  if (game.system.id !== "dnd5e") return;

  // Abilities that change a roll after it lands in chat.
  // To add a new one, write a file in roll-mods/modifiers/ and register it here.
  // Buttons appear in this order.
  registerRollModifier(bardicInspiration);
  registerRollModifier(tacticalMind);
  // d20 bonuses and rerolls. Rerolls come last so the bonuses can be added first.
  registerRollModifier(peerlessSkill);
  registerRollModifier(precisionAttack);
  registerRollModifier(indomitable);
  registerRollModifier(heroicInspiration);
  // 0.9.10: Reckless Attack after the roll, behind the lateAdvantage setting.
  registerRollModifier(recklessLate);
  // 0.9.10: Studied Attacks when the player can't see hit or miss.
  registerRollModifier(studiedAttacks);
  // Weapon masteries, after the bonuses so a Graze can wait until the attack
  // has had its chance to hit.
  registerRollModifier(nick);
  registerRollModifier(graze);
  registerRollModifier(topple);
  registerRollModifier(cleave);
  registerRollModifier(slow);
  registerRollModifier(push);
  registerRollModifier(sap);
  registerRollModifier(vex);
  // 0.9.13: Repelling Blast pushes on a hit with the enchanted cantrip.
  registerRollModifier(repellingBlast);
  // Savage Attacker rerolls the weapon's own dice, so it comes before the add-ons.
  registerRollModifier(savageAttacker);
  // 0.9.16: Piercer rerolls a die after Savage Attacker's reroll; the others follow.
  registerRollModifier(piercer);
  registerRollModifier(piercerCritical);
  registerRollModifier(crusherPush);
  registerRollModifier(crusherCritical);
  registerRollModifier(slasher);
  registerRollModifier(slasherCritical);
  registerRollModifier(sneakAttack);
  registerRollModifier(cunningStrike);
  // 0.9.11: Brutal Strike on a Reckless hit that gave up Advantage.
  registerRollModifier(brutalStrike);
  // 0.9.12: Stunning Strike on a monk's hit.
  registerRollModifier(stunningStrike);
  registerRollModifier(divineSmite);
  // 0.9.13: Eldritch Smite on a pact weapon hit.
  registerRollModifier(eldritchSmite);
  registerRollModifier(huntersMark);
  registerRollModifier(hex);
  registerRollModifier(colossusSlayer);
  // 0.9.14: strike dice once per turn on a weapon hit.
  registerRollModifier(divineStrike);
  registerRollModifier(primalStrike);
  registerRollModifier(dreadfulStrikes);
  registerRollModifier(dreadAmbusher);
  // 0.9.17: a Valor bard's die added to the holder's hit.
  registerRollModifier(combatOffense);
  registerRollModifier(chromaticOrb);
  registerRollModifier(multiRay);
  // 0.9.8: the save that puts Heated Metal on the target (marks.js reads it).
  registerRollModifier(heatMetal);
  // 0.9.9: reload icon under a firearm's newest attack once it has spent shots.
  registerRollModifier(firearmReload);
  // The same on the weapon's own card when it fired without an attack roll (Spread Fire).
  registerRollModifier(firearmReloadCard);
  // Reactions on someone else's roll (0.9.0). Drawn after the roller's own
  // buttons; the GM's browser carries them out (reactions.js).
  registerReaction(cuttingWords);
  // 0.9.6: the attacked creature's own reaction, which raises its AC on the attack.
  registerReaction(shield);
  // 0.9.17: the monster's Parry and Combat Inspiration's Defense raise AC the same way.
  registerReaction(parry);
  registerReaction(combatDefense);
  // 0.9.9: Protection, Warding Flare and Shadowy Dodge after the roll, behind a setting.
  registerReaction(lateDeclared);
  // Advantage and disadvantage chips at the start of each d20 row.
  registerRowExtra(cardChips);
  initRollModifiers();
  // The GM's notes and Undo button for masteries used on the wrong result.
  initMasteryNotes();
  // Heat Metal's save on damage and the "dropped the object" button.
  initHeatMetal();
  // 0.9.9: using Protection, Warding Flare or Shadowy Dodge places a mark the next attack reads.
  initDeclaredReactions();
  // 0.9.10: using Steady Aim places its effect.
  initAimedAttacks();
  // 0.9.12: saves rolled from a posted Stunning Strike card.
  initStunningStrike();
  // Redraws attack cards when a firearm's loaded shots change.
  initFirearmReload();
  // Advantage from conditions, Sap and Vex, automatic save failures, AC5E flags.
  initAdvantage();
  // 0.9.15: dice modifiers from fighting styles, Elemental Adept and Healer.
  initDamageDice();
  // 0.9.16: Enhanced Critical without a click, behind a setting.
  initDamageFeats();
  // Token icons on creatures in a paladin's Aura of Protection, placed by the GM's browser.
  initAuraMarker();
  // Requests from players for things only a GM may do (see socket.js).
  // After initAdvantage, which registers the last handler.
  initSocket();

  // One-time fixes to settings saved by older versions.
  Hooks.once("ready", () => {
    migrateSettings().catch(err => console.error(`${MODULE_ID} | settings update failed`, err));
  });
});
