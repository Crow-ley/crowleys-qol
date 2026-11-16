import { MODULE_ID, I18N } from "../../constants.js";
import { getRolls, isD20, isAttackMessage, rollTarget, addUsedEntry, getUsedEntries, updateUsedEntry } from "../rolls.js";
import { rollFromCard } from "../card-rolls.js";
import { usedThisTurn, markUsedThisTurn, weaponOf, damageTypeLabel, sizeAbove } from "../damage-bonus.js";
import { gapBetween, speakerToken, tokenDocument, tokenCenter } from "../distance.js";
import { askGM, registerSocketHandler } from "../../socket.js";

/**
 * WEAPON MASTERIES (2024 rules)
 *
 * dnd5e already knows which mastery an attack used: when a character has
 * mastered a weapon, the attack message stores it in system.mastery. It
 * does nothing with it after that. These buttons go under the attack roll
 * and do what the mastery says:
 *
 *   Graze   On a miss, deal damage equal to the attack's ability modifier.
 *   Topple  On a hit, the target makes a Con save or falls Prone.
 *   Cleave  On a hit, attack a second creature next to the first, once per turn.
 *   Slow    On a hit, the target's Speed drops by 10 feet until your next turn.
 *   Push    On a hit, push a Large or smaller target up to 10 feet away.
 *   Nick    A reminder icon only: it changes how the Light extra attack is taken.
 *   Sap     On a hit, the target has disadvantage on its next attack (0.6.0).
 *   Vex     On a hit, advantage on your next attack against the target (0.6.0).
 *
 * Sap and Vex only place an effect. The advantage engine (advantage.js)
 * reads it on the next attack roll and removes it.
 *
 * Anything that changes a creature the player doesn't own (saves, Prone,
 * Slow, Push) runs in the GM's browser through a GM query (socket.js). The
 * GM side reads the attack message itself and never trusts the numbers it
 * was sent. Names that end up in chat HTML are escaped: a token or actor
 * name is player data.
 */

const safe = value => foundry.utils.escapeHTML(value ?? "");

/** Core Foundry icons, one per mastery. */
const ICONS = {
  graze: "icons/skills/melee/blood-slash-foam-red.webp",
  topple: "icons/skills/movement/arrow-down-pink.webp",
  cleave: "icons/skills/melee/blade-tips-triple-steel.webp",
  slow: "icons/skills/movement/feet-spurred-boots-brown.webp",
  push: "icons/skills/melee/shield-block-bash-blue.webp",
  nick: "icons/skills/melee/blade-tips-double-blue.webp",
  sap: "icons/skills/melee/strike-hammer-destructive-orange.webp",
  vex: "icons/skills/targeting/crosshair-pointed-orange.webp"
};

/* -------------------------------------------- */
/*  Shared helpers                              */
/* -------------------------------------------- */

/** Is this mastery switched on in the "Weapon Mastery Buttons" setting? */
function masteryOn(key) {
  const on = game.settings.get(MODULE_ID, "masteries");
  return new Set(on ?? []).has(key);
}

/** "Graze", localized, from dnd5e's own list of masteries. */
function masteryName(key) {
  return game.i18n.localize(CONFIG.DND5E.weaponMasteries?.[key]?.label ?? key);
}

/**
 * The mastery this attack used, or null. dnd5e only records one when the
 * attacker has mastered the weapon. NPCs rarely have masteries set up on
 * their sheet, so with the NPC setting on, an NPC's weapon mastery counts too.
 */
export function masteryOf(actor, message) {
  if (!isAttackMessage(message)) return null;
  const roll = getRolls(message).find(isD20);
  const key = message.system?.mastery ?? roll?.options?.mastery ?? message.flags?.dnd5e?.roll?.mastery;
  if (key) return key;
  if (actor?.type === "npc" && game.settings.get(MODULE_ID, "npcMasteries")) {
    const weapon = message.getAssociatedItem?.();
    return weapon?.type === "weapon" ? weapon.system.mastery || null : null;
  }
  return null;
}

/**
 * Did the attack hit? "unknown" when nothing with an AC was targeted, so the
 * button shows and the player decides. A natural 20 always hits and a
 * natural 1 always misses.
 * @returns {"hit"|"miss"|"unknown"}
 */
function attackResult(roll) {
  if (roll?.isCritical === true) return "hit";
  if (roll?.isFumble === true) return "miss";
  const ac = rollTarget(roll);
  if (ac === null) return "unknown";
  return roll.total >= ac ? "hit" : "miss";
}

/**
 * Can this user see whether the attack hit? dnd5e's "Attack Roll
 * Visibility" setting decides. On "none" (dnd5e's default) players see
 * neither the AC nor hit or miss. The GM always sees both.
 */
function resultHidden() {
  if (game.user.isGM) return false;
  return game.settings.get("dnd5e", "attackRollVisibility") === "none";
}

