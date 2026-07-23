import {
  AdvisorReportResponseSchema,
  PlayerHistoryResponseSchema,
  PlayerNewsResponseSchema,
  type AdvisorReportResponse,
  type ComunioImportedPlayer,
  type MediaCatalogResponse,
  type PlayerHistoryResponse,
  type PlayerNewsResponse
} from "@comunio/contracts";
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { fetchApi } from "../api/client";
import { INFO_TEXTS, InfoTooltip } from "./InfoTooltip";
import { PlayerHistorySections } from "../pages/LocalPlayerPage";
import { formatMoney, formatNumber, positionLabel } from "../pages/comunio-view-model";
import { ClubBadge, clubMediaFromCatalog, PlayerAvatar, playerMediaFromCatalog } from "./MediaFallbacks";
import { playerDrawerStatuses, pointsPerMillion } from "./player-detail-drawer-view-model";

type DrawerState = { player: ComunioImportedPlayer; catalog: MediaCatalogResponse | null } | null;
type DrawerTab = "overview" | "advisor" | "history" | "news" | "reports";
type AsyncState<T> =
  | { status: "idle"; data: null; error: null }
  | { status: "loading"; data: T | null; error: null }
  | { status: "success"; data: T; error: null }
  | { status: "empty"; data: null; error: null }
  | { status: "error"; data: T | null; error: string };
const empty = <T,>(): AsyncState<T> => ({ status: "idle", data: null, error: null });
const reportCache = new Map<string, AdvisorReportResponse>();
const historyCache = new Map<string, PlayerHistoryResponse>();
const newsCache = new Map<string, PlayerNewsResponse>();
const pendingReports = new Map<string, Promise<AdvisorReportResponse>>();
const pendingHistory = new Map<string, Promise<PlayerHistoryResponse>>();
const pendingNews = new Map<string, Promise<PlayerNewsResponse>>();
const DRAWER_DEFAULT_WIDTH = 760;
const DRAWER_MIN_WIDTH = 560;
const DRAWER_MAX_WIDTH = 1050;
const DRAWER_STORAGE_KEY = "comunio.playerDrawer.width";

const statusLabels: Record<string, string> = {
  pending: "Analyse steht noch aus",
  generating: "Analyse wird erstellt",
  ready: "Analyse verfügbar",
  stale: "Analyse sollte aktualisiert werden",
  failed: "Analyse derzeit nicht verfügbar",
  insufficient_data: "Noch nicht genügend Daten",
  provider_disabled: "KI-Analyse nicht eingerichtet"
};
const recommendationLabels: Record<string, string> = {
  strong_buy: "Klarer Kaufkandidat",
  buy: "Kauf interessant",
  hold: "Halten",
  watch: "Beobachten",
  sell: "Verkauf prüfen",
  strong_sell: "Verkauf dringend prüfen",
  insufficient_data: "Noch nicht bewertbar",
  no_recommendation: "Keine Empfehlung"
};
const qualityLabels: Record<string, string> = { high: "stark", medium: "solide", low: "dünn", insufficient: "noch zu dünn" };

function cachedRequest<T>(key: string, cache: Map<string, T>, pending: Map<string, Promise<T>>, load: () => Promise<T>): Promise<T> {
  const cached = cache.get(key);
  if (cached) return Promise.resolve(cached);
  const current = pending.get(key);
  if (current) return current;
  const promise = load().then((data) => {
    cache.set(key, data);
    return data;
  }).finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}

