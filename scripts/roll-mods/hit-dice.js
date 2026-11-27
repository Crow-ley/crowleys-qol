// Hit Point Dice a feature spends (1.2.5): Sustained Symbiosis and Fueled Spellfire.

const SIZES = ["d4", "d6", "d8", "d10", "d12", "d20"];
const faces = die => Number(String(die).slice(1)) || 0;

/** Unspent Hit Dice by size, largest first: [{ die, count }]. Characters only. */
export function hitDiceLeft(actor) {
  const bySize = actor?.system?.attributes?.hd?.bySize ?? {};
  return Object.entries(bySize)
    .filter(([die, count]) => SIZES.includes(die) && count > 0)
    .map(([die, count]) => ({ die, count }))
    .sort((a, b) => faces(b.die) - faces(a.die));
}

/** "d10,d8" from a picker back to ["d10", "d8"], or null when it isn't a list of die sizes. */
export function parseDice(value, most) {
  const dice = String(value ?? "").split(",").filter(Boolean);
  if (!dice.length || dice.length > most || !dice.every(die => SIZES.includes(die))) return null;
  return dice;
}

/** Does the actor still have these dice unspent? */
export function canSpend(actor, dice) {
  const left = new Map(hitDiceLeft(actor).map(({ die, count }) => [die, count]));
  for (const die of dice) {
    if (!(left.get(die) > 0)) return false;
    left.set(die, left.get(die) - 1);
  }
  return true;
}

/** "1d10 + 1d8" or "2d10". */
export function diceFormula(dice) {
  const counts = new Map();
  for (const die of dice) counts.set(die, (counts.get(die) ?? 0) + 1);
  return [...counts].map(([die, count]) => `${count}${die}`).join(" + ");
}

/** Every way to spend from one up to `most` dice (at most two), as picker options. */
export function hitDiceOptions(actor, most = 1) {
  const left = hitDiceLeft(actor);
  const picks = left.map(({ die }) => [die]);
  if (most >= 2) {
    left.forEach(({ die, count }, i) => {
      if (count >= 2) picks.push([die, die]);
      for (const other of left.slice(i + 1)) picks.push([die, other.die]);
    });
  }
  return picks.map(dice => ({ value: dice.join(","), label: diceFormula(dice) }));
}

/** Spend these Hit Dice from the actor's classes. False when one isn't there. */
export async function spendHitDice(actor, dice) {
  if (!canSpend(actor, dice)) return false;
  const spend = new Map();
  for (const die of dice) {
    const cls = [...(actor.system.attributes.hd.classes ?? [])].find(each => each.system.hd.denomination === die
      && each.system.hd.value - (spend.get(each) ?? 0) > 0);
    if (!cls) return false;
    spend.set(cls, (spend.get(cls) ?? 0) + 1);
  }
  const updates = [...spend].map(([cls, count]) => ({ _id: cls.id, "system.hd.spent": cls.system.hd.spent + count }));
  await actor.updateEmbeddedDocuments("Item", updates);
  return true;
}
