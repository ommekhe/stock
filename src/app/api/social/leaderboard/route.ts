import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    // Retrieve users, excluding administrators and market maker accounts
    const users = await prisma.user.findMany({
      where: {
        role: { not: 'ADMIN' },
        profile: {
          username: { notIn: ['MarketMaker', '@MarketMaker', 'admin'] }
        }
      },
      include: {
        profile: true,
        wallet: true,
        holdings: {
          include: {
            asset: {
              include: {
                statistics: true
              }
            }
          }
        },
        posts: {
          where: { predictionDataId: { not: null } },
          include: { predictionData: true }
        }
      }
    });

    const rankedUsers = users.map(user => {
      const profile = user.profile;
      const wallet = user.wallet;

      let holdingsValue = 0;
      for (const h of user.holdings) {
        holdingsValue += h.quantity * h.asset.currentPrice;
      }
      const netWorth = (wallet?.balance || 0) + holdingsValue;

      // Extract predictions
      const predictions = user.posts.map(p => p.predictionData).filter((p): p is any => !!p);
      const resolved = predictions.filter(p => p.isResolved);
      const won = resolved.filter(p => p.isCorrect === true);
      const winRate = resolved.length > 0 ? Math.round((won.length / resolved.length) * 100) : 0;

      return {
        id: user.id,
        username: profile?.username || 'Trader',
        avatar: profile?.avatar || '/avatars/default.png',
        vcoins: wallet?.balance || 0.0,
        xp: profile?.xp || 0,
        level: profile?.level || 1,
        rank: '',
        isPremium: profile?.isPremium || false,
        equippedFrame: profile?.equippedFrame || 'default',
        equippedBackground: profile?.equippedBackground || 'default',
        equippedColor: profile?.equippedColor || 'default',
        equippedBadge: profile?.equippedBadge || 'default',
        equippedEffect: profile?.equippedEffect || 'default',
        equippedTheme: profile?.equippedTheme || 'default',
        netWorth,
        holdingsValue,
        winRate
      };
    });

    // Sort by Net Worth descending
    rankedUsers.sort((a, b) => b.netWorth - a.netWorth);

    return NextResponse.json({
      success: true,
      leaderboard: rankedUsers.slice(0, 100) // Top 100
    });
  } catch (error: any) {
    console.error('Leaderboard fetch error:', error);
    return NextResponse.json({ error: 'Server error retrieving leaderboard' }, { status: 500 });
  }
}
