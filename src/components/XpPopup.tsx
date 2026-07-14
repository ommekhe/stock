'use client';

import React, { useEffect, useRef, useState } from 'react';

// ─── Action Display Config ────────────────────────────────────────────────────
const ACTION_CONFIG: Record<string, { label: string; icon: string; color: string }> = {
  DAILY_LOGIN:           { label: 'Daily Login',        icon: '🌅', color: '#6366f1' },
  STREAK_BONUS:          { label: 'Streak Bonus',       icon: '🔥', color: '#f97316' },
  TRADE_BUY:             { label: 'Trade Executed',     icon: '📈', color: '#10b981' },
  TRADE_SELL:            { label: 'Trade Executed',     icon: '📉', color: '#10b981' },
  TRADE_PROFITABLE:      { label: 'Profitable Trade',   icon: '💰', color: '#f59e0b' },
  TRADE_FIRST:           { label: 'First Trade!',       icon: '🚀', color: '#a855f7' },
  TRADE_HOLDING:         { label: 'Hold Bonus',         icon: '⏳', color: '#6366f1' },
  PORTFOLIO_MILESTONE:   { label: 'Portfolio Goal!',    icon: '🏆', color: '#eab308' },
  MISSION_DAILY:         { label: 'Mission Complete',   icon: '✅', color: '#10b981' },
  MISSION_WEEKLY:        { label: 'Weekly Mission!',    icon: '🎯', color: '#6366f1' },
  MISSION_SEASONAL:      { label: 'Season Mission!',    icon: '🌟', color: '#a855f7' },
  MISSION_ACHIEVEMENT:   { label: 'Achievement!',       icon: '🏅', color: '#eab308' },
  PREDICTION_CORRECT:    { label: 'Prediction Won!',    icon: '🎱', color: '#06b6d4' },
  COMMUNITY_POST:        { label: 'Community Post',     icon: '💬', color: '#8b5cf6' },
  COMMUNITY_COMMENT:     { label: 'Comment Bonus',      icon: '💭', color: '#8b5cf6' },
  FRIEND_REFERRAL:       { label: 'Referral Bonus',     icon: '👥', color: '#10b981' },
  GUILD_EVENT:           { label: 'Guild Event',        icon: '⚔️', color: '#a855f7' },
  ACHIEVEMENT_UNLOCK:    { label: 'Achievement!',       icon: '🏅', color: '#eab308' },
  TOURNAMENT_PARTICIPATE:{ label: 'Tournament Entry',   icon: '🏟️', color: '#6366f1' },
  TOURNAMENT_WIN:        { label: 'Tournament Win!',    icon: '🥇', color: '#f59e0b' },
  SEASON_COMPLETE:       { label: 'Season Complete!',   icon: '🌐', color: '#a855f7' },
  ADMIN_REWARD:          { label: 'Admin Reward',       icon: '⭐', color: '#f59e0b' },
  PROFILE_COMPLETE:      { label: 'Profile Complete',   icon: '👤', color: '#6366f1' },
};

const DEFAULT_ACTION = { label: 'Trader Score', icon: '⚡', color: '#6366f1' };

// ─── Types ────────────────────────────────────────────────────────────────────
export interface TsPopupEvent {
  id: string;
  action: string;
  tsAwarded: number;   // renamed from xpAwarded
  leveledUp: boolean;
  newLevel?: number;
  currentTs?: number;
  tsToNextLevel?: number;
  nextLevelReward?: string;
  levelUpRewards?: Array<{ type: string; value?: number; sku?: string; description: string }>;
}

// Backward-compat alias
export type XpPopupEvent = TsPopupEvent & { xpAwarded?: number };

