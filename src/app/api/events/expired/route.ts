import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const expiredEvents = await prisma.marketEvent.findMany({
      where: {
        status: 'EXPIRED'
      },
      include: {
        impacts: true,
        asset: {
          select: {
            symbol: true,
            name: true
          }
        }
      },
      orderBy: { endTime: 'desc' },
      take: 20
    });

    return NextResponse.json(expiredEvents);
  } catch (error) {
    console.error('Error fetching expired events:', error);
    return NextResponse.json({ error: 'Server error retrieving expired events' }, { status: 500 });
  }
}
