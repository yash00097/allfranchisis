"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import {
  addMediaToCollection,
  createCollection,
  deleteCollection,
  removeMediaFromCollection,
  reorderCollectionMedia,
  searchCollectionMedia,
  setMediaRecommended,
  updateCollection,
} from "@/features/collections/actions";
import { GenreMultiselect } from "@/features/collections/components/genre-multiselect";
import { SeasonSeparationDialog } from "@/features/collections/components/season-separation-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { tmdbImage } from "@/lib/tmdb/images";

type ManagerMedia = {
  id: string;
  tmdbId: number;
  mediaType: "MOVIE" | "TV";
  title: string;
  posterPath: string | null;
  displayOrder: number;
  seasonCount: number | null;
  seasonGroups: SeasonGroup[];
  isRecommended: boolean;
};

type SeasonGroup = {
  id: string;
  groupOrder: number;
  displayOrder: number;
  seasonNumbers: number[];
};

type ManagerEntry = {
  key: string;
  mediaItemId: string;
  tmdbId: number;
  mediaType: "MOVIE" | "TV";
  title: string;
  posterPath: string | null;
  seasonCount: number | null;
  seasonGroups: SeasonGroup[];
  seasonNumbers: number[];
  groupId: string | null;
  displayOrder: number;
};

type ManagerCollection = {
  id: string;
  name: string;
  slug: string;
  description: string;
  genres: string[];
  coverImageUrl: string | null;
  backdropUrl: string | null;
  media: ManagerMedia[];
};

type SearchResult = {
  id: number;
  mediaType: "MOVIE" | "TV";
  title: string;
  overview: string;
  posterPath: string | null;
  releaseDate: string;
  voteAverage: number | null;
};

