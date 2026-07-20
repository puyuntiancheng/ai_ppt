const fs = require("fs");
let editor = fs.readFileSync("D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx", "utf8");
let lines = editor.split("\n");
// Check existing CSSProperties import
for (let i = 0; i < 10; i++) console.log("L" + (i+1) + ": " + lines[i]);
