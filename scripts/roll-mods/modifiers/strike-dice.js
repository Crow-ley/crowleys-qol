import { MODULE_ID, I18N } from "../../constants.js";
import { isDamageMessage, addRollToMessage } from "../rolls.js";
import { changeSpent } from "../items.js";
import {
  rollExtraDamage, weaponOf, isAttackDamage, knownMiss, damageTargets,
  usedThisTurn, markUsedThisTurn, currentTurnKey
} from "../damage-bonus.js";

/**
 * STRIKE DICE (2024 rules, 0.9.14)
 *
 * Divine Strike (cleric), Primal Strike (druid), Dreadful Strikes (Fey
 * Wanderer ranger) and Dread Ambusher (Gloom Stalker ranger). Each adds a
 * scale value of dice to a weapon hit, once per turn. The Player's Handbook
 * gives each its own damage activity, which posts a separate card. These
 * buttons put the dice into the hit's own roll instead, so a Critical Hit
 * doubles them, and track once per turn.
 *
 * Dreadful Strikes is once per turn for each target. Dread Ambusher spends a
 * use of its activity.
 */

const DEFINITIONS = [
  {
    id: "divineStrike", setting: "divineStrikeEnabled", icon: "fa-cross",
    identifier: "blessed-strikes-divine-strike", scale: "scale.cleric.divine-strike",
    types: ["necrotic", "radiant"], flag: "divineStrikeTurn", hit: weaponHit
  },
  {
    id: "primalStrike", setting: "primalStrikeEnabled", icon: "fa-bolt",
    identifier: "elemental-fury-primal-strike", scale: "scale.druid.elemental-fury",
    types: ["cold", "fire", "lightning", "thunder"], flag: "primalStrikeTurn", hit: attackHit
  },
  {
    id: "dreadfulStrikes", setting: "dreadfulStrikesEnabled", icon: "fa-ghost",
    identifier: "dreadful-strikes", scale: "scale.fey.dreadful-strike",
    types: ["psychic"], flag: "dreadfulStrikesTurn", hit: weaponHit, perTarget: true
  },
  {
    id: "dreadAmbusher", setting: "dreadAmbusherEnabled", icon: "fa-moon",
    identifier: "dread-ambusher", scale: "scale.gloom.dreadful-strike",
    types: ["psychic"], flag: "dreadAmbusherTurn", hit: weaponHit, spends: true
  }
];

/** A weapon hit. */
function weaponHit(message) {
  return !!weaponOf(message);
}

/** A weapon or Wild Shape form hit: any attack that isn't a spell. */
function attackHit(message) {
  return !!weaponOf(message) || (isAttackDamage(message) && message.getAssociatedItem?.()?.type !== "spell");
}

/** The actor's item with this identifier, skipping dnd5e's cached copies. */
function featureItem(actor, identifier) {
  const items = actor?.identifiedItems?.get(identifier) ?? actor?.items?.filter(item => item.system?.identifier === identifier) ?? [];
  return [...items].find(item => !item.getFlag?.("dnd5e", "cachedFor")) ?? null;
}

/** The scale value's dice like "1d8", or "" when the actor has none yet. */
function scaleDice(actor, path) {
  const value = foundry.utils.getProperty(actor.getRollData(), path);
  const formula = String(value?.formula ?? value ?? "");
  return /^\d*d\d+$/.test(formula) ? formula : "";
}

/** Dread Ambusher's activity and whoever holds its uses (the activity, else the item). */
function useHolder(feature) {
  const activity = [...(feature.system.activities ?? [])]
    .find(each => each.consumption?.targets?.some(target => target.type === "activityUses"));
  if (!activity) return null;
  return activity.uses?.max ? { holder: activity, uses: activity.uses } : { holder: feature, uses: feature.system.uses };
}

function spendUse({ holder, uses }) {
  if (holder.documentName === "Item") return changeSpent(holder, 1);
  return holder.update({ "uses.spent": (uses.spent ?? 0) + 1 });
}

/* Dreadful Strikes: the targets already hit this turn */

function targetIds(message) {
  const ids = damageTargets(message).map(target => target.uuid);
  return ids.length ? ids : ["none"];
}

