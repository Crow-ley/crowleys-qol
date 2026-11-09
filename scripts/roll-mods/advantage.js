import { MODULE_ID, I18N } from "../constants.js";
import { rollTarget, rulesVersion } from "./rolls.js";

/**
 * ADVANTAGE ENGINE (0.6.0)
 *
 * Gives d20 rolls the advantage or disadvantage the rules call for, in the
 * cases dnd5e 6 leaves out. dnd5e already handles the roller's own
 * conditions on ability checks and saves (Poisoned checks, Restrained Dex
 * saves, Dodging) and Active Effects that grant advantage. It never looks at
 * the target of an attack, and it defines "disadvantage on attack rolls" for
 * Poisoned and legacy Exhaustion without ever reading it.
 *
 * How it works:
 *   1. Before any d20 roll, dnd5e calls the "dnd5e.preRollD20TestV2" hook
 *      with the roll's settings. We work out the reasons that apply (the
 *      attacker is Blinded, the target is Restrained, ...) and set the
 *      roll's own advantage/disadvantage options. dnd5e then turns those
 *      into advantage, disadvantage, or a normal roll when both apply.
 *   2. The reasons are stored in roll.options["crowleys-qol"]. Roll options
 *      are saved with the chat message, so the card can show them later.
 *   3. The roll dialog shows each reason as a chip. Clicking one turns it
 *      off for this roll (the rules have exceptions the module can't see,
 *      like "while the source of fear is in sight").
 *   4. The chat card shows the reasons as small chips under the roll.
 *
 * Ready Set Roll's quick rolls skip the dialog but still call the same
 * hook, so the reasons apply there too. Only the dialog chips are missing.
 *
 * Saving throws: a Paralyzed, Stunned, Unconscious or Petrified creature
 * fails Strength and Dexterity saves. dnd5e has no such idea, so the save
 * is rolled as normal and its total is then set to one below the DC, which
 * makes dnd5e (and its damage tray) treat it as failed.
 */

const ADVANTAGE = 1;
const DISADVANTAGE = -1;

/** Every condition rule, in the order the setting lists them. */
export const CONDITION_RULES = [
  "blinded", "frightened", "grappled", "invisible", "poisoned", "prone", "restrained",
  "paralyzed", "petrified", "stunned", "unconscious", "exhaustion", "encumbered"
];

/** A creature with one of these fails Strength and Dexterity saves. */
const AUTO_FAIL = ["paralyzed", "petrified", "stunned", "unconscious"];

/** Attacks against a creature with one of these have advantage. */
const TARGET_ADVANTAGE = ["blinded", "paralyzed", "petrified", "restrained", "stunned", "unconscious"];

/** CSS classes. */
const CHIP = "crowleys-qol-chip";
const DIALOG_ROW = "crowleys-qol-dialog-chips";
const CARD_ROW = "crowleys-qol-card-chips";

/* -------------------------------------------- */
/*  Settings and small helpers                  */
/* -------------------------------------------- */

/** Is this condition rule ticked in the "Condition Rules" setting? */
function ruleOn(key) {
  return new Set(game.settings.get(MODULE_ID, "conditionRules") ?? []).has(key);
}

/** Is this mastery ticked in the "Weapon Mastery Buttons" setting? */
function masteryOn(key) {
  return new Set(game.settings.get(MODULE_ID, "masteries") ?? []).has(key);
}

/**
 * Does the actor have this condition? Same rules as dnd5e's own
 * hasConditionEffect: a condition the actor is immune to never counts, and
 * "exhaustion-3" means Exhaustion level 3 or higher.
 */
function has(actor, status) {
  if (!actor) return false;
  const [id, level] = status.split("-");
  if (actor.system.traits?.ci?.value?.has?.(id)) return false;
  if (level) return Number(level) <= (actor.system.conditions?.[id] ?? actor.system.attributes?.[id] ?? 0);
  return actor.statuses?.has(id) ?? false;
}

/** "Restrained" for "restrained", from dnd5e's own list of conditions. */
function conditionName(status) {
  const [id, level] = status.split("-");
  const config = CONFIG.DND5E.conditionTypes?.[id];
  const name = config ? game.i18n.localize(config.name ?? config.label ?? id) : id;
  return level ? `${name} ${level}` : name;
}

/** The rule key a status belongs to in the setting ("exhaustion-3" is "exhaustion"). */
function ruleKey(status) {
  return status.split("-")[0];
}

