import { MODULE_ID, I18N } from "../../constants.js";
import { addRollToMessage, addUsedEntry } from "../rolls.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { tokenDocument } from "../distance.js";
import { sneakAttackFor, rollSneakDice, usedThisTurn, markSneakAttackUsed, damageTypeLabel } from "./sneak-attack.js";

/**
 * CUNNING STRIKE (rogue, 2024 rules)
 *
 * When a rogue deals Sneak Attack damage they can give up some of its d6s
 * for an effect: one effect from level 5, two from level 11 (Improved
 * Cunning Strike), and more options from level 14 (Devious Strikes).
 *
 * The Player's Handbook items already hold each effect as its own activity:
 * a save activity with the right ability, a DC of 8 + Dex + proficiency, and
 * an Active Effect for the condition. Only the dice cost is missing from the
 * data, so it is listed below.
 *
 * The button sits next to Sneak Attack under a qualifying damage roll.
 * Clicking it asks which effects to use, rolls the smaller Sneak Attack, and
 * then for each effect either posts the activity's own dnd5e card (save
 * button and effect tray for the GM) or, with the "roll saves automatically"
 * setting on, asks the GM's browser to roll the target's save and apply the
 * condition on a failure.
 */

/**
 * Every Cunning Strike effect. `item` is the dnd5e identifier of the feature
 * that grants it, `activity` the activity's name on that item, `cost` the
 * number of Sneak Attack dice it uses up.
 */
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

  enabled() {
    return game.settings.get(MODULE_ID, "cunningStrikeEnabled");
  },

  /** The character's Cunning Strike feature, if Sneak Attack fits this roll and some effect is affordable. */
  findSource(actor, { message }) {
    const sneak = sneakAttackFor(actor, message);
    if (!sneak) return null;
    const feature = actor.identifiedItems?.get("cunning-strike")?.first();
    if (!feature) return null;

    const { number } = parseDice(sneak.formula);
    if (!availableStrikes(actor).some(strike => strike.usable && strike.cost <= number)) return null;

    return {
      uuid: feature.uuid,
      name: feature.name,
      img: feature.img,
      label: game.i18n.format(`${I18N}.CunningStrike.Use`, { name: feature.name, formula: sneak.formula, max: maxStrikes(actor) })
    };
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
    if (!chosen) return; // closed or cancelled

    // The dice are removed before rolling, as the rules say.
    const cost = chosen.reduce((total, strike) => total + strike.cost, 0);
    const left = number - cost;
    const names = chosen.map(strike => strike.activityDoc.name);
    const entry = {
      id: this.id,
      name: feature.name,
      img: feature.img,
      strikes: names
    };

    if (left > 0) {
      const roll = await rollSneakDice(actor, message, rollIndex, `${left}d${faces}`);
      Object.assign(entry, { text: `+${roll.total}`, formula: roll.formula, result: roll.total, type: roll.options.type });
      await addRollToMessage(message, roll, entry);
    } else {
      // Knock Out at level 14 can cost every die: no damage roll, only the effect.
      Object.assign(entry, { text: names.join(", "), formula: "", result: 0 });
      await addUsedEntry(message, entry);
    }
    await markSneakAttackUsed(actor);

    // "The effect occurs immediately after the attack's damage is dealt."
    for (const strike of chosen) await startStrike(strike, actor, message);
  },

  usedTooltip(entry) {
    const strikes = (entry.strikes ?? []).join(", ");
    if (!entry.formula) return game.i18n.format(`${I18N}.CunningStrike.UsedNoDamage`, { name: entry.name, strikes });
    return game.i18n.format(`${I18N}.CunningStrike.Used`, {
      name: entry.name,
      formula: entry.formula,
      result: entry.result,
      type: damageTypeLabel(entry.type),
      strikes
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

/**
 * The effects this actor has, each with its activity and whether it can be
 * used right now (Poison needs a Poisoner's Kit).
 */
function availableStrikes(actor) {
  const hasKit = actor.items.some(item => item.type === "tool" && /poisoner/i.test(item.identifier ?? item.name));
  const list = [];
  for (const strike of STRIKES) {
    const item = actor.identifiedItems?.get(strike.item)?.first();
    const activityDoc = item?.system.activities?.find(a => a.name?.toLowerCase() === strike.activity.toLowerCase());
    if (!activityDoc) continue;
    const usable = !strike.needsKit || hasKit;
    list.push({ ...strike, activityDoc, usable });
  }
  return list;
}

/**
 * Ask which effects to use. Choices that cost too much, or would go past the
 * one-or-two limit, are greyed out as boxes are ticked.
 * @returns {Promise<object[]|null>}  The chosen strikes, or null if closed.
 */
async function pickStrikes(feature, strikes, dice, max) {
  const { DialogV2 } = foundry.applications.api;
  const rows = strikes.map(strike => {
    const label = game.i18n.localize(`${I18N}.CunningStrike.Effects.${strike.key}`);
    const reason = strike.usable ? "" : ` (${game.i18n.localize(`${I18N}.CunningStrike.NeedsKit`)})`;
    return `<label class="crowleys-qol-strike">
      <input type="checkbox" name="strike" value="${strike.key}" data-cost="${strike.cost}" ${strike.usable ? "" : "disabled data-locked"}>
      <span>${strike.activityDoc.name}: ${label}${reason}</span>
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

  // Checked again here in case the dialog was changed by hand.
  const chosen = strikes.filter(strike => strike.usable && keys.includes(strike.key));
  const cost = chosen.reduce((total, strike) => total + strike.cost, 0);
  if (chosen.length > max || cost > dice) return null;
  return chosen;
}

/**
 * Start one effect. Withdraw (no save) and every effect in the default mode
 * post the activity's own dnd5e card. In automatic mode, effects with a save
 * go to the GM's browser instead, which rolls each target's save and applies
 * the condition on a failure.
 */
async function startStrike(strike, actor, message) {
  const activity = strike.activityDoc;
  const auto = game.settings.get(MODULE_ID, "cunningStrikeAutoSaves");

  if (auto && activity.type === "save") {
    const targets = targetUuids(message);
    if (targets.length) {
      const sent = await askGM("cunningStrikeSave", {
        actorUuid: actor.uuid,
        activityUuid: activity.uuid,
        strike: strike.key,
        targets
      });
      if (sent) return;
    } else {
      ui.notifications.info(game.i18n.format(`${I18N}.CunningStrike.NoTarget`, { name: activity.name }));
    }
  }

  // Using the activity spends nothing: these have no uses or consumption.
  await activity.use({ consume: false }, { configure: false }, {});
}

/**
 * Who the strike hits: the tokens this user targets now, or the targets
 * dnd5e saved on the damage roll when it was made.
 * @returns {string[]}  Token or actor UUIDs.
 */
function targetUuids(message) {
  const current = [...(game.user.targets ?? [])].map(token => token.document?.uuid).filter(Boolean);
  if (current.length) return current;
  // dnd5e 6 saves targets as { token, actor, name, ac } descriptors; `token` is the token uuid.
  return (message.system?.targets ?? []).map(target => tokenDocument(target.token)?.uuid).filter(Boolean);
}

/* -------------------------------------------- */
/*  GM side of automatic saves                  */
/* -------------------------------------------- */

/**
 * Runs in the active GM's browser. Nothing in the request is trusted: the
 * GM side checks the user owns the rogue, the activity is that rogue's own
 * Cunning Strike save, and reads the DC and ability from the activity itself.
 */
registerSocketHandler("cunningStrikeSave", async ({ actorUuid, activityUuid, strike, targets }, user) => {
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

    // Trip only works on Large or smaller creatures.
    if (definition.maxSize && sizeAbove(target, definition.maxSize)) {
      ui.notifications.info(game.i18n.format(`${I18N}.CunningStrike.TooBig`, { name: activity.name, target: target.name }));
      continue;
    }

    const rolls = await target.rollSavingThrow({ ability, target: dc }, { configure: false }, {});
    const roll = rolls?.[0];
    if (!roll || roll.total >= dc) continue;
    for (const profile of activity.applicableEffects ?? []) {
      const effect = profile.effect ?? activity.item.effects.get(profile._id);
      if (effect) await applyEffect(effect, target, activity);
    }
  }
});

/** Is this creature bigger than `size` (a dnd5e size key like "lg")? */
function sizeAbove(actor, size) {
  const order = Object.keys(CONFIG.DND5E.actorSizes ?? {});
  const mine = order.indexOf(actor.system.traits?.size);
  const limit = order.indexOf(size);
  return mine !== -1 && limit !== -1 && mine > limit;
}

/**
 * Copy a strike's Active Effect onto the target, the way dnd5e's own effect
 * tray does: remember where it came from, and switch an earlier copy back
 * on instead of adding a second one.
 */
async function applyEffect(effect, target, activity) {
  const existing = target.effects.find(e => e._stats?.duplicateSource === effect.uuid);
  if (existing) {
    await existing.update({ disabled: false });
    return;
  }
  const data = effect.toObject();
  delete data._id;
  data.disabled = false;
  data.transfer = false;
  data.origin = activity.uuid;
  foundry.utils.setProperty(data, "_stats.duplicateSource", effect.uuid);
  foundry.utils.setProperty(data, "system.origin.activity", activity.uuid);
  await ActiveEffect.implementation.create(data, { parent: target });
}
