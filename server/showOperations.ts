import * as XLSX from 'xlsx';

export interface HotelOption {
  hotel_name: string;
  hotel_address: string;
  rating: string;
  distance: string;
  con_rate: number | null;
  tbo_rate: number | null;
  travellanda_rate: number | null;
  exclusive_rate: number | null;
  regular_rate: number | null;
  nights: number | null;
}

export interface ParsedShowPricing {
  show_name: string;
  venue: string;
  city: string;
  start_date: string | null;
  end_date: string | null;
  priced_checkin: string | null;
  priced_checkout: string | null;
  nights: number | null;
  hotel_name: string;
  hotel_address: string;
  hotel_rating: string;
  hotel_distance: string;
  con_rate: number | null;
  tbo_rate: number | null;
  travellanda_rate: number | null;
  exclusive_rate: number | null;
  regular_rate: number | null;
  hotel_options: HotelOption[];
  mailshake_copy: string;
}

function cellText(value: unknown): string {
  return value == null ? '' : String(value).trim();
}

function normalized(value: unknown): string {
  return cellText(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function parseMoney(value: unknown): number | null {
  const raw = cellText(value);
  if (!raw || /^(?:-|n\/?a|none)$/i.test(raw)) return null;
  const amount = Number(raw.replace(/[,$\s]/g, ''));
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

function parseDate(value: string, defaultYear?: number): string | null {
  const text = value.trim().replace(/[–—]/g, '-');
  if (!text) return null;

  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
      ? date.toISOString().slice(0, 10)
      : null;
  }

  const numeric = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (numeric) {
    const year = Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3]);
    const month = Number(numeric[1]);
    const day = Number(numeric[2]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
      ? date.toISOString().slice(0, 10)
      : null;
  }

  const monthDate = text.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:,?\s+(20\d{2}))?/i);
  if (!monthDate) return null;
  const parsed = new Date(`${monthDate[1]} ${monthDate[2]}, ${monthDate[3] || defaultYear || new Date().getUTCFullYear()} UTC`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

export function parseDateRange(text: string): { start: string | null; end: string | null } {
  const value = text.replace(/[–—]/g, '-');
  const numericRange = value.match(/\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\s*(?:to|-)\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/i);
  if (numericRange) {
    return { start: parseDate(numericRange[1]), end: parseDate(numericRange[2]) };
  }
  const monthRange = value.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})\s*(?:to|-)\s*(?:(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s*)?(\d{1,2})(?:,?\s*(20\d{2}))?/i);
  if (monthRange) {
    const year = Number(monthRange[5] || new Date().getUTCFullYear());
    const start = parseDate(`${monthRange[1]} ${monthRange[2]}, ${year}`);
    const end = parseDate(`${monthRange[3] || monthRange[1]} ${monthRange[4]}, ${year}`);
    return { start, end };
  }
  const single = parseDate(value);
  return { start: single, end: null };
}

function matchLabel(text: string, labels: string[]): string {
  const escaped = labels.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const match = text.match(new RegExp(`(?:${escaped})\\s*[:\\-]\\s*([^\\r\\n|]+)`, 'i'));
  return match?.[1]?.trim() || '';
}

function findCombinedShowHeader(lines: string[]): {
  show_name: string;
  venue: string;
  city: string;
  start_date: string;
  end_date: string;
} | null {
  for (const line of lines) {
    const segments = line.split(/\s+-\s+/).map((segment) => segment.trim()).filter(Boolean);
    const rangeIndex = segments.findIndex((segment) => {
      const range = parseDateRange(segment);
      return Boolean(range.start && range.end);
    });
    if (rangeIndex <= 0 || segments.length <= rangeIndex + 1) continue;

    const range = parseDateRange(segments[rangeIndex]);
    return {
      show_name: segments.slice(0, rangeIndex).join(' - '),
      venue: segments[rangeIndex + 1] || '',
      city: segments.slice(rangeIndex + 2).join(' - '),
      start_date: range.start || '',
      end_date: range.end || '',
    };
  }
  return null;
}