function isHistoryEmpty(history: PlayerHistoryResponse): boolean { return history.points.length === 0; }
function isNewsEmpty(news: PlayerNewsResponse): boolean { return news.articles.length === 0; }
function historyState(data: PlayerHistoryResponse): AsyncState<PlayerHistoryResponse> { return isHistoryEmpty(data) ? { status: "empty", data: null, error: null } : { status: "success", data, error: null }; }
function newsState(data: PlayerNewsResponse): AsyncState<PlayerNewsResponse> { return isNewsEmpty(data) ? { status: "empty", data: null, error: null } : { status: "success", data, error: null }; }
function safeLabel(map: Record<string, string>, value: string | null | undefined): string { return value ? map[value] ?? value : "Noch nicht verfügbar"; }
function storedDrawerWidth(): number {
  if (typeof window === "undefined") return DRAWER_DEFAULT_WIDTH;
  const raw = Number(window.localStorage.getItem(DRAWER_STORAGE_KEY));
  if (!Number.isFinite(raw)) return DRAWER_DEFAULT_WIDTH;
  return Math.min(DRAWER_MAX_WIDTH, Math.max(DRAWER_MIN_WIDTH, raw));
}
function maxDrawerWidth(): number {
  if (typeof window === "undefined") return DRAWER_MAX_WIDTH;
  return Math.min(DRAWER_MAX_WIDTH, Math.floor(window.innerWidth * 0.92));
}

const DrawerContext = createContext<{ open: (player: ComunioImportedPlayer, catalog: MediaCatalogResponse | null) => void; close: () => void }>({ open: () => undefined, close: () => undefined });

export function PlayerDetailDrawerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DrawerState>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const open = (player: ComunioImportedPlayer, catalog: MediaCatalogResponse | null) => {
    triggerRef.current = document.activeElement as HTMLElement | null;
    setState({ player, catalog });
  };
  const close = () => {
    setState(null);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  };
  return <DrawerContext.Provider value={{ open, close }}>{children}{state && <PlayerDetailDrawer state={state} onClose={close} />}</DrawerContext.Provider>;
}

export function usePlayerDetailDrawer() { return useContext(DrawerContext); }

export function PlayerDetailTrigger({ player, catalog, label = "Spielerdetails öffnen" }: { player: ComunioImportedPlayer; catalog: MediaCatalogResponse | null; label?: string }) {
  const { open } = usePlayerDetailDrawer();
  return <button type="button" className="player-detail-trigger" onClick={() => open(player, catalog)}>{label}</button>;
}

