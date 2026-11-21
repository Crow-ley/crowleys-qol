import { MODULE_ID, I18N } from "../../constants.js";
import { ticked, escape, guard, pickOption } from "../../util.js";
import {
  getRolls, isAttackMessage, isDamageMessage, isDamage, isHealing, rollTarget, misses, resultKnown, rulesVersion,
  rerollD20, saveRolls, addUsedEntry, getUsedEntries, sourceOf
} from "../rolls.js";
import { featureItem, findLinkedItem, changeSpent, concentrationItem } from "../items.js";
import { userTargets, describeTargets } from "../distance.js";

// Sorcerer Metamagic (2024, How and Why 7zs). The PHB items only spend Sorcery Points, so the effects are ours.

/** Every option we handle. `cast`: counts as the casting's one Metamagic option (Empowered and Seeking stack). */
const OPTIONS = {
  empowered: { identifier: "empowered-spell", cost: 1, place: "damage" },
  transmuted: { identifier: "transmuted-spell", cost: 1, place: "damage", cast: true },
  seeking: { identifier: "seeking-spell", cost: 1, place: "d20" },
  distant: { identifier: "distant-spell", cost: 1, place: "d20", cast: true },
  heightened: { identifier: "heightened-spell", cost: 2, place: "usage", cast: true },
  careful: { identifier: "careful-spell", cost: 1, place: "usage", cast: true },
  extended: { identifier: "extended-spell", cost: 1, place: "usage", cast: true }
};
export const METAMAGIC = Object.keys(OPTIONS);

const TRANSMUTABLE = ["acid", "cold", "fire", "lightning", "poison", "thunder"];
const LONG_UNITS = ["minute", "hour", "day", "week", "month", "year", "perm", "spec"];
const IDS = ["metamagicCast", "metamagicAttack", "metamagicDamage"];
/** Flag on a concentration effect whose spell was Extended. */
const EXTENDED_FLAG = "extended";

function on(key) {
  return rulesVersion() === "modern" && ticked("metamagic", key);
}

function t(key, data = {}) {
  return game.i18n.format(`${I18N}.Metamagic.${key}`, data);
}

/** Font of Magic, through any option's consumption target. */
function fontOf(actor, item) {
  const font = (item && findLinkedItem(actor, item, "font-of-magic")) ?? featureItem(actor, "font-of-magic");
  return font?.system?.uses ? font : null;
}

function pointsLeft(font) {
  return Number(font?.system?.uses?.value ?? 0);
}

function chaMod(actor) {
  return Math.max(1, actor.system.abilities?.cha?.mod ?? 0);
}

function spellOf(message) {
  const item = message.getAssociatedItem?.();
  return item?.type === "spell" ? item : null;
}

/** The cast card a roll came from, or the card itself. */
function castCard(message) {
  if (message.type === "usage") return message;
  const origin = message.getOriginatingMessage?.();
  return origin && origin !== message && origin.type === "usage" ? origin : null;
}

/** Entries of every Metamagic option on this casting: the card and the rolls made from it. */
function castEntries(card) {
  if (!card) return [];
  const messages = [card, ...(card.getAssociatedRolls?.("attack") ?? []), ...(card.getAssociatedRolls?.("damage") ?? [])];
  return messages.flatMap(each => getUsedEntries(each)).filter(entry => IDS.includes(entry.id));
}

/** Has the casting already used its one option? */
function castUsed(message) {
  return castEntries(castCard(message)).some(entry => OPTIONS[entry.option]?.cast);
}

function usedHere(message, key) {
  return getUsedEntries(message).some(entry => IDS.includes(entry.id) && entry.option === key);
}

/** The options this sorcerer knows and can pay for at this place, each with its item. */
function available(actor, place, test) {
  const list = [];
  for (const [key, option] of Object.entries(OPTIONS)) {
    if (option.place !== place || !on(key)) continue;
    const item = featureItem(actor, option.identifier);
    if (!item) continue;
    const font = fontOf(actor, item);
    if (!font || pointsLeft(font) < option.cost) continue;
    if (!test(key, option)) continue;
    list.push({ key, ...option, item, font });
  }
  return list;
}

/** The button's source: Font of Magic with the points left as a badge. */
function buttonSource(actor, list) {
  const font = list[0].font;
  const holder = featureItem(actor, "metamagic") ?? font;
  return sourceOf(holder, t("Use", { name: holder.name, left: pointsLeft(font) }), { uses: pointsLeft(font) });
}

