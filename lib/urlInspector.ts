import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import { sanitizeTextInput, type UrlInspectionResult } from '../shared/schema.js';

export const MAX_INSPECTED_URLS = 2;
export const URL_INSPECT_TIMEOUT_MS = 4_000;
const MAX_HTML_BYTES = 64 * 1024;
const MAX_REDIRECTS = 2;

const URL_REGEX = /https?:\/\/[^\s<>"'`]+/gi;

export function extractHttpUrls(text: string, maxUrls: number = MAX_INSPECTED_URLS): string[] {
  const matches = text.match(URL_REGEX) ?? [];
  const seen = new Set<string>();
  const results: string[] = [];

  for (const raw of matches) {
    const cleaned = raw.replace(/[),.;!?'"\]]+$/, '');
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      const canonical = parsed.toString();
      if (!seen.has(canonical)) {
        seen.add(canonical);
        results.push(canonical);
        if (results.length >= maxUrls) break;
      }
    } catch {
      // Ignore malformed URLs
    }
  }

  return results;
}

export function isBlockedIp(ip: string): boolean {
  const trimmed = ip.trim().toLowerCase();
  if (!trimmed) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (trimmed.startsWith('::ffff:')) {
    const v4Part = trimmed.slice(7);
    if (net.isIPv4(v4Part)) {
      return isBlockedIpv4(v4Part);
    }
  }

  if (net.isIPv4(trimmed)) {
    return isBlockedIpv4(trimmed);
  }

  if (net.isIPv6(trimmed)) {
    if (trimmed === '::1' || trimmed === '::') return true;
    // Unique local (fc00::/7 -> fc.. or fd..) and link-local (fe80::/10 -> fe8..feb)
    if (trimmed.startsWith('fc') || trimmed.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(trimmed)) return true;
    return false;
  }

  return true;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((p) => !Number.isFinite(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT

  return false;
}

export async function validateHostnameForSsrf(
  hostname: string,
  lookupFn: typeof dns.lookup = dns.lookup,
): Promise<{ safe: true; address: string } | { safe: false; reason: string }> {
  const host = hostname.trim().toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { safe: false, reason: 'Blocked local or internal hostname.' };
  }

  if (net.isIP(host)) {
    return isBlockedIp(host)
      ? { safe: false, reason: 'Blocked private or reserved IP address.' }
      : { safe: true, address: host };
  }

  try {
    const records = await lookupFn(host, { all: true });
    if (!Array.isArray(records) || records.length === 0) {
      return { safe: false, reason: 'Domain did not resolve to any IP address.' };
    }
    for (const rec of records) {
      if (isBlockedIp(rec.address)) {
        return { safe: false, reason: 'Blocked domain resolving to private or reserved IP.' };
      }
    }
    return { safe: true, address: records[0].address };
  } catch {
    return { safe: false, reason: 'DNS resolution failed.' };
  }
}

function getRegistrableDomain(hostname: string): string {
  const parts = hostname.toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  // Handle common two-level public suffixes like .co.in, .co.uk, .com.au
  const lastTwo = parts.slice(-2).join('.');
  if (['co.in', 'org.in', 'net.in', 'gov.in', 'co.uk', 'org.uk', 'com.au'].includes(lastTwo)) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
}

function decodeHtmlEntities(input: string): string {
  const strippedTags = input.replace(/<[^>]*>/g, '');
  const decoded = strippedTags
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&nbsp;', ' ');
  return sanitizeTextInput(decoded).replace(/\s+/g, ' ').trim();
}

export function extractHtmlMetadata(html: string): {
  title: string | null;
  description: string | null;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1]).slice(0, 140) : null;

  const metaMatch =
    html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i,
    ) ??
    html.match(
      /<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["'][^>]*>/i,
    );
  const description = metaMatch?.[1]
    ? decodeHtmlEntities(metaMatch[1]).slice(0, 240)
    : null;

  return {
    title: title && title.length > 0 ? title : null,
    description: description && description.length > 0 ? description : null,
  };
}

