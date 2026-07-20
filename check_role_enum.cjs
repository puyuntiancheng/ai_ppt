const { execSync } = require("child_process");
const content = execSync("git show HEAD:src/lib/templates/index.ts", { cwd: "D:/WWW/ppt_pro", encoding: "utf8" });
const lines = content.split("\n");
for (let i = 0; i < 20; i++) {
  console.log((i+1) + ": " + lines[i]);
}