/** The option picker, or the only option without asking. */
async function pickFrom(actor, list) {
  if (list.length === 1) return list[0];
  const title = featureItem(actor, "metamagic")?.name ?? t("Title");
  const value = await pickOption({
    title,
    icon: "fa-wand-sparkles",
    intro: escape(t("Pick", { left: pointsLeft(list[0].font) })),
    options: list.map(each => ({ value: each.key, label: each.item.name, detail: t("Cost", { cost: each.cost }) })),
    confirm: t("Confirm")
  });
  return list.find(each => each.key === value) ?? null;
}

/** Spend the points. A failure after the roll was saved costs nothing more than a warning. */
async function spend(chosen, actor) {
  const font = fontOf(actor, chosen.item);
  if (font) await changeSpent(font, chosen.cost);
}

function entry(id, chosen, extra = {}) {
  return { id, option: chosen.key, name: chosen.item.name, img: chosen.item.img, cost: chosen.cost, ...extra };
}

/** Did the points run out while a picker was open? */
function stillAffordable(chosen, actor) {
  if (pointsLeft(fontOf(actor, chosen.item)) >= chosen.cost) return true;
  ui.notifications.warn(t("NoPoints", { name: chosen.item.name }));
  return false;
}

function usedTooltip(entry) {
  const values = {
    name: escape(entry.name), cost: entry.cost ?? "", count: entry.count ?? "", from: entry.from ?? "", to: entry.to ?? "",
    previous: entry.previous ?? "", result: entry.result ?? "", targets: escape(entry.targets?.map(each => each.name).join(", ") ?? ""),
    type: typeLabel(entry.type)
  };
  return t(`Used.${entry.option}`, values);
}

function typeLabel(type) {
  const label = CONFIG.DND5E.damageTypes?.[type]?.label;
  return label ? game.i18n.localize(label) : type ?? "";
}

/* -------------------------------------------- */
/*  Under a spell's damage: Empowered, Transmuted */
/* -------------------------------------------- */

export const metamagicDamage = {
  id: "metamagicDamage",
  rollType: "damage",
  rules: ["modern"],
  enabled: () => METAMAGIC.some(on),

  findSource(actor, { message, roll }) {
    if (!isDamageMessage(message) || !spellOf(message) || !isDamage(roll) || isHealing(roll)) return null;
    const list = damageOptions(actor, message, roll);
    return list.length ? buttonSource(actor, list) : null;
  },

  async use({ message, rollIndex, actor }) {
    const roll = getRolls(message)[rollIndex];
    const list = damageOptions(actor, message, roll);
    if (!list.length) return;
    const chosen = await pickFrom(actor, list);
    if (!chosen || !stillAffordable(chosen, actor)) return;
    if (chosen.key === "empowered") await empower(this.id, chosen, message, rollIndex, actor);
    else await transmute(this.id, chosen, message, rollIndex, actor);
  },

  usedTooltip
};

function damageOptions(actor, message, roll) {
  return available(actor, "damage", key => {
    if (usedHere(message, key)) return false;
    if (key === "empowered") return lowestDice(roll, 1).length > 0;
    return TRANSMUTABLE.includes(roll?.options?.type) && !castUsed(message);
  });
}

/** The roll's active dice, lowest first. Ties go to the bigger die, which gains more from a reroll. */
function lowestDice(roll, count) {
  const dice = [];
  (roll?.terms ?? []).forEach((term, termIndex) => {
    if (!(term instanceof foundry.dice.terms.Die)) return;
    term.results.forEach((result, resultIndex) => {
      if (result.active === false) return;
      dice.push({ termIndex, resultIndex, faces: term.faces, value: result.result });
    });
  });
  dice.sort((a, b) => a.value - b.value || b.faces - a.faces);
  return dice.slice(0, count);
}

