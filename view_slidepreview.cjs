const { execSync } = require("child_process");
const content = execSync("git show HEAD:src/app/projects/[id]/editor/ui.tsx", { cwd: "D:/WWW/ppt_pro", encoding: "utf8", maxBuffer: 3 * 1024 * 1024 });
// Find SlidePreview component and the slide list section
const lines = content.split("\n");
let inSlidePreview = false;
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes("function SlidePreview")) {
    inSlidePreview = true;
  }
  if (inSlidePreview) {
    console.log((i+1) + ": " + lines[i]);
    if (inSlidePreview && lines[i].trim() === "}" && i > 750) {
      break;
    }
  }
}
