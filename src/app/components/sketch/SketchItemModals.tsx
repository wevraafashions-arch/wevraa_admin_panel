import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, FileJson, FolderOpen, Loader2, Plus, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../api/client';
import { sketchLibraryService } from '../../api/services/sketchLibraryService';
import type { SketchCollection, SketchLibraryItem, SketchLibraryKind } from '../../api/types/sketchLibrary';

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

/** True when the save went through but the manifest.json republish failed (503). */
export function isPublishFailure(e: unknown): boolean {
  return e instanceof ApiError && e.status === 503 && /publish/i.test(e.message);
}

export function errorMessage(e: unknown, fallback: string): string {
  return e instanceof ApiError ? e.message : fallback;
}

function extOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i === -1 ? '' : name.slice(i + 1).toLowerCase();
}

function baseOf(name: string): string {
  const i = name.lastIndexOf('.');
  return (i === -1 ? name : name.slice(0, i)).toLowerCase();
}

function acceptedDrawingExts(kind: SketchLibraryKind): string[] {
  return kind === 'art' ? ['svg'] : ['svg', 'png'];
}

const inputCls =
  'w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400';
const labelCls = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';
const hintCls = 'text-xs text-gray-500 dark:text-gray-400 mt-1';

/* ------------------------------------------------------------------ */
/* Settings form                                                       */
/* ------------------------------------------------------------------ */

type TriState = '' | 'true' | 'false';

export interface SettingsFormState {
  name: string;
  tags: string;
  defaultSize: string;
  defaultRotation: string;
  spacing: string;
  bend: TriState;
  tint: TriState;
}

type SettingKey = keyof SettingsFormState;

const ART_KEYS: SettingKey[] = ['name', 'tags'];
const BRUSH_KEYS: SettingKey[] = ['name', 'tags', 'defaultSize', 'defaultRotation', 'spacing', 'bend', 'tint'];

const EMPTY_SETTINGS: SettingsFormState = {
  name: '',
  tags: '',
  defaultSize: '',
  defaultRotation: '',
  spacing: '',
  bend: '',
  tint: '',
};

function normalizeTags(raw: string): string {
  return raw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .join(',');
}

function numStr(v: number | null | undefined): string {
  return v === null || v === undefined ? '' : String(v);
}

function boolStr(v: boolean | null | undefined): TriState {
  return v === null || v === undefined ? '' : v ? 'true' : 'false';
}

function settingsFromItem(item: SketchLibraryItem): SettingsFormState {
  return {
    name: item.name ?? '',
    tags: (item.tags ?? []).join(', '),
    defaultSize: numStr(item.defaultSize),
    defaultRotation: numStr(item.defaultRotation),
    spacing: numStr(item.spacing),
    bend: boolStr(item.bend),
    tint: boolStr(item.tint),
  };
}

function normalized(state: SettingsFormState, key: SettingKey): string {
  return key === 'tags' ? normalizeTags(state.tags) : state[key].trim();
}

/**
 * Append setting fields to form-data.
 * - Without `original` (create): only non-empty fields are sent; empty = app default / value from the .json.
 * - With `original` (edit): only changed fields are sent; a field cleared to empty is sent as "" (reset to default).
 * Returns the number of fields appended.
 */
function appendSettings(
  fd: FormData,
  state: SettingsFormState,
  kind: SketchLibraryKind,
  original?: SettingsFormState
): number {
  let count = 0;
  for (const key of kind === 'brush' ? BRUSH_KEYS : ART_KEYS) {
    const value = normalized(state, key);
    if (original ? value !== normalized(original, key) : value !== '') {
      fd.append(key, value);
      count += 1;
    }
  }
  return count;
}

function TriSelect({ value, onChange }: { value: TriState; onChange: (v: TriState) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as TriState)} className={inputCls}>
      <option value="">App default (on)</option>
      <option value="true">On</option>
      <option value="false">Off</option>
    </select>
  );
}