/**
 * Should a mastery's button show for this attack? `needs` is "hit" or
 * "miss". When the player can't see the result, every button shows, so the
 * buttons don't give the result away. If the player picks one that doesn't
 * apply, the GM gets a note with an Undo button (see noteForGM).
 */
export function showFor(roll, needs) {
  const result = attackResult(roll);
  return result === "unknown" || result === needs || resultHidden();
}

/** The ability the attack used and its modifier. */
function attackAbility(actor, message) {
  const key = message.system?.ability
    ?? getRolls(message).find(isD20)?.options?.ability
    ?? message.getAssociatedActivity?.()?.ability;
  return { key, mod: actor.system.abilities?.[key]?.mod ?? 0 };
}

/** The weapon's damage type: the first type of its first damage part. */
function damageTypeOf(message, weapon) {
  const part = message.getAssociatedActivity?.()?.damage?.parts?.[0];
  const types = part?.types ?? weapon?.system.damage?.base?.types;
  return types ? [...types][0] ?? null : null;
}

/**
 * The creatures this attack was aimed at: the targets dnd5e saved on the
 * attack, or failing that the tokens this user targets now.
 * @returns {TokenDocument[]}
 */
export function attackTargets(message) {
  const saved = (message.system?.targets ?? []).map(target => tokenDocument(target.token)).filter(Boolean);
  if (saved.length) return saved;
  return [...(game.user.targets ?? [])].map(token => token.document).filter(Boolean);
}

/** A mastery button's source: the weapon, with the mastery's own name and icon. */
function sourceFor(key, weapon, label, extra = {}) {
  return { uuid: weapon.uuid, name: masteryName(key), img: ICONS[key], label, ...extra };
}

/** What a used marker remembers. */
function entryFor(modifier, key, text, extra = {}) {
  return { id: modifier.id, name: masteryName(key), img: ICONS[key], text, ...extra };
}

/** Topple's save DC: 8 + the attack's ability modifier + proficiency bonus. */
function toppleDC(actor, message) {
  return 8 + attackAbility(actor, message).mod + (actor.system.attributes?.prof ?? 0);
}

/**
 * Has this mastery been used on the attack and not undone? Push and Slow
 * use this instead of oncePerRoll, so the button comes back after an Undo
 * and the player can choose again.
 */
export function activeUse(message, id) {
  return getUsedEntries(message).some(entry => entry.id === id && !entry.refunded);
}

/** The player's undo for Push and Slow: the GM's browser takes it back. */
function askUndo(key) {
  return ({ message }) => askGM("masteryUndo", { messageId: message.id, key });
}

/** Hover text on the player's undo marker. */
function undoTooltip(key) {
  return entry => game.i18n.format(`${I18N}.Masteries.UndoRequest`, { name: masteryName(key), target: entry.target ?? "" });
}

/** Warn the player that the mastery needs a target. */
function needTarget(key) {
  ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.NeedTarget`, { name: masteryName(key) }));
}

/* -------------------------------------------- */
/*  Graze                                       */
/* -------------------------------------------- */

export const graze = {
  id: "masteryGraze",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return masteryOn("graze");
  },

  /**
   * Shown on a miss (or when there's no AC to check). With a modifier of +0
   * or less Graze deals nothing, so a faded reminder says why instead of the
   * button silently not being there.
   */
  findSource(actor, { message, roll }) {
    if (masteryOf(actor, message) !== "graze") return null;
    if (!showFor(roll, "miss")) return null;
    const weapon = weaponOf(message);
    if (!weapon) return null;
    const { key, mod } = attackAbility(actor, message);
    if (mod < 1) {
      const ability = CONFIG.DND5E.abilities?.[key]?.label;
      return sourceFor("graze", weapon, game.i18n.format(`${I18N}.Masteries.Graze.NoDamage`, {
        name: masteryName("graze"),
        ability: ability ? game.i18n.localize(ability) : key ?? "",
        mod: mod >= 0 ? `+${mod}` : String(mod)
      }), { passive: true });
    }
    const type = damageTypeOf(message, weapon);
    return sourceFor("graze", weapon, game.i18n.format(`${I18N}.Masteries.Graze.Use`, {
      name: masteryName("graze"), damage: mod, type: damageTypeLabel(type)
    }), { uses: mod });
  },

  /** Post a damage card for the modifier, linked to the weapon's card. */
  async use({ message, actor, source: weapon }) {
    const { mod } = attackAbility(actor, message);
    if (mod < 1) return;
    const type = damageTypeOf(message, weapon);

    // Remembered first, so a second click can't deal it twice.
    await addUsedEntry(message, entryFor(this, "graze", String(mod), { damage: mod, type }));

    const roll = new CONFIG.Dice.DamageRoll(String(mod), actor.getRollData(), { type, types: type ? [type] : [] });
    await roll.evaluate();
    const source = message.toObject();
    await ChatMessage.implementation.create({
      type: "damage",
      speaker: source.speaker,
      whisper: source.whisper,
      blind: source.blind,
      flavor: `${weapon.name} - ${masteryName("graze")}`,
      rolls: [roll],
      // Same activity, item, card and targets as the attack, so dnd5e shows it
      // on the weapon's card and the GM can apply it like any damage.
      system: {
        activity: source.system?.activity,
        item: source.system?.item,
        origin: source.system?.origin,
        targets: source.system?.targets
      },
      // attack: which attack it grazed, so the GM's browser can check it missed.
      flags: { [MODULE_ID]: { mastery: "graze", attack: message.id } }
    });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Masteries.Graze.Used`, {
      name: entry.name, damage: entry.damage, type: damageTypeLabel(entry.type)
    });
  }
};

