"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "@/components/theme-provider";
import AuthGuard from "@/components/auth-guard";
import { useAuth } from "@/components/use-auth";
import {
  createItem,
  getItems,
  removeItem,
  updateItem,
} from "@/lib/firestore";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import {
  Archive,
  BookOpen,
  Box,
  ChevronDown,
  CircleHelp,
  Clock3,
  Compass,
  Gamepad2,
  Heart,
  Home,
  LayoutGrid,
  Link2,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Sun,
  Tag,
  Wrench,
  X,
} from "lucide-react";
import ItemModal, {
  ItemFormData,
} from "@/components/item-modal";
type Item = {
  id: string;
  title: string;
  url: string;
  type: string;
  category: string;
  tags: string[];
  notes: string;
  favorite: boolean;
  createdAt: number;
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


const itemTypes = [
  { name: "Websites", type: "Website", icon: Link2 },
  { name: "Apps", type: "App", icon: Box },
  { name: "Games", type: "Game", icon: Gamepad2 },
  { name: "Books", type: "Book", icon: BookOpen },
  { name: "Tools", type: "Tool", icon: Wrench },
];

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeItemUrl(url: string) {
  const trimmed = url.trim();

  if (!trimmed) return "";

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;

    const parsed = new URL(withProtocol);

    parsed.hash = "";
    parsed.pathname = parsed.pathname.replace(/\/+$/, "") || "/";

    return parsed.toString().replace(/\/$/, "").toLowerCase();
  } catch {
    return trimmed.replace(/\/+$/, "").toLowerCase();
  }
}

function levenshtein(a: string, b: string) {
  const matrix = Array.from({ length: b.length + 1 }, (_, i) => [i]);

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      matrix[i][j] =
        b[i - 1] === a[j - 1]
          ? matrix[i - 1][j - 1]
          : Math.min(
              matrix[i - 1][j - 1] + 1,
              matrix[i][j - 1] + 1,
              matrix[i - 1][j] + 1
            );
    }
  }

  return matrix[b.length][a.length];
}

function searchScore(item: Item, query: string) {
  const normalizedQuery = normalize(query);

  if (!normalizedQuery) return 1;

  const queryWords = normalizedQuery.split(" ");

  const searchable = {
    title: normalize(item.title),
    type: normalize(item.type),
    category: normalize(item.category),
    tags: item.tags.map(normalize).join(" "),
    notes: normalize(item.notes),
    url: normalize(item.url),

    // Website metadata
    description: normalize(
      item.metadata?.description || ""
    ),
    domain: normalize(
      item.metadata?.domain || ""
    ),

    // AI-generated information
    aiKeywords: normalize(
      item.ai?.keywords?.join(" ") || ""
    ),
    aiSummary: normalize(
      item.ai?.summary || ""
    ),
  };

  let score = 0;

  for (const word of queryWords) {
    if (!word) continue;

    /*
     * ==========================================
     * 1. TITLE — strongest signal
     * ==========================================
     */

    if (searchable.title === word) {
      score += 150;
    } else if (searchable.title.startsWith(word)) {
      score += 100;
    } else if (searchable.title.includes(word)) {
      score += 80;
    }

    /*
     * ==========================================
     * 2. AI KEYWORDS — very strong signal
     * ==========================================
     */

    if (searchable.aiKeywords === word) {
      score += 120;
    } else if (
      searchable.aiKeywords
        .split(" ")
        .some((keyword) => keyword === word)
    ) {
      score += 100;
    } else if (
      searchable.aiKeywords.includes(word)
    ) {
      score += 70;
    }

    /*
     * ==========================================
     * 3. CATEGORY
     * ==========================================
     */

    if (searchable.category === word) {
      score += 100;
    } else if (
      searchable.category.includes(word)
    ) {
      score += 75;
    }

    /*
     * ==========================================
     * 4. USER TAGS
     * ==========================================
     */

    if (
      searchable.tags
        .split(" ")
        .some((tag) => tag === word)
    ) {
      score += 80;
    } else if (searchable.tags.includes(word)) {
      score += 55;
    }

    /*
     * ==========================================
     * 5. TYPE
     * ==========================================
     */

    if (searchable.type === word) {
      score += 70;
    } else if (searchable.type.includes(word)) {
      score += 40;
    }

    /*
     * ==========================================
     * 6. AI SUMMARY
     * ==========================================
     */

    if (searchable.aiSummary.includes(word)) {
      score += 30;
    }

    /*
     * ==========================================
     * 7. WEBSITE DESCRIPTION
     * ==========================================
     */

    if (searchable.description.includes(word)) {
      score += 25;
    }

    /*
     * ==========================================
     * 8. NOTES
     * ==========================================
     */

    if (searchable.notes.includes(word)) {
      score += 20;
    }

    /*
     * ==========================================
     * 9. DOMAIN / URL
     * ==========================================
     */

    if (searchable.domain.includes(word)) {
      score += 15;
    }

    if (searchable.url.includes(word)) {
      score += 10;
    }

    /*
     * ==========================================
     * 10. FUZZY MATCHING
     * ==========================================
     */

    const allWords = Object.values(searchable)
      .join(" ")
      .split(/\s+/);

    for (const candidate of allWords) {
      if (
        candidate.length < 3 ||
        word.length < 3
      ) {
        continue;
      }

      if (candidate === word) {
        continue;
      }

      const distance = levenshtein(
        word,
        candidate
      );

      if (distance <= 1) {
        score += 15;
        break;
      }

      if (
        distance <= 2 &&
        word.length >= 5
      ) {
        score += 8;
        break;
      }
    }
  }

  /*
   * ==========================================
   * EXACT PHRASE MATCH
   * ==========================================
   */

  if (
    searchable.title === normalizedQuery
  ) {
    score += 200;
  } else if (
    searchable.title.includes(normalizedQuery)
  ) {
    score += 100;
  }

  if (
    searchable.category === normalizedQuery
  ) {
    score += 120;
  } else if (
    searchable.category.includes(normalizedQuery)
  ) {
    score += 80;
  }

  if (
    searchable.tags.includes(normalizedQuery)
  ) {
    score += 70;
  }

  if (
    searchable.aiKeywords.includes(normalizedQuery)
  ) {
    score += 90;
  }

  if (
    searchable.aiSummary.includes(normalizedQuery)
  ) {
    score += 40;
  }

  return score;
}

