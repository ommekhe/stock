import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'VStock 2.0 | Gaming Trend Exchange',
  description: 'Trade virtual stocks of games, gaming creators, esports teams, and gaming trends. Gamified predictions, achievements, and social copying.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
