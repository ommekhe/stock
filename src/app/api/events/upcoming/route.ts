import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const upcomingEvents = await prisma.marketEvent.findMany({
      where: {
        status: 'UPCOMING'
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
      orderBy: { startTime: 'asc' }
    });

    return NextResponse.json(upcomingEvents);
  } catch (error) {
    console.error('Error fetching upcoming events:', error);
    return NextResponse.json({ error: 'Server error retrieving upcoming events' }, { status: 500 });
  }
}
