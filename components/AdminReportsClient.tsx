"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { REPORTS_COPY } from "@/content/copy";
import type { SharedReportDTO } from "@/lib/reports/types";

const SESSION_KEY = "loj-admin-reports-secret";

export function AdminReportsClient() {
  const [secretInput, setSecretInput] = useState("");
  const [activeSecret, setActiveSecret] = useState("");
  const [items, setItems] = useState<SharedReportDTO[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadReports = async (sec: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/reports", {
        headers: { Authorization: `Bearer ${sec}` },
        cache: "no-store"
      });
      const data = (await res.json()) as { items?: SharedReportDTO[]; error?: string };
      if (!res.ok) {
        setError(data.error || `Failed (${res.status})`);
        if (res.status === 401) {
          setActiveSecret("");
          window.sessionStorage.removeItem(SESSION_KEY);
        }
        return;
      }
      setItems(data.items || []);
      setActiveSecret(sec);
      window.sessionStorage.setItem(SESSION_KEY, sec);
    } catch {
      setError("Could not reach /api/admin/reports.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const saved = window.sessionStorage.getItem(SESSION_KEY);
    if (saved) void loadReports(saved);
  }, []);

  const patchAction = async (body: Record<string, unknown>) => {
    if (!activeSecret) return;
    setError(null);
    try {
      const res = await fetch("/api/admin/reports", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${activeSecret}`
        },
        body: JSON.stringify(body)
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Action failed.");
        return;
      }
      await loadReports(activeSecret);
    } catch {
      setError("Request failed.");
    }
  };

  const deleteAction = async (id: string) => {
    if (!activeSecret) return;
    setError(null);
    try {
      const res = await fetch(`/api/admin/reports?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${activeSecret}` }
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Delete failed.");
        return;
      }
      setItems((prev) => prev.filter((x) => x.id !== id));
    } catch {
      setError("Delete failed.");
    }
  };

  return (
    <main className="rp-wrap" style={{ maxWidth: 960 }}>
      <div className="rp-row-between" style={{ marginBottom: 12 }}>
        <h1>{REPORTS_COPY.admin.heading}</h1>
        <Link className="rp-btn alt sm" href="/reports">← Back to Reports</Link>
      </div>
      <p className="rp-note">{REPORTS_COPY.admin.sub}</p>

      {error && <div className="rp-banner-err">{error}</div>}

      {!activeSecret ? (
        <div className="rp-card">
          <label htmlFor="adminSecret">ADMIN_SECRET</label>
          <input
            id="adminSecret"
            type="password"
            value={secretInput}
            onChange={(e) => setSecretInput(e.target.value)}
            placeholder="Paste ADMIN_SECRET for this tab session"
            autoComplete="off"
          />
          <div className="rp-row" style={{ marginTop: 10 }}>
            <button
              className="rp-btn"
              type="button"
              disabled={loading || !secretInput.trim()}
              onClick={() => void loadReports(secretInput.trim())}
            >
              {loading ? "Checking…" : REPORTS_COPY.admin.unlockBtn}
            </button>
          </div>
        </div>
      ) : (
        <div className="rp-card">
          <div className="rp-row-between" style={{ marginBottom: 12 }}>
            <strong>{items.length} report(s) loaded</strong>
            <div className="rp-row">
              <button className="rp-btn alt sm" type="button" onClick={() => void loadReports(activeSecret)}>
                Refresh
              </button>
              <button
                className="rp-btn danger sm"
                type="button"
                onClick={() => {
                  window.sessionStorage.removeItem(SESSION_KEY);
                  setActiveSecret("");
                  setSecretInput("");
                  setItems([]);
                }}
              >
                {REPORTS_COPY.admin.clearBtn}
              </button>
            </div>
          </div>

          <div className="rp-scroll">
            <table className="rp-table">
              <thead>
                <tr>
                  <th className="l">Status</th>
                  <th className="l">Title / Author</th>
                  <th>Flags</th>
                  <th>Likes</th>
                  <th className="l">Device</th>
                  <th className="l">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id}>
                    <td className="l">
                      <span className={`rp-badge ${r.hidden ? "loss" : "win"}`}>
                        {r.hidden ? "Hidden" : "Visible"}
                      </span>
                    </td>
                    <td className="l">
                      <strong>{r.title}</strong>
                      <div className="rp-note">@{r.authorName} · {r.createdAt.slice(0, 10)}</div>
                    </td>
                    <td>{r.flagCount}</td>
                    <td>{r.likeCount}</td>
                    <td className="l mono">
                      {r.deviceHash ? `${r.deviceHash.slice(0, 10)}…` : "–"}
                      {r.deviceBlocked && <span className="rp-badge loss" style={{ marginLeft: 6 }}>Blocked</span>}
                    </td>
                    <td className="l">
                      <div className="rp-row" style={{ flexWrap: "nowrap" }}>
                        <button
                          className="rp-btn alt sm"
                          type="button"
                          onClick={() => void patchAction({ id: r.id, hidden: !r.hidden })}
                        >
                          {r.hidden ? "Unhide" : "Hide"}
                        </button>
                        {r.deviceHash && (
                          <button
                            className="rp-btn alt sm"
                            type="button"
                            onClick={() =>
                              void patchAction(
                                r.deviceBlocked
                                  ? { unblockDeviceHash: r.deviceHash }
                                  : { blockDeviceHash: r.deviceHash, reason: "Moderator block" }
                              )
                            }
                          >
                            {r.deviceBlocked ? "Unblock" : "Block"}
                          </button>
                        )}
                        <button
                          className="rp-btn danger sm"
                          type="button"
                          onClick={() => void deleteAction(r.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );
}