export default function HomePage() {
  return (
    <AuthGuard>
      <VaultDashboard />
    </AuthGuard>
  );
}

function VaultDashboard() {
    const { theme, setTheme } = useTheme();
    const { user } = useAuth();

    const [activePage, setActivePage] = useState("Dashboard");
    const [searchQuery, setSearchQuery] = useState("");
    const [aiSearchLoading, setAiSearchLoading] = useState(false);
    const [aiSearchTerms, setAiSearchTerms] = useState<string[]>([]);
    const [aiSearchCategories, setAiSearchCategories] = useState<string[]>([]);
    const [aiSearchTypes, setAiSearchTypes] = useState<string[]>([]);
    const [items, setItems] = useState<Item[]>([]);
    const [showAddModal, setShowAddModal] = useState(false);
    const [editingItem, setEditingItem] = useState<Item | null>(null);
    const [showMobileMenu, setShowMobileMenu] = useState(false);
    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [mounted, setMounted] = useState(false);

    const [loadingItems, setLoadingItems] = useState(true);
    const [databaseError, setDatabaseError] = useState("");
    const aiSearchRequestRef = useRef(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Keep the page behind the mobile drawer from scrolling while
  // the navigation drawer is open. Restore the previous body state
  // when the drawer closes or the component unmounts.
  useEffect(() => {
    if (!showMobileMenu) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [showMobileMenu]);

  useEffect(() => {
    if (!user) return;

    const loadItems = async () => {
      try {
        setLoadingItems(true);
        setDatabaseError("");

        const firestoreItems = await getItems(user.uid);

        setItems(
          firestoreItems.map((item) => ({
            id: item.id,
            title: item.title,
            url: item.url,
            type: item.type,
            category: item.category,
            tags: item.tags || [],
            notes: item.notes || "",
            favorite: item.favorite || false,
            createdAt: item.createdAt,
            metadata: item.metadata,
            ai: item.ai,
          }))
        );
      } catch (error) {
        console.error("Failed to load Firestore items:", error);

        setDatabaseError(
          "Unable to load your vault. Please refresh and try again."
        );
      } finally {
        setLoadingItems(false);
      }
    };

    loadItems();
  }, [user]);

  const favoriteItems = items.filter((item) => item.favorite);

  const dynamicCategories = useMemo(() => {
    const categoryMap = new Map<string, { name: string; count: number }>();

    items.forEach((item) => {
      const name = item.category?.trim();
      if (!name) return;
      const key = name.toLowerCase();
      const existing = categoryMap.get(key);
      categoryMap.set(key, {
        name: existing?.name || name,
        count: (existing?.count || 0) + 1,
      });
    });

    return Array.from(categoryMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [items]);

  const selectedDynamicCategoryKey = activePage.startsWith("category:")
    ? activePage.slice("category:".length)
    : "";

  const selectedDynamicCategory = dynamicCategories.find(
    (category) =>
      category.name.toLowerCase() === selectedDynamicCategoryKey.toLowerCase()
  );

  const displayActivePage = selectedDynamicCategory?.name || activePage;

  // Dashboard shows only the four newest saved items by default.
  const recentItems = useMemo(
    () =>
      [...items]
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 4),
    [items]
  );

  const filteredItems = useMemo(() => {
      if (!searchQuery.trim()) {
        return [...items].sort(
          (a, b) => b.createdAt - a.createdAt
        );
      }

      const localResults = items
        .map((item) => ({
          item,
          score: searchScore(item, searchQuery),
        }))
        .filter((result) => result.score > 0);

      // If AI hasn't interpreted the query yet,
      // use normal local search.
      if (
        aiSearchTerms.length === 0 &&
        aiSearchCategories.length === 0 &&
        aiSearchTypes.length === 0
      ) {
        return localResults
          .sort((a, b) => b.score - a.score)
          .map((result) => result.item);
      }

      const smartResults = items
        .map((item) => {
          let score = searchScore(item, searchQuery);

          const searchableAIKeywords =
            item.ai?.keywords?.map((keyword) =>
              normalize(keyword)
            ) || [];

          const searchableCategory =
            normalize(item.category);

          const searchableType =
            normalize(item.type);

          const searchableText = [
            normalize(item.title),
            normalize(item.url),
            normalize(item.notes),
            normalize(item.ai?.summary || ""),
            normalize(
              item.metadata?.description || ""
            ),
            ...searchableAIKeywords,
          ].join(" ");

          // AI keyword matches
          for (const term of aiSearchTerms) {
            const normalizedTerm = normalize(term);

            if (
              searchableAIKeywords.some((keyword) =>
                keyword.includes(normalizedTerm)
              )
            ) {
              score += 60;
            } else if (
              searchableText.includes(normalizedTerm)
            ) {
              score += 30;
            }
          }

          // AI category matches
          for (const category of aiSearchCategories) {
            const normalizedCategory =
              normalize(category);

            if (
              searchableCategory.includes(
                normalizedCategory
              )
            ) {
              score += 70;
            }
          }

          // AI type matches
          for (const type of aiSearchTypes) {
            const normalizedType = normalize(type);

            if (
              searchableType.includes(normalizedType)
            ) {
              score += 50;
            }
          }

          return {
            item,
            score,
          };
        })
        .filter((result) => result.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((result) => result.item);

      return smartResults;
    }, [
      items,
      searchQuery,
      aiSearchTerms,
      aiSearchCategories,
      aiSearchTypes,
    ]);

  const dashboardItems = searchQuery.trim()
    ? filteredItems
    : recentItems;

  const interpretSearchWithAI = async (query: string) => {
    const trimmedQuery = query.trim();
    const requestId = ++aiSearchRequestRef.current;

    if (!trimmedQuery || trimmedQuery.length < 4) {
      setAiSearchTerms([]);
      setAiSearchCategories([]);
      setAiSearchTypes([]);
      setAiSearchLoading(false);
      return;
    }

    try {
      setAiSearchLoading(true);

      const response = await fetch("/api/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query: trimmedQuery,
        }),
      });

      if (!response.ok) {
        throw new Error(`AI search failed with status ${response.status}.`);
      }

      const data = await response.json();

      // Ignore a slower response belonging to an older query.
      if (requestId !== aiSearchRequestRef.current) return;

      setAiSearchTerms(
        Array.isArray(data.keywords) ? data.keywords : []
      );

      setAiSearchCategories(
        Array.isArray(data.categories) ? data.categories : []
      );

      setAiSearchTypes(
        Array.isArray(data.types) ? data.types : []
      );
    } catch (error) {
      if (requestId !== aiSearchRequestRef.current) return;

      console.error("AI search interpretation failed:", error);

      // Local search remains fully usable if Gemini is unavailable.
      setAiSearchTerms([]);
      setAiSearchCategories([]);
      setAiSearchTypes([]);
    } finally {
      if (requestId === aiSearchRequestRef.current) {
        setAiSearchLoading(false);
      }
    }
  };

  useEffect(() => {
    const query = searchQuery.trim();

    if (!query || query.length < 4) {
      aiSearchRequestRef.current += 1;
      setAiSearchTerms([]);
      setAiSearchCategories([]);
      setAiSearchTypes([]);
      setAiSearchLoading(false);
      return;
    }

    const timer = setTimeout(() => {
      interpretSearchWithAI(query);
    }, 700);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const toggleFavorite = async (id: string) => {
    if (!user) return;

    const item = items.find((currentItem) => currentItem.id === id);

    if (!item) return;

    const newFavoriteState = !item.favorite;

    try {
      await updateItem(user.uid, id, {
        favorite: newFavoriteState,
      });

      setItems((currentItems) =>
        currentItems.map((currentItem) =>
          currentItem.id === id
            ? {
                ...currentItem,
                favorite: newFavoriteState,
              }
            : currentItem
        )
      );
    } catch (error) {
      console.error("Failed to update favorite:", error);

      setDatabaseError(
        "Unable to update favorite. Please try again."
      );
    }
  };

  const addItem = async (
    newItem: Omit<Item, "id" | "createdAt">
  ) => {
    if (!user) return;

    try {
      setDatabaseError("");

      const incomingUrl = normalizeItemUrl(newItem.url);

      const normalizedTitle = normalize(newItem.title);

      const duplicate = items.find((item) => {
        const sameUrl =
          Boolean(incomingUrl) &&
          normalizeItemUrl(item.url) === incomingUrl;

        const sameTitleWithoutUrl =
          !incomingUrl &&
          !item.url &&
          normalize(item.title) === normalizedTitle;

        return sameUrl || sameTitleWithoutUrl;
      });

      if (duplicate) {
        setDatabaseError(
          `"${duplicate.title}" is already in your vault.`
        );
        return;
      }

      const firestoreItem = await createItem(user.uid, {
        ...newItem,
        url: incomingUrl,
        createdAt: Date.now(),
      });

      const item: Item = {
        ...firestoreItem,
        id: firestoreItem.id,
      };

      setItems((current) => [item, ...current]);
      setShowAddModal(false);
    } catch (error) {
      console.error("Failed to create item:", error);

      setDatabaseError(
        "Unable to save this item. Please try again."
      );
    }
  };
const editItem = async (
  id: string,
  changes: Partial<Item>
) => {
  if (!user) return;

  try {
    setDatabaseError("");

    const normalizedChanges = {
      ...changes,
      ...(changes.url !== undefined
        ? { url: normalizeItemUrl(changes.url) }
        : {}),
    };

    if (normalizedChanges.url) {
      const duplicate = items.find(
        (item) =>
          item.id !== id &&
          normalizeItemUrl(item.url) === normalizedChanges.url
      );

      if (duplicate) {
        setDatabaseError(
          `"${duplicate.title}" is already using this URL.`
        );
        setEditingItem(null);
        return;
      }
    }

    await updateItem(user.uid, id, normalizedChanges);

    setItems((currentItems) =>
      currentItems.map((item) =>
        item.id === id
          ? { ...item, ...normalizedChanges }
          : item
      )
    );

    setEditingItem(null);
  } catch (error) {
    console.error("Failed to update item:", error);

    setDatabaseError(
      "Unable to update this item. Please try again."
    );

    // Close the edit form even when the update fails.
    setEditingItem(null);
  }
};
  const deleteItem = async (id: string) => {
    if (!user) return;

    try {
      await removeItem(user.uid, id);

      setItems((current) =>
        current.filter((item) => item.id !== id)
      );
    } catch (error) {
      console.error("Failed to delete item:", error);

      setDatabaseError(
        "Unable to delete this item. Please try again."
      );
    }
  };

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };
  if (loadingItems) {
    return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--vault-bg)] text-[var(--vault-text)]">
      <div className="flex flex-col items-center gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--vault-text)] text-[var(--vault-bg)]">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        </div>

        <p className="text-sm text-[var(--vault-text-muted)]">
          Loading your vault...
        </p>
      </div>
    </main>
    );
  }

  return (
    <main className="min-h-screen bg-[var(--vault-bg)] text-[var(--vault-text)] transition-colors">
      <div className="flex min-h-screen">

        {/* MOBILE NAVIGATION */}

        {showMobileMenu && (
          <div className="fixed inset-0 z-50 overflow-hidden overscroll-none md:hidden">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setShowMobileMenu(false)}
              className="absolute inset-0 touch-none bg-black/50"
            />

            <aside className="relative flex h-dvh max-h-dvh min-h-0 w-[min(88vw,320px)] flex-col overflow-y-auto overscroll-contain border-r border-[var(--vault-border)] bg-[var(--vault-sidebar)] p-3 pb-5 shadow-2xl [scrollbar-width:thin] [-webkit-overflow-scrolling:touch]">
              <div className="flex h-16 items-center justify-between px-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--vault-text)] text-[var(--vault-bg)]">
                    <Sparkles size={18} />
                  </div>
                  <div>
                    <h1 className="text-[15px] font-semibold">AI Vault</h1>
                    <p className="text-[11px] text-[var(--vault-text-muted)]">
                      Your digital memory
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setShowMobileMenu(false)}
                  aria-label="Close navigation"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--vault-text-muted)] hover:bg-[var(--vault-hover)]"
                >
                  <X size={17} />
                </button>
              </div>

              <button
                onClick={() => {
                  setShowAddModal(true);
                  setShowMobileMenu(false);
                }}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--vault-text)] px-4 py-2.5 text-sm font-medium text-[var(--vault-bg)]"
              >
                <Plus size={17} />
                Add Item
              </button>

              <nav className="mt-7">
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--vault-text-dim)]">
                  Workspace
                </p>

                {[
                  { label: "Dashboard", icon: <Home size={17} /> },
                  { label: "All Items", icon: <LayoutGrid size={17} /> },
                  { label: "Favorites", icon: <Star size={17} /> },
                  { label: "Recently Added", icon: <Clock3 size={17} /> },
                ].map((item) => (
                  <button
                    key={item.label}
                    onClick={() => {
                      setActivePage(item.label);
                      setShowMobileMenu(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
                      activePage === item.label
                        ? "bg-[var(--vault-hover)] text-[var(--vault-text)]"
                        : "text-[var(--vault-text-muted)]"
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>

              <nav className="mt-7">
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--vault-text-dim)]">
                  Types
                </p>

                {itemTypes.map((type) => {
                  const Icon = type.icon;
                  return (
                    <button
                      key={type.name}
                      onClick={() => {
                        setSearchQuery("");
                        setActivePage(type.name);
                        setShowMobileMenu(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
                        activePage === type.name
                          ? "bg-[var(--vault-hover)] text-[var(--vault-text)]"
                          : "text-[var(--vault-text-muted)]"
                      }`}
                    >
                      <Icon size={16} />
                      <span>{type.name}</span>
                    </button>
                  );
                })}
              </nav>

              <nav className="mt-7">
                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--vault-text-dim)]">
                  Categories
                </p>

                {dynamicCategories.length > 0 ? (
                  <div>
                    {dynamicCategories.map((category) => (
                      <button
                        key={category.name}
                        onClick={() => {
                          setSearchQuery("");
                          setActivePage(`category:${category.name}`);
                          setShowMobileMenu(false);
                        }}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
                          activePage.toLowerCase() ===
                          `category:${category.name}`.toLowerCase()
                            ? "bg-[var(--vault-hover)] text-[var(--vault-text)]"
                            : "text-[var(--vault-text-muted)]"
                        }`}
                      >
                        <Tag size={16} />
                        <span className="min-w-0 flex-1 truncate text-left">
                          {category.name}
                        </span>
                        <span className="text-xs text-[var(--vault-text-dim)]">
                          {category.count}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="px-3 text-xs leading-5 text-[var(--vault-text-dim)]">
                    Categories will appear as you save items.
                  </p>
                )}
              </nav>

              <div className="mt-auto border-t border-[var(--vault-border)] pt-3">
                <button
                  onClick={() => {
                    toggleTheme();
                    setShowMobileMenu(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[var(--vault-text-muted)]"
                >
                  {mounted && theme === "dark" ? (
                    <Sun size={17} />
                  ) : (
                    <Moon size={17} />
                  )}
                  {mounted && theme === "dark" ? "Light Mode" : "Dark Mode"}
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* SIDEBAR */}

        <aside className="hidden w-[250px] shrink-0 border-r border-[var(--vault-border)] bg-[var(--vault-sidebar)] md:flex md:flex-col">

          <div className="flex h-20 items-center px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--vault-text)] text-[var(--vault-bg)]">
                <Sparkles size={18} strokeWidth={2.5} />
              </div>

              <div>
                <h1 className="text-[15px] font-semibold tracking-tight">
                  AI Vault
                </h1>

                <p className="text-[11px] text-[var(--vault-text-muted)]">
                  Your digital memory
                </p>
              </div>
            </div>
          </div>

          <div className="px-3">
            <button
              onClick={() => setShowAddModal(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--vault-text)] px-4 py-2.5 text-sm font-medium text-[var(--vault-bg)] transition hover:opacity-85"
            >
              <Plus size={17} />
              Add Item
            </button>
          </div>

          <nav className="mt-7 px-3">
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--vault-text-dim)]">
              Workspace
            </p>

            <SidebarItem
              icon={<Home size={17} />}
              label="Dashboard"
              active={activePage === "Dashboard"}
              onClick={() => setActivePage("Dashboard")}
            />

            <SidebarItem
              icon={<LayoutGrid size={17} />}
              label="All Items"
              active={activePage === "All Items"}
              onClick={() => setActivePage("All Items")}
              count={items.length}
            />

            <SidebarItem
              icon={<Star size={17} />}
              label="Favorites"
              active={activePage === "Favorites"}
              onClick={() => setActivePage("Favorites")}
              count={favoriteItems.length}
            />

            <SidebarItem
              icon={<Clock3 size={17} />}
              label="Recently Added"
              active={activePage === "Recently Added"}
              onClick={() => setActivePage("Recently Added")}
            />
          </nav>

            <nav className="mt-7 px-3">
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--vault-text-dim)]">
                Types
              </p>

              {itemTypes.map((type) => {
                const Icon = type.icon;
                const count = items.filter(
                  (item) =>
                    item.type.toLowerCase() === type.type.toLowerCase()
                ).length;

                return (
                  <button
                    key={type.name}
                    onClick={() => {
                      setSearchQuery("");
                      setActivePage(type.name);
                    }}
                    className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                      activePage === type.name
                        ? "bg-[var(--vault-hover)] text-[var(--vault-text)]"
                        : "text-[var(--vault-text-muted)] hover:bg-[var(--vault-hover)] hover:text-[var(--vault-text)]"
                    }`}
                  >
                    <Icon size={16} strokeWidth={1.8} />
                    <span>{type.name}</span>
                    <span className="ml-auto text-xs text-[var(--vault-text-dim)]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </nav>

            <nav className="mt-7 px-3">
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--vault-text-dim)]">
                Categories
              </p>

              {dynamicCategories.length > 0 ? (
                <div className="max-h-48 overflow-y-auto pr-1">
                  {dynamicCategories.map((category) => (
                    <button
                      key={category.name}
                      onClick={() => {
                        setSearchQuery("");
                        setActivePage(`category:${category.name}`);
                      }}
                      className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                        activePage.toLowerCase() ===
                          `category:${category.name}`.toLowerCase()
                          ? "bg-[var(--vault-hover)] text-[var(--vault-text)]"
                          : "text-[var(--vault-text-muted)] hover:bg-[var(--vault-hover)] hover:text-[var(--vault-text)]"
                      }`}
                    >
                      <Tag size={16} strokeWidth={1.8} />
                      <span className="min-w-0 flex-1 truncate text-left">
                        {category.name}
                      </span>
                      <span className="text-xs text-[var(--vault-text-dim)]">
                        {category.count}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="px-3 text-xs leading-5 text-[var(--vault-text-dim)]">
                  Categories will appear as you save items.
                </p>
              )}
            </nav>

          <div className="mt-auto border-t border-[var(--vault-border)] p-3">

            <button
              onClick={toggleTheme}
              className="mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[var(--vault-text-muted)] transition hover:bg-[var(--vault-hover)] hover:text-[var(--vault-text)]"
            >
              {mounted && theme === "dark" ? (
                <Sun size={17} />
              ) : (
                <Moon size={17} />
              )}

              <span>
                {mounted && theme === "dark"
                  ? "Light Mode"
                  : "Dark Mode"}
              </span>
            </button>

            <SidebarItem
              icon={<Settings size={17} />}
              label="Settings"
              active={false}
            />

            <SidebarItem
              icon={<CircleHelp size={17} />}
              label="Help"
              active={false}
            />

          </div>
        </aside>

        {/* MAIN */}

        <section className="min-w-0 flex-1">

          <header className="sticky top-0 z-20 flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-[var(--vault-border)] bg-[var(--vault-bg)]/90 px-5 py-3 backdrop-blur-xl md:h-20 md:flex-nowrap md:gap-0 md:px-8 md:py-0">

            <div className="flex items-center gap-3 md:hidden">
              <button
                onClick={() => setShowMobileMenu(true)}
                aria-label="Open navigation"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] text-[var(--vault-text-muted)]"
              >
                <LayoutGrid size={17} />
              </button>

              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--vault-text)] text-[var(--vault-bg)]">
                  <Sparkles size={16} />
                </div>

                <span className="font-semibold">
                  AI Vault
                </span>
              </div>
            </div>

            <div className="relative hidden w-full max-w-md md:block">

              <Search
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--vault-text-dim)]"
              />

              <input
                type="text"
                inputMode="search"
                value={searchQuery}
                onChange={(event) =>
                  setSearchQuery(event.target.value)
                }
                placeholder="Search your vault..."
                aria-label="Search your vault"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-10 w-full rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] pl-10 pr-10 text-sm text-[var(--vault-text)] outline-none transition placeholder:text-[var(--vault-text-dim)] focus:border-[var(--vault-border-hover)]"
              />

              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--vault-text-dim)] hover:text-[var(--vault-text)]"
                >
                  <X size={15} />
                </button>
              )}

            </div>

            <div className="relative">
              <button
                onClick={() => setShowProfileMenu((current) => !current)}
                className="flex items-center gap-2 rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] px-3 py-2 text-sm text-[var(--vault-text-muted)] transition hover:bg-[var(--vault-hover)]"
              >
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || "User"}
                    className="h-6 w-6 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-600 text-[10px] font-semibold text-white">
                    {(user?.displayName || user?.email || "U")
                      .charAt(0)
                      .toUpperCase()}
                  </div>
                )}

                <span className="hidden max-w-[140px] truncate sm:block">
                  {user?.displayName || user?.email || "User"}
                </span>

                <ChevronDown size={14} />
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 top-full z-50 mt-2 w-[min(16rem,calc(100vw-2rem))] rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-surface)] p-2 shadow-2xl">
                  <div className="px-3 py-3">
                    <p className="truncate text-sm font-medium text-[var(--vault-text)]">
                      {user?.displayName || "User"}
                    </p>
                    <p className="mt-1 truncate text-xs text-[var(--vault-text-muted)]">
                      {user?.email || ""}
                    </p>
                  </div>

                  <div className="my-1 h-px bg-[var(--vault-border)]" />

                  <button
                    onClick={() => setShowProfileMenu(false)}
                    className="flex w-full items-center rounded-xl px-3 py-2.5 text-sm text-[var(--vault-text-muted)] hover:bg-[var(--vault-hover)] hover:text-[var(--vault-text)]"
                  >
                    Account
                  </button>

                  <button
                    onClick={async () => {
                      try {
                        await signOut(auth);
                      } catch (error) {
                        console.error("Failed to sign out:", error);
                      }
                    }}
                    className="flex w-full items-center rounded-xl px-3 py-2.5 text-sm text-red-500 hover:bg-red-500/10"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>

            <div className="relative order-3 w-full md:hidden">
              <Search
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--vault-text-dim)]"
              />

              <input
                type="text"
                inputMode="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search your vault..."
                aria-label="Search your vault"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-11 w-full rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] pl-10 pr-10 text-sm text-[var(--vault-text)] outline-none placeholder:text-[var(--vault-text-dim)] focus:border-[var(--vault-border-hover)]"
              />

              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--vault-text-dim)] hover:text-[var(--vault-text)]"
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>

          </header>

          <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-5 sm:py-8 md:px-8 md:py-10">
            {databaseError && (
              <div className="mb-6 flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-500">
                <span>{databaseError}</span>

                <button
                  onClick={() => setDatabaseError("")}
                  className="ml-4"
                >
                  <X size={14} />
                </button>
              </div>
            )}
            {searchQuery.trim() ? (

              /* ================= GLOBAL SEARCH ================= */

                /* ================= SEARCH MODE ================= */

                <section className="min-h-[calc(100vh-8rem)]">

                  <div className="mb-8">

                    <div className="mb-3 flex items-center gap-2 text-xs text-[var(--vault-text-muted)]">
                      <Search size={14} />
                      Search results
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">

                      <div>

                        <h2 className="text-3xl font-semibold tracking-tight">
                          Results for &quot;{searchQuery}&quot;
                        </h2>

                        <div className="mt-2 flex items-center gap-2 text-sm text-[var(--vault-text-muted)]">
                          <span>
                            {filteredItems.length}{" "}
                            {filteredItems.length === 1 ? "item" : "items"}{" "}
                            found
                          </span>
                          {aiSearchLoading && (
                            <span className="inline-flex items-center gap-1.5 text-[var(--vault-text-dim)]">
                              <span className="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent" />
                              Understanding search...
                            </span>
                          )}
                        </div>

                      </div>

                      <button
                        onClick={() => setSearchQuery("")}
                        className="flex w-fit items-center gap-2 rounded-xl border border-[var(--vault-border)] bg-[var(--vault-surface)] px-3 py-2 text-xs text-[var(--vault-text-muted)] transition hover:bg-[var(--vault-hover)] hover:text-[var(--vault-text)]"
                      >
                        <X size={14} />
                        Clear search
                      </button>

                    </div>

                  </div>

                  {filteredItems.length > 0 ? (

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">

                      {filteredItems.map((item) => (
                        <ItemCard
                          key={item.id}
                          item={item}
                          onFavorite={() =>
                            toggleFavorite(item.id)
                          }
                          onDelete={() =>
                            deleteItem(item.id)
                          }
                          onEdit={() => setEditingItem(item)}
                        />
                      ))}

                    </div>

                  ) : (

                    <div className="flex min-h-[45vh] items-center justify-center">

                      <div className="max-w-md text-center">

                        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-surface)]">

                          <Search
                            size={21}
                            className="text-[var(--vault-text-muted)]"
                          />

                        </div>

                        <h3 className="text-lg font-semibold">
                          Nothing found
                        </h3>

                        <p className="mt-2 text-sm leading-6 text-[var(--vault-text-muted)]">
                          We couldn't find anything matching{" "}
                          <span className="font-medium text-[var(--vault-text)]">
                            &quot;{searchQuery}&quot;
                          </span>
                          .
                        </p>

                        <button
                          onClick={() =>
                            setSearchQuery("")
                          }
                          className="mt-5 rounded-xl bg-[var(--vault-text)] px-4 py-2.5 text-xs font-medium text-[var(--vault-bg)] transition hover:opacity-85"
                        >
                          Back to dashboard
                        </button>

                      </div>

                    </div>

                  )}

                </section>



            ) : (

              activePage === "Dashboard" ? (

                /* ================= NORMAL DASHBOARD ================= */

                <>

                  <section className="mb-10">

                    <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] px-3 py-1.5 text-xs text-[var(--vault-text-muted)]">

                      <Compass size={13} />

                      Personal discovery vault

                    </div>

                    <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
                      Welcome back, {user?.displayName?.split(" ")[0] || "there"}.
                    </h2>

                    <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--vault-text-muted)]">
                      Save the things you discover. AI Vault will help you
                      remember and find them later.
                    </p>

                  </section>

                  <section className="mb-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

                    <StatCard
                      icon={<Archive size={18} />}
                      label="Total items"
                      value={items.length}
                    />

                    <StatCard
                      icon={<Star size={18} />}
                      label="Favorites"
                      value={favoriteItems.length}
                    />

                    <StatCard
                      icon={<Tag size={18} />}
                      label="Categories"
                      value={
                        new Set(
                          items.map(
                            (item) => item.category
                          )
                        ).size
                      }
                    />

                    <StatCard
                      icon={<Sparkles size={18} />}
                      label="AI organized"
                      value={
                        items.filter(
                          (item) =>
                            Boolean(
                              item.ai?.summary ||
                              item.ai?.keywords?.length
                            )
                        ).length
                      }
                    />

                  </section>

                  <section className="mb-10">

                    <SectionHeader
                      title="Explore by category"
                      description="Organize your discoveries your way."
                    />

                    {dynamicCategories.length > 0 ? (
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {dynamicCategories.slice(0, 8).map((category) => (
                          <button
                            key={category.name}
                            onClick={() => {
                              setSearchQuery("");
                              setActivePage(`category:${category.name}`);
                            }}
                            className="group rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-surface)] p-5 text-left transition hover:-translate-y-0.5 hover:border-[var(--vault-border-hover)] hover:bg-[var(--vault-hover)]"
                          >
                            <div className="mb-8 flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] text-[var(--vault-text-muted)]">
                              <Tag size={17} />
                            </div>
                            <p className="truncate text-sm font-medium">
                              {category.name}
                            </p>
                            <p className="mt-1 text-xs text-[var(--vault-text-muted)]">
                              {category.count}{" "}
                              {category.count === 1 ? "item" : "items"}
                            </p>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-[var(--vault-border)] bg-[var(--vault-surface)] px-6 py-10 text-center">
                        <Tag
                          size={20}
                          className="mx-auto text-[var(--vault-text-muted)]"
                        />
                        <p className="mt-3 text-sm font-medium">
                          No categories yet
                        </p>
                        <p className="mt-1 text-xs text-[var(--vault-text-muted)]">
                          Add an item with a category to start organizing your vault.
                        </p>
                      </div>
                    )}

                  </section>

                  <section>

                    <SectionHeader
                      title="Recently saved"
                      description="The latest things in your vault."
                      action={
                        <button
                          onClick={() =>
                            setShowAddModal(true)
                          }
                          className="flex items-center gap-1.5 text-xs font-medium text-[var(--vault-text-muted)] transition hover:text-[var(--vault-text)]"
                        >
                          <Plus size={14} />
                          Add item
                        </button>
                      }
                    />

                    {dashboardItems.length > 0 ? (

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">

                        {dashboardItems.map((item) => (
                          <ItemCard
                            key={item.id}
                            item={item}
                            onFavorite={() =>
                              toggleFavorite(item.id)
                            }
                            onDelete={() =>
                              deleteItem(item.id)
                            }
                            onEdit={() => setEditingItem(item)}
                          />
                        ))}

                      </div>

                    ) : (

                      <EmptyState
                        searchQuery=""
                        onAdd={() =>
                          setShowAddModal(true)
                        }
                      />

                    )}

                  </section>

                </>

              
            
              ) : (



              <section>
                <div className="mb-8">
                  <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] px-3 py-1.5 text-xs text-[var(--vault-text-muted)]">
                    {activePage === "All Items" ? (
                      <LayoutGrid size={13} />
                    ) : activePage === "Favorites" ? (
                      <Star size={13} />
                    ) : activePage === "Recently Added" ? (
                      <Clock3 size={13} />
                    ) : (
                      <Tag size={13} />
                    )}
                    {displayActivePage}
                  </div>

                  <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
                    {displayActivePage}
                  </h2>

                  <p className="mt-2 text-sm text-[var(--vault-text-muted)]">
                    {activePage === "All Items"
                      ? "Everything you've saved in your vault."
                      : activePage === "Favorites"
                        ? "The items you've marked as favorites."
                        : activePage === "Recently Added"
                          ? "Your latest discoveries."
                          : `Your ${displayActivePage.toLowerCase()} collection.`}
                  </p>
                </div>

                {(() => {
                  let pageItems = [...items];

                  if (activePage === "Favorites") {
                    pageItems = pageItems.filter((item) => item.favorite);
                  } else if (activePage === "Recently Added") {
                    pageItems.sort((a, b) => b.createdAt - a.createdAt);
                    pageItems = pageItems.slice(0, 20);
                  } else {
                    const selectedType = itemTypes.find(
                      (type) => type.name === activePage
                    );

                    if (selectedType) {
                      pageItems = pageItems.filter(
                        (item) =>
                          item.type.toLowerCase() ===
                          selectedType.type.toLowerCase()
                      );
                    } else if (selectedDynamicCategory) {
                      pageItems = pageItems.filter(
                        (item) =>
                          item.category?.trim().toLowerCase() ===
                          selectedDynamicCategory.name.toLowerCase()
                      );
                    } else {
                      pageItems.sort((a, b) => b.createdAt - a.createdAt);
                    }
                  }

                  return pageItems.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {pageItems.map((item) => (
                        <ItemCard
                          key={item.id}
                          item={item}
                          onFavorite={() => toggleFavorite(item.id)}
                          onDelete={() => deleteItem(item.id)}
                          onEdit={() => setEditingItem(item)}
                        />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      searchQuery=""
                      onAdd={() => setShowAddModal(true)}
                    />
                  );
                })()}
              </section>

              )

            )}



          </div>

        </section>

      </div>

      {showAddModal && (
          <ItemModal
            mode="add"
            onClose={() => setShowAddModal(false)}
            onSave={async (item) => {
              await addItem(item);
            }}
          />
        )}

        {editingItem && (
          <ItemModal
            mode="edit"
            initialItem={editingItem}
            onClose={() => setEditingItem(null)}
            onSave={async (changes) => {
              await editItem(editingItem.id, changes);
            }}
          />
      )}

    </main>
  );
}

