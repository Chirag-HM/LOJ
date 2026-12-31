import Link from "next/link";

export default function NotFound() {
  return (
    <main className="sys-page">
      <div className="sys-code">404</div>
      <h1>Sector Not Found</h1>
      <p>The page you tried to reach does not exist or may have moved.</p>
      <div className="sys-actions">
        <Link href="/" className="cta gold">
          Back to Command Dashboard
        </Link>
        <Link href="/guides" className="cta ghost">
          Open Guides
        </Link>
      </div>
    </main>
  );
}
