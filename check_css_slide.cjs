const fs = require("fs");
const content = fs.readFileSync("D:/WWW/ppt_pro/src/app/globals.css", "utf8");
const lines = content.split("\n");
for (let i = 290; i < 314; i++) {
  console.log((i+1) + ": " + (lines[i] || ""));
}
