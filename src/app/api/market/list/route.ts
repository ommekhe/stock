import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type');

    const filter: any = {};
    if (type) {
      filter.type = type.toUpperCase();
    }

    const assets = await prisma.asset.findMany({
      where: filter,
      include: {
        statistics: true,
        sentiment: true
      },
      orderBy: {
        currentPrice: 'desc'
      }
    });

    // Format output to map statistics fields to root level for compatibility with old UI components
    const mappedAssets = assets.map((asset: any) => ({
      ...asset,
      currentPrice: asset.currentPrice,
      dailyChange: asset.statistics?.dailyChange || 0.0,
      highPrice: asset.statistics?.highPrice || 10.0,
      lowPrice: asset.statistics?.lowPrice || 10.0,
      volatility: asset.statistics?.volatility || 0.1,
      volume24h: asset.statistics?.volume24h || 0.0
    }));

    // Fetch top news stories
    const newsStories = await prisma.newsStory.findMany({
      orderBy: { timestamp: 'desc' },
      take: 8,
      include: {
        assetTags: {
          include: {
            asset: {
              select: { symbol: true, name: true }
            }
          }
        }
      }
    });

    const news = newsStories.map((story: any) => ({
      ...story,
      asset: story.assetTags[0]?.asset || null
    }));

    return NextResponse.json({
      assets: mappedAssets,
      news
    });
  } catch (error: any) {
    console.error('Fetch market list error:', error);
    return NextResponse.json({ error: 'Server error retrieving assets list' }, { status: 500 });
  }
}
