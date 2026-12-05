import { PageIntro, SiteFrame } from "../_components/site-frame";
import { JsonLd, breadcrumbJsonLd, pageMetadata } from "../seo";
import { personalProjects } from "./project-presentation";
import { ProjectCard } from "./project-visuals";
import { getPublicProjects } from "./server-projects";

const title = "Projects";
const description = "Personal projects by Błażej Pajor, from an election data API to a tool for reviewing employee payments.";
export const metadata = pageMetadata({ title, description, path: "/projects" });

export default async function ProjectsPage() {
  const projects = personalProjects((await getPublicProjects()) ?? []);
  return (
    <SiteFrame>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: title, path: "/projects" }])} />
      <PageIntro eyebrow="PERSONAL WORK" title={title} body="Selected personal projects, from data APIs to web applications." />
      {projects.length > 0
        ? <div className="projects project-index">{projects.map((project) => <ProjectCard key={project.slug} project={project} />)}</div>
        : <p className="site-note">No projects published yet.</p>}
    </SiteFrame>
  );
}
