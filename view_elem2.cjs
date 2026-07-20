const { execSync } = require("child_process");
const content = execSync("git show HEAD:src/app/projects/[id]/editor/ui.tsx", { cwd: "D:/WWW/ppt_pro", encoding: "utf8", maxBuffer: 3 * 1024 * 1024 });
const lines = content.split("\n");
for (let i = 910; i < Math.min(lines.length, 980); i++) {
  console.log((i+1) + ": " + (lines[i] || ""));
}
