const { execSync } = require("child_process");
let content = execSync("git show HEAD:src/lib/export/pptx.ts", { cwd: "D:/WWW/ppt_pro", encoding: "utf8" });
console.log(content);
