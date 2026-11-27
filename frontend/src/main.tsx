/* ============================================================================
   main.tsx  -  the starting point of the whole app.

   Two jobs:

   1. Decide WHICH of the three screens to show.
   2. Keep THE ONE LIST OF NOTES that every screen shares.

   Keeping the notes here (instead of inside each screen) is what makes the
   app feel fast. When you save a note we just update this list in memory,
   so going back to the dashboard is instant - no "Loading..." anywhere.
============================================================================ */

import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import LoginSignup from "./LoginSignup";
import NotesList from "./NotesList";
import NoteEditor from "./NoteEditor";
import { getNotes, type Note } from "./api";
import "./index.css";

/* ----------------------------------------------------------------------------
   CACHING

   localStorage is a tiny storage box inside the browser that survives a page
   refresh. We keep two things in it:

     minidocs_email -> who is logged in  (so you stay logged in until logout)
     minidocs_notes -> a copy of the notes (so the dashboard appears instantly)

   The cache is only a COPY. The database is always the real truth, so right
   after showing the cache we quietly download the latest notes in the
   background and replace it.
---------------------------------------------------------------------------- */

function readCachedNotes(): Note[] {
  try {
    return JSON.parse(localStorage.getItem("minidocs_notes") || "[]");
  } catch {
    return []; // the cache was damaged, just start empty
  }
}

function App() {
  // Who is logged in? "" (empty) means nobody.
  const [email, setEmail] = useState(localStorage.getItem("minidocs_email") || "");

  // Every note of this user, newest first. Starts from the cache.
  const [notes, setNotes] = useState<Note[]>(readCachedNotes);

  // Which screen are we on, and which note is open (null = a new note).
  const [screen, setScreen] = useState<"list" | "editor">("list");
  const [openId, setOpenId] = useState<string | null>(null);

  // Should the editor open ready to type? The three dots menu uses this.
  const [startEditing, setStartEditing] = useState(false);

  // Whenever the notes change, write the new copy into the cache.
  // We skip this when nobody is logged in, so logging out really does
  // leave nothing behind on the device.
  useEffect(() => {
    if (email === "") {
      return;
    }
    localStorage.setItem("minidocs_notes", JSON.stringify(notes));
  }, [notes, email]);

  // When we know who is logged in, quietly fetch the latest notes from the
  // server. The user never waits for this, they are already looking at the cache.
  useEffect(() => {
    if (email === "") {
      return;
    }
    getNotes(email)
      .then((fresh) => setNotes(fresh))
      .catch(() => {
        // Offline or server down. The cached notes are still on screen,
        // so there is nothing useful to show the user here.
      });
  }, [email]);

  /* ------------------------- LOGIN AND LOGOUT ------------------------- */

  function handleLoggedIn(userEmail: string, userNotes: Note[]) {
    localStorage.setItem("minidocs_email", userEmail);
    setEmail(userEmail);
    setNotes(userNotes); // came along with the login reply
    setScreen("list");
  }

  function handleLogout() {
    localStorage.removeItem("minidocs_email");
    localStorage.removeItem("minidocs_notes"); // never leave notes behind
    setEmail("");
    setNotes([]);
  }

  /* ------------------- KEEPING THE LIST UP TO DATE -------------------
     The editor calls these two after it saves or deletes something, so the
     dashboard is already correct by the time we go back to it.
  ------------------------------------------------------------------- */

  // A note was created, edited, or simply opened -> put it at the top.
  function handleNoteChanged(changed: Note) {
    setNotes((current) => [
      changed,
      ...current.filter((n) => n.note_id !== changed.note_id),
    ]);
  }

  // A note was deleted -> take it out of the list.
  function handleNoteRemoved(noteId: string) {
    setNotes((current) => current.filter((n) => n.note_id !== noteId));
  }

  /* ----------------------- CHOOSE WHAT TO SHOW ----------------------- */

  // SCREEN 1: nobody is logged in
  if (email === "") {
    return <LoginSignup onLoggedIn={handleLoggedIn} />;
  }

  // SCREEN 3: a note is open. Find it in our list (null means a new note).
  if (screen === "editor") {
    const noteToOpen = notes.find((n) => n.note_id === openId) || null;
    return (
      <NoteEditor
        email={email}
        note={noteToOpen}
        startEditing={startEditing}
        onBack={() => setScreen("list")}
        onNoteChanged={handleNoteChanged}
        onNoteRemoved={handleNoteRemoved}
      />
    );
  }

  // SCREEN 2: the dashboard with all the notes
  return (
    <NotesList
      email={email}
      notes={notes}
      onNewNote={() => {
        setOpenId(null); // null means "brand new note"
        setStartEditing(true); // a new note is always ready to type in
        setScreen("editor");
      }}
      onOpenNote={(noteId: string, editNow: boolean) => {
        setOpenId(noteId);
        setStartEditing(editNow); // true when "Edit" was chosen from the menu
        setScreen("editor");
      }}
      onNoteRemoved={handleNoteRemoved}
      onLogout={handleLogout}
    />
  );
}

// Start React and put <App /> inside the <div id="root"> from index.html
createRoot(document.getElementById("root")!).render(<App />);
