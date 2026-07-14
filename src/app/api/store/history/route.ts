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
    const userId = session.userId;

    const history = await prisma.purchaseHistory.findMany({
      where: { userId },
      include: {
        product: {
          include: {
            category: true
          }
        },
        order: {
          include: {
            payments: true
          }
        }
      },
      orderBy: { purchasedAt: 'desc' }
    });

    return NextResponse.json({
      success: true,
      history: history.map(h => ({
        id: h.id,
        productId: h.productId,
        productName: h.product.name,
        category: h.product.category.name,
        amount: h.amountPaid,
        purchasedAt: h.purchasedAt,
        orderId: h.order.id,
        razorpayOrderId: h.order.razorpayOrderId,
        paymentId: h.order.payments[0]?.razorpayPaymentId || 'N/A',
        paymentMethod: h.order.payments[0]?.method || 'N/A',
        invoiceStatus: h.order.status // PENDING, PAID, CANCELLED
      }))
    });
  } catch (error: any) {
    console.error('Fetch purchase history error:', error);
    return NextResponse.json({ error: 'Server error retrieving purchase history' }, { status: 500 });
  }
}
