import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, PostType, FollowTargetType } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const userId = params.id;

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        wallet: true,
        reputation: true,
        holdings: {
          include: {
            asset: {
              include: {
                statistics: true
              }
            }
          }
        }
      }
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const profile = user.profile;
    const wallet = user.wallet;

    // Calculate total portfolio value (cash + stock values)
    let stockValue = 0;
    for (const holding of user.holdings) {
      stockValue += holding.quantity * (holding.asset.statistics?.currentPrice || 0);
    }
    const portfolioValue = (wallet?.balance || 0.0) + stockValue;

    // Calculate prediction metrics via CommunityPost prediction links
    const totalPredictions = await prisma.communityPost.count({
      where: {
        userId,
        type: PostType.PREDICTION,
        predictionData: { isResolved: true }
      }
    });
    const correctPredictions = await prisma.communityPost.count({
      where: {
        userId,
        type: PostType.PREDICTION,
        predictionData: { isResolved: true, isCorrect: true }
      }
    });
    const winRate = totalPredictions > 0 ? Math.round((correctPredictions / totalPredictions) * 100) : 0;

    // Followers & Following counts
    const followersCount = await prisma.communityFollow.count({
      where: { targetId: userId, targetType: FollowTargetType.TRADER }
    });
    const followingCount = await prisma.communityFollow.count({
      where: { followerId: userId, targetType: FollowTargetType.TRADER }
    });

    // Recent posts
    const recentPosts = await prisma.communityPost.findMany({
      where: { userId, isFlagged: false },
      orderBy: { createdAt: 'desc' },
      take: 5
    });

    // Fetch cosmetic badges from UserInventory
    const userInventories = await prisma.userInventory.findMany({
      where: { userId, product: { type: 'BADGE' } },
      include: { product: true }
    });
    const badges = userInventories.map(inv => inv.product.name);

    const profileData = {
      id: user.id,
      username: profile?.username || 'Trader',
      avatar: profile?.avatar || '/avatars/default.png',
      level: profile?.level || 1,
      rank: profile?.rank || 'Bronze V',
      isPremium: profile?.isPremium || false,
      reputationScore: user.reputation?.score || 100,
      badges,
      portfolioValue,
      winRate,
      totalPredictions,
      followersCount,
      followingCount,
      recentPosts
    };

    return NextResponse.json(profileData);
  } catch (error) {
    console.error('Error fetching user community profile:', error);
    return NextResponse.json({ error: 'Server error retrieving profile' }, { status: 500 });
  }
}
