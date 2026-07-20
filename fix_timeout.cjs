const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/app/projects/[id]/outline/ui.tsx";
let content = fs.readFileSync(path, "utf8");
// Replace polling attempts: 60 -> 360
content = content.replace(/for\s*\(let attempt = 0;\s*attempt < 60;\s*attempt \+= 1\)/, "for (let attempt = 0; attempt < 360; attempt += 1)");
fs.writeFileSync(path, content, "utf8");
console.log("DONE - replaced:", content.includes("attempt < 360"));
