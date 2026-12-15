import { useCallback, useEffect, useState } from 'react';
import { ImageOff, Loader2, Pencil, Plus, RefreshCw, Search, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { sketchLibraryService } from '../../api/services/sketchLibraryService';
import type { SketchCollection, SketchLibraryItem, SketchLibraryKind } from '../../api/types/sketchLibrary';
import { ConfirmDeleteDialog } from '../ui/ConfirmDeleteDialog';
import { SortableCollectionList } from '../sketch/SortableCollectionList';
import {
  AddSketchItemsModal,
  EditSketchItemModal,
  checkerBg,
  errorMessage,
  isPublishFailure,
} from '../sketch/SketchItemModals';

const KIND_TABS: { kind: SketchLibraryKind; label: string; description: string }[] = [
  {
    kind: 'art',
    label: 'Designs',
    description: 'SVG motifs the tailor taps to place on the sketch.',
  },
  {
    kind: 'brush',
    label: 'Brush',
    description: 'One SVG or transparent PNG motif that repeats along the stroke, plus optional settings.',
  },
];

/* ------------------------------------------------------------------ */
/* Publish helper (normally automatic; used when a save reports it failed) */
/* ------------------------------------------------------------------ */

async function republish(): Promise<void> {
  const id = toast.loading('Publishing manifest.json…');
  try {
    const res = await sketchLibraryService.publish();
    toast.success(`Published: ${res.art} designs, ${res.brushes} brushes`, { id });
  } catch (e) {
    toast.error(errorMessage(e, 'Publishing failed'), { id });
  }
}

function warnPublishFailed(message?: string) {
  toast.warning(message ?? 'Saved, but publishing manifest.json failed. Tailors will not see the change yet.', {
    duration: 20000,
    action: { label: 'Retry publish', onClick: () => void republish() },
  });
}

/** Shows the server message as-is. For a publish failure (503) the save went through: offer a retry. */
function reportError(e: unknown, fallback: string): { saved: boolean } {
  if (isPublishFailure(e)) {
    warnPublishFailed(errorMessage(e, fallback));
    return { saved: true };
  }
  toast.error(errorMessage(e, fallback));
  return { saved: false };
}

/** Thumbnail from item.url; shows a placeholder instead of a blank box if the file can't be loaded. */
function SketchThumb({ item }: { item: SketchLibraryItem }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [item.url]);
  if (failed || !item.url) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-gray-400 bg-gray-50 dark:bg-gray-700">
        <ImageOff className="w-8 h-8" />
        <span className="text-xs">Preview unavailable</span>
      </div>
    );
  }
  return (
    <img
      src={item.url}
      alt={item.name}
      loading="lazy"
      onError={() => setFailed(true)}
      className="w-full h-full object-contain p-3"
    />
  );
}

function brushSummary(item: SketchLibraryItem): string[] {
  if (item.kind !== 'brush') return [];
  const parts: string[] = [];
  if (item.defaultSize != null) parts.push(`Size ${item.defaultSize}`);
  if (item.spacing != null) parts.push(`Spacing ${item.spacing}`);
  if (item.defaultRotation != null && item.defaultRotation !== 0) parts.push(`${item.defaultRotation}°`);
  if (item.bend === false) parts.push('Stamps');
  if (item.tint === false) parts.push('No tint');
  return parts;
}

/* ------------------------------------------------------------------ */
/* One kind (tab)                                                      */
/* ------------------------------------------------------------------ */

