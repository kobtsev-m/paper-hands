export const CURRENCIES = ["thb", "usd", "eur", "sgd", "idr", "vnd", "kzt", "rub"] as const;
export type Currency = (typeof CURRENCIES)[number];
