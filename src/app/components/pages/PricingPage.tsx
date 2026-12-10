import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { GripVertical, Info, Loader2, Plus, RotateCcw, Save, Tag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { tailorCategoriesService } from '../../api/services/tailorCategoriesService';
import { pricingBreakupsService } from '../../api/services/pricingBreakupsService';
import type { ApiTailorCategory } from '../../api/types/tailorCategory';
import type { ApiPricingBreakup } from '../../api/types/pricingBreakup';

const MAX_NAMES = 20;
const MAX_NAME_LENGTH = 40;

/** Local editable row. `key` is stable for drag-and-drop; `id` is set only for saved rows. */
interface DraftRow {
  key: string;
  id?: string;
  name: string;
}

let newRowCounter = 0;
function newRowKey(): string {
  newRowCounter += 1;
  return `new-${newRowCounter}`;
}

function toDraftRows(items: ApiPricingBreakup[]): DraftRow[] {
  return [...items]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((item) => ({ key: item.id, id: item.id, name: item.name }));
}

function snapshot(rows: DraftRow[]): string {
  return JSON.stringify(rows.map((r) => [r.id ?? null, r.name.trim()]));
}

/**
 * Mirrors the server rules so the admin sees problems before saving.
 * Wording matches the API messages; the server's 400 message is still shown as-is if it differs.
 */
function validateRows(rows: DraftRow[]): {
  rowErrors: Record<string, string>;
  emptyKeys: Set<string>;
  listError: string | null;
} {
  const rowErrors: Record<string, string> = {};
  const emptyKeys = new Set<string>();
  const seen = new Map<string, string>();
  rows.forEach((row, index) => {
    const name = row.name.trim();
    if (!name) {
      rowErrors[row.key] = `Name ${index + 1} can't be empty.`;
      emptyKeys.add(row.key);
      return;
    }
    if (name.length > MAX_NAME_LENGTH) {
      rowErrors[row.key] = `Name ${index + 1} can be at most ${MAX_NAME_LENGTH} characters.`;
      return;
    }
    const lower = name.toLowerCase();
    if (seen.has(lower)) {
      rowErrors[row.key] = `"${name}" is listed more than once.`;
    } else {
      seen.set(lower, row.key);
    }
  });
  const listError =
    rows.length > MAX_NAMES ? `A subcategory can have at most ${MAX_NAMES} price breakup names.` : null;
  return { rowErrors, emptyKeys, listError };
}

const inputBase =
  'w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60';
const selectClass = `${inputBase} border-gray-300 dark:border-gray-600`;

interface SortableRowProps {
  row: DraftRow;
  index: number;
  error?: string;
  disabled: boolean;
  autoFocus: boolean;
  onChange: (key: string, name: string) => void;
  onRemove: (key: string) => void;
  onEnter: (key: string) => void;
  onFocused: () => void;
}

function SortableRow({
  row,
  index,
  error,
  disabled,
  autoFocus,
  onChange,
  onRemove,
  onEnter,
  onFocused,
}: SortableRowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: row.key, disabled });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocus) return;
    inputRef.current?.focus();
    onFocused();
  }, [autoFocus, onFocused]);

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    position: 'relative',
  };

  return (
    <li ref={setNodeRef} style={style} className="list-none">
      <div
        className={`flex items-center gap-2 rounded-lg border px-2 py-2 bg-white dark:bg-gray-800 ${
          isDragging
            ? 'shadow-lg ring-2 ring-blue-400/60 border-blue-400'
            : error
              ? 'border-red-300 dark:border-red-700'
              : 'border-gray-200 dark:border-gray-700'
        }`}
      >
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="p-1.5 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-grab active:cursor-grabbing touch-none disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={`Drag to reorder ${row.name || `name ${index + 1}`}`}
          disabled={disabled}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="w-4 h-4" />
        </button>
        <span className="w-6 text-right text-sm tabular-nums text-gray-500 dark:text-gray-400 shrink-0">
          {index + 1}.
        </span>
        <input
          ref={inputRef}
          type="text"
          value={row.name}
          maxLength={MAX_NAME_LENGTH}
          disabled={disabled}
          placeholder="e.g. Stitching"
          onChange={(e) => onChange(row.key, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onEnter(row.key);
            }
          }}
          aria-invalid={!!error}
          aria-label={`Price breakup name ${index + 1}`}
          className={`${inputBase} ${
            error ? 'border-red-400 dark:border-red-600' : 'border-gray-300 dark:border-gray-600'
          }`}
        />
        <span className="w-12 text-right text-xs tabular-nums text-gray-400 shrink-0">
          {row.name.trim().length}/{MAX_NAME_LENGTH}
        </span>
        <button
          type="button"
          onClick={() => onRemove(row.key)}
          disabled={disabled}
          className="p-2 rounded-lg text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors disabled:opacity-40"
          aria-label={`Remove ${row.name || `name ${index + 1}`}`}
          title="Remove"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      {error && <p className="mt-1 ml-[4.5rem] text-xs text-red-600 dark:text-red-400">{error}</p>}
    </li>
  );
}

