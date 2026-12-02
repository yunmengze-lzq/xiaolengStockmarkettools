import { resolveQuoteSymbol } from '../utils/quoteSymbol';
import { MacroWorkspace } from '../components/dashboard/MacroWorkspace';
import { PriceWorkspace } from './StockPricePage';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, Bookmark, ChartCandlestick, FileText, Globe2, History, MessageSquareText, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getParsedApiError, type ParsedApiError } from '../api/error';
import { analysisApi, DuplicateTaskError } from '../api/analysis';
import { historyApi } from '../api/history';
import { agentApi, type SkillInfo } from '../api/agent';
import { systemConfigApi } from '../api/systemConfig';
import { ApiErrorAlert, Button, Drawer, InlineAlert } from '../components/common';
import { DashboardStateBlock } from '../components/dashboard';
import { StockAutocomplete } from '../components/StockAutocomplete';
import { ReportArchive } from '../components/history/ReportArchive';
import { StockHistoryTrendDrawer } from '../components/history';
import { ReportMarkdownDrawer } from '../components/report/ReportMarkdownDrawer';
import { MarketReviewReportView } from '../components/report/MarketReviewReportView';
import { MarketReviewOptions } from '../components/market-review/MarketReviewOptions';
import { MarketReviewRegionSelector } from '../components/market-review/MarketReviewRegionSelector';
import { ReportSummary } from '../components/report/ReportSummary';
import { RunFlowPanel } from '../components/run-flow';
import { TaskPanel } from '../components/tasks';
import {
  HomeStockWorkspace,
  type HomeWatchlistRow,
  type HomeWorkspaceTab,
  type WatchlistAnalyzeMode,
} from '../components/watchlist/HomeStockWorkspace';
import { isWatchlistRowPendingAnalysis } from '../components/watchlist/watchlistRowState';
import { useDashboardLifecycle, useHomeDashboardState } from '../hooks';
import { useWatchlist } from '../hooks/useWatchlist';
import { useUiLanguage } from '../contexts/UiLanguageContext';
import type { SetupStatusResponse } from '../types/systemConfig';
import { normalizeReportLanguage } from '../utils/reportLanguage';
import type {
  AnalyzeAsyncResponse,
  HistoryItem,
  MarketReviewPayload,
  MarketReviewApproach,
  MarketReviewIndicator,
  MarketReviewRegion,
  StockBarItem,
  TaskInfo,
} from '../types/analysis';
import type { RunFlowSnapshotSource } from '../types/runFlow';
import { getTodayInShanghai } from '../utils/format';
import { useStockIndex } from '../hooks/useStockIndex';
import { resolveRegisteredIndexCanonical, toAssetAwareCodeKey, type AssetAwareAssetType } from '../utils/stockCode';

type MarketReviewNotice = {
  variant: 'success' | 'warning' | 'danger';
  title: string;
  message: string;
} | null;

type RunFlowDrawerState =
  | { open: false }
  | { open: true; source: RunFlowSnapshotSource; title: string };

type StockAnalysisNavigationState = {
  stockCode?: string;
  stockName?: string;
  autoAnalyze?: boolean;
  selectionSource?: string;
  skills?: string[];
};

const DUPLICATE_BANNER_AUTO_DISMISS_MS = 5000;
const BATCH_ANALYSIS_CHUNK_SIZE = 50;
const TODAY_ANALYSIS_PAGE_SIZE = 100;
const WATCHLIST_HISTORY_LOOKUP_CONCURRENCY = 4;
const TASK_PANEL_COLLAPSED_STORAGE_KEY = 'dsa.home.taskPanelCollapsed';
const SERVER_LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;

type BatchAnalyzeStatus = {
  variant: 'success' | 'warning' | 'danger';
  message: string;
} | null;

type WatchlistHistoryLookupState = {
  signature: string;
  settledKeys: Set<string>;
  failedKeys: Set<string>;
};

type WatchlistHistoryLookupResult = {
  code: string;
  item: HistoryItem | null;
  failed: boolean;
};

async function lookupWatchlistHistory(
  codes: string[],
  isCanceled: () => boolean,
  signal: AbortSignal,
): Promise<WatchlistHistoryLookupResult[]> {
  const results: Array<WatchlistHistoryLookupResult | undefined> = new Array(codes.length);
  let nextIndex = 0;

  const runWorker = async () => {
    while (!isCanceled()) {
      const index = nextIndex;
      if (index >= codes.length) {
        return;
      }
      nextIndex += 1;
      const code = codes[index];
      try {
        const response = await historyApi.getList(
          { stockCode: code, limit: 1 },
          { signal },
        );
        results[index] = { code, item: response.items[0] ?? null, failed: false };
      } catch {
        results[index] = { code, item: null, failed: true };
      }
    }
  };

  const workerCount = Math.min(WATCHLIST_HISTORY_LOOKUP_CONCURRENCY, codes.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results.filter((entry): entry is WatchlistHistoryLookupResult => entry !== undefined);
}

function getShanghaiDateKey(value?: string | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  const normalized = SERVER_LOCAL_DATE_TIME_PATTERN.test(trimmed)
    ? `${trimmed.replace(' ', 'T')}+08:00`
    : trimmed;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(date);
}

function getShanghaiTimeValue(value?: string | null): number {
  if (!value) return 0;
  const trimmed = value.trim();
  const normalized = SERVER_LOCAL_DATE_TIME_PATTERN.test(trimmed)
    ? `${trimmed.replace(' ', 'T')}+08:00`
    : trimmed;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function shiftDateKey(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function getStockCodeKey(code?: string | null, assetType?: AssetAwareAssetType | null): string {
  // Direct delegation: `toAssetAwareCodeKey` already treats unknown/stock codes
  // with the existing stock normalization, so no extra branching is needed.
  return toAssetAwareCodeKey(code, assetType);
}

function chunkStockCodes(codes: string[]): string[][] {
  const chunks: string[][] = [];
  for (let index = 0; index < codes.length; index += BATCH_ANALYSIS_CHUNK_SIZE) {
    chunks.push(codes.slice(index, index + BATCH_ANALYSIS_CHUNK_SIZE));
  }
  return chunks;
}

function readTaskPanelCollapsedPreference(): boolean | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const rawValue = window.sessionStorage.getItem(TASK_PANEL_COLLAPSED_STORAGE_KEY);
    if (rawValue === 'true') return true;
    if (rawValue === 'false') return false;
    return null;
  } catch {
    return null;
  }
}

function writeTaskPanelCollapsedPreference(collapsed: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(TASK_PANEL_COLLAPSED_STORAGE_KEY, String(collapsed));
  } catch {
    // Session storage is best-effort; keep the in-memory toggle state working.
  }
}

function countBatchAccepted(result: AnalyzeAsyncResponse): { accepted: number; duplicates: number; rejected: number } {
  if ('accepted' in result) {
    return {
      accepted: result.accepted.length,
      duplicates: result.duplicates.length,
      rejected: result.rejected?.length ?? 0,
    };
  }
  return { accepted: 1, duplicates: 0, rejected: 0 };
}

function toStockBarItemFromHistoryItem(item: HistoryItem): StockBarItem {
  return {
    id: item.id,
    stockCode: item.stockCode,
    stockName: item.stockName,
    reportType: item.reportType,
    sentimentScore: item.sentimentScore,
    operationAdvice: item.operationAdvice,
    action: item.action ?? null,
    actionLabel: item.actionLabel ?? null,
    analysisCount: 0,
    lastAnalysisTime: item.createdAt,
    modelUsed: item.modelUsed,
    marketPhaseSummary: item.marketPhaseSummary ?? null,
    assetType: item.assetType,
  };
}

async function getTodayAnalysisItems(dateKey: string): Promise<StockBarItem[]> {
  const items: StockBarItem[] = [];
  let loadedRecordCount = 0;
  let page = 1;

  while (true) {
    const response = await historyApi.getList({
      // History dates are filtered in the server's local timezone. Query the
      // adjacent dates too, then apply the exact Shanghai-day filter below.
      startDate: shiftDateKey(dateKey, -1),
      endDate: shiftDateKey(dateKey, 1),
      page,
      limit: TODAY_ANALYSIS_PAGE_SIZE,
    });

    loadedRecordCount += response.items.length;
    for (const item of response.items) {
      if (item.stockCode === 'MARKET' || item.reportType === 'market_review') {
        continue;
      }
      items.push(toStockBarItemFromHistoryItem(item));
    }

    if (
      response.items.length === 0
      || response.items.length < TODAY_ANALYSIS_PAGE_SIZE
      || loadedRecordCount >= response.total
    ) {
      break;
    }

    page += 1;
  }

  return items;
}

