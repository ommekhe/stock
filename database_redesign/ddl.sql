-- ======================================================
-- VSTOCK REDESIGNED POSTGRESQL DDL
-- ======================================================

-- 1. CUSTOM ENUMS DEFINITIONS
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'USER', 'PARTNER');
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'PENDING');
CREATE TYPE "AssetStatus" AS ENUM ('ACTIVE', 'HALTED', 'SUSPENDED');
CREATE TYPE "AssetType" AS ENUM ('GAME', 'CRITICAL');
CREATE TYPE "OHLCInterval" AS ENUM ('M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1', 'MN');
CREATE TYPE "OrderType" AS ENUM ('BUY', 'SELL');
CREATE TYPE "OrderMethod" AS ENUM ('MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT');
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'PARTIALLY_FILLED', 'FILLED', 'CANCELLED', 'EXPIRED');
CREATE TYPE "ClubRole" AS ENUM ('OWNER', 'MODERATOR', 'MEMBER');
CREATE TYPE "PostType" AS ENUM ('DISCUSSION', 'PREDICTION', 'TRADE_JOURNAL', 'PORTFOLIO_UPDATE', 'POLL', 'GUIDE', 'MARKET_ALERT');
CREATE TYPE "LikeTargetType" AS ENUM ('POST', 'COMMENT');
CREATE TYPE "FollowTargetType" AS ENUM ('TRADER', 'ASSET', 'CLUB');
CREATE TYPE "StoreItemType" AS ENUM ('THEME', 'FRAME', 'TITLE', 'BADGE');
CREATE TYPE "PremiumStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'CANCELLED');
CREATE TYPE "PremiumBenefitType" AS ENUM ('FEE_DISCOUNT', 'EXCLUSIVE_BADGE', 'MORE_WATCHLISTS');
CREATE TYPE "NewsImpact" AS ENUM ('POSITIVE', 'NEUTRAL', 'NEGATIVE');
CREATE TYPE "MarketEventCategory" AS ENUM (
  'GAME_UPDATE', 'PATCH_NOTES', 'TOURNAMENT', 'ESPORTS_VICTORY', 'SEASON_LAUNCH', 
  'PLAYER_COUNT_INCREASE', 'PLAYER_COUNT_DECREASE', 'MAJOR_BUG', 'SERVER_OUTAGE', 
  'CONTENT_CREATOR_PROMOTION', 'NEGATIVE_COMMUNITY_REACTION', 'NEW_DLC', 'COLLABORATION', 
  'ANNIVERSARY_EVENT', 'MOVIE_RELEASE', 'GAME_DELAY', 'GAME_SHUTDOWN_RUMOUR', 'ADMIN_EVENT'
);
CREATE TYPE "MarketEventStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'COOLING_DOWN', 'EXPIRED');
CREATE TYPE "NotificationType" AS ENUM ('PRICE_ALERT', 'SYSTEM_ALERT', 'SOCIAL_ALERT', 'TRANSACTION_ALERT');
CREATE TYPE "AuditCategory" AS ENUM ('FINANCE', 'TRADING', 'ACCESS', 'POLICY');
CREATE TYPE "ReportStatus" AS ENUM ('PENDING', 'RESOLVED', 'DISMISSED');
CREATE TYPE "BotStrategyStyle" AS ENUM ('CONSERVATIVE', 'SWING', 'DAY_TRADER', 'SCALPER', 'MOMENTUM', 'NEWS', 'VALUE', 'WHALE');
CREATE TYPE "LeaderboardCategory" AS ENUM ('REPUTATION', 'PERFORMANCE', 'WEALTH');

-- ======================================================
-- 2. USER MODULE TABLES
-- ======================================================

CREATE TABLE "User" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    "passwordHash" VARCHAR(255) NOT NULL,
    role "UserRole" NOT NULL DEFAULT 'USER',
    status "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "deletedAt" TIMESTAMP
);