function SettingsFields({
  kind,
  state,
  onChange,
  nameRequired = false,
  namePlaceholder,
}: {
  kind: SketchLibraryKind;
  state: SettingsFormState;
  onChange: (next: SettingsFormState) => void;
  nameRequired?: boolean;
  namePlaceholder?: string;
}) {
  const set = <K extends SettingKey>(key: K, value: SettingsFormState[K]) => onChange({ ...state, [key]: value });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>Name{nameRequired ? '' : ' (optional)'}</label>
          <input
            value={state.name}
            maxLength={60}
            placeholder={namePlaceholder ?? 'Defaults to the file name'}
            onChange={(e) => set('name', e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Tags (optional)</label>
          <input
            value={state.tags}
            placeholder="leaf, vine, border"
            onChange={(e) => set('tags', e.target.value)}
            className={inputCls}
          />
          <p className={hintCls}>Comma separated, used for search.</p>
        </div>
      </div>

      {kind === 'brush' && (
        <fieldset className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
          <legend className="px-1 text-sm font-medium text-gray-700 dark:text-gray-300">Brush settings</legend>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
            Leave a field empty to use the app default. These override the same key in the .json file.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Default size</label>
              <input
                type="number"
                min={1}
                max={20}
                step={1}
                placeholder="8"
                value={state.defaultSize}
                onChange={(e) => set('defaultSize', e.target.value)}
                className={inputCls}
              />
              <p className={hintCls}>Whole number 1–20</p>
            </div>
            <div>
              <label className={labelCls}>Rotation</label>
              <input
                type="number"
                min={-180}
                max={180}
                placeholder="0"
                value={state.defaultRotation}
                onChange={(e) => set('defaultRotation', e.target.value)}
                className={inputCls}
              />
              <p className={hintCls}>-180 to 180 (90 = quarter turn)</p>
            </div>
            <div>
              <label className={labelCls}>Spacing</label>
              <input
                type="number"
                min={0.4}
                max={2}
                step={0.05}
                placeholder="1.0"
                value={state.spacing}
                onChange={(e) => set('spacing', e.target.value)}
                className={inputCls}
              />
              <p className={hintCls}>0.4–2.0 · 1.0 = end to end</p>
            </div>
            <div>
              <label className={labelCls}>Bend along curve</label>
              <TriSelect value={state.bend} onChange={(v) => set('bend', v)} />
              <p className={hintCls}>Off = separate stamps (dots)</p>
            </div>
            <div>
              <label className={labelCls}>Tint with pen colour</label>
              <TriSelect value={state.tint} onChange={(v) => set('tint', v)} />
            </div>
          </div>
        </fieldset>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal shell                                                         */
/* ------------------------------------------------------------------ */

function ModalShell({
  title,
  onClose,
  busy,
  footer,
  children,
}: {
  title: string;
  onClose: () => void;
  busy: boolean;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-1 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-5 overflow-y-auto">{children}</div>
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-200 dark:border-gray-700">{footer}</div>
      </div>
    </div>
  );
}

const checkerBg =
  'bg-[length:16px_16px] bg-[linear-gradient(45deg,#e5e7eb_25%,transparent_25%),linear-gradient(-45deg,#e5e7eb_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#e5e7eb_75%),linear-gradient(-45deg,transparent_75%,#e5e7eb_75%)] bg-[position:0_0,0_8px,8px_-8px,-8px_0px] bg-white';

export { checkerBg };

/** Local preview of a picked file (object URL, revoked on unmount / change). */
function LocalFilePreview({ file, className }: { file: File; className: string }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <div className={`shrink-0 rounded-md border border-gray-200 dark:border-gray-600 overflow-hidden ${checkerBg} ${className}`}>
      <img src={url} alt={file.name} className="w-full h-full object-contain p-1" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Add items                                                           */
/* ------------------------------------------------------------------ */

interface PendingEntry {
  key: string;
  drawing?: File;
  settings?: File;
  status: 'pending' | 'uploading' | 'done' | 'error';
  error?: string;
  publishWarning?: boolean;
}

export interface AddSketchItemsModalProps {
  kind: SketchLibraryKind;
  collection: SketchCollection;
  onClose: () => void;
  /** Called after any upload attempt that saved at least one item. */
  onSaved: (publishFailed: boolean) => void;
}

export function AddSketchItemsModal({ kind, collection, onClose, onSaved }: AddSketchItemsModalProps) {
  const [entries, setEntries] = useState<PendingEntry[]>([]);
  const [settings, setSettings] = useState<SettingsFormState>(EMPTY_SETTINGS);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const drawingExts = acceptedDrawingExts(kind);
  const accept = [...drawingExts.map((e) => `.${e}`), '.json'].join(',');
  const drawings = entries.filter((e) => e.drawing);
  const single = drawings.length === 1;
  const todo = drawings.filter((e) => e.status !== 'done');

  const addFiles = (incoming: FileList | File[]) => {
    const skipped: string[] = [];
    setEntries((prev) => {
      const next = prev.map((e) => ({ ...e }));
      for (const file of Array.from(incoming)) {
        const ext = extOf(file.name);
        const key = baseOf(file.name);
        const isDrawing = drawingExts.includes(ext);
        if (!isDrawing && ext !== 'json') {
          // Folder uploads include unrelated files (e.g. .DS_Store, .md) – skip quietly, report count.
          skipped.push(file.name);
          continue;
        }
        let entry = next.find((e) => e.key === key);
        if (!entry) {
          entry = { key, status: 'pending' };
          next.push(entry);
        }
        if (isDrawing) entry.drawing = file;
        else entry.settings = file;
        entry.status = 'pending';
        entry.error = undefined;
      }
      return next.sort((a, b) => a.key.localeCompare(b.key));
    });
    if (skipped.length) {
      toast.warning(
        kind === 'art'
          ? `Skipped ${skipped.length} file(s): designs must be .svg (with an optional .json).`
          : `Skipped ${skipped.length} file(s): brushes must be .svg or .png (with an optional .json).`
      );
    }
  };

  const removeEntry = (key: string) => setEntries((prev) => prev.filter((e) => e.key !== key));

  const handleUpload = async () => {
    if (!todo.length) return;
    setUploading(true);
    let saved = 0;
    let failed = 0;
    let publishFailed = false;

    for (const entry of todo) {
      setEntries((prev) => prev.map((e) => (e.key === entry.key ? { ...e, status: 'uploading' } : e)));
      const fd = new FormData();
      fd.append('file', entry.drawing!, entry.drawing!.name);
      if (entry.settings) fd.append('settings', entry.settings, entry.settings.name);
      fd.append('collectionId', collection.id);
      if (single) appendSettings(fd, settings, kind);

      try {
        await sketchLibraryService.createItem(fd);
        saved += 1;
        setEntries((prev) => prev.map((e) => (e.key === entry.key ? { ...e, status: 'done' } : e)));
      } catch (err) {
        if (isPublishFailure(err)) {
          // The item itself was saved; only the manifest republish failed.
          saved += 1;
          publishFailed = true;
          setEntries((prev) =>
            prev.map((e) => (e.key === entry.key ? { ...e, status: 'done', publishWarning: true } : e))
          );
        } else {
          failed += 1;
          const msg = errorMessage(err, 'Upload failed');
          setEntries((prev) =>
            prev.map((e) => (e.key === entry.key ? { ...e, status: 'error', error: msg } : e))
          );
        }
      }
    }

    setUploading(false);
    if (saved > 0) onSaved(publishFailed);
    if (failed === 0) {
      toast.success(saved === 1 ? 'Added 1 item' : `Added ${saved} items`);
      onClose();
    } else {
      toast.error(
        saved > 0
          ? `Added ${saved}, ${failed} failed. See the messages below.`
          : failed === 1
            ? 'The file was not added. See the message below.'
            : `${failed} files were not added. See the messages below.`
      );
    }
  };

  const onDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };

  const title = kind === 'art' ? `Add SVG to "${collection.name}"` : `Add brush to "${collection.name}"`;

  return (
    <ModalShell
      title={title}
      onClose={onClose}
      busy={uploading}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleUpload()}
            disabled={uploading || todo.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {todo.length > 1 ? `Upload ${todo.length} files` : 'Upload'}
          </button>
        </>
      }
    >
      <div
        onDragEnter={onDrag}
        onDragOver={onDrag}
        onDragLeave={onDrag}
        onDrop={(e) => {
          onDrag(e);
          setDragActive(false);
          if (!uploading && e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
        }}
        className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
          dragActive ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-gray-300 dark:border-gray-600'
        } ${uploading ? 'pointer-events-none opacity-60' : ''}`}
      >
        <Upload className="w-9 h-9 text-gray-400 mx-auto mb-2" />
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Drop {kind === 'art' ? '.svg' : '.svg / .png'} files here, together with any matching .json settings files
        </p>
        <p className="text-xs text-gray-500 mt-1 mb-4">
          {kind === 'art'
            ? 'SVG up to 3 MB.'
            : 'SVG up to 3 MB, or PNG with a transparent background up to 1.5 MB.'}{' '}
          name.json is matched to name.{kind === 'art' ? 'svg' : 'svg/png'}.
        </p>
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <label className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 cursor-pointer text-sm">
            <Plus className="w-4 h-4" />
            Select files
            <input
              type="file"
              multiple
              accept={accept}
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
          <label className="inline-flex items-center gap-2 px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer text-sm">
            <FolderOpen className="w-4 h-4" />
            Select folder
            <input
              type="file"
              multiple
              className="hidden"
              {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
              onChange={(e) => {
                if (e.target.files?.length) addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {entries.length > 0 && (
        <ul className="space-y-2 max-h-80 overflow-y-auto">
          {entries.map((e) => (
            <li
              key={e.key}
              className="flex items-center gap-3 text-sm bg-gray-50 dark:bg-gray-700/50 rounded-lg px-3 py-2"
            >
              {e.drawing ? (
                <LocalFilePreview file={e.drawing} className={single ? 'w-24 h-24' : 'w-14 h-14'} />
              ) : (
                <div className="w-14 h-14 shrink-0 rounded-md border border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center">
                  <FileJson className="w-5 h-5 text-gray-400" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="truncate font-medium text-gray-800 dark:text-gray-200">
                    {e.drawing?.name ?? <span className="italic text-gray-500">no drawing</span>}
                  </span>
                  {e.settings && (
                    <span className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                      <FileJson className="w-3 h-3" />
                      {e.settings.name}
                    </span>
                  )}
                </div>
                {!e.drawing && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                    No matching drawing for this .json — it will be skipped.
                  </p>
                )}
                {e.error && <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">{e.error}</p>}
                {e.publishWarning && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                    Saved, but publishing manifest.json failed.
                  </p>
                )}
              </div>
              <div className="shrink-0 flex items-center gap-1">
                {e.status === 'uploading' && <Loader2 className="w-4 h-4 animate-spin text-blue-600" />}
                {e.status === 'done' && <CheckCircle2 className="w-4 h-4 text-green-600" />}
                {e.status === 'error' && <AlertCircle className="w-4 h-4 text-red-600" />}
                {e.status !== 'uploading' && e.status !== 'done' && (
                  <button
                    type="button"
                    onClick={() => removeEntry(e.key)}
                    disabled={uploading}
                    className="text-gray-500 hover:text-red-600 disabled:opacity-40"
                    aria-label={`Remove ${e.key}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {single ? (
        <SettingsFields kind={kind} state={settings} onChange={setSettings} />
      ) : (
        drawings.length > 1 && (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Uploading several files: each one is named after its file and uses its matching .json (if any). Edit an
            item afterwards to change its name or settings.
          </p>
        )
      )}
    </ModalShell>
  );
}

/* ------------------------------------------------------------------ */
/* Edit item                                                           */
/* ------------------------------------------------------------------ */

export interface EditSketchItemModalProps {
  item: SketchLibraryItem;
  collections: SketchCollection[];
  onClose: () => void;
  onSaved: (updated: SketchLibraryItem | null, publishFailed: boolean) => void;
}

export function EditSketchItemModal({ item, collections, onClose, onSaved }: EditSketchItemModalProps) {
  const kind = item.kind;
  const original = useMemo(() => settingsFromItem(item), [item]);
  const [settings, setSettings] = useState<SettingsFormState>(original);
  const [file, setFile] = useState<File | null>(null);
  const [settingsFile, setSettingsFile] = useState<File | null>(null);
  const [collectionId, setCollectionId] = useState(item.collectionId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filePreview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(
    () => () => {
      if (filePreview) URL.revokeObjectURL(filePreview);
    },
    [filePreview]
  );
  const drawingAccept = acceptedDrawingExts(kind)
    .map((e) => `.${e}`)
    .join(',');

  const handleSave = async () => {
    const fd = new FormData();
    let changes = appendSettings(fd, settings, kind, original);
    if (file) {
      fd.append('file', file, file.name);
      changes += 1;
    }
    if (settingsFile) {
      fd.append('settings', settingsFile, settingsFile.name);
      changes += 1;
    }
    if (collectionId !== item.collectionId) {
      fd.append('collectionId', collectionId);
      changes += 1;
    }
    if (changes === 0) {
      toast.info('Nothing changed');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updated = await sketchLibraryService.updateItem(item.id, fd);
      toast.success(`Saved "${updated.name}"`);
      onSaved(updated, false);
      onClose();
    } catch (err) {
      if (isPublishFailure(err)) {
        onSaved(null, true);
        onClose();
      } else {
        setError(errorMessage(err, 'Failed to save'));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={`Edit ${kind === 'art' ? 'design' : 'brush'}`}
      onClose={onClose}
      busy={saving}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save
          </button>
        </>
      }
    >
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm border border-red-200 dark:border-red-800">
          {error}
        </div>
      )}

      <div className="flex gap-4 items-start">
        <div className={`w-28 h-28 shrink-0 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden ${checkerBg}`}>
          <img src={filePreview ?? item.url} alt={item.name} className="w-full h-full object-contain p-2" />
        </div>
        <div className="flex-1 min-w-0 space-y-3">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {item.fileType.toUpperCase()} · rev {item.rev}
            {file && <span className="text-blue-600 dark:text-blue-400"> → rev {item.rev + 1} (new file)</span>}
          </p>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-gray-300 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer">
              <Upload className="w-4 h-4" />
              {file ? file.name : 'Replace drawing'}
              <input
                type="file"
                accept={drawingAccept}
                className="hidden"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  e.target.value = '';
                }}
              />
            </label>
            {kind === 'brush' && (
              <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-gray-300 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer">
                <FileJson className="w-4 h-4" />
                {settingsFile ? settingsFile.name : 'Upload .json settings'}
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    setSettingsFile(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
            {(file || settingsFile) && (
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  setSettingsFile(null);
                }}
                className="text-xs text-gray-500 hover:text-red-600"
              >
                Clear files
              </button>
            )}
          </div>
          <div>
            <label className={labelCls}>Collection</label>
            <select value={collectionId} onChange={(e) => setCollectionId(e.target.value)} className={inputCls}>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <SettingsFields kind={kind} state={settings} onChange={setSettings} nameRequired namePlaceholder="Name" />

      {kind === 'brush' && item.settingsJson && Object.keys(item.settingsJson).length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-gray-600 dark:text-gray-400">Last uploaded .json</summary>
          <pre className="mt-2 p-3 rounded bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-300 overflow-x-auto">
            {JSON.stringify(item.settingsJson, null, 2)}
          </pre>
        </details>
      )}
    </ModalShell>
  );
}
