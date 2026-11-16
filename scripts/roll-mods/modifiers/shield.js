import { MODULE_ID, I18N } from "../../constants.js";
import { getUsedEntries, isAttackMessage } from "../rolls.js";
import { reactorsAmongTargets, targetIndexesOf, changeTargetAC, cannotReact } from "../reactions.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

/**
 * SHIELD (spell, both rules), a reaction on an attack (0.9.6)
 *
 * "When you are hit by an attack roll", the caster gets +5 AC until the
 * start of their next turn, "including against the triggering attack".
 * dnd5e's PHB item has the +5 AC effect but nothing checks the attack that
 * triggered it again, so the card still says hit.
 *
 * The owner of a creature the attack targets gets a Shield button under the
 * attack roll while the creature has the spell ready and a slot to cast it.
 * The GM gets it for every targeted creature, player characters included.
 * The click casts Shield on the player's own browser through the spell's
 * own activity (dnd5e asks which slot and spends it), and applies the
 * spell's effect to the caster the way dnd5e's effects tray does. Then the
 * GM's browser raises that creature's saved AC on the attack by 5
 * (changeTargetAC() in reactions.js), and dnd5e draws hit or miss again.
 *
 * Visibility: when the player can see hit or miss (dnd5e's Attack Roll
 * Visibility is not "none"), there is no button on an attack that already
 * missed. When they can't, the button shows on every attack against the
 * caster and the slot is spent either way, the owner's choice, so the button
 * never gives the result away.
 *
 * No undo: it would have to give back a spell slot of the level the player
 * picked and remove the effect. See How and Why 7q.
 */

/** The spell's identifier in the 2024 PHB, the SRD and DDB imports. */
const IDENTIFIER = "shield";

/** What Shield adds to AC. */
const BONUS = 5;

export const shield = {
  id: "shield",
  rollTypes: ["d20"],
  rules: ["modern", "legacy"],

  enabled() {
    return game.settings.get(MODULE_ID, "shieldEnabled");
  },

  /** Attack rolls with saved targets. Runs on the GM's side too. */
  appliesTo(message) {
    return isAttackMessage(message) && (message.system?.targets?.length ?? 0) > 0;
  },

  /** A button for each of this user's targeted creatures that can cast Shield now. */
  findSources({ message, roll, user, used }) {
    const known = resultKnown(user);
    const sources = [];
    // The GM gets the button on player characters too (the owner's choice).
    for (const { actor, indexes } of reactorsAmongTargets(message, user, hasShield, { allForGM: true })) {
      const ready = readyToShield(actor, used);
      if (!ready) continue;
      const targets = indexes.map(index => message.system.targets[index]).filter(target => Number.isFinite(target?.ac));
      if (!targets.length) continue;
      // Already missed, and this user can see that: nothing to protect against.
      if (known && targets.every(target => misses(roll, target.ac))) continue;
      const ac = targets[0].ac;
      sources.push({
        actor,
        source: {
          uuid: ready.spell.uuid,
          name: ready.spell.name,
          img: ready.spell.img,
          label: game.i18n.format(`${I18N}.Shield.Use`, {
            name: escape(ready.spell.name), actor: escape(actor.name), ac, after: ac + BONUS
          })
        }
      });
    }
    return sources;
  },

  /**
   * Player side: cast Shield. dnd5e's own dialog asks which slot. Closing it
   * cancels the reaction and changes nothing. Returns the id of the spell's
   * card, which the GM side checks.
   */
  async prepare({ message, actor, source }) {
    // Only the GM's browser can change the attack card. Checked before the
    // cast, since askGM() would only find out after the slot was spent.
    if (!game.users.activeGM) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.Socket.NoGM`));
      return null;
    }
    const ready = readyToShield(actor, getUsedEntries(message));
    if (!ready || ready.spell.id !== source.id) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Shield.CannotCast`, { name: source.name, actor: actor.name }));
      return null;
    }
    const results = await ready.activity.use();
    if (!results) return null;
    await applySpellEffects(ready.activity, actor, results.message);
    const castId = results.message?.id;
    return castId ? { castId } : null;
  },

  /**
   * GM side: check the request again, then raise the caster's saved AC on
   * the attack. The slot was already spent on the player's side, so this
   * checks that a Shield card was really posted for that caster after the
   * attack, and that no other Shield on any attack used that card.
   */
  async apply({ message, actor, source, data }) {
    if (source.type !== "spell" || source.system?.identifier !== IDENTIFIER) return false;
    if (cannotReact(actor)) return false;
    if (alreadyShielded(actor, getUsedEntries(message))) return false;
    const cast = castCard(data.castId, message, actor, source);
    if (!cast) return false;
    const indexes = targetIndexesOf(message, actor);
    if (!indexes.length) return false;

    // Claim the cast first, so the same card can't raise a second attack.
    await cast.setFlag(MODULE_ID, "shieldFor", message.id);
    const entry = await changeTargetAC(message, indexes, BONUS, {
      id: this.id,
      name: source.name,
      img: source.img,
      text: `+${BONUS}`,
      rollType: "d20",
      actorUuid: actor.uuid,
      actorName: actor.name,
      castId: cast.id
    });
    return !!entry;
  },

  /**
   * Who cast it and the AC it became. The numbers only for viewers who may
   * see that AC: GMs, the caster's owners, and everyone when dnd5e shows
   * targets' AC to players.
   */
  usedTooltip(entry) {
    const change = entry.acChanges?.[0];
    const actor = entry.actorUuid ? fromUuidSync(entry.actorUuid, { strict: false }) : null;
    const showAC = game.user.isGM || !!actor?.isOwner || attackVisibility() === "all";
    const data = { name: escape(entry.name ?? ""), actor: escape(entry.actorName ?? ""), bonus: BONUS };
    if (showAC && change) return game.i18n.format(`${I18N}.Shield.Used`, { ...data, before: change.before, after: change.after });
    return game.i18n.format(`${I18N}.Shield.UsedNoAC`, data);
  },

  refusedText(source) {
    return game.i18n.format(`${I18N}.Shield.Refused`, { name: source.name });
  }
};