CREATE TABLE "UserProfile" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID UNIQUE NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    username VARCHAR(100) UNIQUE NOT NULL,
    avatar VARCHAR(255) NOT NULL DEFAULT '/avatars/default.png',
    biography VARCHAR(500),
    title VARCHAR(100),
    level INTEGER NOT NULL DEFAULT 1 CHECK (level > 0),
    xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
    rank VARCHAR(100) NOT NULL DEFAULT 'Bronze V',
    "frameId" VARCHAR(100) NOT NULL DEFAULT 'default',
    "isPremium" BOOLEAN NOT NULL DEFAULT FALSE,
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "UserSetting" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID UNIQUE NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    theme VARCHAR(50) NOT NULL DEFAULT 'dark',
    locale VARCHAR(20) NOT NULL DEFAULT 'en-IN',
    "emailNotificationsEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "pushNotificationsEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "UserSession" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "ipAddress" VARCHAR(45),
    "userAgent" VARCHAR(255),
    "expiresAt" TIMESTAMP NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "UserRefreshToken" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    token TEXT UNIQUE NOT NULL,
    "expiresAt" TIMESTAMP NOT NULL,
    "revokedAt" TIMESTAMP,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "UserReferral" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "referrerId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "refereeId" UUID UNIQUE NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    "rewardGiven" BOOLEAN NOT NULL DEFAULT FALSE,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "UserWallet" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID UNIQUE NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    balance DOUBLE PRECISION NOT NULL DEFAULT 499.0 CHECK (balance >= 0.0),
    "lockedBalance" DOUBLE PRECISION NOT NULL DEFAULT 0.0 CHECK ("lockedBalance" >= 0.0),
    currency VARCHAR(10) NOT NULL DEFAULT 'VC',
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "UserAchievement" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "achievementId" VARCHAR(100) NOT NULL,
    "claimedAt" TIMESTAMP,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_user_achievement UNIQUE ("userId", "achievementId")
);

CREATE TABLE "UserMissionProgress" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "missionId" VARCHAR(100) NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0),
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_user_mission UNIQUE ("userId", "missionId")
);

-- ======================================================
-- 3. MARKET MODULE TABLES
-- ======================================================

CREATE TABLE "Asset" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    symbol VARCHAR(10) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    type "AssetType" NOT NULL DEFAULT 'GAME',
    "outstandingShares" DOUBLE PRECISION NOT NULL CHECK ("outstandingShares" > 0),
    "publicFloat" DOUBLE PRECISION NOT NULL CHECK ("publicFloat" >= 0),
    "lockedReserve" DOUBLE PRECISION NOT NULL CHECK ("lockedReserve" >= 0),
    status "AssetStatus" NOT NULL DEFAULT 'ACTIVE',
    "logoUrl" VARCHAR(255),
    description VARCHAR(500),
    "currentPrice" DOUBLE PRECISION NOT NULL DEFAULT 100.0 CHECK ("currentPrice" >= 0.0),
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "deletedAt" TIMESTAMP
);

CREATE TABLE "AssetCategory" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) UNIQUE NOT NULL,
    description VARCHAR(255),
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "AssetCategoryMapping" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "categoryId" UUID NOT NULL REFERENCES "AssetCategory"(id) ON DELETE CASCADE,
    CONSTRAINT unique_asset_category UNIQUE ("assetId", "categoryId")
);

CREATE TABLE "AssetStatistic" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID UNIQUE NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "currentPrice" DOUBLE PRECISION NOT NULL CHECK ("currentPrice" >= 0.0),
    "openPrice" DOUBLE PRECISION NOT NULL CHECK ("openPrice" >= 0.0),
    "highPrice" DOUBLE PRECISION NOT NULL CHECK ("highPrice" >= 0.0),
    "lowPrice" DOUBLE PRECISION NOT NULL CHECK ("lowPrice" >= 0.0),
    "previousClose" DOUBLE PRECISION NOT NULL CHECK ("previousClose" >= 0.0),
    "volume24h" DOUBLE PRECISION NOT NULL DEFAULT 0.0 CHECK ("volume24h" >= 0.0),
    "marketCap" DOUBLE PRECISION NOT NULL CHECK ("marketCap" >= 0.0),
    "dailyChange" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    volatility DOUBLE PRECISION NOT NULL DEFAULT 0.1 CHECK (volatility >= 0.0),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "AssetPriceHistory" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    price DOUBLE PRECISION NOT NULL CHECK (price >= 0.0),
    volume DOUBLE PRECISION NOT NULL CHECK (volume >= 0.0),
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "AssetOHLC" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    interval "OHLCInterval" NOT NULL,
    open DOUBLE PRECISION NOT NULL,
    high DOUBLE PRECISION NOT NULL,
    low DOUBLE PRECISION NOT NULL,
    close DOUBLE PRECISION NOT NULL,
    volume DOUBLE PRECISION NOT NULL CHECK (volume >= 0.0),
    "tradeCount" INTEGER NOT NULL DEFAULT 0 CHECK ("tradeCount" >= 0),
    timestamp TIMESTAMP NOT NULL,
    CONSTRAINT unique_asset_ohlc_timestamp UNIQUE ("assetId", interval, timestamp)
);

