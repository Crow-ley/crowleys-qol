import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { getUsedEntries, isAttackMessage, attackVisibility, resultKnown, misses, sourceOf } from "../rolls.js";
import { reactorsAmongTargets, targetIndexesOf, changeTargetAC, restoreTargetAC, cannotReact, predatesBonus } from "../reactions.js";
import { useQuietly } from "../card-rolls.js";
import { untilYourNextTurn } from "./weapon-masteries.js";
import { spellPrepared } from "../items.js";

// Shield (How and Why 7q): the GM raises the caster's saved AC on the attack by 5.

const IDENTIFIER = "shield";
const BONUS = 5;
// Spell slot keys an undo may give back
const SLOT_KEY = /^(spell[1-9]|pact)$/;

export const shield = {
  id: "shield",
  rollTypes: ["d20"],
  rules: ["modern", "legacy"],
  enabled: () => setting("shieldEnabled"),

  /** Attack rolls with saved targets. Runs on the GM's side too. */
  appliesTo(message) {
    return isAttackMessage(message) && (message.system?.targets?.length ?? 0) > 0;
  },

  findSources({ message, roll, user, used }) {
    const known = resultKnown(user);
    const sources = [];
    // The GM gets the button on player characters too (the owner's choice)
    for (const { actor, indexes } of reactorsAmongTargets(message, user, hasShield, { allForGM: true })) {
      const ready = readyToShield(actor, used) ?? stillUp(actor, message, used);
      if (!ready) continue;
      const targets = indexes.map(index => message.system.targets[index]).filter(target => Number.isFinite(target?.ac));
      if (!targets.length) continue;
      // Already missed, and this user can see that
      if (known && targets.every(target => misses(roll, target.ac))) continue;
      const ac = targets[0].ac;
      const label = game.i18n.format(`${I18N}.Shield.${ready.up ? "UseUp" : "Use"}`, {
        name: escape(ready.spell.name), actor: escape(actor.name), ac, after: ac + BONUS
      });
      sources.push({ actor, source: sourceOf(ready.spell, label) });
    }
    return sources;
  },

  /** Player side: cast Shield. Closing dnd5e's slot dialog cancels. Returns the spell card's id for the GM side. */
  async prepare({ message, actor, source }) {
    // Checked before the cast: askGM() would only find out after the slot was spent
    if (!game.users.activeGM) {
      ui.notifications.warn(game.i18n.localize(`${I18N}.Socket.NoGM`));
      return null;
    }
    const used = getUsedEntries(message);
    const ready = readyToShield(actor, used) ?? stillUp(actor, message, used);
    if (!ready || ready.spell.id !== source.id) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Shield.CannotCast`, { name: source.name, actor: actor.name }));
      return null;
    }
    // Already cast on an earlier attack this round: nothing to cast again
    if (ready.up) return { up: true };
    // One click: no slot dialog, the lowest slot that can cast it, the pact slot last
    const slot = slotFor(actor, ready.spell, ready.activity);
    const results = await useQuietly(ready.activity, slot ? { spell: { slot } } : {});
    if (!results) return null;
    await applySpellEffects(ready.activity, actor, results.message);
    const castId = results.message?.id;
    return castId ? { castId, slot } : null;
  },

  /** A Shield card must have been posted for this caster after the attack, and be unclaimed. */
  async apply({ message, actor, source, data }) {
    if (source.type !== "spell" || source.system?.identifier !== IDENTIFIER) return false;
    if (alreadyShielded(actor, getUsedEntries(message))) return false;
    if (data?.up) return coverEarlierAttack(message, actor, source);
    if (cannotReact(actor)) return false;
    const cast = shieldCastCard(data?.castId, message, actor, source);
    if (!cast) return false;
    const indexes = targetIndexesOf(message, actor);
    if (!indexes.length) return false;

    // Claim the cast first, so the same card can't raise a second attack
    await cast.setFlag(MODULE_ID, "shieldFor", message.id);
    const entry = await changeTargetAC(message, indexes, BONUS, {
      id: this.id,
      name: source.name,
      img: source.img,
      text: `+${BONUS}`,
      rollType: "d20",
      actorUuid: actor.uuid,
      actorName: actor.name,
      castId: cast.id,
      slot: typeof data?.slot === "string" && SLOT_KEY.test(data.slot) ? data.slot : null,
      refundable: true,
      refunded: false
    });
    return !!entry;
  },

  /** GM side: a misclick. Put the AC back, then take the effect off and give the slot back, once per cast. */
  async undo({ message, entryIndex, entry, actor }) {
    if (!(await restoreTargetAC(message, entryIndex, entry))) return false;
    if (entry.up) return true;
    const cast = typeof entry.castId === "string" ? game.messages.get(entry.castId) : null;
    // Only the cast this attack claimed, and only once
    if (cast?.getFlag(MODULE_ID, "shieldFor") !== message.id || cast.getFlag(MODULE_ID, "shieldUndone")) return true;
    await cast.setFlag(MODULE_ID, "shieldUndone", true);
    const ids = (actor.effects ?? []).filter(effect => effect.system?.origin?.message === cast.uuid).map(effect => effect.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
    const slot = SLOT_KEY.test(entry.slot ?? "") ? actor.system.spells?.[entry.slot] : null;
    if (slot && slot.value < slot.max) await actor.update({ [`system.spells.${entry.slot}.value`]: slot.value + 1 });
    return true;
  },

  refundTooltip(entry) {
    const data = { name: escape(entry.name), actor: escape(entry.actorName) };
    return game.i18n.format(`${I18N}.Shield.${entry.up ? "UndoUp" : "Undo"}`, data);
  },

  usedTooltip(entry) {
    const data = { name: escape(entry.name), actor: escape(entry.actorName), bonus: BONUS };
    const change = shownChange(entry);
    if (change) return game.i18n.format(`${I18N}.Shield.Used`, { ...data, before: change.before, after: change.after });
    return game.i18n.format(`${I18N}.Shield.UsedNoAC`, data);
  },

  refusedText(source) {
    return game.i18n.format(`${I18N}.Shield.Refused`, { name: escape(source.name) });
  }
};

/** The first AC change, for viewers allowed to see that AC, else null. */
export function shownChange(entry) {
  const actor = entry.actorUuid ? fromUuidSync(entry.actorUuid, { strict: false }) : null;
  const showAC = game.user.isGM || !!actor?.isOwner || attackVisibility() === "all";
  return showAC ? entry.acChanges?.[0] ?? null : null;
}

/* -------------------------------------------- */
/*  Finding the spell                           */
/* -------------------------------------------- */

function hasShield(actor) {
  return !!actor.identifiedItems?.get(IDENTIFIER)?.size;
}

/** { spell, activity } when it can cast Shield on this attack and it isn't already up. */
function readyToShield(actor, used) {
  if (cannotReact(actor) || alreadyShielded(actor, used)) return null;
  for (const spell of shieldSpells(actor)) {
    const activity = castActivity(spell);
    if (!activity || !spellPrepared(actor, spell) || !castable(actor, spell, activity)) continue;
    if (shieldUp(actor, spell)) return null;
    return { spell, activity };
  }
  return null;
}

/** { spell, up: true } when Shield is already up and this attack was rolled before it, so its saved AC lacks the +5. */
function stillUp(actor, message, used) {
  if (alreadyShielded(actor, used) || !predatesBonus(message, actor, BONUS)) return null;
  const spell = shieldSpells(actor).find(each => shieldUp(actor, each));
  return spell ? { spell, up: true } : null;
}

/** GM side: Shield covers attacks until the caster's next turn, so an attack rolled before the cast gets the +5 too. */
async function coverEarlierAttack(message, actor, source) {
  if (!shieldUp(actor, source) || !predatesBonus(message, actor, BONUS)) return false;
  const indexes = targetIndexesOf(message, actor);
  if (!indexes.length) return false;
  const entry = await changeTargetAC(message, indexes, BONUS, {
    id: shield.id,
    name: source.name,
    img: source.img,
    text: `+${BONUS}`,
    rollType: "d20",
    actorUuid: actor.uuid,
    actorName: actor.name,
    up: true,
    refundable: true,
    refunded: false
  });
  return !!entry;
}

function alreadyShielded(actor, used) {
  return used.some(entry => entry.id === shield.id && entry.actorUuid === actor.uuid && !entry.refunded);
}

/** The actor's Shield spells. Copies kept for an item's Cast activity are skipped: those spend the item's charges. */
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

/** A slot of its level or higher, a pact slot, or a use left. */
function castable(actor, spell, activity) {
  if (!needsSlot(activity)) {
    const uses = spell.system.uses;
    return uses?.max ? uses.value > 0 : true;
  }
  return !!slotFor(actor, spell, activity);
}

function needsSlot(activity) {
  return activity.consumption?.spellSlot !== false && !!activity.requiresSpellSlot;
}

/** The slot a one-click cast spends: the lowest of the spell's level or higher, the pact slot last. Null when none is needed or left. */
function slotFor(actor, spell, activity) {
  if (!needsSlot(activity)) return null;
  const level = Math.max(1, spell.system.level ?? 1);
  const spells = actor.system.spells ?? {};
  for (let slot = level; slot <= 9; slot++) {
    if (spells[`spell${slot}`]?.value > 0) return `spell${slot}`;
  }
  return spells.pact?.value > 0 && spells.pact.level >= level ? "pact" : null;
}

/** Is an active effect from this Shield spell already on the actor? Our copy and dnd5e's tray both record the source. */
function shieldUp(actor, spell) {
  const prefix = `${spell.uuid}.`;
  return actor.effects.some(effect => effect.active && [
    effect.system?.origin?.activity, effect._stats?.duplicateSource, effect._stats?.compendiumSource
  ].some(value => typeof value === "string" && value.startsWith(prefix)));
}

/* -------------------------------------------- */
/*  Casting                                     */
/* -------------------------------------------- */

/** Apply the spell's effects to the caster as dnd5e's effects tray would. A failure only warns: the tray still works. */
async function applySpellEffects(activity, actor, card) {
  for (const applied of activity.effects ?? []) {
    try {
      const effect = await applied.getEffect?.();
      if (effect) await applyShieldEffect(effect, activity, actor, card);
    } catch (err) {
      console.error(`${MODULE_ID} | Shield: could not apply the spell's effect`, err);
      ui.notifications.warn(game.i18n.localize(`${I18N}.Shield.EffectFailed`));
    }
  }
}

