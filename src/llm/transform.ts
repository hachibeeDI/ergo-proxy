export type AggregateOp = "sum" | "avg" | "count" | "min" | "max";

export type DerivedField = "halfYear" | "quarter" | "yearMonth";

export type AggregationSpec = {
  field: string;
  agg: AggregateOp;
  as?: string;
};

export type TransformOp =
  | {
      op: "filter";
      field: string;
      equals?: string | number;
      in?: (string | number)[];
      gte?: number;
      lte?: number;
    }
  | { op: "sort"; by: string; order?: "asc" | "desc" }
  | { op: "limit"; n: number }
  | { op: "addField"; name: string; from: string; derive: DerivedField }
  | { op: "groupBy"; keys: string[]; aggregations: AggregationSpec[] }
  | { op: "reduce"; aggregations: AggregationSpec[] };

export type TransformPlan = {
  source: string;
  ops: TransformOp[];
  rationale: string;
};

type Row = Record<string, unknown>;

function deriveValue(value: unknown, kind: DerivedField): unknown {
  if (typeof value !== "string") return value;
  const match = value.match(/^(\d{4})-(\d{2})/);
  if (!match) return value;
  const month = Number.parseInt(match[2], 10);
  if (kind === "halfYear") return month <= 6 ? "H1" : "H2";
  if (kind === "quarter") return `Q${Math.ceil(month / 3)}`;
  return value;
}

function aggregate(values: unknown[], op: AggregateOp): number {
  if (op === "count") return values.length;
  const nums = values.filter((v): v is number => typeof v === "number");
  if (nums.length === 0) return 0;
  switch (op) {
    case "sum":
      return nums.reduce((a, b) => a + b, 0);
    case "avg":
      return nums.reduce((a, b) => a + b, 0) / nums.length;
    case "min":
      return Math.min(...nums);
    case "max":
      return Math.max(...nums);
  }
}

function applyOp(rows: Row[], op: TransformOp): Row[] {
  switch (op.op) {
    case "filter":
      return rows.filter((r) => {
        const v = r[op.field];
        if (op.equals !== undefined && v !== op.equals) return false;
        if (op.in !== undefined && !op.in.includes(v as string | number)) return false;
        if (op.gte !== undefined && (typeof v !== "number" || v < op.gte)) return false;
        if (op.lte !== undefined && (typeof v !== "number" || v > op.lte)) return false;
        return true;
      });
    case "sort": {
      const order = op.order === "asc" ? 1 : -1;
      return [...rows].sort((a, b) => {
        const av = a[op.by];
        const bv = b[op.by];
        if (typeof av === "number" && typeof bv === "number") return (av - bv) * order;
        return String(av ?? "").localeCompare(String(bv ?? "")) * order;
      });
    }
    case "limit":
      return rows.slice(0, Math.max(0, op.n));
    case "addField":
      return rows.map((r) => ({ ...r, [op.name]: deriveValue(r[op.from], op.derive) }));
    case "groupBy": {
      const groups = new Map<string, Row[]>();
      for (const r of rows) {
        const keyValues = op.keys.map((k) => r[k]);
        const groupKey = JSON.stringify(keyValues);
        let bucket = groups.get(groupKey);
        if (!bucket) {
          bucket = [];
          groups.set(groupKey, bucket);
        }
        bucket.push(r);
      }
      const out: Row[] = [];
      for (const bucket of groups.values()) {
        const aggregated: Row = {};
        for (const k of op.keys) aggregated[k] = bucket[0][k];
        for (const a of op.aggregations) {
          aggregated[a.as ?? a.field] = aggregate(
            bucket.map((r) => r[a.field]),
            a.agg,
          );
        }
        out.push(aggregated);
      }
      return out;
    }
    case "reduce": {
      const aggregated: Row = {};
      for (const a of op.aggregations) {
        aggregated[a.as ?? a.field] = aggregate(
          rows.map((r) => r[a.field]),
          a.agg,
        );
      }
      return [aggregated];
    }
  }
}

export function applyTransform(data: unknown, plan: TransformPlan): unknown {
  if (typeof data !== "object" || data === null) return data;
  const original = data as Record<string, unknown>;
  const source = original[plan.source];
  if (!Array.isArray(source)) return data;
  let rows = source as Row[];
  for (const op of plan.ops) {
    rows = applyOp(rows, op);
  }
  return { ...original, [plan.source]: rows };
}

export function validateTransformPlan(raw: Record<string, unknown>): TransformPlan {
  if (typeof raw.source !== "string" || !raw.source) {
    throw new Error("transform: missing 'source'");
  }
  if (!Array.isArray(raw.ops)) {
    throw new Error("transform: 'ops' must be an array");
  }
  if (typeof raw.rationale !== "string") raw.rationale = "";
  return raw as TransformPlan;
}
