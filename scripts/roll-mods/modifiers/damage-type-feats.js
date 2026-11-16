import { MODULE_ID, I18N } from "../../constants.js";
import { isDamageMessage, isDamage, getRolls, saveRolls, addRollToMessage, addUsedEntry, getUsedEntries, updateUsedEntry } from "../rolls.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { tokenDocument, speakerToken } from "../distance.js";
import { knownMiss, isAttackDamage, attackFor, usedThisTurn, markUsedThisTurn, currentTurnKey } from "../damage-bonus.js";
import { inheritDice } from "../damage-dice.js";
import { pushToken, untilYourNextTurn } from "./weapon-masteries.js";

// 0.9.16: Piercer, Crusher and Slasher (How and Why 7zb).

/** One row per feat: its damage type, PHB effect and once-per-turn flag. */
const FEATS = {
  piercer: { type: "piercing", setting: "piercerEnabled", turn: "piercerTurn" },
  crusher: { type: "bludgeoning", setting: "crusherEnabled", turn: "crusherTurn", effect: "CTjreObHWTe57h75" },
  slasher: { type: "slashing", setting: "slasherEnabled", turn: "slasherTurn", effect: "JX3Krr0wbWihJ1RP" }
};

function on(feat) {
  return game.settings.get(MODULE_ID, FEATS[feat].setting);
}

/** The actor's item with this identifier, skipping dnd5e's cached copies. */
function featureItem(actor, identifier) {
  const items = actor?.identifiedItems?.get(identifier) ?? actor?.items?.filter(item => item.system?.identifier === identifier) ?? [];
  return [...items].find(item => !item.getFlag?.("dnd5e", "cachedFor")) ?? null;
}

/** Indexes of this message's damage rolls of one type. */
function typedRolls(message, type) {
  return getRolls(message).flatMap((roll, index) => isDamage(roll) && roll.options?.type === type ? [index] : []);
}

/** Was the hit a Critical Hit? The damage roll says so, else its attack. */
function isCritical(message, indexes) {
  const rolls = getRolls(message);
  return indexes.some(index => rolls[index]?.isCritical) || attackFor(message)?.roll.isCritical === true;
}

/** The feat item when this damage is an attack hit of its type, else null. */
function hitWith(actor, message, feat, { critical = false } = {}) {
  if (!on(feat) || !isDamageMessage(message) || knownMiss(message) || !isAttackDamage(message)) return null;
  const indexes = typedRolls(message, FEATS[feat].type);
  if (!indexes.length || (critical && !isCritical(message, indexes))) return null;
  return featureItem(actor, feat);
}

/** The creature hit: the first target saved on the damage roll, else the one targeted now. */
function struckToken(message) {
  const saved = (message.system?.targets ?? []).map(target => tokenDocument(target.token)).find(Boolean);
  if (saved) return saved;
  const current = [...(game.user.targets ?? [])].map(token => token.document).filter(Boolean);
  return current.length === 1 ? current[0] : null;
}

function sizeIndex(actor) {
  return Object.keys(CONFIG.DND5E.actorSizes ?? {}).indexOf(actor?.system?.traits?.size);
}

/** Crusher: no more than one size larger than the attacker. */
function canCrush(attacker, target) {
  const mine = sizeIndex(attacker);
  const theirs = sizeIndex(target);
  return mine === -1 || theirs === -1 || theirs <= mine + 1;
}

function source(item, key, values = {}) {
  return {
    uuid: item.uuid,
    name: item.name,
    img: item.img,
    label: game.i18n.format(`${I18N}.DamageFeats.${key}`, { name: escape(item.name), ...values })
  };
}

function needTarget(item) {
  ui.notifications.warn(game.i18n.format(`${I18N}.DamageFeats.NeedTarget`, { name: item.name }));
}

/** Give back the once-per-turn use, if it was spent this turn. */
async function refundTurn(actor, feat) {
  const flag = FEATS[feat].turn;
  if (actor && actor.getFlag(MODULE_ID, flag) === currentTurnKey(actor)) await actor.unsetFlag(MODULE_ID, flag);
}

/* -------------------------------------------- */
/*  Piercer                                     */
/* -------------------------------------------- */

/** The piercing die that gains most from a reroll: furthest below its average, ties to the bigger die. */
function worstDie(message) {
  const rolls = getRolls(message);
  let best = null;
  for (const rollIndex of typedRolls(message, "piercing")) {
    rolls[rollIndex].terms.forEach((term, termIndex) => {
      if (!(term instanceof foundry.dice.terms.Die)) return;
      term.results.forEach((result, resultIndex) => {
        if (result.active === false) return;
        const gain = (term.faces + 1) / 2 - result.result;
        if (!best || gain > best.gain || (gain === best.gain && term.faces > best.faces)) {
          best = { rollIndex, termIndex, resultIndex, faces: term.faces, value: result.result, gain };
        }
      });
    });
  }
  return best;
}

