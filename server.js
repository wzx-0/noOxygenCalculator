import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'android', 'app', 'src', 'main', 'assets', 'public');
const INDEX_HTML = path.join(PUBLIC_DIR, 'index.html');

if (!fs.existsSync(INDEX_HTML)) {
  console.error(`[server] Missing static bundle entry: ${INDEX_HTML}`);
  process.exit(1);
}

const app = express();

app.use(
  express.static(PUBLIC_DIR, {
    index: 'index.html',
    fallthrough: true,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.mmd')) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      } else if (filePath.endsWith('.webp')) {
        res.setHeader('Content-Type', 'image/webp');
      }
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }),
);

app.use((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (path.extname(req.path)) {
    return res.status(404).end();
  }
  return res.sendFile(INDEX_HTML);
});

app.listen(PORT, HOST, () => {
  console.log(`[server] ONI Module Planner running at http://${HOST}:${PORT}`);
});
