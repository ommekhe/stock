import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

try {
  const [upCount, xeCount, ldCount, psCount] = await Promise.all([
    prisma.userProgression.count(),
    prisma.xpEvent.count(),
    prisma.levelDefinition.count(),
    prisma.progressionSettings.count(),
  ]);
  console.log('UserProgression rows:', upCount);
  console.log('XpEvent rows:', xeCount);
  console.log('LevelDefinition rows:', ldCount);
  console.log('ProgressionSettings rows:', psCount);

  // Show a sample UserProgression row
  const sample = await prisma.userProgression.findFirst({ include: { user: { select: { username: true } } } });
  if (sample) {
    console.log('\nSample UserProgression:', JSON.stringify(sample, null, 2));
  } else {
    console.log('\nNO UserProgression rows found — seed needed!');
  }

  // Check if LevelDefinition table has levels
  const firstLevel = await prisma.levelDefinition.findFirst({ where: { level: 1 } });
  console.log('\nLevel 1 definition:', firstLevel ? 'EXISTS' : 'MISSING — seed needed!');
} catch (e) {
  console.error('Error:', e.message);
} finally {
  await prisma.$disconnect();
}
