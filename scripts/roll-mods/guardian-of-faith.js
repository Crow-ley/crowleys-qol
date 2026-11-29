import { MODULE_ID, I18N } from "../constants.js";
import { setting, escape, guard, chatLog, onPageClick } from "../util.js";
import { isDamageMessage, updateRollMessage } from "./rolls.js";
import { tokenDocument } from "./distance.js";

// Guardian of Faith's 60 damage (1.3.6, How and Why 7zzz). The turnPrompts row posts the saves; this counts the damage.

const POOL = 60;
const BUTTON = "crowleys-qol-guardian-dismiss";
/** How many recent chat messages a hit point drop is matched against. */
const RECENT = 30;

/** Called from main.js during "init". */
export function initGuardianOfFaith() {
  Hooks.on("dnd5e.preApplyDamage", guard("Guardian of Faith: tray damage", onPreApplyDamage));
  Hooks.on("dnd5e.applyDamage", guard("Guardian of Faith: tray damage", onApplyDamage));
  Hooks.on("updateActor", guard("Guardian of Faith: other damage", onActorUpdate));
  onPageClick(`.${BUTTON}`, guard("Guardian of Faith: dismiss", dismiss));
}

function identifierOf(item) {
  return item?.system?.identifier ?? item?.identifier ?? null;
}

/** The spell when this is one of its damage rolls, or one of the summoned guardian's own (Guarded Area). */
function guardianSpell(message) {
  if (!message || !isDamageMessage(message)) return null;
  const item = message.getAssociatedItem?.();
  if (identifierOf(item) === "guardian-of-faith" && item.actor) return item;
  const origin = item?.actor?.flags?.dnd5e?.summon?.origin;
  const spell = typeof origin === "string" ? fromUuidSync(origin, { strict: false }) : null;
  return identifierOf(spell) === "guardian-of-faith" && spell.actor ? spell : null;
}

/** Actors this browser applies a named damage message to: dnd5e.applyDamage counts those, not the hit point drop. */
const trayApplying = new Set();

function onPreApplyDamage(actor, amount, updates, options) {
  if (!actor || !options?.originatingMessage) return;
  trayApplying.add(actor.uuid);
  setTimeout(() => trayApplying.delete(actor.uuid), 5000);
}

/** dnd5e's tray names the damage message. Only the active GM counts here; another GM's apply reaches it as a drop. */
async function onApplyDamage(actor, amount, options) {
  if (actor) trayApplying.delete(actor.uuid);
  if (!game.users.activeGM?.isSelf || !actor || !(amount > 0)) return;
  const origin = options?.originatingMessage;
  const message = typeof origin === "string" ? game.messages.get(origin) : origin;
  const item = guardianSpell(message);
  // Damage an Arcane Ward took doesn't count, as with RSR's buttons below
  const taken = amount - (options?.[MODULE_ID]?.wards?.[actor.uuid]?.absorbed ?? 0);
  if (item && taken > 0) await count(message, item, actor, taken);
}

/** RSR's apply buttons name no message: the drop counts for the newest guardian damage that saved this creature as a target. */
async function onActorUpdate(actor, changed, options) {
  if (!game.users.activeGM?.isSelf || !foundry.utils.hasProperty(changed, "system.attributes.hp")) return;
  if (trayApplying.has(actor.uuid)) return;
  const before = options?.dnd5e?.hp;
  const hp = actor.system?.attributes?.hp;
  if (!before || !hp) return;
  const drop = Math.max(0, (before.value ?? 0) - (hp.value ?? 0)) + Math.max(0, (before.temp ?? 0) - (hp.temp ?? 0));
  if (!(drop > 0)) return;
  const message = chatLog().slice(-RECENT).findLast(each => guardianSpell(each) && aimedAt(each, actor) && !counted(each, actor));
  if (message) await count(message, guardianSpell(message), actor, drop);
}

function aimedAt(message, actor) {
  return (message.system?.targets ?? []).some(target => target.actor === actor.uuid || tokenDocument(target.token)?.actor === actor);
}

function counted(message, actor) {
  return (message.flags?.[MODULE_ID]?.guardianCounted ?? []).includes(actor.uuid);
}

/** The caster's guardian tokens for this spell, the one on the damaged creature's scene first. */
function guardiansFor(item, actor) {
  const found = [];
  for (const scene of game.scenes ?? []) {
    for (const token of scene.tokens ?? []) {
      if (token.actor?.flags?.dnd5e?.summon?.origin === item.uuid) found.push(token);
    }
  }
  const here = actor.getActiveTokens?.(false, true)?.[0]?.parent;
  return found.sort((a, b) => (b.parent === here) - (a.parent === here));
}

/** The guardian's own Guarded Area item keeps the total in its uses (max 60), else a flag on the token. */
function poolItem(guardian) {
  return (guardian.actor?.items ?? []).find(each => Number(each.system?.uses?.max) === POOL) ?? null;
}

function dealtBy(guardian) {
  const item = poolItem(guardian);
  return item ? (item.system.uses.spent ?? 0) : (guardian.flags?.[MODULE_ID]?.guardianDealt ?? 0);
}

async function count(message, item, actor, amount) {
  if (!setting("guardianOfFaithPool") || counted(message, actor)) return;
  const guardian = guardiansFor(item, actor)[0];
  if (!guardian) return;
  // Marked first, so a second browser or hook can't count the same hit
  await updateRollMessage(message, { [`flags.${MODULE_ID}.guardianCounted`]: [...(message.flags?.[MODULE_ID]?.guardianCounted ?? []), actor.uuid] });
  const dealt = Math.min(POOL, dealtBy(guardian) + amount);
  const pool = poolItem(guardian);
  if (pool) await pool.update({ "system.uses.spent": dealt });
  else await guardian.update({ [`flags.${MODULE_ID}.guardianDealt`]: dealt });
  if (dealt >= POOL && !guardian.flags?.[MODULE_ID]?.guardianNoted) await noteSpent(guardian, item);
}

async function noteSpent(guardian, item) {
  await guardian.update({ [`flags.${MODULE_ID}.guardianNoted`]: true });
  const text = game.i18n.format(`${I18N}.Guardian.Spent`, { caster: item.actor.name, spell: item.name, pool: POOL });
  const label = game.i18n.localize(`${I18N}.Guardian.Dismiss`);
  await ChatMessage.implementation.create({
    speaker: ChatMessage.getSpeaker({ actor: item.actor }),
    whisper: game.users.filter(user => user.isGM).map(user => user.id),
    content: `<p>${escape(text)}</p><button type="button" class="${BUTTON}"><i class="fa-solid fa-ghost"></i> ${escape(label)}</button>`,
    flags: { [MODULE_ID]: { guardianVanish: { token: guardian.uuid, text } } }
  });
}

/** A GM's click on a GM's note deletes the guardian. */
async function dismiss(button) {
  if (!game.user.isGM) return;
  const note = game.messages.get(button.closest("[data-message-id]")?.dataset.messageId);
  const data = note?.flags?.[MODULE_ID]?.guardianVanish;
  if (!data || data.done || !note.author?.isGM) return;
  button.disabled = true;
  const token = typeof data.token === "string" ? await fromUuid(data.token) : null;
  if (token?.actor?.flags?.dnd5e?.summon?.origin) await token.delete();
  const line = game.i18n.localize(`${I18N}.Guardian.Dismissed`);
  await note.update({ content: `<p>${escape(data.text ?? "")}</p><p><em>${escape(line)}</em></p>`, [`flags.${MODULE_ID}.guardianVanish.done`]: true });
}
