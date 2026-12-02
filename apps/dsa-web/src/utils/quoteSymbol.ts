export const quoteShortcuts = [
  { code: 'QQQ', zh: 'QQQ · ETF', en: 'QQQ · ETF' },
  { code: '^IXIC', zh: '纳斯达克综合', en: 'Nasdaq Composite' },
  { code: '^NDX', zh: '纳斯达克100', en: 'Nasdaq-100' },
  { code: 'NVDA', zh: '英伟达', en: 'NVIDIA' },
] as const;

const aliases: Record<string, string> = {
  '宇树科技': '688836', '宇树科技-W': '688836', '宇树': '688836', UNITREE: '688836',
  '腾讯控股': '00700.HK', '腾讯': '00700.HK', TENCENT: '00700.HK',
  '英伟达': 'NVDA', NVIDIA: 'NVDA', '纳指': '^IXIC', '纳斯达克': '^IXIC',
  '纳斯达克综合': '^IXIC', '纳斯达克综合指数': '^IXIC', '纳指100': '^NDX',
  '纳斯达克100': '^NDX', '纳斯达克100指数': '^NDX', 'NASDAQ-100': '^NDX',
  'NASDAQ100': '^NDX', 'NASDAQ': '^IXIC', 'IXIC': '^IXIC', 'NDX': '^NDX',
};

export function resolveQuoteSymbol(value: string): string | null {
  const text = value.normalize('NFKC').trim().toUpperCase();
  const alias = Object.hasOwn(aliases, text) ? aliases[text] : null;
  if (alias) return alias;
  const symbol = text.replace(/^(NASDAQ|NYSE|AMEX|NYSEARCA|NASDAQGM|NASDAQGS|NASDAQCM):/, '');
  return /^(?:\^[A-Z0-9]{1,12}|[A-Z][A-Z0-9]{0,7}(?:[.-][A-Z0-9]{1,5})?|(?:SH|SZ|BJ)\d{6}|(?:HK)?\d{4,6}(?:\.(?:SH|SS|SZ|BJ|HK|T|TW|KS|KQ))?)$/.test(symbol) ? symbol : null;
}
