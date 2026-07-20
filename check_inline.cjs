const fs = require("fs");
let editor = fs.readFileSync("D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx", "utf8");

// Find InlineTextEditor textarea styling  
let lines = editor.split("\n");
for (let i = 1120; i < 1155; i++) console.log("L" + (i+1) + ": " + (lines[i] || ""));

// Verify our changes
for (let i = 996; i < 1006; i++) console.log("L" + (i+1) + ": " + (lines[i] || ""));
