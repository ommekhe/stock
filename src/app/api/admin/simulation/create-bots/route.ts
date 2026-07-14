import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, BotStrategyStyle } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export async function POST(req: NextRequest) {
  try {
    const auth = getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({ where: { id: auth.userId } });
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const botStyles = [
      { type: 'CONSERVATIVE', baseCash: 5000, risk: 0.15, speed: 3600 },
      { type: 'SWING', baseCash: 8000, risk: 0.35, speed: 7200 },
      { type: 'DAY_TRADER', baseCash: 2500, risk: 0.50, speed: 120 },
      { type: 'SCALPER', baseCash: 1500, risk: 0.70, speed: 30 },
      { type: 'MOMENTUM', baseCash: 3000, risk: 0.60, speed: 180 },
      { type: 'NEWS', baseCash: 4000, risk: 0.55, speed: 300 },
      { type: 'VALUE', baseCash: 4500, risk: 0.25, speed: 600 },
      { type: 'WHALE', baseCash: 85000, risk: 0.20, speed: 10800 }
    ];

    const firstNames = ['Volt', 'Cyber', 'Rogue', 'Phoenix', 'Titan', 'Zero', 'Ghost', 'Nova', 'Echo', 'Neon'];
    const lastNames = ['Trader', 'Hustler', 'Bull', 'Bear', 'Skins', 'Master', 'Lord', 'Chaser', 'King', 'Boss'];

    const currentCount = await prisma.user.count({
      where: { botProfile: { isNot: null } }
    });
    const botPasswordHash = await bcrypt.hash('BotPasswordSecure999!', 10);

    for (let i = 0; i < 10; i++) {
      const styleGroup = botStyles[Math.floor(Math.random() * botStyles.length)];
      const first = firstNames[Math.floor(Math.random() * firstNames.length)];
      const last = lastNames[Math.floor(Math.random() * lastNames.length)];
      const botIndex = currentCount + i + 1;
      const username = `${first}_${last}_${botIndex}`;
      const email = `bot_${botIndex}_extra@vstock-simulation.com`;

      const cashMultiplier = 0.75 + Math.random() * 0.5;
      const finalCash = Math.round(styleGroup.baseCash * cashMultiplier);

      const speedMultiplier = 0.7 + Math.random() * 0.6;
      const finalSpeed = Math.round(styleGroup.speed * speedMultiplier);

      const riskVar = -0.1 + Math.random() * 0.2;
      const finalRisk = Math.max(0.05, Math.min(0.95, styleGroup.risk + riskVar));

      await prisma.user.create({
        data: {
          email,
          passwordHash: botPasswordHash,
          role: 'USER',
          status: 'ACTIVE',
          profile: {
            create: {
              username,
              avatar: `/avatars/avatar${(botIndex % 8) + 1}.png`,
              isPremium: Math.random() < 0.15
            }
          },
          wallet: {
            create: {
              balance: finalCash
            }
          },
          reputation: {
            create: {
              score: 100 + Math.floor(Math.random() * 20)
            }
          },
          botProfile: {
            create: {
              style: styleGroup.type as BotStrategyStyle,
              riskScore: finalRisk,
              reactionSpeed: finalSpeed
            }
          }
        }
      });
    }

    return NextResponse.json({ success: true, createdCount: 10 });
  } catch (error) {
    console.error('Error creating extra bots:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
