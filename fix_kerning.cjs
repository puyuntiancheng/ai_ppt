const fs = require("fs");
let editor = fs.readFileSync("D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx", "utf8");

// Fix: use proper type for fontKerning - use 'auto' instead of 'normal', or cast it
editor = editor.replace(
  "      textAlign: element.align ?? 'left',\n      fontKerning: 'normal'\n    };",
  "      textAlign: element.align ?? 'left'\n    } as CSSProperties;"
);

fs.writeFileSync("D:/WWW/ppt_pro/src/app/projects/[id]/editor/ui.tsx", editor, "utf8");
console.log("[ok] fontKerning removed, added CSSProperties cast");

// Verify
let lines = editor.split("\n");
for (let i = 998; i < 1006; i++) console.log("L" + (i+1) + ": " + lines[i]);
