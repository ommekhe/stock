import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, AuditCategory } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { signToken } from '@/lib/jwt';
import { generateDailyMissionsForUser } from '@/lib/missions';

const prisma = new PrismaClient();

export async function POST(req: NextRequest) {
  try {
    const { username, email, password, referralCode, avatar } = await req.json();

    if (!username || !email || !password) {
      return NextResponse.json({ error: 'Username, email, and password are required' }, { status: 400 });
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email },
          { profile: { username } }
        ]
      }
    });

    if (existingUser) {
      return NextResponse.json({ error: 'Username or email already exists' }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Validate avatar path
    let userAvatar = '/avatars/avatar1.png';
    if (avatar && typeof avatar === 'string') {
      const match = avatar.match(/^\/avatars\/avatar(\d+)\.png$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num >= 1 && num <= 10) {
          userAvatar = avatar;
        }
      }
    }

    const newUser = await prisma.$transaction(async (tx) => {
      // 1. Create main User record with profile, wallet, and reputation structures
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          profile: {
            create: {
              username,
              avatar: userAvatar
            }
          },
          wallet: {
            create: {
              balance: 499.0
            }
          },
          reputation: {
            create: {
              score: 100
            }
          }
        },
        include: {
          profile: true,
          wallet: true
        }
      });

      // 2. Process referral code by checking if it matches any user's username
      if (referralCode) {
        const referrerProfile = await tx.userProfile.findFirst({
          where: { username: referralCode }
        });
        if (referrerProfile) {
          // Link referral in UserReferral table
          await tx.userReferral.create({
            data: {
              referrerId: referrerProfile.userId,
              refereeId: user.id,
              code: referralCode
            }
          });

          // Reward referrer profile and wallet
          await tx.userWallet.update({
            where: { userId: referrerProfile.userId },
            data: { balance: { increment: 10000.0 } }
          });

          await tx.userProfile.update({
            where: { userId: referrerProfile.userId },
            data: { xp: { increment: 100 } }
          });

          await tx.auditLog.create({
            data: {
              category: AuditCategory.FINANCE,
              details: `Referral bonus for inviting @${username}`,
              actorId: referrerProfile.userId
            }
          });
        }
      }

      // 3. Create welcome bonus audit log
      await tx.auditLog.create({
        data: {
          category: AuditCategory.FINANCE,
          details: 'Welcome bonus VCoins credited',
          actorId: user.id
        }
      });

      return user;
    }) as any;

    // Initialize daily missions progress records
    await generateDailyMissionsForUser(newUser.id);

    // Log registration in Activity Feed
    await prisma.activityFeed.create({
      data: {
        userId: newUser.id,
        type: 'REGISTRATION',
        content: `@${newUser.profile.username} joined VStock Exchange!`
      }
    });

    const token = signToken({ userId: newUser.id, email: newUser.email, username: newUser.profile.username });
    const response = NextResponse.json({
      message: 'Registration successful',
      user: {
        id: newUser.id,
        email: newUser.email,
        username: newUser.profile.username,
        vcoins: newUser.wallet.balance,
        level: newUser.profile.level,
        rank: newUser.profile.rank,
        referralCode: newUser.profile.username
      },
      token
    });

    response.cookies.set('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: '/'
    });

    return response;
  } catch (error: any) {
    console.error('Registration error:', error);
    return NextResponse.json({ error: error.message || 'Server error during registration' }, { status: 500 });
  }
}
