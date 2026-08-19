"use client";

import { useEffect, useMemo, useState } from "react";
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
};


const categories = [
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
  };

  let score = 0;

  for (const word of queryWords) {
    if (!word) continue;

    if (searchable.title === word) score += 100;
    else if (searchable.title.includes(word)) score += 60;

    if (searchable.category.includes(word)) score += 40;

    if (searchable.tags.includes(word)) score += 35;

    if (searchable.type.includes(word)) score += 25;

    if (searchable.notes.includes(word)) score += 15;

    if (searchable.url.includes(word)) score += 10;

    const allWords = Object.values(searchable)
      .join(" ")
      .split(" ");

    for (const candidate of allWords) {
      if (candidate.length < 3 || word.length < 3) continue;

      const distance = levenshtein(word, candidate);

      if (distance <= 1) {
        score += 20;
        break;
      }

      if (distance <= 2 && word.length >= 5) {
        score += 10;
        break;
      }
    }
  }

  if (
    searchable.title.includes(normalizedQuery) ||
    searchable.category.includes(normalizedQuery) ||
    searchable.tags.includes(normalizedQuery)
  ) {
    score += 50;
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
    const [items, setItems] = useState<Item[]>([]);
    const [showAddModal, setShowAddModal] = useState(false);
    const [editingItem, setEditingItem] = useState<Item | null>(null);
    const [showMobileMenu, setShowMobileMenu] = useState(false);
    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [mounted, setMounted] = useState(false);

    const [loadingItems, setLoadingItems] = useState(true);
    const [databaseError, setDatabaseError] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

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

  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) {
      return [...items].sort((a, b) => b.createdAt - a.createdAt);
    }

    return items
      .map((item) => ({
        item,
        score: searchScore(item, searchQuery),
      }))
      .filter((result) => result.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((result) => result.item);
  }, [items, searchQuery]);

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

      if (incomingUrl) {
        const duplicate = items.find(
          (item) =>
            normalizeItemUrl(item.url) === incomingUrl
        );

        if (duplicate) {
          setDatabaseError(
            `"${duplicate.title}" is already in your vault.`
          );
          return;
        }
      }

      const firestoreItem = await createItem(user.uid, {
        ...newItem,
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
      await updateItem(user.uid, id, changes);

      setItems((currentItems) =>
        currentItems.map((item) =>
          item.id === id
            ? { ...item, ...changes }
            : item
        )
      );

      setEditingItem(null);
    } catch (error) {
      console.error("Failed to update item:", error);

      setDatabaseError(
        "Unable to update this item. Please try again."
      );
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
          <div className="fixed inset-0 z-50 md:hidden">
            <button
              aria-label="Close navigation"
              onClick={() => setShowMobileMenu(false)}
              className="absolute inset-0 bg-black/50"
            />

            <aside className="relative flex h-full w-[280px] flex-col border-r border-[var(--vault-border)] bg-[var(--vault-sidebar)] p-3 shadow-2xl">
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
                  Categories
                </p>

                {categories.map((category) => {
                  const Icon = category.icon;

                  return (
                    <button
                      key={category.name}
                      onClick={() => {
                        setActivePage(category.name);
                        setShowMobileMenu(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
                        activePage === category.name
                          ? "bg-[var(--vault-hover)] text-[var(--vault-text)]"
                          : "text-[var(--vault-text-muted)]"
                      }`}
                    >
                      <Icon size={16} />
                      <span>{category.name}</span>
                    </button>
                  );
                })}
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
              Categories
            </p>

            {categories.map((category) => {
              const Icon = category.icon;

              const count = items.filter(
                (item) =>
                  item.type.toLowerCase() === category.type.toLowerCase()
              ).length;

              return (
                <button
                  key={category.name}
                  onClick={() => setActivePage(category.name)}
                  className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                    activePage === category.name
                      ? "bg-[var(--vault-hover)] text-[var(--vault-text)]"
                      : "text-[var(--vault-text-muted)] hover:bg-[var(--vault-hover)] hover:text-[var(--vault-text)]"
                  }`}
                >
                  <Icon size={16} strokeWidth={1.8} />

                  <span>{category.name}</span>

                  <span className="ml-auto text-xs text-[var(--vault-text-dim)]">
                    {count}
                  </span>
                </button>
              );
            })}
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
                value={searchQuery}
                onChange={(event) =>
                  setSearchQuery(event.target.value)
                }
                placeholder="Search your vault..."
                className="h-10 w-full rounded-xl border border-[var(--vault-border)] bg-[var(--vault-input)] pl-10 pr-10 text-sm text-[var(--vault-text)] outline-none transition placeholder:text-[var(--vault-text-dim)] focus:border-[var(--vault-border-hover)]"
              />

              {searchQuery && (
                <button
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
                <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-surface)] p-2 shadow-2xl">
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
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search your vault..."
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

          <div className="mx-auto max-w-7xl px-5 py-8 md:px-8 md:py-10">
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

                        <p className="mt-2 text-sm text-[var(--vault-text-muted)]">
                          {filteredItems.length}{" "}
                          {filteredItems.length === 1
                            ? "item"
                            : "items"}{" "}
                          found
                        </p>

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

                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">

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
                      value={0}
                    />

                  </section>

                  <section className="mb-10">

                    <SectionHeader
                      title="Explore by category"
                      description="Organize your discoveries your way."
                    />

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">

                      {categories.map((category) => {

                        const Icon = category.icon;

                        return (
                          <button
                            key={category.name}
                            onClick={() => setActivePage(category.name)}
                            className="group rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-surface)] p-5 text-left transition hover:-translate-y-0.5 hover:border-[var(--vault-border-hover)] hover:bg-[var(--vault-hover)]"
                          >

                            <div className="mb-8 flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--vault-border)] bg-[var(--vault-surface-soft)] text-[var(--vault-text-muted)]">
                              <Icon size={17} />
                            </div>

                            <p className="text-sm font-medium">
                              {category.name}
                            </p>

                            <p className="mt-1 text-xs text-[var(--vault-text-muted)]">

                              {
                                items.filter(
                                  (item) =>
                                    item.type.toLowerCase() ===
                                    category.type.toLowerCase()
                                ).length
                              }{" "}
                              items

                            </p>

                          </button>
                        );

                      })}

                    </div>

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

                    {filteredItems.length > 0 ? (

                      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">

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

                      <EmptyState
                        searchQuery=""
                        onAdd={() =>
                          setShowAddModal(true)
                        }
                      />

                    )}

                  </section>

                </>

              )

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
                    {activePage}
                  </div>

                  <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
                    {activePage}
                  </h2>

                  <p className="mt-2 text-sm text-[var(--vault-text-muted)]">
                    {activePage === "All Items"
                      ? "Everything you've saved in your vault."
                      : activePage === "Favorites"
                        ? "The items you've marked as favorites."
                        : activePage === "Recently Added"
                          ? "Your latest discoveries."
                          : `Your ${activePage.toLowerCase()} collection.`}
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
                    const selectedCategory = categories.find(
                      (category) => category.name === activePage
                    );

                    if (selectedCategory) {
                      pageItems = pageItems.filter(
                        (item) =>
                          item.type.toLowerCase() ===
                          selectedCategory.type.toLowerCase()
                      );
                    } else {
                      pageItems.sort((a, b) => b.createdAt - a.createdAt);
                    }
                  }

                  return pageItems.length > 0 ? (
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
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
  onFavorite: () => void;
  onDelete: () => void;
  onEdit: () => void;
}) {
  const typeIcon = {
    Website: Link2,
    App: Box,
    Game: Gamepad2,
    Book: BookOpen,
    Tool: Wrench,
  }[item.type] || Link2;

  const Icon = typeIcon;

  return (
    <article className="group relative flex min-h-[230px] flex-col rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-surface)] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--vault-border-hover)] hover:bg-[var(--vault-hover)]">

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

        {item.notes && (
          <p
            className="mt-2 line-clamp-2 text-sm leading-5 text-[var(--vault-text-muted)]"
            title={item.notes}
          >
            {item.notes}
          </p>
        )}

        {item.url && (
          <p
            className="mt-2 truncate text-[11px] text-[var(--vault-text-dim)]"
            title={item.url}
          >
            {item.url.replace(/^https?:\/\//, "")}
          </p>
        )}

      </div>

      {/* BOTTOM */}

      <div className="mt-auto pt-5">

        <div className="flex min-w-0 items-center justify-between gap-3">

          {/* TAGS */}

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