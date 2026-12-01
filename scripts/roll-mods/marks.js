import { MODULE_ID } from "../constants.js";
import { ruleOn, guard } from "../util.js";
import { askGM, ownedRoller, registerSocketHandler } from "../socket.js";
import { rulesVersion } from "./rolls.js";
import { nearestToken, inReach } from "./reactions.js";

// Marks: effects the PHB leaves empty, turned into advantage reasons at roll time (How and Why 7s).

const ADVANTAGE = 1;
const DISADVANTAGE = -1;

/** Creature types Protection from Evil and Good works against. */
const PFEG_TYPES = ["aberration", "celestial", "elemental", "fey", "fiend", "undead"];

/** on: "target" for attacks against the bearer. flagOnly: our `mark` flag only. keep: spent by flag. */
export const MARKS = [
  { key: "faerieFire", identifier: "faerie-fire", id: "phbsplFaerieFire", on: "target", mode: ADVANTAGE, noInvisible: true },
  { key: "guidingBolt", identifier: "guiding-bolt", id: "phbsplGuidingBol", on: "target", mode: ADVANTAGE, once: true },
  { key: "shiningSmite", identifier: "shining-smite", id: "phbsplShiningSmi", on: "target", mode: ADVANTAGE },
  { key: "blur", identifier: "blur", id: "phbsplBlur000000", on: "target", mode: DISADVANTAGE },
  { key: "protectionEvilGood", identifier: "protection-from-evil-and-good", id: "phbEvilAndGoodPr", on: "target", mode: DISADVANTAGE, types: PFEG_TYPES },
  { key: "heatMetal", identifier: "heat-metal", id: "phbsplHeatMetal0", on: "self", mode: DISADVANTAGE, checks: true },
  // Placed when the feature's own activity is used (declared-reactions.js)
  { key: "protection", identifier: "protection", id: "phbfstProtection", on: "target", mode: DISADVANTAGE, guard: true, onceLegacy: true },
  { key: "wardingFlare", identifier: "warding-flare", id: "phbclcWardingFla", on: "self", mode: DISADVANTAGE, once: true },
  { key: "shadowyDodge", identifier: "shadowy-dodge", id: "phbrgrShadowyDod", on: "target", mode: DISADVANTAGE, once: true },
  // The barbarian's own attacks are in reckless-attack.js
  { key: "reckless", identifier: "reckless-attack", id: "phbbrbRecklessAt", on: "target", mode: ADVANTAGE },
  { key: "steadyAim", identifier: "steady-aim", id: "phbrgeSteadyAim0", on: "self", mode: ADVANTAGE, once: true, keep: true },
  { key: "studiedAttacks", identifier: "studied-attacks", id: "phbftrStudiedAtt", on: "self", mode: ADVANTAGE, once: true, vsTarget: true },
  // Matched by activity: PHB 2.2.0 ids (Improved Brutal Strike) first, then 3.0.0 (Brutal Strike)
  { key: "staggeringBlow", identifier: "improved-brutal-strike", activities: ["I30qGlPDcyKwz65H", "vcAdrcmUKQWA68QT"], on: "self", mode: DISADVANTAGE, once: true, savesOnly: true },
  { key: "sunderingBlow", identifier: "improved-brutal-strike", activities: ["UmRlsf4QWW98I4FS", "MP1qQsApCj19F2M5"], on: "target", mode: 0, bonus: "5", once: true, others: true },
  // flagOnly, so the Stunned effect from the same activity never matches
  { key: "stunningStrike", identifier: "stunning-strike", activities: ["Xto99a8Zt46VLwaR"], flagOnly: true, on: "target", mode: ADVANTAGE, once: true, keep: true },
  // flagOnly, since the PHB Crushed effect sits on the feat's owner
  { key: "crusher", identifier: "crusher", id: "phbftCrusher0000", flagOnly: true, on: "target", mode: ADVANTAGE },
  { key: "slasher", identifier: "slasher", id: "phbftSlasher0000", flagOnly: true, on: "self", mode: DISADVANTAGE },
  // Battle Master maneuvers (maneuvers.js). notVs: not against the fighter who placed it
  { key: "distractingStrike", identifier: "distracting-strike", id: "phbmnvDistractin", on: "target", mode: ADVANTAGE, once: true, others: true },
  { key: "goadingAttack", identifier: "goading-attack", id: "phbmnvGoadingAtt", on: "self", mode: DISADVANTAGE, notVs: true },
  // The PHB Mocked effect ends itself at the target's turn end (dnd5e's targetEnd expiry)
  { key: "viciousMockery", identifier: "vicious-mockery", id: "phbsplViciousMoc", on: "self", mode: DISADVANTAGE, once: true },
  // 1.1.1 (feature-marks.js). mine: only the feature's user. onlyVs: only attacks against the feature's user
  { key: "vowOfEnmity", identifier: "vow-of-enmity", id: "phbpdnVowOfEnmit", on: "target", mode: ADVANTAGE, mine: true },
  { key: "feintingAttack", identifier: "feinting-attack", id: "phbmnvFeintingAt", on: "target", mode: ADVANTAGE, once: true, mine: true },
  {
    key: "clairvoyantCombatant", identifier: "clairvoyant-combatant", id: "phbwlkClairvoyan", on: "target", mode: ADVANTAGE, mine: true,
    alsoSelf: { mode: DISADVANTAGE, onlyVs: true }
  },
  { key: "multiattackDefense", identifier: "defensive-tactics", id: "phbrgrDefensiveT", on: "self", mode: DISADVANTAGE, onlyVs: true, nameFromEffect: true },
  // on "spell": only eldritchStrikeReasons() reads it, for a save against the fighter's spell
  { key: "eldritchStrike", identifier: "eldritch-strike", id: "phbftrEldritchSt", on: "spell", mode: DISADVANTAGE, once: true },
  // 1.2.6 (thunder-pulse.js): the struck creature's attacks on anyone but the armorer
  { key: "thunderPulse", identifier: "thunder-pulse", id: "efaThunderPulse0", on: "self", mode: DISADVANTAGE, notVs: true },
  // 1.3.5: the dueled creature's attacks on anyone but the caster
  { key: "compelledDuel", identifier: "compelled-duel", id: "phbsplCompelledD", on: "self", mode: DISADVANTAGE, notVs: true }
];

