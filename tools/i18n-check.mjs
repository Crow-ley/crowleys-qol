// Checks that every `${I18N}.…` key the scripts use exists in lang/en.json. A key with a ${...}
// part must match at least one existing key. Run `npm test` in this folder. Not part of the module.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = process.argv[2] ?? fileURLToPath(new URL("..", import.meta.url));
const lang = JSON.parse(readFileSync(join(repo, "lang/en.json"), "utf8"));
const keys = new Set();
(function walk(node, prefix) {
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") walk(value, path);
    else keys.add(path);
  }
})(lang, "");

function files(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith(".js") ? [path] : [];
  });
}

const WILD = "\u0000";

function check(file, raw, problems) {
  // Each ${...} becomes a wildcard
  const key = `CROWLEYS_QOL.${raw.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, WILD)}`;
  if (!key.includes(WILD)) {
    if (!keys.has(key)) problems.push(`${file}: missing ${key}`);
    return;
  }
  const quoted = key.split(WILD).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`^${quoted.join("[^.]+(?:\\.[^.]+)*")}$`);
  if (![...keys].some(each => regex.test(each))) problems.push(`${file}: no key matches ${key.replaceAll(WILD, "*")}`);
}

const problems = [];
let count = 0;
for (const file of files(join(repo, "scripts"))) {
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(/`\$\{I18N\}\.((?:[^`\\]|\\.|\$\{(?:[^{}]|\{[^{}]*\})*\})*?)`/g)) {
    count++;
    check(file, match[1], problems);
  }
  // advantage.js: text("Key", …) stands for `${I18N}.Advantage.Key`
  if (file.endsWith("advantage.js")) {
    for (const match of source.matchAll(/\btext\((?:"([^"]+)"|`([^`]+)`)/g)) {
      count++;
      check(file, `Advantage.${match[1] ?? match[2]}`, problems);
    }
    for (const match of source.matchAll(/\btext\(([a-zA-Z.]+ \? "[^"]+" : "[^"]+")/g)) {
      for (const each of match[1].matchAll(/"([^"]+)"/g)) {
        count++;
        check(file, `Advantage.${each[1]}`, problems);
      }
    }
  }
}
console.log(`${count} key uses checked against ${keys.size} keys in en.json`);
console.log(problems.length ? problems.join("\n") : "all keys found");
process.exit(problems.length ? 1 : 0);
