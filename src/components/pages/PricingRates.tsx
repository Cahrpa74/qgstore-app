import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DollarSign,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  MapPin,
  FileText,
  Upload,
} from 'lucide-react';
import { cn } from '../../lib/utils';

interface RateOffer {
  hotel_name: string | null;
  rating: string | null;
  distance: string | null;
  con_rate: number | null;
  tbo_rate: number | null;
  travellanda_rate: number | null;
  exclusive_rate: number | null;
  regular_rate: number | null;
}

interface OfficeShow {
  id: string;
  show_name: string;
  venue: string | null;
  city_state: string | null;
  start_date: string | null;
  nights: number | null;
  pricing_status: string;
  booking_platform: string | null;
  cancellation_deadline: string | null;
  hotel_offers: RateOffer[];
}

function formatMoney(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value < 0) return '—';
  return `$${value.toFixed(2)}`;
}

function bestRate(offer: RateOffer): { provider: string; amount: number } | null {
  const rates = [
    { provider: 'Convention', amount: offer.con_rate },
    { provider: 'TBO', amount: offer.tbo_rate },
    { provider: 'Travellanda', amount: offer.travellanda_rate },
  ].filter(
    (rate): rate is { provider: string; amount: number } =>
      typeof rate.amount === 'number' && Number.isFinite(rate.amount) && rate.amount >= 0,
  );
  if (!rates.length) return null;
  return rates.reduce((best, current) => (current.amount < best.amount ? current : best));
}

