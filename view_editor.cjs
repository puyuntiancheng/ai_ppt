const { execSync } = require("child_process");
const content = execSync("git show HEAD:src/app/projects/[id]/editor/ui.tsx", { cwd: "D:/WWW/ppt_pro", encoding: "utf8", maxBuffer: 2 * 1024 * 1024 });
// Find the toolbar section
const lines = content.split("\n");
// Print lines 700-800 where the export buttons and polling functions are
for (let i = 699; i < Math.min(850, lines.length); i++) {
  console.log((i+1) + ": " + lines[i]);
}
