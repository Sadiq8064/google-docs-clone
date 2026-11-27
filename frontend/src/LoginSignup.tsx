/* ============================================================================
   SCREEN 1 of 3  -  LoginSignup.tsx

   This single screen is both the Login page and the Create account page.
   A piece of state called `mode` decides which one we are showing:

       mode = "login"   -> the account must already exist
       mode = "signup"  -> the email must be free

   The link at the bottom flips between the two. Both of them call the SAME
   backend API, just with a different `mode` value, so there is only one API
   to learn.
============================================================================ */

import { useState } from "react";
import { loginOrSignup, type Note } from "./api";

type Props = {
  // We hand the parent both the email AND the notes that came with the reply.
  onLoggedIn: (email: string, notes: Note[]) => void;
};

export default function LoginSignup({ onLoggedIn }: Props) {
  const [mode, setMode] = useState<"login" | "signup">("login");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Runs when the form is sent (the button, or the Enter key).
  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault(); // stop the browser reloading the page
    setError("");
    setBusy(true);

    try {
      const result = await loginOrSignup(email.trim(), password, mode);
      // Worked! Pass the email and the notes up to main.tsx, which shows the
      // dashboard. Because the notes came with this reply, the dashboard can
      // draw them immediately.
      onLoggedIn(result.email, result.notes);
    } catch (err) {
      // For example "No account found..." or "Wrong password..."
      setError((err as Error).message);
    }

    setBusy(false);
  }

  // Swap between Login and Create account, and clear any old error message.
  function switchMode() {
    setMode(mode === "login" ? "signup" : "login");
    setError("");
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        {/* The blue document logo */}
        <svg className="logo" width="54" height="54" viewBox="0 0 24 24">
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" fill="#1a73e8" />
          <path d="M14 2l6 6h-6z" fill="#a8c7fa" />
          <path
            d="M8 12h8M8 15.5h8M8 19h5"
            stroke="#fff"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>

        {/* The app name with a small "clone" tag sitting next to it */}
        <div className="brand">
          <h1>Google Docs</h1>
          <span className="chip">clone</span>
        </div>

        <p className="subtitle">
          {mode === "login" ? "Sign in to your notes" : "Create your account"}
        </p>

        {/* Only drawn when there is something to complain about */}
        {error !== "" && <div className="error-box">{error}</div>}

        <input
          className="field"
          type="email"
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <input
          className="field"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={4}
        />

        <button className="btn-primary" type="submit" disabled={busy}>
          {busy ? "Please wait..." : mode === "login" ? "Login" : "Create account"}
        </button>

        {/* The link that flips between the two modes */}
        <p className="switch-line">
          {mode === "login" ? "New here?" : "Already have an account?"}{" "}
          <button type="button" className="link-btn" onClick={switchMode}>
            {mode === "login" ? "Create account" : "Login"}
          </button>
        </p>
      </form>
    </div>
  );
}
