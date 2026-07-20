const { execSync } = require("child_process");
const fs = require("fs");
const baseDir = "D:/WWW/ppt_pro";

const files = [
  "src/app/dashboard/ui.tsx",
  "src/app/projects/new/ui.tsx",
  "src/app/projects/[id]/editor/ui.tsx"
];

for (const relPath of files) {
  const path = baseDir + "/" + relPath;
  // Get original from git
  let content = execSync("git show HEAD:" + relPath, {
    cwd: baseDir, encoding: "utf8", maxBuffer: 2 * 1024 * 1024
  });
  
  // Replace all polling limits: 60 -> 360, 120 -> 360
  content = content.replace(
    /for\s*\(let attempt = 0;\s*attempt < 60;\s*attempt \+= 1\)/g,
    "for (let attempt = 0; attempt < 360; attempt += 1)"
  );
  content = content.replace(
    /for\s*\(let attempt = 0;\s*attempt < 120;\s*attempt \+= 1\)/g,
    "for (let attempt = 0; attempt < 360; attempt += 1)"
  );
  
  fs.writeFileSync(path, content, "utf8");
  // Verify
  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes("attempt <")) {
      console.log(relPath + ":" + (i+1) + " " + lines[i].trim());
    }
  }
}