/* -------------------------------------------- */
/*  Topple                                      */
/* -------------------------------------------- */

export const topple = {
  id: "masteryTopple",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return masteryOn("topple");
  },

  findSource(actor, { message, roll }) {
    if (masteryOf(actor, message) !== "topple") return null;
    if (!showFor(roll, "hit")) return null;
    const weapon = weaponOf(message);
    if (!weapon) return null;
    return sourceFor("topple", weapon, game.i18n.format(`${I18N}.Masteries.Topple.Use`, {
      name: masteryName("topple"), dc: toppleDC(actor, message)
    }));
  },

  /** The GM's browser rolls the save, or the GM gets a card with a save button. */
  async use({ message, actor }) {
    const target = attackTargets(message)[0];
    if (!target) return needTarget("topple");
    const dc = toppleDC(actor, message);
    await addUsedEntry(message, entryFor(this, "topple", `DC ${dc}`, { dc, target: target.name }));

    if (game.settings.get(MODULE_ID, "masteryAutoSaves")) {
      const sent = await askGM("masteryTopple", { messageId: message.id, target: target.uuid });
      if (sent) return;
    }
    const text = game.i18n.format(`${I18N}.Masteries.Topple.Request`, { name: masteryName("topple"), target: target.name, dc });
    await ChatMessage.implementation.create({
      speaker: message.speaker,
      content: `<p>${safe(text)}</p><p>[[/save ability=con dc=${dc}]]</p>`
    });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Masteries.Topple.Used`, { name: entry.name, dc: entry.dc, target: entry.target ?? "" });
  }
};

/* -------------------------------------------- */
/*  Cleave                                      */
/* -------------------------------------------- */

export const cleave = {
  id: "masteryCleave",
  rules: ["modern"],
  oncePerRoll: true,

  enabled() {
    return masteryOn("cleave");
  },

  /** On a melee hit, once per turn, and never on an attack Cleave itself made. */
  findSource(actor, { message, roll }) {
    if (masteryOf(actor, message) !== "cleave") return null;
    if (!showFor(roll, "hit")) return null;
    if (message.getFlag(MODULE_ID, "cleave")) return null;
    const weapon = weaponOf(message);
    if (!weapon || !isMeleeAttack(message, weapon)) return null;
    const usage = message.getOriginatingMessage?.();
    if (!usage || usage === message) return null;
    if (usedThisTurn(actor, "cleaveTurn")) return null;
    return sourceFor("cleave", weapon, game.i18n.format(`${I18N}.Masteries.Cleave.Use`, { name: masteryName("cleave") }));
  },

  /** Attack the creature the player targets now, with no modifier on the damage. */
  async use({ message, actor, source: weapon, event }) {
    const name = masteryName("cleave");
    if (usedThisTurn(actor, "cleaveTurn")) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.Cleave.AlreadyUsed`, { name }));
      return;
    }
    const usage = message.getOriginatingMessage?.();
    if (!usage || usage === message) return;

    const first = tokenDocument(message.system?.targets?.[0]?.token);
    const second = [...(game.user.targets ?? [])].map(token => token.document).find(token => token !== first);
    if (!second) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.Cleave.NeedTarget`, { name }));
      return;
    }

    // Within 5 feet of the first creature and within the attacker's reach.
    // Shift-click skips the check, for odd maps or tokens without a grid.
    if (!event?.shiftKey) {
      const attacker = speakerToken(message);
      const reach = weapon.system.properties?.has("rch") ? 10 : 5;
      const tooFar = (first && gapBetween(first, second) > 5) || (attacker && gapBetween(attacker, second) > reach);
      if (tooFar) {
        ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.Cleave.TooFar`, {
          name, target: second.name, first: first?.name ?? ""
        }));
        return;
      }
    }

    await addUsedEntry(message, entryFor(this, "cleave", second.name, { target: second.name }));
    await markUsedThisTurn(actor, "cleaveTurn");

    // "Don't add your ability modifier to that damage unless that modifier is
    // negative." dnd5e's damage formula uses @mod, and the "none" ability
    // makes @mod zero.
    const ability = attackAbility(actor, message);
    await rollFromCard(usage, {
      event,
      damage: { ability: ability.mod < 0 ? ability.key : "none" },
      // cleaveFrom: the first attack, so the GM's browser can check it hit.
      flags: { [MODULE_ID]: { cleave: true, cleaveFrom: message.id } }
    });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Masteries.Cleave.Used`, { name: entry.name, target: entry.target ?? "" });
  }
};

/** A melee attack: not thrown or ranged, with a melee weapon. */
function isMeleeAttack(message, weapon) {
  const mode = message.system?.mode ?? "";
  if (mode === "ranged" || mode.startsWith("thrown")) return false;
  return (weapon.system.type?.value ?? "").endsWith("M");
}

/* -------------------------------------------- */
/*  Slow                                        */
/* -------------------------------------------- */

/**
 * Slow, Sap and Vex work the same way: on a hit, the GM's browser puts an
 * effect on a creature (the target, or for Vex the attacker), the used
 * marker becomes the player's undo button, and the GM gets an Undo note on
 * every use. `marker` is the short text on the used marker.
 */
function effectMastery(key, marker) {
  const Key = key.capitalize();
  return {
    id: `mastery${Key}`,
    rules: ["modern"],

    enabled() {
      return masteryOn(key);
    },

    findSource(actor, { message, roll }) {
      if (masteryOf(actor, message) !== key) return null;
      if (!showFor(roll, "hit")) return null;
      if (activeUse(message, this.id)) return null;
      const weapon = weaponOf(message);
      if (!weapon) return null;
      return sourceFor(key, weapon, game.i18n.format(`${I18N}.Masteries.${Key}.Use`, { name: masteryName(key) }));
    },

    async use({ message }) {
      const target = attackTargets(message)[0];
      if (!target) return needTarget(key);
      const sent = await askGM(`mastery${Key}`, { messageId: message.id, target: target.uuid });
      // refundable: the marker becomes the player's undo button.
      if (sent) await addUsedEntry(message, entryFor(this, key, marker, { target: target.name, refundable: true }));
    },

    usedTooltip(entry) {
      return game.i18n.format(`${I18N}.Masteries.${Key}.Used`, { name: entry.name, target: entry.target ?? "" });
    },

    refund: askUndo(key),
    refundTooltip: undoTooltip(key)
  };
}

export const slow = effectMastery("slow", "-10");

/* -------------------------------------------- */
/*  Sap and Vex                                 */
/* -------------------------------------------- */

// Sap: the target has disadvantage on its next attack roll before the start
// of your next turn. Vex: you have advantage on your next attack roll against
// the target before the end of your next turn (the hit must deal damage).
// The GM's browser only places the effect. The advantage engine
// (advantage.js) finds it when the next attack is rolled, and removes it.
export const sap = effectMastery("sap", "");
export const vex = effectMastery("vex", "");

/* -------------------------------------------- */
/*  Push                                        */
/* -------------------------------------------- */

export const push = {
  id: "masteryPush",
  rules: ["modern"],

  enabled() {
    return masteryOn("push");
  },

  findSource(actor, { message, roll }) {
    if (masteryOf(actor, message) !== "push") return null;
    if (!showFor(roll, "hit")) return null;
    if (activeUse(message, this.id)) return null;
    const weapon = weaponOf(message);
    if (!weapon) return null;
    return sourceFor("push", weapon, game.i18n.format(`${I18N}.Masteries.Push.Use`, { name: masteryName("push") }));
  },

  /** Ask how far (5 or 10 feet), then the GM's browser moves the token. */
  async use({ message }) {
    const name = masteryName("push");
    const target = attackTargets(message)[0];
    if (!target) return needTarget("push");
    if (sizeAbove(target.actor, "lg")) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.Push.TooBig`, { name, target: target.name }));
      return;
    }

    // Always offered in feet, as the rule is written, whatever units the
    // scene uses. The GM side moves one grid space per 5 feet.
    const feet = distance => game.i18n.format(`${I18N}.Masteries.Push.Feet`, { distance });
    const { DialogV2 } = foundry.applications.api;
    const distance = await DialogV2.wait({
      window: { title: name, icon: "fa-solid fa-hand" },
      content: `<p>${safe(game.i18n.format(`${I18N}.Masteries.Push.Pick`, { target: target.name }))}</p>`,
      rejectClose: false,
      buttons: [
        { action: "near", label: feet(5), callback: () => 5 },
        { action: "far", label: feet(10), default: true, callback: () => 10 }
      ]
    });
    if (!distance) return;

    const sent = await askGM("masteryPush", { messageId: message.id, target: target.uuid, distance });
    // refundable: the marker becomes the player's undo button.
    if (sent) await addUsedEntry(message, entryFor(this, "push", feet(distance), { target: target.name, distance, refundable: true }));
  },

  usedTooltip(entry) {
    // units is only on entries saved before Push switched to feet.
    return game.i18n.format(`${I18N}.Masteries.Push.Used`, {
      name: entry.name, target: entry.target ?? "",
      distance: entry.units ? `${entry.distance} ${entry.units}` : game.i18n.format(`${I18N}.Masteries.Push.Feet`, { distance: entry.distance ?? "" })
    });
  },

  refund: askUndo("push"),
  refundTooltip: undoTooltip("push")
};