export function parseRdapDomainInfo(
  rdapJson: unknown,
  nowMs: number = Date.now(),
): {
  registered_at: string | null;
  domain_age_days: number | null;
  registrar: string | null;
} {
  if (!rdapJson || typeof rdapJson !== 'object') {
    return { registered_at: null, domain_age_days: null, registrar: null };
  }
  const record = rdapJson as Record<string, unknown>;

  let registeredAt: string | null = null;
  let domainAgeDays: number | null = null;
  if (Array.isArray(record.events)) {
    for (const ev of record.events) {
      if (
        ev &&
        typeof ev === 'object' &&
        (ev as Record<string, unknown>).eventAction === 'registration' &&
        typeof (ev as Record<string, unknown>).eventDate === 'string'
      ) {
        const dateStr = (ev as Record<string, unknown>).eventDate as string;
        const parsedMs = Date.parse(dateStr);
        if (Number.isFinite(parsedMs)) {
          registeredAt = new Date(parsedMs).toISOString().slice(0, 10);
          domainAgeDays = Math.max(0, Math.floor((nowMs - parsedMs) / 86_400_000));
          break;
        }
      }
    }
  }

  let registrar: string | null = null;
  if (Array.isArray(record.entities)) {
    for (const entity of record.entities) {
      if (!entity || typeof entity !== 'object') continue;
      const ent = entity as Record<string, unknown>;
      const roles = Array.isArray(ent.roles) ? ent.roles : [];
      if (!roles.includes('registrar')) continue;

      const vcard = Array.isArray(ent.vcardArray) ? ent.vcardArray[1] : null;
      if (Array.isArray(vcard)) {
        for (const prop of vcard) {
          if (Array.isArray(prop) && prop[0] === 'fn' && typeof prop[3] === 'string') {
            registrar = sanitizeTextInput(prop[3]).slice(0, 120);
            break;
          }
        }
      }
      if (registrar) break;
    }
  }

  return { registered_at: registeredAt, domain_age_days: domainAgeDays, registrar };
}

async function fetchRdapInfo(
  hostname: string,
  signal: AbortSignal,
): Promise<{
  registered_at: string | null;
  domain_age_days: number | null;
  registrar: string | null;
}> {
  const domain = getRegistrableDomain(hostname);
  const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
    signal,
    headers: { Accept: 'application/rdap+json, application/json' },
  });
  if (!res.ok) {
    return { registered_at: null, domain_age_days: null, registrar: null };
  }
  const data = (await res.json()) as unknown;
  return parseRdapDomainInfo(data);
}

function inspectTls(
  hostname: string,
  port: number,
  timeoutMs: number,
): Promise<{
  ssl_valid: boolean | null;
  ssl_issuer: string | null;
  ssl_expires_at: string | null;
}> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (result: {
      ssl_valid: boolean | null;
      ssl_issuer: string | null;
      ssl_expires_at: string | null;
    }) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };

    const socket = tls.connect({
      host: hostname,
      port,
      servername: hostname,
      rejectUnauthorized: false,
      timeout: timeoutMs,
    });

    socket.once('secureConnect', () => {
      const cert = socket.getPeerCertificate();
      const issuer = cert?.issuer
        ? (cert.issuer.O || cert.issuer.CN || null)
        : null;
      const expiresAt = cert?.valid_to
        ? new Date(cert.valid_to).toISOString().slice(0, 10)
        : null;

      done({
        ssl_valid: socket.authorized,
        ssl_issuer: typeof issuer === 'string' ? sanitizeTextInput(issuer).slice(0, 100) : null,
        ssl_expires_at: expiresAt,
      });
    });

    socket.once('timeout', () => {
      done({ ssl_valid: null, ssl_issuer: null, ssl_expires_at: null });
    });

    socket.once('error', () => {
      done({ ssl_valid: false, ssl_issuer: null, ssl_expires_at: null });
    });
  });
}

