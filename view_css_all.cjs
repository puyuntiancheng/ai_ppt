const { execSync } = require("child_process");
const content = execSync("git show HEAD:src/app/globals.css", { cwd: "D:/WWW/ppt_pro", encoding: "utf8" });
const lines = content.split("\n");
// Find slide-list and editor-slide-row styles
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("slide-list") || lines[i].includes("slide-row") || lines[i].includes("slide-thumb") || lines[i].includes("slide-stage") || lines[i].includes("editor-workspace") || lines[i].includes("editor-canvas") || lines[i].includes("slide-element")) {
    console.log((i+1) + ": " + lines[i]);
    // Print next few lines
    for (let j = i+1; j < Math.min(i+5, lines.length); j++) {
      if (lines[j].trim() === "}" || lines[j].trim() === "") break;
      console.log((j+1) + ": " + lines[j]);
    }
  }
}
