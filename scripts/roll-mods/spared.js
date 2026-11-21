import { I18N } from "../constants.js";
import { escape, guard } from "../util.js";
import { getUsedEntries } from "./rolls.js";
import { userTargets, describeTargets } from "./distance.js";

// Creatures chosen on a cast card to succeed on its save: Careful Spell and Sculpt Spells (How and Why 7zs, 7zu).

/** Each feature that spares creatures: `{ enabled(), matches(entry) }` picks its used entries on a card. */
const SOURCES = [];

export function registerSpared(source) {
  SOURCES.push(source);
}

/** The cast card a roll came from, or the card itself. */
export function castCard(message) {
  if (!message) return null;
  if (message.type === "usage") return message;
  const origin = message.getOriginatingMessage?.();
  return origin && origin !== message && origin.type === "usage" ? origin : null;
}

/** The card's targets that haven't rolled their save from it yet, as { actor, token, name }. */
export function unrolledTargets(message) {
  let targets = message.system?.targets ?? [];
  if (!targets.length) targets = describeTargets(userTargets());
  const rolled = new Set((message.getAssociatedRolls?.("save") ?? []).map(save => save.getAssociatedActor?.()?.uuid ?? ChatMessage.getSpeakerActor(save.speaker)?.uuid));
  return targets.filter(each => each?.actor && !rolled.has(each.actor)).map(each => ({ actor: each.actor, token: each.token, name: each.name }));
}

/** Tick up to `max` creatures, `checked` (indexes) ticked at first. More than `max` refuses, so the player picks again. */
export async function pickCreatures(title, creatures, max, { intro, confirm, tooMany, checked = [] }) {
  const rows = creatures.map((each, index) => `<label class="crowleys-qol-strike">
      <input type="checkbox" name="pick" value="${index}"${checked.includes(index) ? " checked" : ""}>
      <span>${escape(each.name)}</span>
    </label>`).join("");
  const picked = await foundry.applications.api.DialogV2.wait({
    window: { title, icon: "fa-solid fa-shield-heart" },
    content: `<p>${escape(intro)}</p><div class="crowleys-qol-strikes">${rows}</div>`,
    rejectClose: false,
    buttons: [
      {
        action: "pick",
        label: confirm,
        icon: "fa-solid fa-shield-heart",
        default: true,
        callback: (event, button) => [...button.form.querySelectorAll('input[name="pick"]:checked')].map(input => Number(input.value))
      },
      { action: "cancel", label: game.i18n.localize(`${I18N}.Picker.Cancel`) }
    ]
  });
  if (!Array.isArray(picked) || !picked.length) return null;
  if (picked.length > max) {
    ui.notifications.warn(tooMany);
    return null;
  }
  return picked.map(index => creatures[index]).filter(Boolean);
}

/** The card's used entries passing `matches`, when its author is a GM or owns the caster. */
export function trustedEntries(card, matches) {
  const caster = card?.getAssociatedActor?.() ?? (card ? ChatMessage.getSpeakerActor(card.speaker) : null);
  if (!caster || !(card.author?.isGM || caster.testUserPermission?.(card.author, "OWNER"))) return [];
  return getUsedEntries(card).filter(matches);
}

/** The first trusted entry passing `matches` that names this actor. */
export function namedOn(card, matches, actor) {
  return trustedEntries(card, matches).find(each => each.targets?.some(target => target.actor === actor.uuid)) ?? null;
}

export function initSpared() {
  Hooks.on("dnd5e.preCalculateDamage", guard("Spared creatures", sparedDamage));
}

/** A spared creature that succeeded takes no damage where it would take half. */
function sparedDamage(actor, damages, options) {
  if (options?.multiplier !== 0.5) return;
  const card = castCard(options.origin ?? options.originatingMessage);
  if (!card) return;
  if (SOURCES.some(source => source.enabled() && namedOn(card, source.matches, actor))) options.multiplier = 0;
}
