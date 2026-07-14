import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function POST(req: NextRequest) {
  try {
    const auth = getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({ where: { id: auth.userId } });
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Find all bot IDs
    const bots = await prisma.user.findMany({
      where: { botProfile: { isNot: null } },
      select: { id: true }
    });
    const botIds = bots.map(b => b.id);

    if (botIds.length > 0) {
      await prisma.$transaction(async (tx) => {
        // Clear related tables for these bots to prevent FK constraint failures
        await tx.holding.deleteMany({ where: { userId: { in: botIds } } });
        await tx.order.deleteMany({ where: { userId: { in: botIds } } });
        await tx.trade.deleteMany({
          where: {
            OR: [
              { buyerId: { in: botIds } },
              { sellerId: { in: botIds } }
            ]
          }
        });
        await tx.communityReputation.deleteMany({ where: { userId: { in: botIds } } });
        await tx.communityPost.deleteMany({ where: { userId: { in: botIds } } });
        await tx.communityComment.deleteMany({ where: { userId: { in: botIds } } });
        await tx.communityLike.deleteMany({ where: { userId: { in: botIds } } });
        await tx.communityBookmark.deleteMany({ where: { userId: { in: botIds } } });
        await tx.user.deleteMany({ where: { id: { in: botIds } } });
      });
    }

    return NextResponse.json({ success: true, message: 'All bot accounts successfully deleted.' });
  } catch (error: any) {
    console.error('Error deleting bots:', error);
    return NextResponse.json({ error: error.message || 'Server error clearing bots' }, { status: 500 });
  }
}
