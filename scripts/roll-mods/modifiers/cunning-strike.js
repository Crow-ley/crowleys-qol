import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { addRollToMessage, addUsedEntry, rulesVersion, sourceOf } from "../rolls.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { tokenDocument, userTargets } from "../distance.js";
import { damageTypeLabel, sizeAbove } from "../damage-bonus.js";
import { profileEffect } from "../items.js";
import { sneakAttackFor, rollSneakDice, usedThisTurn, markSneakAttackUsed } from "./sneak-attack.js";

// Cunning Strike (rogue, 2024): give up Sneak Attack d6s for effects. The PHB items hold each effect
// as its own activity, found by name. The click asks which, rolls the smaller Sneak Attack, then
// posts each activity's card or, with cunningStrikeAutoSaves, has the GM roll the saves.

/** `item` is the granting feature's identifier, `activity` the activity's name, `cost` the dice it uses up. */
const STRIKES = [
  { key: "poison", item: "cunning-strike", activity: "Poison", cost: 1, needsKit: true },
  { key: "trip", item: "cunning-strike", activity: "Trip", cost: 1, maxSize: "lg" },
  { key: "withdraw", item: "cunning-strike", activity: "Withdraw", cost: 1 },
  { key: "daze", item: "devious-strikes", activity: "Daze", cost: 2 },
  { key: "knockOut", item: "devious-strikes", activity: "Knock Out", cost: 6 },
  { key: "obscure", item: "devious-strikes", activity: "Obscure", cost: 3 }
];

export const cunningStrike = {
  id: "cunningStrike",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("cunningStrikeEnabled"),

  findSource(actor, { message }) {
    const sneak = sneakAttackFor(actor, message);
    if (!sneak) return null;
    const feature = actor.identifiedItems?.get("cunning-strike")?.first();
    if (!feature) return null;

    const { number } = parseDice(sneak.formula);
    if (!availableStrikes(actor).some(strike => strike.usable && strike.cost <= number)) return null;
    return sourceOf(feature, game.i18n.format(`${I18N}.CunningStrike.Use`, { name: feature.name, formula: sneak.formula, max: maxStrikes(actor) }));
  },

  /** Pick effects, roll the smaller Sneak Attack, then start each effect. */
  async use({ message, rollIndex, actor, source: feature }) {
    const sneak = sneakAttackFor(actor, message);
    if (!sneak) {
      if (usedThisTurn(actor)) ui.notifications.warn(game.i18n.format(`${I18N}.SneakAttack.AlreadyUsed`, { name: feature.name }));
      return;
    }

    const { number, faces } = parseDice(sneak.formula);
    const chosen = await pickStrikes(feature, availableStrikes(actor), number, maxStrikes(actor));
    if (!chosen) return;

    // The dice are removed before rolling, as the rules say
    const left = number - chosen.reduce((total, strike) => total + strike.cost, 0);
    const names = chosen.map(strike => strike.activityDoc.name);
    const entry = { id: this.id, name: feature.name, img: feature.img, strikes: names };

    if (left > 0) {
      const roll = await rollSneakDice(actor, message, rollIndex, `${left}d${faces}`);
      Object.assign(entry, { text: `+${roll.total}`, formula: roll.formula, result: roll.total, type: roll.options.type });
      await addRollToMessage(message, roll, entry);
    } else {
      // Knock Out can cost every die: no damage roll, only the effect
      Object.assign(entry, { text: names.join(", "), formula: "", result: 0 });
      await addUsedEntry(message, entry);
    }
    await markSneakAttackUsed(actor);

    for (const strike of chosen) await startStrike(strike, actor, message);
  },

  usedTooltip(entry) {
    const strikes = (entry.strikes ?? []).join(", ");
    if (!entry.formula) return game.i18n.format(`${I18N}.CunningStrike.UsedNoDamage`, { name: entry.name, strikes });
    return game.i18n.format(`${I18N}.CunningStrike.Used`, {
      name: entry.name, formula: entry.formula, result: entry.result, type: damageTypeLabel(entry.type), strikes
    });
  }
};

