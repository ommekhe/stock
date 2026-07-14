'use client';

import React, { useState, useEffect, useCallback } from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────
interface ProgressionData {
  level: number;
  currentXp: number;
  lifetimeXp: number;
  xpToNextLevel: number;
  progressPercent: number;
  lastLevelUpAt: string | null;
  todayXp: number;
  weeklyXp: number;
  monthlyXp: number;
  recentEvents: Array<{
    action: string;
    finalXp: number;
    reason: string;
    createdAt: string;
    wasDenied: boolean;
  }>;
  nextLevelReward: Array<{ type: string; value?: number; sku?: string; description: string }> | null;
  xpBySource: Record<string, number>;
}

interface LevelData {
  level: number;
  xpRequired: number;
  xpToNextLevel: number;
  rewards: Array<{ type: string; value?: number; sku?: string; description: string }>;
}

// ─── Action Labels ────────────────────────────────────────────────────────────
const ACTION_LABELS: Record<string, string> = {
  DAILY_LOGIN: '🌅 Daily Login',
  STREAK_BONUS: '🔥 Streak Bonus',
  TRADE_BUY: '📈 Trade Buy',
  TRADE_SELL: '📉 Trade Sell',
  TRADE_PROFITABLE: '💰 Profitable Trade',
  TRADE_FIRST: '🚀 First Trade',
  TRADE_HOLDING: '⏳ Hold Bonus',
  PORTFOLIO_MILESTONE: '🏆 Portfolio Goal',
  MISSION_DAILY: '✅ Daily Mission',
  MISSION_WEEKLY: '🎯 Weekly Mission',
  MISSION_SEASONAL: '🌟 Season Mission',
  MISSION_ACHIEVEMENT: '🏅 Achievement',
  PREDICTION_CORRECT: '🎱 Prediction Won',
  COMMUNITY_POST: '💬 Community Post',
  COMMUNITY_COMMENT: '💭 Comment Bonus',
  FRIEND_REFERRAL: '👥 Referral Bonus',
  GUILD_EVENT: '⚔️ Guild Event',
  ACHIEVEMENT_UNLOCK: '🏅 Achievement',
  TOURNAMENT_WIN: '🥇 Tournament Win',
  TOURNAMENT_PARTICIPATE: '🏟️ Tournament',
  ADMIN_REWARD: '⭐ Admin Reward',
  PROFILE_COMPLETE: '👤 Profile Complete',
};

// ─── Tier Label from Level ────────────────────────────────────────────────────
function tierLabel(level: number): string {
  if (level >= 75) return 'Elite';
  if (level >= 50) return 'Veteran';
  if (level >= 30) return 'Seasoned';
  if (level >= 15) return 'Rising';
  if (level >= 5) return 'Novice';
  return 'Recruit';
}

function tierColor(level: number): string {
  if (level >= 75) return '#f59e0b';
  if (level >= 50) return '#a855f7';
  if (level >= 30) return '#6366f1';
  if (level >= 15) return '#10b981';
  if (level >= 5) return '#3b82f6';
  return '#6b7280';
}

// ─── Mini Components ──────────────────────────────────────────────────────────
function StatCard({ label, value, sub, color = '#6366f1' }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div style={{
      background: 'rgba(255,255,255,0.03)',
      border: '1px solid rgba(255,255,255,0.07)',
      borderRadius: '14px',
      padding: '18px 20px',
      flex: '1', minWidth: '130px',
    }}>
      <div style={{ color, fontWeight: 800, fontSize: '1.4rem', lineHeight: 1, letterSpacing: '-0.02em' }}>{value}</div>
      <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.72rem', marginTop: '6px', fontWeight: 500 }}>{label}</div>
      {sub && <div style={{ color, fontSize: '0.68rem', marginTop: '2px', opacity: 0.7 }}>{sub}</div>}
    </div>
  );
}

