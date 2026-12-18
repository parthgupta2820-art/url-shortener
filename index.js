const express = require('express');
const Database = require('better-sqlite3');
const crypto = require('crypto');
const { z } = require('zod');

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

app.use(express.json());

// ---------- Database ----------
const db = new Database(process.env.DB_PATH || 'urls.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS urls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    original_url TEXT NOT NULL,
    click_count INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_urls_original_url ON urls (original_url);
`);

const insertUrl = db.prepare(
  'INSERT INTO urls (code, original_url, expires_at) VALUES (?, ?, ?)'
);
const findByCode = db.prepare('SELECT * FROM urls WHERE code = ?');
const findPermanentByUrl = db.prepare(
  'SELECT * FROM urls WHERE original_url = ? AND expires_at IS NULL'
);
const incrementClicks = db.prepare(
  'UPDATE urls SET click_count = click_count + 1 WHERE id = ?'
);

// ---------- Validation ----------
const shortenSchema = z.object({
  url: z
    .string()
    .url('Must be a valid URL')
    .refine((u) => /^https?:\/\//i.test(u), 'URL must start with http:// or https://'),
  expiresInDays: z.number().int().positive().max(365).optional(),
});

// ---------- Helpers ----------
function generateCode() {
  return crypto.randomBytes(5).toString('base64url').slice(0, 6);
}

function isExpired(row) {
  return row.expires_at !== null && new Date(row.expires_at) <= new Date();
}

function toResponse(row) {
  return {
    code: row.code,
    shortUrl: `${BASE_URL}/${row.code}`,
    originalUrl: row.original_url,
    expiresAt: row.expires_at,
  };
}

// ---------- Routes ----------

// CREATE a short URL
app.post('/shorten', (req, res, next) => {
  try {
    const parsed = shortenSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { url, expiresInDays } = parsed.data;

    // Reuse the existing code if this URL was already shortened (no expiry)
    if (!expiresInDays) {
      const existing = findPermanentByUrl.get(url);
      if (existing) {
        return res.status(200).json(toResponse(existing));
      }
    }

    const expiresAt = expiresInDays
      ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateCode();
      try {
        insertUrl.run(code, url, expiresAt);
        return res
          .status(201)
          .json(toResponse({ code, original_url: url, expires_at: expiresAt }));
      } catch (err) {
        if (err.code !== 'SQLITE_CONSTRAINT_UNIQUE') throw err;
      }
    }
    res.status(500).json({ error: 'Could not generate a unique code' });
  } catch (err) {
    next(err);
  }
});

// STATS
app.get('/stats/:code', (req, res, next) => {
  try {
    const row = findByCode.get(req.params.code);
    if (!row) {
      return res.status(404).json({ error: 'Short URL not found' });
    }
    res.json({
      code: row.code,
      originalUrl: row.original_url,
      clickCount: row.click_count,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      expired: isExpired(row),
    });
  } catch (err) {
    next(err);
  }
});

// REDIRECT (keep last among routes)
app.get('/:code', (req, res, next) => {
  try {
    const row = findByCode.get(req.params.code);
    if (!row) {
      return res.status(404).json({ error: 'Short URL not found' });
    }
    if (isExpired(row)) {
      return res.status(410).json({ error: 'This short URL has expired' });
    }
    incrementClicks.run(row.id);
    res.redirect(302, row.original_url);
  } catch (err) {
    next(err);
  }
});

// ---------- Error handler (must be last) ----------
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

app.listen(PORT, () => {
  console.log(`Server running on ${BASE_URL}`);
});