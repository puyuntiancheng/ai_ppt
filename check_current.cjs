const fs = require("fs");
const content = fs.readFileSync("D:/WWW/ppt_pro/src/lib/templates/index.ts", "utf8");
const lines = content.split("\n");
for (let i = 6; i < 18; i++) {
  console.log((i+1) + ": " + lines[i]);
}
