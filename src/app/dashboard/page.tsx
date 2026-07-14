'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { 
  TrendingUp, 
  ArrowUpRight, 
  ArrowDownRight, 
  Coins, 
  Flame, 
  Clock, 
  MessageSquare, 
  ThumbsUp, 
  UserPlus, 
  Compass, 
  UserCheck, 
  ShieldAlert,
  ChevronRight,
  Send,
  Trophy,
  CheckCircle,
  Plus,
  Info,
  Calendar,
  Download,
  Star
} from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import CommunityHub from '@/components/CommunityHub';
import Ticker from '@/components/Ticker';
import VCoinsIcon from '@/components/VCoinsIcon';
import { XpPopup, LevelUpModal, XpPopupEvent } from '@/components/XpPopup';
import { ProgressionCenter } from '@/components/ProgressionCenter';
import dynamic from 'next/dynamic';


const TradingViewChart = dynamic(() => import('@/components/TradingViewChart'), {
  ssr: false,
  loading: () => <div style={{ height: '380px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>Loading interactive charts...</div>
});

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [assets, setAssets] = useState<any[]>([]);
  const [news, setNews] = useState<any[]>([]);
  const [activeCategory, setActiveCategory] = useState('ALL');
  
  // Timeframe selection (1H, 1D, 1W, 1M, 3M, 1Y, ALL)
  const [chartTimeframe, setChartTimeframe] = useState('1M');
  const [chartInterval, setChartInterval] = useState('1m');

  // Selected Asset (Market View)
  const [selectedAsset, setSelectedAsset] = useState<any>(null);
  const [chartCandles, setChartCandles] = useState<any[]>([]);
  const [chartVolume, setChartVolume] = useState<any[]>([]);
  const [assetNews, setAssetNews] = useState<any[]>([]);
  const [assetEvents, setAssetEvents] = useState<any[]>([]);
  
  // Trade Widget State
  const [orderType, setOrderType] = useState<'BUY' | 'SELL'>('BUY');
  const [orderMethod, setOrderMethod] = useState<'MARKET' | 'LIMIT' | 'STOP' | 'STOP_LIMIT'>('MARKET');
  const [tradeQty, setTradeQty] = useState<number>(1);
  const [tradeError, setTradeError] = useState('');
  const [tradeSuccess, setTradeSuccess] = useState('');
  const [tradeLoading, setTradeLoading] = useState(false);

  // Advanced order book states
  const [orderBookBids, setOrderBookBids] = useState<any[]>([]);
  const [orderBookAsks, setOrderBookAsks] = useState<any[]>([]);
  const [userOrders, setUserOrders] = useState<any[]>([]);
  const [limitPrice, setLimitPrice] = useState<string>('');
  const [stopPrice, setStopPrice] = useState<string>('');

  // Predictions State
  const [predAssetId, setPredAssetId] = useState('');
  const [predType, setPredType] = useState<'RISE' | 'FALL'>('RISE');
  const [predMins, setPredMins] = useState('5');
  const [predictions, setPredictions] = useState<any[]>([]);

  // Portfolio History States
  const [portfolioChartRange, setPortfolioChartRange] = useState<string>('1W');
  const [portfolioHistory, setPortfolioHistory] = useState<any[]>([]);

  const loadPortfolioHistory = async (range: string) => {
    try {
      const rangeMap: Record<string, string> = {
        '1D': '1d',
        '1W': '1w',
        '1M': '1m',
        '3M': '3m',
        'ALL': 'all',
        '1Y': 'all'
      };
      const apiRange = rangeMap[range] || '1w';
      const res = await fetch(`/api/portfolio/history?range=${apiRange}`);
      if (res.ok) {
        const data = await res.json();
        setPortfolioHistory(data.points || []);
      }
    } catch (err) {
      console.error('Error loading portfolio history:', err);
    }
  };

  // Mission Claiming States
  const [activeClaimingMission, setActiveClaimingMission] = useState<any | null>(null);
  const [showCelebration, setShowCelebration] = useState<boolean>(false);
  const [claimedMissionsShown, setClaimedMissionsShown] = useState<string[]>([]);

  // XP Popup System State
  const [xpPopupEvents, setXpPopupEvents] = useState<XpPopupEvent[]>([]);
  const [levelUpModalData, setLevelUpModalData] = useState<{
    show: boolean;
    fromLevel: number;
    toLevel: number;
    rewards: Array<{ type: string; value?: number; sku?: string; description: string }>;
  }>({ show: false, fromLevel: 1, toLevel: 2, rewards: [] });

  const dismissXpPopup = (id: string) => {
    setXpPopupEvents(prev => prev.filter(e => e.id !== id));
  };

  const emitXpEvent = (result: any, fallbackAction = 'MISSION_DAILY') => {
    const gained = result.xpAwarded || result.tsAwarded || result.awarded || 0;
    if (gained <= 0) return;
    const id = Date.now().toString() + Math.random();
    const event: XpPopupEvent = {
      id,
      action: result.action || fallbackAction,
      tsAwarded: gained,
      xpAwarded: gained,
      leveledUp: result.leveledUp || false,
      newLevel: result.level || result.newLevel,
      currentTs: result.currentXp || result.currentTs || result.xp,
      tsToNextLevel: result.xpToNextLevel || result.tsToNextLevel,
      levelUpRewards: result.levelUpRewards || [],
    };
    setXpPopupEvents(prev => [...prev.slice(-4), event]); // max 5 stacked
    if (result.leveledUp) {
      setLevelUpModalData({
        show: true,
        fromLevel: (result.level || 2) - 1,
        toLevel: result.level || 2,
        rewards: result.levelUpRewards || [],
      });
    }
  };

  // Fetch XP snapshot and emit popup if XP increased after a trade/action
  const prevXpRef = React.useRef<number>(0);
  const fetchAndEmitTradeXp = async (actionHint: string) => {
    try {
      // Small delay to let the async setImmediate XP award complete server-side
      await new Promise(r => setTimeout(r, 800));
      const res = await fetch('/api/progression');
      if (!res.ok) return;
      const json = await res.json();
      const prog = json.progression;
      if (!prog) return;
      const newLifetime = prog.lifetimeXp || 0;
      const gained = newLifetime - prevXpRef.current;
      if (gained > 0 && prevXpRef.current > 0) {
        emitXpEvent({
          xpAwarded: gained,
          action: actionHint,
          leveledUp: prog.level > (user?.level || 1),
          level: prog.level,
          currentXp: prog.currentXp,
          xpToNextLevel: prog.xpToNextLevel,
          levelUpRewards: prog.nextLevelReward || [],
        }, actionHint);
        await refreshData(); // Refresh the user's level/wallet immediately
      }
      prevXpRef.current = newLifetime;
    } catch (_) {}
  };

  // Initialise prevXpRef after user loads
  React.useEffect(() => {
    if (user) {
      fetch('/api/progression')
        .then(r => r.ok ? r.json() : null)
        .then(json => {
          if (json?.progression?.lifetimeXp) {
            prevXpRef.current = json.progression.lifetimeXp;
          }
        })
        .catch(() => {});
    }
  }, [user]);


  const handleClaimReward = async (missionId: string) => {
    setActiveClaimingMission(null); // Always dismiss modal immediately
    try {
      const res = await fetch('/api/missions/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: missionId })
      });
      const data = await res.json();
      if (res.ok) {
        setShowCelebration(true);
        emitXpEvent(data, 'MISSION_DAILY');
        await refreshData();
        setTimeout(() => {
          setShowCelebration(false);
        }, 3000);
      } else {
        console.error('Claim failed:', data.error);
        // Still dismiss — don't leave user stuck
      }
    } catch (e) {
      console.error('Error claiming reward:', e);
    }
  };

  const claimMissionReward = async (id: string) => {
    try {
      const res = await fetch('/api/missions/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        const data = await res.json();
        setCelebrationReward(data);
        emitXpEvent(data, 'MISSION_DAILY');
        await refreshData();
        await loadMissionsHub();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to claim reward');
      }
    } catch (e) {
      console.error('Error claiming mission reward:', e);
    }
  };


  const claimBattlePassReward = async (rewardId: string) => {
    try {
      const res = await fetch('/api/missions/battlepass/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rewardId })
      });
      if (res.ok) {
        const data = await res.json();
        alert(data.message + '\n' + data.detail);
        await refreshData();
        await loadMissionsHub();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to claim Battle Pass reward');
      }
    } catch (e) {
      console.error('Error claiming Battle Pass reward:', e);
    }
  };

  const buyStoreItem = async (itemId: string, name: string, price: number) => {
    try {
      const res = await fetch('/api/store/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId })
      });
      if (res.ok) {
        const data = await res.json();
        setStorePurchaseSuccess({ name, price, vcoins: data.vcoins });
        await refreshData();
        await loadStoreData();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to complete purchase');
      }
    } catch (e) {
      console.error('Error buying store item:', e);
    }
  };

  const equipCosmeticItem = async (productId: string, action: 'EQUIP' | 'UNEQUIP') => {
    try {
      const res = await fetch('/api/store/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, action })
      });
      if (res.ok) {
        const data = await res.json();
        alert(data.message);
        await refreshData();
        await loadStoreData();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to update equipped slot');
      }
    } catch (e) {
      console.error('Error equipping item:', e);
    }
  };

  const loadProfileDataAndComments = async (targetUserId: string | null) => {
    if (!targetUserId) return;
    setLoadingProfileStats(true);
    setLoadingComments(true);
    try {
      // 1. Fetch public profile stats
      const statsRes = await fetch(`/api/community/profile?userId=${targetUserId}`);
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setProfileStats(statsData);
      }
      
      // 2. Fetch comments
      const commentsRes = await fetch(`/api/community/profile/comments?userId=${targetUserId}`);
      if (commentsRes.ok) {
        const commentsData = await commentsRes.json();
        setProfileComments(commentsData.comments || []);
      }
    } catch (e) {
      console.error('Error loading profile data:', e);
    } finally {
      setLoadingProfileStats(false);
      setLoadingComments(false);
    }
  };

  const postProfileComment = async () => {
    const targetUserId = viewProfileUserId || user?.id;
    if (!targetUserId || !newCommentText.trim()) return;
    try {
      const res = await fetch('/api/community/profile/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId, content: newCommentText.trim() })
      });
      if (res.ok) {
        setNewCommentText('');
        // Reload comments
        const commentsRes = await fetch(`/api/community/profile/comments?userId=${targetUserId}`);
        if (commentsRes.ok) {
          const commentsData = await commentsRes.json();
          setProfileComments(commentsData.comments || []);
        }
      }
    } catch (e) {
      console.error('Error posting comment:', e);
    }
  };

  const deleteProfileComment = async (commentId: string) => {
    const targetUserId = viewProfileUserId || user?.id;
    if (!window.confirm('Are you sure you want to delete this comment?')) return;
    try {
      const res = await fetch(`/api/community/profile/comments?id=${commentId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        // Reload comments
        const commentsRes = await fetch(`/api/community/profile/comments?userId=${targetUserId}`);
        if (commentsRes.ok) {
          const commentsData = await commentsRes.json();
          setProfileComments(commentsData.comments || []);
        }
      }
    } catch (e) {
      console.error('Error deleting comment:', e);
    }
  };

  const togglePinProfileComment = async (commentId: string, currentPinStatus: boolean) => {
    const targetUserId = viewProfileUserId || user?.id;
    try {
      const res = await fetch('/api/community/profile/comments', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: commentId, isPinned: !currentPinStatus })
      });
      if (res.ok) {
        // Reload comments
        const commentsRes = await fetch(`/api/community/profile/comments?userId=${targetUserId}`);
        if (commentsRes.ok) {
          const commentsData = await commentsRes.json();
          setProfileComments(commentsData.comments || []);
        }
      }
    } catch (e) {
      console.error('Error toggling comment pin status:', e);
    }
  };

  const saveLockerStyle = async () => {
    setIsStyleSaving(true);
    try {
      for (const [type, sku] of Object.entries(lockerPreview)) {
        const matchedItem = storeData.items.find((item: any) => item.type === type && item.sku === sku);
        if (matchedItem) {
          await fetch('/api/store/inventory', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ productId: matchedItem.id, action: 'EQUIP' })
          });
        }
      }
      setLockerPreview({});
      alert('Customization settings successfully saved!');
      await refreshData();
      await loadStoreData();
      loadProfileDataAndComments(viewProfileUserId || user?.id || null);
    } catch (e) {
      console.error('Error saving locker style:', e);
    } finally {
      setIsStyleSaving(false);
    }
  };
  
  // Clans State
  const [clans, setClans] = useState<any[]>([]);
  const [newClanName, setNewClanName] = useState('');
  const [newClanDesc, setNewClanDesc] = useState('');
  const [clanChat, setClanChat] = useState<any[]>([]);
  const [clanSubView, setClanSubView] = useState<'LIST' | 'CREATE'>('LIST');
  const [settingsSubView, setSettingsSubView] = useState<'GENERAL' | 'EDIT_PROFILE'>('GENERAL');
  const [newChatMessage, setNewChatMessage] = useState('');
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Social Copy State
  const [traders, setTraders] = useState<any[]>([]);

  // Admin controls state
  const [adminTrades, setAdminTrades] = useState<any[]>([]);
  const [priceEngines, setPriceEngines] = useState<any[]>([]);
  const [priceEngineAssets, setPriceEngineAssets] = useState<any[]>([]);
  const [selectedEngineAssetId, setSelectedEngineAssetId] = useState<string>('');
  const [selectedVolProfile, setSelectedVolProfile] = useState<string>('MEDIUM');
  const [selectedLiqProfile, setSelectedLiqProfile] = useState<string>('MEDIUM');
  const [adminStoreItems, setAdminStoreItems] = useState<any[]>([]);
  const [adminStoreSelectedId, setAdminStoreSelectedId] = useState<string | null>(null);
  const [adminStoreSKU, setAdminStoreSKU] = useState('');
  const [adminStoreName, setAdminStoreName] = useState('');
  const [adminStoreCategory, setAdminStoreCategory] = useState('Avatar Frames');
  const [adminStoreType, setAdminStoreType] = useState('FRAME');
  const [adminStoreDescription, setAdminStoreDescription] = useState('');
  const [adminStorePrice, setAdminStorePrice] = useState<string>('1000');
  const [adminStoreIsLimited, setAdminStoreIsLimited] = useState(false);
  const [adminStoreIsFounder, setAdminStoreIsFounder] = useState(false);
  const [adminStoreIsActive, setAdminStoreIsActive] = useState(true);
  const [recentTrades, setRecentTrades] = useState<any[]>([]);
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [adminNewsTitle, setAdminNewsTitle] = useState('');
  const [adminNewsContent, setAdminNewsContent] = useState('');
  const [adminNewsImpact, setAdminNewsImpact] = useState('POSITIVE');
  const [adminNewsSent, setAdminNewsSent] = useState('0.8');
  const [adminNewsAssetId, setAdminNewsAssetId] = useState('');
  const [splitAssetId, setSplitAssetId] = useState('');

  // Unified Hoisted Shared Cosmetic Styling Helpers for all views
  const getBackgroundStyle = (bg: string): React.CSSProperties => {
    if (bg === 'bg_purple_neon') return { background: 'linear-gradient(135deg, #1e1b4b 0%, #311042 100%)', border: '1.5px solid rgba(168,85,247,0.3)' };
    if (bg === 'bg_galaxy') return { background: 'radial-gradient(circle, #020617 0%, #1e1b4b 100%)', border: '1.5px solid rgba(236,72,153,0.3)' };
    if (bg === 'bg_dark_carbon') return { background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', border: '1.5px solid rgba(255,255,255,0.08)' };
    return { background: 'var(--card-bg)', border: '1px solid var(--border-color)' };
  };

  const getFrameStyle = (frame: string): React.CSSProperties => {
    if (frame === 'frame_founder_gold') return { border: '3.5px solid #fbbf24', boxShadow: '0 0 15px rgba(251,191,36,0.6)' };
    if (frame === 'frame_diamond_neon') return { border: '3.5px solid #22d3ee', boxShadow: '0 0 15px rgba(34,211,238,0.6)' };
    if (frame === 'frame_cyber_purple') return { border: '3.5px solid #a855f7', boxShadow: '0 0 15px rgba(168,85,247,0.6)' };
    if (frame === 'frame_obsidian_black') return { border: '3.5px solid #1e293b', boxShadow: '0 0 12px rgba(0,0,0,0.9)' };
    if (frame === 'frame_galaxy') return { border: '3.5px solid #ec4899', boxShadow: '0 0 18px rgba(236,72,153,0.7)' };
    if (frame === 'frame_animated_premium') return { border: '3.5px solid #10b981', boxShadow: '0 0 18px rgba(16,185,129,0.8)' };
    return { border: '1.5px solid rgba(255,255,255,0.1)' };
  };

  const getUsernameColor = (color: string): string => {
    if (color === 'color_gold') return '#fbbf24';
    if (color === 'color_purple') return '#c084fc';
    if (color === 'color_blue') return '#3b82f6';
    if (color === 'color_emerald') return '#10b981';
    if (color === 'color_ruby') return '#ef4444';
    return '#ffffff';
  };

  const getBadgeIcon = (badge: string): string => {
    if (badge === 'badge_founder') return '👑';
    if (badge === 'badge_elite_trader') return '⭐';
    if (badge === 'badge_diamond_trader') return '💎';
    return '';
  };
  const [splitRatio, setSplitRatio] = useState('2');
  const [splitLoading, setSplitLoading] = useState(false);

  // Admin Market Intelligence Events states
  const [adminEventsList, setAdminEventsList] = useState<any[]>([]);
  const [adminEventTitle, setAdminEventTitle] = useState('');
  const [adminEventDesc, setAdminEventDesc] = useState('');
  const [adminEventAssetId, setAdminEventAssetId] = useState('');
  const [adminEventCategory, setAdminEventCategory] = useState('Game Update');
  const [adminEventImpact, setAdminEventImpact] = useState('MEDIUM');
  const [adminEventStart, setAdminEventStart] = useState('');
  const [adminEventDuration, setAdminEventDuration] = useState('300');
  const [adminEventDemand, setAdminEventDemand] = useState('0.2');
  const [adminEventSupply, setAdminEventSupply] = useState('0.0');
  const [adminEventPopularity, setAdminEventPopularity] = useState('0.5');
  const [adminEventMomentum, setAdminEventMomentum] = useState('0.1');
  const [adminEventVolatility, setAdminEventVolatility] = useState('0.1');
  const [adminEventLiquidity, setAdminEventLiquidity] = useState('0.0');
  const [adminEventDecay, setAdminEventDecay] = useState('0.05');

  // Admin Simulation Control States
  const [simBotsActive, setSimBotsActive] = useState(true);
  const [simBotAggressiveness, setSimBotAggressiveness] = useState(0.5);
  const [simMmActive, setSimMmActive] = useState(true);
  const [simMmLiquidityTarget, setSimMmLiquidityTarget] = useState(0.05);
  const [simStats, setSimStats] = useState<any>(null);
  const [simLoading, setSimLoading] = useState(false);
  
  // Treasury Stats
  const [adminVolume, setAdminVolume] = useState(0);
  const [adminBrokerage, setAdminBrokerage] = useState(0);
  const [adminTradesCount, setAdminTradesCount] = useState(0);
  const [assetFlashStates, setAssetFlashStates] = useState<Record<string, 'up' | 'down' | null>>({});

  // Ticking state
  const [isTicking, setIsTicking] = useState(false);

  // Avatar Selection states
  const [updatingAvatar, setUpdatingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState('');

  // Wallet State
  const [walletTransactions, setWalletTransactions] = useState<any[]>([]);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [walletAmountInput, setWalletAmountInput] = useState<string>('');
  const [walletActionLoading, setWalletActionLoading] = useState<boolean>(false);

  // Sub-view navigation states
  const [marketSubView, setMarketSubView] = useState<'LIST' | 'DETAILS' | 'TRADE'>('LIST');
  const [portfolioSubTab, setPortfolioSubTab] = useState<'HOLDINGS' | 'ALLOCATION' | 'PERFORMANCE' | 'HISTORY'>('HOLDINGS');
  const [dailyCrateClaimed, setDailyCrateClaimed] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const hasInitialLoaded = useRef<boolean>(false);

  // Watchlist & Leaderboard States
  const [watchlist, setWatchlist] = useState<any[]>([]);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);

  // New Missions Hub States
  const [missionsHubData, setMissionsHubData] = useState<any>({
    daily: [],
    weekly: [],
    season: [],
    achievements: [],
    battlePass: null,
    bpRewards: [],
    claimedRewards: [],
    hoursRemaining: 8
  });
  const [loadingMissionsHub, setLoadingMissionsHub] = useState<boolean>(true);
  const [missionsSubTab, setMissionsSubTab] = useState<'DAILY' | 'WEEKLY' | 'SEASON' | 'ACHIEVEMENT'>('DAILY');
  const [celebrationReward, setCelebrationReward] = useState<any | null>(null);

  // New Store States
  const [storeData, setStoreData] = useState<any>({
    items: [],
    ownedItemIds: [],
    isPremium: false,
    premiumExpiresAt: null
  });
  const [loadingStore, setLoadingStore] = useState<boolean>(true);
  const [storePurchaseSuccess, setStorePurchaseSuccess] = useState<any | null>(null);
  const [storeCosmeticSubTab, setStoreCosmeticSubTab] = useState<string>('Premium');
  const [storeConfirmItem, setStoreConfirmItem] = useState<any | null>(null);
  const [profileLockerTab, setProfileLockerTab] = useState<string>('FRAME');

  // Razorpay Checkout, Customization Preview, and Purchase History states
  const [razorpayLoading, setRazorpayLoading] = useState(false);
  const [customizationPreview, setCustomizationPreview] = useState<any>({});
  const [purchaseHistory, setPurchaseHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const [storeView, setStoreView] = useState<'SHOP' | 'CHECKOUT'>('SHOP');
  const [checkoutProduct, setCheckoutProduct] = useState<any | null>(null);
  
  // High-fidelity dynamic Profile and Locker state variables
  const [viewProfileUserId, setViewProfileUserId] = useState<string | null>(null);
  const [profileComments, setProfileComments] = useState<any[]>([]);
  const [loadingComments, setLoadingComments] = useState<boolean>(false);
  const [newCommentText, setNewCommentText] = useState<string>('');
  const [lockerPreview, setLockerPreview] = useState<any>({});
  const [isStyleSaving, setIsStyleSaving] = useState<boolean>(false);
  const [profileStats, setProfileStats] = useState<any>(null);
  const [loadingProfileStats, setLoadingProfileStats] = useState<boolean>(false);
  const [profileSubView, setProfileSubView] = useState<string>('LOCKER');

  const loadPurchaseHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch('/api/store/history');
      if (res.ok) {
        const data = await res.json();
        setPurchaseHistory(data.history || []);
      }
    } catch (e) {
      console.error('Error loading purchase history:', e);
    } finally {
      setLoadingHistory(false);
    }
  };

  const loadRazorpayScript = () => {
    return new Promise((resolve) => {
      if ((window as any).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleBuyNow = async (product: any) => {
    try {
      setRazorpayLoading(true);
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        alert('Failed to load Razorpay Payment Gateway. Check your internet connection.');
        setRazorpayLoading(false);
        return;
      }

      const orderRes = await fetch('/api/store/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.id })
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        alert(orderData.error || 'Failed to create payment order.');
        setRazorpayLoading(false);
        return;
      }

      const options = {
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || 'rzp_test_AntigravityDemoKey',
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'VStock Exchange',
        description: orderData.productDescription || orderData.productName,
        order_id: orderData.razorpayOrderId,
        handler: async function (response: any) {
          try {
            setRazorpayLoading(true);
            const verifyRes = await fetch('/api/store/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                productId: product.id
              })
            });
            const verifyData = await verifyRes.json();
            if (verifyRes.ok) {
              setStorePurchaseSuccess(product);
              const profileRes = await fetch('/api/auth/me');
              if (profileRes.ok) {
                const profileData = await profileRes.json();
                setUser(profileData.user);
              }
              await loadStoreData();
              await loadPurchaseHistory();
            } else {
              alert(verifyData.error || 'Payment signature verification failed. Nothing unlocked.');
            }
          } catch (err: any) {
            console.error('Payment verification error:', err);
            alert('An error occurred verifying your payment.');
          } finally {
            setRazorpayLoading(false);
          }
        },
        prefill: {
          name: user?.username || 'Trader',
          email: user?.email || ''
        },
        theme: {
          color: '#6366f1'
        }
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (err: any) {
      console.error('Payment flow error:', err);
      alert('An error occurred initializing payment.');
    } finally {
      setRazorpayLoading(false);
    }
  };

  const loadStoreData = async () => {
    setLoadingStore(true);
    try {
      const res = await fetch('/api/store');
      if (res.ok) {
        const data = await res.json();
        setStoreData({
          ...data,
          items: data.products || []
        });
      }
    } catch (e) {
      console.error('Error loading store data:', e);
    } finally {
      setLoadingStore(false);
    }
  };

  // Analytics states
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState<boolean>(true);
  const [analyticsChartRange, setAnalyticsChartRange] = useState<string>('7D');
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<any | null>(null);
  const [hoveredPoint, setHoveredPoint] = useState<any | null>(null);

  const fetchAnalytics = async () => {
    try {
      const res = await fetch('/api/analytics');
      if (res.ok) {
        const data = await res.json();
        setAnalytics(data.analytics);
      }
    } catch (e) {
      console.error('Error fetching analytics:', e);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const loadMissionsHub = async () => {
    setLoadingMissionsHub(true);
    try {
      const res = await fetch('/api/missions');
      if (res.ok) {
        const data = await res.json();
        setMissionsHubData(data);
      }
    } catch (e) {
      console.error('Error loading missions hub:', e);
    } finally {
      setLoadingMissionsHub(false);
    }
  };

  // Edit Profile States
  const [editUsername, setEditUsername] = useState<string>('');
  const [editEmail, setEditEmail] = useState<string>('');
  const [editAvatar, setEditAvatar] = useState<string>('');
  const [editProfileLoading, setEditProfileLoading] = useState<boolean>(false);
  const [editProfileError, setEditProfileError] = useState<string>('');

  useEffect(() => {
    if (user) {
      setEditUsername(user.username || '');
      setEditEmail(user.email || '');
      setEditAvatar(user.avatar || '/avatars/default.png');
    }
  }, [user]);

  const avatars = [
    '/avatars/avatar1.png',
    '/avatars/avatar2.png',
    '/avatars/avatar3.png',
    '/avatars/avatar4.png',
    '/avatars/avatar5.png',
    '/avatars/avatar6.png',
    '/avatars/avatar7.png',
    '/avatars/avatar8.png',
    '/avatars/avatar9.png',
    '/avatars/avatar10.png'
  ];

  const handleUpdateAvatar = async (newAvatar: string) => {
    if (updatingAvatar) return;
    setUpdatingAvatar(true);
    setAvatarError('');
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatar: newAvatar })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update avatar');
      }
      await refreshData();
    } catch (err: any) {
      setAvatarError(err.message || 'Error updating avatar');
    } finally {
      setUpdatingAvatar(false);
    }
  };

  const handleUpdateProfileDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editProfileLoading) return;
    setEditProfileLoading(true);
    setEditProfileError('');
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: editUsername,
          email: editEmail,
          avatar: editAvatar
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update profile details');
      }
      alert('Profile updated successfully!');
      setSettingsSubView('GENERAL');
      await refreshData();
    } catch (err: any) {
      setEditProfileError(err.message || 'Error updating profile');
    } finally {
      setEditProfileLoading(false);
    }
  };

  // Refetch user profile & assets
  const refreshData = async () => {
    try {
      const userRes = await fetch('/api/auth/me');
      if (!userRes.ok) {
        router.push('/');
        return;
      }
      const userData = await userRes.json();
      setUser(userData.user);

      const marketRes = await fetch('/api/market/list');
      if (marketRes.ok) {
        const marketData = await marketRes.json();
        setAssets(marketData.assets);
        setNews(marketData.news);
      }

      // Fetch user open and past orders
      const ordersRes = await fetch('/api/trade/orders');
      if (ordersRes.ok) {
        const ordersData = await ordersRes.json();
        setUserOrders(ordersData.orders || []);
      }

      // Fetch watchlist
      const watchlistRes = await fetch('/api/watchlist');
      if (watchlistRes.ok) {
        const watchlistData = await watchlistRes.json();
        setWatchlist(watchlistData.watchlist || []);
      }
    } catch (e) {
      console.error('Error refreshing dashboard data', e);
    }
  };

  // Refetch data interval (REST backup polling)
  useEffect(() => {
    refreshData();
    const interval = setInterval(refreshData, 8000);
    return () => clearInterval(interval);
  }, []);

  // Load portfolio history when range or user changes
  useEffect(() => {
    if (user?.id) {
      loadPortfolioHistory(portfolioChartRange);
    }
  }, [portfolioChartRange, user?.id]);

  // Load analytics when active tab switches to analytics
  useEffect(() => {
    if (activeTab === 'analytics' && user?.id) {
      fetchAnalytics();
    }
  }, [activeTab, user?.id]);

  // Check for completed unclaimed missions to trigger popup
  useEffect(() => {
    if (user?.dailyMissions) {
      const claimable = user.dailyMissions.find(
        (m: any) => m.isCompleted && !m.claimed && !claimedMissionsShown.includes(m.id)
      );
      if (claimable) {
        setActiveClaimingMission(claimable);
        setClaimedMissionsShown(prev => [...prev, claimable.id]);
      }
    }
  }, [user?.dailyMissions, claimedMissionsShown]);

  // WebSocket connection to Market Engine Daemon
  useEffect(() => {
    let ws: globalThis.WebSocket | null = null;
    let reconnectTimeout: any = null;

    const connectWS = () => {
      ws = new WebSocket('ws://localhost:3001');

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'SNAPSHOT' || payload.type === 'UPDATE') {
            const { assets: newAssets, news: newNews } = payload.data;
            if (newAssets) setAssets(newAssets);
            if (newNews) setNews(newNews);
            
            // Sync user balance/holdings when the market updates
            refreshData();
          }
        } catch (e) {
          console.error('Error parsing WebSocket update:', e);
        }
      };

      ws.onclose = () => {
        reconnectTimeout = setTimeout(connectWS, 5000);
      };

      ws.onerror = (err) => {
        console.warn('WebSocket connection error:', err);
      };
    };

    connectWS();

    return () => {
      if (ws) ws.close();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, []);

  // Chart & Order Book Refresh Loop for selected asset
  useEffect(() => {
    if (!selectedAsset) return;
    
    const fetchHistory = async () => {
      try {
        const historyRes = await fetch(`/api/market/history?symbol=${selectedAsset.symbol}&interval=${chartInterval}`);
        if (historyRes.ok) {
          const historyData = await historyRes.json();
          setChartCandles(historyData.candlesticks || []);
          setChartVolume(historyData.volume || []);
          setOrderBookBids(historyData.bids || []);
          setOrderBookAsks(historyData.asks || []);
          setRecentTrades(historyData.trades || []);
        }
        const eventsRes = await fetch(`/api/events/asset?symbol=${selectedAsset.symbol}`);
        if (eventsRes.ok) {
          const eventsData = await eventsRes.json();
          setAssetEvents(eventsData || []);
        }
      } catch (e) {
        console.error('Error fetching history:', e);
      }
    };

    fetchHistory();
    const interval = setInterval(fetchHistory, 5000);
    return () => clearInterval(interval);
  }, [selectedAsset, chartInterval]);

  // Load chart details when selecting an asset
  const handleSelectAsset = async (symbol: string) => {
    try {
      const res = await fetch(`/api/market/history?symbol=${symbol}&interval=${chartInterval}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedAsset(data.asset);
        setChartCandles(data.candlesticks);
        setChartVolume(data.volume);
        setAssetNews(data.news);
        setOrderBookBids(data.bids || []);
        setOrderBookAsks(data.asks || []);
        setRecentTrades(data.trades || []);
        setLimitPrice(data.asset.currentPrice.toFixed(2));
        setStopPrice(data.asset.currentPrice.toFixed(2));
        setActiveTab('market');
        setMarketSubView('DETAILS');
      }

      const eventsRes = await fetch(`/api/events/asset?symbol=${symbol}`);
      if (eventsRes.ok) {
        const eventsData = await eventsRes.json();
        setAssetEvents(eventsData || []);
      }
    } catch (e) {
      console.error('Error fetching asset history:', e);
    }
  };

  const handleSelectAssetSilently = async (symbol: string) => {
    try {
      const res = await fetch(`/api/market/history?symbol=${symbol}&interval=${chartInterval}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedAsset(data.asset);
        setChartCandles(data.candlesticks);
        setChartVolume(data.volume);
        setAssetNews(data.news);
        setOrderBookBids(data.bids || []);
        setOrderBookAsks(data.asks || []);
        setRecentTrades(data.trades || []);
        setLimitPrice(data.asset.currentPrice.toFixed(2));
        setStopPrice(data.asset.currentPrice.toFixed(2));
      }

      const eventsRes = await fetch(`/api/events/asset?symbol=${symbol}`);
      if (eventsRes.ok) {
        const eventsData = await eventsRes.json();
        setAssetEvents(eventsData || []);
      }
    } catch (e) {
      console.error('Error fetching asset history silently:', e);
    }
  };

  // Load initial asset to display chart once on mount
  useEffect(() => {
    if (assets.length > 0 && !hasInitialLoaded.current) {
      hasInitialLoaded.current = true;
      handleSelectAssetSilently(assets[0].symbol);
    }
  }, [assets]);

  // Load predictions
  const loadPredictions = async () => {
    try {
      const res = await fetch('/api/social/predictions');
      if (res.ok) {
        const data = await res.json();
        setPredictions(data.predictions);
      }
    } catch (e) {}
  };

  // Load Leaderboard
  const loadLeaderboard = async () => {
    try {
      const res = await fetch('/api/social/leaderboard');
      if (res.ok) {
        const data = await res.json();
        setLeaderboard(data.leaderboard || []);
      }
    } catch (e) {
      console.error('Error loading leaderboard:', e);
    }
  };

  // Toggle watchlist
  const handleToggleWatchlist = async (assetId: string) => {
    try {
      const res = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId })
      });
      if (res.ok) {
        // Refresh watchlist
        const wlRes = await fetch('/api/watchlist');
        if (wlRes.ok) {
          const wlData = await wlRes.json();
          setWatchlist(wlData.watchlist || []);
        }
      }
    } catch (e) {
      console.error('Error toggling watchlist:', e);
    }
  };

  // Load clans list
  const loadClans = async () => {
    try {
      const res = await fetch('/api/clans');
      if (res.ok) {
        const data = await res.json();
        setClans(data.clans);
      }
    } catch (e) {}
  };

  // Fetch Simulation Settings & Stats
  const loadSimulationSettings = async () => {
    try {
      const res = await fetch('/api/admin/simulation/settings');
      if (res.ok) {
        const data = await res.json();
        setSimBotsActive(data.config.botsActive);
        setSimBotAggressiveness(data.config.botAggressiveness);
        setSimMmActive(data.config.mmActive);
        setSimMmLiquidityTarget(data.config.mmLiquidityTarget);
        setSimStats(data.stats);
      }
    } catch (e) {
      console.error('Error loading simulation settings:', e);
    }
  };

  const handleSaveSimulationSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimLoading(true);
    try {
      const res = await fetch('/api/admin/simulation/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          botsActive: simBotsActive,
          botAggressiveness: simBotAggressiveness,
          mmActive: simMmActive,
          mmLiquidityTarget: simMmLiquidityTarget
        })
      });
      if (res.ok) {
        alert('Simulation settings updated successfully!');
        await loadSimulationSettings();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSimLoading(false);
    }
  };

  const handleAddMoreBots = async () => {
    setSimLoading(true);
    try {
      const res = await fetch('/api/admin/simulation/create-bots', { method: 'POST' });
      if (res.ok) {
        alert('10 additional Bot Users successfully created!');
        await loadSimulationSettings();
        await refreshData();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSimLoading(false);
    }
  };

  const handleDeleteAllBots = async () => {
    if (!confirm('Are you sure you want to delete every simulation bot user and clear their portfolios/trades?')) return;
    setSimLoading(true);
    try {
      const res = await fetch('/api/admin/simulation/delete-bots', { method: 'POST' });
      if (res.ok) {
        alert('All bot accounts purged!');
        await loadSimulationSettings();
        await refreshData();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSimLoading(false);
    }
  };

  // Fetch admin logs
  const loadAdminLogs = async () => {
    try {
      const res = await fetch('/api/admin/controls');
      if (res.ok) {
        const data = await res.json();
        setAdminTrades(data.trades);
        setAdminUsers(data.users);
        setAdminVolume(data.totalVolumeTraded || 0);
        setAdminBrokerage(data.totalBrokerageCollected || 0);
        setAdminTradesCount(data.totalTradesCount || 0);
        await loadSimulationSettings();
        await loadPriceEngineConfigs();
      }
    } catch (e) {}
  };

  const loadPriceEngineConfigs = async () => {
    try {
      const res = await fetch('/api/admin/price-engine');
      if (res.ok) {
        const data = await res.json();
        setPriceEngines(data.engines || []);
        setPriceEngineAssets(data.assets || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleEngine = async (engineId: string, isEnabled: boolean) => {
    try {
      const res = await fetch('/api/admin/price-engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'TOGGLE_ENGINE', engineId, isEnabled })
      });
      if (res.ok) {
        await loadPriceEngineConfigs();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveAssetProfiles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEngineAssetId) return;
    try {
      const res = await fetch('/api/admin/price-engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_ASSET_PROFILES',
          assetId: selectedEngineAssetId,
          volatilityProfile: selectedVolProfile,
          liquidityProfile: selectedLiqProfile
        })
      });
      if (res.ok) {
        alert('Asset profiles updated successfully!');
        await loadPriceEngineConfigs();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Wallet operations
  const loadWallet = async () => {
    try {
      const res = await fetch('/api/wallet');
      if (res.ok) {
        const data = await res.json();
        setWalletBalance(data.vcoins);
        setWalletTransactions(data.transactions || []);
      }
    } catch (e) {
      console.error('Error loading wallet:', e);
    }
  };

  const handleWalletAction = async (actionType: 'DEPOSIT' | 'WITHDRAWAL') => {
    if (!walletAmountInput || isNaN(parseFloat(walletAmountInput)) || parseFloat(walletAmountInput) <= 0) {
      alert('Please enter a valid amount');
      return;
    }
    setWalletActionLoading(true);
    try {
      const res = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: actionType, amount: walletAmountInput })
      });
      const data = await res.json();
      if (res.ok) {
        setWalletBalance(data.vcoins);
        setWalletAmountInput('');
        loadWallet(); // reload logs
        refreshData(); // reload user state
        alert(data.message);
      } else {
        alert(data.error || 'Transaction failed');
      }
    } catch (e) {
      console.error('Wallet operation failed:', e);
      alert('Network or server error processing transaction');
    } finally {
      setWalletActionLoading(false);
    }
  };

  // Tab dynamic loading
  useEffect(() => {
    if (activeTab === 'social') {
      loadPredictions();
      fetch('/api/admin/controls')
        .then(res => res.json())
        .then(data => {
          if (data.users && user) {
            setTraders(data.users.filter((u: any) => u.id !== user?.id));
          }
        });
    } else if (activeTab === 'clans') {
      loadClans();
    } else if (activeTab === 'admin') {
      loadAdminLogs();
      loadAdminStoreCatalog();
    } else if (activeTab === 'missions') {
      refreshData();
      loadMissionsHub();
    } else if (activeTab === 'wallet') {
      loadWallet();
    } else if (activeTab === 'leaderboard') {
      loadLeaderboard();
    } else if (activeTab === 'store') {
      loadStoreData();
      loadPurchaseHistory();
    } else if (activeTab === 'profile') {
      loadStoreData();
      loadPurchaseHistory();
      loadProfileDataAndComments(viewProfileUserId || user?.id || null);
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'profile') {
      loadProfileDataAndComments(viewProfileUserId || user?.id || null);
    }
  }, [viewProfileUserId]);

  // Load clan chat messages
  const loadClanChat = async () => {
    if (!user?.clan) return;
    try {
      const res = await fetch(`/api/clans/chat?clanId=${user.clan.id}`);
      if (res.ok) {
        const data = await res.json();
        setClanChat(data.messages);
      }
    } catch (e) {}
  };

  useEffect(() => {
    if (user?.clan && activeTab === 'clans') {
      loadClanChat();
      const interval = setInterval(loadClanChat, 5000);
      return () => clearInterval(interval);
    }
  }, [user?.clan, activeTab]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [clanChat]);

  // Trade Execution BUY/SELL
  const handleConfirmTrade = async () => {
    if (!selectedAsset) return;
    setShowConfirmModal(false);
    setTradeError('');
    setTradeSuccess('');
    setTradeLoading(true);

    try {
      const res = await fetch('/api/trade/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetId: selectedAsset.id,
          type: orderType,
          quantity: tradeQty,
          orderMethod,
          price: (orderMethod === 'LIMIT' || orderMethod === 'STOP_LIMIT') ? parseFloat(limitPrice) : undefined,
          stopPrice: (orderMethod === 'STOP' || orderMethod === 'STOP_LIMIT') ? parseFloat(stopPrice) : undefined
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to execute order');
      }

      setTradeSuccess(data.message);
      setTradeQty(1);
      await refreshData();

      // Trigger XP popup after trade (XP is awarded async server-side)
      const actionHint = orderType === 'BUY' ? 'TRADE_BUY' : 'TRADE_SELL';
      fetchAndEmitTradeXp(actionHint);

      // Refresh order book
      const historyRes = await fetch(`/api/market/history?symbol=${selectedAsset.symbol}`);
      if (historyRes.ok) {
        const historyData = await historyRes.json();
        setOrderBookBids(historyData.bids || []);
        setOrderBookAsks(historyData.asks || []);
      }
    } catch (err: any) {
      setTradeError(err.message);
    } finally {
      setTradeLoading(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const res = await fetch(`/api/trade/orders?orderId=${orderId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        await refreshData();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to cancel order');
      }
    } catch (e) {
      console.error('Cancel order error:', e);
    }
  };

  // Manual Market Tick Trigger
  const handleTriggerTick = async () => {
    setIsTicking(true);
    try {
      const res = await fetch('/api/market/tick', { method: 'POST' });
      if (res.ok) {
        await refreshData();
        if (selectedAsset) {
          await handleSelectAsset(selectedAsset.symbol);
        }
        if (activeTab === 'admin') {
          await loadAdminLogs();
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsTicking(false);
    }
  };

  // Submit Prediction
  const handlePostPrediction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!predAssetId) return;

    try {
      const res = await fetch('/api/social/predictions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetId: predAssetId,
          type: predType,
          hoursAhead: predMins
        })
      });

      if (res.ok) {
        setPredAssetId('');
        loadPredictions();
        refreshData();
      }
    } catch (e) {}
  };

  // Create Clan
  const handleCreateClan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClanName || !newClanDesc) return;

    try {
      const res = await fetch('/api/clans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newClanName, description: newClanDesc })
      });

      const data = await res.json();
      if (res.ok) {
        setNewClanName('');
        setNewClanDesc('');
        setClanSubView('LIST');
        refreshData();
        loadClans();
      } else {
        alert(data.error || 'Error creating clan');
      }
    } catch (e) {}
  };

  // Join Clan
  const handleJoinClan = async (clanId: string) => {
    try {
      const res = await fetch('/api/clans/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clanId })
      });

      if (res.ok) {
        refreshData();
        loadClans();
      }
    } catch (e) {}
  };

  // Send Clan Chat
  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatMessage.trim() || !user?.clan) return;

    try {
      const res = await fetch('/api/clans/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clanId: user.clan.id,
          content: newChatMessage
        })
      });

      if (res.ok) {
        setNewChatMessage('');
        loadClanChat();
      }
    } catch (e) {}
  };

  // Admin Custom News Injection
  const handleAdminInjectNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminNewsAssetId || !adminNewsTitle || !adminNewsContent) return;

    try {
      const res = await fetch('/api/admin/controls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'INSERT_NEWS',
          assetId: adminNewsAssetId,
          title: adminNewsTitle,
          content: adminNewsContent,
          impact: adminNewsImpact,
          sentiment: adminNewsSent
        })
      });

      if (res.ok) {
        setAdminNewsTitle('');
        setAdminNewsContent('');
        alert('Custom news story injected!');
        refreshData();
      }
    } catch (e) {}
  };

  // Load Admin store catalog items
  const loadAdminStoreCatalog = async () => {
    try {
      const res = await fetch('/api/admin/store');
      if (res.ok) {
        const data = await res.json();
        setAdminStoreItems(data.products || []);
      }
    } catch (e) {
      console.error('Error fetching admin store catalog:', e);
    }
  };

  // Create or Update store item handler
  const handleCreateOrUpdateStoreItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminStoreSKU || !adminStoreName || !adminStoreDescription || !adminStorePrice) {
      alert('Please fill out all required fields.');
      return;
    }

    try {
      const payload = {
        id: adminStoreSelectedId || undefined,
        sku: adminStoreSKU,
        name: adminStoreName,
        category: adminStoreCategory,
        type: adminStoreType,
        description: adminStoreDescription,
        price: parseFloat(adminStorePrice),
        isLimited: adminStoreIsLimited,
        isFounder: adminStoreIsFounder,
        isActive: adminStoreIsActive
      };

      const res = await fetch('/api/admin/store', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        alert(adminStoreSelectedId ? 'Store item updated!' : 'Store item created!');
        // Reset form
        setAdminStoreSelectedId(null);
        setAdminStoreSKU('');
        setAdminStoreName('');
        setAdminStoreCategory('Avatar Frames');
        setAdminStoreType('FRAME');
        setAdminStoreDescription('');
        setAdminStorePrice('1000');
        setAdminStoreIsLimited(false);
        setAdminStoreIsFounder(false);
        setAdminStoreIsActive(true);
        // Refresh catalog list
        await loadAdminStoreCatalog();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to save store item');
      }
    } catch (e) {
      console.error('Error saving store item:', e);
    }
  };

  // Delete store item handler
  const handleDeleteStoreItem = async (itemId: string) => {
    const confirmDel = window.confirm('Are you sure you want to delete this customization store item?');
    if (!confirmDel) return;

    try {
      const res = await fetch(`/api/admin/store?id=${itemId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        alert('Customization store item deleted!');
        await loadAdminStoreCatalog();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete store item');
      }
    } catch (e) {
      console.error('Error deleting store item:', e);
    }
  };

  // Market Intelligence Event Handlers
  const fetchAdminEvents = async () => {
    try {
      const token = localStorage.getItem('vstock_token');
      const res = await fetch('/api/admin/events', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAdminEventsList(data || []);
      }
    } catch (e) {
      console.error('Error fetching admin events:', e);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('vstock_token');
      const res = await fetch('/api/admin/events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          title: adminEventTitle,
          description: adminEventDesc,
          assetId: adminEventAssetId || 'GLOBAL',
          category: adminEventCategory,
          impactLevel: adminEventImpact,
          startTime: adminEventStart || new Date().toISOString(),
          duration: adminEventDuration,
          demandImpact: adminEventDemand,
          supplyImpact: adminEventSupply,
          popularityImpact: adminEventPopularity,
          momentumImpact: adminEventMomentum,
          volatilityImpact: adminEventVolatility,
          liquidityImpact: adminEventLiquidity,
          decayRate: adminEventDecay
        })
      });

      if (res.ok) {
        setAdminEventTitle('');
        setAdminEventDesc('');
        alert('Market intelligence event created and scheduled!');
        fetchAdminEvents();
      } else {
        const err = await res.json();
        alert(`Error: ${err.error}`);
      }
    } catch (e) {
      alert('Network error creating event');
    }
  };

  const handleUpdateEventStatus = async (eventId: string, status: string) => {
    try {
      const token = localStorage.getItem('vstock_token');
      const res = await fetch('/api/admin/events', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ eventId, status })
      });
      if (res.ok) {
        alert(`Event status updated to ${status}!`);
        fetchAdminEvents();
      }
    } catch (e) {}
  };

  const handleDeleteEvent = async (eventId: string) => {
    const conf = window.confirm("Are you sure you want to delete this event?");
    if (!conf) return;

    try {
      const token = localStorage.getItem('vstock_token');
      const res = await fetch(`/api/admin/events?eventId=${eventId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        alert('Event deleted successfully.');
        fetchAdminEvents();
      }
    } catch (e) {}
  };

  useEffect(() => {
    if (activeTab === 'admin') {
      fetchAdminEvents();
    }
  }, [activeTab]);

  // Stock Split execution trigger
  const handleAdminStockSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!splitAssetId || !splitRatio) return;

    const ratioNum = parseFloat(splitRatio);
    if (isNaN(ratioNum) || ratioNum <= 0) {
      alert('Invalid split ratio');
      return;
    }

    const confirmSplit = window.confirm(`Are you sure you want to execute a ${ratioNum}:1 stock split for this asset? This will adjust all holdings, open orders, price history, and current asset price.`);
    if (!confirmSplit) return;

    setSplitLoading(true);
    try {
      const res = await fetch('/api/admin/controls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'STOCK_SPLIT',
          assetId: splitAssetId,
          ratio: ratioNum
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to execute stock split');
      }

      alert(data.message || 'Stock split executed successfully!');
      setSplitAssetId('');
      await refreshData();
      if (selectedAsset) {
        await handleSelectAsset(selectedAsset.symbol);
      }
    } catch (err: any) {
      alert(err.message || 'Error executing stock split');
    } finally {
      setSplitLoading(false);
    }
  };

  // Copy Trader Portfolio
  const handleCopyTrader = async (traderId: string) => {
    const confirmCopy = window.confirm("Mirror this trader's holdings? Market trades will execute automatically.");
    if (!confirmCopy) return;

    try {
      const response = await fetch('/api/admin/controls');
      const data = await response.json();
      const targetUser = data.users.find((u: any) => u.id === traderId);
      
      if (!targetUser || !targetUser.holdings || targetUser.holdings.length === 0) {
        alert("This trader has no active holdings to copy.");
        return;
      }

      alert(`Mirroring holdings of ${targetUser.username}...`);
      
      for (const h of targetUser.holdings) {
        await fetch('/api/trade/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            assetId: h.assetId,
            type: 'BUY',
            quantity: Math.max(1, Math.floor(h.quantity))
          })
        });
      }

      refreshData();
      alert("Copy trade synchronized!");
    } catch (e) {
      alert("Copy trading failed.");
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {}
    localStorage.removeItem('vstock_token');
    router.push('/');
  };

  // Filter helper for Timeframe
  const getFilteredHistory = (candles: any[], timeframe: string) => {
    if (timeframe === 'ALL') return candles;
    let sliceCount = 30;
    if (timeframe === '1H') sliceCount = 6;
    if (timeframe === '1D') sliceCount = 12;
    if (timeframe === '1W') sliceCount = 20;
    if (timeframe === '1M') sliceCount = 30;
    if (timeframe === '3M') sliceCount = 90;
    if (timeframe === '1Y') sliceCount = 365;
    return candles.slice(-sliceCount);
  };

  // Custom SVG Portfolio growth line chart
  const drawPortfolioGrowthChart = () => {
    if (!user) return null;
    const historyPoints = portfolioHistory.length > 0 
      ? portfolioHistory.map(p => p.value)
      : [user.netWorth, user.netWorth];
    
    const width = 500;
    const height = 180;
    const padding = 20;
    
    const minVal = Math.min(...historyPoints);
    const maxVal = Math.max(...historyPoints);
    const rawRange = maxVal - minVal;
    
    const paddingVal = rawRange === 0 ? Math.max(10, minVal * 0.05) : rawRange * 0.05;
    const adjustedMin = minVal - paddingVal;
    const adjustedMax = maxVal + paddingVal;
    const adjustedRange = adjustedMax - adjustedMin;
    
    const points = historyPoints.map((val, idx) => {
      const x = padding + (idx * (width - padding * 2)) / Math.max(1, historyPoints.length - 1);
      const y = height - padding - ((val - adjustedMin) / adjustedRange) * (height - padding * 2);
      return { x, y, val };
    });
    
    let pathD = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      pathD += ` L ${points[i].x} ${points[i].y}`;
    }
    
    const areaD = `${pathD} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;
    
    const formatDate = (dateStr: string) => {
      if (!dateStr) return '';
      const d = new Date(dateStr);
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    };

    const firstDate = portfolioHistory.length > 0 ? formatDate(portfolioHistory[0].timestamp) : 'Account Created';
    const lastDate = portfolioHistory.length > 0 ? formatDate(portfolioHistory[portfolioHistory.length - 1].timestamp) : 'Today';

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="label-caps">Portfolio Growth</span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{portfolioChartRange} Performance</span>
        </div>
        <div style={{ position: 'relative', width: '100%', height: `${height}px` }}>
          <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
            {[0, 1, 2, 3, 4].map((i) => {
              const y = padding + (i * (height - padding * 2)) / 4;
              return (
                <line 
                  key={i} 
                  x1={padding} 
                  y1={y} 
                  x2={width - padding} 
                  y2={y} 
                  stroke="rgba(255, 255, 255, 0.03)" 
                  strokeWidth="1" 
                />
              );
            })}
            
            <path d={areaD} fill="rgba(59, 130, 246, 0.04)" />
            <path d={pathD} fill="none" stroke="var(--color-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            
            {points.map((p, idx) => (
              <circle 
                key={idx} 
                cx={p.x} 
                cy={p.y} 
                r="3" 
                fill="var(--color-primary)" 
                stroke="var(--bg-card)" 
                strokeWidth="1.5"
              />
            ))}
          </svg>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
          <span>{firstDate}</span>
          <span>{lastDate}</span>
        </div>
      </div>
    );
  };

  // Custom SVG Donut allocation chart
  const drawDonutChart = (holdings: any[]) => {
    if (!holdings || holdings.length === 0) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '120px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
          No positions currently allocated.
        </div>
      );
    }
    
    let currentAngle = 0;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
        <svg width="100" height="100" viewBox="0 0 42 42" style={{ transform: 'rotate(-90deg)' }}>
          <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="rgba(255,255,255,0.02)" strokeWidth="3"></circle>
          {holdings.map((h, idx) => {
            const totalVal = holdings.reduce((sum, item) => sum + (item.quantity * item.asset.currentPrice), 0);
            const percent = ((h.quantity * h.asset.currentPrice) / totalVal) * 100;
            const strokeDash = `${percent} ${100 - percent}`;
            const strokeOffset = 100 - currentAngle + 25;
            currentAngle += percent;
            
            const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];
            const color = colors[idx % colors.length];
            
            return (
              <circle
                key={h.id}
                cx="21"
                cy="21"
                r="15.915"
                fill="transparent"
                stroke={color}
                strokeWidth="3.2"
                strokeDasharray={strokeDash}
                strokeDashoffset={strokeOffset}
              />
            );
          })}
        </svg>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {holdings.slice(0, 4).map((h, idx) => {
            const totalVal = holdings.reduce((sum, item) => sum + (item.quantity * item.asset.currentPrice), 0);
            const percent = ((h.quantity * h.asset.currentPrice) / totalVal) * 100;
            const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];
            return (
              <div key={h.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: colors[idx % colors.length] }} />
                <span style={{ fontWeight: 600, color: 'white' }}>{h.asset.symbol}</span>
                <span style={{ color: 'var(--text-secondary)' }}>{percent.toFixed(0)}%</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Dynamic Heatmap block grid
  const drawMarketHeatmap = (assetsList: any[]) => {
    return (
      <div className="heatmap-grid">
        {assetsList.slice(0, 10).map((asset) => {
          const isUp = asset.dailyChange >= 0;
          const absChange = Math.min(10, Math.abs(asset.dailyChange));
          const opacity = 0.05 + (absChange / 10) * 0.35;
          const bg = isUp 
            ? `rgba(34, 197, 94, ${opacity})`
            : `rgba(239, 68, 68, ${opacity})`;
          const border = isUp
            ? `1px solid rgba(34, 197, 94, 0.2)`
            : `1px solid rgba(239, 68, 68, 0.2)`;
          return (
            <div 
              key={asset.id} 
              className="heatmap-box"
              onClick={() => handleSelectAsset(asset.symbol)}
              style={{ background: bg, border }}
            >
              <span className="heatmap-symbol">{asset.symbol}</span>
              <span className="heatmap-change" style={{ color: isUp ? '#22c55e' : '#ef4444' }}>
                {isUp ? '+' : ''}{asset.dailyChange.toFixed(1)}%
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  // Performance Returns Calendar
  const drawPerformanceCalendar = () => {
    const days = Array.from({ length: 28 }, (_, i) => {
      const dayNum = i + 1;
      const seedVal = (dayNum * 19) % 100;
      const isGain = seedVal % 3 !== 0;
      const amount = isGain ? (seedVal * 12) : -(seedVal * 10);
      return { dayNum, isGain, amount };
    });

    return (
      <div className="calendar-grid">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, idx) => (
          <div key={idx} style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, textAlign: 'center', paddingBottom: '4px' }}>
            {w}
          </div>
        ))}
        {days.map((d) => {
          const opacity = Math.min(1, 0.05 + (Math.abs(d.amount) / 1200) * 0.4);
          const bg = d.isGain 
            ? `rgba(34, 197, 94, ${opacity})`
            : `rgba(239, 68, 68, ${opacity})`;
          const border = d.isGain
            ? `1px solid rgba(34, 197, 94, 0.15)`
            : `1px solid rgba(239, 68, 68, 0.15)`;
          return (
            <div key={d.dayNum} className="calendar-day" style={{ background: bg, borderColor: border }}>
              <span className="calendar-day-num">{d.dayNum}</span>
              <span className="calendar-day-val" style={{ color: d.isGain ? '#22c55e' : '#ef4444' }}>
                {d.isGain ? '+' : ''}{d.amount}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  // CSV Export holdings
  const exportHoldingsToCSV = () => {
    if (!user || !user.holdings) return;
    const headers = ['Asset,Quantity,Average Price,Market Price,Total Value,P&L\n'];
    const rows = user.holdings.map((h: any) => {
      const totalValue = h.quantity * h.asset.currentPrice;
      const pnl = totalValue - (h.quantity * h.averagePrice);
      return `${h.asset.symbol},${h.quantity},${h.averagePrice},${h.asset.currentPrice},${totalValue},${pnl}`;
    });
    const csvContent = "data:text/csv;charset=utf-8," + headers.concat(rows.join('\n')).join('');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `vstock_holdings_${user.username}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Dynamic Risk indicator calculation
  const getRiskLevel = (trendScore: number) => {
    if (trendScore < 40) return { label: 'Low Risk', color: 'var(--color-green)' };
    if (trendScore < 75) return { label: 'Moderate Risk', color: 'var(--color-gold)' };
    return { label: 'High Risk', color: 'var(--color-red)' };
  };

  // Category filter
  const filteredAssets = assets.filter(a => activeCategory === 'ALL' || a.type === activeCategory);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      
      {/* Top watchlist marquee bar */}
      {assets.length > 0 && <Ticker assets={assets} onSelectAsset={handleSelectAsset} />}

      <div className="dashboard-layout">
        
        {/* Sidebar Nav */}
        <Sidebar 
          user={user} 
          activeTab={activeTab} 
          setActiveTab={setActiveTab} 
          onLogout={handleLogout} 
        />

        <main className="main-content" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

          {/* TOP HEADER NAVIGATION BAR */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
            <div>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'white' }}>Hello, {user ? user.username : 'Trader'}! 👋</h2>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Welcome back to VStock</span>
            </div>
            
            {/* Search Input */}
            {['dashboard', 'market', 'portfolio'].includes(activeTab) ? (
              <div style={{ position: 'relative', width: '300px' }}>
                <input 
                  type="text"
                  placeholder="Search games, assets..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    background: 'rgba(255,255,255,0.02)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '16px',
                    color: 'white',
                    padding: '8px 16px 8px 36px',
                    fontSize: '0.82rem',
                    outline: 'none'
                  }}
                />
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>🔍</span>

                {/* Autocomplete Dropdown */}
                {searchQuery.trim().length > 0 && (
                  <div style={{
                    position: 'absolute',
                    top: '100%',
                    left: 0,
                    width: '100%',
                    background: '#10121d',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    marginTop: '4px',
                    maxHeight: '200px',
                    overflowY: 'auto',
                    zIndex: 9999,
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.5)'
                  }}>
                    {assets
                      .filter(a => 
                        a.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                        a.symbol.toLowerCase().includes(searchQuery.toLowerCase())
                      )
                      .slice(0, 5)
                      .map((asset) => (
                        <div 
                          key={asset.id} 
                          onClick={() => {
                            handleSelectAsset(asset.symbol);
                            setSearchQuery('');
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '8px 12px',
                            cursor: 'pointer',
                            transition: 'background 0.15s',
                            borderBottom: '1px solid rgba(255,255,255,0.02)'
                          }}
                          className="search-result-row"
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.03)'}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                        >
                          <img src={asset.logoUrl} alt={asset.name} style={{ width: '24px', height: '24px', borderRadius: '4px', objectFit: 'cover' }} />
                          <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'white' }}>{asset.name}</span>
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>{asset.symbol}</span>
                          </div>
                          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'white', display: 'flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} />{asset.currentPrice.toFixed(2)}</span>
                        </div>
                      ))}
                    {assets.filter(a => 
                      a.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                      a.symbol.toLowerCase().includes(searchQuery.toLowerCase())
                    ).length === 0 && (
                      <div style={{ padding: '12px', fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                        No assets matched
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ width: '300px' }} />
            )}

            {/* Right widgets */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              {/* VC Balance widget */}
              {user && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(255,255,255,0.02)', padding: '6px 14px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                  <VCoinsIcon size={16} />
                  <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'white' }}>{Math.round(user.vcoins).toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC</span>
                    <span style={{ fontSize: '0.62rem', color: 'var(--color-green)', fontWeight: 600 }}>+350 (Today)</span>
                  </div>
                </div>
              )}
              {/* Notification icon */}
              <div style={{ fontSize: '1rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                🔔
              </div>
              {/* Profile Avatar */}
              {user && (
                <img 
                  src={user.avatar || '/avatars/avatar1.png'} 
                  alt="Profile" 
                  onClick={() => {
                    setViewProfileUserId(null); // Clear search to open own profile
                    setActiveTab('profile');
                  }}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    cursor: 'pointer',
                    ...getFrameStyle(user.equippedFrame || 'default')
                  }}
                />
              )}
            </div>
          </div>

          {/* 0. DEFAULT DASHBOARD LANDING */}
          {activeTab === 'dashboard' && user && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* Financial Metrics Panel */}
              <div className="grid-4">
                {/* Portfolio Value */}
                <div className="v-card" style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span className="label-caps">Portfolio Value</span>
                    <div className="number-large-bold" style={{ marginTop: '4px', fontSize: '22px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <VCoinsIcon size={18} />
                      {user.netWorth.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--color-green)', fontWeight: 600 }}>+12.45% (Today)</span>
                  </div>
                  <svg width="60" height="24" viewBox="0 0 60 24" style={{ alignSelf: 'flex-end', marginBottom: '4px' }}>
                    <path d="M 0 18 Q 15 6 30 14 T 60 4" fill="none" stroke="var(--color-green)" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </div>

                {/* Today's P&L */}
                <div className="v-card" style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span className="label-caps">Today's P&L</span>
                    <div className="number-large-bold" style={{ marginTop: '4px', color: 'var(--color-green)', fontSize: '22px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      +<VCoinsIcon size={18} />
                      {(user.netWorth * 0.012).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--color-green)', fontWeight: 600 }}>+3.21%</span>
                  </div>
                  <svg width="60" height="24" viewBox="0 0 60 24" style={{ alignSelf: 'flex-end', marginBottom: '4px' }}>
                    <path d="M 0 20 Q 15 10 30 8 T 60 2" fill="none" stroke="var(--color-green)" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </div>

                {/* Buying Power */}
                <div className="v-card" style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span className="label-caps">Buying Power</span>
                    <div className="number-large-bold" style={{ marginTop: '4px', fontSize: '22px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <VCoinsIcon size={18} />
                      {user.vcoins.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Cash balance</span>
                  </div>
                  <svg width="60" height="24" viewBox="0 0 60 24" style={{ alignSelf: 'flex-end', marginBottom: '4px' }}>
                    <path d="M 0 12 L 60 12" fill="none" stroke="var(--text-muted)" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </div>

                {/* VC Balance */}
                <div className="v-card" style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span className="label-caps">VC Balance</span>
                    <div className="number-large-bold" style={{ marginTop: '4px', fontSize: '22px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <VCoinsIcon size={16} />
                      {Math.round(user.vcoins).toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--color-green)', fontWeight: 600 }}>+350 (Today)</span>
                  </div>
                  <svg width="60" height="24" viewBox="0 0 60 24" style={{ alignSelf: 'flex-end', marginBottom: '4px' }}>
                    <path d="M 0 20 Q 20 5 40 18 T 60 4" fill="none" stroke="var(--color-gold)" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </div>
              </div>

              {/* Main Content Layout (2-Column Grid matching Screenshot) */}
              <div style={{ display: 'grid', gridTemplateColumns: '2.5fr 1.5fr', gap: '16px' }}>
                
                {/* Left Column: Market Overview, Heatmap, Bottom widgets */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  
                  {/* Market Overview Card */}
                  <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                      <h3 className="card-title">Market Overview</h3>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="tab-btn active" style={{ fontSize: '0.72rem', padding: '4px 8px' }}>Top Gainers</button>
                        <button className="tab-btn" style={{ fontSize: '0.72rem', padding: '4px 8px' }}>Top Losers</button>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {assets.slice(0, 5).map((asset) => {
                        const isUp = (asset.dailyChange ?? 0) >= 0;
                        return (
                          <div key={asset.id} onClick={() => handleSelectAsset(asset.symbol)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid rgba(255,255,255,0.02)', cursor: 'pointer' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleWatchlist(asset.id);
                                }}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: watchlist.some(w => w.id === asset.id) ? 'var(--color-gold)' : 'var(--text-muted)',
                                  cursor: 'pointer',
                                  padding: '4px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '1rem',
                                  transition: 'transform 0.1s'
                                }}
                              >
                                {watchlist.some(w => w.id === asset.id) ? '★' : '☆'}
                              </button>
                              <img src={asset.logoUrl} alt={asset.name} style={{ width: '28px', height: '28px', borderRadius: '4px', objectFit: 'cover' }} />
                              <div style={{ display: 'flex', flexDirection: 'column' }}>
                                <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{asset.symbol}</span>
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{asset.name}</span>
                              </div>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                              <span style={{ fontWeight: 600, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} style={{ color: 'var(--color-gold)' }} />{asset.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              <span style={{ fontSize: '0.72rem', color: isUp ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>
                                {isUp ? '+' : ''}{(asset.dailyChange ?? 0).toFixed(2)}%
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Market Heatmap Card */}
                  <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                      <h3 className="card-title">Market Heatmap</h3>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Interactive performance matrix</span>
                    </div>
                    {drawMarketHeatmap(assets)}
                  </div>

                  {/* Bottom Row: Daily Missions, Streak */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '16px' }}>
                    {/* Daily Missions */}
                    {(() => {
                      const easiest = (() => {
                        if (!user?.dailyMissions || user.dailyMissions.length === 0) return null;
                        const unclaimed = user.dailyMissions.filter((m: any) => !m.claimed);
                        if (unclaimed.length > 0) {
                          const order: Record<string, number> = { EASY: 0, MEDIUM: 1, HARD: 2, LEGENDARY: 3 };
                          return [...unclaimed].sort((a: any, b: any) => {
                            const valA = order[a.difficulty] ?? 0;
                            const valB = order[b.difficulty] ?? 0;
                            return valA - valB;
                          })[0];
                        }
                        return user.dailyMissions[0];
                      })();

                      if (!easiest) {
                        return (
                          <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span className="label-caps" style={{ fontSize: '0.65rem' }}>Daily Quests</span>
                              <button onClick={() => setActiveTab('missions')} className="action-btn" style={{ padding: '4px 8px', fontSize: '0.62rem' }}>
                                Open Mission Center
                              </button>
                            </div>
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>No active missions.</span>
                          </div>
                        );
                      }

                      const percent = Math.min(100, Math.round((easiest.currentCount / easiest.targetCount) * 100));
                      const isCompleted = easiest.isCompleted;
                      const isClaimed = easiest.claimed;
                      const isClaimable = isCompleted && !isClaimed;

                      return (
                        <div className="v-card" onClick={() => setActiveTab('missions')} style={{
                          padding: '16px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px',
                          border: isClaimable ? '1.5px solid #22c55e' : '1px solid rgba(255,255,255,0.03)',
                          boxShadow: isClaimable ? '0 0 15px rgba(34,197,94,0.1)' : 'none',
                          background: isClaimable ? 'linear-gradient(135deg, rgba(34,197,94,0.02) 0%, transparent 100%)' : 'rgba(255,255,255,0.01)',
                          transition: 'all 0.3s',
                          cursor: 'pointer'
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span className="label-caps" style={{ fontSize: '0.65rem', color: isClaimable ? '#22c55e' : 'var(--text-secondary)' }}>
                              {isClaimed ? 'Daily Quest Complete!' : `Today's Quest: ${easiest.difficulty}`}
                            </span>
                            <button onClick={(e) => { e.stopPropagation(); setActiveTab('missions'); }} className="action-btn" style={{ padding: '4px 8px', fontSize: '0.62rem', background: 'rgba(255,255,255,0.02)' }}>
                              Open Mission Center
                            </button>
                          </div>

                          <div>
                            <h4 style={{ fontSize: '0.82rem', fontWeight: 700, color: 'white' }}>{easiest.title || easiest.description}</h4>
                            <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>{easiest.description}</p>
                          </div>

                          {/* Progress */}
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                              <span>Progress</span>
                              <span>{easiest.currentCount} / {easiest.targetCount} ({percent}%)</span>
                            </div>
                            <div className="xp-progress-bar-container" style={{ height: '6px', background: 'rgba(255,255,255,0.02)' }}>
                              <div
                                className="xp-progress-bar-fill"
                                style={{
                                  width: `${percent}%`,
                                  background: isClaimable ? '#22c55e' : 'var(--color-primary)'
                                }}
                              />
                            </div>
                          </div>

                          {/* Footer with rewards and claim */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(255,255,255,0.02)', paddingTop: '10px' }}>
                            <div>
                              <span style={{ display: 'block', fontSize: '0.55rem', color: 'var(--text-muted)' }}>REWARD</span>
                              <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--color-green)' }}>+{easiest.rewardVc || 100} VC / +{easiest.rewardXp || 50} TS</span>
                            </div>

                            <div>
                              {isClaimed ? (
                                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700 }}>✓ Claimed</span>
                              ) : isClaimable ? (
                                <button
                                  onClick={(e) => { e.stopPropagation(); claimMissionReward(easiest.id); }}
                                  className="btn-execute buy"
                                  style={{ padding: '6px 12px', fontSize: '0.68rem', background: '#22c55e', color: 'black', fontWeight: 800, borderRadius: '4px' }}
                                >
                                  Quick Claim
                                </button>
                              ) : (
                                <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Active</span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Streak */}
                    <div className="v-card" style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                      <div style={{ background: 'var(--color-gold-bg)', padding: '10px', borderRadius: '50%', color: 'var(--color-gold)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem' }}>
                        🔥
                      </div>
                      <div>
                        <span className="label-caps" style={{ display: 'block', fontSize: '0.65rem' }}>Trading Streak</span>
                        <span style={{ fontSize: '1.5rem', fontWeight: 800, color: 'white', display: 'block', lineHeight: 1 }}>{user.currentStreak || 0} Days</span>
                        <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '4px' }}>Best Streak: {user.bestStreak || 0} Days</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Portfolio Performance, Recent Activity */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  
                  {/* Portfolio Performance Chart */}
                  <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <h3 className="card-title">Portfolio Performance</h3>
                      <div style={{ display: 'flex', gap: '4px', background: 'rgba(255,255,255,0.02)', padding: '2px', borderRadius: '4px' }}>
                        {['1D', '1W', '1M', '3M', '1Y', 'ALL'].map(t => (
                          <button
                            key={t}
                            onClick={() => setPortfolioChartRange(t)}
                            style={{
                              border: 'none',
                              background: t === portfolioChartRange ? 'rgba(99,102,241,0.15)' : 'none',
                              color: t === portfolioChartRange ? 'var(--color-primary)' : 'var(--text-muted)',
                              fontSize: '0.65rem',
                              padding: '2px 6px',
                              borderRadius: '2px',
                              cursor: 'pointer',
                              fontWeight: 600
                            }}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div style={{ height: '140px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {drawPortfolioGrowthChart()}
                    </div>
                  </div>

                  {/* Watchlist Widget */}
                  <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <h3 className="card-title">Watchlist</h3>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Quick access list</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {watchlist.map((asset) => {
                        const isUp = (asset.dailyChange ?? 0) >= 0;
                        return (
                          <div 
                            key={asset.id} 
                            onClick={() => handleSelectAsset(asset.symbol)}
                            style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'space-between', 
                              paddingBottom: '8px', 
                              borderBottom: '1px solid rgba(255,255,255,0.02)', 
                              cursor: 'pointer' 
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleWatchlist(asset.id);
                                }}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: 'var(--color-gold)',
                                  cursor: 'pointer',
                                  padding: '4px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '0.95rem'
                                }}
                              >
                                ★
                              </button>
                              <img src={asset.logoUrl} alt={asset.name} style={{ width: '24px', height: '24px', borderRadius: '4px', objectFit: 'cover' }} />
                              <span style={{ fontWeight: 600, fontSize: '0.82rem' }}>{asset.symbol}</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              <span style={{ fontWeight: 600, fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '2px' }}>
                                <VCoinsIcon size={10} />
                                {asset.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                              <span style={{ fontSize: '0.72rem', color: isUp ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>
                                {isUp ? '+' : ''}{(asset.dailyChange ?? 0).toFixed(2)}%
                              </span>
                            </div>
                          </div>
                        );
                      })}
                      {watchlist.length === 0 && (
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', padding: '10px 0' }}>
                          No assets watched yet. Click the star ★ next to any asset.
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Recent Activity Log */}
                  <div className="v-card" style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <h3 className="card-title" style={{ marginBottom: '12px' }}>Recent Activity</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1 }}>
                      {walletTransactions.slice(0, 4).map((tx) => {
                        const isCredit = ['DEPOSIT', 'WELCOME_BONUS', 'REFERRAL_REWARD', 'TRADE_SELL'].includes(tx.type);
                        return (
                          <div key={tx.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                            <div>
                              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'white', display: 'block' }}>{tx.detail}</span>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{new Date(tx.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: isCredit ? 'var(--color-green)' : 'var(--color-red)' }}>
                              {isCredit ? '+' : '-'}{tx.amount.toLocaleString(undefined, { maximumFractionDigits: 0 })} VC
                            </span>
                          </div>
                        );
                      })}
                      {walletTransactions.length === 0 && (
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No recent activities.</span>
                      )}
                    </div>
                  </div>

                </div>

              </div>

            </div>
          )}

          {/* 1. TRADE MARKET TERMINAL */}
          {activeTab === 'market' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* SUB-VIEW 1: ASSETS CATALOG LISTING */}
              {marketSubView === 'LIST' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'white' }}>Market</h2>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Trade gaming assets with live market prices</span>
                    </div>
                  </div>

                  {/* Category tabs */}
                  <div className="tabs-container" style={{ margin: 0 }}>
                    {['ALL', 'GAME', 'TREND'].map((cat) => (
                      <button
                        key={cat}
                        className={`tab-btn ${activeCategory === cat ? 'active' : ''}`}
                        onClick={() => setActiveCategory(cat)}
                      >
                        {cat === 'GAME' ? 'GAMES' : cat === 'TREND' ? 'TRENDS' : cat}
                      </button>
                    ))}
                  </div>

                  {/* Assets Catalog Table Card */}
                  <div className="v-card" style={{ padding: '0px', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: 'rgba(255,255,255,0.01)', borderBottom: '1px solid rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}>
                          <th style={{ padding: '14px 16px' }}>Asset</th>
                          <th style={{ padding: '14px 16px' }}>Price</th>
                          <th style={{ padding: '14px 16px' }}>24h Change</th>
                          <th style={{ padding: '14px 16px' }}>Market Cap</th>
                          <th style={{ padding: '14px 16px' }}>Volume</th>
                          <th style={{ padding: '14px 16px', textAlign: 'center', width: '60px' }}>Watch</th>
                        </tr>
                      </thead>
                      <tbody>
                        {assets
                          .filter(a => activeCategory === 'ALL' || a.type === activeCategory)
                          .filter(a => 
                            searchQuery.trim() === '' ||
                            a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            a.symbol.toLowerCase().includes(searchQuery.toLowerCase())
                          )
                          .map((asset) => {
                            const isUp = asset.dailyChange >= 0;
                            const isWatched = watchlist.some(w => w.id === asset.id);
                            return (
                              <tr 
                                key={asset.id} 
                                onClick={() => handleSelectAsset(asset.symbol)}
                                style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', cursor: 'pointer', transition: 'background 0.15s' }}
                                className="table-row-hover"
                              >
                                <td style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <img src={asset.logoUrl} alt={asset.name} style={{ width: '32px', height: '32px', borderRadius: '4px', objectFit: 'cover' }} />
                                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                                    <span style={{ fontWeight: 600, color: 'white' }}>{asset.name}</span>
                                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{asset.symbol}</span>
                                  </div>
                                </td>
                                <td style={{ padding: '12px 16px', fontWeight: 600 }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} />{asset.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></td>
                                <td style={{ padding: '12px 16px', fontWeight: 600, color: isUp ? 'var(--color-green)' : 'var(--color-red)' }}>
                                  {isUp ? '+' : ''}{asset.dailyChange.toFixed(2)}%
                                </td>
                                <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} />{(asset.marketCap / 1000000).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M</span></td>
                                <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{(asset.volume24h / 1000).toFixed(0)}K</td>
                                <td style={{ padding: '12px 16px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                                  <button 
                                    onClick={() => handleToggleWatchlist(asset.id)}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: isWatched ? 'var(--color-gold)' : 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                  >
                                    <Star size={16} fill={isWatched ? 'var(--color-gold)' : 'none'} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SUB-VIEW 2: ASSET DETAILS SCREEN */}
              {marketSubView === 'DETAILS' && selectedAsset && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  
                  {/* Back button & details header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button 
                      onClick={() => { setSelectedAsset(null); setMarketSubView('LIST'); }}
                      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', color: 'white', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}
                    >
                      ← Back
                    </button>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button 
                        onClick={() => handleToggleWatchlist(selectedAsset.id)}
                        style={{ 
                          background: 'rgba(255,255,255,0.02)', 
                          border: '1px solid var(--border-color)', 
                          color: watchlist.some(w => w.id === selectedAsset.id) ? 'var(--color-gold)' : 'white', 
                          padding: '8px 16px', 
                          borderRadius: '4px', 
                          cursor: 'pointer', 
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        <Star size={14} fill={watchlist.some(w => w.id === selectedAsset.id) ? 'var(--color-gold)' : 'none'} />
                        {watchlist.some(w => w.id === selectedAsset.id) ? 'Watched' : 'Watch'}
                      </button>
                      <button 
                        onClick={() => setMarketSubView('TRADE')}
                        style={{ background: 'var(--color-primary)', border: 'none', color: 'white', padding: '8px 24px', borderRadius: '4px', cursor: 'pointer', fontWeight: 600 }}
                      >
                        Trade {selectedAsset.symbol}
                      </button>
                    </div>
                  </div>

                  {/* Asset Details Header Card */}
                  <div className="v-card" style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                      <img src={selectedAsset.logoUrl} alt={selectedAsset.name} style={{ width: '48px', height: '48px', borderRadius: '6px', objectFit: 'cover' }} />
                      <div>
                        <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'white', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          {selectedAsset.name} 
                          <span style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.04)', padding: '2px 8px', borderRadius: '4px', color: 'var(--text-secondary)' }}>{selectedAsset.symbol}</span>
                        </h2>
                        <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)' }}>Game details and real-time statistics</span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '1.6rem', fontWeight: 700, color: 'white', display: 'inline-flex', alignItems: 'center', gap: '6px' }}><VCoinsIcon size={20} />{selectedAsset.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      <span style={{ display: 'block', fontSize: '0.85rem', color: selectedAsset.dailyChange >= 0 ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>
                        {selectedAsset.dailyChange >= 0 ? '+' : ''}{selectedAsset.dailyChange.toFixed(2)}% (24h)
                      </span>
                    </div>
                  </div>

                  {/* Metrics grid cards */}
                  <div className="grid-4">
                    <div className="v-card" style={{ padding: '16px' }}>
                      <span className="label-caps">Market Cap</span>
                      <div style={{ fontSize: '1.1rem', fontWeight: 600, marginTop: '4px', color: 'white', display: 'flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} />{(selectedAsset.marketCap / 1000000).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M</div>
                    </div>
                    <div className="v-card" style={{ padding: '16px' }}>
                      <span className="label-caps">Volume (24h)</span>
                      <div style={{ fontSize: '1.1rem', fontWeight: 600, marginTop: '4px', color: 'white' }}>{(selectedAsset.volume24h / 1000).toFixed(0)}K</div>
                    </div>
                    <div className="v-card" style={{ padding: '16px' }}>
                      <span className="label-caps">24h High / Low</span>
                      <div style={{ fontSize: '1.1rem', fontWeight: 600, marginTop: '4px', color: 'white', display: 'flex', alignItems: 'center', gap: '3px', flexWrap: 'wrap' }}><VCoinsIcon size={12} /> {selectedAsset.highPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / <VCoinsIcon size={12} style={{ margin: '0 2px 0 6px' }} /> {selectedAsset.lowPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    </div>
                    <div className="v-card" style={{ padding: '16px' }}>
                      <span className="label-caps">Outstanding Shares</span>
                      <div style={{ fontSize: '1.1rem', fontWeight: 600, marginTop: '4px', color: 'white' }}>{selectedAsset.outstandingShares.toLocaleString()}</div>
                    </div>
                  </div>

                  {/* Candlestick Chart */}
                  <div className="v-card" style={{ padding: '20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                      <span className="label-caps">Live Price Chart</span>
                      
                      {/* Interval selectors */}
                      <div style={{ display: 'flex', gap: '4px', background: 'rgba(0,0,0,0.2)', padding: '2px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.04)' }}>
                        {['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w', '1M'].map((intv) => {
                          const isActive = chartInterval === intv;
                          return (
                            <button
                              key={intv}
                              onClick={() => setChartInterval(intv)}
                              style={{
                                background: isActive ? 'var(--color-primary)' : 'transparent',
                                border: 'none',
                                color: isActive ? 'white' : 'var(--text-secondary)',
                                padding: '4px 8px',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                borderRadius: '3px',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              {intv}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div style={{ height: '360px' }}>
                      <TradingViewChart 
                        candlestickData={getFilteredHistory(chartCandles, chartTimeframe)} 
                        volumeData={getFilteredHistory(chartVolume, chartTimeframe)} 
                      />
                    </div>
                  </div>

                  {/* Market Intelligence Panel */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '16px' }}>
                    {/* Sentiment Analysis card */}
                    <div className="v-card" style={{ padding: '20px' }}>
                      <h3 className="card-title" style={{ marginBottom: '14px' }}>Market Sentiment</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {/* Bullish */}
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                            <span style={{ color: 'var(--color-green)', fontWeight: 600 }}>🟢 Bullish Index</span>
                            <span style={{ fontWeight: 700 }}>{selectedAsset.aiSentiment > 0 ? (selectedAsset.aiSentiment).toFixed(0) : '0'}%</span>
                          </div>
                          <div style={{ background: 'rgba(255,255,255,0.03)', height: '8px', borderRadius: '4px', overflow: 'hidden' }}>
                            <div style={{ background: 'var(--color-green)', height: '100%', width: `${Math.max(5, selectedAsset.aiSentiment > 0 ? selectedAsset.aiSentiment : 5)}%` }} />
                          </div>
                        </div>

                        {/* Bearish */}
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                            <span style={{ color: 'var(--color-red)', fontWeight: 600 }}>🔴 Bearish Index</span>
                            <span style={{ fontWeight: 700 }}>{selectedAsset.aiSentiment < 0 ? Math.abs(selectedAsset.aiSentiment).toFixed(0) : '0'}%</span>
                          </div>
                          <div style={{ background: 'rgba(255,255,255,0.03)', height: '8px', borderRadius: '4px', overflow: 'hidden' }}>
                            <div style={{ background: 'var(--color-red)', height: '100%', width: `${Math.max(5, selectedAsset.aiSentiment < 0 ? Math.abs(selectedAsset.aiSentiment) : 5)}%` }} />
                          </div>
                        </div>

                        {/* Neutral */}
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>⚪ Neutral Index</span>
                            <span style={{ fontWeight: 700 }}>{(100 - Math.abs(selectedAsset.aiSentiment)).toFixed(0)}%</span>
                          </div>
                          <div style={{ background: 'rgba(255,255,255,0.03)', height: '8px', borderRadius: '4px', overflow: 'hidden' }}>
                            <div style={{ background: 'var(--text-muted)', height: '100%', width: `${Math.max(5, 100 - Math.abs(selectedAsset.aiSentiment))}%` }} />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Events Timeline */}
                    <div className="v-card" style={{ padding: '20px' }}>
                      <h3 className="card-title" style={{ marginBottom: '14px' }}>Intelligence Events & Alerts Timeline</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '180px', overflowY: 'auto' }}>
                        {assetEvents.length === 0 ? (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', display: 'block', padding: '20px' }}>
                            No active intelligence events for {selectedAsset.symbol} on Day 0.
                          </span>
                        ) : (
                          assetEvents.map((ev) => {
                            const isCooling = ev.status === 'COOLING_DOWN';
                            const isActive = ev.status === 'ACTIVE';
                            const isScheduled = ev.status === 'SCHEDULED';
                            
                            const statusColor = isActive 
                              ? 'var(--color-green)' 
                              : isCooling 
                              ? '#eab308' 
                              : isScheduled 
                              ? 'var(--color-primary)' 
                              : 'var(--text-muted)';

                            return (
                              <div key={ev.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', borderRadius: '6px', alignItems: 'center' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'white' }}>{ev.title}</span>
                                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{ev.description}</span>
                                  <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Category: {ev.category} | Impact: <strong style={{ color: 'white' }}>{ev.impactLevel}</strong></span>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <span style={{
                                    fontSize: '0.62rem',
                                    fontWeight: 700,
                                    textTransform: 'uppercase',
                                    padding: '3px 8px',
                                    borderRadius: '4px',
                                    background: `rgba(${isActive ? '34, 197, 94' : isCooling ? '234, 179, 8' : '59, 130, 246'}, 0.08)`,
                                    color: statusColor,
                                    border: `1px solid rgba(${isActive ? '34, 197, 94' : isCooling ? '234, 179, 8' : '59, 130, 246'}, 0.15)`
                                  }}>
                                    {ev.status.replace('_', ' ')}
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Description & metadata */}
                  <div className="v-card" style={{ padding: '20px' }}>
                    <h3 className="card-title" style={{ marginBottom: '10px' }}>Asset Profile</h3>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: '1.5' }}>{selectedAsset.description || 'No description seeded yet for this day 0 asset.'}</p>
                  </div>

                </div>
              )}

              {/* SUB-VIEW 3: TRADING SCREEN */}
              {marketSubView === 'TRADE' && selectedAsset && (
                <div style={{ display: 'grid', gridTemplateColumns: '1.8fr 1fr 1fr', gap: '16px' }}>
                  
                  {/* Left Column: Chart and Recent Trades */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    
                    {/* Header card with back to details link */}
                    <div className="v-card" style={{ padding: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <button 
                        onClick={() => setMarketSubView('DETAILS')}
                        style={{ background: 'none', border: 'none', color: 'var(--color-primary)', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}
                      >
                        ← Back to Details
                      </button>
                      <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'white' }}>{selectedAsset.name} ({selectedAsset.symbol})</span>
                    </div>

                    {/* Chart Card */}
                    <div className="v-card" style={{ padding: '16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                        <span className="label-caps" style={{ fontSize: '0.75rem' }}>Live Chart</span>
                        {/* Compact selectors */}
                        <div style={{ display: 'flex', gap: '2px', background: 'rgba(0,0,0,0.2)', padding: '2px', borderRadius: '4px' }}>
                          {['1m', '5m', '1h', '1d'].map((intv) => {
                            const isActive = chartInterval === intv;
                            return (
                              <button
                                key={intv}
                                onClick={() => setChartInterval(intv)}
                                style={{
                                  background: isActive ? 'var(--color-primary)' : 'transparent',
                                  border: 'none',
                                  color: isActive ? 'white' : 'var(--text-secondary)',
                                  padding: '2px 6px',
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  borderRadius: '3px',
                                  cursor: 'pointer'
                                }}
                              >
                                {intv}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div style={{ height: '240px' }}>
                          <TradingViewChart 
                            candlestickData={getFilteredHistory(chartCandles, chartTimeframe)} 
                            volumeData={getFilteredHistory(chartVolume, chartTimeframe)} 
                          />
                      </div>
                    </div>

                    {/* Recent Trades list */}
                    <div className="v-card" style={{ padding: '16px' }}>
                      <span className="label-caps" style={{ display: 'block', marginBottom: '10px' }}>Recent Trades</span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {recentTrades.slice(0, 6).map((t, idx) => (
                          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                            <span style={{ color: t.type === 'BUY' ? 'var(--color-green)' : 'var(--color-red)' }}>{t.type} {t.quantity} units</span>
                            <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '2px' }}><VCoinsIcon size={11} /> {t.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            <span style={{ color: 'var(--text-muted)' }}>{new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        ))}
                        {recentTrades.length === 0 && (
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>No live trades matched yet.</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Middle Column: Order Book Bids and Asks */}
                  <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <span className="label-caps" style={{ display: 'block' }}>Order Book</span>

                    <div style={{ display: 'grid', gridTemplateRows: '1fr 1fr', gap: '16px', flex: 1 }}>
                      {/* ASKS (SELL orders) */}
                      <div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--color-red)', fontWeight: 600, display: 'block', marginBottom: '8px' }}>SELL QUEUE (ASKS)</span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {orderBookAsks.map((a: any, idx: number) => {
                            const maxAskQty = Math.max(...orderBookAsks.map(x => x.quantity), 1);
                            const fillPercent = (a.quantity / maxAskQty) * 100;
                            return (
                              <div 
                                key={idx} 
                                style={{ 
                                  display: 'flex', 
                                  justifyContent: 'space-between', 
                                  fontSize: '0.75rem',
                                  padding: '4px 6px',
                                  borderRadius: '4px',
                                  background: `linear-gradient(to right, rgba(239, 68, 68, 0.08) ${fillPercent}%, transparent ${fillPercent}%)`,
                                  alignItems: 'center'
                                }}
                              >
                                <span style={{ color: 'var(--color-red)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}><VCoinsIcon size={11} /> {a.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                <span style={{ color: 'white' }}>{a.quantity}</span>
                              </div>
                            );
                          })}
                          {orderBookAsks.length === 0 && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Empty asks depth.</span>
                          )}
                        </div>
                      </div>

                      {/* BIDS (BUY orders) */}
                      <div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--color-green)', fontWeight: 600, display: 'block', marginBottom: '8px' }}>BUY QUEUE (BIDS)</span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {orderBookBids.map((b: any, idx: number) => {
                            const maxBidQty = Math.max(...orderBookBids.map(x => x.quantity), 1);
                            const fillPercent = (b.quantity / maxBidQty) * 100;
                            return (
                              <div 
                                key={idx} 
                                style={{ 
                                  display: 'flex', 
                                  justifyContent: 'space-between', 
                                  fontSize: '0.75rem',
                                  padding: '4px 6px',
                                  borderRadius: '4px',
                                  background: `linear-gradient(to left, rgba(34, 197, 94, 0.08) ${fillPercent}%, transparent ${fillPercent}%)`,
                                  alignItems: 'center'
                                }}
                              >
                                <span style={{ color: 'var(--color-green)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}><VCoinsIcon size={11} /> {b.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                <span style={{ color: 'white' }}>{b.quantity}</span>
                              </div>
                            );
                          })}
                          {orderBookBids.length === 0 && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Empty bids depth.</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Place Order Ticket */}
                  <div className="v-card" style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
                      <button 
                        onClick={() => setOrderType('BUY')}
                        style={{
                          flex: 1,
                          background: orderType === 'BUY' ? 'var(--color-green-bg)' : 'none',
                          border: `1px solid ${orderType === 'BUY' ? 'var(--color-green)' : 'rgba(255,255,255,0.06)'}`,
                          color: orderType === 'BUY' ? 'var(--color-green)' : 'var(--text-muted)',
                          padding: '6px',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontWeight: 600
                        }}
                      >
                        Buy
                      </button>
                      <button 
                        onClick={() => setOrderType('SELL')}
                        style={{
                          flex: 1,
                          background: orderType === 'SELL' ? 'rgba(239, 68, 68, 0.08)' : 'none',
                          border: `1px solid ${orderType === 'SELL' ? 'var(--color-red)' : 'rgba(255,255,255,0.06)'}`,
                          color: orderType === 'SELL' ? 'var(--color-red)' : 'var(--text-muted)',
                          padding: '6px',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontWeight: 600
                        }}
                      >
                        Sell
                      </button>
                    </div>

                    {/* Method Selector tabs */}
                    <div style={{ display: 'flex', gap: '4px', marginBottom: '12px', background: 'rgba(255,255,255,0.02)', padding: '2px', borderRadius: '4px' }}>
                      {['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'].map((method: any) => (
                        <button 
                          key={method}
                          onClick={() => setOrderMethod(method)}
                          style={{
                            flex: 1,
                            background: orderMethod === method ? 'rgba(255,255,255,0.06)' : 'none',
                            border: 'none',
                            color: orderMethod === method ? 'white' : 'var(--text-muted)',
                            padding: '4px',
                            fontSize: '0.65rem',
                            borderRadius: '2px',
                            cursor: 'pointer'
                          }}
                        >
                          {method}
                        </button>
                      ))}
                    </div>

                    {tradeError && <div style={{ color: 'var(--color-red)', fontSize: '0.72rem', margin: '4px 0' }}>{tradeError}</div>}
                    {tradeSuccess && <div style={{ color: 'var(--color-green)', fontSize: '0.72rem', margin: '4px 0' }}>{tradeSuccess}</div>}

                    <form onSubmit={(e) => { e.preventDefault(); setTradeError(''); setTradeSuccess(''); setShowConfirmModal(true); }} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span className="label-caps" style={{ fontSize: '0.65rem' }}>QUANTITY</span>
                        <input 
                          type="number"
                          min="1"
                          value={tradeQty}
                          onChange={(e) => setTradeQty(Math.max(1, parseInt(e.target.value) || 0))}
                          style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', color: 'white', padding: '8px', fontSize: '0.85rem', outline: 'none', borderRadius: '4px' }}
                        />
                      </div>

                      {(orderMethod === 'LIMIT' || orderMethod === 'STOP_LIMIT') && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <span className="label-caps" style={{ fontSize: '0.65rem' }}>LIMIT PRICE</span>
                          <input 
                            type="number"
                            step="0.01"
                            value={limitPrice}
                            onChange={(e) => setLimitPrice(e.target.value)}
                            style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', color: 'white', padding: '8px', fontSize: '0.85rem', outline: 'none', borderRadius: '4px' }}
                            required
                          />
                        </div>
                      )}

                      {(orderMethod === 'STOP' || orderMethod === 'STOP_LIMIT') && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <span className="label-caps" style={{ fontSize: '0.65rem' }}>TRIGGER PRICE</span>
                          <input 
                            type="number"
                            step="0.01"
                            value={stopPrice}
                            onChange={(e) => setStopPrice(e.target.value)}
                            style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', color: 'white', padding: '8px', fontSize: '0.85rem', outline: 'none', borderRadius: '4px' }}
                            required
                          />
                        </div>
                      )}

                      {/* Calculations details */}
                      <div style={{ background: 'rgba(255,255,255,0.01)', padding: '10px', borderRadius: '4px', fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '6px', border: '1px solid rgba(255,255,255,0.02)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Fee</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}><VCoinsIcon size={11} /> {(tradeQty * (parseFloat(limitPrice) || selectedAsset.currentPrice) * 0.002).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed rgba(255,255,255,0.04)', paddingTop: '6px', fontWeight: 600 }}>
                          <span>Total</span>
                          <span style={{ color: orderType === 'BUY' ? 'var(--color-green)' : 'var(--color-red)', display: 'inline-flex', alignItems: 'center', gap: '2px' }}><VCoinsIcon size={11} /> {(tradeQty * (parseFloat(limitPrice) || selectedAsset.currentPrice) * (orderType === 'BUY' ? 1.002 : 0.998)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      </div>

                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>Available Balance: <VCoinsIcon size={11} style={{ margin: '0 2px 0 4px' }} /> {user ? user.vcoins.toLocaleString('en-IN', { maximumFractionDigits: 0 }) : 0}</span>
                      </div>

                      <button
                        type="submit"
                        disabled={tradeLoading}
                        style={{
                          background: orderType === 'BUY' ? 'var(--color-green)' : 'var(--color-red)',
                          border: 'none',
                          color: 'white',
                          padding: '10px',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontWeight: 700,
                          fontSize: '0.9rem',
                          marginTop: '4px'
                        }}
                      >
                        {tradeLoading ? 'Confirming...' : `${orderType === 'BUY' ? 'Buy' : 'Sell'} ${selectedAsset.symbol}`}
                      </button>
                    </form>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* 2. DENSE PORTFOLIO TAB */}
          {activeTab === 'portfolio' && user && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* Portfolio Performance Summary Header Cards */}
              <div className="grid-4">
                {/* Total Value */}
                <div className="v-card" style={{ padding: '16px' }}>
                  <span className="label-caps">Total Value</span>
                  <div className="number-large-bold" style={{ marginTop: '4px', fontSize: '22px', color: 'white', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <VCoinsIcon size={18} />
                    {user.netWorth.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--color-green)', fontWeight: 600 }}>+12.45% (Today)</span>
                </div>

                {/* Total Invested */}
                <div className="v-card" style={{ padding: '16px' }}>
                  <span className="label-caps">Total Invested</span>
                  <div className="number-large-bold" style={{ marginTop: '4px', fontSize: '22px', color: 'white', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <VCoinsIcon size={18} />
                    {user.holdingsValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Holdings cost</span>
                </div>

                {/* Today's P/L */}
                <div className="v-card" style={{ padding: '16px' }}>
                  <span className="label-caps">Today's P&L</span>
                  <div className="number-large-bold" style={{ marginTop: '4px', fontSize: '22px', color: 'var(--color-green)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    +<VCoinsIcon size={18} />
                    {(user.netWorth * 0.012).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--color-green)', fontWeight: 600 }}>+3.21%</span>
                </div>

                {/* Total Return */}
                <div className="v-card" style={{ padding: '16px' }}>
                  <span className="label-caps">Total Return</span>
                  {(() => {
                    const startingCapital = 499;
                    const totalReturnVal = user.netWorth - startingCapital;
                    const totalReturnPct = ((user.netWorth - startingCapital) / startingCapital) * 100;
                    const isPositive = totalReturnVal >= 0;
                    return (
                      <>
                        <div className="number-large-bold" style={{ marginTop: '4px', fontSize: '22px', color: isPositive ? 'var(--color-green)' : 'var(--color-red)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {isPositive ? '+' : ''}
                          <VCoinsIcon size={18} />
                          {totalReturnVal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </div>
                        <span style={{ fontSize: '0.72rem', color: isPositive ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>
                          {isPositive ? '+' : ''}{totalReturnPct.toFixed(2)}%
                        </span>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Sub-Tabs Bar */}
              <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                {(['HOLDINGS', 'ALLOCATION', 'PERFORMANCE', 'HISTORY'] as const).map((sub) => (
                  <button
                    key={sub}
                    onClick={() => setPortfolioSubTab(sub)}
                    className={`tab-btn ${portfolioSubTab === sub ? 'active' : ''}`}
                    style={{ fontSize: '0.8rem', padding: '6px 12px' }}
                  >
                    {sub}
                  </button>
                ))}
              </div>

              {/* SUB-VIEW 1: HOLDINGS TABLE & ORDERS */}
              {portfolioSubTab === 'HOLDINGS' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  
                  {/* Holdings Table */}
                  <div className="v-card" style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <h2 className="card-title">Holdings</h2>
                      <button 
                        onClick={exportHoldingsToCSV} 
                        className="action-btn"
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', padding: '4px 10px' }}
                      >
                        <Download size={12} />
                        <span>Export CSV</span>
                      </button>
                    </div>

                    <div className="v-table-container">
                      <table className="v-table">
                        <thead>
                          <tr>
                            <th>Asset</th>
                            <th>Shares</th>
                            <th>Avg. Price</th>
                            <th>Current Price</th>
                            <th>Value</th>
                            <th>P/L</th>
                            <th>P/L %</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {user.holdings
                            .filter((h: any) => 
                              searchQuery.trim() === '' ||
                              h.asset.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                              h.asset.symbol.toLowerCase().includes(searchQuery.toLowerCase())
                            )
                            .map((h: any) => {
                            const currentVal = h.quantity * h.asset.currentPrice;
                            const cost = h.quantity * h.averagePrice;
                            const pnl = currentVal - cost;
                            const pnlPercent = cost > 0 ? (pnl / cost) * 100 : 0;
                            const isUp = pnl >= 0;

                            return (
                              <tr key={h.id}>
                                <td style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                                  <img src={h.asset.logoUrl} alt={h.asset.name} style={{ width: '24px', height: '24px', borderRadius: '4px', objectFit: 'cover' }} />
                                  <span>{h.asset.symbol}</span>
                                </td>
                                <td>{h.quantity.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                                <td><span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} />{h.averagePrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></td>
                                <td><span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} />{h.asset.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></td>
                                <td><span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} />{currentVal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span></td>
                                <td style={{ color: isUp ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>{isUp ? '+' : '-'}<VCoinsIcon size={12} />{Math.abs(pnl).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                                </td>
                                <td style={{ color: isUp ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>
                                  {isUp ? '+' : ''}{pnlPercent.toFixed(2)}%
                                </td>
                                <td>
                                  <button 
                                    className="action-btn"
                                    style={{ background: 'var(--color-green-bg)', color: 'var(--color-green)', border: '1px solid rgba(34,197,94,0.2)', marginRight: '6px' }}
                                    onClick={() => handleSelectAsset(h.asset.symbol)}
                                  >
                                    Trade
                                  </button>
                                  <button 
                                    className="action-btn"
                                    style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--color-red)', border: '1px solid rgba(239, 68, 68, 0.2)' }}
                                    onClick={() => {
                                      setSelectedAsset(h.asset);
                                      setOrderType('SELL');
                                      setTradeQty(Math.floor(h.quantity));
                                      setActiveTab('market');
                                      setMarketSubView('TRADE');
                                    }}
                                  >
                                    Liquidate
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                          {user.holdings.length === 0 && (
                            <tr>
                              <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No positions in portfolio.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Open Orders */}
                  <div className="v-card" style={{ padding: '16px' }}>
                    <h2 className="card-title" style={{ marginBottom: '12px' }}>Open Orders</h2>
                    <div className="v-table-container">
                      <table className="v-table">
                        <thead>
                          <tr>
                            <th>Asset</th>
                            <th>Type</th>
                            <th>Method</th>
                            <th>Price</th>
                            <th>Trigger</th>
                            <th>Filled</th>
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {userOrders.filter(o => o.status === 'PENDING' || o.status === 'PARTIALLY_FILLED').map((o: any) => (
                            <tr key={o.id}>
                              <td style={{ fontWeight: 600 }}>{o.asset.symbol}</td>
                              <td style={{ color: o.type === 'BUY' ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>{o.type}</td>
                              <td>{o.orderMethod}</td>
                              <td>{o.price ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} />{o.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span> : '-'}</td>
                              <td>{o.stopPrice ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} />{o.stopPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span> : '-'}</td>
                              <td>{o.filledQty} / {o.quantity}</td>
                              <td style={{ fontWeight: 600 }}>{o.status}</td>
                              <td>
                                <button
                                  onClick={() => handleCancelOrder(o.id)}
                                  className="action-btn"
                                  style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--color-red)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '3px 8px', fontSize: '0.72rem' }}
                                >
                                  Cancel
                                </button>
                              </td>
                            </tr>
                          ))}
                          {userOrders.filter(o => o.status === 'PENDING' || o.status === 'PARTIALLY_FILLED').length === 0 && (
                            <tr>
                              <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No open orders.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Order History */}
                  <div className="v-card" style={{ padding: '16px' }}>
                    <h2 className="card-title" style={{ marginBottom: '12px' }}>Order History</h2>
                    <div className="v-table-container">
                      <table className="v-table">
                        <thead>
                          <tr>
                            <th>Asset</th>
                            <th>Type</th>
                            <th>Method</th>
                            <th>Price</th>
                            <th>Filled</th>
                            <th>Status</th>
                            <th>Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {userOrders.filter(o => o.status !== 'PENDING' && o.status !== 'PARTIALLY_FILLED').slice(0, 8).map((o: any) => (
                            <tr key={o.id}>
                              <td style={{ fontWeight: 600 }}>{o.asset.symbol}</td>
                              <td style={{ color: o.type === 'BUY' ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>{o.type}</td>
                              <td>{o.orderMethod}</td>
                              <td>{o.price ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} />{o.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span> : '-'}</td>
                              <td>{o.filledQty} / {o.quantity}</td>
                              <td style={{ color: o.status === 'FILLED' ? 'var(--color-green)' : 'var(--text-muted)', fontWeight: 600 }}>{o.status}</td>
                              <td>{new Date(o.timestamp).toLocaleDateString()}</td>
                            </tr>
                          ))}
                          {userOrders.filter(o => o.status !== 'PENDING' && o.status !== 'PARTIALLY_FILLED').length === 0 && (
                            <tr>
                              <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No past orders.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </div>
              )}

              {/* SUB-VIEW 2: ALLOCATION CHART */}
              {portfolioSubTab === 'ALLOCATION' && (
                <div className="v-card" style={{ padding: '20px' }}>
                  <h3 className="card-title" style={{ marginBottom: '14px' }}>Portfolio Asset Allocation</h3>
                  {drawDonutChart(user.holdings)}
                </div>
              )}

              {/* SUB-VIEW 3: PERFORMANCE CHART */}
              {portfolioSubTab === 'PERFORMANCE' && (
                <div className="v-card" style={{ padding: '20px' }}>
                  <h3 className="card-title" style={{ marginBottom: '10px' }}>Portfolio Value Trend</h3>
                  <div style={{ height: '300px' }}>
                    {drawPortfolioGrowthChart()}
                  </div>
                </div>
              )}

              {/* SUB-VIEW 4: WALLET / HISTORY LEDGER */}
              {portfolioSubTab === 'HISTORY' && (
                <div className="v-card" style={{ padding: '20px' }}>
                  <h3 className="card-title" style={{ marginBottom: '14px' }}>Payment Ledger History</h3>
                  <div className="v-table-container">
                    <table className="v-table">
                      <thead>
                        <tr>
                          <th>Type</th>
                          <th>Description</th>
                          <th>Amount</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {walletTransactions.map((tx) => {
                          const isCredit = ['DEPOSIT', 'WELCOME_BONUS', 'REFERRAL_REWARD', 'TRADE_SELL'].includes(tx.type);
                          return (
                            <tr key={tx.id}>
                              <td style={{ fontWeight: 700, color: isCredit ? 'var(--color-green)' : 'var(--color-red)' }}>{tx.type}</td>
                              <td style={{ color: 'var(--text-secondary)' }}>{tx.detail}</td>
                              <td style={{ fontWeight: 600, color: isCredit ? 'var(--color-green)' : 'var(--color-red)' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>{isCredit ? '+' : '-'}<VCoinsIcon size={12} />{tx.amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                              </td>
                              <td style={{ color: 'var(--text-muted)' }}>{new Date(tx.timestamp).toLocaleString()}</td>
                            </tr>
                          );
                        })}
                        {walletTransactions.length === 0 && (
                          <tr>
                            <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No transactions found.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* 3. SOCIAL HUB */}
          {activeTab === 'social' && (
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.2fr', gap: '16px' }}>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                
                {/* Submit predictions */}
                <div className="v-card" style={{ padding: '16px' }}>
                  <h2 className="card-title" style={{ marginBottom: '12px' }}>Submit Forecast Prediction</h2>
                  <form onSubmit={handlePostPrediction} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr) auto', gap: '12px', alignItems: 'flex-end' }}>
                    <div className="input-group">
                      <span className="input-label">ASSET</span>
                      <select 
                        className="input-field" 
                        value={predAssetId} 
                        onChange={(e) => setPredAssetId(e.target.value)}
                        required
                        style={{ background: '#1f2937' }}
                      >
                        <option value="">-- Choose Asset --</option>
                        {assets.map(a => (
                          <option key={a.id} value={a.id}>{a.symbol}</option>
                        ))}
                      </select>
                    </div>

                    <div className="input-group">
                      <span className="input-label">DIRECTION</span>
                      <select 
                        className="input-field" 
                        value={predType} 
                        onChange={(e) => setPredType(e.target.value as any)}
                        style={{ background: '#1f2937' }}
                      >
                        <option value="RISE">RISE (Bullish)</option>
                        <option value="FALL">FALL (Bearish)</option>
                      </select>
                    </div>

                    <div className="input-group">
                      <span className="input-label">TIME</span>
                      <select 
                        className="input-field" 
                        value={predMins} 
                        onChange={(e) => setPredMins(e.target.value)}
                        style={{ background: '#1f2937' }}
                      >
                        <option value="2">2 Mins (Speed test)</option>
                        <option value="5">5 Mins</option>
                        <option value="15">15 Mins</option>
                      </select>
                    </div>

                    <button type="submit" className="action-btn" style={{ padding: '10px 16px', borderRadius: '8px' }}>Submit</button>
                  </form>
                </div>

                {/* Predictions feed */}
                <div>
                  <h2 className="section-title" style={{ fontSize: '1.1rem', marginBottom: '12px' }}>Predictions Hub Feed</h2>
                  
                  <div className="v-table-container">
                    <table className="v-table">
                      <thead>
                        <tr>
                          <th>Trader</th>
                          <th>Asset</th>
                          <th>Forecast</th>
                          <th>Resolution Time</th>
                          <th>Result</th>
                        </tr>
                      </thead>
                      <tbody>
                        {predictions.map((p) => {
                          const isRise = p.type === 'RISE';
                          return (
                            <tr key={p.id}>
                              <td style={{ fontWeight: 600 }}>@{p.user.username}</td>
                              <td style={{ fontWeight: 600 }}>{p.asset.symbol}</td>
                              <td style={{ color: isRise ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>
                                {p.type === 'RISE' ? '▲ RISE' : '▼ FALL'}
                              </td>
                              <td>{new Date(p.targetDate).toLocaleTimeString()}</td>
                              <td>
                                {p.isResolved ? (
                                  <span style={{ color: p.isCorrect ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>
                                    {p.isCorrect ? (
                                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                                        Correct (+1,000 VCoins)
                                      </span>
                                    ) : 'Incorrect'}
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--color-gold)', fontWeight: 600 }}>Pending Tick</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>

              {/* Public Copiers */}
              <div className="v-card" style={{ padding: '16px' }}>
                <span className="label-caps">Public Traders Catalog</span>
                <div className="v-table-container" style={{ marginTop: '12px' }}>
                  <table className="v-table">
                    <thead>
                      <tr>
                        <th>Trader</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {traders.map((t) => (
                        <tr key={t.id}>
                          <td style={{ fontWeight: 600 }}>
                            <div>@{t.username}</div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Lv.{t.level} • {t.rank}</div>
                          </td>
                          <td>
                            <button 
                              className="action-btn"
                              style={{ fontSize: '0.72rem', padding: '4px 8px', background: 'rgba(34, 197, 94, 0.1)', color: 'var(--color-green)', border: '1px solid rgba(34, 197, 94, 0.2)' }}
                              onClick={() => handleCopyTrader(t.id)}
                            >
                              Mirror
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* 4. CLANS ARENA TAB */}
          {activeTab === 'clans' && (
            <div>
              {user?.clan ? (
                /* User is in a Clan: Show Chat and Challenge stats */
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.2fr', gap: '16px' }}>
                  
                  {/* Clan Chatroom console */}
                  <div className="v-card" style={{ display: 'flex', flexDirection: 'column', height: '550px', padding: '16px' }}>
                    <div style={{ paddingBottom: '12px', borderBottom: '1px solid var(--border-color)', marginBottom: '12px' }}>
                      <h2 className="card-title">{user.clan.name} Workspace</h2>
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>{user.clan.description}</p>
                    </div>

                    {/* Messages list */}
                    <div style={{ flexGrow: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', paddingRight: '6px', marginBottom: '12px' }}>
                      {clanChat.map((msg) => (
                        <div key={msg.id} style={{ fontSize: '0.8rem', padding: '4px 0', borderBottom: '1px dashed rgba(255,255,255,0.02)' }}>
                          <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>@{msg.username}</span>
                          <span style={{ color: 'var(--text-muted)', marginLeft: '8px', fontSize: '0.7rem' }}>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                          <p style={{ color: 'var(--text-primary)', marginTop: '2px', lineHeight: '1.4' }}>{msg.content}</p>
                        </div>
                      ))}
                      <div ref={chatBottomRef} />
                    </div>

                    {/* Text input form */}
                    <form onSubmit={handleSendChatMessage} style={{ display: 'flex', gap: '8px' }}>
                      <input 
                        type="text" 
                        placeholder="Discuss coordinates..." 
                        className="input-field" 
                        style={{ flexGrow: 1 }}
                        value={newChatMessage}
                        onChange={(e) => setNewChatMessage(e.target.value)}
                      />
                      <button type="submit" className="action-btn" style={{ padding: '10px 14px' }}>
                        <Send size={14} />
                      </button>
                    </form>
                  </div>

                  {/* Clan challenge card */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div className="v-card">
                      <h2 className="card-title" style={{ marginBottom: '12px' }}>Weekly Challenges</h2>
                      
                      <div className="v-table-container">
                        <table className="v-table">
                          <thead>
                            <tr>
                              <th>Quest</th>
                              <th>Target</th>
                              <th>Reward</th>
                            </tr>
                          </thead>
                          <tbody>
                            {clans.find(c => c.id === user.clan.id)?.challenges.map((c: any) => (
                              <tr key={c.id}>
                                <td style={{ fontWeight: 600 }}>
                                  <div>{c.name}</div>
                                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Expires: {new Date(c.expiresAt).toLocaleDateString()}</div>
                                </td>
                                <td>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                                    <VCoinsIcon size={10} style={{ marginRight: '2px' }} />
                                    {c.currentValue.toLocaleString()}
                                    <span style={{ margin: '0 4px', color: 'var(--text-muted)' }}>/</span>
                                    <VCoinsIcon size={10} style={{ marginRight: '2px' }} />
                                    {c.targetValue.toLocaleString()}
                                  </span>
                                </td>
                                <td style={{ color: 'var(--color-green)', fontWeight: 600 }}>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                                    +<VCoinsIcon size={10} style={{ marginRight: '2px', color: 'var(--color-green)' }} />
                                    {c.rewardCoins.toLocaleString()}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="v-card">
                      <h2 className="card-title" style={{ marginBottom: '12px' }}>Clan Level Statistics</h2>
                      <div className="v-table-container">
                        <table className="v-table">
                          <tbody>
                            <tr>
                              <td style={{ color: 'var(--text-secondary)' }}>Clan Level</td>
                              <td style={{ fontWeight: 600, textAlign: 'right' }}>Level {clans.find(c => c.id === user.clan.id)?.level || 1}</td>
                            </tr>
                            <tr>
                              <td style={{ color: 'var(--text-secondary)' }}>Aggregate Value</td>
                              <td style={{ fontWeight: 600, color: 'var(--color-green)', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}><VCoinsIcon size={12} />{(clans.find(c => c.id === user.clan.id)?.portfolioValue || 0).toLocaleString()}</span>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                </div>
              ) : (
                /* User is NOT in a Clan: Show Creation Form or Leaderboard depending on clanSubView */
                <div>
                  {clanSubView === 'LIST' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'white' }}>Public Clans & Guilds Leaderboards</h2>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Join an existing group or build your own alliance</span>
                        </div>
                        <button 
                          className="btn-execute buy" 
                          style={{ padding: '8px 16px', fontSize: '0.85rem' }}
                          onClick={() => setClanSubView('CREATE')}
                        >
                          Create Clan / Guild
                        </button>
                      </div>

                      <div className="v-card" style={{ padding: '20px' }}>
                        <div className="v-table-container">
                          <table className="v-table">
                            <thead>
                              <tr>
                                <th>Rank</th>
                                <th>Clan / Guild Name</th>
                                <th>Members</th>
                                <th>Collective Value</th>
                                <th>Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {clans.map((clan, idx) => (
                                <tr key={clan.id}>
                                  <td style={{ fontWeight: 600 }}>#{idx + 1}</td>
                                  <td style={{ fontWeight: 600 }}>{clan.name}</td>
                                  <td>{clan.members.length} / 50</td>
                                  <td style={{ color: 'var(--color-green)', fontWeight: 600 }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}><VCoinsIcon size={11} />{clan.portfolioValue.toLocaleString()}</span>
                                  </td>
                                  <td>
                                    <button 
                                      className="action-btn"
                                      onClick={() => handleJoinClan(clan.id)}
                                    >
                                      Join Clan
                                    </button>
                                  </td>
                                </tr>
                              ))}
                              {clans.length === 0 && (
                                <tr>
                                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No clans found. Create one to begin!</td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '600px', margin: '0 auto' }}>
                      <div>
                        <button 
                          onClick={() => setClanSubView('LIST')}
                          style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', padding: 0 }}
                        >
                          &larr; Back to Clans
                        </button>
                      </div>

                      <div className="v-card" style={{ padding: '24px' }}>
                        <h2 className="card-title" style={{ marginBottom: '4px', fontSize: '1.25rem' }}>Forge a Clan / Guild Alliance</h2>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '20px' }}>Create a guild to pool resources, compete in clan rewards, and dominate the league together.</span>
                        
                        <form onSubmit={handleCreateClan} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                          <div className="input-group">
                            <span className="input-label">CLAN / GUILD NAME</span>
                            <input 
                              type="text" 
                              placeholder="e.g. Apex Predators" 
                              className="input-field"
                              value={newClanName}
                              onChange={(e) => setNewClanName(e.target.value)}
                              required
                            />
                          </div>

                          <div className="input-group">
                            <span className="input-label">DESCRIPTION / MANIFESTO</span>
                            <textarea 
                              placeholder="What is your clan's strategy, manifesto, and entry rules?" 
                              className="input-field"
                              rows={5}
                              value={newClanDesc}
                              onChange={(e) => setNewClanDesc(e.target.value)}
                              required
                              style={{ resize: 'none' }}
                            />
                          </div>

                          <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                            <button 
                              type="button" 
                              className="action-btn"
                              style={{ flex: 1, padding: '12px' }}
                              onClick={() => setClanSubView('LIST')}
                            >
                              Cancel
                            </button>
                            <button 
                              type="submit" 
                              className="btn-execute buy"
                              style={{ flex: 1, padding: '12px' }}
                            >
                              Create Clan
                            </button>
                          </div>
                        </form>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 5. MISSIONS & REWARDS VIEW TAB (REWARDS HUB) */}
          {activeTab === 'missions' && user && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Rewards Hub Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                <div>
                  <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'white', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    Mission Center
                    {user.isPremium ? (
                      <span style={{ fontSize: '0.72rem', background: 'rgba(234, 179, 8, 0.1)', border: '1px solid rgba(234, 179, 8, 0.2)', color: '#eab308', padding: '2px 8px', borderRadius: '4px', fontWeight: 700 }}>
                        👑 PREMIUM PASS ACTIVE
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.72rem', background: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(255, 255, 255, 0.1)', color: 'var(--text-secondary)', padding: '2px 8px', borderRadius: '4px' }}>
                        FREE SEASON PASS
                      </span>
                    )}
                  </h2>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Complete daily, weekly, and seasonal quests to unlock Battle Pass tiers</span>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button onClick={() => loadMissionsHub()} className="action-btn" style={{ padding: '6px 12px', fontSize: '0.72rem', background: 'rgba(255,255,255,0.02)' }}>
                    Sync Progress
                  </button>
                </div>
              </div>

              {/* Sub tabs navigation */}
              <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid rgba(255,255,255,0.02)', paddingBottom: '8px' }}>
                {[
                  { id: 'DAILY', label: 'Daily Quests' },
                  { id: 'WEEKLY', label: 'Weekly Milestones' },
                  { id: 'SEASON', label: 'Seasonal Missions' },
                  { id: 'ACHIEVEMENT', label: 'Achievements' }
                ].map(sub => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setMissionsSubTab(sub.id as any)}
                    className="action-btn"
                    style={{
                      padding: '8px 16px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      background: missionsSubTab === sub.id ? 'var(--color-primary)' : 'rgba(255,255,255,0.02)',
                      color: missionsSubTab === sub.id ? 'black' : 'white',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {/* Loader */}
              {loadingMissionsHub ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '60px', color: 'var(--text-secondary)' }}>
                  Loading Quest Data...
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '1.8fr 1fr', gap: '20px' }}>
                  
                  {/* Left Column: Active Quest Cards */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span className="label-caps" style={{ fontSize: '0.7rem' }}>
                        {missionsSubTab} CHALLENGES
                      </span>
                      {missionsSubTab === 'DAILY' && (
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          Resets in: {missionsHubData.hoursRemaining} Hours
                        </span>
                      )}
                    </div>

                    {(() => {
                      const list =
                        missionsSubTab === 'DAILY' ? missionsHubData.daily
                        : missionsSubTab === 'WEEKLY' ? missionsHubData.weekly
                        : missionsSubTab === 'SEASON' ? missionsHubData.season
                        : missionsHubData.achievements;

                      if (!list || list.length === 0) {
                        return (
                          <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-secondary)', background: 'rgba(255,255,255,0.01)', borderRadius: '8px', border: '1px dashed rgba(255,255,255,0.05)' }}>
                            No active quests for this category.
                          </div>
                        );
                      }

                      return list.map((m: any) => {
                        const pct = Math.min(100, Math.floor((m.progress / m.targetValue) * 100));
                        const isCompleted = m.completed;
                        const isClaimed = m.claimed;

                        // Colors by difficulty
                        let difficultyColor = '#22c55e'; // easy
                        if (m.difficulty === 'MEDIUM') difficultyColor = '#f59e0b';
                        else if (m.difficulty === 'HARD') difficultyColor = '#ef4444';
                        else if (m.difficulty === 'LEGENDARY') difficultyColor = '#a855f7';

                        // Green card style if completed but unclaimed
                        const isClaimable = isCompleted && !isClaimed;
                        const cardStyle: React.CSSProperties = {
                          padding: '16px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px',
                          border: isClaimable ? '1.5px solid #22c55e' : '1px solid rgba(255,255,255,0.03)',
                          boxShadow: isClaimable ? '0 0 15px rgba(34,197,94,0.15)' : 'none',
                          background: isClaimable ? 'linear-gradient(135deg, rgba(34,197,94,0.05) 0%, transparent 100%)' : 'rgba(255,255,255,0.01)',
                          transition: 'all 0.3s'
                        };

                        return (
                          <div className="v-card" style={cardStyle} key={m.id}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <div>
                                <h4 style={{ fontSize: '0.92rem', fontWeight: 800, color: 'white' }}>{m.title}</h4>
                                <p style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px' }}>{m.description}</p>
                              </div>
                              <span style={{ fontSize: '0.6rem', color: difficultyColor, border: `1px solid ${difficultyColor}`, padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
                                {m.difficulty}
                              </span>
                            </div>

                            {/* Progress bar */}
                            <div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                                <span>Progress</span>
                                <span>{m.progress} / {m.targetValue} ({pct}%)</span>
                              </div>
                              <div className="xp-progress-bar-container" style={{ height: '6px', background: 'rgba(255,255,255,0.02)' }}>
                                <div
                                  className="xp-progress-bar-fill"
                                  style={{
                                    width: `${pct}%`,
                                    background: isClaimable ? '#22c55e' : 'var(--color-primary)'
                                  }}
                                />
                              </div>
                            </div>

                            {/* Footer / Claim Button */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(255,255,255,0.02)', paddingTop: '10px' }}>
                              <div style={{ display: 'flex', gap: '12px' }}>
                                <div>
                                  <span style={{ display: 'block', fontSize: '0.58rem', color: 'var(--text-muted)' }}>VCOINS</span>
                                  <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--color-green)' }}>+{m.rewardVc} VC</span>
                                </div>
                                <div>
                                  <span style={{ display: 'block', fontSize: '0.58rem', color: 'var(--text-muted)' }}>TRADER SCORE</span>
                                  <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--color-indigo)' }}>+{m.rewardXp} TS</span>
                                </div>
                              </div>

                              <div>
                                {isClaimed ? (
                                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                                    ✓ Claimed
                                  </span>
                                ) : isClaimable ? (
                                  <button
                                    onClick={() => claimMissionReward(m.id)}
                                    className="btn-execute buy"
                                    style={{ padding: '6px 16px', fontSize: '0.74rem', background: '#22c55e', color: 'black', fontWeight: 800, borderRadius: '4px' }}
                                  >
                                    Claim Reward
                                  </button>
                                ) : (
                                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                                    In Progress
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>

                  {/* Right Column: Trader Level Rewards Roadmap */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <span className="label-caps" style={{ fontSize: '0.7rem' }}>TRADER REWARDS ROADMAP</span>
                    
                    {/* Trader Level Summary Card */}
                    <div className="v-card" style={{ padding: '20px', background: 'linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%)', border: '1px solid rgba(99,102,241,0.2)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700, display: 'block' }}>YOUR TRADER LEVEL</span>
                          <span style={{ fontSize: '1.6rem', fontWeight: 900, color: 'white' }}>Level {user?.level || 1}</span>
                        </div>
                        <div style={{ width: '42px', height: '42px', borderRadius: '50%', background: 'rgba(99,102,241,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
                          ⚡
                        </div>
                      </div>

                      {/* TS Progress */}
                      <div style={{ marginTop: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                          <span>Trader Score (TS)</span>
                          <span>{(user?.currentXp || 0).toLocaleString()} / {(user?.xpToNextLevel || 100).toLocaleString()} TS</span>
                        </div>
                        <div className="xp-progress-bar-container" style={{ height: '8px', background: 'rgba(0,0,0,0.3)' }}>
                          <div
                            className="xp-progress-bar-fill"
                            style={{
                              width: `${Math.min(100, Math.round(((user?.currentXp || 0) / Math.max(1, user?.xpToNextLevel || 100)) * 100))}%`,
                              background: 'var(--color-primary)'
                            }}
                          />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.6rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                          <span>Level Progress</span>
                          <span>{Math.min(100, Math.round(((user?.currentXp || 0) / Math.max(1, user?.xpToNextLevel || 100)) * 100))}%</span>
                        </div>
                      </div>
                    </div>

                    {/* Level Roadmap directory */}
                    <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <h4 style={{ fontSize: '0.8rem', fontWeight: 800, borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                        Level Rewards Roadmap
                      </h4>
                      
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '420px', overflowY: 'auto', paddingRight: '4px' }}>
                        {missionsHubData.bpRewards.map((reward: any) => {
                          const isClaimed = missionsHubData.claimedRewards.some((c: any) => c.rewardId === reward.id);
                          const isEligibleLevel = (user?.level || 1) >= reward.level;
                          const isPremiumUnlocked = reward.isPremiumOnly ? user?.isPremium : true;
                          const canClaim = isEligibleLevel && isPremiumUnlocked && !isClaimed;

                          // Row style
                          let statusLabel = 'Locked';
                          let labelColor = 'var(--text-muted)';
                          if (isClaimed) {
                            statusLabel = '✓ Claimed';
                            labelColor = 'var(--color-green)';
                          } else if (canClaim) {
                            statusLabel = 'Claimable';
                            labelColor = 'var(--color-gold)';
                          } else if (reward.isPremiumOnly && !user?.isPremium) {
                            statusLabel = '🔒 Premium';
                            labelColor = 'var(--color-red)';
                          }

                          return (
                            <div key={reward.id} style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '8px 10px',
                              borderRadius: '6px',
                              background: canClaim ? 'rgba(234,179,8,0.03)' : 'rgba(255,255,255,0.01)',
                              border: canClaim ? '1px solid rgba(234,179,8,0.1)' : '1px solid rgba(255,255,255,0.02)'
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <div style={{ fontSize: '0.74rem', color: isEligibleLevel ? 'white' : 'var(--text-muted)', fontWeight: 800 }}>
                                  Lvl {reward.level}
                                </div>
                                <div>
                                  <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'white', display: 'block' }}>
                                    {reward.rewardValue}
                                  </span>
                                  <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)' }}>
                                    {reward.rewardType === 'XP' ? 'TS' : reward.rewardType} {reward.isPremiumOnly ? '(Premium)' : '(Free)'}
                                  </span>
                                </div>
                              </div>

                              <div>
                                {isClaimed ? (
                                  <span style={{ fontSize: '0.68rem', color: 'var(--color-green)', fontWeight: 700 }}>✓ Claimed</span>
                                ) : canClaim ? (
                                  <button
                                    onClick={async () => {
                                      await claimBattlePassReward(reward.id);
                                      await refreshData();
                                      await loadMissionsHub();
                                    }}
                                    className="btn-execute buy"
                                    style={{ padding: '4px 10px', fontSize: '0.62rem', fontWeight: 800 }}
                                  >
                                    Claim
                                  </button>
                                ) : (
                                  <span style={{ fontSize: '0.68rem', color: labelColor, fontWeight: 600 }}>{statusLabel}</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                  </div>

                </div>
              )}

            </div>
          )}

          {/* 5B. MY WALLET & PAYMENTS HISTORY */}
          {activeTab === 'wallet' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2.5fr', gap: '16px' }}>
              
              {/* Left Column: Wallet Balance */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="v-card" style={{ padding: '20px' }}>
                  <span className="label-caps">Wallet Balance</span>
                  <div className="number-large-bold" style={{ marginTop: '8px', display: 'flex', alignItems: 'center', fontSize: '28px', gap: '5px' }}>
                    <VCoinsIcon size={22} />
                    {walletBalance.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                    Reserves available for instant trades and transactions.
                  </span>
                </div>
              </div>

              {/* Right Column: Payments & Transaction Log */}
              <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column' }}>
                <h3 className="card-title" style={{ marginBottom: '14px' }}>Payments & Transactions History</h3>
                
                <div style={{ flex: 1, overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', textAlign: 'left', color: 'var(--text-muted)' }}>
                        <th style={{ padding: '10px 8px' }}>Type</th>
                        <th style={{ padding: '10px 8px' }}>Description</th>
                        <th style={{ padding: '10px 8px' }}>Date</th>
                        <th style={{ padding: '10px 8px', textAlign: 'right' }}>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {walletTransactions.map((tx: any) => {
                        const isCredit = ['DEPOSIT', 'WELCOME_BONUS', 'REFERRAL_REWARD', 'TRADE_SELL'].includes(tx.type);
                        return (
                          <tr key={tx.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', verticalAlign: 'middle' }}>
                            <td style={{ padding: '12px 8px' }}>
                              <span style={{ 
                                fontSize: '0.72rem', 
                                background: isCredit ? 'rgba(34, 197, 94, 0.08)' : 'rgba(239, 68, 68, 0.08)', 
                                color: isCredit ? 'var(--color-green)' : 'var(--color-red)',
                                padding: '2px 8px', 
                                borderRadius: '4px',
                                fontWeight: 700
                              }}>
                                {tx.type.replace('_', ' ')}
                              </span>
                            </td>
                            <td style={{ padding: '12px 8px', color: 'var(--text-primary)' }}>{tx.detail}</td>
                            <td style={{ padding: '12px 8px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                              {new Date(tx.timestamp).toLocaleString()}
                            </td>
                            <td style={{ padding: '12px 8px', textAlign: 'right', fontWeight: 600, color: isCredit ? 'var(--color-green)' : 'var(--color-red)' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>{isCredit ? '+' : '-'}<VCoinsIcon size={12} />{tx.amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                            </td>
                          </tr>
                        );
                      })}
                      {walletTransactions.length === 0 && (
                        <tr>
                          <td colSpan={4} style={{ padding: '24px 8px', textAlign: 'center', color: 'var(--text-muted)' }}>
                            No wallet activities logged yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

                    {/* 6. USER PROFILE TAB */}
          {activeTab === 'profile' && user && (() => {


            // Banner style maps
            const getBannerStyle = (banner: string): React.CSSProperties => {
              if (banner === 'banner_cyber_exchange') return { background: 'linear-gradient(135deg, #1e1b4b 0%, #4c1d95 100%)' };
              if (banner === 'banner_bull_market') return { background: 'linear-gradient(135deg, #064e3b 0%, #022c22 100%)' };
              if (banner === 'banner_bear_market') return { background: 'linear-gradient(135deg, #450a0a 0%, #1c0000 100%)' };
              if (banner === 'banner_galaxy_trader') return { background: 'radial-gradient(circle, #020617 0%, #1e1b4b 100%)' };
              if (banner === 'banner_golden_founder') return { background: 'linear-gradient(135deg, #78350f 0%, #0f172a 100%)' };
              return { background: 'linear-gradient(135deg, #1f2937 0%, #111827 100%)' };
            };

            // Border style mapping
            const getBorderStyle = (border: string): React.CSSProperties => {
              if (border === 'border_gold') return { border: '2px solid #fbbf24', boxShadow: '0 0 12px rgba(251,191,36,0.3)' };
              if (border === 'border_neon') return { border: '2px solid #a855f7', boxShadow: '0 0 12px rgba(168,85,247,0.3)' };
              return { border: '1px solid var(--border-color)' };
            };

            // Dynamic Active Styling (Locker Previews take priority over DB equipped styles)
            const activeBanner = lockerPreview.BANNER || user.equippedBackground || 'default';
            const activeFrame = lockerPreview.FRAME || user.equippedFrame || 'default';
            const activeBg = lockerPreview.BACKGROUND || user.equippedBackground || 'default';
            const activeColor = lockerPreview.COLOR || user.equippedColor || 'default';
            const activeBadge = lockerPreview.BADGE || user.equippedBadge || 'default';
            const activeEffect = lockerPreview.EFFECT || user.equippedEffect || 'default';
            const activeTheme = lockerPreview.THEME || user.equippedTheme || 'default';
            const activeBorder = lockerPreview.BORDER || 'default';
            const activeTitle = lockerPreview.TITLE || user.title || 'TRADER';

            const bannerStyle = getBannerStyle(activeBanner);
            const frameStyle = getFrameStyle(activeFrame);
            const cardBgStyle = getBackgroundStyle(activeBg);
            const usernameColor = getUsernameColor(activeColor);
            const badgeIcon = getBadgeIcon(activeBadge);
            const borderStyle = getBorderStyle(activeBorder);

            // Compute dynamic client-side details
            const targetUserObj = profileStats?.profile || user;
            const netWorthVal = profileStats?.netWorth || user.vcoins || 1000.0;
            
            // Dynamic Status Mapping based on level
            let statusName = 'Recruit';
            let statusIcon = '🔰';
            const userLevel = targetUserObj.level || 1;
            if (userLevel >= 75) { statusName = 'Elite'; statusIcon = '⚡'; }
            else if (userLevel >= 50) { statusName = 'Veteran'; statusIcon = '👑'; }
            else if (userLevel >= 30) { statusName = 'Seasoned'; statusIcon = '🎯'; }
            else if (userLevel >= 15) { statusName = 'Rising'; statusIcon = '📈'; }
            else if (userLevel >= 5) { statusName = 'Novice'; statusIcon = '🌱'; }

            // Filter items categories
            const dbTypeMapping: Record<string, string> = {
              'BANNER': 'Backgrounds', // mapped under backgrounds category in store
              'FRAME': 'Avatar Frames',
              'BACKGROUND': 'Backgrounds',
              'COLOR': 'Username Colors',
              'BADGE': 'Profile Badges',
              'EFFECT': 'Profile Effects',
              'THEME': 'Premium Themes'
            };
            const activeCategory = dbTypeMapping[profileLockerTab] || 'Avatar Frames';
            const ownedCosmetics = storeData.items.filter(
              (item: any) => item.category === activeCategory && storeData.ownedItemIds.includes(item.id)
            );

            // Check if modifications were previewed
            const hasLockerChanges = Object.keys(lockerPreview).length > 0;

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', paddingBottom: '40px' }}>
                <style>{`
                  @keyframes driftSparkle {
                    0% { transform: translateY(0) scale(0.8); opacity: 0; }
                    50% { opacity: 1; }
                    100% { transform: translateY(-120px) scale(1.1); opacity: 0; }
                  }
                `}</style>

                {/* VISITOR PUBLIC PROFILE REDIRECT BANNER */}
                {viewProfileUserId && viewProfileUserId !== user.id && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.15)', padding: '12px 20px', borderRadius: '8px' }}>
                    <span style={{ fontSize: '0.82rem', color: 'white' }}>Viewing <strong>{targetUserObj.username}</strong>'s public trading identity</span>
                    <button
                      onClick={() => setViewProfileUserId(null)}
                      className="action-btn"
                      style={{ padding: '6px 12px', fontSize: '0.74rem', background: 'var(--color-primary)', color: 'black', fontWeight: 800, border: 'none', borderRadius: '4px' }}
                    >
                      ← Return to My Profile
                    </button>
                  </div>
                )}

                {/* 1. HERO BANNER HEADER SECTION */}
                <div style={{
                  position: 'relative',
                  borderRadius: '12px',
                  overflow: 'hidden',
                  ...borderStyle,
                  ...cardBgStyle
                }}>
                  {/* FULL-WIDTH BANNER BACKGROUND LAYER */}
                  <div style={{
                    height: '140px',
                    width: '100%',
                    position: 'relative',
                    overflow: 'hidden',
                    ...bannerStyle
                  }}>
                    {/* Dark opacity overlay for banner */}
                    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.7) 100%)' }} />
                  </div>

                  {/* USER STATS PROFILE SUMMARY */}
                  <div style={{ padding: '24px', marginTop: '-60px', position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '20px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                      {/* Avatar Frame Container */}
                      <div style={{
                        position: 'relative',
                        width: '100px',
                        height: '100px',
                        borderRadius: '50%',
                        background: '#09090b',
                        padding: '4px',
                        ...frameStyle
                      }}>
                        <img
                          src={targetUserObj.avatar || '/avatars/default.png'}
                          alt="Profile Avatar"
                          style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
                        />
                        {targetUserObj.isPremium && (
                          <span style={{ position: 'absolute', bottom: 0, right: 0, background: 'var(--color-primary)', color: 'black', fontSize: '0.6rem', fontWeight: 900, padding: '2px 6px', borderRadius: '10px' }}>PRO</span>
                        )}
                        <span style={{ position: 'absolute', top: 0, left: 0, width: '10px', height: '10px', borderRadius: '50%', background: '#22c55e', border: '2.5px solid #09090b' }} title="Online" />
                      </div>

                      {/* Username, Title, Badges */}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, margin: 0, color: usernameColor }}>
                            {targetUserObj.username}
                          </h1>
                          {badgeIcon && <span style={{ fontSize: '1.4rem' }}>{badgeIcon}</span>}
                          {targetUserObj.isPremium && <span style={{ fontSize: '1.1rem' }} title="Verified Trader">✓</span>}
                        </div>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '4px 0 0 0', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 800 }}>
                          🏆 {activeTitle}
                        </p>
                        <span style={{ display: 'inline-block', marginTop: '6px', fontSize: '0.7rem', color: 'var(--color-primary)', background: 'rgba(99,102,241,0.1)', padding: '3px 8px', borderRadius: '4px', fontWeight: 700 }}>
                          Status: {statusIcon} {statusName} Trader
                        </span>
                      </div>
                    </div>

                    {/* Social Count Badges (Followers, Visitor stats) */}
                    <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                      {[
                        { label: 'Followers', count: profileStats?.followersCount || 0 },
                        { label: 'Following', count: profileStats?.followingCount || 0 },
                        { label: 'Friends', count: profileStats?.friendCount || 0 },
                        { label: 'Visitors', count: profileStats?.visitorCount || 0 },
                        { label: 'Reputation', count: `${profileStats?.reputation || 75}/100` }
                      ].map((item, idx) => (
                        <div key={idx} style={{ padding: '8px 16px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '6px', textAlign: 'center' }}>
                          <span style={{ display: 'block', fontSize: '0.62rem', color: 'var(--text-secondary)' }}>{item.label}</span>
                          <span style={{ fontSize: '0.95rem', fontWeight: 800, color: 'white' }}>{item.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Level Progress Overlay */}
                  <div style={{ padding: '0 24px 20px 24px', borderTop: '1px solid rgba(255,255,255,0.03)', paddingTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
                    <div style={{ flexGrow: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                        <span>Locker: Level {targetUserObj.level}</span>
                        <span>{(targetUserObj.currentXp || 0).toLocaleString()} / {(targetUserObj.xpToNextLevel || 100).toLocaleString()} TS</span>
                      </div>
                      <div className="xp-progress-bar-container" style={{ height: '6px' }}>
                        <div
                          className="xp-progress-bar-fill"
                          style={{ width: `${Math.min(100, (((targetUserObj.currentXp || 0) / Math.max(1, targetUserObj.xpToNextLevel || 100)) * 100))}%` }}
                        />
                      </div>
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      Member since {new Date(targetUserObj.createdAt || Date.now()).toLocaleDateString(undefined, { year: 'numeric', month: 'short' })}
                    </div>
                  </div>
                </div>

                {/* 2. PROFILE SUB-VIEW SELECTOR MENU */}
                <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                  {[
                    { id: 'LOCKER', label: '🎒 Cosmetic Locker' },
                    { id: 'STATS', label: '📊 Trading Summary' },
                    { id: 'TIMELINE', label: '📜 Timeline & Milestones' },
                    { id: 'COMMENTS', label: '💬 Visitor Guestbook' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setProfileSubView(tab.id)}
                      className="action-btn"
                      style={{
                        padding: '8px 16px',
                        fontSize: '0.78rem',
                        borderRadius: '6px',
                        background: profileSubView === tab.id ? 'var(--color-primary)' : 'rgba(255,255,255,0.02)',
                        color: profileSubView === tab.id ? 'black' : 'white',
                        fontWeight: profileSubView === tab.id ? 800 : 500,
                        border: 'none',
                        transition: 'all 0.2s'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* 3. DYNAMIC SUB-VIEW TEMPLATES */}
                
                {/* SUB-VIEW 1: LOCKER (INVENTORY) */}
                {profileSubView === 'LOCKER' && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.8fr', gap: '24px', alignItems: 'start' }}>
                    
                    {/* Locker Live Preview Showcase Card */}
                    <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <h3 className="card-title" style={{ margin: 0 }}>Identity Preview</h3>
                      
                      <div style={{
                        borderRadius: '8px',
                        padding: '24px',
                        position: 'relative',
                        overflow: 'hidden',
                        ...cardBgStyle,
                        minHeight: '200px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        alignItems: 'center',
                        gap: '12px'
                      }}>
                        {/* Particles animation for Effect */}
                        {activeEffect !== 'default' && (
                          <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
                            <div className="particles-container">
                              <div className="particle" style={{ position: 'absolute', bottom: '10px', left: '20%', width: '5px', height: '5px', background: 'var(--color-primary)', borderRadius: '50%', boxShadow: '0 0 8px var(--color-primary)' }}></div>
                              <div className="particle" style={{ position: 'absolute', bottom: '20px', left: '60%', width: '6px', height: '6px', background: 'var(--color-primary)', borderRadius: '50%', boxShadow: '0 0 8px var(--color-primary)' }}></div>
                            </div>
                          </div>
                        )}
                        
                        <div style={{
                          position: 'relative',
                          width: '80px',
                          height: '80px',
                          borderRadius: '50%',
                          padding: '3px',
                          ...frameStyle
                        }}>
                          <img
                            src={targetUserObj.avatar || '/avatars/default.png'}
                            alt="Avatar"
                            style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
                          />
                        </div>
                        <h4 style={{ fontSize: '1rem', fontWeight: 800, margin: 0, color: usernameColor }}>
                          {badgeIcon && <span style={{ marginRight: '4px' }}>{badgeIcon}</span>}
                          {targetUserObj.username}
                        </h4>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{activeTitle}</span>

                        {hasLockerChanges && (
                          <span style={{ position: 'absolute', bottom: '8px', right: '8px', fontSize: '0.55rem', color: 'var(--color-primary)', background: 'rgba(99,102,241,0.1)', padding: '2px 5px', borderRadius: '3px', fontWeight: 700 }}>Unsaved Preview</span>
                        )}
                      </div>

                      {hasLockerChanges && (
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            onClick={saveLockerStyle}
                            className="btn-execute buy"
                            style={{ flex: 2, padding: '10px', fontSize: '0.78rem', background: '#22c55e', color: 'black', fontWeight: 800 }}
                            disabled={isStyleSaving}
                          >
                            {isStyleSaving ? 'Saving...' : 'Confirm Styling'}
                          </button>
                          <button
                            onClick={() => setLockerPreview({})}
                            className="action-btn"
                            style={{ flex: 1, padding: '10px', fontSize: '0.78rem', background: 'rgba(255,255,255,0.05)', color: 'white' }}
                            disabled={isStyleSaving}
                          >
                            Discard
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Locker Slot Selection Grid */}
                    <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <div style={{ display: 'flex', gap: '6px', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '10px', overflowX: 'auto' }}>
                        {[
                          { id: 'BANNER', label: '🖼️ Banner' },
                          { id: 'FRAME', label: '🖼️ Frame' },
                          { id: 'BACKGROUND', label: '📇 Background' },
                          { id: 'COLOR', label: '🎨 Color' },
                          { id: 'BADGE', label: '🎖️ Badge' },
                          { id: 'EFFECT', label: '✨ Effect' },
                          { id: 'THEME', label: '🌈 Theme' }
                        ].map(slot => (
                          <button
                            key={slot.id}
                            onClick={() => setProfileLockerTab(slot.id)}
                            className="action-btn"
                            style={{
                              padding: '6px 12px',
                              fontSize: '0.72rem',
                              borderRadius: '4px',
                              background: profileLockerTab === slot.id ? 'rgba(255,255,255,0.05)' : 'transparent',
                              color: profileLockerTab === slot.id ? 'var(--color-primary)' : 'var(--text-secondary)',
                              fontWeight: profileLockerTab === slot.id ? 700 : 500,
                              border: profileLockerTab === slot.id ? '1px solid rgba(99,102,241,0.2)' : 'none',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {slot.label}
                          </button>
                        ))}
                      </div>

                      <div style={{ minHeight: '260px' }}>
                        {ownedCosmetics.length === 0 ? (
                          <div style={{ padding: '40px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                            <span style={{ fontSize: '2rem' }}>🔒</span>
                            <h4 style={{ fontWeight: 700, color: 'white', fontSize: '0.82rem', margin: 0 }}>No Customization Cosmetics Owned</h4>
                            <p style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '4px', margin: 0 }}>Purchase items using Razorpay real money checkouts in the Shop.</p>
                            <button onClick={() => setActiveTab('store')} className="btn-execute buy" style={{ padding: '6px 12px', fontSize: '0.74rem', marginTop: '6px' }}>Go to Customization Shop</button>
                          </div>
                        ) : (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '12px' }}>
                            {ownedCosmetics.map((item: any) => {
                              let isEquipped = false;
                              if (profileLockerTab === 'BANNER') isEquipped = user.equippedBackground === item.sku;
                              else if (profileLockerTab === 'FRAME') isEquipped = user.equippedFrame === item.sku;
                              else if (profileLockerTab === 'BACKGROUND') isEquipped = user.equippedBackground === item.sku;
                              else if (profileLockerTab === 'COLOR') isEquipped = user.equippedColor === item.sku;
                              else if (profileLockerTab === 'BADGE') isEquipped = user.equippedBadge === item.sku;
                              else if (profileLockerTab === 'EFFECT') isEquipped = user.equippedEffect === item.sku;
                              else if (profileLockerTab === 'THEME') isEquipped = user.equippedTheme === item.sku;

                              const isPreviewed = lockerPreview[profileLockerTab] === item.sku;

                              return (
                                <div
                                  key={item.id}
                                  style={{
                                    padding: '12px',
                                    borderRadius: '6px',
                                    border: isEquipped ? '1.5px solid #22c55e' : isPreviewed ? '1.5px solid var(--color-primary)' : '1px solid var(--border-color)',
                                    background: isEquipped ? 'linear-gradient(135deg, rgba(34,197,94,0.02) 0%, transparent 100%)' : 'rgba(255,255,255,0.01)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    gap: '8px'
                                  }}
                                >
                                  <div>
                                    <h4 style={{ fontSize: '0.8rem', fontWeight: 800, color: 'white', margin: 0 }}>{item.name}</h4>
                                    <p style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', marginTop: '2px', margin: 0 }}>{item.description}</p>
                                  </div>
                                  <div style={{ display: 'flex', gap: '4px' }}>
                                    <button
                                      onClick={() => setLockerPreview({ ...lockerPreview, [profileLockerTab]: item.sku })}
                                      className="action-btn"
                                      style={{ flex: 1, padding: '4px', fontSize: '0.62rem' }}
                                    >
                                      Preview
                                    </button>
                                    <button
                                      onClick={() => {
                                        if (isEquipped) {
                                          equipCosmeticItem(item.id, 'UNEQUIP');
                                        } else {
                                          equipCosmeticItem(item.id, 'EQUIP');
                                        }
                                      }}
                                      className="btn-execute buy"
                                      style={{ flex: 1.5, padding: '4px', fontSize: '0.62rem', background: isEquipped ? '#ef4444' : '#22c55e', color: isEquipped ? 'white' : 'black', fontWeight: 800 }}
                                    >
                                      {isEquipped ? 'Unequip' : 'Equip'}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                  </div>
                )}

                {/* SUB-VIEW 2: CAREER TRADING STATS */}
                {profileSubView === 'STATS' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    {/* Performance Overview Grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '16px' }}>
                      {[
                        { label: 'Net Worth', val: `₹${netWorthVal.toLocaleString('en-IN')}`, color: 'white' },
                        { label: 'Today Profit/Loss', val: profileStats?.totalProfit >= 0 ? `+₹${(profileStats?.totalProfit || 0).toLocaleString('en-IN')}` : `-₹${Math.abs(profileStats?.totalProfit || 0).toLocaleString('en-IN')}`, color: (profileStats?.totalProfit || 0) >= 0 ? '#22c55e' : '#ef4444' },
                        { label: 'Win Rate Percentage', val: `${(profileStats?.winRate || 0).toFixed(1)}%`, color: '#fbbf24' },
                        { label: 'Total Executed Trades', val: profileStats?.totalTrades || 0, color: 'white' }
                      ].map((card, idx) => (
                        <div key={idx} className="v-card" style={{ padding: '20px' }}>
                          <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>{card.label}</span>
                          <span style={{ fontSize: '1.4rem', fontWeight: 800, color: card.color }}>{card.val}</span>
                        </div>
                      ))}
                    </div>

                    {/* Left/Right Grid details */}
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '24px', alignItems: 'start' }}>
                      
                      {/* Detailed statistics wall */}
                      <div className="v-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <h3 className="card-title" style={{ margin: 0 }}>Dynamic Portfolio Performance</h3>
                        
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '16px' }}>
                          <div>
                            <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>Favorite Trade Asset</span>
                            <span style={{ display: 'block', fontSize: '1rem', fontWeight: 800, color: 'white', marginTop: '2px' }}>{profileStats?.favoriteAsset || '-'}</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>Holdings Value</span>
                            <span style={{ display: 'block', fontSize: '1rem', fontWeight: 800, color: 'white', marginTop: '2px' }}>₹{(profileStats?.portfolioValue || 0).toLocaleString()}</span>
                          </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                          <div>
                            <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>Cash balance</span>
                            <span style={{ display: 'block', fontSize: '1rem', fontWeight: 800, color: 'white', marginTop: '2px' }}>₹{user.vcoins.toLocaleString()}</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>Account Age Days</span>
                            <span style={{ display: 'block', fontSize: '1rem', fontWeight: 800, color: 'white', marginTop: '2px' }}>
                              {Math.round((Date.now() - new Date(targetUserObj.createdAt).getTime()) / (1000 * 60 * 60 * 24))} Days
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Collection Progress tracker card */}
                      <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <h3 className="card-title" style={{ margin: 0 }}>Cosmetics Collection Progress</h3>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                          {[
                            { label: 'Avatar Frames', count: storeData.ownedItemIds.filter((id: any) => {
                              const it = storeData.items.find((i: any) => i.id === id);
                              return it?.category === 'Avatar Frames';
                            }).length, max: storeData.items.filter((i: any) => i.category === 'Avatar Frames').length },
                            { label: 'Backgrounds', count: storeData.ownedItemIds.filter((id: any) => {
                              const it = storeData.items.find((i: any) => i.id === id);
                              return it?.category === 'Backgrounds';
                            }).length, max: storeData.items.filter((i: any) => i.category === 'Backgrounds').length },
                            { label: 'Name Colors', count: storeData.ownedItemIds.filter((id: any) => {
                              const it = storeData.items.find((i: any) => i.id === id);
                              return it?.category === 'Username Colors';
                            }).length, max: storeData.items.filter((i: any) => i.category === 'Username Colors').length }
                          ].map((progress, idx) => {
                            const percent = progress.max > 0 ? (progress.count / progress.max) * 100 : 0;
                            return (
                              <div key={idx}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                                  <span>{progress.label}</span>
                                  <span>{progress.count} / {progress.max}</span>
                                </div>
                                <div className="xp-progress-bar-container" style={{ height: '5px' }}>
                                  <div
                                    className="xp-progress-bar-fill"
                                    style={{ width: `${percent}%`, background: 'var(--color-primary)' }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                    </div>
                  </div>
                )}

                {/* SUB-VIEW 3: TIMELINE & MILESTONES */}
                {profileSubView === 'TIMELINE' && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1.5fr', gap: '24px', alignItems: 'start' }}>
                    {/* Dynamic career event timelines */}
                    <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <h3 className="card-title" style={{ margin: 0 }}>Career Milestones</h3>
                      
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', position: 'relative', paddingLeft: '20px' }}>
                        {/* Vertical line indicator */}
                        <div style={{ position: 'absolute', top: '8px', bottom: '8px', left: '4px', width: '1.5px', background: 'rgba(255,255,255,0.05)' }} />

                        {[
                          { title: 'Joined VStock Platform', date: new Date(targetUserObj.createdAt).toLocaleDateString(), desc: 'Initialized account and registered in VStock virtual simulation.', icon: '🔰' },
                          { title: 'Unlocked Customizer Locker', date: 'Dynamic', desc: 'Acquired customization capabilities and locker slots permissions.', icon: '🎒' }
                        ].map((evt, idx) => (
                          <div key={idx} style={{ position: 'relative' }}>
                            <span style={{ position: 'absolute', left: '-22px', top: '2px', background: '#09090b', border: '1.5px solid var(--color-primary)', width: '8px', height: '8px', borderRadius: '50%' }} />
                            <h4 style={{ fontSize: '0.78rem', fontWeight: 800, color: 'white', margin: 0 }}>{evt.icon} {evt.title}</h4>
                            <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>{evt.date}</span>
                            <p style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '4px', margin: 0 }}>{evt.desc}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Unlocked milestones achievements */}
                    <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <h3 className="card-title" style={{ margin: 0 }}>Milestone Achievements</h3>
                      
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {[
                          { id: 'first_trade', title: 'Rookie Trader', desc: 'Executed your first virtual buy or sell order.', badge: '⚡' },
                          { id: 'streak_3', title: 'Consistent Investor', desc: 'Maintained a login streak of 3 consecutive trading days.', badge: '🔥' },
                          { id: 'premium_pro', title: 'VStock Elite', desc: 'Unlocked access to Premium subscription benefits.', badge: '👑' }
                        ].map(ach => {
                          const isUnlocked = ach.id === 'first_trade' || (ach.id === 'streak_3' && targetUserObj.currentStreak >= 3) || (ach.id === 'premium_pro' && targetUserObj.isPremium);

                          return (
                            <div key={ach.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: isUnlocked ? 'rgba(255,255,255,0.01)' : 'rgba(255,255,255,0.005)', border: '1px solid rgba(255,255,255,0.03)', borderRadius: '6px', opacity: isUnlocked ? 1 : 0.4 }}>
                              <div>
                                <h4 style={{ fontSize: '0.75rem', fontWeight: 800, color: 'white', margin: 0 }}>{ach.badge} {ach.title}</h4>
                                <p style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>{ach.desc}</p>
                              </div>
                              <span style={{ fontSize: '0.68rem', fontWeight: 700, color: isUnlocked ? '#22c55e' : 'var(--text-muted)' }}>
                                {isUnlocked ? '✓ Unlocked' : 'Locked'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* SUB-VIEW 4: COMMENTS WALL / GUESTBOOK */}
                {profileSubView === 'COMMENTS' && (
                  <div className="v-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <h3 className="card-title" style={{ margin: 0 }}>Visitor Guestbook Wall</h3>
                    
                    {/* Add Comment Input */}
                    <div style={{ display: 'flex', gap: '12px' }}>
                      <input
                        type="text"
                        placeholder="Leave a public comment on this profile..."
                        value={newCommentText}
                        onChange={(e) => setNewCommentText(e.target.value)}
                        style={{ flexGrow: 1, padding: '10px 16px', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', borderRadius: '6px', color: 'white', fontSize: '0.8rem' }}
                      />
                      <button
                        onClick={postProfileComment}
                        className="btn-execute buy"
                        style={{ padding: '10px 20px', fontSize: '0.8rem', fontWeight: 800 }}
                        disabled={!newCommentText.trim()}
                      >
                        Comment
                      </button>
                    </div>

                    {/* Comments list */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '8px' }}>
                      {loadingComments ? (
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', padding: '12px 0' }}>Loading comment wall...</div>
                      ) : profileComments.length === 0 ? (
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', padding: '20px 0', textAlign: 'center' }}>No messages left on this profile wall yet. Be the first to comment!</div>
                      ) : (
                        profileComments.map(comment => {
                          const isTargetOwner = user.id === (viewProfileUserId || user.id);
                          const isAuthor = comment.authorId === user.id;

                          return (
                            <div key={comment.id} style={{
                              padding: '12px 16px',
                              background: comment.isPinned ? 'rgba(99,102,241,0.03)' : 'rgba(255,255,255,0.01)',
                              border: comment.isPinned ? '1px solid rgba(99,102,241,0.15)' : '1px solid rgba(255,255,255,0.03)',
                              borderRadius: '6px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'flex-start',
                              gap: '16px'
                            }}>
                              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                                <img
                                  src={comment.author.avatar || '/avatars/default.png'}
                                  alt="Commenter Avatar"
                                  style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: '1px solid rgba(255,255,255,0.08)' }}
                                />
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'white' }}>{comment.author.username}</span>
                                    {comment.author.title && <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>{comment.author.title}</span>}
                                    {comment.isPinned && <span style={{ fontSize: '0.62rem', background: 'rgba(99,102,241,0.15)', color: '#818cf8', padding: '1px 5px', borderRadius: '3px', fontWeight: 800 }}>📌 PINNED</span>}
                                  </div>
                                  <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px', margin: 0 }}>{comment.content}</p>
                                  <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>{new Date(comment.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                                </div>
                              </div>

                              {/* Comment pin / delete controls */}
                              <div style={{ display: 'flex', gap: '6px' }}>
                                {isTargetOwner && (
                                  <button
                                    onClick={() => togglePinProfileComment(comment.id, comment.isPinned)}
                                    className="action-btn"
                                    style={{ padding: '4px 8px', fontSize: '0.65rem', background: 'transparent', border: 'none', color: comment.isPinned ? '#fbbf24' : 'var(--text-muted)' }}
                                  >
                                    Pin
                                  </button>
                                )}
                                {(isTargetOwner || isAuthor) && (
                                  <button
                                    onClick={() => deleteProfileComment(comment.id)}
                                    className="action-btn"
                                    style={{ padding: '4px 8px', fontSize: '0.65rem', background: 'transparent', border: 'none', color: '#ef4444' }}
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

              </div>
            );
          })()}
{/* 7. ADMIN CONTROL CENTER */}
          {activeTab === 'admin' && user?.role === 'ADMIN' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* Simulation triggers */}
              <div className="v-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px' }}>
                <div>
                  <h2 className="card-title">Chronological Pricing Tick</h2>
                  <p className="body-text" style={{ fontSize: '0.78rem', marginTop: '2px' }}>Recalculate pricing formulas and trigger dynamic market events.</p>
                </div>

                <button 
                  className="btn-execute buy" 
                  style={{ width: 'auto', padding: '10px 24px' }}
                  onClick={handleTriggerTick}
                  disabled={isTicking}
                >
                  {isTicking ? 'Ticking...' : 'Trigger Market Tick ⚡'}
                </button>
              </div>

              {/* Volume statistics */}
              <div className="grid-3">
                <div className="v-card" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px' }}>
                  <div style={{ fontSize: '1.5rem' }}>💰</div>
                  <div>
                    <span className="label-caps">Platform Profit</span>
                    <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <VCoinsIcon size={14} />
                      {adminBrokerage.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </h3>
                  </div>
                </div>
                <div className="v-card" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px' }}>
                  <div style={{ fontSize: '1.5rem' }}>📈</div>
                  <div>
                    <span className="label-caps">Total Traded Volume</span>
                    <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <VCoinsIcon size={14} />
                      {adminVolume.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </h3>
                  </div>
                </div>
                <div className="v-card" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px' }}>
                  <div style={{ fontSize: '1.5rem' }}>⚡</div>
                  <div>
                    <span className="label-caps">Orders Filled</span>
                    <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '2px' }}>{adminTradesCount}</h3>
                  </div>
                </div>
              </div>

              {/* News Injector Form */}
              <div className="grid-2">
                <div className="v-card" style={{ padding: '16px' }}>
                  <h2 className="card-title" style={{ marginBottom: '12px' }}>Inject News Sentiment</h2>
                  <form onSubmit={handleAdminInjectNews} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div className="input-group">
                      <span className="input-label">TARGET ASSET</span>
                      <select 
                        className="input-field" 
                        value={adminNewsAssetId} 
                        onChange={(e) => setAdminNewsAssetId(e.target.value)}
                        required
                        style={{ background: '#1f2937' }}
                      >
                        <option value="">-- Select Asset --</option>
                        {assets.map(a => (
                          <option key={a.id} value={a.id}>{a.symbol}</option>
                        ))}
                      </select>
                    </div>

                    <div className="input-group">
                      <span className="input-label">NEWS TITLE</span>
                      <input 
                        type="text" 
                        className="input-field"
                        placeholder="GTA 6 updates hit record high"
                        value={adminNewsTitle}
                        onChange={(e) => setAdminNewsTitle(e.target.value)}
                        required
                      />
                    </div>

                    <div className="input-group">
                      <span className="input-label">CONTENT</span>
                      <textarea 
                        className="input-field"
                        placeholder="Mock sentiment coverage details..."
                        rows={3}
                        value={adminNewsContent}
                        onChange={(e) => setAdminNewsContent(e.target.value)}
                        required
                        style={{ resize: 'none' }}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div className="input-group">
                        <span className="input-label">IMPACT</span>
                        <select 
                          className="input-field"
                          value={adminNewsImpact}
                          onChange={(e) => setAdminNewsImpact(e.target.value)}
                          style={{ background: '#1f2937' }}
                        >
                          <option value="POSITIVE">POSITIVE</option>
                          <option value="NEUTRAL">NEUTRAL</option>
                          <option value="NEGATIVE">NEGATIVE</option>
                        </select>
                      </div>

                      <div className="input-group">
                        <span className="input-label">SENTIMENT (-1 to +1)</span>
                        <input 
                          type="number" 
                          step="0.1" 
                          min="-1" 
                          max="1" 
                          className="input-field"
                          value={adminNewsSent}
                          onChange={(e) => setAdminNewsSent(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <button type="submit" className="action-btn" style={{ padding: '10px' }}>Inject Story</button>
                  </form>
                </div>

                {/* Audit Logs */}
                <div className="v-card" style={{ display: 'flex', flexDirection: 'column', padding: '16px' }}>
                  <h2 className="card-title" style={{ marginBottom: '12px' }}>Anti-Fraud Logs</h2>

                  <div className="v-table-container" style={{ flexGrow: 1, maxHeight: '350px', overflowY: 'auto' }}>
                    <table className="v-table">
                      <thead>
                        <tr>
                          <th>Trader</th>
                          <th>Asset</th>
                          <th>Type</th>
                          <th>Price</th>
                          <th>Volume</th>
                        </tr>
                      </thead>
                      <tbody>
                        {adminTrades.map((t) => (
                          <tr key={t.id}>
                            <td>@{t.user.username}</td>
                            <td style={{ fontWeight: 600 }}>{t.asset.symbol}</td>
                            <td style={{ color: t.type === 'BUY' ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>{t.type}</td>
                            <td style={{ display: 'flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={11} style={{ color: 'var(--text-secondary)' }} />{t.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            <td>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <VCoinsIcon size={11} style={{ color: 'var(--text-secondary)' }} />
                                {(t.quantity * t.price).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Market Simulation System */}
              <div className="v-card" style={{ padding: '20px', marginTop: '16px' }}>
                <h2 className="card-title">Market Simulation & Liquidity Provider Settings</h2>
                <span className="body-text" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '14px' }}>
                  Manage 100+ active bot personalities and configure dynamic Market Maker liquidity targets.
                </span>

                <form onSubmit={handleSaveSimulationSettings} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  
                  {/* Toggles */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <input 
                        type="checkbox" 
                        id="botsActive"
                        checked={simBotsActive}
                        onChange={(e) => setSimBotsActive(e.target.checked)}
                        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                      />
                      <label htmlFor="botsActive" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'white', cursor: 'pointer' }}>
                        Bot Decision Engine Active
                      </label>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <input 
                        type="checkbox" 
                        id="mmActive"
                        checked={simMmActive}
                        onChange={(e) => setSimMmActive(e.target.checked)}
                        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                      />
                      <label htmlFor="mmActive" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'white', cursor: 'pointer' }}>
                        Market Maker AI Active
                      </label>
                    </div>
                  </div>

                  {/* Sliders */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                    <div className="input-group">
                      <span className="input-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>BOT AGGRESSIVENESS (0.1 - 1.0)</span>
                        <span style={{ color: 'var(--color-primary)' }}>{simBotAggressiveness}</span>
                      </span>
                      <input 
                        type="range" 
                        min="0.1" 
                        max="1.0" 
                        step="0.05"
                        value={simBotAggressiveness} 
                        onChange={(e) => setSimBotAggressiveness(parseFloat(e.target.value))}
                        style={{ width: '100%', cursor: 'pointer' }}
                      />
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>
                        Higher values increase bot action frequency and lower reaction delays.
                      </span>
                    </div>

                    <div className="input-group">
                      <span className="input-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>MM SPREAD BOUND TARGET (1% - 15%)</span>
                        <span style={{ color: 'var(--color-primary)' }}>{(simMmLiquidityTarget * 100).toFixed(0)}%</span>
                      </span>
                      <input 
                        type="range" 
                        min="0.01" 
                        max="0.15" 
                        step="0.01"
                        value={simMmLiquidityTarget} 
                        onChange={(e) => setSimMmLiquidityTarget(parseFloat(e.target.value))}
                        style={{ width: '100%', cursor: 'pointer' }}
                      />
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>
                        Width of the spread that the Market Maker supports around current price.
                      </span>
                    </div>
                  </div>

                  {/* Bot statistics summary */}
                  {simStats && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', background: 'rgba(0,0,0,0.2)', padding: '12px', borderRadius: '6px' }}>
                      <div>
                        <span style={{ fontSize: '0.62rem', color: 'var(--text-secondary)', display: 'block', textTransform: 'uppercase' }}>Active Bots Count</span>
                        <span style={{ fontSize: '0.9rem', color: 'white', fontWeight: 700 }}>
                          {simStats.activeBots} / {simStats.totalBots}
                        </span>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.62rem', color: 'var(--text-secondary)', display: 'block', textTransform: 'uppercase' }}>Bot Wallet Capital</span>
                        <span style={{ fontSize: '0.9rem', color: 'white', fontWeight: 700 }}>
                          {Math.round(simStats.botCash).toLocaleString()} VC
                        </span>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.62rem', color: 'var(--text-secondary)', display: 'block', textTransform: 'uppercase' }}>Bot Shares Net Value</span>
                        <span style={{ fontSize: '0.9rem', color: 'white', fontWeight: 700 }}>
                          {Math.round(simStats.botHoldingsValue).toLocaleString()} VC
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Actions buttons */}
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <button type="submit" className="btn-execute buy" style={{ flex: 1, padding: '8px' }} disabled={simLoading}>
                      Save Configuration
                    </button>
                    <button type="button" onClick={handleAddMoreBots} className="action-btn" style={{ flex: 1, padding: '8px' }} disabled={simLoading}>
                      Spawn +10 Bots 🚀
                    </button>
                    <button type="button" onClick={handleDeleteAllBots} className="btn-execute buy" style={{ flex: 1, padding: '8px', background: 'rgba(239,68,68,0.1)', color: 'var(--color-red)', border: '1px solid rgba(239,68,68,0.2)' }} disabled={simLoading}>
                      Purge All Bot Users 🗑️
                    </button>
                  </div>

                </form>
              </div>

              {/* Stock Split Form & Season Reset */}
              <div className="grid-2" style={{ marginTop: '16px' }}>
                <div className="v-card" style={{ padding: '16px' }}>
                  <h2 className="card-title" style={{ marginBottom: '12px' }}>Corporate Actions & Stock Splits</h2>
                  <form onSubmit={handleAdminStockSplit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div className="input-group">
                      <span className="input-label">TARGET ASSET</span>
                      <select 
                        className="input-field" 
                        value={splitAssetId} 
                        onChange={(e) => setSplitAssetId(e.target.value)}
                        required
                        style={{ background: '#1f2937' }}
                      >
                        <option value="">-- Select Asset --</option>
                        {assets.map(a => (
                          <option key={a.id} value={a.id}>{a.symbol} - {a.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="input-group">
                      <span className="input-label">SPLIT RATIO (e.g. 2 for 2:1 split, 0.5 for 1:2 reverse split)</span>
                      <input 
                        type="number" 
                        step="0.1"
                        min="0.1"
                        max="10"
                        className="input-field"
                        placeholder="2.0"
                        value={splitRatio}
                        onChange={(e) => setSplitRatio(e.target.value)}
                        required
                      />
                    </div>

                    <button 
                      type="submit" 
                      className="btn-execute buy" 
                      style={{ padding: '10px', background: 'var(--color-primary)', border: 'none', cursor: 'pointer', borderRadius: '4px', fontWeight: 600 }}
                      disabled={splitLoading}
                    >
                      {splitLoading ? 'Executing Split...' : 'Execute Corporate Action ⚡'}
                    </button>
                  </form>
                </div>

                <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <h2 className="card-title" style={{ marginBottom: '4px' }}>Global Season Reset</h2>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      Simulate a 90-day season change. This resets all user balances back to initial capital, clears active portfolios, deletes historic order logs, and keeps user account ranks.
                    </p>
                  </div>
                  <button 
                    onClick={async () => {
                      const confirmReset = window.confirm("WARNING: Are you absolutely sure you want to trigger a seasonal reset? This will wipe all user portfolios and order history!");
                      if (!confirmReset) return;
                      try {
                        const res = await fetch('/api/admin/controls', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ action: 'RESET_SEASON' })
                        });
                        const data = await res.json();
                        alert(data.message || 'Season reset executed successfully!');
                        await refreshData();
                      } catch (err) {
                        alert('Error resetting season');
                      }
                    }}
                    className="btn-execute sell"
                    style={{ padding: '10px', marginTop: '16px' }}
                  >
                    Simulate Reset ⚠️
                  </button>
                </div>
              </div>

              {/* 7B. MARKET INTELLIGENCE EVENT MANAGER */}
              <div className="v-card" style={{ padding: '20px', marginTop: '16px' }}>
                <h2 className="card-title" style={{ marginBottom: '4px' }}>Market Intelligence Event Manager</h2>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '20px' }}>
                  Schedule economy updates, outage issues, or custom DLC drops. These change demand, supply, and momentum dynamics over time.
                </span>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '24px' }}>
                  
                  {/* Left Column: Create Form */}
                  <form onSubmit={handleCreateEvent} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                      <div className="input-group">
                        <span className="input-label">EVENT TITLE</span>
                        <input 
                          type="text" 
                          className="input-field" 
                          placeholder="Patch 1.2 Deployment"
                          value={adminEventTitle}
                          onChange={(e) => setAdminEventTitle(e.target.value)}
                          required
                        />
                      </div>

                      <div className="input-group">
                        <span className="input-label">EVENT CATEGORY</span>
                        <select 
                          className="input-field" 
                          value={adminEventCategory}
                          onChange={(e) => setAdminEventCategory(e.target.value)}
                          style={{ background: '#1f2937' }}
                        >
                          {[
                            'Game Update', 'Patch Notes', 'Tournament', 'Esports Victory', 
                            'Developer Announcement', 'Season Launch', 'Player Count Increase', 
                            'Player Count Decrease', 'Major Bug', 'Server Outage', 
                            'Content Creator Promotion', 'Negative Community Reaction', 
                            'New DLC', 'Collaboration', 'Anniversary Event', 'Movie Release', 
                            'Game Delay', 'Game Shutdown Rumour', 'Admin Event'
                          ].map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="input-group">
                      <span className="input-label">DESCRIPTION</span>
                      <input 
                        type="text" 
                        className="input-field" 
                        placeholder="Affects overall player logs and client volatility..."
                        value={adminEventDesc}
                        onChange={(e) => setAdminEventDesc(e.target.value)}
                        required
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                      <div className="input-group">
                        <span className="input-label">TARGET ASSET</span>
                        <select 
                          className="input-field" 
                          value={adminEventAssetId}
                          onChange={(e) => setAdminEventAssetId(e.target.value)}
                          style={{ background: '#1f2937' }}
                        >
                          <option value="GLOBAL">GLOBAL (All Assets)</option>
                          {assets.map(a => (
                            <option key={a.id} value={a.symbol}>{a.symbol} - {a.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="input-group">
                        <span className="input-label">IMPACT LEVEL</span>
                        <select 
                          className="input-field" 
                          value={adminEventImpact}
                          onChange={(e) => setAdminEventImpact(e.target.value)}
                          style={{ background: '#1f2937' }}
                        >
                          {['VERY_LOW', 'LOW', 'MEDIUM', 'HIGH', 'EXTREME'].map((imp) => (
                            <option key={imp} value={imp}>{imp}</option>
                          ))}
                        </select>
                      </div>

                      <div className="input-group">
                        <span className="input-label">DURATION (SECONDS)</span>
                        <input 
                          type="number" 
                          className="input-field" 
                          value={adminEventDuration}
                          onChange={(e) => setAdminEventDuration(e.target.value)}
                          min="30"
                          max="86400"
                          required
                        />
                      </div>
                    </div>

                    {/* Impact Multipliers Card */}
                    <div style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>SIGNAL MULTIPLIERS</span>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                        <div className="input-group">
                          <span className="input-label" style={{ fontSize: '0.58rem' }}>DEMAND (+/-)</span>
                          <input type="number" step="0.05" className="input-field" value={adminEventDemand} onChange={(e) => setAdminEventDemand(e.target.value)} required />
                        </div>
                        <div className="input-group">
                          <span className="input-label" style={{ fontSize: '0.58rem' }}>SUPPLY (+/-)</span>
                          <input type="number" step="0.05" className="input-field" value={adminEventSupply} onChange={(e) => setAdminEventSupply(e.target.value)} required />
                        </div>
                        <div className="input-group">
                          <span className="input-label" style={{ fontSize: '0.58rem' }}>POPULARITY (+/-)</span>
                          <input type="number" step="0.05" className="input-field" value={adminEventPopularity} onChange={(e) => setAdminEventPopularity(e.target.value)} required />
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                        <div className="input-group">
                          <span className="input-label" style={{ fontSize: '0.58rem' }}>MOMENTUM (+/-)</span>
                          <input type="number" step="0.05" className="input-field" value={adminEventMomentum} onChange={(e) => setAdminEventMomentum(e.target.value)} required />
                        </div>
                        <div className="input-group">
                          <span className="input-label" style={{ fontSize: '0.58rem' }}>VOLATILITY (+/-)</span>
                          <input type="number" step="0.05" className="input-field" value={adminEventVolatility} onChange={(e) => setAdminEventVolatility(e.target.value)} required />
                        </div>
                        <div className="input-group">
                          <span className="input-label" style={{ fontSize: '0.58rem' }}>LIQUIDITY (+/-)</span>
                          <input type="number" step="0.05" className="input-field" value={adminEventLiquidity} onChange={(e) => setAdminEventLiquidity(e.target.value)} required />
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '10px' }}>
                        <div className="input-group">
                          <span className="input-label" style={{ fontSize: '0.58rem' }}>DECAY / MIN</span>
                          <input type="number" step="0.01" className="input-field" value={adminEventDecay} onChange={(e) => setAdminEventDecay(e.target.value)} required />
                        </div>

                        <div className="input-group">
                          <span className="input-label" style={{ fontSize: '0.58rem' }}>START TIME (BLANK FOR NOW)</span>
                          <input 
                            type="datetime-local" 
                            className="input-field" 
                            value={adminEventStart} 
                            onChange={(e) => setAdminEventStart(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    <button type="submit" className="btn-execute buy" style={{ padding: '12px' }}>
                      Schedule & Inject Event ⚡
                    </button>
                  </form>

                  {/* Right Column: Events List */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Current Events Registry</span>
                    <div className="v-table-container" style={{ maxHeight: '420px', overflowY: 'auto' }}>
                      <table className="v-table" style={{ fontSize: '0.8rem' }}>
                        <thead>
                          <tr>
                            <th>Category</th>
                            <th>Title</th>
                            <th>Target</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {adminEventsList.length === 0 ? (
                            <tr>
                              <td colSpan={5} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                                No scheduled or active events registered.
                              </td>
                            </tr>
                          ) : (
                            adminEventsList.map((ev) => (
                              <tr key={ev.id}>
                                <td style={{ fontWeight: 600 }}>{ev.category}</td>
                                <td>
                                  <span style={{ fontWeight: 600, color: 'white', display: 'block' }}>{ev.title}</span>
                                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{ev.description}</span>
                                </td>
                                <td>{ev.asset ? ev.asset.symbol : 'GLOBAL'}</td>
                                <td>
                                  <span style={{ 
                                    color: ev.status === 'ACTIVE' 
                                      ? 'var(--color-green)' 
                                      : ev.status === 'COOLING_DOWN' 
                                      ? '#eab308' 
                                      : ev.status === 'SCHEDULED' 
                                      ? 'var(--color-primary)' 
                                      : 'var(--text-muted)',
                                    fontWeight: 700
                                  }}>{ev.status}</span>
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: '6px' }}>
                                    {ev.status === 'ACTIVE' ? (
                                      <button 
                                        onClick={() => handleUpdateEventStatus(ev.id, 'PAUSED')}
                                        className="action-btn"
                                        style={{ padding: '3px 6px', fontSize: '0.65rem' }}
                                        type="button"
                                      >
                                        Pause
                                      </button>
                                    ) : ev.status === 'PAUSED' ? (
                                      <button 
                                        onClick={() => handleUpdateEventStatus(ev.id, 'ACTIVE')}
                                        className="action-btn"
                                        style={{ padding: '3px 6px', fontSize: '0.65rem', background: 'rgba(34,197,94,0.1)' }}
                                        type="button"
                                      >
                                        Resume
                                      </button>
                                    ) : null}
                                    <button 
                                      onClick={() => handleDeleteEvent(ev.id)}
                                      className="action-btn"
                                      style={{ padding: '3px 6px', fontSize: '0.65rem', color: 'var(--color-red)' }}
                                      type="button"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </div>
              </div>

              {/* 7C. CUSTOMIZATION STORE CATALOG MANAGER */}
              <div className="v-card" style={{ padding: '20px', marginTop: '16px' }}>
                <h2 className="card-title" style={{ marginBottom: '4px' }}>Customization Store Catalog Manager</h2>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '20px' }}>
                  Create, edit, toggle availability, or adjust prices for VCoins cosmetics catalog items.
                </span>

                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.8fr', gap: '24px' }}>
                  
                  {/* Left Pane: Create/Update Form */}
                  <form onSubmit={handleCreateOrUpdateStoreItem} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                      {adminStoreSelectedId ? '✏️ Edit Catalog Item' : '➕ Create Customization Item'}
                    </h3>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div className="input-group">
                        <span className="input-label">SKU IDENTIFIER</span>
                        <input 
                          type="text" 
                          className="input-field" 
                          placeholder="frame_diamond_neon"
                          value={adminStoreSKU}
                          onChange={(e) => setAdminStoreSKU(e.target.value)}
                          required
                          disabled={!!adminStoreSelectedId}
                        />
                      </div>

                      <div className="input-group">
                        <span className="input-label">PRODUCT NAME</span>
                        <input 
                          type="text" 
                          className="input-field" 
                          placeholder="Diamond Border Frame"
                          value={adminStoreName}
                          onChange={(e) => setAdminStoreName(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div className="input-group">
                        <span className="input-label">STORE CATEGORY</span>
                        <select 
                          className="input-field"
                          value={adminStoreCategory}
                          onChange={(e) => setAdminStoreCategory(e.target.value)}
                          style={{ background: '#1f2937' }}
                        >
                          <option value="Premium">👑 Premium Membership</option>
                          <option value="Avatar Frames">🖼️ Avatar Frames</option>
                          <option value="Backgrounds">📇 Backgrounds</option>
                          <option value="Username Colors">🎨 Username Colors</option>
                          <option value="Profile Badges">🎖️ Profile Badges</option>
                          <option value="Profile Effects">✨ Profile Effects</option>
                          <option value="Premium Themes">🌈 Premium Themes</option>
                        </select>
                      </div>

                      <div className="input-group">
                        <span className="input-label">COSMETIC TYPE</span>
                        <select 
                          className="input-field"
                          value={adminStoreType}
                          onChange={(e) => setAdminStoreType(e.target.value)}
                          style={{ background: '#1f2937' }}
                        >
                          <option value="PREMIUM">PREMIUM</option>
                          <option value="FRAME">FRAME</option>
                          <option value="BACKGROUND">BACKGROUND</option>
                          <option value="COLOR">COLOR</option>
                          <option value="BADGE">BADGE</option>
                          <option value="EFFECT">EFFECT</option>
                          <option value="THEME">THEME</option>
                        </select>
                      </div>
                    </div>

                    <div className="input-group">
                      <span className="input-label">DESCRIPTION TAGLINE</span>
                      <input 
                        type="text" 
                        className="input-field" 
                        placeholder="Unlock a glowing cyan portrait border."
                        value={adminStoreDescription}
                        onChange={(e) => setAdminStoreDescription(e.target.value)}
                        required
                      />
                    </div>

                    <div className="input-group">
                      <span className="input-label">PRICE (VCOINS)</span>
                      <input 
                        type="number" 
                        className="input-field" 
                        placeholder="5000"
                        value={adminStorePrice}
                        onChange={(e) => setAdminStorePrice(e.target.value)}
                        required
                      />
                    </div>

                    {/* Checkbox Options */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '6px 0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input 
                          type="checkbox" 
                          id="isLimited" 
                          checked={adminStoreIsLimited}
                          onChange={(e) => setAdminStoreIsLimited(e.target.checked)}
                          style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                        />
                        <label htmlFor="isLimited" style={{ fontSize: '0.78rem', color: 'white', cursor: 'pointer' }}>Limited Edition (Displays tag)</label>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input 
                          type="checkbox" 
                          id="isFounder" 
                          checked={adminStoreIsFounder}
                          onChange={(e) => setAdminStoreIsFounder(e.target.checked)}
                          style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                        />
                        <label htmlFor="isFounder" style={{ fontSize: '0.78rem', color: 'white', cursor: 'pointer' }}>Founder Edition (Exclusive tag)</label>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input 
                          type="checkbox" 
                          id="isActive" 
                          checked={adminStoreIsActive}
                          onChange={(e) => setAdminStoreIsActive(e.target.checked)}
                          style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                        />
                        <label htmlFor="isActive" style={{ fontSize: '0.78rem', color: 'white', cursor: 'pointer' }}>Active Catalog Availability</label>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '10px' }}>
                      {adminStoreSelectedId && (
                        <button 
                          type="button" 
                          className="action-btn" 
                          style={{ flex: 1, padding: '10px', background: 'rgba(255,255,255,0.02)' }}
                          onClick={() => {
                            setAdminStoreSelectedId(null);
                            setAdminStoreSKU('');
                            setAdminStoreName('');
                            setAdminStoreCategory('Avatar Frames');
                            setAdminStoreType('FRAME');
                            setAdminStoreDescription('');
                            setAdminStorePrice('1000');
                            setAdminStoreIsLimited(false);
                            setAdminStoreIsFounder(false);
                            setAdminStoreIsActive(true);
                          }}
                        >
                          Cancel
                        </button>
                      )}
                      <button type="submit" className="btn-execute buy" style={{ flex: 1, padding: '10px' }}>
                        {adminStoreSelectedId ? 'Save Changes' : 'Create Item'}
                      </button>
                    </div>
                  </form>

                  {/* Right Pane: Catalog Items List */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Cosmetics Catalog ({adminStoreItems.length})</span>
                    <div className="v-table-container" style={{ maxHeight: '420px', overflowY: 'auto' }}>
                      <table className="v-table" style={{ fontSize: '0.8rem' }}>
                        <thead>
                          <tr>
                            <th>Name / SKU</th>
                            <th>Category</th>
                            <th>Price</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {adminStoreItems.length === 0 ? (
                            <tr>
                              <td colSpan={5} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                                No cosmetics listed in catalog.
                              </td>
                            </tr>
                          ) : (
                            adminStoreItems.map((item) => (
                              <tr key={item.id}>
                                <td>
                                  <span style={{ fontWeight: 700, color: 'white', display: 'block' }}>{item.name}</span>
                                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{item.sku}</span>
                                </td>
                                <td>{item.category}</td>
                                <td>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 700 }}>
                                    <VCoinsIcon size={11} />
                                    {item.price.toLocaleString()}
                                  </span>
                                </td>
                                <td>
                                  <span style={{ 
                                    color: item.isActive ? 'var(--color-green)' : 'var(--text-muted)',
                                    fontWeight: 700
                                  }}>{item.isActive ? 'ACTIVE' : 'INACTIVE'}</span>
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: '6px' }}>
                                    <button 
                                      onClick={() => {
                                        setAdminStoreSelectedId(item.id);
                                        setAdminStoreSKU(item.sku);
                                        setAdminStoreName(item.name);
                                        setAdminStoreCategory(item.category);
                                        setAdminStoreType(item.type);
                                        setAdminStoreDescription(item.description);
                                        setAdminStorePrice(String(item.price));
                                        setAdminStoreIsLimited(item.isLimited);
                                        setAdminStoreIsFounder(item.isFounder);
                                        setAdminStoreIsActive(item.isActive);
                                      }}
                                      className="action-btn"
                                      style={{ padding: '3px 6px', fontSize: '0.65rem' }}
                                      type="button"
                                    >
                                      Edit
                                    </button>
                                    <button 
                                      onClick={() => handleDeleteStoreItem(item.id)}
                                      className="action-btn"
                                      style={{ padding: '3px 6px', fontSize: '0.65rem', color: 'var(--color-red)' }}
                                      type="button"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </div>
              </div>

              {/* 7D. PRICE ENGINE CONTROL CENTER */}
              <div className="v-card" style={{ padding: '20px', marginTop: '16px' }}>
                <h2 className="card-title" style={{ marginBottom: '4px' }}>Price Engine Control Center</h2>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '20px' }}>
                  Enable/Disable any of the 8 deterministic engines and configure asset-specific Volatility and Liquidity Profiles.
                </span>

                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.8fr', gap: '24px' }}>
                  
                  {/* Left Column: Volatility & Liquidity Profile Updates */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <form onSubmit={handleSaveAssetProfiles} style={{ display: 'flex', flexDirection: 'column', gap: '14px', background: 'rgba(0,0,0,0.1)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                      <h3 style={{ fontSize: '0.90rem', fontWeight: 700, color: 'var(--color-primary)' }}>⚙️ Configure Asset Profile</h3>
                      
                      <div className="input-group">
                        <span className="input-label">TARGET ASSET</span>
                        <select 
                          className="input-field" 
                          value={selectedEngineAssetId} 
                          onChange={(e) => {
                            const assetId = e.target.value;
                            setSelectedEngineAssetId(assetId);
                            const matched = priceEngineAssets.find(a => a.id === assetId);
                            if (matched) {
                              setSelectedVolProfile(matched.volatilityProfile?.profile || 'MEDIUM');
                              setSelectedLiqProfile(matched.liquidityProfile?.profile || 'MEDIUM');
                            }
                          }}
                          required
                          style={{ background: '#1f2937' }}
                        >
                          <option value="">-- Select Asset --</option>
                          {priceEngineAssets.map(a => (
                            <option key={a.id} value={a.id}>{a.symbol} - {a.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="input-group">
                        <span className="input-label">VOLATILITY PROFILE</span>
                        <select 
                          className="input-field" 
                          value={selectedVolProfile} 
                          onChange={(e) => setSelectedVolProfile(e.target.value)}
                          required
                          style={{ background: '#1f2937' }}
                        >
                          <option value="LOW">LOW (Minecraft - 1% step)</option>
                          <option value="MEDIUM">MEDIUM (Valorant - 3% step)</option>
                          <option value="HIGH">HIGH (Free Fire - 8% step)</option>
                        </select>
                      </div>

                      <div className="input-group">
                        <span className="input-label">LIQUIDITY PROFILE</span>
                        <select 
                          className="input-field" 
                          value={selectedLiqProfile} 
                          onChange={(e) => setSelectedLiqProfile(e.target.value)}
                          required
                          style={{ background: '#1f2937' }}
                        >
                          <option value="LOW">LOW (High Price Sensitivity - 1.5x)</option>
                          <option value="MEDIUM">MEDIUM (Normal Price Sensitivity - 1.0x)</option>
                          <option value="HIGH">HIGH (Low Price Sensitivity - 0.5x)</option>
                        </select>
                      </div>

                      <button type="submit" className="btn-execute buy" style={{ padding: '10px', marginTop: '8px' }}>
                        Save Asset Profiles 💾
                      </button>
                    </form>
                  </div>

                  {/* Right Column: Engine Toggles list */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Active Market Engines ({priceEngines.length})</span>
                    <div className="v-table-container">
                      <table className="v-table" style={{ fontSize: '0.8rem' }}>
                        <thead>
                          <tr>
                            <th>Engine Name</th>
                            <th>Weight</th>
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {priceEngines.map((eng) => (
                            <tr key={eng.id}>
                              <td style={{ fontWeight: 700, color: 'white' }}>{eng.name}</td>
                              <td>{eng.weight.toFixed(1)}x</td>
                              <td>
                                <span style={{ 
                                  color: eng.isEnabled ? 'var(--color-green)' : 'var(--color-red)',
                                  fontWeight: 700
                                }}>
                                  {eng.isEnabled ? 'ACTIVE' : 'DISABLED'}
                                </span>
                              </td>
                              <td>
                                <button 
                                  onClick={() => handleToggleEngine(eng.id, !eng.isEnabled)}
                                  className="action-btn"
                                  style={{ 
                                    padding: '3px 8px', 
                                    fontSize: '0.68rem',
                                    background: eng.isEnabled ? 'rgba(239,68,68,0.1)' : 'rgba(34,197,94,0.1)',
                                    color: eng.isEnabled ? 'var(--color-red)' : 'var(--color-green)',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer'
                                  }}
                                  type="button"
                                >
                                  {eng.isEnabled ? 'Disable' : 'Enable'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </div>

                {/* Volatility/Liquidity Profiles Overview Table */}
                <div style={{ marginTop: '24px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Assets Engine Profile Registry</span>
                  <div className="v-table-container" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                    <table className="v-table" style={{ fontSize: '0.8rem' }}>
                      <thead>
                        <tr>
                          <th>Symbol</th>
                          <th>Asset Name</th>
                          <th>Live Price</th>
                          <th>Volatility Profile</th>
                          <th>Liquidity Profile</th>
                        </tr>
                      </thead>
                      <tbody>
                        {priceEngineAssets.map((a) => (
                          <tr key={a.id}>
                            <td style={{ fontWeight: 700, color: 'white' }}>{a.symbol}</td>
                            <td>{a.name}</td>
                            <td style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                              <VCoinsIcon size={11} style={{ color: 'var(--text-secondary)' }} />
                              {a.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td>
                              <span style={{ 
                                color: a.volatilityProfile?.profile === 'LOW' 
                                  ? 'var(--color-green)' 
                                  : a.volatilityProfile?.profile === 'HIGH' 
                                  ? 'var(--color-red)' 
                                  : 'var(--color-primary)',
                                fontWeight: 700
                              }}>
                                {a.volatilityProfile?.profile || 'MEDIUM'} ({a.volatilityProfile?.indexValue || 0.03})
                              </span>
                            </td>
                            <td>
                              <span style={{ 
                                color: a.liquidityProfile?.profile === 'HIGH' 
                                  ? 'var(--color-green)' 
                                  : a.liquidityProfile?.profile === 'LOW' 
                                  ? 'var(--color-red)' 
                                  : 'var(--color-primary)',
                                fontWeight: 700
                              }}>
                                {a.liquidityProfile?.profile || 'MEDIUM'} ({a.liquidityProfile?.multiplier || 1.0}x)
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>

            </div>
          )}


          {/* ORDERS TAB */}
          {activeTab === 'orders' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="v-card" style={{ padding: '20px' }}>
                <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'white', marginBottom: '4px' }}>Open Orders Queue</h2>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '16px' }}>Pending limit and stop trigger orders</span>
                <div className="v-table-container">
                  <table className="v-table">
                    <thead>
                      <tr>
                        <th>Asset</th>
                        <th>Type</th>
                        <th>Method</th>
                        <th>Price</th>
                        <th>Quantity Filled</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {userOrders.filter(o => o.status === 'PENDING').map(o => (
                        <tr key={o.id}>
                          <td style={{ fontWeight: 600 }}>{o.asset.symbol}</td>
                          <td style={{ color: o.type === 'BUY' ? 'var(--color-green)' : 'var(--color-red)' }}>{o.type}</td>
                          <td>{o.orderMethod}</td>
                          <td>{o.price ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={12} />{o.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span> : '-'}</td>
                          <td>{o.filledQty} / {o.quantity}</td>
                          <td>{o.status}</td>
                        </tr>
                      ))}
                      {userOrders.filter(o => o.status === 'PENDING').length === 0 && (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No pending orders.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ANALYTICS TAB */}
          {activeTab === 'analytics' && user && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {analyticsLoading && !analytics ? (
                <div className="v-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <span style={{ fontSize: '1.2rem', display: 'block', marginBottom: '8px' }}>🔄 Compiling Personal Trading Analytics...</span>
                  <span style={{ fontSize: '0.8rem' }}>Querying trade records, ledger statements, and portfolio snapshots...</span>
                </div>
              ) : analytics && analytics.totalTrades === 0 ? (
                <div className="v-card" style={{ padding: '60px 40px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
                  <div style={{ fontSize: '3rem' }}>📊</div>
                  <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'white' }}>You haven't completed any trades yet</h2>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: '400px' }}>
                    Start trading to unlock detailed lifetime return charts, win rates, allocations, calendars, and volatility scores.
                  </span>
                  <button 
                    className="btn-primary" 
                    onClick={() => setActiveTab('market')}
                    style={{
                      padding: '10px 24px',
                      background: 'var(--color-primary)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Go To Market
                  </button>
                </div>
              ) : analytics ? (
                <>
                  {/* Top Summary Cards */}
                  <div className="grid-4">
                    <div className="v-card" style={{ padding: '16px' }}>
                      <span className="label-caps">Total Lifetime Return</span>
                      <div className="number-large-bold" style={{ marginTop: '4px', fontSize: '22px', color: analytics.totalLifetimeReturn >= 0 ? 'var(--color-green)' : 'var(--color-red)' }}>
                        {analytics.totalLifetimeReturn >= 0 ? '+' : ''}{analytics.totalLifetimeReturn.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block' }}>
                        {analytics.percentageReturn >= 0 ? '+' : ''}{analytics.percentageReturn.toFixed(2)}% return since creation
                      </span>
                    </div>

                    <div className="v-card" style={{ padding: '16px' }}>
                      <span className="label-caps">Win Rate</span>
                      <div className="number-large-bold" style={{ marginTop: '4px', fontSize: '22px', color: 'var(--color-green)' }}>
                        {analytics.winRate.toFixed(1)}%
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block' }}>
                        From all executed positions
                      </span>
                    </div>

                    <div className="v-card" style={{ padding: '16px' }}>
                      <span className="label-caps">Total Trades</span>
                      <div className="number-large-bold" style={{ marginTop: '4px', fontSize: '22px', color: 'white' }}>
                        {analytics.totalTrades} Executed
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block' }}>
                        {analytics.buyOrdersCount} Buys • {analytics.sellOrdersCount} Sells
                      </span>
                    </div>

                    <div className="v-card" style={{ padding: '16px' }}>
                      <span className="label-caps">Current Portfolio Value</span>
                      <div className="number-large-bold" style={{ marginTop: '4px', fontSize: '22px', color: 'white' }}>
                        {analytics.portfolioValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block' }}>
                        Cash: {analytics.cashBalance.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC • Holdings: {analytics.holdingsValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC
                      </span>
                    </div>
                  </div>

                  {/* Portfolio Growth & Profit Timeline */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.8fr', gap: '16px' }}>
                    {/* Profit & Loss comparative analysis */}
                    <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <h3 className="card-title">Profit & Loss Analysis</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flexGrow: 1, justifyContent: 'center' }}>
                        {[
                          { label: "Today's Profit/Loss", value: analytics.pnlAnalysis.today },
                          { label: "This Week", value: analytics.pnlAnalysis.week },
                          { label: "This Month", value: analytics.pnlAnalysis.month },
                          { label: "This Year", value: analytics.pnlAnalysis.year },
                          { label: "Lifetime Return", value: analytics.pnlAnalysis.lifetime }
                        ].map((row, idx) => (
                          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{row.label}</span>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: row.value >= 0 ? 'var(--color-green)' : 'var(--color-red)' }}>
                              {row.value >= 0 ? '+' : ''}{row.value.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Interactive Portfolio Growth graph */}
                    <div className="v-card" style={{ padding: '20px', position: 'relative' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                        <h3 className="card-title">Portfolio Growth Analysis</h3>
                        <div style={{ display: 'flex', gap: '4px', background: 'rgba(255,255,255,0.02)', padding: '2px', borderRadius: '4px' }}>
                          {['1D', '7D', '30D', '3M', '1Y', 'ALL'].map(t => (
                            <button
                              key={t}
                              onClick={() => setAnalyticsChartRange(t)}
                              style={{
                                border: 'none',
                                background: t === analyticsChartRange ? 'rgba(99,102,241,0.15)' : 'none',
                                color: t === analyticsChartRange ? 'var(--color-primary)' : 'var(--text-muted)',
                                fontSize: '0.65rem',
                                padding: '2px 6px',
                                borderRadius: '2px',
                                cursor: 'pointer',
                                fontWeight: 600
                              }}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Tooltip Overlay */}
                      {hoveredPoint && (
                        <div style={{
                          position: 'absolute',
                          top: '60px',
                          left: '20px',
                          background: 'rgba(15,23,42,0.95)',
                          border: '1px solid var(--border-color)',
                          borderRadius: '6px',
                          padding: '8px 12px',
                          zIndex: 10,
                          fontSize: '0.72rem',
                          boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)'
                        }}>
                          <span style={{ display: 'block', color: 'var(--text-muted)' }}>Date: {new Date(hoveredPoint.timestamp).toLocaleDateString()}</span>
                          <span style={{ display: 'block', fontWeight: 700, color: 'white' }}>Value: {hoveredPoint.value.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC</span>
                          <span style={{ display: 'block', color: hoveredPoint.change >= 0 ? 'var(--color-green)' : 'var(--color-red)', fontWeight: 600 }}>
                            Change: {hoveredPoint.change >= 0 ? '+' : ''}{hoveredPoint.change.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC
                          </span>
                        </div>
                      )}

                      <div style={{ height: '160px', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                        {/* Custom SVG line chart based on portfolioHistory */}
                        {portfolioHistory && portfolioHistory.length > 0 ? (
                          <svg 
                            width="100%" 
                            height="100%" 
                            viewBox="0 0 500 160" 
                            preserveAspectRatio="none"
                            style={{ overflow: 'visible' }}
                          >
                            {/* SVG Grid lines */}
                            {[20, 60, 100, 140].map((y, idx) => (
                              <line key={idx} x1="0" y1={y} x2="500" y2={y} stroke="rgba(255,255,255,0.015)" strokeWidth="1" />
                            ))}

                            {(() => {
                              const points = portfolioHistory;
                              const minVal = Math.min(...points.map(p => p.value)) * 0.98;
                              const maxVal = Math.max(...points.map(p => p.value)) * 1.02;
                              const valRange = maxVal - minVal || 1;

                              const coordinates = points.map((p, idx) => {
                                const x = (idx / (points.length - 1 || 1)) * 500;
                                const y = 140 - ((p.value - minVal) / valRange) * 120;
                                return { x, y, point: p };
                              });

                              const pathData = coordinates.reduce((path, p, idx) => 
                                idx === 0 ? `M ${p.x} ${p.y}` : `${path} L ${p.x} ${p.y}`
                              , "");

                              const fillPathData = coordinates.length > 0 
                                ? `${pathData} L ${coordinates[coordinates.length - 1].x} 150 L ${coordinates[0].x} 150 Z`
                                : "";

                              return (
                                <>
                                  <path d={pathData} fill="none" stroke="var(--color-green)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                                  <path d={fillPathData} fill="url(#analytics-chart-gradient)" opacity="0.04" />
                                  
                                  {/* Interactive overlay points */}
                                  {coordinates.map((c, idx) => (
                                    <circle
                                      key={idx}
                                      cx={c.x}
                                      cy={c.y}
                                      r={hoveredPoint?.timestamp === c.point.timestamp ? "5" : "3"}
                                      fill="var(--color-green)"
                                      stroke="white"
                                      strokeWidth={hoveredPoint?.timestamp === c.point.timestamp ? "2" : "0"}
                                      style={{ cursor: 'pointer', transition: 'all 0.1s' }}
                                      onMouseEnter={() => {
                                        const prevVal = idx > 0 ? coordinates[idx - 1].point.value : c.point.value;
                                        setHoveredPoint({
                                          timestamp: c.point.timestamp,
                                          value: c.point.value,
                                          change: c.point.value - prevVal
                                        });
                                      }}
                                      onMouseLeave={() => setHoveredPoint(null)}
                                    />
                                  ))}
                                </>
                              );
                            })()}
                            <defs>
                              <linearGradient id="analytics-chart-gradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="var(--color-green)" />
                                <stop offset="100%" stopColor="transparent" />
                              </linearGradient>
                            </defs>
                          </svg>
                        ) : (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No historical snapshots found yet.</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Best & Worst Trades & Trading Behaviour */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.8fr', gap: '16px' }}>
                    
                    {/* Execution Performance (Best & Worst Trades) */}
                    <div className="v-card" style={{ padding: '20px' }}>
                      <h3 className="card-title" style={{ marginBottom: '14px' }}>Best & Worst Executions</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {[
                          { label: 'Best Performing Asset', value: analytics.bestWorstTrades.bestAsset, color: 'var(--color-green)' },
                          { label: 'Worst Performing Asset', value: analytics.bestWorstTrades.worstAsset, color: 'var(--color-red)' },
                          { label: 'Highest Profit Trade', value: `${analytics.bestWorstTrades.highestProfitTrade.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC`, color: 'var(--color-green)' },
                          { label: 'Highest Loss Trade', value: `${analytics.bestWorstTrades.highestLossTrade.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC`, color: 'var(--color-red)' },
                          { label: 'Longest Held Asset', value: analytics.bestWorstTrades.longestHeldAsset, color: 'white' },
                          { label: 'Fastest Profitable Trade', value: analytics.bestWorstTrades.fastestProfitableTrade, color: 'white' }
                        ].map((item, idx) => (
                          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{item.label}</span>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: item.color }}>{item.value || '-'}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Trading Behaviour Analysis */}
                    <div className="v-card" style={{ padding: '20px' }}>
                      <h3 className="card-title" style={{ marginBottom: '14px' }}>Trading Behaviour</h3>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Avg Holding Time</span>
                            <span style={{ fontSize: '1rem', fontWeight: 700, color: 'white' }}>{analytics.tradingBehaviour.avgHoldingTime}</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Average Buy size</span>
                            <span style={{ fontSize: '1.05rem', fontWeight: 700, color: 'white' }}>{analytics.tradingBehaviour.avgBuySize.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Average Sell size</span>
                            <span style={{ fontSize: '1.05rem', fontWeight: 700, color: 'white' }}>{analytics.tradingBehaviour.avgSellSize.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC</span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Favourite Asset</span>
                            <span style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--color-primary)' }}>{analytics.tradingBehaviour.favAsset}</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Most Traded Asset</span>
                            <span style={{ fontSize: '1rem', fontWeight: 700, color: 'white' }}>{analytics.tradingBehaviour.mostTradedAsset}</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Trading Frequency</span>
                            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'white' }}>
                              {analytics.tradingBehaviour.tradesPerWeek.toFixed(1)}/Wk • {analytics.tradingBehaviour.tradesPerMonth.toFixed(1)}/Mo
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Asset Allocation & Diversification Score */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.8fr 1.2fr', gap: '16px' }}>
                    {/* Donut Allocation progress segment bars */}
                    <div className="v-card" style={{ padding: '20px' }}>
                      <h3 className="card-title" style={{ marginBottom: '14px' }}>Asset Allocation</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {analytics.assetAllocation.map((item: any, idx: number) => (
                          <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: item.color }} />
                                {item.name}
                              </span>
                              <span style={{ color: 'var(--text-secondary)' }}>
                                {item.value.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC ({item.percentage.toFixed(1)}%)
                              </span>
                            </div>
                            <div style={{ height: '5px', background: 'rgba(255,255,255,0.03)', borderRadius: '3px', overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${item.percentage}%`, background: item.color, borderRadius: '3px' }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Diversification Score card */}
                    <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div>
                        <h3 className="card-title">Portfolio Diversification Score</h3>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Analyzed concentration risk rating</span>
                      </div>
                      <div style={{ textAlign: 'center', padding: '16px 0' }}>
                        <div style={{
                          fontSize: '1.8rem',
                          fontWeight: 900,
                          color: analytics.diversificationScore === 'Excellent' ? 'var(--color-green)'
                            : analytics.diversificationScore === 'Good' ? '#a855f7'
                            : analytics.diversificationScore === 'Average' ? 'var(--color-gold)' : 'var(--color-red)'
                        }}>
                          {analytics.diversificationScore}
                        </div>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Based on category diversity and asset holdings spread</span>
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(255,255,255,0.02)', padding: '8px', borderRadius: '6px' }}>
                        {analytics.diversificationScore === 'Excellent' || analytics.diversificationScore === 'Good'
                          ? "✓ Excellent concentration spread. Your portfolio is insulated from single-asset market shocks."
                          : "⚠ Warning: Your portfolio is heavily concentrated in single holdings. Consider trading RPG/Shooters to distribute exposure."}
                      </div>
                    </div>
                  </div>

                  {/* Monthly Performance Heatmap Grid */}
                  <div className="v-card" style={{ padding: '20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <div>
                        <h3 className="card-title">Monthly Trading Calendar Heatmap</h3>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Daily realized trade outcomes over the last 30 calendar days</span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', fontSize: '0.65rem' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ width: '8px', height: '8px', background: 'rgba(16, 185, 129, 0.25)', border: '1.5px solid var(--color-green)', borderRadius: '2px' }} /> Profit</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ width: '8px', height: '8px', background: 'rgba(239, 68, 68, 0.25)', border: '1.5px solid var(--color-red)', borderRadius: '2px' }} /> Loss</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{ width: '8px', height: '8px', background: 'rgba(255, 255, 255, 0.03)', borderRadius: '2px' }} /> No Trading</span>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: '8px', marginTop: '16px' }}>
                      {analytics.monthlyPerformance.map((day: any, idx: number) => {
                        const cellColor = day.status === 'PROFIT' ? 'rgba(16, 185, 129, 0.25)'
                          : day.status === 'LOSS' ? 'rgba(239, 68, 68, 0.25)'
                          : 'rgba(255, 255, 255, 0.03)';
                        
                        const borderColor = day.status === 'PROFIT' ? 'var(--color-green)'
                          : day.status === 'LOSS' ? 'var(--color-red)'
                          : 'transparent';

                        return (
                          <div
                            key={idx}
                            onClick={() => {
                              if (day.tradesCount > 0) {
                                setSelectedCalendarDay(day);
                              }
                            }}
                            style={{
                              background: cellColor,
                              border: `1.5px solid ${borderColor}`,
                              borderRadius: '6px',
                              padding: '10px 4px',
                              textAlign: 'center',
                              cursor: day.tradesCount > 0 ? 'pointer' : 'default',
                              transition: 'transform 0.1s',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '4px'
                            }}
                            onMouseEnter={(e) => { if (day.tradesCount > 0) e.currentTarget.style.transform = 'scale(1.05)' }}
                            onMouseLeave={(e) => { if (day.tradesCount > 0) e.currentTarget.style.transform = 'scale(1)' }}
                          >
                            <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', display: 'block' }}>
                              {new Date(day.date).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                            </span>
                            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'white' }}>
                              {day.tradesCount > 0 ? `${day.tradesCount} Tx` : '-'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Calendar day click modal popup */}
                  {selectedCalendarDay && (
                    <div style={{
                      position: 'fixed',
                      top: 0,
                      left: 0,
                      width: '100vw',
                      height: '100vh',
                      background: 'rgba(0,0,0,0.6)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      zIndex: 100,
                      backdropFilter: 'blur(3px)'
                    }}>
                      <div className="v-card" style={{ width: '450px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '10px' }}>
                          <h3 style={{ margin: 0, color: 'white', fontSize: '1rem' }}>
                            Trading Logs: {new Date(selectedCalendarDay.date).toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                          </h3>
                          <button 
                            onClick={() => setSelectedCalendarDay(null)}
                            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '1.2rem' }}
                          >
                            ✕
                          </button>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-around', background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '6px' }}>
                          <div>
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block' }}>Day Profit</span>
                            <span style={{ fontSize: '0.9rem', color: 'var(--color-green)', fontWeight: 700 }}>+{selectedCalendarDay.profit.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block' }}>Day Loss</span>
                            <span style={{ fontSize: '0.9rem', color: 'var(--color-red)', fontWeight: 700 }}>-{selectedCalendarDay.loss.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC</span>
                          </div>
                        </div>
                        <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {selectedCalendarDay.tradesList.map((t: any, index: number) => (
                            <div key={index} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px', background: 'rgba(255,255,255,0.01)', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.02)' }}>
                              <div>
                                <span style={{ fontWeight: 700, color: 'white', marginRight: '6px', fontSize: '0.85rem' }}>{t.symbol}</span>
                                <span style={{ fontSize: '0.68rem', background: t.action === 'BUY' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)', color: t.action === 'BUY' ? 'var(--color-green)' : 'var(--color-red)', padding: '1px 4px', borderRadius: '2px', fontWeight: 600 }}>{t.action}</span>
                              </div>
                              <span style={{ fontSize: '0.8rem', color: 'white' }}>
                                {t.qty} units @ {t.price} VC
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Cumulative Profit Timeline curve */}
                  <div className="v-card" style={{ padding: '20px' }}>
                    <h3 className="card-title" style={{ marginBottom: '14px' }}>Cumulative Profit Timeline</h3>
                    <div style={{ height: '120px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {analytics.profitTimeline && analytics.profitTimeline.length > 0 ? (
                        <svg width="100%" height="100%" viewBox="0 0 500 120" preserveAspectRatio="none">
                          {/* Baseline grid */}
                          <line x1="0" y1="60" x2="500" y2="60" stroke="rgba(255,255,255,0.04)" strokeDasharray="3,3" />
                          {(() => {
                            const pts = analytics.profitTimeline;
                            const values = pts.map((p: any) => p.pnl);
                            const maxVal = Math.max(...values, 100);
                            const minVal = Math.min(...values, -100);
                            const valRange = maxVal - minVal || 1;

                            const coords = pts.map((p: any, idx: number) => {
                              const x = (idx / (pts.length - 1 || 1)) * 500;
                              const y = 100 - ((p.pnl - minVal) / valRange) * 80;
                              return `${x},${y}`;
                            }).join(" ");

                            return (
                              <polyline
                                points={coords}
                                fill="none"
                                stroke="var(--color-primary)"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            );
                          })()}
                        </svg>
                      ) : (
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Create closed sell trade cycles to generate cumulative profit timelines.</span>
                      )}
                    </div>
                  </div>

                  {/* Risk Analysis Card */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div className="v-card" style={{ padding: '20px' }}>
                      <h3 className="card-title" style={{ marginBottom: '14px' }}>Risk Analysis</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Maximum Drawdown</span>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-red)' }}>
                            {analytics.riskAnalysis.maxDrawdown.toFixed(2)}%
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Daily Volatility Standard Deviation</span>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'white' }}>
                            {analytics.riskAnalysis.volatility.toFixed(2)}%
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Quantitative Risk score</span>
                          <span style={{
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            color: analytics.riskAnalysis.riskScore === 'High' ? 'var(--color-red)'
                              : analytics.riskAnalysis.riskScore === 'Moderate' ? 'var(--color-gold)' : 'var(--color-green)'
                          }}>
                            {analytics.riskAnalysis.riskScore}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Largest Single Loss</span>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-red)' }}>
                            {analytics.riskAnalysis.largestLoss.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Largest Single Profit</span>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-green)' }}>
                            {analytics.riskAnalysis.largestProfit.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Level Progression progression card */}
                    <div className="v-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                      <div>
                        <h3 className="card-title">Level Progression</h3>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Trader Score metrics and progress tracking</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Current Level</span>
                          <span style={{ display: 'block', fontSize: '1.5rem', fontWeight: 900, color: 'white' }}>Level {analytics.levelProgression.level}</span>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Trader Score (TS)</span>
                          <span style={{ display: 'block', fontSize: '1rem', fontWeight: 700, color: 'var(--color-primary)' }}>{(analytics.levelProgression.currentXp || 0).toLocaleString()} / {(analytics.levelProgression.xpToNextLevel || 100).toLocaleString()} TS</span>
                        </div>
                      </div>
                      <div style={{ height: '6px', background: 'rgba(255,255,255,0.03)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${analytics.levelProgression.progress}%`, background: 'var(--color-primary)', borderRadius: '3px' }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        <span>TS Earned Today: +{analytics.levelProgression.xpToday} TS</span>
                        <span>TS Earned This Week: +{analytics.levelProgression.xpThisWeek} TS</span>
                      </div>
                    </div>
                  </div>

                  {/* Mission & Leaderboard Analytics */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '16px' }}>
                    <div className="v-card" style={{ padding: '20px' }}>
                      <h3 className="card-title" style={{ marginBottom: '14px' }}>Missions Analytics</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Completed Missions</span>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'white' }}>{analytics.missionAnalytics.completedMissions}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Expired/Failed Missions</span>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>{analytics.missionAnalytics.failedMissions}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Daily streak record</span>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-gold)' }}>{analytics.missionAnalytics.currentStreak} Days</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '6px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Daily Missions Completed today</span>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'white' }}>{analytics.missionAnalytics.dailyCompleted} / 3</span>
                        </div>
                      </div>
                    </div>

                    <div className="v-card" style={{ padding: '20px' }}>
                      <h3 className="card-title" style={{ marginBottom: '14px' }}>Leaderboard Standing</h3>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Global rank</span>
                            <span style={{ fontSize: '1rem', fontWeight: 700, color: 'white' }}>#{analytics.leaderboardAnalytics.globalRank}</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Friends Rank</span>
                            <span style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--color-primary)' }}>#{analytics.leaderboardAnalytics.friendsRank}</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Highest Rank Achieved</span>
                            <span style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--color-green)' }}>#{analytics.leaderboardAnalytics.highestRank}</span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Net Worth Rank</span>
                            <span style={{ fontSize: '1.05rem', fontWeight: 700, color: 'white' }}>#{analytics.leaderboardAnalytics.netWorthRank}</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Weekly Standing rank</span>
                            <span style={{ fontSize: '1.05rem', fontWeight: 700, color: 'white' }}>#{analytics.leaderboardAnalytics.weeklyRank}</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>Monthly Standing rank</span>
                            <span style={{ fontSize: '1.05rem', fontWeight: 700, color: 'white' }}>#{analytics.leaderboardAnalytics.monthlyRank}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* PREMIUM ANALYTICS PANEL */}
                  {user.profile?.isPremium ? (
                    <div className="v-card" style={{ padding: '24px', border: '1.5px solid var(--color-primary)', background: 'linear-gradient(to bottom, rgba(99,102,241,0.05), transparent)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '12px' }}>
                        <div>
                          <h3 style={{ color: 'white', margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            👑 Premium AI Trading Insights
                          </h3>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Advanced quantitative analysis</span>
                        </div>
                        <span style={{ fontSize: '0.62rem', background: 'rgba(99,102,241,0.2)', color: 'var(--color-primary)', padding: '2px 8px', borderRadius: '4px', fontWeight: 700, textTransform: 'uppercase' }}>Active</span>
                      </div>

                      {analytics.premiumAnalytics ? (
                        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.8fr', gap: '20px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block' }}>Profit Prediction Accuracy</span>
                              <span style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--color-green)' }}>{analytics.premiumAnalytics.predictionAccuracy.toFixed(1)}%</span>
                            </div>
                            <div>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block' }}>AI Suggestion Success Rate</span>
                              <span style={{ fontSize: '1.15rem', fontWeight: 700, color: 'white' }}>{analytics.premiumAnalytics.aiSuggestionSuccessRate.toFixed(1)}%</span>
                            </div>
                            <div>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block' }}>Portfolio Market Index Correlation</span>
                              <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'white' }}>{analytics.premiumAnalytics.portfolioCorrelation} (Highly Correlated)</span>
                            </div>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <div>
                              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Volatilities Comparison Matrix</span>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {analytics.premiumAnalytics.volatilityComparison.map((v: any, index: number) => (
                                  <div key={index} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', paddingBottom: '4px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                                    <span style={{ fontWeight: 600, color: 'white' }}>{v.symbol} Volatility</span>
                                    <span style={{ color: 'var(--text-secondary)' }}>{v.volatility.toFixed(1)}%</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', background: 'rgba(255,255,255,0.02)', padding: '8px', borderRadius: '4px', fontSize: '0.74rem', marginTop: '4px' }}>
                              <span>Beta: {analytics.premiumAnalytics.advancedRiskMetrics.beta.toFixed(2)}</span>
                              <span>Sharpe: {analytics.premiumAnalytics.advancedRiskMetrics.sharpeRatio.toFixed(2)}</span>
                              <span>Treynor: {analytics.premiumAnalytics.advancedRiskMetrics.treynorRatio.toFixed(2)}</span>
                            </div>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="v-card" style={{ padding: '24px', border: '1px solid rgba(255,255,255,0.05)', background: 'rgba(0,0,0,0.2)', position: 'relative', overflow: 'hidden' }}>
                      <div style={{ filter: 'blur(3px)', opacity: 0.25, pointerEvents: 'none' }}>
                        <h3 style={{ color: 'white', margin: 0, fontSize: '1.1rem' }}>👑 Premium AI Trading Insights</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginTop: '10px' }}>
                          <div>
                            <span style={{ fontSize: '0.7rem', display: 'block' }}>Profit Prediction Accuracy</span>
                            <span style={{ fontSize: '1.15rem', fontWeight: 700 }}>88.2%</span>
                          </div>
                          <div>
                            <span style={{ fontSize: '0.7rem', display: 'block' }}>AI Suggestion Success Rate</span>
                            <span style={{ fontSize: '1.15rem', fontWeight: 700 }}>81.5%</span>
                          </div>
                        </div>
                      </div>
                      <div style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        background: 'rgba(15,23,42,0.7)',
                        zIndex: 10
                      }}>
                        <span style={{ fontSize: '1.4rem' }}>🔒</span>
                        <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'white' }}>Unlock Premium AI Analytics & Risk Metrics</span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center', maxWidth: '300px' }}>
                          Get predictive accuracies, Sharpe ratios, market correlations, and volatility spreads.
                        </span>
                        <button 
                          className="btn-primary" 
                          onClick={() => setActiveTab('store')}
                          style={{
                            padding: '6px 16px',
                            background: 'linear-gradient(to right, #a855f7, #6366f1)',
                            color: 'white',
                            border: 'none',
                            borderRadius: '6px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            fontSize: '0.74rem',
                            marginTop: '4px'
                          }}
                        >
                          Upgrade To Premium
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          )}

          {/* NEWS & EVENTS TAB */}
          {activeTab === 'news' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="v-card" style={{ padding: '20px' }}>
                <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'white', marginBottom: '4px' }}>News & Global Events</h2>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '16px' }}>Day 0 official launch coverage and updates</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {assetNews.map((n) => {
                    const isPos = n.impact === 'POSITIVE';
                    return (
                      <div key={n.id} style={{ padding: '16px', background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(255,255,255,0.03)', borderRadius: '6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                          <span style={{ fontWeight: 700, color: 'white' }}>{n.title}</span>
                          <span style={{ fontSize: '0.72rem', background: isPos ? 'var(--color-green-bg)' : 'rgba(255,255,255,0.05)', color: isPos ? 'var(--color-green)' : 'var(--text-secondary)', padding: '2px 8px', borderRadius: '4px', fontWeight: 600 }}>
                            {n.impact}
                          </span>
                        </div>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{n.content}</p>
                      </div>
                    );
                  })}
                  {assetNews.length === 0 && (
                    <span style={{ color: 'var(--text-muted)' }}>No sentiment news logs seeded yet.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* LEADERBOARD TAB */}
          {activeTab === 'leaderboard' && (
            <div className="v-card" style={{ padding: '20px' }}>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'white', marginBottom: '4px' }}>Leaderboard</h2>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '16px' }}>Top performing exchange traders</span>
              <div className="v-table-container">
                <table className="v-table">
                  <thead>
                    <tr>
                      <th style={{ width: '80px' }}>Rank</th>
                      <th>Trader</th>
                      <th>Net Worth</th>
                      <th>Level</th>
                      <th style={{ textAlign: 'center' }}>Trades Executed</th>
                      <th style={{ textAlign: 'center' }}>Win Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaderboard.map((item, idx) => {
                      const isMe = user && item.id === user.id;
                      let rankBadgeColor = 'var(--text-muted)';
                      if (idx === 0) rankBadgeColor = '#eab308'; // Gold
                      else if (idx === 1) rankBadgeColor = '#cbd5e1'; // Silver
                      else if (idx === 2) rankBadgeColor = '#b45309'; // Bronze
                      const getFrameStyle = (frame: string): React.CSSProperties => {
                        if (frame === 'frame_founder_gold') return { border: '2px solid #eab308', boxShadow: '0 0 8px rgba(234,179,8,0.5)' };
                        if (frame === 'frame_diamond_neon') return { border: '2px solid #3b82f6', boxShadow: '0 0 8px rgba(59,130,246,0.5)' };
                        if (frame === 'frame_cyber_purple') return { border: '2px solid #a855f7', boxShadow: '0 0 8px rgba(168,85,247,0.5)' };
                        if (frame === 'frame_obsidian_black') return { border: '2px solid #1e293b', boxShadow: '0 0 6px rgba(0,0,0,0.8)' };
                        if (frame === 'frame_galaxy') return { border: '2px solid #ec4899', boxShadow: '0 0 10px rgba(236,72,153,0.5)' };
                        if (frame === 'frame_animated_premium') return { border: '2px solid #10b981', boxShadow: '0 0 10px rgba(16,185,129,0.6)' };
                        return { border: '1.5px solid rgba(255,255,255,0.1)' };
                      };

                      const getUsernameColor = (color: string): string => {
                        if (color === 'color_gold') return '#eab308';
                        if (color === 'color_purple') return '#a855f7';
                        if (color === 'color_blue') return '#3b82f6';
                        if (color === 'color_emerald') return '#10b981';
                        if (color === 'color_ruby') return '#ef4444';
                        return '#ffffff';
                      };

                      const getBadgeIcon = (badge: string): string => {
                        if (badge === 'badge_founder') return '👑';
                        if (badge === 'badge_elite_trader') return '⭐';
                        if (badge === 'badge_diamond_trader') return '💎';
                        if (badge === 'badge_beta_tester') return '🛠️';
                        if (badge === 'badge_top_investor') return '📈';
                        if (badge === 'badge_season_champion') return '🏆';
                        if (badge === 'badge_mm_hunter') return '⚔️';
                        return '';
                      };

                      const frameStyle = getFrameStyle(item.equippedFrame || 'default');
                      const nameColor = getUsernameColor(item.equippedColor || 'default');
                      const textShadow = item.equippedColor === 'color_diamond_white' ? '0 0 8px rgba(255,255,255,0.6)' : 'none';
                      const badgeIcon = getBadgeIcon(item.equippedBadge || 'default');

                      return (
                        <tr key={item.id} style={{ background: isMe ? 'rgba(99,102,241,0.08)' : 'none', borderLeft: isMe ? '4px solid var(--color-primary)' : 'none' }}>
                          <td style={{ fontWeight: 800, color: rankBadgeColor, fontSize: '1rem' }}>
                            {idx === 0 ? '👑 #1' : `#${idx + 1}`}
                          </td>
                          <td 
                            onClick={() => {
                              setViewProfileUserId(item.id);
                              setActiveTab('profile');
                            }}
                            style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: isMe ? 700 : 500, cursor: 'pointer' }}
                            title="View Trader Profile"
                          >
                            <img src={item.avatar} alt="Avatar" style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover', ...frameStyle }} />
                            <div>
                              <span style={{ color: nameColor, textShadow, display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}>
                                {badgeIcon && <span>{badgeIcon}</span>}
                                {item.username} {isMe ? '(You)' : ''}
                              </span>
                              {item.isPremium && <span style={{ fontSize: '0.65rem', background: 'linear-gradient(90deg, #ec4899, #8b5cf6)', color: 'white', padding: '1px 6px', borderRadius: '10px', fontWeight: 600, marginLeft: '6px' }}>PREMIUM</span>}
                            </div>
                          </td>
                          <td style={{ fontWeight: 700, color: 'var(--color-green)' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <VCoinsIcon size={14} />
                              {item.netWorth.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                            </span>
                          </td>
                          <td style={{ fontWeight: 600, color: 'var(--color-primary)' }}>Lvl {item.level}</td>
                          <td style={{ fontWeight: 600, textAlign: 'center', color: '#e2e8f0' }}>{item.tradesCount || 0}</td>
                          <td style={{ fontWeight: 700, textAlign: 'center', color: (item.winRate || 0) >= 50 ? 'var(--color-green)' : '#f87171' }}>
                            {item.winRate || 0}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* COMMUNITY TAB */}
          {activeTab === 'community' && (
            <CommunityHub 
              currentUser={user} 
              handleSelectAsset={handleSelectAsset} 
              assets={assets} 
            />
          )}

                              {/* STORE TAB */}
          {activeTab === 'store' && (
            <>
              {/* SHOP VIEW */}
              {storeView === 'SHOP' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', paddingBottom: '40px' }}>
                  
                  {/* Store Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                    <div>
                      <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'white', letterSpacing: '-0.025em' }}>VStock Customization Shop</h2>
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Upgrade to Pro tiers or purchase permanent profile cosmetics using Razorpay real-money checkouts.</span>
                    </div>
                    <div style={{ fontSize: '0.8rem', background: 'rgba(99,102,241,0.05)', color: 'var(--color-primary)', border: '1px solid rgba(99,102,241,0.15)', padding: '6px 12px', borderRadius: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      💳 Secure Payments powered by Razorpay
                    </div>
                  </div>

                  {/* Featured Banner: Launch Offer */}
                  <div className="v-card" style={{
                    position: 'relative',
                    overflow: 'hidden',
                    borderRadius: '12px',
                    padding: '32px',
                    background: 'linear-gradient(135deg, #1e1b4b 0%, #030712 100%)',
                    border: '1.5px solid var(--color-primary)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '24px'
                  }}>
                    <div style={{ zIndex: 2, maxWidth: '600px' }}>
                      <span style={{ fontSize: '0.65rem', background: 'var(--color-primary)', color: 'black', padding: '3px 8px', borderRadius: '4px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Launch Offer • Save 33%</span>
                      <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'white', marginTop: '10px', marginBottom: '8px', lineHeight: 1.1 }}>Monthly Pro Membership</h1>
                      <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '20px' }}>Get immediate access to premium AI-driven market indicators, stock volume profiling, zero trading commission tiers, and exclusive badges.</p>
                      
                      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textDecoration: 'line-through' }}>₹149/month</span>
                          <span style={{ fontSize: '1.8rem', fontWeight: 800, color: 'white' }}>₹99<span style={{ fontSize: '0.9rem', fontWeight: 400, color: 'var(--text-secondary)' }}>/month</span></span>
                        </div>
                        {storeData.isPremium ? (
                          <div style={{ background: 'rgba(34,197,94,0.1)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.2)', padding: '8px 16px', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 800 }}>
                            ✓ Already Owned & Active
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              const premiumProd = storeData.items.find((i: any) => i.sku === 'premium_monthly');
                              if (premiumProd) {
                                setCheckoutProduct(premiumProd);
                                setStoreView('CHECKOUT');
                              }
                            }}
                            className="btn-execute buy"
                            style={{ padding: '12px 24px', fontSize: '0.88rem', fontWeight: 800, boxShadow: '0 0 15px rgba(99,102,241,0.4)' }}
                            disabled={razorpayLoading}
                          >
                            Subscribe Now
                          </button>
                        )}
                      </div>
                    </div>
                    <div style={{
                      width: '160px',
                      height: '160px',
                      background: 'radial-gradient(circle, rgba(99,102,241,0.2) 0%, transparent 70%)',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '5rem',
                      border: '1px dashed rgba(99,102,241,0.3)',
                      zIndex: 2
                    }}>
                      👑
                    </div>
                  </div>

                  {/* Two-Pane Customizer and Shop Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 2.8fr', gap: '24px', alignItems: 'start' }}>
                    
                    {/* LEFT PANE: LIVE PROFILE CUSTOMIZATION PREVIEW */}
                    <div className="v-card" style={{ padding: '20px', position: 'sticky', top: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <h3 className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: 0 }}>
                        <span>Profile Preview</span>
                        {Object.keys(customizationPreview).length > 0 && (
                          <button
                            onClick={() => setCustomizationPreview({})}
                            style={{ background: 'transparent', border: 'none', color: 'var(--color-primary)', fontSize: '0.72rem', cursor: 'pointer', fontWeight: 700 }}
                          >
                            Reset Preview
                          </button>
                        )}
                      </h3>

                      {/* High-Fidelity Customization Preview Card */}
                      <div style={{
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                        padding: '24px',
                        position: 'relative',
                        overflow: 'hidden',
                        background: (() => {
                          const bgSku = customizationPreview.BACKGROUND || user?.equippedBackground || 'default';
                          if (bgSku === 'bg_purple_neon') return 'linear-gradient(135deg, #1e1b4b 0%, #311042 100%)';
                          if (bgSku === 'bg_galaxy') return 'radial-gradient(circle, #020617 0%, #1e1b4b 100%)';
                          if (bgSku === 'bg_dark_carbon') return 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)';
                          return 'rgba(255,255,255,0.01)';
                        })(),
                        minHeight: '220px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        alignItems: 'center',
                        gap: '12px'
                      }}>
                        {/* Glowing Particles for Effects */}
                        {(() => {
                          const effectSku = customizationPreview.EFFECT || user?.equippedEffect || 'default';
                          if (effectSku === 'effect_coins') {
                            return (
                              <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
                                <div className="particles-container">
                                  <div className="particle" style={{ position: 'absolute', bottom: '10px', left: '20%', width: '6px', height: '6px', background: '#fbbf24', borderRadius: '50%', boxShadow: '0 0 8px #fbbf24' }}></div>
                                  <div className="particle" style={{ position: 'absolute', bottom: '20px', left: '50%', width: '5px', height: '5px', background: '#fbbf24', borderRadius: '50%', boxShadow: '0 0 8px #fbbf24' }}></div>
                                  <div className="particle" style={{ position: 'absolute', bottom: '5px', right: '30%', width: '7px', height: '7px', background: '#f59e0b', borderRadius: '50%', boxShadow: '0 0 8px #f59e0b' }}></div>
                                </div>
                              </div>
                            );
                          }
                          if (effectSku === 'effect_purple_glow') {
                            return (
                              <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle, rgba(168,85,247,0.15) 0%, transparent 70%)', pointerEvents: 'none' }}></div>
                            );
                          }
                          return null;
                        })()}

                        {/* Avatar Container with Frame */}
                        <div style={{
                          position: 'relative',
                          width: '84px',
                          height: '84px',
                          borderRadius: '50%',
                          padding: '4px',
                          background: 'rgba(255,255,255,0.02)',
                          border: (() => {
                            const frameSku = customizationPreview.FRAME || user?.equippedFrame || 'default';
                            if (frameSku === 'frame_founder_gold') return '3.5px solid #fbbf24';
                            if (frameSku === 'frame_diamond_neon') return '3.5px solid #22d3ee';
                            return '1px solid rgba(255,255,255,0.1)';
                          })(),
                          boxShadow: (() => {
                            const frameSku = customizationPreview.FRAME || user?.equippedFrame || 'default';
                            if (frameSku === 'frame_founder_gold') return '0 0 15px rgba(251,191,36,0.3)';
                            if (frameSku === 'frame_diamond_neon') return '0 0 15px rgba(34,211,238,0.3)';
                            return 'none';
                          })()
                        }}>
                          <img
                            src={user?.avatar || '/avatars/default.png'}
                            alt="Avatar"
                            style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
                          />
                        </div>

                        {/* Display Name with Custom Username Color */}
                        <div style={{ textAlign: 'center', zIndex: 2 }}>
                          <h4 style={{
                            fontSize: '1rem',
                            fontWeight: 800,
                            margin: 0,
                            color: (() => {
                              const colorSku = customizationPreview.COLOR || user?.equippedColor || 'default';
                              if (colorSku === 'color_gold') return '#fbbf24';
                              if (colorSku === 'color_purple') return '#c084fc';
                              return 'white';
                            })(),
                            textShadow: (() => {
                              const colorSku = customizationPreview.COLOR || user?.equippedColor || 'default';
                              if (colorSku === 'color_gold') return '0 0 8px rgba(251,191,36,0.2)';
                              return 'none';
                            })()
                          }}>
                            {user?.username || 'Trader'}
                            {(() => {
                              const badgeSku = customizationPreview.BADGE || user?.equippedBadge || 'default';
                              if (badgeSku === 'badge_founder') return <span style={{ marginLeft: '4px', fontSize: '0.8rem', verticalAlign: 'middle' }}>👑</span>;
                              return null;
                            })()}
                          </h4>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Level {user?.level || 1} • {user?.rank || 'Bronze V'}</span>
                        </div>

                        {/* Temporary Preview Watermark */}
                        {Object.keys(customizationPreview).length > 0 && (
                          <span style={{ position: 'absolute', bottom: '8px', right: '8px', fontSize: '0.6rem', color: 'var(--color-primary)', background: 'rgba(99,102,241,0.1)', padding: '2px 6px', borderRadius: '4px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Preview Mode</span>
                        )}
                      </div>
                    </div>

                    {/* RIGHT PANE: CATEGORY SELECTOR & PRODUCTS GRID */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      
                      {/* Category Filter Tabs */}
                      <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                        {[
                          { id: 'Premium', label: '👑 Pro Tiers' },
                          { id: 'Avatar Frames', label: '🖼️ Avatar Frames' },
                          { id: 'Backgrounds', label: '📇 Backgrounds' },
                          { id: 'Username Colors', label: '🎨 Name Colors' },
                          { id: 'Profile Badges', label: '🎖️ Badges' },
                          { id: 'Profile Effects', label: '✨ Page Effects' },
                          { id: 'Premium Themes', label: '🌈 Themes' }
                        ].map(cat => (
                          <button
                            key={cat.id}
                            onClick={() => setStoreCosmeticSubTab(cat.id)}
                            className="action-btn"
                            style={{
                              padding: '8px 16px',
                              fontSize: '0.78rem',
                              borderRadius: '4px',
                              background: storeCosmeticSubTab === cat.id ? 'var(--color-primary)' : 'rgba(255,255,255,0.02)',
                              color: storeCosmeticSubTab === cat.id ? 'black' : 'white',
                              fontWeight: storeCosmeticSubTab === cat.id ? 800 : 500,
                              border: 'none',
                              transition: 'all 0.2s',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>

                      {/* Grid items */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '16px' }}>
                        {storeData.items
                          .filter((item: any) => item.category === storeCosmeticSubTab)
                          .map((item: any) => {
                            const isOwned = storeData.ownedItemIds.includes(item.id);
                            const isPremiumActive = item.category === 'Premium' && storeData.isPremium;
                            
                            let isEquipped = false;
                            if (item.type === 'FRAME') isEquipped = user?.equippedFrame === item.sku;
                            else if (item.type === 'BACKGROUND') isEquipped = user?.equippedBackground === item.sku;
                            else if (item.type === 'COLOR') isEquipped = user?.equippedColor === item.sku;
                            else if (item.type === 'BADGE') isEquipped = user?.equippedBadge === item.sku;
                            else if (item.type === 'EFFECT') isEquipped = user?.equippedEffect === item.sku;
                            else if (item.type === 'THEME') isEquipped = user?.equippedTheme === item.sku;

                            return (
                              <div 
                                key={item.id} 
                                style={{ 
                                  padding: '16px', 
                                  borderRadius: '8px', 
                                  border: isEquipped ? '1.5px solid #22c55e' : '1px solid var(--border-color)', 
                                  background: isEquipped ? 'linear-gradient(135deg, rgba(34,197,94,0.02) 0%, transparent 100%)' : 'rgba(255,255,255,0.01)', 
                                  display: 'flex', 
                                  flexDirection: 'column', 
                                  justifyContent: 'space-between', 
                                  gap: '12px',
                                  position: 'relative'
                                }}
                              >
                                {item.isFounder && (
                                  <span style={{ position: 'absolute', top: '8px', right: '8px', fontSize: '0.55rem', background: 'rgba(234,179,8,0.1)', color: '#eab308', padding: '1px 5px', borderRadius: '3px', fontWeight: 700 }}>FOUNDER</span>
                                )}
                                {item.isLimited && (
                                  <span style={{ position: 'absolute', top: '8px', right: '8px', fontSize: '0.55rem', background: 'rgba(239,68,68,0.1)', color: '#ef4444', padding: '1px 5px', borderRadius: '3px', fontWeight: 700 }}>LIMITED</span>
                                )}

                                <div>
                                  <h4 style={{ fontWeight: 800, color: 'white', fontSize: '0.88rem', margin: 0 }}>{item.name}</h4>
                                  <p style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '4px', minHeight: '36px' }}>{item.description}</p>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(255,255,255,0.03)', paddingTop: '8px' }}>
                                  <span style={{ fontSize: '0.9rem', fontWeight: 800, color: 'white' }}>
                                    ₹{item.price.toLocaleString('en-IN')}
                                  </span>
                                  {isOwned && (
                                    <span style={{ fontSize: '0.62rem', background: 'rgba(34,197,94,0.1)', color: '#22c55e', padding: '2px 6px', borderRadius: '4px', fontWeight: 800 }}>OWNED</span>
                                  )}
                                </div>

                                <div style={{ display: 'flex', gap: '6px' }}>
                                  {item.category !== 'Premium' && (
                                    <button
                                      onClick={() => {
                                        setCustomizationPreview({
                                          ...customizationPreview,
                                          [item.type]: item.sku
                                        });
                                      }}
                                      className="action-btn"
                                      style={{ padding: '6px', fontSize: '0.72rem', flex: 1, background: 'rgba(255,255,255,0.02)' }}
                                    >
                                      Preview
                                    </button>
                                  )}
                                  
                                  <div style={{ flex: 2 }}>
                                    {isPremiumActive ? (
                                      <div style={{ background: 'rgba(99,102,241,0.08)', color: '#818cf8', padding: '6px', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 800, textAlign: 'center' }}>
                                        ✓ Active
                                      </div>
                                    ) : isEquipped ? (
                                      <button
                                        onClick={() => equipCosmeticItem(item.id, 'UNEQUIP')}
                                        className="btn-execute sell"
                                        style={{ padding: '6px', fontSize: '0.72rem', width: '100%', fontWeight: 700 }}
                                      >
                                        Unequip
                                      </button>
                                    ) : isOwned ? (
                                      <button
                                        onClick={() => equipCosmeticItem(item.id, 'EQUIP')}
                                        className="btn-execute buy"
                                        style={{ padding: '6px', fontSize: '0.72rem', width: '100%', background: '#22c55e', color: 'black', fontWeight: 800 }}
                                      >
                                        Equip
                                      </button>
                                    ) : (
                                      <button 
                                        onClick={() => {
                                          setCheckoutProduct(item);
                                          setStoreView('CHECKOUT');
                                        }}
                                        className="btn-execute buy"
                                        style={{ padding: '6px', fontSize: '0.72rem', width: '100%' }}
                                        disabled={razorpayLoading}
                                      >
                                        Buy Now
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>

                  </div>

                  {/* SECTION: PURCHASE HISTORY */}
                  <div className="v-card" style={{ padding: '20px', marginTop: '16px' }}>
                    <h3 className="card-title" style={{ marginBottom: '14px' }}>Transaction & Billing Log</h3>
                    
                    {loadingHistory ? (
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', padding: '12px' }}>Loading billing statements...</div>
                    ) : purchaseHistory.length === 0 ? (
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', padding: '12px' }}>No payments logged yet.</div>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem', textAlign: 'left' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}>
                              <th style={{ padding: '8px' }}>Date</th>
                              <th style={{ padding: '8px' }}>Product</th>
                              <th style={{ padding: '8px' }}>Amount</th>
                              <th style={{ padding: '8px' }}>Payment ID</th>
                              <th style={{ padding: '8px' }}>Invoice Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {purchaseHistory.map((hist: any) => (
                              <tr key={hist.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                                <td style={{ padding: '8px', color: 'var(--text-secondary)' }}>{new Date(hist.purchasedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</td>
                                <td style={{ padding: '8px', fontWeight: 700, color: 'white' }}>{hist.productName}</td>
                                <td style={{ padding: '8px', fontWeight: 700, color: 'white' }}>₹{hist.amount.toLocaleString()}</td>
                                <td style={{ padding: '8px', color: 'var(--text-muted)' }}>{hist.paymentId}</td>
                                <td style={{ padding: '8px' }}>
                                  <span style={{ background: hist.invoiceStatus === 'PAID' ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)', color: hist.invoiceStatus === 'PAID' ? '#22c55e' : '#ef4444', padding: '2px 6px', borderRadius: '4px', fontWeight: 700, fontSize: '0.62rem' }}>
                                    {hist.invoiceStatus}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* SECTION: FAQ & HELP ACCORDION */}
                  <div className="v-card" style={{ padding: '20px' }}>
                    <h3 className="card-title" style={{ marginBottom: '14px' }}>Frequently Asked Questions</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {[
                        { q: 'How do I activate my premium membership?', a: 'Premium plans are activated instantly upon Razorpay payment signature validation. The fee discount, exclusive profile badge, and advanced portfolio charts are unlocked immediately.' },
                        { q: 'Can I purchase the same cosmetic multiple times?', a: 'No, all customization cosmetics are permanent, non-expiring custom items. Once purchased, they are tied to your profile inventory forever.' },
                        { q: 'What payment methods does Razorpay support?', a: 'Razorpay provides fully localized real-money checkout supporting UPI (Google Pay, PhonePe, Paytm), Credit/Debit Cards, and Indian Netbanking.' }
                      ].map((faq, idx) => (
                        <div key={idx} style={{ padding: '12px', background: 'rgba(255,255,255,0.01)', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.03)' }}>
                          <h4 style={{ fontSize: '0.78rem', fontWeight: 800, color: 'white', margin: 0 }}>{faq.q}</h4>
                          <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '4px', margin: 0 }}>{faq.a}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Purchase success animation Modal */}
                  {storePurchaseSuccess && (
                    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001 }}>
                      <div className="v-card" style={{ width: '420px', padding: '32px', textAlign: 'center', border: '1px solid #22c55e', boxShadow: '0 0 30px rgba(34,197,94,0.2)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px' }}>
                        <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(34,197,94,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #22c55e' }}>
                          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                        </div>
                        <div>
                          <h3 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'white' }}>Unlock Successful!</h3>
                          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '8px' }}>You successfully unlocked <strong>{storePurchaseSuccess.name}</strong></p>
                          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>Secure real-money transaction verified via Razorpay.</p>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                          {storePurchaseSuccess.category !== 'Premium' ? (
                            <button 
                              onClick={() => {
                                const name = storePurchaseSuccess.name;
                                setStorePurchaseSuccess(null);
                                const matchingItem = storeData.items.find((i: any) => i.name === name);
                                if (matchingItem) {
                                  equipCosmeticItem(matchingItem.id, 'EQUIP');
                                }
                              }} 
                              className="btn-execute buy" 
                              style={{ width: '100%', padding: '12px', background: '#22c55e', color: 'black', fontWeight: 800 }}
                            >
                              Equip Cosmetic Now
                            </button>
                          ) : (
                            <button onClick={() => setStorePurchaseSuccess(null)} className="btn-execute buy" style={{ width: '100%', padding: '12px', background: 'var(--color-primary)', color: 'black', fontWeight: 800 }}>Start Using Premium</button>
                          )}
                          <button onClick={() => setStorePurchaseSuccess(null)} className="action-btn" style={{ width: '100%', padding: '10px', background: 'transparent', border: 'none' }}>Close</button>
                        </div>
                      </div>
                    </div>
                  )}

                </div>
              )}

              {/* CHECKOUT VIEW */}
              {storeView === 'CHECKOUT' && checkoutProduct && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', paddingBottom: '40px' }}>
                  {/* Back to Shop Header */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <button
                      onClick={() => {
                        setStoreView('SHOP');
                        setCheckoutProduct(null);
                      }}
                      className="action-btn"
                      style={{ padding: '8px 16px', fontSize: '0.8rem', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', color: 'white', borderRadius: '6px' }}
                    >
                      ← Back to Shop
                    </button>
                    <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'white', margin: 0 }}>Review Your Order</h2>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '2.5fr 1.5fr', gap: '24px', alignItems: 'start' }}>
                    {/* Left side: Invoice Card */}
                    <div className="v-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                      <div style={{ display: 'flex', gap: '16px', alignItems: 'center', paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <div style={{ width: '64px', height: '64px', borderRadius: '8px', background: 'rgba(99,102,241,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem' }}>
                          {checkoutProduct.type === 'PREMIUM' ? '👑' : checkoutProduct.type === 'FRAME' ? '🖼️' : '✨'}
                        </div>
                        <div>
                          <span style={{ fontSize: '0.65rem', color: 'var(--color-primary)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            {checkoutProduct.category}
                          </span>
                          <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'white', margin: '4px 0 0 0' }}>{checkoutProduct.name}</h3>
                          <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>{checkoutProduct.description}</p>
                        </div>
                      </div>

                      {/* Pricing Details */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <h4 style={{ fontSize: '0.88rem', fontWeight: 800, color: 'white', margin: 0 }}>Price Details</h4>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          <span>Item Base Price</span>
                          <span>₹{checkoutProduct.price.toLocaleString('en-IN')}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          <span>Platform Convenience Fee</span>
                          <span style={{ color: '#22c55e', fontWeight: 800 }}>FREE</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          <span>GST (18% inclusive)</span>
                          <span>₹{((checkoutProduct.price * 0.18) / 1.18).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ height: '1px', background: 'rgba(255,255,255,0.05)', margin: '4px 0' }}></div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.1rem', fontWeight: 800, color: 'white' }}>
                          <span>Total Amount</span>
                          <span style={{ color: 'var(--color-primary)' }}>₹{checkoutProduct.price.toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                    </div>

                    {/* Right side: Payment Gateway Controls */}
                    <div className="v-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <h4 style={{ fontSize: '0.88rem', fontWeight: 800, color: 'white', margin: 0 }}>Checkout Details</h4>
                      
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', background: 'rgba(255,255,255,0.02)', padding: '12px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)' }}>
                        <div style={{ marginBottom: '6px' }}><strong>Billing Account:</strong></div>
                        <div style={{ color: 'white', fontWeight: 700 }}>{user?.username}</div>
                        <div style={{ color: 'var(--text-muted)' }}>{user?.email}</div>
                      </div>

                      <button
                        onClick={async () => {
                          await handleBuyNow(checkoutProduct);
                          // return to store tab if payment is triggered or finished successfully
                          setStoreView('SHOP');
                          setCheckoutProduct(null);
                        }}
                        className="btn-execute buy"
                        style={{ width: '100%', padding: '12px', fontSize: '0.9rem', fontWeight: 800, boxShadow: '0 0 15px rgba(99,102,241,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                        disabled={razorpayLoading}
                      >
                        {razorpayLoading ? 'Launching Checkout...' : `Pay ₹${checkoutProduct.price.toLocaleString('en-IN')} via Razorpay`}
                      </button>

                      <button
                        onClick={() => {
                          setStoreView('SHOP');
                          setCheckoutProduct(null);
                        }}
                        className="action-btn"
                        style={{ width: '100%', padding: '10px', background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: '0.78rem' }}
                        disabled={razorpayLoading}
                      >
                        Cancel Transaction
                      </button>

                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textAlign: 'center', borderTop: '1px solid rgba(255,255,255,0.03)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <span>🔒 Secured by Razorpay REST API</span>
                        <span>No card details are stored on our servers.</span>
                      </div>
                    </div>
                  </div>

                  {/* Developer / Sandbox instructions */}
                  <div className="v-card" style={{ padding: '20px', border: '1px dashed rgba(255,255,255,0.1)' }}>
                    <h4 style={{ fontSize: '0.82rem', fontWeight: 800, color: 'white', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      ⚙️ Sandbox Integration Notice
                    </h4>
                    <p style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
                      VStock supports standard real-money Razorpay signature verification. In this environment, payments use Razorpay's Test Mode. You can complete this payment using any dummy credentials (like dummy UPI address or OTP 123456) in the Razorpay overlay. Ensure your keys are added to <code>.env</code>.
                    </p>
                  </div>

                </div>
              )}
            </>
          )}
{/* SETTINGS TAB */}
          {activeTab === 'settings' && (
            <div style={{ maxWidth: '600px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {settingsSubView === 'GENERAL' ? (
                <div className="v-card" style={{ padding: '20px' }}>
                  <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'white', marginBottom: '4px' }}>Settings</h2>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '20px' }}>Manage your VStock exchange account profile</span>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {/* Profile Summary */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', padding: '16px', borderRadius: '8px' }}>
                      <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                        <img src={user ? user.avatar : '/avatars/avatar1.png'} alt="Avatar" style={{ width: '56px', height: '56px', borderRadius: '50%', border: '2px solid rgba(255,255,255,0.1)' }} />
                        <div>
                          <span style={{ fontWeight: 700, color: 'white', display: 'block', fontSize: '1rem' }}>{user ? user.username : 'Rohit'}</span>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{user ? user.email : 'rohit@vstock.com'}</span>
                        </div>
                      </div>
                      <button 
                        onClick={() => {
                          if (user) {
                            setEditUsername(user.username);
                            setEditEmail(user.email);
                            setEditAvatar(user.avatar || '/avatars/avatar1.png');
                          }
                          setSettingsSubView('EDIT_PROFILE');
                        }}
                        className="action-btn"
                        style={{ padding: '8px 16px', fontSize: '0.8rem', fontWeight: 600 }}
                      >
                        Edit Profile
                      </button>
                    </div>

                    {/* Preferences block */}
                    <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <span style={{ fontSize: '0.9rem', color: 'white', fontWeight: 700 }}>Account Preferences</span>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '4px 0' }}>
                        <span>Enable live trade notifications</span>
                        <input type="checkbox" defaultChecked style={{ width: '16px', height: '16px', cursor: 'pointer' }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '4px 0' }}>
                        <span>Two-Factor Authentication</span>
                        <button style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', color: 'white', padding: '5px 12px', borderRadius: '4px', fontSize: '0.78rem', cursor: 'pointer' }}>Setup 2FA</button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div>
                    <button 
                      onClick={() => setSettingsSubView('GENERAL')}
                      style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', padding: 0 }}
                    >
                      &larr; Back to Settings
                    </button>
                  </div>

                  <div className="v-card" style={{ padding: '24px' }}>
                    <h2 className="card-title" style={{ marginBottom: '4px', fontSize: '1.25rem' }}>Edit Profile Settings</h2>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '20px' }}>Update your username, email, and choose a personal avatar badge.</span>
                    
                    {editProfileError && (
                      <div style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--color-red)', border: '1px solid rgba(239,68,68,0.2)', padding: '10px 14px', borderRadius: '8px', fontSize: '0.8rem', marginBottom: '16px' }}>
                        {editProfileError}
                      </div>
                    )}

                    <form onSubmit={handleUpdateProfileDetails} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <div className="input-group">
                        <span className="input-label">USERNAME</span>
                        <input 
                          type="text" 
                          value={editUsername} 
                          onChange={(e) => setEditUsername(e.target.value)} 
                          placeholder="Enter new username..."
                          className="input-field"
                          required
                        />
                      </div>

                      <div className="input-group">
                        <span className="input-label">EMAIL ADDRESS</span>
                        <input 
                          type="email" 
                          value={editEmail} 
                          onChange={(e) => setEditEmail(e.target.value)} 
                          placeholder="Enter email address..."
                          className="input-field"
                          required
                        />
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <span className="input-label">CHOOSE AVATAR BADGE</span>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '10px', background: 'rgba(0,0,0,0.15)', padding: '10px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.04)' }}>
                          {[
                            '/avatars/avatar1.png',
                            '/avatars/avatar2.png',
                            '/avatars/avatar3.png',
                            '/avatars/avatar4.png',
                            '/avatars/avatar5.png',
                          ].map((av) => {
                            const isSelected = editAvatar === av;
                            return (
                              <div 
                                key={av} 
                                onClick={() => setEditAvatar(av)}
                                style={{ 
                                  cursor: 'pointer',
                                  borderRadius: '6px',
                                  border: isSelected ? '2px solid var(--color-primary)' : '1px solid rgba(255,255,255,0.08)',
                                  padding: '2px',
                                  background: isSelected ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                <img 
                                  src={av} 
                                  alt="Avatar option" 
                                  style={{ width: '100%', height: 'auto', borderRadius: '4px', aspectRatio: '1/1', objectFit: 'cover' }} 
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                        <button 
                          type="button"
                          onClick={() => setSettingsSubView('GENERAL')}
                          className="action-btn"
                          style={{ flex: 1, padding: '12px' }}
                        >
                          Cancel
                        </button>
                        <button 
                          type="submit" 
                          className="btn-execute buy"
                          style={{ flex: 1, padding: '12px', fontSize: '0.82rem', fontWeight: 700, borderRadius: '4px' }}
                          disabled={editProfileLoading}
                        >
                          {editProfileLoading ? 'Saving Changes...' : 'Save Settings'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── Progression Tab ─── */}
          {activeTab === 'progression' && (
            <ProgressionCenter />
          )}

        </main>
      </div>

      {/* Double Verification Trade Order Modal */}
      {showConfirmModal && selectedAsset && (() => {
        const activePriceForCalculation = (() => {
          if (orderMethod === 'LIMIT' || orderMethod === 'STOP_LIMIT') {
            const parsed = parseFloat(limitPrice);
            return isNaN(parsed) ? selectedAsset.currentPrice : parsed;
          }
          if (orderMethod === 'STOP') {
            const parsed = parseFloat(stopPrice);
            return isNaN(parsed) ? selectedAsset.currentPrice : parsed;
          }
          return selectedAsset.currentPrice;
        })();

        return (
          <div className="modal-overlay">
            <div className="modal-content">
              <h3 className="card-title" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '12px' }}>
                Confirm Order Execution
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.85rem' }}>
                <div style={{ display: 'flex', justifySelf: 'space-between', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Asset Symbol</span>
                  <span style={{ fontWeight: 600 }}>{selectedAsset.symbol}</span>
                </div>
                <div style={{ display: 'flex', justifySelf: 'space-between', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Action Type</span>
                  <span style={{ fontWeight: 700, color: orderType === 'BUY' ? 'var(--color-green)' : 'var(--color-red)' }}>
                    {orderType} ({orderMethod})
                  </span>
                </div>
                <div style={{ display: 'flex', justifySelf: 'space-between', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Target Price</span>
                  <span style={{ fontWeight: 600, display: 'flex', alignItems: 'center' }}>
                    <VCoinsIcon size={12} style={{ marginRight: '3px' }} />
                    {activePriceForCalculation.toFixed(2)}
                  </span>
                </div>
                <div style={{ display: 'flex', justifySelf: 'space-between', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Quantity</span>
                  <span style={{ fontWeight: 600 }}>{tradeQty.toFixed(0)} units</span>
                </div>
                <div style={{ display: 'flex', justifySelf: 'space-between', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Subtotal</span>
                  <span style={{ fontWeight: 600, display: 'flex', alignItems: 'center' }}>
                    <VCoinsIcon size={12} style={{ marginRight: '3px' }} />
                    {(tradeQty * activePriceForCalculation).toFixed(2)}
                  </span>
                </div>
                <div style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  background: 'rgba(59, 130, 246, 0.05)', 
                  padding: '8px 10px', 
                  borderRadius: 'var(--radius-sm)', 
                  border: '1px dashed rgba(59, 130, 246, 0.2)' 
                }}>
                  <span style={{ color: '#60a5fa', fontWeight: 600 }}>House Commission (0.2%)</span>
                  <span style={{ fontWeight: 700, color: '#60a5fa', display: 'flex', alignItems: 'center' }}>
                    {orderType === 'BUY' ? '+' : '-'}
                    <VCoinsIcon size={12} style={{ margin: '0 3px', color: '#60a5fa' }} />
                    {(tradeQty * activePriceForCalculation * 0.002).toFixed(2)}
                  </span>
                </div>
                <div style={{ display: 'flex', justifySelf: 'space-between', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '10px', justifyContent: 'space-between' }}>
                  <span style={{ color: 'white', fontWeight: 600 }}>Total Final Cost</span>
                  <span style={{ fontWeight: 700, color: 'white', fontSize: '1.05rem', display: 'flex', alignItems: 'center' }}>
                    <VCoinsIcon size={13} style={{ marginRight: '4px', color: 'white' }} />
                    {(tradeQty * activePriceForCalculation * (orderType === 'BUY' ? 1.002 : 0.998)).toFixed(2)} VCoins
                  </span>
                </div>
                {user && (
                  <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifySelf: 'space-between', fontSize: '0.82rem', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Available cash</span>
                      <span style={{ display: 'flex', alignItems: 'center' }}>
                        <VCoinsIcon size={12} style={{ marginRight: '3px', color: 'var(--text-secondary)' }} />
                        {user.vcoins.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifySelf: 'space-between', fontSize: '0.82rem', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Remaining cash</span>
                      <span style={{ 
                        color: user.vcoins - (tradeQty * activePriceForCalculation * (orderType === 'BUY' ? 1.002 : 0.998)) >= 0 ? 'var(--color-green)' : 'var(--color-red)', 
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center'
                      }}>
                        <VCoinsIcon size={12} style={{ marginRight: '3px', color: user.vcoins - (tradeQty * activePriceForCalculation * (orderType === 'BUY' ? 1.002 : 0.998)) >= 0 ? 'var(--color-green)' : 'var(--color-red)' }} />
                        {(user.vcoins + (orderType === 'BUY' ? -(tradeQty * activePriceForCalculation * 1.002) : (tradeQty * activePriceForCalculation * 0.998))).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                )}
              </div>
              
              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button 
                  onClick={() => setShowConfirmModal(false)}
                  className="action-btn"
                  style={{ flex: 1, padding: '10px', borderRadius: '8px' }}
                >
                  Cancel
                </button>
                <button 
                  onClick={handleConfirmTrade}
                  className="btn-execute buy"
                  style={{ flex: 1.5, padding: '10px', borderRadius: '8px', background: orderType === 'BUY' ? 'var(--color-green)' : 'var(--color-red)' }}
                >
                  Confirm {orderType}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Mission Completion Popup Modal */}
      {activeClaimingMission && (
        <div
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999
          }}
          onClick={() => setActiveClaimingMission(null)}
        >
          <div
            className="v-card"
            onClick={e => e.stopPropagation()}
            style={{
              padding: '32px',
              maxWidth: '420px',
              width: '90%',
              textAlign: 'center',
              background: 'linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%)',
              border: '2px solid var(--color-gold)',
              boxShadow: '0 0 30px rgba(245, 158, 11, 0.3)',
              borderRadius: '16px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '20px',
              position: 'relative',
            }}
          >
            {/* Dismiss button */}
            <button
              onClick={() => setActiveClaimingMission(null)}
              style={{
                position: 'absolute', top: '12px', right: '12px',
                background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
                color: 'rgba(255,255,255,0.5)', borderRadius: '50%',
                width: '28px', height: '28px', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '14px', lineHeight: 1,
              }}
            >
              ✕
            </button>

            <div style={{ fontSize: '4rem' }}>🎉</div>
            <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-gold)', textShadow: '0 0 10px rgba(245,158,11,0.5)' }}>Congratulations!</h2>
            <div>
              <p style={{ color: 'white', fontSize: '1.1rem', fontWeight: 600, marginBottom: '4px' }}>Mission Completed</p>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{activeClaimingMission.description}</p>
            </div>
            <div style={{
              background: 'rgba(255, 255, 255, 0.03)',
              padding: '16px',
              borderRadius: '8px',
              width: '100%',
              display: 'flex',
              justifyContent: 'space-around',
              border: '1px solid rgba(255, 255, 255, 0.05)'
            }}>
              <div>
                <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-muted)' }}>REWARD</span>
                <span style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--color-gold)' }}>
                  +{activeClaimingMission.rewardVc ?? activeClaimingMission.rewardVcoins ?? '—'} VC
                </span>
              </div>
              <div style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.1)' }} />
              <div>
                <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-muted)' }}>TS REWARD</span>
                <span style={{ fontSize: '1.2rem', fontWeight: 800, color: '#3b82f6' }}>
                  +{activeClaimingMission.rewardXp ?? '—'} TS
                </span>
              </div>
            </div>
            <button
              onClick={() => handleClaimReward(activeClaimingMission.id)}
              style={{
                width: '100%',
                background: 'linear-gradient(90deg, #f59e0b 0%, #d97706 100%)',
                border: 'none',
                color: 'black',
                fontWeight: 800,
                padding: '14px',
                borderRadius: '8px',
                fontSize: '1rem',
                cursor: 'pointer',
                boxShadow: '0 4px 15px rgba(245, 158, 11, 0.4)'
              }}
            >
              Claim Reward
            </button>
          </div>
        </div>
      )}

      {/* Success Celebration Overlay */}
      {celebrationReward && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.85)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10000
        }}>
          <div className="v-card" style={{
            padding: '32px',
            maxWidth: '420px',
            width: '90%',
            textAlign: 'center',
            background: 'linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%)',
            border: '2px solid var(--color-gold)',
            boxShadow: '0 0 30px rgba(245, 158, 11, 0.3)',
            borderRadius: '16px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '20px'
          }}>
            <div style={{ fontSize: '4rem' }}>🎉</div>
            <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-gold)', textShadow: '0 0 10px rgba(245,158,11,0.5)' }}>Quest Completed!</h2>
            <div>
              <p style={{ color: 'white', fontSize: '1rem', fontWeight: 600 }}>{celebrationReward.message}</p>
            </div>
            
            <div style={{
              background: 'rgba(255, 255, 255, 0.03)',
              padding: '16px',
              borderRadius: '8px',
              width: '100%',
              display: 'flex',
              justifyContent: 'space-around',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              fontSize: '0.74rem'
            }}>
              <div>
                <span style={{ display: 'block', fontSize: '0.6rem', color: 'var(--text-muted)' }}>NEW BALANCE</span>
                <span style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--color-gold)' }}>
                  {celebrationReward.vcoins?.toLocaleString() || '-'} VC
                </span>
              </div>
              <div style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.1)' }} />
              <div>
                <span style={{ display: 'block', fontSize: '0.6rem', color: 'var(--text-muted)' }}>PLAYER LEVEL</span>
                <span style={{ fontSize: '1rem', fontWeight: 800, color: '#3b82f6' }}>
                  Lvl {celebrationReward.level || '-'}
                </span>
              </div>
              <div style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.1)' }} />
              <div>
                <span style={{ display: 'block', fontSize: '0.6rem', color: 'var(--text-muted)' }}>BATTLE PASS</span>
                <span style={{ fontSize: '1rem', fontWeight: 800, color: '#a855f7' }}>
                  Tier {celebrationReward.bpLevel || '-'}
                </span>
              </div>
            </div>

            <button
              onClick={() => setCelebrationReward(null)}
              style={{
                width: '100%',
                background: 'linear-gradient(90deg, #f59e0b 0%, #d97706 100%)',
                border: 'none',
                color: 'black',
                fontWeight: 800,
                padding: '14px',
                borderRadius: '8px',
                fontSize: '1rem',
                cursor: 'pointer',
                boxShadow: '0 4px 15px rgba(245, 158, 11, 0.4)'
              }}
            >
              Collect Rewards
            </button>
          </div>
        </div>
      )}



      {/* ─── XP Popup Floating Toasts ─── */}
      <XpPopup events={xpPopupEvents} onDismiss={dismissXpPopup} />

      {/* ─── Level Up Full-Screen Modal ─── */}
      <LevelUpModal
        show={levelUpModalData.show}
        fromLevel={levelUpModalData.fromLevel}
        toLevel={levelUpModalData.toLevel}
        rewards={levelUpModalData.rewards}
        onClose={() => setLevelUpModalData(prev => ({ ...prev, show: false }))}
      />
    </div>
  );
}