CREATE TABLE "AssetWatch" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "assetId" UUID NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_user_asset_watch UNIQUE ("userId", "assetId")
);

CREATE TABLE "AssetSentiment" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID UNIQUE NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "bullishScore" DOUBLE PRECISION NOT NULL DEFAULT 0.0 CHECK ("bullishScore" >= 0.0),
    "neutralScore" DOUBLE PRECISION NOT NULL DEFAULT 1.0 CHECK ("neutralScore" >= 0.0),
    "bearishScore" DOUBLE PRECISION NOT NULL DEFAULT 0.0 CHECK ("bearishScore" >= 0.0),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "AssetPopularity" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID UNIQUE NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "pageViews" INTEGER NOT NULL DEFAULT 0 CHECK ("pageViews" >= 0),
    "searchCount" INTEGER NOT NULL DEFAULT 0 CHECK ("searchCount" >= 0),
    "watchlistAdds" INTEGER NOT NULL DEFAULT 0 CHECK ("watchlistAdds" >= 0),
    "tradeCount" INTEGER NOT NULL DEFAULT 0 CHECK ("tradeCount" >= 0),
    "newsCount" INTEGER NOT NULL DEFAULT 0 CHECK ("newsCount" >= 0),
    score DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ======================================================
-- 4. TRADING MODULE TABLES
-- ======================================================

CREATE TABLE "Order" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "assetId" UUID NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    type "OrderType" NOT NULL,
    method "OrderMethod" NOT NULL,
    price DOUBLE PRECISION CHECK (price >= 0.0),
    "stopPrice" DOUBLE PRECISION CHECK ("stopPrice" >= 0.0),
    quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0.0),
    "filledQty" DOUBLE PRECISION NOT NULL DEFAULT 0.0 CHECK ("filledQty" >= 0.0),
    status "OrderStatus" NOT NULL DEFAULT 'PENDING',
    timestamp TIMESTAMP NOT NULL DEFAULT NOW(),
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "Trade" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "buyOrderId" UUID NOT NULL REFERENCES "Order"(id) ON DELETE CASCADE,
    "sellOrderId" UUID NOT NULL REFERENCES "Order"(id) ON DELETE CASCADE,
    "assetId" UUID NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "buyerId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "sellerId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    price DOUBLE PRECISION NOT NULL CHECK (price >= 0.0),
    quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0.0),
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "Holding" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "assetId" UUID NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    quantity DOUBLE PRECISION NOT NULL CHECK (quantity >= 0.0),
    "averagePrice" DOUBLE PRECISION NOT NULL CHECK ("averagePrice" >= 0.0),
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_user_holding UNIQUE ("userId", "assetId")
);

CREATE TABLE "PortfolioSnapshot" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "totalAssetValue" DOUBLE PRECISION NOT NULL,
    "cashBalance" DOUBLE PRECISION NOT NULL,
    "totalNetWorth" DOUBLE PRECISION NOT NULL,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "BrokerageFee" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "tradeId" UUID NOT NULL REFERENCES "Trade"(id) ON DELETE CASCADE,
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "feeAmount" DOUBLE PRECISION NOT NULL CHECK ("feeAmount" >= 0.0),
    "percentageRate" DOUBLE PRECISION NOT NULL DEFAULT 0.002,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ======================================================
