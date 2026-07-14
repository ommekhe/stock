import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, StoreItemType } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

async function checkAdmin(req: NextRequest) {
  const session = getAuthenticatedUser(req);
  if (!session) return false;
  
  const user = await prisma.user.findUnique({
    where: { id: session.userId }
  });
  return user?.role === 'ADMIN';
}

export async function GET(req: NextRequest) {
  try {
    if (!await checkAdmin(req)) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required.' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const mode = searchParams.get('mode') || 'all'; // all, products, orders, payments

    let products: any[] = [];
    let orders: any[] = [];
    let payments: any[] = [];
    let logs: any[] = [];

    if (mode === 'all' || mode === 'products') {
      products = await prisma.storeProduct.findMany({
        include: {
          category: true,
          prices: true,
          images: true
        },
        orderBy: { createdAt: 'desc' }
      });
    }

    if (mode === 'all' || mode === 'orders') {
      orders = await prisma.storeOrder.findMany({
        include: {
          user: { include: { profile: true } },
          items: { include: { product: true } }
        },
        orderBy: { createdAt: 'desc' }
      });
    }

    if (mode === 'all' || mode === 'payments') {
      payments = await prisma.storePayment.findMany({
        include: {
          order: {
            include: {
              user: { include: { profile: true } }
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      });

      logs = await prisma.paymentLog.findMany({
        include: {
          order: {
            include: {
              user: { include: { profile: true } }
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      });
    }

    return NextResponse.json({
      success: true,
      products: products.map(p => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        description: p.description,
        type: p.type,
        category: p.category.name,
        price: p.prices.find((pr: any) => pr.isActive)?.amount || 0,
        imageUrl: p.images[0]?.url || '/cosmetics/default.png',
        isLimited: p.isLimited,
        isFounder: p.isFounder,
        isSeasonal: p.isSeasonal,
        isActive: p.isAvailable
      })),
      orders,
      payments,
      paymentLogs: logs
    });
  } catch (error: any) {
    console.error('Admin store GET error:', error);
    return NextResponse.json({ error: 'Server error retrieving admin store logs' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (user?.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required.' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'GIFT') {
      const { targetUserId, productId } = body;
      if (!targetUserId || !productId) {
        return NextResponse.json({ error: 'Target user ID and product ID are required.' }, { status: 400 });
      }
      const product = await prisma.storeProduct.findUnique({ where: { id: productId } });
      if (!product) {
        return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
      }

      await prisma.$transaction(async (tx) => {
        if (product.type === 'PREMIUM') {
          const startsAt = new Date();
          const endsAt = new Date();
          endsAt.setDate(startsAt.getDate() + 30);
          await tx.userPremium.upsert({
            where: { userId: targetUserId },
            create: { userId: targetUserId, planId: product.id, startsAt, endsAt, status: 'ACTIVE' },
            update: { startsAt, endsAt, status: 'ACTIVE' }
          });
          await tx.userProfile.update({
            where: { userId: targetUserId },
            data: { isPremium: true }
          });
        } else {
          await tx.userInventory.upsert({
            where: { userId_productId: { userId: targetUserId, productId } },
            create: { userId: targetUserId, productId },
            update: {}
          });
        }

        // Log admin action
        await tx.adminLog.create({
          data: {
            adminId: userId,
            action: 'PRODUCT_GIFTED',
            targetId: targetUserId
          }
        });
      });

      return NextResponse.json({ success: true, message: `Successfully gifted "${product.name}"!` });
    }

    if (action === 'REFUND') {
      const { paymentId, reason } = body;
      if (!paymentId) {
        return NextResponse.json({ error: 'Payment ID is required.' }, { status: 400 });
      }

      const payment = await prisma.storePayment.findUnique({
        where: { id: paymentId },
        include: { order: { include: { items: true } } }
      });

      if (!payment) {
        return NextResponse.json({ error: 'Payment not found.' }, { status: 404 });
      }

      await prisma.$transaction(async (tx) => {
        // Create Refund record
        await tx.refundHistory.create({
          data: {
            paymentId,
            amount: payment.amount,
            reason: reason || 'Admin Refund'
          }
        });

        // Mark payment as REFUNDED
        await tx.storePayment.update({
          where: { id: paymentId },
          data: { status: 'REFUNDED' }
        });

        // Mark order as CANCELLED
        await tx.storeOrder.update({
          where: { id: payment.orderId },
          data: { status: 'CANCELLED' }
        });

        const targetUserId = payment.order.userId;
        for (const item of payment.order.items) {
          const prod = await tx.storeProduct.findUnique({ where: { id: item.productId } });
          if (prod) {
            if (prod.type === 'PREMIUM') {
              await tx.userPremium.update({
                where: { userId: targetUserId },
                data: { status: 'CANCELLED', endsAt: new Date() }
              });
              await tx.userProfile.update({
                where: { userId: targetUserId },
                data: { isPremium: false }
              });
            } else {
              await tx.userInventory.deleteMany({
                where: { userId: targetUserId, productId: prod.id }
              });
              const profile = await tx.userProfile.findUnique({ where: { userId: targetUserId } });
              const updateData: any = {};
              if (profile?.equippedFrame === prod.sku) { updateData.equippedFrame = 'default'; updateData.frameId = 'default'; }
              if (profile?.equippedBackground === prod.sku) { updateData.equippedBackground = 'default'; updateData.bannerUrl = null; }
              if (profile?.equippedColor === prod.sku) updateData.equippedColor = 'default';
              if (profile?.equippedBadge === prod.sku) { updateData.equippedBadge = 'default'; updateData.title = null; }
              if (profile?.equippedEffect === prod.sku) updateData.equippedEffect = 'default';
              if (profile?.equippedTheme === prod.sku) updateData.equippedTheme = 'default';
              if (Object.keys(updateData).length > 0) {
                await tx.userProfile.update({ where: { userId: targetUserId }, data: updateData });
              }
            }
          }
        }
      });

      return NextResponse.json({ success: true, message: 'Purchase refunded successfully!' });
    }

    const { id, sku, name, description, price, type, category, isLimited, isFounder, isSeasonal, isActive } = body;

    if (!sku || !name || price === undefined || !type || !category) {
      return NextResponse.json({ error: 'Missing required product properties.' }, { status: 400 });
    }

    // 1. Get or create category
    const slug = category.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const dbCategory = await prisma.storeCategory.upsert({
      where: { name: category },
      create: { name: category, slug },
      update: {}
    });

    const isAvailableVal = isActive !== undefined ? !!isActive : true;

    // 2. Perform write inside transaction
    const result = await prisma.$transaction(async (tx) => {
      let product;
      if (id) {
        // Update existing product
        product = await tx.storeProduct.update({
          where: { id },
          data: {
            sku,
            name,
            description,
            type: type as any,
            categoryId: dbCategory.id,
            isLimited: !!isLimited,
            isFounder: !!isFounder,
            isSeasonal: !!isSeasonal,
            isAvailable: isAvailableVal
          }
        });

        // Set previous prices to inactive
        await tx.storePrice.updateMany({
          where: { productId: product.id },
          data: { isActive: false }
        });

        // Create new active price
        await tx.storePrice.create({
          data: {
            productId: product.id,
            amount: parseFloat(price),
            isActive: true
          }
        });

        // Update sorting alt texts for images
        await tx.storeProductImage.updateMany({
          where: { productId: product.id },
          data: { altText: name }
        });
      } else {
        // Create new product
        product = await tx.storeProduct.create({
          data: {
            sku,
            name,
            description,
            type: type as any,
            categoryId: dbCategory.id,
            isLimited: !!isLimited,
            isFounder: !!isFounder,
            isSeasonal: !!isSeasonal,
            isAvailable: isAvailableVal
          }
        });

        // Create active price
        await tx.storePrice.create({
          data: {
            productId: product.id,
            amount: parseFloat(price),
            isActive: true
          }
        });

        // Create default image matching SKU
        await tx.storeProductImage.create({
          data: {
            productId: product.id,
            url: `/cosmetics/${sku}.png`,
            altText: name,
            sortOrder: 0
          }
        });
      }
      return product;
    });

    return NextResponse.json({
      success: true,
      message: id ? `Product "${name}" updated!` : `Product "${name}" created!`,
      product: result
    });
  } catch (error: any) {
    console.error('Admin store POST error:', error);
    return NextResponse.json({ error: error.message || 'Server error creating store item' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    if (!await checkAdmin(req)) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required.' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Product ID is required.' }, { status: 400 });
    }

    // Toggle availability false (soft delete) to preserve transactions and inventories!
    const updated = await prisma.storeProduct.update({
      where: { id },
      data: { isAvailable: false }
    });

    return NextResponse.json({
      success: true,
      message: `Product "${updated.name}" has been disabled/hidden from store catalog.`
    });
  } catch (error: any) {
    console.error('Admin store DELETE error:', error);
    return NextResponse.json({ error: error.message || 'Server error disabling product' }, { status: 500 });
  }
}
