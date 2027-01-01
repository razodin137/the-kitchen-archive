#!/usr/bin/env node
/* Bundle the theme's ES modules into assets/built/index.js. Ghost serves only
 * assets/built/, so the modules are concatenated into one classic script with
 * import/export keywords stripped (same convention as ghost-writebook).
 * Usage: node bin/bundle.mjs [theme-dir] */
import fs from "node:fs"
import path from "node:path"

const themeDir = path.resolve(process.argv[2] || "the-kitchen-archive")
const order = [ "api", "render", "comments", "volumes", "recipe", "search", "share", "archive", "shell", "index" ]
let out = "/* Bundled theme script (generated from assets/js/*.js). */\n"

for (const name of order) {
  const file = path.join(themeDir, "assets", "js", `${name}.js`)
  const source = fs.readFileSync(file, "utf8")
    .replace(/^import .*$/gm, "")
    .replace(/^export (async function|function|class|const|let) /gm, "$1 ")
  out += `\n/* ${name}.js */\n${source.trim()}\n`
}

fs.writeFileSync(path.join(themeDir, "assets", "built", "index.js"), out)
console.log("bundled", path.join(themeDir, "assets", "built", "index.js"))
