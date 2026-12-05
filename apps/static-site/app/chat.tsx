"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

type Reply = { text: string; link?: { href: string; label: string } };

const prompts = ["What does Pay Management do?", "Jaki jest kontakt do autora?"];

export function PortfolioChat({ replay }: { replay: boolean }) {
  const title = replay ? "Ask about this work" : "Explore this work";
  const launcher = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Array<{ question: string; reply: Reply }>>([]);

  useEffect(() => {
    const scrollable = inside.current;
    if (scrollable && messages.length) scrollable.scrollTop = scrollable.scrollHeight;
  }, [messages]);

  async function ask(value: string) {
    const next = value.trim().slice(0, 250);
    if (!next) return;
    let reply: Reply;
    const lang = /[ąćęłńóśźż]|\b(jak|jaki|czy|kontakt|gdzie|podaj|co|ile)\b/i.test(next) ? "pl" : "en";
    try {
      const response = await fetch("/api/ask", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({question:next,lang}), signal:AbortSignal.timeout(4000)});
      if (!response.ok) throw new Error("Replay unavailable");
      const result = await response.json();
      const source = result.citations?.[0];
      reply = {text:result.text, link:source ? {href:new URL(source).pathname + new URL(source).hash,label:"Source / Źródło"} : {href:"/search/",label:"Search / Szukaj"}};
    } catch {
      reply = {text:lang==="pl"?"Replay niedostępny.":"Replay unavailable.",link:{href:"/search/",label:"Search / Szukaj"}};
    }
    setMessages((previous) => [...previous, { question: next, reply }]);
    setQuestion("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ask(question);
  }

  return (
    <>
      <button ref={launcher} type="button" className="launch" aria-haspopup="dialog" aria-controls="portfolio-chat" aria-expanded={open}
        onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z" />
        </svg>{" "}<span className="word">{title}</span>
      </button>
      <dialog ref={dialog} id="portfolio-chat" className="chat" aria-labelledby="portfolio-chat-label"
        onClose={() => { setOpen(false); launcher.current?.focus(); }}>
        <header>
          <div><strong id="portfolio-chat-label">{title}</strong>{replay && <small>Offline replay · no live AI</small>}</div>
          <button type="button" className="close" aria-label={replay ? "Close chat" : "Close panel"} onClick={() => dialog.current?.close()}>×</button>
        </header>
        {replay ? <>
        <div ref={inside} className="inside">
          <p>Try a question about a project.</p>
          <div className="prompts">
            {prompts.map((prompt) => <button key={prompt} type="button" onClick={() => ask(prompt)}>{prompt}</button>)}
          </div>
          <div className="log" role="log" aria-label="Conversation">
            {messages.map(({ question, reply }, index) => (
              <div key={index}>
                <p><strong>You</strong>{question}</p>
                <p><strong>Replay</strong>{reply.text}
                  {reply.link && <><br /><Link href={reply.link.href} onClick={() => dialog.current?.close()}>{reply.link.label}</Link></>}
                </p>
              </div>
            ))}
          </div>
        </div>
        <form onSubmit={submit}>
          <label className="sr" htmlFor="portfolio-chat-input">Question</label>
          <input id="portfolio-chat-input" required maxLength={250} placeholder="Type a question…" value={question} onChange={(event) => setQuestion(event.target.value)} />
          <button className="btn" type="submit">Send</button>
        </form>
        </> : <div className="inside">
          <p>Find projects, writing and contact details.</p>
          <Link className="btn" href="/search/" onClick={() => dialog.current?.close()}>Search the portfolio</Link>
        </div>}
      </dialog>
    </>
  );
}
