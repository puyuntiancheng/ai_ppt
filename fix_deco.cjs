const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/lib/layout/build-deck.ts";
let content = fs.readFileSync(path, "utf8");
content = content.replace(
  "  const deco = slot.decoration;",
  "  const deco = slot.decoration!;"
);
fs.writeFileSync(path, content, "utf8");
console.log("Fixed:", fs.readFileSync(path, "utf8").includes("const deco = slot.decoration!;"));
