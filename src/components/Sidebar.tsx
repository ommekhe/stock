'use client';

import React, { useState } from 'react';
import { 
  TrendingUp, 
  Briefcase, 
  Users, 
  ShieldAlert, 
  Award, 
  LogOut, 
  BarChart3,
  User,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Wallet,
  Star,
  FileText,
  Newspaper,
  Trophy,
  ShoppingBag,
  Settings,
  Zap
} from 'lucide-react';
import VCoinsIcon from './VCoinsIcon';


interface SidebarProps {
  user: any;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onLogout: () => void;
}

export default function Sidebar({ user, activeTab, setActiveTab, onLogout }: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const menuItems = [
    { id: 'dashboard', name: 'Dashboard', icon: LayoutDashboard },
    { id: 'market', name: 'Market', icon: TrendingUp },
    { id: 'portfolio', name: 'Portfolio', icon: Briefcase },
    { id: 'orders', name: 'Orders', icon: FileText },
    { id: 'analytics', name: 'Analytics', icon: BarChart3 },
    { id: 'news', name: 'News & Events', icon: Newspaper },
    { id: 'missions', name: 'Missions', icon: Award },
    { id: 'progression', name: 'Progression', icon: Zap },
    { id: 'leaderboard', name: 'Leaderboard', icon: Trophy },
    { id: 'community', name: 'Community', icon: Users },
    { id: 'store', name: 'Store', icon: ShoppingBag },
    { id: 'settings', name: 'Settings', icon: Settings },
    ...(user?.role === 'ADMIN' ? [{ id: 'admin', name: 'Admin Dashboard', icon: ShieldAlert }] : []),
  ];


  return (
    <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''}`}>
      <div>
        <div className="logo-section" style={{ justifyContent: 'space-between', paddingLeft: '4px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <svg width="20" height="20" viewBox="0 0 100 100" fill="none" style={{ flexShrink: 0 }}>
              <path d="M 18 15 L 50 85 L 82 15" stroke="#a855f7" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M 8 38 L 92 38" stroke="#a855f7" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M 8 56 L 92 56" stroke="#a855f7" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {!isCollapsed && <span className="logo-text" style={{ fontWeight: 800, fontSize: '1.2rem', letterSpacing: '-0.02em', background: 'linear-gradient(to right, #ffffff, #e2e8f0)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>VSTOCK</span>}
          </div>
          <button 
            onClick={() => setIsCollapsed(!isCollapsed)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px'
            }}
          >
            {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        <nav>
          <ul className="nav-links">
            {menuItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <a
                    className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                    onClick={() => setActiveTab(item.id)}
                  >
                    <Icon size={16} />
                    <span>{item.name}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {user && !isCollapsed && (() => {
          // Cosmetic Styling Helpers
          const getFrameStyle = (frame: string): React.CSSProperties => {
            if (frame === 'frame_founder_gold') return { border: '2.5px solid #eab308', boxShadow: '0 0 10px rgba(234,179,8,0.5)' };
            if (frame === 'frame_diamond_neon') return { border: '2.5px solid #3b82f6', boxShadow: '0 0 10px rgba(59,130,246,0.5)' };
            if (frame === 'frame_cyber_purple') return { border: '2.5px solid #a855f7', boxShadow: '0 0 10px rgba(168,85,247,0.5)' };
            if (frame === 'frame_obsidian_black') return { border: '2.5px solid #1e293b', boxShadow: '0 0 8px rgba(0,0,0,0.8)' };
            if (frame === 'frame_galaxy') return { border: '2.5px solid #ec4899', boxShadow: '0 0 12px rgba(236,72,153,0.6)' };
            if (frame === 'frame_animated_premium') return { border: '2.5px solid #10b981', boxShadow: '0 0 12px rgba(16,185,129,0.7)' };
            return { border: '1.5px solid rgba(255,255,255,0.15)' };
          };

          const getUsernameColor = (color: string): string => {
            if (color === 'color_gold') return '#eab308';
            if (color === 'color_purple') return '#a855f7';
            if (color === 'color_blue') return '#3b82f6';
            if (color === 'color_emerald') return '#10b981';
            if (color === 'color_ruby') return '#ef4444';
            if (color === 'color_diamond_white') return '#ffffff';
            return '#ffffff';
          };

          const frameStyle = getFrameStyle(user.equippedFrame || 'default');
          const nameColor = getUsernameColor(user.equippedColor || 'default');
          const textShadow = user.equippedColor === 'color_diamond_white' ? '0 0 8px rgba(255,255,255,0.6)' : 'none';

          return (
            <div className="user-profile-widget" style={{ gap: '6px', border: 'none', background: 'transparent', padding: '8px 4px' }}>
              <div className="user-avatar-meta" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <img 
                  src={user.avatar || '/avatars/avatar1.png'} 
                  alt="Avatar" 
                  style={{ 
                    width: '36px', 
                    height: '36px', 
                    borderRadius: '50%', 
                    objectFit: 'cover',
                    ...frameStyle
                  }}
                />
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                  <span className="username-txt" style={{ fontSize: '0.88rem', fontWeight: 700, color: nameColor, textShadow }}>
                    {user.username}
                  </span>
                  <span className="rank-txt" style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                    Level {user.level || 1} {user.title && `| ${user.title}`}
                  </span>
                </div>
              </div>
              {/* Mini TS Progress Bar */}
              <div style={{ width: '100%', marginTop: '2px' }} title={`${user.currentXp || 0} / ${user.xpToNextLevel || 100} TS`}>
                <div style={{ 
                  width: '100%', 
                  height: '3.5px', 
                  background: 'rgba(255,255,255,0.06)', 
                  borderRadius: '999px', 
                  overflow: 'hidden' 
                }}>
                  <div style={{ 
                    height: '100%', 
                    width: `${Math.min(100, Math.round(((user.currentXp || 0) / Math.max(1, user.xpToNextLevel || 100)) * 100))}%`,
                    background: 'linear-gradient(90deg, #6366f1, #a855f7)',
                    borderRadius: '999px',
                    transition: 'width 0.8s ease',
                    boxShadow: '0 0 6px rgba(99,102,241,0.5)',
                  }} />
                </div>
              </div>
            </div>
          );
        })()}


        <a 
          className="nav-item" 
          onClick={onLogout} 
          style={{ 
            marginTop: '4px', 
            padding: '8px 12px',
            fontSize: '0.82rem',
            color: 'var(--text-muted)',
            justifyContent: isCollapsed ? 'center' : 'flex-start'
          }}
        >
          <LogOut size={16} />
          <span>Sign Out</span>
        </a>
      </div>
    </aside>
  );
}
