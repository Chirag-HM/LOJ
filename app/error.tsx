"use client";

import Link from "next/link";

export default function ErrorPage({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="sys-page" role="alert">
      <div className="sys-code">ERROR</div>
      <h1>Something Went Wrong</h1>
      <p>We hit an unexpected issue loading this view. Try again or return to the dashboard home.</p>
      <div className="sys-actions">
        <button type="button" className="cta gold" onClick={reset}>
          Try Again
        </button>
        <Link href="/" className="cta ghost">
          Back to Command Dashboard
        </Link>
      </div>
    </main>
  );
}
