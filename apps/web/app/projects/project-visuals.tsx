import Image from "next/image";
import Link from "next/link";
import type { PublicProject } from "./project-model";
import { electionSlug, paymentSlug, projectPresentation } from "./project-presentation";

export const swaggerImage = "/images/election-swagger.jpg";
export const swaggerAlt = "Original Swagger interface with candidate and result endpoints";

export function SwaggerImage({ sizes, eager }: { sizes: string; eager?: boolean }) {
  return <Image src={swaggerImage} alt={swaggerAlt} width={1720} height={730} sizes={sizes} loading={eager ? "eager" : undefined} />;
}

export function PaymentSummary() {
  const features = ["Review pay and deductions", "Check attendance for the month", "Export the employee table to CSV"];
  return (
    <div className="pay-summary">
      <span className="mono eyebrow">PAYMENT MANAGEMENT / FEATURES</span>
      {features.map((feature, index) => <div key={feature}><span className="mono">0{index + 1}</span><strong>{feature}</strong></div>)}
    </div>
  );
}

export function ProjectCard({ project }: { project: PublicProject }) {
  const p = projectPresentation(project);
  const href = `/projects/${project.slug}`;
  return (
    <article className="project">
      {project.slug === electionSlug
        ? <Link className="preview api" href={href} aria-label={`Open ${p.title}`}><SwaggerImage sizes="(max-width: 620px) 90vw, 46vw" eager /></Link>
        : project.slug === paymentSlug ? <PaymentSummary />
          : <div className="pay-summary project-text-cover"><span className="mono eyebrow">{p.category}</span><strong>{p.title}</strong></div>}
      <div className="mono tagline">{p.category} / {p.label}</div>
      <h3><Link href={href}>{p.title} →</Link></h3>
      <p>{p.summary}</p>
    </article>
  );
}
