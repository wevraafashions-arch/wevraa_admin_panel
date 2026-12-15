/** `art` = "Designs" tab in the sketch pad, `brush` = "Brush" tab. */
export type SketchLibraryKind = 'art' | 'brush';

export interface SketchCollection {
  id: string;
  kind: SketchLibraryKind;
  name: string;
  sortOrder: number;
  itemCount: number;
}

export interface CreateSketchCollectionRequest {
  kind: SketchLibraryKind;
  name: string;
  sortOrder?: number;
}

export interface UpdateSketchCollectionRequest {
  name?: string;
  sortOrder?: number;
}

export interface ReorderSketchCollectionsRequest {
  kind: SketchLibraryKind;
  ids: string[];
}

/** Brush settings as stored on the item. `null` means "use the app default". */
export interface SketchBrushSettings {
  defaultSize: number | null;
  defaultRotation: number | null;
  spacing: number | null;
  bend: boolean | null;
  tint: boolean | null;
}

export interface SketchLibraryItem extends Partial<SketchBrushSettings> {
  id: string;
  kind: SketchLibraryKind;
  collectionId: string;
  collectionName: string;
  name: string;
  fileType: 'svg' | 'png' | string;
  file: string;
  url: string;
  rev: number;
  tags: string[];
  /** The .json settings file as it was last uploaded. */
  settingsJson?: Record<string, unknown> | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface SketchLibraryListParams {
  kind: SketchLibraryKind;
  collectionId?: string;
  search?: string;
}

export interface SketchLibraryDeleteResponse {
  message: string;
  id: string;
  name: string;
  kind: SketchLibraryKind;
}

export interface SketchLibraryPublishResponse {
  published: boolean;
  version: number;
  libUrl: string;
  manifestUrl: string;
  art: number;
  brushes: number;
}
