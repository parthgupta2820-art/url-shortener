# URL Shortener

A REST API that turns long URLs into short codes and redirects visitors to the original link. Built with Node.js, Express, and SQLite.

## Features

- Create a short link from any `http://` or `https://` URL
- Redirect from the short code to the original URL
- Persistent storage in a SQLite database
- Input validation with Zod
- Unique short codes with automatic retry on collisions
- Centralized error handling

## Tech stack

- **Node.js** and **Express** for the server
- **SQLite** (`better-sqlite3`) for storage
- **Zod** for request validation

## Getting started

```bash
git clone https://github.com/YOUR-USERNAME/url-shortener.git
cd url-shortener
npm install
npm run dev
```

The server runs at `http://localhost:3000`. The database file `urls.db` is created automatically on first run.

## API

| Method | Route | Description | Success code |
|---|---|---|---|
| POST | `/shorten` | Create a short URL | 201 |
| GET | `/:code` | Redirect to the original URL | 302 |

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
  "originalUrl": "https://developer.mozilla.org/en-US/docs/Web/HTTP"
}
```

### Follow a short URL

```bash
curl -i http://localhost:3000/aB3xYz
```

Returns `302 Found` with a `Location` header pointing to the original URL.

### Error responses

| Code | Meaning |
|---|---|
| 400 | Missing or invalid `url` (must start with `http://` or `https://`) |
| 404 | Short code not found |
| 500 | Unexpected server error |

## Database schema

```sql
CREATE TABLE urls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  original_url TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

## What I learned

- Designing a SQL table and querying it with prepared statements (protects against SQL injection)
- Using a `UNIQUE` constraint and a retry loop to handle code collisions
- Validating request bodies with Zod
- How HTTP redirects work, and why 302 is used instead of 301
- Why route order matters in Express

## Roadmap

- [ ] Click counting
- [ ] Link expiry dates
- [ ] `GET /stats/:code` endpoint
- [ ] Deployment