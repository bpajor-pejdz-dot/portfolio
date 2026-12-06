import { notFound } from "next/navigation";
import { PageIntro, SectionHead } from "../ui/sections";
import { SwaggerGallery, SwaggerImage } from "../generated/swagger";
import { ContactForm } from "../ui/contact-form";
import { PortfolioChat } from "../chat";
import { articles, paths, profile, projects, records } from "../content";
import Search from "../search";
import {AddedProjectCards,ProjectCopyProvider,ProjectText} from "../project-copy";
import firstRelease from "../../content/first-release.json";

const privateReview = process.env.PRIVATE_UX_REVIEW === "1";
const release = process.env.PORTFOLIO_RELEASE === "1";
const fullProfile = privateReview || release;
const indexable = release && process.env.PORTFOLIO_INDEX === "1";
const base = "https://bpajor.dev";
const nav = [["/projects/", "Projects"], ...(fullProfile ? [["/about/", "Experience"]] : []), ["/blog/", "Writing"], ["/contact/", "Contact"]];

export function generateStaticParams() {
  return (privateReview ? [...paths, "/about/"] : paths).map(path => ({ path: path.split("/").filter(Boolean) }));
}

export const dynamicParams = false;

async function route(params) {
  const parts = (await params).path || [];
  return parts.length ? "/" + parts.join("/") + "/" : "/";
}

function heading(path) {
  return ({ "/": profile.name, "/about/": "Experience", "/projects/": "Projects", "/blog/": "Engineering notes", "/search/": "Search", "/contact/": "Say hello." })[path]
    || records.find(record => record.path === path)?.article
    || records.find(record => record.path === path)?.title;
}

export async function generateMetadata({ params }) {
  const path = await route(params);
  return {
    title: heading(path),
    alternates: { canonical: base + path },
    openGraph: { title: heading(path), url: base + path, type: articles.some(article => article.path === path) ? "article" : "website" },
    robots: { index: indexable, follow: indexable },
  };
}

function Frame({ path, children }) {
  const dynamicProjects=process.env.PORTFOLIO_DYNAMIC_WRITING==="1" && (path==="/"||path==="/search/"||path.startsWith("/projects/"));
  return <ProjectCopyProvider enabled={dynamicProjects}><div className="portfolio-site">
    <a className="skip" href="#main">Skip to content</a>
    <header className="wrap top">
      <a className="brand" href="/">{profile.name}<span>.</span></a>
      <nav aria-label="Main">{nav.map(([href, label]) =>
        <a key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>{label}</a>)}</nav>
    </header>
    <main className="wrap" id="main" tabIndex={-1}>{children}</main>
    <footer className="wrap footer"><span>{profile.name}</span><div className="footer-links"><a href="/contact/">Contact</a></div></footer>
    <PortfolioChat replay={privateReview} />
  </div></ProjectCopyProvider>;
}

const electionsPath = "/projects/pol-elections-2023-rest-api/";

function ProjectCard({ project }) {
  const elections = project.path === electionsPath;
  return <article className="project">
    {fullProfile && elections
      ? <a className="preview api" href={project.path} aria-label={"Open " + project.title}><SwaggerImage sizes="(max-width: 620px) 90vw, 46vw" eager /></a>
      : <div className="pay-summary project-text-cover">
          <span className="mono eyebrow">{elections ? "ELECTION DATA" : "PAYROLL WORKFLOWS"}</span>
          {elections
            ? <><strong>Polish parliamentary elections</strong><strong>Structured results endpoints</strong></>
            : <><strong>Employee payouts</strong><strong>Payroll visibility for internal users</strong></>}
        </div>}
    <div className="mono tagline">{elections ? "DATA API" : "BUSINESS OPERATIONS"}</div>
    <h3><a href={project.path}><ProjectText path={project.path} field="title" fallback={project.title} /></a></h3>
    <p><ProjectText path={project.path} field="summary" fallback={project.text} /></p>
  </article>;
}

