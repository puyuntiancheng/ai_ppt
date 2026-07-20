const { execSync } = require("child_process");
const baseDir = "D:/WWW/ppt_pro";

// Check globals.css font setup
console.log("=== GLOBALS.CSS FONT ===");
let css = execSync("git show HEAD:src/app/globals.css", { cwd: baseDir, encoding: "utf8" });
let lines = css.split("\n");
for (let i = 0; i < Math.min(lines.length, 30); i++) console.log((i+1) + ": " + lines[i]);

// Check how pptxgenjs uses font
console.log("\n=== PPTX EXPORT FONT ===");
let pptxProcessor = execSync("git show HEAD:src/worker/processors/export-pptx.ts", { cwd: baseDir, encoding: "utf8" });
lines = pptxProcessor.split("\n");
for (let i = 0; i < Math.min(lines.length, 40); i++) {
  if (lines[i].includes("font") || lines[i].includes("Font") || lines[i].includes("text")) {
    console.log((i+1) + ": " + lines[i]);
  }
}