/**
 * The creatures grappling this actor, read from where each Grappled effect
 * came from. dnd5e's Grapple activity sets the effect's origin to the
 * grappler's item. A Grappled status set from the token HUD has no origin,
 * so its grappler is unknown (null).
 * @returns {(Actor|null)[]}
 */
function grapplers(actor) {
  const found = [];
  for (const effect of actor.appliedEffects ?? actor.effects ?? []) {
    if (!effect.statuses?.has("grappled")) continue;
    let origin = null;
    try {
      origin = effect.origin ? fromUuidSync(effect.origin, { strict: false }) : null;
    } catch {
      origin = null;
    }
    found.push(origin?.documentName === "Actor" ? origin : origin?.actor ?? null);
  }
  return found;
}

/** An active effect of ours on the actor, for Sap and Vex. */
function masteryEffects(actor, key) {
  return (actor?.effects ?? []).filter(effect => effect.getFlag?.(MODULE_ID, "mastery") === key && effect.active !== false && !effect.disabled);
}

/** Is `token` (a TokenDocument) the creature this Vex effect was set up against? */
function vexMatches(effect, token) {
  const flags = effect.flags?.[MODULE_ID] ?? {};
  if (!token) return false;
  return flags.target === token.uuid || (!!flags.targetActor && flags.targetActor === token.actor?.uuid);
}

/* -------------------------------------------- */
/*  Working out the reasons                     */
/* -------------------------------------------- */

/**
 * The reasons an attack roll gets advantage or disadvantage.
 * A reason is { key, mode, who, status?, target?, effect? }:
 *   key     The rule's key in the setting, or "sap" / "vex".
 *   mode    1 for advantage, -1 for disadvantage.
 *   who     "self" (the attacker's condition), "target" or "mastery".
 *   status  The condition, for drawing its name.
 *   target  The target's name, for target reasons and Vex.
 *   effect  The uuid of a Sap or Vex effect, which the roll uses up.
 * @param {Actor} actor               The attacker.
 * @param {TokenDocument|null} target  The one targeted creature, or null.
 * @param {string} ability            The attack's ability, for Heavily Encumbered.
 */
export function attackReasons(actor, target, ability) {
  const reasons = [];
  const self = (status, mode) => {
    if (ruleOn(ruleKey(status)) && has(actor, status)) reasons.push({ key: ruleKey(status), mode, who: "self", status });
  };

  // dnd5e's own lists of "disadvantage on attack rolls", which dnd5e defines
  // but never reads: Poisoned, legacy Exhaustion 3, and Heavily Encumbered
  // on Strength, Dexterity and Constitution attacks.
  for (const status of CONFIG.DND5E.conditionEffects?.attackDisadvantage ?? []) self(status, DISADVANTAGE);
  if (CONFIG.DND5E.abilities?.[ability]?.type === "physical") {
    for (const status of CONFIG.DND5E.conditionEffects?.physicalAttackDisadvantage ?? []) {
      if (ruleOn("encumbered") && has(actor, status)) reasons.push({ key: "encumbered", mode: DISADVANTAGE, who: "self", status });
    }
  }

  // The attacker's own conditions.
  for (const status of ["blinded", "frightened", "prone", "restrained"]) self(status, DISADVANTAGE);
  self("invisible", ADVANTAGE);

  // 2024 Grappled: disadvantage on attacks against anyone but the grappler.
  if (rulesVersion() === "modern" && ruleOn("grappled") && has(actor, "grappled")) {
    const sources = grapplers(actor);
    const atGrappler = !!target?.actor && sources.some(source => source && source.uuid === target.actor.uuid);
    if (!atGrappler) reasons.push({ key: "grappled", mode: DISADVANTAGE, who: "self", status: "grappled" });
  }

  // The target's conditions. Only with exactly one target, since a single
  // roll can't have advantage against one creature and not another.
  const victim = target?.actor;
  if (victim) {
    for (const status of TARGET_ADVANTAGE) {
      if (ruleOn(status) && has(victim, status)) reasons.push({ key: status, mode: ADVANTAGE, who: "target", status, target: target.name });
    }
    if (ruleOn("invisible") && has(victim, "invisible")) {
      reasons.push({ key: "invisible", mode: DISADVANTAGE, who: "target", status: "invisible", target: target.name });
    }
  }

  // Weapon masteries. Sap: disadvantage on this creature's next attack.
  // Vex: advantage on the attacker's next attack against that creature.
  if (masteryOn("sap")) {
    for (const effect of masteryEffects(actor, "sap")) reasons.push({ key: "sap", mode: DISADVANTAGE, who: "mastery", effect: effect.uuid });
  }
  if (masteryOn("vex") && target) {
    for (const effect of masteryEffects(actor, "vex")) {
      if (vexMatches(effect, target)) reasons.push({ key: "vex", mode: ADVANTAGE, who: "mastery", effect: effect.uuid, target: target.name });
    }
  }
  return reasons;
}

