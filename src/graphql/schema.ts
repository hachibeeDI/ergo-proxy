export const SCHEMA_SDL = `
type Product {
  id: ID!
  name: String!
  category: String!
  price: Int!
  stock: Int!
}

type SalesByMonth {
  month: String!
  revenue: Int!
  units: Int!
}

type SalesByCategory {
  category: String!
  revenue: Int!
}

type SalesByRegion {
  region: String!
  revenue: Int!
}

type MonthSalesAcrossYears {
  year: Int!
  month: String!
  revenue: Int!
  units: Int!
}

type CategorySalesAcrossYears {
  year: Int!
  category: String!
  revenue: Int!
}

type RegionSalesAcrossYears {
  year: Int!
  region: String!
  revenue: Int!
}

type Query {
  products(category: String, limit: Int = 10): [Product!]!
  topProducts(by: String = "revenue", limit: Int = 5): [Product!]!
  salesByMonth(year: Int!): [SalesByMonth!]!
  salesByCategory(year: Int!): [SalesByCategory!]!
  salesByRegion(year: Int!): [SalesByRegion!]!
  salesByMonthAcrossYears(years: [Int!]!): [MonthSalesAcrossYears!]!
  salesByCategoryAcrossYears(years: [Int!]!): [CategorySalesAcrossYears!]!
  salesByRegionAcrossYears(years: [Int!]!): [RegionSalesAcrossYears!]!
}
`.trim();