function PlayerDetailDrawer({ state, onClose }: { state: NonNullable<DrawerState>; onClose: () => void }) {
  const panelRef = useRef<HTMLElement>(null);
  const [activeTab, setActiveTab] = useState<DrawerTab>("overview");
  const [advisor, setAdvisor] = useState<AsyncState<AdvisorReportResponse>>(empty);
  const [history, setHistory] = useState<AsyncState<PlayerHistoryResponse>>(empty);
  const [news, setNews] = useState<AsyncState<PlayerNewsResponse>>(empty);
  const [drawerWidth, setDrawerWidth] = useState(storedDrawerWidth);
  const [resizing, setResizing] = useState(false);
  const { player, catalog } = state;
  const playerUuid = player.playerUuid;
  const remotePlayerId = player.remotePlayerId;
  const assetPlayerId = remotePlayerId || player.id;
  const efficiency = pointsPerMillion(player);
  const statuses = playerDrawerStatuses(player);

  useEffect(() => {
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (typeof window !== "undefined") window.localStorage.setItem(DRAWER_STORAGE_KEY, String(drawerWidth));
  }, [drawerWidth]);

  const resizeTo = (value: number) => setDrawerWidth(Math.min(maxDrawerWidth(), Math.max(DRAWER_MIN_WIDTH, value)));
  const startResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (window.matchMedia("(max-width: 760px)").matches) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setResizing(true);
    const startX = event.clientX;
    const startWidth = drawerWidth;
    const onMove = (move: globalThis.PointerEvent) => resizeTo(startWidth + startX - move.clientX);
    const onEnd = () => {
      setResizing(false);
      document.body.classList.remove("player-drawer-resizing");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
    };
    document.body.classList.add("player-drawer-resizing");
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
  };

  useEffect(() => {
    setActiveTab("overview");
    setAdvisor(reportCache.has(playerUuid) ? { status: "success", data: reportCache.get(playerUuid)!, error: null } : empty());
    setHistory(historyCache.has(playerUuid) ? historyState(historyCache.get(playerUuid)!) : empty());
    setNews(newsCache.has(playerUuid) ? newsState(newsCache.get(playerUuid)!) : empty());
  }, [playerUuid]);

  useEffect(() => {
    if (activeTab !== "advisor" && activeTab !== "reports") return;
    const cached = reportCache.get(playerUuid);
    if (cached) { setAdvisor({ status: "success", data: cached, error: null }); return; }
    setAdvisor((current) => current.status === "idle" ? { status: "loading", data: current.data, error: null } : current);
    let active = true;
    void cachedRequest(playerUuid, reportCache, pendingReports, () => fetchApi(`/me/comunio/reports/players/${encodeURIComponent(playerUuid)}`, AdvisorReportResponseSchema))
      .then((data) => { if (active) setAdvisor({ status: "success", data, error: null }); })
      .catch((error: unknown) => { if (active) setAdvisor((current) => ({ status: "error", data: current.data, error: error instanceof Error ? error.message : "Advisor-Bericht konnte nicht geladen werden." })); });
    return () => { active = false; };
  }, [activeTab, playerUuid]);

  useEffect(() => {
    if (activeTab !== "history") return;
    const cached = historyCache.get(playerUuid);
    if (cached) { setHistory(historyState(cached)); return; }
    setHistory((current) => current.status === "idle" ? { status: "loading", data: current.data, error: null } : current);
    let active = true;
    void cachedRequest(playerUuid, historyCache, pendingHistory, () => fetchApi(`/me/comunio/history/players/${encodeURIComponent(playerUuid)}?limit=400`, PlayerHistoryResponseSchema))
      .then((data) => { if (active) setHistory(historyState(data)); })
      .catch((error: unknown) => { if (active) setHistory((current) => ({ status: "error", data: current.data, error: error instanceof Error ? error.message : "Historie konnte nicht geladen werden." })); });
    return () => { active = false; };
  }, [activeTab, playerUuid]);

  useEffect(() => {
    if (activeTab !== "news") return;
    const cached = newsCache.get(playerUuid);
    if (cached) { setNews(newsState(cached)); return; }
    setNews((current) => current.status === "idle" ? { status: "loading", data: current.data, error: null } : current);
    let active = true;
    void cachedRequest(playerUuid, newsCache, pendingNews, () => fetchApi(`/me/comunio/news/players/${encodeURIComponent(playerUuid)}`, PlayerNewsResponseSchema))
      .then((data) => { if (active) setNews(newsState(data)); })
      .catch((error: unknown) => { if (active) setNews((current) => ({ status: "error", data: current.data, error: error instanceof Error ? error.message : "News konnten nicht geladen werden." })); });
    return () => { active = false; };
  }, [activeTab, playerUuid]);

  return <div className="player-drawer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className={resizing ? "player-drawer player-drawer--resizing" : "player-drawer"} style={{ "--player-drawer-current-width": `${drawerWidth}px` } as CSSProperties} ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="player-drawer-title">
      <button type="button" className="player-drawer-resize" aria-label="Player Drawer Breite ändern" aria-orientation="vertical" aria-valuemin={DRAWER_MIN_WIDTH} aria-valuemax={maxDrawerWidth()} aria-valuenow={drawerWidth} onPointerDown={startResize} onDoubleClick={() => resizeTo(DRAWER_DEFAULT_WIDTH)} onKeyDown={(event) => { if (event.key === "ArrowLeft") { event.preventDefault(); resizeTo(drawerWidth + 40); } if (event.key === "ArrowRight") { event.preventDefault(); resizeTo(drawerWidth - 40); } if (event.key === "Home") { event.preventDefault(); resizeTo(DRAWER_MIN_WIDTH); } if (event.key === "End") { event.preventDefault(); resizeTo(DRAWER_DEFAULT_WIDTH); } }} />
      <button type="button" className="player-drawer-close" onClick={onClose} aria-label="Spielerdetails schließen">×</button>
      <header className="player-drawer-header">
        <PlayerAvatar playerId={assetPlayerId} name={player.name} position={player.position} size="large" media={playerMediaFromCatalog(catalog, assetPlayerId)} allowedDomains={catalog?.allowedDomains} />
        <ClubBadge clubId={player.clubId} clubName={player.clubName} size="large" media={clubMediaFromCatalog(catalog, player.clubId, player.clubName)} allowedDomains={catalog?.allowedDomains} />
        <div>
          <h2 id="player-drawer-title">{player.name}</h2>
          <p>{positionLabel(player.position)} · {player.clubName ?? "Verein unbekannt"}</p>
          <small>{remotePlayerId ? "Comunio-Spieler erkannt" : "Lokale Spielerakte"}</small>
        </div>
      </header>
      <div className="player-drawer-tabs" role="tablist" aria-label="Spielerakte">
        {([["overview", "Übersicht"], ["advisor", "Advisor"], ["history", "Historie"], ["news", "News"], ["reports", "Berichte"]] as const).map(([id, label]) => <button type="button" role="tab" id={`player-drawer-tab-${id}`} aria-controls={`player-drawer-panel-${id}`} aria-selected={activeTab === id} className={activeTab === id ? "player-drawer-tab player-drawer-tab--active" : "player-drawer-tab"} onClick={() => setActiveTab(id)} key={id}>{label}</button>)}
      </div>
      {activeTab === "overview" && <OverviewTab player={player} statuses={statuses} efficiency={efficiency} advisor={advisor.data} />}
      {activeTab === "advisor" && <AdvisorTab state={advisor} />}
      {activeTab === "history" && <HistoryTab state={history} />}
      {activeTab === "news" && <NewsTab state={news} />}
      {activeTab === "reports" && <ReportsTab state={advisor} />}
    </aside>
  </div>;
}

