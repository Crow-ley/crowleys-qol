import { MODULE_ID, I18N } from "./constants.js";
import { escape } from "./util.js";
import { GROUPS, ADDED_CHOICES } from "./settings.js";

// The grouped settings window, with export to and import from a JSON file.

const FILE_KIND = "crowleys-qol-settings";

export function registerSettingsMenu() {
  game.settings.registerMenu(MODULE_ID, "settingsMenu", {
    name: `${I18N}.SettingsMenu.Name`,
    label: `${I18N}.SettingsMenu.Label`,
    hint: `${I18N}.SettingsMenu.Hint`,
    icon: "fa-solid fa-sliders",
    type: menuClass(),
    restricted: true
  });
}

/** Every setting the menu shows, in tab order. */
export function menuKeys() {
  return GROUPS.flatMap(group => group.keys);
}

const configOf = key => game.settings.settings.get(`${MODULE_ID}.${key}`);
const plain = value => (value instanceof Set ? [...value] : value);

let MenuClass;

/** Built on first use, since Foundry's application classes don't exist until the page has loaded. */
function menuClass() {
  MenuClass ??= class HaversackSettings extends foundry.applications.api.CategoryBrowser {
    static DEFAULT_OPTIONS = {
      // A fixed id, so opening the menu again replaces the window instead of adding a second one
      id: "crowleys-qol-settings",
      classes: ["crowleys-qol-settings"],
      window: { title: `${I18N}.SettingsMenu.Title`, icon: "fa-solid fa-sliders", resizable: true },
      position: { width: 780, height: 680 },
      form: { handler: saveForm, closeOnSubmit: true },
      actions: { resetDefaults, exportSettings, importSettings },
      subtemplates: {
        category: "templates/settings/config-category.hbs",
        sidebarFooter: "templates/category-browser/reset.hbs"
      }
    };

    static TABS = {};

    async _prepareCategoryData() {
      const categories = {};
      // What the form shows, so saving writes only what the user changed in this window
      this.loaded = {};
      for (const key of menuKeys()) this.loaded[key] = plain(game.settings.get(MODULE_ID, key));
      for (const group of GROUPS) {
        const entries = group.keys.map(key => settingEntry(key)).filter(Boolean);
        categories[group.id] = { id: group.id, label: `${I18N}.SettingsMenu.Groups.${group.id}`, entries };
      }
      return categories;
    }

    // Keep the order of GROUPS
    _sortCategories() {
      return 0;
    }

    async _onRender(context, options) {
      await super._onRender(context, options);
      const footer = this.element.querySelector("aside .form-footer");
      if (!footer || footer.querySelector("[data-action=exportSettings]")) return;
      footer.classList.add("crowleys-qol-settings-footer");
      for (const [action, icon, label] of [
        ["exportSettings", "fa-file-export", "Export"],
        ["importSettings", "fa-file-import", "Import"]
      ]) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.action = action;
        button.innerHTML = `<i class="fa-solid ${icon}" inert></i> ${escape(game.i18n.localize(`${I18N}.SettingsMenu.${label}`))}`;
        footer.append(button);
      }
    }
  };
  return MenuClass;
}

/** One row for core's settings template, built the way core's SettingsConfig builds its own. */
function settingEntry(key) {
  const config = configOf(key);
  if (!config) return null;
  const fields = foundry.data.fields;
  let field;
  if (config.type instanceof fields.DataField) field = config.type;
  else if (config.type === Boolean) field = new fields.BooleanField({ initial: config.default ?? false });
  else field = new fields.StringField({ required: true, blank: true });
  field.name = `${MODULE_ID}.${key}`;
  field.label ||= game.i18n.localize(config.name);
  field.hint ||= game.i18n.localize(config.hint);
  return { label: config.name, value: game.settings.get(MODULE_ID, key), field, menu: false };
}

/** Save what the user changed in this window. game.settings.set runs each setting's onChange, which empties the cache in util.js. */
export async function saveForm(event, form, formData) {
  const known = new Set(menuKeys());
  for (const [id, value] of Object.entries(formData.object)) {
    const key = id.slice(MODULE_ID.length + 1);
    if (!id.startsWith(`${MODULE_ID}.`) || !known.has(key)) continue;
    // Compared with what this window showed, so a change saved elsewhere meanwhile isn't put back
    const shown = this?.loaded && key in this.loaded ? this.loaded[key] : game.settings.get(MODULE_ID, key);
    if (sameValue(shown, value)) continue;
    try {
      await game.settings.set(MODULE_ID, key, value);
    } catch (err) {
      ui.notifications.error(err.message);
    }
  }
}

function sameValue(a, b) {
  a = plain(a);
  b = plain(b);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every(each => b.includes(each));
  return a === b;
}

/** Put the form back to the defaults. Nothing is saved until Save. */
function resetDefaults() {
  for (const key of menuKeys()) {
    const input = this.form?.elements.namedItem(`${MODULE_ID}.${key}`);
    const value = plain(configOf(key)?.default);
    if (!input || value === undefined) continue;
    if (input.type === "checkbox") input.checked = value;
    else input.value = value;
    input.dispatchEvent(new Event("change"));
  }
  ui.notifications.info("SETTINGS.ResetInfo", { localize: true });
}

/** Saved world settings, plus the migration flags so an import knows which choices the file already knew. */
export function exportData() {
  const settings = {};
  for (const key of menuKeys()) settings[key] = plain(game.settings.get(MODULE_ID, key));
  const flags = {};
  for (const { flag } of ADDED_CHOICES) flags[flag] = !!game.settings.get(MODULE_ID, flag);
  return {
    kind: FILE_KIND,
    version: game.modules.get(MODULE_ID)?.version,
    exported: new Date().toISOString(),
    settings,
    flags
  };
}