/** Reroll the lowest dice, as many as the player picks up to the Charisma modifier. The new rolls stand. */
async function empower(id, chosen, message, rollIndex, actor) {
  const rolls = getRolls(message);
  const max = Math.min(chaMod(actor), lowestDice(rolls[rollIndex], Infinity).length);
  const options = [];
  for (let count = max; count >= 1; count--) {
    const values = lowestDice(rolls[rollIndex], count).map(die => `d${die.faces}: ${die.value}`).join(", ");
    options.push({ value: count, label: t("Empowered.Count", { count }), detail: values });
  }
  const count = await pickOption({
    title: chosen.item.name,
    icon: "fa-dice",
    intro: escape(t("Empowered.Pick", { max })),
    options,
    confirm: t("Empowered.Confirm")
  });
  if (!count) return;

  // A copy, so a failed save leaves the card's roll alone
  const roll = rolls[rollIndex].constructor.fromData(rolls[rollIndex].toJSON());
  const picked = lowestDice(roll, count);
  // Each die keeps its term's modifiers, so Elemental Adept's min2 still counts
  const formulas = picked.map(die => {
    const modifiers = (roll.terms[die.termIndex].modifiers ?? []).filter(m => !/^(k|d)[hl]?\d*$/i.test(m)).join("");
    return `1d${die.faces}${modifiers}`;
  });
  const fresh = await new Roll(formulas.join(" + ")).evaluate();
  if (game.dice3d) await game.dice3d.showForRoll(fresh, game.user, true);
  const values = fresh.dice.map(die => die.total);

  // Later results first, so earlier indexes stay right
  const order = picked.map((die, index) => ({ die, value: values[index] }))
    .sort((a, b) => b.die.termIndex - a.die.termIndex || b.die.resultIndex - a.die.resultIndex);
  let change = 0;
  for (const { die, value } of order) {
    const term = roll.terms[die.termIndex];
    const old = term.results[die.resultIndex];
    old.active = false;
    old.rerolled = true;
    term.results.splice(die.resultIndex + 1, 0, { result: value, active: true });
    change += value - die.value;
  }
  // Foundry internals, as in Piercer and rerollD20
  roll._total = roll.total + change;
  roll._evaluated = true;
  rolls[rollIndex] = roll;

  const from = picked.map(die => die.value).join(", ");
  const to = values.join(", ");
  await saveRolls(message, rolls, entry(id, chosen, { text: `${from}→${to}`, count, from, to }));
  await spend(chosen, actor);
}

/** Change the damage type of this roll to another listed type. */
async function transmute(id, chosen, message, rollIndex, actor) {
  const rolls = getRolls(message);
  const current = rolls[rollIndex].options?.type;
  const type = await pickOption({
    title: chosen.item.name,
    icon: "fa-shuffle",
    intro: escape(t("Transmuted.Pick", { type: typeLabel(current) })),
    options: TRANSMUTABLE.filter(each => each !== current).map(each => ({ value: each, label: typeLabel(each) })),
    confirm: t("Transmuted.Confirm")
  });
  if (!type) return;
  const roll = rolls[rollIndex].constructor.fromData(rolls[rollIndex].toJSON());
  roll.options.type = type;
  rolls[rollIndex] = roll;
  await saveRolls(message, rolls, entry(id, chosen, { text: typeLabel(type), from: current, type }));
  await spend(chosen, actor);
}

/* -------------------------------------------- */
/*  Under a spell attack: Seeking, Distant      */
/* -------------------------------------------- */

export const metamagicAttack = {
  id: "metamagicAttack",
  rules: ["modern"],
  enabled: () => on("seeking") || on("distant"),

  findSource(actor, { message, roll }) {
    if (!isAttackMessage(message) || !spellOf(message)) return null;
    const list = attackOptions(actor, message, roll);
    return list.length ? buttonSource(actor, list) : null;
  },

  async use({ message, rollIndex, actor }) {
    const roll = getRolls(message)[rollIndex];
    const list = attackOptions(actor, message, roll);
    if (!list.length) return;
    const chosen = await pickFrom(actor, list);
    if (!chosen || !stillAffordable(chosen, actor)) return;

    if (chosen.key === "seeking") {
      await rerollD20(message, rollIndex, ({ previous, result }) => entry(this.id, chosen, { text: `${previous}→${result}`, previous, result }));
    } else {
      const rolls = getRolls(message);
      const copy = rolls[rollIndex].constructor.fromData(rolls[rollIndex].toJSON());
      const reason = outReason(copy);
      if (!reason) return;
      Object.assign(reason, { distant: true, feature: chosen.item.name });
      rolls[rollIndex] = copy;
      await saveRolls(message, rolls, entry(this.id, chosen, { text: "×2" }));
    }
    await spend(chosen, actor);
  },

  usedTooltip
};