/* -------------------------------------------- */
/*  Finding the spell                           */
/* -------------------------------------------- */

/** Does the actor have a Shield spell at all? The cheap first check. */
function hasShield(actor) {
  return !!actor.identifiedItems?.get(IDENTIFIER)?.size;
}

/**
 * Can this creature cast Shield on this attack? Shared by the button and the
 * cast. Not when it already cast Shield on this attack, or when its Shield
 * is already up (the AC saved on the attack already counts it).
 * @returns {{ spell: Item, activity: object }|null}
 */
function readyToShield(actor, used) {
  if (cannotReact(actor) || alreadyShielded(actor, used)) return null;
  for (const spell of shieldSpells(actor)) {
    const activity = castActivity(spell);
    if (!activity || !prepared(actor, spell) || !castable(actor, spell, activity)) continue;
    if (shieldUp(actor, spell)) return null;
    return { spell, activity };
  }
  return null;
}

/** Did this creature already cast Shield on this attack? */
function alreadyShielded(actor, used) {
  return used.some(entry => entry.id === shield.id && entry.actorUuid === actor.uuid && !entry.refunded);
}

/**
 * The actor's Shield spells. Copies that dnd5e keeps for an item's Cast
 * activity (flags.dnd5e.cachedFor) are skipped: those are cast through that
 * item, which may spend its own charges.
 */
function shieldSpells(actor) {
  return [...(actor.identifiedItems?.get(IDENTIFIER) ?? [])]
    .filter(item => item.type === "spell" && !item.getFlag("dnd5e", "cachedFor"));
}

/** The activity that casts it: the reaction one, else the first. */
function castActivity(spell) {
  const activities = spell.system.activities;
  if (!activities?.size) return null;
  return activities.find(activity => activity.activation?.type === "reaction") ?? activities.contents[0];
}

/**
 * A character's spell from a method that prepares spells must be prepared
 * (1) or always prepared (2). NPCs are left alone, since monster spell lists
 * aren't prepared on the sheet.
 */
function prepared(actor, spell) {
  if (actor.type !== "character" || !spell.system.canPrepare) return true;
  return spell.system.prepared > 0;
}

/**
 * Is there a way to pay for it? A spell that needs a slot needs a spell slot
 * of its level or higher with one left, or a Pact Magic slot of that level or
 * higher. One that doesn't (innate, at will) needs a use left if it has uses.
 */
function castable(actor, spell, activity) {
  if (activity.consumption?.spellSlot === false || !activity.requiresSpellSlot) {
    const uses = spell.system.uses;
    return uses?.max ? uses.value > 0 : true;
  }
  const level = Math.max(1, spell.system.level ?? 1);
  const spells = actor.system.spells ?? {};
  for (let slot = level; slot <= 9; slot++) {
    if (spells[`spell${slot}`]?.value > 0) return true;
  }
  return spells.pact?.value > 0 && spells.pact.level >= level;
}

