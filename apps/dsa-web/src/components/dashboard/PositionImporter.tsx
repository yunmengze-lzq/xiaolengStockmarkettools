import { useState } from 'react';
import { Link } from 'react-router-dom';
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

export function PositionImporter({ accountId, accountName, onSaved, initialMethod = 'manual' }: {
  accountId: number; accountName: string; onSaved: () => Promise<void>; initialMethod?: 'manual' | 'screenshot' | null;
}) {
  const zh = useUiLanguage().language === 'zh';
  const [method, setMethod] = useState<'manual' | 'screenshot' | null>(initialMethod);
  const [image, setImage] = useState<File | null>(null);
  const [draftReady, setDraftReady] = useState(false);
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
    if (file.size > 5 * 1024 * 1024) {
      setFailure(zh ? '截图不能超过 5 MB。' : 'Select a screenshot no larger than 5 MB.');
      return;
    }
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
      setDraftReady(true);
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
      else { setRows([newRow()]); setDraftReady(false); setImage(null); }
      if (data.inserted_count > 0) await onSaved();
    } catch (error) {
      setFailure(getParsedApiError(error).message);
    } finally { setBusy(false); }
  }

  return <form className="space-y-4" onSubmit={save}>
    <p className="text-sm text-secondary-text">{zh ? `记入「${accountName}」的期初持仓。核对后才会保存，不会发出交易订单。已有同一批持仓的账户请避免重复录入。` : `Record opening positions in ${accountName} using shares and average cost. Avoid entering existing holdings twice.`}</p>
    <div className="grid grid-cols-2 gap-2" role="group" aria-label={zh ? '录入方式' : 'Entry method'}>
      <button type="button" className={method === 'manual' ? 'btn-primary min-h-11' : 'btn-secondary min-h-11'} aria-pressed={method === 'manual'} disabled={busy} onClick={() => setMethod('manual')}>{zh ? '手工录入' : 'Manual entry'}</button>
      <button type="button" className={method === 'screenshot' ? 'btn-primary min-h-11' : 'btn-secondary min-h-11'} aria-pressed={method === 'screenshot'} disabled={busy} onClick={() => setMethod('screenshot')}>{zh ? '截图导入' : 'Import screenshot'}</button>
    </div>
    {method === null && <p className="text-sm text-secondary-text">{zh ? '有券商持仓截图就选截图导入；知道股数和每股成本也可以手工填。' : 'Import a broker screenshot or enter the shares and average cost by hand.'}</p>}
    {method === 'screenshot' && <div className="rounded-lg border border-border p-3">
      <label className="block text-sm font-medium">{zh ? '选择持仓截图' : 'Choose a holdings screenshot'}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} className="mt-2 block min-h-11 w-full min-w-0 text-sm" onChange={event => {
          setImage(event.target.files?.[0] ?? null);
          setFailure(''); setMessage('');
          event.target.value = '';
        }} />
      </label>
      {image && <p className="break-all text-xs text-secondary-text">{image.name}</p>}
      <p className="mt-2 text-xs leading-5 text-secondary-text">{zh ? '点「识别截图」才会把图片发给你配置的图片模型，可能产生模型费用。请先裁掉账号和余额。图片上限 5 MB。' : 'Only Read screenshot sends the image to your configured model and may incur fees. Crop account details and balances first. Max 5 MB.'}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={!image || busy} onClick={() => { if (image) void recognize(image); }} className="btn-primary min-h-11">{draftReady ? (zh ? '重新识别，替换草稿' : 'Read again and replace draft') : (zh ? '识别截图' : 'Read screenshot')}</button>
        <Link className="inline-flex min-h-11 items-center text-xs text-primary underline" to="/settings?category=ai_model">{zh ? '配置图片模型' : 'Configure a vision model'}</Link>
      </div>
    </div>}

    {(method === 'manual' || draftReady) && <fieldset className="min-w-0 space-y-3" disabled={busy}>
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
    </fieldset>}
    {busy && <p role="status" className="text-sm">{zh ? '正在处理…' : 'Working…'}</p>}
    {message && <p role="status" className="text-sm">{message}</p>}
    {failure && <p role="alert" className="break-words text-sm text-danger">{failure}</p>}
  </form>;
}
