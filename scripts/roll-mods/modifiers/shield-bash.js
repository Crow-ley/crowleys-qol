import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isDamageMessage, addUsedEntry, sourceOf, rulesVersion } from "../rolls.js";
import { featureItem } from "../items.js";
import { knownMiss, struckToken, isMeleeWeaponHit, ownTurn, usedThisTurn, markUsedThisTurn } from "../damage-bonus.js";
import { describeTargets, speakerToken, withinFeet } from "../distance.js";
import { useQuietly, freeUse } from "../card-rolls.js";
import { holdsShield } from "../marks.js";
import { MOVE_ROWS, WAY_FLAG, pickWay, wayLabel } from "../save-moves.js";

// Shield Master's Shield Bash (PHB 2024; How and Why 7zzs): a melee hit within 5 feet, once on each of the holder's turns.

const TURN_FLAG = "shieldBashTurn";
const ROW = MOVE_ROWS.find(row => row.key === "shieldBash");

function bashActivity(item) {
  return item?.system?.activities?.find(activity => activity.type === "save") ?? null;
}

export const shieldBash = {
  id: "shieldBash",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("shieldBashEnabled") && rulesVersion() === "modern",

  findSource(actor, { message }) {
    const item = featureItem(actor, "shield-master");
    if (!bashActivity(item) || !holdsShield(actor)) return null;
    if (!isDamageMessage(message) || !isMeleeWeaponHit(message) || knownMiss(message)) return null;
    if (!ownTurn(actor) || usedThisTurn(actor, TURN_FLAG)) return null;
    // Within 5 feet, when both tokens can be found
    const target = struckToken(message);
    const self = speakerToken(message);
    if (target && self && !withinFeet(self, target, 5)) return null;
    return sourceOf(item, game.i18n.format(`${I18N}.ShieldBash.Use`, { name: escape(bashActivity(item).name || item.name) }));
  },

  /** Push or Prone is picked now, then the save card is posted. The GM's browser applies it on a failed save (save-moves.js). */
  async use({ message, actor, source: item }) {
    const name = bashActivity(item)?.name || item.name;
    const warn = key => ui.notifications.warn(game.i18n.format(`${I18N}.ShieldBash.${key}`, { name }));
    if (usedThisTurn(actor, TURN_FLAG)) return warn("AlreadyUsed");
    const target = struckToken(message);
    if (!target) return warn("NeedTarget");
    const way = await pickWay(ROW, name, target.name);
    if (!way) return;
    await useQuietly(bashActivity(item), freeUse(), {
      data: { system: { targets: describeTargets([target]) }, flags: { [MODULE_ID]: { [WAY_FLAG]: way, bashFrom: message.id } } }
    }, { noRolls: true });
    await addUsedEntry(message, { id: this.id, name, img: item.img, way, target: target.name, text: wayLabel(way) });
    await markUsedThisTurn(actor, TURN_FLAG);
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.ShieldBash.Used`, { name: escape(entry.name), target: escape(entry.target ?? ""), way: wayLabel(entry.way) });
  }
};
