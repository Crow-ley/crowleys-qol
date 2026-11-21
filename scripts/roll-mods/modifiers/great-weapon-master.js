import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { isDamageMessage, addRollToMessage, addUsedEntry, rolledEntry } from "../rolls.js";
import { featureItem } from "../items.js";
import { userTargets } from "../distance.js";
import { rollFromCard, useQuietly, freeUse } from "../card-rolls.js";
import {
  rollExtraDamage, weaponOf, knownMiss, isAttackDamage, isMeleeWeaponHit, damageTargets,
  ownTurn, usedThisTurn, markUsedThisTurn
} from "../damage-bonus.js";

// Great Weapon Master (2024, How and Why 7zr): Heavy Weapon Mastery and Hew.

const IDENTIFIER = "great-weapon-master";
const HEW_FLAG = "hewTurn";

const feat = actor => featureItem(actor, IDENTIFIER);

const name = key => game.i18n.localize(`${I18N}.GreatWeaponMaster.${key}.Name`);

/** The proficiency bonus, added to a Heavy weapon hit made on the owner's turn. */
export const heavyWeaponMastery = {
  id: "heavyWeaponMastery",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("greatWeaponMasterEnabled"),

  findSource(actor, { message }) {
    const item = feat(actor);
    const bonus = actor.system.attributes?.prof ?? 0;
    if (!item || bonus < 1 || !heavyHit(actor, message)) return null;
    return {
      uuid: item.uuid, name: name("Heavy"), img: item.img,
      label: game.i18n.format(`${I18N}.GreatWeaponMaster.Heavy.Use`, { name: escape(name("Heavy")), bonus })
    };
  },

  async use({ message, rollIndex, actor, source: item }) {
    const bonus = actor.system.attributes?.prof ?? 0;
    if (bonus < 1) return;
    const roll = await rollExtraDamage(actor, message, rollIndex, "@prof", { flavor: name("Heavy") });
    await addRollToMessage(message, roll, rolledEntry(this.id, { name: name("Heavy"), img: item.img }, roll));
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.GreatWeaponMaster.Heavy.Used`, { name: escape(entry.name), result: entry.result });
  }
};

/** A bonus action attack with the same weapon after a melee Critical Hit or a creature dropped to 0. */
export const hew = {
  id: "hew",
  rollType: "damage",
  rules: ["modern"],
  oncePerRoll: true,
  enabled: () => setting("greatWeaponMasterEnabled"),

  findSource(actor, { message, roll }) {
    const item = feat(actor);
    if (!item || usedThisTurn(actor, HEW_FLAG)) return null;
    if (!isDamageMessage(message) || !isMeleeWeaponHit(message) || knownMiss(message)) return null;
    if (!roll?.isCritical && !droppedAny(message)) return null;
    return {
      uuid: item.uuid, name: name("Hew"), img: item.img,
      label: game.i18n.format(`${I18N}.GreatWeaponMaster.Hew.Use`, { name: escape(name("Hew")), weapon: escape(weaponOf(message).name) })
    };
  },

  /** Attack the creature targeted now with the same weapon. Nothing is spent but the bonus action, which the player tracks. */
  async use({ message, actor, source: item, event }) {
    if (usedThisTurn(actor, HEW_FLAG)) {
      ui.notifications.warn(game.i18n.format(`${I18N}.GreatWeaponMaster.Hew.AlreadyUsed`, { name: name("Hew") }));
      return;
    }
    const targets = userTargets();
    if (targets.length !== 1) {
      ui.notifications.warn(game.i18n.format(`${I18N}.GreatWeaponMaster.Hew.NeedTarget`, { name: name("Hew") }));
      return;
    }
    const weapon = weaponOf(message);
    const activity = weapon?.system.activities?.find(each => each.type === "attack");
    if (!activity) return;

    // Posts the weapon's card with nothing spent. Our own roll follows, unless the card already has one.
    const posted = await useQuietly(activity, freeUse());
    const card = posted?.message;
    if (!card) return;

    await addUsedEntry(message, { id: this.id, name: name("Hew"), img: item.img, text: weapon.name, weapon: weapon.name, target: targets[0].name });
    await markUsedThisTurn(actor, HEW_FLAG);
    if (card.getAssociatedRolls?.("attack")?.length) return;
    await rollFromCard(card, { event, flags: { [MODULE_ID]: { hew: true } } });
  },

  usedTooltip(entry) {
    return game.i18n.format(`${I18N}.GreatWeaponMaster.Hew.Used`, { name: escape(entry.name), weapon: escape(entry.weapon ?? ""), target: escape(entry.target ?? "") });
  }
};

/** A Heavy weapon hit on the owner's turn, from an attack that didn't miss a known AC. */
function heavyHit(actor, message) {
  const weapon = isDamageMessage(message) ? weaponOf(message) : null;
  if (!weapon || !weapon.system.properties?.has("hvy") || !isAttackDamage(message)) return false;
  return !knownMiss(message) && ownTurn(actor);
}

/** Is a creature this damage is aimed at already at 0 hit points when the card is drawn? */
function droppedAny(message) {
  return damageTargets(message).some(target => {
    const hp = target.system?.attributes?.hp;
    return !!hp && Number.isFinite(hp.max) && hp.max > 0 && hp.value <= 0;
  });
}