// Condition Rules keys by the release that added them. settings.js ticks each batch once.
export const DECLARED_RULES = ["protection", "wardingFlare", "shadowyDodge"];
export const AIMED_RULES = ["reckless", "steadyAim", "studiedAttacks"];
export const BRUTAL_RULES = ["staggeringBlow", "sunderingBlow"];
export const STUNNING_RULES = ["stunningStrike"];
export const CRITICAL_RULES = ["crusher", "slasher"];
export const MANEUVER_RULES = ["distractingStrike", "goadingAttack"];
export const MOCKERY_RULES = ["viciousMockery"];
export const CHIP_MARK_RULES = ["vowOfEnmity", "feintingAttack", "clairvoyantCombatant", "multiattackDefense", "eldritchStrike"];
export const PULSE_RULES = ["thunderPulse"];
export const DUEL_RULES = ["compelledDuel"];
// The 0.9.8 batch, listed by hand. A new MARKS row needs its own list above (smoke.mjs checks every key is in one).
export const MARK_RULES = ["faerieFire", "guidingBolt", "shiningSmite", "blur", "protectionEvilGood", "heatMetal"];

/** Does the next attack use this mark up? Protection lasts a round in 2024 and one attack in 2014. */
function usedUpBy(mark) {
  return !!mark && (mark.once || (mark.onceLegacy && rulesVersion() === "legacy"));
}

