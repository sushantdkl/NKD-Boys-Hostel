import { tables } from "./tables.js";

export function quote(name) {
  if (!/^[a-zA-Z_]\w*$/.test(name)) throw new Error("Invalid SQL identifier");
  return '"' + name + '"';
}

export function field(table, key) {
  if (!Object.hasOwn(tables[table].fields, key)) throw new Error(`Unknown field ${table}.${key}`);
  return quote(key);
}

export function relation(table, key) {
  const [type, local, foreign, junction] = tables[table].links[key];
  const target = type.replace("[]", "");
  const [left, right] = table < target ? ['"A"', '"B"'] : ['"B"', '"A"'];
  return { target, local, foreign, junction, left, right, many: type.endsWith("[]") };
}

export function flatten(table, where) {
  const result = {};
  for (const [key, value] of Object.entries(where)) {
    if (key.includes("_") && !Object.hasOwn(tables[table].fields, key)) {
      const keys = key.split("_");
      if (keys.some(k => value[k] == null)) throw new Error("Incomplete composite key");
      for (const k of keys) result[k] = value[k];
    } else result[key] = value;
  }
  return result;
}

const comparisons = { equals: "=", not: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };

// Build a single parameterized statement, including correlated reads for nested records.
export function statement() {
  const values = [];
  const bind = value => {
    values.push(value instanceof Date ? value.toISOString() : value);
    return "$" + values.length;
  };

  function child(parent, key) {
    const { target, local, foreign, junction, left, right, many } = relation(parent.table, key);
    const alias = parent.alias + "c";
    const source = parent.alias + "." + quote(local);
    const dest = alias + "." + quote(foreign);
    const link = junction
      ? `${dest} IN (SELECT ${right} FROM ${quote(junction)} WHERE ${left} = ${source})`
      : `${dest} = ${source}`;
    return { table: target, alias, link, many };
  }

  function filter(ref, where = {}) {
    const clauses = [];
    for (const [key, value] of Object.entries(flatten(ref.table, where))) {
      if (value === undefined) continue;
      if (key === "OR" || key === "AND" || key === "NOT") {
        const terms = [value].flat().map(x => filter(ref, x));
        const condition = terms.join(key === "OR" ? " OR " : " AND ") || (key === "OR" ? "FALSE" : "TRUE");
        clauses.push((key === "NOT" ? "NOT " : "") + "(" + condition + ")");
      } else if (Object.hasOwn(tables[ref.table].links, key)) {
        const next = child(ref, key);
        const negate = value === null || value.none !== undefined;
        clauses.push(`${negate ? "NOT " : ""}EXISTS (SELECT 1 ${from(next, value?.none ?? value ?? {})})`);
      } else {
        const column = ref.alias + "." + field(ref.table, key);
        const ops = value && typeof value === "object" && !(value instanceof Date) ? value : { equals: value };
        for (const [op, arg] of Object.entries(ops)) {
          if (op === "mode" || arg === undefined) continue;
          if (op === "in" || op === "notIn") {
            clauses.push(`${column} ${op === "in" ? "= ANY" : "<> ALL"}(${bind(arg)})`);
          } else if (["startsWith", "endsWith", "contains"].includes(op)) {
            const pattern = (op === "startsWith" ? "" : "%") + arg.replace(/[\\%_]/g, "\\$&") + (op === "endsWith" ? "" : "%");
            clauses.push(`${column} ${ops.mode === "insensitive" ? "ILIKE" : "LIKE"} ${bind(pattern)}`);
          } else if (Object.hasOwn(comparisons, op)) {
            clauses.push(arg === null ? `${column} IS ${op === "not" ? "NOT " : ""}NULL`
              : `${column} ${comparisons[op]} ${bind(arg)}`);
          } else throw new Error("Unsupported filter " + op);
        }
      }
    }
    return clauses.length ? "(" + clauses.join(" AND ") + ")" : "TRUE";
  }

  function from(ref, where) {
    return `FROM ${quote(ref.table)} ${ref.alias} WHERE ${ref.link ?? "TRUE"} AND ${filter(ref, where)}`;
  }

  function select(ref, options = {}) {
    const { table, alias } = ref;
    const columns = [];
    const keys = options.select ?? { ...tables[table].fields, ...options.include };
    for (const [key, option] of Object.entries(keys)) {
      if (!option) continue;
      if (key === "_count") {
        const counts = Object.entries(option.select).map(([name, opts]) =>
          `(SELECT count(*)::int ${from(child(ref, name), opts.where)}) AS ${quote(name)}`);
        columns.push(`(SELECT row_to_json(counts) FROM (SELECT ${counts.join(", ")}) counts) AS "_count"`);
      } else if (Object.hasOwn(tables[table].links, key)) {
        const next = child(ref, key);
        const result = next.many ? "COALESCE(json_agg(records), '[]')" : "row_to_json(records)";
        columns.push(`(SELECT ${result} FROM (${select(next, option)}) records) AS ${quote(key)}`);
      } else {
        const name = field(table, key);
        const type = tables[table].fields[key];
        const cast = ["Decimal", "DateTime"].includes(type) ? "::text" : "";
        columns.push(`${alias}.${name}${cast} AS ${name}`);
      }
    }
    let sql = `SELECT ${columns.join(", ")} ${from(ref, options.where)}`;
    const order = [];
    for (const entry of [options.orderBy ?? []].flat()) {
      for (const [key, sort] of Object.entries(entry)) {
        let expr, direction;
        if (typeof sort === "object") {
          const next = child(ref, key);
          const [[name, dir]] = Object.entries(sort);
          expr = `(SELECT ${next.alias}.${field(next.table, name)} ${from(next)})`;
          direction = dir;
        } else {
          expr = alias + "." + field(table, key);
          direction = sort;
        }
        order.push(expr + (direction === "desc" ? " DESC" : " ASC"));
      }
    }
    if (order.length) sql += " ORDER BY " + order.join(", ");
    if (options.take != null) sql += " LIMIT " + bind(options.take);
    return sql;
  }
  return { values, bind, filter, from, select };
}

// The schema stores UTC timestamps without a zone. Keep numeric money as strings.
export function decode(table, row) {
  for (const [key, value] of Object.entries(row)) {
    if (value == null) continue;
    if (tables[table].fields[key] === "Decimal") {
      // Quantity columns have three fractional digits. Drop only redundant zeroes.
      row[key] = value.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
    } else if (tables[table].fields[key] === "DateTime" && typeof value === "string") {
      row[key] = new Date(value.replace(" ", "T") + (value.length === 10 ? "T00:00:00Z" : "Z"));
    } else if (Object.hasOwn(tables[table].links, key)) {
      const { target } = relation(table, key);
      for (const nested of [value].flat()) decode(target, nested);
    }
  }
  return row;
}
