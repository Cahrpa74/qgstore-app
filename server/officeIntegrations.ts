import { connect as connectTls, type TLSSocket } from 'node:tls';

export interface OfficeEmailAttachment {
  filename: string;
  base64: string;
}

export interface OfficeEmailMessage {
  subject: string;
  body: string;
  received_at: string;
  attachments: OfficeEmailAttachment[];
  label?: string;
  from?: string;
}

export interface OfficeIntegrationFlags {
  gmail: boolean;
  outlook: boolean;
  mailshake: boolean;
  signnow: boolean;
}

const requestTimeout = 20_000;

function hasEnv(names: string[]): boolean {
  return names.every((name) => Boolean(process.env[name]?.trim()));
}

function hasGmailOauth(): boolean {
  return hasEnv(['GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN']);
}

function hasGmailImap(): boolean {
  return hasEnv(['GMAIL_IMAP_HOST', 'GMAIL_IMAP_USER', 'GMAIL_IMAP_PASS']);
}

function hasOutlookGraph(): boolean {
  return hasEnv(['OUTLOOK_TENANT_ID', 'OUTLOOK_CLIENT_ID', 'OUTLOOK_CLIENT_SECRET', 'OUTLOOK_USER_EMAIL']);
}

function hasOutlookImap(): boolean {
  return hasEnv(['OUTLOOK_IMAP_HOST', 'OUTLOOK_IMAP_USER', 'OUTLOOK_IMAP_PASS']);
}

export function getOfficeIntegrationFlags(): OfficeIntegrationFlags {
  return {
    gmail: hasGmailOauth() || hasGmailImap(),
    outlook: hasOutlookGraph() || hasOutlookImap(),
    mailshake: Boolean(process.env.MAILSHAKE_API_KEY?.trim()),
    signnow: Boolean(process.env.SIGNNOW_ACCESS_TOKEN?.trim()),
  };
}

async function readJsonResponse(response: Response, provider: string): Promise<Record<string, unknown>> {
  if (!response.ok) throw new Error(`${provider} returned HTTP ${response.status}.`);
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object') throw new Error(`${provider} returned an invalid response.`);
  return payload as Record<string, unknown>;
}

function decodeBase64Url(value: string): string {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
}

