import { SignIn } from "@clerk/react";
import { Link } from "react-router-dom";

export default function SignInPage() {
  return (
    <main className="grid min-h-svh bg-[#F8F7F3] lg:grid-cols-[minmax(320px,0.85fr)_1.15fr]" data-testid="sign-in-page">
      <section className="hidden flex-col justify-between bg-[#23334D] p-12 text-white lg:flex" data-testid="sign-in-brand-panel">
        <Link to="/" className="flex items-center gap-3 text-lg font-semibold" data-testid="sign-in-brand-link">
          <span className="grid size-9 place-items-center rounded-xl bg-[#8DAA91] text-[#23334D]">C</span>
          CommitmentOS
        </Link>
        <div className="max-w-md">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.24em] text-[#B6CBB7]">Student commitment intelligence</p>
          <h1 className="text-4xl font-semibold leading-tight">Turn scattered academic information into a clear, trusted plan.</h1>
          <p className="mt-6 text-base leading-7 text-[#D7E0E6]">Upload syllabi and notices, keep the original evidence, and decide what is correct when sources disagree.</p>
        </div>
        <p className="text-sm text-[#B6CBB7]" data-testid="sign-in-privacy-note">Your documents stay scoped to your account.</p>
      </section>
      <section className="flex flex-col items-center justify-center px-5 py-10 sm:px-8" data-testid="sign-in-form-section">
        <div className="mb-8 w-full max-w-[400px] lg:hidden">
          <Link to="/" className="flex items-center gap-3 text-lg font-semibold text-[#23334D]" data-testid="sign-in-mobile-brand-link">
            <span className="grid size-9 place-items-center rounded-xl bg-[#8DAA91] text-[#23334D]">C</span>
            CommitmentOS
          </Link>
        </div>
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp />
      </section>
    </main>
  );
}