function SketchLibraryPanel({ kind, description }: { kind: SketchLibraryKind; description: string }) {
  const [collections, setCollections] = useState<SketchCollection[]>([]);
  const [loadingCollections, setLoadingCollections] = useState(true);
  const [collectionsError, setCollectionsError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  const [items, setItems] = useState<SketchLibraryItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [editItem, setEditItem] = useState<SketchLibraryItem | null>(null);

  const [pendingDeleteCollection, setPendingDeleteCollection] = useState<SketchCollection | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<SketchLibraryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const selected = collections.find((c) => c.id === selectedId) ?? null;
  const itemLabel = kind === 'art' ? 'design' : 'brush';

  /* ---- loading ---- */

  const loadCollections = useCallback(async () => {
    setCollectionsError(null);
    try {
      const list = [...(await sketchLibraryService.getCollections(kind))].sort((a, b) => a.sortOrder - b.sortOrder);
      setCollections(list);
      setSelectedId((cur) => (cur && list.some((c) => c.id === cur) ? cur : (list[0]?.id ?? null)));
    } catch (e) {
      setCollectionsError(errorMessage(e, 'Failed to load collections'));
    } finally {
      setLoadingCollections(false);
    }
  }, [kind]);

  const loadItems = useCallback(async () => {
    if (!selectedId) {
      setItems([]);
      return;
    }
    setLoadingItems(true);
    setItemsError(null);
    try {
      setItems(await sketchLibraryService.getItems({ kind, collectionId: selectedId, search: debouncedSearch }));
    } catch (e) {
      setItemsError(errorMessage(e, 'Failed to load items'));
      setItems([]);
    } finally {
      setLoadingItems(false);
    }
  }, [kind, selectedId, debouncedSearch]);

  useEffect(() => {
    void loadCollections();
  }, [loadCollections]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  /** After any item change: refresh items and the collection counts. */
  const refreshAll = useCallback(async () => {
    await Promise.all([loadItems(), loadCollections()]);
  }, [loadItems, loadCollections]);

  /* ---- collections ---- */

  const handleCreateCollection = async (name: string): Promise<boolean> => {
    try {
      const created = await sketchLibraryService.createCollection({ kind, name });
      toast.success(`Created "${created.name}"`);
      await loadCollections();
      setSelectedId(created.id);
      return true;
    } catch (e) {
      const { saved } = reportError(e, 'Failed to create collection');
      if (saved) await loadCollections();
      return saved;
    }
  };

  const handleRenameCollection = async (c: SketchCollection, name: string): Promise<boolean> => {
    try {
      const updated = await sketchLibraryService.updateCollection(c.id, { name });
      setCollections((prev) => prev.map((x) => (x.id === c.id ? { ...x, name: updated.name } : x)));
      toast.success('Collection renamed');
      return true;
    } catch (e) {
      const { saved } = reportError(e, 'Failed to rename collection');
      if (saved) await loadCollections();
      return saved;
    }
  };

  const handleReorder = async (reordered: SketchCollection[]) => {
    const previous = collections;
    setCollections(reordered);
    setReordering(true);
    try {
      const list = await sketchLibraryService.reorderCollections({ kind, ids: reordered.map((c) => c.id) });
      if (Array.isArray(list) && list.length) setCollections([...list].sort((a, b) => a.sortOrder - b.sortOrder));
    } catch (e) {
      const { saved } = reportError(e, 'Failed to reorder collections');
      if (!saved) setCollections(previous);
    } finally {
      setReordering(false);
    }
  };

  const handleConfirmDeleteCollection = async () => {
    const c = pendingDeleteCollection;
    if (!c) return;
    setDeleting(true);
    try {
      const res = await sketchLibraryService.deleteCollection(c.id);
      toast.success(res.message || 'Collection removed');
    } catch (e) {
      if (!reportError(e, 'Failed to delete collection').saved) {
        setDeleting(false);
        throw e; // keep dialog open
      }
    }
    setDeleting(false);
    setPendingDeleteCollection(null);
    if (selectedId === c.id) setSelectedId(null);
    await loadCollections();
  };

  /* ---- items ---- */

  const handleConfirmDeleteItem = async () => {
    const item = pendingDeleteItem;
    if (!item) return;
    setDeleting(true);
    try {
      const res = await sketchLibraryService.deleteItem(item.id);
      toast.success(res.message || 'Item removed');
    } catch (e) {
      if (!reportError(e, 'Failed to delete item').saved) {
        setDeleting(false);
        throw e;
      }
    }
    setDeleting(false);
    setPendingDeleteItem(null);
    await refreshAll();
  };

  /* ---- render ---- */

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600 dark:text-gray-400">{description}</p>

      <div className="grid grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start">
        {/* Collections */}
        <aside className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-3">
          <div className="flex items-center justify-between px-1 mb-2">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Collections</h3>
            {reordering && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
          </div>
          {loadingCollections ? (
            <div className="flex items-center gap-2 text-sm text-gray-500 px-1 py-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading…
            </div>
          ) : collectionsError ? (
            <div className="text-sm text-red-600 dark:text-red-400 px-1 space-y-2">
              <p>{collectionsError}</p>
              <button type="button" onClick={() => void loadCollections()} className="text-blue-600 hover:underline">
                Retry
              </button>
            </div>
          ) : (
            <>
              {collections.length === 0 && (
                <p className="text-xs text-gray-500 dark:text-gray-400 px-1 pb-2">
                  No collections yet. Start with a "Built-in" collection.
                </p>
              )}
              <SortableCollectionList
                collections={collections}
                selectedId={selectedId}
                disabled={reordering}
                onSelect={(c) => {
                  setSelectedId(c.id);
                  setSearch('');
                  setDebouncedSearch('');
                }}
                onReorder={(list) => void handleReorder(list)}
                onRename={handleRenameCollection}
                onDelete={setPendingDeleteCollection}
                onCreate={handleCreateCollection}
              />
            </>
          )}
        </aside>

        {/* Items */}
        <section className="space-y-4 min-w-0">
          {!selected ? (
            !loadingCollections && (
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-12 text-center border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400">
                Create or select a collection to add {itemLabel}s.
              </div>
            )
          ) : (
            <>
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mr-auto truncate">
                  {selected.name}
                  <span className="ml-2 text-sm font-normal text-gray-500">{selected.itemCount} items</span>
                </h3>
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by name or tag…"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdd(true)}
                  className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm"
                >
                  <Plus className="w-4 h-4" />
                  {kind === 'art' ? 'Add SVG' : 'Add brush'}
                </button>
              </div>

              {itemsError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm border border-red-200 dark:border-red-800">
                  {itemsError}
                </div>
              )}

              {loadingItems && items.length === 0 ? (
                <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading {itemLabel}s…
                </div>
              ) : items.length === 0 ? (
                <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-12 text-center border border-gray-200 dark:border-gray-700">
                  <Upload className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
                  <p className="text-gray-600 dark:text-gray-400">
                    {debouncedSearch ? `No ${itemLabel}s match your search.` : `No ${itemLabel}s in this collection yet.`}
                  </p>
                </div>
              ) : (
                <div
                  className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 ${
                    loadingItems ? 'opacity-60' : ''
                  }`}
                >
                  {items.map((item) => {
                    const summary = brushSummary(item);
                    return (
                      <div
                        key={item.id}
                        className="group bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 overflow-hidden"
                      >
                        <div className={`relative aspect-square ${checkerBg}`}>
                          <SketchThumb item={item} />
                          <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => setEditItem(item)}
                              className="p-2 bg-white dark:bg-gray-800 rounded-full shadow hover:bg-blue-50 dark:hover:bg-blue-900"
                              title="Edit"
                              aria-label={`Edit ${item.name}`}
                            >
                              <Pencil className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteItem(item)}
                              className="p-2 bg-white dark:bg-gray-800 rounded-full shadow hover:bg-red-50 dark:hover:bg-red-900"
                              title="Delete"
                              aria-label={`Delete ${item.name}`}
                            >
                              <Trash2 className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                            </button>
                          </div>
                          <span className="absolute bottom-2 left-2 text-[10px] uppercase px-1.5 py-0.5 rounded bg-black/60 text-white">
                            {item.fileType}
                          </span>
                        </div>
                        <div className="px-3 py-2 border-t border-gray-100 dark:border-gray-700">
                          <p className="text-sm font-medium text-gray-900 dark:text-white truncate" title={item.name}>
                            {item.name}
                          </p>
                          {(summary.length > 0 || item.tags?.length > 0) && (
                            <p
                              className="text-xs text-gray-500 dark:text-gray-400 truncate"
                              title={[...summary, ...(item.tags ?? [])].join(' · ')}
                            >
                              {[...summary, ...(item.tags ?? []).map((t) => `#${t}`)].join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {showAdd && selected && (
        <AddSketchItemsModal
          kind={kind}
          collection={selected}
          onClose={() => setShowAdd(false)}
          onSaved={(publishFailed) => {
            if (publishFailed) warnPublishFailed();
            void refreshAll();
          }}
        />
      )}

      {editItem && (
        <EditSketchItemModal
          item={editItem}
          collections={collections}
          onClose={() => setEditItem(null)}
          onSaved={(_updated, publishFailed) => {
            if (publishFailed) warnPublishFailed();
            void refreshAll();
          }}
        />
      )}

      <ConfirmDeleteDialog
        open={!!pendingDeleteCollection}
        onOpenChange={(open) => !open && setPendingDeleteCollection(null)}
        title="Delete collection"
        description={
          pendingDeleteCollection
            ? `Delete "${pendingDeleteCollection.name}" and all ${pendingDeleteCollection.itemCount} ${itemLabel}(s) in it? They will disappear from the tailor app. This cannot be undone.`
            : undefined
        }
        onConfirm={handleConfirmDeleteCollection}
        isLoading={deleting}
      />

      <ConfirmDeleteDialog
        open={!!pendingDeleteItem}
        onOpenChange={(open) => !open && setPendingDeleteItem(null)}
        title={`Delete ${itemLabel}`}
        description={
          pendingDeleteItem
            ? `Delete "${pendingDeleteItem.name}"? It will disappear from the tailor app. This cannot be undone.`
            : undefined
        }
        onConfirm={handleConfirmDeleteItem}
        isLoading={deleting}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function DesignSketchPage() {
  const [kind, setKind] = useState<SketchLibraryKind>('art');
  const tab = KIND_TABS.find((t) => t.kind === kind)!;

  return (
    <div className="space-y-6 dark:bg-gray-900">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold text-gray-900 dark:text-white">Design sketch</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Manage the designs and brushes tailors see in the sketch pad. Every save goes live the next time the
            sketch pad opens.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void republish()}
          className="flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800"
          title="Only needed if a save reported that publishing failed"
        >
          <RefreshCw className="w-4 h-4" />
          Republish
        </button>
      </div>

      <div className="border-b border-gray-200 dark:border-gray-700">
        <div className="flex gap-1">
          {KIND_TABS.map((t) => (
            <button
              key={t.kind}
              type="button"
              onClick={() => setKind(t.kind)}
              className={`px-6 py-3 font-medium text-sm border-b-2 transition-colors ${
                kind === t.kind
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <SketchLibraryPanel key={kind} kind={kind} description={tab.description} />
    </div>
  );
}
