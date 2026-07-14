import React from 'react';

interface VCoinsIconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

export default function VCoinsIcon({ size = 14, className = '', style = {} }: VCoinsIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      style={{
        display: 'inline-block',
        verticalAlign: 'middle',
        flexShrink: 0,
        ...style
      }}
      className={className}
    >
      {/* Gold coin outer rim */}
      <circle cx="50" cy="50" r="46" fill="#eab308" stroke="#ca8a04" strokeWidth="4" />
      {/* Inner coin groove */}
      <circle cx="50" cy="50" r="38" fill="none" stroke="#ca8a04" strokeWidth="2.5" />
      {/* Double-barred V symbol */}
      <path d="M 28 28 L 50 78 L 72 28" stroke="#1c1917" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 20 44 L 80 44" stroke="#1c1917" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 20 58 L 80 58" stroke="#1c1917" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
