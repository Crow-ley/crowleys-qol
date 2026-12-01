import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard } from "../../util.js";
import { rulesVersion, sourceOf } from "../rolls.js";
import { featureItem } from "../items.js";
import { userTargets } from "../distance.js";
import { rollFromCard, useQuietly, freeUse } from "../card-rolls.js";

// Flurry of Blows (How and Why 7zt): an Unarmed Strike card with a button for each strike.

/** The PHB activities on Monk's Focus. Names are the fallback for other copies. */
const FLURRY = "2ghJTBhilLrFn9xT";
const HEIGHTENED = "r0ou3Al6Dn3tgUC6";
/** Flag on the posted Unarmed Strike card: { total, from }. */
export const CARD_FLAG = "flurry";
/** Flag on each attack and damage our button rolls: the card's id. */
export const STRIKE_FLAG = "flurryFrom";

function flurryOn() {
  return setting("flurryOfBlowsEnabled") && rulesVersion() === "modern";
}

/** How many strikes a Monk's Focus activity grants: 2, 3 for the Heightened one, null for other activities. */
export function flurryStrikes(activity) {
  if (activity?.item?.system?.identifier !== "monks-focus") return null;
  const name = activity.name ?? "";
  if (activity.id === HEIGHTENED || (/flurry of blows/i.test(name) && /heightened/i.test(name))) return 3;
  if (activity.id === FLURRY || /flurry of blows/i.test(name)) return 2;
  return null;
}

const unarmed = actor => featureItem(actor, "unarmed-strike");
const attackOf = item => item?.system?.activities?.find(activity => activity.type === "attack") ?? null;

/** The Flurry card a message belongs to: the card itself, or the card an attack or damage came from. */
export function flurryCard(message) {
  if (!message) return null;
  const id = message.getFlag?.(MODULE_ID, STRIKE_FLAG);
  const origin = id ? game.messages.get(id) : message.getOriginatingMessage?.();
  const card = message.getFlag?.(MODULE_ID, CARD_FLAG) ? message : origin;
  if (!card?.getFlag?.(MODULE_ID, CARD_FLAG)) return null;
  // Only an Unarmed Strike card counts
  const item = card.getAssociatedItem?.();
  return (item?.identifier ?? item?.system?.identifier) === "unarmed-strike" ? card : null;
}

/** Strikes made from the card and strikes left: { total, left }. */
function strikeState(card) {
  const total = Number(card.getFlag(MODULE_ID, CARD_FLAG)?.total) || 0;
  const done = card.getAssociatedRolls?.("attack")?.length ?? 0;
  return { total, left: Math.max(total - done, 0) };
}

/** dnd5e.postUseActivity: Flurry of Blows posts the Unarmed Strike card and rolls the first strike. */
async function onFlurryUse(activity) {
  const total = flurryStrikes(activity);
  const actor = activity?.item?.actor;
  if (!total || !flurryOn() || !actor?.isOwner) return;
  const item = unarmed(actor);
  const attack = attackOf(item);
  if (!attack) {
    ui.notifications.warn(game.i18n.format(`${I18N}.Flurry.NoUnarmed`, { name: escape(activity.name) }));
    return;
  }

  const posted = await useQuietly(attack, freeUse(), { data: { flags: { [MODULE_ID]: { [CARD_FLAG]: { total, from: activity.id } } } } });
  const card = posted?.message;
  if (!card) return;
  // RSR's quick roll makes the first strike itself. With no single target the button waits.
  if (card.getFlag?.("rsreforged", "quickRoll") || card.getAssociatedRolls?.("attack")?.length) return;
  if (userTargets().length !== 1) return;
  await rollFromCard(card, { flags: { [MODULE_ID]: { [STRIKE_FLAG]: card.id } } });
}

/** Cards that are rolling right now, so a redrawn button can't start a second run. */
const BUSY = new Set();

export const flurryStrike = {
  id: "flurryStrike",
  rollType: "usage",
  rules: ["modern"],
  enabled: flurryOn,

  findSource(actor, { message }) {
    const card = flurryCard(message);
    if (card !== message) return null;
    const { total, left } = strikeState(card);
    if (left < 1) return null;
    const item = card.getAssociatedItem();
    return sourceOf(item, game.i18n.format(`${I18N}.Flurry.Next`, { name: escape(item.name), left, total }), { uses: left });
  },

  async use({ message, event }) {
    if (BUSY.has(message.id)) return;
    BUSY.add(message.id);
    try {
      const all = !!event?.shiftKey;
      // Counted again before each roll, so nothing rolls past the total
      while (strikeState(message).left > 0) {
        const rolled = await rollFromCard(message, { event, flags: { [MODULE_ID]: { [STRIKE_FLAG]: message.id } } });
        if (!rolled || !all) break;
      }
    } finally {
      BUSY.delete(message.id);
    }
  }
};

/** Called from main.js during "init". */
export function initFlurryOfBlows() {
  Hooks.on("dnd5e.postUseActivity", guard("Flurry of Blows: posting the strikes", onFlurryUse));
}
