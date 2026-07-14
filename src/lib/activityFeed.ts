import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function logActivity(userId: string, type: string, content: string) {
  try {
    await prisma.activityFeed.create({
      data: {
        userId,
        type,
        content
      }
    });
  } catch (error) {
    console.error('Error logging activity in ActivityFeed:', error);
  }
}