/**
 * Is an effect from this Shield spell already on the actor and active? Our
 * copy and dnd5e's tray both record the spell's activity in
 * system.origin.activity and the effect it was copied from in _stats.
 */
function shieldUp(actor, spell) {
  const prefix = `${spell.uuid}.`;
  return actor.effects.some(effect => effect.active && [
    effect.system?.origin?.activity, effect._stats?.duplicateSource, effect._stats?.compendiumSource
  ].some(value => typeof value === "string" && value.startsWith(prefix)));
}

/* -------------------------------------------- */
/*  Casting                                     */
/* -------------------------------------------- */

/**
 * Apply the spell's effects to the caster, as dnd5e's effects tray would if
 * the player clicked Apply on the spell's card: an enabled copy, not
 * transferred, its origin set to the activity and the card, `_stats` naming
 * the effect it came from (so a later click on Apply updates this copy
 * instead of adding a second +5), and roll data in its changes filled in by
 * dnd5e's ActiveEffect5e.forApplication(). An earlier copy is switched back
 * on instead. A failure here only warns: the spell is cast, and the tray's
 * Apply button still works.
 *
 * One difference from the tray: the timing. Shield is cast on someone
 * else's turn, and Foundry starts an effect on whoever's turn it is (the
 * attacker's), then ends it at the start of that combatant's turn. The PHB's
 * "1 round" would then last until the attacker's next turn. So the copy gets
 * untilYourNextTurn(actor, "turnStart"), the timing Slow and Sap use: the
 * caster as start.combatant and one turn, which ends it at the start of the
 * caster's next turn.
 */
async function applySpellEffects(activity, actor, card) {
  for (const applied of activity.effects ?? []) {
    try {
      const effect = await applied.getEffect?.();
      if (effect) await applyEffect(effect, activity, actor, card);
    } catch (err) {
      console.error(`${MODULE_ID} | Shield: could not apply the spell's effect`, err);
      ui.notifications.warn(game.i18n.localize(`${I18N}.Shield.EffectFailed`));
    }
  }
}

async function applyEffect(effect, activity, actor, card) {
  const sourceKey = effect.inCompendium ? "compendiumSource" : "duplicateSource";
  const origin = { activity: activity.uuid, message: card?.uuid };
  const { start, duration } = untilYourNextTurn(actor, "turnStart");
  const existing = actor.effects.find(each => each._stats?.[sourceKey] === effect.uuid);
  if (existing) {
    await existing.update({
      disabled: false,
      start,
      duration: { ...duration, expired: false },
      "system.origin": origin
    });
    return;
  }
  const data = foundry.utils.mergeObject(effect.toObject(), {
    disabled: false,
    transfer: false,
    start,
    duration,
    _stats: { [sourceKey]: effect.uuid, [effect.inCompendium ? "duplicateSource" : "compendiumSource"]: null },
    system: { origin }
  });
  if (data.system?.changes && ActiveEffect.implementation.forApplication) {
    data.system.changes = await ActiveEffect.implementation.forApplication(data.system.changes, activity, actor);
  }
  await ActiveEffect.implementation.create(data, { parent: actor });
}

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

/**
 * The Shield card a request points to, if it is real: an activity card for
 * this caster and this spell, posted after the attack, not yet used by
 * another Shield.
 * @returns {ChatMessage|null}
 */
function castCard(castId, attack, actor, spell) {
  const cast = typeof castId === "string" ? game.messages.get(castId) : null;
  if (!cast || cast.type !== "usage" || cast.getFlag(MODULE_ID, "shieldFor")) return null;
  if (cast.getAssociatedActor()?.uuid !== actor.uuid) return null;
  if (cast.getAssociatedItem()?.id !== spell.id) return null;
  if (cast.timestamp < attack.timestamp) return null;
  return cast;
}

/* -------------------------------------------- */
/*  Hit or miss                                 */
/* -------------------------------------------- */

/** dnd5e's Attack Roll Visibility: "all", "hideAC" or "none". */
export function attackVisibility() {
  try {
    return game.settings.get("dnd5e", "attackRollVisibility");
  } catch {
    return "none";
  }
}

/** Can this user see hit or miss on attack cards? dnd5e's own test (AttackMessageData#displayResult). */
export function resultKnown(user) {
  return user.isGM || attackVisibility() !== "none";
}

/** Does the roll miss this AC? dnd5e's own test (AttackMessageData#evaluatedTargets). */
export function misses(roll, ac) {
  if (roll?.isCritical) return false;
  return roll.total < ac || roll.isFumble === true;
}

/** Names go into tooltips, which Foundry draws as HTML. */
function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}
