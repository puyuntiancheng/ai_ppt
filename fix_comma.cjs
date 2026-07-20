const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/lib/templates/index.ts";
let content = fs.readFileSync(path, "utf8");
content = content.replace(
  "align: z.enum(['left', 'center', 'right']).optional()\n  decoration: z",
  "align: z.enum(['left', 'center', 'right']).optional(),\n  decoration: z"
);
fs.writeFileSync(path, content, "utf8");
const verify = fs.readFileSync(path, "utf8").split("\n")[13];
console.log("Line 14:", verify);
