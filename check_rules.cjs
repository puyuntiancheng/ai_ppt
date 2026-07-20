const fs = require("fs");
let css = fs.readFileSync("D:/WWW/ppt_pro/src/app/globals.css", "utf8");
let lines = css.split("\n");
// Check what rule was around line 42
for (let i = 36; i < 52; i++) console.log("CSS" + (i+1) + ": " + (lines[i] || ""));

// Verify the slide-element block is clean
for (let i = 363; i < 378; i++) console.log("CSS" + (i+1) + ": " + (lines[i] || ""));