function attackOptions(actor, message, roll) {
  return available(actor, "d20", key => {
    if (usedHere(message, key)) return false;
    if (key === "seeking") {
      const ac = rollTarget(roll);
      return ac === null || misses(roll, ac) || !resultKnown();
    }
    const reason = outReason(roll);
    return !!reason && !reason.distant && withinDistant(reason) && !castUsed(message);
  });
}

/** The roll's out-of-range chip from the advantage engine, or null. */
function outReason(roll) {
  return roll?.options?.[MODULE_ID]?.reasons?.find(reason => reason.out && !reason.off) ?? null;
}

/** Twice the range, or 30 feet for Touch. Reasons saved before 1.0.7 have no numbers. */
function withinDistant(reason) {
  if (!Number.isFinite(reason.gap) || !Number.isFinite(reason.long)) return false;
  const convert = globalThis.dnd5e?.utils?.convertLength;
  const limit = reason.touch ? (convert ? convert(30, "ft", reason.units, { strict: false }) : 30) : reason.long * 2;
  return reason.gap <= limit + 0.01;
}

/** For the out-of-range warning: the Distant Spell item when it would cover this spell attack. */
export function distantCovers(actor, activity, reason) {
  if (!on("distant") || activity?.item?.type !== "spell" || !withinDistant(reason)) return null;
  const item = featureItem(actor, OPTIONS.distant.identifier);
  return item && pointsLeft(fontOf(actor, item)) >= OPTIONS.distant.cost ? item : null;
}

/* -------------------------------------------- */
/*  On the cast card: Heightened, Careful, Extended */
/* -------------------------------------------- */

export const metamagicCast = {
  id: "metamagicCast",
  rollType: "usage",
  rules: ["modern"],
  enabled: () => on("heightened") || on("careful") || on("extended"),

  findSource(actor, { message }) {
    if (message.type !== "usage" || !spellOf(message)) return null;
    const list = castOptions(actor, message);
    return list.length ? buttonSource(actor, list) : null;
  },

  async use({ message, actor }) {
    const list = castOptions(actor, message);
    if (!list.length) return;
    const chosen = await pickFrom(actor, list);
    if (!chosen || !stillAffordable(chosen, actor)) return;
    if (castUsed(message)) return ui.notifications.warn(t("OnePerCast"));

    if (chosen.key === "extended") return extend(this.id, chosen, message, actor);
    const creatures = unrolledTargets(message);
    if (!creatures.length) return ui.notifications.warn(t("NeedTargets", { name: chosen.item.name }));

    let picked;
    if (chosen.key === "heightened") {
      const uuid = await pickOption({
        title: chosen.item.name,
        icon: "fa-arrow-down",
        intro: escape(t("Heightened.Pick")),
        options: creatures.map(each => ({ value: each.actor, label: each.name })),
        confirm: t("Heightened.Confirm")
      });
      picked = creatures.filter(each => each.actor === uuid);
    } else {
      picked = await pickCreatures(chosen.item.name, creatures, chaMod(actor));
    }
    if (!picked?.length) return;
    await addUsedEntry(message, entry(this.id, chosen, {
      text: picked.map(each => each.name).join(", "), targets: picked.map(({ actor, token, name }) => ({ actor, token, name }))
    }));
    await spend(chosen, actor);
  },

  usedTooltip
};

function castOptions(actor, message) {
  if (castUsed(message)) return [];
  const activity = message.getAssociatedActivity?.();
  const item = spellOf(message);
  return available(actor, "usage", key => {
    if (key === "extended") {
      const units = activity?.duration?.units ?? item?.system?.duration?.units;
      return LONG_UNITS.includes(units);
    }
    return activity?.type === "save" && unrolledTargets(message).length > 0;
  });
}

/** The card's targets that haven't rolled their save from it yet, as { actor, token, name }. */
function unrolledTargets(message) {
  let targets = message.system?.targets ?? [];
  if (!targets.length) targets = describeTargets(userTargets());
  const rolled = new Set((message.getAssociatedRolls?.("save") ?? []).map(save => save.getAssociatedActor?.()?.uuid ?? ChatMessage.getSpeakerActor(save.speaker)?.uuid));
  return targets.filter(each => each?.actor && !rolled.has(each.actor)).map(each => ({ actor: each.actor, token: each.token, name: each.name }));
}

