#!/usr/bin/env node
/**
 * review-audit: mechanical checks for a Foundry VTT module, matching the rules in CLAUDE.md.
 *
 * Usage:  node review-audit.mjs [dir] [--out report.md] [--json out.json] [--strict] [--config file]
 *
 * No dependencies. It reads source with a small scanner (comments and string contents are blanked
 * before matching), so results are approximate: every finding names a file and line to check.
 * Optional config file "review-audit.config.json" in the audited directory:
 *   { "ignore": ["vendor"], "permissionHelpers": ["ownSpeaker"], "gmActionPatterns": ["registerSocketHandler\\("],
 *     "allowPrivate": ["_id", "_stats", "_source"], "rollInternalsFile": "rolls.js", "optChainPer1k": 60 }
 */
import fs from "node:fs";
import path from "node:path";

/* -------------------------------------------- */
/*  Arguments and config                        */
/* -------------------------------------------- */

const args = process.argv.slice(2);
const flag = name => {
  const index = args.indexOf(name);
  if (index === -1) return null;
  const value = args[index + 1];
  args.splice(index, 2);
  return value;
};
const outFile = flag("--out");
const jsonFile = flag("--json");
const configFile = flag("--config");
const strict = args.includes("--strict");
const root = path.resolve(args.find(arg => !arg.startsWith("--")) ?? ".");

const DEFAULTS = {
  ignore: [],
  extensions: [".js", ".mjs", ".ts"],
  permissionHelpers: [],
  gmActionPatterns: [],
  allowPrivate: ["_id", "_stats", "_source"],
  rollInternalsFile: "rolls.js",
  optChainPer1k: 60,
  similarity: 0.5,
  minTokens: 60,
  maxGmActions: 12
};
const configPath = configFile ?? path.join(root, "review-audit.config.json");
const config = { ...DEFAULTS, ...(fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath, "utf8")) : {}) };

const SKIP_DIRS = new Set(["node_modules", "dist", "build", "lang", "languages", "packs", "pack", "assets", "vendor",
  "lib", "libs", "docs", "test", "tests", "tools", "templates", "styles", "icons", "images", "fonts", ...config.ignore]);

/* -------------------------------------------- */
/*  Reading files                               */
/* -------------------------------------------- */

/** Every source file under `dir`, skipping build output, vendored code and minified bundles. */
function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* walk(full);
    } else if (config.extensions.includes(path.extname(entry.name)) && !/\.(min|config|d)\.[mc]?[jt]s$/.test(entry.name)) {
      const text = fs.readFileSync(full, "utf8");
      if (text.split("\n").some(line => line.length > 2000)) continue;
      yield { file: path.relative(root, full).split(path.sep).join("/"), text };
    }
  }
}

const REGEX_BEFORE = new Set(["(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^"]);

/**
 * Blank out comments and the contents of strings, templates and regex literals, keeping length and newlines.
 * Returns the code-only text, the strings found, and which lines carry a comment.
 */
