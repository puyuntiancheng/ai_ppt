const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient({ datasources: { db: { url: "postgresql://ppt:ppt@localhost:55432/ppt_pro" } } });
async function main() {
  const deck = await prisma.deck.findUnique({ where: { id: "deck_4vhopakv3eb" }, select: { deckJson: true } });
  const json = deck.deckJson;
  console.log("=== Deck theme ===");
  console.log(JSON.stringify(json.theme, null, 2));

  for (let si = 0; si < Math.min(json.slides.length, 3); si++) {
    const s = json.slides[si];
    console.log("\n=== Slide " + si + " (" + s.layout + ") ===");
    for (let el of s.elements) {
      if (el.type === "text") {
        console.log("  TEXT [" + (el.role || "") + "] fontSize=" + el.fontSize + " bold=" + el.bold + " italic=" + el.italic + " color=" + el.color + " fontFamily=" + el.fontFamily + " align=" + el.align);
        console.log("    text=" + el.text.substring(0, 80));
      }
      if (el.type === "shape") {
        console.log("  SHAPE " + el.shape + " fill=" + el.fill + " stroke=" + el.stroke);
      }
    }
  }
  await prisma.$disconnect();
}
main();
