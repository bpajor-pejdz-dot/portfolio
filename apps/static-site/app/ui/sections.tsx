import type { ReactNode } from "react";

export function PageIntro({ eyebrow, title, body, crumb }: {
  eyebrow: string;
  title: ReactNode;
  body?: string;
  crumb?: ReactNode;
}) {
  return (
    <header className="page-head">
      {crumb}
      <span className="mono eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      {body && <p className="lede">{body}</p>}
    </header>
  );
}

export function SectionHead({ title, link, id }: { title: string; link?: ReactNode; id?: string }) {
  return <header className="section-head"><h2 id={id}>{title}</h2>{link}</header>;
}
