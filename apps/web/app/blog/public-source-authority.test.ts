import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublishedPublicPost, getPublishedPublicPosts, getPublishedSeoPosts } from "./server-posts";
import { getPublicProject, getPublicProjects, getSeoProjects } from "../projects/server-projects";
import { projectPresentation } from "../projects/project-presentation";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("authoritative public CMS", () => {
  it.each([404, 503])("does not revive local fixtures on an API %i response", async status => {
    vi.stubEnv("API_INTERNAL_BASE_URL", "http://127.0.0.1:8080/api");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status })));
    expect(await getPublishedPublicPost("designing-low-cost-production-portfolio")).toBeNull();
    expect(await getPublicProject("pay-management-system")).toBeNull();
    expect(await getPublishedPublicPosts()).toBeNull();
    expect(await getPublicProjects()).toBeNull();
    expect(await getPublishedSeoPosts()).toEqual([]);
    expect(await getSeoProjects()).toEqual([]);
  });

  it("uses CMS content for known projects without replacing editorial fields", async () => {
    vi.stubEnv("API_INTERNAL_BASE_URL", "http://127.0.0.1:8080/api");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      id: "p1",
      slug: "pay-management-system",
      title: "Owner-edited title",
      summary: "Owner-edited summary",
      eyebrow: "Owner-edited category",
      stack: ["Go"]
    })));
    const project = await getPublicProject("pay-management-system");
    expect(project).not.toBeNull();
    expect(projectPresentation(project!)).toMatchObject({
      title: "Owner-edited title", summary: "Owner-edited summary",
      category: "Owner-edited category", stack: ["Go"], label: "Text case study"
    });
  });
});
