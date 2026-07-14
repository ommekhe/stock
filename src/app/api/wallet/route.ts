import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, AuditCategory } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';
import { createPortfolioSnapshot } from '@/lib/portfolio';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const wallet = await prisma.userWallet.findUnique({
      where: { userId: payload.userId }
    });

    const auditLogs = await prisma.auditLog.findMany({
      where: { actorId: payload.userId, category: AuditCategory.FINANCE },
      orderBy: { timestamp: 'desc' },
      take: 50
    });

    // Format audit logs into transaction shapes for the UI
    const transactions = auditLogs.map(log => {
      let type = 'DEPOSIT';
      if (log.details.includes('withdraw') || log.details.includes('Withdrew')) {
        type = 'WITHDRAWAL';
      } else if (log.details.includes('Bought') || log.details.includes('Purchased')) {
        type = 'TRADE_BUY';
      } else if (log.details.includes('Sold')) {
        type = 'TRADE_SELL';
      }

      return {
        id: log.id,
        type,
        detail: log.details,
        timestamp: log.timestamp
      };
    });

    return NextResponse.json({
      vcoins: wallet ? wallet.balance : 0.0,
      transactions
    });
  } catch (error: any) {
    console.error('Wallet fetch error:', error);
    return NextResponse.json({ error: 'Server error retrieving wallet details' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { action, amount } = await req.json();
    const parsedAmount = parseFloat(amount);

    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return NextResponse.json({ error: 'Invalid amount' }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const wallet = await tx.userWallet.findUnique({
        where: { userId: payload.userId }
      });

      if (!wallet) {
        throw new Error('Wallet not found');
      }

      if (action === 'DEPOSIT') {
        const updatedWallet = await tx.userWallet.update({
          where: { userId: payload.userId },
          data: { balance: { increment: parsedAmount } }
        });

        await tx.auditLog.create({
          data: {
            category: AuditCategory.FINANCE,
            details: `Deposited ${parsedAmount.toFixed(2)} VCoins via Wallet`,
            actorId: payload.userId
          }
        });

        await createPortfolioSnapshot(tx, payload.userId);

        return { vcoins: updatedWallet.balance, message: `Successfully deposited ₾${parsedAmount.toFixed(2)} VCoins!` };
      } else if (action === 'WITHDRAWAL') {
        if (wallet.balance < parsedAmount) {
          throw new Error('Insufficient VCoins balance');
        }

        const updatedWallet = await tx.userWallet.update({
          where: { userId: payload.userId },
          data: { balance: { decrement: parsedAmount } }
        });

        await tx.auditLog.create({
          data: {
            category: AuditCategory.FINANCE,
            details: `Withdrew ${parsedAmount.toFixed(2)} VCoins from Wallet`,
            actorId: payload.userId
          }
        });

        await createPortfolioSnapshot(tx, payload.userId);

        return { vcoins: updatedWallet.balance, message: `Successfully withdrew ₾${parsedAmount.toFixed(2)} VCoins!` };
      } else {
        throw new Error('Invalid action type');
      }
    });

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Wallet transaction error:', error);
    return NextResponse.json({ error: error.message || 'Server error processing transaction' }, { status: 500 });
  }
}