export function parseShowPricingXlsx(filename: string, base64: string): ParsedShowPricing {
  const encoded = base64.replace(/^data:.*?;base64,/i, '').replace(/\s/g, '');
  if (!encoded || encoded.length > 14_000_000 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    throw new Error('Provide a valid .xlsx file with a maximum size of 10 MB.');
  }
  const buffer = Buffer.from(encoded, 'base64');
  if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
    throw new Error('Provide a valid .xlsx file with a maximum size of 10 MB.');
  }

  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  let grid: unknown[][] = [];
  let headerIndex = -1;
  let headerColumns: Record<string, number> = {};

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' });
    const candidateIndex = rows.findIndex((row) => {
      const labels = row.map(normalized);
      const hasContractRate = labels.some((label) =>
        ['con', 'conv', 'contract', 'con rate', 'conv rate', 'contract rate'].includes(label));
      return labels.some((label) => label === 'hotel' || label === 'hotel name') &&
        (hasContractRate || labels.some((label) =>
          label === 'tbo' || label.includes('tbo rate') || label.startsWith('travellanda')));
    });
    if (candidateIndex >= 0) {
      grid = rows;
      headerIndex = candidateIndex;
      headerColumns = {};
      rows[candidateIndex].forEach((value, index) => {
        const label = normalized(value);
        if (label === 'hotel' || label === 'hotel name') headerColumns.hotel = index;
        if (label === 'address' || label === 'hotel address') headerColumns.address = index;
        if (label === 'rating' || label === 'rate' || label === 'stars') headerColumns.rating = index;
        if (label === 'distance' || label === 'dist' || label.includes('distance')) headerColumns.distance = index;
        if (['con', 'conv', 'contract', 'con rate', 'conv rate', 'contract rate'].includes(label)) {
          headerColumns.con = index;
        }
        if (label === 'tbo' || label.includes('tbo rate')) headerColumns.tbo = index;
        if (label.startsWith('travellanda')) headerColumns.travellanda = index;
        if (['nights', 'night', 'rooms', 'room', 'rms'].includes(label) || label.includes('night')) {
          headerColumns.nights = index;
        }
      });
      break;
    }
  }

  if (headerIndex < 0) {
    throw new Error('No hotel pricing table with Hotel and a contract or TBO rate column was found.');
  }

  const hotels: HotelOption[] = [];
  const contextRows: string[] = [];
  for (let rowIndex = 0; rowIndex < grid.length; rowIndex += 1) {
    if (rowIndex === headerIndex) continue;
    const row = grid[rowIndex];
    const line = row.map(cellText).filter(Boolean).join(' | ');
    if (!line) continue;
    const hotelName = cellText(row[headerColumns.hotel]);
    const conRate = parseMoney(row[headerColumns.con]);
    const tboRate = parseMoney(row[headerColumns.tbo]);
    const travellandaRate = parseMoney(row[headerColumns.travellanda]);
    const metadataRow = /^(?:(?:show name|trade show|event|venue|convention center|location|city|show dates|event dates|dates|priced from)\s*(?::|-|\s)|\d+\s+nights?\b)/i
      .test(hotelName) || Boolean(findCombinedShowHeader([line.replace(/\s*\|\s*/g, ' - ')]));
    if (rowIndex > headerIndex && hotelName && !metadataRow) {
      if (conRate !== null || tboRate !== null || travellandaRate !== null) {
        const availableRates = [conRate, tboRate, travellandaRate]
          .filter((rate): rate is number => rate !== null);
        hotels.push({
          hotel_name: hotelName,
          hotel_address: cellText(row[headerColumns.address]),
          rating: cellText(row[headerColumns.rating]),
          distance: cellText(row[headerColumns.distance]),
          con_rate: conRate,
          tbo_rate: tboRate,
          travellanda_rate: travellandaRate,
          exclusive_rate: availableRates.length ? Math.min(...availableRates) : null,
          regular_rate: availableRates.length ? Math.max(...availableRates) : null,
          nights: Number.isFinite(Number(row[headerColumns.nights])) && Number(row[headerColumns.nights]) > 0
            ? Number(row[headerColumns.nights])
            : null,
        });
      }
      continue;
    }
    contextRows.push(row.map(cellText).filter(Boolean).join(' - '));
  }

  if (!hotels.length) throw new Error('The pricing table did not contain any hotel rates.');

  const context = contextRows.join('\n');
  const combinedHeader = findCombinedShowHeader(contextRows);
  const showName = matchLabel(context, ['Show Name', 'Trade Show', 'Event']) ||
    combinedHeader?.show_name ||
    contextRows.find((line) => !/^(?:(?:venue|city|show dates|event dates|dates|priced from|hotel|address|rating|rate|distance|dist|con|conv|contract|tbo)\s*(?::|-|\s)|\d+\s+nights?\b)/i.test(line))?.split('|')[0]?.trim() ||
    filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const venue = matchLabel(context, ['Venue', 'Convention Center', 'Location']) || combinedHeader?.venue || '';
  const city = matchLabel(context, ['City']) || combinedHeader?.city || '';
  const labeledDates = matchLabel(context, ['Show Dates', 'Event Dates', 'Dates']);
  const pricedFrom = context.match(/(?:^|\n)\s*Priced from\s+([^\r\n|]+)/i)?.[1]?.trim() ||
    matchLabel(context, ['Priced from']) ||
    '';
  const dateRange = parseDateRange(labeledDates);
  const showDates = dateRange.start
    ? dateRange
    : combinedHeader?.start_date
      ? { start: combinedHeader.start_date, end: combinedHeader.end_date }
      : parseDateRange(pricedFrom || context);
  const pricedDates = pricedFrom ? parseDateRange(pricedFrom) : { start: null, end: null };
  const nightsMatch = context.match(/\b(\d+)\s*nights?\b/i);
  const nights = nightsMatch ? Number(nightsMatch[1]) : hotels.find((hotel) => hotel.nights)?.nights ?? null;

  const preferredHotel = hotels
    .filter((hotel) => hotel.exclusive_rate !== null)
    .sort((left, right) => (left.exclusive_rate ?? Number.MAX_SAFE_INTEGER) - (right.exclusive_rate ?? Number.MAX_SAFE_INTEGER))[0] || hotels[0];
  const money = (amount: number | null) => amount === null ? '—' : `$${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
  const mailshakeCopy = preferredHotel.exclusive_rate === null || preferredHotel.regular_rate === null
    ? 'CLICK HERE TO SECURE YOUR ROOM'
    : `Exclusive Rate: ${money(preferredHotel.exclusive_rate)} per night (Regular Rate: ${money(preferredHotel.regular_rate)})\nCLICK HERE TO SECURE YOUR ROOM`;

  return {
    show_name: showName,
    venue,
    city,
    start_date: showDates.start,
    end_date: showDates.end,
    priced_checkin: pricedDates.start,
    priced_checkout: pricedDates.end,
    nights,
    hotel_name: preferredHotel.hotel_name,
    hotel_address: preferredHotel.hotel_address,
    hotel_rating: preferredHotel.rating,
    hotel_distance: preferredHotel.distance,
    con_rate: preferredHotel.con_rate,
    tbo_rate: preferredHotel.tbo_rate,
    travellanda_rate: preferredHotel.travellanda_rate,
    exclusive_rate: preferredHotel.exclusive_rate,
    regular_rate: preferredHotel.regular_rate,
    hotel_options: hotels,
    mailshake_copy: mailshakeCopy,
  };
}

export function extractCancellationDeadline(text: string): { provider: string; date: string } | null {
  const lines = text.split(/\r?\n/);
  const cancellationIndex = lines.findIndex((line) =>
    /\b(TBO|Travellanda)\b/i.test(line) &&
    /(?:free\s*cancell?ation|cancell?ation|cancel\s*by|deadline)/i.test(line));
  if (cancellationIndex < 0) return null;
  const cancellationText = `${lines[cancellationIndex]} ${lines[cancellationIndex + 1] || ''}`;
  const providerMatch = cancellationText.match(/\b(TBO|Travellanda)\b/i);
  if (!providerMatch) return null;
  const date = parseDateRange(cancellationText).start;
  return date ? { provider: providerMatch[1].toLowerCase() === 'tbo' ? 'TBO' : 'Travellanda', date } : null;
}

export function inferShowName(text: string): string {
  return matchLabel(text, ['Show Name', 'Trade Show', 'Exhibition', 'Event']);
}

export interface ParsedShowEmailSubject {
  is_xshow: boolean;
  show_name: string;
  venue: string;
  city_state: string;
  start_date: string | null;
  end_date: string | null;
  exhibitor_url: string | null;
}

/**
 * Parses QGStore's Gmail trade-show subject format, e.g.:
 * "XSHOW - Care Show London 2027 - April 14 - 15, 2027 - ExCeL London - London ,Uk"
 * "The Big One Fishing Show 2027 - FEBRUARY 27 - 28, 2027 - Farnborough ... - Farnborough,UK Exhibitors 2027 : https://..."
 */
export function parseShowEmailSubject(rawSubject: string): ParsedShowEmailSubject | null {
  let subject = String(rawSubject || '').trim();
  if (!subject) return null;

  let exhibitorUrl: string | null = null;
  const urlMatch = subject.match(/exhibitors?(?:\s*20\d{2})?\s*[:\-]\s*(https?:\/\/\S+)/i);
  if (urlMatch) {
    exhibitorUrl = urlMatch[1].replace(/[),.;]+$/, '');
    subject = subject.slice(0, urlMatch.index).trim();
  }

  let isXShow = false;
  if (/^(?:re|fwd?)\s*:\s*/i.test(subject)) {
    subject = subject.replace(/^(?:(?:re|fwd?)\s*:\s*)+/i, '').trim();
  }
  if (/^x\s*show\s*[-–—:]\s*/i.test(subject)) {
    isXShow = true;
    subject = subject.replace(/^x\s*show\s*[-–—:]\s*/i, '').trim();
  }

  const normalized = subject.replace(/\s*[–—]\s*/g, ' - ').replace(/\s*-\s*/g, ' - ');
  const parts = normalized.split(' - ').map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return null;

  // Locate date range across adjacent tokens (handles "April 14 - 15, 2027")
  let dateStartIdx = -1;
  let dateEndIdx = -1;
  let parsedDates: { start: string | null; end: string | null } = { start: null, end: null };

  for (let i = 1; i < parts.length; i += 1) {
    const pairCandidate = i + 1 < parts.length ? `${parts[i]} - ${parts[i + 1]}` : '';
    if (pairCandidate) {
      const pairRange = parseDateRange(pairCandidate);
      if (pairRange.start && pairRange.end) {
        dateStartIdx = i;
        dateEndIdx = i + 1;
        parsedDates = pairRange;
        break;
      }
    }
    const singleRange = parseDateRange(parts[i]);
    if (singleRange.start) {
      dateStartIdx = i;
      dateEndIdx = i;
      parsedDates = singleRange;
      break;
    }
  }

  if (dateStartIdx < 1) return null;

  const showName = parts.slice(0, dateStartIdx).join(' - ').trim();
  const afterDate = parts.slice(dateEndIdx + 1);
  const venue = afterDate[0] || '';
  const cityState = afterDate.slice(1).join(', ').replace(/\s*,\s*/g, ', ').trim();

  if (!showName) return null;

  return {
    is_xshow: isXShow,
    show_name: showName,
    venue,
    city_state: cityState,
    start_date: parsedDates.start,
    end_date: parsedDates.end,
    exhibitor_url: exhibitorUrl,
  };
}
