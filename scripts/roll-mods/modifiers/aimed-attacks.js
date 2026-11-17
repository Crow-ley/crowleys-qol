import { MODULE_ID, I18N } from "../../constants.js";
import { setting, ruleOn, escape, guard } from "../../util.js";
import { aimedAt } from "../marks.js";
import { isAttackMessage, addUsedEntry, resultKnown, misses, sourceOf } from "../rolls.js";
import { oneTarget } from "../distance.js";
import { featureItem } from "../items.js";
import { untilYourNextTurn } from "./weapon-masteries.js";

// Steady Aim and Studied Attacks place a mark the next attack reads (How and Why 7v).

/** dnd5e.postUseActivity: Steady Aim's activity only posts a card, so the effect is ours. */
async function onUseActivity(activity) {
  const item = activity?.item;
  const actor = item?.actor;
  if (item?.system?.identifier !== "steady-aim" || !actor?.isOwner || !ruleOn("steadyAim")) return;
  const old = actor.effects.filter(effect => effect.getFlag(MODULE_ID, "aimed") === "steadyAim").map(effect => effect.id);
  if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
  await ActiveEffect.implementation.create({
    name: item.name,
    img: item.img,
    description: game.i18n.format(`${I18N}.Aimed.Effect.steadyAim`, { feature: escape(item.name) }),
    // Until the end of the actor's current turn: no duration left, ended by its own turnEnd
    start: untilYourNextTurn(actor, "turnStart").start,
    duration: { value: 0, units: "turns", expiry: "turnEnd" },
    // Speed 0: dnd5e multiplies every speed by this
    system: {
      origin: { activity: activity.uuid },
      changes: [{ key: "system.attributes.movement.multiplier", type: "override", value: "0" }]
    },
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    flags: { [MODULE_ID]: { aimed: "steadyAim" } }
  }, { parent: actor });
}

/** Did the roll miss a known AC? */
function missed(roll) {
  const ac = roll?.options?.target;
  return Number.isFinite(ac) && misses(roll, ac);
}

/**
 * A player who can't see hit or miss. With studiedAutomatic the table accepts that the mark shows
 * a miss, so nobody counts as hidden.
 */
export function resultsHidden() {
  return !resultKnown() && !setting("studiedAutomatic");
}

/** Mark `target` ({ uuid, name, actor }) for the fighter's next attack, until the end of their next turn. */
async function placeStudied(actor, item, target) {
  // One mark per creature: a new miss restarts it
  const old = actor.effects.filter(effect => effect.getFlag(MODULE_ID, "aimed") === "studiedAttacks"
    && aimedAt(effect, { uuid: target.uuid, actor: { uuid: target.actor } })).map(effect => effect.id);
  if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
  await ActiveEffect.implementation.create({
    name: `${item.name}: ${target.name}`,
    img: item.img,
    description: game.i18n.format(`${I18N}.Aimed.Effect.studiedAttacks`, { feature: escape(item.name), target: escape(target.name) }),
    ...untilYourNextTurn(actor, "turnEnd"),
    system: { origin: { item: item.uuid } },
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    flags: { [MODULE_ID]: { aimed: "studiedAttacks", target: target.uuid, targetActor: target.actor } }
  }, { parent: actor });
}

/**
 * dnd5e.rollAttackV2, after the used marks are gone: a fighter with Studied Attacks who missed a
 * known AC gets Advantage on the next attack against that creature. A player who can't see hit or
 * miss gets the studiedAttacks button.
 */
export async function onStudiedRoll(rolls, actor) {
  if (!ruleOn("studiedAttacks") || !actor?.isOwner || resultsHidden()) return;
  const item = featureItem(actor, "studied-attacks");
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

/** A button under every attack against one creature while the player can't see the result. Clicked once the GM says it missed. */
export const studiedAttacks = {
  id: "studiedAttacks",
  rollType: "d20",
  rules: ["modern", "legacy"],
  oncePerRoll: true,
  enabled: () => ruleOn("studiedAttacks"),

  findSource(actor, { message }) {
    if (!resultsHidden() || !isAttackMessage(message)) return null;
    const target = messageTarget(message, actor);
    const item = target ? featureItem(actor, "studied-attacks") : null;
    if (!item) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.Aimed.Studied.Button`, { name: escape(item.name), target: escape(target.name) }));
  },

  async use({ message, actor, source }) {
    const item = featureItem(actor, "studied-attacks");
    const target = messageTarget(message, actor);
    if (!item || !target) return;
    await placeStudied(actor, item, target);
    await addUsedEntry(message, { id: this.id, name: source.name, img: source.img, text: target.name, target: target.name });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.Aimed.Studied.Used`, { name: escape(entry.name), target: escape(entry.target) });
  }
};

/** Called from main.js during "init". */
export function initAimedAttacks() {
  Hooks.on("dnd5e.postUseActivity", guard("placing Steady Aim", onUseActivity));
}
