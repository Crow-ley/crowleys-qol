import { MODULE_ID, I18N } from "../../constants.js";
import { setting, ticked, escape, guard, onPageClick, pickOption } from "../../util.js";
import { getRolls, isD20, isAttackMessage, rollTarget, rulesVersion, resultKnown, addUsedEntry, getUsedEntries, updateUsedEntry, updateRollMessage } from "../rolls.js";
import { rollFromCard, useQuietly, freeUse, quickRolled } from "../card-rolls.js";
import { usedThisTurn, markUsedThisTurn, weaponOf, damageTypeLabel, sizeAbove } from "../damage-bonus.js";
import { gapBetween, speakerToken, tokenDocument, tokenCenter, userTargets, describeTargets } from "../distance.js";
import { askGM, registerSocketHandler, ownSpeaker, requestedToken } from "../../socket.js";

// Weapon masteries (2024). GM-side handlers read the attack themselves and trust no sent numbers.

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

const UNDO = "crowleys-qol-undo";

/* -------------------------------------------- */
/*  Shared helpers                              */
/* -------------------------------------------- */

function masteryOn(key) {
  return ticked("masteries", key);
}

/** "Graze", localized, from dnd5e's own list of masteries. */
function masteryName(key) {
  return game.i18n.localize(CONFIG.DND5E.weaponMasteries?.[key]?.label ?? key);
}

/** The mastery this attack used. An NPC's weapon mastery counts with npcMasteries. */
function masteryOf(actor, message) {
  if (!isAttackMessage(message)) return null;
  const roll = getRolls(message).find(isD20);
  const key = message.system?.mastery ?? roll?.options?.mastery ?? message.flags?.dnd5e?.roll?.mastery;
  if (key) return key;
  if (actor?.type === "npc" && setting("npcMasteries")) {
    const weapon = message.getAssociatedItem?.();
    return weapon?.type === "weapon" ? weapon.system.mastery || null : null;
  }
  return null;
}

/** "hit", "miss", or "unknown" when nothing with an AC was targeted. */
function attackResult(roll) {
  if (roll?.isCritical === true) return "hit";
  if (roll?.isFumble === true) return "miss";
  const ac = rollTarget(roll);
  if (ac === null) return "unknown";
  return roll.total >= ac ? "hit" : "miss";
}

