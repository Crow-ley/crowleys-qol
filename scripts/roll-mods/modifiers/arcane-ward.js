import { MODULE_ID, I18N } from "../../constants.js";
import { setting, escape, guard, pickOption } from "../../util.js";
import { askGM, registerSocketHandler } from "../../socket.js";
import { rulesVersion, isDamageMessage, isDamage, isHealing, addUsedEntry, getUsedEntries, updateUsedEntry, sourceOf } from "../rolls.js";
import { tokenDocument, actorToken } from "../distance.js";
import { featureItem } from "../items.js";
import { attackFor } from "../damage-bonus.js";
import { recipients } from "../turn-prompts.js";
import { reactorsNear, nearestToken, inReach, cannotReact, targetActor } from "../reactions.js";
import { slotSpent } from "./wild-magic.js";

// Arcane Ward and Projected Ward (Abjurer 3 and 6, 2024; 1.4.0, How and Why 8a).
// The PHB item keeps the ward's hit points in its uses. Damage goes to the ward first, after resistances.

const IDENTIFIER = "arcane-ward";
const PROJECTED = "projected-ward";
const CREATE_ACTIVITY = "Hha69hPMTYWhDE4A";
// Item flags: a ward made without the Create Ward activity, the GM's token effect, the creature the ward is projected onto
const CREATED_FLAG = "wardCreated";
const MARKER_FLAG = "arcaneWard";
const PROJECTED_FLAG = "projectedWard";
const RANGE = 30;
// A projection nobody applied damage to runs out
const PROJECTION_LIFE = 10 * 60 * 1000;

const HP = "system.attributes.hp.value";
const TEMP = "system.attributes.hp.temp";
const TEMP_MAX = "system.attributes.hp.tempmax";

const text = (key, data = {}) => game.i18n.format(`${I18N}.ArcaneWard.${key}`, data);
const on = () => rulesVersion() === "modern" && !!setting("arcaneWardEnabled");
const projectionOn = () => on() && !!setting("projectedWardEnabled");

/** The Abjurer's ward item, once its maximum has a value. */
export function wardItem(actor) {
  const item = featureItem(actor, IDENTIFIER);
  return item && item.system.uses?.max > 0 ? item : null;
}

function createActivity(item) {
  return [...(item.system.activities ?? [])].find(activity => activity.id === CREATE_ACTIVITY || /create/i.test(activity.name ?? "")) ?? null;
}

/** Made since the last Long Rest: the Create Ward activity's use is spent, or our flag when the item has no such activity. */
export function wardCreated(item) {
  const activity = createActivity(item);
  if (activity?.uses?.max > 0) return (activity.uses.spent ?? 0) >= 1;
  return !!item.getFlag(MODULE_ID, CREATED_FLAG);
}

/** Hit points taken on this browser that the item update hasn't saved yet: item uuid to a set of { amount }. */
const reserved = new Map();

function wardLeft(item) {
  const held = [...(reserved.get(item.uuid) ?? [])].reduce((sum, each) => sum + each.amount, 0);
  return Math.max(0, (item.system.uses.value ?? 0) - held);
}

function reserve(item, amount) {
  const hold = { amount };
  if (!reserved.has(item.uuid)) reserved.set(item.uuid, new Set());
  reserved.get(item.uuid).add(hold);
  // A hook that cancels the update never reaches dnd5e.applyDamage
  setTimeout(() => release(item.uuid, hold), 5000);
  return hold;
}

/** Safe to call twice for one hold. */
function release(uuid, hold) {
  const holds = reserved.get(uuid);
  holds?.delete(hold);
  if (!holds?.size) reserved.delete(uuid);
}

async function tell(actor, content) {
  const token = actorToken(actor);
  await ChatMessage.implementation.create({
    speaker: ChatMessage.getSpeaker({ actor, token }),
    whisper: recipients(actor, [token]),
    content: `<p>${content}</p>`
  });
}

/* -------------------------------------------- */
/*  Taking the damage                           */
/* -------------------------------------------- */

