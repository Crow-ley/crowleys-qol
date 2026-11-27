import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard } from "../../util.js";
import { getRolls, getUsedEntries, addUsedEntry, isAttackMessage, isD20, resultKnown, misses, rollsChanged, withRollLock, sourceOf } from "../rolls.js";
import { reactorsAmongTargets, targetIndexesOf, targetActor, nearestToken, inReach, rollerOf } from "../reactions.js";
import { describeTargets } from "../distance.js";
import { sourceItem } from "../marks.js";
import { currentTurnKey } from "../damage-bonus.js";
import { isMelee } from "./parry.js";

// Spells that hurt a creature for hitting their holder with a melee attack (How and Why 7zzt):
// Armor of Agathys, Fire Shield and Death Armor (Heroes of Faerûn). A button under the attack rolls
// the spell's own damage activity at the attacker on the GM's browser, or the GM's browser does it alone.

/**
 * marker: the holder carries our marker, placed on cast (the PHB spell has no effect).
 * feet: the attacker must be this close. oncePerTurn: one retaliation per holder per turn.
 * ward: the damage type comes from the Warm or Chill Shield effect.
 */
export const ROWS = {
  armorOfAgathys: { identifier: "armor-of-agathys", activity: "dnd5eactivity200", lang: "Agathys", setting: "armorOfAgathysEnabled", auto: "armorOfAgathysAutomatic", marker: true },
  fireShield: { identifier: "fire-shield", activity: "ZNDW6cWg63TV9nKO", lang: "FireShield", setting: "fireShieldEnabled", auto: "fireShieldAutomatic", feet: 5, ward: true },
  deathArmor: { identifier: "death-armor", activity: "XLHZl29jf5VvPgsb", lang: "DeathArmor", setting: "deathArmorEnabled", auto: "deathArmorAutomatic", feet: 5, oncePerTurn: true }
};

/** Our marker flag on Armor of Agathys. agathysEnded holds when the temporary hit points ran out. */
const MARKER = "agathys";
const ENDED = "agathysEnded";
const TURN_FLAG = "retaliationTurn";

const text = (key, data = {}) => game.i18n.format(`${I18N}.Retaliation.${key}`, data);

/** Core keeps an effect that ran out in combat, with duration.expired set. */
function live(effect) {
  return !effect.disabled && !effect.duration?.expired;
}

/** The holder's effect that makes this row retaliate against `message`, or null. */
export function wardFor(row, actor, message) {
  for (const effect of actor?.effects ?? []) {
    if (row.marker) {
      if (!effect.getFlag?.(MODULE_ID, MARKER)) continue;
      // The hit that took the last temporary hit points still counts
      const ended = effect.getFlag(MODULE_ID, ENDED);
      if (live(effect) || (Number.isFinite(ended) && ended >= (message?.timestamp ?? Infinity))) return effect;
      continue;
    }
    if (!live(effect) || effect.getFlag?.(MODULE_ID, MARKER)) continue;
    if (sourceItem(effect)?.system?.identifier === row.identifier) return effect;
  }
  return null;
}

/** Warm Shield gives Cold resistance and burns with Fire; Chill Shield the other way round. */
export function wardType(effect) {
  const resists = (effect?.system?.changes ?? effect?.changes ?? []).filter(change => change.key === "system.traits.dr.value").map(change => change.value);
  if (resists.includes("cold")) return "fire";
  if (resists.includes("fire")) return "cold";
  return null;
}

function damageActivity(row, item) {
  const activities = item?.system?.activities;
  return activities?.get?.(row.activity) ?? activities?.find?.(activity => activity.type === "damage") ?? null;
}

function hitIndexes(message, roll, actor) {
  return targetIndexesOf(message, actor).filter(index => {
    const ac = message.system.targets[index]?.ac;
    return Number.isFinite(ac) && !misses(roll, ac);
  });
}

function closeEnough(row, actor, attackerToken) {
  if (!row.feet) return true;
  const near = nearestToken(actor, attackerToken);
  return !!near && inReach(near.feet, row.feet);
}

function usedOn(message, key, actor) {
  return getUsedEntries(message).some(entry => entry.id === key && entry.actorUuid === actor.uuid);
}