function scan(text) {
  const out = text.split("");
  const commentLines = new Set();
  const strings = [];
  let line = 1;
  let last = "";
  let lastWord = "";
  const blank = (from, to) => {
    for (let i = from; i < to; i++) if (out[i] !== "\n") out[i] = " ";
  };
  const templateDepth = [];
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];
    if (char === "\n") { line++; continue; }
    if (char === "/" && next === "/") {
      const end = text.indexOf("\n", i);
      const stop = end === -1 ? text.length : end;
      blank(i, stop);
      commentLines.add(line);
      i = stop - 1;
      continue;
    }
    if (char === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end === -1 ? text.length : end + 2;
      for (let j = i; j < stop; j++) {
        if (text[j] === "\n") line++;
        commentLines.add(line);
      }
      blank(i, stop);
      i = stop - 1;
      continue;
    }
    if (char === "'" || char === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== char && text[j] !== "\n") j += text[j] === "\\" ? 2 : 1;
      strings.push({ value: text.slice(i + 1, j), line });
      blank(i + 1, j);
      i = j;
      last = char;
      continue;
    }
    if (char === "`" || (char === "}" && templateDepth.length && templateDepth.at(-1) === 0)) {
      if (char === "}") templateDepth.pop();
      let j = i + 1;
      const start = j;
      const startLine = line;
      let reopened = false;
      while (j < text.length) {
        if (text[j] === "\\") { j += 2; continue; }
        if (text[j] === "`") break;
        if (text[j] === "$" && text[j + 1] === "{") { reopened = true; break; }
        if (text[j] === "\n") line++;
        j++;
      }
      strings.push({ value: text.slice(start, j), line: startLine });
      blank(start, j);
      if (reopened) { templateDepth.push(0); i = j + 1; } else i = j;
      last = "`";
      continue;
    }
    if (templateDepth.length && char === "{") templateDepth[templateDepth.length - 1]++;
    if (templateDepth.length && char === "}") templateDepth[templateDepth.length - 1]--;
    if (char === "/" && (REGEX_BEFORE.has(last) || last === "" || ["return", "typeof", "case", "of", "in"].includes(lastWord))) {
      let j = i + 1;
      let inClass = false;
      while (j < text.length && text[j] !== "\n" && (inClass || text[j] !== "/")) {
        if (text[j] === "\\") j++;
        else if (text[j] === "[") inClass = true;
        else if (text[j] === "]") inClass = false;
        j++;
      }
      if (text[j] === "/") {
        blank(i + 1, j);
        i = j;
        last = "/";
        continue;
      }
    }
    if (/\s/.test(char)) continue;
    if (/[\w$]/.test(char)) {
      let j = i;
      while (j < text.length && /[\w$]/.test(text[j])) j++;
      lastWord = text.slice(i, j);
      last = "w";
      i = j - 1;
      continue;
    }
    last = char;
    lastWord = "";
  }
  return { code: out.join(""), commentLines, strings };
}

/* -------------------------------------------- */
/*  Functions                                   */
/* -------------------------------------------- */

/** Index of the bracket that closes the one at `open`. */
function closing(code, open) {
  const pairs = { "(": ")", "{": "}", "[": "]" };
  const want = pairs[code[open]];
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (code[i] === code[open]) depth++;
    else if (code[i] === want && --depth === 0) return i;
  }
  return -1;
}

