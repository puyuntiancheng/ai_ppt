const fs = require("fs");
let css = fs.readFileSync("D:/WWW/ppt_pro/src/app/globals.css", "utf8");

// Check what lines have font: inherit
let lines = css.split("\n");
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("font: inherit")) {
    console.log("CSS" + (i+1) + ": [" + lines[i].trim() + "]");
  }
}

// Fix: remove font:inherit explicitly
css = css.replace(/\s+font: inherit;/g, "");
css = css.replace("word-break: break-word;\n  cursor: move;", "word-break: break-word;\n  cursor: move;");

fs.writeFileSync("D:/WWW/ppt_pro/src/app/globals.css", css, "utf8");
console.log("font:inherit remaining:", css.includes("font: inherit"));