export default function PricingRates() {
  const [shows, setShows] = useState<OfficeShow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const [nights, setNights] = useState('');
  const xlsxInputRef = useRef<HTMLInputElement | null>(null);

  const fetchShows = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/office/shows', {
        cache: 'no-store',
        credentials: 'include',
      });
      if (response.status === 401) {
        setError('Session expired. Please sign in again.');
        return;
      }
      if (!response.ok) throw new Error(`Unable to load shows (${response.status}).`);
      const payload = await response.json();
      const rows = Array.isArray(payload.shows) ? payload.shows : [];
      setShows(
        rows.map((row: Record<string, unknown>) => ({
          id: String(row.id || row.show_key || ''),
          show_name: String(row.show_name || 'Untitled Show'),
          venue: row.venue ?? null,
          city_state: row.city_state ?? null,
          start_date: row.start_date ?? null,
          nights: typeof row.nights === 'number' ? row.nights : null,
          pricing_status: String(row.pricing_status || 'pending_pricing'),
          booking_platform: row.booking_platform ?? null,
          cancellation_deadline: row.cancellation_deadline ?? null,
          hotel_offers: Array.isArray(row.hotel_offers)
            ? row.hotel_offers.map((offer: Record<string, unknown>) => ({
                hotel_name: offer.hotel_name ?? null,
                rating: offer.rating ?? null,
                distance: offer.distance ?? null,
                con_rate: typeof offer.con_rate === 'number' ? offer.con_rate : null,
                tbo_rate: typeof offer.tbo_rate === 'number' ? offer.tbo_rate : null,
                travellanda_rate:
                  typeof offer.travellanda_rate === 'number' ? offer.travellanda_rate : null,
                exclusive_rate:
                  typeof offer.exclusive_rate === 'number' ? offer.exclusive_rate : null,
                regular_rate:
                  typeof offer.regular_rate === 'number' ? offer.regular_rate : null,
              }))
            : [],
        })),
      );
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Unable to load rate data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchShows();
  }, [fetchShows]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const response = await fetch('/api/office/shows/sync', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
      });
      if (response.status === 401) {
        setError('Session expired. Please sign in again.');
        return;
      }
      if (!response.ok) throw new Error(`Sync failed (${response.status}).`);
      await fetchShows();
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Unable to sync rate sources.');
    } finally {
      setSyncing(false);
    }
  };

  const handleXlsxUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setError('');
    setNotice('');
    try {
      const buffer = await file.arrayBuffer();
      let binary = '';
      const bytes = new Uint8Array(buffer);
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);
      const response = await fetch('/api/office/shows/parse-xlsx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ filename: file.name, base64 }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Upload failed (${response.status}).`);
      setNotice(`Imported pricing sheet: ${payload.pricing?.show_name || file.name}`);
      await fetchShows();
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Unable to import pricing spreadsheet.');
    } finally {
      setUploading(false);
      if (xlsxInputRef.current) xlsxInputRef.current.value = '';
    }
  };

  const nightsNumber = Number(nights);
  const nightsValid = nights.trim() !== '' && Number.isFinite(nightsNumber) && nightsNumber > 0;

  const rateRows = useMemo(() => {
    return shows.flatMap((show) => {
      const stage = show.pricing_status !== 'priced' ? 'Not priced yet' : 'Priced';
      return show.hotel_offers.map((offer) => {
        const best = bestRate(offer);
        const conTotal =
          offer.con_rate != null && nightsValid ? offer.con_rate * nightsNumber : null;
        const tboTotal =
          offer.tbo_rate != null && nightsValid ? offer.tbo_rate * nightsNumber : null;
        const travTotal =
          offer.travellanda_rate != null && nightsValid
            ? offer.travellanda_rate * nightsNumber
            : null;
        return {
          show,
          offer,
          best,
          conTotal,
          tboTotal,
          travTotal,
        };
      });
    });
  }, [shows, nightsValid, nightsNumber]);

  return (
    <section className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-4 border-border">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-widest text-section-pricing">Rate Comparison</span>
          <h2 className="text-xl font-bold text-ink">Pricing & Rates</h2>
          <p className="text-[10px] text-ink-secondary font-mono uppercase tracking-tighter mt-1">
            Convention vs Direct rates · TBO / Travellanda cancellation checks
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <input
            ref={xlsxInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={(e) => void handleXlsxUpload(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => xlsxInputRef.current?.click()}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gold-400/30 bg-gold-500/15 text-[10px] font-mono font-bold text-gold-300 uppercase tracking-wider hover:bg-gold-500/25 disabled:opacity-50 transition-all cursor-pointer"
          >
            <Upload className="w-3 h-3" /> {uploading ? 'IMPORTING…' : 'UPLOAD XLSX'}
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={handleSync}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-surface/60 text-[10px] font-mono font-bold text-gold-300 uppercase tracking-wider hover:bg-surface-elev-2/60 disabled:opacity-50 transition-all cursor-pointer"
          >
            <RefreshCw className={cn('w-3 h-3', syncing && 'animate-spin')} /> {syncing ? 'SYNCING…' : 'SYNC SOURCES'}
          </button>
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-surface/60">
            <span className="text-[9px] font-mono text-ink-secondary uppercase">Nights</span>
            <input
              type="number"
              min="1"
              value={nights}
              onChange={(e) => setNights(e.target.value)}
              className="w-16 input-dark text-xs text-right"
              placeholder="1"
            />
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-success/25 bg-success/10 px-4 py-3 text-[10px] font-mono text-success uppercase tracking-tighter">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-danger/25 bg-danger/10 px-4 py-3 text-[10px] font-mono text-danger uppercase tracking-tighter">
          {error}
        </div>
      )}

      <div className="glass-panel border border-border">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface/40">
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider">Show</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider">Hotel</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider text-right">Convention</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider text-right">TBO Direct</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider text-right">Travellanda Direct</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider text-right">Best Rate</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider text-right">Platform</th>
                <th className="px-4 py-3 text-[9px] font-mono uppercase text-ink-secondary tracking-wider">Cancellation</th>
              </tr>
            </thead>
            <tbody>
              {rateRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <FileText className="w-8 h-8 text-ink-muted/60" />
                      <p className="text-[10px] text-ink-secondary font-mono uppercase tracking-tighter">
                        {loading ? 'Loading rates…' : shows.length === 0 ? 'No priced shows available yet. Upload an .xlsx sheet or sync sources.' : 'Shows loaded, but no hotel offers have been parsed yet. Upload an .xlsx pricing sheet.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                rateRows.map(({ show, offer, best, conTotal, tboTotal, travTotal }) => {
                  const spread =
                    best && offer.con_rate != null && offer.tbo_rate != null && offer.travellanda_rate != null
                      ? Math.max(offer.con_rate, offer.tbo_rate, offer.travellanda_rate) -
                        Math.min(offer.con_rate, offer.tbo_rate, offer.travellanda_rate)
                      : null;
                  return (
                    <tr
                      key={`${show.id}-${offer.hotel_name ?? ''}`}
                      className="border-b border-border hover:bg-surface-elev-2/50 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-mono text-sm text-ink">{show.show_name}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <MapPin className="w-3 h-3 text-ink-muted shrink-0" />
                          <span className="text-[9px] text-ink-secondary font-mono">
                            {[show.venue, show.city_state].filter(Boolean).join(' · ') || '—'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-sm text-ink">{offer.hotel_name || 'Hotel option'}</div>
                        {offer.rating && (
                          <div className="text-[9px] text-ink-secondary font-mono">
                            Rating {offer.rating} · {offer.distance || 'distance n/a'}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-mono text-sm">{formatMoney(offer.con_rate)}</span>
                        {nightsValid && conTotal != null && (
                          <div className="text-[9px] text-ink-muted font-mono mt-0.5">
                            × {nights} nights = {formatMoney(conTotal)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-mono text-sm">{formatMoney(offer.tbo_rate)}</span>
                        {nightsValid && tboTotal != null && (
                          <div className="text-[9px] text-ink-muted font-mono mt-0.5">
                            × {nights} nights = {formatMoney(tboTotal)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-mono text-sm">{formatMoney(offer.travellanda_rate)}</span>
                        {nightsValid && travTotal != null && (
                          <div className="text-[9px] text-ink-muted font-mono mt-0.5">
                            × {nights} nights = {formatMoney(travTotal)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-mono text-sm text-success">
                          {best ? formatMoney(best.amount) : '—'}
                        </div>
                        {spread != null && (
                          <div className="text-[9px] text-ink-muted font-mono mt-0.5">
                            Spread {formatMoney(spread)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[10px] font-mono text-ink-secondary">
                        {show.booking_platform || '—'}
                      </td>
                      <td className="px-4 py-3 text-[10px] font-mono">
                        {show.cancellation_deadline ? (
                          <span className="text-[10px] text-success font-mono uppercase">
                            Cancel by {show.cancellation_deadline}
                          </span>
                        ) : (
                          <span className="text-ink-muted italic">No deadline recorded</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-border flex items-center justify-between">
          <span className="text-[9px] font-mono text-ink-muted uppercase tracking-tighter">
            Convention rate = show block / hosted rate · Direct rates from TBO and Travellanda
          </span>
          <span className="text-[9px] font-mono text-ink-muted uppercase tracking-tighter">
            {rateRows.length} hotel options across {shows.length} show(s)
          </span>
        </div>
      </div>
    </section>
  );
}
