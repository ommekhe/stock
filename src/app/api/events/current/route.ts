import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const currentEvents = await prisma.marketEvent.findMany({
      where: {
        status: { in: ['ACTIVE', 'COOLING_DOWN'] }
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
      orderBy: { startTime: 'desc' }
    });

    return NextResponse.json(currentEvents);
  } catch (error) {
    console.error('Error fetching current events:', error);
    return NextResponse.json({ error: 'Server error retrieving current events' }, { status: 500 });
  }
}
