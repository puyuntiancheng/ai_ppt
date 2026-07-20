const fs = require("fs");
const path = "D:/WWW/ppt_pro/src/app/globals.css";
let content = fs.readFileSync(path, "utf8");

// Replace editor-slide-row block
content = content.replace(
  /\.editor-slide-row \{[\s\S]*?\n\}/,
  `.slide-thumb {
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
}`
);

// Replace slide-thumb-button block
content = content.replace(
  /\.slide-thumb-button \{[\s\S]*?\n\}/,
  ""
);

// Remove icon-button since those elements are gone from sidebar
content = content.replace(
  /\.icon-button \{[\s\S]*?\n\}/,
  ""
);

// Update slide-list padding
content = content.replace(
  /(\.editor-slide-list \{\n  )padding: 14px;/,
  "$1padding: 8px 8px;\n  overflow-y: auto;"
);

// Remove the old button style reference  
content = content.replace(
  /\.editor-slide-list \.button \{[\s\S]*?\n\}\n*/,
  ""
);

fs.writeFileSync(path, content, "utf8");
console.log("CSS checks:");
console.log("Has slide-thumb:hover:", content.includes("slide-thumb:hover"));
console.log("No editor-slide-row:", !content.includes("editor-slide-row"));
console.log("Has overflow-y:", content.includes("overflow-y: auto"));