/** A player who can't see the result gets every button, so they give nothing away. */
export function showFor(roll, needs) {
  const result = attackResult(roll);
  return result === "unknown" || result === needs || !resultKnown();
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

/** The tokens this attack was aimed at: the targets saved on the attack, else this user's targets. */
export function attackTargets(message) {
  const saved = (message.system?.targets ?? []).map(target => tokenDocument(target.token)).filter(Boolean);
  return saved.length ? saved : userTargets();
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

/** Has this modifier been used on the message and not undone? Unlike oncePerRoll, the button comes back after an Undo. */
export function activeUse(message, id) {
  return getUsedEntries(message).some(entry => entry.id === id && !entry.refunded);
}

/** The player's undo for an effect mastery or Push. */
function askUndo(key) {
  return async ({ message }) => {
    const done = await askGM("masteryUndo", { messageId: message.id, key });
    if (!done) ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.UndoRefused`, { name: masteryName(key) }));
    return done;
  };
}

function refused(key) {
  ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.Refused`, { name: masteryName(key) }));
}

function undoTooltip(key) {
  return entry => game.i18n.format(`${I18N}.Masteries.UndoRequest`, { name: masteryName(key), target: escape(entry.target ?? "") });
}

function needTarget(key) {
  ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.NeedTarget`, { name: masteryName(key) }));
}

export function feet(distance) {
  return game.i18n.format(`${I18N}.Masteries.Push.Feet`, { distance });
}

/** Ask how far to push in feet, as the rule is written whatever units the scene uses. Null if closed. */
export async function pickPushDistance(title, icon, target, distances = [5, 10], texts = "Masteries.Push") {
  return pickOption({
    title,
    icon: icon.replace(/^fa-solid\s+/, ""),
    intro: escape(game.i18n.format(`${I18N}.${texts}.Pick`, { target })),
    options: distances.map(distance => ({ value: distance, label: feet(distance) })),
    initial: distances.at(-1),
    confirm: game.i18n.localize(`${I18N}.${texts}.Confirm`)
  });
}

/* -------------------------------------------- */
/*  Graze                                       */
/* -------------------------------------------- */

export const graze = {
  id: "masteryGraze",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => masteryOn("graze"),

  /** On a miss. With a modifier of +0 or less Graze deals nothing, so a faded reminder says why. */
  findSource(actor, { message, roll }) {
    if (masteryOf(actor, message) !== "graze") return null;
    if (!showFor(roll, "miss")) return null;
    const weapon = weaponOf(message);
    if (!weapon) return null;
    const { key, mod } = attackAbility(actor, message);
    // Hover text says "the attack missed" only when this user can see that it did
    const ifMissed = resultKnown() && attackResult(roll) === "miss" ? "" : "If";
    if (mod < 1) {
      const ability = CONFIG.DND5E.abilities?.[key]?.label;
      return sourceFor("graze", weapon, game.i18n.format(`${I18N}.Masteries.Graze.NoDamage${ifMissed}`, {
        name: masteryName("graze"),
        ability: ability ? game.i18n.localize(ability) : key ?? "",
        mod: mod >= 0 ? `+${mod}` : String(mod)
      }), { passive: true });
    }
    const type = damageTypeOf(message, weapon);
    return sourceFor("graze", weapon, game.i18n.format(`${I18N}.Masteries.Graze.Use${ifMissed}`, {
      name: masteryName("graze"), damage: mod, type: damageTypeLabel(type)
    }), { uses: mod });
  },

  /** Post a damage card for the modifier, linked to the weapon's card. */
  async use({ message, actor, source: weapon }) {
    const { mod } = attackAbility(actor, message);
    if (mod < 1) return;
    const type = damageTypeOf(message, weapon);

    // Remembered first, so a second click can't deal it twice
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
      // Same activity, item, card and targets as the attack, so the GM can apply it like any damage
      system: {
        activity: source.system?.activity,
        item: source.system?.item,
        origin: source.system?.origin,
        targets: source.system?.targets
      },
      // attack: which attack it grazed, so the GM's browser can check it missed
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
  enabled: () => masteryOn("topple"),

  findSource(actor, { message, roll }) {
    if (masteryOf(actor, message) !== "topple") return null;
    if (!showFor(roll, "hit")) return null;
    const weapon = weaponOf(message);
    if (!weapon) return null;
    return sourceFor("topple", weapon, game.i18n.format(`${I18N}.Masteries.Topple.Use`, {
      name: masteryName("topple"), dc: toppleDC(actor, message)
    }));
  },

  /** The GM's browser rolls the save, or a chat line asks for it. */
  async use({ message, actor }) {
    const target = attackTargets(message)[0];
    if (!target) return needTarget("topple");
    const dc = toppleDC(actor, message);
    await addUsedEntry(message, entryFor(this, "topple", `DC ${dc}`, { dc, target: target.name }));

    if (setting("masteryAutoSaves")) {
      const sent = await askGM("masteryTopple", { messageId: message.id, target: target.uuid });
      if (sent) return;
    }
    const text = game.i18n.format(`${I18N}.Masteries.Topple.Request`, { name: masteryName("topple"), target: target.name, dc });
    await ChatMessage.implementation.create({
      speaker: message.speaker,
      content: `<p>${escape(text)}</p><p>[[/save ability=con dc=${dc}]]</p>`
    });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Masteries.Topple.Used`, { name: escape(entry.name), dc: entry.dc, target: escape(entry.target ?? "") });
  }
};

/* -------------------------------------------- */
/*  Cleave                                      */
/* -------------------------------------------- */

export const cleave = {
  id: "masteryCleave",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => masteryOn("cleave"),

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
    const second = userTargets().find(token => token !== first);
    if (!second) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.Cleave.NeedTarget`, { name }));
      return;
    }

    // Within 5 feet of the first creature and within reach. Shift-click skips the check.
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

    // The ability modifier is left off unless it is negative. dnd5e's "none" ability makes @mod zero.
    const ability = attackAbility(actor, message);
    // Only the second creature, even with the first still targeted. dnd5e reads the AC from the user's targets.
    const targets = describeTargets([second]);
    await rollFromCard(usage, {
      event,
      targets,
      attackConfig: Number.isFinite(targets[0]?.ac) ? { target: targets[0].ac } : {},
      damage: { ability: ability.mod < 0 ? ability.key : "none" },
      // cleaveFrom: the first attack, so the GM's browser can check it hit
      flags: { [MODULE_ID]: { cleave: true, cleaveFrom: message.id } }
    });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Masteries.Cleave.Used`, { name: escape(entry.name), target: escape(entry.target ?? "") });
  }
};