/** The item a uuid points into: an item, or one of its activities or effects. */
function itemAt(uuid) {
  if (typeof uuid !== "string" || !uuid) return null;
  const base = uuid.split(/\.(?:Activity|ActiveEffect)\./)[0];
  try {
    const doc = fromUuidSync(base, { strict: false });
    // A compendium index entry has no documentName, only its uuid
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
export function sourceItem(effect) {
  return effect.parent?.documentName === "Item" ? effect.parent : sourceUuids(effect).map(itemAt).find(Boolean) ?? null;
}

/** The table row for this effect, or null. Matched by source, never by effect name. */
export function markOf(effect) {
  if (!effect) return null;
  // Marks we place name their row
  const flagged = effect.flags?.[MODULE_ID]?.mark;
  if (flagged) return MARKS.find(mark => mark.key === flagged) ?? null;
  // The caster's own concentration effect names the spell as its origin, but it isn't the mark
  if (effect.statuses?.has?.(CONFIG.specialStatusEffects?.CONCENTRATING ?? "concentrating")) return null;
  const uuids = sourceUuids(effect);
  const byActivity = MARKS.find(mark => mark.activities && !mark.flagOnly
    && uuids.some(uuid => mark.activities.some(id => uuid.includes(`Activity.${id}`))));
  if (byActivity) return byActivity;
  const identifier = sourceItem(effect)?.system?.identifier;
  return MARKS.find(mark => !mark.activities && !mark.flagOnly && ((identifier && mark.identifier === identifier)
    || uuids.some(uuid => uuid.includes(`Item.${mark.id}`)))) ?? null;
}

function spellName(effect) {
  return sourceItem(effect)?.name ?? effect.name ?? "";
}

/** Whoever used the feature: the source item's actor. */
export function usedBy(effect) {
  return sourceItem(effect)?.actor ?? null;
}

/** Both are the same actor. */
export function sameActor(a, b) {
  return !!a?.uuid && a.uuid === b?.uuid;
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

/** Every active mark effect on an actor whose rule is ticked. addMarkReasons() keeps one per row. */
function marksOn(actor) {
  const found = [];
  for (const effect of actor?.appliedEffects ?? []) {
    if (effect.disabled || effect.active === false || effect.getFlag?.(MODULE_ID, "markSpent")) continue;
    const mark = markOf(effect);
    if (mark && ruleOn(mark.key)) found.push({ mark, effect });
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

function creatureType(actor) {
  return actor?.system?.details?.type?.value ?? null;
}

/** Mark reasons for an attack, check or save. Faerie Fire drops Invisible reasons. */
export function addMarkReasons(reasons, actor, target, kind) {
  const added = [];
  const outlined = { self: null, target: null };
  const fits = mark => kind === "attack" ? !mark.savesOnly : kind === "check" ? !!mark.checks : !!mark.savesOnly;
  // One reason per row, from the first effect that passes the row's checks (two effects of one spell give one)
  const seen = new Set();

  for (const { mark, effect } of marksOn(actor)) {
    if (mark.noInvisible) outlined.self ??= spellName(effect);
    // Clairvoyant Combatant's one effect also works on its holder's own attacks
    const row = mark.on === "self" ? mark : mark.alsoSelf ? { ...mark, ...mark.alsoSelf, selfSide: true } : null;
    const seenKey = row?.selfSide ? `${row.key}.self` : row?.key;
    if (!row || !fits(row) || seen.has(seenKey)) continue;
    if (row.vsTarget && !aimedAt(effect, target)) continue;
    // Goading Attack: only attacks against someone other than the fighter, so a known target is needed
    if (row.notVs && (!target?.actor || sameActor(usedBy(effect), target.actor))) continue;
    // Multiattack Defense, Clairvoyant Combatant: only attacks against the feature's user
    if (row.onlyVs && !(target?.actor && sameActor(usedBy(effect), target.actor))) continue;
    seen.add(seenKey);
    const reason = { key: row.key, mode: row.mode, who: "mark", spell: row.nameFromEffect ? effect.name : spellName(effect) };
    if (row.selfSide) reason.selfSide = true;
    if (row.vsTarget) Object.assign(reason, { target: target.name, studied: true });
    const by = usedBy(effect);
    if (by && by !== actor) reason.by = by.name;
    if (usedUpBy(row)) reason.effect = effect.uuid;
    added.push(reason);
  }

  const victim = kind === "attack" ? target?.actor : null;
  for (const { mark, effect } of marksOn(victim)) {
    if (mark.noInvisible) outlined.target ??= spellName(effect);
    if (mark.on !== "target" || seen.has(mark.key)) continue;
    if (mark.types && !mark.types.includes(creatureType(actor))) continue;
    // Sundering Blow: only someone other than the barbarian gets the bonus
    if (mark.others && usedBy(effect) === actor) continue;
    // Vow of Enmity, Feinting Attack: only the one who used the feature
    if (mark.mine && !sameActor(usedBy(effect), actor)) continue;
    const reason = { key: mark.key, mode: mark.mode, who: "mark", spell: spellName(effect), target: target.name };
    if (mark.bonus) reason.part = mark.bonus;
    if (mark.guard) {
      const protector = guardHolds(effect, target);
      if (!protector || protector === actor) continue;
      reason.guard = protector.name;
    }
    seen.add(mark.key);
    if (mark.types) reason.type = creatureType(actor);
    if (usedUpBy(mark)) reason.effect = effect.uuid;
    added.push(reason);
  }

  // Faerie Fire: an outlined creature gets nothing from Invisible
  const dropped = { self: false, target: false };
  const kept = reasons.filter(reason => {
    if (reason.status !== "invisible" || !(reason.who in dropped) || !outlined[reason.who]) return true;
    dropped[reason.who] = true;
    return false;
  });
  if (dropped.target) {
    for (const reason of added) if (reason.key === "faerieFire") reason.cancels = true;
  }
  // The attacker is outlined: a tag that changes nothing, saying why Invisible is gone
  if (dropped.self) added.push({ key: "faerieFire", mode: 0, who: "mark", spell: outlined.self, outlinedSelf: true });
  return [...kept, ...added];
}

/** Use up once-only marks behind a roll. Effects the roller doesn't own go to the GM. */
export async function useUpMarks(uuids, roller) {
  const forGM = [];
  for (const uuid of uuids) {
    const effect = await fromUuid(uuid);
    const mark = markOf(effect);
    if (!usedUpBy(mark)) continue;
    if (effect.isOwner) await spendMark(effect, mark);
    else forGM.push(uuid);
  }
  if (forGM.length) await askGM("markUsed", { uuids: forGM, roller: roller?.uuid });
}

/** GM side: only once-only mark effects, and only for a sender who owns the creature that rolled. */
// Not tied to a roll: RSR rolls with create: false, so no message exists to check (How and Why 7zy)
async function onGMMarkUsed(data, user) {
  if (!await ownedRoller(data?.roller, user)) return false;
  for (const uuid of Array.isArray(data?.uuids) ? data.uuids.slice(0, 20) : []) {
    if (typeof uuid !== "string") continue;
    const effect = await fromUuid(uuid);
    const mark = effect?.documentName === "ActiveEffect" ? markOf(effect) : null;
    if (!usedUpBy(mark)) continue;
    await spendMark(effect, mark);
  }
}

/** Faerie Fire: outlined creatures become immune to Invisible, so dnd5e drops the status and the token shows. */
function onFaerieFireEffect(effect) {
  if (markOf(effect)?.key !== "faerieFire" || !ruleOn("faerieFire")) return;
  const changes = effect.system?.changes ?? [];
  if (changes.some(c => c.key === "system.traits.ci.value" && c.value === "invisible")) return;
  effect.updateSource({ "system.changes": [...changes, { key: "system.traits.ci.value", type: "add", value: "invisible" }] });
}

/** Blur: the PHB spell only has a disabled transfer effect, so casting it puts a linked copy on the caster. */
async function onPostUseActivity(activity, config, results) {
  const item = activity?.item;
  const actor = item?.actor;
  if (item?.system?.identifier !== "blur" || !actor?.isOwner || !ruleOn("blur")) return;
  // The PHB item has one effect, "Blurred". A copy of the item without it gets a plain one.
  const source = item.effects.contents[0];
  const sourceUuid = source?.uuid ?? item.uuid;
  // A new cast replaces any older copy, which may be expired or orphaned
  const old = actor.effects.filter(effect => effect._stats?.duplicateSource === sourceUuid).map(effect => effect.id);
  const concentration = results?.effects?.find(effect => effect.statuses?.has(CONFIG.specialStatusEffects.CONCENTRATING));
  const base = source?.toObject() ?? { name: item.name === "Blur" ? "Blurred" : item.name, img: item.img, duration: { value: 60, units: "seconds" } };
  const data = foundry.utils.mergeObject(base, {
    disabled: false,
    transfer: false,
    // The item's turnStart expiry would end the copy at the next turn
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
}

/** Backup for dnd5e's dependents: remove Blur's copy when the concentration it was cast with ends. */
function deleteConcentrationCopies(effect, options, userId) {
  if (userId !== game.userId || effect.parent?.documentName !== "Actor") return;
  const actor = effect.parent;
  const uuid = effect.uuid;
  const copies = actor.effects.filter(each => each.getFlag(MODULE_ID, "concentration") === uuid).map(each => each.id);
  if (!copies.length) return;
  // dnd5e deletes dependents too. Wait for it, then take only what is left.
  setTimeout(() => {
    const left = copies.filter(id => actor.effects.has(id));
    if (left.length) actor.deleteEmbeddedDocuments("ActiveEffect", left).catch(() => {});
  }, 1000);
}

/** Register the GM query and the effect hooks. Called during "init". */
export function initMarks() {
  registerSocketHandler("markUsed", onGMMarkUsed);
  Hooks.on("preCreateActiveEffect", onFaerieFireEffect);
  Hooks.on("dnd5e.postUseActivity", guard("Blur: placing the effect", onPostUseActivity));
  Hooks.on("deleteActiveEffect", deleteConcentrationCopies);
}

/** The attack's one saved target, if it isn't the attacker. */
export function singleTargetOf(message, actor) {
  const targets = message.system?.targets ?? [];
  const target = targets.length === 1 ? targets[0] : null;
  if (!target?.token || !target.actor || target.actor === actor.uuid) return null;
  return { uuid: target.token, name: target.name ?? "", actor: target.actor };
}
