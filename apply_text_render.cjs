const fs = require("fs");
const base = "D:/WWW/ppt_pro";

// 1. Fix globals.css: add text rendering optimizations
let css = fs.readFileSync(base + "/src/app/globals.css", "utf8");

// Add text rendering to body
css = css.replace(
  "font-family: \"Noto Sans SC\", \"Noto Sans CJK SC\", \"Microsoft YaHei\", \"PingFang SC\", Arial, sans-serif;",
  'font-family: "Noto Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", Arial, sans-serif;\n  text-rendering: optimizeLegibility;\n  -webkit-font-smoothing: antialiased;\n  -moz-osx-font-smoothing: grayscale;\n  font-feature-settings: "kern" 1;'
);

// Add text rendering to slide-stage
css = css.replace(
  ".slide-stage {\n  position: relative;\n  width: min(100%, 1060px);\n  aspect-ratio: 16 / 9;\n  overflow: hidden;",
  ".slide-stage {\n  position: relative;\n  width: min(100%, 1060px);\n  aspect-ratio: 16 / 9;\n  overflow: hidden;\n  text-rendering: optimizeLegibility;\n  -webkit-font-smoothing: antialiased;"
);

// Add text rendering to slide-element
css = css.replace(
  ".slide-element {\n  position: absolute;\n  white-space: pre-wrap;\n  overflow: hidden;\n  padding: 0;",
  ".slide-element {\n  position: absolute;\n  white-space: pre-wrap;\n  overflow: hidden;\n  padding: 0;\n  text-rendering: optimizeLegibility;\n  -webkit-font-smoothing: antialiased;\n  word-break: break-word;"
);

fs.writeFileSync(base + "/src/app/globals.css", css, "utf8");

// 2. Fix editor ui.tsx: ensure fontFamily uses proper CSS syntax and add letter-spacing
let editor = fs.readFileSync(base + "/src/app/projects/[id]/editor/ui.tsx", "utf8");

// The current fontFamily assignment is correct (multi-line ternary)
// Add letter-spacing to CJK text for better readability
editor = editor.replace(
  "      lineHeight: element.lineHeight,\n      textAlign: element.align ?? 'left'",
  "      letterSpacing: '0.01em',\n      lineHeight: element.lineHeight,\n      textAlign: element.align ?? 'left'"
);

fs.writeFileSync(base + "/src/app/projects/[id]/editor/ui.tsx", editor, "utf8");

// Verify
console.log("CSS text-rendering:", css.includes("text-rendering: optimizeLegibility"));
console.log("CSS slide-element text-rendering:", css.includes(".slide-element") && css.includes("text-rendering"));
console.log("Editor letter-spacing:", editor.includes("letterSpacing"));