/* -------------------------------------------- */
/*  Nick                                        */
/* -------------------------------------------- */

export const nick = {
  id: "masteryNick",
  rules: ["modern"],

  enabled() {
    return masteryOn("nick");
  },

  /** A reminder icon, nothing to click. */
  findSource(actor, { message }) {
    if (masteryOf(actor, message) !== "nick") return null;
    const weapon = weaponOf(message);
    if (!weapon) return null;
    return sourceFor("nick", weapon, game.i18n.format(`${I18N}.Masteries.Nick.Info`, { name: masteryName("nick") }), {
      passive: true
    });
  }
};

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

/**
 * Checks shared by every GM-side mastery request. The request only names a
 * message and a target: everything else is read from the message here.
 * Each mastery can be applied once per attack, remembered with a flag on
 * the attack message.
 *
 * A request on an attack that missed is still carried out: players who
 * can't see hit or miss get every button (see showFor), and refusing would
 * tell them they missed. missed: true makes the handler send the GM a note
 * with an Undo button instead.
 * @returns {Promise<{ message, actor, weapon, target: TokenDocument, missed: boolean }|null>}
 */
async function checkRequest(key, { messageId, target }, user) {
  const message = game.messages.get(messageId);
  if (!message) return null;
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  if (!actor?.testUserPermission?.(user, "OWNER")) return null;
  if (masteryOf(actor, message) !== key) return null;

  const done = `${key}Done`;
  if (message.getFlag(MODULE_ID, done)) return null;
  const token = tokenDocument(target) ?? await fromUuid(target);
  if (token?.documentName !== "Token" || !token.actor) return null;
  await message.setFlag(MODULE_ID, done, true);
  const missed = attackResult(getRolls(message).find(isD20)) === "miss";
  return { message, actor, weapon: weaponOf(message), target: token, missed };
}

