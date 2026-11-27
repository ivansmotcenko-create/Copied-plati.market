import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

// Простой in-memory кэш на 10 минут
const cache = new Map();
const TTL = 10 * 60 * 1000;

async function cachedFetch(url) {
  const now = Date.now();
  const hit = cache.get(url);
  if (hit && now - hit.t < TTL) return hit.v;
  const res = await fetch(url, { headers: { 'User-Agent': 'SteamMarket/1.0' } });
  if (!res.ok) throw new Error(`Steam ${res.status}`);
  const data = await res.json();
  cache.set(url, { t: now, v: data });
  return data;
}

// Категории: топ продаж, новинки, скидки
app.get('/api/featured', async (req, res) => {
  try {
    const cc = (req.query.cc || 'ru').toLowerCase();
    const l = req.query.l || 'russian';
    const data = await cachedFetch(
      `https://store.steampowered.com/api/featuredcategories?cc=${cc}&l=${l}`
    );
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Полная инфа об игре
app.get('/api/game/:appid', async (req, res) => {
  try {
    const cc = (req.query.cc || 'ru').toLowerCase();
    const l = req.query.l || 'russian';
    const data = await cachedFetch(
      `https://store.steampowered.com/api/appdetails?appids=${req.params.appid}&cc=${cc}&l=${l}`
    );
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Поиск игр
app.get('/api/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').slice(0, 100);
    const cc = (req.query.cc || 'ru').toLowerCase();
    const l = req.query.l || 'russian';
    const data = await cachedFetch(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(q)}&l=${l}&cc=${cc}`
    );
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`\n🎮 Steam Market → http://localhost:${PORT}\n`);
});
