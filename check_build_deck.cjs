const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/lib/layout/build-deck.ts";
let content = fs.readFileSync(path, "utf8");
const lines = content.split("\n");
for (let i = 247; i < 272; i++) {
  console.log((i+1) + ": " + (lines[i] || ""));
}
