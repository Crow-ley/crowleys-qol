import { MODULE_ID, I18N } from "./constants.js";

// Small helpers every file shares.

const cache = new Map();

/** A setting's value, kept until a setting changes. Foundry's own read searches every world setting. */
export function setting(key, namespace = MODULE_ID) {
  const id = `${namespace}.${key}`;
  if (!cache.has(id)) cache.set(id, game.settings.get(namespace, key));
  return cache.get(id);
}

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

let logCopy = null;
let logWatched = false;

/** The chat log as an array. game.messages.contents copies the whole log, so one copy serves the rest of the tick. */
export function chatLog() {
  if (!logWatched) {
    logWatched = true;
    for (const name of ["createChatMessage", "deleteChatMessage"]) Hooks.on(name, () => { logCopy = null; });
  }
  if (!logCopy) {
    logCopy = game.messages.contents;
    setTimeout(() => { logCopy = null; }, 0);
  }
  return logCopy;
}

/** Names are player data, so escape them before they go into HTML. */
export function escape(text) {
  return foundry.utils.escapeHTML(String(text ?? ""));
}

/**
 * A single-choice menu in Divine Smite's layout. `intro` is escaped HTML. Returns the value or null.
 * With `checkbox` ({ label, checked, locked }) it returns { value, checked } instead.
 */
export async function pickOption({ title, icon, intro = "", options, confirm, initial = options[0]?.value, checkbox = null }) {
  const rows = options.map(option => `<label class="crowleys-qol-strike">
      <input type="radio" name="pick" value="${escape(option.value)}" ${option.value === initial ? "checked" : ""}>
      <span>${escape(option.label)}</span>
      ${option.detail ? `<span class="crowleys-qol-strike-cost">${escape(option.detail)}</span>` : ""}
    </label>`).join("");
  const box = checkbox ? `<label class="crowleys-qol-strike">
      <input type="checkbox" name="extra" ${checkbox.checked ? "checked" : ""} ${checkbox.locked ? "disabled" : ""}>
      <span>${escape(checkbox.label)}</span>
    </label>` : "";
  const picked = await foundry.applications.api.DialogV2.wait({
    window: { title, icon: `fa-solid ${icon}` },
    content: `${intro ? `<p>${intro}</p>` : ""}<div class="crowleys-qol-strikes">${rows}</div>${box}`,
    rejectClose: false,
    buttons: [
      {
        action: "pick",
        label: confirm,
        icon: `fa-solid ${icon}`,
        default: true,
        callback: (event, button) => ({
          value: button.form.querySelector('input[name="pick"]:checked')?.value ?? null,
          checked: !!button.form.querySelector('input[name="extra"]')?.checked
        })
      },
      { action: "cancel", label: game.i18n.localize(`${I18N}.Picker.Cancel`) }
    ]
  });
  const raw = picked && typeof picked === "object" ? picked.value : picked;
  const value = options.find(option => String(option.value) === String(raw))?.value ?? null;
  if (!checkbox) return value;
  // A locked box keeps the state it was drawn with
  return value === null ? null : { value, checked: checkbox.locked ? !!checkbox.checked : picked.checked };
}

/** Take these statuses off an actor: an effect with only those statuses goes, one with others keeps them. */
export async function dropStatuses(actor, statuses) {
  const gone = new Set(statuses);
  const whole = [];
  for (const effect of actor?.effects ?? []) {
    const hit = [...(effect.statuses ?? [])].filter(status => gone.has(status));
    if (!hit.length) continue;
    if (hit.length === effect.statuses.size) whole.push(effect.id);
    else await effect.update({ statuses: [...effect.statuses].filter(status => !gone.has(status)) });
  }
  if (whole.length) await actor.deleteEmbeddedDocuments("ActiveEffect", whole);
}

/** Wrap a hook handler so an error is logged and never stops the roll that called the hook. */
export function guard(label, fn) {
  const report = err => console.error(`${MODULE_ID} | ${label} failed`, err);
  const handler = (...args) => {
    try {
      const result = fn(...args);
      return result instanceof Promise ? result.catch(report) : result;
    } catch (err) {
      report(err);
    }
  };
  // Named so profilers and tools/lag-probe.js show which handler ran
  Object.defineProperty(handler, "name", { value: `${MODULE_ID}: ${label}` });
  return handler;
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