/** Not thrown or ranged, with a melee weapon. */
function isMeleeAttack(message, weapon) {
  const mode = message.system?.mode ?? "";
  if (mode === "ranged" || mode.startsWith("thrown")) return false;
  return (weapon.system.type?.value ?? "").endsWith("M");
}

/* -------------------------------------------- */
/*  Slow, Sap and Vex                           */
/* -------------------------------------------- */

/** Slow, Sap and Vex: the GM places an effect and the player's marker undoes it. */
function effectMastery(key, marker) {
  const Key = key.capitalize();
  return {
    id: `mastery${Key}`,
    rules: ["modern"],
    enabled: () => masteryOn(key),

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
      if (sent) await addUsedEntry(message, entryFor(this, key, marker, { target: target.name, refundable: true }));
      else refused(key);
    },

    usedTooltip(entry) {
      return game.i18n.format(`${I18N}.Masteries.${Key}.Used`, { name: escape(entry.name), target: escape(entry.target ?? "") });
    },

    refund: askUndo(key),
    refundTooltip: undoTooltip(key)
  };
}

export const slow = effectMastery("slow", "-10");
export const sap = effectMastery("sap", "");
export const vex = effectMastery("vex", "");

/* -------------------------------------------- */
/*  Push                                        */
/* -------------------------------------------- */