async function fetchPageMeta(
  initialUrl: string,
  signal: AbortSignal,
): Promise<{
  http_status: number | null;
  final_domain: string | null;
  redirected: boolean;
  page_title: string | null;
  meta_description: string | null;
}> {
  let currentUrl = initialUrl;
  const initialDomain = new URL(initialUrl).hostname.toLowerCase();
  let redirected = false;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal,
      headers: {
        'User-Agent': 'ScamProof-URL-Inspector/1.0',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) {
        return {
          http_status: res.status,
          final_domain: new URL(currentUrl).hostname.toLowerCase(),
          redirected,
          page_title: null,
          meta_description: null,
        };
      }
      const nextUrl = new URL(location, currentUrl);
      if (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') {
        throw new Error('Blocked non-HTTP redirect.');
      }
      const ssrf = await validateHostnameForSsrf(nextUrl.hostname);
      if (!ssrf.safe) {
        throw new Error(ssrf.reason);
      }
      redirected = true;
      currentUrl = nextUrl.toString();
      continue;
    }

    const finalDomain = new URL(currentUrl).hostname.toLowerCase();
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      return {
        http_status: res.status,
        final_domain: finalDomain,
        redirected: redirected || finalDomain !== initialDomain,
        page_title: null,
        meta_description: null,
      };
    }

    const reader = res.body?.getReader();
    let html = '';
    if (reader) {
      const decoder = new TextDecoder('utf-8', { fatal: false });
      let bytesRead = 0;
      while (bytesRead < MAX_HTML_BYTES) {
        const { value, done } = await reader.read();
        if (done || !value) break;
        bytesRead += value.byteLength;
        html += decoder.decode(value, { stream: true });
      }
      await reader.cancel().catch(() => {});
    }

    const { title, description } = extractHtmlMetadata(html);
    return {
      http_status: res.status,
      final_domain: finalDomain,
      redirected: redirected || finalDomain !== initialDomain,
      page_title: title,
      meta_description: description,
    };
  }

  return {
    http_status: null,
    final_domain: null,
    redirected,
    page_title: null,
    meta_description: null,
  };
}

export async function inspectSingleUrl(
  rawUrl: string,
  timeoutMs: number = URL_INSPECT_TIMEOUT_MS,
): Promise<UrlInspectionResult> {
  const parsed = new URL(rawUrl);
  const domain = parsed.hostname.toLowerCase();

  const ssrfCheck = await validateHostnameForSsrf(domain);
  if (!ssrfCheck.safe) {
    return {
      url: rawUrl,
      domain,
      status: 'blocked',
      http_status: null,
      final_domain: null,
      redirected: false,
      domain_age_days: null,
      registered_at: null,
      registrar: null,
      ssl_valid: null,
      ssl_issuer: null,
      ssl_expires_at: null,
      page_title: null,
      meta_description: null,
      error: ssrfCheck.reason,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException('URL inspection timed out', 'TimeoutError'));
  }, timeoutMs);

  try {
    const tlsPort = parsed.port ? Number.parseInt(parsed.port, 10) : 443;
    const [rdapRes, tlsRes, pageRes] = await Promise.allSettled([
      fetchRdapInfo(domain, controller.signal),
      parsed.protocol === 'https:'
        ? inspectTls(domain, Number.isFinite(tlsPort) ? tlsPort : 443, timeoutMs - 200)
        : Promise.resolve({ ssl_valid: false, ssl_issuer: null, ssl_expires_at: null }),
      fetchPageMeta(rawUrl, controller.signal),
    ]);

    const rdap =
      rdapRes.status === 'fulfilled'
        ? rdapRes.value
        : { registered_at: null, domain_age_days: null, registrar: null };
    const ssl =
      tlsRes.status === 'fulfilled'
        ? tlsRes.value
        : { ssl_valid: null, ssl_issuer: null, ssl_expires_at: null };
    const page =
      pageRes.status === 'fulfilled'
        ? pageRes.value
        : {
            http_status: null,
            final_domain: null,
            redirected: false,
            page_title: null,
            meta_description: null,
          };

    const pageError =
      pageRes.status === 'rejected'
        ? pageRes.reason instanceof Error
          ? pageRes.reason.message
          : 'Failed to fetch page metadata.'
        : null;

    return {
      url: rawUrl,
      domain,
      status: pageRes.status === 'rejected' && rdap.registered_at === null ? 'error' : 'ok',
      ...page,
      ...rdap,
      ...ssl,
      error: pageError,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function inspectUrlsFromText(text: string): Promise<UrlInspectionResult[]> {
  const urls = extractHttpUrls(text, MAX_INSPECTED_URLS);
  if (urls.length === 0) return [];
  return Promise.all(urls.map((u) => inspectSingleUrl(u)));
}
