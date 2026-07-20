const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient({
  datasources: { db: { url: "postgresql://ppt:ppt@localhost:55432/ppt_pro" } }
});
async function main() {
  const projects = await prisma.project.findMany({
    select: { id: true, title: true, status: true, currentDeckId: true }
  });
  console.log("PROJECTS:", JSON.stringify(projects, null, 2));
  const decks = await prisma.deck.findMany({
    select: { id: true, projectId: true, revision: true }
  });
  console.log("DECKS:", JSON.stringify(decks, null, 2));
  // Get the succeeded job's result  
  const job = await prisma.job.findUnique({
    where: { id: "cmqynuy1m00036ndnmnvqypc9" },
    select: { id: true, status: true, resultJson: true }
  });
  console.log("SUCCEEDED_JOB:", JSON.stringify(job, null, 2).substring(0, 300));
  await prisma.$disconnect();
}
main();
