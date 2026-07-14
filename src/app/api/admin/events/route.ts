import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, MarketEventStatus, MarketEventCategory, AuditCategory } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

async function verifyAdmin(req: NextRequest) {
  const payload = getAuthenticatedUser(req);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: { profile: true }
  });
  if (user && user.role === 'ADMIN') {
    return user;
  }
  return null;
}

export async function GET(req: NextRequest) {
  const admin = await verifyAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const allEvents = await prisma.marketEvent.findMany({
      include: {
        impacts: true,
        asset: {
          select: {
            symbol: true
          }
        }
      },
      orderBy: { startTime: 'desc' }
    });

    return NextResponse.json(allEvents);
  } catch (error) {
    console.error('Error fetching admin events list:', error);
    return NextResponse.json({ error: 'Server error retrieving events' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const admin = await verifyAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const {
      title,
      description,
      assetId,
      category,
      impactLevel,
      startTime,
      duration, // in seconds
      demandImpact,
      supplyImpact,
      momentumImpact,
      volatilityImpact,
      liquidityImpact,
      decayRate
    } = body;

    // Resolve assetId if symbol is passed
    let finalAssetId: string | null = null;
    if (assetId && assetId !== 'GLOBAL') {
      const asset = await prisma.asset.findFirst({
        where: { OR: [{ id: assetId }, { symbol: assetId.toUpperCase() }] }
      });
      if (asset) {
        finalAssetId = asset.id;
      }
    }

    const start = new Date(startTime);
    const durationSec = parseInt(duration) || 300;
    const end = new Date(start.getTime() + (durationSec * 1000));

    // Determine status based on start time
    const now = new Date();
    let status: MarketEventStatus = MarketEventStatus.UPCOMING;
    if (now >= start && now < end) {
      status = MarketEventStatus.ACTIVE;
    } else if (now >= end) {
      status = MarketEventStatus.EXPIRED;
    }

    const result = await prisma.$transaction(async (tx) => {
      const event = await tx.marketEvent.create({
        data: {
          title,
          description,
          assetId: finalAssetId,
          category: category as MarketEventCategory,
          impact: impactLevel || 'MEDIUM',
          impactLevel: impactLevel || 'MEDIUM',
          status,
          startTime: start,
          endTime: end,
          startTick: 0,
          durationTicks: Math.round(durationSec / 10), // ticks-equivalent
          decayRate: parseFloat(decayRate) || 0.05
        }
      });

      const impact = await tx.marketEventImpact.create({
        data: {
          marketEventId: event.id,
          demandImpact: parseFloat(demandImpact) || 0.0,
          supplyImpact: parseFloat(supplyImpact) || 0.0,
          momentumImpact: parseFloat(momentumImpact) || 0.0,
          volatilityImpact: parseFloat(volatilityImpact) || 0.0,
          liquidityImpact: parseFloat(liquidityImpact) || 0.0,
          currentValueScale: 1.0
        }
      });

      await tx.auditLog.create({
        data: {
          category: AuditCategory.POLICY,
          details: `Event '${title}' initialized as ${status} by Admin @${admin.profile?.username || 'ADMIN'}`,
          actorId: admin.id
        }
      });

      return { event, impact };
    });

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Error creating market event:', error);
    return NextResponse.json({ error: error.message || 'Server error creating event' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const admin = await verifyAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { eventId, status } = body;

    const event = await prisma.marketEvent.findUnique({ where: { id: eventId } });
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const updated = await prisma.marketEvent.update({
      where: { id: eventId },
      data: { status: status as MarketEventStatus }
    });

    await prisma.auditLog.create({
      data: {
        category: AuditCategory.POLICY,
        details: `Event status manually changed to ${status} by Admin @${admin.profile?.username || 'ADMIN'}`,
        actorId: admin.id
      }
    });

    return NextResponse.json(updated);
  } catch (error: any) {
    console.error('Error updating event:', error);
    return NextResponse.json({ error: error.message || 'Server error updating event' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await verifyAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const eventId = searchParams.get('eventId');

    if (!eventId) {
      return NextResponse.json({ error: 'eventId is required' }, { status: 400 });
    }

    await prisma.marketEvent.delete({ where: { id: eventId } });
    return NextResponse.json({ success: true, message: 'Event deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting event:', error);
    return NextResponse.json({ error: error.message || 'Server error deleting event' }, { status: 500 });
  }
}
