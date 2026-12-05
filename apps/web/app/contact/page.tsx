import { PageIntro, SiteFrame } from "../_components/site-frame";
import { JsonLd, breadcrumbJsonLd, pageMetadata } from "../seo";
import { profile } from "../site-data";
import { ContactForm } from "./contact-form";

const description = "Have a question or want to get in touch?";
export const metadata = pageMetadata({ title: "Contact", description, path: "/contact" });

export default function ContactPage() {
  return (
    <SiteFrame>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Contact", path: "/contact" }])} />
      <div className="contact-narrow">
        <PageIntro eyebrow="CONTACT" title="Say hello." body={description} />
        <div className="contact-links" id="email">
          <a href={`mailto:${profile.email}`}>{profile.email}</a>
          <a className="textlink" href={profile.github}>GitHub →</a>
          <a className="textlink" href={profile.linkedin}>LinkedIn →</a>
        </div>
        <ContactForm recipient={profile.email} />
      </div>
    </SiteFrame>
  );
}
