# URL Shortener

A REST API that turns long URLs into short codes and redirects visitors to the original link, with click tracking and optional expiry. Built with Node.js, Express, and SQLite.

**Live demo:** https://url-shortener-6xft.onrender.com

> The demo runs on a free hosting tier. The first request after a period of inactivity can take about a minute, and stored links may be reset when the service restarts (see [Limitations](#limitations)).

## Features

- Create a short link from any `http://` or `https://` URL
- Redirect from the short code to the original URL
- Click counting for every redirect
- Optional link expiry (1 to 365 days), with a `410 Gone` response after expiry
- Stats endpoint showing clicks, creation date, and expiry status
- Duplicate handling: shortening the same URL again returns the existing code
- Persistent storage in a SQLite database
- Input validation with Zod
- Unique short codes with automatic retry on collisions
- Centralized error handling

## Tech stack

- **Node.js** and **Express** for the server
- **SQLite** (`better-sqlite3`) for storage
- **Zod** for request validation
- **Render** for hosting

## Getting started

```bash
git clone https://github.com/parthgupta2820-art/url-shortener.git
cd url-shortener
npm install
npm run dev
```

The server runs at `http://localhost:3000`. The database file `urls.db` is created automatically on first run.

### Environment variables

All variables are optional locally.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port the server listens on (set automatically by most hosts) |
| `BASE_URL` | `http://localhost:<PORT>` | Public address used to build `shortUrl` in responses |
| `DB_PATH` | `urls.db` | Location of the SQLite database file |

## API

| Method | Route | Description | Success code |
|---|---|---|---|
| POST | `/shorten` | Create a short URL (or return the existing one) | 201 (new) / 200 (existing) |
| GET | `/:code` | Redirect to the original URL and count the click | 302 |
| GET | `/stats/:code` | Get click count and details for a short URL | 200 |

### Create a short URL

```bash
curl -X POST http://localhost:3000/shorten \
  -H "Content-Type: application/json" \
  -d '{"url":"https://developer.mozilla.org/en-US/docs/Web/HTTP"}'
```

Response:

```json
{
  "code": "aB3xYz",
  "shortUrl": "http://localhost:3000/aB3xYz",
  "originalUrl": "https://developer.mozilla.org/en-US/docs/Web/HTTP",
  "expiresAt": null
}
```

### Create a link that expires

Add `expiresInDays` (a whole number from 1 to 365):

```bash
curl -X POST http://localhost:3000/shorten \
  -H "Content-Type: application/json" \
  -d '{"url":"https://expressjs.com","expiresInDays":7}'
```

If the same URL is submitted again without an expiry, the API returns the existing code with status `200` instead of creating a new one.

### Follow a short URL

```bash
curl -i http://localhost:3000/aB3xYz
```

Returns `302 Found` with a `Location` header pointing to the original URL, and increases the click count by one.

### Get stats

```bash
curl http://localhost:3000/stats/aB3xYz
```

Response:

```json
{
  "code": "aB3xYz",
  "originalUrl": "https://developer.mozilla.org/en-US/docs/Web/HTTP",
  "clickCount": 2,
  "createdAt": "2026-12-17 09:30:00",
  "expiresAt": null,
  "expired": false
}
```

### Error responses

| Code | Meaning |
|---|---|
| 400 | Missing or invalid `url` (must start with `http://` or `https://`), or invalid `expiresInDays` |
| 404 | Short code not found |
| 410 | Short link has expired |
| 500 | Unexpected server error |

## Database schema

```sql
CREATE TABLE urls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  original_url TEXT NOT NULL,
  click_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_urls_original_url ON urls (original_url);
```

## Deployment

Deployed on Render as a web service:

- **Build command:** `npm install`
- **Start command:** `npm start`
- **Environment variable:** `BASE_URL` set to the public service URL (without a trailing slash)

## Limitations

- Free hosting tiers use an ephemeral filesystem, so the SQLite file (and every stored link) can be reset when the service restarts or redeploys.
- Free services spin down when idle, so the first request after a pause is slow.
- Click counts record total clicks only, with no per-visitor or per-day breakdown.

Moving to a hosted database such as PostgreSQL would solve the first limitation.

## What I learned

- Designing a SQL table and querying it with prepared statements (protects against SQL injection)
- Using a `UNIQUE` constraint and a retry loop to handle code collisions
- Adding an index to speed up lookups, and the trade-off of extra indexes
- Updating a counter atomically in SQL (`click_count = click_count + 1`) instead of in JavaScript
- Validating request bodies with Zod, including custom rules
- How HTTP redirects work, and why 302 is used instead of 301
- Choosing accurate status codes (`200` vs `201`, `404` vs `410`)
- Reading configuration from environment variables and deploying a Node.js app
- Why route order matters in Express

## Roadmap

- [x] Click counting
- [x] Link expiry dates
- [x] `GET /stats/:code` endpoint
- [x] Deployment
- [ ] Move to PostgreSQL for persistent hosted storage
- [ ] Rate limiting
- [ ] Automated tests