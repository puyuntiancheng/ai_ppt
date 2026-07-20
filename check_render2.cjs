const { execSync } = require("child_process");
const baseDir = "D:/WWW/ppt_pro";
let ui = execSync("git show HEAD:src/app/projects/[id]/editor/ui.tsx", { cwd: baseDir, encoding: "utf8", maxBuffer: 3 * 1024 * 1024 });
let lines = ui.split("\n");
for (let i = 988; i < 1012; i++) console.log((i+1) + ": " + (lines[i] || ""));
console.log("---CSS---");
let css = execSync("git show HEAD:src/app/globals.css", { cwd: baseDir, encoding: "utf8" });
let cl = css.split("\n");
for (let i = 348; i < 362; i++) console.log("CSS" + (i+1) + ": " + (cl[i] || ""));
