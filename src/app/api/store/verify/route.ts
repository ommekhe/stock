import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';
import crypto from 'crypto';

const prisma = new PrismaClient();

export async function POST(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, productId } = await req.json();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !productId) {
      return NextResponse.json({ error: 'Missing payment signature verification parameters.' }, { status: 400 });
    }

    // 1. Verify Razorpay cryptographic signature
    const key_secret = process.env.RAZORPAY_KEY_SECRET || '';
    const generated_signature = crypto
      .createHmac('sha256', key_secret)
      .update(razorpay_order_id + '|' + razorpay_payment_id)
      .digest('hex');

    const isSignatureValid = generated_signature === razorpay_signature;

    if (!isSignatureValid) {
      // Log payment signature fraud warning
      await prisma.paymentLog.create({
        data: {
          eventType: 'SIGNATURE_MISMATCH',
          payload: JSON.stringify({ razorpay_order_id, razorpay_payment_id, razorpay_signature })
        }
      });
      return NextResponse.json({ error: 'Cryptographic payment signature verification failed.' }, { status: 400 });
    }

    // 2. Fetch order by Razorpay order ID
    const order = await prisma.storeOrder.findUnique({
      where: { razorpayOrderId: razorpay_order_id },
      include: { items: true }
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    // Protect against duplicate payment/unlock processing
    if (order.status === 'PAID') {
      return NextResponse.json({ success: true, message: 'Payment already processed.' });
    }

    const product = await prisma.storeProduct.findUnique({
      where: { id: productId }
    });

    if (!product) {
      return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
    }

    // 3. Process payment success in a single Database transaction
    await prisma.$transaction(async (tx) => {
      // Update order status
      await tx.storeOrder.update({
        where: { id: order.id },
        data: { status: 'PAID' }
      });

      // Create Payment record
      const payment = await tx.storePayment.create({
        data: {
          orderId: order.id,
          amount: order.totalAmount,
          currency: order.currency,
          razorpayPaymentId: razorpay_payment_id,
          razorpaySignature: razorpay_signature,
          status: 'SUCCESS',
          method: 'CHECKOUT_API'
        }
      });

      // Log success event
      await tx.paymentLog.create({
        data: {
          orderId: order.id,
          eventType: 'PAYMENT_SUCCESS',
          payload: JSON.stringify({ razorpay_payment_id, razorpay_signature })
        }
      });

      // Save to Purchase History (Normalized Audit Trail)
      await tx.purchaseHistory.create({
        data: {
          userId,
          productId: product.id,
          orderId: order.id,
          amountPaid: order.totalAmount
        }
      });

      if (product.type === 'PREMIUM') {
        const durationDays = product.sku.includes('annual') ? 365 : 30;
        const startsAt = new Date();
        const endsAt = new Date();
        endsAt.setDate(startsAt.getDate() + durationDays);

        // Upsert UserPremium benefits
        await tx.userPremium.upsert({
          where: { userId },
          create: {
            userId,
            planId: order.items[0].id, // links to the order item plan reference
            startsAt,
            endsAt,
            status: 'ACTIVE',
            autoRenew: true
          },
          update: {
            startsAt,
            endsAt,
            status: 'ACTIVE'
          }
        });

        // Set isPremium boolean on UserProfile
        await tx.userProfile.update({
          where: { userId },
          data: { isPremium: true }
        });

        // Log Subscription History
        await tx.subscriptionHistory.create({
          data: {
            userId,
            planId: order.items[0].id,
            status: 'ACTIVE',
            startsAt,
            endsAt,
            razorpaySubId: razorpay_order_id
          }
        });

        // Automatically unlock frame_founder_gold and badge_founder for Premium Monthly/Annual purchasers as special welcome rewards!
        const founderBadge = await tx.storeProduct.findFirst({ where: { sku: 'badge_founder' } });
        const founderFrame = await tx.storeProduct.findFirst({ where: { sku: 'frame_founder_gold' } });

        if (founderBadge) {
          await tx.userInventory.upsert({
            where: { userId_productId: { userId, productId: founderBadge.id } },
            create: { userId, productId: founderBadge.id },
            update: {}
          });
        }
        if (founderFrame) {
          await tx.userInventory.upsert({
            where: { userId_productId: { userId, productId: founderFrame.id } },
            create: { userId, productId: founderFrame.id },
            update: {}
          });
        }

      } else {
        // Unlock cosmetic item permanently in UserInventory
        await tx.userInventory.create({
          data: {
            userId,
            productId: product.id,
            isEquipped: false
          }
        });

        // Log Inventory audit log
        await tx.inventoryLog.create({
          data: {
            userId,
            itemId: product.id,
            action: 'UNLOCKED'
          }
        });
      }

      // Log to Activity Feed
      const profile = await tx.userProfile.findUnique({ where: { userId } });
      await tx.activityFeed.create({
        data: {
          userId,
          type: product.type === 'PREMIUM' ? 'PREMIUM_UPGRADE' : 'STORE_PURCHASE',
          content: `@${profile?.username || 'Someone'} unlocked "${product.name}" from the Customization shop!`
        }
      });
    });

    return NextResponse.json({
      success: true,
      message: `Verification successful! Purchased "${product.name}" has been unlocked.`
    });
  } catch (error: any) {
    console.error('Verify payment error:', error);
    return NextResponse.json({ error: error.message || 'Server error verifying payment' }, { status: 500 });
  }
}
