# Google Docs clone

A small notes app built the MERN-style way, but on Cloudflare: a React + Vite
frontend talking to a single Cloudflare Worker API backed by a D1 (SQL) database.

It is deliberately written to be **easy to read**. There are no reusable
components, no routing library and no state library. Every screen is one file.

**Live app:** https://googledocs-clone.pages.dev
**Live API:** https://minidocs-api.locoai.workers.dev

---

## What it does

- One screen to **log in** or **create an account** (email + password)
- A **dashboard** of your notes as cards
- A **writing screen** styled like a Google Docs page, with real A4 sheets
- Create, read, edit and delete notes
- Everything is saved to a real database in the cloud

---

## The files

```
backend/
  schema.sql        the 3 database tables
  src/index.ts      THE WHOLE API - every endpoint is in this one file
  wrangler.jsonc    tells Cloudflare the name of the Worker and the database

frontend/
  index.html
  src/
    main.tsx          decides which of the 3 screens to show, holds the notes
    api.ts            every call to the backend lives here
    LoginSignup.tsx   SCREEN 1 - log in / create account
    NotesList.tsx     SCREEN 2 - the dashboard of cards
    NoteEditor.tsx    SCREEN 3 - reading and writing one note
    index.css         all the styling
```

---

## The API

Every endpoint is a **GET** request and all data is passed in the URL, so you
can test any of them by pasting the address into your browser.

| Endpoint | What it does |
|---|---|
| `/api/auth?email=&password=&mode=` | `mode=signup` makes an account, `mode=login` signs in. Also returns the user's notes |
| `/api/notes?email=` | Every note of one user, most recently edited first |
| `/api/note/create?email=&title=&content=` | Makes a note |
| `/api/note/open?email=&noteId=` | Reads one note |
| `/api/note/update?email=&noteId=&title=&content=` | Saves changes |
| `/api/note/delete?email=&noteId=` | Deletes a note |

Replies always look like `{ "ok": true, ... }` or `{ "ok": false, "error": "..." }`.

---

## The database

**users** — the email address is the primary key, so there is no separate user id.

| column | meaning |
|---|---|
| `email` | primary key |
| `password` | stored as a SHA-256 hash, never as plain text |
| `note_ids` | the list of note ids this user created |
| `created_at` | when the account was made |

**notes**

| column | meaning |
|---|---|
| `note_id` | primary key, a random unique id |
| `title` | the name of the note |
| `content` | the writing (may be empty) |
| `email` | who it belongs to |
| `created_at` | set once, never changes |
| `updated_at` | changes whenever the note is edited |

**rate_limits** — counts requests so nobody can spam the API. Run
`SELECT * FROM rate_limits;` while using the app to watch it work.

---

## Running it yourself

You need Node.js and a free Cloudflare account.

### Backend

```bash
cd backend
npm install
npx wrangler login

# make your own database, then put the id it prints into wrangler.jsonc
npx wrangler d1 create minidocs-db

# create the tables
npx wrangler d1 execute minidocs-db --remote --file=./schema.sql

npx wrangler deploy
```

### Frontend

```bash
cd frontend
npm install

# point the app at YOUR backend: change API_BASE at the top of src/api.ts

npm run dev     # http://localhost:5173
npm run build   # makes the dist/ folder
```

---

## Things worth noticing in the code

- **Every API is a GET.** In a real app, creating and deleting would use POST
  and DELETE. We use GET everywhere so you can test each one in the browser.
- **Passwords are hashed.** Look for `hashPassword` in `backend/src/index.ts`.
- **Rate limiting is just counting.** `isAllowed` keeps a counter per email and
  per device and resets it every 60 seconds.
- **The dashboard feels instant** because the login reply already contains the
  notes, and a copy is kept in the browser's `localStorage`.
- **The A4 pages** in `NoteEditor.tsx` are made by `splitIntoPages`, which cuts
  the writing into chunks of 34 lines, one per sheet of paper.

---

This is a learning project, not affiliated with Google.