-- 5. MARKET ENGINE MODULE TABLES
-- ======================================================

CREATE TABLE "MarketConfig" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL DEFAULT 'System Configuration',
    "botsActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "botAggressiveness" DOUBLE PRECISION NOT NULL DEFAULT 0.5 CHECK ("botAggressiveness" BETWEEN 0.0 AND 1.0),
    "mmActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "mmLiquidityTarget" DOUBLE PRECISION NOT NULL DEFAULT 0.05 CHECK ("mmLiquidityTarget" > 0.0),
    "isPaused" BOOLEAN NOT NULL DEFAULT FALSE,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "MarketMakerInventory" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID UNIQUE NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "totalSharesOwned" DOUBLE PRECISION NOT NULL CHECK ("totalSharesOwned" >= 0.0),
    "lockedShares" DOUBLE PRECISION NOT NULL DEFAULT 0.0 CHECK ("lockedShares" >= 0.0),
    "availableShares" DOUBLE PRECISION NOT NULL CHECK ("availableShares" >= 0.0),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "LiquidityPool" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID UNIQUE NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "cashReserve" DOUBLE PRECISION NOT NULL CHECK ("cashReserve" >= 0.0),
    "tokenReserve" DOUBLE PRECISION NOT NULL CHECK ("tokenReserve" >= 0.0),
    "targetSpread" DOUBLE PRECISION NOT NULL DEFAULT 0.05 CHECK ("targetSpread" > 0.0),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "VolatilityConfig" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID UNIQUE NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "maxPriceStep" DOUBLE PRECISION NOT NULL DEFAULT 0.02,
    "haltThreshold" DOUBLE PRECISION NOT NULL DEFAULT 0.15,
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "MarketPressure" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID UNIQUE NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "buyPressure" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "sellPressure" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "imbalancePercent" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "MomentumHistory" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "momentumScore" DOUBLE PRECISION NOT NULL,
    "intervalMins" INTEGER NOT NULL DEFAULT 5,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "MarketSnapshot" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assetId" UUID NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    "bidPrice" DOUBLE PRECISION NOT NULL,
    "askPrice" DOUBLE PRECISION NOT NULL,
    "lastTradePrice" DOUBLE PRECISION NOT NULL,
    "bidDepth" DOUBLE PRECISION NOT NULL,
    "askDepth" DOUBLE PRECISION NOT NULL,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ======================================================
-- 6. COMMUNITY MODULE TABLES
-- ======================================================

CREATE TABLE "CommunityClub" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) UNIQUE NOT NULL,
    description VARCHAR(500) NOT NULL,
    "avatarUrl" VARCHAR(255),
    "ownerId" UUID NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "deletedAt" TIMESTAMP
);

CREATE TABLE "CommunityClubMember" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "clubId" UUID NOT NULL REFERENCES "CommunityClub"(id) ON DELETE CASCADE,
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    role "ClubRole" NOT NULL DEFAULT 'MEMBER',
    "joinedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_club_membership UNIQUE ("clubId", "userId")
);

CREATE TABLE "PredictionData" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    direction VARCHAR(15) NOT NULL,
    "targetPrice" DOUBLE PRECISION NOT NULL,
    "durationDays" INTEGER NOT NULL DEFAULT 7,
    confidence INTEGER NOT NULL DEFAULT 80,
    "isResolved" BOOLEAN NOT NULL DEFAULT FALSE,
    "isCorrect" BOOLEAN,
    "targetDate" TIMESTAMP NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "TradeJournalData" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action VARCHAR(10) NOT NULL,
    quantity DOUBLE PRECISION NOT NULL,
    price DOUBLE PRECISION NOT NULL,
    reason VARCHAR(255) NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "PortfolioShareData" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "totalValue" DOUBLE PRECISION NOT NULL,
    "weeklyReturn" DOUBLE PRECISION NOT NULL,
    "topHoldingSymbol" VARCHAR(10) NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "PollData" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question VARCHAR(255) NOT NULL,
    options VARCHAR(1000) NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "CommunityPost" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "clubId" UUID REFERENCES "CommunityClub"(id) ON DELETE SET NULL,
    "assetId" UUID REFERENCES "Asset"(id) ON DELETE SET NULL,
    type "PostType" NOT NULL DEFAULT 'DISCUSSION',
    title VARCHAR(150),
    content VARCHAR(2000) NOT NULL,
    "isFlagged" BOOLEAN NOT NULL DEFAULT FALSE,
    "flagReason" VARCHAR(255),
    "predictionDataId" UUID REFERENCES "PredictionData"(id) ON DELETE CASCADE,
    "tradeJournalDataId" UUID REFERENCES "TradeJournalData"(id) ON DELETE CASCADE,
    "portfolioShareDataId" UUID REFERENCES "PortfolioShareData"(id) ON DELETE CASCADE,
    "pollDataId" UUID REFERENCES "PollData"(id) ON DELETE CASCADE,
    "reputationEarned" INTEGER NOT NULL DEFAULT 2,
    "likesCount" INTEGER NOT NULL DEFAULT 0,
    "commentsCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "deletedAt" TIMESTAMP
);

