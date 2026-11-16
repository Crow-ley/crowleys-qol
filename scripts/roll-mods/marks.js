import { MODULE_ID } from "../constants.js";
import { askGM, registerSocketHandler } from "../socket.js";
import { rulesVersion } from "./rolls.js";
import { nearestToken, inReach } from "./reactions.js";

// Marks (0.9.8): spell effects the PHB leaves empty, read at roll time.

const ADVANTAGE = 1;
const DISADVANTAGE = -1;

// Creature types Protection from Evil and Good works against.
const PFEG_TYPES = ["aberration", "celestial", "elemental", "fey", "fiend", "undead"];

/**
 * One row per spell, matched by its item identifier, or by the PHB item id when the item is gone.
 * on: "target" (attacks against the bearer) or "self" (the bearer's own rolls).
 */
export const MARKS = [
  { key: "faerieFire", identifier: "faerie-fire", id: "phbsplFaerieFire", on: "target", mode: ADVANTAGE, noInvisible: true },
  { key: "guidingBolt", identifier: "guiding-bolt", id: "phbsplGuidingBol", on: "target", mode: ADVANTAGE, once: true },
  { key: "shiningSmite", identifier: "shining-smite", id: "phbsplShiningSmi", on: "target", mode: ADVANTAGE },
  { key: "blur", identifier: "blur", id: "phbsplBlur000000", on: "target", mode: DISADVANTAGE },
  { key: "protectionEvilGood", identifier: "protection-from-evil-and-good", id: "phbEvilAndGoodPr", on: "target", mode: DISADVANTAGE, types: PFEG_TYPES },
  { key: "heatMetal", identifier: "heat-metal", id: "phbsplHeatMetal0", on: "self", mode: DISADVANTAGE, checks: true },
  // 0.9.9: placed when the feature's own activity is used (declared-reactions.js)
  { key: "protection", identifier: "protection", id: "phbfstProtection", on: "target", mode: DISADVANTAGE, guard: true, onceLegacy: true },
  { key: "wardingFlare", identifier: "warding-flare", id: "phbclcWardingFla", on: "self", mode: DISADVANTAGE, once: true },
  { key: "shadowyDodge", identifier: "shadowy-dodge", id: "phbrgrShadowyDod", on: "target", mode: DISADVANTAGE, once: true },
  // 0.9.10: the barbarian's own attacks are in reckless-attack.js
  { key: "reckless", identifier: "reckless-attack", id: "phbbrbRecklessAt", on: "target", mode: ADVANTAGE },
  // keep: the attack spends the Advantage, the Speed 0 stays until the turn ends
  { key: "steadyAim", identifier: "steady-aim", id: "phbrgeSteadyAim0", on: "self", mode: ADVANTAGE, once: true, keep: true },
  { key: "studiedAttacks", identifier: "studied-attacks", id: "phbftrStudiedAtt", on: "self", mode: ADVANTAGE, once: true, vsTarget: true },
  // 0.9.11: both come from one item, so they match by its activity (brutal-strike.js places them)
  { key: "staggeringBlow", identifier: "improved-brutal-strike", activity: "I30qGlPDcyKwz65H", on: "self", mode: DISADVANTAGE, once: true, savesOnly: true },
  { key: "sunderingBlow", identifier: "improved-brutal-strike", activity: "UmRlsf4QWW98I4FS", on: "target", mode: 0, bonus: "5", once: true, others: true },
  // 0.9.12: flagOnly, so the Stunned effect from the same activity never matches; keep leaves the half Speed
  { key: "stunningStrike", identifier: "stunning-strike", activity: "Xto99a8Zt46VLwaR", flagOnly: true, on: "target", mode: ADVANTAGE, once: true, keep: true },
  // 0.9.16: Enhanced Critical, flagOnly since the PHB Crushed effect sits on the feat's owner
  { key: "crusher", identifier: "crusher", id: "phbftCrusher0000", flagOnly: true, on: "target", mode: ADVANTAGE },
  { key: "slasher", identifier: "slasher", id: "phbftSlasher0000", flagOnly: true, on: "self", mode: DISADVANTAGE }
];

/** Condition Rules keys added in 0.9.9. */
export const DECLARED_RULES = ["protection", "wardingFlare", "shadowyDodge"];

