import { buildSchema, graphql } from "graphql";
import { SCHEMA_SDL } from "./schema";

type Product = { id: string; name: string; category: string; price: number; stock: number };
type MonthlyRow = { month: string; revenue: number; units: number };
type CategoryRow = { category: string; revenue: number };
type RegionRow = { region: string; revenue: number };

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

const MONTHLY_2023: MonthlyRow[] = [
  { month: "2023-01", revenue: 980_000, units: 260 },
  { month: "2023-02", revenue: 880_000, units: 230 },
  { month: "2023-03", revenue: 1_290_000, units: 350 },
  { month: "2023-04", revenue: 1_160_000, units: 310 },
  { month: "2023-05", revenue: 1_440_000, units: 380 },
  { month: "2023-06", revenue: 1_580_000, units: 430 },
  { month: "2023-07", revenue: 1_710_000, units: 470 },
  { month: "2023-08", revenue: 1_640_000, units: 450 },
  { month: "2023-09", revenue: 1_360_000, units: 360 },
  { month: "2023-10", revenue: 1_490_000, units: 400 },
  { month: "2023-11", revenue: 1_870_000, units: 520 },
  { month: "2023-12", revenue: 2_490_000, units: 690 },
];

const MONTHLY_2024: MonthlyRow[] = [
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

const MONTHLY_2025: MonthlyRow[] = [
  { month: "2025-01", revenue: 1_360_000, units: 350 },
  { month: "2025-02", revenue: 1_180_000, units: 310 },
  { month: "2025-03", revenue: 1_690_000, units: 460 },
  { month: "2025-04", revenue: 1_550_000, units: 400 },
  { month: "2025-05", revenue: 1_910_000, units: 510 },
  { month: "2025-06", revenue: 2_080_000, units: 570 },
  { month: "2025-07", revenue: 2_270_000, units: 630 },
  { month: "2025-08", revenue: 2_140_000, units: 590 },
  { month: "2025-09", revenue: 1_810_000, units: 480 },
  { month: "2025-10", revenue: 1_950_000, units: 520 },
  { month: "2025-11", revenue: 2_490_000, units: 680 },
  { month: "2025-12", revenue: 3_310_000, units: 920 },
];

// 2026 is partial — only data through April since current date is 2026-04.
const MONTHLY_2026: MonthlyRow[] = [
  { month: "2026-01", revenue: 1_440_000, units: 370 },
  { month: "2026-02", revenue: 1_280_000, units: 340 },
  { month: "2026-03", revenue: 1_790_000, units: 480 },
  { month: "2026-04", revenue: 1_640_000, units: 430 },
];

const MONTHLY_BY_YEAR: Record<number, MonthlyRow[]> = {
  2023: MONTHLY_2023,
  2024: MONTHLY_2024,
  2025: MONTHLY_2025,
  2026: MONTHLY_2026,
};

const BY_CATEGORY_2023: CategoryRow[] = [
  { category: "Audio", revenue: 6_300_000 },
  { category: "Home", revenue: 4_200_000 },
  { category: "Wearable", revenue: 2_400_000 },
  { category: "Outdoor", revenue: 4_800_000 },
];

const BY_CATEGORY_2024: CategoryRow[] = [
  { category: "Audio", revenue: 7_400_000 },
  { category: "Home", revenue: 4_900_000 },
  { category: "Wearable", revenue: 3_200_000 },
  { category: "Outdoor", revenue: 5_050_000 },
];

const BY_CATEGORY_2025: CategoryRow[] = [
  { category: "Audio", revenue: 7_900_000 },
  { category: "Home", revenue: 5_100_000 },
  { category: "Wearable", revenue: 4_600_000 },
  { category: "Outdoor", revenue: 4_900_000 },
];

const BY_CATEGORY_2026: CategoryRow[] = [
  { category: "Audio", revenue: 2_400_000 },
  { category: "Home", revenue: 1_500_000 },
  { category: "Wearable", revenue: 1_700_000 },
  { category: "Outdoor", revenue: 1_400_000 },
];

const BY_CATEGORY_BY_YEAR: Record<number, CategoryRow[]> = {
  2023: BY_CATEGORY_2023,
  2024: BY_CATEGORY_2024,
  2025: BY_CATEGORY_2025,
  2026: BY_CATEGORY_2026,
};

const BY_REGION_2023: RegionRow[] = [
  { region: "東京", revenue: 7_400_000 },
  { region: "大阪", revenue: 3_400_000 },
  { region: "名古屋", revenue: 2_400_000 },
  { region: "福岡", revenue: 1_700_000 },
  { region: "札幌", revenue: 1_300_000 },
];

const BY_REGION_2024: RegionRow[] = [
  { region: "東京", revenue: 8_900_000 },
  { region: "大阪", revenue: 4_300_000 },
  { region: "名古屋", revenue: 2_700_000 },
  { region: "福岡", revenue: 2_100_000 },
  { region: "札幌", revenue: 1_550_000 },
];

const BY_REGION_2025: RegionRow[] = [
  { region: "東京", revenue: 9_800_000 },
  { region: "大阪", revenue: 5_100_000 },
  { region: "名古屋", revenue: 2_900_000 },
  { region: "福岡", revenue: 2_300_000 },
  { region: "札幌", revenue: 1_700_000 },
];

const BY_REGION_2026: RegionRow[] = [
  { region: "東京", revenue: 3_100_000 },
  { region: "大阪", revenue: 1_700_000 },
  { region: "名古屋", revenue: 920_000 },
  { region: "福岡", revenue: 720_000 },
  { region: "札幌", revenue: 540_000 },
];

const BY_REGION_BY_YEAR: Record<number, RegionRow[]> = {
  2023: BY_REGION_2023,
  2024: BY_REGION_2024,
  2025: BY_REGION_2025,
  2026: BY_REGION_2026,
};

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
  salesByMonth: ({ year }: { year: number }) => MONTHLY_BY_YEAR[year] ?? [],
  salesByCategory: ({ year }: { year: number }) => BY_CATEGORY_BY_YEAR[year] ?? [],
  salesByRegion: ({ year }: { year: number }) => BY_REGION_BY_YEAR[year] ?? [],
  salesByMonthAcrossYears: ({ years }: { years: number[] }) =>
    years.flatMap((y) => (MONTHLY_BY_YEAR[y] ?? []).map((r) => ({ year: y, ...r }))),
  salesByCategoryAcrossYears: ({ years }: { years: number[] }) =>
    years.flatMap((y) => (BY_CATEGORY_BY_YEAR[y] ?? []).map((r) => ({ year: y, ...r }))),
  salesByRegionAcrossYears: ({ years }: { years: number[] }) =>
    years.flatMap((y) => (BY_REGION_BY_YEAR[y] ?? []).map((r) => ({ year: y, ...r }))),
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
