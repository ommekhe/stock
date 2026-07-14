import { PrismaClient, MarketEventStatus } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Orchestrates event lifecycles: state transitions and natural decay.
 * Runs on every cycle tick of the Market Daemon.
 */
export async function tickMarketIntelligenceEngine(now: Date) {
  try {
    // 1. Process SCHEDULED -> ACTIVE transition (if scheduled support added in future)
    // For now, trigger status updates for UPCOMING events that reached start time
    const upcomingEvents = await prisma.marketEvent.findMany({
      where: { status: 'UPCOMING' }
    });

    for (const event of upcomingEvents) {
      await prisma.marketEvent.update({
        where: { id: event.id },
        data: { status: MarketEventStatus.ACTIVE }
      });

      await prisma.auditLog.create({
        data: {
          category: 'POLICY',
          details: `Market event '${event.title}' is now ACTIVE.`,
          actorId: '1d2d6407-8fc1-4b54-9fc0-0b72ec36adbc' // Market Maker system ID
        }
      });
      console.log(`📢 Event Activated: ${event.title} (${event.category})`);
    }

    // 2. Process ACTIVE decay/cooling transitions
    // In our simplified daemon tick, we decrement duration or count cooling down
    const activeEvents = await prisma.marketEvent.findMany({
      where: { status: MarketEventStatus.ACTIVE },
      include: { impacts: true }
    });

    // 5 seconds tick elapsed is approximately 1/12 of a minute
    const elapsedMinutes = 5 / 60;

    for (const event of activeEvents) {
      // In this setup, we simulate natural decay on every cycle
      let allDecayed = true;
      for (const impact of event.impacts) {
        const nextScale = Math.max(0.0, impact.currentValueScale - (event.decayRate * elapsedMinutes));
        
        await prisma.marketEventImpact.update({
          where: { id: impact.id },
          data: { currentValueScale: nextScale }
        });

        if (nextScale > 0.01) {
          allDecayed = false;
        }
      }

      if (allDecayed) {
        await prisma.marketEvent.update({
          where: { id: event.id },
          data: { status: MarketEventStatus.EXPIRED }
        });

        await prisma.auditLog.create({
          data: {
            category: 'POLICY',
            details: `Market event '${event.title}' expired. Impacts fully decayed.`,
            actorId: '1d2d6407-8fc1-4b54-9fc0-0b72ec36adbc'
          }
        });
        console.log(`🔒 Event Expired: ${event.title}`);
      }
    }

    // 3. Update dynamic popularity and sentiment models
    await updateAssetsPopularity();
    await updateAssetsSentiment();
  } catch (error) {
    console.error('Error running Market Intelligence Engine tick:', error);
  }
}

/**
 * Updates dynamic popularity scores for all assets based on organic page views,
 * watchlist status, trade counts, and community news listings.
 */
async function updateAssetsPopularity() {
  try {
    const assets = await prisma.asset.findMany();
    const past24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    for (const asset of assets) {
      // Fetch Watchlist Adds (AssetWatch table)
      const watchlistAdds = await prisma.assetWatch.count({ where: { assetId: asset.id } });

      // Fetch Trades in last 24 hours
      const tradeCount = await prisma.trade.count({
        where: { assetId: asset.id, timestamp: { gte: past24h } }
      });

      // Fetch news stories tagged with this asset (NewsAssetTag table)
      const newsCount = await prisma.newsAssetTag.count({ where: { assetId: asset.id } });

      // Query or create popularity record
      let popularity = await prisma.assetPopularity.findUnique({ where: { assetId: asset.id } });
      if (!popularity) {
        popularity = await prisma.assetPopularity.create({
          data: { assetId: asset.id }
        });
      }

      // Simulate subtle organic traffic to mimic active traders
      const simulatedViewsInc = Math.floor(Math.random() * 4) + 1;
      const simulatedSearchesInc = Math.floor(Math.random() * 2) + 1;

      const nextPageViews = popularity.pageViews + simulatedViewsInc;
      const nextSearches = popularity.searchCount + simulatedSearchesInc;

      // active events modifier
      const activeEventsCount = await prisma.marketEvent.count({
        where: { assetId: asset.id, status: MarketEventStatus.ACTIVE }
      });
      const tournamentActivity = activeEventsCount > 0 ? 25.0 : 0.0;

      const popularityScore = Math.min(
        100.0,
        Math.max(
          10.0,
          (nextPageViews * 0.05) +
          (nextSearches * 0.05) +
          (watchlistAdds * 3.0) +
          (tradeCount * 0.5) +
          (newsCount * 2.0) +
          tournamentActivity
        )
      );

      await prisma.assetPopularity.update({
        where: { assetId: asset.id },
        data: {
          pageViews: nextPageViews,
          searchCount: nextSearches,
          watchlistAdds,
          tradeCount,
          newsCount,
          score: parseFloat(popularityScore.toFixed(2))
        }
      });
    }
  } catch (error) {
    console.error('Error updating asset popularity score:', error);
  }
}

/**
 * Recalculates dynamic sentiment index scores (Bullish / Neutral / Bearish)
 * for each asset based on active events, news alerts, and market pressure signals.
 */
async function updateAssetsSentiment() {
  try {
    const assets = await prisma.asset.findMany();

    for (const asset of assets) {
      // 1. Query active events linked directly to this asset (or global events)
      const activeEvents = await prisma.marketEvent.findMany({
        where: {
          status: MarketEventStatus.ACTIVE,
          OR: [{ assetId: asset.id }, { assetId: null }]
        },
        include: { impacts: true }
      });

      let netDemandImpact = 0;
      let netMomentumImpact = 0;

      for (const event of activeEvents) {
        for (const impact of event.impacts) {
          netDemandImpact += impact.demandImpact * impact.currentValueScale;
          netMomentumImpact += impact.momentumImpact * impact.currentValueScale;
        }
      }

      // Incorporate current asset market pressure
      const pressureRecord = await prisma.marketPressure.findUnique({
        where: { assetId: asset.id }
      });
      const assetPressure = pressureRecord ? pressureRecord.buyPressure - pressureRecord.sellPressure : 0.0;

      const combinedSentimentScore = (netDemandImpact * 0.4) + (netMomentumImpact * 0.3) + (assetPressure * 0.3);

      let bullishScore = 0.33;
      let bearishScore = 0.33;

      if (combinedSentimentScore > 0.05) {
        const shift = Math.min(0.5, combinedSentimentScore * 0.8);
        bullishScore = 0.33 + shift;
        bearishScore = Math.max(0.05, 0.33 - shift);
      } else if (combinedSentimentScore < -0.05) {
        const shift = Math.min(0.5, Math.abs(combinedSentimentScore) * 0.8);
        bearishScore = 0.33 + shift;
        bullishScore = Math.max(0.05, 0.33 - shift);
      }

      const neutralScore = Math.max(0.0, 1.0 - bullishScore - bearishScore);

      // Save sentiment
      await prisma.assetSentiment.upsert({
        where: { assetId: asset.id },
        update: {
          bullishScore: parseFloat(bullishScore.toFixed(3)),
          neutralScore: parseFloat(neutralScore.toFixed(3)),
          bearishScore: parseFloat(bearishScore.toFixed(3))
        },
        create: {
          assetId: asset.id,
          bullishScore: parseFloat(bullishScore.toFixed(3)),
          neutralScore: parseFloat(neutralScore.toFixed(3)),
          bearishScore: parseFloat(bearishScore.toFixed(3))
        }
      });
    }
  } catch (error) {
    console.error('Error updating asset sentiment scores:', error);
  }
}
