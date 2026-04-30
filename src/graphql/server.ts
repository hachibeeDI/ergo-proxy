import { buildSchema, graphql } from "graphql";
import { SCHEMA_SDL } from "./schema";

type Product = { id: string; name: string; category: string; price: number; stock: number };

const PRODUCTS: Product[] = [
  { id: "p1", name: "Aurora Headphones", category: "Audio", price: 24800, stock: 120 },
  { id: "p2", name: "Nimbus Speaker", category: "Audio", price: 18900, stock: 80 },
  { id: "p3", name: "Lumen Lamp", category: "Home", price: 6900, stock: 250 },
  { id: "p4", name: "Pulse Smartwatch", category: "Wearable", price: 39800, stock: 60 },
  { id: "p5", name: "Trail Backpack", category: "Outdoor", price: 12800, stock: 140 },
  { id: "p6", name: "Cocoon Chair", category: "Home", price: 54000, stock: 25 },
  { id: "p7", name: "Glide E-Scooter", category: "Outdoor", price: 89800, stock: 18 },
  { id: "p8", name: "Echo Earbuds", category: "Audio", price: 14800, stock: 200 },
];

const MONTHLY_2024 = [
  { month: "2024-01", revenue: 1_240_000, units: 320 },
  { month: "2024-02", revenue: 1_080_000, units: 280 },
  { month: "2024-03", revenue: 1_530_000, units: 410 },
  { month: "2024-04", revenue: 1_410_000, units: 360 },
  { month: "2024-05", revenue: 1_720_000, units: 450 },
  { month: "2024-06", revenue: 1_890_000, units: 510 },
  { month: "2024-07", revenue: 2_050_000, units: 560 },
  { month: "2024-08", revenue: 1_960_000, units: 540 },
  { month: "2024-09", revenue: 1_650_000, units: 430 },
  { month: "2024-10", revenue: 1_780_000, units: 470 },
  { month: "2024-11", revenue: 2_240_000, units: 610 },
  { month: "2024-12", revenue: 2_980_000, units: 820 },
];

const BY_CATEGORY_2024 = [
  { category: "Audio", revenue: 7_400_000 },
  { category: "Home", revenue: 4_900_000 },
  { category: "Wearable", revenue: 3_200_000 },
  { category: "Outdoor", revenue: 5_050_000 },
];

const BY_REGION_2024 = [
  { region: "東京", revenue: 8_900_000 },
  { region: "大阪", revenue: 4_300_000 },
  { region: "名古屋", revenue: 2_700_000 },
  { region: "福岡", revenue: 2_100_000 },
  { region: "札幌", revenue: 1_550_000 },
];

const schema = buildSchema(SCHEMA_SDL);

const root = {
  products: ({ category, limit = 10 }: { category?: string; limit?: number }) => {
    const filtered = category ? PRODUCTS.filter((p) => p.category === category) : PRODUCTS;
    return filtered.slice(0, limit);
  },
  topProducts: ({ by = "revenue", limit = 5 }: { by?: string; limit?: number }) => {
    const sorted = [...PRODUCTS].sort((a, b) => {
      if (by === "stock") return b.stock - a.stock;
      if (by === "price") return b.price - a.price;
      return b.price * (250 - b.stock) - a.price * (250 - a.stock);
    });
    return sorted.slice(0, limit);
  },
  salesByMonth: ({ year }: { year: number }) => (year === 2024 ? MONTHLY_2024 : []),
  salesByCategory: ({ year }: { year: number }) => (year === 2024 ? BY_CATEGORY_2024 : []),
  salesByRegion: ({ year }: { year: number }) => (year === 2024 ? BY_REGION_2024 : []),
};

export type GraphQLResult = {
  data?: Record<string, unknown> | null;
  errors?: ReadonlyArray<{ message: string }>;
};

export async function runQuery(query: string, variables?: Record<string, unknown>): Promise<GraphQLResult> {
  const result = await graphql({ schema, source: query, rootValue: root, variableValues: variables });
  return {
    data: result.data as Record<string, unknown> | null | undefined,
    errors: result.errors?.map((e) => ({ message: e.message })),
  };
}