/** The ward items projected onto this creature, from the wizards on its scenes. */
function projectionsOn(actor, origin) {
  if (!projectionOn()) return [];
  const found = new Map();
  for (const token of actor.getActiveTokens?.(false, true) ?? []) {
    for (const other of token.parent?.tokens ?? []) {
      const wizard = other.actor;
      const item = wizard && wizard !== actor ? wardItem(wizard) : null;
      const flag = item?.getFlag(MODULE_ID, PROJECTED_FLAG);
      if (!flag || flag.target !== actor.uuid || !(Date.now() - flag.at < PROJECTION_LIFE)) continue;
      // With the damage card known, only a projection made for that card counts
      if (origin?.id && flag.message && flag.message !== origin.id) continue;
      found.set(item.uuid, { item, wizard });
    }
  }
  return [...found.values()];
}

/** dnd5e's own split of damage into temporary and real hit points, for what the ward left. */
export function rewriteUpdates(actor, amount, absorbed, updates) {
  const hp = actor.system.attributes.hp;
  const tempNow = hp.temp ?? 0;
  const tempMax = (actor.system._source?.attributes?.hp?.tempmax ?? 0) - (updates[TEMP_MAX] ?? 0);
  // Damage that also granted temporary hit points keeps the grant
  const granted = updates[TEMP] > tempNow - Math.min(tempNow, amount) ? updates[TEMP] : 0;
  const remaining = amount - absorbed;
  const deltaTemp = Math.min(tempNow, remaining);
  const deltaHP = Math.clamp(remaining - deltaTemp, -hp.damage + tempMax, hp.value - tempMax);
  updates[TEMP] = Math.max(tempNow - deltaTemp, granted);
  updates[HP] = hp.value - deltaHP;
}

/** dnd5e.preApplyDamage, on the browser that applies it. Registered before Death Ward, which reads the new hit points. */
function onPreApplyDamage(actor, amount, updates, options) {
  if (!options || !(amount > 0) || !on() || !actor?.system?.attributes?.hp) return;
  const origin = options.originatingMessage ?? options.origin;
  let left = amount;
  const spends = [];
  const take = (item, wizard) => {
    const part = Math.min(left, wardLeft(item));
    if (part <= 0) return;
    spends.push({ itemUuid: item.uuid, amount: part, wizardUuid: wizard.uuid, hold: reserve(item, part) });
    left -= part;
  };
  // A Projected Ward is a reaction to this damage, so it goes first
  for (const { item, wizard } of projectionsOn(actor, typeof origin === "object" ? origin : null)) take(item, wizard);
  const own = left > 0 ? wardItem(actor) : null;
  if (own && wardCreated(own)) take(own, actor);
  if (!spends.length) return;
  rewriteUpdates(actor, amount, amount - left, updates);
  // RSR hands every target one shared options object, so each actor gets its own entry
  const wards = ((options[MODULE_ID] ??= {}).wards ??= {});
  wards[actor.uuid] = { absorbed: amount - left, spends };
}

/** dnd5e.applyDamage: the hit points are saved, so the ward pays. */
async function payWards(actor, amount, options) {
  const mine = options?.[MODULE_ID]?.wards?.[actor.uuid];
  const spends = mine?.spends;
  if (!spends?.length) return;
  // `absorbed` stays for the hooks after this one
  mine.spends = [];
  for (const spend of spends) {
    try {
      if (spend.wizardUuid === actor.uuid) await spendOwn(actor, spend.amount);
      else await spendProjected(spend, actor);
    } finally {
      release(spend.itemUuid, spend.hold);
    }
  }
}

async function spendOwn(actor, amount) {
  const item = wardItem(actor);
  if (!item) return;
  const left = await payFrom(item, amount);
  await tell(actor, text("Absorbed", { name: escape(item.name), damage: amount, left, max: item.system.uses.max }));
}

/** Spends from the item and returns the hit points left. */
async function payFrom(item, amount) {
  const { spent = 0, max = 0 } = item.system.uses;
  const next = Math.clamp(spent + amount, 0, max);
  await item.update({ "system.uses.spent": next });
  return max - next;
}

async function spendProjected({ itemUuid, wizardUuid, amount }, target) {
  const wizard = fromUuidSync(wizardUuid, { strict: false });
  const item = wizard ? wardItem(wizard) : null;
  if (!item || item.uuid !== itemUuid) return;
  // The GM pays when this browser can't mark the card's entry (a player and a GM's damage card)
  const flag = item.getFlag(MODULE_ID, PROJECTED_FLAG);
  const card = flag?.message ? game.messages.get(flag.message) : null;
  if (item.isOwner && (!card || card.canUserModify(game.user, "update"))) return payProjection(wizard, item, target, amount);
  await askGM("projectedWardSpend", { wizardUuid, targetUuid: target.uuid, amount });
}

