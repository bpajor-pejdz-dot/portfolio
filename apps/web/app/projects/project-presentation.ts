import type { PublicProject } from "./project-model";

export const electionSlug = "pol-elections-2023-rest-api";
export const paymentSlug = "pay-management-system";
export function projectPresentation(project: PublicProject) {
  const visual = project.slug === electionSlug
    ? { label: "Original Swagger screenshot", notes: "Original project screenshot and public source" }
    : project.slug === paymentSlug
      ? { label: "Text case study", notes: "Feature descriptions from the project; no interface screenshots" }
      : { label: "Case study", notes: project.signals.join(" · ") };

  return {
    title: project.title, category: project.eyebrow, summary: project.summary,
    role: "Project", stack: project.stack, ...visual
  };
}

export function personalProjects(projects: PublicProject[]) {
  if (projects.some(project => project.id !== undefined)) return projects;
  const order = [electionSlug, paymentSlug];
  return [...projects].sort((a, b) => {
    const rank = (slug: string) => order.includes(slug) ? order.indexOf(slug) : order.length;
    return rank(a.slug) - rank(b.slug);
  });
}