function decodeQuotedPrintable(value: string): string {
  return value
    .replace(/=\r?\n/g, '')
    .replace(/=([A-Fa-f0-9]{2})/g, (_match, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function decodeMimeValue(value: string, encoding: string): Buffer {
  if (/base64/i.test(encoding)) return Buffer.from(value.replace(/\s/g, ''), 'base64');
  if (/quoted-printable/i.test(encoding)) return Buffer.from(decodeQuotedPrintable(value), 'binary');
  return Buffer.from(value, 'utf8');
}

function splitHeaderBody(source: string): [string, string] {
  const separator = source.search(/\r?\n\r?\n/);
  if (separator < 0) return [source, ''];
  const match = source.slice(separator).match(/^\r?\n\r?\n/);
  const offset = match?.[0].length || 2;
  return [source.slice(0, separator), source.slice(separator + offset)];
}

function readHeaders(raw: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const unfolded = raw.replace(/\r?\n[ \t]+/g, ' ');
  for (const line of unfolded.split(/\r?\n/)) {
    const split = line.indexOf(':');
    if (split > 0) headers[line.slice(0, split).trim().toLowerCase()] = line.slice(split + 1).trim();
  }
  return headers;
}

function parameter(value: string, name: string): string {
  const match = value.match(new RegExp(`(?:^|;)\\s*${name}\\s*=\\s*(?:"([^"]+)"|([^;\\s]+))`, 'i'));
  return (match?.[1] || match?.[2] || '').trim();
}

function decodeMimeHeader(value: string): string {
  return value.replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (_all, charset: string, mode: string, content: string) => {
    try {
      const buffer = mode.toLowerCase() === 'b'
        ? Buffer.from(content, 'base64')
        : Buffer.from(decodeQuotedPrintable(content.replace(/_/g, ' ')), 'binary');
      return new TextDecoder(charset).decode(buffer);
    } catch {
      return content;
    }
  });
}

function parseMimeParts(source: string): { body: string; attachments: OfficeEmailAttachment[] } {
  const [rawHeaders, content] = splitHeaderBody(source);
  const headers = readHeaders(rawHeaders);
  const contentType = headers['content-type'] || 'text/plain';
  const boundary = parameter(contentType, 'boundary');
  if (/multipart\//i.test(contentType) && boundary) {
    const bodyParts: string[] = [];
    const attachments: OfficeEmailAttachment[] = [];
    const delimiter = `--${boundary}`;
    for (const part of content.split(delimiter).slice(1)) {
      if (part.startsWith('--')) break;
      const parsed = parseMimeParts(part.replace(/^\r?\n/, '').replace(/\r?\n$/, ''));
      if (parsed.body) bodyParts.push(parsed.body);
      attachments.push(...parsed.attachments);
    }
    return { body: bodyParts.join('\n'), attachments };
  }

  const disposition = headers['content-disposition'] || '';
  const filename = decodeMimeHeader(parameter(disposition, 'filename') || parameter(contentType, 'name'));
  const transferEncoding = headers['content-transfer-encoding'] || '';
  const decoded = decodeMimePartsText(content, transferEncoding);
  if (filename && /\.xlsx?$/i.test(filename)) {
    return { body: '', attachments: [{ filename, base64: decoded.toString('base64') }] };
  }
  if (/^text\/plain/i.test(contentType)) return { body: decoded.toString('utf8'), attachments: [] };
  if (/^text\/html/i.test(contentType)) {
    return { body: decoded.toString('utf8').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim(), attachments: [] };
  }
  return { body: '', attachments: [] };
}

function decodeMimePartsText(content: string, encoding: string): Buffer {
  return decodeMimeValue(content.replace(/\r?\n--[^\r\n]+$/, '').trim(), encoding);
}

function quoteImap(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

async function fetchImapMessages(
  host: string,
  port: number,
  username: string,
  password: string,
  preferredSentMailbox: string,
): Promise<OfficeEmailMessage[]> {
  let pending = Buffer.alloc(0);
  let socketFailure: Error | null = null;
  const dataWaiters: Array<{ resolve: () => void; reject: (error: Error) => void }> = [];
  const socket = await new Promise<TLSSocket>((resolve, reject) => {
    const connection = connectTls({ host, port, servername: host });
    connection.on('data', (chunk: Buffer) => {
      pending = Buffer.concat([pending, chunk]);
      dataWaiters.splice(0).forEach((waiter) => waiter.resolve());
    });
    connection.on('error', (error) => {
      socketFailure = error;
      dataWaiters.splice(0).forEach((waiter) => waiter.reject(error));
      reject(error);
    });
    connection.once('secureConnect', () => resolve(connection));
    connection.setTimeout(requestTimeout, () => connection.destroy(new Error('IMAP connection timed out.')));
  });

  const waitForData = () => new Promise<void>((resolve, reject) => {
    if (socketFailure) {
      reject(socketFailure);
      return;
    }
    dataWaiters.push({ resolve, reject });
  });

  let sequence = 0;
  const readResponse = async (tag: string): Promise<Buffer> => {
    const marker = new RegExp(`(?:^|\\r\\n)${tag} (?:OK|NO|BAD)[^\\r\\n]*\\r\\n`);
    while (true) {
      const text = pending.toString('latin1');
      const match = marker.exec(text);
      if (match) {
        const end = match.index + match[0].length;
        const response = pending.subarray(0, end);
        pending = pending.subarray(end);
        if (!new RegExp(`(?:^|\\r\\n)${tag} OK\\b`).test(response.toString('latin1'))) {
          throw new Error('IMAP server rejected a mailbox command.');
        }
        return response;
      }
      await waitForData();
    }
  };

  const command = async (text: string): Promise<Buffer> => {
    const tag = `A${String(++sequence).padStart(3, '0')}`;
    socket.write(`${tag} ${text}\r\n`);
    return readResponse(tag);
  };

  const readGreeting = async () => {
    while (!/\r\n/.test(pending.toString('latin1'))) {
      await waitForData();
    }
    const greeting = pending.toString('latin1').split('\r\n')[0];
    if (!/^\* (?:OK|PREAUTH)\b/i.test(greeting)) throw new Error('IMAP server did not send a valid greeting.');
    const end = pending.indexOf('\r\n') + 2;
    pending = pending.subarray(end);
  };

  try {
    await readGreeting();
    await command(`LOGIN ${quoteImap(username)} ${quoteImap(password)}`);
    const listResponse = (await command('LIST "" "*"')).toString('latin1');
    const mailboxes = listResponse.split(/\r?\n/).flatMap((line) => {
      const match = line.match(/^\* LIST \(([^)]*)\)\s+(?:NIL|"[^"]*"|\S+)\s+("(?:[^"\\]|\\.)*"|.+)$/i);
      if (!match) return [];
      const mailbox = match[2].replace(/^"/, '').replace(/"$/, '').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      return [{ attributes: match[1], mailbox }];
    });
    const sentMailbox = mailboxes.find(({ attributes }) => /\\Sent\b/i.test(attributes))?.mailbox ||
      mailboxes.find(({ mailbox }) => /(?:^|[\\/ ])sent(?: items| mail)?$/i.test(mailbox))?.mailbox ||
      preferredSentMailbox;
    const showLabelMailboxes = mailboxes
      .filter(({ mailbox }) => /(?:^|\/)(?:usa shows|uk shows|ready to sent|wait shows|x\s*show)$/i.test(mailbox.trim()))
      .map(({ mailbox }) => mailbox);
    const targetMailboxes = [...new Set(['INBOX', ...showLabelMailboxes, sentMailbox])];
    const sinceDays = Number(process.env.IMAP_SYNC_DAYS) || 120;
    const maxPerMailbox = Number(process.env.IMAP_MAX_PER_MAILBOX) || 80;
    const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000)
      .toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' })
      .replace(/ /g, '-');
    const seenKeys = new Set<string>();
    const messages: OfficeEmailMessage[] = [];
    for (const mailbox of targetMailboxes) {
      try {
        await command(`SELECT ${quoteImap(mailbox)}`);
      } catch {
        continue;
      }
      const search = (await command(`SEARCH SINCE ${since}`)).toString('latin1');
      const allIds = (search.match(/\* SEARCH([^\r\n]*)/)?.[1] || '').trim().split(/\s+/).filter(Boolean);
      const ids = allIds.slice(-maxPerMailbox);
      for (let offset = 0; offset < ids.length; offset += 50) {
        const batch = ids.slice(offset, offset + 50);
        const response = await command(`FETCH ${batch.join(',')} (BODY.PEEK[])`);
        const responseLatin1 = response.toString('latin1');
        const literalMarker = /\{(\d+)\}\r\n/g;
        let marker: RegExpExecArray | null;
        while ((marker = literalMarker.exec(responseLatin1))) {
          const start = marker.index + marker[0].length;
          const length = Number(marker[1]);
          if (!Number.isSafeInteger(length) || length < 0 || start + length > response.length) continue;
          const source = response.subarray(start, start + length).toString('utf8');
          const [rawHeaders] = splitHeaderBody(source);
          const headers = readHeaders(rawHeaders);
          const subject = decodeMimeHeader(headers.subject || '(no subject)');
          const from = decodeMimeHeader(headers.from || '');
          const dedupeKey = headers['message-id'] || `${subject}|${headers.date || ''}`;
          if (seenKeys.has(dedupeKey)) continue;
          seenKeys.add(dedupeKey);
          const parsed = parseMimeParts(source);
          const receivedAt = headers.date ? Date.parse(headers.date) : NaN;
          messages.push({
            subject,
            from,
            label: mailbox,
            body: parsed.body.slice(0, 30_000),
            received_at: Number.isFinite(receivedAt) ? new Date(receivedAt).toISOString() : new Date().toISOString(),
            attachments: parsed.attachments,
          });
        }
      }
    }
    return messages;
  } finally {
    try {
      await command('LOGOUT');
    } catch {
      socket.destroy();
    }
    socket.end();
  }
}

function collectGmailParts(part: Record<string, unknown>, output: Array<Record<string, unknown>>): void {
  output.push(part);
  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      if (child && typeof child === 'object') collectGmailParts(child as Record<string, unknown>, output);
    }
  }
}

