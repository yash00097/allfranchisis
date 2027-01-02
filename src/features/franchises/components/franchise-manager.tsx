"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  addCollectionToFranchise,
  createFranchise,
  deleteFranchise,
  removeCollectionFromFranchise,
  reorderFranchiseCollections,
  updateFranchise,
} from "@/features/franchises/actions";
import { FormError, FormField } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  type ManagerAction,
  useManagerAction,
} from "@/hooks/use-manager-action";
import { moveItem } from "@/lib/move-item";

type ManagerCollection = { id: string; name: string; slug: string };

type ManagerFranchise = {
  id: string;
  name: string;
  slug: string;
  description: string;
  coverImageUrl: string | null;
  backdropUrl: string | null;
  collections: ManagerCollection[];
};

export function FranchiseManager({
  franchises,
  collections,
}: {
  franchises: ManagerFranchise[];
  collections: { id: string; name: string }[];
}) {
  return (
    <div className="flex flex-col gap-8">
      <CreateFranchiseCard />
      {franchises.length ? (
        franchises.map((franchise) => (
          <ManagedFranchise
            key={`${franchise.id}:${franchise.collections.map((c) => c.id).join(",")}`}
            franchise={franchise}
            allCollections={collections}
          />
        ))
      ) : (
        <p className="text-sm text-muted-foreground">
          No franchises yet. Create one above.
        </p>
      )}
    </div>
  );
}

function CreateFranchiseCard() {
  const { pending, error, run } = useManagerAction();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    run(createFranchise, new FormData(form), () => form.reset());
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create franchise</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
          <FranchiseFields idPrefix="new" />
          <div className="flex flex-col gap-2 md:col-span-2">
            <Button type="submit" className="w-fit" disabled={pending}>
              {pending ? "Creating..." : "Create franchise"}
            </Button>
            <FormError error={error} />
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function ManagedFranchise({
  franchise,
  allCollections,
}: {
  franchise: ManagerFranchise;
  allCollections: { id: string; name: string }[];
}) {
  const { pending, error, run } = useManagerAction();
  const [order, setOrder] = useState(franchise.collections);
  const orderChanged = order.some(
    (collection, index) => collection.id !== franchise.collections[index]?.id,
  );
  const memberIds = new Set(franchise.collections.map((c) => c.id));
  const available = allCollections.filter((c) => !memberIds.has(c.id));

  function submitWith(action: ManagerAction, fields: Record<string, string>) {
    const formData = new FormData();
    formData.set("franchiseId", franchise.id);
    for (const [key, value] of Object.entries(fields)) formData.set(key, value);
    run(action, formData);
  }

  function handleUpdate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(updateFranchise, new FormData(event.currentTarget));
  }

  function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(addCollectionToFranchise, new FormData(event.currentTarget));
  }

  function handleDelete() {
    if (!window.confirm("Delete this franchise? Its collections are kept.")) {
      return;
    }
    const formData = new FormData();
    formData.set("id", franchise.id);
    run(deleteFranchise, formData);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-4">
          {franchise.name}
          <Badge variant="outline">
            {franchise.collections.length}{" "}
            {franchise.collections.length === 1 ? "collection" : "collections"}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <form onSubmit={handleUpdate} className="grid gap-4 md:grid-cols-2">
          <input type="hidden" name="id" value={franchise.id} />
          <FranchiseFields idPrefix={franchise.id} franchise={franchise} />
          <Button
            type="submit"
            variant="outline"
            className="w-fit"
            disabled={pending}
          >
            Save franchise
          </Button>
        </form>

        <section className="flex flex-col gap-4">
          <h3 className="font-heading font-medium">Collections</h3>
          {order.length ? (
            <ol className="flex flex-col gap-4">
              {order.map((collection, index) => (
                <li
                  key={collection.id}
                  className="glass-control flex flex-wrap items-center gap-4 p-4"
                >
                  <span className="w-6 text-right text-sm text-muted-foreground">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 basis-[calc(100%-2.5rem)] truncate sm:basis-0">
                    {collection.name}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Move ${collection.name} up`}
                    disabled={pending || index === 0}
                    onClick={() => setOrder(moveItem(order, index, -1))}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Move ${collection.name} down`}
                    disabled={pending || index === order.length - 1}
                    onClick={() => setOrder(moveItem(order, index, 1))}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={pending}
                    onClick={() =>
                      submitWith(removeCollectionFromFranchise, {
                        collectionId: collection.id,
                      })
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">
              No collections in this franchise yet.
            </p>
          )}
          {order.length > 1 ? (
            <Button
              type="button"
              variant="outline"
              className="w-fit"
              disabled={!orderChanged || pending}
              onClick={() =>
                submitWith(reorderFranchiseCollections, {
                  collectionIds: JSON.stringify(order.map((c) => c.id)),
                })
              }
            >
              Save collection order
            </Button>
          ) : null}
          {available.length ? (
            <form
              onSubmit={handleAdd}
              className="flex flex-col gap-4 sm:flex-row sm:items-end"
            >
              <input type="hidden" name="franchiseId" value={franchise.id} />
              <label className="grid gap-2">
                <Label htmlFor={`add-${franchise.id}`}>Add collection</Label>
                <select
                  id={`add-${franchise.id}`}
                  name="collectionId"
                  className="glass-control h-10 w-full px-4 text-sm [&>option]:bg-popover [&>option]:text-popover-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {available.map((collection) => (
                    <option key={collection.id} value={collection.id}>
                      {collection.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit" className="w-fit" disabled={pending}>
                Add collection
              </Button>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">
              All collections are in this franchise.
            </p>
          )}
        </section>

        <FormError error={error} />

        <Button
          type="button"
          variant="destructive"
          className="w-fit"
          disabled={pending}
          onClick={handleDelete}
        >
          <Trash2 />
          Delete franchise
        </Button>
      </CardContent>
    </Card>
  );
}

function FranchiseFields({
  idPrefix,
  franchise,
}: {
  idPrefix: string;
  franchise?: ManagerFranchise;
}) {
  return (
    <>
      <FormField
        id={`${idPrefix}-name`}
        label="Name"
        name="name"
        defaultValue={franchise?.name}
        required
      />
      <FormField
        id={`${idPrefix}-slug`}
        label="Slug"
        name="slug"
        defaultValue={franchise?.slug}
        placeholder="Optional, generated from name"
      />
      <FormField
        id={`${idPrefix}-cover`}
        label="Cover image URL or TMDB path"
        name="coverImageUrl"
        defaultValue={franchise?.coverImageUrl ?? ""}
      />
      <FormField
        id={`${idPrefix}-backdrop`}
        label="Backdrop image URL or TMDB path"
        name="backdropUrl"
        defaultValue={franchise?.backdropUrl ?? ""}
      />
      <label className="grid gap-2 md:col-span-2">
        <Label htmlFor={`${idPrefix}-description`}>Description</Label>
        <Textarea
          id={`${idPrefix}-description`}
          name="description"
          defaultValue={franchise?.description}
          required
        />
      </label>
    </>
  );
}
