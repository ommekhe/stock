import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;

    const { searchParams } = new URL(req.url);
    const clubId = searchParams.get('clubId');

    if (clubId) {
      // Fetch details of a specific Guild
      const guild = await prisma.communityClub.findUnique({
        where: { id: clubId },
        include: {
          members: {
            include: {
              user: {
                include: { profile: true }
              }
            }
          },
          announcements: {
            orderBy: { createdAt: 'desc' }
          },
          missions: true,
          events: {
            orderBy: { startDate: 'asc' }
          }
        }
      });

      if (!guild) {
        return NextResponse.json({ error: 'Guild not found' }, { status: 404 });
      }

      // Calculate Guild aggregated statistics
      const memberIds = guild.members.map(m => m.userId);

      // Guild Net Worth
      const wallets = await prisma.userWallet.findMany({
        where: { userId: { in: memberIds } }
      });
      const holdings = await prisma.holding.findMany({
        where: { userId: { in: memberIds } },
        include: { asset: true }
      });

      let totalNetWorth = 0;
      for (const mId of memberIds) {
        const cash = wallets.find(w => w.userId === mId)?.balance ?? 0.0;
        const portVal = holdings
          .filter(h => h.userId === mId)
          .reduce((sum, h) => sum + h.quantity * h.asset.currentPrice, 0.0);
        totalNetWorth += (cash + portVal);
      }

      // Guild Total Trades
      const tradeCount = await prisma.trade.count({
        where: {
          OR: [
            { buyerId: { in: memberIds } },
            { sellerId: { in: memberIds } }
          ]
        }
      });

      return NextResponse.json({
        success: true,
        guild: {
          ...guild,
          aggregatedNetWorth: totalNetWorth,
          aggregatedTrades: tradeCount,
          memberCount: guild.members.length
        }
      });
    }

    // List all guilds
    const guilds = await prisma.communityClub.findMany({
      include: {
        members: true
      },
      orderBy: {
        level: 'desc'
      }
    });

    return NextResponse.json({
      success: true,
      guilds: guilds.map(g => ({
        ...g,
        memberCount: g.members.length
      }))
    });
  } catch (error: any) {
    console.error('Fetch guilds error:', error);
    return NextResponse.json({ error: 'Server error retrieving guilds' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;
    const body = await req.json();
    const { action, name, description, avatarUrl, bannerUrl, region, privacy, clubId, targetUserId, donationAmount } = body;

    const userProfile = await prisma.userProfile.findUnique({ where: { userId } });
    if (!userProfile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    if (action === 'CREATE_GUILD') {
      if (!name || !description) {
        return NextResponse.json({ error: 'Guild name and description are required.' }, { status: 400 });
      }

      // Priority checks or validations
      const existing = await prisma.communityClub.findUnique({ where: { name } });
      if (existing) {
        return NextResponse.json({ error: 'A guild with this name already exists.' }, { status: 400 });
      }

      // Verify that user is not already in a guild
      const currentMembership = await prisma.communityClubMember.findFirst({
        where: { userId }
      });
      if (currentMembership) {
        return NextResponse.json({ error: 'You are already a member of another guild. Leave that guild first.' }, { status: 400 });
      }

      const guild = await prisma.communityClub.create({
        data: {
          name,
          description,
          avatarUrl: avatarUrl || '/guilds/default.png',
          bannerUrl: bannerUrl || '/guilds/default-banner.png',
          ownerId: userId,
          region: region || 'Asia/Kolkata',
          privacy: privacy || 'PUBLIC',
          maxMembers: userProfile.isPremium ? 75 : 50,
          members: {
            create: {
              userId,
              role: 'OWNER'
            }
          }
        }
      });

      // Create pre-built missions for the guild
      await prisma.communityClubMission.createMany({
        data: [
          {
            clubId: guild.id,
            title: 'Centurion Trades',
            description: 'Guild members complete 100 executed trades.',
            targetType: 'TRADES',
            targetValue: 100.0,
            rewardXp: 500,
            rewardVCoins: 1000.0
          },
          {
            clubId: guild.id,
            title: 'VCoins Treasure Hunters',
            description: 'Guild members reach 100,000 VCoins in cumulative P&L.',
            targetType: 'PROFIT',
            targetValue: 100000.0,
            rewardXp: 1500,
            rewardVCoins: 5000.0
          }
        ]
      });

      // Log guild creation in Activity Feed
      await prisma.activityFeed.create({
        data: {
          userId,
          type: 'GUILD_CREATE',
          content: `@${userProfile.username} founded the Guild "${guild.name}"!`
        }
      });

      return NextResponse.json({ success: true, guild });
    }

    if (action === 'JOIN_GUILD') {
      if (!clubId) {
        return NextResponse.json({ error: 'Guild ID is required.' }, { status: 400 });
      }

      const guild = await prisma.communityClub.findUnique({
        where: { id: clubId },
        include: { members: true }
      });

      if (!guild) {
        return NextResponse.json({ error: 'Guild not found.' }, { status: 404 });
      }

      if (guild.members.length >= guild.maxMembers) {
        return NextResponse.json({ error: 'Guild has reached maximum membership capacity.' }, { status: 400 });
      }

      const existingMembership = await prisma.communityClubMember.findFirst({
        where: { userId }
      });
      if (existingMembership) {
        return NextResponse.json({ error: 'You are already in a guild.' }, { status: 400 });
      }

      const member = await prisma.communityClubMember.create({
        data: {
          clubId,
          userId,
          role: 'MEMBER'
        }
      });

      // Log guild join in Activity Feed
      await prisma.activityFeed.create({
        data: {
          userId,
          type: 'GUILD_JOIN',
          content: `@${userProfile.username} joined the Guild "${guild.name}"!`
        }
      });

      return NextResponse.json({ success: true, member });
    }

    if (action === 'LEAVE_GUILD') {
      const membership = await prisma.communityClubMember.findFirst({
        where: { userId }
      });

      if (!membership) {
        return NextResponse.json({ error: 'You are not in a guild.' }, { status: 400 });
      }

      if (membership.role === 'OWNER') {
        return NextResponse.json({ error: 'Guild owners cannot leave. You must transfer ownership first or disband the guild.' }, { status: 400 });
      }

      const guild = await prisma.communityClub.findUnique({ where: { id: membership.clubId } });
      await prisma.communityClubMember.delete({
        where: { id: membership.id }
      });

      // Log guild leave in Activity Feed
      await prisma.activityFeed.create({
        data: {
          userId,
          type: 'GUILD_LEAVE',
          content: `@${userProfile.username} left the Guild "${guild?.name || 'Guild'}"`
        }
      });

      return NextResponse.json({ success: true });
    }

    if (action === 'DONATE_TREASURY') {
      if (!clubId || !donationAmount || donationAmount <= 0) {
        return NextResponse.json({ error: 'Invalid donation details.' }, { status: 400 });
      }

      const wallet = await prisma.userWallet.findUnique({ where: { userId } });
      if (!wallet || wallet.balance < donationAmount) {
        return NextResponse.json({ error: 'Insufficient VCoins balance.' }, { status: 400 });
      }

      // Transaction: deduct from user, add to guild treasury, award guild XP (+1 XP per 10 VCoins)
      const earnedXp = Math.floor(donationAmount / 10);

      await prisma.$transaction(async (tx) => {
        await tx.userWallet.update({
          where: { userId },
          data: { balance: { decrement: donationAmount } }
        });

        const updatedGuild = await tx.communityClub.update({
          where: { id: clubId },
          data: {
            treasury: { increment: donationAmount },
            xp: { increment: earnedXp }
          }
        });

        // Level up check: every 1000 XP increases guild level
        const targetXpForNextLevel = updatedGuild.level * 1000;
        if (updatedGuild.xp >= targetXpForNextLevel) {
          await tx.communityClub.update({
            where: { id: clubId },
            data: {
              level: { increment: 1 },
              xp: { decrement: targetXpForNextLevel }
            }
          });
        }
      });

      return NextResponse.json({ success: true, message: 'Treasury donation successful!' });
    }

    if (action === 'KICK_MEMBER') {
      if (!clubId || !targetUserId) {
        return NextResponse.json({ error: 'Missing guild ID or target user ID.' }, { status: 400 });
      }

      const senderMembership = await prisma.communityClubMember.findFirst({
        where: { clubId, userId }
      });

      if (!senderMembership || (senderMembership.role !== 'OWNER' && senderMembership.role !== 'MODERATOR')) {
        return NextResponse.json({ error: 'Only owners and moderators can kick members.' }, { status: 403 });
      }

      const targetMembership = await prisma.communityClubMember.findFirst({
        where: { clubId, userId: targetUserId }
      });

      if (!targetMembership) {
        return NextResponse.json({ error: 'Target member not found in this guild.' }, { status: 404 });
      }

      if (targetMembership.role === 'OWNER' || (senderMembership.role === 'MODERATOR' && targetMembership.role === 'MODERATOR')) {
        return NextResponse.json({ error: 'You do not have permission to kick this member.' }, { status: 403 });
      }

      await prisma.communityClubMember.delete({
        where: { id: targetMembership.id }
      });

      // Notification
      await prisma.notification.create({
        data: {
          userId: targetUserId,
          type: 'SOCIAL_ALERT',
          title: 'Kicked from Guild',
          message: 'You have been kicked from your guild.',
          linkUrl: '/dashboard?tab=community'
        }
      });

      return NextResponse.json({ success: true });
    }

    if (action === 'PROMOTE_MEMBER') {
      if (!clubId || !targetUserId) {
        return NextResponse.json({ error: 'Missing parameters.' }, { status: 400 });
      }

      const ownerMembership = await prisma.communityClubMember.findFirst({
        where: { clubId, userId, role: 'OWNER' }
      });

      if (!ownerMembership) {
        return NextResponse.json({ error: 'Only the guild owner can promote members.' }, { status: 403 });
      }

      const targetMembership = await prisma.communityClubMember.findFirst({
        where: { clubId, userId: targetUserId }
      });

      if (!targetMembership) {
        return NextResponse.json({ error: 'Target member not found.' }, { status: 404 });
      }

      await prisma.communityClubMember.update({
        where: { id: targetMembership.id },
        data: { role: 'MODERATOR' }
      });

      // Notification
      await prisma.notification.create({
        data: {
          userId: targetUserId,
          type: 'SOCIAL_ALERT',
          title: 'Guild Promotion!',
          message: 'You have been promoted to Moderator status in your guild.',
          linkUrl: '/dashboard?tab=community'
        }
      });

      return NextResponse.json({ success: true });
    }

    if (action === 'TRANSFER_OWNERSHIP') {
      if (!clubId || !targetUserId) {
        return NextResponse.json({ error: 'Missing parameters.' }, { status: 400 });
      }

      const ownerMembership = await prisma.communityClubMember.findFirst({
        where: { clubId, userId, role: 'OWNER' }
      });

      if (!ownerMembership) {
        return NextResponse.json({ error: 'Only the guild owner can transfer ownership.' }, { status: 403 });
      }

      const targetMembership = await prisma.communityClubMember.findFirst({
        where: { clubId, userId: targetUserId }
      });

      if (!targetMembership) {
        return NextResponse.json({ error: 'Target member not found.' }, { status: 404 });
      }

      await prisma.$transaction([
        prisma.communityClubMember.update({
          where: { id: ownerMembership.id },
          data: { role: 'MODERATOR' } // demote current owner to moderator
        }),
        prisma.communityClubMember.update({
          where: { id: targetMembership.id },
          data: { role: 'OWNER' } // promote target user to owner
        }),
        prisma.communityClub.update({
          where: { id: clubId },
          data: { ownerId: targetUserId }
        })
      ]);

      // Notification
      await prisma.notification.create({
        data: {
          userId: targetUserId,
          type: 'SOCIAL_ALERT',
          title: 'Guild Ownership Transferred',
          message: 'You are now the Owner of your guild.',
          linkUrl: '/dashboard?tab=community'
        }
      });

      return NextResponse.json({ success: true });
    }

    if (action === 'POST_ANNOUNCEMENT') {
      const { title, content } = body;
      if (!clubId || !title || !content) {
        return NextResponse.json({ error: 'Missing announcement parameters.' }, { status: 400 });
      }

      const senderMembership = await prisma.communityClubMember.findFirst({
        where: { clubId, userId }
      });

      if (!senderMembership || (senderMembership.role !== 'OWNER' && senderMembership.role !== 'MODERATOR')) {
        return NextResponse.json({ error: 'Only owners and moderators can post announcements.' }, { status: 403 });
      }

      const announcement = await prisma.communityClubAnnouncement.create({
        data: {
          clubId,
          title,
          content
        }
      });

      return NextResponse.json({ success: true, announcement });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Guild action error:', error);
    return NextResponse.json({ error: 'Server error editing guild details' }, { status: 500 });
  }
}
