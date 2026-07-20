const { execSync } = require("child_process");
const content = execSync("git show HEAD:src/lib/deck/schema.ts", { cwd: "D:/WWW/ppt_pro", encoding: "utf8", maxBuffer: 2 * 1024 * 1024 });
const lines = content.split("\n");
for (let i = 119; i < Math.min(lines.length, 145); i++) {
  console.log((i+1) + ": " + lines[i]);
}