/** Top-level functions, const arrow functions and class methods, with their bodies. */
function functionsIn(source) {
  const { code, lineOf } = source;
  const found = [];
  const add = (name, kind, at, searchFrom) => {
    const paren = code.indexOf("(", searchFrom);
    if (paren === -1) return;
    const parenEnd = closing(code, paren);
    if (parenEnd === -1) return;
    const brace = code.indexOf("{", parenEnd);
    if (brace === -1 || /[;]/.test(code.slice(parenEnd, brace))) return;
    const end = closing(code, brace);
    if (end === -1) return;
    found.push({ name, kind, file: source.file, line: lineOf(at), endLine: lineOf(end), body: code.slice(brace, end + 1),
      start: at, end });
  };
  for (const match of code.matchAll(/^(export\s+)?(default\s+)?(async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/gm)) {
    add(match[4], "function", match.index, match.index + match[0].length);
  }
  for (const match of code.matchAll(/^(export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*(async\s+)?(?=\(|[A-Za-z_$][\w$]*\s*=>)/gm)) {
    const after = match.index + match[0].length;
    if (code[after] !== "(") continue;
    const parenEnd = closing(code, after);
    if (parenEnd === -1 || !/^\s*=>\s*\{/.test(code.slice(parenEnd + 1, parenEnd + 12))) continue;
    add(match[2], "function", match.index, after);
  }
  for (const match of code.matchAll(/^[ \t]+(static\s+)?(async\s+)?(get\s+|set\s+)?\*?(#?[A-Za-z_$][\w$]*)\s*(?=\()/gm)) {
    if (["if", "for", "while", "switch", "catch", "function", "return", "await", "super", "constructor"].includes(match[4])) continue;
    add(match[4], "method", match.index, match.index + match[0].length);
  }
  return found;
}

const KEYWORDS = new Set(("const let var if else return await async function for of in new typeof null true false undefined this " +
  "switch case break continue try catch finally throw class extends super static get set yield delete instanceof void").split(" "));

/**
 * A function body as a set of 4-token runs. Property names and called names are kept; other identifiers
 * become one placeholder, so two copies that only rename their variables still match.
 */
function shingles(body) {
  const raw = body.match(/[A-Za-z_$][\w$]*|\d+|=>|===|!==|\?\.|\?\?|&&|\|\||[^\s\w]/g) ?? [];
  const tokens = raw.map((token, index) => {
    if (!/^[A-Za-z_$]/.test(token) || KEYWORDS.has(token)) return token;
    const property = raw[index - 1] === "." || raw[index - 1] === "?.";
    return property || raw[index + 1] === "(" ? token : "ID";
  });
  const set = new Set();
  for (let i = 0; i + 4 <= tokens.length; i++) set.add(tokens.slice(i, i + 4).join(" "));
  return { set, count: tokens.length };
}

function jaccard(a, b) {
  let shared = 0;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  for (const item of small) if (large.has(item)) shared++;
  return shared / (a.size + b.size - shared);
}

/* -------------------------------------------- */
/*  Load                                        */
/* -------------------------------------------- */

const sources = [];
for (const { file, text } of walk(root)) {
  const scanned = scan(text);
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  const lineOf = index => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid] <= index) low = mid; else high = mid - 1;
    }
    return low + 1;
  };
  sources.push({ file, text, ...scanned, lines: text.split("\n"), codeLines: scanned.code.split("\n"), lineOf });
}
if (!sources.length) {
  console.error(`review-audit: no source files found under ${root}`);
  process.exit(2);
}
const totalLines = sources.reduce((sum, source) => sum + source.lines.length, 0);
const allFunctions = sources.flatMap(functionsIn);
const allCode = sources.map(source => source.code).join("\n");

/** Every match of `pattern` in code (comments and strings blanked), as { file, line, text }. */
function grep(pattern, where = sources) {
  const hits = [];
  for (const source of where) {
    for (const match of source.code.matchAll(pattern)) {
      const line = source.lineOf(match.index);
      hits.push({ file: source.file, line, text: source.lines[line - 1].trim().slice(0, 140), match, source });
    }
  }
  return hits;
}

/** True when the line, or one of the three above it, carries a comment. */
function explained(source, line) {
  for (let i = line; i >= line - 3; i--) if (source.commentLines.has(i)) return true;
  return false;
}

/* -------------------------------------------- */
/*  Checks                                      */
/* -------------------------------------------- */

const checks = [];
/** Record one check. `level` is "block" (fix before release) or "review" (fix or justify in REVIEW.md). */
function check(id, level, title, rule, items, note = "") {
  checks.push({ id, level, title, rule, count: items.length, items, note });
}
const at = hit => `${hit.file}:${hit.line}`;

// 1. Shared logic
{
  const byName = new Map();
  for (const fn of allFunctions.filter(fn => fn.kind === "function")) {
    if (!byName.has(fn.name)) byName.set(fn.name, []);
    byName.get(fn.name).push(fn);
  }
  const duplicated = [...byName.entries()].filter(([, list]) => new Set(list.map(fn => fn.file)).size > 1)
    .sort((a, b) => b[1].length - a[1].length);
  check("dup-names", "block", "Same function name in more than one file", "§1",
    duplicated.map(([name, list]) => `\`${name}\` ×${list.length}: ${list.map(at).join(", ")}`));

  const sized = allFunctions.map(fn => ({ fn, ...shingles(fn.body) })).filter(entry => entry.count >= config.minTokens);
  const parent = sized.map((_, index) => index);
  const find = index => (parent[index] === index ? index : (parent[index] = find(parent[index])));
  const best = new Map();
  for (let i = 0; i < sized.length; i++) {
    for (let j = i + 1; j < sized.length; j++) {
      const a = sized[i];
      const b = sized[j];
      const ratio = Math.min(a.set.size, b.set.size) / Math.max(a.set.size, b.set.size);
      if (ratio < config.similarity) continue;
      if (a.fn.file === b.fn.file && a.fn.start <= b.fn.start && b.fn.end <= a.fn.end) continue;
      const score = jaccard(a.set, b.set);
      if (score < config.similarity) continue;
      parent[find(i)] = find(j);
      best.set(i, Math.max(best.get(i) ?? 0, score));
      best.set(j, Math.max(best.get(j) ?? 0, score));
    }
  }
  const clusters = new Map();
  sized.forEach((entry, index) => {
    if (!best.has(index)) return;
    const key = find(index);
    if (!clusters.has(key)) clusters.set(key, []);
    clusters.get(key).push({ ...entry.fn, score: best.get(index) });
  });
  const span = group => group.reduce((sum, fn) => sum + fn.endLine - fn.line + 1, 0);
  const groups = [...clusters.values()].sort((a, b) => span(b) - span(a));
  check("dup-bodies", "review", "Near-duplicate function bodies", "§1",
    groups.map(group => `${group.length} alike, ${span(group)} lines (${Math.round(100 * Math.min(...group.map(fn => fn.score)))}%+): ` +
      group.map(fn => `\`${fn.name}\` ${fn.file}:${fn.line}-${fn.endLine}`).join("; ")),
    `Bodies of ${config.minTokens}+ tokens sharing ${Math.round(config.similarity * 100)}%+ of their 4-token runs, variable names ignored.`);

  const exported = fn => /^export\b/.test(sources.find(each => each.file === fn.file).codeLines[fn.line - 1]);
  const unused = allFunctions.filter(fn => fn.kind === "function" && !exported(fn)
    && (allCode.match(new RegExp(`(?<![\\w$])(?<!(?<!\\.\\.)\\.)${fn.name.replace(/\$/g, "\\$")}(?![\\w$])`, "g")) ?? []).length <= 1);
  check("unused", "review", "Unexported functions never referenced", "§7", unused.map(fn => `\`${fn.name}\` ${at(fn)}`));
}

// 2. Changing core behaviour
{
  const proto = [
    ...grep(/(?<![\w$])prototype\s*(?:\?\.|\.)\s*[A-Za-z_$][\w$]*\s*=(?![=>])/g),
    ...grep(/\.prototype\s*\[[^\]\n]+\]\s*=(?![=>])/g),
    ...grep(/Object\.definePropert(?:y|ies)\(\s*[\w$.]*prototype/g)
  ];
  check("prototype-assign", "block", "Direct prototype assignment", "§2", proto.map(hit => `${at(hit)}  \`${hit.text}\``));

  const wraps = grep(/libWrapper\s*\.\s*register\s*\(/g);
  const wrapFiles = [...new Set(wraps.map(hit => hit.file))];
  check("libwrapper-scattered", "review", "libWrapper registrations outside one file", "§2",
    wrapFiles.length > 1 ? wrapFiles.map(file => `${file} (${wraps.filter(hit => hit.file === file).length})`) : [],
    `${wraps.length} registration(s) in ${wrapFiles.length} file(s).`);
  check("libwrapper-override", "block", "libWrapper OVERRIDE", "§2",
    sources.flatMap(source => source.strings.filter(string => string.value === "OVERRIDE")
      .filter(string => /libWrapper/.test(source.lines[string.line - 1] + (source.lines[string.line - 2] ?? "")))
      .map(string => `${source.file}:${string.line}`)));

  const allow = new Set(config.allowPrivate);
  // The module's own underscore members (methods it defines, fields it sets on `this`) are not someone else's internals.
  for (const fn of allFunctions) if (fn.name.startsWith("_")) allow.add(fn.name);
  for (const match of allCode.matchAll(/this\s*\.\s*(_[A-Za-z]\w*)\s*=(?![=>])/g)) allow.add(match[1]);
  const own = allow.size - config.allowPrivate.length;
  const privates = grep(/(?<![\w$])(?!this\b|super\b)([A-Za-z_$][\w$]*|\)|\])\s*(?:\?\.|\.)\s*(_[A-Za-z]\w*)/g)
    .filter(hit => !allow.has(hit.match[2]) && !/^_(total|evaluated|formula)$/.test(hit.match[2]));
  const wrappedPrivates = sources.flatMap(source => source.strings
    .filter(string => /\.prototype\._[A-Za-z]/.test(string.value) || /^[\w.]+\._[A-Za-z]\w*$/.test(string.value))
    .map(string => ({ file: source.file, line: string.line, source, text: source.lines[string.line - 1].trim().slice(0, 140) })));
  const unexplained = [...privates, ...wrappedPrivates].filter(hit => !explained(hit.source, hit.line));
  check("private-unexplained", "review", "Underscore (private) member used with no comment nearby", "§2",
    unexplained.map(hit => `${at(hit)}  \`${hit.text}\``),
    `${privates.length + wrappedPrivates.length} use(s) of underscore members on other objects in total (not counted: ${config.allowPrivate.join(", ")}, and ${own} underscore name(s) this module defines itself).`);
}

// 3. Rolls
{
  const writes = [
    ...grep(/\._(total|evaluated|formula)\s*=(?![=>])/g),
    ...grep(/\.results\s*\[[^\]\n]*\]\s*\.\s*(result|active|discarded)\s*=(?![=>])/g)
  ];
  const files = [...new Set(writes.map(hit => hit.file))];
  // Recomputing with the roll's own method is not an invented total; the core team's Crucible does it before the message exists.
  const recomputed = hit => /_total\s*=\s*[\w$.]+\._evaluateTotal\s*\(/.test(hit.source.codeLines[hit.line - 1]);
  const outside = writes.filter(hit => !hit.file.endsWith(config.rollInternalsFile) && !recomputed(hit));
  check("roll-internals", "block", "Writes to an evaluated roll's internals", "§3", outside.map(hit => `${at(hit)}  \`${hit.text}\``),
    `${writes.length} write(s) in ${files.length} file(s); ${writes.length - outside.length} are in ${config.rollInternalsFile}, the one file allowed to hold them.`);
}

// 4. Player-to-GM requests
{
  const patterns = [/CONFIG\s*\.\s*queries\s*\[[^\]\n]+\]\s*=(?![=>])/g, /(?<![\w$])(?:socket|socketlibSocket)\s*\.\s*register\s*\(/g,
    /game\s*\.\s*socket\s*\.\s*on\s*\(/g, /(?<![\w$.])registerSocketHandler\s*\(/g, ...config.gmActionPatterns.map(text => new RegExp(text, "g"))];
  const helpers = ["testUserPermission", "isOwner", "canUserModify", ...config.permissionHelpers];
  const permission = new RegExp(`(?<![\\w$])(${helpers.join("|")})(?![\\w$])`);
  const bodies = new Map();
  for (const fn of allFunctions) {
    if (!bodies.has(fn.name)) bodies.set(fn.name, []);
    bodies.get(fn.name).push(fn.body);
  }
  const memo = new Map();
  /** The permission call a body reaches, directly or through functions it calls (three levels deep), or "". */
  const reaches = (body, depth = 0, seen = new Set()) => {
    const direct = body.match(permission);
    if (direct) return direct[1];
    if (depth >= 3) return "";
    for (const call of new Set([...body.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)].map(match => match[1]))) {
      if (seen.has(call) || !bodies.has(call)) continue;
      seen.add(call);
      if (!memo.has(call)) memo.set(call, bodies.get(call).map(each => reaches(each, depth + 1, seen)).find(Boolean) ?? "");
      if (memo.get(call)) return `${call} → ${memo.get(call)}`;
    }
    return "";
  };
  /** The body of the handler written at `from`: a named function, or an inline one. */
  const handlerAt = (source, from, limit) => {
    const text = source.code.slice(from, limit);
    const named = text.match(/^\s*(?:[^,(){}]*,)?\s*([A-Za-z_$][\w$]*)\s*[),;}\n]/);
    if (named && bodies.has(named[1])) return { body: bodies.get(named[1]).join("\n"), label: named[1] };
    const inline = text.search(/=>\s*\{|function\b/);
    if (inline === -1) return null;
    const brace = source.code.indexOf("{", from + inline);
    const end = brace === -1 ? -1 : closing(source.code, brace);
    return end === -1 ? null : { body: source.code.slice(brace, end + 1), label: "inline" };
  };
  const actions = [];
  const dispatchers = [];
  for (const pattern of patterns) {
    for (const hit of grep(pattern)) {
      const source = hit.source;
      if (/^(export\s+)?(async\s+)?function\b/.test(source.codeLines[hit.line - 1].trim())) continue;
      const from = hit.match.index + hit.match[0].length;
      // A registration inside a loop over a table: the actions are the table's entries.
      const above = source.codeLines.slice(Math.max(0, hit.line - 4), hit.line).join("\n");
      const loop = above.match(/for\s*\(\s*(?:const|let)\s+[^)]*?\bof\s+(?:Object\s*\.\s*entries\s*\(\s*)?([A-Za-z_$][\w$]*)/);
      if (loop) {
        const table = source.code.match(new RegExp(`(?:const|let)\\s+${loop[1].replace(/\$/g, "\\$")}\\s*=\\s*\\{`));
        if (!table) { dispatchers.push(hit); continue; }
        const open = table.index + table[0].length - 1;
        const close = closing(source.code, open);
        let depth = 0;
        let entryStart = open + 1;
        for (let i = open + 1; i <= close; i++) {
          const char = source.code[i];
          if ("{[(".includes(char)) depth++;
          else if ("}])".includes(char)) depth--;
          if ((char === "," && depth === 0) || i === close) {
            const entry = source.code.slice(entryStart, i);
            const key = entry.match(/^\s*([A-Za-z_$][\w$]*|\s*)\s*:/);
            if (entry.trim()) {
              const colon = entry.indexOf(":");
              const value = colon === -1 ? entry : entry.slice(colon + 1);
              const declared = /(?<![\w$])(requires|permission|owns|owner)\s*:/.test(value);
              const names = [...value.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)/g)].map(match => match[1]).filter(name => bodies.has(name));
              const body = names.map(name => bodies.get(name).join("\n")).join("\n");
              const line = source.lineOf(entryStart + entry.search(/\S/));
              const name = key?.[1]?.trim() || source.strings.find(string => string.line === line)?.value || names[0] || "?";
              actions.push({ file: source.file, line, name, via: declared ? "declared in the table" : reaches(body), resolved: declared || !!body });
            }
            entryStart = i + 1;
          }
        }
        continue;
      }
      const lineEnd = source.code.indexOf("\n", from);
      const handler = handlerAt(source, from, from + 600) ?? null;
      const name = source.strings.find(string => string.line === hit.line)?.value ?? "";
      actions.push({ file: hit.file, line: hit.line, name, via: handler ? reaches(handler.body) : "", resolved: !!handler,
        text: source.code.slice(hit.match.index, lineEnd).trim() });
    }
  }
  const files = [...new Set(actions.map(action => action.file))];
  const label = action => `${at(action)}  ${action.name ? `"${action.name}"` : ""}`;
  check("gm-action-unchecked", "block", "GM-side action whose handler reaches no permission check", "§4",
    actions.filter(action => !action.via).map(action => `${label(action)}${action.resolved ? "" : " (handler not found: check by hand)"}`),
    `${actions.length} GM-side action(s) in ${files.length} file(s). An action passes when its handler, or a function it calls ` +
    `(three levels deep), calls one of: ${helpers.join(", ")}; or when its table entry declares \`requires:\`. ` +
    "Passing means a check exists, not that it covers every target: read each handler once." +
    (dispatchers.length ? ` Skipped as a dispatcher, not an action: ${dispatchers.map(at).join(", ")}.` : ""));
  check("gm-action-count", "review", `More than ${config.maxGmActions} GM-side actions, or registered in more than one file`, "§4",
    actions.length > config.maxGmActions || files.length > 1 ? files.map(file => `${file} (${actions.filter(action => action.file === file).length})`) : [],
    actions.length ? `Actions and the check each reaches: ${actions.map(action => `"${action.name}" (${action.via || "none"})`).join("; ")}.` : "");
}

