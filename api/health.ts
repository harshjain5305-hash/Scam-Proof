import type { VercelRequest, VercelResponse } from '@vercel/node';

export default function handler(req: VercelRequest, res: VercelResponse): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET') {
    res.status(405).json({
      error: 'method_not_allowed',
      message: 'Method not allowed. Use GET.',
    });
    return;
  }

  res.status(200).json({ ok: true });
}
