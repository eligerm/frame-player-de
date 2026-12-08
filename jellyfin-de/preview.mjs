// SPDX-License-Identifier: GPL-3.0-or-later
// Development-only, loopback-only static preview. No media or processing API.
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
const files = new Map([
    ['/', ['web/index.html', 'text/html']],
    ['/index.html', ['web/index.html', 'text/html']],
    ['/de-menu.css', ['web/de-menu.css', 'text/css']],
    ['/de-menu.mjs', ['web/de-menu.mjs', 'text/javascript']],
    ['/audio-profile.mjs', ['audio-profile.mjs', 'text/javascript']]
]);
const server = createServer(async (req, res) => {
    const item = files.get(new URL(req.url, 'http://localhost').pathname);
    if (req.method !== 'GET' || !item) { res.writeHead(404).end(); return; }
    try {
        const body = await readFile(fileURLToPath(new URL(item[0], import.meta.url)));
        res.writeHead(200, { 'Content-Type': item[1], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'none'" }).end(body);
    } catch { res.writeHead(500).end('Preview file unavailable'); }
});
server.listen(18766, '127.0.0.1', () => console.log('Isolated DE menu: http://127.0.0.1:18766'));
