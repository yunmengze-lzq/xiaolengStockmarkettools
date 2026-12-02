import { useEffect, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import { CandlestickSeries, ColorType, createChart, createSeriesMarkers, HistogramSeries, LineSeries, LineStyle } from 'lightweight-charts';
import type { StockBar } from '../../api/stocks';

type Bar = StockBar & { ma: number | null; mid: number | null; upper: number | null; lower: number | null; streak: number };
type Props = { bars: Bar[]; candles: boolean; redUp: boolean; bands: boolean; maPeriod: number; nine: boolean; zh: boolean };

export function PriceTerminal({ bars, candles, redUp, bands, maPeriod, nine, zh }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const [activeDate, setActiveDate] = useState('');
  const active = bars.find(bar => bar.date === activeDate) ?? bars.at(-1);
  useEffect(() => {
    if (!host.current || !bars.length) return;
    const palette = getComputedStyle(host.current);
    const color = (token: string) => `hsl(${palette.getPropertyValue(token).trim()})`;
    const up = redUp ? '#dc4857' : '#09967c';
    const down = redUp ? '#09967c' : '#dc4857';
    const grid = color('--border');
    const chart = createChart(host.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: color('--card') }, textColor: color('--secondary-text'), attributionLogo: true },
      grid: { vertLines: { visible: false }, horzLines: { color: grid } },
      timeScale: { borderColor: grid, rightOffset: 2 },
      rightPriceScale: { borderColor: grid }, handleScroll: { vertTouchDrag: false, horzTouchDrag: true, mouseWheel: false, pressedMouseMove: true },
    });
    const plotData = bars.map(bar => ({ ...bar, time: bar.date }));
    const price = candles ? chart.addSeries(CandlestickSeries, {
      upColor: up, downColor: down, wickUpColor: up, wickDownColor: down, borderVisible: false,
    }) : chart.addSeries(LineSeries, { color: color('--primary'), lineWidth: 2 });
    price.setData(plotData.map(bar => ({ ...bar, value: bar.close })));
    if (maPeriod) {
      const line = chart.addSeries(LineSeries,{title: `MA${maPeriod}`, color:'#9b78ca',lineWidth:1,priceLineVisible:false});
      line.setData(plotData.flatMap(bar=>bar.ma == null ? [] : [{time:bar.time,value:bar.ma}]));
    }
    if (bands) {
      for (const key of ['upper', 'mid', 'lower'] as const) {
        const line = chart.addSeries(LineSeries, { color: key === 'mid' ? '#c88837' : '#668cbc', lineWidth: 1, lineStyle: key === 'mid' ? LineStyle.Solid : LineStyle.Dashed, lastValueVisible: false, priceLineVisible: false });
        line.setData(plotData.flatMap(bar => bar[key] === null ? [] : [{ time: bar.time, value: bar[key] }]));
      }
    }
    if (nine) createSeriesMarkers(price, plotData.filter(bar => Math.abs(bar.streak) === 9).map(bar => ({
      time: bar.time, position: bar.streak > 0 ? 'aboveBar' : 'belowBar', shape: 'circle', color: color('--primary'), text: bar.streak > 0 ? '↑9' : '↓9', size: 0.5,
    })));
    if (plotData.some(bar=>bar.volume != null)) {
    const volume = chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceLineVisible: false }, 1);
    volume.setData(plotData.flatMap(bar => bar.volume == null ? [] : [{ time: bar.time, value: bar.volume, color: (bar.close >= bar.open ? up : down) + '99' }]));
    chart.panes()[0].setStretchFactor(4);
    }
    chart.subscribeCrosshairMove(event => setActiveDate(typeof event.time === 'string' ? event.time : event.logical != null ? bars[Math.round(event.logical)]?.date || '' : ''));
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [bars, bands, maPeriod, candles, nine, redUp, resolvedTheme]);
  return <div>
    {active && <div className="flex flex-wrap gap-x-4 gap-y-1 px-4 pb-2 text-xs tabular-nums text-secondary-text">
      <strong>{active.date}</strong>{(zh ? ['开','高','低','收','量'] : ['O','H','L','C','Vol']).map((key,i) => <span key={key}>{key} <b className="text-foreground">{[active.open,active.high,active.low,active.close,active.volume][i]?.toLocaleString(undefined,{maximumFractionDigits:2}) ?? '—'}</b></span>)}
    </div>}
    <div ref={host} className="h-[325px] w-full sm:h-[425px]" />
    <p className="mt-1 text-right text-[10px] text-muted-text">TradingView Lightweight Charts™ · Copyright © 2025 TradingView, Inc.</p>
  </div>;
}
