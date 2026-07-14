import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const currentUser = getAuthenticatedUser(req);
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const clubId = params.id;

  try {
    const club = await prisma.communityClub.findUnique({
      where: { id: clubId }
    });

    if (!club) {
      return NextResponse.json({ error: 'Club not found' }, { status: 404 });
    }

    const existingMembership = await prisma.communityClubMember.findUnique({
      where: {
        clubId_userId: {
          clubId,
          userId: currentUser.userId
        }
      }
    });

    let joined = false;

    if (existingMembership) {
      if (existingMembership.role === 'OWNER') {
        return NextResponse.json({ error: 'Club owners cannot leave their own club' }, { status: 400 });
      }

      await prisma.$transaction(async (tx) => {
        await tx.communityClubMember.delete({
          where: {
            clubId_userId: {
              clubId,
              userId: currentUser.userId
            }
          }
        });
        
        // Remove follow link
        await tx.communityFollow.deleteMany({
          where: {
            followerId: currentUser.userId,
            targetId: clubId,
            targetType: 'CLUB'
          }
        });
      });
      
      joined = false;
    } else {
      await prisma.$transaction(async (tx) => {
        await tx.communityClubMember.create({
          data: {
            clubId,
            userId: currentUser.userId,
            role: 'MEMBER'
          }
        });

        // Add follow link automatically
        await tx.communityFollow.upsert({
          where: {
            followerId_targetId_targetType: {
              followerId: currentUser.userId,
              targetId: clubId,
              targetType: 'CLUB'
            }
          },
          create: {
            followerId: currentUser.userId,
            targetId: clubId,
            targetType: 'CLUB'
          },
          update: {}
        });
      });

      joined = true;
    }

    return NextResponse.json({ joined });
  } catch (error: any) {
    console.error('Error toggling club membership:', error);
    return NextResponse.json({ error: 'Server error joining club' }, { status: 500 });
  }
}
