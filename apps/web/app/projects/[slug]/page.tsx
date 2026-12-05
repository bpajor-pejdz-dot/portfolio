import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageIntro, SectionHead, SiteFrame } from "../../_components/site-frame";
import { JsonLd, breadcrumbJsonLd, pageMetadata, projectJsonLd } from "../../seo";
import { publicProjectToSeoProject } from "../project-model";
import { electionSlug, paymentSlug, personalProjects, projectPresentation } from "../project-presentation";
import { PaymentSummary, ProjectCard } from "../project-visuals";
import { SwaggerGallery } from "../swagger-gallery";
import { getPublicProject, getPublicProjects, getSeoProjects } from "../server-projects";

export async function generateStaticParams() {
  const projects = await getSeoProjects();
  return [...new Set(projects.map(({ slug }) => slug))].map((slug) => ({ slug }));
}

async function getDetails(slug: string) {
  return getPublicProject(slug);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const project = await getDetails(slug);
  if (!project) return {};
  const view = projectPresentation(project);
  return pageMetadata({ title: view.title, description: view.summary, path: `/projects/${slug}` });
}

export default async function ProjectDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [project, projects] = await Promise.all([getDetails(slug), getPublicProjects()]);
  if (!project) notFound();

  const view = projectPresentation(project);
  const related = personalProjects(projects ?? []).filter((item) => item.slug !== slug);
  return (
    <SiteFrame>
      <JsonLd data={[
        projectJsonLd({ ...publicProjectToSeoProject(project), title: view.title, summary: view.summary }),
        breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Projects", path: "/projects" }, { name: view.title, path: `/projects/${slug}` }])
      ]} />
      <PageIntro eyebrow={view.category} title={view.title} body={view.summary}
        crumb={<Link className="crumb" href="/projects">← All projects</Link>} />
      <div className="case-grid">
        <div>
          {slug === electionSlug ? <SwaggerGallery /> : slug === paymentSlug ? <PaymentSummary /> :
            <div className="site-note"><strong>{view.category}</strong>
              <p className="small">{project.description}</p></div>}
        </div>
        <dl className="case-meta">
          <div><dt>ROLE</dt><dd>{view.role}</dd></div>
          {view.stack.length > 0 && <div><dt>STACK</dt><dd>{view.stack.join(" · ")}</dd></div>}
          {view.notes && <div><dt>PROJECT NOTES</dt><dd>{view.notes}</dd></div>}
          {(project.repoUrl || project.demoUrl) && <div><dt>LINKS</dt><dd>
            {project.repoUrl && <a className="textlink" href={project.repoUrl}>View source →</a>}
            {project.repoUrl && project.demoUrl && " · "}
            {project.demoUrl && <a className="textlink" href={project.demoUrl}>Demo →</a>}
          </dd></div>}
        </dl>
      </div>
      <div className="work-copy">
        <h2>The problem</h2><p>{project.problem}</p>
        <h2>What I built</h2><p>{project.built}</p>
      </div>
      {related.length > 0 && <section aria-labelledby="more-projects">
        <SectionHead title="More projects" id="more-projects" link={<Link className="textlink" href="/projects">All projects →</Link>} />
        <div className="projects">{related.map((item) => <ProjectCard key={item.slug} project={item} />)}</div>
      </section>}
    </SiteFrame>
  );
}