function TsBar({ current, max, leftLabel, rightLabel, color = '#6366f1' }: { current: number; max: number; leftLabel?: string; rightLabel?: string; color?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((current / max) * 100)) : 100;
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'rgba(255,255,255,0.4)', marginBottom: '6px' }}>
        <span>{leftLabel || `${current.toLocaleString()} TS`}</span>
        <span>{rightLabel || `${max.toLocaleString()} TS`}</span>
      </div>
      <div style={{ height: '8px', background: 'rgba(255,255,255,0.06)', borderRadius: '999px', overflow: 'hidden' }}>
        <div style={{
          height: '100%',
          width: `${pct}%`,
          background: `linear-gradient(90deg, ${color}, ${color}cc)`,
          borderRadius: '999px',
          transition: 'width 1s cubic-bezier(0.4,0,0.2,1)',
          boxShadow: `0 0 8px ${color}88`,
        }} />
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export function ProgressionCenter() {
  const [data, setData] = useState<ProgressionData | null>(null);
  const [levels, setLevels] = useState<LevelData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'roadmap' | 'history'>('overview');
  const [historyEvents, setHistoryEvents] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const fetchData = useCallback(async () => {
    setError(null);
    try {
      const [progRes, levelsRes] = await Promise.all([
        fetch('/api/progression'),
        fetch('/api/progression/levels'),
      ]);
      const progText = await progRes.text();
      const levelsText = await levelsRes.text();
      if (!progRes.ok) { setError(`Error ${progRes.status}: ${progText}`); return; }
      const progJson = JSON.parse(progText);
      const levelsJson = JSON.parse(levelsText);
      if (progJson.progression) setData(progJson.progression);
      else setError('No progression data from server.');
      if (levelsJson.levels) setLevels(levelsJson.levels);
    } catch (e: any) {
      setError(e.message || 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch('/api/progression/history?limit=50');
      const json = await res.json();
      if (json.events) setHistoryEvents(json.events);
    } catch (_) {}
    finally { setHistoryLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { if (activeTab === 'history') fetchHistory(); }, [activeTab, fetchHistory]);

  try {
    if (loading) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '16px' }}>
      <div style={{ width: '40px', height: '40px', border: '3px solid rgba(99,102,241,0.3)', borderTopColor: '#6366f1', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
      <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: '0.88rem' }}>Loading Trader Score...</div>
    </div>
  );

  if (error) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '16px' }}>
      <div style={{ fontSize: '2.5rem' }}>⚠️</div>
      <div style={{ color: '#ef4444', maxWidth: '420px', textAlign: 'center', fontSize: '0.88rem' }}>{error}</div>
      <button onClick={fetchData} style={{ background: 'linear-gradient(135deg,#6366f1,#a855f7)', border: 'none', color: '#fff', padding: '10px 24px', borderRadius: '8px', cursor: 'pointer', fontWeight: 700 }}>
        Retry
      </button>
    </div>
  );

  if (!data) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '12px' }}>
      <div style={{ fontSize: '2.5rem' }}>⚡</div>
      <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.88rem' }}>Start trading to earn Trader Score!</div>
    </div>
  );

  const tColor = tierColor(data.level);
  const remaining = Math.max(0, data.xpToNextLevel - data.currentXp);
  const isMilestone = data.level % 5 === 0;

  return (
    <div style={{ padding: '0 0 60px', maxWidth: '960px', margin: '0 auto' }}>

      {/* ── Hero Banner ─────────────────────────────────────────────────────── */}
      <div style={{
        background: 'linear-gradient(145deg, rgba(12,8,30,0.95) 0%, rgba(25,15,60,0.95) 100%)',
        border: '1px solid rgba(99,102,241,0.2)',
        borderRadius: '22px',
        padding: '28px 32px',
        marginBottom: '20px',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* background glow */}
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: `radial-gradient(ellipse at 70% 50%, ${tColor}18, transparent 60%)`, pointerEvents: 'none' }} />

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '24px', position: 'relative' }}>
          {/* Left: Level */}
          <div>
            <div style={{ fontSize: '0.72rem', letterSpacing: '0.15em', color: 'rgba(255,255,255,0.4)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '8px' }}>
              Trader Level
            </div>
            <div style={{
              fontSize: '5rem', fontWeight: 900, lineHeight: 1, letterSpacing: '-0.04em',
              background: `linear-gradient(135deg, #ffffff 30%, ${tColor})`,
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>
              {data.level}
            </div>
            <div style={{
              display: 'inline-block',
              background: `${tColor}22`,
              border: `1px solid ${tColor}55`,
              borderRadius: '6px',
              padding: '3px 10px',
              fontSize: '0.72rem',
              fontWeight: 700,
              color: tColor,
              marginTop: '8px',
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
            }}>
              {tierLabel(data.level)} Trader
            </div>
          </div>

          {/* Right: TS Stats */}
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <StatCard label="Lifetime TS" value={data.lifetimeXp.toLocaleString()} sub="total earned" color={tColor} />
            <StatCard label="Today's TS" value={`+${data.todayXp.toLocaleString()}`} color="#10b981" />
            <StatCard label="Weekly TS" value={`+${data.weeklyXp.toLocaleString()}`} color="#6366f1" />
          </div>
        </div>

        {/* Progress to next level */}
        <div style={{ marginTop: '28px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'rgba(255,255,255,0.6)' }}>
              Progress to Level {data.level + 1}
            </span>
            <div style={{ display: 'flex', gap: '12px', fontSize: '0.75rem' }}>
              <span style={{ color: tColor, fontWeight: 700 }}>{data.progressPercent}%</span>
              <span style={{ color: 'rgba(255,255,255,0.35)' }}>{remaining.toLocaleString()} TS remaining</span>
            </div>
          </div>
          <TsBar 
            current={data.currentXp} 
            max={data.xpToNextLevel} 
            leftLabel={`${data.lifetimeXp.toLocaleString()} TS`}
            rightLabel={`${(data.lifetimeXp + remaining).toLocaleString()} TS`}
            color={tColor} 
          />
        </div>

        {/* Next reward preview */}
        {data.nextLevelReward && data.nextLevelReward.length > 0 && (
          <div style={{
            marginTop: '16px',
            display: 'flex', alignItems: 'center', gap: '10px',
            padding: '10px 14px',
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.07)',
            borderRadius: '10px',
          }}>
            <span style={{ fontSize: '16px' }}>🎁</span>
            <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)' }}>
              Next unlock at LV {data.level + 1}:
            </span>
            <span style={{ fontSize: '0.78rem', color: tColor, fontWeight: 600 }}>
              {data.nextLevelReward.map(r => r.description).join(' · ')}
            </span>
          </div>
        )}
      </div>

      {/* ── Tab Navigation ──────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: '4px', marginBottom: '20px', background: 'rgba(255,255,255,0.03)', borderRadius: '12px', padding: '4px', border: '1px solid rgba(255,255,255,0.06)' }}>
        {(['overview', 'roadmap', 'history'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              flex: 1, padding: '10px', borderRadius: '9px', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.82rem', transition: 'all 0.2s',
              background: activeTab === tab ? 'linear-gradient(135deg,#6366f1,#a855f7)' : 'transparent',
              color: activeTab === tab ? '#fff' : 'rgba(255,255,255,0.4)',
              boxShadow: activeTab === tab ? '0 4px 12px rgba(99,102,241,0.4)' : 'none',
            }}
          >
            {tab === 'overview' ? '📊 Overview' : tab === 'roadmap' ? '🗺️ Level Roadmap' : '📜 TS History'}
          </button>
        ))}
      </div>

      {/* ── Overview Tab ────────────────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {/* TS Stats Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
            <StatCard label="Lifetime TS" value={data.lifetimeXp.toLocaleString()} color="#a855f7" />
            <StatCard label="Today's TS" value={`+${data.todayXp.toLocaleString()}`} color="#10b981" />
            <StatCard label="Weekly TS" value={`+${data.weeklyXp.toLocaleString()}`} color="#6366f1" />
            <StatCard label="Monthly TS" value={`+${data.monthlyXp.toLocaleString()}`} color="#f59e0b" />
          </div>

          {/* TS by Source */}
          {Object.keys(data.xpBySource).length > 0 && (
            <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: '16px', padding: '20px' }}>
              <h3 style={{ margin: '0 0 16px', fontSize: '0.88rem', fontWeight: 700, color: 'rgba(255,255,255,0.7)' }}>
                Today's TS by Source
              </h3>
              {Object.entries(data.xpBySource)
                .sort(([, a], [, b]) => b - a)
                .map(([action, ts]) => {
                  const total = Object.values(data.xpBySource).reduce((a, b) => a + b, 0);
                  const pct = total > 0 ? Math.round((ts / total) * 100) : 0;
                  return (
                    <div key={action} style={{ marginBottom: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px' }}>
                        <span style={{ color: 'rgba(255,255,255,0.6)' }}>{ACTION_LABELS[action] || action}</span>
                        <span style={{ color: '#6366f1', fontWeight: 700 }}>+{ts} TS</span>
                      </div>
                      <div style={{ height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '999px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: 'linear-gradient(90deg,#6366f1,#a855f7)', borderRadius: '999px', transition: 'width 0.8s ease' }} />
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {/* Recent TS Events */}
          {data.recentEvents.filter(e => !e.wasDenied).length > 0 && (
            <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: '16px', padding: '20px' }}>
              <h3 style={{ margin: '0 0 16px', fontSize: '0.88rem', fontWeight: 700, color: 'rgba(255,255,255,0.7)' }}>
                Recent TS Activity
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {data.recentEvents.filter(e => !e.wasDenied).slice(0, 8).map((ev, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: 'rgba(255,255,255,0.02)', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.05)' }}>
                    <div>
                      <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'rgba(255,255,255,0.75)' }}>
                        {ACTION_LABELS[ev.action] || ev.action}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.3)', marginTop: '2px' }}>
                        {new Date(ev.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <span style={{ color: '#10b981', fontWeight: 800, fontSize: '0.9rem' }}>+{ev.finalXp} TS</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Roadmap Tab ──────────────────────────────────────────────────────── */}
      {activeTab === 'roadmap' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.82rem', margin: '0 0 12px' }}>
            Complete level roadmap — every 5 levels unlocks milestone rewards.
          </p>
          {levels.map(lv => {
            const isCurrentLevel = lv.level === data.level;
            const isUnlocked = lv.level <= data.level;
            const isMilestone = lv.level % 5 === 0;
            const mc = lv.level % 25 === 0 ? '#f59e0b' : lv.level % 10 === 0 ? '#a855f7' : '#6366f1';

            return (
              <div key={lv.level} style={{
                background: isCurrentLevel
                  ? `linear-gradient(135deg, rgba(99,102,241,0.15), rgba(168,85,247,0.08))`
                  : 'rgba(255,255,255,0.02)',
                border: `1px solid ${isCurrentLevel ? 'rgba(99,102,241,0.4)' : isMilestone ? `${mc}22` : 'rgba(255,255,255,0.05)'}`,
                borderRadius: '12px',
                padding: '14px 16px',
                display: 'flex', alignItems: 'center', gap: '16px',
                opacity: isUnlocked ? 1 : 0.5,
                transition: 'all 0.2s',
              }}>
                {/* Level badge */}
                <div style={{
                  width: '40px', height: '40px', borderRadius: '10px', flexShrink: 0,
                  background: isUnlocked ? `linear-gradient(135deg, ${tierColor(lv.level)}, ${tierColor(lv.level)}88)` : 'rgba(255,255,255,0.05)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 900, fontSize: '0.9rem', color: isUnlocked ? '#fff' : 'rgba(255,255,255,0.2)',
                  boxShadow: isCurrentLevel ? `0 0 12px ${tierColor(lv.level)}66` : 'none',
                }}>
                  {lv.level}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                    {isCurrentLevel && (
                      <span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#6366f1', background: 'rgba(99,102,241,0.15)', padding: '1px 6px', borderRadius: '4px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Current
                      </span>
                    )}
                    {isMilestone && (
                      <span style={{ fontSize: '0.65rem', fontWeight: 700, color: mc, background: `${mc}15`, padding: '1px 6px', borderRadius: '4px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Milestone
                      </span>
                    )}
                    {lv.rewards.length > 0 && (
                      <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.5)' }}>
                        {lv.rewards.map(r => r.description).join(' · ')}
                      </span>
                    )}
                    {lv.rewards.length === 0 && (
                      <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.25)' }}>
                        +{50 + lv.level * 10} VC
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.25)' }}>
                    {lv.xpRequired.toLocaleString()} TS total required
                  </div>
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  {isUnlocked ? (
                    <span style={{ fontSize: '16px' }}>✅</span>
                  ) : (
                    <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.25)' }}>
                      +{lv.xpRequired.toLocaleString()} TS
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── History Tab ──────────────────────────────────────────────────────── */}
      {activeTab === 'history' && (
        <div>
          {historyLoading ? (
            <div style={{ textAlign: 'center', padding: '60px', color: 'rgba(255,255,255,0.3)' }}>Loading history...</div>
          ) : historyEvents.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px', color: 'rgba(255,255,255,0.25)', fontSize: '0.88rem' }}>
              No TS history yet. Start trading!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {historyEvents.map((ev: any, i: number) => (
                <div key={i} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '12px 16px',
                  background: ev.wasDenied ? 'rgba(239,68,68,0.04)' : 'rgba(255,255,255,0.02)',
                  border: `1px solid ${ev.wasDenied ? 'rgba(239,68,68,0.1)' : 'rgba(255,255,255,0.05)'}`,
                  borderRadius: '10px',
                  opacity: ev.wasDenied ? 0.5 : 1,
                }}>
                  <div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'rgba(255,255,255,0.7)' }}>
                      {ACTION_LABELS[ev.action || ev.actionType] || ev.action || ev.actionType}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.3)', marginTop: '2px' }}>
                      {ev.reason} · {new Date(ev.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <span style={{
                    fontWeight: 800, fontSize: '0.88rem',
                    color: ev.wasDenied ? '#ef4444' : '#10b981',
                  }}>
                    {ev.wasDenied ? '✗ 0 TS' : `+${ev.finalXp || ev.tsAwarded || 0} TS`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
  } catch (renderError: any) {
    return (
      <div style={{ padding: '24px', color: '#ef4444', background: 'rgba(239,68,68,0.1)', borderRadius: '12px', border: '1px solid #ef4444', margin: '20px auto', maxWidth: '960px' }}>
        <h3 style={{ margin: '0 0 10px' }}>Render Error in ProgressionCenter:</h3>
        <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '0.85rem' }}>{renderError?.stack || renderError?.message || String(renderError)}</pre>
      </div>
    );
  }
}

export default ProgressionCenter;
