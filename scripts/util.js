import { MODULE_ID, I18N } from "./constants.js";

// Small helpers every file shares.

const cache = new Map();

/** A setting's value, kept until a setting changes. Foundry's own read searches every world setting. */
export function setting(key, namespace = MODULE_ID) {
  const id = `${namespace}.${key}`;
  if (!cache.has(id)) cache.set(id, game.settings.get(namespace, key));
  return cache.get(id);
}

/** Is `entry` ticked in a multi-select setting? */
export function ticked(key, entry) {
  const value = setting(key);
  return value instanceof Set ? value.has(entry) : !!value?.includes?.(entry);
}

/** Is this rule ticked in the Condition Rules setting? */
export function ruleOn(key) {
  return ticked("conditionRules", key);
}

/** Empty the cache. settings.js calls this whenever a setting changes. */
export function forgetSettings() {
  cache.clear();
}

/** Names are player data, so escape them before they go into HTML. */
export function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}

/**
 * A single-choice menu laid out like Divine Smite's: one row per option with its detail on the right,
 * a confirm button and Cancel. `intro` is HTML the caller has escaped. Returns the value, or null.
 */
export async function pickOption({ title, icon, intro = "", options, confirm, initial = options[0]?.value }) {
  const rows = options.map(option => `<label class="crowleys-qol-strike">
      <input type="radio" name="pick" value="${escape(option.value)}" ${option.value === initial ? "checked" : ""}>
      <span>${escape(option.label)}</span>
      ${option.detail ? `<span class="crowleys-qol-strike-cost">${escape(option.detail)}</span>` : ""}
    </label>`).join("");
  const picked = await foundry.applications.api.DialogV2.wait({
    window: { title, icon: `fa-solid ${icon}` },
    content: `${intro ? `<p>${intro}</p>` : ""}<div class="crowleys-qol-strikes">${rows}</div>`,
    rejectClose: false,
    buttons: [
      {
        action: "pick",
        label: confirm,
        icon: `fa-solid ${icon}`,
        default: true,
        callback: (event, button) => button.form.querySelector('input[name="pick"]:checked')?.value ?? null
      },
      { action: "cancel", label: game.i18n.localize(`${I18N}.Picker.Cancel`) }
    ]
  });
  return options.find(option => String(option.value) === picked)?.value ?? null;
}

/** Wrap a hook handler so an error is logged and never stops the roll that called the hook. */
export function guard(label, fn) {
  const report = err => console.error(`${MODULE_ID} | ${label} failed`, err);
  return (...args) => {
    try {
      const result = fn(...args);
      return result instanceof Promise ? result.catch(report) : result;
    } catch (err) {
      report(err);
    }
  };
}

/** One capture listener on the page for clicks on `selector`. It still works when dnd5e copies a card's HTML. */
export function onPageClick(selector, handler) {
  window.addEventListener("click", event => {
    const button = event.target instanceof Element && event.target.closest(selector);
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    handler(button, event);
  }, true);
}