function SidebarItem({
  icon,
  label,
  active,
  count,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  count?: number;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
        active
          ? "bg-[var(--vault-hover)] text-[var(--vault-text)]"
          : "text-[var(--vault-text-muted)] hover:bg-[var(--vault-hover)] hover:text-[var(--vault-text)]"
      }`}
    >
      {icon}

      <span>{label}</span>

      {count !== undefined && (
        <span className="ml-auto text-xs text-[var(--vault-text-dim)]">
          {count}
        </span>
      )}
    </button>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-surface)] p-5">

      <div className="mb-5 flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] text-[var(--vault-text-muted)]">
        {icon}
      </div>

      <p className="text-xs text-[var(--vault-text-muted)]">
        {label}
      </p>

      <p className="mt-1 text-2xl font-semibold tracking-tight">
        {value}
      </p>

    </div>
  );
}

function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-end justify-between">

      <div>
        <h3 className="text-base font-semibold">
          {title}
        </h3>

        <p className="mt-1 text-xs text-[var(--vault-text-muted)]">
          {description}
        </p>
      </div>

      {action}

    </div>
  );
}

function ItemCard({
  item,
  onFavorite,
  onDelete,
  onEdit,
}: {
  item: Item;
  onFavorite: () => void | Promise<void>;
  onDelete: () => void | Promise<void>;
  onEdit: () => void | Promise<void>;
}) {
  const typeIcon = {
    Website: Link2,
    App: Box,
    Game: Gamepad2,
    Book: BookOpen,
    Tool: Wrench,
  }[item.type] || Link2;

  const Icon = typeIcon;

  const aiKeywords = item.ai?.keywords || [];
  const aiSummary = item.ai?.summary || "";

  return (
    <article className="group relative flex min-h-[260px] flex-col rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-surface)] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--vault-border-hover)] hover:bg-[var(--vault-hover)]">

      {/* TOP ROW */}

      <div className="flex items-start justify-between gap-4">

        {/* ICON */}

        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] text-[var(--vault-text-muted)]">
          <Icon size={19} strokeWidth={1.8} />
        </div>

        {/* ACTIONS */}

        <div className="flex items-center gap-0.5 opacity-70 transition group-hover:opacity-100">

          <button
            onClick={onEdit}
            title="Edit item"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--vault-text-muted)] transition hover:bg-[var(--vault-hover)] hover:text-[var(--vault-text)]"
          >
            <Settings size={15} />
          </button>

          <button
            onClick={onFavorite}
            title={
              item.favorite
                ? "Remove from favorites"
                : "Add to favorites"
            }
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              item.favorite
                ? "text-amber-500"
                : "text-[var(--vault-text-muted)] hover:bg-[var(--vault-hover)] hover:text-[var(--vault-text)]"
            }`}
          >
            <Heart
              size={16}
              fill={item.favorite ? "currentColor" : "none"}
            />
          </button>

          <button
            onClick={onDelete}
            title="Delete item"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--vault-text-muted)] transition hover:bg-red-500/10 hover:text-red-500"
          >
            <X size={16} />
          </button>

        </div>
      </div>

      {/* CONTENT */}

      <div className="mt-5 min-w-0">

        <div className="flex min-w-0 items-center gap-2">

          <h3
            className="min-w-0 truncate text-base font-semibold tracking-tight text-[var(--vault-text)]"
            title={item.title}
          >
            {item.title}
          </h3>

          <span className="shrink-0 rounded-md border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--vault-text-muted)]">
            {item.type}
          </span>

        </div>

        {/* AI SUMMARY */}

        {aiSummary ? (
          <p
            className="mt-2 line-clamp-2 text-sm leading-5 text-[var(--vault-text-muted)]"
            title={aiSummary}
          >
            {aiSummary}
          </p>
        ) : item.notes ? (
          <p
            className="mt-2 line-clamp-2 text-sm leading-5 text-[var(--vault-text-muted)]"
            title={item.notes}
          >
            {item.notes}
          </p>
        ) : null}

        {/* URL */}

        {item.url && (
          <p
            className="mt-2 truncate text-[11px] text-[var(--vault-text-dim)]"
            title={item.url}
          >
            {item.url.replace(/^https?:\/\//, "")}
          </p>
        )}

      </div>

      {/* AI KEYWORDS */}

      {aiKeywords.length > 0 && (
        <div className="mt-4 flex min-w-0 flex-wrap gap-1.5">

          {aiKeywords.slice(0, 3).map((keyword) => (
            <span
              key={keyword}
              className="rounded-full border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] px-2 py-1 text-[10px] text-[var(--vault-text-dim)]"
            >
              {keyword}
            </span>
          ))}

          {aiKeywords.length > 3 && (
            <span className="px-1 py-1 text-[10px] text-[var(--vault-text-dim)]">
              +{aiKeywords.length - 3}
            </span>
          )}

        </div>
      )}

      {/* BOTTOM */}

      <div className="mt-auto pt-5">

        <div className="flex min-w-0 items-center justify-between gap-3">

          {/* USER TAGS */}

          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">

            {item.category && (
              <span className="shrink-0 rounded-full border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] px-2.5 py-1 text-[10px] font-medium text-[var(--vault-text-muted)]">
                {item.category}
              </span>
            )}

            {item.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="shrink-0 rounded-full border border-[var(--vault-border)] px-2.5 py-1 text-[10px] text-[var(--vault-text-dim)]"
              >
                {tag}
              </span>
            ))}

            {item.tags.length > 2 && (
              <span className="shrink-0 text-[10px] text-[var(--vault-text-dim)]">
                +{item.tags.length - 2}
              </span>
            )}

          </div>

          {/* OPEN */}

          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--vault-text-muted)] transition hover:bg-[var(--vault-surface-soft)] hover:text-[var(--vault-text)]"
            >
              Open
              <span className="text-[11px]">↗</span>
            </a>
          )}

        </div>

      </div>
    </article>
  );
}
function EmptyState({
  searchQuery,
  onAdd,
}: {
  searchQuery: string;
  onAdd: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[var(--vault-border)] bg-[var(--vault-surface)] px-6 py-16 text-center">

      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-surface-soft)]">
        <Search size={19} className="text-[var(--vault-text-muted)]" />
      </div>

      <h4 className="text-sm font-medium">
        {searchQuery ? "Nothing found" : "Your vault is waiting"}
      </h4>

      <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-[var(--vault-text-muted)]">
        {searchQuery
          ? "Try a different search term."
          : "Save your first discovery and start building your personal memory."}
      </p>

      {!searchQuery && (
        <button
          onClick={onAdd}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--vault-text)] px-4 py-2.5 text-xs font-medium text-[var(--vault-bg)] hover:opacity-85"
        >
          <Plus size={15} />
          Add your first item
        </button>
      )}

    </div>
  );
}