/** Condition Rules keys added in 0.9.10. */
export const AIMED_RULES = ["reckless", "steadyAim", "studiedAttacks"];

/** Condition Rules keys added in 0.9.11. */
export const BRUTAL_RULES = ["staggeringBlow", "sunderingBlow"];

/** Condition Rules keys added in 0.9.12. */
export const STUNNING_RULES = ["stunningStrike"];

/** Condition Rules keys added in 0.9.16. */
export const CRITICAL_RULES = ["crusher", "slasher"];

/** Condition Rules keys added in 0.9.8. */
export const MARK_RULES = MARKS.map(mark => mark.key)
  .filter(key => ![...DECLARED_RULES, ...AIMED_RULES, ...BRUTAL_RULES, ...STUNNING_RULES, ...CRITICAL_RULES].includes(key));

/** Does the next attack use this mark up? Protection lasts a round in 2024 and one attack in 2014. */
export function usedUpBy(mark) {
  return !!mark && (mark.once || (mark.onceLegacy && rulesVersion() === "legacy"));
}

/** The item a uuid points into: an item, or one of its activities or effects. */
function itemAt(uuid) {
  if (typeof uuid !== "string" || !uuid) return null;
  const base = uuid.split(/\.(?:Activity|ActiveEffect)\./)[0];
  try {
    const doc = fromUuidSync(base, { strict: false });
    // A compendium index entry has no documentName, only its uuid.
    const isItem = doc?.documentName === "Item" || (!doc?.documentName && /\.Item\.[^.]+$/.test(doc?.uuid ?? ""));
    return isItem ? doc : null;
  } catch {
    return null;
  }
}

/** Every uuid an applied effect keeps of where it came from. */
function sourceUuids(effect) {
  const origin = effect.system?.origin ?? {};
  return [origin.activity, origin.item, effect._stats?.duplicateSource, effect._stats?.compendiumSource, effect.origin]
    .filter(uuid => typeof uuid === "string" && uuid);
}

/** The item an effect came from, or null. */
function sourceItem(effect) {
  return effect.parent?.documentName === "Item" ? effect.parent : sourceUuids(effect).map(itemAt).find(Boolean) ?? null;
}

/** The table row for this effect, or null. */
export function markOf(effect) {
  if (!effect) return null;
  // Marks we place name their row
  const flagged = effect.flags?.[MODULE_ID]?.mark;
  if (flagged) return MARKS.find(mark => mark.key === flagged) ?? null;
  const uuids = sourceUuids(effect);
  const byActivity = MARKS.find(mark => mark.activity && !mark.flagOnly && uuids.some(uuid => uuid.includes(`Activity.${mark.activity}`)));
  if (byActivity) return byActivity;
  const identifier = sourceItem(effect)?.system?.identifier;
  return MARKS.find(mark => !mark.activity && !mark.flagOnly && ((identifier && mark.identifier === identifier)
    || uuids.some(uuid => uuid.includes(`Item.${mark.id}`)))) ?? null;
}

/** The spell's name for a chip, from its item when that can be found. */
function spellName(effect) {
  return sourceItem(effect)?.name ?? effect.name ?? "";
}

/** Whoever used the feature: the source item's actor. */
function usedBy(effect) {
  return sourceItem(effect)?.actor ?? null;
}

/** Is a shield equipped? dnd5e notes it while working out AC. */
export function holdsShield(actor) {
  if (actor?.system?.attributes?.ac?.equippedShield) return true;
  return !!actor?.items?.some(item => item.type === "equipment" && item.system.type?.value === "shield" && item.system.equipped);
}

/** Protection only counts while the protector holds a shield within 5 feet of the target. */
function guardHolds(effect, target) {
  const protector = usedBy(effect);
  if (!protector || !holdsShield(protector) || !target) return null;
  const near = nearestToken(protector, target);
  return near && inReach(near.feet, 5) ? protector : null;
}

/** Active marks on an actor whose rule is ticked. */
function marksOn(actor, ruleOn) {
  const found = [];
  for (const effect of actor?.appliedEffects ?? []) {
    if (effect.disabled || effect.active === false || effect.getFlag?.(MODULE_ID, "markSpent")) continue;
    const mark = markOf(effect);
    // Two effects from one spell (a hand-enabled item effect and our copy) give one reason
    if (mark && ruleOn(mark.key) && !found.some(each => each.mark === mark)) found.push({ mark, effect });
  }
  return found;
}

