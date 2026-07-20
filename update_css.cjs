const { execSync } = require("child_process");
const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/app/globals.css";
let content = execSync("git show HEAD:src/app/globals.css", { cwd: "D:/WWW/ppt_pro", encoding: "utf8" });

// Replace old slide-row / slide-thumb-button styles with new thumbnail styles
const oldStyles = `.editor-slide-row {
  align-items: stretch;
  padding: 3px;
  border: 1px solid transparent;
  border-radius: 8px;
}

.slide-thumb-button {
  min-width: 0;
  justify-content: flex-start;
  background: #ffffff;
  font-variant-numeric: tabular-nums;
}`;

const newStyles = `.slide-thumb {
  position: relative;
  background: #ffffff;
  transition: transform 0.15s, box-shadow 0.15s;
}

.slide-thumb:hover {
  transform: translateY(-1px);
  box-shadow: 0 2px 8px rgba(0,0,0,0.08);
}

.slide-thumb-active:hover {
  transform: translateY(-1px);
  box-shadow: 0 2px 12px rgba(37,99,235,0.15);
}`;

content = content.replace(oldStyles, newStyles);

// Also update the slide-list padding for better thumbnail fit
content = content.replace(
  ".editor-slide-list {\n  padding: 14px;\n}",
  ".editor-slide-list {\n  padding: 10px 10px;\n  overflow-y: auto;\n}"
);

// Remove unused column button styles
content = content.replace(
  /\.editor-slide-list \.button[\s\S]*?white-space: nowrap;\n\}/,
  ""
);

fs.writeFileSync(path, content, "utf8");
console.log("CSS updated:", fs.readFileSync(path, "utf8").includes("slide-thumb:hover"));
