"use client";

import React, { useMemo, useState } from "react";

type Source = {
  merchant?: string;
  title?: string;
  link?: string;
  price?: number | null;
};

type Item = {
  item_id: string;
  category: string;
  confidence: number;
  image_url: string;
  price_low: number;
  price_high: number;
  lens_title?: string;
  query_used?: string;
  sources: Source[];
};

type ApiResponse = {
  room_name: string;
  total_items: number;
  total_low: number;
  total_high: number;
  frames_used: number;
  items: Item[];
};

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

function money(n: number) {
  return `$${Math.round(n).toLocaleString()}`;
}

function badgeColor(conf: number) {
  if (conf >= 0.85) return "bg-emerald-100 text-emerald-800";
  if (conf >= 0.65) return "bg-amber-100 text-amber-800";
  return "bg-rose-100 text-rose-800";
}

function clampNum(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function parseMoneyInput(v: string) {
  const cleaned = v.replace(/[^0-9.]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

export default function Page() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  const [raw, setRaw] = useState<ApiResponse | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string>("");

  // Edit modal state
  const [editing, setEditing] = useState<Item | null>(null);
  const [editLow, setEditLow] = useState<string>("");
  const [editHigh, setEditHigh] = useState<string>("");
  const [editErr, setEditErr] = useState<string>("");

  const totals = useMemo(() => {
    const low = items.reduce((sum, i) => sum + (i.price_low || 0), 0);
    const high = items.reduce((sum, i) => sum + (i.price_high || 0), 0);
    return { totalItems: items.length, totalLow: low, totalHigh: high };
  }, [items]);

  async function uploadVideo() {
    setError("");
    if (!file) {
      setError("Please choose a video file first.");
      return;
    }

    setLoading(true);
    try {
      const form = new FormData();
      form.append("video", file);

      const res = await fetch(
        `${API}/estimate-ai?room_name=Office&tier=standard&fps=0.6&max_frames=18&max_items=18`,
        { method: "POST", body: form }
      );

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`API error ${res.status}: ${txt}`);
      }

      const data: ApiResponse = await res.json();
      setRaw(data);
      setItems(data.items || []);
    } catch (e: any) {
      setError(e?.message || "Upload failed.");
    } finally {
      setLoading(false);
    }
  }

  function removeItem(itemId: string) {
    setItems((prev) => prev.filter((x) => x.item_id !== itemId));
  }

  function resetToOriginal() {
    if (raw?.items) setItems(raw.items);
  }

  function openEdit(item: Item) {
    setEditing(item);
    setEditLow(String(item.price_low ?? ""));
    setEditHigh(String(item.price_high ?? ""));
    setEditErr("");
  }

  function closeEdit() {
    setEditing(null);
    setEditLow("");
    setEditHigh("");
    setEditErr("");
  }

  function saveEdit() {
    if (!editing) return;

    const low = parseMoneyInput(editLow);
    const high = parseMoneyInput(editHigh);

    if (!Number.isFinite(low) || !Number.isFinite(high)) {
      setEditErr("Please enter valid numbers for Low and High.");
      return;
    }

    const lowI = Math.round(clampNum(low, 0, 9_999_999));
    const highI = Math.round(clampNum(high, 0, 9_999_999));

    if (lowI <= 0 && highI <= 0) {
      setEditErr("Low/High should be greater than 0.");
      return;
    }
    if (lowI > highI) {
      setEditErr("Low must be less than or equal to High.");
      return;
    }

    setItems((prev) =>
      prev.map((it) =>
        it.item_id === editing.item_id
          ? { ...it, price_low: lowI, price_high: highI }
          : it
      )
    );

    closeEdit();
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top bar */}
      <div className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto max-w-6xl px-6 py-4 flex items-center justify-between">
          <div>
            <div className="text-xl font-semibold">AI Room Inventory Estimator</div>
            <div className="text-sm text-slate-500">
              Upload video → inventory + price range (edit/remove items as needed)
            </div>
          </div>
          <div className="text-xs text-slate-500">
            API: <span className="font-mono">{API}</span>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {/* Upload */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex-1">
                <div className="text-sm font-medium text-slate-700 mb-2">Upload a video</div>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="block w-full text-sm file:mr-4 file:rounded-xl file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-white hover:file:bg-slate-800"
                />
                <div className="mt-2 text-xs text-slate-500">
                  Tip: slow pan + hold on each item for 1–2 seconds.
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={uploadVideo}
                  disabled={loading}
                  className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                >
                  {loading ? "Analyzing..." : "Upload & Analyze"}
                </button>

                <button
                  onClick={resetToOriginal}
                  disabled={!raw || loading}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                >
                  Reset
                </button>
              </div>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {error}
              </div>
            )}
          </div>
        </div>

        {/* Results */}
        {raw && (
          <div className="mt-8 space-y-4">
            {/* Summary */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="p-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="text-lg font-semibold">{raw.room_name}</div>
                  <div className="text-sm text-slate-600">
                    Frames used: <span className="font-medium">{raw.frames_used}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <div className="text-xs text-slate-500">Total Items</div>
                    <div className="text-lg font-semibold">{totals.totalItems}</div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <div className="text-xs text-slate-500">Total Low</div>
                    <div className="text-lg font-semibold">{money(totals.totalLow)}</div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 col-span-2 md:col-span-1">
                    <div className="text-xs text-slate-500">Total High</div>
                    <div className="text-lg font-semibold">{money(totals.totalHigh)}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="font-semibold">Inventory</div>
                <div className="text-sm text-slate-600">
                  Total price range:{" "}
                  <span className="font-semibold">
                    {money(totals.totalLow)} – {money(totals.totalHigh)}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold">Category</th>
                      <th className="px-4 py-3 text-left font-semibold">Item Name</th>
                      <th className="px-4 py-3 text-left font-semibold">Confidence</th>
                      <th className="px-4 py-3 text-left font-semibold">Price Range</th>
                      <th className="px-4 py-3 text-left font-semibold">Preview</th>
                      <th className="px-4 py-3 text-left font-semibold">Source</th>
                      <th className="px-4 py-3 text-left font-semibold">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200">
                    {items.map((it) => {
                      const bestSource =
                        (it.sources || []).find((s) => s.link) || (it.sources || [])[0];
                      const srcName = bestSource?.merchant || "-";
                      const srcLink = bestSource?.link || "";

                      return (
                        <tr key={it.item_id} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-medium">{it.category}</div>
                            <div className="text-xs text-slate-500">{it.item_id}</div>
                          </td>

                          <td className="px-4 py-3 min-w-[320px]">
                            <div className="line-clamp-2 text-slate-900">
                              {it.lens_title || it.query_used || "-"}
                            </div>
                            <div className="text-xs text-slate-500 line-clamp-1">
                              Query: {it.query_used || "-"}
                            </div>
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${badgeColor(
                                it.confidence
                              )}`}
                            >
                              {Math.round(it.confidence * 100)}%
                            </span>
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap font-semibold">
                            {money(it.price_low)} – {money(it.price_high)}
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            {it.image_url ? (
                              <a
                                href={it.image_url}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
                              >
                                View
                              </a>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <div className="text-sm font-medium">{srcName}</div>
                            {srcLink ? (
                              <a
                                href={srcLink}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sm text-blue-600 hover:underline"
                              >
                                Open link
                              </a>
                            ) : (
                              <div className="text-sm text-slate-400">-</div>
                            )}
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex gap-2">
                              <button
                                onClick={() => openEdit(it)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => removeItem(it.item_id)}
                                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {items.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                          No items (you may have removed everything). Click{" "}
                          <span className="font-semibold">Reset</span> to restore.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 text-xs text-slate-500">
                You can delete incorrect items or edit price ranges. Totals update instantly.
              </div>
            </div>
          </div>
        )}

        {!raw && <div className="mt-8 text-sm text-slate-500">Upload a video to see results here.</div>}
      </main>

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-base font-semibold">Edit Price Range</div>
                <div className="text-xs text-slate-500">
                  {editing.category} • {editing.item_id}
                </div>
              </div>
              <button
                onClick={closeEdit}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Low ($)
                  </label>
                  <input
                    value={editLow}
                    onChange={(e) => setEditLow(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-200"
                    placeholder="e.g. 250"
                    inputMode="numeric"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    High ($)
                  </label>
                  <input
                    value={editHigh}
                    onChange={(e) => setEditHigh(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-200"
                    placeholder="e.g. 1200"
                    inputMode="numeric"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm text-slate-700">
                Current: <span className="font-semibold">{money(editing.price_low)} – {money(editing.price_high)}</span>
              </div>

              {editErr && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  {editErr}
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Tip: Use replacement cost range for insurance estimate.
                </span>
                <button
                  onClick={saveEdit}
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Save
                </button>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 text-xs text-slate-500">
              Changes are local to this report (you can add “Save report” later).
            </div>
          </div>
        </div>
      )}
    </div>
  );
}