export const push = {
  id: "masteryPush",
  rules: ["modern"],
  enabled: () => masteryOn("push"),

  findSource(actor, { message, roll }) {
    if (masteryOf(actor, message) !== "push") return null;
    if (!showFor(roll, "hit")) return null;
    if (activeUse(message, this.id)) return null;
    const weapon = weaponOf(message);
    if (!weapon) return null;
    return sourceFor("push", weapon, game.i18n.format(`${I18N}.Masteries.Push.Use`, { name: masteryName("push") }));
  },

  /** Ask how far, then the GM's browser moves the token. */
  async use({ message }) {
    const name = masteryName("push");
    const target = attackTargets(message)[0];
    if (!target) return needTarget("push");
    if (sizeAbove(target.actor, "lg")) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.Push.TooBig`, { name, target: target.name }));
      return;
    }
    const distance = await pickPushDistance(name, "fa-solid fa-hand", target.name);
    if (!distance) return;

    const sent = await askGM("masteryPush", { messageId: message.id, target: target.uuid, distance });
    if (sent) await addUsedEntry(message, entryFor(this, "push", feet(distance), { target: target.name, distance, refundable: true }));
    else refused("push");
  },

  usedTooltip(entry) {
    // units is only on entries saved before Push switched to feet
    return game.i18n.format(`${I18N}.Masteries.Push.Used`, {
      name: escape(entry.name), target: escape(entry.target ?? ""),
      distance: entry.units ? `${entry.distance} ${entry.units}` : feet(entry.distance ?? "")
    });
  },

  refund: askUndo("push"),
  refundTooltip: undoTooltip("push")
};

/* -------------------------------------------- */
/*  Nick                                        */
/* -------------------------------------------- */

/** Other equipped Light weapons with an off-hand attack, for the Light property's extra attack. */
function nickWeapons(actor, weapon) {
  return actor.items.filter(item => item.type === "weapon" && item.id !== weapon.id && item.system.equipped
    && item.system.properties?.has("lgt")
    && item.system.attackModes?.some(mode => mode.value === "offhand")
    && item.system.activities?.some(activity => activity.type === "attack"));
}

export const nick = {
  id: "masteryNick",
  rules: ["modern"],
  enabled: () => masteryOn("nick"),
  oncePerRoll: true,

  /** A button while the extra attack is free, else the old reminder icon. */
  findSource(actor, { message }) {
    if (masteryOf(actor, message) !== "nick") return null;
    const weapon = weaponOf(message);
    if (!weapon) return null;
    const name = masteryName("nick");
    // Not under an attack already made off-hand, which is the extra attack itself
    const free = weapon.system.properties?.has("lgt") && !message.getFlag(MODULE_ID, "nick")
      && !String(message.system?.mode ?? "").includes("offhand") && !usedThisTurn(actor, "nickTurn") && nickWeapons(actor, weapon).length;
    if (!free) {
      return sourceFor("nick", weapon, game.i18n.format(`${I18N}.Masteries.Nick.Info`, { name }), { passive: true });
    }
    return sourceFor("nick", weapon, game.i18n.format(`${I18N}.Masteries.Nick.Use`, { name }));
  },

  /** Attack the creature targeted now with another Light weapon, off-hand, as part of the Attack action. */
  async use({ message, actor, source: weapon, event }) {
    const name = masteryName("nick");
    if (usedThisTurn(actor, "nickTurn")) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.Nick.AlreadyUsed`, { name }));
      return;
    }
    const targets = userTargets();
    if (targets.length !== 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.Nick.NeedTarget`, { name }));
      return;
    }

    const weapons = nickWeapons(actor, weapon);
    if (!weapons.length) return;
    let chosen = weapons[0];
    if (weapons.length > 1) {
      const id = await pickOption({
        title: name,
        icon: "fa-hand",
        intro: escape(game.i18n.format(`${I18N}.Masteries.Nick.Pick`, { target: targets[0].name })),
        options: weapons.map(item => ({ value: item.id, label: item.name })),
        confirm: game.i18n.localize(`${I18N}.Masteries.Nick.Confirm`)
      });
      chosen = weapons.find(item => item.id === id);
      if (!chosen) return;
    }

    // Posts the weapon's card with nothing spent and no quick roll: RSR's would use the weapon's own mode and add the modifier
    const activity = chosen.system.activities.find(each => each.type === "attack");
    const posted = await useQuietly(activity, freeUse(), {}, { noRolls: true });
    const card = posted?.message;
    if (!card) return;

    await addUsedEntry(message, entryFor(this, "nick", chosen.name, { target: targets[0].name }));
    await markUsedThisTurn(actor, "nickTurn");
    if (quickRolled(card) || card.getAssociatedRolls?.("attack")?.length) return;
    // dnd5e remembers the last attack mode per weapon, so the off-hand mode is put back afterwards
    const remembered = `last.${activity.id}.attackMode`;
    const before = chosen.getFlag("dnd5e", remembered);
    try {
      // Off-hand mode leaves the ability modifier off the damage unless it is negative (dnd5e)
      await rollFromCard(card, {
        event,
        attackConfig: { attackMode: "offhand" },
        damage: { attackMode: "offhand" },
        flags: { [MODULE_ID]: { nick: true } }
      });
    } finally {
      await restoreAttackMode(chosen, remembered, before);
    }
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Masteries.Nick.Used`, { name: masteryName("nick"), weapon: escape(entry.text ?? ""), target: escape(entry.target ?? "") });
  }
};

/** Put back the attack mode dnd5e remembered before Nick's roll. */
async function restoreAttackMode(weapon, key, before) {
  if (!weapon.isOwner) return;
  const now = weapon.getFlag("dnd5e", key);
  if (now === before) return;
  if (before === undefined) await weapon.unsetFlag("dnd5e", key);
  else await weapon.setFlag("dnd5e", key, before);
}

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

/** Shared checks for a mastery request: the attack's own mastery, not done yet, aimed at a saved target. */
async function checkRequest(key, { messageId, target }, user) {
  if (!masteryOn(key) || rulesVersion() !== "modern") return null;
  const found = ownSpeaker(messageId, user);
  if (!found || masteryOf(found.actor, found.message) !== key) return null;
  const { message, actor } = found;
  if (message.getFlag(MODULE_ID, `${key}Done`)) return null;
  const token = await requestedToken(message, target);
  if (!token) return null;
  // A miss still applies, and `missed` sends the GM an Undo
  const missed = attackResult(getRolls(message).find(isD20)) === "miss";
  return { message, actor, weapon: weaponOf(message), target: token, missed };
}

/** Requests being carried out, so a double click can't apply a mastery twice before ${key}Done is saved. */
const busy = new Set();

