import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, PostType } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const currentUser = getAuthenticatedUser(req);
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const postId = params.id;

  try {
    const post = await prisma.communityPost.findUnique({
      where: { id: postId },
      include: { predictionData: true }
    });

    if (!post || post.type !== PostType.PREDICTION || !post.predictionData) {
      return NextResponse.json({ error: 'Prediction post not found' }, { status: 404 });
    }

    const body = await req.json();
    const { vote } = body; // "AGREE" or "DISAGREE"

    if (vote !== 'AGREE' && vote !== 'DISAGREE') {
      return NextResponse.json({ error: 'Invalid vote selection' }, { status: 400 });
    }

    const predictionId = post.predictionData.id;

    // Upsert vote record
    await prisma.predictionVote.upsert({
      where: {
        predictionId_userId: {
          predictionId,
          userId: currentUser.userId
        }
      },
      create: {
        predictionId,
        userId: currentUser.userId,
        vote: vote // "AGREE" or "DISAGREE"
      },
      update: {
        vote: vote
      }
    });

    // Load updated aggregates
    const agreeCount = await prisma.predictionVote.count({
      where: { predictionId, vote: 'AGREE' }
    });
    const disagreeCount = await prisma.predictionVote.count({
      where: { predictionId, vote: 'DISAGREE' }
    });

    return NextResponse.json({
      agreeCount,
      disagreeCount,
      userVote: vote
    });
  } catch (error: any) {
    console.error('Error voting on prediction:', error);
    return NextResponse.json({ error: 'Server error casting vote' }, { status: 500 });
  }
}
