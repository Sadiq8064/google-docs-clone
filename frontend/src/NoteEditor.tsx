/* ============================================================================
   SCREEN 3 of 3  -  NoteEditor.tsx

   Laid out like Google Docs.

   On a LAPTOP you get a grey desk with real A4 sheets of paper on it. One
   sheet holds 34 lines. Write more than that and a second sheet appears
   underneath; delete the writing again and the extra sheet goes away.

   On a PHONE there is no room for a desk, so the writing simply fills the
   whole screen as one long page.

   The TITLE lives in the top bar next to the document icon. It has no box
   around it, just the hint "Untitled document", exactly like Google Docs.
   If you never type a title, the note is saved as "Untitled document".

   Three situations, all handled by this one file:
     1. NEW NOTE   (note is null)   -> you start typing straight away
     2. READING    an existing note -> nothing can be changed until you
                                       press the pencil button
     3. EDITING    that note        -> Save turns blue once you change
                                       something
   Going BACK also saves, so your writing is never lost.
============================================================================ */

import { useState, useEffect, useRef } from "react";
import { openNote, createNote, updateNote, deleteNote, formatWhen, type Note } from "./api";

type Props = {
  email: string;
  note: Note | null; // null means we are creating a brand new note
  startEditing: boolean; // true = open ready to type, instead of reading
  onBack: () => void;
  onNoteChanged: (note: Note) => void;
  onNoteRemoved: (noteId: string) => void;
};

/* ----------------------------------------------------------------------------
   ONE SHEET OF PAPER
   An A4 page is 21cm x 29.7cm, which on screen is about 794 x 1123 pixels.
   After the page margins there is room for 34 lines of writing.
---------------------------------------------------------------------------- */
const LINES_PER_PAGE = 34;

// The name we give a note when the user never typed a title.
const DEFAULT_TITLE = "Untitled document";

/* Cuts the writing into pages of 34 lines, one piece for each sheet. */
function splitIntoPages(text: string): string[] {
  const lines = text.split("\n");
  const pages: string[] = [];

  for (let i = 0; i < lines.length; i = i + LINES_PER_PAGE) {
    pages.push(lines.slice(i, i + LINES_PER_PAGE).join("\n"));
  }

  return pages.length === 0 ? [""] : pages; // always show at least one sheet
}