function usedTargets(actor, flag) {
  const key = currentTurnKey(actor);
  const saved = actor.getFlag(MODULE_ID, flag);
  return key && saved?.turn === key ? saved.targets ?? [] : [];
}

async function markTargets(actor, flag, ids) {
  const key = currentTurnKey(actor);
  if (key) await actor.setFlag(MODULE_ID, flag, { turn: key, targets: [...usedTargets(actor, flag), ...ids] });
}

/** Has this strike no use left this turn for this hit? */
function spentThisTurn(def, actor, message) {
  if (def.perTarget) return targetIds(message).every(id => usedTargets(actor, def.flag).includes(id));
  return usedThisTurn(actor, def.flag);
}

/** Ask which damage type, with the last pick first. Returns the type, or null. */
async function pickType(def, actor, name, dice) {
  const last = actor.getFlag(MODULE_ID, `${def.id}Type`);
  const types = [...def.types].sort((a, b) => (b === last) - (a === last));
  const { DialogV2 } = foundry.applications.api;
  const type = await DialogV2.wait({
    window: { title: name, icon: `fa-solid ${def.icon}` },
    content: `<p>${game.i18n.format(`${I18N}.StrikeDice.Pick`, { name, dice })}</p>`,
    rejectClose: false,
    buttons: [
      ...types.map((key, index) => ({
        action: key,
        label: game.i18n.localize(CONFIG.DND5E.damageTypes?.[key]?.label ?? key),
        default: index === 0,
        callback: () => key
      })),
      { action: "cancel", label: game.i18n.localize(`${I18N}.CunningStrike.Cancel`), callback: () => null }
    ]
  });
  if (type) await actor.setFlag(MODULE_ID, `${def.id}Type`, type);
  return type;
}

function make(def) {
  const name = () => game.i18n.localize(`${I18N}.StrikeDice.${def.id}.Name`);
  return {
    id: def.id,
    rollType: "damage",
    rules: ["modern"],
    oncePerRoll: true,

    enabled() {
      return game.settings.get(MODULE_ID, def.setting);
    },

    findSource(actor, { message }) {
      if (!isDamageMessage(message) || !def.hit(message) || knownMiss(message)) return null;
      const feature = featureItem(actor, def.identifier);
      if (!feature || !scaleDice(actor, def.scale) || spentThisTurn(def, actor, message)) return null;
      if (def.spends) {
        const found = useHolder(feature);
        if (!(found?.uses?.value > 0)) return null;
      }
      return {
        uuid: feature.uuid,
        name: name(),
        img: feature.img,
        label: game.i18n.format(`${I18N}.StrikeDice.Use`, { name: name(), dice: scaleDice(actor, def.scale) })
      };
    },

    async use({ message, rollIndex, actor, source: feature }) {
      if (spentThisTurn(def, actor, message)) {
        ui.notifications.warn(game.i18n.format(`${I18N}.StrikeDice.AlreadyUsed`, { name: name() }));
        return;
      }
      const dice = scaleDice(actor, def.scale);
      if (!dice) return;
      const holder = def.spends ? useHolder(feature) : null;
      if (def.spends && !(holder?.uses?.value > 0)) {
        ui.notifications.warn(game.i18n.format(`${I18N}.StrikeDice.NoUses`, { name: name() }));
        return;
      }
      const type = def.types.length > 1 ? await pickType(def, actor, name(), dice) : def.types[0];
      if (!type) return; // closed or cancelled

      const roll = await rollExtraDamage(actor, message, rollIndex, `@${def.scale}`, { type, flavor: name() });
      await addRollToMessage(message, roll, {
        id: this.id,
        name: name(),
        img: feature.img,
        text: `+${roll.total}`,
        formula: roll.formula,
        result: roll.total,
        type
      });

      // Spent after the roll is saved, so a failure never costs a use.
      if (holder) await spendUse(holder);
      if (def.perTarget) await markTargets(actor, def.flag, targetIds(message));
      else await markUsedThisTurn(actor, def.flag);
    },

    usedTooltip(entry) {
      return game.i18n.format(`${I18N}.StrikeDice.Used`, { name: entry.name, formula: entry.formula, result: entry.result });
    }
  };
}

export const [divineStrike, primalStrike, dreadfulStrikes, dreadAmbusher] = DEFINITIONS.map(make);