/** Is this mark set against `token`? Studied Attacks keeps the missed creature in its flags. */
export function aimedAt(effect, token) {
  const flags = effect.flags?.[MODULE_ID] ?? {};
  if (!token) return false;
  return flags.target === token.uuid || (!!flags.targetActor && flags.targetActor === token.actor?.uuid);
}

/** Use up a mark: delete it, or for a `keep` row only switch its Advantage off. */
async function spendMark(effect, mark) {
  if (mark.keep) await effect.setFlag(MODULE_ID, "markSpent", true);
  else await effect.delete();
}

/** The attacker's creature type, as dnd5e stores it. */
function creatureType(actor) {
  return actor?.system?.details?.type?.value ?? null;
}

/**
 * Add mark reasons to an attack's or check's reasons, and drop Invisible reasons Faerie Fire cancels.
 * @param {object[]} reasons             Reasons worked out so far.
 * @param {Actor} actor                  The roller.
 * @param {TokenDocument|null} target    The one target of an attack, or null.
 * @param {"attack"|"check"|"save"} kind
 * @param {function(string): boolean} ruleOn
 * @returns {object[]}
 */
export function addMarkReasons(reasons, actor, target, kind, ruleOn) {
  const added = [];
  const outlined = { self: null, target: null };
  const fits = mark => kind === "attack" ? !mark.savesOnly : kind === "check" ? !!mark.checks : !!mark.savesOnly;

  for (const { mark, effect } of marksOn(actor, ruleOn)) {
    if (mark.noInvisible) outlined.self = spellName(effect);
    if (mark.on !== "self" || !fits(mark)) continue;
    if (mark.vsTarget && !aimedAt(effect, target)) continue;
    const reason = { key: mark.key, mode: mark.mode, who: "mark", spell: spellName(effect) };
    if (mark.vsTarget) Object.assign(reason, { target: target.name, studied: true });
    const by = usedBy(effect);
    if (by && by !== actor) reason.by = by.name;
    if (usedUpBy(mark)) reason.effect = effect.uuid;
    added.push(reason);
  }

  const victim = kind === "attack" ? target?.actor : null;
  for (const { mark, effect } of marksOn(victim, ruleOn)) {
    if (mark.noInvisible) outlined.target = spellName(effect);
    if (mark.on !== "target") continue;
    if (mark.types && !mark.types.includes(creatureType(actor))) continue;
    // Sundering Blow: only someone other than the barbarian gets the bonus
    if (mark.others && usedBy(effect) === actor) continue;
    const reason = { key: mark.key, mode: mark.mode, who: "mark", spell: spellName(effect), target: target.name };
    if (mark.bonus) reason.part = mark.bonus;
    if (mark.guard) {
      const protector = guardHolds(effect, target);
      if (!protector || protector === actor) continue;
      reason.guard = protector.name;
    }
    if (mark.types) reason.type = creatureType(actor);
    if (usedUpBy(mark)) reason.effect = effect.uuid;
    added.push(reason);
  }

  // Faerie Fire: an outlined creature gets nothing from Invisible.
  const dropped = { self: false, target: false };
  const kept = reasons.filter(reason => {
    if (reason.status !== "invisible" || !(reason.who in dropped) || !outlined[reason.who]) return true;
    dropped[reason.who] = true;
    return false;
  });
  if (dropped.target) {
    for (const reason of added) if (reason.key === "faerieFire") reason.cancels = true;
  }
  // The attacker is outlined: a chip that changes nothing, saying why Invisible is gone.
  if (dropped.self) added.push({ key: "faerieFire", mode: 0, who: "mark", spell: outlined.self, outlinedSelf: true });
  return [...kept, ...added];
}

/** Use up once-only marks (Guiding Bolt) behind an attack; others' effects go to the GM. */
export async function useUpMarks(uuids) {
  const forGM = [];
  for (const uuid of uuids) {
    const effect = await fromUuid(uuid);
    const mark = markOf(effect);
    if (!usedUpBy(mark)) continue;
    if (effect.isOwner) await spendMark(effect, mark);
    else forGM.push(uuid);
  }
  if (forGM.length) await askGM("markUsed", { uuids: forGM });
}

