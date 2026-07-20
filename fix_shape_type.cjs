const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/lib/layout/build-deck.ts";
let content = fs.readFileSync(path, "utf8");
content = content.replace(
  "    shape: deco.shape,",
  "    shape: deco.shape as ShapeElement['shape'],"
);
// Add import for ShapeElement if needed
if (!content.includes("import type { ShapeElement")) {
  content = content.replace(
    "import type {\n  DeckElement",
    "import type {\n  ShapeElement,\n  DeckElement"
  );
}
fs.writeFileSync(path, content, "utf8");
console.log("Fixed:", fs.readFileSync(path, "utf8").includes("ShapeElement['shape']"));
