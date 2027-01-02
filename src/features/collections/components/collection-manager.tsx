"use client";

import * as Sentry from "@sentry/nextjs";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import {
  addMediaToCollection,
  createCollection,
  deleteCollection,
  type MediaSearchResult,
  removeMediaFromCollection,
  reorderCollectionMedia,
  searchCollectionMedia,
  setMediaRecommended,
  updateCollection,
} from "@/features/collections/actions";
import { GenreMultiselect } from "@/features/collections/components/genre-multiselect";
import { SeasonSeparationDialog } from "@/features/collections/components/season-separation-dialog";
import { FormError, FormField } from "@/components/form-field";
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
import { formatSeasonLabel } from "@/features/library/watch/rules";
import {
  type ManagerAction,
  useManagerAction,
} from "@/hooks/use-manager-action";
import { moveItem } from "@/lib/move-item";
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
  media: ManagerMedia[];
};

export function CollectionManager({
  collections,
}: {
  collections: ManagerCollection[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MediaSearchResult[]>([]);
  const [selectedCollection, setSelectedCollection] = useState(
    collections[0]?.id ?? "",
  );
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [addingKey, setAddingKey] = useState("");
  const [addError, setAddError] = useState("");
  const create = useManagerAction();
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

  // onSubmit, not `action`: React clears an `action` form even when saving fails.
  function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    create.run(createCollection, new FormData(form), () => form.reset());
  }

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearching(true);
    setSearchError("");
    try {
      const result = await searchCollectionMedia(query);
      if (result.error !== undefined) setSearchError(result.error);
      setSearchResults(result.error === undefined ? result.results : []);
    } catch (cause) {
      Sentry.captureException(cause);
      setSearchError("TMDB search failed.");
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
      const result = await addMediaToCollection(formData);
      if (result.error) setAddError(result.error);
      else router.refresh();
    } catch (cause) {
      Sentry.captureException(cause);
      setAddError("Unable to add this title.");
    } finally {
      setAddingKey("");
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <Card>
        <CardHeader>
          <CardTitle>Create collection</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
            <FormField id="name-new" label="Name" name="name" required />
            <FormField
              id="slug-new"
              label="Slug"
              name="slug"
              placeholder="Optional, generated from name"
            />
            <FormField
              id="coverImageUrl-new"
              label="Cover image URL or TMDB path"
              name="coverImageUrl"
            />
            <label className="grid gap-2 md:col-span-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" name="description" required />
            </label>
            <GenreMultiselect
              key={`new-${collections.length}`}
              id="genres-new"
              className="md:col-span-2"
            />
            <div className="flex flex-col gap-2 md:col-span-2">
              <Button type="submit" className="w-fit" disabled={create.pending}>
                Create collection
              </Button>
              <FormError error={create.error} />
            </div>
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
                className="glass-control h-10 w-full px-4 text-sm [&>option]:bg-popover [&>option]:text-popover-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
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
          <FormError error={searchError} />
          <FormError error={addError} />
          {searchResults.map((result) => (
            <div
              key={`${result.mediaType}-${result.id}`}
              className="glass-control flex flex-wrap gap-4 p-4 sm:flex-nowrap"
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
                  <h3 className="font-medium">{result.title}</h3>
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
        />
      ) : null}
      {!collections.length ? (
        <Empty>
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

// A form around one action on existing rows. Its error shows inside the form.
function ActionForm({
  action,
  fields,
  confirmation,
  className,
  children,
}: {
  action: ManagerAction;
  fields: Record<string, string>;
  confirmation?: string;
  className?: string;
  children: (pending: boolean) => ReactNode;
}) {
  const { pending, error, run } = useManagerAction();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmation && !window.confirm(confirmation)) return;
    run(action, new FormData(event.currentTarget));
  }

  return (
    <form onSubmit={handleSubmit} className={className}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children(pending)}
      <FormError error={error} />
    </form>
  );
}

function ManagedCollection({ collection }: { collection: ManagerCollection }) {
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
    description: collection.description,
  };
  const [draft, setDraft] = useState(initialDraft);
  const [genres, setGenres] = useState<string[]>(collection.genres ?? []);
  const setDraftField =
    (key: keyof typeof initialDraft) =>
    ({
      target: { value },
    }: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft((current) => ({ ...current, [key]: value }));
  const collectionChanged =
    draft.name !== initialDraft.name ||
    draft.slug !== initialDraft.slug ||
    draft.coverImageUrl !== initialDraft.coverImageUrl ||
    draft.description !== initialDraft.description ||
    [...genres].sort().join("|") !==
      [...(collection.genres ?? [])].sort().join("|");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{collection.name}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <ActionForm
          action={updateCollection}
          fields={{ id: collection.id }}
          className="grid gap-4 md:grid-cols-2"
        >
          {(pending) => (
            <>
              <FormField
                id={`name-${collection.id}`}
                label="Name"
                name="name"
                value={draft.name}
                onChange={setDraftField("name")}
                required
              />
              <FormField
                id={`slug-${collection.id}`}
                label="Slug"
                name="slug"
                value={draft.slug}
                onChange={setDraftField("slug")}
                required
              />
              <FormField
                id={`coverImageUrl-${collection.id}`}
                label="Cover image"
                name="coverImageUrl"
                value={draft.coverImageUrl}
                onChange={setDraftField("coverImageUrl")}
              />
              <label className="grid gap-2 md:col-span-2">
                <Label htmlFor={`description-${collection.id}`}>
                  Description
                </Label>
                <Textarea
                  id={`description-${collection.id}`}
                  name="description"
                  value={draft.description}
                  onChange={setDraftField("description")}
                  required
                />
              </label>
              <GenreMultiselect
                id={`genres-${collection.id}`}
                defaultValue={collection.genres}
                onValueChange={setGenres}
                className="md:col-span-2"
              />
              <Button
                type="submit"
                className="w-fit"
                disabled={!collectionChanged || pending}
              >
                Save changes
              </Button>
            </>
          )}
        </ActionForm>
        <div className="flex flex-col gap-4 border-t border-foreground/10 pt-6">
          <h3 className="font-medium">Media order</h3>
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
                className="glass-control flex flex-wrap items-center gap-4 p-4"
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
                {/* Under `sm` the title takes the rest of the first line; the buttons wrap below. */}
                <span className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] truncate sm:basis-0">
                  {entry.title}
                  {entry.seasonNumbers.length
                    ? ` (${formatSeasonLabel(entry.seasonNumbers)})`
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
                  <ActionForm
                    action={setMediaRecommended}
                    fields={{
                      collectionId: collection.id,
                      mediaItemId: entry.mediaItemId,
                      recommended: String(!media.isRecommended),
                    }}
                  >
                    {(pending) => (
                      <RecommendButton
                        recommended={media.isRecommended}
                        pending={pending}
                      />
                    )}
                  </ActionForm>
                ) : null}
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  disabled={index === 0}
                  onClick={() => setEntries(moveItem(entries, index, -1))}
                  title="Move up"
                >
                  ↑
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  disabled={index === entries.length - 1}
                  onClick={() => setEntries(moveItem(entries, index, 1))}
                  title="Move down"
                >
                  ↓
                </Button>
                <ActionForm
                  action={removeMediaFromCollection}
                  fields={{
                    collectionId: collection.id,
                    mediaItemId: entry.mediaItemId,
                  }}
                >
                  {(pending) => (
                    <Button
                      type="submit"
                      size="sm"
                      variant="destructive"
                      disabled={pending}
                    >
                      Remove
                    </Button>
                  )}
                </ActionForm>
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
        <ActionForm
          action={deleteCollection}
          fields={{ id: collection.id }}
          confirmation={`Delete ${collection.name}?`}
        >
          {(pending) => (
            <Button type="submit" variant="destructive" disabled={pending}>
              Delete collection
            </Button>
          )}
        </ActionForm>
      </CardContent>
    </Card>
  );
}

function RecommendButton({
  recommended,
  pending,
}: {
  recommended: boolean;
  pending: boolean;
}) {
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
  const { pending: isSaving, error, run } = useManagerAction();
  const [saved, setSaved] = useState(false);

  function saveOrder() {
    const formData = new FormData();
    formData.set("collectionId", collectionId);
    formData.set(
      "mediaKeys",
      JSON.stringify(entries.map((entry) => entry.key)),
    );
    setSaved(false);
    run(
      reorderCollectionMedia,
      formData,
      () => setSaved(true),
      "Could not save the media order. Please try again.",
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button
        type="button"
        variant="outline"
        disabled={!changed || isSaving}
        onClick={saveOrder}
      >
        {isSaving ? "Saving..." : saved ? "Saved" : "Save media order"}
      </Button>
      {saved ? (
        <output className="text-sm text-foreground">Media order saved.</output>
      ) : null}
      <FormError error={error} />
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