async function gmailOauthMessages(): Promise<OfficeEmailMessage[]> {
  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GMAIL_CLIENT_ID || '',
      client_secret: process.env.GMAIL_CLIENT_SECRET || '',
      refresh_token: process.env.GMAIL_REFRESH_TOKEN || '',
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(requestTimeout),
  });
  const token = await readJsonResponse(tokenResponse, 'Gmail OAuth');
  if (typeof token.access_token !== 'string') throw new Error('Gmail OAuth did not return an access token.');
  const headers = { Authorization: `Bearer ${token.access_token}` };
  const listUrl = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
  listUrl.searchParams.set('q', 'newer_than:90d');
  listUrl.searchParams.set('maxResults', '20');
  const messageList = await readJsonResponse(await fetch(listUrl, { headers, signal: AbortSignal.timeout(requestTimeout) }), 'Gmail');
  const messages = Array.isArray(messageList.messages) ? messageList.messages : [];

  return Promise.all(messages.slice(0, 20).map(async (item): Promise<OfficeEmailMessage> => {
    const id = typeof item?.id === 'string' ? item.id : '';
    if (!id) throw new Error('Gmail returned a message without an ID.');
    const messageUrl = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}`);
    messageUrl.searchParams.set('format', 'full');
    const message = await readJsonResponse(await fetch(messageUrl, { headers, signal: AbortSignal.timeout(requestTimeout) }), 'Gmail');
    const payload = message.payload && typeof message.payload === 'object' ? message.payload as Record<string, unknown> : {};
    const allParts: Array<Record<string, unknown>> = [];
    collectGmailParts(payload, allParts);
    const messageHeaders = Array.isArray(payload.headers) ? payload.headers as Array<Record<string, unknown>> : [];
    const subject = String(messageHeaders.find((header) => String(header.name).toLowerCase() === 'subject')?.value || '(no subject)');
    const body = allParts
      .filter((part) => part.mimeType === 'text/plain' && part.body && typeof part.body === 'object')
      .map((part) => {
        const data = (part.body as Record<string, unknown>).data;
        return typeof data === 'string' ? decodeBase64Url(data) : '';
      })
      .join('\n')
      .slice(0, 30_000);
    const attachments = await Promise.all(allParts.flatMap((part) => {
      const filename = typeof part.filename === 'string' ? part.filename : '';
      const bodyPart = part.body && typeof part.body === 'object' ? part.body as Record<string, unknown> : {};
      const attachmentId = typeof bodyPart.attachmentId === 'string' ? bodyPart.attachmentId : '';
      if (!filename || !/\.xlsx?$/i.test(filename) || !attachmentId) return [];
      return [async (): Promise<OfficeEmailAttachment> => {
        const attachmentUrl = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}`);
        const attachment = await readJsonResponse(await fetch(attachmentUrl, { headers, signal: AbortSignal.timeout(requestTimeout) }), 'Gmail');
        return { filename, base64: String(attachment.data || '') };
      }];
    }).map((getAttachment) => getAttachment()));
    return {
      subject,
      body,
      received_at: typeof message.internalDate === 'string' && Number.isFinite(Number(message.internalDate))
        ? new Date(Number(message.internalDate)).toISOString()
        : new Date().toISOString(),
      attachments,
    };
  }));
}