/** Pays for a projection, ends it and marks its card entry, which then has no undo. */
async function payProjection(wizard, item, target, amount) {
  const flag = item.getFlag(MODULE_ID, PROJECTED_FLAG);
  const left = await payFrom(item, amount);
  await item.unsetFlag(MODULE_ID, PROJECTED_FLAG);
  const message = flag?.message ? game.messages.get(flag.message) : null;
  const index = message ? getUsedEntries(message).findIndex(entry => entry.id === projectedWard.id && entry.actorUuid === wizard.uuid && entry.target === target.uuid && !entry.refunded) : -1;
  if (index >= 0 && message.canUserModify(game.user, "update")) await updateUsedEntry(message, index, { absorbed: amount, refundable: false });
  await tell(wizard, text("ProjectedAbsorbed", { name: escape(item.name), target: escape(target.name), damage: amount, left, max: item.system.uses.max }));
}

const busy = new Set();

/** The applier owns the warded creature but not the wizard, so the GM spends the ward. */
registerSocketHandler("projectedWardSpend", async ({ wizardUuid, targetUuid, amount }, user) => {
  if (!projectionOn() || typeof wizardUuid !== "string" || typeof targetUuid !== "string" || !Number.isInteger(amount) || amount < 1) return false;
  const [wizard, target] = await Promise.all([fromUuid(wizardUuid), fromUuid(targetUuid)]);
  if (wizard?.documentName !== "Actor" || target?.documentName !== "Actor" || !target.testUserPermission(user, "OWNER")) return false;
  const item = wardItem(wizard);
  const flag = item?.getFlag(MODULE_ID, PROJECTED_FLAG);
  if (!flag || flag.target !== target.uuid || amount > (item.system.uses.value ?? 0) || busy.has(item.uuid)) return false;
  busy.add(item.uuid);
  try {
    await payProjection(wizard, item, target, amount);
  } finally {
    busy.delete(item.uuid);
  }
});

/* -------------------------------------------- */
/*  Making and restoring the ward               */
/* -------------------------------------------- */

/** dnd5e.postUseActivity on the caster's browser: an Abjuration spell cast with a slot. */
async function onAbjurationCast(activity, config) {
  const actor = activity?.item?.actor;
  if (!actor?.isOwner || !on() || activity.item.system.school !== "abj") return;
  const level = slotSpent(activity, config);
  const item = level ? wardItem(actor) : null;
  if (!item) return;
  const { spent = 0, max } = item.system.uses;
  if (!wardCreated(item)) {
    const create = createActivity(item);
    await item.update({ "system.uses.spent": 0 });
    if (create?.uses?.max > 0) await create.update({ "uses.spent": create.uses.max });
    else await item.setFlag(MODULE_ID, CREATED_FLAG, true);
    return tell(actor, text("Created", { name: escape(item.name), max }));
  }
  const next = Math.max(0, spent - 2 * level);
  if (next === spent) return;
  await item.update({ "system.uses.spent": next });
  await tell(actor, text("Restored", { name: escape(item.name), gained: spent - next, left: max - next, max }));
}

/** The ward is gone after a Long Rest. dnd5e empties the uses and gives Create Ward its use back. */
async function onRest(actor, result) {
  if (!result?.longRest || !actor?.isOwner) return;
  const item = featureItem(actor, IDENTIFIER);
  if (!item) return;
  if (item.getFlag(MODULE_ID, CREATED_FLAG)) await item.unsetFlag(MODULE_ID, CREATED_FLAG);
  if (item.getFlag(MODULE_ID, PROJECTED_FLAG)) await item.unsetFlag(MODULE_ID, PROJECTED_FLAG);
}

/* -------------------------------------------- */
/*  The token icon                              */
/* -------------------------------------------- */

const syncs = new Map();

/** One sync at a time per actor, so two quick changes never make two icons. */
function syncWardMarker(actor) {
  const next = (syncs.get(actor.uuid) ?? Promise.resolve()).then(() => drawMarker(actor)).catch(err => console.error(`${MODULE_ID} | Arcane Ward icon failed`, err));
  syncs.set(actor.uuid, next);
  return next;
}

