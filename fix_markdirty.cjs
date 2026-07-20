const { execSync } = require("child_process");
const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx";
let content = fs.readFileSync(path, "utf8");
content = content.replace("    markDirty();", "    setSaveState('dirty');");
fs.writeFileSync(path, content, "utf8");
console.log("Fixed - has setSaveState:", content.includes("setSaveState('dirty');"));
