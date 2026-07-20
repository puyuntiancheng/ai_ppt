const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/lib/layout/build-deck.ts";
let content = fs.readFileSync(path, "utf8");

// Fix the type assertion
content = content.replace(
  "    shape: deco.shape as ShapeElement['shape'],",
  "    shape: deco.shape as 'rect' | 'roundRect' | 'ellipse' | 'line',"
);

fs.writeFileSync(path, content, "utf8");
console.log("Fixed:", fs.readFileSync(path, "utf8").includes("'rect' | 'roundRect' | 'ellipse' | 'line'"));