/** "3d6" into { number: 3, faces: 6 }. */
function parseDice(formula) {
  const match = String(formula).match(/^(\d+)d(\d+)$/);
  return { number: Number(match?.[1] ?? 0), faces: Number(match?.[2] ?? 6) };
}

/** One effect from level 5, two with Improved Cunning Strike. */
function maxStrikes(actor) {
  return actor.identifiedItems?.get("improved-cunning-strike")?.size ? 2 : 1;
}

/** The effects this actor has, each with its activity and whether it is usable now (Poison needs a Poisoner's Kit). */
function availableStrikes(actor) {
  const hasKit = actor.items.some(item => item.type === "tool" && /poisoner/i.test(item.identifier ?? item.name));
  const list = [];
  for (const strike of STRIKES) {
    const item = actor.identifiedItems?.get(strike.item)?.first();
    const activityDoc = item?.system.activities?.find(a => a.name?.toLowerCase() === strike.activity.toLowerCase());
    if (activityDoc) list.push({ ...strike, activityDoc, usable: !strike.needsKit || hasKit });
  }
  return list;
}

/** Ask which effects to use. Boxes that cost too much or pass the limit grey out. Null if closed. */
async function pickStrikes(feature, strikes, dice, max) {
  const { DialogV2 } = foundry.applications.api;
  const rows = strikes.map(strike => {
    const label = game.i18n.localize(`${I18N}.CunningStrike.Effects.${strike.key}`);
    const reason = strike.usable ? "" : ` (${game.i18n.localize(`${I18N}.CunningStrike.NeedsKit`)})`;
    return `<label class="crowleys-qol-strike">
      <input type="checkbox" name="strike" value="${strike.key}" data-cost="${strike.cost}" ${strike.usable ? "" : "disabled data-locked"}>
      <span>${escape(strike.activityDoc.name)}: ${label}${reason}</span>
      <span class="crowleys-qol-strike-cost">${strike.cost}d6</span>
    </label>`;
  }).join("");
  const content = `<p>${game.i18n.format(`${I18N}.CunningStrike.Pick`, { max })}</p>
    <div class="crowleys-qol-strikes">${rows}</div>
    <p class="crowleys-qol-strike-left" data-dice="${dice}"></p>`;

  const keys = await DialogV2.wait({
    window: { title: feature.name, icon: "fa-solid fa-mask" },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog.element ?? event?.target?.element;
      const boxes = [...root.querySelectorAll('input[name="strike"]')];
      const left = root.querySelector(".crowleys-qol-strike-left");
      const update = () => {
        const ticked = boxes.filter(box => box.checked);
        const spent = ticked.reduce((total, box) => total + Number(box.dataset.cost), 0);
        for (const box of boxes) {
          if (box.checked || box.hasAttribute("data-locked")) continue;
          box.disabled = ticked.length >= max || spent + Number(box.dataset.cost) > dice;
        }
        left.textContent = game.i18n.format(`${I18N}.CunningStrike.Left`, { formula: `${dice - spent}d6` });
      };
      boxes.forEach(box => box.addEventListener("change", update));
      update();
    },
    buttons: [
      {
        action: "strike",
        label: game.i18n.localize(`${I18N}.CunningStrike.Confirm`),
        icon: "fa-solid fa-mask",
        default: true,
        callback: (event, button) => [...button.form.querySelectorAll('input[name="strike"]:checked')].map(box => box.value)
      },
      { action: "cancel", label: game.i18n.localize(`${I18N}.CunningStrike.Cancel`) }
    ]
  });
  if (!Array.isArray(keys)) return null;

  // Checked again in case the dialog was changed by hand
  const chosen = strikes.filter(strike => strike.usable && keys.includes(strike.key));
  const cost = chosen.reduce((total, strike) => total + strike.cost, 0);
  if (chosen.length > max || cost > dice) return null;
  return chosen;
}