function OverviewTab({ player, statuses, efficiency, advisor }: { player: ComunioImportedPlayer; statuses: ReturnType<typeof playerDrawerStatuses>; efficiency: number | null; advisor: AdvisorReportResponse | null }) {
  return <div id="player-drawer-panel-overview" role="tabpanel" aria-labelledby="player-drawer-tab-overview">
    <section className="player-drawer-section" aria-labelledby="player-drawer-finance"><h3 id="player-drawer-finance">Finanzen</h3><div className="player-drawer-stat-grid"><div className="player-drawer-stat player-drawer-stat--primary"><span>Marktwert</span><strong>{formatMoney(player.marketValue)}</strong></div>{player.recommendedPrice !== null && <div className="player-drawer-stat"><span><InfoTooltip label="Empfohlener Marktwert" text={INFO_TEXTS.recommendedMarketValue} /></span><strong>{formatMoney(player.recommendedPrice)}</strong></div>}</div></section>
    <section className="player-drawer-section" aria-labelledby="player-drawer-performance"><h3 id="player-drawer-performance">Leistung</h3><div className="player-drawer-stat-grid"><div className="player-drawer-stat"><span>Gesamtpunkte</span><strong>{formatNumber(player.points)}</strong></div>{player.matchdayPoints !== null && <div className="player-drawer-stat"><span>Spieltags-punkte</span><strong>{formatNumber(player.matchdayPoints)}</strong></div>}{player.averagePoints !== null && <div className="player-drawer-stat"><span>Durchschnitt</span><strong>{formatNumber(player.averagePoints)}</strong></div>}{player.lastPoints !== null && <div className="player-drawer-stat"><span>Letzter Spieltag</span><strong>{formatNumber(player.lastPoints)}</strong></div>}{player.livePoints !== null && <div className="player-drawer-stat"><span>Live-Punkte</span><strong>{formatNumber(player.livePoints)}</strong></div>}{efficiency !== null && <div className="player-drawer-stat"><span>Punkte pro Mio.</span><strong>{new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 }).format(efficiency)}</strong></div>}</div></section>
    {advisor && <section className="player-drawer-section" aria-labelledby="player-drawer-quick-advisor"><h3 id="player-drawer-quick-advisor">Advisor kurz</h3><div className="player-drawer-report-card"><strong>{safeLabel(recommendationLabels, advisor.report.recommendation)}</strong><p>{advisor.report.summary}</p><small><InfoTooltip label="Datenlage" text={INFO_TEXTS.Datenlage} />: {safeLabel(qualityLabels, advisor.report.dataQuality.level)} · {advisor.report.dataQuality.score}/100</small></div></section>}
    <section className="player-drawer-section" aria-labelledby="player-drawer-status"><h3 id="player-drawer-status">Status</h3><div className="player-drawer-badges">{statuses.length > 0 ? statuses.map((status) => <span className={`player-drawer-badge player-drawer-badge--${status.tone}`} key={status.label}>{status.label}</span>) : <span className="muted">Keine Statusangabe</span>}</div>{player.statusInfo && <p className="player-drawer-status-info">{player.statusInfo}</p>}</section>
  </div>;
}