// 5. Many clients
{
  const bare = grep(/game\s*\.\s*user\s*(?:\?\.|\.)\s*isGM/g);
  const guards = bare.filter(hit => /^\s*if\s*\(\s*!\s*game\s*\.\s*user\s*(?:\?\.|\.)\s*isGM[^\n]*\breturn\b/.test(hit.source.codeLines[hit.line - 1]));
  const active = grep(/activeGM|isActiveGM/g);
  check("bare-isgm-guard", "review", "`if (!game.user.isGM) return` guard (runs on every connected GM)", "§5",
    guards.map(hit => `${at(hit)}  \`${hit.text}\``),
    `${bare.length} use(s) of game.user.isGM against ${active.length} of activeGM.`);
  check("timers", "review", "setTimeout / setInterval", "§5", grep(/(?<![\w$.])(setTimeout|setInterval)\s*\(/g).map(hit => `${at(hit)}  \`${hit.text}\``));
  check("foreach-async", "block", "forEach(async ...) (writes are not awaited)", "§5", grep(/\.forEach\s*\(\s*async\b/g).map(hit => `${at(hit)}  \`${hit.text}\``));
}

// 6. Hooks
{
  const hooks = grep(/Hooks\s*\.\s*(on|once)\s*\(/g).map(hit => ({ ...hit, name: hit.source.strings.find(string => string.line === hit.line)?.value ?? "?" }));
  const byName = new Map();
  for (const hook of hooks) {
    if (!byName.has(hook.name)) byName.set(hook.name, []);
    byName.get(hook.name).push(hook);
  }
  const multi = [...byName.entries()].filter(([name, list]) => name !== "?" && list.length > 1).sort((a, b) => b[1].length - a[1].length);
  check("hook-multi", "review", "More than one listener on a hook name", "§6",
    multi.map(([name, list]) => `\`${name}\` ×${list.length}: ${[...new Set(list.map(hit => hit.file))].join(", ")}`));
  const files = [...new Set(hooks.map(hit => hit.file))];
  check("hook-scattered", "review", "Hook registrations spread over many files", "§6",
    files.length > 2 ? files.map(file => `${file} (${hooks.filter(hit => hit.file === file).length})`) : [],
    `${hooks.length} registration(s) of ${byName.size} hook name(s) in ${files.length} file(s).`);
}

// 7. Style
{
  const count = (text, pattern) => (text.match(pattern) ?? []).length;
  const total = count(allCode, /\?\./g);
  const dense = sources.map(source => ({ file: source.file, lines: source.lines.length, rate: 1000 * count(source.code, /\?\./g) / source.lines.length }))
    .filter(entry => entry.lines >= 100 && entry.rate > config.optChainPer1k).sort((a, b) => b.rate - a.rate);
  check("optional-chaining", "review", `Files over ${config.optChainPer1k} optional chains per 1,000 lines`, "§7",
    dense.map(entry => `${entry.file}: ${Math.round(entry.rate)} per 1,000 (${entry.lines} lines)`),
    `Whole module: ${Math.round(1000 * total / totalLines)} per 1,000 lines (${total} uses). dnd5e is at 33.`);
  const catches = grep(/catch\s*(\([^)]*\))?\s*\{\s*\}/g).filter(hit => {
    const last = hit.source.lineOf(hit.match.index + hit.match[0].length - 1);
    for (let line = hit.line; line <= last; line++) if (hit.source.commentLines.has(line)) return false;
    return true;
  });
  check("empty-catch", "block", "Empty catch block with no comment saying why", "§7", catches.map(hit => `${at(hit)}`));
  check("eval", "block", "eval / new Function", "§7", grep(/(?<![\w$.])eval\s*\(|new\s+(Async)?Function\s*\(/g).map(hit => `${at(hit)}  \`${hit.text}\``));
  check("version-shims", "review", "Version checks (single target version: no shims)", "§7",
    grep(/isNewerVersion|game\s*\.\s*release\s*\.\s*generation|game\s*\.\s*version\b|game\s*\.\s*system\s*\.\s*version/g).map(hit => `${at(hit)}  \`${hit.text}\``));
  const commented = sources.flatMap(source => source.lines.map((line, index) => ({ line, index }))
    .filter(({ line }) => /^\s*\/\/\s*(const|let|var|if\s*\(|for\s*\(|return\b|await\b|[\w$.]+\([^)]*\);?\s*$|[\w$.]+\s*=\s*[^=].*;\s*$|\}\s*(else)?\s*\{?\s*$)/.test(line))
    .map(({ line, index }) => `${source.file}:${index + 1}  \`${line.trim().slice(0, 100)}\``));
  check("commented-code", "review", "Commented-out code", "§7", commented);
  const undocumented = allFunctions.filter(fn => fn.kind === "function").filter(fn => {
    const source = sources.find(each => each.file === fn.file);
    return /^export\b/.test(source.codeLines[fn.line - 1]) && !source.commentLines.has(fn.line - 1);
  });
  check("no-jsdoc", "review", "Exported function with no doc comment", "§7", undocumented.map(fn => `\`${fn.name}\` ${at(fn)}`));
  check("large-files", "review", "Files over 800 lines", "§7",
    sources.filter(source => source.lines.length > 800).sort((a, b) => b.lines.length - a.lines.length).map(source => `${source.file}: ${source.lines.length} lines`));
}

// 0. Content covered by Foundry's AI content policy (text, images and audio must be human-made)
{
  const kinds = { image: /\.(png|jpe?g|webp|gif|avif|bmp)$/i, video: /\.(webm|mp4|m4v|ogv)$/i, audio: /\.(ogg|mp3|wav|flac|m4a)$/i, svg: /\.svg$/i };
  const tally = new Map();
  let strings = 0;
  const langFiles = [];
  const visit = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { visit(full); continue; }
      const folder = path.relative(root, dir).split(path.sep)[0] || ".";
      for (const [kind, pattern] of Object.entries(kinds)) {
        if (pattern.test(entry.name)) tally.set(`${kind} in ${folder}/`, (tally.get(`${kind} in ${folder}/`) ?? 0) + 1);
      }
      if (/(^|[\\/])lang(uages)?$/.test(path.relative(root, dir)) && entry.name.endsWith(".json")) {
        const count = (fs.readFileSync(full, "utf8").match(/:\s*"/g) ?? []).length;
        strings += count;
        langFiles.push(`${path.relative(root, full).split(path.sep).join("/")}: about ${count} strings`);
      }
    }
  };
  visit(root);
  check("policy-inventory", "review", "Content the AI content policy requires to be human-made (confirm each by hand)", "§0",
    [...langFiles, ...[...tally.entries()].map(([what, count]) => `${count} ${what}`)],
    "The script cannot tell who made these. UI labels, descriptions, images, video and audio must be human-made; " +
    "SVG counts as code; translations need a human reviewer who speaks the language.");
}

/* -------------------------------------------- */
/*  Report                                      */
/* -------------------------------------------- */

const blocking = checks.filter(each => each.level === "block" && each.count);
const review = checks.filter(each => each.level === "review" && each.count);
const lines = [];
lines.push(`# Review audit: ${path.basename(root)}`, "");
lines.push(`${sources.length} files, ${totalLines} lines, ${allFunctions.filter(fn => fn.kind === "function").length} functions.`, "");
lines.push(`**${blocking.length} blocking check(s) failed, ${review.length} to review.** Blocking items are fixed before a release. ` +
  "Review items are fixed or given a line in REVIEW.md saying why they stay.", "");
lines.push("| Check | Level | Count | Rule |", "|---|---|---|---|");
for (const each of checks) lines.push(`| ${each.title} | ${each.level} | ${each.count} | ${each.rule} |`);
for (const each of checks.filter(each => each.count || each.note)) {
  lines.push("", `## ${each.title} (${each.count})`, "");
  if (each.note) lines.push(each.note, "");
  const shown = each.items.slice(0, 60);
  for (const item of shown) lines.push(`- ${item}`);
  if (each.items.length > shown.length) lines.push(`- ... and ${each.items.length - shown.length} more (see --json)`);
}
const report = `${lines.join("\n")}\n`;
if (outFile) fs.writeFileSync(outFile, report); else process.stdout.write(report);
if (jsonFile) {
  fs.writeFileSync(jsonFile, JSON.stringify({ root, files: sources.length, lines: totalLines,
    checks: checks.map(({ id, level, title, rule, count, items, note }) => ({ id, level, title, rule, count, note, items })) }, null, 2));
}
if (outFile) console.log(`review-audit: ${blocking.length} blocking, ${review.length} to review -> ${outFile}`);
process.exit(strict && blocking.length ? 1 : 0);
