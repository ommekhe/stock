import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function POST(req: NextRequest) {
  const payload = getAuthenticatedUser(req);
  if (!payload) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { clanId } = await req.json();

    const club = await prisma.communityClub.findUnique({
      where: { id: clanId }
    });

    if (!club) {
      return NextResponse.json({ error: 'Club not found' }, { status: 404 });
    }

    const existingMember = await prisma.communityClubMember.findUnique({
      where: {
        clubId_userId: {
          clubId: clanId,
          userId: payload.userId
        }
      }
    });

    if (existingMember) {
      return NextResponse.json({ error: 'Already a member' }, { status: 400 });
    }

    await prisma.communityClubMember.create({
      data: {
        clubId: clanId,
        userId: payload.userId,
        role: 'MEMBER'
      }
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error joining club:', error);
    return NextResponse.json({ error: 'Failed to join club' }, { status: 500 });
  }
}
