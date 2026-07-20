const { execSync } = require("child_process");
const baseDir = "D:/WWW/ppt_pro";

// Full pptx export processor
let pptx = execSync("git show HEAD:src/worker/processors/export-pptx.ts", { cwd: baseDir, encoding: "utf8" });
console.log(pptx.substring(0, 3000));