registerSocketHandler("masteryTopple", async (data, user) => {
  const request = await checkRequest("topple", data, user);
  if (!request) return;
  const { message, actor, target, missed } = request;
  const dc = toppleDC(actor, message);
  const rolls = await target.actor.rollSavingThrow({ ability: "con", target: dc }, { configure: false }, {});
  const roll = rolls?.[0];
  const prone = !!roll && roll.total < dc && !target.actor.statuses?.has("prone");
  if (prone) await target.actor.toggleStatusEffect("prone", { active: true });
  // Nothing to undo when the save succeeded or it was already Prone.
  if (missed) await noteForGM(message, "topple", prone ? { kind: "topple", token: target.uuid } : null);
});

registerSocketHandler("masterySlow", async (data, user) => {
  const request = await checkRequest("slow", data, user);
  if (!request) return;
  const { actor, weapon, target, missed } = request;

  // -10 feet, or -3 meters on a metric sheet.
  const units = target.actor.system.attributes?.movement?.units;
  const amount = units === "m" ? -3 : -10;
  const effectData = {
    name: game.i18n.localize(`${I18N}.Masteries.Slow.Effect`),
    img: ICONS.slow,
    description: game.i18n.format(`${I18N}.Masteries.Slow.Description`, { actor: actor.name }),
    origin: weapon?.uuid ?? actor.uuid,
    transfer: false,
    disabled: false,
    ...untilYourNextTurn(actor, "turnStart"),
    system: { changes: [{ key: "system.attributes.movement.bonus", type: "add", value: String(amount) }] },
    flags: { [MODULE_ID]: { mastery: "slow", source: actor.uuid } }
  };

  // Slow doesn't stack: a second hit starts the same effect over.
  const { effect, previous } = await placeEffect(target.actor, effectData, effect => effect.getFlag(MODULE_ID, "mastery") === "slow");

  // No public chat line: the owner tried one and found the effect on the
  // target enough. The GM gets an Undo for every Slow, hit or miss (the
  // owner's choice), since the effect lingers on a creature the GM runs.
  await noteForGM(request.message, "slow", effect ? { kind: "effect", holder: target.uuid, effect: effect.id, previous } : null, {
    applied: !missed, target: target.name
  });
});

registerSocketHandler("masterySap", async (data, user) => {
  const request = await checkRequest("sap", data, user);
  if (!request) return;
  const { actor, weapon, target, missed } = request;

  // One Sap at a time is enough: disadvantage doesn't stack. A second hit
  // starts it over, timed from the newest attacker's turn.
  const { effect, previous } = await placeEffect(target.actor, {
    name: game.i18n.localize(`${I18N}.Masteries.Sap.Effect`),
    img: ICONS.sap,
    description: game.i18n.format(`${I18N}.Masteries.Sap.Description`, { actor: actor.name }),
    origin: weapon?.uuid ?? actor.uuid,
    transfer: false,
    disabled: false,
    ...untilYourNextTurn(actor, "turnStart"),
    flags: { [MODULE_ID]: { mastery: "sap", source: actor.uuid } }
  }, effect => effect.getFlag(MODULE_ID, "mastery") === "sap");

  await noteForGM(request.message, "sap", effect ? { kind: "effect", holder: target.uuid, effect: effect.id, previous } : null, {
    applied: !missed, target: target.name
  });
});

