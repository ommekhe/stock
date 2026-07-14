import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, PostType } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

// AI Moderation Helper
function runAIModeration(title: string, content: string, type: string) {
  const text = `${title} ${content}`.toUpperCase();
  const suspiciousKeywords = [
    'PUMP', 'MOON', '100X', 'SCAM', 'FREE COINS', 'CLICK HERE', 
    'GUARANTEED GAIN', 'BUY NOW FLY NEXT', 'INSIDER TRADING'
  ];

  for (const keyword of suspiciousKeywords) {
    if (text.includes(keyword)) {
      return {
        flagged: true,
        reason: `AI flagged: Contains manipulative promotional keyword (${keyword})`
      };
    }
  }

  // Length check for guiding posts
  if (type === 'GUIDE' && content.length < 20) {
    return {
      flagged: true,
      reason: 'AI flagged: Guides require informative structural explanation (min 20 chars)'
    };
  }

  // Spam content check
  if (content.length > 5 && /^([a-zA-Z0-9])\1+$/.test(content.replace(/\s/g, ''))) {
    return {
      flagged: true,
      reason: 'AI flagged: Repetitive keyboard spam sequence detected'
    };
  }

  return { flagged: false, reason: null };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const tab = searchParams.get('tab') || 'feed';
    const type = searchParams.get('type');
    const assetSymbol = searchParams.get('asset');
    const clubId = searchParams.get('clubId');
    const search = searchParams.get('search');

    const currentUser = getAuthenticatedUser(req);

    // Build Prisma query condition
    const where: any = {
      isFlagged: false
    };

    if (type) {
      where.type = type.toUpperCase();
    }

    if (assetSymbol) {
      where.asset = { symbol: assetSymbol.toUpperCase() };
    }

    if (clubId) {
      where.clubId = clubId;
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { content: { contains: search, mode: 'insensitive' } }
      ];
    }

    // Following tab filter
    if (tab === 'following' && currentUser) {
      const follows = await prisma.communityFollow.findMany({
        where: { followerId: currentUser.userId }
      });

      const traderIds = follows.filter(f => f.targetType === 'TRADER').map(f => f.targetId);
      const assetIds = follows.filter(f => f.targetType === 'ASSET').map(f => f.targetId);
      const clubIds = follows.filter(f => f.targetType === 'CLUB').map(f => f.targetId);

      where.OR = [
        { userId: { in: traderIds } },
        { assetId: { in: assetIds } },
        { clubId: { in: clubIds } }
      ];
    }

    // Bookmarks tab filter
    if (tab === 'bookmarks' && currentUser) {
      const saved = await prisma.communityBookmark.findMany({
        where: { userId: currentUser.userId }
      });
      const savedPostIds = saved.map(s => s.postId);
      where.id = { in: savedPostIds };
    }

    // Fetch posts
    const posts = await prisma.communityPost.findMany({
      where,
      include: {
        user: {
          include: { profile: true }
        },
        asset: {
          select: {
            id: true,
            symbol: true,
            name: true,
            statistics: true
          }
        },
        club: {
          select: {
            id: true,
            name: true
          }
        },
        likes: {
          select: {
            userId: true
          }
        },
        bookmarks: {
          select: {
            userId: true
          }
        },
        predictionData: true,
        tradeJournalData: true,
        portfolioShareData: true,
        pollData: true
      },
      orderBy: tab === 'trending' ? { likesCount: 'desc' } : { createdAt: 'desc' }
    });

    // Format output for UI compatibility
    const mappedPosts = posts.map((post: any) => {
      const profile = post.user.profile;
      
      // Parse aggregates
      let agreeVotes: string[] = [];
      let disagreeVotes: string[] = [];
      
      // Backwards serialize relational attachments to JSON strings for client rendering
      return {
        ...post,
        user: {
          id: post.user.id,
          username: profile?.username || 'Trader',
          avatar: profile?.avatar || '/avatars/default.png',
          level: profile?.level || 1,
          rank: profile?.rank || 'Bronze V',
          isPremium: profile?.isPremium || false
        },
        predictionData: post.predictionData ? JSON.stringify({
          ...post.predictionData,
          agreeVotes,
          disagreeVotes
        }) : null,
        tradeJournalData: post.tradeJournalData ? JSON.stringify(post.tradeJournalData) : null,
        portfolioShareData: post.portfolioShareData ? JSON.stringify(post.portfolioShareData) : null,
        pollData: post.pollData ? JSON.stringify({
          question: post.pollData.question,
          options: post.pollData.options.map((opt: string) => ({ text: opt, votes: 0 }))
        }) : null
      };
    });

    return NextResponse.json(mappedPosts);
  } catch (error) {
    console.error('Error fetching community posts:', error);
    return NextResponse.json({ error: 'Server error retrieving posts' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const currentUser = getAuthenticatedUser(req);
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized: Trading account required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const {
      type,
      title,
      content,
      assetSymbol,
      clubId,
      predictionData,
      tradeJournalData,
      portfolioShareData,
      pollData
    } = body;

    if (!content || !type) {
      return NextResponse.json({ error: 'Post type and content are required' }, { status: 400 });
    }

    // Moderation Shield
    const moderationResult = runAIModeration(title || '', content, type);

    // Resolve Asset if provided
    let finalAssetId: string | null = null;
    if (assetSymbol) {
      const asset = await prisma.asset.findUnique({
        where: { symbol: assetSymbol.toUpperCase() }
      });
      if (asset) finalAssetId = asset.id;
    }

    // Reputation points rules
    let reputationGain = 2;
    if (type === 'GUIDE' || type === 'ANALYSIS') {
      reputationGain = 5;
    }

    // Write Post and Attachments
    const newPost = await prisma.$transaction(async (tx) => {
      const postInsertData: any = {
        userId: currentUser.userId,
        clubId: clubId || null,
        assetId: finalAssetId,
        type: type.toUpperCase() as PostType,
        title: title || null,
        content,
        reputationEarned: reputationGain,
        isFlagged: moderationResult.flagged,
        flagReason: moderationResult.reason
      };

      if (type === 'PREDICTION' && predictionData) {
        postInsertData.predictionData = {
          create: {
            direction: predictionData.direction || 'BULLISH',
            targetPrice: parseFloat(predictionData.targetPrice || 0),
            durationDays: parseInt(predictionData.durationDays || 1),
            confidence: parseInt(predictionData.confidence || 80),
            isResolved: false,
            targetDate: new Date(Date.now() + (parseInt(predictionData.durationDays) || 7) * 24 * 60 * 60 * 1000)
          }
        };
      } else if (type === 'TRADE_JOURNAL' && tradeJournalData) {
        postInsertData.tradeJournalData = {
          create: {
            symbol: tradeJournalData.symbol,
            direction: tradeJournalData.direction || 'LONG',
            entryPrice: parseFloat(tradeJournalData.entryPrice || 0),
            targetPrice: parseFloat(tradeJournalData.targetPrice || 0),
            stopLoss: parseFloat(tradeJournalData.stopLoss || 0),
            notes: tradeJournalData.notes || ''
          }
        };
      } else if (type === 'PORTFOLIO_UPDATE' && portfolioShareData) {
        postInsertData.portfolioShareData = {
          create: {
            totalValue: parseFloat(portfolioShareData.totalValue || 0),
            holdingsCount: parseInt(portfolioShareData.holdingsCount || 0),
            vcoinsBalance: parseFloat(portfolioShareData.vcoinsBalance || 0)
          }
        };
      } else if (type === 'POLL' && pollData) {
        postInsertData.pollData = {
          create: {
            question: pollData.question,
            options: pollData.options
          }
        };
      }

      const post = await tx.communityPost.create({
        data: postInsertData,
        include: {
          predictionData: true,
          tradeJournalData: true,
          portfolioShareData: true,
          pollData: true
        }
      });

      // Update reputation points in database
      if (!moderationResult.flagged) {
        await tx.communityReputation.upsert({
          where: { userId: currentUser.userId },
          create: {
            userId: currentUser.userId,
            score: 100 + reputationGain,
            helpfulPostsCount: (type === 'GUIDE' || type === 'ANALYSIS') ? 1 : 0
          },
          update: {
            score: { increment: reputationGain },
            helpfulPostsCount: (type === 'GUIDE' || type === 'ANALYSIS') ? { increment: 1 } : undefined
          }
        });
      }

      return post;
    });

    // Format created post response
    const formattedPost = {
      ...newPost,
      predictionData: newPost.predictionData ? JSON.stringify(newPost.predictionData) : null,
      tradeJournalData: newPost.tradeJournalData ? JSON.stringify(newPost.tradeJournalData) : null,
      portfolioShareData: newPost.portfolioShareData ? JSON.stringify(newPost.portfolioShareData) : null,
      pollData: newPost.pollData ? JSON.stringify(newPost.pollData) : null
    };

    return NextResponse.json(formattedPost);
  } catch (error: any) {
    console.error('Error creating post:', error);
    return NextResponse.json({ error: error.message || 'Server error creating post' }, { status: 500 });
  }
}
