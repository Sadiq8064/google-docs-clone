/* ============================================================================
   MiniDocs - Backend API
   ----------------------------------------------------------------------------
   One single file. Runs on a Cloudflare Worker, stores data in a D1 database.

   IMPORTANT (teaching note):
   Every endpoint below is a GET request and all the data is sent through the
   URL as query parameters (?email=...&title=...). Normally you would use
   POST / PUT / DELETE for this, but we are keeping everything as GET so that
   you can test each API by simply pasting the URL into your browser.

   ENDPOINTS
   ---------
   GET /api/auth?email=&password=&mode=      -> login or sign up, AND get the notes
                                                mode is "login" or "signup"
   GET /api/notes?email=                     -> all notes of a user (newest first)
   GET /api/note/create?email=&title=&content=
   GET /api/note/open?email=&noteId=         -> read one note
   GET /api/note/update?email=&noteId=&title=&content=
   GET /api/note/delete?email=&noteId=

   RATE LIMITING
   -------------
   We count requests in the `rate_limits` table so nobody can spam the API:
     - 100 requests per minute from one device (IP address)
     - 10  login attempts per minute for one email id
   Cross the limit and you get status 429 = "Too Many Requests".
============================================================================ */

// The "env" object holds everything we connected in wrangler.jsonc.
// We connected one D1 database and named the binding "DB".
type Env = {
  DB: D1Database; // our SQL database
};

// Shape of one row in the "notes" table.
type NoteRow = {
  note_id: string;
  title: string;
  content: string;
  email: string;
  created_at: string;
  updated_at: string;
};

/* ----------------------------------------------------------------------------
   SMALL HELPERS
---------------------------------------------------------------------------- */

// These headers let our frontend (which lives on a different domain)
// call this API from the browser. This is called CORS.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// Every reply from our API is JSON, so we make one helper for it.
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

// Reply used whenever somebody crosses a rate limit.
// 429 is the official HTTP status code for "Too Many Requests".
function tooManyRequests(message: string): Response {
  return json({ ok: false, error: message }, 429);
}

// Current date + time as a string like "2026-11-28T09:15:30.000Z"
function now(): string {
  return new Date().toISOString();
}

// Makes a random unique id for a note, for example "n_lx8f2k1a9x3b"
function makeNoteId(): string {
  return "n_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
}