registerSocketHandler("masteryVex", async (data, user) => {
  const request = await checkRequest("vex", data, user);
  if (!request) return;
  const { actor, weapon, target, missed } = request;

  // Vex goes on the attacker and remembers who was hit: the advantage only
  // counts against that creature. One Vex per target.
  const { effect, previous } = await placeEffect(actor, {
    name: game.i18n.localize(`${I18N}.Masteries.Vex.Effect`),
    img: ICONS.vex,
    description: game.i18n.format(`${I18N}.Masteries.Vex.Description`, { target: target.name }),
    origin: weapon?.uuid ?? actor.uuid,
    transfer: false,
    disabled: false,
    ...untilYourNextTurn(actor, "turnEnd"),
    flags: { [MODULE_ID]: { mastery: "vex", source: actor.uuid, target: target.uuid, targetActor: target.actor.uuid } }
  }, effect => effect.getFlag(MODULE_ID, "mastery") === "vex" && effect.getFlag(MODULE_ID, "target") === target.uuid);

  await noteForGM(request.message, "vex", effect ? { kind: "effect", holder: actor.uuid, effect: effect.id, previous } : null, {
    applied: !missed, target: target.name
  });
});

/**
 * GM side of Slow, Sap and Vex: put a mastery's effect on `holder`, or
 * start the matching one over if it already has it.
 * @returns {Promise<{ effect: ActiveEffect|null, previous: object|null }>}
 *   previous: what Undo puts back (the earlier effect's timing), or null
 *   when the effect is new and Undo deletes it.
 */
async function placeEffect(holder, effectData, matches) {
  const existing = holder.effects.find(matches);
  const previous = existing
    ? (({ start, duration, description, flags }) => ({ start, duration, description, flags }))(existing.toObject())
    : null;
  if (existing) {
    await existing.update(effectData);
    return { effect: existing, previous };
  }
  const effect = await ActiveEffect.implementation.create(effectData, { parent: holder });
  return { effect: effect ?? null, previous };
}

registerSocketHandler("masteryPush", async (data, user) => {
  const request = await checkRequest("push", data, user);
  if (!request) return;
  const { message, target, missed } = request;
  if (sizeAbove(target.actor, "lg")) return;

  const scene = target.parent;
  const attacker = speakerToken(message);
  if (!attacker || attacker.parent !== scene) return;

  // The request is in feet (5 or 10); one grid space counts as 5 feet.
  const wanted = Math.min(2, Math.max(1, Math.round((Number(data.distance) || 0) / 5)));
  const pushed = await pushToken(attacker, target, wanted);
  if (!pushed) return;
  if (pushed.spaces) {
    await announce(message, game.i18n.format(`${I18N}.Masteries.Push.Applied`, {
      name: masteryName("push"), actor: attacker.name, target: target.name,
      distance: game.i18n.format(`${I18N}.Masteries.Push.Feet`, { distance: pushed.spaces * 5 })
    }));
    // An Undo for every Push, hit or miss, in case the player changes their mind.
    await noteForGM(message, "push", { kind: "push", token: target.uuid, from: pushed.from }, { applied: !missed, target: target.name });
    return;
  }
  await announce(message, game.i18n.format(`${I18N}.Masteries.Push.Blocked`, { name: masteryName("push"), target: target.name }));
  if (missed) await noteForGM(message, "push", null);
});

/**
 * GM side: push `target` straight away from `attacker`, up to `wanted` grid spaces,
 * fewer when a wall is in the way. Shared with Brutal Strike's Forceful Blow (0.9.11).
 * @returns {Promise<{ spaces: number, from: { x: number, y: number } }|null>}
 *   spaces 0 when every distance was blocked, null when it couldn't be tried.
 */
