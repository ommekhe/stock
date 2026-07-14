import { PrismaClient } from '@prisma/client';
import { createPortfolioSnapshot } from '../lib/portfolio';
import { recordUserActivity } from '../lib/streak';
import { generateDailyMissionsForUser } from '../lib/missions';
import { updateMissionProgress } from '../lib/marketEngine';

const prisma = new PrismaClient();

async function runVerification() {
  console.log('🧪 Starting Dashboard Integrity Verification Test...');

  // 1. Create two test users if they don't exist
  const userAEmail = 'test_user_a@vstock.com';
  const userBEmail = 'test_user_b@vstock.com';

  // Cleanup old test records
  await prisma.user.deleteMany({
    where: { email: { in: [userAEmail, userBEmail] } }
  });

  const userA = await prisma.user.create({
    data: {
      email: userAEmail,
      passwordHash: 'PasswordSecure999!',
      profile: {
        create: {
          username: 'test_usera',
          avatar: '/avatars/avatar1.png'
        }
      },
      wallet: {
        create: {
          balance: 1000.0
        }
      }
    },
    include: { profile: true, wallet: true }
  });

  const userB = await prisma.user.create({
    data: {
      email: userBEmail,
      passwordHash: 'PasswordSecure999!',
      profile: {
        create: {
          username: 'test_userb',
          avatar: '/avatars/avatar2.png'
        }
      },
      wallet: {
        create: {
          balance: 2000.0
        }
      }
    },
    include: { profile: true, wallet: true }
  });

  console.log(`✓ Created test users: User A (${userA.id}), User B (${userB.id})`);

  // 2. Initialize daily missions
  await generateDailyMissionsForUser(userA.id);
  await generateDailyMissionsForUser(userB.id);

  const missionsA = await prisma.userMissionProgress.findMany({ where: { userId: userA.id } });
  const missionsB = await prisma.userMissionProgress.findMany({ where: { userId: userB.id } });

  if (missionsA.length !== 3 || missionsB.length !== 3) {
    throw new Error('❌ Mission initialization failed.');
  }
  console.log('✓ Successfully initialized 3 daily missions for both User A and User B');

  // 3. Record activities and verify independence
  // Update User A's missions
  await updateMissionProgress(userA.id, 'BUY_STOCKS', 2);
  
  const updatedMissionsA = await prisma.userMissionProgress.findMany({ where: { userId: userA.id } });
  const updatedMissionsB = await prisma.userMissionProgress.findMany({ where: { userId: userB.id } });

  const stocksA = updatedMissionsA.find(m => m.missionId === 'BUY_STOCKS');
  const stocksB = updatedMissionsB.find(m => m.missionId === 'BUY_STOCKS');

  if (stocksA?.progress !== 2 || stocksB?.progress !== 0) {
    throw new Error(`❌ Mission progress is not independent: A=${stocksA?.progress}, B=${stocksB?.progress}`);
  }
  console.log('✓ Verified: Daily mission progress is completely independent.');

  // 4. Verify streaks independence
  await recordUserActivity(userA.id, 'TRADE');
  
  const profileA = await prisma.userProfile.findUnique({ where: { userId: userA.id } });
  const profileB = await prisma.userProfile.findUnique({ where: { userId: userB.id } });

  if (profileA?.currentStreak !== 1 || profileB?.currentStreak !== 0) {
    throw new Error(`❌ Streaks are not independent: A=${profileA?.currentStreak}, B=${profileB?.currentStreak}`);
  }
  console.log('✓ Verified: Trading streaks are completely independent.');

  // 5. Verify portfolio snapshots independence
  await prisma.$transaction(async (tx) => {
    await createPortfolioSnapshot(tx, userA.id);
    await createPortfolioSnapshot(tx, userB.id);
  });

  const snapshotsA = await prisma.portfolioSnapshot.findMany({ where: { userId: userA.id } });
  const snapshotsB = await prisma.portfolioSnapshot.findMany({ where: { userId: userB.id } });

  if (snapshotsA.length !== 1 || snapshotsB.length !== 1) {
    throw new Error('❌ Portfolio snapshots not created.');
  }

  if (snapshotsA[0].totalNetWorth !== 1000.0 || snapshotsB[0].totalNetWorth !== 2000.0) {
    throw new Error(`❌ Snapshot value mismatch: A=${snapshotsA[0].totalNetWorth}, B=${snapshotsB[0].totalNetWorth}`);
  }
  console.log('✓ Verified: Portfolio snapshot values are independent and correct.');

  // Cleanup test users
  await prisma.user.deleteMany({
    where: { email: { in: [userAEmail, userBEmail] } }
  });

  console.log('🎉 All integrity verification assertions passed successfully!');
}

runVerification()
  .catch((err) => {
    console.error('❌ Verification failed:', err);
    process.exit(1);
  });
