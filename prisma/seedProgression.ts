/**
 * Progression Engine Seed Script
 * Run: npx ts-node --compiler-options '{"module":"CommonJS"}' prisma/seedProgression.ts
 */

import { PrismaClient } from '@prisma/client';
import { regenerateLevelTable, cumulativeXpToReach, xpForLevel, levelFromLifetimeXp, rankFromLevel } from '../src/lib/xpEngine';

const prisma = new PrismaClient();

async function main() {
  console.log('🚀 Seeding Progression Engine...');

  // 1. Upsert ProgressionSettings
  const settings = await prisma.progressionSettings.upsert({
    where: { id: 'singleton' },
    update: {},
    create: {
      id: 'singleton',
      baseXp: 100,
      growthFactor: 1.15,
      maxLevel: 100,
      dailyXpCap: 500,
      weeklyXpCap: 2000,
      globalMultiplier: 1.0,
    }
  });
  console.log('✅ ProgressionSettings seeded:', settings);

  // 2. Generate level table
  console.log('📊 Generating level requirements...');
  await regenerateLevelTable();
  console.log('✅ Level requirements seeded (100 levels)');

  // 3. Preview first 10 levels
  const levels = await prisma.levelRequirement.findMany({
    where: { level: { lte: 15 } },
    orderBy: { level: 'asc' }
  });
  console.log('\n📋 Level Preview:');
  for (const l of levels) {
    const reward = l.rewardJson ? JSON.parse(l.rewardJson) : [];
    const rewardDesc = reward.map((r: any) => r.description).join(' + ');
    console.log(`  Level ${String(l.level).padStart(3)}: need ${String(l.xpRequired).padStart(8)} lifetime XP | +${l.xpToNextLevel} to next | Reward: ${rewardDesc || 'none'}`);
  }

  // 4. Bootstrap existing users' UserProgression records
  console.log('\n👥 Bootstrapping existing users...');
  const profiles = await prisma.userProfile.findMany({
    select: { userId: true, xp: true, level: true }
  });

  let bootstrapped = 0;
  for (const profile of profiles) {
    const existing = await prisma.userProgression.findUnique({ where: { userId: profile.userId } });
    if (!existing) {
      const lifetimeXp = profile.xp;
      const calculatedLevel = levelFromLifetimeXp(lifetimeXp, settings.baseXp, settings.growthFactor, settings.maxLevel);
      const levelXpRequired = cumulativeXpToReach(calculatedLevel, settings.baseXp, settings.growthFactor);
      const currentXp = Math.max(0, lifetimeXp - levelXpRequired);
      const xpToNext = calculatedLevel < settings.maxLevel ? xpForLevel(calculatedLevel, settings.baseXp, settings.growthFactor) : 0;

      await prisma.userProgression.create({
        data: {
          userId: profile.userId,
          level: calculatedLevel,
          currentXp,
          lifetimeXp,
          xpToNextLevel: xpToNext,
          pendingRewards: '[]',
        }
      });

      // Sync profile mirror
      const rank = rankFromLevel(calculatedLevel);
      await prisma.userProfile.update({
        where: { userId: profile.userId },
        data: { level: calculatedLevel, rank }
      });

      bootstrapped++;
      console.log(`  ✓ User ${profile.userId}: XP=${lifetimeXp} → Level ${calculatedLevel} (${rank})`);
    } else {
      console.log(`  • User ${profile.userId}: already has UserProgression (Level ${existing.level})`);
    }
  }

  console.log(`\n✅ Bootstrapped ${bootstrapped} user(s)`);
  console.log('🎉 Progression Engine seeding complete!');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
