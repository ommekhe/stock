import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, PostType, UserWallet } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

// Get the prediction feed
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const assetId = searchParams.get('assetId');

    const filter: any = {
      type: PostType.PREDICTION
    };
    if (assetId) {
      filter.assetId = assetId;
    }

    const posts = await prisma.communityPost.findMany({
      where: filter,
      include: {
        user: {
          include: { profile: true }
        },
        asset: {
          include: { statistics: true }
        },
        predictionData: true,
        comments: {
          include: {
            user: { include: { profile: true } }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const predictions = posts.map(post => {
      const profile = post.user.profile;
      const stats = post.asset?.statistics;

      return {
        id: post.id,
        userId: post.userId,
        targetAssetId: post.assetId,
        type: post.predictionData?.direction === 'BULLISH' ? 'RISE' : 'FALL',
        targetDate: post.predictionData?.targetDate,
        isResolved: post.predictionData?.isResolved || false,
        isCorrect: post.predictionData?.isCorrect,
        createdAt: post.createdAt,
        user: {
          id: post.user.id,
          username: profile?.username || 'Trader',
          avatar: profile?.avatar || '/avatars/default.png',
          level: profile?.level || 1,
          rank: profile?.rank || 'Bronze V'
        },
        asset: post.asset ? {
          id: post.asset.id,
          symbol: post.asset.symbol,
          name: post.asset.name,
          currentPrice: stats?.currentPrice || 10.0
        } : null,
        comments: post.comments.map(c => ({
          id: c.id,
          content: c.content,
          createdAt: c.createdAt,
          user: { username: c.user.profile?.username || 'Trader' }
        }))
      };
    });

    return NextResponse.json({ predictions });
  } catch (error: any) {
    console.error('Fetch predictions error:', error);
    return NextResponse.json({ error: 'Server error retrieving predictions' }, { status: 500 });
  }
}

// Create a new prediction
export async function POST(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { assetId, type, hoursAhead } = await req.json();

    if (!assetId || !type || !hoursAhead) {
      return NextResponse.json({ error: 'Missing required parameters' }, { status: 400 });
    }

    const asset = await prisma.asset.findUnique({
      where: { id: assetId },
      include: { statistics: true }
    });
    if (!asset || !asset.statistics) {
      return NextResponse.json({ error: 'Asset or asset statistics not found' }, { status: 404 });
    }

    const targetDate = new Date();
    targetDate.setMinutes(targetDate.getMinutes() + parseInt(hoursAhead)); // use minutes for rapid local testing!

    const isRise = type.toUpperCase() === 'RISE';
    const targetPrice = isRise 
      ? asset.currentPrice * 1.05 
      : asset.currentPrice * 0.95;

    const prediction = await prisma.$transaction(async (tx) => {
      // 1. Create Prediction attachment
      const predData = await tx.predictionData.create({
        data: {
          direction: isRise ? 'BULLISH' : 'BEARISH',
          targetPrice,
          durationDays: 1,
          confidence: 80,
          isResolved: false,
          targetDate
        }
      });

      // 2. Create Community Post of type PREDICTION
      const post = await tx.communityPost.create({
        data: {
          userId: payload.userId,
          assetId,
          type: PostType.PREDICTION,
          content: `I predict ${asset.symbol} will ${isRise ? 'rise to' : 'fall to'} ₾${targetPrice.toFixed(2)} by ${targetDate.toLocaleTimeString()}`,
          predictionDataId: predData.id
        }
      });

      return predData;
    });

    // Check achievement progress
    const predictionsCount = await prisma.communityPost.count({
      where: { userId: payload.userId, type: PostType.PREDICTION }
    });

    const predMasterAchievement = await prisma.userAchievement.findUnique({
      where: {
        userId_achievementId: {
          userId: payload.userId,
          achievementId: 'prediction_master'
        }
      }
    });

    if (!predMasterAchievement && predictionsCount >= 5) {
      await prisma.userAchievement.create({
        data: {
          userId: payload.userId,
          achievementId: 'prediction_master',
          claimedAt: new Date()
        }
      });
      
      // Reward user wallet & profile
      await prisma.userWallet.update({
        where: { userId: payload.userId },
        data: { balance: { increment: 5000 } }
      });
      await prisma.userProfile.update({
        where: { userId: payload.userId },
        data: { xp: { increment: 100 } }
      });
    }

    return NextResponse.json({
      success: true,
      message: 'Prediction submitted successfully',
      prediction
    });
  } catch (error: any) {
    console.error('Create prediction error:', error);
    return NextResponse.json({ error: error.message || 'Server error creating prediction' }, { status: 500 });
  }
}
