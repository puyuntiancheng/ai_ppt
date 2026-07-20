const { execSync } = require("child_process");
const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/app/projects/[id]/outline/ui.tsx";

// Get original content from git
let content = execSync("git show HEAD:src/app/projects/[id]/outline/ui.tsx", {
  cwd: "D:/WWW/ppt_pro",
  encoding: "utf8",
  maxBuffer: 1024 * 1024
});

// Apply our change
content = content.replace(
  /for\s*\(let attempt = 0;\s*attempt < 60;\s*attempt \+= 1\)/,
  "for (let attempt = 0; attempt < 360; attempt += 1)"
);

fs.writeFileSync(path, content, "utf8");
console.log("Chinese ok:", content.includes("加载大纲中"));
console.log("Attempt 360:", content.includes("attempt < 360"));
