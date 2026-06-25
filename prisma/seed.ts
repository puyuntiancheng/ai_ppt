import { prisma } from '../src/lib/db/prisma';
import { seedTemplates } from '../src/lib/db/template-seed';

async function main() {
  const count = await seedTemplates(prisma);
  console.log(`Seeded ${count} builtin templates`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