// We never store the real password. We store a SHA-256 "hash" of it.
// A hash is a one-way scramble: same password always gives the same scramble,
// but you cannot turn the scramble back into the password.
async function hashPassword(password: string): Promise<string> {
  const bytes = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/* ----------------------------------------------------------------------------
   RATE LIMITING

   The idea is very simple: we keep a COUNTER for every "who".
   "who" is just a piece of text we choose, called the key. For example:
       "api:49.37.2.8"            -> counting one device
       "auth:sadiq@gmail.com"     -> counting login tries for one account

   Each counter lives for a 60 second "window". When the window is over we
   throw the old count away and start again from 1.
---------------------------------------------------------------------------- */

// Change these numbers if you want the app to be stricter or more relaxed.
const GENERAL_MAX = 100; // at most 100 requests...
const GENERAL_WINDOW = 60; // ...every 60 seconds, from one device

const AUTH_MAX = 10; // at most 10 login attempts...
const AUTH_WINDOW = 60; // ...every 60 seconds, for one email id

// Returns true  -> you are allowed, carry on.
// Returns false -> you crossed the limit, stop here.
async function isAllowed(
  db: D1Database,
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<boolean> {
  const nowMs = Date.now();

  // Once in a while, throw away counters nobody has touched for an hour,
  // so this table does not keep growing forever.
  if (Math.random() < 0.02) {
    await db
      .prepare("DELETE FROM rate_limits WHERE window_start < ?")
      .bind(nowMs - 60 * 60 * 1000)
      .run();
  }

  // Do we already have a counter for this key?
  const row = await db
    .prepare("SELECT hits, window_start FROM rate_limits WHERE rl_key = ?")
    .bind(key)
    .first<{ hits: number; window_start: number }>();

  const windowMs = windowSeconds * 1000;

  // Either there is no counter yet, or the old 60 second window has finished.
  // In both cases we start a brand new window with a count of 1.
  if (!row || nowMs - row.window_start >= windowMs) {
    await db
      .prepare(
        "INSERT OR REPLACE INTO rate_limits (rl_key, hits, window_start) VALUES (?, 1, ?)"
      )
      .bind(key, nowMs)
      .run();
    return true;
  }

  // The window is still running and they already used up all their requests.
  if (row.hits >= maxRequests) {
    return false;
  }

  // Still inside the limit, so add 1 to the counter and let them through.
  await db
    .prepare("UPDATE rate_limits SET hits = hits + 1 WHERE rl_key = ?")
    .bind(key)
    .run();
  return true;
}

/* ----------------------------------------------------------------------------
   THE WORKER
   Cloudflare calls fetch() for every request that hits our API.
---------------------------------------------------------------------------- */

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // The browser sends an "OPTIONS" request first to check CORS. Say yes.
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: CORS_HEADERS });
    }

    // We only allow GET in this project.
    if (request.method !== "GET") {
      return json({ ok: false, error: "Only GET requests are allowed" }, 405);
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const q = url.searchParams; // everything after the "?" in the URL

    try {
      /* ====================================================================
         RATE LIMIT 1 of 2  -  the general one
         Every single request passes through here first. The key is the
         visitor's IP address, so one device gets 100 requests per minute
         no matter which endpoint it calls.
      ==================================================================== */
      const ip = request.headers.get("CF-Connecting-IP") || "unknown-ip";

      const allowed = await isAllowed(env.DB, "api:" + ip, GENERAL_MAX, GENERAL_WINDOW);
      if (!allowed) {
        return tooManyRequests("Too many requests. Please wait a minute and try again.");
      }

      /* ====================================================================
         1) AUTH  ->  /api/auth?email=...&password=...&mode=login|signup
         One single API handles both buttons on the first screen.
         The `mode` tells us which button the user pressed:

           mode=signup  -> make a new account.
                           If the email is already taken, say so.
           mode=login   -> log in to an account that already exists.
                           If there is no such email, say so.

         We never send the password back.

         We DO send the user's notes along with the reply. That way the app
         already has the notes the moment the user lands on the dashboard,
         so they never see a "Loading..." message.
      ==================================================================== */
      if (path === "/api/auth") {
        const email = (q.get("email") || "").trim().toLowerCase();
        const password = q.get("password") || "";
        // Anything that is not exactly "signup" is treated as a login.
        const wantsSignup = q.get("mode") === "signup";

        if (!email || !password) {
          return json({ ok: false, error: "Email and password are required" }, 400);
        }
        if (!email.includes("@") || !email.includes(".")) {
          return json({ ok: false, error: "Please enter a valid email id" }, 400);
        }
        if (password.length < 4) {
          return json({ ok: false, error: "Password must be at least 4 characters" }, 400);
        }

        /* ------------------------------------------------------------------
           RATE LIMIT 2 of 2  -  the strict one
           The key here is the email id, not the IP. That means a hacker cannot
           keep guessing one person's password from lots of different devices:
           after 10 attempts in a minute, that email is locked out for a while.
        ------------------------------------------------------------------ */
        const authAllowed = await isAllowed(env.DB, "auth:" + email, AUTH_MAX, AUTH_WINDOW);
        if (!authAllowed) {
          return tooManyRequests(
            "Too many login attempts for this email. Please wait a minute and try again."
          );
        }

        const hashed = await hashPassword(password);

        // Does this email already exist in the users table?
        const existing = await env.DB.prepare(
          "SELECT email, password FROM users WHERE email = ?"
        )
          .bind(email)
          .first<{ email: string; password: string }>();

        /* ---- The user pressed "Create account" ---- */
        if (wantsSignup) {
          if (existing) {
            return json(
              { ok: false, error: "An account with this email already exists. Please log in instead." },
              409
            );
          }

          await env.DB.prepare(
            "INSERT INTO users (email, password, note_ids, created_at) VALUES (?, ?, '[]', ?)"
          )
            .bind(email, hashed, now())
            .run();

          // A brand new account has no notes yet, so we send an empty list.
          return json({
            ok: true,
            mode: "signup",
            email,
            message: "Account created successfully",
            notes: [],
          });
        }

        /* ---- The user pressed "Login" ---- */
        if (!existing) {
          return json(
            { ok: false, error: "No account found with this email. Please create an account first." },
            404
          );
        }

        // The account exists, so check the password.
        if (existing.password !== hashed) {
          return json({ ok: false, error: "Wrong password. Please try again." }, 401);
        }

        // Password was correct. Grab this user's notes (newest first) and
        // send them together with the login reply.
        const userNotes = await env.DB.prepare(
          `SELECT note_id, title, content, email, created_at, updated_at
             FROM notes
            WHERE email = ?
            ORDER BY updated_at DESC`
        )
          .bind(email)
          .all<NoteRow>();

        return json({
          ok: true,
          mode: "login",
          email,
          message: "Login successful",
          notes: userNotes.results,
        });
      }

      /* ====================================================================
         2) GET ALL NOTES  ->  /api/notes?email=...
         Returns the notes sorted by "updated_at", newest at the top.
      ==================================================================== */
      if (path === "/api/notes") {
        const email = (q.get("email") || "").trim().toLowerCase();
        if (!email) return json({ ok: false, error: "email is required" }, 400);

        const result = await env.DB.prepare(
          `SELECT note_id, title, content, email, created_at, updated_at
             FROM notes
            WHERE email = ?
            ORDER BY updated_at DESC`
        )
          .bind(email)
          .all<NoteRow>();

        return json({ ok: true, count: result.results.length, notes: result.results });
      }

      /* ====================================================================
         3) CREATE A NOTE  ->  /api/note/create?email=...&title=...&content=...
         Title is compulsory. Content is optional (can be empty).
      ==================================================================== */
      if (path === "/api/note/create") {
        const email = (q.get("email") || "").trim().toLowerCase();
        const title = (q.get("title") || "").trim();
        const content = q.get("content") || "";

        if (!email) return json({ ok: false, error: "email is required" }, 400);
        if (!title) return json({ ok: false, error: "Title is required" }, 400);

        // Make sure the user really exists.
        const user = await env.DB.prepare("SELECT note_ids FROM users WHERE email = ?")
          .bind(email)
          .first<{ note_ids: string }>();
        if (!user) return json({ ok: false, error: "User not found" }, 404);

        const noteId = makeNoteId();
        const timestamp = now();

        // created_at and updated_at start out exactly the same.
        await env.DB.prepare(
          `INSERT INTO notes (note_id, title, content, email, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
          .bind(noteId, title, content, email, timestamp, timestamp)
          .run();

        // Also remember this note id inside the user's own row.
        const noteIds: string[] = JSON.parse(user.note_ids);
        noteIds.push(noteId);
        await env.DB.prepare("UPDATE users SET note_ids = ? WHERE email = ?")
          .bind(JSON.stringify(noteIds), email)
          .run();

        return json({
          ok: true,
          message: "Note created",
          note: {
            note_id: noteId,
            title,
            content,
            email,
            created_at: timestamp,
            updated_at: timestamp,
          },
        });
      }

      /* ====================================================================
         4) OPEN ONE NOTE  ->  /api/note/open?email=...&noteId=...
         This only READS the note. Simply opening something you wrote is not
         a change, so created_at and updated_at are both left alone and the
         dashboard keeps its order.
      ==================================================================== */
      if (path === "/api/note/open") {
        const email = (q.get("email") || "").trim().toLowerCase();
        const noteId = q.get("noteId") || "";

        if (!email || !noteId) {
          return json({ ok: false, error: "email and noteId are required" }, 400);
        }

        const note = await env.DB.prepare(
          `SELECT note_id, title, content, email, created_at, updated_at
             FROM notes WHERE note_id = ? AND email = ?`
        )
          .bind(noteId, email)
          .first<NoteRow>();

        if (!note) return json({ ok: false, error: "Note not found" }, 404);

        return json({ ok: true, note });
      }

      /* ====================================================================
         5) UPDATE A NOTE  ->  /api/note/update?email=&noteId=&title=&content=
         created_at stays the same forever, only updated_at changes.
      ==================================================================== */
      if (path === "/api/note/update") {
        const email = (q.get("email") || "").trim().toLowerCase();
        const noteId = q.get("noteId") || "";
        const title = (q.get("title") || "").trim();
        const content = q.get("content") || "";

        if (!email || !noteId) {
          return json({ ok: false, error: "email and noteId are required" }, 400);
        }
        if (!title) return json({ ok: false, error: "Title is required" }, 400);

        const note = await env.DB.prepare(
          "SELECT created_at FROM notes WHERE note_id = ? AND email = ?"
        )
          .bind(noteId, email)
          .first<{ created_at: string }>();

        if (!note) return json({ ok: false, error: "Note not found" }, 404);

        const timestamp = now();
        await env.DB.prepare(
          "UPDATE notes SET title = ?, content = ?, updated_at = ? WHERE note_id = ?"
        )
          .bind(title, content, timestamp, noteId)
          .run();

        return json({
          ok: true,
          message: "Note updated",
          note: {
            note_id: noteId,
            title,
            content,
            email,
            created_at: note.created_at,
            updated_at: timestamp,
          },
        });
      }

      /* ====================================================================
         6) DELETE A NOTE  ->  /api/note/delete?email=...&noteId=...
      ==================================================================== */
      if (path === "/api/note/delete") {
        const email = (q.get("email") || "").trim().toLowerCase();
        const noteId = q.get("noteId") || "";

        if (!email || !noteId) {
          return json({ ok: false, error: "email and noteId are required" }, 400);
        }

        const deleted = await env.DB.prepare(
          "DELETE FROM notes WHERE note_id = ? AND email = ?"
        )
          .bind(noteId, email)
          .run();

        if (deleted.meta.changes === 0) {
          return json({ ok: false, error: "Note not found" }, 404);
        }

        // Remove the id from the user's list of note ids as well.
        const user = await env.DB.prepare("SELECT note_ids FROM users WHERE email = ?")
          .bind(email)
          .first<{ note_ids: string }>();

        if (user) {
          const noteIds: string[] = JSON.parse(user.note_ids);
          const cleaned = noteIds.filter((id) => id !== noteId);
          await env.DB.prepare("UPDATE users SET note_ids = ? WHERE email = ?")
            .bind(JSON.stringify(cleaned), email)
            .run();
        }

        return json({ ok: true, message: "Note deleted", noteId });
      }

      /* ====================================================================
         HOME PAGE - a tiny help screen so you can see the API is alive.
      ==================================================================== */
      if (path === "/" || path === "/api") {
        return json({
          ok: true,
          name: "MiniDocs API",
          endpoints: [
            "/api/auth?email=&password=",
            "/api/notes?email=",
            "/api/note/create?email=&title=&content=",
            "/api/note/open?email=&noteId=",
            "/api/note/update?email=&noteId=&title=&content=",
            "/api/note/delete?email=&noteId=",
          ],
        });
      }

      // Nothing matched the URL.
      return json({ ok: false, error: "Route not found: " + path }, 404);
    } catch (err) {
      // If anything unexpected breaks, send the message back so we can debug.
      return json({ ok: false, error: "Server error: " + (err as Error).message }, 500);
    }
  },
};
