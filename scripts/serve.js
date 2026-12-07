import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

// Serve only build outputs. The Windows/Liquid workflow uses the loopback default.
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
]);
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';
const server = createServer(async (req, res) => {
  const file = files.get(req.url.split('?')[0]);
  if (!file || !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(new URL('../dist/' + file[0], import.meta.url));
    res.writeHead(200, {
      'Content-Type': file[1] + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Permissions-Policy': 'camera=(), microphone=(), xr-spatial-tracking=(self)',
      'X-Content-Type-Options': 'nosniff',
    }).end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(503).end('Build the demo before starting the preview.');
  }
});
server.listen(port, host, () => console.log('Serving production build at http://' + host + ':' + port));