/**
 * The reasons an ability check (skills and tools too) gets disadvantage.
 * dnd5e already handles Poisoned and Exhaustion here. Frightened is missing.
 */
export function checkReasons(actor) {
  if (ruleOn("frightened") && has(actor, "frightened")) {
    return [{ key: "frightened", mode: DISADVANTAGE, who: "self", status: "frightened" }];
  }
  return [];
}

/**
 * Does this save fail automatically? Strength and Dexterity saves of a
 * Paralyzed, Petrified, Stunned or Unconscious creature do, in both rules.
 * @returns {{ status: string }|null}
 */
export function autoFailFor(actor, ability) {
  if (!game.settings.get(MODULE_ID, "autoFailSaves")) return null;
  if (!["str", "dex"].includes(ability)) return null;
  const status = AUTO_FAIL.find(status => has(actor, status));
  return status ? { status } : null;
}

/* -------------------------------------------- */
/*  Applying them to the roll                   */
/* -------------------------------------------- */

/**
 * Set a roll's advantage and disadvantage options from its reasons. `base`
 * is what the roll had before we touched it (from dnd5e, an Active Effect,
 * or a key held by Ready Set Roll), so turning off all our reasons gives
 * back exactly that.
 */
function applyReasons(options) {
  const data = options?.[MODULE_ID];
  if (!data) return;
  const active = (data.reasons ?? []).filter(reason => !reason.off);
  options.advantage = !!data.base?.advantage || active.some(reason => reason.mode > 0);
  options.disadvantage = !!data.base?.disadvantage || active.some(reason => reason.mode < 0);
}

/**
 * dnd5e.preRollD20TestV2: every attack, check, skill, tool and save calls
 * this before its dialog opens. Initiative is left alone: dnd5e handles its
 * conditions and the combat tracker can roll it without this hook.
 */
function onPreRoll(config) {
  const names = new Set((config.hookNames ?? []).map(name => String(name).toLowerCase()));
  if (names.has("initiativedialog")) return;

  let actor;
  let reasons = [];
  let autoFail = null;
  if (names.has("attack")) {
    actor = config.subject?.actor;
    if (actor?.documentName !== "Actor") return;
    const targets = [...(game.user.targets ?? [])].map(token => token.document).filter(Boolean);
    const target = targets.length === 1 ? targets[0] : null;
    const ability = config.ability ?? config.subject?.ability;
    reasons = attackReasons(actor, target, ability);
  } else if (names.has("savingthrow")) {
    actor = config.subject;
    if (actor?.documentName !== "Actor") return;
    autoFail = autoFailFor(actor, config.ability);
  } else if (names.has("abilitycheck")) {
    actor = config.subject;
    if (actor?.documentName !== "Actor") return;
    reasons = checkReasons(actor);
  } else return;

  if (!reasons.length && !autoFail) return;
  for (const roll of config.rolls ?? []) {
    roll.options ??= {};
    roll.options[MODULE_ID] = {
      reasons: foundry.utils.deepClone(reasons),
      base: { advantage: !!roll.options.advantage, disadvantage: !!roll.options.disadvantage },
      ...(autoFail ? { autoFail: { ...autoFail } } : {})
    };
    applyReasons(roll.options);
  }
}

/**
 * dnd5e.postD20TestRollConfiguration: the rolls are built (after the
 * dialog, if there was one) but not rolled yet. For a save that fails
 * automatically, wrap this one roll's evaluate() so the total is lowered
 * right after the dice land and before dnd5e posts the card. Patching the
 * roll object itself, not the class, keeps every other roll untouched.
 */
function onPostConfiguration(rolls) {
  for (const roll of rolls ?? []) {
    const fail = roll.options?.[MODULE_ID]?.autoFail;
    if (!fail || fail.off) continue;
    const evaluate = roll.evaluate;
    roll.evaluate = async function(...args) {
      const result = await evaluate.apply(this, args);
      forceFail(this);
      return result;
    };
  }
}

