"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { apiUrl } from "../../api-url";
import { canSubmitComment, normalizeCommentDraft } from "./comment-form-model";

declare global {
  interface Window {
    turnstile?: {
      render: (
        element: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback": () => void;
          "error-callback": () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

type Comment = {
  id: string;
  displayName: string;
  body: string;
  createdAt: string;
};

const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const turnstileScriptSrc = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export function CommentsSection({ slug }: { slug: string }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "sent" | "error">("idle");
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetId = useRef<string | null>(null);

  const draft = { displayName, body };
  const canSubmit = canSubmitComment(draft) && status !== "submitting" && (!turnstileSiteKey || turnstileToken.length > 0);

  useEffect(() => {
    let isMounted = true;
    fetch(apiUrl(`/posts/${slug}/comments`))
      .then((response) => (response.ok ? response.json() : []))
      .then((data: Comment[]) => {
        if (isMounted) {
          setComments(data);
        }
      })
      .catch(() => {
        if (isMounted) {
          setComments([]);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!turnstileSiteKey || !turnstileRef.current || turnstileWidgetId.current) {
      return;
    }

    let cancelled = false;

    function renderTurnstile() {
      if (cancelled || !turnstileRef.current || !window.turnstile || turnstileWidgetId.current) {
        return;
      }
      turnstileWidgetId.current = window.turnstile.render(turnstileRef.current, {
        sitekey: turnstileSiteKey,
        callback: setTurnstileToken,
        "expired-callback": () => setTurnstileToken(""),
        "error-callback": () => setTurnstileToken("")
      });
    }

    if (window.turnstile) {
      renderTurnstile();
    } else {
      let script = document.querySelector<HTMLScriptElement>(`script[src="${turnstileScriptSrc}"]`);
      if (!script) {
        script = document.createElement("script");
        script.src = turnstileScriptSrc;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", renderTurnstile, { once: true });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmitComment(draft)) {
      return;
    }

    setStatus("submitting");
    const normalized = normalizeCommentDraft(draft);

    try {
      const response = await fetch(apiUrl(`/posts/${slug}/comments`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...normalized, turnstileToken })
      });
      if (!response.ok) {
        throw new Error("comment rejected");
      }
      setDisplayName("");
      setBody("");
      setStatus("sent");
      setTurnstileToken("");
      window.turnstile?.reset(turnstileWidgetId.current ?? undefined);
    } catch {
      setStatus("error");
    }
  }

  return (
    <section className="discussion">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono eyebrow">Comments</p>
          <h2 className="discussion-heading">Discussion</h2>
        </div>
        <p className="font-mono small">{comments.length} approved</p>
      </div>

      <div className="mt-5 grid gap-3">
        {comments.length === 0 ? (
          <div className="discussion-item">
            <p className="small">No approved comments yet.</p>
          </div>
        ) : null}

        {comments.map((comment) => (
          <article key={comment.id} className="discussion-item">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="discussion-author">{comment.displayName}</h3>
              <time className="font-mono small" dateTime={comment.createdAt}>
                {new Date(comment.createdAt).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}
              </time>
            </div>
            <p className="mt-3 whitespace-pre-wrap small">{comment.body}</p>
          </article>
        ))}
      </div>

      <form onSubmit={submitComment} className="mt-6 form">
        <div>
          <label htmlFor="comment-display-name" className="text-sm font-medium">
            Display name
          </label>
          <input
            id="comment-display-name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            autoComplete="name"
            className="mt-2"
          />
        </div>
        <div>
          <label htmlFor="comment-body" className="text-sm font-medium">
            Comment
          </label>
          <textarea
            id="comment-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={4}
            className="mt-2 resize-y"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {turnstileSiteKey ? <div ref={turnstileRef} className="min-h-16" /> : null}
          <button
            type="submit"
            disabled={!canSubmit}
            className="btn disabled:cursor-not-allowed disabled:opacity-60"
          >
            {status === "submitting" ? "Submitting..." : "Submit comment"}
          </button>
          {status === "sent" ? <p className="small">Comment sent for moderation.</p> : null}
          {status === "error" ? <p className="discussion-error">Comment could not be sent. Try again later.</p> : null}
        </div>
      </form>
    </section>
  );
}