function AdvisorTab({ state }: { state: AsyncState<AdvisorReportResponse> }) {
  if (state.status === "loading" || state.status === "idle") return <DrawerStateMessage title="Advisor" message="Advisor-Bericht wird geladen." />;
  if (state.status === "error") return <DrawerStateMessage title="Advisor" message={state.error ?? "Advisor-Bericht konnte nicht geladen werden."} error />;
  if (!state.data) return <DrawerStateMessage title="Advisor" message="Noch kein Advisor-Bericht vorhanden." />;
  const report = state.data.report;
  return <section id="player-drawer-panel-advisor" className="player-drawer-section" role="tabpanel" aria-labelledby="player-drawer-tab-advisor">
    <div className="player-drawer-report-hero"><span>{safeLabel(statusLabels, report.status)}</span><h3>{safeLabel(recommendationLabels, report.recommendation)}</h3><p>{report.summary}</p><small><InfoTooltip label="Aussagekraft" text={INFO_TEXTS.Aussagekraft} />: {safeLabel(qualityLabels, report.recommendationConfidence)} · <InfoTooltip label="Datenlage" text={INFO_TEXTS.Datenlage} />: {safeLabel(qualityLabels, report.dataQuality.level)} ({report.dataQuality.score}/100)</small></div>
    <div className="player-drawer-two-col"><ReportList title="Warum diese Einschätzung?" values={report.recommendationReasons} empty="Noch keine belastbaren Gründe." /><ReportList title="Positive Faktoren" values={report.opportunities} empty="Keine belegten positiven Faktoren." /><ReportList title="Risiken" values={report.risks} empty="Keine belegten Risiken." /><ReportList title="Fehlende Informationen" values={report.missingData} empty="Keine wesentlichen Informationen fehlen." /></div>
    <div className="player-drawer-assessments"><p><strong><InfoTooltip label="Form" text={INFO_TEXTS.Form} />:</strong> {report.formAssessment}</p><p><strong><InfoTooltip label="Marktwerttrend" text={INFO_TEXTS.Marktwerttrend} />:</strong> {report.marketValueAssessment}</p><p><strong><InfoTooltip label="Punkteentwicklung" text={INFO_TEXTS.Punkteentwicklung} />:</strong> {report.pointsAssessment}</p><p><strong><InfoTooltip label="Verfügbarkeit" text={INFO_TEXTS.Verfügbarkeit} />:</strong> {report.availabilityAssessment}</p><p><strong><InfoTooltip label="Kurzfristige Einschätzung" text={INFO_TEXTS.Kurzfristig} />:</strong> {report.shortTermOutlook}</p><p><strong><InfoTooltip label="Langfristige Einschätzung" text={INFO_TEXTS.Langfristig} />:</strong> {report.longTermOutlook}</p></div>
  </section>;
}

function HistoryTab({ state }: { state: AsyncState<PlayerHistoryResponse> }) {
  if (state.status === "loading" || state.status === "idle") return <DrawerStateMessage title="Historie" message="Historie wird geladen." />;
  if (state.status === "error") return <DrawerStateMessage title="Historie" message={state.error ?? "Historie konnte nicht geladen werden."} error />;
  if (!state.data) return <DrawerStateMessage title="Historie" message="Keine Historie vorhanden." />;
  return <div id="player-drawer-panel-history" role="tabpanel" aria-labelledby="player-drawer-tab-history"><PlayerHistorySections history={state.data} /></div>;
}

