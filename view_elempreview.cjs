const { execSync } = require("child_process");
const content = execSync("git show HEAD:src/app/projects/[id]/editor/ui.tsx", { cwd: "D:/WWW/ppt_pro", encoding: "utf8", maxBuffer: 3 * 1024 * 1024 });
const lines = content.split("\n");
// Find ElementPreview
let inElemPreview = false;
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("function ElementPreview")) {
    inElemPreview = true;
  }
  if (inElemPreview) {
    console.log((i+1) + ": " + lines[i]);
    if (inElemPreview && lines[i].trim() === "}" && i > 850) {
      break;
    }
  }
}