function Home() {
  const note = articles[0];
  const project = projects[0];
  return <>
    <section className="home-hero">
      <div>
        <h1 id="name">{profile.name}</h1>
        <p className="home-role" id="role">{fullProfile ? firstRelease.role : profile.role}</p>
        {fullProfile && <p className="lede">{firstRelease.lead}</p>}
        <div className="inline-links">
          <a className="btn" href="/projects/">See my projects →</a>
          <a className="textlink contact-cta" href="/contact/">Contact me</a>
        </div>
      </div>
      <aside className="current-work profile-panel">
        <img src="/images/portfolio-portrait.jpg" alt="" width="480" height="480" />
        <a className="textlink portrait-link" href={fullProfile ? "/about/" : "/blog/"}>{fullProfile ? "View experience →" : "Read engineering notes →"}</a>
      </aside>
    </section>
    {note && <section aria-labelledby="featured-note">
      <SectionHead title="From my notes" id="featured-note" link={<a className="textlink" href="/blog/">All writing →</a>} />
      <article className="note-spot">
        <div><h3><a href={note.path}>{note.article}</a></h3><p>{note.title}</p></div>
        <time className="mono" dateTime={note.date}>{note.date}</time>
      </article>
    </section>}
    {project && <section className="home-project-section" aria-labelledby="personal-projects">
      <SectionHead title="Personal projects" id="personal-projects" link={<a className="textlink" href="/projects/">Project index →</a>} />
      <div className="home-selected"><article className="project"><h3><a href={project.path}><ProjectText path={project.path} field="title" fallback={project.title} /> →</a></h3><p><ProjectText path={project.path} field="summary" fallback={project.text} /></p></article></div>
    </section>}
  </>;
}

function PageBody({ path, sections }) {
  if (path === "/") return <Home />;
  if (path === "/contact/") return <div className="contact-narrow">
    <PageIntro eyebrow="CONTACT" title={heading(path)} body="Have a question or want to get in touch?" />
    {profile.email && <><div className="contact-links" id="email"><a href={"mailto:" + profile.email}>{profile.email}</a></div><ContactForm recipient={profile.email} /></>}
  </div>;
  if (path === "/projects/") return <>
    <PageIntro eyebrow="PERSONAL WORK" title={heading(path)} />
    <div className="projects project-index">{projects.map(project => <ProjectCard key={project.path} project={project} />)}<AddedProjectCards /></div>
  </>;
  if (path === "/blog/") return <>
    <PageIntro eyebrow="WRITING / INDEX" title={heading(path)} />
    {articles.length===0 && <p>No writing published yet.</p>}
    <div className="rows">{articles.map(article => <a href={article.path} key={article.path}>
      <time className="mono" dateTime={article.date}>{article.date}</time>
      <div><strong>{article.article}</strong><p>{article.title}</p></div><span className="arr" aria-hidden="true">→</span>
    </a>)}</div>
  </>;
  if (path === "/search/") return <>
    <PageIntro eyebrow="PORTFOLIO INDEX" title={heading(path)} body={process.env.PORTFOLIO_DYNAMIC_WRITING === "1" ? "Find a project, a published article by title or summary, or contact details." : "Find a project, a section of an article, or contact details."} />
    <Search records={records} dynamicWriting={process.env.PORTFOLIO_DYNAMIC_WRITING === "1"} />
  </>;

  const project = sections.find(section => section.source);
  const index = project ? "/projects/" : "/blog/";
  return <>
    <PageIntro eyebrow={project ? "PERSONAL WORK" : "ENGINEERING NOTES"} title={project?<ProjectText path={project.path} field="title" fallback={heading(path)} />:heading(path)}
      crumb={<a className="crumb" href={index}>← {project ? "All projects" : "All writing"}</a>} />
    {project ? <div className="case-grid" id={project.id}>
      <div>{fullProfile && project.path === electionsPath && <SwaggerGallery />}<div className="site-note"><p><ProjectText path={project.path} field="summary" fallback={project.text} /></p></div></div>
      <dl className="case-meta"><div><dt>LINKS</dt><dd><a className="textlink" href={project.source}>{project.linkText}</a></dd></div></dl>
    </div> : <div className="work-copy">{sections.map(section =>
      <section id={section.id} key={section.id}><h2>{section.title}</h2><p>{section.text}</p></section>)}</div>}
  </>;
}

export default async function Page({ params }) {
  const path = await route(params);
  if (fullProfile && (privateReview || paths.includes(path)) && path === "/about/") {
    const { default: Experience } = await import("../ui/experience");
    return <Frame path={path}><Experience showLlm={release} /></Frame>;
  }
  if (!paths.includes(path)) notFound();
  const structuredData = {
    "@context": "https://schema.org",
    "@type": path === "/" ? "ProfilePage" : "WebPage",
    url: base + path,
    name: heading(path),
    ...(path === "/" && { mainEntity: { "@type": "Person", name: profile.name, jobTitle: fullProfile ? firstRelease.role : profile.role } }),
  };
  return <Frame path={path}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll("<", "\\u003c") }} />
    <PageBody path={path} sections={records.filter(record => record.path === path)} />
  </Frame>;
}
