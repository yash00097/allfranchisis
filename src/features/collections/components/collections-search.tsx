"use client";

import {
  type CSSProperties,
  createContext,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from "react";
import {
  type BrowserCollection,
  CollectionGrid,
  filterByName,
} from "@/features/collections/components/collection-browser";
import { CollectionSearch } from "@/features/collections/components/collection-search";

// The input sits in the hero; the results replace the region below it.
const SearchContext = createContext<{
  query: string;
  setQuery: (query: string) => void;
  searchPool: BrowserCollection[];
} | null>(null);

function useSearch() {
  const context = useContext(SearchContext);
  if (!context) throw new Error("Wrap in CollectionsSearchProvider");
  return context;
}

export function CollectionsSearchProvider({
  searchPool,
  children,
}: {
  searchPool: BrowserCollection[];
  children: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const value = useMemo(
    () => ({ query, setQuery, searchPool }),
    [query, searchPool],
  );
  return (
    <SearchContext.Provider value={value}>{children}</SearchContext.Provider>
  );
}

export function HeroSearch({ style }: { style?: CSSProperties }) {
  const { query, setQuery, searchPool } = useSearch();
  const count = query.trim() ? filterByName(searchPool, query).length : null;
  return (
    <>
      <CollectionSearch
        value={query}
        onChange={setQuery}
        placeholder={`Search ${searchPool.length} collections`}
        style={style}
        className="home-rise w-full max-w-xl backdrop-blur-xl"
      />
      <p id="collections-search-status" role="status" className="sr-only">
        {count === null
          ? ""
          : `${count} ${count === 1 ? "collection" : "collections"} found`}
      </p>
    </>
  );
}

// Keeps results in the first viewport: the spotlight would push them below the fold.
export function HideWhileSearching({ children }: { children: ReactNode }) {
  const { query } = useSearch();
  return query.trim() ? null : children;
}

export function SearchResultsOr({ children }: { children: ReactNode }) {
  const { query, searchPool } = useSearch();
  const results = useMemo(
    () => (query.trim() ? filterByName(searchPool, query) : null),
    [searchPool, query],
  );
  if (!results) return children;
  return (
    <section aria-label="Search results" className="flex flex-col gap-6">
      <h2 className="font-heading text-2xl font-medium">
        Results for “{query.trim()}”
      </h2>
      <CollectionGrid collections={results} />
    </section>
  );
}