/** A copy like the effects tray makes, so Apply adds no second +5, ending on the caster's next turn. */
async function applyShieldEffect(effect, activity, actor, card) {
  const sourceKey = effect.inCompendium ? "compendiumSource" : "duplicateSource";
  const origin = { activity: activity.uuid, message: card?.uuid };
  const { start, duration } = untilYourNextTurn(actor, "turnStart");
  const existing = actor.effects.find(each => each._stats?.[sourceKey] === effect.uuid);
  if (existing) {
    await existing.update({ disabled: false, start, duration: { ...duration, expired: false }, "system.origin": origin });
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

/** The Shield card a request points to, if it is real: this caster's, this spell's, posted after the attack, unclaimed. */
function shieldCastCard(castId, attack, actor, spell) {
  const cast = typeof castId === "string" ? game.messages.get(castId) : null;
  if (!cast || cast.type !== "usage" || cast.getFlag(MODULE_ID, "shieldFor")) return null;
  if (cast.getAssociatedActor()?.uuid !== actor.uuid) return null;
  if (cast.getAssociatedItem()?.id !== spell.id) return null;
  if (cast.timestamp < attack.timestamp) return null;
  return cast;
}

/** Hover text for an AC reaction (Parry, Defensive Duelist, Unearthly Scream), with the AC numbers only for those allowed to see them. */
export function acChangeTooltip(section, kind, entry) {
  const data = { name: escape(entry.name), actor: escape(entry.actorName), bonus: entry.bonus ?? "" };
  if (entry.refunded) return game.i18n.format(`${I18N}.${section}.Undone`, data);
  const change = shownChange(entry);
  if (change) return game.i18n.format(`${I18N}.${section}.${kind}`, { ...data, before: change.before, after: change.after });
  return game.i18n.format(`${I18N}.${section}.${kind}NoAC`, data);
}
