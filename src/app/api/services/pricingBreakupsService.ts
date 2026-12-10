import { apiClient } from '../client';
import type {
  ApiPricingBreakup,
  CreatePricingBreakupRequest,
  DeletePricingBreakupResponse,
  PricingBreakupListResponse,
  SavePricingBreakupsRequest,
  UpdatePricingBreakupRequest,
} from '../types/pricingBreakup';

const PRICING_BREAKUPS_PATH = '/pricing-breakups';

export const pricingBreakupsService = {
  /** GET /pricing-breakups?subcategoryId=<uuid> */
  async getList(subcategoryId: string): Promise<PricingBreakupListResponse> {
    const q = new URLSearchParams({ subcategoryId });
    return apiClient<PricingBreakupListResponse>(`${PRICING_BREAKUPS_PATH}?${q.toString()}`, {
      method: 'GET',
    });
  },

  /**
   * PUT /pricing-breakups/subcategory/:subcategoryId — replaces the whole list.
   * Array order = display order; existing names left out are deleted.
   */
  async saveAll(
    subcategoryId: string,
    body: SavePricingBreakupsRequest
  ): Promise<PricingBreakupListResponse> {
    return apiClient<PricingBreakupListResponse>(
      `${PRICING_BREAKUPS_PATH}/subcategory/${encodeURIComponent(subcategoryId)}`,
      { method: 'PUT', body: JSON.stringify(body) }
    );
  },

  /** POST /pricing-breakups — adds one name at the end of the list. */
  async create(body: CreatePricingBreakupRequest): Promise<ApiPricingBreakup> {
    return apiClient<ApiPricingBreakup>(PRICING_BREAKUPS_PATH, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  /** PATCH /pricing-breakups/:id — rename and/or move one name. */
  async update(id: string, body: UpdatePricingBreakupRequest): Promise<ApiPricingBreakup> {
    return apiClient<ApiPricingBreakup>(`${PRICING_BREAKUPS_PATH}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  /** DELETE /pricing-breakups/:id */
  async delete(id: string): Promise<DeletePricingBreakupResponse> {
    return apiClient<DeletePricingBreakupResponse>(`${PRICING_BREAKUPS_PATH}/${id}`, {
      method: 'DELETE',
    });
  },
};
