import type { Metadata } from "next";
import Link from "next/link";
import { REPORTS_COPY } from "@/content/copy";
import { REPORTS_CONFIG } from "@/lib/reports/config";

export const metadata: Metadata = {
  title: "Privacy Notice · Server 248 Command Dashboard",
  description: "What Server 248 Reports stores on the server, retention periods, what stays in your browser, and how to ask for removal."
};

export default function PrivacyPage() {
  const { rateLimits, retention } = REPORTS_CONFIG;
  return (
    <main className="rp-wrap" style={{ maxWidth: 820 }}>
      <h1>{REPORTS_COPY.privacy.heading}</h1>
      <p className="rp-note">{REPORTS_COPY.privacy.sub}</p>

      <div className="rp-card">
        <h2>What is stored when you share a report</h2>
        <ul>
          <li><strong>The in-game name you type</strong> (1–24 characters), report title, notes, category, and selected tags.</li>
          <li><strong>The battle numbers you enter</strong> (kills, losses, power, and K/D ratio).</li>
          <li><strong>One anonymous cookie</strong> (<code>loj_sid</code>, signed, <code>HttpOnly</code>, <code>SameSite=Lax</code>) so you can delete your own posts, toggle likes, and prevent duplicate flags. Only a SHA-256 hash of that ID is stored in the database.</li>
          <li>
            <strong>A hashed IP address</strong> (<code>sha256(ip + IP_SALT)</code>) used strictly for spam and rate limits (
            {rateLimits.postPerHourDevice} posts/hour per browser, {rateLimits.postPerHourIp} posts/hour per network,{" "}
            {rateLimits.likePerHourIp} likes/hour per network, {rateLimits.flagPerDayDevice} flags/day). Raw IP addresses are never stored.
          </li>
        </ul>
      </div>

      <div className="rp-card">
        <h2>Data retention</h2>
        <ul>
          <li><strong>Rate-limit events (hashed IP &amp; device logs):</strong> automatically deleted after <strong>{retention.rateEventsDays} days</strong> by the daily cleanup job.</li>
          <li><strong>Report flags:</strong> automatically deleted after <strong>{retention.flagsDays} days</strong> by the daily cleanup job.</li>
          <li><strong>Shared reports &amp; likes:</strong> kept until deleted by the original author&apos;s browser or a Server 248 moderator.</li>
        </ul>
      </div>

      <div className="rp-card">
        <h2>What stays only in your browser</h2>
        <ul>
          <li><strong>Screenshots</strong> are stored locally in IndexedDB (<code>loj-reports-media</code>) and are never uploaded to any server.</li>
          <li>Your Report Analyzer tables, power snapshots, alliance CSV imports, saved bookmarks, and local comments stay in your browser&apos;s <code>localStorage</code>.</li>
        </ul>
      </div>

      <div className="rp-card">
        <h2>How to ask for removal</h2>
        <ul>
          <li>If you posted a report from this browser, open <strong>Reports</strong> and tap <strong>Del</strong> on your own post to remove it immediately.</li>
          <li>If you cannot access the original browser or want a report removed for privacy/moderation reasons, tap <strong>Flag</strong> on the report ({REPORTS_CONFIG.autoHideFlags} flags from different browsers auto-hide it for review), or contact the Server 248 administrator via your in-game alliance leadership (R4/R5) with the report title and date so it can be deleted from the moderation panel.</li>
        </ul>
      </div>

      <div className="rp-row">
        <Link className="rp-btn alt sm" href="/reports">← Back to Reports</Link>
        <Link className="rp-btn alt sm" href="/">Dashboard Home</Link>
      </div>
    </main>
  );
}