export function PricingPage() {
  const dndId = useId();

  const [tree, setTree] = useState<ApiTailorCategory[]>([]);
  const [treeLoading, setTreeLoading] = useState(true);
  const [treeError, setTreeError] = useState<string | null>(null);

  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');

  const [rows, setRows] = useState<DraftRow[]>([]);
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot([]));
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [saveAttempted, setSaveAttempted] = useState(false);
  const clearFocusKey = useCallback(() => setFocusKey(null), []);
  const loadToken = useRef(0);

  const categories = useMemo(() => tree.filter((c) => !c.parentId), [tree]);
  const selectedCategory = categories.find((c) => c.id === categoryId) ?? null;
  const subcategories = useMemo(
    () => [...(selectedCategory?.children ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
    [selectedCategory]
  );
  const selectedSubcategory = subcategories.find((s) => s.id === subcategoryId) ?? null;

  const isDirty = snapshot(rows) !== savedSnapshot;
  const { rowErrors, emptyKeys, listError: countError } = useMemo(() => validateRows(rows), [rows]);
  const hasErrors = Object.keys(rowErrors).length > 0 || !!countError;
  const atLimit = rows.length >= MAX_NAMES;

  useEffect(() => {
    setTreeLoading(true);
    setTreeError(null);
    tailorCategoriesService
      .getTree()
      .then((data) => setTree([...data].sort((a, b) => a.sortOrder - b.sortOrder)))
      .catch((e) => setTreeError(e instanceof Error ? e.message : 'Failed to load categories'))
      .finally(() => setTreeLoading(false));
  }, []);

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  /** Rows as last confirmed by the server (used by the row-by-row fallback save). */
  const savedRowsRef = useRef<DraftRow[]>([]);

  const markSaved = useCallback((next: DraftRow[]) => {
    savedRowsRef.current = next;
    setRows(next);
    setSavedSnapshot(snapshot(next));
  }, []);

  const applyServerList = useCallback(
    (items: ApiPricingBreakup[]) => markSaved(toDraftRows(items)),
    [markSaved]
  );

  const loadList = useCallback(
    async (subId: string) => {
      const token = ++loadToken.current;
      setListLoading(true);
      setListError(null);
      setSaveError(null);
      try {
        const res = await pricingBreakupsService.getList(subId);
        if (token !== loadToken.current) return;
        applyServerList(res.items ?? []);
        setSaveAttempted(false);
      } catch (e) {
        if (token !== loadToken.current) return;
        // Keep the editor usable: the admin can still add names (saved row by row, see handleSave).
        setListError(e instanceof Error ? e.message : 'Failed to load price breakup names');
        markSaved([]);
        setSaveAttempted(false);
      } finally {
        if (token === loadToken.current) setListLoading(false);
      }
    },
    [applyServerList, markSaved]
  );

  useEffect(() => {
    if (subcategoryId) {
      loadList(subcategoryId);
    } else {
      loadToken.current += 1;
      markSaved([]);
      setListError(null);
      setSaveError(null);
      setListLoading(false);
    }
  }, [subcategoryId, loadList, markSaved]);

  const confirmDiscard = () =>
    !isDirty || window.confirm('You have unsaved changes to the price breakup names. Discard them?');

  const handleCategoryChange = (id: string) => {
    if (id === categoryId || !confirmDiscard()) return;
    setCategoryId(id);
    setSubcategoryId('');
  };

  const handleSubcategoryChange = (id: string) => {
    if (id === subcategoryId || !confirmDiscard()) return;
    setSubcategoryId(id);
  };

  const handleAdd = (afterKey?: string) => {
    if (rows.length >= MAX_NAMES) return;
    const row: DraftRow = { key: newRowKey(), name: '' };
    setRows((prev) => {
      if (!afterKey) return [...prev, row];
      const idx = prev.findIndex((r) => r.key === afterKey);
      const next = [...prev];
      next.splice(idx + 1, 0, row);
      return next;
    });
    setFocusKey(row.key);
    setSaveError(null);
  };

  const handleChange = useCallback((key: string, name: string) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, name } : r)));
    setSaveError(null);
  }, []);

  const handleRemove = useCallback((key: string) => {
    setRows((prev) => prev.filter((r) => r.key !== key));
    setSaveError(null);
  }, []);

  const handleEnter = (key: string) => {
    const idx = rows.findIndex((r) => r.key === key);
    const next = rows[idx + 1];
    if (next) setFocusKey(next.key);
    else handleAdd(key);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setRows((prev) => {
      const from = prev.findIndex((r) => r.key === active.id);
      const to = prev.findIndex((r) => r.key === over.id);
      if (from === -1 || to === -1) return prev;
      return arrayMove(prev, from, to);
    });
    setSaveError(null);
  };

  const handleDiscard = () => {
    if (!subcategoryId) return;
    if (listError) {
      // The list could not be loaded; go back to what was saved in this session instead of reloading.
      markSaved(savedRowsRef.current);
      setSaveAttempted(false);
      setSaveError(null);
      return;
    }
    loadList(subcategoryId);
  };

  /**
   * Fallback when the list could not be loaded: we don't know what is already on the server,
   * so a whole-list PUT could delete existing names. Save change by change instead
   * (POST new, PATCH renamed/moved, DELETE removed — only rows saved in this session).
   */
  const saveRowByRow = async (subId: string) => {
    const before = savedRowsRef.current;
    const beforeById = new Map(before.map((r, i) => [r.id!, { name: r.name, index: i }]));
    const keptIds = new Set(rows.filter((r) => r.id).map((r) => r.id!));
    const deletedIds = new Set<string>();
    const createdIds = new Map<string, string>(); // row key -> new id

    try {
      for (const prev of before) {
        if (keptIds.has(prev.id!)) continue;
        await pricingBreakupsService.delete(prev.id!);
        deletedIds.add(prev.id!);
      }
      const result: DraftRow[] = [];
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        const name = row.name.trim();
        if (row.id) {
          const prev = beforeById.get(row.id);
          if (!prev || prev.name !== name || prev.index !== i) {
            await pricingBreakupsService.update(row.id, { name, sortOrder: i });
          }
          result.push({ ...row, name });
        } else {
          const created = await pricingBreakupsService.create({ subcategoryId: subId, name });
          createdIds.set(row.key, created.id);
          if (created.sortOrder !== i) {
            await pricingBreakupsService.update(created.id, { sortOrder: i });
          }
          result.push({ key: row.key, id: created.id, name: created.name });
        }
      }
      return { ok: true as const, result };
    } catch (e) {
      // Record what did reach the server so a retry doesn't create duplicates;
      // edits stay on screen and the list stays marked as unsaved.
      const withIds = rows.map((r) => (createdIds.has(r.key) ? { ...r, id: createdIds.get(r.key) } : r));
      savedRowsRef.current = [
        ...before.filter((r) => !deletedIds.has(r.id!)),
        ...withIds.filter((r) => createdIds.has(r.key)),
      ];
      setRows(withIds);
      return { ok: false as const, error: e };
    }
  };

  const handleSave = async () => {
    if (!subcategoryId || !isDirty || saving) return;
    if (hasErrors) {
      setSaveAttempted(true);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      if (listError) {
        const outcome = await saveRowByRow(subcategoryId);
        if (!outcome.ok) throw outcome.error;
        markSaved(outcome.result);
        setSaveAttempted(false);
        toast.success(`Price breakup names saved for ${selectedSubcategory?.name ?? 'subcategory'}`);
        // Try to load the real list now; if it still fails, keep what we have.
        try {
          const res = await pricingBreakupsService.getList(subcategoryId);
          applyServerList(res.items ?? []);
          setListError(null);
        } catch {
          /* list endpoint still unavailable */
        }
        return;
      }
      const res = await pricingBreakupsService.saveAll(subcategoryId, {
        items: rows.map((r) => (r.id ? { id: r.id, name: r.name.trim() } : { name: r.name.trim() })),
      });
      applyServerList(res.items ?? []);
      setSaveAttempted(false);
      toast.success(`Price breakup names saved for ${res.subcategoryName ?? selectedSubcategory?.name ?? 'subcategory'}`);
    } catch (e) {
      // Show the server's message as-is.
      const message = e instanceof Error ? e.message : 'Failed to save price breakup names';
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || listLoading;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-gray-900 dark:text-white">Pricing</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
          Set the price breakup names tailors fill in when billing an item of a subcategory. Names only — tailors
          enter the amounts on each bill.
        </p>
      </div>

      {treeError && (
        <div className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-4 py-3 text-red-800 dark:text-red-200">
          {treeError}
        </div>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pricing-category" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Category
            </label>
            <select
              id="pricing-category"
              value={categoryId}
              onChange={(e) => handleCategoryChange(e.target.value)}
              disabled={treeLoading || saving}
              className={selectClass}
            >
              <option value="">{treeLoading ? 'Loading categories…' : 'Select a category'}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.status === 'INACTIVE' ? ' (inactive)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pricing-subcategory" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Subcategory
            </label>
            <select
              id="pricing-subcategory"
              value={subcategoryId}
              onChange={(e) => handleSubcategoryChange(e.target.value)}
              disabled={!selectedCategory || saving}
              className={selectClass}
            >
              <option value="">
                {!selectedCategory
                  ? 'Select a category first'
                  : subcategories.length
                    ? 'Select a subcategory'
                    : 'No subcategories in this category'}
              </option>
              {subcategories.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.status === 'INACTIVE' ? ' (inactive)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!selectedSubcategory ? (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-12 text-center">
          <Tag className="w-10 h-10 mx-auto text-gray-300 dark:text-gray-600" />
          <p className="mt-3 text-gray-600 dark:text-gray-400">
            Choose a category and subcategory to manage its price breakup names.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700">
          <div className="flex items-start justify-between gap-4 flex-wrap p-6 border-b border-gray-200 dark:border-gray-700">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Price breakup names</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
                {selectedCategory?.name} <span className="text-gray-400">›</span> {selectedSubcategory.name}
              </p>
            </div>
            <span
              className={`text-sm tabular-nums px-2.5 py-1 rounded-full ${
                atLimit
                  ? 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200'
                  : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
              }`}
            >
              {rows.length} / {MAX_NAMES}
            </span>
          </div>

          <div className="p-6 space-y-4">
            {listError && (
              <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 px-4 py-3 text-sm text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
                <span>
                  Couldn't load the existing names ({listError}). You can still add names; they will be added
                  to whatever is already saved, without removing anything.
                </span>
                <button
                  type="button"
                  onClick={() => confirmDiscard() && loadList(subcategoryId)}
                  className="text-sm font-medium underline hover:no-underline shrink-0"
                >
                  Retry
                </button>
              </div>
            )}
            {saveError && (
              <div
                role="alert"
                className="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-800 dark:text-red-200"
              >
                {saveError}
              </div>
            )}

            {listLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-gray-500 dark:text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading names…
              </div>
            ) : (
              <>
                {rows.length === 0 ? (
                  <div className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                    {listError
                      ? 'Add names below. They will be saved one by one.'
                      : 'No price breakup names yet. Add the first one, e.g. "Stitching".'}
                  </div>
                ) : (
                  <DndContext
                    id={dndId}
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                  >
                    <SortableContext items={rows.map((r) => r.key)} strategy={verticalListSortingStrategy}>
                      <ol className="space-y-2" aria-label="Price breakup names">
                        {rows.map((row, index) => (
                          <SortableRow
                            key={row.key}
                            row={row}
                            index={index}
                            error={
                              emptyKeys.has(row.key) && !saveAttempted ? undefined : rowErrors[row.key]
                            }
                            disabled={saving}
                            autoFocus={focusKey === row.key}
                            onChange={handleChange}
                            onRemove={handleRemove}
                            onEnter={handleEnter}
                            onFocused={clearFocusKey}
                          />
                        ))}
                      </ol>
                    </SortableContext>
                  </DndContext>
                )}

                {countError && <p className="text-sm text-red-600 dark:text-red-400">{countError}</p>}

                <button
                  type="button"
                  onClick={() => handleAdd()}
                  disabled={atLimit || saving}
                  title={atLimit ? `A subcategory can have at most ${MAX_NAMES} price breakup names.` : undefined}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-dashed border-blue-500 text-blue-600 dark:text-blue-400 text-sm font-medium hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus className="w-4 h-4" />
                  Add name
                </button>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap p-6 border-t border-gray-200 dark:border-gray-700">
            <span className="text-sm text-gray-500 dark:text-gray-400">
              {isDirty ? 'You have unsaved changes.' : 'All changes saved.'}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleDiscard}
                disabled={!isDirty || busy}
                className="flex items-center gap-2 px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4" />
                Discard
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!isDirty || busy}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
        <div className="text-sm text-blue-700 dark:text-blue-300">
          <p>
            The tailor app shows these names in this order when a subcategory is picked on a bill. Each bill keeps its
            own copy, so renaming, reordering or removing names here never changes saved bills.
          </p>
          <p className="mt-1">
            Up to {MAX_NAMES} names per subcategory, {MAX_NAME_LENGTH} characters each, no duplicates (case is
            ignored).
          </p>
        </div>
      </div>
    </div>
  );
}
