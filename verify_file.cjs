const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/app/projects/[id]/outline/ui.tsx";
let content = fs.readFileSync(path, "utf8");
// Check Chinese is OK
console.log("Chinese ok:", content.includes("加载大纲中"));
console.log("Attempt 360:", content.includes("attempt < 360"));
console.log("Line 168:", content.split("\n")[167]);
