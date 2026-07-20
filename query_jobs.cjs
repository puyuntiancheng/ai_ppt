const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient({
  datasources: { db: { url: "postgresql://ppt:ppt@localhost:55432/ppt_pro" } }
});
async function main() {
  try {
    const jobs = await prisma.job.findMany({
      where: { type: "GENERATE_OUTLINE" },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, type: true, status: true, errorCode: true, errorMessage: true, progress: true, attempts: true, createdAt: true, updatedAt: true }
    });
    console.log(JSON.stringify(jobs, null, 2));
  } catch(e) {
    console.error(e.message);
  }
  await prisma.$disconnect();
}
main();