function AddItemModal({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (
    item: Omit<Item, "id" | "createdAt">
  ) => void | Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [type, setType] = useState("Website");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    if (!title.trim()) return;

    onSave({
      title: title.trim(),
      url: url.trim(),
      type,
      category: category.trim() || "Uncategorized",
      tags: tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      notes: notes.trim(),
      favorite: false,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-surface)] p-6 shadow-2xl"
      >

        <div className="mb-6 flex items-start justify-between">

          <div>
            <h2 className="text-lg font-semibold">
              Add to your vault
            </h2>

            <p className="mt-1 text-xs text-[var(--vault-text-muted)]">
              Save something you want to remember.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-[var(--vault-text-muted)] hover:bg-[var(--vault-hover)]"
          >
            <X size={17} />
          </button>

        </div>

        <div className="space-y-4">

          <FormInput
            label="Title"
            placeholder="e.g. Titan"
            value={title}
            onChange={setTitle}
            required
          />

          <FormInput
            label="URL"
            placeholder="https://example.com"
            type="url"
            value={url}
            onChange={setUrl}
          />

          <div className="grid grid-cols-2 gap-3">

            <div>
              <label className="mb-2 block text-xs font-medium text-[var(--vault-text-muted)]">
                Type
              </label>

              <select
                value={type}
                onChange={(event) => setType(event.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] px-3 text-sm outline-none"
              >
                <option>Website</option>
                <option>Article</option>
                <option>Video</option>
                <option>App</option>
                <option>Game</option>
                <option>Book</option>
                <option>Course</option>
                <option>Product</option>
                <option>Tool</option>
                <option>Other</option>
              </select>
            </div>

            <FormInput
              label="Category"
              placeholder="Watches"
              value={category}
              onChange={setCategory}
            />

          </div>

          <FormInput
            label="Tags"
            placeholder="Indian, Watches, Fashion"
            value={tags}
            onChange={setTags}
          />

          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--vault-text-muted)]">
              Notes
            </label>

            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Why are you saving this?"
              rows={3}
              className="w-full resize-none rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] px-3.5 py-3 text-sm outline-none placeholder:text-[var(--vault-text-dim)] focus:border-[var(--vault-border-hover)]"
            />
          </div>

        </div>

        <div className="mt-6 flex gap-3">

          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-[var(--vault-border)] py-2.5 text-sm text-[var(--vault-text-muted)] hover:bg-[var(--vault-hover)]"
          >
            Cancel
          </button>

          <button
            type="submit"
            className="flex-1 rounded-xl bg-[var(--vault-text)] py-2.5 text-sm font-medium text-[var(--vault-bg)] hover:opacity-85"
          >
            Save Item
          </button>

        </div>

      </form>
    </div>
  );
}

function FormInput({
  label,
  placeholder,
  value,
  onChange,
  type = "text",
  required = false,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="mb-2 block text-xs font-medium text-[var(--vault-text-muted)]">
        {label}
      </label>

      <input
        required={required}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] px-3.5 text-sm outline-none placeholder:text-[var(--vault-text-dim)] focus:border-[var(--vault-border-hover)]"
      />
    </div>
  );
}