/** GM side: only once-only mark effects can be removed this way. */
async function onGMMarkUsed(data) {
  for (const uuid of Array.isArray(data?.uuids) ? data.uuids.slice(0, 20) : []) {
    if (typeof uuid !== "string") continue;
    const effect = await fromUuid(uuid);
    const mark = effect?.documentName === "ActiveEffect" ? markOf(effect) : null;
    if (!usedUpBy(mark)) continue;
    await spendMark(effect, mark);
  }
}

/** Outlined creatures become immune to Invisible, so dnd5e drops the status and the token shows. */
export function onPreCreateEffect(effect) {
  if (markOf(effect)?.key !== "faerieFire") return;
  const changes = effect.system?.changes ?? [];
  if (changes.some(c => c.key === "system.traits.ci.value" && c.value === "invisible")) return;
  effect.updateSource({ "system.changes": [...changes, { key: "system.traits.ci.value", type: "add", value: "invisible" }] });
}

/** Blur: the PHB spell only has a disabled transfer effect, so casting it puts a linked copy on the caster. */
export async function onPostUseActivity(activity, config, results) {
  try {
    const item = activity?.item;
    const actor = item?.actor;
    if (item?.system?.identifier !== "blur" || !actor?.isOwner) return;
    if (!new Set(game.settings.get(MODULE_ID, "conditionRules") ?? []).has("blur")) return;
    // The PHB item has one effect, "Blurred"; a copy of the item without it gets a plain one
    const source = item.effects.contents[0];
    const sourceUuid = source?.uuid ?? item.uuid;
    // A new cast replaces any older copy, since a stale one may be expired or orphaned
    const old = actor.effects.filter(effect => effect._stats?.duplicateSource === sourceUuid).map(effect => effect.id);
    const concentration = results?.effects?.find(effect => effect.statuses?.has(CONFIG.specialStatusEffects.CONCENTRATING));
    const base = source?.toObject() ?? { name: item.name === "Blur" ? "Blurred" : item.name, img: item.img, duration: { value: 60, units: "seconds" } };
    const data = foundry.utils.mergeObject(base, {
      disabled: false,
      transfer: false,
      // The item's turnStart expiry makes dnd5e drop the 60 seconds and end the copy at the next turn
      duration: { expiry: null },
      _stats: { duplicateSource: sourceUuid, compendiumSource: null },
      system: { origin: { activity: activity.uuid, message: results?.message?.uuid } }
    });
    // dnd5e deletes dependents when the concentration effect goes
    if (concentration) {
      foundry.utils.setProperty(data, "flags.dnd5e.dependentOn", concentration.uuid);
      foundry.utils.setProperty(data, `flags.${MODULE_ID}.concentration`, concentration.uuid);
    }
    if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
    await ActiveEffect.implementation.create(data, { parent: actor });
  } catch (err) {
    console.error(`${MODULE_ID} | Blur: could not place the effect`, err);
  }
}

/** Backup for dnd5e's dependents: remove the copy when the concentration effect it was cast with goes. */
export function onDeleteEffect(effect, options, userId) {
  if (userId !== game.userId || effect.parent?.documentName !== "Actor") return;
  const actor = effect.parent;
  const uuid = effect.uuid;
  const copies = actor.effects.filter(each => each.getFlag(MODULE_ID, "concentration") === uuid).map(each => each.id);
  if (!copies.length) return;
  // dnd5e deletes dependents too; wait for it, then take only what is left
  setTimeout(() => {
    const left = copies.filter(id => actor.effects.has(id));
    if (left.length) actor.deleteEmbeddedDocuments("ActiveEffect", left).catch(() => {});
  }, 1000);
}

/** Register the GM query and the effect hooks. Called during "init". */
export function initMarks() {
  registerSocketHandler("markUsed", onGMMarkUsed);
  Hooks.on("preCreateActiveEffect", onPreCreateEffect);
  Hooks.on("dnd5e.postUseActivity", onPostUseActivity);
  Hooks.on("deleteActiveEffect", onDeleteEffect);
}
