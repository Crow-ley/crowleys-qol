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
 * A single-choice menu in Divine Smite's layout. `intro` is escaped HTML. Each option may have `detail` (a short cost,
 * drawn as a pill) and `text` (a line saying what it does). Returns the value or null.
 * With `checkbox` ({ label, checked, locked }) it returns { value, checked } instead.
 * Opened from a chat card button, it's a list on the card under the button, and a click on a row picks it.
 */
export async function pickOption({ title, icon, intro = "", options, confirm, initial = options[0]?.value, checkbox = null }) {
  const spot = inlineSpot();
  if (spot) return pickInline({ title, icon, intro, options, initial, checkbox }, spot);
  const rows = options.map(option => `<label class="crowleys-qol-strike">
      <input type="radio" name="pick" value="${escape(option.value)}" ${option.value === initial ? "checked" : ""}>
      <span>${escape(option.label)}</span>
      ${option.detail ? `<span class="crowleys-qol-strike-cost">${escape(option.detail)}</span>` : ""}
      ${option.text ? `<span class="crowleys-qol-strike-text">${escape(option.text)}</span>` : ""}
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

/**
 * DialogV2.wait() with the same config and answers. Opened from a chat card button, the form sits on the card
 * under the button with its buttons in a row below. `render` gets { element, form }, both the form.
 */
export function waitOnCard(config) {
  const spot = inlineSpot();
  if (!spot) return foundry.applications.api.DialogV2.wait(config);
  return showOnCard(spot, config.window ?? {}, (box, finish) => {
    const form = document.createElement("form");
    form.classList.add("crowleys-qol-inline-form");
    form.innerHTML = config.content ?? "";
    const bar = document.createElement("div");
    bar.classList.add("crowleys-qol-inline-buttons");
    for (const data of config.buttons ?? []) {
      // The x in the head does what a plain Cancel would
      if (data.action === "cancel" && !data.callback) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.choice = data.action;
      button.classList.add("crowleys-qol-inline-option");
      if (data.default) button.classList.add("crowleys-qol-inline-initial");
      button.innerHTML = `${data.icon ? `<i class="${escape(fullIcon(data.icon))}"></i>` : ""}<span>${escape(data.label ?? data.action)}</span>`;
      button.addEventListener("click", async event => {
        event.preventDefault();
        event.stopPropagation();
        // The button sits inside the form, so button.form works as in the dialog
        try {
          finish(data.callback ? await data.callback(event, button) : data.action);
        } catch (err) {
          console.error(`${MODULE_ID} | picker failed`, err);
          finish(null);
        }
      });
      bar.append(button);
    }
    form.append(bar);
    form.addEventListener("submit", event => event.preventDefault());
    // Enter presses the main button, as in the dialog
    form.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.target?.tagName === "BUTTON") return;
      const main = bar.querySelector(".crowleys-qol-inline-initial");
      if (!main) return;
      event.preventDefault();
      main.click();
    });
    box.append(form);
    config.render?.(new Event("render"), { element: form, form });
    return form.querySelector("input:not([disabled]), select") ?? bar.querySelector(".crowleys-qol-inline-initial");
  });
}

/** A condition with no duration shows on the token like one toggled from the token HUD (PHB 3.0.0's compendium ones don't). */
export function iconFor(effect) {
  const { CONDITIONAL, ALWAYS } = CONST.ACTIVE_EFFECT_SHOW_ICON;
  return effect.statuses?.size && effect.showIcon === CONDITIONAL && !effect.isTemporary ? ALWAYS : effect.showIcon;
}

/** Checkboxes where a tick past the limit unticks the oldest pick instead of greying the rest out. */
export function replaceOldestTick(boxes, fits, onChange) {
  const order = boxes.filter(box => box.checked);
  for (const box of boxes) {
    box.addEventListener("change", () => {
      const at = order.indexOf(box);
      if (at >= 0) order.splice(at, 1);
      if (box.checked) {
        order.push(box);
        while (order.length > 1 && !fits(order)) order.shift().checked = false;
      }
      onChange?.();
    });
  }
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

/** Where a picker goes on the card: after a wide panel button, or after a small icon's row. Null for the dialog. */
function inlineSpot() {
  if (!pickerAnchor?.isConnected || !setting("inlinePickers")) return null;
  const after = pickerAnchor.closest(".crowleys-qol-panel-buttons") ? pickerAnchor : pickerAnchor.closest(".crowleys-qol-mods");
  return after?.parentElement ? after : null;
}

function fullIcon(icon) {
  return /\bfa-(solid|regular|brands)\b/.test(icon ?? "") ? icon : `fa-solid ${icon ?? ""}`;
}

/**
 * A box on the card after `after`, with a title and an x. `fill(box, finish)` adds the body and returns what to focus.
 * The x, Escape, a newer picker or a card redraw close it with null.
 */
function showOnCard(after, { title = "", icon = "" }, fill) {
  openInline?.(null);
  const box = document.createElement("div");
  box.classList.add("crowleys-qol-inline-pick");
  box.innerHTML = `<div class="crowleys-qol-inline-head">
      <span class="crowleys-qol-inline-rule"></span><i class="${escape(fullIcon(icon))}"></i><span class="crowleys-qol-inline-title">${escape(title)}</span><span class="crowleys-qol-inline-rule"></span>
      <button type="button" class="crowleys-qol-inline-cancel" title="${escape(game.i18n.localize(`${I18N}.Picker.Cancel`))}"><i class="fa-solid fa-xmark"></i></button>
    </div>`;

  return new Promise(resolve => {
    let watch = null;
    const finish = value => {
      if (openInline !== finish) return;
      openInline = null;
      clearInterval(watch);
      box.remove();
      resolve(value);
    };
    box.querySelector(".crowleys-qol-inline-cancel").addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      finish(null);
    });
    box.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      finish(null);
    });
    openInline = finish;
    const focus = fill(box, finish);
    after.after(box);
    focus?.focus?.({ preventScroll: true });
    reveal(box);
    // A card redrawn while the box is open takes it with it: treat that as Cancel
    watch = setInterval(() => { if (!box.isConnected) finish(null); }, 500);
  });
}

/** Scroll the chat log so the whole box shows. Run after layout, and again once the entrance has played. */
function reveal(box) {
  const show = () => {
    if (!box.isConnected) return;
    for (let parent = box.parentElement; parent; parent = parent.parentElement) {
      if (!/(auto|scroll)/.test(getComputedStyle(parent).overflowY) || parent.scrollHeight <= parent.clientHeight) continue;
      const view = parent.getBoundingClientRect();
      const rect = box.getBoundingClientRect();
      // Foundry fades the bottom 5% of a chat log that isn't at its end, under its jump-to-bottom button
      const room = parent.clientHeight * 0.05 + 40;
      if (rect.bottom > view.bottom - room) {
        // Its bottom clear of the fade, but never past its own top
        let next = parent.scrollTop + Math.min(rect.bottom - view.bottom + room, rect.top - view.top);
        // Near the end, go all the way, so the fade and the button go too
        if (parent.scrollHeight - parent.clientHeight - next < room + 20) next = parent.scrollHeight;
        parent.scrollTop = next;
      } else if (rect.top < view.top) parent.scrollTop -= view.top - rect.top + 8;
      return;
    }
  };
  requestAnimationFrame(show);
  setTimeout(show, 200);
}

/** pickOption()'s list on the card: a click on a row picks it. */
function pickInline({ title, icon, intro, options, initial, checkbox }, spot) {
  return showOnCard(spot, { title, icon }, (box, finish) => {
    box.insertAdjacentHTML("beforeend", `${intro ? `<p class="crowleys-qol-inline-intro">${intro}</p>` : ""}
    ${checkbox ? `<label class="crowleys-qol-inline-check">
      <input type="checkbox" ${checkbox.checked ? "checked" : ""} ${checkbox.locked ? "disabled" : ""}><span>${escape(checkbox.label)}</span>
    </label>` : ""}
    <div class="crowleys-qol-inline-options">${options.map((option, index) => `
      <button type="button" class="crowleys-qol-inline-option${option.value === initial ? " crowleys-qol-inline-initial" : ""}" data-index="${index}">
        <span class="crowleys-qol-inline-name">${escape(option.label)}</span>
        ${option.detail ? `<span class="crowleys-qol-inline-detail">${escape(option.detail)}</span>` : ""}
        ${option.text ? `<span class="crowleys-qol-inline-text">${escape(option.text)}</span>` : ""}
      </button>`).join("")}
    </div>`);
    for (const row of box.querySelectorAll(".crowleys-qol-inline-options .crowleys-qol-inline-option")) {
      row.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        const value = options[Number(row.dataset.index)]?.value ?? null;
        if (!checkbox) return finish(value);
        // A locked box keeps the state it was drawn with
        const ticked = checkbox.locked ? !!checkbox.checked : !!box.querySelector(".crowleys-qol-inline-check input")?.checked;
        finish(value === null ? null : { value, checked: ticked });
      });
    }
    return box.querySelector(".crowleys-qol-inline-initial, .crowleys-qol-inline-option");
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

/** An effect change adding a condition immunity. A Set field's "add" is a union in Foundry v14, so the others stay. */
export function immunityChange(status) {
  return { key: "system.traits.ci.value", type: "add", value: status };
}

/** The actor's place in dnd5e's size list, -1 when unknown. */
export function sizeIndex(actor) {
  return Object.keys(CONFIG.DND5E?.actorSizes ?? {}).indexOf(actor?.system?.traits?.size);
}
