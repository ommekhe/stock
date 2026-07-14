import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const query = searchParams.get('q') || '';

    if (!query) {
      return NextResponse.json({ success: true, users: [], guilds: [] });
    }

    // Search Users
    const users = await prisma.user.findMany({
      take: 10,
      where: {
        profile: {
          username: {
            contains: query,
            mode: 'insensitive'
          }
        }
      },
      include: {
        profile: true
      }
    });

    // Search Guilds
    const guilds = await prisma.communityClub.findMany({
      take: 10,
      where: {
        name: {
          contains: query,
          mode: 'insensitive'
        }
      },
      include: {
        members: true
      }
    });

    return NextResponse.json({
      success: true,
      users: users.map(u => ({
        id: u.id,
        username: u.profile?.username || 'Unknown',
        avatar: u.profile?.avatar || '/avatars/default.png',
        level: u.profile?.level || 1,
        rank: u.profile?.rank || 'Bronze V',
        isPremium: u.profile?.isPremium || false
      })),
      guilds: guilds.map(g => ({
        id: g.id,
        name: g.name,
        avatarUrl: g.avatarUrl,
        level: g.level,
        memberCount: g.members.length
      }))
    });
  } catch (error: any) {
    console.error('Search error:', error);
    return NextResponse.json({ error: 'Server error performing search' }, { status: 500 });
  }
}
