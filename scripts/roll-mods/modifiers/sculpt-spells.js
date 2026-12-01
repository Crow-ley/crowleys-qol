import { I18N } from "../../constants.js";
import { setting, escape } from "../../util.js";
import { rulesVersion, addUsedEntry, getUsedEntries, sourceOf } from "../rolls.js";
import { featureItem } from "../items.js";
import { speakerToken, tokenDocument } from "../distance.js";
import { unrolledTargets, pickCreatures, namedOn, registerSpared } from "../spared.js";

// Evoker Sculpt Spells (2024, How and Why 7zu). The PHB item is description only.

const ID = "sculptSpells";
const IDENTIFIER = "sculpt-spells";

function sculptOn() {
  return rulesVersion() === "modern" && setting("sculptSpellsEnabled");
}

function sculptText(key, data = {}) {
  return game.i18n.format(`${I18N}.SculptSpells.${key}`, data);
}

const isSculpt = entry => entry.id === ID;

registerSpared({ enabled: sculptOn, matches: isSculpt });

/** The card's Evocation spell, scaled to the level it was cast at. */
function evocationOf(message) {
  const item = message.getAssociatedItem?.({ scaled: true }) ?? message.getAssociatedItem?.();
  return item?.type === "spell" && item.system?.school === "evo" ? item : null;
}

/** 1 plus the cast level. A cantrip is level 0. */
function limitFor(spell) {
  const level = spell.getRollData?.()?.item?.level ?? spell.system?.level ?? 0;
  return 1 + Number(level || 0);
}

/** Targets other than the caster that haven't saved yet. */
function creaturesFor(message, actor) {
  return unrolledTargets(message).filter(each => each.actor !== actor.uuid);
}

function sculpted(message) {
  return getUsedEntries(message).some(isSculpt);
}

export const sculptSpells = {
  id: ID,
  rollType: "usage",
  rules: ["modern"],
  enabled: () => setting("sculptSpellsEnabled"),

  findSource(actor, { message }) {
    if (message.type !== "usage" || sculpted(message)) return null;
    if (message.getAssociatedActivity?.()?.type !== "save") return null;
    const spell = evocationOf(message);
    const item = spell ? featureItem(actor, IDENTIFIER) : null;
    if (!item || !creaturesFor(message, actor).length) return null;
    return sourceOf(item, sculptText("Use", { name: escape(item.name), max: limitFor(spell) }));
  },

  async use({ message, actor }) {
    const spell = evocationOf(message);
    const item = featureItem(actor, IDENTIFIER);
    if (!spell || !item || sculpted(message)) return;
    const creatures = creaturesFor(message, actor);
    if (!creatures.length) return ui.notifications.warn(sculptText("NeedTargets", { name: item.name }));

    const max = limitFor(spell);
    const picked = await pickCreatures(item.name, creatures, max, {
      intro: sculptText("Pick", { max, spell: spell.name }), confirm: sculptText("Confirm"), tooMany: sculptText("TooMany", { max }), checked: allies(message, actor, creatures, max)
    });
    if (!picked?.length) return;
    await addUsedEntry(message, {
      id: ID, name: item.name, img: item.img, text: picked.map(each => each.name).join(", "),
      targets: picked.map(({ actor, token, name }) => ({ actor, token, name }))
    });
  },

  usedTooltip(entry) {
    return sculptText("Used", { name: escape(entry.name), targets: escape(entry.targets?.map(each => each.name).join(", ") ?? "") });
  }
};

/** Indexes of the creatures on the caster's side, up to `max`, ticked when the picker opens. */
function allies(message, actor, creatures, max) {
  const disposition = speakerToken(message)?.disposition ?? actor.prototypeToken?.disposition;
  if (disposition === undefined) return [];
  return creatures.map((each, index) => (tokenDocument(each.token)?.disposition === disposition ? index : -1))
    .filter(index => index >= 0).slice(0, max);
}

/** The tag for a save rolled from a card that spared this creature. Called from advantage.js. */
export function sculptSaveReasons(actor, message) {
  if (!sculptOn()) return [];
  const originId = message?.data?.system?.origin;
  const card = originId ? game.messages?.get(originId) : null;
  if (card?.type !== "usage") return [];
  const chosen = namedOn(card, isSculpt, actor);
  if (!chosen) return [];
  return [{ key: "sculpt", mode: 0, who: "sculpt", succeed: true, feature: chosen.name, spell: card.getAssociatedItem?.()?.name ?? "" }];
}
