import { projects as staticProjects } from "../site-data";
import { fetchPublicJson, allowLocalPublicFixtures } from "../blog/server-posts";
import { PublicProject, SeoProject, publicProjectToSeoProject, staticProjectToPublicProject } from "./project-model";

const fallbackPublicProjects = staticProjects.map(staticProjectToPublicProject);

export async function getPublicProjects(options: { fallbackToStatic?: boolean } = {}): Promise<PublicProject[] | null> {
  const apiProjects = await fetchPublicJson<PublicProject[]>("/projects");
  if (apiProjects) {
    return apiProjects;
  }
  return options.fallbackToStatic === false || !allowLocalPublicFixtures() ? null : fallbackPublicProjects;
}

export async function getPublicProject(slug: string): Promise<PublicProject | null> {
  const apiProject = await fetchPublicJson<PublicProject>(`/projects/${slug}`);
  if (apiProject) {
    return apiProject;
  }

  if (!allowLocalPublicFixtures()) return null;

  return fallbackPublicProjects.find((project) => project.slug === slug) ?? null;
}

export async function getSeoProjects(): Promise<SeoProject[]> {
  const publicProjects = await getPublicProjects();
  return (publicProjects ?? []).map(publicProjectToSeoProject);
}

export async function getSeoProject(slug: string): Promise<SeoProject | null> {
  const publicProject = await getPublicProject(slug);
  return publicProject ? publicProjectToSeoProject(publicProject) : null;
}
