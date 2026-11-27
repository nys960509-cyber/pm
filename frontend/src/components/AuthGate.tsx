"use client";

import { useEffect, useState, type FormEvent } from "react";
import { KanbanBoard } from "@/components/KanbanBoard";
import { SESSION_EXPIRED_EVENT } from "@/lib/api";

type User = { id: string; username: string };
type AuthState = "checking" | "signed-out" | "signed-in";

export const AuthGate = () => {
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [user, setUser] = useState<User | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let isCurrent = true;

    fetch("/api/auth/me")
      .then(async (response) => {
        if (!isCurrent) return;
        if (response.ok) {
          setUser((await response.json()) as User);
          setAuthState("signed-in");
        } else {
          setAuthState("signed-out");
          if (response.status !== 401) {
            setError("Could not check your sign-in. Please try again.");
          }
        }
      })
      .catch(() => {
        if (!isCurrent) return;
        setAuthState("signed-out");
        setError("Could not reach the server. Please try signing in again.");
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    const endSession = () => {
      setUser(null);
      setPassword("");
      setError("Your session has ended. Please sign in again.");
      setAuthState("signed-out");
    };

    window.addEventListener(SESSION_EXPIRED_EVENT, endSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, endSession);
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (response.status === 401) {
        setError("Username or password is incorrect.");
        return;
      }
      if (!response.ok) {
        setError("Could not sign in. Please try again.");
        return;
      }
      setUser((await response.json()) as User);
      setAuthState("signed-in");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        setError("Could not sign out. Please try again.");
        return;
      }
      setUser(null);
      setPassword("");
      setAuthState("signed-out");
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  };

  if (authState === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-[var(--gray-text)]" role="status">
        Checking sign-in…
      </main>
    );
  }

  if (authState === "signed-in" && user) {
    return (
      <div>
        <div className="mx-auto flex max-w-[1500px] items-center justify-end gap-4 px-6 pt-5 text-sm text-[var(--gray-text)]">
          <span>Signed in as {user.username}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-full border border-[var(--stroke)] px-4 py-2 font-semibold text-[var(--navy-dark)] transition hover:border-[var(--primary-blue)]"
          >
            Log out
          </button>
        </div>
        {error && <p className="text-center text-sm text-red-700" role="alert">{error}</p>}
        <KanbanBoard />
      </div>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--surface)] px-6 py-12">
      <section className="w-full max-w-md rounded-3xl border border-[var(--stroke)] bg-white p-8 shadow-[var(--shadow)]">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--gray-text)]">
          Project workspace
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-[var(--navy-dark)]">
          Kanban Studio
        </h1>
        <p className="mt-2 text-sm leading-6 text-[var(--gray-text)]">
          Sign in to open your project board.
        </p>
        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          <div>
            <label className="mb-2 block text-sm font-semibold text-[var(--navy-dark)]" htmlFor="username">
              Username
            </label>
            <input
              id="username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
              className="w-full rounded-xl border border-[var(--stroke)] px-4 py-3 text-sm text-[var(--navy-dark)] outline-none focus:border-[var(--primary-blue)]"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold text-[var(--navy-dark)]" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              className="w-full rounded-xl border border-[var(--stroke)] px-4 py-3 text-sm text-[var(--navy-dark)] outline-none focus:border-[var(--primary-blue)]"
            />
          </div>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-full bg-[var(--secondary-purple)] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-wait disabled:opacity-70"
          >
            {isSubmitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
};
