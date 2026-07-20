const { execSync } = require("child_process");
const fs = require("fs");
const baseDir = "D:/WWW/ppt_pro";

// 1. Update Dockerfile - add Noto CJK fonts to runner stage
{
  let df = execSync("git show HEAD:Dockerfile", { cwd: baseDir, encoding: "utf8" });
  df = df.replace(
    "RUN apk add --no-cache openssl\n\nCOPY --from=builder /app ./",
    "RUN apk add --no-cache openssl font-noto-cjk\n\nCOPY --from=builder /app ./"
  );
  fs.writeFileSync(baseDir + "/Dockerfile", df, "utf8");
  console.log("[1/3] Dockerfile: added font-noto-cjk");
}

// 2. Update globals.css font stack
{
  let css = execSync("git show HEAD:src/app/globals.css", { cwd: baseDir, encoding: "utf8" });
  css = css.replace(
    'font-family: Arial, "Microsoft YaHei", sans-serif;',
    'font-family: "Noto Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", Arial, sans-serif;'
  );
  fs.writeFileSync(baseDir + "/src/app/globals.css", css, "utf8");
  console.log("[2/3] globals.css: updated font stack");
}

// 3. Update editor ui.tsx - text element rendering with font fallback
{
  const relPath = "src/app/projects/[id]/editor/ui.tsx";
  let ui = execSync("git show HEAD:" + relPath, { cwd: baseDir, encoding: "utf8", maxBuffer: 3 * 1024 * 1024 });
  
  // In the ElementPreview text rendering, add font fallback
  ui = ui.replace(
    'fontFamily: element.fontFamily,',
    `fontFamily: element.fontFamily
        ? element.fontFamily + ', "Noto Sans SC", "Noto Sans CJK SC", sans-serif'
        : '"Noto Sans SC", "Noto Sans CJK SC", sans-serif',`
  );
  
  // Also fix the InlineTextEditor fontFamily if it exists
  ui = ui.replace(
    /fontFamily:\s*element\.fontFamily/g,
    `fontFamily: element.fontFamily
        ? element.fontFamily + ', "Noto Sans SC", "Noto Sans CJK SC", sans-serif'
        : '"Noto Sans SC", "Noto Sans CJK SC", sans-serif'`
  );
  
  fs.writeFileSync(baseDir + "/" + relPath, ui, "utf8");
  console.log("[3/3] editor/ui.tsx: text elements now have font fallbacks");
}

// Verify all
for (let f of ["Dockerfile", "src/app/globals.css", "src/app/projects/[id]/editor/ui.tsx"]) {
  let c = fs.readFileSync(baseDir + "/" + f, "utf8");
  console.log(f + " has Noto:", c.includes("Noto"));
}
