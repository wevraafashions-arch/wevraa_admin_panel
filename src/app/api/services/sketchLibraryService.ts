import { apiClient } from '../client';
import type {
  CreateSketchCollectionRequest,
  ReorderSketchCollectionsRequest,
  SketchCollection,
  SketchLibraryDeleteResponse,
  SketchLibraryItem,
  SketchLibraryKind,
  SketchLibraryListParams,
  SketchLibraryPublishResponse,
  UpdateSketchCollectionRequest,
} from '../types/sketchLibrary';

const BASE = '/sketch-library';

export const sketchLibraryService = {
  // ---- Collections ----
  async getCollections(kind: SketchLibraryKind): Promise<SketchCollection[]> {
    return apiClient<SketchCollection[]>(`${BASE}/collections?kind=${kind}`, { method: 'GET' });
  },

  async createCollection(body: CreateSketchCollectionRequest): Promise<SketchCollection> {
    return apiClient<SketchCollection>(`${BASE}/collections`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async updateCollection(id: string, body: UpdateSketchCollectionRequest): Promise<SketchCollection> {
    return apiClient<SketchCollection>(`${BASE}/collections/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  async reorderCollections(body: ReorderSketchCollectionsRequest): Promise<SketchCollection[]> {
    return apiClient<SketchCollection[]>(`${BASE}/collections/reorder`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },

  async deleteCollection(id: string): Promise<SketchLibraryDeleteResponse> {
    return apiClient<SketchLibraryDeleteResponse>(`${BASE}/collections/${id}`, { method: 'DELETE' });
  },

  // ---- Items ----
  async getItems({ kind, collectionId, search }: SketchLibraryListParams): Promise<SketchLibraryItem[]> {
    const qs = new URLSearchParams({ kind });
    if (collectionId) qs.set('collectionId', collectionId);
    if (search?.trim()) qs.set('search', search.trim());
    return apiClient<SketchLibraryItem[]>(`${BASE}/items?${qs.toString()}`, { method: 'GET' });
  },

  async getItem(id: string): Promise<SketchLibraryItem> {
    return apiClient<SketchLibraryItem>(`${BASE}/items/${id}`, { method: 'GET' });
  },

  /** multipart/form-data: file, collectionId, optional settings (.json) and setting fields. */
  async createItem(formData: FormData): Promise<SketchLibraryItem> {
    return apiClient<SketchLibraryItem>(`${BASE}/items`, { method: 'POST', body: formData });
  },

  /** multipart/form-data: send only what changes. An empty setting field resets it to the app default. */
  async updateItem(id: string, formData: FormData): Promise<SketchLibraryItem> {
    return apiClient<SketchLibraryItem>(`${BASE}/items/${id}`, { method: 'PATCH', body: formData });
  },

  async deleteItem(id: string): Promise<SketchLibraryDeleteResponse> {
    return apiClient<SketchLibraryDeleteResponse>(`${BASE}/items/${id}`, { method: 'DELETE' });
  },

  // ---- Publish (normally automatic) ----
  async publish(): Promise<SketchLibraryPublishResponse> {
    return apiClient<SketchLibraryPublishResponse>(`${BASE}/publish`, { method: 'POST' });
  },
};
