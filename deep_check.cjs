const fs = require("fs");
const editorPath = "D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx";
let editor = fs.readFileSync(editorPath, "utf8");

// Print exact lines around fontFamily to check formatting
let lines = editor.split("\n");
for (let i = 992; i < 1005; i++) {
  console.log("L" + (i+1) + ": [" + lines[i] + "]");
}

// Also check globals.css text-related properties
console.log("\n=== GLOBALS.CSS text ===");
let css = fs.readFileSync("D:/WWW/ppt_pro/src/app/globals.css", "utf8");
let cl = css.split("\n");
for (let i = 0; i < cl.length; i++) {
  if (cl[i].includes("text-rendering") || cl[i].includes("font-smooth") || cl[i].includes("font-kerning") || cl[i].includes("letter-spac") || cl[i].includes("line-height")) {
    console.log("CSS" + (i+1) + ": " + cl[i]);
  }
}
console.log("\nHas text-rendering:", css.includes("text-rendering"));