// ─── Single TS Toast ──────────────────────────────────────────────────────────
function TsToast({ event, onDismiss }: { event: TsPopupEvent; onDismiss: (id: string) => void }) {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  const cfg = ACTION_CONFIG[event.action] || DEFAULT_ACTION;
  const progress = event.currentTs && event.tsToNextLevel
    ? Math.min(100, Math.round((event.currentTs / event.tsToNextLevel) * 100))
    : null;
  const remaining = event.currentTs && event.tsToNextLevel
    ? Math.max(0, event.tsToNextLevel - event.currentTs)
    : null;

  useEffect(() => {
    const enterTimer = setTimeout(() => setVisible(true), 20);
    timerRef.current = setTimeout(() => {
      setLeaving(true);
      setTimeout(() => onDismiss(event.id), 400);
    }, 5000);
    return () => {
      clearTimeout(enterTimer);
      clearTimeout(timerRef.current);
    };
  }, [event.id, onDismiss]);

  return (
    <div
      onClick={() => { setLeaving(true); setTimeout(() => onDismiss(event.id), 300); }}
      style={{
        background: 'linear-gradient(135deg, rgba(10,6,30,0.98) 0%, rgba(25,15,60,0.98) 100%)',
        border: `1px solid ${cfg.color}55`,
        borderLeft: `3px solid ${cfg.color}`,
        borderRadius: '14px',
        padding: '14px 16px',
        width: '280px',
        cursor: 'pointer',
        backdropFilter: 'blur(20px)',
        boxShadow: `0 8px 32px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04), inset 0 1px 0 rgba(255,255,255,0.06)`,
        transform: visible && !leaving ? 'translateX(0) scale(1)' : 'translateX(340px) scale(0.95)',
        opacity: visible && !leaving ? 1 : 0,
        transition: 'transform 0.35s cubic-bezier(0.34,1.56,0.64,1), opacity 0.3s ease',
        userSelect: 'none',
      }}
    >
      {/* Top row: icon + TS badge + action label */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '18px', lineHeight: 1 }}>{cfg.icon}</span>
          <span style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.55)', fontWeight: 500 }}>
            {cfg.label}
          </span>
        </div>
        <div style={{
          background: `linear-gradient(135deg, ${cfg.color}33, ${cfg.color}22)`,
          border: `1px solid ${cfg.color}66`,
          borderRadius: '8px',
          padding: '3px 10px',
          fontSize: '1rem',
          fontWeight: 900,
          color: cfg.color,
          letterSpacing: '-0.02em',
          textShadow: `0 0 12px ${cfg.color}88`,
        }}>
          +{event.tsAwarded} TS
        </div>
      </div>

      {/* Divider */}
      <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)', marginBottom: '10px' }} />

      {/* Level + progress bar */}
      {event.newLevel && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(255,255,255,0.7)' }}>
              LV {event.newLevel}
            </span>
            {progress !== null && (
              <span style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.4)' }}>
                {progress}%
              </span>
            )}
          </div>

          {/* Progress bar */}
          <div style={{ height: '5px', background: 'rgba(255,255,255,0.06)', borderRadius: '999px', overflow: 'hidden', marginBottom: '6px' }}>
            <div style={{
              height: '100%',
              width: `${progress ?? 0}%`,
              background: `linear-gradient(90deg, ${cfg.color}, ${cfg.color}cc)`,
              borderRadius: '999px',
              transition: 'width 0.6s ease',
              boxShadow: `0 0 8px ${cfg.color}88`,
            }} />
          </div>

          {/* TS values */}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'rgba(255,255,255,0.35)', marginBottom: remaining !== null ? '6px' : '0' }}>
            {event.currentTs !== undefined && event.tsToNextLevel && (
              <>
                <span>{event.currentTs.toLocaleString()} TS</span>
                <span>{event.tsToNextLevel.toLocaleString()} TS</span>
              </>
            )}
          </div>

          {remaining !== null && remaining > 0 && (
            <div style={{ fontSize: '0.67rem', color: 'rgba(255,255,255,0.3)', marginBottom: '4px' }}>
              {remaining.toLocaleString()} TS remaining
            </div>
          )}

          {/* Next reward hint */}
          {event.nextLevelReward && (
            <>
              <div style={{ height: '1px', background: 'rgba(255,255,255,0.05)', margin: '6px 0' }} />
              <div style={{ fontSize: '0.66rem', color: 'rgba(255,255,255,0.35)' }}>
                Next unlock: <span style={{ color: cfg.color }}>{event.nextLevelReward}</span>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

// ─── TsPopup Container ────────────────────────────────────────────────────────
export function TsPopup({ events, onDismiss }: {
  events: TsPopupEvent[];
  onDismiss: (id: string) => void;
}) {
  if (events.length === 0) return null;
  return (
    <div style={{
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      zIndex: 99999,
      display: 'flex',
      flexDirection: 'column-reverse',
      gap: '10px',
      pointerEvents: 'none',
    }}>
      {events.map(ev => (
        <div key={ev.id} style={{ pointerEvents: 'auto' }}>
          <TsToast event={ev} onDismiss={onDismiss} />
        </div>
      ))}
    </div>
  );
}

// Backward-compat alias
export const XpPopup = TsPopup;

// ─── Level Up Full-Screen Modal ───────────────────────────────────────────────
interface LevelUpModalProps {
  show: boolean;
  fromLevel: number;
  toLevel: number;
  rewards: Array<{ type: string; value?: number; sku?: string; description: string }>;
  onClose: () => void;
}

export function LevelUpModal({ show, fromLevel, toLevel, rewards, onClose }: LevelUpModalProps) {
  const [particles, setParticles] = useState<Array<{ id: number; x: number; y: number; color: string; size: number; delay: number }>>([]);
  const [animIn, setAnimIn] = useState(false);

  useEffect(() => {
    if (show) {
      // Generate confetti particles
      const cols = ['#6366f1', '#a855f7', '#f59e0b', '#10b981', '#ec4899', '#06b6d4'];
      setParticles(Array.from({ length: 40 }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        y: Math.random() * 100,
        color: cols[Math.floor(Math.random() * cols.length)],
        size: 4 + Math.random() * 6,
        delay: Math.random() * 1.5,
      })));
      requestAnimationFrame(() => requestAnimationFrame(() => setAnimIn(true)));
    } else {
      setAnimIn(false);
      setParticles([]);
    }
  }, [show]);

  if (!show) return null;

  const isMilestone = toLevel % 5 === 0;
  const milestoneColor = toLevel % 25 === 0 ? '#f59e0b' : toLevel % 10 === 0 ? '#a855f7' : '#6366f1';

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 999999,
        background: 'rgba(0,0,0,0.92)',
        backdropFilter: 'blur(12px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        opacity: animIn ? 1 : 0,
        transition: 'opacity 0.4s ease',
      }}
    >
      {/* Confetti */}
      {particles.map(p => (
        <div key={p.id} style={{
          position: 'absolute',
          left: `${p.x}%`, top: `${p.y}%`,
          width: p.size, height: p.size,
          borderRadius: '50%',
          background: p.color,
          opacity: animIn ? 0 : 1,
          transform: animIn ? `translateY(-120px) rotate(${Math.random() * 360}deg)` : 'none',
          transition: `opacity 2s ease ${p.delay}s, transform 2s ease ${p.delay}s`,
          pointerEvents: 'none',
        }} />
      ))}

      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'linear-gradient(135deg, #0f0720 0%, #1a0f3a 50%, #0f0720 100%)',
          border: `2px solid ${isMilestone ? milestoneColor : '#6366f1'}`,
          boxShadow: `0 0 60px ${isMilestone ? milestoneColor : '#6366f1'}44, 0 0 120px ${isMilestone ? milestoneColor : '#6366f1'}22`,
          borderRadius: '24px',
          padding: '40px 36px',
          maxWidth: '440px',
          width: '92%',
          textAlign: 'center',
          transform: animIn ? 'scale(1) translateY(0)' : 'scale(0.8) translateY(40px)',
          transition: 'transform 0.45s cubic-bezier(0.34,1.56,0.64,1)',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Glow ring */}
        <div style={{
          position: 'absolute', inset: '-1px',
          borderRadius: '24px',
          background: `radial-gradient(ellipse at 50% 0%, ${isMilestone ? milestoneColor : '#6366f1'}33, transparent 60%)`,
          pointerEvents: 'none',
        }} />

        <div style={{ fontSize: '3.5rem', marginBottom: '8px', lineHeight: 1 }}>
          {isMilestone ? '🏆' : '⚡'}
        </div>

        <div style={{
          fontSize: '0.75rem', letterSpacing: '0.2em', fontWeight: 700,
          color: isMilestone ? milestoneColor : '#6366f1',
          textTransform: 'uppercase', marginBottom: '8px',
        }}>
          {isMilestone ? '✦ MILESTONE REACHED ✦' : 'TRADER LEVEL UP'}
        </div>

        <div style={{
          fontSize: '1.1rem', color: 'rgba(255,255,255,0.5)',
          fontWeight: 500, marginBottom: '4px',
        }}>
          Level {fromLevel} → Level {toLevel}
        </div>

        <div style={{
          fontSize: '3.5rem', fontWeight: 900, lineHeight: 1,
          background: `linear-gradient(135deg, #ffffff, ${isMilestone ? milestoneColor : '#a78bfa'})`,
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          marginBottom: '24px',
        }}>
          LV {toLevel}
        </div>

        {rewards.length > 0 && (
          <div style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '14px',
            padding: '16px',
            marginBottom: '24px',
          }}>
            <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.35)', marginBottom: '10px', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              Rewards Unlocked
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {rewards.map((r, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: '10px',
                  padding: '8px 12px',
                  background: 'rgba(99,102,241,0.08)',
                  borderRadius: '8px',
                  border: '1px solid rgba(99,102,241,0.15)',
                }}>
                  <span style={{ fontSize: '16px' }}>
                    {r.type === 'VCOINS' ? '💎' : r.type === 'FRAME' ? '🖼️' : r.type === 'TITLE' ? '🏷️' : r.type === 'BACKGROUND' ? '🌌' : '🎁'}
                  </span>
                  <span style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.8)', fontWeight: 500 }}>
                    {r.description}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          onClick={onClose}
          style={{
            width: '100%',
            background: `linear-gradient(135deg, ${isMilestone ? milestoneColor : '#6366f1'}, ${isMilestone ? '#f97316' : '#a855f7'})`,
            border: 'none', color: '#fff',
            fontWeight: 800, fontSize: '1rem',
            padding: '14px', borderRadius: '12px',
            cursor: 'pointer', letterSpacing: '0.04em',
            boxShadow: `0 4px 20px ${isMilestone ? milestoneColor : '#6366f1'}55`,
            transition: 'transform 0.15s, opacity 0.15s',
          }}
          onMouseEnter={e => (e.currentTarget.style.transform = 'scale(1.02)')}
          onMouseLeave={e => (e.currentTarget.style.transform = 'scale(1)')}
        >
          Continue
        </button>
      </div>
    </div>
  );
}
