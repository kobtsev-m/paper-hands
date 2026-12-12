// Subsets of CoinGecko response shapes that the MVPs read. Fields are optional on purpose:
// onchain data for long-tail tokens is often partial.

export interface OnchainTokenResponse {
  data: {
    id: string;
    attributes: {
      address: string;
      name: string;
      symbol: string;
      image_url?: string | null;
      price_usd?: string | null;
      fdv_usd?: string | null;
      market_cap_usd?: string | null;
      total_reserve_in_usd?: string | null;
      volume_usd?: { h24?: string | null };
    };
  };
  included?: Array<{
    id: string;
    type: string;
    attributes: {
      name?: string;
      pool_created_at?: string | null;
      reserve_in_usd?: string | null;
      price_change_percentage?: { h1?: string; h24?: string };
      transactions?: { h24?: { buys?: number; sells?: number } };
    };
  }>;
}

export interface OnchainTokenInfoResponse {
  data: {
    attributes: {
      address: string;
      name: string;
      symbol: string;
      gt_score?: number | null;
      mint_authority?: string | null;
      freeze_authority?: string | null;
      websites?: string[];
      categories?: string[];
      holders?: {
        count?: number | null;
        distribution_percentage?: {
          top_10?: string;
          "11_30"?: string;
          "31_50"?: string;
          rest?: string;
        };
      } | null;
    };
  };
}

export interface CoinMarket {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
}

/** /onchain/simple/networks/solana/token_price/{addresses} */
export interface OnchainSimplePriceResponse {
  data: {
    attributes: {
      token_prices: Record<string, string | null>;
      h24_price_change_percentage?: Record<string, string | null>;
    };
  };
}

/** /simple/price?ids=...&vs_currencies=... */
export type SimplePriceResponse = Record<string, Record<string, number>>;