export default function NoteEditor({
  email,
  note,
  startEditing,
  onBack,
  onNoteChanged,
  onNoteRemoved,
}: Props) {
  const isNewNote = note === null;

  // What is in the title and the writing right now.
  // For an existing note we already have the text, so nothing has to load.
  const [title, setTitle] = useState(note === null ? "" : note.title);
  const [content, setContent] = useState(note === null ? "" : note.content);

  const [editing, setEditing] = useState(isNewNote || startEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Is this a phone? Phones get one long page instead of separate sheets.
  const [isPhone, setIsPhone] = useState(
    () => window.matchMedia("(max-width: 600px)").matches
  );

  // We need the real boxes on the page so we can make them taller as you type.
  const stackRef = useRef<HTMLDivElement>(null);

  /* ------------------- Notice when the window is resized ------------------- */
  useEffect(() => {
    const phoneSize = window.matchMedia("(max-width: 600px)");
    const handleChange = () => setIsPhone(phoneSize.matches);

    phoneSize.addEventListener("change", handleChange);
    return () => phoneSize.removeEventListener("change", handleChange);
  }, []);

  /* -------------------------------------------------------------------------
     Get a fresh copy of the note from the server, in case it was changed
     somewhere else. This happens quietly, the note is already on screen.
     The empty [] means "do this once, when the screen opens".
  ------------------------------------------------------------------------- */
  useEffect(() => {
    if (note === null) {
      return; // a brand new note does not exist on the server yet
    }

    openNote(email, note.note_id)
      .then((fresh) => {
        setTitle(fresh.title);
        setContent(fresh.content);
      })
      .catch(() => {
        // Not worth an error message, the note is already on screen.
      });
  }, []);

  /* -------------------------------------------------------------------------
     GROWING THE BOXES
     A sheet must never hide your words, so after every keystroke we make each
     writing box exactly as tall as the text inside it (and never shorter than
     a full page).
  ------------------------------------------------------------------------- */
  useEffect(() => {
    const boxes = stackRef.current?.querySelectorAll("textarea");
    if (!boxes) {
      return;
    }

    boxes.forEach((box) => {
      box.style.height = "auto"; // let it shrink first, so deleting works
      box.style.height = box.scrollHeight + "px";
    });
  }, [content, editing, isPhone]);

  /* ----------------------- WORKING OUT THE PAGES ----------------------- */
  // A phone shows everything on one page. A laptop gets separate sheets.
  const pages = isPhone ? [content] : splitIntoPages(content);

  // When you type on a sheet, put that sheet's words back into the full text.
  function handlePageChange(pageIndex: number, newText: string) {
    if (isPhone) {
      setContent(newText);
      return;
    }

    const allPages = splitIntoPages(content);
    allPages[pageIndex] = newText;
    setContent(allPages.join("\n"));
  }

  /* -------------------------------------------------------------------------
     HAS ANYTHING ACTUALLY CHANGED?
     This decides whether the Save button is blue (active) or grey.
  ------------------------------------------------------------------------- */
  const changed =
    note === null
      ? title.trim() !== "" || content !== "" // a new note with something in it
      : title !== note.title || content !== note.content;

  /* ----------------------------- SAVING ----------------------------- */
  async function save() {
    // No title? Then the note is called "Untitled document", like Google Docs.
    const finalTitle = title.trim() === "" ? DEFAULT_TITLE : title.trim();

    setError("");
    setSaving(true);

    try {
      const saved =
        note === null
          ? await createNote(email, finalTitle, content)
          : await updateNote(email, note.note_id, finalTitle, content);

      onNoteChanged(saved); // dashboard is now up to date
      onBack();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  /* ---------------------------- GOING BACK ----------------------------
     Back is also a Save, so you can never lose a note by tapping the arrow.
  -------------------------------------------------------------------- */
  async function handleBack() {
    if (changed) {
      await save(); // save() calls onBack() itself once it finishes
      return;
    }
    onBack();
  }

  /* ----------------------------- DELETING ----------------------------- */
  async function handleDelete() {
    if (note === null) {
      return;
    }

    try {
      await deleteNote(email, note.note_id);
      onNoteRemoved(note.note_id);
      onBack();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  /* -------------------------- THE SCREEN ITSELF -------------------------- */
  return (
    <>
      {/* ------- THE TOP BAR: back arrow, the TITLE, then the buttons ------- */}
      <header className="topbar">
        <button className="icon-btn" onClick={handleBack} title="Back">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path
              d="M19 12H5M12 19l-7-7 7-7"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {/* The same blue document logo used everywhere else in the app */}
        <svg className="topbar-logo" width="28" height="28" viewBox="0 0 24 24">
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" fill="#1a73e8" />
          <path d="M14 2l6 6h-6z" fill="#a8c7fa" />
          <path d="M8 12h8M8 15.5h8M8 19h5" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
        </svg>

        {/* While editing the title is a plain line of text you can type on.
            While reading it is just text. Either way there is no box. */}
        {editing ? (
          <input
            className="title-input"
            placeholder={DEFAULT_TITLE}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus={isNewNote}
          />
        ) : (
          <span className="title-text">{title === "" ? DEFAULT_TITLE : title}</span>
        )}

        {/* READING -> the pencil, which switches editing on */}
        {!editing && (
          <button className="icon-btn" onClick={() => setEditing(true)} title="Edit">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 20h4l10-10-4-4L4 16v4zM14 6l4 4"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}

        {/* EDITING -> the Save button. It is grey until something changes. */}
        {editing && (
          <button className="btn-save" onClick={save} disabled={!changed || saving}>
            {saving ? "Saving" : "Save"}
          </button>
        )}

        {/* The bin, only for notes that already exist */}
        {!isNewNote && (
          <button className="icon-btn danger" onClick={handleDelete} title="Delete">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
      </header>

      {/* ---- THE DESK (grey) with THE SHEETS OF PAPER (white) on top ---- */}
      <main className="desk">
        {error !== "" && <div className="error-box">{error}</div>}

        {/* One .sheet for each page of writing */}
        <div className="paper-stack" ref={stackRef}>
          {pages.map((pageText, pageIndex) => (
            <div className="sheet" key={pageIndex}>
              {editing ? (
                <textarea
                  className="writing-box"
                  placeholder={pageIndex === 0 ? "Start writing..." : ""}
                  value={pageText}
                  onChange={(e) => handlePageChange(pageIndex, e.target.value)}
                />
              ) : (
                <div className="writing-box">{pageText}</div>
              )}
            </div>
          ))}
        </div>
      </main>

      {/* The small "Created ... / Edited ..." line pinned at the bottom */}
      {note !== null && (
        <footer className="editor-footer">
          Created {formatWhen(note.created_at)} &middot; Edited {formatWhen(note.updated_at)}
        </footer>
      )}
    </>
  );
}
