import { MODULE_ID } from "./constants.js";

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
