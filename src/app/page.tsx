'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Play, Sparkles, TrendingUp, Users, Award, Shield, Check } from 'lucide-react';
import VCoinsIcon from '@/components/VCoinsIcon';

export default function LandingPage() {
  const router = useRouter();
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState('/avatars/avatar1.png');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showGoogleModal, setShowGoogleModal] = useState(false);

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

  // If cookie exists, redirect straight to dashboard
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          router.push('/dashboard');
        }
      } catch (e) {
        // Not logged in
      }
    };
    fetchUser();
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
    const payload = isLogin 
      ? { usernameOrEmail: email, password } 
      : { username, email, password, referralCode, avatar: selectedAvatar };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      // Store token in localStorage as backup
      localStorage.setItem('vstock_token', data.token);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    setShowGoogleModal(true);
  };

  const selectGoogleAccount = async (accountName: string, accountEmail: string) => {
    setShowGoogleModal(false);
    setLoading(true);
    setError('');

    // Simulate registration/login using google email
    const usernameMock = accountEmail.split('@')[0] + Math.floor(Math.random() * 100);
    
    try {
      // First try login, if fail, try register
      let res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usernameOrEmail: accountEmail, password: 'GooglePassword123!' }),
      });

      if (!res.ok) {
        // Register mock google user
        res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: usernameMock,
            email: accountEmail,
            password: 'GooglePassword123!'
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Google login failed');
      }

      localStorage.setItem('vstock_token', data.token);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#0B0F14' }}>
      
      {/* HEADER NAVBAR */}
      <header style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        padding: '16px 80px',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        background: '#111827',
        position: 'sticky',
        top: 0,
        zIndex: 50
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ 
            width: '28px', 
            height: '28px', 
            background: '#3b82f6',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontWeight: 700,
            fontSize: '0.9rem'
          }}>V</div>
          <span style={{ fontSize: '1.15rem', fontWeight: 700, letterSpacing: '-0.01em' }}>VSTOCK</span>
        </div>
        <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
          <a href="#features" style={{ color: '#94a3b8', textDecoration: 'none', fontSize: '0.9rem', fontWeight: 500 }}>Features</a>
          <a href="#how-it-works" style={{ color: '#94a3b8', textDecoration: 'none', fontSize: '0.9rem', fontWeight: 500 }}>Engine</a>
          <button 
            onClick={() => {
              setIsLogin(true);
              const element = document.getElementById('auth-section');
              element?.scrollIntoView({ behavior: 'smooth' });
            }}
            style={{ 
              background: 'rgba(255,255,255,0.03)', 
              color: 'white', 
              border: '1px solid rgba(255,255,255,0.1)', 
              padding: '8px 18px',
              borderRadius: '8px',
              fontSize: '0.9rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Launch App
          </button>
        </div>
      </header>

      {/* HERO SECTION */}
      <main style={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ 
          display: 'grid', 
          gridTemplateColumns: '1.2fr 1fr', 
          padding: '80px 80px', 
          gap: '60px',
          alignItems: 'center',
          maxWidth: '1440px',
          margin: '0 auto'
        }}>
          <div>
            <div style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '6px', 
              background: 'rgba(59, 130, 246, 0.08)', 
              color: '#3b82f6',
              padding: '4px 10px',
              borderRadius: '4px',
              fontSize: '0.72rem',
              fontWeight: 600,
              marginBottom: '20px',
              border: '1px solid rgba(59, 130, 246, 0.2)'
            }}>
              <Sparkles size={12} />
              <span>THE PROFESSIONAL VIRTUAL STOCK EXCHANGE</span>
            </div>
            
            <h1 style={{ fontSize: '3.2rem', lineHeight: '1.15', marginBottom: '20px', fontWeight: 700, letterSpacing: '-0.02em' }}>
              Trade the Pulse of <br />
              <span style={{ 
                background: 'linear-gradient(to right, #3b82f6, #10b981)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent'
              }}>Gaming Trends</span>
            </h1>

            <p style={{ color: 'var(--text-secondary)', fontSize: '1.05rem', lineHeight: '1.5', marginBottom: '30px', maxWidth: '580px' }}>
              VStock is a virtual fantasy stock market. Buy and sell simulated shares of creators, esports teams, and gaming products. Analyze real-time indicators and scale your trading margin.
            </p>

            <div style={{ display: 'flex', gap: '30px' }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '1.6rem', fontWeight: 600, color: 'white', display: 'flex', alignItems: 'center' }}>
                  <VCoinsIcon size={24} style={{ marginRight: '6px', color: 'white' }} /> 499
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>STARTING CAPITAL</span>
              </div>
              <div style={{ width: '1px', background: 'var(--border-color)' }} />
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '1.6rem', fontWeight: 600, color: '#10b981' }}>40+</span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>LISTED ASSETS</span>
              </div>
              <div style={{ width: '1px', background: 'var(--border-color)' }} />
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '1.6rem', fontWeight: 600, color: '#3b82f6' }}>24/7</span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>DATA ENGINE</span>
              </div>
            </div>
          </div>

          {/* AUTHENTICATION PORTAL */}
          <div id="auth-section" style={{ 
            background: '#111827', 
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)',
            padding: '30px',
            boxShadow: 'var(--shadow-md)'
          }}>
            <h2 style={{ fontSize: '1.8rem', marginBottom: '8px', fontWeight: 700 }}>
              {isLogin ? 'Sign In' : 'Create Account'}
            </h2>
            <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '24px', display: 'flex', alignItems: 'center', flexWrap: 'wrap' }}>
              {isLogin ? (
                'Welcome back, trader. Enter your details.'
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                  Register to claim your
                  <VCoinsIcon size={12} style={{ margin: '0 4px', color: '#10b981' }} />
                  499 starting VCoins.
                </span>
              )}
            </p>

            {error && (
              <div style={{ 
                background: 'rgba(255, 61, 0, 0.1)', 
                border: '1px solid rgba(255, 61, 0, 0.2)',
                color: '#ff3d00',
                padding: '12px',
                borderRadius: '8px',
                fontSize: '0.85rem',
                marginBottom: '16px'
              }}>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {!isLogin && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>USERNAME</label>
                  <input 
                    type="text" 
                    placeholder="e.g. FakerTrader" 
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    style={{ 
                      background: 'rgba(0,0,0,0.25)', 
                      border: '1px solid rgba(255,255,255,0.08)', 
                      color: 'white',
                      padding: '12px',
                      borderRadius: '8px',
                      outline: 'none',
                      fontSize: '0.95rem'
                    }} 
                  />
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>
                  {isLogin ? 'EMAIL OR USERNAME' : 'EMAIL ADDRESS'}
                </label>
                <input 
                  type="text" 
                  placeholder={isLogin ? "Enter email or username" : "e.g. trader@vstock.com"} 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  style={{ 
                    background: 'rgba(0,0,0,0.25)', 
                    border: '1px solid rgba(255,255,255,0.08)', 
                    color: 'white',
                    padding: '12px',
                    borderRadius: '8px',
                    outline: 'none',
                    fontSize: '0.95rem'
                  }} 
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>PASSWORD</label>
                <input 
                  type="password" 
                  placeholder="••••••••" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  style={{ 
                    background: 'rgba(0,0,0,0.25)', 
                    border: '1px solid rgba(255,255,255,0.08)', 
                    color: 'white',
                    padding: '12px',
                    borderRadius: '8px',
                    outline: 'none',
                    fontSize: '0.95rem'
                  }} 
                />
              </div>

              {!isLogin && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>REFERRAL CODE (OPTIONAL)</label>
                  <input 
                    type="text" 
                    placeholder="VS-XXXX-XXXX" 
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    style={{ 
                      background: 'rgba(0,0,0,0.25)', 
                      border: '1px solid rgba(255,255,255,0.08)', 
                      color: 'white',
                      padding: '12px',
                      borderRadius: '8px',
                      outline: 'none',
                      fontSize: '0.95rem'
                    }} 
                  />
                </div>
              )}

              {!isLogin && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>CHOOSE PROFILE PICTURE</label>
                  <div style={{ 
                    display: 'grid', 
                    gridTemplateColumns: 'repeat(5, 1fr)', 
                    gap: '8px', 
                    background: 'rgba(0,0,0,0.15)', 
                    padding: '8px', 
                    borderRadius: '8px',
                    border: '1px solid rgba(255,255,255,0.06)'
                  }}>
                    {avatars.map((av) => (
                      <div 
                        key={av} 
                        onClick={() => setSelectedAvatar(av)}
                        style={{ 
                          cursor: 'pointer',
                          borderRadius: '4px',
                          border: selectedAvatar === av ? '2px solid #3b82f6' : '1px solid rgba(255,255,255,0.08)',
                          padding: '2px',
                          background: selectedAvatar === av ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <img 
                          src={av} 
                          alt="Avatar option" 
                          style={{ width: '100%', height: 'auto', borderRadius: '2px', aspectRatio: '1/1', objectFit: 'cover' }} 
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button 
                type="submit" 
                disabled={loading}
                style={{ 
                  background: '#3b82f6', 
                  color: 'white', 
                  border: 'none', 
                  padding: '12px', 
                  borderRadius: 'var(--radius-sm)',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  cursor: 'pointer',
                  marginTop: '10px',
                  transition: 'background var(--transition-fast)'
                }}
              >
                {loading ? 'Processing...' : isLogin ? 'Sign In to Trade' : 'Initialize Portfolio'}
              </button>
            </form>

            <div style={{ display: 'flex', alignItems: 'center', margin: '20px 0', gap: '10px' }}>
              <div style={{ flexGrow: 1, height: '1px', background: 'rgba(255,255,255,0.05)' }} />
              <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>OR CONTINUE WITH</span>
              <div style={{ flexGrow: 1, height: '1px', background: 'rgba(255,255,255,0.05)' }} />
            </div>

            <button 
              onClick={handleGoogleLogin}
              style={{ 
                width: '100%',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                color: 'white',
                padding: '12px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                fontWeight: 600,
                fontSize: '0.9rem',
                cursor: 'pointer'
              }}
            >
              <svg width="18" height="18" viewBox="0 0 18 18">
                <path fill="#4285F4" d="M17.64 9.2c0-.63-.06-1.25-.16-1.84H9v3.47h4.84c-.21 1.12-.84 2.07-1.79 2.7v2.24h2.9c1.7-1.57 2.69-3.88 2.69-6.57z"/>
                <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.23l-2.91-2.24c-.8.54-1.84.87-3.05.87-2.35 0-4.34-1.59-5.05-3.73H.95v2.3C2.43 15.89 5.5 18 9 18z"/>
                <path fill="#FBBC05" d="M3.95 10.67c-.18-.54-.28-1.12-.28-1.71s.1-1.17.28-1.71V4.95H.95C.34 6.16 0 7.54 0 9s.34 2.84.95 4.05l3-2.38z"/>
                <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.47.89 11.43 0 9 0 5.5 0 2.43 2.11.95 5.09l3 2.38c.71-2.14 2.7-3.73 5.05-3.73z"/>
              </svg>
              Google Auth Portal
            </button>

            <p style={{ marginTop: '20px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              {isLogin ? "Don't have an account? " : "Already have a portfolio? "}
              <span 
                onClick={() => setIsLogin(!isLogin)} 
                style={{ color: '#3b82f6', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
              >
                {isLogin ? 'Register' : 'Login'}
              </span>
            </p>
          </div>
        </div>

        {/* FEATURES ROW */}
        <div id="features" style={{ 
          background: 'transparent', 
          borderTop: '1px solid var(--border-color)',
          borderBottom: '1px solid var(--border-color)',
          padding: '60px 80px'
        }}>
          <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
            <h2 style={{ fontSize: '1.8rem', textAlign: 'center', marginBottom: '40px', fontWeight: 600 }}>
              The Trading Experience Re-engineered
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}>
              <div style={{ background: '#111827', padding: '24px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <TrendingUp size={28} color="#22c55e" style={{ marginBottom: '12px' }} />
                <h3 style={{ fontSize: '1.05rem', marginBottom: '8px', fontWeight: 600 }}>Automated Market Tick</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: '1.5' }}>
                  A hybrid pricing engine updates virtual stock prices. Calculations process trading volume, Steam player counts, tournament results, and media sentiment.
                </p>
              </div>
              <div style={{ background: '#111827', padding: '24px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <Users size={28} color="#3b82f6" style={{ marginBottom: '12px' }} />
                <h3 style={{ fontSize: '1.05rem', marginBottom: '8px', fontWeight: 600 }}>Clan Ecosystem</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: '1.5' }}>
                  Create or join gaming clans. Participate in collective challenges, share tips in clan chatrooms, and scale the public clan net worth leaderboards.
                </p>
              </div>
              <div style={{ background: '#111827', padding: '24px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <Award size={28} color="#eab308" style={{ marginBottom: '12px' }} />
                <h3 style={{ fontSize: '1.05rem', marginBottom: '8px', fontWeight: 600 }}>Gamified Levels & Rewards</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: '1.5' }}>
                  Gain XP and levels from trades, prediction streaks, and daily quests. Scale ranks from Bronze to Legend, unlocking frames and badging milestones.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* FOOTER */}
      <footer style={{ 
        padding: '40px 80px', 
        borderTop: '1px solid rgba(255,255,255,0.05)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: '#040608',
        fontSize: '0.85rem',
        color: '#64748b'
      }}>
        <span>© 2026 VStock Inc. All simulation mechanics are mock-gaming-indicators. No real money or securities.</span>
        <span>Startup Engine v2.0.0-beta</span>
      </footer>

      {/* INTERACTIVE GOOGLE LOGIN DIALOG OVERLAY */}
      {showGoogleModal && (
        <div style={{ 
          position: 'fixed', 
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100
        }}>
          <div style={{ 
            background: '#111827', 
            color: '#f3f4f6',
            width: '400px', 
            borderRadius: '6px', 
            padding: '30px',
            border: '1px solid rgba(255, 255, 255, 0.06)',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)'
          }}>
            <div style={{ textAlign: 'center', marginBottom: '24px' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" style={{ marginBottom: '12px' }}>
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.08H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.92l2.85-2.22-.03-.6z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.08l3.66 2.84c.87-2.6 3.3-4.54 6.16-4.54z"/>
              </svg>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 600, margin: 0, letterSpacing: '-0.01em' }}>Sign in with Google</h3>
              <p style={{ fontSize: '0.85rem', color: '#9ca3af', margin: '6px 0 0 0' }}>to continue to VStock Platform</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div 
                onClick={() => selectGoogleAccount('Utkarsh Sharma', 'utkarsh@gmail.com')}
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '12px', 
                  padding: '12px',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  background: 'rgba(255, 255, 255, 0.02)',
                  transition: 'background 0.15s ease'
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.02)'}
              >
                <div style={{ 
                  width: '32px', height: '32px', borderRadius: '4px', background: '#3b82f6',
                  color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 600, fontSize: '0.9rem'
                }}>U</div>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#f3f4f6' }}>Utkarsh Sharma</div>
                  <div style={{ fontSize: '0.75rem', color: '#9ca3af' }}>utkarsh@gmail.com</div>
                </div>
              </div>

              <div 
                onClick={() => selectGoogleAccount('Gamer Pro', 'gamerpro99@gmail.com')}
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '12px', 
                  padding: '12px',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  background: 'rgba(255, 255, 255, 0.02)',
                  transition: 'background 0.15s ease'
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.02)'}
              >
                <div style={{ 
                  width: '32px', height: '32px', borderRadius: '4px', background: '#10b981',
                  color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 600, fontSize: '0.9rem'
                }}>G</div>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#f3f4f6' }}>Gamer Pro</div>
                  <div style={{ fontSize: '0.75rem', color: '#9ca3af' }}>gamerpro99@gmail.com</div>
                </div>
              </div>
            </div>

            <button 
              onClick={() => setShowGoogleModal(false)}
              style={{ 
                marginTop: '20px', 
                width: '100%', 
                background: 'rgba(255, 255, 255, 0.03)', 
                border: '1px solid rgba(255, 255, 255, 0.08)', 
                color: '#9ca3af',
                fontSize: '0.85rem',
                fontWeight: 600,
                padding: '8px',
                borderRadius: '4px',
                cursor: 'pointer',
                textAlign: 'center',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = '#f3f4f6'; e.currentTarget.style.background = 'rgba(255, 255, 255, 0.06)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = '#9ca3af'; e.currentTarget.style.background = 'rgba(255, 255, 255, 0.03)'; }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