export async function fetchGmailMessages(): Promise<OfficeEmailMessage[]> {
  if (hasGmailOauth()) {
    try {
      return await gmailOauthMessages();
    } catch (error) {
      if (!hasGmailImap()) throw error;
    }
  }
  if (hasGmailImap()) {
    return fetchImapMessages(
      process.env.GMAIL_IMAP_HOST || '',
      Number(process.env.GMAIL_IMAP_PORT) || 993,
      process.env.GMAIL_IMAP_USER || '',
      process.env.GMAIL_IMAP_PASS || '',
      '[Gmail]/Sent Mail',
    );
  }
  return [];
}

async function outlookGraphMessages(): Promise<OfficeEmailMessage[]> {
  const tokenResponse = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(process.env.OUTLOOK_TENANT_ID || '')}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.OUTLOOK_CLIENT_ID || '',
      client_secret: process.env.OUTLOOK_CLIENT_SECRET || '',
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    }),
    signal: AbortSignal.timeout(requestTimeout),
  });
  const token = await readJsonResponse(tokenResponse, 'Microsoft Graph OAuth');
  if (typeof token.access_token !== 'string') throw new Error('Microsoft Graph OAuth did not return an access token.');
  const headers = { Authorization: `Bearer ${token.access_token}` };
  const messagesUrl = new URL(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(process.env.OUTLOOK_USER_EMAIL || '')}/mailFolders/inbox/messages`);
  messagesUrl.searchParams.set('$top', '20');
  messagesUrl.searchParams.set('$orderby', 'receivedDateTime desc');
  messagesUrl.searchParams.set('$select', 'subject,body,receivedDateTime,hasAttachments');
  messagesUrl.searchParams.set('$expand', 'attachments($select=name,contentType,contentBytes)');
  const payload = await readJsonResponse(await fetch(messagesUrl, { headers, signal: AbortSignal.timeout(requestTimeout) }), 'Microsoft Graph');
  const rows = Array.isArray(payload.value) ? payload.value : [];
  return rows.map((row): OfficeEmailMessage => {
    const item = row && typeof row === 'object' ? row as Record<string, unknown> : {};
    const bodyData = item.body && typeof item.body === 'object' ? item.body as Record<string, unknown> : {};
    const body = String(bodyData.content || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
    const attachmentRows = item.attachments && typeof item.attachments === 'object' && 'value' in item.attachments
      ? (item.attachments as { value?: unknown }).value
      : item.attachments;
    const attachments = Array.isArray(attachmentRows) ? attachmentRows.flatMap((attachment) => {
      if (!attachment || typeof attachment !== 'object') return [];
      const file = attachment as Record<string, unknown>;
      return typeof file.name === 'string' && /\.xlsx?$/i.test(file.name) && typeof file.contentBytes === 'string'
        ? [{ filename: file.name, base64: file.contentBytes }]
        : [];
    }) : [];
    return {
      subject: String(item.subject || '(no subject)'),
      body: body.slice(0, 30_000),
      received_at: typeof item.receivedDateTime === 'string' ? item.receivedDateTime : new Date().toISOString(),
      attachments,
    };
  });
}

export async function fetchOutlookMessages(): Promise<OfficeEmailMessage[]> {
  if (hasOutlookGraph()) {
    try {
      return await outlookGraphMessages();
    } catch (error) {
      if (!hasOutlookImap()) throw error;
    }
  }
  if (hasOutlookImap()) {
    return fetchImapMessages(
      process.env.OUTLOOK_IMAP_HOST || '',
      Number(process.env.OUTLOOK_IMAP_PORT) || 993,
      process.env.OUTLOOK_IMAP_USER || '',
      process.env.OUTLOOK_IMAP_PASS || '',
      'Sent Items',
    );
  }
  return [];
}

export async function fetchMailshake(path: string, parameters: Record<string, string> = {}): Promise<Record<string, unknown>> {
  const url = new URL(`https://api.mailshake.com/2017-04-01/${path.replace(/^\/+/, '')}`);
  Object.entries(parameters).forEach(([key, value]) => url.searchParams.set(key, value));
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${process.env.MAILSHAKE_API_KEY || ''}` },
    signal: AbortSignal.timeout(requestTimeout),
  });
  return readJsonResponse(response, 'Mailshake');
}

export async function fetchSignNowDocuments(): Promise<Record<string, unknown>[]> {
  const url = new URL('https://api.signnow.com/user/documents');
  url.searchParams.set('sortby', 'recently_used');
  url.searchParams.set('order', 'desc');
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${process.env.SIGNNOW_ACCESS_TOKEN || ''}` },
    signal: AbortSignal.timeout(requestTimeout),
  });
  if (!response.ok) throw new Error(`SignNow returned HTTP ${response.status}.`);
  const payload: unknown = await response.json();
  if (Array.isArray(payload)) {
    return payload.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object');
  }
  if (payload && typeof payload === 'object') {
    const documents = (payload as Record<string, unknown>).documents;
    return Array.isArray(documents)
      ? documents.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
      : [];
  }
  throw new Error('SignNow returned an invalid response.');
}

