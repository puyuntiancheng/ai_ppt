const { execSync } = require("child_process");
const content = execSync("git show HEAD:src/app/projects/[id]/editor/ui.tsx", { cwd: "D:/WWW/ppt_pro", encoding: "utf8", maxBuffer: 2 * 1024 * 1024 });
// Find markDirty or save-related functions
const lines = content.split("\n");
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("SaveState") || lines[i].includes("saveDeck") || lines[i].includes("setSaveState") || lines[i].includes("dirty")) {
    console.log((i+1) + ": " + lines[i].trim());
  }
}
