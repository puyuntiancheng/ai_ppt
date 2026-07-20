const { execSync } = require("child_process");
const content = execSync("git show HEAD:src/app/projects/[id]/editor/ui.tsx", { cwd: "D:/WWW/ppt_pro", encoding: "utf8", maxBuffer: 2 * 1024 * 1024 });
const lines = content.split("\n");
// Print lines 580-710 to see the toolbar and main layout
for (let i = 579; i < Math.min(710, lines.length); i++) {
  console.log((i+1) + ": " + lines[i]);
}
