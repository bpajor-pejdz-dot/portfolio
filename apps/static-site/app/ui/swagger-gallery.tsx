"use client";

import { useRef } from "react";
import { SwaggerImage } from "./project-visuals";

export function SwaggerGallery() {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <figure className="gallery">
      <button ref={trigger} type="button" className="preview api" aria-label="Enlarge original Swagger screenshot" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        <SwaggerImage sizes="(max-width: 620px) 92vw, 65vw" eager />
      </button>
      <figcaption className="fig-note">Original Swagger screenshot from the project README · select to enlarge</figcaption>
      <dialog ref={dialog} className="zoom" aria-labelledby="swagger-title" onClose={() => trigger.current?.focus()}>
        <header><strong id="swagger-title">Original Swagger screenshot</strong><button className="close" type="button" aria-label="Close screenshot" onClick={() => dialog.current?.close()}>×</button></header>
        <SwaggerImage sizes="(max-width: 1050px) 100vw, 1000px" />
      </dialog>
    </figure>
  );
}
