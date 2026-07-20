const { execSync } = require("child_process");
const baseDir = "D:/WWW/ppt_pro";

// 1. Theme/font schema
console.log("=== DECK SCHEMA THEME ===");
let schema = execSync("git show HEAD:src/lib/deck/schema.ts", { cwd: baseDir, encoding: "utf8" });
let lines = schema.split("\n");
for (let i = 15; i < 26; i++) console.log(lines[i]);

// 2. Template themes
console.log("\n=== TEMPLATE THEMES ===");
let idxContent = execSync("git show HEAD:src/lib/templates/index.ts", { cwd: baseDir, encoding: "utf8" });
let bizReport = require(baseDir + "/src/lib/templates/business-report.json");
let eduCourse = require(baseDir + "/src/lib/templates/education-course.json");
let prodProposal = require(baseDir + "/src/lib/templates/product-proposal.json");
for (let t of [bizReport, eduCourse, prodProposal]) {
  console.log(t.id + ":", JSON.stringify(t.theme, null, 0).replace(/\n/g, " "));
}

// 3. Current deck in DB
console.log("\n=== CURRENT DECK THEME ===");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient({ datasources: { db: { url: "postgresql://ppt:ppt@localhost:55432/ppt_pro" } } });
async function checkDeck() {
  const deck = await prisma.deck.findUnique({ where: { id: "deck_4vhopakv3eb" }, select: { deckJson: true } });
  const json = deck.deckJson;
  console.log("Theme:", JSON.stringify(json.theme));
  console.log("Title:", json.title);
  console.log("Slide count:", json.slides.length);
  // Check first slide elements fonts
  const s = json.slides[0];
  console.log("Slide 0 elements:");
  for (let el of s.elements) {
    console.log("  " + el.type, el.role || "", el.fontSize || "", el.fontFamily || "", el.color || "");
  }
  await prisma.$disconnect();
}
checkDeck().then(() => process.exit(0));
