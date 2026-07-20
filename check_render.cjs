const { execSync } = require("child_process");
const baseDir = "D:/WWW/ppt_pro";

// Get full current editor ui.tsx with our changes to review the rendering code
let content = execSync("git show HEAD:src/app/projects/[id]/editor/ui.tsx", { cwd: baseDir, encoding: "utf8", maxBuffer: 3 * 1024 * 1024 });

// Check the text rendering section in ElementPreview
let lines = content.split("\n");
for (let i = 990; i < 1020; i++) console.log((i+1) + ": " + (lines[i] || ""));

// Also check the globals.css body font and slide-stage
let css = execSync("git show HEAD:src/app/globals.css", { cwd: baseDir, encoding: "utf8" });
let cssLines = css.split("\n");
for (let i = 345; i < <360; i++) console.log("CSS " + (i+1) + ": " + (cssLines[i] || ""));