CREATE TABLE "PredictionVote" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "predictionId" UUID NOT NULL REFERENCES "PredictionData"(id) ON DELETE CASCADE,
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    vote VARCHAR(15) NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_prediction_vote UNIQUE ("predictionId", "userId")
);

CREATE TABLE "CommunityComment" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "postId" UUID NOT NULL REFERENCES "CommunityPost"(id) ON DELETE CASCADE,
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "parentId" UUID REFERENCES "CommunityComment"(id) ON DELETE CASCADE,
    content VARCHAR(1000) NOT NULL,
    "isPinned" BOOLEAN NOT NULL DEFAULT FALSE,
    "isFlagged" BOOLEAN NOT NULL DEFAULT FALSE,
    "likesCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "deletedAt" TIMESTAMP
);

CREATE TABLE "CommunityLike" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "targetId" UUID NOT NULL,
    "targetType" "LikeTargetType" NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_community_like UNIQUE ("userId", "targetId", "targetType")
);

CREATE TABLE "CommunityBookmark" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "postId" UUID NOT NULL REFERENCES "CommunityPost"(id) ON DELETE CASCADE,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_user_bookmark UNIQUE ("userId", "postId")
);

CREATE TABLE "CommunityFollow" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "followerId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "targetId" UUID NOT NULL,
    "targetType" "FollowTargetType" NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_follow_link UNIQUE ("followerId", "targetId", "targetType")
);

CREATE TABLE "CommunityReputation" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID UNIQUE NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    score INTEGER NOT NULL DEFAULT 100,
    "helpfulPostsCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ======================================================
-- 7. STORE MODULE TABLES
-- ======================================================

CREATE TABLE "StoreItem" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(255) NOT NULL,
    price DOUBLE PRECISION NOT NULL CHECK (price >= 0.0),
    type "StoreItemType" NOT NULL,
    "itemAssetUrl" VARCHAR(255),
    "isAvailable" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "UserInventory" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "storeItemId" UUID NOT NULL REFERENCES "StoreItem"(id) ON DELETE CASCADE,
    "isEquipped" BOOLEAN NOT NULL DEFAULT FALSE,
    "unlockedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_user_inventory UNIQUE ("userId", "storeItemId")
);

CREATE TABLE "StorePurchase" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "storeItemId" UUID NOT NULL REFERENCES "StoreItem"(id) ON DELETE CASCADE,
    "transactionId" VARCHAR(100) UNIQUE NOT NULL,
    "pricePaid" DOUBLE PRECISION NOT NULL CHECK ("pricePaid" >= 0.0),
    "purchasedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "StoreBundle" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) UNIQUE NOT NULL,
    description VARCHAR(255) NOT NULL,
    price DOUBLE PRECISION NOT NULL CHECK (price >= 0.0),
    "isAvailable" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "StoreBundleItem" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "bundleId" UUID NOT NULL REFERENCES "StoreBundle"(id) ON DELETE CASCADE,
    "storeItemId" UUID NOT NULL REFERENCES "StoreItem"(id) ON DELETE CASCADE,
    CONSTRAINT unique_bundle_item UNIQUE ("bundleId", "storeItemId")
);

