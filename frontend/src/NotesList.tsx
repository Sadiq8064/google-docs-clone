/* ============================================================================
   SCREEN 2 of 3  -  NotesList.tsx   (the dashboard)

   A top bar, then all the notes as cards.

      Laptop : several cards in a row, starting from the left.
               The writing is on TOP, the title strip at the BOTTOM.
      Phone  : two cards side by side.
               The title strip is on TOP and the writing below it.
               (That flip is one line of CSS: flex-direction: column-reverse)

   Every card is exactly the same size, whatever is written inside it.

   Each card also has a vertical three dots button. Pressing it opens a tiny
   menu with Edit and Delete. Pressing the card itself just opens the note.

   There is NO loading message here. main.tsx already has the notes, so the
   cards are on screen immediately.
============================================================================ */

import { useState } from "react";
import { deleteNote, type Note } from "./api";

type Props = {
  email: string;
  notes: Note[];
  onNewNote: () => void;
  onOpenNote: (noteId: string, startEditing: boolean) => void;
  onNoteRemoved: (noteId: string) => void;
  onLogout: () => void;
};

export default function NotesList({
  email,
  notes,
  onNewNote,
  onOpenNote,
  onNoteRemoved,
  onLogout,
}: Props) {
  // Is the profile box open?
  const [showProfile, setShowProfile] = useState(false);

  // Which card has its three dots menu open? null = none of them.
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  const [error, setError] = useState("");

  // Delete is called straight from this screen, from the little menu.
  async function handleDelete(note: Note) {
    setMenuOpenId(null);

    try {
      await deleteNote(email, note.note_id);
      onNoteRemoved(note.note_id); // take it out of the list straight away
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <>
      {/* ---------------------------- THE TOP BAR ---------------------------- */}
      <header className="topbar">
        <svg className="topbar-logo" width="30" height="30" viewBox="0 0 24 24">
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" fill="#1a73e8" />
          <path d="M14 2l6 6h-6z" fill="#a8c7fa" />
          <path d="M8 12h8M8 15.5h8M8 19h5" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
        </svg>

        <span className="topbar-name">Google Docs</span>
        <span className="chip">clone</span>
        <span className="topbar-gap" />

        <button className="avatar" onClick={() => setShowProfile(true)} title="Account">
          {email.charAt(0)}
        </button>
      </header>

      {/* --------------------------- THE NOTE CARDS --------------------------- */}
      <main className="page">
        {error !== "" && <div className="error-box">{error}</div>}

        {notes.length === 0 ? (
          <div className="empty">
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none">
              <path
                d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z"
                stroke="#dadce0"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path d="M14 3v6h6" stroke="#dadce0" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
            <h2>No notes yet</h2>
            <p>Tap the + button to write your first note.</p>
          </div>
        ) : (
          <>
            <h2 className="section-title">Recent notes</h2>

            <div className="notes-grid">
              {notes.map((note) => (
                <div
                  key={note.note_id}
                  className="note-card"
                  onClick={() => onOpenNote(note.note_id, false)}
                >
                  {/* A glimpse of what you wrote */}
                  <div className="note-card-body">
                    <div className="note-card-preview">{note.content}</div>
                  </div>

                  {/* The strip with the document icon, the title and the three dots */}
                  <div className="note-card-info">
                    {/* The same blue document logo that is in the top bar */}
                    <svg width="18" height="18" viewBox="0 0 24 24" className="note-card-icon">
                      <path
                        d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"
                        fill="#1a73e8"
                      />
                      <path d="M14 2l6 6h-6z" fill="#a8c7fa" />
                      <path
                        d="M8 12h8M8 15.5h8M8 19h5"
                        stroke="#fff"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    </svg>

                    <span className="note-card-title">{note.title}</span>

                    {/* stopPropagation stops this click from ALSO opening the note */}
                    <button
                      className="dots-btn"
                      title="More"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpenId(menuOpenId === note.note_id ? null : note.note_id);
                      }}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                        <circle cx="12" cy="5" r="1.8" />
                        <circle cx="12" cy="12" r="1.8" />
                        <circle cx="12" cy="19" r="1.8" />
                      </svg>
                    </button>

                    {/* The little Edit / Delete menu */}
                    {menuOpenId === note.note_id && (
                      <>
                        {/* An invisible sheet over the page. Clicking anywhere
                            else lands on this and closes the menu. */}
                        <div
                          className="menu-backdrop"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuOpenId(null);
                          }}
                        />
                        <div className="menu" onClick={(e) => e.stopPropagation()}>
                          <button
                            className="menu-item"
                            onClick={() => {
                              setMenuOpenId(null);
                              onOpenNote(note.note_id, true); // true = open ready to edit
                            }}
                          >
                            Edit
                          </button>
                          <button
                            className="menu-item danger"
                            onClick={() => handleDelete(note)}
                          >
                            Delete
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </main>

      {/* ------------------ THE ROUND + BUTTON (bottom right) ------------------ */}
      <button className="fab" onClick={onNewNote} title="New note">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
          <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>

      {/* --------------- THE PROFILE BOX IN THE MIDDLE OF THE SCREEN --------------- */}
      {showProfile && (
        <div className="overlay" onClick={() => setShowProfile(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <div className="avatar avatar-big">{email.charAt(0)}</div>
            <div className="dialog-email">{email}</div>
            <button className="btn-outline" onClick={onLogout}>
              Log out
            </button>
          </div>
        </div>
      )}
    </>
  );
}
