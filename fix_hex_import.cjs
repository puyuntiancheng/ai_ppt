const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/lib/templates/index.ts";
let content = fs.readFileSync(path, "utf8");

// Add hexColorSchema import
content = content.replace(
  "import { backgroundSchema, slideLayoutSchema, themeSchema } from '@/lib/deck/schema';",
  "import { backgroundSchema, hexColorSchema, slideLayoutSchema, themeSchema } from '@/lib/deck/schema';"
);

fs.writeFileSync(path, content, "utf8");
console.log("Has hexColorSchema:", fs.readFileSync(path, "utf8").includes("hexColorSchema"));
