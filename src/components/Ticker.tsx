'use client';

import VCoinsIcon from './VCoinsIcon';

interface TickerProps {
  assets: any[];
  onSelectAsset?: (symbol: string) => void;
}

export default function Ticker({ assets, onSelectAsset }: TickerProps) {
  // Render watchlist assets
  const watchlist = assets.slice(0, 10);

  const generateSparklineData = (symbol: string, currentPrice: number, changePercent: number) => {
    const points = [];
    let seed = symbol.charCodeAt(0) + (symbol.charCodeAt(1) || 65);
    let price = currentPrice / (1 + changePercent / 100);
    
    for (let i = 0; i < 7; i++) {
      points.push(price);
      const change = ((seed % 7) - 3) / 100; // small walk
      price = price * (1 + change);
      seed = (seed * 19 + 7) % 500;
    }
    points.push(currentPrice);
    return points;
  };

  const drawSparkline = (prices: number[], isUp: boolean) => {
    const width = 48;
    const height = 18;
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const range = max - min || 1;
    
    const coords = prices.map((price, idx) => {
      const x = (idx / (prices.length - 1)) * width;
      const y = height - ((price - min) / range) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    
    return (
      <svg width={width} height={height} style={{ overflow: 'visible' }}>
        <path
          d={`M ${coords.join(' L ')}`}
          fill="none"
          stroke={isUp ? 'var(--color-green)' : 'var(--color-red)'}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  };

  return (
    <div className="ticker-wrap" style={{ 
      display: 'flex', 
      alignItems: 'center', 
      justifyContent: 'flex-start', 
      padding: '0 16px', 
      gap: '16px',
      overflowX: 'auto',
      scrollbarWidth: 'none',
      borderBottom: '1px solid var(--border-color)'
    }}>
      <span style={{ 
        fontSize: '0.72rem', 
        fontWeight: 700, 
        color: 'var(--text-muted)', 
        textTransform: 'uppercase', 
        letterSpacing: '0.05em',
        borderRight: '1px solid var(--border-color)',
        paddingRight: '16px',
        whiteSpace: 'nowrap'
      }}>
        Watchlist
      </span>
      
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
        {watchlist.map((asset) => {
          const currentPrice = asset.currentPrice ?? asset.statistics?.currentPrice ?? 10.0;
          const dailyChange = asset.dailyChange ?? asset.statistics?.dailyChange ?? 0.0;
          const isUp = dailyChange >= 0;
          const prices = generateSparklineData(asset.symbol, currentPrice, dailyChange);
          return (
            <div
              key={asset.symbol}
              onClick={() => onSelectAsset && onSelectAsset(asset.symbol)}
              title={`${asset.name} - 24h Vol: VC ${(asset.volume24h ?? asset.statistics?.volume24h ?? 0).toLocaleString()}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '4px 10px',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.82rem',
                cursor: 'pointer',
                transition: 'background var(--transition-fast)',
                whiteSpace: 'nowrap',
                borderRight: '1px solid rgba(255, 255, 255, 0.04)'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.03)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
            >
              <img 
                src={asset.logoUrl} 
                alt={asset.symbol} 
                style={{ width: '16px', height: '16px', borderRadius: '2px', objectFit: 'cover' }} 
              />
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{asset.symbol}</span>
              <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center' }}>
                <VCoinsIcon size={10} style={{ marginRight: '2px', color: 'var(--text-secondary)' }} />
                {currentPrice.toFixed(2)}
              </span>
              <span style={{ 
                color: isUp ? 'var(--color-green)' : 'var(--color-red)',
                fontSize: '0.75rem',
                fontWeight: 600
              }}>
                {isUp ? '+' : ''}{dailyChange.toFixed(2)}%
              </span>
              
              {/* Mini sparkline visualization */}
              <div style={{ marginLeft: '4px', display: 'flex', alignItems: 'center' }}>
                {drawSparkline(prices, isUp)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