/** A mastery handler: `apply` returns false when nothing was applied, and only then is the mastery left free. */
function masteryHandler(key, apply) {
  registerSocketHandler(`mastery${key.capitalize()}`, async (data, user) => {
    const lock = `${data?.messageId}.${key}`;
    if (busy.has(lock)) return false;
    busy.add(lock);
    try {
      const request = await checkRequest(key, data, user);
      if (!request || await apply(request, data) === false) return false;
      await updateRollMessage(request.message, { [`flags.${MODULE_ID}.${key}Done`]: true });
    } finally {
      busy.delete(lock);
    }
  });
}

masteryHandler("topple", async ({ message, actor, target, missed }) => {
  if (!setting("masteryAutoSaves")) return false;
  const dc = toppleDC(actor, message);
  const rolls = await target.actor.rollSavingThrow({ ability: "con", target: dc }, { configure: false }, {});
  const roll = rolls?.[0];
  if (!roll) return false;
  const prone = roll.total < dc && !target.actor.statuses?.has("prone");
  if (prone) {
    const effect = await target.actor.toggleStatusEffect("prone", { active: true });
    // Flagged, so the undo takes off only this Prone
    await effect?.update?.({ [`flags.${MODULE_ID}.toppleFrom`]: message.id });
  }
  // Nothing to undo when the save succeeded or it was already Prone
  if (missed) await noteForGM(message, "topple", prone ? { kind: "topple", token: target.uuid } : null);
});

for (const key of ["slow", "sap", "vex"]) {
  const Key = key.capitalize();
  masteryHandler(key, async ({ message, actor, weapon, target, missed }) => {
    // Vex goes on the attacker and remembers who was hit, one per target. The others go on the target.
    const vexed = key === "vex";
    const effectData = {
      name: game.i18n.localize(`${I18N}.Masteries.${Key}.Effect`),
      img: ICONS[key],
      description: game.i18n.format(`${I18N}.Masteries.${Key}.Description`, { actor: escape(actor.name), target: escape(target.name) }),
      origin: weapon?.uuid ?? actor.uuid,
      transfer: false,
      disabled: false,
      ...untilYourNextTurn(actor, vexed ? "turnEnd" : "turnStart"),
      flags: { [MODULE_ID]: { mastery: key, source: actor.uuid, ...(vexed ? { target: target.uuid, targetActor: target.actor.uuid } : {}) } }
    };
    if (key === "slow") {
      // -10 feet, or -3 meters on a metric sheet
      const amount = target.actor.system.attributes?.movement?.units === "m" ? -3 : -10;
      effectData.system = { changes: [{ key: "system.attributes.movement.bonus", type: "add", value: String(amount) }] };
    }

    // None of them stacks: a second hit starts the same effect over
    const { effect, previous } = await placeEffect(vexed ? actor : target.actor, effectData, each =>
      each.getFlag(MODULE_ID, "mastery") === key && (!vexed || each.getFlag(MODULE_ID, "target") === target.uuid));
    if (!effect) return false;
    // The GM gets an Undo for every use, hit or miss (the owner's choice)
    const undo = { kind: "effect", holder: vexed ? actor.uuid : target.uuid, effect: effect.id, previous, source: actor.uuid };
    await noteForGM(message, key, undo, { applied: !missed, target: target.name });
  });
}

/** Place the effect or restart the matching one. `previous` is what Undo puts back. */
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

masteryHandler("push", async ({ message, target, missed }, data) => {
  if (sizeAbove(target.actor, "lg")) return false;
  const attacker = speakerToken(message);
  if (!attacker || attacker.parent !== target.parent) return false;

  // The request is in feet (5 or 10). One grid space counts as 5 feet.
  const wanted = Math.min(2, Math.max(1, Math.round((Number(data.distance) || 0) / 5)));
  const pushed = await pushToken(attacker, target, wanted);
  if (!pushed) return false;
  if (!pushed.spaces) {
    // Nothing moved, so the player keeps the button and no undo
    await announce(message, game.i18n.format(`${I18N}.Masteries.Push.Blocked`, { name: masteryName("push"), target: target.name }));
    return false;
  }
  await announce(message, game.i18n.format(`${I18N}.Masteries.Push.Applied`, {
    name: masteryName("push"), actor: attacker.name, target: target.name, distance: feet(pushed.spaces * 5)
  }));
  // An Undo for every Push, hit or miss, in case the player changes their mind
  await noteForGM(message, "push", { kind: "push", token: target.uuid, from: pushed.from }, { applied: !missed, target: target.name });
});

