"use client";

import Link from "next/link";
import { useRef, useState } from "react";

export function PortfolioChat() {
  const launcher = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button ref={launcher} type="button" className="launch" aria-haspopup="dialog" aria-controls="portfolio-chat" aria-expanded={open}
        onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z" />
        </svg>{" "}<span className="word">Explore this work</span>
      </button>
      <dialog ref={dialog} id="portfolio-chat" className="chat" aria-labelledby="portfolio-chat-label"
        onClose={() => { setOpen(false); launcher.current?.focus(); }}>
        <header>
          <strong id="portfolio-chat-label">Explore this work</strong>
          <button type="button" className="close" aria-label="Close panel" onClick={() => dialog.current?.close()}>×</button>
        </header>
        <div className="inside">
          <p>Find projects, writing and contact details.</p>
          <Link className="btn" href="/search" onClick={() => dialog.current?.close()}>Search the portfolio</Link>
        </div>
      </dialog>
    </>
  );
}