/** A token effect named with the ward's hit points, while it has any. */
async function drawMarker(actor) {
  const item = wardItem(actor);
  const value = item && on() && wardCreated(item) ? item.system.uses.value ?? 0 : 0;
  const markers = actor.effects.filter(effect => effect.getFlag?.(MODULE_ID, MARKER_FLAG));
  if (!(value > 0)) {
    if (markers.length) await actor.deleteEmbeddedDocuments("ActiveEffect", markers.map(effect => effect.id));
    return;
  }
  const name = text("Marker", { name: item.name, value, max: item.system.uses.max });
  const [first, ...extra] = markers;
  if (extra.length) await actor.deleteEmbeddedDocuments("ActiveEffect", extra.map(effect => effect.id));
  if (first) {
    if (first.name !== name) await first.update({ name });
    return;
  }
  await actor.createEmbeddedDocuments("ActiveEffect", [{
    name,
    img: item.img,
    origin: item.uuid,
    description: text("MarkerText", { name: escape(item.name) }),
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    flags: { [MODULE_ID]: { [MARKER_FLAG]: true } }
  }]);
}

/** The browser that changed the item owns it, so it draws the icon. Sheet edits and the PHB activities count too. */
function onWardItemChange(item, changes, options, userId) {
  if (userId !== game.userId || item?.system?.identifier !== IDENTIFIER || item.actor?.documentName !== "Actor") return;
  if (changes && !foundry.utils.hasProperty(changes, "system") && !foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) return;
  return syncWardMarker(item.actor);
}

/* -------------------------------------------- */
/*  Projected Ward                              */
/* -------------------------------------------- */

/** The creatures the damage is for: the damage card's saved targets, else the attack's or the cast card's. */
function projectedVictims(message) {
  const saved = message.system?.targets?.length ? message.system.targets
    : (attackFor(message)?.message?.system?.targets ?? message.getOriginatingMessage?.()?.system?.targets ?? []);
  return saved.map(descriptor => ({ victim: targetActor(descriptor), token: tokenDocument(descriptor.token) })).filter(entry => entry.victim && entry.token);
}

/** The Projected Ward feature, while the ward has hit points to give and the wizard can react. */
function projectedWardReady(actor) {
  const feature = featureItem(actor, PROJECTED);
  const item = feature ? wardItem(actor) : null;
  if (!item || !wardCreated(item) || !((item.system.uses.value ?? 0) > 0) || cannotReact(actor)) return null;
  return feature;
}

/** The damaged creatures within 30 ft of the wizard, the wizard left out. */
function inRange(actor, message) {
  return projectedVictims(message).filter(({ victim, token }) => {
    if (victim === actor) return false;
    const near = nearestToken(actor, token);
    return !!near && inReach(near.feet, RANGE);
  });
}

const takenBy = (used, actor) => used.some(entry => entry.id === projectedWard.id && entry.actorUuid === actor.uuid && !entry.refunded);

