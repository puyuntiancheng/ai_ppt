const fs = require("fs");
const content = fs.readFileSync("D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx", "utf8");
// Count occurrences of the Noto font string
let count = (content.match(/Noto Sans SC/g) || []).length;
console.log("Noto references:", count);

// Check for any remaining duplicate ternaries
let lines = content.split("\n");
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("Noto Sans") && lines[i+1] && lines[i+1].includes("? element")) {
    console.log("POTENTIAL DUP at line", i+1);
    for (let j = i-2; j < i+5; j++) console.log("  " + (j+1) + ": " + (lines[j] || ""));
  }
}
