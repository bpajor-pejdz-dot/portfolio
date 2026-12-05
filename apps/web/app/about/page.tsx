import Image from "next/image";
import Link from "next/link";
import { PageIntro, SiteFrame } from "../_components/site-frame";
import { JsonLd, breadcrumbJsonLd, pageMetadata, profilePageJsonLd } from "../seo";

const title = "Experience";
const description = "I’m Błażej, a software engineer in Kraków. My work spans backend services, production infrastructure and the interfaces people use to work with them.";
export const metadata = pageMetadata({ title, description, path: "/about" });

export default function AboutPage() {
  return (
    <SiteFrame>
      <JsonLd data={[profilePageJsonLd("/about", title, description), breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: title, path: "/about" }])]} />
      <PageIntro eyebrow="ABOUT" title={title} body={description} />
      <div className="case-grid experience">
        <div>
          <section aria-labelledby="wp-engine">
            <span className="mono eyebrow">01 / PROFESSIONAL EXPERIENCE</span>
            <h2 id="wp-engine">WP Engine</h2>
            <p><strong>Software Engineer</strong> <span className="small">· Current</span></p>
            <p className="lede">Design and implementation of LLM systems in Go, with a focus on retrieval and agent orchestration.</p>
          </section>
          <section aria-labelledby="agh">
            <span className="mono eyebrow">02 / EDUCATION</span>
            <h2 id="agh">AGH University of Kraków</h2>
            <p><strong>Teleinformatics</strong> <span className="small">· Engineering degree, 2025</span></p>
          </section>
          <section aria-labelledby="skills">
            <h2 className="mono eyebrow section-label" id="skills">03 / SKILLS IN PRACTICE</h2>
            <div className="skill-rows">
              <div><strong>LLM systems &amp; agent orchestration</strong><span>LLM system architecture, retrieval, and agent orchestration in Go.</span></div>
              <div><strong>APIs &amp; data</strong><Link href="/projects/pol-elections-2023-rest-api">Polish election results API →</Link></div>
              <div><strong>Web interfaces &amp; workflows</strong><Link href="/projects/pay-management-system">Payment Management System →</Link></div>
              <div><strong>Cloud &amp; operations</strong><span>GCP, Kubernetes and Terraform</span></div>
            </div>
          </section>
        </div>
        <figure className="profile-box">
          <Image src="/images/portfolio-portrait.jpg" width={480} height={480} sizes="(max-width: 620px) 160px, 260px" alt="Błażej Pajor" loading="eager" />
          <figcaption>Kraków, Poland</figcaption>
        </figure>
      </div>
    </SiteFrame>
  );
}
