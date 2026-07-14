const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const assetsData = [
  { symbol: 'MC', name: 'Minecraft', price: 250.0, outstandingShares: 1000000, volatility: 0.15, description: 'Virtual sandbox blocks and creative building index.' },
  { symbol: 'VAL', name: 'Valorant', price: 180.0, outstandingShares: 1500000, volatility: 0.25, description: 'Tactical hero shooter league asset.' },
  { symbol: 'FF', name: 'Free Fire', price: 120.0, outstandingShares: 2000000, volatility: 0.35, description: 'Mobile battle royale trending asset.' },
  { symbol: 'RBLX', name: 'Roblox', price: 210.0, outstandingShares: 1200000, volatility: 0.20, description: 'User generated content platform index.' },
  { symbol: 'GTA6', name: 'GTA VI', price: 450.0, outstandingShares: 800000, volatility: 0.30, description: 'Highly anticipated AAA release stock.' },
  { symbol: 'CS2', name: 'Counter-Strike 2', price: 280.0, outstandingShares: 1400000, volatility: 0.18, description: 'Esports competitive FPS benchmark stock.' },
  { symbol: 'PUBG', name: 'PUBG', price: 150.0, outstandingShares: 1800000, volatility: 0.28, description: 'Classic battle royale pioneer index.' },
  { symbol: 'COD', name: 'Call of Duty', price: 190.0, outstandingShares: 1300000, volatility: 0.22, description: 'Annual military action franchise index.' },
  { symbol: 'LOL', name: 'League of Legends', price: 220.0, outstandingShares: 1600000, volatility: 0.15, description: 'Global multiplayer online battle arena asset.' },
  { symbol: 'FTN', name: 'Fortnite', price: 200.0, outstandingShares: 1700000, volatility: 0.24, description: 'Cross-platform battle royale and metaverse asset.' }
];