-- ======================================================
-- 8. PREMIUM MODULE TABLES
-- ======================================================

CREATE TABLE "PremiumPlan" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) UNIQUE NOT NULL,
    "durationDays" INTEGER NOT NULL DEFAULT 30,
    price DOUBLE PRECISION NOT NULL CHECK (price >= 0.0),
    description VARCHAR(255) NOT NULL,
    "isAvailable" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "PremiumPurchase" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "planId" UUID NOT NULL REFERENCES "PremiumPlan"(id) ON DELETE CASCADE,
    "amountPaid" DOUBLE PRECISION NOT NULL,
    "startsAt" TIMESTAMP NOT NULL,
    "endsAt" TIMESTAMP NOT NULL,
    "autoRenew" BOOLEAN NOT NULL DEFAULT TRUE,
    status "PremiumStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "PremiumBenefit" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "planId" UUID NOT NULL REFERENCES "PremiumPlan"(id) ON DELETE CASCADE,
    type "PremiumBenefitType" NOT NULL,
    value VARCHAR(100) NOT NULL,
    description VARCHAR(255) NOT NULL
);

-- ======================================================
-- 9. NEWS & EVENTS MODULE TABLES
-- ======================================================

CREATE TABLE "NewsStory" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(150) NOT NULL,
    content VARCHAR(2000) NOT NULL,
    impact "NewsImpact" NOT NULL DEFAULT 'NEUTRAL',
    "sentimentScore" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    url VARCHAR(255),
    source VARCHAR(50) NOT NULL DEFAULT 'VStock Bureau',
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "NewsCategory" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) UNIQUE NOT NULL,
    description VARCHAR(255)
);

CREATE TABLE "NewsCategoryMapping" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "newsId" UUID NOT NULL REFERENCES "NewsStory"(id) ON DELETE CASCADE,
    "categoryId" UUID NOT NULL REFERENCES "NewsCategory"(id) ON DELETE CASCADE,
    CONSTRAINT unique_news_category UNIQUE ("newsId", "categoryId")
);

CREATE TABLE "NewsAssetTag" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "newsId" UUID NOT NULL REFERENCES "NewsStory"(id) ON DELETE CASCADE,
    "assetId" UUID NOT NULL REFERENCES "Asset"(id) ON DELETE CASCADE,
    CONSTRAINT unique_news_asset_tag UNIQUE ("newsId", "assetId")
);

CREATE TABLE "MarketEvent" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(150) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    category "MarketEventCategory" NOT NULL,
    impact VARCHAR(15) NOT NULL DEFAULT 'MEDIUM',
    "impactLevel" VARCHAR(15),
    status "MarketEventStatus" NOT NULL DEFAULT 'ACTIVE',
    "startTick" INTEGER NOT NULL,
    "durationTicks" INTEGER NOT NULL,
    "decayRate" DOUBLE PRECISION NOT NULL DEFAULT 0.05,
    "assetId" UUID REFERENCES "Asset"(id) ON DELETE SET NULL,
    "startTime" TIMESTAMP,
    "endTime" TIMESTAMP,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "MarketEventImpact" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "marketEventId" UUID NOT NULL REFERENCES "MarketEvent"(id) ON DELETE CASCADE,
    "demandImpact" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "supplyImpact" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "momentumImpact" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "volatilityImpact" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "liquidityImpact" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "currentValueScale" DOUBLE PRECISION NOT NULL DEFAULT 1.0
);

-- ======================================================
-- 10. NOTIFICATION MODULE TABLES
-- ======================================================

CREATE TABLE "Notification" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    type "NotificationType" NOT NULL,
    title VARCHAR(100) NOT NULL,
    message VARCHAR(500) NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT FALSE,
    "linkUrl" VARCHAR(255),
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "NotificationSetting" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    type "NotificationType" NOT NULL,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "pushEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "inAppEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT unique_user_notification_setting UNIQUE ("userId", type)
);

-- ======================================================
-- 11. ADMIN MODULE TABLES
-- ======================================================

