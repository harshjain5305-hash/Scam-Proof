import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { IncomingMessage, ServerResponse } from 'node:http';

function readRawBody(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function vercelApiDevPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'vercel-api-dev-bridge',
    configureServer(server: ViteDevServer) {
      // Populate server-side environment variables from .env / .env.local for local dev only.
      for (const [key, value] of Object.entries(env)) {
        if (process.env[key] === undefined) {
          process.env[key] = value;
        }
      }

      server.middlewares.use(async (req, res, next) => {
        const urlPath = req.url?.split('?')[0];
        if (urlPath !== '/api/health' && urlPath !== '/api/analyze') {
          next();
          return;
        }

        const modulePath = urlPath === '/api/health' ? '/api/health.ts' : '/api/analyze.ts';

        try {
          const mod = await server.ssrLoadModule(modulePath);
          const handler = mod.default as (
            vReq: Record<string, unknown>,
            vRes: Record<string, unknown>,
          ) => Promise<void> | void;

          let parsedBody: unknown = undefined;
          if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
            try {
              const raw = await readRawBody(req, 25 * 1024);
              const text = raw.toString('utf8');
              if (text.length > 0) {
                try {
                  parsedBody = JSON.parse(text);
                } catch {
                  parsedBody = text;
                }
              }
            } catch (err) {
              const status = (err as { statusCode?: number }).statusCode === 413 ? 413 : 400;
              sendJson(res, status, {
                error: status === 413 ? 'payload_too_large' : 'invalid_input',
                message:
                  status === 413
                    ? 'Request body exceeds the allowed size limit.'
                    : 'Unable to read request body.',
              });
              return;
            }
          }

          const vercelReq = {
            method: req.method,
            headers: req.headers,
            url: req.url,
            body: parsedBody,
            socket: req.socket,
          };

          let statusCode = 200;
          const vercelRes = {
            setHeader(name: string, value: string) {
              res.setHeader(name, value);
              return vercelRes;
            },
            status(code: number) {
              statusCode = code;
              res.statusCode = code;
              return vercelRes;
            },
            json(payload: unknown) {
              sendJson(res, statusCode, payload);
              return vercelRes;
            },
            send(payload: unknown) {
              if (!res.headersSent) {
                res.statusCode = statusCode;
              }
              res.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
              return vercelRes;
            },
            end() {
              if (!res.headersSent) {
                res.statusCode = statusCode;
              }
              res.end();
              return vercelRes;
            },
          };

          await handler(vercelReq, vercelRes);
        } catch (err) {
          server.ssrFixStacktrace(err as Error);
          console.error('[dev-api-bridge] handler error:', err instanceof Error ? err.message : 'unknown');
          if (!res.headersSent) {
            sendJson(res, 500, {
              error: 'upstream_unavailable',
              message: 'Local API handler encountered an unexpected error.',
            });
          }
        }
      });
    },
  };
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  if (!res.headersSent) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
  }
  res.end(JSON.stringify(payload));
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss(), vercelApiDevPlugin(env)],
  };
});