function spentThisTurn(row, actor, effect) {
  if (!row.oncePerTurn) return false;
  const turn = currentTurnKey(actor);
  return !!turn && effect.getFlag?.(MODULE_ID, TURN_FLAG) === turn;
}

/** GM side, for a click and for the automatic setting: check the hit, claim it, then roll the damage at the attacker. */
async function retaliate(key, message, actor, effect) {
  const row = ROWS[key];
  if (!setting(row.setting) || !isAttackMessage(message) || !isMelee(message)) return false;
  const roll = getRolls(message).find(isD20);
  const attacker = rollerOf(message);
  if (!roll || !attacker.token || !attacker.actor || attacker.actor === actor) return false;
  if (!hitIndexes(message, roll, actor).length || !closeEnough(row, actor, attacker.token)) return false;
  if (usedOn(message, key, actor) || spentThisTurn(row, actor, effect)) return false;
  const item = sourceItem(effect);
  const activity = damageActivity(row, item);
  if (!activity) return false;

  // Claimed before the roll, so a double click or the automatic setting can't roll it twice
  await addUsedEntry(message, {
    id: key, name: item.name, img: item.img, text: attacker.token.name, rollType: "d20",
    actorUuid: actor.uuid, actorName: actor.name, attacker: attacker.token.name
  });
  const turn = row.oncePerTurn ? currentTurnKey(actor) : null;
  if (turn) await effect.setFlag(MODULE_ID, TURN_FLAG, turn);

  const scaling = Number(effect.getFlag?.("dnd5e", "scaling")) || 0;
  const scaled = scaling > 0 ? activity.item.scaledClone(scaling).system.activities.get(activity.id) : activity;
  const type = row.ward ? wardType(effect) : null;
  await scaled.rollDamage({ ...(type ? { [MODULE_ID]: { damageType: type } } : {}) }, { configure: false }, {
    data: { system: { targets: describeTargets([attacker.token]) } }
  });
  return true;
}

function make(key) {
  const row = ROWS[key];
  return {
    id: key,
    rollTypes: ["d20"],
    rules: ["modern", "legacy"],
    enabled: () => setting(row.setting),

    appliesTo(message) {
      return isAttackMessage(message) && (message.system?.targets?.length ?? 0) > 0 && isMelee(message);
    },

    findSources({ message, roll, user, used }) {
      const attacker = rollerOf(message);
      if (!attacker.token) return [];
      const known = resultKnown(user);
      const sources = [];
      // Not a reaction, so an Incapacitated holder still retaliates
      const found = reactorsAmongTargets(message, user, actor => !!wardFor(row, actor, message), { allForGM: true, anyState: true });
      for (const { actor, indexes } of found) {
        if (actor === attacker.actor || used.some(entry => entry.id === key && entry.actorUuid === actor.uuid)) continue;
        const targets = indexes.map(index => message.system.targets[index]);
        if (known && targets.every(target => !Number.isFinite(target?.ac) || misses(roll, target.ac))) continue;
        const effect = wardFor(row, actor, message);
        if (!closeEnough(row, actor, attacker.token) || spentThisTurn(row, actor, effect)) continue;
        const item = sourceItem(effect);
        if (!item) continue;
        const label = text(`${row.lang}.Use`, { name: escape(item.name), actor: escape(actor.name), attacker: escape(attacker.token.name) });
        sources.push({ actor, source: sourceOf(effect, label, { img: item.img }) });
      }
      return sources;
    },

    async apply({ message, actor, source }) {
      const effect = wardFor(row, actor, message);
      if (!effect || effect !== source) return false;
      return retaliate(key, message, actor, effect);
    },

    usedTooltip(entry) {
      return text(`${row.lang}.Used`, { name: escape(entry.name), actor: escape(entry.actorName ?? ""), attacker: escape(entry.attacker ?? "") });
    },

    refusedText(source) {
      return text("Refused", { name: escape(source.name) });
    }
  };
}

export const armorOfAgathys = make("armorOfAgathys");
export const fireShield = make("fireShield");
export const deathArmor = make("deathArmor");

/* -------------------------------------------- */
/*  Armor of Agathys's marker                   */
/* -------------------------------------------- */

