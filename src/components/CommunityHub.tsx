import React, { useState, useEffect, useRef } from 'react';
import { 
  Home, Users, Shield, MessageCircle, MoreVertical, Globe, Lock, Plus, Search, 
  ThumbsUp, Send, Check, Heart, UserCheck, ShieldAlert, Award, Calendar, 
  Smile, Sparkles, UserPlus, X, ChevronRight, UserMinus, Star, Crown, 
  MessageSquare, TrendingUp, AlertCircle, Share2
} from 'lucide-react';
import VCoinsIcon from '@/components/VCoinsIcon';

interface CommunityHubProps {
  currentUser: any;
  handleSelectAsset: (symbol: string) => void;
  assets: any[];
}

type TabType = 'home' | 'friends' | 'guilds' | 'leaderboards' | 'badges' | 'trades';

export default function CommunityHub({ currentUser, handleSelectAsset, assets }: CommunityHubProps) {
  // Navigation Tabs
  const [activeTab, setActiveTab] = useState<TabType>('home');

  // dynamic cosmetics helpers
  const getFrameStyle = (frame: string): React.CSSProperties => {
    if (frame === 'frame_founder_gold') return { border: '2px solid #eab308', boxShadow: '0 0 8px rgba(234,179,8,0.5)' };
    if (frame === 'frame_diamond_neon') return { border: '2px solid #3b82f6', boxShadow: '0 0 8px rgba(59,130,246,0.5)' };
    if (frame === 'frame_cyber_purple') return { border: '2px solid #a855f7', boxShadow: '0 0 8px rgba(168,85,247,0.5)' };
    if (frame === 'frame_obsidian_black') return { border: '2px solid #1e293b', boxShadow: '0 0 6px rgba(0,0,0,0.8)' };
    if (frame === 'frame_galaxy') return { border: '2px solid #ec4899', boxShadow: '0 0 10px rgba(236,72,153,0.5)' };
    if (frame === 'frame_animated_premium') return { border: '2px solid #10b981', boxShadow: '0 0 10px rgba(16,185,129,0.6)' };
    return { border: '1.5px solid rgba(255,255,255,0.05)' };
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

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ users: any[]; guilds: any[] } | null>(null);
  
  // Dashboard Home Data
  const [homeData, setHomeData] = useState<any>({
    featuredTraders: [],
    trendingGuilds: [],
    globalFeed: [],
    suggestedFriends: [],
    friendActivity: [],
    liveTradingActivity: [],
    onlineMembersCount: 0,
    communityEvents: []
  });
  const [loadingHome, setLoadingHome] = useState(true);

  // Profile Modal State
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [profileData, setProfileData] = useState<any>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // Friends & Messages Sub Tab State
  const [friendsData, setFriendsData] = useState<any>({
    friends: [],
    pendingReceived: [],
    pendingSent: [],
    blocked: []
  });
  const [activeChatUserId, setActiveChatUserId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Guilds Sub Tab State
  const [guildsList, setGuildsList] = useState<any[]>([]);
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(null);
  const [guildData, setGuildData] = useState<any>(null);
  const [guildLoading, setGuildLoading] = useState(false);
  const [guildChatMessages, setGuildChatMessages] = useState<any[]>([]);
  const [guildChatInput, setGuildChatInput] = useState('');
  const [showCreateGuildModal, setShowCreateGuildModal] = useState(false);
  const [newGuildForm, setNewGuildForm] = useState({
    name: '',
    description: '',
    avatarUrl: '',
    bannerUrl: '',
    region: 'Asia/Kolkata',
    privacy: 'PUBLIC'
  });
  const [announcementForm, setAnnouncementForm] = useState({ title: '', content: '' });
  const [showAnnounceForm, setShowAnnounceForm] = useState(false);
  const [donationInput, setDonationInput] = useState('');

  // Global Feed Interactions
  const [feedPosts, setFeedPosts] = useState<any[]>([]);
  const [newPostContent, setNewPostContent] = useState('');
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [leaderboardsData, setLeaderboardsData] = useState<any[]>([]);
  const [loadingLeaderboards, setLoadingLeaderboards] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const guildChatEndRef = useRef<HTMLDivElement>(null);

  // 1. Initial dashboard loads
  const loadHomeData = async () => {
    setLoadingHome(true);
    try {
      const res = await fetch('/api/community/home');
      if (res.ok) {
        const data = await res.json();
        setHomeData(data);
        setFeedPosts(data.globalFeed || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingHome(false);
    }
  };

  const loadLeaderboards = async () => {
    setLoadingLeaderboards(true);
    try {
      const res = await fetch('/api/social/leaderboard');
      if (res.ok) {
        const data = await res.json();
        setLeaderboardsData(data.leaderboard || []);
      }
    } catch (e) {
      console.error('Error loading community leaderboards:', e);
    } finally {
      setLoadingLeaderboards(false);
    }
  };

  useEffect(() => {
    loadHomeData();
  }, []);

  // Scroll chats to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  useEffect(() => {
    guildChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [guildChatMessages]);

  // 2. Search handlers
  const handleSearch = async (val: string) => {
    setSearchQuery(val);
    if (!val) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await fetch(`/api/community/search?q=${encodeURIComponent(val)}`);
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // 3. User Profile Modal Details Loader
  const loadUserProfile = async (userId: string) => {
    setSelectedUserId(userId);
    setLoadingProfile(true);
    try {
      const res = await fetch(`/api/community/profile?userId=${userId}`);
      if (res.ok) {
        const data = await res.json();
        setProfileData(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleToggleFollow = async (targetUserId: string) => {
    try {
      const res = await fetch('/api/community/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'TOGGLE_FOLLOW', targetUserId })
      });
      if (res.ok) {
        const data = await res.json();
        if (profileData && profileData.profile.id === targetUserId) {
          setProfileData((prev: any) => ({
            ...prev,
            isFollowing: data.following,
            followersCount: data.following ? prev.followersCount + 1 : prev.followersCount - 1
          }));
        }
        loadHomeData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleLikeProfile = async (targetUserId: string) => {
    try {
      const res = await fetch('/api/community/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'TOGGLE_LIKE', targetUserId })
      });
      if (res.ok) {
        const data = await res.json();
        if (profileData && profileData.profile.id === targetUserId) {
          setProfileData((prev: any) => ({
            ...prev,
            isLiked: data.liked,
            profile: {
              ...prev.profile,
              likesCount: data.liked ? prev.profile.likesCount + 1 : prev.profile.likesCount - 1
            }
          }));
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleTogglePortfolioVisibility = async () => {
    try {
      const res = await fetch('/api/community/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'TOGGLE_PORTFOLIO_VISIBILITY', targetUserId: currentUser?.id })
      });
      if (res.ok) {
        const data = await res.json();
        if (profileData && profileData.profile.id === currentUser?.id) {
          setProfileData((prev: any) => ({
            ...prev,
            profile: {
              ...prev.profile,
              portfolioIsPublic: data.portfolioIsPublic
            }
          }));
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  // 4. Friends handlers
  const loadFriendsData = async () => {
    try {
      const res = await fetch('/api/community/friends');
      if (res.ok) {
        const data = await res.json();
        setFriendsData(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (activeTab === 'friends') {
      loadFriendsData();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'leaderboards') {
      loadLeaderboards();
    }
  }, [activeTab]);

  const handleFriendAction = async (action: string, targetUserId?: string, requestId?: string) => {
    try {
      const res = await fetch('/api/community/friends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, targetUserId, requestId })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Friend operation failed.');
        return;
      }
      loadFriendsData();
      if (selectedUserId) {
        loadUserProfile(selectedUserId);
      }
      loadHomeData();
    } catch (e) {
      console.error(e);
    }
  };

  // 5. Private Chats
  const loadPrivateChat = async (friendId: string) => {
    setActiveChatUserId(friendId);
    setChatLoading(true);
    try {
      const res = await fetch(`/api/community/chat?friendId=${friendId}`);
      if (res.ok) {
        const data = await res.json();
        setChatMessages(data.messages || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setChatLoading(false);
    }
  };

  const handleSendPrivateMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !activeChatUserId) return;

    try {
      const res = await fetch('/api/community/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiverId: activeChatUserId,
          content: chatInput
        })
      });
      if (res.ok) {
        const data = await res.json();
        setChatMessages(prev => [...prev, data.message]);
        setChatInput('');
      }
    } catch (e) {
      console.error(e);
    }
  };

  // 6. Guilds handlers
  const loadGuildsList = async () => {
    try {
      const res = await fetch('/api/community/guilds');
      if (res.ok) {
        const data = await res.json();
        setGuildsList(data.guilds || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadGuildDetails = async (clubId: string) => {
    setSelectedGuildId(clubId);
    setGuildLoading(true);
    try {
      const detailsRes = await fetch(`/api/community/guilds?clubId=${clubId}`);
      if (detailsRes.ok) {
        const detailsData = await detailsRes.json();
        setGuildData(detailsData.guild);
      }

      // Load Guild Chat
      const chatRes = await fetch(`/api/community/guilds/chat?clubId=${clubId}`);
      if (chatRes.ok) {
        const chatData = await chatRes.json();
        setGuildChatMessages(chatData.messages || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setGuildLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'guilds') {
      loadGuildsList();
      // Auto-load user guild if they have one
      const userClubId = currentUser?.clubMemberships?.[0]?.clubId;
      if (userClubId) {
        loadGuildDetails(userClubId);
      }
    }
  }, [activeTab]);

  const handleGuildAction = async (action: string, extraBody = {}) => {
    try {
      const res = await fetch('/api/community/guilds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extraBody })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Guild operation failed.');
        return;
      }
      loadGuildsList();
      if (selectedGuildId) {
        loadGuildDetails(selectedGuildId);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateGuild = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/community/guilds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_GUILD',
          ...newGuildForm
        })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to create guild.');
        return;
      }
      setShowCreateGuildModal(false);
      loadGuildsList();
      if (data.guild?.id) {
        loadGuildDetails(data.guild.id);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSendGuildChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guildChatInput.trim() || !selectedGuildId) return;

    try {
      const res = await fetch('/api/community/guilds/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clubId: selectedGuildId,
          content: guildChatInput
        })
      });
      if (res.ok) {
        const data = await res.json();
        setGuildChatMessages(prev => [...prev, data.message]);
        setGuildChatInput('');
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handlePinGuildMessage = async (messageId: string) => {
    if (!selectedGuildId) return;
    try {
      const res = await fetch('/api/community/guilds/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PIN_MESSAGE',
          clubId: selectedGuildId,
          messageId
        })
      });
      if (res.ok) {
        loadGuildDetails(selectedGuildId);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handlePostGuildAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGuildId || !announcementForm.title.trim() || !announcementForm.content.trim()) return;

    await handleGuildAction('POST_ANNOUNCEMENT', {
      clubId: selectedGuildId,
      title: announcementForm.title,
      content: announcementForm.content
    });
    setAnnouncementForm({ title: '', content: '' });
    setShowAnnounceForm(false);
  };

  const handleDonateTreasury = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(donationInput);
    if (isNaN(amount) || amount <= 0 || !selectedGuildId) return;

    await handleGuildAction('DONATE_TREASURY', {
      clubId: selectedGuildId,
      donationAmount: amount
    });
    setDonationInput('');
  };

  // 7. Community Feed Handlers
  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostContent.trim()) return;

    try {
      const res = await fetch('/api/community/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_POST',
          content: newPostContent
        })
      });
      if (res.ok) {
        setNewPostContent('');
        loadHomeData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleLikePost = async (postId: string) => {
    try {
      const res = await fetch('/api/community/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'LIKE',
          postId
        })
      });
      if (res.ok) {
        const data = await res.json();
        setFeedPosts(prev => prev.map(p => {
          if (p.id === postId) {
            return {
              ...p,
              likesCount: data.liked ? p.likesCount + 1 : p.likesCount - 1,
              likedByUser: data.liked
            };
          }
          return p;
        }));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handlePostComment = async (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    const text = commentInputs[postId] || '';
    if (!text.trim()) return;

    try {
      const res = await fetch('/api/community/feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'COMMENT',
          postId,
          content: text
        })
      });
      if (res.ok) {
        const data = await res.json();
        setCommentInputs(prev => ({ ...prev, [postId]: '' }));
        setFeedPosts(prev => prev.map(p => {
          if (p.id === postId) {
            return {
              ...p,
              commentsCount: p.commentsCount + 1,
              comments: [...(p.comments || []), {
                ...data.comment,
                user: {
                  profile: {
                    username: currentUser?.profile?.username || 'You',
                    avatar: currentUser?.profile?.avatar || '/avatars/default.png'
                  }
                }
              }]
            };
          }
          return p;
        }));
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', color: 'white', minHeight: '85vh' }}>
      
      {/* 1. Header Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'white', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Globe style={{ color: 'var(--color-indigo)' }} size={24} /> VStock Social Hub
          </h2>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Compete, build reputations, and trade alongside institutional networks</span>
        </div>

        {/* Global Hub search */}
        <div style={{ position: 'relative', width: '300px' }}>
          <Search size={14} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} />
          <input 
            type="text"
            placeholder="Search traders or guilds..."
            value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
            style={{
              width: '100%',
              background: 'rgba(255,255,255,0.02)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              padding: '6px 12px 6px 34px',
              fontSize: '0.78rem',
              color: 'white',
              outline: 'none',
              transition: 'border 0.2s'
            }}
          />
          {searchResults && (
            <div style={{
              position: 'absolute',
              top: '38px',
              left: 0,
              width: '100%',
              background: '#0B0D19',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              zIndex: 999,
              maxHeight: '300px',
              overflowY: 'auto',
              boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
              padding: '8px'
            }}>
              {searchResults.users.length > 0 && (
                <div>
                  <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 600, display: 'block', padding: '4px 6px' }}>TRADERS</span>
                  {searchResults.users.map((u: any) => (
                    <div 
                      key={u.id} 
                      onClick={() => {
                        loadUserProfile(u.id);
                        setSearchResults(null);
                        setSearchQuery('');
                      }}
                      style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px', borderRadius: '4px', cursor: 'pointer', transition: 'background 0.2s' }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.04)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <img src={u.avatar} style={{ width: '24px', height: '24px', borderRadius: '50%' }} />
                      <div>
                        <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'white' }}>{u.username}</span>
                        <span style={{ display: 'block', fontSize: '0.62rem', color: 'var(--text-secondary)' }}>Level {u.level} · {u.rank}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {searchResults.guilds.length > 0 && (
                <div style={{ marginTop: '8px' }}>
                  <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 600, display: 'block', padding: '4px 6px' }}>GUILDS</span>
                  {searchResults.guilds.map((g: any) => (
                    <div 
                      key={g.id} 
                      onClick={() => {
                        setActiveTab('guilds');
                        loadGuildDetails(g.id);
                        setSearchResults(null);
                        setSearchQuery('');
                      }}
                      style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px', borderRadius: '4px', cursor: 'pointer', transition: 'background 0.2s' }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.04)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <img src={g.avatarUrl} style={{ width: '24px', height: '24px', borderRadius: '4px' }} />
                      <div>
                        <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'white' }}>{g.name}</span>
                        <span style={{ display: 'block', fontSize: '0.62rem', color: 'var(--text-secondary)' }}>Level {g.level} · {g.memberCount} Members</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {searchResults.users.length === 0 && searchResults.guilds.length === 0 && (
                <div style={{ padding: '12px', textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  No matches found.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. Sub Tabs Controls */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid rgba(255,255,255,0.02)', paddingBottom: '1px' }}>
        {(['home', 'friends', 'guilds', 'leaderboards', 'badges', 'trades'] as TabType[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: '8px 16px',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === tab ? '2px solid var(--color-indigo)' : '2px solid transparent',
              color: activeTab === tab ? 'white' : 'var(--text-secondary)',
              fontSize: '0.8rem',
              fontWeight: activeTab === tab ? 700 : 500,
              cursor: 'pointer',
              textTransform: 'capitalize',
              transition: 'all 0.2s'
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* 3. Sub Tabs Render Panels */}

      {/* Tab: HOME (Social Hub Dashboard) */}
      {activeTab === 'home' && (
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px' }}>
          
          {/* Left Column: Feed Creation & Global Feed */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Create Post Widget */}
            <form onSubmit={handleCreatePost} className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '10px' }}>
                <img src={currentUser?.profile?.avatar || '/avatars/default.png'} style={{ width: '32px', height: '32px', borderRadius: '50%' }} />
                <textarea
                  placeholder="Share a trade idea, market thought, or update..."
                  value={newPostContent}
                  onChange={(e) => setNewPostContent(e.target.value)}
                  style={{
                    flex: 1,
                    background: 'rgba(255,255,255,0.01)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '6px',
                    padding: '10px',
                    color: 'white',
                    fontSize: '0.82rem',
                    outline: 'none',
                    resize: 'none',
                    minHeight: '60px'
                  }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Posting earns +20 TS reputation points.</span>
                <button 
                  type="submit"
                  style={{
                    background: 'var(--color-indigo)',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    padding: '6px 14px',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Send size={12} /> Post Feed
                </button>
              </div>
            </form>

            {/* Global Feed Activity Streams */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Global Activity Feed</h3>
              {feedPosts.length === 0 ? (
                <div className="v-card" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  <AlertCircle size={32} style={{ color: 'var(--text-muted)', marginBottom: '8px' }} />
                  <p style={{ fontSize: '0.8rem' }}>No activity in the community feed. Start a conversation above!</p>
                </div>
              ) : (
                feedPosts.map((post) => (
                  <div key={post.id} className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }} onClick={() => loadUserProfile(post.userId)}>
                        {(() => {
                          const frameStyle = getFrameStyle(post.user?.profile?.equippedFrame || 'default');
                          const nameColor = getUsernameColor(post.user?.profile?.equippedColor || 'default');
                          const textShadow = post.user?.profile?.equippedColor === 'color_diamond_white' ? '0 0 8px rgba(255,255,255,0.6)' : 'none';
                          const badgeIcon = getBadgeIcon(post.user?.profile?.equippedBadge || 'default');

                          return (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <div style={{ position: 'relative' }}>
                                  <img 
                                    src={post.user?.profile?.avatar || '/avatars/default.png'} 
                                    style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', ...frameStyle }} 
                                  />
                                  {post.user?.profile?.isPremium && <Crown size={12} style={{ position: 'absolute', top: '-6px', right: '-4px', color: 'gold' }} />}
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column' }}>
                                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: nameColor, textShadow, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  {badgeIcon && <span>{badgeIcon}</span>}
                                  {post.user?.profile?.username}
                                  {post.user?.profile?.isPremium && <span style={{ fontSize: '0.6rem', background: 'rgba(255,215,0,0.1)', color: 'gold', padding: '1px 4px', borderRadius: '3px', fontWeight: 800 }}>PRO</span>}
                                </span>
                                <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>
                                  {post.user?.profile?.rank} · {new Date(post.createdAt).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                      <span style={{ fontSize: '0.65rem', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', padding: '2px 8px', borderRadius: '4px', color: 'var(--text-muted)' }}>
                        {post.title}
                      </span>
                    </div>

                    <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.85)', lineHeight: 1.5 }}>
                      {post.content}
                    </p>

                    {/* Actions and inputs */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', borderTop: '1px solid rgba(255,255,255,0.01)', paddingTop: '10px', fontSize: '0.74rem' }}>
                      <button 
                        onClick={() => handleLikePost(post.id)}
                        style={{ background: 'transparent', border: 'none', color: post.likedByUser ? 'var(--color-indigo)' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                      >
                        <ThumbsUp size={12} /> {post.likesCount} Likes
                      </button>
                      <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <MessageSquare size={12} /> {post.commentsCount} Comments
                      </span>
                    </div>

                    {/* Comments section */}
                    {post.comments && post.comments.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgba(255,255,255,0.01)', padding: '10px', borderRadius: '6px' }}>
                        {post.comments.map((comment: any) => {
                          const frameStyle = getFrameStyle(comment.user?.profile?.equippedFrame || 'default');
                          const nameColor = getUsernameColor(comment.user?.profile?.equippedColor || 'default');
                          const textShadow = comment.user?.profile?.equippedColor === 'color_diamond_white' ? '0 0 8px rgba(255,255,255,0.6)' : 'none';
                          const badgeIcon = getBadgeIcon(comment.user?.profile?.equippedBadge || 'default');

                          return (
                            <div key={comment.id} style={{ display: 'flex', gap: '8px', fontSize: '0.74rem', alignItems: 'center' }}>
                              <img 
                                src={comment.user?.profile?.avatar || '/avatars/default.png'} 
                                style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover', ...frameStyle }} 
                              />
                              <div>
                                <span style={{ fontWeight: 700, color: nameColor, textShadow, marginRight: '6px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  {badgeIcon && <span>{badgeIcon}</span>}
                                  {comment.user?.profile?.username}
                                </span>
                                <span style={{ color: 'rgba(255,255,255,0.8)' }}>{comment.content}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <form onSubmit={(e) => handlePostComment(e, post.id)} style={{ display: 'flex', gap: '8px' }}>
                      <input 
                        type="text"
                        placeholder="Write a comment..."
                        value={commentInputs[post.id] || ''}
                        onChange={(e) => setCommentInputs(prev => ({ ...prev, [post.id]: e.target.value }))}
                        style={{
                          flex: 1,
                          background: 'rgba(255,255,255,0.02)',
                          border: '1px solid var(--border-color)',
                          borderRadius: '4px',
                          padding: '4px 10px',
                          color: 'white',
                          fontSize: '0.74rem',
                          outline: 'none'
                        }}
                      />
                      <button 
                        type="submit"
                        style={{
                          background: 'rgba(255,255,255,0.05)',
                          color: 'white',
                          border: '1px solid var(--border-color)',
                          borderRadius: '4px',
                          padding: '4px 12px',
                          fontSize: '0.74rem',
                          cursor: 'pointer'
                        }}
                      >
                        Reply
                      </button>
                    </form>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Column: Trending Guilds, Suggested Friends, Events */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Live Stats Row */}
            <div className="v-card" style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600 }}>ONLINE TRADERS</span>
                <span style={{ display: 'block', fontSize: '1.25rem', fontWeight: 800, color: 'var(--color-green)' }}>
                  🟢 {homeData.onlineMembersCount || 0} Online
                </span>
              </div>
              <Award size={24} style={{ color: 'var(--color-green)' }} />
            </div>

            {/* Trending Guilds */}
            <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700 }}>TRENDING GUILDS</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {homeData.trendingGuilds.length === 0 ? (
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>No guilds active yet. Create one!</span>
                ) : (
                  homeData.trendingGuilds.map((guild: any) => (
                    <div 
                      key={guild.id} 
                      onClick={() => {
                        setActiveTab('guilds');
                        loadGuildDetails(guild.id);
                      }}
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px', borderRadius: '4px', cursor: 'pointer', background: 'rgba(255,255,255,0.01)' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img src={guild.avatarUrl} style={{ width: '28px', height: '28px', borderRadius: '4px' }} />
                        <div>
                          <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>{guild.name}</span>
                          <span style={{ display: 'block', fontSize: '0.62rem', color: 'var(--text-secondary)' }}>Level {guild.level} · {guild.memberCount} Members</span>
                        </div>
                      </div>
                      <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Suggested Friends */}
            <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700 }}>SUGGESTED FRIENDS</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {homeData.suggestedFriends.length === 0 ? (
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>No suggestions available.</span>
                ) : (
                  homeData.suggestedFriends.map((sug: any) => (
                    <div key={sug.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }} onClick={() => loadUserProfile(sug.id)}>
                        <img src={sug.profile?.avatar} style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
                        <div>
                          <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>{sug.profile?.username}</span>
                          <span style={{ display: 'block', fontSize: '0.62rem', color: 'var(--text-secondary)' }}>Level {sug.profile?.level} · {sug.profile?.rank}</span>
                        </div>
                      </div>
                      <button 
                        onClick={() => handleFriendAction('SEND_REQUEST', sug.id)}
                        style={{
                          background: 'rgba(255,255,255,0.03)',
                          border: '1px solid var(--border-color)',
                          borderRadius: '4px',
                          padding: '3px 8px',
                          fontSize: '0.65rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '2px'
                        }}
                      >
                        <UserPlus size={10} /> Add
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Weekly Events & Competitions */}
            <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700 }}>COMMUNITY EVENTS</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {homeData.communityEvents.map((evt: any) => (
                  <div key={evt.id} style={{ borderLeft: '2px solid var(--color-indigo)', paddingLeft: '8px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'white' }}>{evt.title}</span>
                    <p style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', margin: 0 }}>{evt.description}</p>
                    <span style={{ fontSize: '0.65rem', color: 'gold', fontWeight: 600, marginTop: '2px' }}>🏆 Reward: {evt.reward}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>
      )}

      {/* Tab: FRIENDS & PRIVATE CHAT */}
      {activeTab === 'friends' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '20px', height: '65vh' }}>
          
          {/* Left Column: Friends list / requests list */}
          <div className="v-card" style={{ display: 'flex', flexDirection: 'column', overflowY: 'auto', border: '1px solid var(--border-color)' }}>
            {/* Friends list toolbar header */}
            <div style={{ padding: '16px', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 800 }}>Conversations</h3>
            </div>

            {/* Pending Requests Inbox */}
            {friendsData.pendingReceived.length > 0 && (
              <div style={{ padding: '12px 16px', background: 'rgba(239, 68, 68, 0.05)', borderBottom: '1px solid rgba(239, 68, 68, 0.1)' }}>
                <span style={{ fontSize: '0.68rem', color: 'var(--color-red)', fontWeight: 700, display: 'block', marginBottom: '8px' }}>PENDING REQUESTS</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {friendsData.pendingReceived.map((req: any) => (
                    <div key={req.requestId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.74rem', fontWeight: 600 }}>{req.username}</span>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button 
                          onClick={() => handleFriendAction('ACCEPT_REQUEST', undefined, req.requestId)}
                          style={{ background: 'var(--color-green)', border: 'none', borderRadius: '3px', padding: '2px 6px', fontSize: '0.6rem', color: 'white', cursor: 'pointer' }}
                        >
                          Accept
                        </button>
                        <button 
                          onClick={() => handleFriendAction('REJECT_REQUEST', undefined, req.requestId)}
                          style={{ background: 'var(--color-red)', border: 'none', borderRadius: '3px', padding: '2px 6px', fontSize: '0.6rem', color: 'white', cursor: 'pointer' }}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Friends list */}
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {friendsData.friends.length === 0 ? (
                <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.76rem' }}>
                  No friends added yet.
                </div>
              ) : (
                friendsData.friends.map((friend: any) => (
                  <div
                    key={friend.id}
                    onClick={() => loadPrivateChat(friend.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 16px',
                      borderBottom: '1px solid rgba(255,255,255,0.01)',
                      cursor: 'pointer',
                      background: activeChatUserId === friend.id ? 'rgba(255,255,255,0.03)' : 'transparent',
                      transition: 'background 0.2s'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{ position: 'relative' }}>
                        <img src={friend.avatar} style={{ width: '32px', height: '32px', borderRadius: '50%' }} />
                        <span style={{
                          position: 'absolute',
                          bottom: 0,
                          right: 0,
                          width: '8px',
                          height: '8px',
                          background: friend.isOnline ? 'var(--color-green)' : 'var(--text-muted)',
                          borderRadius: '50%',
                          border: '1.5px solid #0B0D19'
                        }} />
                      </div>
                      <div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'white' }}>{friend.username}</span>
                        <span style={{ display: 'block', fontSize: '0.62rem', color: 'var(--text-secondary)' }}>
                          {friend.guild ? `[${friend.guild.name}]` : friend.rank}
                        </span>
                      </div>
                    </div>
                    {/* Trash/Remove Friend Icon */}
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Remove ${friend.username} from your friends list?`)) {
                          handleFriendAction('REMOVE_FRIEND', friend.id);
                        }
                      }}
                      style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                    >
                      <UserMinus size={12} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Column: Private chat workspace */}
          <div className="v-card" style={{ display: 'flex', flexDirection: 'column', border: '1px solid var(--border-color)', position: 'relative' }}>
            {activeChatUserId ? (
              <>
                {/* Chat header info */}
                <div style={{ padding: '16px', borderBottom: '1px solid rgba(255,255,255,0.03)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <img 
                      src={friendsData.friends.find((f: any) => f.id === activeChatUserId)?.avatar || '/avatars/default.png'}
                      style={{ width: '28px', height: '28px', borderRadius: '50%' }}
                    />
                    <div>
                      <span style={{ fontSize: '0.82rem', fontWeight: 800 }}>
                        {friendsData.friends.find((f: any) => f.id === activeChatUserId)?.username}
                      </span>
                      <span style={{ display: 'block', fontSize: '0.6rem', color: 'var(--text-secondary)' }}>
                        {friendsData.friends.find((f: any) => f.id === activeChatUserId)?.isOnline ? 'Active Now' : 'Offline'}
                      </span>
                    </div>
                  </div>
                  {/* Block user button */}
                  <button
                    onClick={() => {
                      if (confirm('Block this user? You will unfollow each other, clear friendships, and mute chats.')) {
                        handleFriendAction('BLOCK_USER', activeChatUserId);
                        setActiveChatUserId(null);
                      }
                    }}
                    style={{
                      background: 'rgba(239, 68, 68, 0.1)',
                      color: 'var(--color-red)',
                      border: 'none',
                      padding: '4px 10px',
                      borderRadius: '4px',
                      fontSize: '0.68rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Block User
                  </button>
                </div>

                {/* Messages stream */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {chatLoading ? (
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Loading messages...</span>
                    </div>
                  ) : chatMessages.length === 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%', color: 'var(--text-muted)' }}>
                      <MessageCircle size={32} style={{ marginBottom: '8px' }} />
                      <span style={{ fontSize: '0.8rem' }}>Start a conversation. Say hi!</span>
                    </div>
                  ) : (
                    chatMessages.map((msg) => {
                      const isMe = msg.senderId === currentUser?.id;
                      return (
                        <div 
                          key={msg.id}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: isMe ? 'flex-end' : 'flex-start',
                            maxWidth: '75%',
                            alignSelf: isMe ? 'flex-end' : 'flex-start'
                          }}
                        >
                          <div 
                            style={{
                              background: isMe ? 'var(--color-indigo)' : 'rgba(255,255,255,0.03)',
                              border: isMe ? 'none' : '1px solid var(--border-color)',
                              borderRadius: '12px',
                              padding: '8px 14px',
                              fontSize: '0.8rem',
                              color: 'white',
                              lineHeight: 1.4
                            }}
                          >
                            {msg.content}
                          </div>
                          <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                            {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Message input */}
                <form onSubmit={handleSendPrivateMessage} style={{ padding: '16px', borderTop: '1px solid rgba(255,255,255,0.03)', display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    placeholder="Type message..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    style={{
                      flex: 1,
                      background: 'rgba(255,255,255,0.02)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      padding: '8px 12px',
                      color: 'white',
                      fontSize: '0.8rem',
                      outline: 'none'
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      background: 'var(--color-indigo)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '8px 16px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Send
                  </button>
                </form>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%', color: 'var(--text-secondary)' }}>
                <MessageSquare size={48} style={{ color: 'var(--text-muted)', marginBottom: '12px' }} />
                <h3>No Conversation Selected</h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>Select a friend from the left sidebar to start chatting.</p>
              </div>
            )}
          </div>

        </div>
      )}

      {/* Tab: GUILDS / CLANS */}
      {activeTab === 'guilds' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '20px', minHeight: '65vh' }}>
          
          {/* Left Column: Guild list and create guild */}
          <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px', border: '1px solid var(--border-color)', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '0.92rem', fontWeight: 800 }}>Guilds Directory</h3>
              <button
                onClick={() => setShowCreateGuildModal(true)}
                style={{
                  background: 'rgba(99,102,241,0.1)',
                  color: 'var(--color-indigo)',
                  border: 'none',
                  padding: '4px 10px',
                  borderRadius: '4px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '2px'
                }}
              >
                <Plus size={12} /> Create
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {guildsList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '20px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  No guilds registered yet. Be the first to create one!
                </div>
              ) : (
                guildsList.map((g) => (
                  <div
                    key={g.id}
                    onClick={() => loadGuildDetails(g.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px',
                      background: selectedGuildId === g.id ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.01)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      transition: 'background 0.2s'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <img src={g.avatarUrl} style={{ width: '28px', height: '28px', borderRadius: '4px' }} />
                      <div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>{g.name}</span>
                        <span style={{ display: 'block', fontSize: '0.62rem', color: 'var(--text-secondary)' }}>Level {g.level} · {g.memberCount} Members</span>
                      </div>
                    </div>
                    <ChevronRight size={12} style={{ color: 'var(--text-muted)' }} />
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Column: Guild page detail panel */}
          <div className="v-card" style={{ display: 'flex', flexDirection: 'column', border: '1px solid var(--border-color)', position: 'relative', overflowY: 'auto' }}>
            {guildLoading ? (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Loading guild records...</span>
              </div>
            ) : guildData ? (
              <div>
                {/* Banner & Logo */}
                <div style={{ height: '120px', background: `linear-gradient(to bottom, rgba(0,0,0,0.4), #0B0D19), url(${guildData.bannerUrl || '/guilds/default-banner.png'})`, backgroundSize: 'cover', position: 'relative' }}>
                  <img 
                    src={guildData.avatarUrl} 
                    style={{
                      position: 'absolute',
                      bottom: '-20px',
                      left: '20px',
                      width: '64px',
                      height: '64px',
                      borderRadius: '8px',
                      border: '3px solid #0B0D19',
                      background: '#151829'
                    }}
                  />
                  {/* Join Guild Button */}
                  {!guildData.members.some((m: any) => m.userId === currentUser?.id) && (
                    <button
                      onClick={() => handleGuildAction('JOIN_GUILD', { clubId: guildData.id })}
                      style={{
                        position: 'absolute',
                        bottom: '12px',
                        right: '16px',
                        background: 'var(--color-indigo)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        padding: '6px 16px',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Join Guild
                    </button>
                  )}
                  {/* Leave Guild Button */}
                  {guildData.members.some((m: any) => m.userId === currentUser?.id && m.role !== 'OWNER') && (
                    <button
                      onClick={() => {
                        if (confirm('Leave this guild?')) {
                          handleGuildAction('LEAVE_GUILD');
                          setSelectedGuildId(null);
                          setGuildData(null);
                        }
                      }}
                      style={{
                        position: 'absolute',
                        bottom: '12px',
                        right: '16px',
                        background: 'rgba(239, 68, 68, 0.1)',
                        color: 'var(--color-red)',
                        border: '1px solid rgba(239, 68, 68, 0.2)',
                        borderRadius: '4px',
                        padding: '6px 14px',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      Leave Guild
                    </button>
                  )}
                </div>

                {/* Title & Stats Aggregate */}
                <div style={{ padding: '30px 20px 20px 20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>{guildData.name}</h2>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Region: {guildData.region} · {guildData.privacy}</span>
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '8px', lineHeight: 1.4 }}>{guildData.description}</p>
                    </div>
                    {/* Level stats */}
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 600 }}>GUILD LEVEL</span>
                      <span style={{ display: 'block', fontSize: '1.4rem', fontWeight: 900, color: 'gold' }}>Lvl {guildData.level}</span>
                    </div>
                  </div>

                  {/* Financial Aggregates Row */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginTop: '16px' }}>
                    <div style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '8px 12px' }}>
                      <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', display: 'block' }}>NET WORTH</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'white' }}>{(guildData.aggregatedNetWorth || 0).toLocaleString()} VC</span>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '8px 12px' }}>
                      <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', display: 'block' }}>TREASURY</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'gold', display: 'flex', alignItems: 'center', gap: '3px' }}><VCoinsIcon size={10} />{(guildData.treasury || 0).toLocaleString()}</span>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '8px 12px' }}>
                      <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', display: 'block' }}>TOTAL TRADES</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'white' }}>{guildData.aggregatedTrades || 0}</span>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '8px 12px' }}>
                      <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', display: 'block' }}>SEASON SCORE</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--color-green)' }}>{guildData.seasonScore || 0} PTS</span>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px', marginTop: '20px' }}>
                    {/* Left: Chat, Announcements, Missions */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      
                      {/* Pinned Announcement */}
                      <div style={{ background: 'rgba(99,102,241,0.03)', border: '1px dashed var(--color-indigo)', borderRadius: '6px', padding: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--color-indigo)', display: 'flex', alignItems: 'center', gap: '4px' }}><Crown size={10} /> GUILD ANNOUNCEMENT</span>
                          {guildData.members.some((m: any) => m.userId === currentUser?.id && (m.role === 'OWNER' || m.role === 'MODERATOR')) && (
                            <button onClick={() => setShowAnnounceForm(!showAnnounceForm)} style={{ background: 'transparent', border: 'none', color: 'var(--color-indigo)', fontSize: '0.65rem', cursor: 'pointer', fontWeight: 600 }}>+ Post</button>
                          )}
                        </div>
                        {showAnnounceForm && (
                          <form onSubmit={handlePostGuildAnnouncement} style={{ display: 'flex', flexDirection: 'column', gap: '6px', margin: '8px 0' }}>
                            <input 
                              type="text" 
                              placeholder="Title" 
                              value={announcementForm.title} 
                              onChange={(e) => setAnnouncementForm(prev => ({ ...prev, title: e.target.value }))}
                              style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', color: 'white', padding: '4px 8px', borderRadius: '4px', fontSize: '0.75rem' }}
                            />
                            <textarea 
                              placeholder="Announcement details..." 
                              value={announcementForm.content} 
                              onChange={(e) => setAnnouncementForm(prev => ({ ...prev, content: e.target.value }))}
                              style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', color: 'white', padding: '6px 8px', borderRadius: '4px', fontSize: '0.75rem', resize: 'none', height: '40px' }}
                            />
                            <button type="submit" style={{ background: 'var(--color-indigo)', color: 'white', border: 'none', borderRadius: '4px', padding: '3px 10px', fontSize: '0.7rem', cursor: 'pointer', alignSelf: 'flex-end' }}>Broadcast</button>
                          </form>
                        )}
                        {guildData.announcements.length > 0 ? (
                          <div>
                            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'white', display: 'block' }}>{guildData.announcements[0].title}</span>
                            <p style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', margin: '4px 0 0 0', lineHeight: 1.4 }}>{guildData.announcements[0].content}</p>
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>No active announcements.</span>
                        )}
                      </div>

                      {/* Guild Missions list */}
                      <div className="v-card" style={{ padding: '12px' }}>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, display: 'block', marginBottom: '8px' }}>GUILD MISSIONS</span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {guildData.missions.map((mission: any) => (
                            <div key={mission.id} style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', borderRadius: '4px', padding: '8px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 700 }}>
                                <span>{mission.title}</span>
                                <span style={{ color: 'gold' }}>+{mission.rewardXp} Guild Score (GS)</span>
                              </div>
                              <p style={{ fontSize: '0.62rem', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>{mission.description}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Guild treasury donation */}
                      {guildData.members.some((m: any) => m.userId === currentUser?.id) && (
                        <form onSubmit={handleDonateTreasury} className="v-card" style={{ padding: '12px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <div style={{ flex: 1 }}>
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block' }}>DONATE TO TREASURY</span>
                            <input 
                              type="number"
                              placeholder="VCoins amount"
                              value={donationInput}
                              onChange={(e) => setDonationInput(e.target.value)}
                              style={{
                                width: '100%',
                                background: 'rgba(255,255,255,0.02)',
                                border: '1px solid var(--border-color)',
                                borderRadius: '4px',
                                padding: '4px 8px',
                                color: 'white',
                                fontSize: '0.74rem',
                                outline: 'none',
                                marginTop: '4px'
                              }}
                            />
                          </div>
                          <button
                            type="submit"
                            style={{
                              background: 'var(--color-indigo)',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              padding: '8px 12px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              alignSelf: 'flex-end'
                            }}
                          >
                            Donate
                          </button>
                        </form>
                      )}

                    </div>

                    {/* Right: Roster (Guild Members) */}
                    <div className="v-card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '350px', overflowY: 'auto' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>GUILD ROSTER ({guildData.members.length})</span>
                      {guildData.members.map((member: any) => {
                        const frameStyle = getFrameStyle(member.user?.profile?.equippedFrame || 'default');
                        const nameColor = getUsernameColor(member.user?.profile?.equippedColor || 'default');
                        const textShadow = member.user?.profile?.equippedColor === 'color_diamond_white' ? '0 0 8px rgba(255,255,255,0.6)' : 'none';
                        const badgeIcon = getBadgeIcon(member.user?.profile?.equippedBadge || 'default');

                        return (
                          <div key={member.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,0.01)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }} onClick={() => loadUserProfile(member.userId)}>
                              <img 
                                src={member.user?.profile?.avatar} 
                                style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover', ...frameStyle }} 
                              />
                              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: nameColor, textShadow, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                {badgeIcon && <span>{badgeIcon}</span>}
                                {member.user?.profile?.username}
                              </span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontSize: '0.62rem', background: member.role === 'OWNER' ? 'rgba(239, 68, 68, 0.1)' : member.role === 'MODERATOR' ? 'rgba(99,102,241,0.1)' : 'rgba(255,255,255,0.03)', color: member.role === 'OWNER' ? 'var(--color-red)' : member.role === 'MODERATOR' ? 'var(--color-indigo)' : 'var(--text-secondary)', padding: '1px 6px', borderRadius: '3px', fontWeight: 700 }}>
                                {member.role}
                              </span>
                              
                              {/* Management Actions */}
                              {guildData.ownerId === currentUser?.id && member.userId !== currentUser?.id && (
                                <div style={{ display: 'flex', gap: '4px' }}>
                                  {member.role !== 'MODERATOR' && (
                                    <button onClick={() => handleGuildAction('PROMOTE_MEMBER', { clubId: guildData.id, targetUserId: member.userId })} style={{ background: 'transparent', border: 'none', color: 'gold', fontSize: '0.58rem', cursor: 'pointer' }}>Promote</button>
                                  )}
                                  <button onClick={() => handleGuildAction('KICK_MEMBER', { clubId: guildData.id, targetUserId: member.userId })} style={{ background: 'transparent', border: 'none', color: 'var(--color-red)', fontSize: '0.58rem', cursor: 'pointer' }}>Kick</button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Guild Chat module */}
                  {guildData.members.some((m: any) => m.userId === currentUser?.id) && (
                    <div className="v-card" style={{ marginTop: '20px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', height: '280px' }}>
                      <div style={{ padding: '8px 12px', borderBottom: '1px solid rgba(255,255,255,0.02)', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                        GUILD CHAT
                      </div>
                      
                      {/* Messages stream */}
                      <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {guildChatMessages.map((msg) => {
                          const frameStyle = getFrameStyle(msg.sender.equippedFrame || 'default');
                          const nameColor = getUsernameColor(msg.sender.equippedColor || 'default');
                          const textShadow = msg.sender.equippedColor === 'color_diamond_white' ? '0 0 8px rgba(255,255,255,0.6)' : 'none';
                          const badgeIcon = getBadgeIcon(msg.sender.equippedBadge || 'default');

                          return (
                            <div key={msg.id} style={{ display: 'flex', gap: '8px', fontSize: '0.75rem', alignItems: 'center' }}>
                              <img 
                                src={msg.sender.avatar} 
                                style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover', ...frameStyle }} 
                              />
                              <div>
                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                  <span style={{ fontWeight: 700, color: nameColor, textShadow, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                    {badgeIcon && <span>{badgeIcon}</span>}
                                    {msg.sender.username}
                                  </span>
                                  <span style={{ fontSize: '0.56rem', color: 'var(--text-muted)' }}>{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>
                                <p style={{ margin: '2px 0 0 0', color: 'rgba(255,255,255,0.85)' }}>{msg.content}</p>
                              </div>
                            </div>
                          );
                        })}
                        <div ref={guildChatEndRef} />
                      </div>

                      {/* Input form */}
                      <form onSubmit={handleSendGuildChatMessage} style={{ padding: '8px 12px', borderTop: '1px solid rgba(255,255,255,0.02)', display: 'flex', gap: '6px' }}>
                        <input
                          type="text"
                          placeholder="Guild message..."
                          value={guildChatInput}
                          onChange={(e) => setGuildChatInput(e.target.value)}
                          style={{
                            flex: 1,
                            background: 'rgba(255,255,255,0.02)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '4px',
                            padding: '4px 8px',
                            color: 'white',
                            fontSize: '0.74rem',
                            outline: 'none'
                          }}
                        />
                        <button type="submit" style={{ background: 'var(--color-indigo)', color: 'white', border: 'none', borderRadius: '4px', padding: '4px 12px', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}>Send</button>
                      </form>
                    </div>
                  )}

                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%', color: 'var(--text-secondary)', padding: '40px' }}>
                <Shield size={48} style={{ color: 'var(--text-muted)', marginBottom: '12px' }} />
                <h3>Select a Guild</h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px', textAlign: 'center' }}>Choose a guild from the left directory, or create your own guild to start competing with others.</p>
              </div>
            )}
          </div>

        </div>
      )}

      {/* Tab: LEADERBOARDS */}
      {activeTab === 'leaderboards' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {loadingLeaderboards ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
              Loading leaderboard rankings...
            </div>
          ) : leaderboardsData.length === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
              No traders registered on the global leaderboard yet.
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
                {/* Today's Best Trader */}
                {(() => {
                  const topUser = leaderboardsData[0];
                  return (
                    <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px', cursor: 'pointer' }} onClick={() => loadUserProfile(topUser.id)}>
                      <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700 }}>TODAY'S BEST</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img src={topUser.avatar || '/avatars/default.png'} style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
                        <div>
                          <span style={{ fontSize: '0.8rem', fontWeight: 800 }}>{topUser.username}</span>
                          <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--color-green)' }}>
                            {topUser.winRate}% Win Rate
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Win Rate Champion */}
                {(() => {
                  const winRateChamp = [...leaderboardsData].sort((a, b) => b.winRate - a.winRate)[0] || leaderboardsData[0];
                  return (
                    <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px', cursor: 'pointer' }} onClick={() => loadUserProfile(winRateChamp.id)}>
                      <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700 }}>WIN RATE CHAMPION</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img src={winRateChamp.avatar || '/avatars/default.png'} style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
                        <div>
                          <span style={{ fontSize: '0.8rem', fontWeight: 800 }}>{winRateChamp.username}</span>
                          <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--color-green)' }}>
                            {winRateChamp.winRate}% Win Rate
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Highest Net Worth */}
                {(() => {
                  const highestNW = leaderboardsData[0];
                  return (
                    <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px', cursor: 'pointer' }} onClick={() => loadUserProfile(highestNW.id)}>
                      <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700 }}>HIGHEST NET WORTH</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img src={highestNW.avatar || '/avatars/default.png'} style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
                        <div>
                          <span style={{ fontSize: '0.8rem', fontWeight: 800 }}>{highestNW.username}</span>
                          <span style={{ display: 'block', fontSize: '0.65rem', color: 'gold' }}>
                            {highestNW.netWorth.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Highest Trader Level */}
                {(() => {
                  const topLevel = [...leaderboardsData].sort((a, b) => b.xp - a.xp)[0] || leaderboardsData[0];
                  return (
                    <div className="v-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px', cursor: 'pointer' }} onClick={() => loadUserProfile(topLevel.id)}>
                      <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700 }}>HIGHEST LEVEL</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img src={topLevel.avatar || '/avatars/default.png'} style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
                        <div>
                          <span style={{ fontSize: '0.8rem', fontWeight: 800 }}>{topLevel.username}</span>
                          <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--color-indigo)' }}>
                            Level {topLevel.level} ({topLevel.xp.toLocaleString()} TS)
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Ranks details table */}
              <div className="v-card" style={{ padding: '16px' }}>
                <h3 style={{ fontSize: '0.92rem', fontWeight: 800, marginBottom: '14px' }}>Global Leaderboard</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)', color: 'var(--text-muted)', textAlign: 'left' }}>
                      <th style={{ padding: '8px' }}>Rank</th>
                      <th style={{ padding: '8px' }}>Trader</th>
                      <th style={{ padding: '8px' }}>Level</th>
                      <th style={{ padding: '8px' }}>Tier</th>
                      <th style={{ padding: '8px', textAlign: 'right' }}>Net Worth</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaderboardsData.map((trader: any, idx: number) => (
                      <tr 
                        key={trader.id} 
                        style={{ borderBottom: '1px solid rgba(255,255,255,0.01)', cursor: 'pointer' }}
                        onClick={() => loadUserProfile(trader.id)}
                        onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.01)'}
                        onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                      >
                        <td style={{ padding: '10px 8px', fontWeight: 700 }}>#{idx + 1}</td>
                        <td style={{ padding: '10px 8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <img src={trader.avatar || '/avatars/default.png'} style={{ width: '20px', height: '20px', borderRadius: '50%' }} />
                          <span style={{ fontWeight: 600 }}>{trader.username}</span>
                          {trader.isPremium && <span style={{ fontSize: '0.58rem', background: 'linear-gradient(90deg, #ec4899, #8b5cf6)', color: 'white', padding: '1px 4px', borderRadius: '4px', scale: '0.9' }}>PREMIUM</span>}
                        </td>
                        <td style={{ padding: '10px 8px' }}>Lvl {trader.level}</td>
                        <td style={{ padding: '10px 8px' }}>{trader.rank}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--color-green)' }}>
                          {trader.netWorth.toLocaleString('en-IN', { maximumFractionDigits: 0 })} VC
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Tab: ACHIEVEMENTS / BADGES */}
      {activeTab === 'badges' && (
        <div className="v-card" style={{ padding: '20px' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '4px' }}>Community Achievements</h3>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Earn and equip exclusive medals of honor.</span>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginTop: '20px' }}>
            {[
              { id: 'first_trade', title: 'First Trade', desc: 'Execute your first buying order.', unlocked: true },
              { id: 'centurion', title: 'Centurion', desc: 'Complete 100 successful trades.', unlocked: false },
              { id: 'millionaire', title: 'Millionaire', desc: 'Surpass 1,000,000 VCoins net worth.', unlocked: false },
              { id: 'genius', title: 'Market Genius', desc: 'Achieve a win rate higher than 85%.', unlocked: false },
              { id: 'diamond', title: 'Diamond Trader', desc: 'Unlock 5 high volatility holdings.', unlocked: false },
              { id: 'founder', title: 'Guild Founder', desc: 'Establish an active trading guild.', unlocked: false },
              { id: 'champion', title: 'Season Champion', desc: 'Secure top 10 season ranks.', unlocked: false }
            ].map((badge) => (
              <div 
                key={badge.id}
                style={{
                  background: 'rgba(255,255,255,0.01)',
                  border: badge.unlocked ? '1px solid rgba(99,102,241,0.2)' : '1px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  opacity: badge.unlocked ? 1 : 0.4
                }}
              >
                <Award size={36} style={{ color: badge.unlocked ? 'gold' : 'var(--text-muted)', marginBottom: '10px' }} />
                <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'white' }}>{badge.title}</span>
                <p style={{ fontSize: '0.62rem', color: 'var(--text-secondary)', margin: '4px 0 0 0', lineHeight: 1.4 }}>{badge.desc}</p>
                <span style={{ fontSize: '0.58rem', color: badge.unlocked ? 'var(--color-indigo)' : 'var(--text-muted)', fontWeight: 700, marginTop: '8px' }}>
                  {badge.unlocked ? 'UNLOCKED' : 'LOCKED'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: LIVE TRADES FEED */}
      {activeTab === 'trades' && (
        <div className="v-card" style={{ padding: '16px' }}>
          <h3 style={{ fontSize: '0.92rem', fontWeight: 800, marginBottom: '14px' }}>Live Trade Activity</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {homeData.liveTradingActivity.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>No recent executions in the feed.</div>
            ) : (
              homeData.liveTradingActivity.map((t: any) => {
                const buyUser = t.buyOrder?.user?.profile?.username || 'Trader';
                const sellUser = t.sellOrder?.user?.profile?.username || 'Trader';
                const assetSymbol = t.buyOrder?.asset?.symbol || 'Asset';
                
                return (
                  <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.76rem' }}>
                      <span style={{ fontWeight: 700, color: 'var(--color-indigo)' }}>{buyUser}</span>
                      <span style={{ color: 'var(--text-secondary)' }}>bought {t.quantity}</span>
                      <span style={{ fontWeight: 800, color: 'white' }}>{assetSymbol}</span>
                      <span style={{ color: 'var(--text-secondary)' }}>from</span>
                      <span style={{ fontWeight: 700, color: 'var(--color-indigo)' }}>{sellUser}</span>
                    </div>
                    <span style={{ fontSize: '0.74rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '3px' }}>
                      <VCoinsIcon size={10} />{t.price} VC
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 4. MODALS OVERLAYS */}

      {/* A. Create Guild Modal */}
      {showCreateGuildModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999 }}>
          <div className="v-card" style={{ padding: '20px', width: '400px', display: 'flex', flexDirection: 'column', gap: '14px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 800 }}>Create a New Guild</h3>
              <button onClick={() => setShowCreateGuildModal(false)} style={{ background: 'transparent', border: 'none', color: 'white', cursor: 'pointer' }}><X size={16} /></button>
            </div>

            <form onSubmit={handleCreateGuild} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>GUILD NAME</label>
                <input 
                  type="text" 
                  required
                  value={newGuildForm.name}
                  onChange={(e) => setNewGuildForm(prev => ({ ...prev, name: e.target.value }))}
                  style={{ width: '100%', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', color: 'white', padding: '6px 10px', borderRadius: '4px', fontSize: '0.78rem', outline: 'none' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>DESCRIPTION</label>
                <textarea 
                  required
                  value={newGuildForm.description}
                  onChange={(e) => setNewGuildForm(prev => ({ ...prev, description: e.target.value }))}
                  style={{ width: '100%', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', color: 'white', padding: '6px 10px', borderRadius: '4px', fontSize: '0.78rem', outline: 'none', resize: 'none', height: '60px' }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>REGION</label>
                  <select 
                    value={newGuildForm.region}
                    onChange={(e) => setNewGuildForm(prev => ({ ...prev, region: e.target.value }))}
                    style={{ width: '100%', background: '#0B0D19', border: '1px solid var(--border-color)', color: 'white', padding: '6px 10px', borderRadius: '4px', fontSize: '0.78rem', outline: 'none' }}
                  >
                    <option value="Asia/Kolkata">Asia (IN)</option>
                    <option value="US-East">US East</option>
                    <option value="EU-West">EU West</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>PRIVACY</label>
                  <select 
                    value={newGuildForm.privacy}
                    onChange={(e) => setNewGuildForm(prev => ({ ...prev, privacy: e.target.value }))}
                    style={{ width: '100%', background: '#0B0D19', border: '1px solid var(--border-color)', color: 'white', padding: '6px 10px', borderRadius: '4px', fontSize: '0.78rem', outline: 'none' }}
                  >
                    <option value="PUBLIC">Public</option>
                    <option value="PRIVATE">Private</option>
                    <option value="INVITE_ONLY">Invite Only</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                style={{
                  background: 'var(--color-indigo)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '8px 12px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  marginTop: '6px'
                }}
              >
                Establish Guild
              </button>
            </form>
          </div>
        </div>
      )}

      {/* B. Player Public Profile Modal */}
      {selectedUserId && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999 }}>
          <div className="v-card" style={{ padding: 0, width: '480px', display: 'flex', flexDirection: 'column', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
            {loadingProfile ? (
              <div style={{ padding: '40px', textAlign: 'center' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Loading user statistics...</span>
              </div>
            ) : profileData ? (
              <div>
                {/* Banner & Avatar Ring */}
                <div style={{
                  height: '100px',
                  background: profileData.profile.equippedBackground === 'banner_cyber_exchange' ? 'linear-gradient(135deg, #1e1b4b 0%, #4c1d95 100%)'
                    : profileData.profile.equippedBackground === 'banner_bull_market' ? 'linear-gradient(135deg, #064e3b 0%, #022c22 100%)'
                    : profileData.profile.equippedBackground === 'banner_bear_market' ? 'linear-gradient(135deg, #450a0a 0%, #1c0000 100%)'
                    : profileData.profile.equippedBackground === 'banner_galaxy_trader' ? 'radial-gradient(circle, #020617 0%, #1e1b4b 100%)'
                    : profileData.profile.equippedBackground === 'banner_golden_founder' ? 'linear-gradient(135deg, #78350f 0%, #0f172a 100%)'
                    : `linear-gradient(to bottom, rgba(0,0,0,0.4), #0B0D19), url(${profileData.profile.bannerUrl || '/banners/default-profile.png'})`,
                  backgroundSize: 'cover',
                  position: 'relative'
                }}>
                  <img 
                    src={profileData.profile.avatar} 
                    style={{
                      position: 'absolute',
                      bottom: '-25px',
                      left: '20px',
                      width: '60px',
                      height: '60px',
                      borderRadius: '50%',
                      background: '#151829',
                      ...getFrameStyle(profileData.profile.equippedFrame || 'default')
                    }}
                  />
                  {/* Close button */}
                  <button onClick={() => setSelectedUserId(null)} style={{ position: 'absolute', top: '10px', right: '10px', background: 'rgba(0,0,0,0.4)', border: 'none', borderRadius: '50%', width: '22px', height: '22px', display: 'flex', justifyContent: 'center', alignItems: 'center', color: 'white', cursor: 'pointer' }}><X size={12} /></button>
                </div>

                <div style={{ padding: '35px 20px 20px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: getUsernameColor(profileData.profile.equippedColor || 'default'), display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {getBadgeIcon(profileData.profile.equippedBadge || 'default') && <span>{getBadgeIcon(profileData.profile.equippedBadge || 'default')}</span>}
                        {profileData.profile.username}
                        {profileData.profile.isPremium && <Crown size={14} style={{ color: 'gold' }} />}
                      </h3>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block' }}>Level {profileData.profile.level} · {profileData.profile.rank} · {profileData.profile.country}</span>
                      <span style={{ fontSize: '0.62rem', color: 'var(--color-primary)', fontWeight: 800, textTransform: 'uppercase', marginTop: '2px', display: 'block' }}>{profileData.profile.title || 'STOCK INVESTOR'}</span>
                    </div>

                    {/* Follow/Like Profile Actions */}
                    {profileData.profile.id !== currentUser?.id && (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          onClick={() => handleToggleFollow(profileData.profile.id)}
                          style={{
                            background: profileData.isFollowing ? 'rgba(255,255,255,0.03)' : 'var(--color-indigo)',
                            color: 'white',
                            border: '1px solid var(--border-color)',
                            borderRadius: '4px',
                            padding: '4px 10px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          {profileData.isFollowing ? 'Following' : 'Follow'}
                        </button>
                        <button
                          onClick={() => handleToggleLikeProfile(profileData.profile.id)}
                          style={{
                            background: 'transparent',
                            color: profileData.isLiked ? 'var(--color-red)' : 'var(--text-muted)',
                            border: 'none',
                            cursor: 'pointer'
                          }}
                        >
                          <Heart size={16} fill={profileData.isLiked ? 'var(--color-red)' : 'none'} />
                        </button>

                        {/* Add Friend button */}
                        {profileData.friendRequestStatus === 'NONE' && !profileData.isFriend && (
                          <button
                            onClick={() => handleFriendAction('SEND_REQUEST', profileData.profile.id)}
                            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', borderRadius: '4px', color: 'white', fontSize: '0.72rem', padding: '4px 10px', cursor: 'pointer' }}
                          >
                            Add Friend
                          </button>
                        )}
                        {profileData.friendRequestStatus === 'SENT' && (
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', alignSelf: 'center' }}>Request Sent</span>
                        )}
                      </div>
                    )}
                  </div>

                  <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.4, margin: 0 }}>
                    {profileData.profile.biography || 'This user hasn\'t written a biography yet.'}
                  </p>

                  {/* Likes counter badge */}
                  <div style={{ display: 'flex', gap: '16px', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    <span>❤️ {profileData.profile.likesCount} Profile Likes</span>
                    <span>👥 {profileData.followersCount} Followers</span>
                    <span>👤 {profileData.followingCount} Following</span>
                  </div>

                  {/* Trading statistics grid */}
                  <div style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700 }}>TRADING SCORECARD</span>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', textAlign: 'center' }}>
                      <div>
                        <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', display: 'block' }}>NET WORTH</span>
                        <span style={{ fontSize: '0.8rem', fontWeight: 800 }}>{profileData.netWorth.toLocaleString([], { maximumFractionDigits: 0 })} VC</span>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', display: 'block' }}>WIN RATE</span>
                        <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--color-green)' }}>{profileData.winRate.toFixed(1)}%</span>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', display: 'block' }}>TOTAL TRADES</span>
                        <span style={{ fontSize: '0.8rem', fontWeight: 800 }}>{profileData.totalTrades}</span>
                      </div>
                    </div>
                  </div>

                  {/* Portfolio breakdown (Only visible if public) */}
                  {profileData.portfolio ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700 }}>PUBLIC PORTFOLIO HOLDINGS</span>
                      <div style={{ maxHeight: '120px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '4px' }}>
                        <table style={{ width: '100%', fontSize: '0.72rem', borderCollapse: 'collapse' }}>
                          <tbody>
                            {profileData.portfolio.holdings.map((h: any, idx: number) => (
                              <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.01)' }}>
                                <td style={{ padding: '6px 8px', fontWeight: 700 }}>{h.symbol}</td>
                                <td style={{ padding: '6px 8px', color: 'var(--text-secondary)' }}>{h.quantity} Shares</td>
                                <td style={{ padding: '6px 8px', textAlign: 'right' }}>{h.marketValue.toLocaleString([], { maximumFractionDigits: 0 })} VC</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div style={{ padding: '16px', background: 'rgba(255,255,255,0.01)', border: '1px dashed var(--border-color)', borderRadius: '4px', textAlign: 'center', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                      🔒 This trader's portfolio is set to private.
                    </div>
                  )}

                  {/* Visibility toggle if it is me */}
                  {profileData.profile.id === currentUser?.id && (
                    <button
                      onClick={handleTogglePortfolioVisibility}
                      style={{
                        background: 'transparent',
                        color: 'var(--color-indigo)',
                        border: 'none',
                        fontSize: '0.74rem',
                        cursor: 'pointer',
                        alignSelf: 'center',
                        textDecoration: 'underline'
                      }}
                    >
                      Make Portfolio {profileData.profile.portfolioIsPublic ? 'Private' : 'Public'}
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

    </div>
  );
}
