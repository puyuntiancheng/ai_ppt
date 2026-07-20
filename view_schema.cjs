const { execSync } = require("child_process");
const content = execSync("git show HEAD:src/lib/deck/schema.ts", { cwd: "D:/WWW/ppt_pro", encoding: "utf8", maxBuffer: 2 * 1024 * 1024 });
const lines = content.split("\n");
// Print the theme and slide related parts
for (let i = 0; i < Math.min(120, lines.length); i++) {
  console.log((i+1) + ": " + lines[i]);
}