/** dnd5e.postUseActivity on the caster's browser: the cast places the marker the buttons look for. */
async function onCast(activity, usageConfig, results) {
  const item = activity?.item;
  const actor = item?.actor;
  if (item?.system?.identifier !== ROWS.armorOfAgathys.identifier || activity.id === ROWS.armorOfAgathys.activity || activity.type === "damage") return;
  if (!actor?.isOwner || !setting("armorOfAgathysEnabled")) return;
  const card = results?.message ?? null;
  const scaling = Math.max(0, Number(card?.system?.scaling ?? usageConfig?.scaling) || 0);
  // A new cast replaces the old one
  const old = actor.effects.filter(effect => effect.getFlag?.(MODULE_ID, MARKER)).map(effect => effect.id);
  if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
  await ActiveEffect.implementation.create({
    name: item.name,
    img: item.img,
    disabled: false,
    transfer: false,
    description: text("Agathys.Effect", { name: escape(item.name), damage: 5 * (scaling + Math.max(1, item.system.level || 1)) }),
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    start: { time: game.time.worldTime },
    duration: { value: 3600, units: "seconds" },
    system: { origin: { item: item.uuid, activity: activity.uuid ?? null, message: card?.uuid ?? null } },
    flags: { [MODULE_ID]: { [MARKER]: true }, dnd5e: { scaling, spellLevel: (item.system.level || 1) + scaling } }
  }, { parent: actor });
}

/** updateActor on the active GM's browser: temporary hit points that run out end the spell. */
async function onUpdateActor(actor, changes, options) {
  if (!game.users.activeGM?.isSelf) return;
  const temp = foundry.utils.getProperty(changes ?? {}, "system.attributes.hp.temp");
  if (temp === undefined || (Number(temp) || 0) > 0) return;
  // dnd5e saves the hit points from before the update. None before means the cast's heal isn't applied yet.
  const before = options?.dnd5e?.hp?.temp;
  if (before !== undefined && !((Number(before) || 0) > 0)) return;
  const markers = actor.effects.filter(effect => effect.getFlag?.(MODULE_ID, MARKER) && !effect.disabled);
  for (const marker of markers) await marker.update({ disabled: true, [`flags.${MODULE_ID}.${ENDED}`]: Date.now() });
}

/* -------------------------------------------- */
/*  Fire Shield's damage type and automatic use */
/* -------------------------------------------- */

/** dnd5e.preRollDamageV2: Flame Eruption lists Cold and Fire, so the type the shield calls for is set here. */
function forceType(config) {
  const type = config?.[MODULE_ID]?.damageType;
  if (!type) return;
  for (const roll of config.rolls ?? []) {
    const types = roll.options?.types;
    if (Array.isArray(types) && types.length && !types.includes(type)) continue;
    roll.options ??= {};
    roll.options.type = type;
  }
}

/** The active GM's browser rolls the damage without the click (settings ...Automatic). A later Shield or Mirror Image can't take it back. */
async function onAttack(message) {
  if (!game.users.activeGM?.isSelf || !isAttackMessage(message) || !isMelee(message)) return;
  const keys = Object.keys(ROWS).filter(key => setting(ROWS[key].setting) && setting(ROWS[key].auto));
  if (!keys.length) return;
  const holders = new Set((message.system?.targets ?? []).map(targetActor).filter(Boolean));
  for (const key of keys) {
    for (const actor of holders) {
      // The same lock as a click on the button
      await withRollLock(`reaction.${message.id}`, async () => {
        const effect = wardFor(ROWS[key], actor, message);
        if (effect) await retaliate(key, message, actor, effect);
      });
    }
  }
}

/** Called from main.js during "init". */
export function initRetaliation() {
  Hooks.on("dnd5e.postUseActivity", guard("Armor of Agathys: placing its marker", onCast));
  Hooks.on("updateActor", guard("Armor of Agathys: ending its marker", onUpdateActor));
  Hooks.on("dnd5e.preRollDamageV2", guard("Fire Shield: damage type", forceType));
  Hooks.on("createChatMessage", guard("retaliation: automatic", onAttack));
  Hooks.on("updateChatMessage", guard("retaliation: automatic", (message, changes) => {
    if (rollsChanged(changes)) return onAttack(message);
  }));
}
