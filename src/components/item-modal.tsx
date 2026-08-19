"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

export type ItemFormData = {
  title: string;
  url: string;
  type: string;
  category: string;
  tags: string[];
  notes: string;
  favorite: boolean;
   metadata?: {
    description: string;
    favicon: string;
    image: string;
    domain: string;
  };
  ai?: {
  keywords: string[];
  summary: string;
};
};

type ItemModalProps = {
  mode: "add" | "edit";
  initialItem?: ItemFormData;
  onClose: () => void;
  onSave: (item: ItemFormData) => void | Promise<void>;
};

const itemTypes = [
  "Website",
  "App",
  "Game",
  "Book",
  "Tool",
];

export default function ItemModal({
  mode,
  initialItem,
  onClose,
  onSave,
}: ItemModalProps) {
  const [title, setTitle] = useState(initialItem?.title || "");
  const [url, setUrl] = useState(initialItem?.url || "");
  const [type, setType] = useState(initialItem?.type || "Website");
  const [category, setCategory] = useState(
    initialItem?.category || ""
  );
  const [tags, setTags] = useState(
  initialItem?.tags?.join(", ") || ""
  );

  const [tagInput, setTagInput] = useState("");
  const [notes, setNotes] = useState(initialItem?.notes || "");
  const [saving, setSaving] = useState(false);
  const [metadataLoading, setMetadataLoading] = useState(false);
  const [metadataError, setMetadataError] = useState("");
  const [metadata, setMetadata] = useState<{
    description: string;
    favicon: string;
    image: string;
    domain: string;
  } | null>(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiSuggestion, setAiSuggestion] = useState<{
    category: string;
    tags: string[];
    keywords: string[];
    summary: string;
  } | null>(null);
  useEffect(() => {
    setTitle(initialItem?.title || "");
    setUrl(initialItem?.url || "");
    setType(initialItem?.type || "Website");
    setCategory(initialItem?.category || "");
    setTags(initialItem?.tags?.join(", ") || "");
    setNotes(initialItem?.notes || "");
    setTagInput("");
    setMetadata(initialItem?.metadata || null);
    setAiSuggestion(null);
    setAiError("");
  }, [initialItem]);
  const normalizeUrl = (value: string) => {
    const trimmed = value.trim();

    if (!trimmed) return "";

    if (
      trimmed.startsWith("http://") ||
      trimmed.startsWith("https://")
    ) {
      return trimmed;
    }

    return `https://${trimmed}`;
  };
  const fetchMetadata = async () => {
  const normalizedUrl = normalizeUrl(url);

  if (!normalizedUrl) {
    setMetadataError("Enter a URL first.");
    return;
  }

  setMetadataLoading(true);
  setMetadataError("");

  try {
    const response = await fetch(
      `/api/metadata?url=${encodeURIComponent(normalizedUrl)}`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Unable to fetch website information."
      );
    }

    setMetadata({
      //title: data.title || "",
      description: data.description || "",
      favicon: data.favicon || "",
      image: data.image || "",
      domain: data.domain || "",
    });

    // Suggest the website title only if the user
    // hasn't already entered one.
    if (!title.trim() && data.title) {
      setTitle(data.title);
    }

    // Suggest notes only if empty.
    if (!notes.trim() && data.description) {
      setNotes(data.description);
    }
  } catch (error) {
    console.error("Metadata fetch failed:", error);

    setMetadataError(
      "We couldn't retrieve information from this website."
    );
  } finally {
    setMetadataLoading(false);
  }
};
  const analyzeWithAI = async () => {
    const normalizedUrl = normalizeUrl(url);

    if (!title.trim() && !normalizedUrl && !notes.trim() && !metadata?.description) {
      setAiError("Add some item information before using AI.");
      return;
    }

    setAiLoading(true);
    setAiError("");

    try {
      const response = await fetch("/api/categorize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: title.trim(),
          url: normalizedUrl,
          description: metadata?.description || "",
          notes: notes.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to analyze this item."
        );
      }

      if (
        !data.category ||
        !Array.isArray(data.tags) ||
        !Array.isArray(data.keywords) ||
        !data.summary
      ) {
        throw new Error("AI returned an incomplete suggestion.");
      }

      setAiSuggestion({
        category: data.category,
        tags: data.tags,
        keywords: data.keywords,
        summary: data.summary,
      });
    } catch (error) {
      console.error("AI categorization failed:", error);

      setAiError(
        "AI suggestions are unavailable right now. You can still save the item normally."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const applyAISuggestions = () => {
    if (!aiSuggestion) return;

    setCategory(aiSuggestion.category);

    const existingTags = tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);

    const mergedTags = [
      ...existingTags,
      ...aiSuggestion.tags,
    ].filter(
      (tag, index, array) =>
        array.findIndex(
          (value) =>
            value.toLowerCase() === tag.toLowerCase()
        ) === index
    );

    setTags(mergedTags.join(", "));

    if (!notes.trim() && aiSuggestion.summary) {
      setNotes(aiSuggestion.summary);
    }
  };

  const handleSubmit = async (
  event: React.FormEvent<HTMLFormElement>
) => {
  event.preventDefault();

  if (!title.trim()) return;

  setSaving(true);

  try {
    const itemData: ItemFormData = {
      title: title.trim(),
      url: normalizeUrl(url),
      type,
      category: category.trim(),
      tags: tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      notes: notes.trim(),
      favorite: initialItem?.favorite || false,
    };

    if (metadata) {
      itemData.metadata = {
        description: metadata.description,
        favicon: metadata.favicon,
        image: metadata.image,
        domain: metadata.domain,
      };
    } else if (initialItem?.metadata) {
      itemData.metadata = initialItem.metadata;
    }
    if (aiSuggestion) {
      itemData.ai = {
        keywords: aiSuggestion.keywords,
        summary: aiSuggestion.summary,
      };
    } else if (initialItem?.ai) {
      itemData.ai = initialItem.ai;
    }
    await onSave(itemData);
  } catch (error) {
  console.error("Failed to save item:", error);
} finally {
    setSaving(false);
  }
};

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-bg)] shadow-2xl">

        {/* HEADER */}

        <div className="flex items-center justify-between border-b border-[var(--vault-border)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">
              {mode === "edit" ? "Edit Item" : "Add Item"}
            </h2>

            <p className="mt-1 text-xs text-[var(--vault-text-muted)]">
              {mode === "edit"
                ? "Update the details of this item."
                : "Save something you want to remember."}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--vault-text-muted)] transition hover:bg-[var(--vault-hover)] hover:text-[var(--vault-text)]"
          >
            <X size={17} />
          </button>
        </div>

        {/* FORM */}

        <form
          onSubmit={handleSubmit}
          className="max-h-[75vh] overflow-y-auto p-5"
        >
          <div className="space-y-4">

            {/* TITLE */}

            <div>
              <label className="mb-1.5 block text-xs font-medium">
                Title
              </label>

              <input
                value={title}
                onChange={(event) =>
                  setTitle(event.target.value)
                }
                placeholder="e.g. Spinnaker"
                autoFocus
                className="h-10 w-full rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] px-3 text-sm text-[var(--vault-text)] outline-none transition placeholder:text-[var(--vault-text-dim)] focus:border-[var(--vault-border-hover)]"
              />
            </div>

            {/* URL */}

            <div>
              <label className="mb-1.5 block text-xs font-medium">
                URL
              </label>

              <input
                type="text"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                }}
                placeholder="https://example.com"
                className="h-10 w-full rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] px-3 text-sm text-[var(--vault-text)] outline-none transition placeholder:text-[var(--vault-text-dim)] focus:border-[var(--vault-border-hover)]"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={fetchMetadata}
                  disabled={metadataLoading || !url.trim()}
                  className="rounded-lg border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] px-3 py-1.5 text-[11px] font-medium text-[var(--vault-text-muted)] transition hover:bg-[var(--vault-hover)] hover:text-[var(--vault-text)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {metadataLoading
                    ? "Fetching..."
                    : "Fetch website information"}
                </button>

                {metadata?.domain && (
                  <span className="truncate text-[11px] text-[var(--vault-text-dim)]">
                    {metadata.domain}
                  </span>
                )}
              </div>

              {metadataError && (
                <p className="mt-1.5 text-[11px] text-red-500">
                  {metadataError}
                </p>
              )}

              <div className="mt-3 rounded-xl border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium">
                      AI organization
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--vault-text-muted)]">
                      Get category, tags, keywords and a short summary.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={analyzeWithAI}
                    disabled={
                      aiLoading ||
                      (!title.trim() &&
                        !url.trim() &&
                        !notes.trim() &&
                        !metadata?.description)
                    }
                    className="shrink-0 rounded-lg bg-[var(--vault-text)] px-3 py-1.5 text-[11px] font-medium text-[var(--vault-bg)] transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {aiLoading ? "Analyzing..." : "Analyze with AI"}
                  </button>
                </div>

                {aiError && (
                  <p className="mt-2 text-[11px] text-red-500">
                    {aiError}
                  </p>
                )}

                {aiSuggestion && (
                  <div className="mt-3 border-t border-[var(--vault-border)] pt-3">
                    <div className="space-y-2.5">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--vault-text-dim)]">
                          Category
                        </p>
                        <p className="mt-1 text-xs font-medium">
                          {aiSuggestion.category}
                        </p>
                      </div>

                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--vault-text-dim)]">
                          Suggested tags
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {aiSuggestion.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-lg border border-[var(--vault-border)] bg-[var(--vault-bg)] px-2 py-1 text-[10px] text-[var(--vault-text-muted)]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--vault-text-dim)]">
                          Keywords
                        </p>
                        <p className="mt-1 text-[11px] leading-5 text-[var(--vault-text-muted)]">
                          {aiSuggestion.keywords.join(" · ")}
                        </p>
                      </div>

                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--vault-text-dim)]">
                          Summary
                        </p>
                        <p className="mt-1 text-[11px] leading-5 text-[var(--vault-text-muted)]">
                          {aiSuggestion.summary}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={applyAISuggestions}
                      className="mt-3 w-full rounded-lg border border-[var(--vault-border)] bg-[var(--vault-bg)] px-3 py-2 text-[11px] font-medium text-[var(--vault-text)] transition hover:bg-[var(--vault-hover)]"
                    >
                      Apply AI suggestions
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* TYPE + CATEGORY */}

            <div className="grid gap-4 sm:grid-cols-2">

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Type
                </label>

                <select
                  value={type}
                  onChange={(event) =>
                    setType(event.target.value)
                  }
                  className="h-10 w-full rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] px-3 text-sm text-[var(--vault-text)] outline-none"
                >
                  {itemTypes.map((itemType) => (
                    <option
                      key={itemType}
                      value={itemType}
                    >
                      {itemType}
                    </option>
                  ))}
                </select>
              </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    Category
                  </label>

                  <select
                    value={category}
                    onChange={(event) =>
                      setCategory(event.target.value)
                    }
                    className="h-10 w-full rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] px-3 text-sm text-[var(--vault-text)] outline-none focus:border-[var(--vault-border-hover)]"
                  >
                    <option value="">Select category</option>
                    <option value="Watches">Watches</option>
                    <option value="Technology">Technology</option>
                    <option value="Software">Software</option>
                    <option value="Games">Games</option>
                    <option value="Books">Books</option>
                    <option value="Movies">Movies</option>
                    <option value="Music">Music</option>
                    <option value="Learning">Learning</option>
                    <option value="Shopping">Shopping</option>
                    <option value="Travel">Travel</option>
                    <option value="Finance">Finance</option>
                    <option value="Other">Other</option>
                  </select>
                
              </div>

            </div>

            {/* TAGS */}

    <div>
      <label className="mb-1.5 block text-xs font-medium">
        Tags
      </label>

      <div className="min-h-10 w-full rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] px-2.5 py-2 transition focus-within:border-[var(--vault-border-hover)]">
        <div className="flex flex-wrap items-center gap-1.5">

          {tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean)
            .map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] px-2 py-1 text-[11px] text-[var(--vault-text-muted)]"
              >
                {tag}

                <button
                  type="button"
                  onClick={() => {
                    setTags(
                      tags
                        .split(",")
                        .map((value) => value.trim())
                        .filter(
                          (value) =>
                            value &&
                            value.toLowerCase() !==
                              tag.toLowerCase()
                        )
                        .join(", ")
                    );
                  }}
                  className="text-[var(--vault-text-dim)] hover:text-[var(--vault-text)]"
                >
                  ×
                </button>
              </span>
            ))}

          <input
            value={tagInput}
            onChange={(event) =>
              setTagInput(event.target.value)
            }
            onKeyDown={(event) => {
              if (
                event.key === "Enter" ||
                event.key === ","
              ) {
                event.preventDefault();

                const newTag = tagInput.trim();

                if (!newTag) return;

                const existingTags = tags
                  .split(",")
                  .map((tag) => tag.trim())
                  .filter(Boolean);

                const alreadyExists = existingTags.some(
                  (tag) =>
                    tag.toLowerCase() ===
                    newTag.toLowerCase()
                );

                if (!alreadyExists) {
                  setTags(
                    [...existingTags, newTag].join(", ")
                  );
                }

                setTagInput("");
              }
            }}
            placeholder="Add tag..."
            className="min-w-[90px] flex-1 bg-transparent px-1 py-1 text-xs text-[var(--vault-text)] outline-none placeholder:text-[var(--vault-text-dim)]"
          />

        </div>
        </div>

        <p className="mt-1.5 text-[11px] text-[var(--vault-text-dim)]">
          Press Enter or comma to add a tag.
        </p>
      </div>

            {/* NOTES */}

            <div>
              <label className="mb-1.5 block text-xs font-medium">
                Notes
              </label>

              <textarea
                value={notes}
                onChange={(event) =>
                  setNotes(event.target.value)
                }
                placeholder="Why did you save this?"
                rows={4}
                className="w-full resize-none rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] px-3 py-2.5 text-sm text-[var(--vault-text)] outline-none transition placeholder:text-[var(--vault-text-dim)] focus:border-[var(--vault-border-hover)]"
              />
            </div>

          </div>

          {/* ACTIONS */}

          <div className="mt-6 flex justify-end gap-2 border-t border-[var(--vault-border)] pt-4">

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--vault-border)] px-4 py-2.5 text-xs font-medium text-[var(--vault-text-muted)] transition hover:bg-[var(--vault-hover)]"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="rounded-xl bg-[var(--vault-text)] px-4 py-2.5 text-xs font-medium text-[var(--vault-bg)] transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : mode === "edit"
                  ? "Save Changes"
                  : "Add Item"}
            </button>

          </div>
        </form>
      </div>
    </div>
  );
}