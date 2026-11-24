// Lag probe. Paste into the F12 console, roll until it lags, then run lagReport().
(() => {
  if (window.lagReport) return console.log("lag probe already running");
  const SLOW_HOOK = 10;
  const SLOW_FRAME = 100;
  const started = performance.now();
  const hooks = new Map();
  const calls = new Map();
  const frames = [];
  const slow = [];

  const note = (map, key, ms) => {
    const s = map.get(key) ?? { count: 0, totalMs: 0, maxMs: 0 };
    s.count++;
    s.totalMs += ms;
    s.maxMs = Math.max(s.maxMs, ms);
    map.set(key, s);
  };

  // Our guard() wrappers all print the same, so the hook name carries the meaning
  const labelOf = (hook, entry) => {
    const text = String(entry.fn).replace(/\s+/g, " ").slice(0, 70);
    return `${hook} #${entry.id} ${entry.fn.name || text}`;
  };

  const timed = (map, key, fn, onSlow) => function (...args) {
    const t = performance.now();
    const after = () => {
      const ms = performance.now() - t;
      note(map, key, ms);
      if (onSlow && ms > SLOW_HOOK) onSlow(ms);
    };
    let result;
    try {
      result = fn.apply(this, args);
    } finally {
      after();
    }
    return result;
  };

  // v14 adds each hook name with defineProperty, so Object.entries() sees none of them
  for (const hook of Object.getOwnPropertyNames(Hooks.events)) {
    for (const entry of Hooks.events[hook]) {
      if (entry.fn.__lagProbe) continue;
      const label = labelOf(hook, entry);
      const original = entry.fn;
      entry.fn = timed(hooks, label, original, ms => {
        slow.push({ at: Math.round(performance.now() - started), label, ms: +ms.toFixed(1) });
        console.warn(`[lag probe] ${label}: ${ms.toFixed(1)} ms`, original);
      });
      entry.fn.__lagProbe = true;
    }
  }

  const wrapMethod = (owner, name, key) => {
    const original = owner?.[name];
    if (typeof original !== "function") return;
    owner[name] = function (...args) {
      const t = performance.now();
      const result = original.apply(this, args);
      const done = () => note(calls, key, performance.now() - t);
      if (result instanceof Promise) result.finally(done);
      else done();
      return result;
    };
  };
  wrapMethod(ui.chat, "updateMessage", "ui.chat.updateMessage (card redraw)");
  wrapMethod(ui.chat, "postOne", "ui.chat.postOne (new card)");
  wrapMethod(ChatMessage.implementation.prototype, "renderHTML", "ChatMessage#renderHTML");

  let observer = null;
  try {
    observer = new PerformanceObserver(list => {
      for (const frame of list.getEntries()) {
        if (frame.duration < SLOW_FRAME) continue;
        frames.push({
          at: Math.round(frame.startTime - started),
          ms: Math.round(frame.duration),
          blockingMs: Math.round(frame.blockingDuration ?? 0),
          // frame.scripts is frozen, so sort a copy
          scripts: [...(frame.scripts ?? [])].sort((a, b) => b.duration - a.duration).slice(0, 5).map(s => ({
            ms: Math.round(s.duration),
            invoker: s.invoker,
            file: (s.sourceURL ?? "").split("/").slice(-3).join("/"),
            fn: s.sourceFunctionName,
            layoutMs: Math.round(s.forcedStyleAndLayoutDuration ?? 0)
          }))
        });
      }
    });
    observer.observe({ type: "long-animation-frame", buffered: false });
  } catch (err) {
    console.warn("[lag probe] long-animation-frame not supported here, only hooks are timed", err);
  }

  window.lagReport = (save = true) => {
    const rows = map => [...map.entries()]
      .map(([name, s]) => ({ name, count: s.count, totalMs: +s.totalMs.toFixed(1), maxMs: +s.maxMs.toFixed(1) }))
      .sort((a, b) => b.totalMs - a.totalMs);
    const report = {
      seconds: Math.round((performance.now() - started) / 1000),
      user: game.user.isGM ? "GM" : "player",
      chatMessages: game.messages.size,
      chatCardsOnScreen: document.querySelectorAll("#chat .chat-message").length,
      domNodes: document.getElementsByTagName("*").length,
      heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      activeModules: game.modules.filter(m => m.active).map(m => `${m.id} ${m.version}`),
      slowFrames: frames,
      slowHooks: slow,
      hooks: rows(hooks).slice(0, 40),
      chat: rows(calls)
    };
    console.log("[lag probe] slow frames", frames);
    console.table(report.hooks.slice(0, 20));
    console.table(report.chat);
    if (save) foundry.utils.saveDataToFile(JSON.stringify(report, null, 2), "application/json", "lag-report.json");
    return report;
  };
  console.log("[lag probe] running. Roll until it lags, then type lagReport()");
})();
