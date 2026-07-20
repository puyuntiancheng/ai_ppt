const fs = require("fs");
let css = fs.readFileSync("D:/WWW/ppt_pro/src/app/globals.css", "utf8");
let lines = css.split("\n");
console.log("=== slide-stage & slide-element CSS ===");
for (let i = 348; i < 380; i++) console.log("CSS" + (i+1) + ": " + (lines[i] || ""));

// Check editor text rendering - the actual JSX
let editor = fs.readFileSync("D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx", "utf8");
let el = editor.split("\n");
console.log("\n=== Text element rendering ===");
for (let i = 989; i < 1035; i++) console.log("L" + (i+1) + ": " + (el[i] || ""));