/** Start one effect: the GM rolls the saves in automatic mode, otherwise the activity's own card is posted. */
async function startStrike(strike, actor, message) {
  const activity = strike.activityDoc;
  if (setting("cunningStrikeAutoSaves") && activity.type === "save") {
    const targets = targetUuids(message);
    if (targets.length) {
      const sent = await askGM("cunningStrikeSave", {
        actorUuid: actor.uuid, activityUuid: activity.uuid, strike: strike.key, targets
      });
      if (sent) return;
    } else {
      ui.notifications.info(game.i18n.format(`${I18N}.CunningStrike.NoTarget`, { name: activity.name }));
    }
  }
  // These activities have no uses or consumption, so nothing is spent
  await activity.use({ consume: false }, { configure: false }, {});
}

/** Who the strike hits: the tokens this user targets now, else the targets saved on the damage roll. */
function targetUuids(message) {
  const current = userTargets().map(token => token.uuid);
  if (current.length) return current;
  return (message.system?.targets ?? []).map(target => tokenDocument(target.token)?.uuid).filter(Boolean);
}

/* -------------------------------------------- */
/*  GM side of automatic saves                  */
/* -------------------------------------------- */

/** The user must own the rogue and the activity must be that rogue's own. The DC and ability come from the activity. */
registerSocketHandler("cunningStrikeSave", async ({ actorUuid, activityUuid, strike, targets }, user) => {
  if (!setting("cunningStrikeAutoSaves") || !setting("cunningStrikeEnabled") || rulesVersion() !== "modern") return false;
  const actor = await fromUuid(actorUuid);
  if (!actor?.testUserPermission?.(user, "OWNER")) return;
  const activity = await fromUuid(activityUuid);
  if (activity?.type !== "save" || activity.actor !== actor) return;
  const definition = STRIKES.find(entry => entry.key === strike);
  if (!definition || !["cunning-strike", "devious-strikes"].includes(activity.item?.identifier)) return;

  const ability = activity.save.ability?.first?.() ?? [...(activity.save.ability ?? [])][0];
  const dc = activity.save.dc.value;
  if (!ability || !Number.isFinite(dc)) return;

  for (const uuid of (targets ?? []).slice(0, 10)) {
    const document = await fromUuid(uuid);
    const target = document?.actor ?? document;
    if (!(target instanceof Actor)) continue;

    // Trip only works on Large or smaller creatures
    if (definition.maxSize && sizeAbove(target, definition.maxSize)) {
      ui.notifications.info(game.i18n.format(`${I18N}.CunningStrike.TooBig`, { name: activity.name, target: target.name }));
      continue;
    }

    const rolls = await target.rollSavingThrow({ ability, target: dc }, { configure: false }, {});
    const roll = rolls?.[0];
    if (!roll || roll.total >= dc) continue;
    for (const profile of activity.applicableEffects ?? []) {
      // PHB 3.0.0 points Poison, Trip, Knock Out and Obscure at compendium effects
      const effect = await profileEffect(profile, activity.item);
      if (effect) await applyEffect(effect, target, activity);
    }
  }
});

/** A condition with no duration shows on the token like one toggled from the token HUD (PHB 3.0.0's compendium ones don't). */
export function iconFor(effect) {
  const { CONDITIONAL, ALWAYS } = CONST.ACTIVE_EFFECT_SHOW_ICON;
  return effect.statuses?.size && effect.showIcon === CONDITIONAL && !effect.isTemporary ? ALWAYS : effect.showIcon;
}

/** Copy a strike's effect onto the target as dnd5e's effect tray does, or switch an earlier copy back on. */
async function applyEffect(effect, target, activity) {
  // A compendium effect is recorded as compendiumSource, like shield.js does
  const sourceKey = effect.inCompendium ? "compendiumSource" : "duplicateSource";
  const existing = target.effects.find(e => e._stats?.[sourceKey] === effect.uuid);
  if (existing) {
    await existing.update({ disabled: false, showIcon: iconFor(effect) });
    return;
  }
  const data = effect.toObject();
  delete data._id;
  data.disabled = false;
  data.transfer = false;
  data.showIcon = iconFor(effect);
  data.origin = activity.uuid;
  foundry.utils.setProperty(data, `_stats.${sourceKey}`, effect.uuid);
  foundry.utils.setProperty(data, "system.origin.activity", activity.uuid);
  await ActiveEffect.implementation.create(data, { parent: target });
}
