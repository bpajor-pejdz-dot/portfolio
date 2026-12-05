"use client";

import { useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";

const topics = ["Project or role", "Question about a project", "Something else"];

const subscribe = () => () => {};

export function ContactForm({ recipient }: { recipient: string }) {
  const interactive = useSyncExternalStore(subscribe, () => true, () => false);
  const [preview, setPreview] = useState<{ topic: string; email: string; message: string } | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const message = String(data.get("message") ?? "").trim();
    if (!message) {
      const field = event.currentTarget.elements.namedItem("message") as HTMLTextAreaElement;
      field.setCustomValidity("Enter a message.");
      field.reportValidity();
      return;
    }
    setPreview({ topic: String(data.get("topic")), email: String(data.get("email")).trim(), message });
  }

  return (
    <form className="form" onSubmit={submit} onChange={() => { if (preview) setPreview(null); }} aria-labelledby="contact-form-heading">
      <h2 className="form-heading" id="contact-form-heading">Start a message</h2>
      <div className="form-fields">
        <label>Topic<select name="topic">{topics.map((topic) => <option key={topic}>{topic}</option>)}</select></label>
        <label>Your email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      </div>
      <label>Message<textarea name="message" rows={4} required maxLength={1500} onInput={(event) => event.currentTarget.setCustomValidity("")} /></label>
      <button type="submit" className="btn" disabled={!interactive}>Preview message</button>
      <p className="small">Preview your message here, then open a draft in your email app.</p>
      <div role="status">{preview && <p>Preview ready. Nothing has been sent.</p>}</div>
      {preview && <div className="contact-preview">
        <strong>{preview.topic}</strong>
        <blockquote>{preview.message}</blockquote>
        <a className="textlink" href={`mailto:${recipient}?subject=${encodeURIComponent(preview.topic)}&body=${encodeURIComponent(`${preview.message}\n\nReply to: ${preview.email}`)}`}>
          Open email draft →
        </a>
      </div>}
    </form>
  );
}