/** Tick up to `max` creatures. More than that refuses, so the player picks again. */
async function pickCreatures(title, creatures, max) {
  const rows = creatures.map((each, index) => `<label class="crowleys-qol-strike">
      <input type="checkbox" name="pick" value="${index}">
      <span>${escape(each.name)}</span>
    </label>`).join("");
  const picked = await foundry.applications.api.DialogV2.wait({
    window: { title, icon: "fa-solid fa-shield-heart" },
    content: `<p>${escape(t("Careful.Pick", { max }))}</p><div class="crowleys-qol-strikes">${rows}</div>`,
    rejectClose: false,
    buttons: [
      {
        action: "pick",
        label: t("Careful.Confirm"),
        icon: "fa-solid fa-shield-heart",
        default: true,
        callback: (event, button) => [...button.form.querySelectorAll('input[name="pick"]:checked')].map(input => Number(input.value))
      },
      { action: "cancel", label: game.i18n.localize(`${I18N}.Picker.Cancel`) }
    ]
  });
  if (!Array.isArray(picked) || !picked.length) return null;
  if (picked.length > max) {
    ui.notifications.warn(t("Careful.TooMany", { max }));
    return null;
  }
  return picked.map(index => creatures[index]).filter(Boolean);
}

/** Mark the caster's concentration on this spell, which concentration saves read. The doubled duration is left to the table. */
async function extend(id, chosen, message, actor) {
  const item = spellOf(message);
  const effect = [...(actor.concentration?.effects ?? [])].find(each => concentrationItem(actor, each)?.id === item?.id);
  if (effect) await effect.setFlag(MODULE_ID, EXTENDED_FLAG, message.id);
  await addUsedEntry(message, entry(id, chosen, { text: "×2", concentration: !!effect }));
  await spend(chosen, actor);
}

/* -------------------------------------------- */
/*  Saves and damage read the card              */
/* -------------------------------------------- */

/** The card's Metamagic entries, when its author could have spent the caster's points. */
function trustedEntries(card, key) {
  const caster = card?.getAssociatedActor?.() ?? (card ? ChatMessage.getSpeakerActor(card.speaker) : null);
  if (!caster || !(card.author?.isGM || caster.testUserPermission?.(card.author, "OWNER"))) return [];
  return getUsedEntries(card).filter(each => each.id === "metamagicCast" && each.option === key);
}

function namedOn(card, key, actor) {
  return trustedEntries(card, key).find(each => each.targets?.some(target => target.actor === actor.uuid)) ?? null;
}

/** Chips for a save: Heightened and Careful from its cast card, Extended on a concentration save. Called from advantage.js. */
export function metamagicSaveReasons(actor, message, { concentration = false } = {}) {
  if (rulesVersion() !== "modern") return [];
  const reasons = [];
  const originId = message?.data?.system?.origin;
  const card = originId ? game.messages?.get(originId) : null;
  if (card?.type === "usage") {
    const heightened = on("heightened") ? namedOn(card, "heightened", actor) : null;
    if (heightened) reasons.push({ key: "heightened", mode: -1, who: "metamagic", feature: heightened.name, spell: spellOf(card)?.name ?? "" });
    const careful = on("careful") ? namedOn(card, "careful", actor) : null;
    if (careful) reasons.push({ key: "careful", mode: 0, who: "metamagic", succeed: true, feature: careful.name, spell: spellOf(card)?.name ?? "" });
  }
  if (concentration && on("extended")) {
    const effect = [...(actor.concentration?.effects ?? [])].find(each => each.getFlag?.(MODULE_ID, EXTENDED_FLAG));
    const item = effect ? concentrationItem(actor, effect) : null;
    if (effect) {
      const name = featureItem(actor, OPTIONS.extended.identifier)?.name ?? t("Extended.Name");
      reasons.push({ key: "extended", mode: 1, who: "metamagic", feature: name, spell: item?.name ?? effect.name });
    }
  }
  return reasons;
}

export function initMetamagic() {
  Hooks.on("dnd5e.preCalculateDamage", guard("Careful Spell", carefulDamage));
}

/** A Careful creature that succeeded takes no damage where it would take half. */
function carefulDamage(actor, damages, options) {
  if (!on("careful") || options?.multiplier !== 0.5) return;
  const damage = options.origin ?? options.originatingMessage;
  const card = damage ? castCard(damage) : null;
  if (!card || !namedOn(card, "careful", actor)) return;
  options.multiplier = 0;
}
