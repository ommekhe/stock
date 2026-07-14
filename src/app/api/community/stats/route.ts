import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    // Online Traders count simulation
    const onlineTraders = 47 + Math.floor(Math.random() * 12);

    // Database counts
    const postsToday = await prisma.communityPost.count({
      where: {
        createdAt: { gte: startOfToday },
        isFlagged: false
      }
    });

    const predictionsToday = await prisma.communityPost.count({
      where: {
        type: 'PREDICTION',
        createdAt: { gte: startOfToday },
        isFlagged: false
      }
    });

    const tradesShared = await prisma.communityPost.count({
      where: {
        type: 'TRADE_JOURNAL',
        createdAt: { gte: startOfToday },
        isFlagged: false
      }
    });

    // Find most active asset symbol
    const activeAssetGroup = await prisma.communityPost.groupBy({
      by: ['assetId'],
      where: {
        assetId: { not: null },
        createdAt: { gte: startOfToday }
      },
      _count: {
        id: true
      },
      orderBy: {
        _count: {
          id: 'desc'
        }
      },
      take: 1
    });

    let mostActiveAsset = 'GLOBAL';
    if (activeAssetGroup.length > 0 && activeAssetGroup[0].assetId) {
      const assetObj = await prisma.asset.findUnique({
        where: { id: activeAssetGroup[0].assetId }
      });
      if (assetObj) {
        mostActiveAsset = assetObj.symbol;
      }
    } else {
      // Fallback if no posts written today
      const topAsset = await prisma.asset.findFirst({
        orderBy: {
          statistics: {
            marketCap: 'desc'
          }
        }
      });
      if (topAsset) mostActiveAsset = topAsset.symbol;
    }

    // Community average prediction sentiment (last 7 days of predictions)
    const startOf7Days = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const predictions = await prisma.communityPost.findMany({
      where: {
        type: 'PREDICTION',
        createdAt: { gte: startOf7Days },
        isFlagged: false
      },
      include: {
        predictionData: true
      }
    });

    let bullishCount = 0;
    let bearishCount = 0;
    let neutralCount = 0;

    for (const post of predictions) {
      if (post.predictionData) {
        if (post.predictionData.direction === 'BULLISH') {
          bullishCount++;
        } else if (post.predictionData.direction === 'BEARISH') {
          bearishCount++;
        } else {
          neutralCount++;
        }
      }
    }

    const totalSentimentPosts = bullishCount + bearishCount + neutralCount;
    const bullishPercent = totalSentimentPosts > 0 ? Math.round((bullishCount / totalSentimentPosts) * 100) : 60;
    const bearishPercent = totalSentimentPosts > 0 ? Math.round((bearishCount / totalSentimentPosts) * 100) : 30;
    const neutralPercent = 100 - bullishPercent - bearishPercent;

    return NextResponse.json({
      onlineTraders,
      postsToday: postsToday || 4, // baseline default seeded posts
      predictionsToday: predictionsToday || 1,
      tradesShared: tradesShared || 1,
      mostActiveAsset,
      sentiment: {
        bullish: bullishPercent,
        bearish: bearishPercent,
        neutral: neutralPercent
      }
    });
  } catch (error) {
    console.error('Error fetching community stats:', error);
    return NextResponse.json({ error: 'Server error retrieving stats' }, { status: 500 });
  }
}
