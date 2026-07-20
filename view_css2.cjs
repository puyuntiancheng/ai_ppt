const { execSync } = require("child_process");
const content = execSync("git show HEAD:src/app/globals.css", { cwd: "D:/WWW/ppt_pro", encoding: "utf8" });
const lines = content.split("\n");
for (let i = 243; i < Math.min(270, lines.length); i++) {
  console.log((i+1) + ": " + lines[i]);
}
