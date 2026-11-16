import { MODULE_ID, I18N } from "../../constants.js";
import { aimedAt } from "../marks.js";
import { isAttackMessage, addUsedEntry } from "../rolls.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

// 0.9.10: Steady Aim and Studied Attacks place a mark the next attack reads (How and Why 7v).

function ruleOn(key) {
  return new Set(game.settings.get(MODULE_ID, "conditionRules") ?? []).has(key);
}

/** The actor's item for this identifier, skipping dnd5e's cached copies. */
function featureOf(actor, identifier) {
  const items = actor?.identifiedItems?.get(identifier) ?? actor?.items?.filter(item => item.system?.identifier === identifier) ?? [];
  return [...items].find(item => !item.getFlag?.("dnd5e", "cachedFor")) ?? null;
}

/** Until the end of the actor's current turn: no duration left, ended by its own turnEnd. */
function untilEndOfTurn(actor) {
  const { start } = untilYourNextTurn(actor, "turnStart");
  return { start, duration: { value: 0, units: "turns", expiry: "turnEnd" } };
}

/** dnd5e.postUseActivity: Steady Aim's activity only posts a card, so the effect is ours. */
async function onUseActivity(activity) {
  const item = activity?.item;
  const actor = item?.actor;
  if (item?.system?.identifier !== "steady-aim" || !actor?.isOwner || !ruleOn("steadyAim")) return;
  const { start, duration } = untilEndOfTurn(actor);
  const old = actor.effects.filter(effect => effect.getFlag(MODULE_ID, "aimed") === "steadyAim").map(effect => effect.id);
  if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
  await ActiveEffect.implementation.create({
    name: item.name,
    img: item.img,
    description: game.i18n.format(`${I18N}.Aimed.Effect.steadyAim`, { feature: item.name }),
    start,
    duration,
    // Speed 0: dnd5e multiplies every speed by this
    system: {
      origin: { activity: activity.uuid },
      changes: [{ key: "system.attributes.movement.multiplier", type: "override", value: "0" }]
    },
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON?.ALWAYS,
    flags: { [MODULE_ID]: { aimed: "steadyAim" } }
  }, { parent: actor });
}

/** dnd5e's own hit test (AttackMessageData#evaluatedTargets). */
function missed(roll) {
  const ac = roll?.options?.target;
  if (!Number.isFinite(ac) || roll.isCritical) return false;
  return roll.total < ac || roll.isFumble === true;
}

/** The one targeted creature, or null. */
function oneTarget() {
  const targets = [...(game.user.targets ?? [])].map(token => token.document).filter(Boolean);
  return targets.length === 1 ? targets[0] : null;
}

/** A player who can't see hit or miss (dnd5e's Attack Roll Visibility "none"). */
export function resultsHidden() {
  // Setting studiedAutomatic: the table accepts that the mark shows a miss
  if (game.user?.isGM || game.settings.get(MODULE_ID, "studiedAutomatic")) return false;
  try {
    return game.settings.get("dnd5e", "attackRollVisibility") === "none";
  } catch {
    return false;
  }
}

/** Mark `target` (a token uuid, name and actor uuid) for the fighter's next attack, until the end of their next turn. */
async function placeStudied(actor, item, target) {
  // One mark per creature: a new miss restarts it
  const old = actor.effects.filter(effect => effect.getFlag(MODULE_ID, "aimed") === "studiedAttacks"
    && aimedAt(effect, { uuid: target.uuid, actor: { uuid: target.actor } })).map(effect => effect.id);
  if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
  const { start, duration } = untilYourNextTurn(actor, "turnEnd");
  await ActiveEffect.implementation.create({
    name: `${item.name}: ${target.name}`,
    img: item.img,
    description: game.i18n.format(`${I18N}.Aimed.Effect.studiedAttacks`, { feature: item.name, target: target.name }),
    start,
    duration,
    system: { origin: { item: item.uuid } },
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON?.ALWAYS,
    flags: { [MODULE_ID]: { aimed: "studiedAttacks", target: target.uuid, targetActor: target.actor } }
  }, { parent: actor });
}

/**
 * dnd5e.rollAttackV2, after the used marks are gone: a fighter with Studied Attacks
 * who missed a known AC gets Advantage on the next attack against that creature.
 * A player who can't see hit or miss gets the studiedAttacks button instead.
 */
export async function onStudiedRoll(rolls, actor) {
  if (!ruleOn("studiedAttacks") || !actor?.isOwner || resultsHidden()) return;
  const item = featureOf(actor, "studied-attacks");
  const target = oneTarget();
  if (!item || !target?.actor || target.actor === actor || !missed(rolls?.[0])) return;
  await placeStudied(actor, item, { uuid: target.uuid, name: target.name, actor: target.actor.uuid });
}

/** The attack's one target from the message, if it isn't the attacker. */
function messageTarget(message, actor) {
  const targets = message.system?.targets ?? [];
  const target = targets.length === 1 ? targets[0] : null;
  if (!target?.token || !target.actor || target.actor === actor.uuid) return null;
  return { uuid: target.token, name: target.name ?? "", actor: target.actor };
}

/**
 * A button under every attack against one creature, hit or miss, while the
 * player can't see the result. The player clicks it once the GM says it missed.
 */
export const studiedAttacks = {
  id: "studiedAttacks",
  rollType: "d20",
  rules: ["modern", "legacy"],
  oncePerRoll: true,

  enabled() {
    return ruleOn("studiedAttacks");
  },

  findSource(actor, { message }) {
    if (!resultsHidden() || !isAttackMessage(message) || !messageTarget(message, actor)) return null;
    const item = featureOf(actor, "studied-attacks");
    if (!item) return null;
    return {
      uuid: item.uuid,
      name: item.name,
      img: item.img,
      label: game.i18n.format(`${I18N}.Aimed.Studied.Button`, { name: escape(item.name), target: escape(messageTarget(message, actor).name) })
    };
  },

  async use({ message, actor, source }) {
    const item = featureOf(actor, "studied-attacks");
    const target = messageTarget(message, actor);
    if (!item || !target) return;
    await placeStudied(actor, item, target);
    await addUsedEntry(message, { id: this.id, name: source.name, img: source.img, text: target.name, target: target.name });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Aimed.Studied.Used`, { name: escape(entry.name), target: escape(entry.target ?? "") });
  }
};

function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}

/** Called from main.js during "init". */
export function initAimedAttacks() {
  Hooks.on("dnd5e.postUseActivity", activity => {
    onUseActivity(activity).catch(err => console.error(`${MODULE_ID} | placing Steady Aim failed`, err));
  });
}
