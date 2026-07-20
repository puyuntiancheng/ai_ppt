const { execSync } = require("child_process");
const baseDir = "D:/WWW/ppt_pro";

// Check Dockerfile for font setup
console.log("=== DOCKERFILE ===");
let dockerfile = execSync("git show HEAD:Dockerfile", { cwd: baseDir, encoding: "utf8" });
console.log(dockerfile);

// Check build-deck text element creation
console.log("\n=== BUILD-DECK TEXT ELEMENT ===");
let buildDeck = execSync("git show HEAD:src/lib/layout/build-deck.ts", { cwd: baseDir, encoding: "utf8" });
let lines = buildDeck.split("\n");
for (let i = 270; i < 310; i++) console.log((i+1) + ": " + (lines[i] || ""));
