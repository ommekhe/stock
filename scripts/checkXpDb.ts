import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const upCount = await prisma.userProgression.count();
  const xeCount = await prisma.xpEvent.count();
  const ldCount = await prisma.levelRequirement.count();
  const psCount = await prisma.progressionSettings.count();
  
  console.log('=== XP DB Check ===');
  console.log('UserProgression rows:', upCount);
  console.log('XpEvent rows:', xeCount);
  console.log('LevelRequirement rows:', ldCount);
  console.log('ProgressionSettings rows:', psCount);

  if (upCount > 0) {
    const sample = await prisma.userProgression.findFirst({
      include: { user: { select: { id: true, email: true } } }
    });
    console.log('\nSample UserProgression:', JSON.stringify(sample, null, 2));
  } else {
    console.log('\nNO UserProgression rows — awardXp is NOT being called!');
  }
  
  if (ldCount === 0) {
    console.log('LevelRequirement table EMPTY — seed not run!');
  }
}

main()
  .catch(e => console.error('Error:', e))
  .finally(() => prisma.$disconnect());
