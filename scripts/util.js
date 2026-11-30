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
  if (pickerAnchor?.isConnected && setting("inlinePickers")) {
    const picked = await pickInline({ title, icon, intro, options, initial, checkbox }, pickerAnchor);
    if (picked !== undefined) return picked;
  }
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

// The chat button being clicked, so a picker it opens can sit under it
let pickerAnchor = null;
let openInline = null;

/** engine.js sets this for the length of a click. */
export function setPickerAnchor(element) {
  pickerAnchor = element;
}

export function clearPickerAnchor(element) {
  if (pickerAnchor === element) pickerAnchor = null;
}

/**
 * pickOption() as a small list on the chat card, under the clicked button. Picking a row or Cancel closes it.
 * Returns undefined when there's no place for it, so the dialog opens instead.
 */
function pickInline({ title, icon, intro, options, initial, checkbox }, anchor) {
  // Wide panel buttons get the list right under them, small icons under their row
  const after = anchor.closest(".crowleys-qol-panel-buttons") ? anchor : anchor.closest(".crowleys-qol-mods");
  if (!after?.parentElement) return undefined;
  openInline?.(null);

  const box = document.createElement("div");
  box.classList.add("crowleys-qol-inline-pick");
  box.innerHTML = `<div class="crowleys-qol-inline-head">
      <i class="fa-solid ${escape(icon)}"></i><span>${escape(title)}</span>
      <button type="button" class="crowleys-qol-inline-cancel" title="${escape(game.i18n.localize(`${I18N}.Picker.Cancel`))}"><i class="fa-solid fa-xmark"></i></button>
    </div>
    ${intro ? `<p class="crowleys-qol-inline-intro">${intro}</p>` : ""}
    ${checkbox ? `<label class="crowleys-qol-inline-check">
      <input type="checkbox" ${checkbox.checked ? "checked" : ""} ${checkbox.locked ? "disabled" : ""}><span>${escape(checkbox.label)}</span>
    </label>` : ""}
    <div class="crowleys-qol-inline-options">${options.map((option, index) => `
      <button type="button" class="crowleys-qol-inline-option${option.value === initial ? " crowleys-qol-inline-initial" : ""}" data-index="${index}">
        <span>${escape(option.label)}</span>
        ${option.detail ? `<span class="crowleys-qol-inline-detail">${escape(option.detail)}</span>` : ""}
      </button>`).join("")}
    </div>`;

  return new Promise(resolve => {
    let watch = null;
    const finish = value => {
      if (openInline !== finish) return;
      openInline = null;
      clearInterval(watch);
      box.removeEventListener("keydown", onKey);
      box.remove();
      resolve(value);
    };
    const onKey = event => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      finish(null);
    };
    box.addEventListener("click", event => {
      const target = event.target instanceof Element ? event.target : null;
      const row = target?.closest(".crowleys-qol-inline-option");
      if (!row && !target?.closest(".crowleys-qol-inline-cancel")) return;
      event.preventDefault();
      event.stopPropagation();
      if (!row) return finish(null);
      const value = options[Number(row.dataset.index)]?.value ?? null;
      if (!checkbox) return finish(value);
      // A locked box keeps the state it was drawn with
      const ticked = checkbox.locked ? !!checkbox.checked : !!box.querySelector(".crowleys-qol-inline-check input")?.checked;
      finish(value === null ? null : { value, checked: ticked });
    });
    box.addEventListener("keydown", onKey);
    openInline = finish;
    after.after(box);
    box.scrollIntoView?.({ block: "nearest" });
    box.querySelector(".crowleys-qol-inline-initial, .crowleys-qol-inline-option")?.focus?.({ preventScroll: true });
    // A card redrawn while the list is open takes the list with it: treat that as Cancel
    watch = setInterval(() => { if (!box.isConnected) finish(null); }, 500);
  });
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
  // Named so a profiler shows which handler ran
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
