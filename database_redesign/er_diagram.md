# VStock Database Entity-Relationship Diagram

Use a Markdown viewer that supports [Mermaid.js](https://mermaid.js.org/) to render this diagram visually.

```mermaid
erDiagram
    User ||--|| UserProfile : "userId (1:1)"
    User ||--|| UserSetting : "userId (1:1)"
    User ||--|| UserWallet : "userId (1:1)"
    User ||--o| CommunityReputation : "userId (1:1)"
    User ||--o| BotProfile : "userId (1:1)"
    
    User ||--o{ UserSession : "has (1:N)"
    User ||--o{ UserRefreshToken : "owns (1:N)"
    User ||--o{ UserReferral : "referrer (1:N)"
    User ||--o{ UserReferral : "referee (1:N)"
    User ||--o{ UserAchievement : "earns (1:N)"
    User ||--o{ UserMissionProgress : "advances (1:N)"
    
    User ||--o{ Order : "places (1:N)"
    User ||--o{ Trade : "buyer (1:N)"
    User ||--o{ Trade : "seller (1:N)"
    User ||--o{ Holding : "holds (1:N)"
    User ||--o{ BrokerageFee : "pays (1:N)"
    
    User ||--o{ CommunityClubMember : "member (1:N)"
    User ||--o{ CommunityPost : "publishes (1:N)"
    User ||--o{ CommunityComment : "comments (1:N)"
    User ||--o{ CommunityLike : "likes (1:N)"
    User ||--o{ CommunityBookmark : "saves (1:N)"
    User ||--o{ PredictionVote : "votes (1:N)"
    
    User ||--o{ UserInventory : "owns items (1:N)"
    User ||--o{ StorePurchase : "invoice (1:N)"
    User ||--o{ PremiumPurchase : "subscribes (1:N)"
    User ||--o{ Notification : "alerted (1:N)"
    User ||--o{ NotificationSetting : "manages (1:N)"
    User ||--o{ UserReport : "reporter (1:N)"
    User ||--o{ UserReport : "reported (1:N)"
    
    Asset ||--|| AssetStatistic : "assetId (1:1)"
    Asset ||--|| AssetSentiment : "assetId (1:1)"
    Asset ||--|| AssetPopularity : "assetId (1:1)"
    Asset ||--|| MarketMakerInventory : "assetId (1:1)"
    Asset ||--|| LiquidityPool : "assetId (1:1)"
    Asset ||--|| VolatilityConfig : "assetId (1:1)"
    Asset ||--|| MarketPressure : "assetId (1:1)"
    
    Asset ||--o{ AssetCategoryMapping : "mapped (1:N)"
    AssetCategory ||--o{ AssetCategoryMapping : "contains (1:N)"
    
    Asset ||--o{ AssetPriceHistory : "tick (1:N)"
    Asset ||--o{ AssetOHLC : "candle (1:N)"
    Asset ||--o{ AssetWatch : "watchlist (1:N)"
    Asset ||--o{ Order : "trade book (1:N)"
    Asset ||--o{ Trade : "audit (1:N)"
    Asset ||--o{ Holding : "outstanding (1:N)"
    Asset ||--o{ MomentumHistory : "tracks (1:N)"
    Asset ||--o{ MarketSnapshot : "ws buffer (1:N)"
    Asset ||--o{ CommunityPost : "tags (1:N)"
    Asset ||--o{ NewsAssetTag : "news tag (1:N)"
    Asset ||--o{ MarketEvent : "triggers (1:N)"
    
    Order ||--o{ Trade : "buys (1:N)"
    Order ||--o{ Trade : "sells (1:N)"
    Trade ||--o{ BrokerageFee : "levies (1:N)"
    
    CommunityClub ||--o{ CommunityClubMember : "members list (1:N)"
    CommunityClub ||--o{ CommunityPost : "club posts (1:N)"
    
    PredictionData ||--o{ CommunityPost : "attaches (1:N)"
    PredictionData ||--o{ PredictionVote : "polls (1:N)"
    
    TradeJournalData ||--o{ CommunityPost : "attaches (1:N)"
    PortfolioShareData ||--o{ CommunityPost : "attaches (1:N)"
    PollData ||--o{ CommunityPost : "attaches (1:N)"
    
    CommunityPost ||--o{ CommunityComment : "threads (1:N)"
    CommunityPost ||--o{ CommunityBookmark : "bookmarks (1:N)"
    CommunityComment ||--o{ CommunityComment : "parent (1:N)"
    
    StoreItem ||--o{ UserInventory : "sku list (1:N)"
    StoreItem ||--o{ StorePurchase : "sells (1:N)"
    StoreItem ||--o{ StoreBundleItem : "bundles (1:N)"
    StoreBundle ||--o{ StoreBundleItem : "contains (1:N)"
    
    PremiumPlan ||--o{ PremiumPurchase : "sells (1:N)"
    PremiumPlan ||--o{ PremiumBenefit : "grants (1:N)"
    
    NewsStory ||--o{ NewsCategoryMapping : "tagged (1:N)"
    NewsCategory ||--o{ NewsCategoryMapping : "contains (1:N)"
    NewsStory ||--o{ NewsAssetTag : "affects (1:N)"
    
    MarketEvent ||--o{ MarketEventImpact : "impact levels (1:N)"
    
    BotProfile ||--o{ BotStrategy : "operates (1:N)"
    BotProfile ||--o{ BotPortfolioHistory : "snapshots (1:N)"
```
