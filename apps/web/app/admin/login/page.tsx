import { Suspense } from "react";
import Link from "next/link";
import { AdminLoginForm } from "./login-form";

export default function AdminLoginPage() {
  return (
    <main className="admin-login">
      <section className="admin-login-card" aria-labelledby="admin-login-title">
        <Link href="/" className="admin-brand">
          <span className="admin-wordmark" aria-hidden="true">BP</span>
          Błażej Pajor
        </Link>
        <p className="admin-eyebrow">Owner console</p>
        <h1 id="admin-login-title">Admin login</h1>
        <p className="admin-description">Sign in to manage posts, projects, media and comments.</p>
        <Suspense fallback={null}>
          <AdminLoginForm />
        </Suspense>
      </section>
    </main>
  );
}