CREATE TABLE "AdminLog" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "adminId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    action VARCHAR(100) NOT NULL,
    "targetId" VARCHAR(100),
    "ipAddress" VARCHAR(45),
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "AuditLog" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category "AuditCategory" NOT NULL,
    details VARCHAR(1000) NOT NULL,
    "actorId" UUID NOT NULL,
    "ipAddress" VARCHAR(45),
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "UserReport" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "reporterId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "reportedId" UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    "targetId" UUID NOT NULL,
    "targetType" VARCHAR(30) NOT NULL,
    reason VARCHAR(255) NOT NULL,
    status "ReportStatus" NOT NULL DEFAULT 'PENDING',
    details VARCHAR(1000),
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ======================================================
-- 12. BOT MODULE TABLES
-- ======================================================

CREATE TABLE "BotProfile" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID UNIQUE NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    style "BotStrategyStyle" NOT NULL,
    "riskScore" DOUBLE PRECISION NOT NULL DEFAULT 0.3,
    "reactionSpeed" INTEGER NOT NULL DEFAULT 120,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "BotStrategy" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "botProfileId" UUID NOT NULL REFERENCES "BotProfile"(id) ON DELETE CASCADE,
    "indicatorName" VARCHAR(50) NOT NULL,
    "thresholdVal" DOUBLE PRECISION NOT NULL,
    "logicOperator" VARCHAR(5) NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "BotPortfolioHistory" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "botProfileId" UUID NOT NULL REFERENCES "BotProfile"(id) ON DELETE CASCADE,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW(),
    "totalNetWorth" DOUBLE PRECISION NOT NULL,
    "cashBalance" DOUBLE PRECISION NOT NULL,
    "holdingsValue" DOUBLE PRECISION NOT NULL
);

-- ======================================================
-- 13. ANALYTICS MODULE TABLES
-- ======================================================

CREATE TABLE "PlatformDailyStats" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "totalVolumeTraded" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "totalTradesCount" INTEGER NOT NULL DEFAULT 0,
    "totalBrokerageCollected" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "newUsersCount" INTEGER NOT NULL DEFAULT 0,
    "activeUsersCount" INTEGER NOT NULL DEFAULT 0,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "LeaderboardSnapshot" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rank INTEGER NOT NULL,
    "userId" UUID NOT NULL,
    score DOUBLE PRECISION NOT NULL,
    category "LeaderboardCategory" NOT NULL,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ======================================================
-- 14. EXPLICIT PERFORMANCE INDEXES (NON-PK / NON-FK MULTIPLEX)
-- ======================================================
CREATE INDEX idx_user_deleted ON "User"(role, status) WHERE "deletedAt" IS NULL;
CREATE INDEX idx_user_profile_lookup ON "UserProfile"("userId", username);
CREATE INDEX idx_asset_symbol ON "Asset"(symbol, status) WHERE "deletedAt" IS NULL;
CREATE INDEX idx_price_history_query ON "AssetPriceHistory"("assetId", timestamp DESC);
CREATE INDEX idx_ohlc_agg ON "AssetOHLC"("assetId", interval, timestamp DESC);
CREATE INDEX idx_order_matching_queue ON "Order"("assetId", status, type, price DESC, timestamp ASC);
CREATE INDEX idx_trades_ledger ON "Trade"("assetId", timestamp DESC);
CREATE INDEX idx_holdings_user ON "Holding"("userId");
CREATE INDEX idx_snapshots_lookup ON "PortfolioSnapshot"("userId", timestamp DESC);
CREATE INDEX idx_community_post_feed ON "CommunityPost"(type, "createdAt" DESC) WHERE "deletedAt" IS NULL;
CREATE INDEX idx_comments_parent ON "CommunityComment"("postId", "parentId") WHERE "deletedAt" IS NULL;
CREATE INDEX idx_likes_search ON "CommunityLike"("targetId", "targetType");
CREATE INDEX idx_bot_ticks ON "BotProfile"("isActive", "reactionSpeed");
CREATE INDEX idx_daily_stats_time ON "PlatformDailyStats"(timestamp DESC);
CREATE INDEX idx_leaderboard_category ON "LeaderboardSnapshot"(category, timestamp DESC);