function exportSettings() {
  const name = `crowleys-qol-settings-${game.world?.id ?? "world"}.json`;
  foundry.utils.saveDataToFile(JSON.stringify(exportData(), null, 2), "text/json", name);
}

/**
 * Check an imported file. It is untrusted, so only keys the menu shows are taken, and only with a value
 * of the setting's own type and choices. Returns { apply: [[key, value]], skipped: [{ key, reason }] }, or null
 * when the file isn't one of ours.
 */
export function readImport(data) {
  const isObject = value => !!value && typeof value === "object" && !Array.isArray(value);
  if (!isObject(data) || data.kind !== FILE_KIND || !isObject(data.settings)) return null;
  const known = new Set(menuKeys());
  const apply = [];
  const skipped = [];
  for (const [key, value] of Object.entries(data.settings)) {
    if (!known.has(key)) {
      skipped.push({ key, reason: "Unknown" });
      continue;
    }
    const checked = checkValue(key, value);
    if (checked === undefined) skipped.push({ key, reason: "BadValue" });
    else {
      apply.push([key, checked.value]);
      // A list keeps its known choices and names the rest
      for (const dropped of checked.dropped) skipped.push({ key: `${key}: ${dropped}`, reason: "BadChoice" });
    }
  }

  // A file saved before a batch of new choices gets them ticked, as migrateSettings() did in this world
  const flags = isObject(data.flags) ? data.flags : {};
  const flagNames = new Set(ADDED_CHOICES.map(batch => batch.flag));
  for (const flag of Object.keys(flags)) if (!flagNames.has(flag)) skipped.push({ key: flag, reason: "Unknown" });
  for (const { flag, setting, keys } of ADDED_CHOICES) {
    const entry = apply.find(([key]) => key === setting);
    if (entry && flags[flag] !== true) entry[1] = [...new Set([...entry[1], ...keys])];
  }
  return { apply, skipped };
}

/** { value, dropped } if it fits the setting's type (a list loses unknown choices), else undefined. */
function checkValue(key, value) {
  const config = configOf(key);
  if (!config) return undefined;
  if (config.type === Boolean) return typeof value === "boolean" ? { value, dropped: [] } : undefined;
  if (config.type === String) return typeof value === "string" && value.length <= 1000 ? { value, dropped: [] } : undefined;
  if (config.type instanceof foundry.data.fields.SetField) {
    if (!Array.isArray(value)) return undefined;
    let choices = config.type.element?.choices;
    if (typeof choices === "function") choices = choices();
    const allowed = new Set(Object.keys(choices ?? {}));
    if (!value.every(each => typeof each === "string")) return undefined;
    const known = [...new Set(value.filter(each => allowed.has(each)))];
    // A list of nothing but unknown choices says nothing useful, so the world keeps its own
    if (value.length && !known.length) return undefined;
    return { value: known, dropped: [...new Set(value.filter(each => !allowed.has(each)))] };
  }
  return undefined;
}

async function importSettings() {
  if (!game.user.isGM) {
    ui.notifications.warn(`${I18N}.SettingsMenu.ImportGMOnly`, { localize: true });
    return;
  }
  const file = await pickFile();
  if (!file) return;
  let result = null;
  try {
    result = readImport(JSON.parse(await foundry.utils.readTextFromFile(file)));
  } catch (err) {
    result = null;
  }
  if (!result) {
    ui.notifications.error(`${I18N}.SettingsMenu.ImportNotOurs`, { localize: true });
    return;
  }
  const ok = await confirmImport(result);
  if (!ok) return;
  await applyImport(result);
  this.render();
}

/** Save the checked values. Exported for the smoke test. */
export async function applyImport({ apply }) {
  if (!game.user.isGM) return 0;
  let count = 0;
  for (const [key, value] of apply) {
    try {
      await game.settings.set(MODULE_ID, key, value);
      count++;
    } catch (err) {
      console.error(`${MODULE_ID} | importing ${key} failed`, err);
    }
  }
  ui.notifications.info(game.i18n.format(`${I18N}.SettingsMenu.ImportDone`, { count }));
  return count;
}

function confirmImport({ apply, skipped }) {
  const i18n = game.i18n;
  let content = `<p>${escape(i18n.format(`${I18N}.SettingsMenu.ImportConfirm`, { count: apply.length }))}</p>`;
  if (skipped.length) {
    const rows = skipped.slice(0, 20).map(({ key, reason }) =>
      `<li><code>${escape(String(key).slice(0, 60))}</code>: ${escape(i18n.localize(`${I18N}.SettingsMenu.Skip${reason}`))}</li>`);
    if (skipped.length > 20) rows.push(`<li>${escape(i18n.format(`${I18N}.SettingsMenu.SkipMore`, { count: skipped.length - 20 }))}</li>`);
    content += `<p>${escape(i18n.format(`${I18N}.SettingsMenu.ImportSkipped`, { count: skipped.length }))}</p><ul>${rows.join("")}</ul>`;
  }
  return foundry.applications.api.DialogV2.confirm({
    window: { title: `${I18N}.SettingsMenu.ImportTitle`, icon: "fa-solid fa-file-import" },
    content,
    rejectClose: false
  });
}

function pickFile() {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => resolve(null), { once: true });
    input.click();
  });
}