/**
 * Lower an evaluated save's total to one below its DC. Like
 * addBonusToRoll in rolls.js this sets the roll's internal `_total`, since
 * Foundry has no public way to change a finished roll's total. Without a
 * DC there is nothing to compare with: the card still says it fails.
 */
export function forceFail(roll) {
  const fail = roll.options?.[MODULE_ID]?.autoFail;
  if (!fail) return;
  fail.rolled = roll.total;
  fail.forced = true;
  const dc = rollTarget(roll);
  if (dc !== null && roll.total >= dc) roll._total = dc - 1;
}

/**
 * dnd5e.rollAttackV2: the attack was rolled. Sap and Vex last for one
 * attack, so their effects are removed now. The roller owns the attacking
 * actor, so it may delete effects on it.
 */
async function onRollAttack(rolls) {
  const used = new Set();
  for (const roll of rolls ?? []) {
    for (const reason of roll.options?.[MODULE_ID]?.reasons ?? []) {
      if (reason.effect && !reason.off) used.add(reason.effect);
    }
  }
  for (const uuid of used) {
    const effect = await fromUuid(uuid);
    if (effect?.isOwner) await effect.delete();
  }
}

/* -------------------------------------------- */
/*  Drawing the chips                           */
/* -------------------------------------------- */

/** Short text on a chip: "Poisoned", "Goblin: Restrained", "Vex". */
function chipText(reason) {
  if (reason.who === "mastery") return game.i18n.localize(CONFIG.DND5E.weaponMasteries?.[reason.key]?.label ?? reason.key);
  const name = conditionName(reason.status);
  return reason.who === "target"
    ? game.i18n.format(`${I18N}.Advantage.Target`, { target: reason.target ?? "", condition: name })
    : name;
}

/** Hover text on a chip: "Disadvantage: you are Poisoned." */
function chipTooltip(reason) {
  const mode = reason.mode > 0 ? "Advantage" : "Disadvantage";
  let why;
  if (reason.who === "mastery") {
    why = game.i18n.format(`${I18N}.Advantage.Why.${reason.key === "sap" ? "Sap" : "Vex"}`, { target: reason.target ?? "" });
  } else if (reason.who === "target") {
    why = game.i18n.format(`${I18N}.Advantage.Why.Target`, { target: reason.target ?? "", condition: conditionName(reason.status) });
  } else {
    why = game.i18n.format(`${I18N}.Advantage.Why.Self`, { condition: conditionName(reason.status) });
  }
  return game.i18n.format(`${I18N}.Advantage.${mode}`, { why });
}

/** Text for the "fails automatically" chip. */
function failText(fail) {
  return game.i18n.format(`${I18N}.Advantage.AutoFail`, { condition: conditionName(fail.status) });
}

/** One chip. `kind` is "adv", "dis" or "fail". */
function makeChip(kind, text, tooltip, { button = false, off = false } = {}) {
  const chip = document.createElement(button ? "button" : "span");
  if (button) chip.type = "button";
  chip.classList.add(CHIP, `${CHIP}-${kind}`);
  if (off) chip.classList.add(`${CHIP}-off`);
  chip.dataset.tooltip = tooltip;
  chip.setAttribute("aria-label", tooltip);
  const icon = document.createElement("i");
  icon.classList.add("fa-solid", kind === "adv" ? "fa-arrow-up" : kind === "dis" ? "fa-arrow-down" : "fa-xmark");
  const label = document.createElement("span");
  label.textContent = text;
  chip.append(icon, label);
  return chip;
}

/**
 * Chips for the chat card, under a d20 roll: one per reason that was on
 * when the roll was made, and one for an automatic failure. Called by the
 * roll modifier engine for every d20 row it draws.
 * @returns {HTMLElement[]}
 */
export function cardChips(message, roll, rollIndex, rollType) {
  if (rollType !== "d20") return [];
  if (!game.settings.get(MODULE_ID, "advantageCardChips")) return [];
  const data = roll?.options?.[MODULE_ID];
  if (!data) return [];
  const chips = (data.reasons ?? []).filter(reason => !reason.off)
    .map(reason => makeChip(reason.mode > 0 ? "adv" : "dis", chipText(reason), chipTooltip(reason)));
  if (data.autoFail?.forced) {
    const text = failText(data.autoFail);
    const tooltip = Number.isFinite(data.autoFail.rolled)
      ? game.i18n.format(`${I18N}.Advantage.AutoFailRolled`, { text, rolled: data.autoFail.rolled })
      : text;
    chips.push(makeChip("fail", text, tooltip));
  }
  if (!chips.length) return [];
  const row = document.createElement("span");
  row.classList.add(CARD_ROW);
  row.append(...chips);
  return [row];
}

