const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/lib/templates/index.ts";
let content = fs.readFileSync(path, "utf8");
const lines = content.split("\n");
for (let i = 12; i < 30; i++) {
  console.log((i+1) + ": " + (lines[i] || ""));
}
