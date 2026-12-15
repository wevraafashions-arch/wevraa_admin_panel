import { useId, useState, type CSSProperties } from 'react';
import { Check, GripVertical, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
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
import type { SketchCollection } from '../../api/types/sketchLibrary';

interface RowProps {
  collection: SketchCollection;
  selected: boolean;
  disabled: boolean;
  onSelect: (c: SketchCollection) => void;
  onRename: (c: SketchCollection, name: string) => Promise<boolean>;
  onDelete: (c: SketchCollection) => void;
}

function SortableCollectionRow({ collection, selected, disabled, onSelect, onRename, onDelete }: RowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: collection.id,
    disabled,
  });
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(collection.name);
  const [saving, setSaving] = useState(false);

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
  };

  const startEdit = () => {
    setDraft(collection.name);
    setEditing(true);
  };

  const commit = async () => {
    const name = draft.trim();
    if (name === collection.name) {
      setEditing(false);
      return;
    }
    setSaving(true);
    const ok = await onRename(collection, name);
    setSaving(false);
    if (ok) setEditing(false);
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-1 rounded-lg border transition-colors ${
        isDragging ? 'shadow-lg ring-2 ring-blue-400/60 bg-white dark:bg-gray-800' : ''
      } ${
        selected
          ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-500'
          : 'bg-white dark:bg-gray-800 border-transparent hover:bg-gray-50 dark:hover:bg-gray-700/60'
      }`}
    >
      <button
        type="button"
        className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-grab active:cursor-grabbing touch-none disabled:cursor-not-allowed disabled:opacity-40"
        aria-label={`Drag to reorder ${collection.name}`}
        title="Drag to reorder"
        disabled={disabled}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="w-4 h-4" />
      </button>

      {editing ? (
        <div className="flex-1 flex items-center gap-1 py-1 pr-1">
          <input
            autoFocus
            value={draft}
            maxLength={60}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void commit();
              if (e.key === 'Escape') setEditing(false);
            }}
            className="flex-1 min-w-0 px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="button"
            onClick={() => void commit()}
            disabled={saving}
            className="p-1 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 rounded"
            aria-label="Save name"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            disabled={saving}
            className="p-1 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
            aria-label="Cancel rename"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => onSelect(collection)}
            className={`flex-1 min-w-0 flex items-center justify-between gap-2 py-2 text-left text-sm ${
              selected ? 'text-blue-700 dark:text-blue-300 font-medium' : 'text-gray-800 dark:text-gray-200'
            }`}
          >
            <span className="truncate" title={collection.name}>
              {collection.name}
            </span>
            <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              {collection.itemCount}
            </span>
          </button>
          <div className="flex items-center pr-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={startEdit}
              className="p-1 text-gray-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded"
              aria-label={`Rename ${collection.name}`}
              title="Rename"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(collection)}
              className="p-1 text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded"
              aria-label={`Delete ${collection.name}`}
              title="Delete collection"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </>
      )}
    </li>
  );
}

export interface SortableCollectionListProps {
  collections: SketchCollection[];
  selectedId: string | null;
  disabled?: boolean;
  onSelect: (c: SketchCollection) => void;
  onReorder: (reordered: SketchCollection[]) => void;
  /** Resolve true when the rename succeeded (closes the inline editor). */
  onRename: (c: SketchCollection, name: string) => Promise<boolean>;
  onDelete: (c: SketchCollection) => void;
  /** Resolve true when the collection was created (clears the input). */
  onCreate: (name: string) => Promise<boolean>;
}

export function SortableCollectionList({
  collections,
  selectedId,
  disabled = false,
  onSelect,
  onReorder,
  onRename,
  onDelete,
  onCreate,
}: SortableCollectionListProps) {
  const dndId = useId();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id || disabled) return;
    const from = collections.findIndex((c) => c.id === active.id);
    const to = collections.findIndex((c) => c.id === over.id);
    if (from === -1 || to === -1) return;
    onReorder(arrayMove(collections, from, to));
  };

  const submitNew = async () => {
    setCreating(true);
    const ok = await onCreate(newName.trim());
    setCreating(false);
    if (ok) {
      setNewName('');
      setAdding(false);
    }
  };

  return (
    <div className="space-y-2">
      <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={collections.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          <ul className="space-y-1" aria-label="Collections">
            {collections.map((c) => (
              <SortableCollectionRow
                key={c.id}
                collection={c}
                selected={c.id === selectedId}
                disabled={disabled}
                onSelect={onSelect}
                onRename={onRename}
                onDelete={onDelete}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>

      {adding ? (
        <div className="flex items-center gap-1 px-1">
          <input
            autoFocus
            value={newName}
            maxLength={60}
            placeholder="Collection name"
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submitNew();
              if (e.key === 'Escape') setAdding(false);
            }}
            className="flex-1 min-w-0 px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="button"
            onClick={() => void submitNew()}
            disabled={creating}
            className="p-1.5 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 rounded"
            aria-label="Create collection"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setAdding(false)}
            disabled={creating}
            className="p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
            aria-label="Cancel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg"
        >
          <Plus className="w-4 h-4" />
          New collection
        </button>
      )}
    </div>
  );
}
