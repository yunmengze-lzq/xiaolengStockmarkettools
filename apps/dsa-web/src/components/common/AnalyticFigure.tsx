import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useUiLanguage } from '../../contexts/UiLanguageContext';

type Observation = { label: string; value: number; time?: number };
type Props = {
  title: string;
  scope: string;
  unit: string;
  rows: Observation[];
  timeline?: boolean;
  showTable?: boolean;
};

export default function AnalyticFigure({ title, scope, unit, rows, timeline, showTable = true }: Props) {
  const { language } = useUiLanguage();
  const zh = language === 'zh';
  const data = rows.filter(row => Number.isFinite(row.value) && (!timeline || Number.isFinite(row.time)));
  if (timeline) data.sort((a, b) => a.time! - b.time!);
  if (!data.length) return null;
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const compact = new Intl.NumberFormat(language, { notation: 'compact', maximumFractionDigits: 1 });
  const axis = { fontSize: 11, fill: 'currentColor' };
  const color = 'hsl(var(--primary))';
  const date = new Intl.DateTimeFormat(language, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const tooltip = <Tooltip contentStyle={{ backgroundColor: 'var(--color-card)', borderRadius: 8 }} formatter={value => [number.format(Number(value)), unit]} labelFormatter={v => timeline ? date.format(Number(v)) : v} />;
  return <figure className="my-3 min-w-0 rounded-2xl border border-border bg-card p-4 text-secondary-text sm:p-5">
    <figcaption><h3 className="font-semibold text-foreground">{title}</h3><p className="mt-1 text-xs leading-5">{scope}</p></figcaption>
    <div className="mt-4 min-w-0" style={{ height: timeline ? 210 : Math.max(130, data.length * 30 + 35) }}>
      <ResponsiveContainer width="100%" height="100%">
        {timeline ? <LineChart data={data} margin={{ top: 8, right: 20, left: 0, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke="currentColor" opacity={0.15} />
          <XAxis type="number" dataKey="time" domain={['dataMin', 'dataMax']} tickFormatter={v => date.format(v)} minTickGap={35} tick={axis} />
          <YAxis tickFormatter={v => compact.format(v)} tick={axis} width={50} />
          {tooltip}<Line dataKey="value" stroke={color} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        </LineChart> : <BarChart layout="vertical" data={data} margin={{ right: 16 }}>
          <CartesianGrid horizontal={false} stroke="currentColor" opacity={0.15} />
          <XAxis type="number" tick={axis} tickFormatter={v => compact.format(v)} />
          <YAxis type="category" dataKey="label" tick={axis} width={100} interval={0} tickFormatter={v => String(v).length > 14 ? String(v).slice(0, 13) + '…' : v} />
          {tooltip}<ReferenceLine x={0} stroke="currentColor" /><Bar dataKey="value" fill={color} barSize={12} isAnimationActive={false} />
        </BarChart>}
      </ResponsiveContainer>
    </div>
    {showTable && <details className="border-t border-border pt-2 text-xs"><summary className="cursor-pointer py-2">{zh ? '查看图表数据' : 'Chart data'} · {data.length}</summary>
      <div className="max-h-72 overflow-auto"><table className="w-full text-left tabular-nums"><thead><tr><th className="py-2">{timeline ? (zh ? '时间' : 'Time') : (zh ? '项目' : 'Category')}</th><th className="text-right">{unit}</th></tr></thead>
        <tbody>{data.map((row, index) => <tr key={index} className="border-t border-border"><td className="py-2">{row.label}</td><td className="text-right">{number.format(row.value)}</td></tr>)}</tbody></table></div>
    </details>}
  </figure>;
}