export function extractSignNowLink(record: Record<string, unknown>): string {
  const candidates = [
    record.signing_link,
    record.invite_link,
    record.link,
    record.url,
    record.document_url,
  ];
  const inviteRows = Array.isArray(record.field_invites) ? record.field_invites : [];
  for (const invite of inviteRows) {
    if (invite && typeof invite === 'object') {
      const row = invite as Record<string, unknown>;
      candidates.push(row.signing_link, row.invite_link, row.link, row.url);
    }
  }
  const found = candidates.find((candidate) => typeof candidate === 'string' && /^https?:\/\//i.test(candidate));
  return typeof found === 'string' ? found : '';
}

export function extractSignNowDocumentName(record: Record<string, unknown>): string {
  return String(record.document_name || record.name || record.original_filename || '').trim();
}

export function extractSignNowDocumentId(record: Record<string, unknown>): string {
  return String(record.id || record.document_id || '').trim();
}

export function extractSignNowStatus(record: Record<string, unknown>): string {
  const invites = Array.isArray(record.field_invites) ? record.field_invites : [];
  const statuses = invites.flatMap((invite) => {
    if (!invite || typeof invite !== 'object') return [];
    const row = invite as Record<string, unknown>;
    const status = row.status ?? row.invite_status;
    return typeof status === 'string' ? [status] : [];
  });
  return statuses[0] || '';
}

export function closeImapSocket(socket: TLSSocket): void {
  socket.destroy();
}