async function main() {
  console.log('==================================================');
  console.log('DAY 0 INITIALIZATION: PURGING PLATFORM DATABASE');
  console.log('==================================================');

  // Purge relations in reverse order
  await prisma.userReport.deleteMany({});
  await prisma.adminLog.deleteMany({});
  await prisma.auditLog.deleteMany({});
  await prisma.notification.deleteMany({});
  await prisma.notificationSetting.deleteMany({});
  await prisma.premiumBenefit.deleteMany({});
  await prisma.premiumPurchase.deleteMany({});
  await prisma.premiumPlan.deleteMany({});
  await prisma.storeBundleItem.deleteMany({});
  await prisma.storeBundle.deleteMany({});
  await prisma.storePurchase.deleteMany({});
  await prisma.userInventory.deleteMany({});
  await prisma.storeItem.deleteMany({});
  await prisma.communityBookmark.deleteMany({});
  await prisma.communityLike.deleteMany({});
  await prisma.communityComment.deleteMany({});
  await prisma.predictionVote.deleteMany({});
  await prisma.communityPost.deleteMany({});
  await prisma.predictionData.deleteMany({});
  await prisma.tradeJournalData.deleteMany({});
  await prisma.portfolioShareData.deleteMany({});
  await prisma.pollData.deleteMany({});
  await prisma.communityClubMember.deleteMany({});
  await prisma.communityClub.deleteMany({});
  await prisma.communityReputation.deleteMany({});
  await prisma.botPortfolioHistory.deleteMany({});
  await prisma.botStrategy.deleteMany({});
  await prisma.botProfile.deleteMany({});
  await prisma.marketSnapshot.deleteMany({});
  await prisma.momentumHistory.deleteMany({});
  await prisma.marketPressure.deleteMany({});
  await prisma.volatilityConfig.deleteMany({});
  await prisma.liquidityPool.deleteMany({});
  await prisma.marketMakerInventory.deleteMany({});
  await prisma.marketConfig.deleteMany({});
  await prisma.brokerageFee.deleteMany({});
  await prisma.trade.deleteMany({});
  await prisma.order.deleteMany({});
  await prisma.holding.deleteMany({});
  await prisma.userWallet.deleteMany({});
  await prisma.userSession.deleteMany({});
  await prisma.userRefreshToken.deleteMany({});
  await prisma.userReferral.deleteMany({});
  await prisma.userAchievement.deleteMany({});
  await prisma.userMissionProgress.deleteMany({});
  await prisma.userSetting.deleteMany({});
  await prisma.userProfile.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.assetWatch.deleteMany({});
  await prisma.assetPopularity.deleteMany({});
  await prisma.assetSentiment.deleteMany({});
  await prisma.assetOHLC.deleteMany({});
  await prisma.assetPriceHistory.deleteMany({});
  await prisma.assetStatistic.deleteMany({});
  await prisma.assetCategoryMapping.deleteMany({});
  await prisma.assetCategory.deleteMany({});
  await prisma.asset.deleteMany({});

  console.log('✓ All database tables successfully cleared.');

  // 1. Create Administrator User
  console.log('Seeding Administrator...');
  const adminPasswordHash = await bcrypt.hash('AdminPassword123!', 10);
  const admin = await prisma.user.create({
    data: {
      email: 'admin@vstock.com',
      passwordHash: adminPasswordHash,
      role: 'ADMIN',
      status: 'ACTIVE'
    }
  });

  await prisma.userProfile.create({
    data: {
      userId: admin.id,
      username: 'admin',
      title: 'Head Administrator',
      avatar: '/avatars/avatar3.png'
    }
  });

  await prisma.userSetting.create({
    data: {
      userId: admin.id,
      theme: 'dark',
      locale: 'en-IN'
    }
  });

  await prisma.userWallet.create({
    data: {
      userId: admin.id,
      balance: 0.0,
      lockedBalance: 0.0
    }
  });
  console.log(`✓ Admin seeded: @admin (ID: ${admin.id})`);

  // 2. Create Market Maker User
  console.log('Seeding Market Maker...');
  const mmPasswordHash = await bcrypt.hash('VStockMarketMakerPass999!', 10);
  const marketMaker = await prisma.user.create({
    data: {
      email: 'marketmaker@vstock.com',
      passwordHash: mmPasswordHash,
      role: 'USER',
      status: 'ACTIVE'
    }
  });

  await prisma.userProfile.create({
    data: {
      userId: marketMaker.id,
      username: 'MarketMaker',
      title: 'Liquidity Provider',
      avatar: '/avatars/default.png'
    }
  });

  await prisma.userSetting.create({
    data: {
      userId: marketMaker.id,
      theme: 'dark',
      locale: 'en-IN'
    }
  });

  await prisma.userWallet.create({
    data: {
      userId: marketMaker.id,
      balance: 1000000000.0, // 1 Billion VCoins reserve
      lockedBalance: 0.0
    }
  });
  console.log(`✓ Market Maker seeded: @MarketMaker (ID: ${marketMaker.id})`);

  // 2.5. Seed 100 Bot Users for Market Simulation System
  console.log('Seeding 100 simulated bot users...');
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

  const firstNames = ['Volt', 'Cyber', 'Rogue', 'Phoenix', 'Titan', 'Zero', 'Ghost', 'Nova', 'Echo', 'Neon', 'Apex', 'Shadow', 'Quantum', 'Glitch', 'Krypton', 'Vortex', 'Saber', 'Hyper', 'Sonic', 'Pulse'];
  const lastNames = ['Trader', 'Hustler', 'Bull', 'Bear', 'Skins', 'Master', 'Lord', 'Chaser', 'King', 'Boss', 'Runner', 'Operator', 'Sniper', 'Spectre', 'Viper', 'Seeker', 'Investor', 'Scalper', 'Hodler', 'Whale'];

  const botPasswordHash = await bcrypt.hash('BotPasswordSecure999!', 10);
  for (let i = 1; i <= 100; i++) {
    const styleGroup = botStyles[i % botStyles.length];
    const first = firstNames[Math.floor(Math.random() * firstNames.length)];
    const last = lastNames[Math.floor(Math.random() * lastNames.length)];
    const username = `${first}_${last}_${i}`;
    const email = `bot_${i}@vstock-simulation.com`;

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
            avatar: `/avatars/avatar${(i % 10) + 1}.png`,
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
            style: styleGroup.type,
            riskScore: finalRisk,
            reactionSpeed: finalSpeed
          }
        }
      }
    });
  }
  console.log('✓ 100 Bot Users successfully seeded.');

  // 3. Create Market Configuration
  console.log('Initializing Engine Configuration...');
  await prisma.marketConfig.create({
    data: {
      name: 'System Configuration',
      botsActive: true,
      botAggressiveness: 0.5,
      mmActive: true,
      mmLiquidityTarget: 0.05,
      isPaused: false
    }
  });

  // 4. Create Predefined Day 0 Assets
  console.log('Seeding predefined Day 0 assets...');
  for (const assetData of assetsData) {
    const { symbol, name, price, outstandingShares, volatility, description } = assetData;
    const publicFloat = outstandingShares * 0.8;
    const lockedReserve = outstandingShares * 0.2;

    const asset = await prisma.asset.create({
      data: {
        symbol,
        name,
        type: 'GAME',
        outstandingShares,
        publicFloat,
        lockedReserve,
        status: 'ACTIVE',
        description,
        currentPrice: price,
        logoUrl: `/logos/${symbol.toLowerCase()}.png`
      }
    });

    console.log(`✓ Created Asset: ${asset.name} (${asset.symbol}) - Price: ${price} VC`);

    // Create Holding (Market Maker owns 100% outstanding shares initially)
    await prisma.holding.create({
      data: {
        userId: marketMaker.id,
        assetId: asset.id,
        quantity: outstandingShares,
        averagePrice: price
      }
    });

    // Create stats
    await prisma.assetStatistic.create({
      data: {
        assetId: asset.id,
        currentPrice: price,
        openPrice: price,
        highPrice: price,
        lowPrice: price,
        previousClose: price,
        volume24h: 0.0,
        marketCap: price * outstandingShares,
        dailyChange: 0.0,
        volatility
      }
    });

    // Create sentiment config
    await prisma.assetSentiment.create({
      data: {
        assetId: asset.id,
        bullishScore: 0.0,
        neutralScore: 1.0,
        bearishScore: 0.0
      }
    });

    // Create popularity logs
    await prisma.assetPopularity.create({
      data: {
        assetId: asset.id,
        pageViews: 0,
        searchCount: 0,
        watchlistAdds: 0,
        tradeCount: 0,
        newsCount: 0,
        score: 0.0
      }
    });

    // Create Market Maker inventory allocation
    await prisma.marketMakerInventory.create({
      data: {
        assetId: asset.id,
        totalSharesOwned: outstandingShares,
        lockedShares: 0.0,
        availableShares: outstandingShares
      }
    });
  }

  // 5. Create Community Clubs (Day 0 structures)
  console.log('Seeding default clubs...');
  const clubs = [
    { name: 'Minecraft Club', description: 'The official group for MC investors and sandbox build creators.' },
    { name: 'Valorant Club', description: 'Discuss VAL meta updates, esports results, and tactful options trading.' },
    { name: 'Roblox Club', description: 'Platform creators, swing analysis, and developer dynamics forum.' },
    { name: 'Swing Traders', description: 'Short term momentum charts, volume signals, and technical breakouts.' },
    { name: 'Long Term Holders', description: 'Value investing in premium game assets, platform updates, and dividend hold.' },
    { name: 'Beginner Traders', description: 'Learn order methods, float splits, and price discovery basics.' }
  ];

  for (const c of clubs) {
    await prisma.communityClub.create({
      data: {
        name: c.name,
        description: c.description,
        ownerId: admin.id,
        avatarUrl: `/clubs/${c.name.toLowerCase().replace(/ /g, '_')}.png`
      }
    });
  }

  console.log('==================================================');
  console.log('DAY 0 INITIALIZATION AND MARKET BOOTSTRAP COMPLETE');
  console.log('==================================================');
}

main()
  .catch((e) => {
    console.error('❌ SEEDING FAILED:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
