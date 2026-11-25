import { MODULE_ID, I18N } from "../constants.js";
import { escape, guard, pickOption } from "../util.js";

// A feature with two options the PHB item doesn't record (Hunter's Prey, Defensive Tactics), kept in an item flag.

/**
 * Ask when the item is added and after every rest, with a dropdown on its Details tab.
 * spec: { identifier, flag, choices, lang (key prefix), icon, enabled(), askAfterRest (false skips the rest question) }. Lang keys: Pick, RestPick, Confirm, Legend, Label, None, and one per choice.
 */
export function registerFeatureOption(spec) {
  const asking = new Set();
  const label = key => game.i18n.localize(`${I18N}.${spec.lang}.${key}`);
  const cssClass = `${MODULE_ID}-option-${spec.flag}`;

  async function ask(feature, intro) {
    if (asking.has(feature.uuid)) return null;
    asking.add(feature.uuid);
    try {
      const current = feature.getFlag(MODULE_ID, spec.flag);
      const choice = await pickOption({
        title: feature.name,
        icon: spec.icon,
        intro: game.i18n.format(`${I18N}.${spec.lang}.${intro}`, { feature: escape(feature.name) }),
        options: spec.choices.map(key => ({ value: key, label: label(key) })),
        initial: spec.choices.includes(current) ? current : spec.choices[0],
        confirm: label("Confirm")
      });
      if (spec.choices.includes(choice) && choice !== current) await feature.setFlag(MODULE_ID, spec.flag, choice);
      return choice ?? null;
    } finally {
      asking.delete(feature.uuid);
    }
  }

  function onCreateItem(item, options, userId) {
    if (userId !== game.user.id || !spec.enabled()) return;
    if (item.identifier !== spec.identifier || item.parent?.documentName !== "Actor" || item.getFlag(MODULE_ID, spec.flag)) return;
    return ask(item, "Pick");
  }

  // restCompleted fires on the one browser that ran the rest
  function onRestCompleted(actor) {
    if (spec.askAfterRest === false || !spec.enabled() || !actor?.isOwner) return;
    const feature = actor.identifiedItems?.get(spec.identifier)?.first();
    if (feature) return ask(feature, "RestPick");
  }

  function onRenderItemSheet(app, html) {
    const item = app.document ?? app.item;
    if (item?.identifier !== spec.identifier || !spec.enabled()) return;
    const element = html instanceof HTMLElement ? html : app.element;
    const tab = element?.querySelector("section.details.tab, .tab[data-tab='details']");
    if (!tab) return;
    tab.querySelector(`.${cssClass}`)?.remove();

    const current = item.getFlag(MODULE_ID, spec.flag) ?? "";
    const fieldset = document.createElement("fieldset");
    fieldset.classList.add(cssClass);
    const legend = document.createElement("legend");
    legend.textContent = label("Legend");
    const group = document.createElement("div");
    group.classList.add("form-group");
    const name = document.createElement("label");
    name.textContent = label("Label");
    const fields = document.createElement("div");
    fields.classList.add("form-fields");
    const select = document.createElement("select");
    select.disabled = !item.isOwner;
    for (const key of ["", ...spec.choices]) {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = label(key || "None");
      option.selected = key === current;
      select.append(option);
    }
    // No name, so the sheet's own form submit skips it
    select.addEventListener("change", event => {
      event.stopPropagation();
      const update = select.value ? item.setFlag(MODULE_ID, spec.flag, select.value) : item.unsetFlag(MODULE_ID, spec.flag);
      update.catch(err => console.error(`${MODULE_ID} | saving the ${spec.identifier} option failed`, err));
    });
    fields.append(select);
    group.append(name, fields);
    fieldset.append(legend, group);
    tab.append(fieldset);
  }

  Hooks.on("createItem", guard(`${spec.identifier} option`, onCreateItem));
  Hooks.on("dnd5e.restCompleted", guard(`${spec.identifier} option after a rest`, onRestCompleted));
  Hooks.on("renderItemSheet5e", guard(`${spec.identifier} sheet field`, onRenderItemSheet));
}
