import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const trendingEvents = await prisma.marketEvent.findMany({
      where: {
        status: { in: ['ACTIVE', 'COOLING_DOWN'] },
        impactLevel: { in: ['MEDIUM', 'HIGH', 'EXTREME'] }
      },
      include: {
        impacts: true,
        asset: {
          select: {
            symbol: true,
            name: true,
            logoUrl: true
          }
        }
      },
      orderBy: { startTime: 'desc' },
      take: 5
    });

    return NextResponse.json(trendingEvents);
  } catch (error) {
    console.error('Error fetching trending events:', error);
    return NextResponse.json({ error: 'Server error retrieving trending events' }, { status: 500 });
  }
}
