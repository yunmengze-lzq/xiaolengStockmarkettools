import { useState } from 'react';
import { getParsedApiError } from '../../api/error';
import apiClient from '../../api';
import { useUiLanguage } from '../../contexts/UiLanguageContext';

const currencies = { cn: 'CNY', hk: 'HKD', us: 'USD', jp: 'JPY', kr: 'KRW', tw: 'TWD' };
type Draft = { id: number; symbol: string; market: string; currency: string; quantity: string; averageCost: string };
type Recognized = { symbol: string | null; market: string | null; currency: string | null; quantity: number | null; average_cost: number | null };
type Outcome = { inserted_count: number; duplicate_count: number; failed_count: number; errors: string[] };
let nextId = 0;
function newRow(): Draft {
  return { id: ++nextId, symbol: '', market: '', currency: '', quantity: '', averageCost: '' };
}

export function PositionImporter({ accountId, accountName, onSaved }: {
  accountId: number; accountName: string; onSaved: () => Promise<void>;
}) {
  const zh = useUiLanguage().language === 'zh';
  const [method, setMethod] = useState<'manual' | 'screenshot'>('manual');
  const [rows, setRows] = useState<Draft[]>(() => [newRow()]);
  const [date, setDate] = useState(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' }));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const field = 'mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-2 text-sm';

  function update(id: number, patch: Partial<Draft>) {
    setRows(previous => previous.map(row => row.id === id ? { ...row, ...patch } : row));
  }

  async function recognize(file: File) {
    if (busy) return;
    setFailure(''); setMessage(''); setBusy(true);
    try {
      const body = new FormData();
      body.append('file', file);
      const { data } = await apiClient.post<Recognized[]>('/api/v1/portfolio/imports/screenshot/parse', body, {
        timeout: 70000,
        headers: { 'Content-Type': undefined },
      });
      if (!data.length) {
        setFailure(zh ? '没有识别到持仓，请换一张清晰截图或手工录入。' : 'No holdings found. Try a clearer screenshot or enter them manually.');
        return;
      }
      const recognized = data.map(row => ({
        id: ++nextId, symbol: row.symbol ?? '', market: row.market ?? '', currency: row.currency ?? '',
        quantity: row.quantity == null ? '' : String(row.quantity),
        averageCost: row.average_cost == null ? '' : String(row.average_cost),
      }));
      setRows(recognized);
      setMessage(zh ? '已填入识别结果，请核对代码、股数和每股成本，补齐空项后保存。' : 'Review the populated holdings, fill missing values and save.');
    } catch (error) {
      setFailure(getParsedApiError(error).message);
    } finally { setBusy(false); }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setFailure(''); setMessage(''); setBusy(true);
    try {
      const { data } = await apiClient.post<Outcome>('/api/v1/portfolio/imports/positions', {
        account_id: accountId,
        as_of: date,
        positions: rows.map(row => ({ symbol: row.symbol.trim().toUpperCase(), market: row.market, currency: row.currency.toUpperCase(), quantity: Number(row.quantity), average_cost: Number(row.averageCost) })),
      });
      setMessage(zh ? `已保存 ${data.inserted_count} 条，重复跳过 ${data.duplicate_count} 条，失败 ${data.failed_count} 条。` : `Saved ${data.inserted_count}. Skipped ${data.duplicate_count} duplicates. Failed ${data.failed_count}.`);
      if (data.failed_count) setFailure(data.errors.join(' · '));
      else setRows([newRow()]);
      if (data.inserted_count > 0) await onSaved();
    } catch (error) {
      setFailure(getParsedApiError(error).message);
    } finally { setBusy(false); }
  }

  return <form className="space-y-4" onSubmit={save}>
    <p className="text-sm text-secondary-text">{zh ? `记入「${accountName}」的期初持仓，按股数和每股成本入账。已有同一批持仓的账户请避免重复录入。` : `Record opening positions in ${accountName} using shares and average cost. Avoid entering existing holdings twice.`}</p>
    <div className="grid grid-cols-2 gap-2" role="group" aria-label={zh ? '录入方式' : 'Entry method'}>
      <button type="button" className={method === 'manual' ? 'btn-primary min-h-11' : 'btn-secondary min-h-11'} aria-pressed={method === 'manual'} onClick={() => setMethod('manual')}>{zh ? '手工录入' : 'Manual entry'}</button>
      <button type="button" className={method === 'screenshot' ? 'btn-primary min-h-11' : 'btn-secondary min-h-11'} aria-pressed={method === 'screenshot'} onClick={() => setMethod('screenshot')}>{zh ? '截图识别' : 'Read screenshot'}</button>
    </div>
    {method === 'screenshot' && <div className="rounded-lg border border-border p-3">
      <label className="block text-sm font-medium">{zh ? '选择截图并识别（生成新草稿）' : 'Choose a screenshot to start a new draft'}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} className="mt-2 block w-full min-w-0 text-sm" onChange={event => {
          const image = event.target.files?.[0];
          event.target.value = '';
          if (image) void recognize(image);
        }} />
      </label>
      <p className="mt-2 text-xs text-secondary-text">{zh ? '会将图片发送给已配置的 Vision 模型。请先裁掉账号等隐私信息，图片上限 5 MB。' : 'Uploads the image to your configured vision model. Crop account details first. Maximum 5 MB.'}</p>
    </div>}
    <fieldset className="space-y-3" disabled={busy}>
      <label className="block text-sm">{zh ? '持仓日期' : 'As of'}<input type="date" className={field} value={date} onChange={event => setDate(event.target.value)} required /></label>
      {rows.map((row, index) => <fieldset key={row.id} className="rounded-lg border border-border p-3">
        <legend className="px-1 text-sm font-medium">{zh ? `持仓 ${index + 1}` : `Position ${index + 1}`}</legend>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs">{zh ? '代码' : 'Symbol'}<input className={field} value={row.symbol} maxLength={16} required placeholder="AAPL" onChange={e => update(row.id, { symbol: e.target.value })} /></label>
          <label className="text-xs">{zh ? '市场' : 'Market'}<select className={field} value={row.market} required onChange={e => update(row.id, { market: e.target.value, currency: currencies[e.target.value as keyof typeof currencies] ?? '' })}>
            <option value="">{zh ? '请选择' : 'Select'}</option>
            {Object.keys(currencies).map((code, i) => <option key={code} value={code}>{(zh ? ['A 股','港股','美股','日股','韩股','台股'] : ['China','Hong Kong','US','Japan','Korea','Taiwan'])[i]}</option>)}</select></label>
          <label className="text-xs">{zh ? '持仓股数' : 'Shares'}<input className={field} type="number" step="any" min="0.00000001" value={row.quantity} onChange={e => update(row.id, { quantity: e.target.value })} required /></label>
          <label className="text-xs">{zh ? '每股成本' : 'Average cost'}<input className={field} type="number" step="any" min="0.00000001" value={row.averageCost} onChange={e => update(row.id, { averageCost: e.target.value })} required /></label>
          <label className="text-xs">{zh ? '币种' : 'Currency'}<input className={field} pattern="[A-Za-z]{3}" value={row.currency} onChange={e => update(row.id, { currency: e.target.value })} required /></label>
          {rows.length > 1 && <button className="btn-secondary self-end" type="button" onClick={() => setRows(previous => previous.filter(item => item.id !== row.id))}>{zh ? '移除此行' : 'Remove row'}</button>}
        </div>
      </fieldset>)}
      <div className="grid grid-cols-2 gap-2"><button type="button" className="btn-secondary min-h-11" disabled={rows.length >= 25} onClick={() => setRows(previous => [...previous, newRow()])}>{zh ? '添加一行' : 'Add a row'}</button><button type="submit" className="btn-primary min-h-11">{zh ? '确认保存持仓' : 'Save holdings'}</button></div>
    </fieldset>
    {busy && <p role="status" className="text-sm">{zh ? '正在处理…' : 'Working…'}</p>}
    {message && <p role="status" className="text-sm">{message}</p>}
    {failure && <p role="alert" className="break-words text-sm text-danger">{failure}</p>}
  </form>;
}
