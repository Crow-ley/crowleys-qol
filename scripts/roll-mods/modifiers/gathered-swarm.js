import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, pickOption } from "../../util.js";
import { isDamageMessage, addRollToMessage, addUsedEntry, sourceOf } from "../rolls.js";
import { featureItem } from "../items.js";
import { knownMiss, struckToken, isAttackDamage, ownTurn, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";
import { describeTargets, speakerToken } from "../distance.js";
import { useQuietly, freeUse } from "../card-rolls.js";
import { COMPASS, moveToken } from "./weapon-masteries.js";
import { MOVE_ROWS, WAY_FLAG, pickWay, wayLabel } from "../save-moves.js";

// Gathered Swarm (Tasha's, Swarmkeeper 3; How and Why 7zzs): once on each of the ranger's turns, after a hit.

const TURN_FLAG = "gatheredSwarmTurn";
const ROW = MOVE_ROWS.find(row => row.key === "gatheredSwarm");
const SELF_ROW = { feet: 5, ways: Object.keys(COMPASS) };

function swarmItem(actor) {
  return featureItem(actor, "gathered-swarm");
}

function warnSwarm(key, name) {
  ui.notifications.warn(game.i18n.format(`${I18N}.GatheredSwarm.${key}`, { name }));
}

export const gatheredSwarm = {
  id: "gatheredSwarm",
  rollType: "damage",
  rules: ["modern", "legacy"],
  oncePerRoll: true,
  enabled: () => setting("gatheredSwarmEnabled"),

  findSource(actor, { message }) {
    const item = swarmItem(actor);
    if (!item || !isDamageMessage(message) || !isAttackDamage(message) || knownMiss(message)) return null;
    if (!ownTurn(actor) || usedThisTurn(actor, TURN_FLAG)) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.GatheredSwarm.Use`, { name: escape(item.name) }));
  },

  async use({ message, actor, source: item }) {
    if (usedThisTurn(actor, TURN_FLAG)) return warnSwarm("AlreadyUsed", item.name);
    const target = struckToken(message);
    const choice = await pickOption({
      title: item.name,
      icon: "fa-bugs",
      intro: escape(game.i18n.localize(`${I18N}.GatheredSwarm.Pick`)),
      options: ["damage", "push", "self"].map(value => ({ value, label: game.i18n.localize(`${I18N}.GatheredSwarm.Choice.${value}`) })),
      confirm: game.i18n.localize(`${I18N}.GatheredSwarm.Confirm`)
    });
    if (!choice) return;
    const entry = { id: this.id, name: item.name, img: item.img, choice, target: target?.name ?? "" };

    if (choice === "damage") {
      // The swarm's die isn't the attack's, so a Critical Hit doesn't double it (the item's activity says so too)
      const roll = await new CONFIG.Dice.DamageRoll("1d6", actor.getRollData(), { type: "piercing", types: ["piercing"] }).evaluate();
      await addRollToMessage(message, roll, { ...entry, text: `+${roll.total}`, total: roll.total });
    } else if (choice === "push") {
      if (!target) return warnSwarm("NeedTarget", item.name);
      const save = item.system.activities?.find(activity => activity.type === "save");
      if (!save) return;
      const way = await pickWay(ROW, item.name, target.name);
      if (!way) return;
      await useQuietly(save, freeUse(), {
        data: { system: { targets: describeTargets([target]) }, flags: { [MODULE_ID]: { [WAY_FLAG]: way, swarmFrom: message.id } } }
      }, { noRolls: true });
      await addUsedEntry(message, { ...entry, way, text: wayLabel(way) });
    } else {
      const token = speakerToken(message) ?? actor.getActiveTokens?.(false, true)?.[0];
      if (!token?.isOwner) return warnSwarm("NoToken", item.name);
      const way = await pickWay(SELF_ROW, item.name, token.name, { pick: "GatheredSwarm.PickSelf" });
      if (!way) return;
      // The ranger's own token, so this browser moves it
      const moved = await moveToken(token, COMPASS[way], 1);
      if (!moved) return;
      await addUsedEntry(message, { ...entry, way, text: moved.spaces ? wayLabel(way) : game.i18n.localize(`${I18N}.GatheredSwarm.BlockedShort`) });
    }
    await markUsedThisTurn(actor, TURN_FLAG);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.GatheredSwarm.Used.${entry.choice ?? "damage"}`, {
      name: escape(entry.name), target: escape(entry.target ?? ""), total: entry.total ?? "", way: entry.way ? wayLabel(entry.way) : ""
    });
  }
};