export const piercer = {
  id: "piercer",
  rollType: "damage",
  rules: ["modern", "legacy"],
  oncePerRoll: true,

  findSource(actor, { message }) {
    const item = hitWith(actor, message, "piercer");
    if (!item || usedThisTurn(actor, FEATS.piercer.turn) || !worstDie(message)) return null;
    return source(item, "Piercer.Use");
  },

  /** Reroll one die and keep the new number, whatever it is. */
  async use({ message, actor, source: item }) {
    if (usedThisTurn(actor, FEATS.piercer.turn)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.DamageFeats.AlreadyUsed`, { name: item.name }));
      return;
    }
    const die = worstDie(message);
    if (!die) return;
    const rolls = getRolls(message);
    // A copy, so a failed save leaves the card's roll alone
    const roll = rolls[die.rollIndex].constructor.fromData(rolls[die.rollIndex].toJSON());
    const term = roll.terms[die.termIndex];
    // Same modifiers, so Great Weapon Fighting's min3 still counts
    const modifiers = (term.modifiers ?? []).filter(m => !/^(k|d)[hl]?\d*$/i.test(m)).join("");
    const fresh = await new Roll(`1d${die.faces}${modifiers}`).evaluate();
    if (game.dice3d) await game.dice3d.showForRoll(fresh, game.user, true);
    const value = fresh.total;

    const old = term.results[die.resultIndex];
    old.active = false;
    old.rerolled = true;
    term.results.splice(die.resultIndex + 1, 0, { result: value, active: true });
    // Foundry internal, as in rerollD20
    roll._total = roll.total - die.value + value;
    roll._evaluated = true;
    rolls[die.rollIndex] = roll;

    await saveRolls(message, rolls, {
      id: this.id,
      name: item.name,
      img: item.img,
      text: `${die.value}→${value}`,
      faces: die.faces,
      from: die.value,
      to: value
    });
    await markUsedThisTurn(actor, FEATS.piercer.turn);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.DamageFeats.Piercer.Used`, { name: escape(entry.name), faces: entry.faces ?? "", from: entry.from ?? "", to: entry.to ?? "" });
  }
};