/**
 * renderD20RollConfigurationDialog: a row of chips above the dialog's
 * Advantage / Normal / Disadvantage buttons. Clicking a chip turns that
 * reason off (or back on) for this roll, and the dialog's highlighted
 * button follows. The button the player clicks still decides the roll.
 */
function onRenderDialog(app, html) {
  const element = html instanceof HTMLElement ? html : app.element;
  if (!element) return;
  element.querySelector(`.${DIALOG_ROW}`)?.remove();

  const data = (app.config?.rolls ?? []).find(roll => roll.options?.[MODULE_ID])?.options[MODULE_ID];
  if (!data) return;

  const chips = (data.reasons ?? []).map((reason, index) => {
    const chip = makeChip(reason.mode > 0 ? "adv" : "dis", chipText(reason), chipTooltip(reason), { button: true, off: reason.off });
    chip.addEventListener("click", event => {
      event.preventDefault();
      toggleReason(app, index);
    });
    return chip;
  });
  if (data.autoFail) {
    const chip = makeChip("fail", failText(data.autoFail), failText(data.autoFail), { button: true, off: data.autoFail.off });
    chip.addEventListener("click", event => {
      event.preventDefault();
      toggleReason(app, "autoFail");
    });
    chips.push(chip);
  }
  if (!chips.length) return;

  const row = document.createElement("div");
  row.classList.add(DIALOG_ROW);
  const hint = document.createElement("p");
  hint.classList.add("hint");
  hint.textContent = game.i18n.localize(`${I18N}.Advantage.DialogHint`);
  row.append(...chips, hint);

  const buttons = element.querySelector(".dialog-buttons, [data-application-part='buttons']");
  if (buttons) buttons.before(row);
  else (element.querySelector(".window-content") ?? element).append(row);
}

/**
 * Turn one reason (or the automatic failure) off or on in the dialog.
 * app.config is the dialog's own copy of the roll settings: it builds the
 * final rolls from it when a button is clicked, so the change carries
 * through to the roll and the card.
 */
function toggleReason(app, index) {
  const { ADV_MODE } = CONFIG.Dice.D20Roll;
  for (const roll of app.config?.rolls ?? []) {
    const data = roll.options?.[MODULE_ID];
    if (!data) continue;
    const item = index === "autoFail" ? data.autoFail : data.reasons?.[index];
    if (!item) continue;
    item.off = !item.off;
    applyReasons(roll.options);
    // dnd5e already turned advantage/disadvantage into advantageMode before
    // the dialog opened, and the highlighted button reads advantageMode.
    const advantage = roll.options.advantage || app.config.advantage;
    const disadvantage = roll.options.disadvantage || app.config.disadvantage;
    roll.options.advantageMode = advantage && !disadvantage ? ADV_MODE.ADVANTAGE
      : disadvantage && !advantage ? ADV_MODE.DISADVANTAGE : ADV_MODE.NORMAL;
  }
  // rebuild() remakes the rolls and keeps what was typed in the dialog, but
  // only redraws the formulas. The buttons part is redrawn so the button
  // dnd5e picks as the default (autofocus) follows the change.
  app.rebuild?.();
  Promise.resolve(app.render({ parts: ["buttons"] })).then(() => {
    app.element?.querySelector(".dialog-buttons [autofocus]")?.focus();
  }).catch(() => {});
}

/** Start the advantage engine. Called from main.js during "init". */
export function initAdvantage() {
  Hooks.on("dnd5e.preRollD20TestV2", (config, dialog, message) => {
    try {
      onPreRoll(config, dialog, message);
    } catch (err) {
      console.error(`${MODULE_ID} | advantage reasons failed`, err);
    }
  });
  Hooks.on("dnd5e.postD20TestRollConfiguration", rolls => {
    try {
      onPostConfiguration(rolls);
    } catch (err) {
      console.error(`${MODULE_ID} | automatic save failure failed`, err);
    }
  });
  Hooks.on("dnd5e.rollAttackV2", rolls => {
    onRollAttack(rolls).catch(err => console.error(`${MODULE_ID} | using up Sap or Vex failed`, err));
  });
  Hooks.on("renderD20RollConfigurationDialog", (app, html) => {
    try {
      onRenderDialog(app, html);
    } catch (err) {
      console.error(`${MODULE_ID} | roll dialog chips failed`, err);
    }
  });
}