const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { language: uiLanguage, t } = useUiLanguage();
  const {
    index: stockIndexItems,
    fallback: isStockIndexFallback,
    loaded: isStockIndexLoaded,
  } = useStockIndex();
  // Registry is "ready" once loaded — or once an explicit fallback happened
  // (load failure), which keeps the existing fail-open stock semantics.
  const isStockIndexReady = isStockIndexLoaded || isStockIndexFallback;

  // PR #2312: raw watchlist strings carry no asset type — only an exact
  // canonical/display/alias hit on a loaded ``assetType=index`` registry row
  // buckets the code as an index; anything else keeps the legacy stock
  // normalization (fail-open). Backend-tagged items/tasks/reports never touch
  // the registry — they use their explicit asset type directly.
  const getWatchlistCodeIdentity = useCallback(
    (code: string | null | undefined): { key: string; assetType: AssetAwareAssetType } => {
      const trimmed = (code ?? '').trim();
      if (!trimmed) {
        return { key: '', assetType: 'stock' };
      }
      const indexCanonical = resolveRegisteredIndexCanonical(stockIndexItems, trimmed);
      if (indexCanonical) {
        return { key: indexCanonical, assetType: 'index' };
      }
      return { key: getStockCodeKey(trimmed, 'stock'), assetType: 'stock' };
    },
    [stockIndexItems],
  );

  const getWatchlistCodeKey = useCallback(
    (code: string | null | undefined): string => getWatchlistCodeIdentity(code).key,
    [getWatchlistCodeIdentity],
  );

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [marketHistoryOpen, setMarketHistoryOpen] = useState(false);
  const [isSubmittingMarketReview, setIsSubmittingMarketReview] = useState(false);
  const [marketReviewNotice, setMarketReviewNotice] = useState<MarketReviewNotice>(null);
  const [marketReviewError, setMarketReviewError] = useState<ParsedApiError | null>(null);
  const [marketReviewReport, setMarketReviewReport] = useState<string | null>(null);
  const [marketReviewPayload, setMarketReviewPayload] = useState<MarketReviewPayload | null>(null);
  const [marketReviewApproach, setMarketReviewApproach] = useState<MarketReviewApproach>('balanced');
  const [marketReviewIndicators, setMarketReviewIndicators] = useState<MarketReviewIndicator[]>(['breadth', 'sectors', 'news']);
  const [marketReviewRegionOverride, setMarketReviewRegionOverride] = useState<MarketReviewRegion[] | undefined>();
  const [analysisSkills, setAnalysisSkills] = useState<SkillInfo[]>([]);
  const [selectedStrategyId, setSelectedStrategyId] = useState('');
  const [runFlowDrawer, setRunFlowDrawer] = useState<RunFlowDrawerState>({ open: false });
  const [duplicateBannerVisible, setDuplicateBannerVisible] = useState(false);
  const [sidebarWorkspaceTab, setSidebarWorkspaceTab] = useState<HomeWorkspaceTab>('watchlist');
  const homeParams = new URLSearchParams(location.search);
  const actionMode = homeParams.get('workspace') === 'market' ? 'market' : 'stock';
  const analysisView = homeParams.get('view') === 'analysis';
  const linkedSymbol = resolveQuoteSymbol(homeParams.get('symbol') ?? '');
  const [quoteInputError, setQuoteInputError] = useState(false);
  const [editingAnalysis, setEditingAnalysis] = useState(false);
  useEffect(() => setEditingAnalysis(false), [location.search]);
  const changeQuoteSymbol = (value: string) => {
    const symbol = resolveQuoteSymbol(value);
    setQuoteInputError(!symbol);
    if (!symbol) return;
    setQuery('');
    navigate(`/?symbol=${encodeURIComponent(symbol)}`);
  };
  const [isTaskPanelCollapsed, setIsTaskPanelCollapsed] = useState<boolean>(() => (
    readTaskPanelCollapsedPreference() ?? false
  ));
  const [isBatchAnalyzingWatchlist, setIsBatchAnalyzingWatchlist] = useState(false);
  const [batchAnalyzeStatus, setBatchAnalyzeStatus] = useState<BatchAnalyzeStatus>(null);
  const [watchlistHistoryItemsByCode, setWatchlistHistoryItemsByCode] = useState<Map<string, StockBarItem>>(new Map());
  const [watchlistHistoryLookupState, setWatchlistHistoryLookupState] = useState<WatchlistHistoryLookupState>({
    signature: '',
    settledKeys: new Set(),
    failedKeys: new Set(),
  });
  const [watchlistHistoryRetryVersion, setWatchlistHistoryRetryVersion] = useState(0);
  const [todayHistoryItems, setTodayHistoryItems] = useState<StockBarItem[]>([]);
  const [isLoadingTodayAnalysisItems, setIsLoadingTodayAnalysisItems] = useState(false);
  const [todayAnalysisLoadFailed, setTodayAnalysisLoadFailed] = useState(false);
  const [todayAnalysisRefreshVersion, setTodayAnalysisRefreshVersion] = useState(0);
  const [isStockBarInitialLoadSettled, setIsStockBarInitialLoadSettled] = useState(false);
  const [completedTaskRefreshPendingCounts, setCompletedTaskRefreshPendingCounts] = useState<Map<string, number>>(
    new Map(),
  );
  const duplicateBannerTimer = useRef<number | null>(null);
  const marketPollGeneration = useRef(0);
  const marketReviewPollTimer = useRef<number | null>(null);
  const stockBarLoadStartedRef = useRef(false);
  const taskPanelPreferenceSettledRef = useRef(readTaskPanelCollapsedPreference() !== null);
  const dashboardScrollRef = useRef<HTMLElement | null>(null);
  const stopMarketReviewPolling = useCallback(() => {
    marketPollGeneration.current += 1;
    if (marketReviewPollTimer.current !== null) {
      window.clearTimeout(marketReviewPollTimer.current);
      marketReviewPollTimer.current = null;
    }
  }, []);

  const scrollMarketReviewFeedbackIntoView = useCallback(() => {
    const scrollContainer = dashboardScrollRef.current;
    if (!scrollContainer) {
      return;
    }

    const behavior = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'instant' : 'smooth';
    if (typeof scrollContainer.scrollIntoView === 'function') {
      scrollContainer.scrollIntoView({ block: 'start', behavior });
      return;
    }

    if (typeof scrollContainer.scrollTo === 'function') {
      scrollContainer.scrollTo({ top: 0, behavior });
      return;
    }

    scrollContainer.scrollTop = 0;
  }, []);

  useEffect(() => stopMarketReviewPolling, [stopMarketReviewPolling]);
  const [setupStatus, setSetupStatus] = useState<SetupStatusResponse | null>(null);

  const {
    query,
    inputError,
    duplicateError,
    error,
    isAnalyzing,
    selectedReport,
    isLoadingReport,
    isHistoryTrendOpen,
    marketReviewHistoryItems,
    stockHistoryItems,
    stockHistoryTotal,
    stockHistoryHasMore,
    isLoadingStockHistory,
    isLoadingMoreStockHistory,
    stockHistoryError,
    stockHistoryFilters,
    activeTasks,
    markdownDrawerOpen,
    setQuery,
    clearError,
    loadInitialHistory,
    refreshHistory,
    refreshHistoryForCompletedTask,
    loadMarketReviewHistory,
    refreshMarketReviewHistory,
    selectHistoryItem,
    submitAnalysis,
    notify,
    setNotify,
    syncTaskCreated,
    syncTaskUpdated,
    syncTaskFailed,
    refreshActiveTasks,
    removeTask,
    openMarkdownDrawer,
    closeMarkdownDrawer,
    openHistoryTrend,
    closeHistoryTrend,
    setStockHistoryRange,
    loadMoreStockHistory,
    stockBarItems,
    isLoadingStockBar,
    stockBarRefreshFailed,
    loadStockBar,
    refreshStockBar,
  } = useHomeDashboardState();

  const clearDuplicateBannerTimer = useCallback(() => {
    if (duplicateBannerTimer.current !== null) {
      window.clearTimeout(duplicateBannerTimer.current);
      duplicateBannerTimer.current = null;
    }
  }, []);

  const dismissDuplicateBanner = useCallback(() => {
    clearDuplicateBannerTimer();
    setDuplicateBannerVisible(false);
  }, [clearDuplicateBannerTimer]);

  useEffect(() => {
    if (!duplicateError) {
      clearDuplicateBannerTimer();
      setDuplicateBannerVisible(false);
      return undefined;
    }

    setDuplicateBannerVisible(true);
    clearDuplicateBannerTimer();
    duplicateBannerTimer.current = window.setTimeout(() => {
      duplicateBannerTimer.current = null;
      setDuplicateBannerVisible(false);
    }, DUPLICATE_BANNER_AUTO_DISMISS_MS);

    return clearDuplicateBannerTimer;
  }, [clearDuplicateBannerTimer, duplicateError]);

  useEffect(() => {
    if (taskPanelPreferenceSettledRef.current || activeTasks.length === 0) {
      return;
    }
    const nextCollapsed = activeTasks.length > 1;
    setIsTaskPanelCollapsed(nextCollapsed);
    writeTaskPanelCollapsedPreference(nextCollapsed);
    taskPanelPreferenceSettledRef.current = true;
  }, [activeTasks.length]);

  const handleTaskPanelCollapsedChange = useCallback((collapsed: boolean) => {
    setIsTaskPanelCollapsed(collapsed);
    taskPanelPreferenceSettledRef.current = true;
    writeTaskPanelCollapsedPreference(collapsed);
  }, []);

  useEffect(() => {
    document.title = t('home.pageTitle');
  }, [t]);

  useEffect(() => {
    if (!analysisView) return;
    let active = true;
    systemConfigApi.getSetupStatus()
      .then((status) => {
        if (active) {
          setSetupStatus(status);
        }
      })
      .catch(() => {
        if (active) {
          setSetupStatus(null);
        }
      });

    return () => {
      active = false;
    };
  }, [analysisView]);

  useEffect(() => {
    if (!analysisView) return;
    let active = true;
    agentApi.getSkills()
      .then((response) => {
        if (active) {
          setAnalysisSkills(response.skills);
        }
      })
      .catch(() => {
        if (active) {
          setAnalysisSkills([]);
        }
      });

    return () => {
      active = false;
    };
  }, [analysisView]);

  useEffect(() => {
    if (selectedStrategyId && !analysisSkills.some((skill) => skill.id === selectedStrategyId)) {
      setSelectedStrategyId('');
    }
  }, [analysisSkills, selectedStrategyId]);

  const reportLanguage = normalizeReportLanguage(selectedReport?.meta.reportLanguage);
  const liveMarketReviewLanguage = normalizeReportLanguage(marketReviewPayload?.language);
  const isMarketReviewHistoryReport = selectedReport?.meta.reportType === 'market_review';
  const isHistoryTrendUnavailable = !selectedReport || !selectedReport.meta.stockCode;

  const hasLiveMarketResult = actionMode === 'market' && Boolean(marketReviewReport || marketReviewPayload);
  const reportMatchesWorkspace = Boolean(selectedReport && (actionMode === 'market') === isMarketReviewHistoryReport);

  useEffect(() => {
    if (!isHistoryTrendUnavailable || !isHistoryTrendOpen) {
      return;
    }
    closeHistoryTrend();
  }, [closeHistoryTrend, isHistoryTrendOpen, isHistoryTrendUnavailable]);

  const selectedAnalysisSkills = useMemo(
    () => (selectedStrategyId ? [selectedStrategyId] : undefined),
    [selectedStrategyId],
  );
  const strategyOptions = useMemo(
    () => [
      { id: '', name: t('home.defaultStrategyName'), description: t('home.defaultStrategyDescription') },
      ...analysisSkills.map((skill) => ({
        id: skill.id,
        name: skill.name,
        description: skill.description,
      })),
    ],
    [analysisSkills, t],
  );
  const setupNeedsAction = setupStatus ? !setupStatus.isComplete : false;
  const setupMissingLabels = useMemo(() => {
    if (!setupStatus) {
      return '';
    }
    const requiredNeedsAction = setupStatus.checks
      .filter((check) => check.required && check.status === 'needs_action')
      .map((check) => check.title);
    return requiredNeedsAction.slice(0, 3).join(uiLanguage === 'en' ? ', ' : '、');
  }, [setupStatus, uiLanguage]);

  const handleCompletedTaskDataRefreshStarted = useCallback((task: TaskInfo) => {
    if (task.reportType === 'market_review') {
      return;
    }
    const key = getStockCodeKey(task.stockCode, task.assetType);
    if (!key) {
      return;
    }
    setCompletedTaskRefreshPendingCounts((current) => {
      const next = new Map(current);
      next.set(key, (next.get(key) ?? 0) + 1);
      return next;
    });
  }, []);

  const handleCompletedTaskDataRefreshed = useCallback((task: TaskInfo) => {
    if (task.reportType === 'market_review') {
      return;
    }
    const key = getStockCodeKey(task.stockCode, task.assetType);
    if (key) {
      setCompletedTaskRefreshPendingCounts((current) => {
        const pendingCount = current.get(key) ?? 0;
        if (pendingCount === 0) {
          return current;
        }
        const next = new Map(current);
        if (pendingCount === 1) {
          next.delete(key);
        } else {
          next.set(key, pendingCount - 1);
        }
        return next;
      });
    }
    setTodayAnalysisRefreshVersion((version) => version + 1);
  }, []);

  const handleDashboardDataRefresh = useCallback(() => {
    setTodayAnalysisRefreshVersion((version) => version + 1);
  }, []);

  const analysisSymbolRef = useRef<string | null>(null);
  useEffect(() => {
    analysisSymbolRef.current = analysisView && actionMode === 'stock' ? linkedSymbol : null;
  }, [actionMode, analysisView, linkedSymbol]);

  const refreshCompletedAnalysis = useCallback((task: TaskInfo) => {
    const taskKey = getStockCodeKey(task.stockCode, task.assetType);
    return refreshHistoryForCompletedTask(task, () => Boolean(
      analysisSymbolRef.current && getStockCodeKey(analysisSymbolRef.current, task.assetType) === taskKey,
    ));
  }, [refreshHistoryForCompletedTask]);

  useDashboardLifecycle({
    loadInitialHistory,
    refreshHistory,
    refreshHistoryForCompletedTask: refreshCompletedAnalysis,
    loadMarketReviewHistory,
    refreshMarketReviewHistory,
    loadStockBar,
    refreshStockBar,
    syncTaskCreated,
    syncTaskUpdated,
    syncTaskFailed,
    refreshActiveTasks,
    removeTask,
    onDashboardDataRefresh: handleDashboardDataRefresh,
    onCompletedTaskDataRefreshStarted: handleCompletedTaskDataRefreshStarted,
    onCompletedTaskDataRefreshed: handleCompletedTaskDataRefreshed,
  });

  useEffect(() => {
    if (isLoadingStockBar) {
      stockBarLoadStartedRef.current = true;
      return;
    }
    if (stockBarLoadStartedRef.current || stockBarItems.length > 0) {
      setIsStockBarInitialLoadSettled(true);
    }
  }, [isLoadingStockBar, stockBarItems.length]);

  const watchlistState = useWatchlist();
  const refreshWatchlist = watchlistState.refresh;
  const watchlistCodesByNormalized = useMemo(() => {
    const codesByNormalized = new Map<string, string>();
    for (const code of watchlistState.watchlistCodes) {
      const key = getWatchlistCodeKey(code);
      if (!key || key === 'MARKET' || codesByNormalized.has(key)) {
        continue;
      }
      codesByNormalized.set(key, code);
    }
    return Array.from(codesByNormalized.entries());
  }, [getWatchlistCodeKey, watchlistState.watchlistCodes]);

  const stockBarItemByCode = useMemo(() => {
    const itemsByCode = new Map<string, StockBarItem>();
    for (const item of stockBarItems) {
      if (item.stockCode === 'MARKET') {
        continue;
      }
      const key = getStockCodeKey(item.stockCode, item.assetType);
      if (key) {
        itemsByCode.set(key, item);
      }
    }
    return itemsByCode;
  }, [stockBarItems]);

  // Watchlist identity resolution must never run while the stock index registry
  // is still loading: a raw index string (`sh000016`) would transiently fall
  // into the stock bucket and cross-link with the same-code stock. The lookup
  // stays off until the registry is loaded (or an explicit fallback happened),
  // at which point the existing fail-open semantics apply.
  const canLookupWatchlistHistory = isStockIndexReady && !isLoadingStockBar && isStockBarInitialLoadSettled;

  const watchlistMissingHistoryEntries = useMemo(
    () => (
      canLookupWatchlistHistory
        ? watchlistCodesByNormalized.filter(([key]) => !stockBarItemByCode.has(key))
        : []
    ),
    [canLookupWatchlistHistory, stockBarItemByCode, watchlistCodesByNormalized],
  );

  const watchlistMissingHistorySignature = useMemo(
    () => watchlistMissingHistoryEntries.map(([key]) => key).join('\n'),
    [watchlistMissingHistoryEntries],
  );

  useEffect(() => {
    if (!canLookupWatchlistHistory) {
      setWatchlistHistoryItemsByCode(new Map());
      setWatchlistHistoryLookupState({ signature: '', settledKeys: new Set(), failedKeys: new Set() });
      return undefined;
    }

    const missingCodes = watchlistMissingHistoryEntries.map(([, code]) => code);
    const missingKeys = watchlistMissingHistoryEntries.map(([key]) => key);
    const currentSignature = watchlistMissingHistorySignature;

    if (missingCodes.length === 0) {
      setWatchlistHistoryItemsByCode(new Map());
      setWatchlistHistoryLookupState({ signature: '', settledKeys: new Set(), failedKeys: new Set() });
      return;
    }

    let isCanceled = false;
    const abortController = new AbortController();
    setWatchlistHistoryLookupState({ signature: currentSignature, settledKeys: new Set(), failedKeys: new Set() });
    void (async () => {
      try {
        const results = await lookupWatchlistHistory(
          missingCodes,
          () => isCanceled,
          abortController.signal,
        );

        if (isCanceled) {
          return;
        }

        const next = new Map<string, StockBarItem>();
        const failedKeys = new Set<string>();
        for (const entry of results) {
          const key = getWatchlistCodeKey(entry.code);
          if (!key) {
            continue;
          }
          if (entry.failed) {
            failedKeys.add(key);
            continue;
          }
          if (entry.item) {
            next.set(key, toStockBarItemFromHistoryItem(entry.item));
          }
        }
        setWatchlistHistoryItemsByCode(next);
        setWatchlistHistoryLookupState({
          signature: currentSignature,
          settledKeys: new Set(missingKeys),
          failedKeys,
        });
      } catch {
        if (!isCanceled) {
          setWatchlistHistoryItemsByCode(new Map());
          setWatchlistHistoryLookupState({
            signature: currentSignature,
            settledKeys: new Set(missingKeys),
            failedKeys: new Set(missingKeys),
          });
        }
      }
    })();

    return () => {
      isCanceled = true;
      abortController.abort();
    };
  }, [canLookupWatchlistHistory, getWatchlistCodeKey, watchlistHistoryRetryVersion, watchlistMissingHistoryEntries, watchlistMissingHistorySignature]);

  const clearMarketReviewState = useCallback(() => {
    stopMarketReviewPolling();
    setMarketReviewReport(null);
    setMarketReviewPayload(null);
    setMarketReviewNotice(null);
    setMarketReviewError(null);
  }, [stopMarketReviewPolling]);

  const handleHistoryItemClick = useCallback((recordId: number) => {
    clearMarketReviewState();
    const stock = stockBarItems.find(row => row.id === recordId && row.stockCode !== 'MARKET');
    navigate(marketReviewHistoryItems.some(row => row.id === recordId)
      ? '/?workspace=market&view=analysis'
      : stock ? `/?view=analysis&symbol=${encodeURIComponent(stock.stockCode)}` : '/?view=analysis');
    void selectHistoryItem(recordId);
    setSidebarOpen(false);
  }, [clearMarketReviewState, selectHistoryItem, marketReviewHistoryItems, stockBarItems, navigate]);

  const openArchivedReport = (report: HistoryItem) => {
    clearMarketReviewState();
    setMarketHistoryOpen(false);
    setSidebarOpen(false);
    if (report.reportType === 'market_review' || report.stockCode === 'MARKET') {
      navigate('/?workspace=market&view=analysis');
    } else {
      navigate(`/?view=analysis&symbol=${encodeURIComponent(report.stockCode)}`);
    }
    void selectHistoryItem(report.id);
  };

  const handleRefreshWatchlist = useCallback(async () => {
    await Promise.all([
      refreshWatchlist(),
      refreshStockBar(),
    ]);
    setWatchlistHistoryRetryVersion((version) => version + 1);
  }, [refreshStockBar, refreshWatchlist]);

  const [isDeletingStock, setIsDeletingStock] = useState(false);
  const handleDeleteStock = useCallback(async (stockCode: string) => {
    if (isDeletingStock) return;
    setIsDeletingStock(true);
    try {
      await historyApi.deleteByCode(stockCode);
      await refreshStockBar();
      await refreshHistory(true);
      if (stockCode === 'MARKET') {
        await refreshMarketReviewHistory(false);
      }
    } catch {
      // error silently ignored
    } finally {
      setIsDeletingStock(false);
    }
  }, [isDeletingStock, refreshMarketReviewHistory, refreshStockBar, refreshHistory]);

  const handleSubmitAnalysis = useCallback(
    (
      stockCode?: string,
      stockName?: string,
      selectionSource?: 'manual' | 'autocomplete' | 'import' | 'image',
      analysisSkills?: string[],
    ) => {
      void submitAnalysis({
        stockCode,
        stockName,
        originalQuery: query,
        selectionSource: selectionSource ?? 'manual',
        skills: analysisSkills ?? selectedAnalysisSkills,
      });
    },
    [query, selectedAnalysisSkills, submitAnalysis],
  );

  useEffect(() => {
    const state = location.state as StockAnalysisNavigationState | null;
    const stockCode = typeof state?.stockCode === 'string' ? state.stockCode.trim() : '';
    if (!stockCode) {
      return;
    }
    const stockName = typeof state?.stockName === 'string' ? state.stockName.trim() : '';
    setQuery('');
    const nextParams = new URLSearchParams(location.search);
    nextParams.set('symbol', stockCode);
    if (state?.autoAnalyze) nextParams.set('view', 'analysis');
    navigate({ pathname: location.pathname, search: nextParams.toString() }, { replace: true, state: null });
    if (state?.autoAnalyze) {
      handleSubmitAnalysis(stockCode, stockName || undefined, 'import', state.skills);
    }
  }, [handleSubmitAnalysis, location.pathname, location.search, location.state, navigate, setQuery]);

  const handleAskFollowUp = useCallback(() => {
    if (selectedReport?.meta.id === undefined || selectedReport.meta.reportType === 'market_review') {
      return;
    }

    const code = selectedReport.meta.stockCode;
    const name = selectedReport.meta.stockName;
    const rid = selectedReport.meta.id;
    navigate(`/chat?stock=${encodeURIComponent(code)}&name=${encodeURIComponent(name)}&recordId=${rid}`);
  }, [navigate, selectedReport]);

  const handleReanalyze = useCallback(() => {
    if (!selectedReport || selectedReport.meta.reportType === 'market_review') {
      return;
    }

    void submitAnalysis({
      stockCode: selectedReport.meta.stockCode,
      stockName: selectedReport.meta.stockName,
      originalQuery: selectedReport.meta.stockCode,
      selectionSource: 'manual',
      forceRefresh: true,
      skills: selectedAnalysisSkills,
    });
  }, [selectedAnalysisSkills, selectedReport, submitAnalysis]);

  const openTaskRunFlow = useCallback((task: TaskInfo) => {
    const stock = task.stockName || task.stockCode || task.taskId;
    setRunFlowDrawer({
      open: true,
      source: { type: 'task', taskId: task.taskId },
      title: t('runFlow.taskDrawerTitle', { stock }),
    });
  }, [t]);

  const openHistoryRunFlow = useCallback((recordId: number) => {
    const meta = selectedReport?.meta.id === recordId ? selectedReport.meta : null;
    const stock = meta?.stockName || meta?.stockCode || String(recordId);
    setRunFlowDrawer({
      open: true,
      source: { type: 'history', recordId },
      title: t('runFlow.historyDrawerTitle', { stock }),
    });
  }, [selectedReport, t]);

  const closeRunFlowDrawer = useCallback(() => {
    setRunFlowDrawer({ open: false });
  }, []);

  const pollMarketReviewStatus = useCallback(
    async (taskId: string) => {
      stopMarketReviewPolling();

      const generation = marketPollGeneration.current;
      const maxAttempts = 120;
      const intervalMs = 2000;
      let attempts = 0;

      const poll = async (): Promise<boolean> => {
        if (attempts >= maxAttempts) {
          stopMarketReviewPolling();

          setMarketReviewNotice({
            variant: 'danger',
            title: t('home.marketReviewTimeout'),
            message: t('home.marketReviewTimeoutMessage'),
          });
          scrollMarketReviewFeedbackIntoView();
          return false;
        }

        attempts += 1;

        try {
          const status = await analysisApi.getStatus(taskId);
          if (generation !== marketPollGeneration.current) return false;
          if (status.status === 'pending' || status.status === 'processing') {

            const progress = typeof status.progress === 'number'
              ? `${status.progress}%`
              : t('home.progressActive');
            setMarketReviewNotice({
              variant: 'warning',
              title: t('home.marketReviewInProgress'),
              message: status.region
                ? t('home.taskStatusWithRegion', { status: status.status, progress, region: status.region })
                : t('home.taskStatus', { status: status.status, progress }),
            });
            return true;
          }

          if (status.status === 'completed') {
            stopMarketReviewPolling();
            const marketReviewText = typeof status.marketReviewReport === 'string'
              ? status.marketReviewReport
              : '';
            const hasResult = Boolean(marketReviewText.trim() || status.marketReviewPayload);
            if (hasResult) {
              setMarketReviewReport(marketReviewText.trim() || null);
              setMarketReviewPayload(status.marketReviewPayload ?? null);
            }
            setMarketReviewNotice({
              variant: hasResult ? 'success' : 'warning',
              title: t('home.marketReviewCompleted'),
              message: hasResult ? t('home.marketReviewCompletedWithReport') : t('home.marketReviewCompletedWithoutReport'),
            });
            setMarketReviewError(null);
            await refreshMarketReviewHistory(true);
            scrollMarketReviewFeedbackIntoView();
            return false;
          }

          if (status.status === 'failed') {
            stopMarketReviewPolling();

            setMarketReviewError(
              getParsedApiError({
                response: {
                  status: 500,
                  data: {
                    error: 'market_review_failed',
                    message: status.error || t('home.marketReviewFailed'),
                  },
                },
              }),
            );
            setMarketReviewNotice(null);
            scrollMarketReviewFeedbackIntoView();
            return false;
          }

          stopMarketReviewPolling();

          setMarketReviewNotice({
            variant: 'danger',
            title: t('home.marketReviewUnknownStatus'),
            message: t('home.unknownTaskStatus', { status: status.status }),
          });
          scrollMarketReviewFeedbackIntoView();
          return false;
        } catch (err: unknown) {
          if (generation !== marketPollGeneration.current) return false;
          const parsed = getParsedApiError(err);
          if (attempts >= maxAttempts) {
            stopMarketReviewPolling();

            setMarketReviewError(parsed);
            setMarketReviewNotice(null);
            scrollMarketReviewFeedbackIntoView();
            return false;
          }
          return true;
        }

        return true;
      };

      const next = async () => {
        if (generation !== marketPollGeneration.current) return;
        if (await poll() && generation === marketPollGeneration.current) {
          marketReviewPollTimer.current = window.setTimeout(() => void next(), intervalMs);
        }
      };
      await next();
    },
    [refreshMarketReviewHistory, scrollMarketReviewFeedbackIntoView, stopMarketReviewPolling, t],
  );

  const handleTriggerMarketReview = useCallback(async () => {
    stopMarketReviewPolling();
    setIsSubmittingMarketReview(true);
    setMarketReviewNotice(null);
    setMarketReviewError(null);
    scrollMarketReviewFeedbackIntoView();
    try {
      const result = await analysisApi.triggerMarketReview({
        sendNotification: notify,
        regions: marketReviewRegionOverride,
        approach: marketReviewApproach,
        indicators: marketReviewIndicators,
      });
      setMarketReviewNotice({
        variant: 'success',
        title: t('home.marketReviewSubmitted'),
        message: t('home.marketReviewSubmittedWithRegion', {
          message: result.message,
          region: result.region,
        }),
      });
      scrollMarketReviewFeedbackIntoView();

      if (result.taskId) {
        await pollMarketReviewStatus(result.taskId);
      }
    } catch (err: unknown) {
      setMarketReviewError(getParsedApiError(err));
      setMarketReviewNotice(null);
      scrollMarketReviewFeedbackIntoView();
    } finally {
      setIsSubmittingMarketReview(false);
    }
  }, [marketReviewApproach, marketReviewIndicators, marketReviewRegionOverride, notify, pollMarketReviewStatus, scrollMarketReviewFeedbackIntoView, stopMarketReviewPolling, t]);

  const todayDateKey = getTodayInShanghai();
  useEffect(() => {
    if (sidebarWorkspaceTab !== 'today') {
      return undefined;
    }

    let active = true;
    setIsLoadingTodayAnalysisItems(true);
    setTodayAnalysisLoadFailed(false);
    void getTodayAnalysisItems(todayDateKey)
      .then((items) => {
        if (active) {
          setTodayHistoryItems(items);
          setTodayAnalysisLoadFailed(false);
        }
      })
      .catch(() => {
        if (active) {
          setTodayHistoryItems([]);
          setTodayAnalysisLoadFailed(true);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingTodayAnalysisItems(false);
        }
      });

    return () => {
      active = false;
    };
  }, [sidebarWorkspaceTab, todayAnalysisRefreshVersion, todayDateKey]);

  const activeTaskByCode = useMemo(() => {
    const tasksByCode = new Map<string, TaskInfo>();
    for (const task of activeTasks) {
      if (!['pending', 'processing', 'cancel_requested'].includes(task.status)) {
        continue;
      }
      if (task.reportType === 'market_review') {
        continue;
      }
      const key = getStockCodeKey(task.stockCode, task.assetType);
      if (key) {
        tasksByCode.set(key, task);
      }
    }
    return tasksByCode;
  }, [activeTasks]);

  const watchlistRows = useMemo<HomeWatchlistRow[]>(() => (
    watchlistState.watchlistCodes.map((code) => {
      const identity = getWatchlistCodeIdentity(code);
      const key = identity.key;
      const latestItemCandidate = key
        ? stockBarItemByCode.get(key) ?? watchlistHistoryItemsByCode.get(key)
        : undefined;
      const isMissingFromStockBar = Boolean(key && !stockBarItemByCode.has(key));
      const hasPendingHistoryLookup = Boolean(
        isMissingFromStockBar
        && (
          !canLookupWatchlistHistory
          ||
          watchlistHistoryLookupState.signature !== watchlistMissingHistorySignature
          || !watchlistHistoryLookupState.settledKeys.has(key)
        ),
      );
      const hasFailedHistoryLookup = Boolean(
        isMissingFromStockBar
        && canLookupWatchlistHistory
        && watchlistHistoryLookupState.signature === watchlistMissingHistorySignature
        && watchlistHistoryLookupState.failedKeys.has(key)
      );
      const isTodayStatusLoading = Boolean(
        isLoadingStockBar
        || hasPendingHistoryLookup
        || (key && completedTaskRefreshPendingCounts.has(key))
      );
      const isTodayStatusUnknown = Boolean(
        hasFailedHistoryLookup
        || (stockBarRefreshFailed && !hasPendingHistoryLookup)
      );
      const latestItem = isTodayStatusLoading || isTodayStatusUnknown
        ? undefined
        : latestItemCandidate;
      return {
        code,
        assetType: identity.assetType,
        // Registry-derived canonical identity: lets the workspace match a
        // canonical selected report against an alias-form raw watchlist row
        // (e.g. `000016.SH` -> identityKey `sh000016`) without re-parsing.
        identityKey: identity.key,
        latestItem,
        analyzedToday: !isTodayStatusLoading && !isTodayStatusUnknown && getShanghaiDateKey(latestItem?.lastAnalysisTime) === todayDateKey,
        isTodayStatusLoading,
        isTodayStatusUnknown,
        activeTask: key ? activeTaskByCode.get(key) : undefined,
      };
    })
  ), [
    activeTaskByCode,
    canLookupWatchlistHistory,
    completedTaskRefreshPendingCounts,
    isLoadingStockBar,
    stockBarRefreshFailed,
    getWatchlistCodeIdentity,
    stockBarItemByCode,
    todayDateKey,
    watchlistHistoryItemsByCode,
    watchlistHistoryLookupState,
    watchlistMissingHistorySignature,
    watchlistState.watchlistCodes,
  ]);

  const watchlistAnalyzedTodayCount = useMemo(
    () => watchlistRows.filter((row) => row.analyzedToday).length,
    [watchlistRows],
  );

  const pendingWatchlistCodes = useMemo(
    () => watchlistRows
      .filter(isWatchlistRowPendingAnalysis)
      .map((row) => row.code),
    [watchlistRows],
  );

  const watchlistTodayStatusBlocked = useMemo(
    () => watchlistRows.some((row) => row.isTodayStatusLoading || row.isTodayStatusUnknown),
    [watchlistRows],
  );

  const todayAnalysisItems = useMemo(() => {
    const itemsById = new Map<number, StockBarItem>();
    const addItem = (item: StockBarItem) => {
      if (item.stockCode === 'MARKET' || item.reportType === 'market_review') {
        return;
      }
      if (getShanghaiDateKey(item.lastAnalysisTime) !== todayDateKey) {
        return;
      }
      itemsById.set(item.id, item);
    };

    for (const item of todayHistoryItems) {
      addItem(item);
    }

    return Array.from(itemsById.values())
      .sort((left, right) => {
        const leftScore = typeof left.sentimentScore === 'number' ? left.sentimentScore : -1;
        const rightScore = typeof right.sentimentScore === 'number' ? right.sentimentScore : -1;
        if (rightScore !== leftScore) {
          return rightScore - leftScore;
        }
        const leftTime = getShanghaiTimeValue(left.lastAnalysisTime);
        const rightTime = getShanghaiTimeValue(right.lastAnalysisTime);
        return rightTime - leftTime;
      });
  }, [todayDateKey, todayHistoryItems]);

  const handleAnalyzeWatchlist = useCallback(async (mode: WatchlistAnalyzeMode) => {
    // The workspace button is disabled while the registry loads, but keep this
    // guard at the action boundary so no alternate caller can dedupe an index
    // alias with a same-code stock using the temporary fail-open key.
    if (!isStockIndexReady) {
      return;
    }
    if (mode === 'pending' && watchlistTodayStatusBlocked) {
      setBatchAnalyzeStatus({
        variant: 'warning',
        message: t('watchlist.pendingStatusUnavailable'),
      });
      return;
    }

    const sourceCodes = mode === 'pending' ? pendingWatchlistCodes : watchlistState.watchlistCodes;
    const seen = new Set<string>();
    const targetCodes = sourceCodes.filter((code) => {
      const key = getWatchlistCodeKey(code);
      if (!key || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });

    if (targetCodes.length === 0) {
      setBatchAnalyzeStatus({
        variant: 'warning',
        message: mode === 'pending' ? t('watchlist.noPendingAnalyze') : t('watchlist.noStocksAnalyze'),
      });
      return;
    }

    setIsBatchAnalyzingWatchlist(true);
    setBatchAnalyzeStatus(null);
    let acceptedCount = 0;
    let duplicateCount = 0;
    let rejectedCount = 0;
    let rejectedReasons: string[] = [];
    let confirmedCodeCount = 0;
    let submissionError: ParsedApiError | null = null;
    try {
      for (const chunk of chunkStockCodes(targetCodes)) {
        try {
          const result = await analysisApi.analyzeAsync({
            stockCodes: chunk,
            reportType: 'detailed',
            notify,
            skills: selectedAnalysisSkills,
          });
          const counts = countBatchAccepted(result);
          acceptedCount += counts.accepted;
          duplicateCount += counts.duplicates;
          rejectedCount += counts.rejected;
          if (counts.rejected > 0 && 'rejected' in result && result.rejected) {
            rejectedReasons = rejectedReasons.concat(
              result.rejected.map((entry) => `${entry.stockCode}: ${entry.message}`),
            );
          }
          // accepted + duplicates + rejected is the server's full disposition of
          // this chunk. Rejected entries are an explicit server response (not a
          // short/partial response), so they count toward "confirmed" and must
          // not be mistaken for an incomplete response that halts later chunks.
          const confirmedInChunk = counts.accepted + counts.duplicates + counts.rejected;
          confirmedCodeCount += Math.min(confirmedInChunk, chunk.length);
          if (confirmedInChunk !== chunk.length) {
            submissionError = getParsedApiError(new Error(t('watchlist.batchIncompleteResponse', {
              confirmed: confirmedInChunk,
              requested: chunk.length,
            })));
            break;
          }
        } catch (error: unknown) {
          if (error instanceof DuplicateTaskError && chunk.length === 1) {
            duplicateCount += 1;
            confirmedCodeCount += 1;
            continue;
          }
          submissionError = getParsedApiError(error);
          break;
        }
      }

      // Reconcile even after a failed request: a timeout or disconnect may occur
      // after the server has accepted tasks, and earlier chunks may be running.
      await refreshActiveTasks();
      setSidebarWorkspaceTab('watchlist');

      if (submissionError) {
        if (acceptedCount > 0 || duplicateCount > 0 || rejectedCount > 0) {
          const partialKey = rejectedCount > 0
            ? 'watchlist.batchPartiallySubmittedWithRejected'
            : 'watchlist.batchPartiallySubmitted';
          setBatchAnalyzeStatus({
            variant: 'warning',
            message: t(partialKey, {
              accepted: acceptedCount,
              duplicates: duplicateCount,
              rejected: rejectedCount,
              unconfirmed: targetCodes.length - confirmedCodeCount,
              error: submissionError.message || t('watchlist.batchFailed'),
            }),
          });
        } else {
          setBatchAnalyzeStatus({
            variant: 'danger',
            message: submissionError.message || t('watchlist.batchFailed'),
          });
        }
        return;
      }

      if (rejectedCount > 0) {
        setBatchAnalyzeStatus({
          variant: 'warning',
          message: t('watchlist.batchSubmittedWithRejected', {
            accepted: acceptedCount,
            duplicates: duplicateCount,
            rejected: rejectedCount,
            reason: rejectedReasons[0] ?? t('watchlist.batchFailed'),
          }),
        });
        return;
      }

      setBatchAnalyzeStatus({
        variant: acceptedCount > 0 ? 'success' : 'warning',
        message: t('watchlist.batchSubmitted', {
          accepted: acceptedCount,
          duplicates: duplicateCount,
        }),
      });
    } catch (error: unknown) {
      const parsed = getParsedApiError(error);
      setBatchAnalyzeStatus({
        variant: 'danger',
        message: parsed.message || t('watchlist.batchFailed'),
      });
    } finally {
      setIsBatchAnalyzingWatchlist(false);
    }
  }, [
    getWatchlistCodeKey,
    isStockIndexReady,
    notify,
    pendingWatchlistCodes,
    refreshActiveTasks,
    selectedAnalysisSkills,
    t,
    watchlistTodayStatusBlocked,
    watchlistState.watchlistCodes,
  ]);

  const individualStockItems = useMemo(() => stockBarItems.filter(row => row.stockCode !== 'MARKET'), [stockBarItems]);

  const displayedSymbol = linkedSymbol || (analysisView && !isMarketReviewHistoryReport ? selectedReport?.meta.stockCode : undefined);
  const currentTask = analysisView && actionMode === 'stock' && displayedSymbol
    ? activeTasks.find(task => (task.status === 'pending' || task.status === 'processing')
        && getStockCodeKey(task.stockCode, task.assetType) === getStockCodeKey(displayedSymbol, task.assetType))
    : undefined;
  const showSavedReport = !hasLiveMarketResult && !isLoadingReport && Boolean(
    selectedReport && reportMatchesWorkspace && (actionMode === 'market' || selectedReport.meta.stockCode === displayedSymbol),
  );
  const showResult = analysisView && (showSavedReport || hasLiveMarketResult);
  const showAnalysisForm = analysisView && (!showResult || editingAnalysis);
  const resultKey = hasLiveMarketResult ? marketReviewReport || marketReviewPayload : showSavedReport ? selectedReport?.meta.id : null;
  useEffect(() => {
    if (!resultKey) return;
    const frame = window.requestAnimationFrame(() => {
      dashboardScrollRef.current?.scrollIntoView?.({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [resultKey]);

  const sidebarContent = (
      <div className="flex h-full min-h-0 flex-col gap-2">
        <TaskPanel
          tasks={activeTasks}
          onOpenRunFlow={openTaskRunFlow}
          collapsed={isTaskPanelCollapsed}
          onCollapsedChange={handleTaskPanelCollapsedChange}
        />
        <HomeStockWorkspace
          activeTab={sidebarWorkspaceTab}
          onTabChange={setSidebarWorkspaceTab}
          watchlistRows={watchlistRows}
          watchlistLoading={watchlistState.isLoading || !isStockIndexReady}
          watchlistActioning={watchlistState.isActioning}
          watchlistMessage={watchlistState.actionMessage}
          onAddToWatchlist={watchlistState.addToWatchlist}
          onRemoveFromWatchlist={watchlistState.removeFromWatchlist}
          onRefreshWatchlist={handleRefreshWatchlist}
          onAnalyzeWatchlist={handleAnalyzeWatchlist}
          isBatchAnalyzing={isBatchAnalyzingWatchlist}
          batchStatus={batchAnalyzeStatus}
          todayItems={todayAnalysisItems}
          isLoadingTodayItems={isLoadingTodayAnalysisItems}
          todayLoadError={todayAnalysisLoadFailed}
          watchlistAnalyzedTodayCount={watchlistAnalyzedTodayCount}
          historyItems={individualStockItems}
          isLoadingHistory={isLoadingStockBar}
          selectedStockCode={selectedReport?.meta.stockCode}
          selectedAssetType={selectedReport?.meta.assetType ?? null}
          selectedRecordId={selectedReport?.meta.id}
          onHistoryItemClick={handleHistoryItemClick}
          archive={sidebarWorkspaceTab === 'history' ? <ReportArchive market={false} onOpen={openArchivedReport} /> : undefined}
          onDeleteStock={handleDeleteStock}
          isDeleting={isDeletingStock}
          className="flex-1"
        />
      </div>
  );

  const zh = uiLanguage === 'zh';
  const marketPath = '/?workspace=market';
  const quotePath = linkedSymbol ? `/?symbol=${encodeURIComponent(linkedSymbol)}` : '/';
  const currentQuotePath = actionMode === 'market' ? marketPath : quotePath;
  const openWatchlist = () => { setSidebarWorkspaceTab('watchlist'); setSidebarOpen(true); };
  const ArchiveIcon = actionMode === 'market' ? History : Bookmark;
  const archiveLabel = actionMode === 'market' ? (zh ? '大盘历史' : 'Market history') : (zh ? '自选与报告' : 'Watchlist & reports');
  const archiveButton = (
    <button type="button" onClick={actionMode === 'market' ? () => setMarketHistoryOpen(true) : openWatchlist} className="btn-secondary text-sm">
      <span className="action-icon"><ArchiveIcon className="size-4" aria-hidden="true" /></span>
      {archiveLabel}
    </button>
  );

  return (
    <div
      data-testid="home-dashboard"
      className="flex w-full flex-col gap-4 md:flex-row md:items-start"
    >
      <div className="mx-auto flex min-w-0 w-full max-w-6xl flex-1 flex-col">
        <header className={`relative z-30 space-y-2 rounded-xl border bg-card p-3 sm:space-y-3 sm:p-5 ${analysisView && !showResult ? 'border-primary/40' : 'border-border'}`}>
          {!analysisView ? (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <h1 className="text-lg font-semibold sm:text-2xl">{actionMode === 'market' ? (zh ? '市场大盘' : 'Market overview') : (zh ? '行情工作台' : 'Market workspace')}</h1>
              {archiveButton}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <Link to={currentQuotePath} className="inline-flex min-h-11 items-center gap-2 text-sm text-secondary-text hover:text-foreground"><ArrowLeft className="h-4 w-4" />{actionMode === 'market' ? (zh ? '返回大盘' : 'Back to market overview') : (zh ? '返回行情' : 'Back to quotes')}</Link>
              {archiveButton}
              <h1 className="mt-1 flex w-full items-center gap-2 text-lg font-semibold sm:text-2xl"><Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />{showResult ? (zh ? '分析结果' : 'Analysis results') : actionMode === 'market' ? (zh ? '大盘分析' : 'Market analysis') : (zh ? '个股分析' : 'Stock analysis')}</h1>
            </div>
          )}
          {!analysisView && (
            <nav aria-label={zh ? '行情范围' : 'Market scope'} className="grid grid-cols-2 gap-1 rounded-lg bg-background p-1 sm:flex">
              {([[quotePath, 'stock', ChartCandlestick, zh ? '查行情' : 'Symbol quotes'], [marketPath, 'market', Globe2, zh ? '看大盘' : 'Market overview']] as const).map(([path, scope, Icon, label]) => (
                <Link key={scope} to={path} aria-current={actionMode === scope ? 'page' : undefined} className={`flex min-h-11 items-center justify-center gap-2 rounded-md px-2 text-sm sm:px-4 ${actionMode === scope ? 'bg-hover font-semibold text-primary' : 'text-secondary-text hover:bg-card'}`}>
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}
                </Link>
              ))}
            </nav>
          )}
          {actionMode === 'stock' && !analysisView && (
            <div className="space-y-2">
              <StockAutocomplete value={query} onChange={value => { setQuery(value); setQuoteInputError(false); }} onSubmit={changeQuoteSymbol} deferIndex submitOnButton ariaLabel={zh ? '搜索标的' : 'Search symbols'} placeholder={zh ? '股票、ETF 或指数，如 QQQ、英伟达' : 'Ticker or name, e.g. QQQ, NVIDIA'} />
              {quoteInputError && <p role="status" className="text-xs text-warning">{zh ? '请从联想列表选择标的，或输入市场代码。' : 'Choose a suggestion or enter a ticker.'}</p>}
            </div>
          )}
          {!analysisView && actionMode === 'market' && <Link to={marketPath + '&view=analysis'} className="btn-primary text-sm">
            <span className="action-icon"><Globe2 className="size-4" aria-hidden="true" /></span>{zh ? '大盘分析' : 'Market analysis'}
          </Link>}
          {showResult && (
            <button type="button" aria-expanded={editingAnalysis} onClick={() => setEditingAnalysis(value => !value)} className="btn-secondary text-sm">
              <SlidersHorizontal className="size-4 text-primary" aria-hidden="true" />
              {editingAnalysis ? (zh ? '收起设置' : 'Hide settings') : (zh ? '调整分析设置' : 'Analysis settings')}
            </button>
          )}
          {showAnalysisForm && actionMode === 'stock' && displayedSymbol && (
            <>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3">
                <p className="text-sm text-secondary-text">{zh ? '分析对象' : 'Research symbol'} <strong className="ml-1 font-mono text-foreground">{displayedSymbol}</strong></p>
                <Link to="/" className="inline-flex min-h-11 items-center text-xs text-primary underline">{zh ? '换一只' : 'Change symbol'}</Link>
              </div>
              <div className="grid min-w-0 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <label className="min-w-0 text-sm font-medium">
                  {zh ? '分析策略（Skill）' : 'Research strategy (Skill)'}
                  <select value={selectedStrategyId} onChange={event => setSelectedStrategyId(event.target.value)} disabled={isAnalyzing} className="input-surface mt-1.5 block min-h-11 w-full min-w-0 rounded-lg px-3">
                    {strategyOptions.map(option => <option key={option.id || 'default'} value={option.id}>{option.name}</option>)}
                  </select>
                </label>
                <button type="button" onClick={() => handleSubmitAnalysis(displayedSymbol)} disabled={isAnalyzing || Boolean(currentTask)} className="btn-primary text-sm">
                  <span className="action-icon"><Sparkles className="size-4" aria-hidden="true" /></span>
                  {isAnalyzing || currentTask ? t('home.analyzing') : (zh ? '开始分析' : 'Generate research report')}
                </button>
              </div>
              <p className="text-xs leading-5 text-secondary-text">{strategyOptions.find(option => option.id === selectedStrategyId)?.description}</p>
            </>
          )}
          {showAnalysisForm && actionMode === 'stock' && !displayedSymbol && (
            <Link to="/" className="inline-flex min-h-11 items-center text-sm text-primary underline">{zh ? '先搜索要分析的股票、ETF 或指数' : 'Search for a stock, ETF or index first'}</Link>
          )}
          {actionMode === 'market' && showAnalysisForm && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
              <MarketReviewRegionSelector value={marketReviewRegionOverride} disabled={isSubmittingMarketReview} onChange={setMarketReviewRegionOverride} />
              <label className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-secondary-text">
                <input type="checkbox" checked={notify} disabled={isSubmittingMarketReview} onChange={e => setNotify(e.target.checked)} className="h-4 w-4 accent-primary" />
                {t('home.notify')}
              </label>
              </div>
              <MarketReviewOptions approach={marketReviewApproach} indicators={marketReviewIndicators} disabled={isSubmittingMarketReview} onChange={(approach, indicators) => {
                setMarketReviewApproach(approach); setMarketReviewIndicators(indicators);
              }} />
              <Button type="button" variant="primary" size="md" isLoading={isSubmittingMarketReview} loadingText={t('home.submitMarketReview')} onClick={() => void handleTriggerMarketReview()} className="min-h-11 flex-1 whitespace-nowrap sm:flex-none">
                <span className="action-icon"><Globe2 className="size-4" aria-hidden="true" /></span>
                {t('home.marketReview')}
              </Button>
            </div>
          )}
        </header>

        {analysisView && (inputError || (duplicateError && duplicateBannerVisible)) ? (
          <div className="px-3 pb-2 md:px-4">
            {inputError ? (
              <InlineAlert
                variant="danger"
                title={t('home.inputInvalid')}
                message={inputError}
                className="rounded-xl px-3 py-2 text-xs shadow-none"
              />
            ) : null}
            {!inputError && duplicateError && duplicateBannerVisible ? (
              <InlineAlert
                variant="warning"
                title={t('home.duplicateTask')}
                message={duplicateError}
                action={(
                  <button
                    type="button"
                    onClick={dismissDuplicateBanner}
                    aria-label={t('common.close')}
                    className="-my-1 -mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg opacity-70 transition-colors hover:bg-warning/15 hover:opacity-100"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                className="rounded-xl px-3 py-2 text-xs shadow-none"
              />
            ) : null}
          </div>
        ) : null}

        {showAnalysisForm && setupNeedsAction ? (
          <div className="px-1 pt-2">
            <InlineAlert
              variant="warning"
              title={t('home.setupIncomplete')}
              message={
                setupMissingLabels
                  ? t('home.setupMissingWithLabels', { labels: setupMissingLabels })
                  : t('home.setupMissingGeneric')
              }
              action={(
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/settings')}
                >
                  {t('home.goSettings')}
                </Button>
              )}
              className="rounded-xl px-3 py-2 text-xs shadow-none"
            />
          </div>
        ) : null}

        <div className="mt-2 flex min-w-0 items-start gap-2 sm:mt-4 sm:gap-4">
          <Drawer isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} title={uiLanguage === 'zh' ? '自选与报告' : 'Watchlist and reports'} width="max-w-xl" contentClassName="p-2 sm:p-4">
            {sidebarOpen && sidebarContent}
          </Drawer>
          <Drawer isOpen={marketHistoryOpen} onClose={() => setMarketHistoryOpen(false)} title={zh ? '大盘历史' : 'Market history'} width="max-w-md">
            {marketHistoryOpen && <ReportArchive market onOpen={openArchivedReport}
              onDeleteMarket={marketReviewHistoryItems.length > 0 && !isDeletingStock ? async () => {
                if (window.confirm(zh ? '删除全部已保存的大盘复盘记录？' : 'Delete all saved market reviews?')) {
                  await handleDeleteStock('MARKET');
                  setMarketHistoryOpen(false);
                }
              } : undefined} />}
          </Drawer>

          <section
            ref={dashboardScrollRef}
            data-testid="home-dashboard-scroll"
            className="min-w-0 flex-1 scroll-mt-4 overflow-visible pb-4 sm:px-3 sm:pb-8"
          >
            {!analysisView && actionMode === 'stock' && displayedSymbol && (
              <section className="mb-5 space-y-2" aria-label={zh ? '个股行情' : 'Stock quotes'}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button type="button" className="min-h-11 px-2 text-sm text-secondary-text hover:text-foreground" onClick={() => navigate('/')}>{zh ? '清除当前行情' : 'Clear quote'}</button>
                  <Link to={`/?view=analysis&symbol=${encodeURIComponent(displayedSymbol)}`} className="btn-primary text-sm">
                    <span className="action-icon"><ChartCandlestick className="size-4" aria-hidden="true" /></span>{zh ? '个股分析' : 'Stock analysis'}
                  </Link>
                </div>
                <PriceWorkspace key={displayedSymbol} stockCode={displayedSymbol} embedded />
              </section>
            )}
            {!analysisView && actionMode === 'market' && <MacroWorkspace />}
            {analysisView && <>

            {currentTask && (
              <div role="status" className="mb-3 rounded-lg border border-border bg-card px-3 py-2 text-sm text-secondary-text">
                {currentTask.status === 'pending' ? (zh ? '分析已排队' : 'Analysis queued') : (zh ? '分析正在运行' : 'Analysis running')}
              </div>
            )}

            {actionMode === 'market' && marketReviewNotice ? (
              <div className="mb-3">
                <InlineAlert
                  variant={marketReviewNotice.variant}
                  title={marketReviewNotice.title}
                  message={marketReviewNotice.message}
                  className="rounded-xl px-3 py-2 text-xs shadow-none"
                />
              </div>
            ) : null}

            {actionMode === 'market' && marketReviewError ? (
              <div className="mb-3">
                <ApiErrorAlert
                  error={marketReviewError}
                  className="mb-1"
                  onDismiss={() => setMarketReviewError(null)}
                />
              </div>
            ) : null}

            {hasLiveMarketResult && (marketReviewError || marketReviewNotice?.title !== t('home.marketReviewCompleted') || marketReviewNotice?.variant !== 'success' || isSubmittingMarketReview) && <p className="mb-2 text-sm text-secondary-text">{uiLanguage === 'zh' ? '下方保留上一次有内容的报告。' : 'Showing the last available report.'}</p>}
            {hasLiveMarketResult ? (
              <MarketReviewReportView
                content={marketReviewReport ?? undefined}
                payload={marketReviewPayload}
                reportLanguage={liveMarketReviewLanguage}
                className="mb-3"
              />
            ) : null}

            {error ? (
              <ApiErrorAlert
                error={error}
                className="mb-3"
                onDismiss={clearError}
              />
            ) : null}
            {!hasLiveMarketResult && isLoadingReport ? (
              <div className="flex h-full flex-col items-center justify-center">
                <DashboardStateBlock title={t('home.loadingReport')} loading />
              </div>
            ) : showSavedReport && selectedReport ? (
              <section className="min-w-0 space-y-3" aria-label={uiLanguage === 'zh' ? '研究报告' : 'Research report'}>
                <div className={`min-w-0 space-y-3 sm:space-y-4 ${isHistoryTrendOpen ? 'max-w-6xl' : 'max-w-4xl'}`}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Button
                    variant="secondary"
                    size="lg"
                    disabled={selectedReport.meta.id === undefined}
                    onClick={openMarkdownDrawer}
                  >
                    <span className="action-icon"><FileText className="size-4" aria-hidden="true" /></span>
                    {t('home.fullReport')}
                  </Button>
                  {!isMarketReviewHistoryReport && (
                      <Button
                        variant="secondary"
                        size="lg"
                        disabled={selectedReport.meta.id === undefined}
                        onClick={handleAskFollowUp}
                      >
                        <span className="action-icon"><MessageSquareText className="size-4" aria-hidden="true" /></span>
                        {t('home.askAi')}
                      </Button>
                  )}
                  <details className="w-full sm:w-auto">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 px-2 text-sm text-secondary-text hover:text-foreground">
                      <span aria-hidden="true">+</span>{zh ? '更多操作' : 'More actions'}
                    </summary>
                    <div className="flex flex-wrap gap-1 border-l border-border pl-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={selectedReport.meta.id === undefined || isHistoryTrendUnavailable}
                    className={isHistoryTrendOpen ? 'border-primary/70 bg-primary/15 text-primary shadow-glow-cyan' : undefined}
                    onClick={() => {
                      if (isHistoryTrendOpen) {
                        closeHistoryTrend();
                        return;
                      }
                      void openHistoryTrend();
                    }}
                  >
                    <BarChart3 className="h-4 w-4" />
                    {t('home.historyTrend')}
                  </Button>
                  {!isMarketReviewHistoryReport && selectedReport.meta.stockCode ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate(`/stocks/${encodeURIComponent(selectedReport.meta.stockCode)}`)}
                    >
                      <BarChart3 className="h-4 w-4" />
                      {t('home.priceChart')}
                    </Button>
                  ) : null}
                  {!isMarketReviewHistoryReport ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isAnalyzing || Boolean(currentTask) || selectedReport.meta.id === undefined}
                        onClick={handleReanalyze}
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                        {t('home.reanalyze')}
                      </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isSubmittingMarketReview}
                      isLoading={isSubmittingMarketReview}
                      loadingText={t('home.submitMarketReview')}
                      onClick={() => void handleTriggerMarketReview()}
                    >
                      <BarChart3 className="h-4 w-4" />
                      {t('home.rerunMarketReview')}
                    </Button>
                  )}
                    </div>
                  </details>
                </div>
                {isHistoryTrendOpen ? (
                  <StockHistoryTrendDrawer
                    key={`stock-history-${selectedReport.meta.id}`}
                    report={selectedReport}
                    items={stockHistoryItems}
                    total={stockHistoryTotal}
                    hasMore={stockHistoryHasMore}
                    isLoading={isLoadingStockHistory}
                    isLoadingMore={isLoadingMoreStockHistory}
                    error={stockHistoryError}
                    filters={stockHistoryFilters}
                    onClose={closeHistoryTrend}
                    onRangeChange={(range) => void setStockHistoryRange(range)}
                    onLoadMore={() => void loadMoreStockHistory()}
                    onSelectRecord={(recordId) => void selectHistoryItem(recordId)}
                    onRetry={() => void openHistoryTrend()}
                  />
                ) : (
                  <ReportSummary
                    data={selectedReport}
                    isHistory
                    onOpenRunFlow={openHistoryRunFlow}
                    watchlist={{
                      isInWatchlist: watchlistState.isInWatchlist,
                      onToggle: watchlistState.toggleWatchlist,
                      isActioning: watchlistState.isActioning,
                      actionMessage: watchlistState.actionMessage,
                    }}
                  />
                )}
              </div></section>
            ) : null}
            </>}
          </section>
        </div>
      </div>

      {markdownDrawerOpen && selectedReport?.meta.id ? (
        <ReportMarkdownDrawer
          key={selectedReport.meta.id}
          recordId={selectedReport.meta.id}
          stockName={selectedReport.meta.stockName || ''}
          stockCode={selectedReport.meta.stockCode}
          reportLanguage={reportLanguage}
          onClose={closeMarkdownDrawer}
        />
      ) : null}

      {runFlowDrawer.open ? (
        <Drawer
          isOpen={runFlowDrawer.open}
          onClose={closeRunFlowDrawer}
          title={t('runFlow.drawerTitle')}
          width="max-w-[96vw]"
          zIndex={80}
        >
          <RunFlowPanel
            key={`${runFlowDrawer.source.type}-${runFlowDrawer.source.type === 'task' ? runFlowDrawer.source.taskId : runFlowDrawer.source.recordId}`}
            source={runFlowDrawer.source}
            title={runFlowDrawer.title}
          />
        </Drawer>
      ) : null}

    </div>
  );
};

export default HomePage;
