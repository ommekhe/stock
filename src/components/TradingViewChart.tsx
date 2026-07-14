'use client';

import { useEffect, useRef, useState } from 'react';
import { createChart, ColorType, CandlestickSeries, HistogramSeries, LineSeries } from 'lightweight-charts';
import VCoinsIcon from './VCoinsIcon';

interface ChartProps {
  candlestickData: any[];
  volumeData: any[];
}

export default function TradingViewChart({ candlestickData, volumeData }: ChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const rsiContainerRef = useRef<HTMLDivElement>(null);
  const macdContainerRef = useRef<HTMLDivElement>(null);

  const chartRef = useRef<any>(null);
  const rsiChartRef = useRef<any>(null);
  const macdChartRef = useRef<any>(null);

  const candleSeriesRef = useRef<any>(null);
  const volumeSeriesRef = useRef<any>(null);
  const smaSeriesRef = useRef<any>(null);

  const [showSMA, setShowSMA] = useState(false);
  const [showRSI, setShowRSI] = useState(false);
  const [showMACD, setShowMACD] = useState(false);

  const [legend, setLegend] = useState<{
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  } | null>(null);

  // Sync legend on data update
  useEffect(() => {
    if (candlestickData.length > 0) {
      const latest = candlestickData[candlestickData.length - 1];
      const vol = volumeData.find(v => v.time === latest.time)?.value || 0;
      setLegend({
        open: latest.open,
        high: latest.high,
        low: latest.low,
        close: latest.close,
        volume: vol
      });
    }
  }, [candlestickData, volumeData]);

  // Main Price & SMA & Volume Chart
  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#9ca3af',
        fontFamily: "'Inter', sans-serif",
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.02)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.02)' },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.05)',
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.05)',
        timeVisible: true,
      },
      crosshair: {
        vertLine: { color: 'rgba(255, 255, 255, 0.12)', width: 1, style: 3 },
        horzLine: { color: 'rgba(255, 255, 255, 0.12)', width: 1, style: 3 },
      },
      width: chartContainerRef.current.clientWidth,
      height: 280,
    });
    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#22c55e',
      downColor: '#ef4444',
      borderVisible: false,
      wickUpColor: '#22c55e',
      wickDownColor: '#ef4444',
    });
    candleSeriesRef.current = candleSeries;

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.85, bottom: 0 },
    });
    volumeSeriesRef.current = volumeSeries;

    // Crosshair move subscription
    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.point || param.point.x < 0 || param.point.y < 0) {
        if (candlestickData.length > 0) {
          const latest = candlestickData[candlestickData.length - 1];
          const vol = volumeData.find(v => v.time === latest.time)?.value || 0;
          setLegend({
            open: latest.open,
            high: latest.high,
            low: latest.low,
            close: latest.close,
            volume: vol
          });
        }
        return;
      }
      const cData = param.seriesData.get(candleSeries) as any;
      const vData = param.seriesData.get(volumeSeries) as any;
      if (cData) {
        setLegend({
          open: cData.open ?? cData.value ?? 0,
          high: cData.high ?? cData.value ?? 0,
          low: cData.low ?? cData.value ?? 0,
          close: cData.close ?? cData.value ?? 0,
          volume: vData?.value ?? 0
        });
      }
    });

    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({ width: chartContainerRef.current.clientWidth });
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (chartRef.current) chartRef.current.remove();
    };
  }, []);

  // Update Main Chart Data & SMA series
  useEffect(() => {
    if (candleSeriesRef.current && candlestickData.length > 0) {
      candleSeriesRef.current.setData(candlestickData);
    }
    if (volumeSeriesRef.current && volumeData.length > 0) {
      volumeSeriesRef.current.setData(volumeData);
    }

    // Toggle SMA (20) Line Series overlay
    if (chartRef.current) {
      if (smaSeriesRef.current) {
        chartRef.current.removeSeries(smaSeriesRef.current);
        smaSeriesRef.current = null;
      }

      if (showSMA && candlestickData.length >= 20) {
        const smaSeries = chartRef.current.addSeries(LineSeries, {
          color: '#3b82f6',
          lineWidth: 1.5,
          priceLineVisible: false,
        });
        smaSeriesRef.current = smaSeries;

        const smaData = candlestickData.map((d, idx) => {
          if (idx < 19) return null;
          let sum = 0;
          for (let i = 0; i < 20; i++) {
            sum += candlestickData[idx - i].close;
          }
          return { time: d.time, value: sum / 20 };
        }).filter(Boolean) as any[];

        smaSeries.setData(smaData);
      }
    }

    if (chartRef.current && candlestickData.length > 0) {
      chartRef.current.timeScale().fitContent();
    }
  }, [candlestickData, volumeData, showSMA]);

  // RSI Sub-chart Indicator
  useEffect(() => {
    if (!showRSI || !rsiContainerRef.current || candlestickData.length < 14) {
      if (rsiChartRef.current) {
        rsiChartRef.current.remove();
        rsiChartRef.current = null;
      }
      return;
    }

    if (rsiChartRef.current) rsiChartRef.current.remove();

    const rsiChart = createChart(rsiContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#9ca3af',
        fontFamily: "'Inter', sans-serif",
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.01)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.01)' },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.05)',
      },
      timeScale: { visible: false },
      width: rsiContainerRef.current.clientWidth,
      height: 100,
    });
    rsiChartRef.current = rsiChart;

    const rsiSeries = rsiChart.addSeries(LineSeries, {
      color: '#eab308',
      lineWidth: 2,
      priceLineVisible: false,
    });

    // Simple RSI Calculation
    const calculateRSI = (data: any[], period = 14) => {
      const rsiData = [];
      let gains = 0;
      let losses = 0;
      for (let i = 1; i <= period; i++) {
        const diff = data[i].close - data[i - 1].close;
        if (diff > 0) gains += diff;
        else losses -= diff;
      }
      let avgGain = gains / period;
      let avgLoss = losses / period;
      rsiData.push({ time: data[period].time, value: avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss) });

      for (let i = period + 1; i < data.length; i++) {
        const diff = data[i].close - data[i - 1].close;
        avgGain = (avgGain * (period - 1) + (diff > 0 ? diff : 0)) / period;
        avgLoss = (avgLoss * (period - 1) + (diff < 0 ? -diff : 0)) / period;
        rsiData.push({ time: data[i].time, value: avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss) });
      }
      return rsiData;
    };

    const rsiData = calculateRSI(candlestickData);
    rsiSeries.setData(rsiData);
    rsiChart.timeScale().fitContent();

    return () => {
      if (rsiChartRef.current) {
        rsiChartRef.current.remove();
        rsiChartRef.current = null;
      }
    };
  }, [candlestickData, showRSI]);

  // MACD Sub-chart Indicator
  useEffect(() => {
    if (!showMACD || !macdContainerRef.current || candlestickData.length < 26) {
      if (macdChartRef.current) {
        macdChartRef.current.remove();
        macdChartRef.current = null;
      }
      return;
    }

    if (macdChartRef.current) macdChartRef.current.remove();

    const macdChart = createChart(macdContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#9ca3af',
        fontFamily: "'Inter', sans-serif",
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.01)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.01)' },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.05)',
      },
      timeScale: { visible: false },
      width: macdContainerRef.current.clientWidth,
      height: 100,
    });
    macdChartRef.current = macdChart;

    const macdLineSeries = macdChart.addSeries(LineSeries, {
      color: '#3b82f6',
      lineWidth: 1,
      priceLineVisible: false,
    });
    const signalLineSeries = macdChart.addSeries(LineSeries, {
      color: '#f97316',
      lineWidth: 1,
      priceLineVisible: false,
    });
    const histSeries = macdChart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
    });

    const calculateEMA = (data: number[], period: number) => {
      const k = 2 / (period + 1);
      const ema = [data[0]];
      for (let i = 1; i < data.length; i++) {
        ema.push(data[i] * k + ema[i - 1] * (1 - k));
      }
      return ema;
    };

    const calculateMACD = (data: any[]) => {
      const closes = data.map(d => d.close);
      const ema12 = calculateEMA(closes, 12);
      const ema26 = calculateEMA(closes, 26);
      
      const macdLine: any[] = [];
      const times: any[] = [];
      for (let i = 0; i < data.length; i++) {
        macdLine.push(ema12[i] - ema26[i]);
        times.push(data[i].time);
      }
      
      const signalLine = calculateEMA(macdLine, 9);
      
      const mData = [];
      const sData = [];
      const hData = [];
      
      for (let i = 26; i < data.length; i++) {
        mData.push({ time: times[i], value: macdLine[i] });
        sData.push({ time: times[i], value: signalLine[i] });
        const val = macdLine[i] - signalLine[i];
        hData.push({ 
          time: times[i], 
          value: val,
          color: val >= 0 ? 'rgba(34, 197, 94, 0.4)' : 'rgba(239, 68, 68, 0.4)'
        });
      }
      
      return { mData, sData, hData };
    };

    const { mData, sData, hData } = calculateMACD(candlestickData);
    macdLineSeries.setData(mData);
    signalLineSeries.setData(sData);
    histSeries.setData(hData);
    macdChart.timeScale().fitContent();

    return () => {
      if (macdChartRef.current) {
        macdChartRef.current.remove();
        macdChartRef.current = null;
      }
    };
  }, [candlestickData, showMACD]);

  return (
    <div style={{ position: 'relative', width: '100%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
      
      {/* Toggles overlay bar */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0 8px 8px 8px',
        borderBottom: '1px solid var(--border-color)',
        marginBottom: '4px'
      }}>
        {legend ? (
          <div className="chart-legend-row" style={{ fontSize: '0.75rem', gap: '10px', display: 'flex', alignItems: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>O: <VCoinsIcon size={10} style={{ margin: '0 1px 0 3px' }} /><span className="chart-legend-val">{legend.open.toFixed(2)}</span></span>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>H: <VCoinsIcon size={10} style={{ margin: '0 1px 0 3px', color: 'var(--color-green)' }} /><span className="chart-legend-val" style={{ color: 'var(--color-green)' }}>{legend.high.toFixed(2)}</span></span>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>L: <VCoinsIcon size={10} style={{ margin: '0 1px 0 3px', color: 'var(--color-red)' }} /><span className="chart-legend-val" style={{ color: 'var(--color-red)' }}>{legend.low.toFixed(2)}</span></span>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>C: <VCoinsIcon size={10} style={{ margin: '0 1px 0 3px', color: legend.close >= legend.open ? 'var(--color-green)' : 'var(--color-red)' }} /><span className="chart-legend-val" style={{ color: legend.close >= legend.open ? 'var(--color-green)' : 'var(--color-red)' }}>{legend.close.toFixed(2)}</span></span>
            <span>Vol: <span className="chart-legend-val">{legend.volume.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span></span>
          </div>
        ) : <div />}

        <div style={{ display: 'flex', gap: '6px' }}>
          <button 
            onClick={() => setShowSMA(!showSMA)}
            className="action-btn"
            style={{ 
              fontSize: '0.72rem', 
              padding: '3px 8px', 
              background: showSMA ? 'rgba(59, 130, 246, 0.15)' : 'rgba(255, 255, 255, 0.02)',
              borderColor: showSMA ? 'var(--color-primary)' : 'var(--border-color)',
              color: showSMA ? 'var(--color-primary)' : 'var(--text-secondary)'
            }}
          >
            SMA 20
          </button>
          <button 
            onClick={() => setShowRSI(!showRSI)}
            className="action-btn"
            style={{ 
              fontSize: '0.72rem', 
              padding: '3px 8px', 
              background: showRSI ? 'rgba(234, 179, 8, 0.15)' : 'rgba(255, 255, 255, 0.02)',
              borderColor: showRSI ? 'var(--color-gold)' : 'var(--border-color)',
              color: showRSI ? 'var(--color-gold)' : 'var(--text-secondary)'
            }}
          >
            RSI 14
          </button>
          <button 
            onClick={() => setShowMACD(!showMACD)}
            className="action-btn"
            style={{ 
              fontSize: '0.72rem', 
              padding: '3px 8px', 
              background: showMACD ? 'rgba(249, 115, 22, 0.15)' : 'rgba(255, 255, 255, 0.02)',
              borderColor: showMACD ? '#f97316' : 'var(--border-color)',
              color: showMACD ? '#f97316' : 'var(--text-secondary)'
            }}
          >
            MACD
          </button>
        </div>
      </div>

      <div ref={chartContainerRef} style={{ width: '100%', height: '280px' }} />
      
      {/* RSI chart sub-container */}
      {showRSI && (
        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '8px' }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--color-gold)', paddingLeft: '8px', marginBottom: '4px' }}>RSI (14) Indicator</div>
          <div ref={rsiContainerRef} style={{ width: '100%', height: '100px' }} />
        </div>
      )}

      {/* MACD chart sub-container */}
      {showMACD && (
        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '8px' }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#f97316', paddingLeft: '8px', marginBottom: '4px' }}>MACD (12, 26, 9) Oscillator</div>
          <div ref={macdContainerRef} style={{ width: '100%', height: '100px' }} />
        </div>
      )}
    </div>
  );
}
