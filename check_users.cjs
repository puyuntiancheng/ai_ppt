const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient({ datasources: { db: { url: "postgresql://ppt:ppt@localhost:55432/ppt_pro" } } });
async function main() {
  const users = await prisma.user.findMany({ select: { id: true, email: true, name: true } });
  console.log("USERS:", JSON.stringify(users, null, 2));
  await prisma.$disconnect();
}
main();
