import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, FollowTargetType } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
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
      ...club,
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
      }))
    }));

    // Sort by member count descending
    mappedClubs.sort((a, b) => b.members.length - a.members.length);

    return NextResponse.json(mappedClubs);
  } catch (error) {
    console.error('Error fetching clubs:', error);
    return NextResponse.json({ error: 'Server error retrieving clubs' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const currentUser = getAuthenticatedUser(req);
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized: Trading account required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { name, description } = body;

    if (!name || !description) {
      return NextResponse.json({ error: 'Club name and description are required' }, { status: 400 });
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
          ownerId: currentUser.userId,
          avatarUrl: `/clubs/${name.toLowerCase().replace(/ /g, '_')}.png`
        }
      });

      // Create owner member record
      await tx.communityClubMember.create({
        data: {
          clubId: club.id,
          userId: currentUser.userId,
          role: 'OWNER'
        }
      });

      // Add follow relation automatically
      await tx.communityFollow.create({
        data: {
          followerId: currentUser.userId,
          targetId: club.id,
          targetType: FollowTargetType.CLUB
        }
      });

      return club;
    });

    return NextResponse.json(newClub);
  } catch (error: any) {
    console.error('Error creating club:', error);
    return NextResponse.json({ error: error.message || 'Server error creating club' }, { status: 500 });
  }
}
