import Link from "next/link";
import type { ReactNode } from "react";
import { PublicNav } from "./public-nav";
import { PortfolioChat } from "./portfolio-chat";
import "./public-site.css";

export function SiteFrame({ children }: { children: ReactNode }) {
  return (
    <div className="portfolio-site">
      <a className="skip" href="#main">Skip to content</a>
      <header className="wrap top">
        <Link className="brand" href="/">Błażej Pajor<span>.</span></Link>
        <PublicNav />
      </header>
      <main id="main" className="wrap" tabIndex={-1}>{children}</main>
      <footer className="wrap footer">
        <span>Błażej Pajor · Kraków, Poland</span>
        <div className="footer-links"><Link href="/contact">Contact</Link></div>
      </footer>
      <PortfolioChat />
    </div>
  );
}

export function PageIntro({ eyebrow, title, body, crumb }: {
  eyebrow: string;
  title: string;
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
