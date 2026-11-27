/* ============================================================================
   api.ts  -  every call to our backend lives in this one file.

   The three screens never use fetch() directly. They just call the functions
   below, for example:  const notes = await getNotes(email)
   That keeps the screens clean and easy to read.
============================================================================ */

// The address of our backend Worker.
// If you deploy your own backend, change this one line.
const API_BASE = "https://minidocs-api.locoai.workers.dev";

// This is the shape of one note. It matches the columns in the database.
export type Note = {
  note_id: string;
  title: string;
  content: string;
  email: string;
  created_at: string; // never changes
  updated_at: string; // changes when the note is opened or edited
};

/* ----------------------------------------------------------------------------
   The one helper that actually talks to the internet.

   Remember: in this project EVERY api is a GET request and we send the data
   inside the URL, like  /api/notes?email=sadiq@gmail.com
---------------------------------------------------------------------------- */
async function callApi(path: string, params: Record<string, string>) {
  // Build the full URL and add each parameter safely after the "?"
  const url = new URL(API_BASE + path);
  for (const key of Object.keys(params)) {
    url.searchParams.set(key, params[key]);
  }

  const response = await fetch(url.toString());
  const data = await response.json();

  // Our backend always replies with { ok: true, ... } or { ok: false, error }
  // If it is not ok, we "throw" the error so the screen can show a message.
  if (!data.ok) {
    throw new Error(data.error || "Something went wrong. Please try again.");
  }

  return data;
}

/* ----------------------------------------------------------------------------
   THE SIX FUNCTIONS OUR SCREENS USE
---------------------------------------------------------------------------- */

// 1) Log in, or create a brand new account.
//    `mode` tells the backend which button the user pressed:
//       "login"  -> the account must already exist
//       "signup" -> the email must be free
//    The backend also sends back all the notes of this user, so the dashboard
//    can show them straight away without a second trip to the server.
export async function loginOrSignup(
  email: string,
  password: string,
  mode: "login" | "signup"
) {
  const data = await callApi("/api/auth", { email, password, mode });
  return {
    email: data.email as string,
    mode: data.mode as "signup" | "login", // "signup" = account was just created
    notes: data.notes as Note[],
  };
}

// 2) Get all notes of one user. The newest one comes first.
export async function getNotes(email: string): Promise<Note[]> {
  const data = await callApi("/api/notes", { email });
  return data.notes as Note[];
}

// 3) Make a new note. Title is compulsory, content can be empty.
export async function createNote(email: string, title: string, content: string): Promise<Note> {
  const data = await callApi("/api/note/create", { email, title, content });
  return data.note as Note;
}

// 4) Read one note. This also refreshes its "updated" time on the server,
//    which is why a note you just opened moves to the top of the list.
export async function openNote(email: string, noteId: string): Promise<Note> {
  const data = await callApi("/api/note/open", { email, noteId });
  return data.note as Note;
}

// 5) Save changes to a note that already exists.
export async function updateNote(
  email: string,
  noteId: string,
  title: string,
  content: string
): Promise<Note> {
  const data = await callApi("/api/note/update", { email, noteId, title, content });
  return data.note as Note;
}

// 6) Delete a note for ever.
export async function deleteNote(email: string, noteId: string): Promise<void> {
  await callApi("/api/note/delete", { email, noteId });
}

/* ----------------------------------------------------------------------------
   A tiny date helper, kept here so all three screens can use it.
   Turns "2026-11-28T09:15:30.000Z" into something a human can read,
   like "Edited 2:45 PM" for today or "Edited 28 Nov" for an older note.
---------------------------------------------------------------------------- */
export function formatWhen(isoDate: string): string {
  const date = new Date(isoDate);
  const today = new Date();

  const isToday =
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  return date.toLocaleDateString([], { day: "numeric", month: "short" });
}