/** Compass steps for a move in a direction of the user's choice, north up the screen. */
export const COMPASS = {
  n: { x: 0, y: -1 }, ne: { x: 1, y: -1 }, e: { x: 1, y: 0 }, se: { x: 1, y: 1 },
  s: { x: 0, y: 1 }, sw: { x: -1, y: 1 }, w: { x: -1, y: 0 }, nw: { x: -1, y: -1 }
};

/** GM side: push up to `wanted` spaces away, fewer at a wall. Saves both spots for pushBack(). */
export async function pushToken(attacker, target, wanted) {
  const from = tokenCenter(attacker);
  const start = tokenCenter(target);
  return moveToken(target, { x: start.x - from.x, y: start.y - from.y }, wanted);
}

/** GM side: pull up to `wanted` spaces toward `puller`, stopping beside it. */
export async function pullToken(puller, target, wanted) {
  const to = tokenCenter(puller);
  const start = tokenCenter(target);
  return moveToken(target, { x: to.x - start.x, y: to.y - start.y }, wanted, { short: to });
}

/** Move up to `wanted` spaces along `way`. With `short`, never past that point. Null when it can't be tried. */
export async function moveToken(target, way, wanted, { short = null } = {}) {
  const scene = target.parent;
  // Walls are checked on the canvas, so the GM has to be looking at that scene
  if (canvas.scene !== scene) {
    ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.Push.ViewScene`, { scene: scene.name, target: target.name }));
    return null;
  }

  const start = tokenCenter(target);
  const length = Math.hypot(way.x, way.y);
  if (!length) return null;
  const direction = { x: way.x / length, y: way.y / length };

  const grid = scene.grid;
  // On a square grid a diagonal square counts as one space, so step by the longer axis
  if (grid.isSquare ?? (grid.type === CONST.GRID_TYPES?.SQUARE)) {
    const longer = Math.max(Math.abs(direction.x), Math.abs(direction.y));
    direction.x /= longer;
    direction.y /= longer;
  }
  // The saved position, since target.x and y are animated mid-slide
  const saved = target._source ?? target;
  const from0 = { x: saved.x, y: saved.y };
  for (let spaces = wanted; spaces >= 1; spaces--) {
    const pixels = spaces * grid.size;
    const end = { x: start.x + direction.x * pixels, y: start.y + direction.y * pixels };
    // A pull that would carry it through the puller stops short
    if (short && (end.x - short.x) * (start.x - short.x) + (end.y - short.y) * (start.y - short.y) <= 0) continue;
    const blocked = CONFIG.Canvas.polygonBackends.move.testCollision(start, end, { type: "move", mode: "any" });
    if (blocked) continue;

    let position = { x: end.x - (target.width * grid.size) / 2, y: end.y - (target.height * grid.size) / 2 };
    if (!grid.isGridless) position = target.getSnappedPosition?.(position) ?? position;
    const to = { x: Math.round(position.x), y: Math.round(position.y) };
    // Never end on top of another creature
    if (occupied(target, to)) continue;
    if (!await displace(target, to, { [`flags.${MODULE_ID}.pushedFrom`]: from0, [`flags.${MODULE_ID}.pushedTo`]: to })) break;
    return { spaces, from: from0 };
  }
  return { spaces: 0, from: from0 };
}

/** Forced movement. v14 takes the action from the waypoint, so a plain update would record a walk. False when refused. */
async function displace(token, to, changes) {
  if (typeof token.move !== "function") return (await token.update({ x: to.x, y: to.y, ...changes })) !== false;
  const before = Object.fromEntries(Object.keys(changes).map(key => [key, foundry.utils.getProperty(token._source, key) ?? null]));
  // "displace" is a teleport and never slides; "fall" slides and costs no movement
  const moved = (await token.move({ x: to.x, y: to.y, action: "fall", ...changes }, { animation: { speedMultiplier: 1 } })) !== false;
  // A move core stops before it starts still saves the other fields (test pass 1.4.0, N3)
  if (!moved && Object.keys(before).length) await token.update(before);
  return moved;
}

/** Does another token (not a dead one) stand where `target` would land at `to`? */
function occupied(target, to) {
  const size = target.parent.grid.size;
  const mine = { w: target.width * size, h: target.height * size };
  return target.parent.tokens.some(other => {
    if (other === target || other.actor?.statuses?.has("dead")) return false;
    const at = other._source ?? other;
    const w = other.width * size;
    const h = other.height * size;
    // Overlap by more than a pixel on both axes
    return to.x < at.x + w - 1 && to.x + mine.w > at.x + 1 && to.y < at.y + h - 1 && to.y + mine.h > at.y + 1;
  });
}

/** `from` must match the spot pushToken() saved, since a used entry is player-editable. */
export async function pushBack(uuid, from, { trusted = false } = {}) {
  const token = typeof uuid === "string" ? await fromUuid(uuid) : null;
  if (token?.documentName !== "Token" || !from) return false;
  if (!trusted) {
    const saved = token.getFlag(MODULE_ID, "pushedFrom");
    if (saved?.x !== from.x || saved?.y !== from.y) return false;
    // Only while it still stands where it was pushed to. Older flags have no pushedTo.
    const to = token.getFlag(MODULE_ID, "pushedTo");
    const at = token._source ?? token;
    if (to && (Math.abs(at.x - to.x) > 1 || Math.abs(at.y - to.y) > 1)) return false;
  }
  return displace(token, from, { [`flags.${MODULE_ID}.pushedFrom`]: null, [`flags.${MODULE_ID}.pushedTo`]: null });
}

/** A chat line from the GM's browser saying what a mastery did. It copies the attack's whisper and blind. */
async function announce(message, text) {
  const source = message.toObject();
  await ChatMessage.implementation.create({
    speaker: source.speaker,
    whisper: source.whisper,
    blind: source.blind,
    content: `<p>${escape(text)}</p>`,
    flags: { [MODULE_ID]: { masteryNote: true } }
  });
}

/* -------------------------------------------- */
/*  GM notes and Undo                           */
/* -------------------------------------------- */

/** Whisper the GMs a mastery note with an Undo, for a wrong result or with `applied`. */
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
  // Which attack and mastery the undo belongs to, so undoing also frees the mastery on that attack
  if (undo) Object.assign(undo, { attack: attack.id, key });
  const note = await ChatMessage.implementation.create({
    speaker: attack.speaker,
    whisper: game.users.filter(user => user.isGM).map(user => user.id),
    content: `<p>${escape(text)}</p>${button}`,
    flags: { [MODULE_ID]: { masteryNote: true, text, undo } }
  });
  // The player's undo marker finds this note through the attack
  if (undo && note) await updateRollMessage(attack, { [`flags.${MODULE_ID}.undoNote.${key}`]: note.id });
}

/** Undo from a note. Only one a GM wrote counts. False when there was nothing to undo or it was refused. */
async function runNoteUndo(note, { trusted = false } = {}) {
  const flags = note?.flags?.[MODULE_ID];
  if (!flags?.undo || flags.undone || !note.author?.isGM) return false;
  if (await undoMastery(flags.undo, { trusted }) === false) return false;
  await note.update({
    content: `<p>${escape(flags.text)}</p><p><em>${game.i18n.localize(`${I18N}.Masteries.GM.Undone`)}</em></p>`,
    [`flags.${MODULE_ID}.undone`]: true
  });

  // Free the mastery on that attack and show the player's marker as undone
  const { attack: attackId, key } = flags.undo;
  const attack = game.messages.get(attackId);
  if (!attack || !key) return true;
  await updateRollMessage(attack, { [`flags.${MODULE_ID}.${key}Done`]: false });
  const id = `mastery${key.capitalize()}`;
  const index = getUsedEntries(attack).findLastIndex(entry => entry.id === id && !entry.refunded);
  if (index !== -1) await updateUsedEntry(attack, index, { refunded: true });
  return true;
}

/** The player clicked their undo marker. The note must name this attack and mastery, since undoNote is player-editable. */
registerSocketHandler("masteryUndo", async ({ messageId, key }, user) => {
  if (!["push", "slow", "sap", "vex"].includes(key)) return false;
  const found = ownSpeaker(messageId, user);
  if (!found) return false;
  const note = game.messages.get(found.message.getFlag(MODULE_ID, `undoNote.${key}`));
  const undo = note?.flags?.[MODULE_ID]?.undo;
  if (undo?.attack !== found.message.id || undo.key !== key) return false;
  return runNoteUndo(note);
});

/** Take back what a mastery did, as described by a note's undo data. False when a push back was refused. */
async function undoMastery(undo, { trusted = false } = {}) {
  switch (undo.kind) {
    case "push":
      // Only the GM's own button may move a token that walked off or was pushed again
      return pushBack(undo.token, undo.from, { trusted });
    // "slow" is how 0.5.0 notes stored a Slow, with `token` for the holder
    case "slow":
    case "effect": {
      const doc = await fromUuid(undo.holder ?? undo.token);
      const actor = doc?.documentName === "Actor" ? doc : doc?.actor;
      const effect = actor?.effects.get(undo.effect);
      if (!effect) break;
      // Another attacker's hit restarted this effect since, so it is theirs now
      if (undo.source && effect.getFlag?.(MODULE_ID, "source") !== undo.source) break;
      if (undo.previous) await effect.update(undo.previous);
      else await effect.delete();
      break;
    }
    case "topple": {
      const token = await fromUuid(undo.token);
      const ids = (token?.actor?.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, "toppleFrom") === undo.attack).map(effect => effect.id);
      if (ids.length) await token.actor.deleteEmbeddedDocuments("ActiveEffect", ids);
      break;
    }
    case "graze":
      await game.messages.get(undo.message)?.delete();
      break;
    case "cleave": {
      // The Cleave attack and its damage both carry cleaveFrom
      const made = game.messages.filter(m => m.getFlag(MODULE_ID, "cleaveFrom") === undo.attack);
      for (const message of made) await message.delete();
      // Cleave is free again this turn
      const actor = await fromUuid(undo.actor);
      await actor?.unsetFlag?.(MODULE_ID, "cleaveTurn");
      break;
    }
  }
}

async function onUndoClick(button) {
  if (!game.user.isGM) return;
  const note = game.messages.get(button.closest("[data-message-id]")?.dataset.messageId);
  if (!note) return;
  button.disabled = true;
  try {
    if (!(await runNoteUndo(note, { trusted: true }))) {
      const key = note.flags?.[MODULE_ID]?.undo?.key;
      ui.notifications.warn(game.i18n.format(`${I18N}.Masteries.UndoRefused`, { name: key ? masteryName(key) : "" }));
      button.disabled = false;
    }
  } catch (err) {
    console.error(`${MODULE_ID} | mastery undo failed`, err);
    ui.notifications.error(game.i18n.format(`${I18N}.RollMods.Error`, { name: game.i18n.localize(`${I18N}.Masteries.GM.Undo`) }));
    button.disabled = false;
  }
}

/** Graze and Cleave run on the player's browser, so the GM checks their results here. */
async function checkPlayerMastery(message) {
  if (!game.users.activeGM?.isSelf) return;
  const flags = message.flags?.[MODULE_ID];
  const attack = game.messages.get(flags?.mastery === "graze" ? flags.attack : flags?.cleaveFrom);
  if (!attack) return;
  const result = attackResult(getRolls(attack).find(isD20));
  if (flags.mastery === "graze") {
    if (result === "hit") await noteForGM(attack, "graze", { kind: "graze", message: message.id });
  } else if (isAttackMessage(message) && result === "miss") {
    const actor = ChatMessage.getSpeakerActor(attack.speaker);
    await noteForGM(attack, "cleave", { kind: "cleave", attack: attack.id, actor: actor?.uuid });
  }
}

/** Start the GM-side checks and the Undo button. Called from main.js during "init". */
export function initMasteryNotes() {
  Hooks.on("createChatMessage", guard("mastery check", checkPlayerMastery));
  onPageClick(`.${UNDO}`, onUndoClick);
}

/** Ends at the actor's next turnStart or turnEnd. turnEnd needs 2 turns: a new round can count one early. */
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
    // Turns mean nothing outside combat (core's turnTime is 0), so one round of world time instead
    duration: combat ? { value: expiry === "turnEnd" ? 2 : 1, units: "turns", expiry } : { value: 1, units: "rounds", expiry }
  };
}
