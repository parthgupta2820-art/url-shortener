const express = require('express');
const Database = require('better-sqlite3');
const crypto = require('crypto');
const { z } = require('zod');

const app = express();
const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;

app.use(express.json());

// ---------- Database ----------
const db = new Database('urls.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS urls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    original_url TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

const insertUrl = db.prepare(
  'INSERT INTO urls (code, original_url) VALUES (?, ?)'
);
const findByCode = db.prepare('SELECT * FROM urls WHERE code = ?');

// ---------- Validation ----------
const shortenSchema = z.object({
  url: z
    .string()
    .url('Must be a valid URL')
    .refine((u) => /^https?:\/\//i.test(u), 'URL must start with http:// or https://'),
});

// ---------- Helpers ----------
function generateCode() {
  return crypto.randomBytes(5).toString('base64url').slice(0, 6);
}

// ---------- Routes ----------

// CREATE a short URL
app.post('/shorten', (req, res, next) => {
  try {
    const parsed = shortenSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { url } = parsed.data;

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateCode();
      try {
        insertUrl.run(code, url);
        return res.status(201).json({
          code,
          shortUrl: `${BASE_URL}/${code}`,
          originalUrl: url,
        });
      } catch (err) {
        if (err.code !== 'SQLITE_CONSTRAINT_UNIQUE') throw err;
        // code already exists, loop and try a new one
      }
    }
    res.status(500).json({ error: 'Could not generate a unique code' });
  } catch (err) {
    next(err);
  }
});

// REDIRECT (keep this after other routes, since /:code matches almost anything)
app.get('/:code', (req, res) => {
  const row = findByCode.get(req.params.code);
  if (!row) {
    return res.status(404).json({ error: 'Short URL not found' });
  }
  res.redirect(302, row.original_url);
});

// ---------- Error handler (must be last) ----------
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

app.listen(PORT, () => {
  console.log(`Server running on ${BASE_URL}`);
});