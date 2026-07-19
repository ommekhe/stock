import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';
import Razorpay from 'razorpay';

const prisma = new PrismaClient();

function createRazorpayClient() {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error('Payment service is not configured.');
  }

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

export async function POST(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;

    const { productId } = await req.json();
    if (!productId) {
      return NextResponse.json({ error: 'Product ID is required.' }, { status: 400 });
    }

    // 1. Fetch product and its active price
    const product = await prisma.storeProduct.findUnique({
      where: { id: productId },
      include: {
        prices: { where: { isActive: true } }
      }
    });

    if (!product || !product.isAvailable) {
      return NextResponse.json({ error: 'Product not found or currently unavailable.' }, { status: 404 });
    }

    const price = product.prices[0]?.amount;
    if (price === undefined) {
      return NextResponse.json({ error: 'Pricing for this product is not configured.' }, { status: 400 });
    }

    // 2. Validate ownership of non-premium cosmetics to prevent duplicate purchases
    if (product.type !== 'PREMIUM') {
      const owned = await prisma.userInventory.findUnique({
        where: {
          userId_productId: {
            userId,
            productId: product.id
          }
        }
      });
      if (owned) {
        return NextResponse.json({ error: 'You already permanently own this cosmetic item.' }, { status: 400 });
      }
    } else {
      // Prevent duplicate active premiums
      const activePremium = await prisma.userPremium.findFirst({
        where: { userId, status: 'ACTIVE', endsAt: { gte: new Date() } }
      });
      if (activePremium) {
        return NextResponse.json({ error: 'You already have an active Premium Membership subscription.' }, { status: 400 });
      }
    }

    // 3. Create order on Razorpay
    // Note: Razorpay accepts amount in the smallest currency unit (Paise for INR, so price * 100)
    const razorpay = createRazorpayClient();
    const amountInPaise = Math.round(price * 100);
    const rzpOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: 'INR',
      receipt: `rec_order_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`
    });

    // 4. Record order in PostgreSQL inside transaction
    const order = await prisma.$transaction(async (tx) => {
      const dbOrder = await tx.storeOrder.create({
        data: {
          userId,
          totalAmount: price,
          currency: 'INR',
          razorpayOrderId: rzpOrder.id,
          status: 'PENDING',
          items: {
            create: {
              productId: product.id,
              price: price,
              quantity: 1
            }
          }
        }
      });

      // Log order creation
      await tx.paymentLog.create({
        data: {
          orderId: dbOrder.id,
          eventType: 'ORDER_CREATED',
          payload: JSON.stringify(rzpOrder)
        }
      });

      return dbOrder;
    });

    return NextResponse.json({
      success: true,
      orderId: order.id,
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      productName: product.name,
      productDescription: product.description
    });
  } catch (error: any) {
    console.error('Create store order error:', error);
    return NextResponse.json({ error: error.message || 'Server error creating store order' }, { status: 500 });
  }
}
