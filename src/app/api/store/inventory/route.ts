import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, StoreItemType } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;

    // Fetch owned items
    const inventory = await prisma.userInventory.findMany({
      where: { userId },
      include: {
        product: true
      }
    });

    // Fetch equipped slots from UserProfile
    const profile = await prisma.userProfile.findUnique({
      where: { userId }
    });

    // Fetch from EquippedItem table (ensuring record exists)
    const eqItem = await prisma.equippedItem.findUnique({
      where: { userId }
    });

    const equipped = {
      frame: eqItem?.frameSku || profile?.equippedFrame || 'default',
      background: eqItem?.bgSku || profile?.equippedBackground || 'default',
      color: eqItem?.colorSku || profile?.equippedColor || 'default',
      badge: eqItem?.badgeSku || profile?.equippedBadge || 'default',
      effect: eqItem?.effectSku || profile?.equippedEffect || 'default',
      theme: eqItem?.themeSku || profile?.equippedTheme || 'default'
    };

    return NextResponse.json({
      success: true,
      inventory: inventory.map(i => ({
        id: i.id,
        productId: i.productId,
        isEquipped: i.isEquipped,
        unlockedAt: i.unlockedAt,
        item: {
          id: i.product.id,
          sku: i.product.sku,
          name: i.product.name,
          description: i.product.description,
          type: i.product.type
        }
      })),
      equipped
    });
  } catch (error: any) {
    console.error('Fetch inventory error:', error);
    return NextResponse.json({ error: 'Server error retrieving inventory' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;

    const { productId, action } = await req.json();
    if (!productId || !action) {
      return NextResponse.json({ error: 'Product ID and Action are required' }, { status: 400 });
    }

    const userItem = await prisma.userInventory.findUnique({
      where: {
        userId_productId: {
          userId,
          productId
        }
      },
      include: { product: true }
    });

    if (!userItem) {
      return NextResponse.json({ error: 'Cosmetic item not owned in inventory.' }, { status: 400 });
    }

    const cosmeticType = userItem.product.type;
    const sku = userItem.product.sku;

    // Process equip transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create/Ensure EquippedItem record exists for this user
      const eqItem = await tx.equippedItem.upsert({
        where: { userId },
        create: { userId },
        update: {}
      });

      if (action === 'EQUIP') {
        // Unequip all other items of the same category type for this user
        const otherItems = await tx.userInventory.findMany({
          where: { userId, product: { type: cosmeticType } }
        });
        const otherProductIds = otherItems.map(o => o.productId);
        await tx.userInventory.updateMany({
          where: { userId, productId: { in: otherProductIds } },
          data: { isEquipped: false }
        });

        // Set this item as equipped
        await tx.userInventory.update({
          where: { id: userItem.id },
          data: { isEquipped: true }
        });

        // Update active slot in UserProfile
        const profileUpdate: any = {};
        const eqUpdate: any = {};

        if (cosmeticType === StoreItemType.FRAME) {
          profileUpdate.equippedFrame = sku;
          profileUpdate.frameId = sku;
          eqUpdate.frameSku = sku;
        } else if (cosmeticType === StoreItemType.BACKGROUND) {
          profileUpdate.equippedBackground = sku;
          profileUpdate.bannerUrl = sku;
          eqUpdate.bgSku = sku;
        } else if (cosmeticType === StoreItemType.COLOR) {
          profileUpdate.equippedColor = sku;
          eqUpdate.colorSku = sku;
        } else if (cosmeticType === StoreItemType.BADGE) {
          profileUpdate.equippedBadge = sku;
          profileUpdate.title = userItem.product.name;
          eqUpdate.badgeSku = sku;
        } else if (cosmeticType === StoreItemType.EFFECT) {
          profileUpdate.equippedEffect = sku;
          eqUpdate.effectSku = sku;
        } else if (cosmeticType === StoreItemType.THEME) {
          profileUpdate.equippedTheme = sku;
          eqUpdate.themeSku = sku;
        }

        await tx.userProfile.update({
          where: { userId },
          data: profileUpdate
        });

        await tx.equippedItem.update({
          where: { userId },
          data: eqUpdate
        });

        // Log audit log
        await tx.inventoryLog.create({
          data: {
            userId,
            itemId: productId,
            action: 'EQUIPPED'
          }
        });
      } else if (action === 'UNEQUIP') {
        // Mark false
        await tx.userInventory.update({
          where: { id: userItem.id },
          data: { isEquipped: false }
        });

        // Revert profile slot to default
        const profileUpdate: any = {};
        const eqUpdate: any = {};

        if (cosmeticType === StoreItemType.FRAME) {
          profileUpdate.equippedFrame = 'default';
          profileUpdate.frameId = 'default';
          eqUpdate.frameSku = 'default';
        } else if (cosmeticType === StoreItemType.BACKGROUND) {
          profileUpdate.equippedBackground = 'default';
          profileUpdate.bannerUrl = null;
          eqUpdate.bgSku = 'default';
        } else if (cosmeticType === StoreItemType.COLOR) {
          profileUpdate.equippedColor = 'default';
          eqUpdate.colorSku = 'default';
        } else if (cosmeticType === StoreItemType.BADGE) {
          profileUpdate.equippedBadge = 'default';
          profileUpdate.title = null;
          eqUpdate.badgeSku = 'default';
        } else if (cosmeticType === StoreItemType.EFFECT) {
          profileUpdate.equippedEffect = 'default';
          eqUpdate.effectSku = 'default';
        } else if (cosmeticType === StoreItemType.THEME) {
          profileUpdate.equippedTheme = 'default';
          eqUpdate.themeSku = 'default';
        }

        await tx.userProfile.update({
          where: { userId },
          data: profileUpdate
        });

        await tx.equippedItem.update({
          where: { userId },
          data: eqUpdate
        });

        // Log audit log
        await tx.inventoryLog.create({
          data: {
            userId,
            itemId: productId,
            action: 'UNEQUIPPED'
          }
        });
      }

      // Fetch refreshed profile slots
      const updatedProfile = await tx.userProfile.findUnique({
        where: { userId }
      });

      return {
        frame: updatedProfile?.equippedFrame || 'default',
        background: updatedProfile?.equippedBackground || 'default',
        color: updatedProfile?.equippedColor || 'default',
        badge: updatedProfile?.equippedBadge || 'default',
        effect: updatedProfile?.equippedEffect || 'default',
        theme: updatedProfile?.equippedTheme || 'default'
      };
    });

    return NextResponse.json({
      success: true,
      message: `Cosmetic Slot updated: "${action}" successful!`,
      equipped: result
    });
  } catch (error: any) {
    console.error('Equip cosmetic item error:', error);
    return NextResponse.json({ error: error.message || 'Server error updating equipped slot' }, { status: 500 });
  }
}
