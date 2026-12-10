/** One price breakup name row (names only, no amounts). */
export interface ApiPricingBreakup {
  id: string;
  subcategoryId: string;
  name: string;
  sortOrder: number;
}

/** GET /pricing-breakups?subcategoryId= and PUT /pricing-breakups/subcategory/:id response */
export interface PricingBreakupListResponse {
  subcategoryId: string;
  subcategoryName: string;
  categoryId: string;
  categoryName: string;
  items: ApiPricingBreakup[];
}

/** PUT body item: with id = keep/rename/move, without id = add new. Array order = display order. */
export interface SavePricingBreakupItem {
  id?: string;
  name: string;
}

export interface SavePricingBreakupsRequest {
  items: SavePricingBreakupItem[];
}

export interface CreatePricingBreakupRequest {
  subcategoryId: string;
  name: string;
}

export interface UpdatePricingBreakupRequest {
  name?: string;
  sortOrder?: number;
}

export interface DeletePricingBreakupResponse extends ApiPricingBreakup {
  message: string;
}
