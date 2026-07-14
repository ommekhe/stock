import { PrismaClient, Asset, NewsImpact } from '@prisma/client';

const prisma = new PrismaClient();

const positiveEvents = [
  { title: "{name} Hits Concurrent Player Record!", content: "Viewership and player logs show massive surge following the latest seasonal patch. Communities are praising the new content.", score: 0.8 },
  { title: "Esports Arena Sold Out for {name} Finals", content: "Fans have bought all tickets in under 5 minutes. Sponsors predict this will be the most viewed tournament in history.", score: 0.75 },
  { title: "Popular Creators Praise Latest Update of {name}", content: "Top streamers are streaming {name} non-stop, citing balanced gameplay and highly engaging loop adjustments.", score: 0.6 },
  { title: "{name} Announces Major Sponsorship with Gaming Giants", content: "A new multi-million dollar sponsor has partnered to boost the competitive league, driving massive organic interest.", score: 0.7 }
];

const negativeEvents = [
  { title: "{name} Servers Experience Major Outages", content: "Players complain about disconnection issues and login errors during peak hours. Developers are scrambling to deploy a hotfix.", score: -0.8 },
  { title: "Controversy Sparks Over {name} Balance Changes", content: "Professional players are voicing extreme frustration over the new meta, calling it slow and uncompetitive.", score: -0.65 },
  { title: "{name} Viewership Drops on Major Streaming Services", content: "Twitch and YouTube stats show a sharp decline in hours watched this week, signaling potential trend fatigue.", score: -0.5 },
  { title: "Developers Delay Highly Anticipated Update for {name}", content: "The roadmap update has been pushed back by three months, leaving the community disappointed.", score: -0.7 }
];

const neutralEvents = [
  { title: "Developers of {name} Release Minor Quality-of-Life Hotfix", content: "The patch resolves minor UI display issues and optimizes local audio buffers. No gameplay changes were introduced.", score: 0.0 },
  { title: "Weekly Statistics for {name} Remain Steady", content: "Consistent engagement ranks {name} in the top tier as expected, displaying standard weekly player volatility.", score: 0.05 }
];

/**
 * Helper to update the AssetSentiment table based on news sentiment score.
 */
async function updateSentimentInDb(tx: any, assetId: string, score: number) {
  const bullish = score > 0 ? score : 0.0;
  const bearish = score < 0 ? Math.abs(score) : 0.0;
  const neutral = 1.0 - (bullish + bearish);

  await tx.assetSentiment.upsert({
    where: { assetId },
    update: {
      bullishScore: bullish,
      bearishScore: bearish,
      neutralScore: neutral
    },
    create: {
      assetId,
      bullishScore: bullish,
      bearishScore: bearish,
      neutralScore: neutral
    }
  });
}

/**
 * Triggers a random news headline event for an asset and updates news sentiment.
 */
export async function triggerRandomEvent(asset: Asset): Promise<any> {
  const roll = Math.random();
  let selected;

  if (roll < 0.4) {
    selected = positiveEvents[Math.floor(Math.random() * positiveEvents.length)];
  } else if (roll < 0.8) {
    selected = negativeEvents[Math.floor(Math.random() * negativeEvents.length)];
  } else {
    selected = neutralEvents[Math.floor(Math.random() * neutralEvents.length)];
  }

  const title = selected.title.replace(/{name}/g, asset.name);
  const content = selected.content.replace(/{name}/g, asset.name);
  const impact = selected.score > 0.05 ? NewsImpact.POSITIVE : selected.score < -0.05 ? NewsImpact.NEGATIVE : NewsImpact.NEUTRAL;

  return await prisma.$transaction(async (tx) => {
    // Create news record
    const news = await tx.newsStory.create({
      data: {
        title,
        content,
        impact,
        sentimentScore: selected.score,
        source: 'VStock Event Engine'
      }
    });

    // Tag the news story to the asset
    await tx.newsAssetTag.create({
      data: {
        newsId: news.id,
        assetId: asset.id
      }
    });

    // Update the asset sentiment ratio
    await updateSentimentInDb(tx, asset.id, selected.score);

    return news;
  });
}

/**
 * Injects a manual event for an asset.
 */
export async function injectManualEvent(
  assetId: string,
  title: string,
  content: string,
  sentiment: number
): Promise<any> {
  const impact = sentiment > 0.05 ? NewsImpact.POSITIVE : sentiment < -0.05 ? NewsImpact.NEGATIVE : NewsImpact.NEUTRAL;

  return await prisma.$transaction(async (tx) => {
    const news = await tx.newsStory.create({
      data: {
        title,
        content,
        impact,
        sentimentScore: sentiment,
        source: 'Admin Injection'
      }
    });

    await tx.newsAssetTag.create({
      data: {
        newsId: news.id,
        assetId
      }
    });

    await updateSentimentInDb(tx, assetId, sentiment);

    return news;
  });
}
