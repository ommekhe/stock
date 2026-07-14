# VStock Database Schema Documentation

This document describes every table, enum, constraint, and index within VStock's modular, production-grade PostgreSQL database.

---

## 1. USER MODULE

### `User` Table
* **Purpose**: Core authentication and credential registry.
* **Columns**:
  * `id` (UUID, Primary Key): Unique identifier.
  * `email` (VARCHAR, Unique): Login address.
  * `passwordHash` (VARCHAR): Hashed password.
  * `role` (ENUM: ADMIN, USER, PARTNER): Account privileges.
  * `status` (ENUM: ACTIVE, SUSPENDED, PENDING): Status control.
  * `createdAt`, `updatedAt`: Timestamps.
  * `deletedAt` (TIMESTAMP, Nullable): Soft-delete flag.
* **Relationships**: Profile (1:1), Setting (1:1), Session (1:N), RefreshToken (1:N), Referral (1:N), Wallet (1:1).
* **Indexes**: `idx_user_deleted` (Filtered on role, status where deletedAt is null).
* **Used By**: Authentication flow, middleware authorization, all sub-modules linked to individual actions.
* **Future Expansion**: Support for OAuth providers, SSO keys.

### `UserProfile` Table
* **Purpose**: Public profile information.
* **Columns**:
  * `id` (UUID, PK), `userId` (UUID, Unique FK): References user.
  * `username` (VARCHAR, Unique): Public handle.
  * `avatar` (VARCHAR): URL path to image.
  * `biography` (VARCHAR(500)), `title` (VARCHAR(100)).
  * `level` (INT), `xp` (INT), `rank` (VARCHAR): Gamification metrics.
* **Relationships**: References `User` (1:1).
* **Indexes**: `idx_user_profile_lookup` (userId, username).
* **Used By**: Dashboard UI, community post headers, leaderboards.
* **Future Expansion**: Dynamic achievements frameworks.

### `UserWallet` Table
* **Purpose**: Primary coins balances and financial audit ledger.
* **Columns**:
  * `id` (UUID, PK), `userId` (UUID, Unique FK).
  * `balance` (DOUBLE PRECISION): Available currency.
  * `lockedBalance` (DOUBLE PRECISION): Frozen funds locked in open limit buy bids.
* **Relationships**: References `User` (1:1).
* **Used By**: Order Engine (locks balance on bid creation, releases on fills/cancellation).
* **Future Expansion**: Support for secondary currency balances (e.g. Premium Credits).

---

## 2. MARKET MODULE

### `Asset` Table
* **Purpose**: Gaming asset records traded on the exchange.
* **Columns**:
  * `id` (UUID, PK), `symbol` (VARCHAR(10), Unique): Stock symbol (e.g. VAL, MC).
  * `name` (VARCHAR(100)): Full game title.
  * `outstandingShares` (DOUBLE PRECISION): Total shares float.
  * `publicFloat`, `lockedReserve` (DOUBLE PRECISION).
  * `status` (ENUM: ACTIVE, HALTED, SUSPENDED).
* **Relationships**: AssetStatistic (1:1), Sentiment (1:1), OHLC (1:N), Holdings (1:N).
* **Indexes**: `idx_asset_symbol` (symbol, status where deletedAt is null).
* **Used By**: Order book matcher, Price Discovery, tickers list, news.
* **Future Expansion**: Dividends parameters.

### `AssetOHLC` Table
* **Purpose**: Aggregated candlestick pricing (1m, 5m, 1h, 1d intervals).
* **Columns**:
  * `id` (UUID, PK), `assetId` (UUID, FK).
  * `interval` (ENUM: M1, M5, M15, M30, H1, H4, D1, W1, MN).
  * `open`, `high`, `low`, `close` (DOUBLE PRECISION).
  * `volume` (DOUBLE PRECISION), `tradeCount` (INT), `timestamp` (TIMESTAMP).
* **Relationships**: References `Asset` (1:N).
* **Indexes**: `idx_ohlc_agg` (assetId, interval, timestamp DESC), unique constraints on (assetId, interval, timestamp).
* **Used By**: TradingView charts renderer, market historical APIs.
* **Future Expansion**: Auto-rollup workers.

---

## 3. TRADING MODULE

### `Order` Table
* **Purpose**: Active order books (bids and asks).
* **Columns**:
  * `id` (UUID, PK), `userId` (UUID, FK), `assetId` (UUID, FK).
  * `type` (ENUM: BUY, SELL), `method` (ENUM: MARKET, LIMIT, STOP, STOP_LIMIT).
  * `price`, `stopPrice` (DOUBLE PRECISION).
  * `quantity`, `filledQty` (DOUBLE PRECISION).
  * `status` (ENUM: PENDING, PARTIALLY_FILLED, FILLED, CANCELLED, EXPIRED).
* **Relationships**: References `User` (1:N), `Asset` (1:N), Trades (1:N).
* **Indexes**: `idx_order_matching_queue` (assetId, status, type, price DESC, timestamp ASC).
* **Used By**: Trade Placement API, Order Matching Engine.
* **Future Expansion**: Bracket orders, trailing stops.