function NewsTab({ state }: { state: AsyncState<PlayerNewsResponse> }) {
  if (state.status === "loading" || state.status === "idle") return <DrawerStateMessage title="News" message="News werden geladen." />;
  if (state.status === "error") return <DrawerStateMessage title="News" message={state.error ?? "News konnten nicht geladen werden."} error />;
  if (!state.data) return <DrawerStateMessage title="News" message="Keine Nachrichten vorhanden." />;
  const articles = state.data.articles;
  return <section id="player-drawer-panel-news" className="player-drawer-section" role="tabpanel" aria-labelledby="player-drawer-tab-news"><h3>Nachrichten</h3>{articles.length === 0 && <p className="empty-state">Keine Nachrichten für diesen Spieler gespeichert.</p>}<div className="news-card-list">{articles.map((article) => <article className="news-card" key={article.id}><span className="card-kicker">{article.sourceName} · {article.confirmationLevel === "confirmed" ? "bestätigt" : article.confirmationLevel === "reported" ? "berichtet" : article.confirmationLevel === "rumor" ? "Gerücht" : "unklar"}</span><h4>{article.title}</h4>{article.summarySnippet && <p>{article.summarySnippet}</p>}<a href={article.articleUrl} target="_blank" rel="noopener noreferrer">Original öffnen</a></article>)}</div></section>;
}

function ReportsTab({ state }: { state: AsyncState<AdvisorReportResponse> }) {
  if (state.status === "loading" || state.status === "idle") return <DrawerStateMessage title="Berichte" message="Berichtsstatus wird geladen." />;
  if (state.status === "error") return <DrawerStateMessage title="Berichte" message={state.error ?? "Bericht konnte nicht geladen werden."} error />;
  if (!state.data) return <DrawerStateMessage title="Berichte" message="Kein Bericht vorhanden." />;
  const report = state.data.report;
  return <section id="player-drawer-panel-reports" className="player-drawer-section" role="tabpanel" aria-labelledby="player-drawer-tab-reports"><h3><InfoTooltip label="Gespeicherte KI-Analyse" text={INFO_TEXTS.GespeicherteAnalyse} /></h3><dl className="profile-facts"><div><dt>Status</dt><dd>{safeLabel(statusLabels, report.status)}</dd></div><div><dt><InfoTooltip label="Gültig bis" text={INFO_TEXTS.GueltigBis} /></dt><dd>{report.validUntil ? new Date(report.validUntil).toLocaleString("de-DE") : "Noch nicht verfügbar"}</dd></div><div><dt>Erstellt am</dt><dd>{report.generatedAt ? new Date(report.generatedAt).toLocaleString("de-DE") : "Noch nicht erstellt"}</dd></div><div><dt><InfoTooltip label="Quellen" text={INFO_TEXTS.Quellen} /></dt><dd>{report.sourceCount}</dd></div><div><dt><InfoTooltip label="Datenlage" text={INFO_TEXTS.Datenlage} /></dt><dd>{safeLabel(qualityLabels, report.dataQuality.level)} · {report.dataQuality.score}/100</dd></div></dl><ReportList title="Berücksichtigte Beobachtungen" values={report.dataQuality.factors} empty="Noch keine Beobachtungen verfügbar." /><details className="technical-details"><summary>Technische Details</summary><dl className="profile-facts"><div><dt>Modell</dt><dd>{report.model ?? "nicht eingerichtet"}</dd></div><div><dt>Interner Status</dt><dd>{report.status}</dd></div><div><dt>Fingerprint</dt><dd>{report.inputFingerprint ? `${report.inputFingerprint.slice(0, 12)}…` : "nicht verfügbar"}</dd></div></dl></details></section>;
}

function ReportList({ title, values, empty: emptyText }: { title: string; values: string[]; empty: string }) {
  return <div className="player-drawer-report-card"><strong>{title}</strong>{values.length > 0 ? <ul>{values.map((value) => <li key={value}>{value}</li>)}</ul> : <p className="muted">{emptyText}</p>}</div>;
}

function DrawerStateMessage({ title, message, error = false }: { title: string; message: string; error?: boolean }) {
  return <section className={error ? "player-drawer-empty-tab player-drawer-empty-tab--error" : "player-drawer-empty-tab"} role="tabpanel"><h3>{title}</h3><p>{message}</p></section>;
}
