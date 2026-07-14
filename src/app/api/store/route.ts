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

    // 1. JIT Seed if StoreProduct is empty
    const productCount = await prisma.storeProduct.count();
    if (productCount === 0) {
      // Create categories
      const premiumCat = await prisma.storeCategory.create({ data: { name: 'Premium', slug: 'premium', description: 'VStock Pro Memberships' } });
      const framesCat = await prisma.storeCategory.create({ data: { name: 'Avatar Frames', slug: 'avatar-frames', description: 'Portrait borders' } });
      const bgCat = await prisma.storeCategory.create({ data: { name: 'Backgrounds', slug: 'backgrounds', description: 'Custom profile banners' } });
      const badgeCat = await prisma.storeCategory.create({ data: { name: 'Profile Badges', slug: 'badges', description: 'Milestone status indicators' } });
      const colorCat = await prisma.storeCategory.create({ data: { name: 'Username Colors', slug: 'colors', description: 'Custom name tag gradients' } });
      const effectCat = await prisma.storeCategory.create({ data: { name: 'Profile Effects', slug: 'effects', description: 'Drifting animations' } });
      const themeCat = await prisma.storeCategory.create({ data: { name: 'Premium Themes', slug: 'themes', description: 'Custom workspace visual palettes' } });

      // Create products with prices & images
      const SEEDS = [
        { sku: 'premium_monthly', name: 'Monthly Pro Pass', desc: 'Unlock VStock Pro features, priority support, and daily crates.', type: StoreItemType.PREMIUM, catId: premiumCat.id, price: 99.0, isLimited: false, isFounder: false },
        { sku: 'frame_founder_gold', name: 'Founder Gold Frame', desc: 'Gold styled border available only to early adopters.', type: StoreItemType.FRAME, catId: framesCat.id, price: 199.0, isLimited: false, isFounder: true },
        { sku: 'frame_diamond_neon', name: 'Diamond Neon Frame', desc: 'Gives your profile avatar a sleek blue diamond outline.', type: StoreItemType.FRAME, catId: framesCat.id, price: 149.0, isLimited: false, isFounder: false },
        { sku: 'bg_purple_neon', name: 'Purple Neon Background', desc: 'Glowing violet grids highlighting visual elements.', type: StoreItemType.BACKGROUND, catId: bgCat.id, price: 79.0, isLimited: false, isFounder: false },
        { sku: 'bg_galaxy', name: 'Galaxy Background', desc: 'Deep space cosmic nebula illustration background.', type: StoreItemType.BACKGROUND, catId: bgCat.id, price: 149.0, isLimited: true, isFounder: false },
        { sku: 'badge_founder', name: 'Founder Badge', desc: 'Distinct crown badge displayed next to username.', type: StoreItemType.BADGE, catId: badgeCat.id, price: 99.0, isLimited: false, isFounder: true },
        { sku: 'color_gold', name: 'Gold Username', desc: 'Golden yellow colored styled typography.', type: StoreItemType.COLOR, catId: colorCat.id, price: 99.0, isLimited: false, isFounder: true },
        { sku: 'effect_coins', name: 'Floating Coins Effect', desc: 'Golden VCoins particles drift around your profile frame.', type: StoreItemType.EFFECT, catId: effectCat.id, price: 149.0, isLimited: false, isFounder: false },
        { sku: 'theme_obsidian', name: 'Obsidian Theme', desc: 'Polished dark obsidian colored theme layout.', type: StoreItemType.THEME, catId: themeCat.id, price: 79.0, isLimited: false, isFounder: false }
      ];

      for (const item of SEEDS) {
        const prod = await prisma.storeProduct.create({
          data: {
            sku: item.sku,
            name: item.name,
            description: item.desc,
            type: item.type,
            categoryId: item.catId,
            isLimited: item.isLimited,
            isFounder: item.isFounder,
            isAvailable: true
          }
        });
        await prisma.storePrice.create({
          data: {
            productId: prod.id,
            amount: item.price,
            isActive: true
          }
        });
        await prisma.storeProductImage.create({
          data: {
            productId: prod.id,
            url: `/cosmetics/${item.sku}.png`,
            altText: item.name
          }
        });
      }
    }

    // 2. Fetch all products
    const products = await prisma.storeProduct.findMany({
      where: { isAvailable: true },
      include: {
        category: true,
        prices: { where: { isActive: true } },
        images: { orderBy: { sortOrder: 'asc' } }
      }
    });

    // 3. Fetch user owned products
    const ownedInventory = await prisma.userInventory.findMany({
      where: { userId }
    });
    const ownedItemIds = ownedInventory.map(inv => inv.productId);

    // 4. Fetch user premium status
    const userPremium = await prisma.userPremium.findFirst({
      where: { userId, status: 'ACTIVE', endsAt: { gte: new Date() } }
    });

    return NextResponse.json({
      success: true,
      products: products.map(p => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        description: p.description,
        type: p.type,
        category: p.category.name,
        categorySlug: p.category.slug,
        price: p.prices[0]?.amount || 0.0,
        currency: p.prices[0]?.currency || 'INR',
        imageUrl: p.images[0]?.url || '/cosmetics/default.png',
        isLimited: p.isLimited,
        isFounder: p.isFounder,
        isSeasonal: p.isSeasonal
      })),
      ownedItemIds,
      isPremium: !!userPremium,
      premiumExpiresAt: userPremium?.endsAt || null
    });
  } catch (error: any) {
    console.error('Fetch store items error:', error);
    return NextResponse.json({ error: 'Server error retrieving store items' }, { status: 500 });
  }
}
