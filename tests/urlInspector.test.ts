import { describe, expect, it } from 'vitest';
import {
  extractHtmlMetadata,
  extractHttpUrls,
  inspectSingleUrl,
  isBlockedIp,
  parseRdapDomainInfo,
  validateHostnameForSsrf,
} from '../lib/urlInspector.js';

describe('Live URL Inspector — extraction & SSRF guards', () => {
  it('extracts up to 2 unique HTTP/HTTPS URLs and ignores non-HTTP schemes', () => {
    const text =
      'Check https://example.com/a, javascript:alert(1), https://example.com/a, http://test.org/b, and https://third.net/c.';
    const urls = extractHttpUrls(text);
    expect(urls).toEqual(['https://example.com/a', 'http://test.org/b']);
  });

  it('blocks private, loopback, link-local, metadata, and IPv6 local IPs', () => {
    expect(isBlockedIp('127.0.0.1')).toBe(true);
    expect(isBlockedIp('10.0.0.5')).toBe(true);
    expect(isBlockedIp('172.16.5.1')).toBe(true);
    expect(isBlockedIp('192.168.1.10')).toBe(true);
    expect(isBlockedIp('169.254.169.254')).toBe(true);
    expect(isBlockedIp('100.64.0.1')).toBe(true);
    expect(isBlockedIp('::1')).toBe(true);
    expect(isBlockedIp('fe80::1')).toBe(true);
    expect(isBlockedIp('fd00::1')).toBe(true);
    expect(isBlockedIp('::ffff:127.0.0.1')).toBe(true);

    expect(isBlockedIp('93.184.216.34')).toBe(false);
    expect(isBlockedIp('1.1.1.1')).toBe(false);
  });

  it('rejects localhost and internal hostnames before DNS lookup', async () => {
    const localRes = await validateHostnameForSsrf('localhost');
    expect(localRes.safe).toBe(false);

    const internalRes = await inspectSingleUrl('http://169.254.169.254/latest/meta-data/');
    expect(internalRes.status).toBe('blocked');
    expect(internalRes.error).toContain('Blocked');
  });

  it('rejects domains that resolve to private IPs via DNS', async () => {
    const res = await validateHostnameForSsrf('rebind.example', (async () => [
      { address: '10.0.0.1', family: 4 },
    ]) as never);
    expect(res.safe).toBe(false);
  });
});

describe('Live URL Inspector — HTML & RDAP parsing', () => {
  it('extracts decoded page title and meta description', () => {
    const html = `
      <html>
        <head>
          <title>Bank &amp; KYC Portal</title>
          <meta name="description" content="Update your &quot;KYC&quot; details now." />
        </head>
        <body></body>
      </html>
    `;
    const meta = extractHtmlMetadata(html);
    expect(meta.title).toBe('Bank & KYC Portal');
    expect(meta.description).toBe('Update your "KYC" details now.');
  });

  it('parses RDAP registration date, domain age, and registrar', () => {
    const now = Date.parse('2026-12-06T00:00:00Z');
    const rdap = {
      events: [{ eventAction: 'registration', eventDate: '2026-11-26T00:00:00Z' }],
      entities: [
        {
          roles: ['registrar'],
          vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar Inc.']]],
        },
      ],
    };
    const info = parseRdapDomainInfo(rdap, now);
    expect(info.registered_at).toBe('2026-11-26');
    expect(info.domain_age_days).toBe(10);
    expect(info.registrar).toBe('Example Registrar Inc.');
  });
});