### `Trade` Table
* **Purpose**: Audit records of filled trades.
* **Columns**:
  * `id` (UUID, PK), `buyOrderId` (UUID, FK), `sellOrderId` (UUID, FK).
  * `buyerId` (UUID, FK), `sellerId` (UUID, FK), `assetId` (UUID, FK).
  * `price` (DOUBLE PRECISION), `quantity` (DOUBLE PRECISION), `timestamp` (TIMESTAMP).
* **Relationships**: References `Order` (1:N), `Asset` (1:N), `User` (1:N).
* **Indexes**: `idx_trades_ledger` (assetId, timestamp DESC).
* **Used By**: Financial accounting, audit logs, price discovery.
* **Future Expansion**: Clearing house settlements tracking.

---

## 4. MARKET ENGINE MODULE

### `MarketConfig` Table
* **Purpose**: Centralized administration variables for simulation and matching engines.
* **Columns**:
  * `id` (UUID, PK), `name` (VARCHAR).
  * `botsActive` (BOOLEAN): Simulation switch.
  * `botAggressiveness` (DOUBLE PRECISION): Tick frequency speed.
  * `mmActive` (BOOLEAN): Market Maker switch.
  * `mmLiquidityTarget` (DOUBLE PRECISION): Spread threshold width.
  * `isPaused` (BOOLEAN): Master halt switch.

---

## 5. COMMUNITY MODULE

### `CommunityPost` Table
* **Purpose**: Social posts feed records.
* **Columns**:
  * `id` (UUID, PK), `userId` (UUID, FK), `clubId` (UUID, Nullable FK), `assetId` (UUID, Nullable FK).
  * `type` (ENUM: DISCUSSION, PREDICTION, TRADE_JOURNAL, POLL, etc.).
  * `content` (VARCHAR(2000)), `isFlagged` (BOOLEAN).
  * Attachments IDs: `predictionDataId`, `tradeJournalDataId`, `portfolioShareDataId`, `pollDataId`.
* **Relationships**: References `User`, `Club`, `Asset`, custom attachments tables.
* **Indexes**: `idx_community_post_feed` (type, createdAt DESC).

---

## 6. STORE MODULE

### `StoreItem` Table
* **Purpose**: Marketplace cosmetics catalogue (frames, titles, themes).
* **Columns**:
  * `id` (UUID, PK), `sku` (VARCHAR, Unique).
  * `name` (VARCHAR), `description` (VARCHAR), `price` (DOUBLE PRECISION).
  * `type` (ENUM: THEME, FRAME, TITLE, BADGE).
  * `isAvailable` (BOOLEAN).

---

## 7. PREMIUM MODULE

### `PremiumPurchase` Table
* **Purpose**: Subscriptions log.
* **Columns**:
  * `id` (UUID, PK), `userId` (UUID, FK), `planId` (UUID, FK).
  * `startsAt`, `endsAt` (TIMESTAMP), `status` (ENUM: ACTIVE, EXPIRED, CANCELLED).

---

## 8. NEWS & EVENTS MODULE

### `MarketEvent` Table
* **Purpose**: Active shock event cycles driving sentiment indexes.
* **Columns**:
  * `id` (UUID, PK), `title`, `description`.
  * `category` (ENUM: GAME_UPDATE, SERVER_OUTAGE, etc.).
  * `status` (ENUM: UPCOMING, ACTIVE, COOLING_DOWN, EXPIRED).
  * `startTick` (INT), `durationTicks` (INT), `decayRate` (FLOAT).

---

## 9. NOTIFICATION MODULE

### `Notification` Table
* **Purpose**: In-app notifications alerts queue.
* **Columns**:
  * `id` (UUID, PK), `userId` (UUID, FK), `type` (ENUM: PRICE_ALERT, SYSTEM_ALERT, etc.), `title`, `message`, `isRead` (BOOLEAN).

---

## 10. ADMIN MODULE

### `AuditLog` Table
* **Purpose**: Platform-wide transaction security auditing.
* **Columns**:
  * `id` (UUID, PK), `category` (ENUM: FINANCE, TRADING, ACCESS, POLICY), `details` (VARCHAR(1000)), `actorId` (UUID), `ipAddress` (VARCHAR), `timestamp` (TIMESTAMP).

---

## 11. BOT MODULE

### `BotProfile` Table
* **Purpose**: Bot simulation configuration.
* **Columns**:
  * `id` (UUID, PK), `userId` (UUID, Unique FK), `style` (ENUM: CONSERVATIVE, SWING, etc.), `riskScore` (FLOAT), `reactionSpeed` (INT), `isActive` (BOOLEAN).

---

## 12. ANALYTICS MODULE

### `PlatformDailyStats` Table
* **Purpose**: Rolling platform metrics.
* **Columns**:
  * `id` (UUID, PK), `totalVolumeTraded` (DOUBLE PRECISION), `totalTradesCount` (INT), `totalBrokerageCollected` (DOUBLE PRECISION), `newUsersCount` (INT), `activeUsersCount` (INT), `timestamp` (TIMESTAMP).