export function CollectionManager({
  collections,
}: {
  collections: ManagerCollection[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [selectedCollection, setSelectedCollection] = useState(
    collections[0]?.id ?? "",
  );
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [addingKey, setAddingKey] = useState("");
  const [addError, setAddError] = useState("");
  const activeCollection = collections.find(
    (collection) => collection.id === selectedCollection,
  );

  useEffect(() => {
    if (
      !collections.some((collection) => collection.id === selectedCollection)
    ) {
      setSelectedCollection(collections[0]?.id ?? "");
    }
  }, [collections, selectedCollection]);

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearching(true);
    setSearchError("");
    try {
      setSearchResults(await searchCollectionMedia(query));
    } catch (error) {
      setSearchError(
        error instanceof Error ? error.message : "TMDB search failed.",
      );
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function handleAdd(formData: FormData) {
    const key = `${formData.get("mediaType")}-${formData.get("tmdbId")}`;
    setAddingKey(key);
    setAddError("");
    try {
      await addMediaToCollection(formData);
      setAddError("");
      router.refresh();
    } catch (error) {
      setAddError(
        error instanceof Error ? error.message : "Unable to add this title.",
      );
    } finally {
      setAddingKey("");
    }
  }

  async function handleMutation(
    action: (formData: FormData) => Promise<void>,
    formData: FormData,
  ) {
    await action(formData);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-8">
      <Card>
        <CardHeader>
          <CardTitle>Create collection</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            action={(formData) => handleMutation(createCollection, formData)}
            className="grid gap-4 md:grid-cols-2"
          >
            <Field label="Name" name="name" required />
            <Field
              label="Slug"
              name="slug"
              placeholder="Optional, generated from name"
            />
            <Field label="Cover image URL or TMDB path" name="coverImageUrl" />
            <Field label="Backdrop image URL or TMDB path" name="backdropUrl" />
            <label className="grid gap-2 md:col-span-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" name="description" required />
            </label>
            <GenreMultiselect
              key={`new-${collections.length}`}
              id="genres-new"
              className="md:col-span-2"
            />
            <Button type="submit" className="w-fit">
              Create collection
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Find media on TMDB</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {collections.length ? (
            <label className="grid max-w-md gap-2">
              <Label htmlFor="targetCollection">Selected collection</Label>
              <select
                id="targetCollection"
                value={selectedCollection}
                onChange={(event) => setSelectedCollection(event.target.value)}
                className="h-8 border border-input bg-background px-2 text-sm"
              >
                {collections.map((collection) => (
                  <option key={collection.id} value={collection.id}>
                    {collection.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <form
            onSubmit={handleSearch}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search movies or TV shows"
              aria-label="Search TMDB"
            />
            <Button type="submit" disabled={searching}>
              {searching ? "Searching..." : "Search TMDB"}
            </Button>
          </form>
          {searchError ? (
            <p className="text-sm text-destructive">{searchError}</p>
          ) : null}
          {addError ? (
            <p className="text-sm text-destructive">{addError}</p>
          ) : null}
          {searchResults.map((result) => (
            <div
              key={`${result.mediaType}-${result.id}`}
              className="flex gap-3 border p-3"
            >
              <div className="size-16 shrink-0 overflow-hidden bg-muted">
                {result.posterPath ? (
                  <img
                    src={tmdbImage(result.posterPath, "w185") ?? undefined}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap gap-2">
                  <h3 className="font-semibold">{result.title}</h3>
                  <Badge variant="outline">
                    {result.mediaType === "MOVIE" ? "Movie" : "TV"}
                  </Badge>
                </div>
                <p className="line-clamp-2 text-sm text-muted-foreground">
                  {result.overview || "No overview available."}
                </p>
                <p className="text-xs text-muted-foreground">
                  {result.releaseDate || "Date unavailable"} · TMDB{" "}
                  {result.voteAverage?.toFixed(1) ?? "N/A"}
                </p>
              </div>
              <form action={handleAdd} className="self-center">
                <input
                  type="hidden"
                  name="collectionId"
                  value={selectedCollection}
                />
                <input type="hidden" name="tmdbId" value={result.id} />
                <input
                  type="hidden"
                  name="mediaType"
                  value={result.mediaType}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    !selectedCollection ||
                    addingKey === `${result.mediaType}-${result.id}`
                  }
                >
                  {addingKey === `${result.mediaType}-${result.id}`
                    ? "Adding..."
                    : "Add"}
                </Button>
              </form>
            </div>
          ))}
          {!collections.length ? (
            <p className="text-sm text-muted-foreground">
              Create a collection before adding media.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {activeCollection ? (
        <ManagedCollection
          key={`${activeCollection.id}-${activeCollection.name}-${activeCollection.slug}-${(activeCollection.genres ?? []).join(",")}-${activeCollection.media.map((item) => `${item.id}:${item.seasonGroups.map((group) => `${group.id}-${group.seasonNumbers.join(".")}`).join("|")}`).join(",")}`}
          collection={activeCollection}
          handleMutation={handleMutation}
        />
      ) : null}
      {!collections.length ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>No collections yet</EmptyTitle>
            <EmptyDescription>
              Create your first collection above.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}
    </div>
  );
}

function ManagedCollection({
  collection,
  handleMutation,
}: {
  collection: ManagerCollection;
  handleMutation: (
    action: (formData: FormData) => Promise<void>,
    formData: FormData,
  ) => Promise<void>;
}) {
  const router = useRouter();
  const initialEntries = buildEntries(collection.media);
  const [entries, setEntries] = useState(initialEntries);
  const initialEntryKeys = initialEntries.map((entry) => entry.key);
  const mediaOrderChanged =
    entries.length !== initialEntryKeys.length ||
    entries.some((entry, index) => entry.key !== initialEntryKeys[index]);

  const initialDraft = {
    name: collection.name,
    slug: collection.slug,
    coverImageUrl: collection.coverImageUrl ?? "",
    backdropUrl: collection.backdropUrl ?? "",
    description: collection.description,
  };
  const [draft, setDraft] = useState(initialDraft);
  const [genres, setGenres] = useState<string[]>(collection.genres ?? []);
  const setDraftField = (key: keyof typeof initialDraft) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const collectionChanged =
    draft.name !== initialDraft.name ||
    draft.slug !== initialDraft.slug ||
    draft.coverImageUrl !== initialDraft.coverImageUrl ||
    draft.backdropUrl !== initialDraft.backdropUrl ||
    draft.description !== initialDraft.description ||
    [...genres].sort().join("|") !==
      [...(collection.genres ?? [])].sort().join("|");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{collection.name}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <form
          action={(formData) => handleMutation(updateCollection, formData)}
          className="grid gap-3 md:grid-cols-2"
        >
          <input type="hidden" name="id" value={collection.id} />
          <Field
            label="Name"
            name="name"
            value={draft.name}
            onChange={setDraftField("name")}
            required
          />
          <Field
            label="Slug"
            name="slug"
            value={draft.slug}
            onChange={setDraftField("slug")}
            required
          />
          <Field
            label="Cover image"
            name="coverImageUrl"
            value={draft.coverImageUrl}
            onChange={setDraftField("coverImageUrl")}
          />
          <Field
            label="Backdrop image"
            name="backdropUrl"
            value={draft.backdropUrl}
            onChange={setDraftField("backdropUrl")}
          />
          <label className="grid gap-2 md:col-span-2">
            <Label htmlFor={`description-${collection.id}`}>Description</Label>
            <Textarea
              id={`description-${collection.id}`}
              name="description"
              value={draft.description}
              onChange={(event) =>
                setDraftField("description")(event.target.value)
              }
              required
            />
          </label>
          <GenreMultiselect
            id={`genres-${collection.id}`}
            defaultValue={collection.genres}
            onValueChange={setGenres}
            className="md:col-span-2"
          />
          <Button type="submit" className="w-fit" disabled={!collectionChanged}>
            Save changes
          </Button>
        </form>
        <div className="flex flex-col gap-2 border-t pt-4">
          <h3 className="font-semibold">Media order</h3>
          {entries.map((entry, index) => {
            const media = collection.media.find(
              (item) => item.id === entry.mediaItemId,
            );
            if (!media) return null;
            const isFirstGroup =
              !entry.groupId ||
              entry.seasonGroups.every((group) => group.id !== entry.groupId) ||
              entry.seasonGroups[0]?.id === entry.groupId;
            return (
              <div
                key={entry.key}
                className="flex items-center gap-3 border p-2"
              >
                <div className="size-10 shrink-0 overflow-hidden bg-muted">
                  {entry.posterPath ? (
                    <img
                      src={tmdbImage(entry.posterPath, "w92") ?? undefined}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <span className="min-w-0 flex-1 truncate">
                  {entry.title}
                  {entry.seasonNumbers.length
                    ? ` (${formatSeasonRange(entry.seasonNumbers)})`
                    : ""}
                </span>
                {media.mediaType === "TV" &&
                (media.seasonCount ?? 0) > 0 &&
                isFirstGroup ? (
                  <SeasonSeparationDialog
                    collectionId={collection.id}
                    mediaItemId={media.id}
                    title={media.title}
                    seasonCount={media.seasonCount}
                    seasonGroups={media.seasonGroups}
                    onChanged={() => router.refresh()}
                  />
                ) : null}
                {isFirstGroup ? (
                  <form
                    action={(formData) =>
                      handleMutation(setMediaRecommended, formData)
                    }
                  >
                    <input
                      type="hidden"
                      name="collectionId"
                      value={collection.id}
                    />
                    <input
                      type="hidden"
                      name="mediaItemId"
                      value={entry.mediaItemId}
                    />
                    <input
                      type="hidden"
                      name="recommended"
                      value={String(!media.isRecommended)}
                    />
                    <RecommendButton recommended={media.isRecommended} />
                  </form>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={index === 0}
                  onClick={() => setEntries(move(entries, index, -1))}
                  title="Move up"
                >
                  ↑
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={index === entries.length - 1}
                  onClick={() => setEntries(move(entries, index, 1))}
                  title="Move down"
                >
                  ↓
                </Button>
                <form
                  action={(formData) =>
                    handleMutation(removeMediaFromCollection, formData)
                  }
                >
                  <input
                    type="hidden"
                    name="collectionId"
                    value={collection.id}
                  />
                  <input
                    type="hidden"
                    name="mediaItemId"
                    value={entry.mediaItemId}
                  />
                  <Button type="submit" size="sm" variant="destructive">
                    Remove
                  </Button>
                </form>
              </div>
            );
          })}
          {entries.length ? (
            <MediaOrderForm
              collectionId={collection.id}
              entries={entries}
              changed={mediaOrderChanged}
            />
          ) : (
            <p className="text-sm text-muted-foreground">No media assigned.</p>
          )}
        </div>
        <form
          action={(formData) => handleMutation(deleteCollection, formData)}
          onSubmit={(event) => {
            if (!window.confirm(`Delete ${collection.name}?`))
              event.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={collection.id} />
          <Button type="submit" variant="destructive">
            Delete collection
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function RecommendButton({ recommended }: { recommended: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      size="sm"
      variant={recommended ? "default" : "outline"}
      aria-pressed={recommended}
      aria-busy={pending}
      disabled={pending}
    >
      {recommended ? "Recommended" : "Recommend"}
    </Button>
  );
}

function MediaOrderForm({
  collectionId,
  entries,
  changed,
}: {
  collectionId: string;
  entries: ManagerEntry[];
  changed: boolean;
}) {
  const router = useRouter();
  const [isSaving, startSaving] = useTransition();
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");

  function saveOrder() {
    const formData = new FormData();
    formData.set("collectionId", collectionId);
    formData.set(
      "mediaKeys",
      JSON.stringify(entries.map((entry) => entry.key)),
    );
    setStatus("idle");
    startSaving(async () => {
      try {
        await reorderCollectionMedia(formData);
        setStatus("saved");
        router.refresh();
      } catch {
        setStatus("error");
      }
    });
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-3">
      <Button
        type="button"
        variant="outline"
        disabled={!changed || isSaving}
        onClick={saveOrder}
      >
        {isSaving
          ? "Saving..."
          : status === "saved"
            ? "Saved"
            : "Save media order"}
      </Button>
      {status === "saved" ? (
        <output className="text-sm text-emerald-600">Media order saved.</output>
      ) : null}
      {status === "error" ? (
        <p className="text-sm text-destructive" role="alert">
          Could not save the media order. Please try again.
        </p>
      ) : null}
    </div>
  );
}

function buildEntries(media: ManagerMedia[]): ManagerEntry[] {
  return media
    .flatMap<ManagerEntry>((item) =>
      item.seasonGroups.length
        ? item.seasonGroups.map((group) => ({
            key: `group:${group.id}`,
            mediaItemId: item.id,
            tmdbId: item.tmdbId,
            mediaType: item.mediaType,
            title: item.title,
            posterPath: item.posterPath,
            seasonCount: item.seasonCount,
            seasonGroups: item.seasonGroups,
            seasonNumbers: group.seasonNumbers,
            groupId: group.id,
            displayOrder: group.displayOrder,
          }))
        : [
            {
              key: `media:${item.id}`,
              mediaItemId: item.id,
              tmdbId: item.tmdbId,
              mediaType: item.mediaType,
              title: item.title,
              posterPath: item.posterPath,
              seasonCount: item.seasonCount,
              seasonGroups: item.seasonGroups,
              seasonNumbers: [],
              groupId: null,
              displayOrder: item.displayOrder,
            },
          ],
    )
    .sort((left, right) => left.displayOrder - right.displayOrder);
}

function formatSeasonRange(seasons: number[]) {
  if (seasons.length === 1) {
    return seasons[0] === 0 ? "Specials" : `Season ${seasons[0]}`;
  }
  return `Seasons ${seasons[0]}-${seasons[seasons.length - 1]}`;
}

function Field({
  label,
  name,
  defaultValue,
  value,
  onChange,
  placeholder,
  required,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="grid gap-2">
      <Label htmlFor={`${name}-${defaultValue ?? "new"}`}>{label}</Label>
      <Input
        id={`${name}-${defaultValue ?? "new"}`}
        name={name}
        value={onChange ? value : undefined}
        defaultValue={onChange ? undefined : defaultValue}
        onChange={
          onChange ? (event) => onChange(event.target.value) : undefined
        }
        placeholder={placeholder}
        required={required}
      />
    </label>
  );
}

function move<T>(items: T[], index: number, offset: number) {
  const next = [...items];
  const target = index + offset;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
