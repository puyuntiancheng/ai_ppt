const { execSync } = require("child_process");
const fs = require("fs");
const content = execSync("git show HEAD:src/app/globals.css", { cwd: "D:/WWW/ppt_pro", encoding: "utf8" });
// Find toolbar related styles
const lines = content.split("\n");
let inToolbar = false;
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("toolbar") || lines[i].includes("editor-toolbar") || lines[i].includes("editor-actions")) {
    inToolbar = true;
    console.log((i+1) + ": " + lines[i]);
  } else if (inToolbar && lines[i].trim() === "}") {
    inToolbar = false;
    console.log((i+1) + ": " + lines[i]);
  }
}
