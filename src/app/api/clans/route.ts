import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, FollowTargetType } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';
import { updateMissionProgress } from '@/lib/marketEngine';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Progress daily mission for visiting community clubs (clans)
    await updateMissionProgress(payload.userId, 'VISIT_CLUBS', 1);

    const clubs = await prisma.communityClub.findMany({
      include: {
        members: {
          include: {
            user: {
              include: {
                profile: true
              }
            }
          }
        },
        _count: {
          select: { posts: true }
        }
      }
    });

    const mappedClubs = clubs.map((club: any) => ({
      id: club.id,
      name: club.name,
      description: club.description,
      avatarUrl: club.avatarUrl,
      ownerId: club.ownerId,
      createdAt: club.createdAt,
      members: club.members.map((member: any) => ({
        id: member.id,
        clubId: member.clubId,
        userId: member.userId,
        role: member.role,
        joinedAt: member.joinedAt,
        user: {
          id: member.user.id,
          username: member.user.profile?.username || 'Trader',
          avatar: member.user.profile?.avatar || '/avatars/default.png',
          level: member.user.profile?.level || 1,
          rank: member.user.profile?.rank || 'Bronze V'
        }
      })),
      challenges: [],
      level: 1,
      portfolioValue: club.members.length * 1000
    }));

    mappedClubs.sort((a, b) => b.members.length - a.members.length);

    return NextResponse.json({ clans: mappedClubs });
  } catch (error) {
    console.error('Error fetching clans:', error);
    return NextResponse.json({ error: 'Server error retrieving clans' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const payload = getAuthenticatedUser(req);
  if (!payload) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { name, description } = await req.json();

    if (!name || !description) {
      return NextResponse.json({ error: 'Name and description are required' }, { status: 400 });
    }

    const existingClub = await prisma.communityClub.findUnique({
      where: { name }
    });

    if (existingClub) {
      return NextResponse.json({ error: 'A club with this name already exists' }, { status: 400 });
    }

    const newClub = await prisma.$transaction(async (tx) => {
      const club = await tx.communityClub.create({
        data: {
          name,
          description,
          ownerId: payload.userId,
          avatarUrl: `/clubs/${name.toLowerCase().replace(/ /g, '_')}.png`
        }
      });

      await tx.communityClubMember.create({
        data: {
          clubId: club.id,
          userId: payload.userId,
          role: 'OWNER'
        }
      });

      await tx.communityFollow.create({
        data: {
          followerId: payload.userId,
          targetId: club.id,
          targetType: FollowTargetType.CLUB
        }
      });

      return club;
    });

    return NextResponse.json({ success: true, clan: newClub });
  } catch (error: any) {
    console.error('Error creating club:', error);
    return NextResponse.json({ error: error.message || 'Server error creating club' }, { status: 500 });
  }
}
