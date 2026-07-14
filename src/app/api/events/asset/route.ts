import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const symbol = searchParams.get('symbol');

    if (!symbol) {
      return NextResponse.json({ error: 'Asset symbol is required' }, { status: 400 });
    }

    const asset = await prisma.asset.findUnique({
      where: { symbol: symbol.toUpperCase() }
    });

    if (!asset) {
      return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
    }

    const assetEvents = await prisma.marketEvent.findMany({
      where: {
        OR: [
          { assetId: asset.id },
          { assetId: null } // Global events affect all assets
        ]
      },
      include: {
        impacts: true
      },
      orderBy: { startTime: 'desc' },
      take: 15
    });

    return NextResponse.json(assetEvents);
  } catch (error) {
    console.error('Error fetching asset events:', error);
    return NextResponse.json({ error: 'Server error retrieving asset events' }, { status: 500 });
  }
}
