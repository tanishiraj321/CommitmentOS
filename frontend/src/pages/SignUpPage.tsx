import { SignUp } from "@clerk/react";
import { Link } from "react-router-dom";

export default function SignUpPage() {
  return (
    <main className="grid min-h-svh bg-[#F8F7F3] lg:grid-cols-[minmax(320px,0.85fr)_1.15fr]" data-testid="sign-up-page">
      <section className="hidden flex-col justify-between bg-[#23334D] p-12 text-white lg:flex" data-testid="sign-up-brand-panel">
        <Link to="/" className="flex items-center gap-3 text-lg font-semibold" data-testid="sign-up-brand-link">
          <span className="grid size-9 place-items-center rounded-xl bg-[#8DAA91] text-[#23334D]">C</span>
          CommitmentOS
        </Link>
        <div className="max-w-md">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.24em] text-[#B6CBB7]">A calmer academic workspace</p>
          <h1 className="text-4xl font-semibold leading-tight">Know the source before you trust the deadline.</h1>
          <p className="mt-6 text-base leading-7 text-[#D7E0E6]">CommitmentOS keeps your extracted commitments connected to the pages and documents that support them.</p>
        </div>
        <p className="text-sm text-[#B6CBB7]" data-testid="sign-up-privacy-note">Evidence-backed by design.</p>
      </section>
      <section className="flex flex-col items-center justify-center px-5 py-10 sm:px-8" data-testid="sign-up-form-section">
        <div className="mb-8 w-full max-w-[400px] lg:hidden">
          <Link to="/" className="flex items-center gap-3 text-lg font-semibold text-[#23334D]" data-testid="sign-up-mobile-brand-link">
            <span className="grid size-9 place-items-center rounded-xl bg-[#8DAA91] text-[#23334D]">C</span>
            CommitmentOS
          </Link>
        </div>
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
      </section>
    </main>
  );
}