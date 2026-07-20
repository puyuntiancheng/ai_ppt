const fs = require("fs");
const base = "D:/WWW/ppt_pro";

// 1. globals.css - switch to subpixel rendering + remove font:inherit on slide-element
let css = fs.readFileSync(base + "/src/app/globals.css", "utf8");

// Body: subpixel > antialiased for thicker CJK
css = css.replace("-webkit-font-smoothing: antialiased;", "-webkit-font-smoothing: subpixel-antialiased;");

// slide-stage: subpixel + remove text-rendering (conflicts with subpixel)
css = css.replace(
  ".slide-stage .slide-stage text-rendering\n  text-rendering: optimizeLegibility;\n  -webkit-font-smoothing: antialiased;",
  ""
);
// Actually target just the slide-stage block
css = css.replace(
  /  position: relative;\n  width: min\(100%, 1060px\);\n  aspect-ratio: 16 \/ 9;\n  overflow: hidden;\n  text-rendering: optimizeLegibility;\n  -webkit-font-smoothing: antialiased;/,
  "  position: relative;\n  width: min(100%, 1060px);\n  aspect-ratio: 16 / 9;\n  overflow: hidden;\n  -webkit-font-smoothing: subpixel-antialiased;"
);

// slide-element: remove font:inherit + antialiased, add subpixel
css = css.replace(
  ".slide-element {\n  position: absolute;\n  white-space: pre-wrap;\n  overflow: hidden;\n  padding: 0;\n  text-rendering: optimizeLegibility;\n  -webkit-font-smoothing: antialiased;\n  word-break: break-word;\n  font: inherit;",
  ".slide-element {\n  position: absolute;\n  white-space: pre-wrap;\n  overflow: hidden;\n  padding: 0;\n  word-break: break-word;\n  -webkit-font-smoothing: subpixel-antialiased;"
);

// Remove font-feature-settings and text-rendering from body (subpixel mode works best without them)
css = css.replace(
  "  text-rendering: optimizeLegibility;\n  -webkit-font-smoothing: antialiased;\n  -moz-osx-font-smoothing: grayscale;\n  font-feature-settings: \"kern\" 1;",
  "  -webkit-font-smoothing: subpixel-antialiased;\n  -moz-osx-font-smoothing: auto;"
);

fs.writeFileSync(base + "/src/app/globals.css", css, "utf8");
console.log("[ok] globals.css: antialiased -> subpixel, font:inherit removed");

// 2. editor ui.tsx - remove letterSpacing, add explicit font-feature-settings
let editor = fs.readFileSync(base + "/src/app/projects/[id]/editor/ui.tsx", "utf8");

// Remove letterSpacing
editor = editor.replace(
  "      letterSpacing: '0.01em',\n      lineHeight: element.lineHeight,",
  "      lineHeight: element.lineHeight,"
);

// Add fontKerning for CJK
editor = editor.replace(
  "      textAlign: element.align ?? 'left'\n    };",
  "      textAlign: element.align ?? 'left',\n      fontKerning: 'normal'\n    };"
);

fs.writeFileSync(base + "/src/app/projects/[id]/editor/ui.tsx", editor, "utf8");
console.log("[ok] editor/ui.tsx: letterSpacing removed, fontKerning added");

// Verify
let css2 = fs.readFileSync(base + "/src/app/globals.css", "utf8");
console.log("subpixel-antialiased:", (css2.match(/subpixel-antialiased/g) || []).length);
console.log("antialiased (should be 0):", (css2.match(/: antialiased/g) || []).length);
console.log("font: inherit (should be 0):", css2.includes("font: inherit"));
