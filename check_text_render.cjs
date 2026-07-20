const fs = require("fs");
const base = "D:/WWW/ppt_pro";

// Get editor text rendering code
let editor = fs.readFileSync(base + "/src/app/projects/[id]/editor/ui.tsx", "utf8");
let lines = editor.split("\n");

// Find InlineTextEditor
let inInline = false;
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("function InlineTextEditor")) inInline = true;
  if (inInline) {
    console.log((i+1) + ": " + (lines[i] || ""));
    if (lines[i].trim() === "}" && i > 900) break;
  }
}

// Find text-related CSS
console.log("\n=== GLOBALS.CSS text ===");
let css = fs.readFileSync(base + "/src/app/globals.css", "utf8");
let cl = css.split("\n");
for (let i = 0; i < cl.length; i++) {
  if (cl[i].includes("slide-element") || cl[i].includes("text-rendering") || cl[i].includes("antialiased") || cl[i].includes("letter") || cl[i].includes("font-") || cl[i].includes("smooth")) {
    console.log("CSS" + (i+1) + ": " + cl[i]);
  }
}
