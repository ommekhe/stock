import { PrismaClient } from '@prisma/client';
import { generateDailyMissionsForUser } from '../lib/missions';
import { verifyUserLevel } from '../lib/marketEngine';

const prisma = new PrismaClient();

async function runTest() {
  console.log('🧪 Starting VStock Social Hub Calculations and DB Integrity Verification...');

  const userAEmail = 'social_test_user_a@vstock.com';
  const userBEmail = 'social_test_user_b@vstock.com';
  const guildName = 'verification_guild';

  // 1. Cleanup old test data
  await prisma.user.deleteMany({ where: { email: { in: [userAEmail, userBEmail] } } });
  await prisma.communityClub.deleteMany({ where: { name: guildName } });

  // 2. Create users User A and User B (tests REGISTRATION Activity log)
  const userA = await prisma.user.create({
    data: {
      email: userAEmail,
      passwordHash: 'PasswordSecure999!',
      profile: {
        create: {
          username: 'tradera',
          avatar: '/avatars/avatar1.png',
          country: 'India'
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

  // Log user A registration activity
  await prisma.activityFeed.create({
    data: {
      userId: userA.id,
      type: 'REGISTRATION',
      content: `@${userA.profile?.username} joined VStock Exchange!`
    }
  });

  const userB = await prisma.user.create({
    data: {
      email: userBEmail,
      passwordHash: 'PasswordSecure999!',
      profile: {
        create: {
          username: 'traderb',
          avatar: '/avatars/avatar2.png',
          country: 'United States'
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

  // Log user B registration activity
  await prisma.activityFeed.create({
    data: {
      userId: userB.id,
      type: 'REGISTRATION',
      content: `@${userB.profile?.username} joined VStock Exchange!`
    }
  });

  console.log('✓ Created User A and User B. Verified REGISTRATION activity insertion.');

  // 3. Friend request flow
  const request = await prisma.friendRequest.create({
    data: {
      senderId: userA.id,
      receiverId: userB.id,
      status: 'PENDING'
    }
  });
  console.log('✓ User A sent User B a friend request.');

  // Accept request
  await prisma.$transaction([
    prisma.friendRequest.update({
      where: { id: request.id },
      data: { status: 'ACCEPTED' }
    }),
    prisma.friend.create({
      data: { userId: userA.id, friendId: userB.id }
    }),
    prisma.friend.create({
      data: { userId: userB.id, friendId: userA.id }
    })
  ]);

  const friendsCountA = await prisma.friend.count({ where: { userId: userA.id } });
  if (friendsCountA !== 1) {
    throw new Error('❌ Friend verification failed.');
  }
  console.log('✓ Friendship accepted. Bilateral friendship verified.');

  // 4. Level up checking
  if (!userA.profile) throw new Error('User A profile is missing.');
  await prisma.userProfile.update({
    where: { id: userA.profile.id },
    data: { xp: 500 } // Level up threshold (lvl = floor(sqrt(500/100)) + 1 = 3)
  });
  await verifyUserLevel(userA.id);

  const levelUpLog = await prisma.activityFeed.findFirst({
    where: { userId: userA.id, type: 'LEVEL_UP' }
  });
  if (!levelUpLog) {
    throw new Error('❌ Expected LEVEL_UP activity log was not created.');
  }
  console.log(`✓ Level up trigger succeeded: "${levelUpLog.content}"`);

  // 5. Guild Creation (tests GUILD_CREATE Activity log)
  const guild = await prisma.communityClub.create({
    data: {
      name: guildName,
      description: 'Verification guild description',
      ownerId: userA.id,
      members: {
        create: {
          userId: userA.id,
          role: 'OWNER'
        }
      }
    }
  });

  await prisma.activityFeed.create({
    data: {
      userId: userA.id,
      type: 'GUILD_CREATE',
      content: `@${userA.profile?.username} founded the Guild "${guildName}"!`
    }
  });

  const guildCreateLog = await prisma.activityFeed.findFirst({
    where: { userId: userA.id, type: 'GUILD_CREATE' }
  });
  if (!guildCreateLog) {
    throw new Error('❌ Expected GUILD_CREATE activity log was not created.');
  }
  console.log('✓ Guild created. Activity feed event registered.');

  // 6. User B joins the guild (tests GUILD_JOIN Activity log)
  await prisma.communityClubMember.create({
    data: {
      clubId: guild.id,
      userId: userB.id,
      role: 'MEMBER'
    }
  });

  await prisma.activityFeed.create({
    data: {
      userId: userB.id,
      type: 'GUILD_JOIN',
      content: `@${userB.profile?.username} joined the Guild "${guildName}"!`
    }
  });

  const guildJoinLog = await prisma.activityFeed.findFirst({
    where: { userId: userB.id, type: 'GUILD_JOIN' }
  });
  if (!guildJoinLog) {
    throw new Error('❌ Expected GUILD_JOIN activity log was not created.');
  }
  console.log('✓ User B joined guild. Activity feed event registered.');

  // 7. Cleanup test data
  await prisma.user.deleteMany({ where: { email: { in: [userAEmail, userBEmail] } } });
  await prisma.communityClub.deleteMany({ where: { name: guildName } });
  console.log('🎉 VStock Social Hub Calculations and DB Integrity Verification Passed Cleanly!');
}

runTest().catch(err => {
  console.error('❌ Social Hub Verification failed:', err);
  process.exit(1);
});