export async function pushToken(attacker, target, wanted) {
  const scene = target.parent;
  // Walls are checked on the canvas, so the GM has to be looking at that scene.
  if (canvas.scene !== scene) {
    ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.Push.ViewScene`, { scene: scene.name, target: target.name }));
    return null;
  }

  // Straight away from the attacker, centre to centre.
  const from = tokenCenter(attacker);
  const start = tokenCenter(target);
  const length = Math.hypot(start.x - from.x, start.y - from.y);
  if (!length) return null;
  const direction = { x: (start.x - from.x) / length, y: (start.y - from.y) / length };

  const grid = scene.grid;
  // On a square grid a diagonal square counts as one space, so step by the longer axis
  if (grid.isSquare ?? (grid.type === CONST.GRID_TYPES?.SQUARE)) {
    const longer = Math.max(Math.abs(direction.x), Math.abs(direction.y));
    direction.x /= longer;
    direction.y /= longer;
  }
  const from0 = { x: target.x, y: target.y };
  for (let spaces = wanted; spaces >= 1; spaces--) {
    const pixels = spaces * grid.size;
    const end = { x: start.x + direction.x * pixels, y: start.y + direction.y * pixels };
    const blocked = CONFIG.Canvas.polygonBackends.move.testCollision(start, end, { type: "move", mode: "any" });
    if (blocked) continue;

    let position = { x: end.x - (target.width * grid.size) / 2, y: end.y - (target.height * grid.size) / 2 };
    if (!grid.isGridless) position = target.getSnappedPosition?.(position) ?? position;
    // "displace" is Foundry's forced movement: it doesn't use the target's own movement.
    await target.update({ x: position.x, y: position.y, action: "displace" });
    return { spaces, from: from0 };
  }
  return { spaces: 0, from: from0 };
}

/**
 * A short chat line saying what a mastery did, posted by the GM's browser
 * after it changed the target. Slow and Push change nothing else in chat, so
 * without this the table only sees a used marker on the attack. It copies
 * the attack's whisper and blind settings, so a private attack stays private.
 */
async function announce(message, text) {
  const source = message.toObject();
  await ChatMessage.implementation.create({
    speaker: source.speaker,
    whisper: source.whisper,
    blind: source.blind,
    content: `<p>${safe(text)}</p>`,
    flags: { [MODULE_ID]: { masteryNote: true } }
  });
}

/* -------------------------------------------- */
/*  GM notes and Undo                           */
/* -------------------------------------------- */

/** CSS class on the Undo button inside a GM note. */
const UNDO = "crowleys-qol-undo";

/**
 * Tell the GM, and only the GM, that a mastery was used on an attack it
 * shouldn't have been: Graze on a hit, the others on a miss. The player
 * picked it without knowing the result, so it was carried out anyway.
 * `undo` describes how to take it back (see undoMastery), or is null when
 * there is nothing to take back.
 * With `applied: true` the mastery was used correctly and the note only
 * offers the Undo (Slow sends one on every use).
 */
async function noteForGM(attack, key, undo, { applied = false, target = "" } = {}) {
  const roll = getRolls(attack).find(isD20);
  const actor = ChatMessage.getSpeakerActor(attack.speaker);
  const kind = applied ? "Applied" : key === "graze" ? "Hit" : "Missed";
  const text = game.i18n.format(`${I18N}.Masteries.GM.${kind}`, {
    name: masteryName(key), actor: actor?.name ?? "", target, total: roll?.total ?? "?", ac: rollTarget(roll) ?? "?"
  });
  const button = undo
    ? `<button type="button" class="${UNDO}"><i class="fa-solid fa-rotate-left"></i> ${game.i18n.localize(`${I18N}.Masteries.GM.Undo`)}</button>`
    : "";
  // Which attack and mastery the undo belongs to, so undoing also frees the
  // mastery on that attack (see runNoteUndo).
  if (undo) Object.assign(undo, { attack: attack.id, key });
  const note = await ChatMessage.implementation.create({
    speaker: attack.speaker,
    whisper: game.users.filter(user => user.isGM).map(user => user.id),
    content: `<p>${safe(text)}</p>${button}`,
    flags: { [MODULE_ID]: { masteryNote: true, text, undo } }
  });
  // The player's undo marker finds this note through the attack.
  if (undo && note) await attack.setFlag(MODULE_ID, `undoNote.${key}`, note.id);
}

/**
 * Carry out a note's Undo, from the GM's button or the player's marker.
 * Afterwards the note says "Undone.", the player's marker shows as undone,
 * and the mastery can be used on that attack again.
 */
async function runNoteUndo(note) {
  const flags = note?.flags?.[MODULE_ID];
  if (!flags?.undo || flags.undone) return;
  await undoMastery(flags.undo);
  await note.update({
    content: `<p>${safe(flags.text)}</p><p><em>${game.i18n.localize(`${I18N}.Masteries.GM.Undone`)}</em></p>`,
    [`flags.${MODULE_ID}.undone`]: true
  });

  const { attack: attackId, key } = flags.undo;
  const attack = game.messages.get(attackId);
  if (!attack || !key) return;
  await attack.setFlag(MODULE_ID, `${key}Done`, false);
  const id = `mastery${key.capitalize()}`;
  const index = getUsedEntries(attack).findLastIndex(entry => entry.id === id && !entry.refunded);
  if (index !== -1) await updateUsedEntry(attack, index, { refunded: true });
}

/**
 * The player clicked the undo marker on their Push or Slow. Only the
 * attacker's owner may ask, and only the note the GM's browser stored on
 * that attack is undone.
 */
registerSocketHandler("masteryUndo", async ({ messageId, key }, user) => {
  if (!["push", "slow", "sap", "vex"].includes(key)) return;
  const attack = game.messages.get(messageId);
  const actor = attack ? ChatMessage.getSpeakerActor(attack.speaker) : null;
  if (!actor?.testUserPermission?.(user, "OWNER")) return;
  await runNoteUndo(game.messages.get(attack.getFlag(MODULE_ID, `undoNote.${key}`)));
});

/** Take back what a mastery did, as described by a note's undo data. */
async function undoMastery(undo) {
  switch (undo.kind) {
    case "push": {
      const token = await fromUuid(undo.token);
      if (token) await token.update({ x: undo.from.x, y: undo.from.y, action: "displace" });
      break;
    }
    // "slow" is how 0.5.0 notes stored a Slow. Since 0.6.0 Slow, Sap and Vex
    // all use "effect", with `holder` the token or actor carrying it.
    case "slow":
    case "effect": {
      const doc = await fromUuid(undo.holder ?? undo.token);
      const actor = doc?.documentName === "Actor" ? doc : doc?.actor;
      const effect = actor?.effects.get(undo.effect);
      if (!effect) break;
      if (undo.previous) await effect.update(undo.previous);
      else await effect.delete();
      break;
    }
    case "topple": {
      const token = await fromUuid(undo.token);
      await token?.actor?.toggleStatusEffect("prone", { active: false });
      break;
    }
    case "graze":
      await game.messages.get(undo.message)?.delete();
      break;
    case "cleave": {
      // The Cleave attack and its damage both carry cleaveFrom.
      const made = game.messages.filter(m => m.getFlag(MODULE_ID, "cleaveFrom") === undo.attack);
      for (const message of made) await message.delete();
      // Cleave is free again this turn.
      const actor = await fromUuid(undo.actor);
      await actor?.unsetFlag?.(MODULE_ID, "cleaveTurn");
      break;
    }
  }
}

/** The GM clicked Undo on a note. */
async function onUndoClick(button) {
  if (!game.user.isGM) return;
  const note = game.messages.get(button.closest("[data-message-id]")?.dataset.messageId);
  if (!note) return;
  button.disabled = true;
  try {
    await runNoteUndo(note);
  } catch (err) {
    console.error(`${MODULE_ID} | mastery undo failed`, err);
    ui.notifications.error(game.i18n.format(`${I18N}.RollMods.Error`, { name: game.i18n.localize(`${I18N}.Masteries.GM.Undo`) }));
    button.disabled = false;
  }
}

/**
 * Graze and Cleave run in the player's browser, so the GM's browser checks
 * them when their chat cards appear: a Graze damage card on an attack that
 * hit, or a Cleave attack after a first attack that missed.
 */
async function checkPlayerMastery(message) {
  if (!game.users.activeGM?.isSelf) return;
  const flags = message.flags?.[MODULE_ID];
  if (flags?.mastery === "graze" && flags.attack) {
    const attack = game.messages.get(flags.attack);
    const result = attack ? attackResult(getRolls(attack).find(isD20)) : "unknown";
    if (result === "hit") await noteForGM(attack, "graze", { kind: "graze", message: message.id });
  } else if (flags?.cleaveFrom && isAttackMessage(message)) {
    const attack = game.messages.get(flags.cleaveFrom);
    const result = attack ? attackResult(getRolls(attack).find(isD20)) : "unknown";
    const actor = attack ? ChatMessage.getSpeakerActor(attack.speaker) : null;
    if (result === "miss") await noteForGM(attack, "cleave", { kind: "cleave", attack: attack.id, actor: actor?.uuid });
  }
}

/** Start the GM-side checks and the Undo button. Called from main.js during "init". */
export function initMasteryNotes() {
  Hooks.on("createChatMessage", message => {
    checkPlayerMastery(message).catch(err => console.error(`${MODULE_ID} | mastery check failed`, err));
  });
  // One capture listener on the page, like the engine's buttons, so it still
  // works if dnd5e copies the card's HTML.
  window.addEventListener("click", event => {
    const button = event.target instanceof Element && event.target.closest(`.${UNDO}`);
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    onUndoClick(button);
  }, true);
}

/**
 * Effect timing for "until the start (or end) of your next turn". Foundry
 * v14 ends an effect on the turn of the combatant stored in start.combatant,
 * once its duration has passed. A duration of one turn with the attacker as
 * that combatant ends it on the attacker's next turn, whoever's turn it is now.
 * Outside combat it lasts one turn of world time.
 *
 * "turnEnd" (Vex) uses two turns. Foundry counts every combatant's turn,
 * and when the attacker is last in the order, the new round can count one
 * turn as passed before the attacker's current turn has ended. With one
 * turn the effect could then end at the end of this turn instead of the
 * next. Two turns are always used up by the attacker's next turn whenever
 * the combat has two or more combatants.
 */
export function untilYourNextTurn(actor, expiry) {
  const combat = game.combats?.find(c => c.started && c.getCombatantsByActor?.(actor)?.length);
  const combatant = combat?.getCombatantsByActor(actor)[0];
  return {
    start: combat ? {
      combat: combat.id,
      combatant: combatant.id,
      initiative: combat.combatant?.initiative ?? null,
      round: combat.round,
      turn: combat.turn,
      time: game.time.worldTime
    } : { time: game.time.worldTime },
    duration: { value: expiry === "turnEnd" ? 2 : 1, units: "turns", expiry }
  };
}
