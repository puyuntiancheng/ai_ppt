const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient({ datasources: { db: { url: "postgresql://ppt:ppt@localhost:55432/ppt_pro" } } });
async function main() {
  // Find the user's project jobs
  const jobs = await prisma.job.findMany({
    where: { projectId: "cmqrs1zzi0001eeibnmqbyi1e" },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { id: true, type: true, status: true, errorCode: true, errorMessage: true, attempts: true, createdAt: true, updatedAt: true }
  });
  console.log("USER_PROJECT_JOBS:", JSON.stringify(jobs, null, 2));
  // Check last outline job result
  const outlineJob = await prisma.job.findUnique({
    where: { id: "cmqynuy1m00036ndnmnvqypc9" },
    select: { id: true, status: true, outputJson: true, projectId: true }
  });
  console.log("LAST_OUTLINE_JOB:", JSON.stringify({ id: outlineJob?.id, status: outlineJob?.status, projectId: outlineJob?.projectId, hasOutput: !!outlineJob?.outputJson }));
  // Look at all recent outline jobs
  const recentOutlines = await prisma.job.findMany({
    where: { type: "GENERATE_OUTLINE", createdAt: { gte: new Date("2026-06-29T03:00:00Z") } },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, errorCode: true, errorMessage: true, projectId: true, createdAt: true, updatedAt: true }
  });
  console.log("RECENT_OUTLINES:", JSON.stringify(recentOutlines, null, 2));
  await prisma.$disconnect();
}
main();
