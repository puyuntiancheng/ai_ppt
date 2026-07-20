const fs = require("fs");
let css = fs.readFileSync("D:/WWW/ppt_pro/src/app/globals.css", "utf8");
let lines = css.split("\n");
for (let i = 375; i < 400; i++) console.log("CSS" + (i+1) + ": " + (lines[i] || ""));