export const piercerCritical = {
  id: "piercerCritical",
  rollType: "damage",
  rules: ["modern", "legacy"],
  oncePerRoll: true,

  findSource(actor, { message }) {
    const item = hitWith(actor, message, "piercer", { critical: true });
    const faces = item ? weaponDie(message) : null;
    return faces ? source(item, "Piercer.CritUse", { faces }) : null;
  },

  /** One more die of the weapon's size, not doubled again. */
  async use({ message, actor, source: item }) {
    const faces = weaponDie(message);
    if (!faces) return;
    const base = getRolls(message)[typedRolls(message, "piercing")[0]];
    const roll = new CONFIG.Dice.DamageRoll(`1d${faces}`, actor.getRollData(), {
      type: "piercing",
      types: ["piercing"],
      properties: base?.options?.properties
    });
    inheritDice(message, roll);
    await roll.evaluate();
    for (const term of roll.terms) term.options.flavor ??= item.name;
    await addRollToMessage(message, roll, {
      id: this.id,
      name: item.name,
      img: item.img,
      text: `+${roll.total}`,
      formula: roll.formula,
      result: roll.total
    });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.DamageFeats.Piercer.CritUsed`, { name: escape(entry.name), formula: entry.formula ?? "", result: entry.result ?? "" });
  }
};

/** Faces of the first die in the first piercing roll (the weapon's die). */
function weaponDie(message) {
  const roll = getRolls(message)[typedRolls(message, "piercing")[0]];
  return roll?.terms?.find(term => term instanceof foundry.dice.terms.Die)?.faces ?? null;
}

/* -------------------------------------------- */
/*  Crusher and Slasher                         */
/* -------------------------------------------- */

/**
 * The four GM-side kinds. `crit` ones need a Critical Hit, `turn` ones are once per turn.
 * mark: the marks.js row the effect carries.
 */
const KINDS = {
  crusherPush: { feat: "crusher", turn: true },
  crusherCritical: { feat: "crusher", crit: true, mark: "crusher" },
  slasher: { feat: "slasher", turn: true },
  slasherCritical: { feat: "slasher", crit: true, mark: "slasher" }
};

function gmButton(kind) {
  const { feat, turn, crit } = KINDS[kind];
  const Key = kind[0].toUpperCase() + kind.slice(1);
  return {
    id: kind,
    rollType: "damage",
    rules: ["modern", "legacy"],
    oncePerRoll: true,

    findSource(actor, { message }) {
      const item = hitWith(actor, message, feat, { critical: crit });
      if (!item || (turn && usedThisTurn(actor, FEATS[feat].turn))) return null;
      return source(item, `${Key}.Use`);
    },

    async use({ message, actor, source: item }) {
      if (turn && usedThisTurn(actor, FEATS[feat].turn)) {
        ui.notifications.warn(game.i18n.format(`${I18N}.DamageFeats.AlreadyUsed`, { name: item.name }));
        return;
      }
      const target = struckToken(message);
      if (!target?.actor) return needTarget(item);
      if (kind === "crusherPush" && !canCrush(actor, target.actor)) {
        ui.notifications.warn(game.i18n.format(`${I18N}.DamageFeats.CrusherPush.TooBig`, { name: item.name, target: target.name }));
        return;
      }
      const sent = await askGM("damageFeat", { kind, messageId: message.id, target: target.uuid });
      if (!sent) {
        ui.notifications.warn(game.i18n.format(`${I18N}.DamageFeats.NotApplied`, { name: item.name }));
        return;
      }
      // A push blocked by a wall leaves the turn's use
      const entry = getUsedEntries(game.messages.get(message.id) ?? message).findLast(each => each.id === kind);
      if (turn && entry?.done !== false) await markUsedThisTurn(actor, FEATS[feat].turn);
    },

    usedTooltip(entry) {
      const values = { name: escape(entry.name), target: escape(entry.target) };
      if (entry.refunded) return game.i18n.format(`${I18N}.DamageFeats.Undone`, values);
      if (entry.done === false) return game.i18n.format(`${I18N}.DamageFeats.CrusherPush.Blocked`, values);
      return game.i18n.format(`${I18N}.DamageFeats.${Key}.Used`, values);
    },

    async refund({ message, entryIndex, actor }) {
      const done = await askGM("damageFeatUndo", { messageId: message.id, index: entryIndex });
      if (done && turn) await refundTurn(actor, feat);
      return done;
    },

    refundTooltip(entry) {
      return game.i18n.format(`${I18N}.DamageFeats.UndoRequest`, { name: escape(entry.name), target: escape(entry.target) });
    }
  };
}

export const crusherPush = gmButton("crusherPush");
export const crusherCritical = gmButton("crusherCritical");
export const slasher = gmButton("slasher");
export const slasherCritical = gmButton("slasherCritical");

/* -------------------------------------------- */
/*  GM side                                     */
/* -------------------------------------------- */

/** Carry out a Crusher or Slasher button. Only the attacker's owner may ask, for a saved target. */
registerSocketHandler("damageFeat", async ({ kind, messageId, target }, user) => {
  const rule = KINDS[kind];
  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  const actor = message ? ChatMessage.getSpeakerActor(message.speaker) : null;
  if (!rule || !actor?.testUserPermission?.(user, "OWNER")) return false;
  const item = hitWith(actor, message, rule.feat, { critical: rule.crit });
  if (!item) return false;
  // Once per hit for each kind, unless undone
  if (getUsedEntries(message).some(entry => entry.id === kind && !entry.refunded)) return false;

  const token = tokenDocument(target) ?? (typeof target === "string" ? await fromUuid(target) : null);
  if (token?.documentName !== "Token" || !token.actor) return false;
  const saved = (message.system?.targets ?? []).map(each => each.token).filter(Boolean);
  if (saved.length && !saved.includes(token.uuid)) return false;
  const entry = { id: kind, name: item.name, img: item.img, target: token.name };

  if (kind === "crusherPush") {
    const attacker = speakerToken(message);
    if (!attacker || attacker.parent !== token.parent || !canCrush(actor, token.actor)) return false;
    const pushed = await pushToken(attacker, token, 1);
    if (!pushed) return false;
    const moved = pushed.spaces > 0;
    await addUsedEntry(message, {
      ...entry,
      text: moved ? game.i18n.format(`${I18N}.Masteries.Push.Feet`, { distance: 5 }) : game.i18n.localize(`${I18N}.DamageFeats.CrusherPush.BlockedShort`),
      done: moved,
      pushed: { token: token.uuid, from: pushed.from, spaces: pushed.spaces },
      refundable: moved
    });
    return;
  }

  const effect = await placeFeatEffect(kind, rule, item, actor, token.actor, message);
  if (!effect) return false;
  await addUsedEntry(message, {
    ...entry,
    text: game.i18n.localize(`${I18N}.DamageFeats.${kind[0].toUpperCase() + kind.slice(1)}.Short`),
    placed: { holder: token.actor.uuid, id: effect.id },
    refundable: true
  });
});

/** Copy the feat's PHB effect onto the target until the attacker's next turn. */
async function placeFeatEffect(kind, rule, item, actor, holder, message) {
  const phb = item.effects?.get(FEATS[rule.feat].effect) ?? item.effects?.contents?.[0] ?? null;
  const base = phb?.toObject() ?? { name: item.name, img: item.img };
  delete base._id;
  const speed = kind === "slasher";
  if (speed && (!phb || game.settings.get(MODULE_ID, "slasherAllSpeeds"))) {
    // All speeds, the way Slow does it; -3 on a metric sheet
    const amount = holder.system.attributes?.movement?.units === "m" ? -3 : -10;
    base.system = { ...(base.system ?? {}), changes: [{ key: "system.attributes.movement.bonus", type: "add", value: String(amount) }] };
  }
  // The marks change nothing, the roll reads them
  if (!speed) base.system = { ...(base.system ?? {}), changes: [] };
  if (rule.mark) base.name = game.i18n.format(`${I18N}.DamageFeats.CritEffect`, { name: base.name ?? item.name });

  const data = foundry.utils.mergeObject(base, {
    disabled: false,
    transfer: false,
    origin: item.uuid,
    ...untilYourNextTurn(actor, "turnStart"),
    _stats: { duplicateSource: phb?.uuid ?? null, compendiumSource: null },
    system: { origin: { item: item.uuid } },
    flags: { [MODULE_ID]: { damageFeat: kind, damageFeatFrom: message.id, ...(rule.mark ? { mark: rule.mark } : {}) } }
  });
  if (CONST.ACTIVE_EFFECT_SHOW_ICON?.ALWAYS !== undefined) data.showIcon = CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS;

  // A new hit starts it over
  const old = holder.effects.filter(effect => effect.getFlag(MODULE_ID, "damageFeat") === kind).map(effect => effect.id);
  if (old.length) await holder.deleteEmbeddedDocuments("ActiveEffect", old);
  return ActiveEffect.implementation.create(data, { parent: holder });
}

/** The player's undo: move the target back, or remove the effect. The damage stays. */
registerSocketHandler("damageFeatUndo", async ({ messageId, index }, user) => {
  const message = typeof messageId === "string" ? game.messages.get(messageId) : null;
  const actor = message ? ChatMessage.getSpeakerActor(message.speaker) : null;
  if (!actor?.testUserPermission?.(user, "OWNER")) return false;
  const entry = getUsedEntries(message)[index];
  if (!KINDS[entry?.id] || !entry.refundable || entry.refunded) return false;

  if (entry.pushed?.spaces) {
    const token = await fromUuid(entry.pushed.token);
    if (token) await token.update({ x: entry.pushed.from.x, y: entry.pushed.from.y, action: "displace" });
  }
  if (entry.placed) {
    const holder = await fromUuid(entry.placed.holder);
    const effect = holder?.effects?.get(entry.placed.id);
    // Only an effect this hit placed
    if (effect?.getFlag(MODULE_ID, "damageFeatFrom") === message.id) await effect.delete();
  }
  await updateUsedEntry(message, index, { refunded: true });
});

/* -------------------------------------------- */
/*  Automatic Critical Hit parts                */
/* -------------------------------------------- */

const CRITICALS = [piercerCritical, crusherCritical, slasherCritical];
/** Message and button pairs already started in this browser. */
const started = new Set();

/** With the setting on, the attacker's own browser clicks the Critical Hit icons itself. */
async function autoCritical(message) {
  if (!game.settings.get(MODULE_ID, "damageFeatsAutoCritical") || !isDamageMessage(message)) return;
  if (message.author?.id !== game.user.id) return;
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  if (!actor?.isOwner) return;
  for (const button of CRITICALS) {
    const key = `${message.id}.${button.id}`;
    if (started.has(key) || getUsedEntries(message).some(entry => entry.id === button.id)) continue;
    const found = button.findSource(actor, { message });
    if (!found) continue;
    started.add(key);
    // Fresh copy each time, since the one before changed the message
    await button.use({ message: game.messages.get(message.id) ?? message, actor, source: found });
  }
}

/** Watch new damage, and RSR's damage added to a card later. Called from main.js during "init". */
export function initDamageFeats() {
  const run = message => autoCritical(message).catch(err => console.error(`${MODULE_ID} | Enhanced Critical failed`, err));
  Hooks.on("createChatMessage", run);
  Hooks.on("updateChatMessage", (message, changes) => {
    if ("rolls" in changes || changes.flags?.rsreforged) run(message);
  });
}

function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}