export const projectedWard = {
  id: "projectedWard",
  rollTypes: ["damage"],
  rules: ["modern"],
  enabled: () => setting("arcaneWardEnabled") && setting("projectedWardEnabled"),

  appliesTo(message, roll) {
    return isDamageMessage(message) && isDamage(roll) && !isHealing(roll);
  },

  findSources({ message, user, used }) {
    const found = new Map();
    for (const { victim, token } of projectedVictims(message)) {
      for (const { actor } of reactorsNear(token, user, RANGE, each => each !== victim && !!projectedWardReady(each))) {
        if (found.has(actor) || takenBy(used, actor)) continue;
        const feature = projectedWardReady(actor);
        const item = wardItem(actor);
        found.set(actor, { actor, source: sourceOf(feature, text("ProjectUse", { name: escape(feature.name), actor: escape(actor.name), left: item.system.uses.value })) });
      }
    }
    return [...found.values()];
  },

  /** One creature in range goes at once. With more, the player picks. */
  async prepare({ message, actor, source }) {
    const choices = inRange(actor, message);
    if (!choices.length) {
      ui.notifications.warn(text("NoneInRange", { name: source.name }));
      return null;
    }
    if (choices.length === 1) return { target: choices[0].token.uuid };
    const picked = await pickOption({
      title: source.name,
      icon: "fa-shield-halved",
      intro: escape(text("ProjectPick")),
      options: choices.map(({ token }) => ({ value: token.uuid, label: token.name })),
      confirm: text("ProjectConfirm")
    });
    return picked ? { target: picked } : null;
  },

  /** GM side: the projection lives on the wizard's item, which the warded creature's player can't edit. */
  async apply({ message, actor, source, data }) {
    const feature = projectedWardReady(actor);
    if (!feature || feature.uuid !== source.uuid || takenBy(getUsedEntries(message), actor)) return false;
    const chosen = inRange(actor, message).find(({ token }) => token.uuid === data.target);
    if (!chosen) return false;
    const item = wardItem(actor);
    await item.setFlag(MODULE_ID, PROJECTED_FLAG, { target: chosen.victim.uuid, message: message.id, at: Date.now() });
    await addUsedEntry(message, {
      id: this.id, name: feature.name, img: feature.img, text: chosen.token.name, rollType: "damage",
      actorUuid: actor.uuid, actorName: actor.name, target: chosen.victim.uuid, targetName: chosen.token.name,
      refundable: true, refunded: false
    });
    return true;
  },

  /** GM side: only while no damage has reached the ward. */
  async undo({ message, entryIndex, entry, actor }) {
    if (entry.absorbed) return false;
    const item = wardItem(actor);
    const flag = item?.getFlag(MODULE_ID, PROJECTED_FLAG);
    if (flag?.message === message.id && flag.target === entry.target) await item.unsetFlag(MODULE_ID, PROJECTED_FLAG);
    await updateUsedEntry(message, entryIndex, { refunded: true });
    return true;
  },

  usedTooltip(entry) {
    if (entry.refunded) return text("ProjectUndone", { name: escape(entry.name), target: escape(entry.targetName ?? "") });
    if (entry.absorbed) return text("ProjectTook", { name: escape(entry.name), target: escape(entry.targetName ?? ""), damage: entry.absorbed });
    return text("ProjectWaiting", { name: escape(entry.name), target: escape(entry.targetName ?? "") });
  },

  refundTooltip(entry) {
    return text("ProjectUndo", { name: escape(entry.name), target: escape(entry.targetName ?? "") });
  }
};

/** Called from main.js during "init", before initDropPrompts(), so Death Ward sees the hit points the ward left. */
/* -------------------------------------------- */
/*  DDB Importer's own Arcane Ward              */
/* -------------------------------------------- */

const DDB = "ddb-importer";
const DDB_WARD = "allow-arcane-ward-enhancer";
const WATCHED = new Set([`${MODULE_ID}.arcaneWardEnabled`, `${DDB}.${DDB_WARD}`, "dnd5e.rulesVersion"]);

/** Ours takes priority: DDB Importer's enhancer would take the same damage again (Foundry run F4). DDB reads it on load. */
export async function quietDdbWard() {
  if (!game.users.activeGM?.isSelf || !on() || !game.modules.get(DDB)?.active) return false;
  if (!game.settings.settings.has(`${DDB}.${DDB_WARD}`) || !game.settings.get(DDB, DDB_WARD)) return false;
  await game.settings.set(DDB, DDB_WARD, false);
  ui.notifications.warn(text("DdbOff"), { permanent: true });
  return true;
}

export function initArcaneWard() {
  // At "ready" a window may not count itself as active yet, so the active GM checks again a moment later
  const quiet = guard("Arcane Ward: DDB Importer", quietDdbWard);
  Hooks.once("ready", () => { quiet(); setTimeout(quiet, 5000); });
  Hooks.on("userConnected", quiet);
  Hooks.on("updateSetting", guard("Arcane Ward: DDB Importer", setting => (WATCHED.has(setting.key) ? quietDdbWard() : null)));
  Hooks.on("dnd5e.preApplyDamage", guard("Arcane Ward", onPreApplyDamage));
  Hooks.on("dnd5e.applyDamage", guard("Arcane Ward", payWards));
  Hooks.on("dnd5e.postUseActivity", guard("Arcane Ward: Abjuration spell", onAbjurationCast));
  Hooks.on("dnd5e.restCompleted", guard("Arcane Ward: Long Rest", onRest));
  Hooks.on("updateItem", guard("Arcane Ward icon", onWardItemChange));
  // createItem and deleteItem pass no changes
  for (const hook of ["createItem", "deleteItem"]) {
    Hooks.on(hook, guard("Arcane Ward icon", (item, options, userId) => onWardItemChange(item, null, options, userId)));
  }
}
