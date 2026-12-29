import "server-only";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { config } from "../config.js";
import { tables } from "./tables.js";
import { decode, field, flatten, quote, relation, statement } from "./query.js";

// Keep public rendering and builds independent of the local database.
function pool() {
  return globalThis.__nkdPool ??= new pg.Pool({
    connectionString: config.databaseUrl, max: 10, connectionTimeoutMillis: 10000,
    options: "-c timezone=UTC -c idle_in_transaction_session_timeout=15000",
    types: {
      getTypeParser(oid, format) {
        if (oid === 1114 || oid === 1082) return value => value;
        return pg.types.getTypeParser(oid, format);
      },
    },
  });
}

async function transaction(work) {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(database(client));
    const committed = await client.query("COMMIT");
    if (committed.command === "ROLLBACK") throw new Error("Transaction was rolled back");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function required(row) {
  if (!row) throw Object.assign(new Error("Record not found"), { code: "P0002" });
  return row;
}

function repository(table, query, client) {
  const ref = { table, alias: "t" };
  const name = quote(table);
  const { fields, links } = tables[table];

  async function findMany(options) {
    const stmt = statement();
    const rows = await query(stmt.select(ref, options), stmt.values);
    return rows.map(row => decode(table, row));
  }

  async function first(options) {
    return (await findMany({ ...options, take: 1 }))[0] ?? null;
  }

  function unique(options) {
    const keys = Object.values(options?.where ?? {});
    if (!keys.length || keys.some(value => value == null)) throw new Error("A record key is required");
    return first(options);
  }

  async function groupBy({ by = [], where, _sum = {} } = {}) {
    const stmt = statement();
    const groups = by.map(key => field(table, key));
    const sums = Object.keys(_sum);
    const columns = [...groups, 'count(*)::int AS "_count"', ...sums.map(k => {
      const col = field(table, k);
      return `sum(${col})::text AS ${col}`;
    })];
    const group = groups.length ? " GROUP BY " + groups.join(", ") : "";
    const rows = await query(`SELECT ${columns.join(", ")} ${stmt.from(ref, where)}${group}`, stmt.values);
    for (const row of rows) {
      row._sum = Object.fromEntries(sums.map(k => [k, row[k]]));
      for (const k of sums) delete row[k];
    }
    return rows;
  }

  function valuesFor(data, insert = false) {
    const values = {};
    if (insert) values.id = randomUUID();
    if (fields.updatedAt) values.updatedAt = new Date();
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined || Object.hasOwn(links, key)) continue;
      field(table, key);
      values[key] = fields[key] === "Json" && value !== null ? JSON.stringify(value) : value;
    }
    return values;
  }

  async function write(kind, options) {
    const { data = options.create ?? {}, where, update, skipDuplicates } = options;
    const nested = Object.entries(data).filter(([key, v]) => v && Object.hasOwn(links, key));
    const model = table[0].toLowerCase() + table.slice(1);
    if (!client && (nested.length || options.include || options.select)) {
      return transaction(tx => tx[model][kind](options));
    }
    const stmt = statement();
    const set = obj => Object.entries(valuesFor(obj)).map(([key, val]) =>
      field(table, key) + " = " + stmt.bind(val)).join(", ");
    let sql;
    if (kind === "create" || kind === "upsert") {
      const values = valuesFor(data, true);
      const columns = Object.keys(values).map(key => field(table, key));
      sql = `INSERT INTO ${name} (${columns.join(", ")}) VALUES (${Object.values(values).map(stmt.bind).join(", ")})`;
      if (skipDuplicates) sql += " ON CONFLICT DO NOTHING";
      if (kind === "upsert") {
        const keys = Object.keys(flatten(table, where)).map(k => field(table, k));
        const changes = Object.keys(update).length ? set(update) : `"id" = ${name}."id"`;
        sql += ` ON CONFLICT (${keys.join(", ")}) DO UPDATE SET ${changes}`;
      }
    } else {
      const condition = stmt.filter(ref, where);
      if (!kind.endsWith("Many") && (!where || condition === "TRUE" || Object.values(where).some(v => v == null))) {
        throw new Error("A record key is required");
      }
      sql = kind.startsWith("delete") ? `DELETE FROM ${name} t` : `UPDATE ${name} t SET ${set(data)}`;
      sql += " WHERE " + condition;
    }
    const rows = await query(sql + (kind.endsWith("Many") ? " RETURNING id" : " RETURNING *"), stmt.values);
    if (kind.endsWith("Many")) return { count: rows.length };
    if (skipDuplicates && !rows.length) return null;
    const row = decode(table, required(rows[0]));
    for (const [key, operation] of nested) {
      const { target, foreign, junction, left, right } = relation(table, key);
      if (operation.create && !junction) {
        const repo = repository(target, query, client);
        for (const item of [operation.create].flat()) {
          await repo.create({ data: { ...item, [foreign]: row.id } });
        }
      } else if (operation.connect && junction) {
        for (const item of [operation.connect].flat()) {
          await query(`INSERT INTO ${quote(junction)} (${left}, ${right}) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [row.id, item.id]);
        }
      } else throw new Error("Unsupported nested write " + key);
    }
    return options.select || options.include
      ? first({ where: { id: row.id }, select: options.select, include: options.include }) : row;
  }

  async function createMany(options) {
    if (!client) return transaction(tx => tx[table[0].toLowerCase() + table.slice(1)].createMany(options));
    let count = 0;
    for (const data of options.data) {
      if (await write("create", { data, skipDuplicates: options.skipDuplicates })) count++;
    }
    return { count };
  }

  return {
    findMany, findFirst: first, findUnique: unique,
    findFirstOrThrow: async options => required(await first(options)),
    findUniqueOrThrow: async options => required(await unique(options)),
    count: async options => (await groupBy(options))[0]._count,
    aggregate: async options => (await groupBy(options))[0],
    groupBy, createMany,
    ...Object.fromEntries(["create", "upsert", "update", "updateMany", "delete", "deleteMany"]
      .map(kind => [kind, options => write(kind, options)])),
  };
}

// Baseline columns are UTC without a zone. Decode them as Date values.
const utcTypes = {
  getTypeParser(oid, format) {
    if (oid === 1114) return value => new Date(value.replace(" ", "T") + "Z");
    if (oid === 1082) return value => new Date(value + "T00:00:00Z");
    return pg.types.getTypeParser(oid, format);
  },
};

const placeholders = parts => parts.reduce((text, part, index) => text + "$" + index + part);

function database(client) {
  const query = async (sql, args) => (await (client ?? pool()).query(sql, args)).rows;
  const result = {
    sql: (parts, ...args) => query(placeholders(parts), args),
    // Preferred entry point for new SQL: Date parameters bind in UTC and
    // timestamp columns come back as Date objects. Numeric stays a string.
    rows: async (parts, ...args) => (await (client ?? pool()).query({
      text: placeholders(parts),
      values: args.map(value => value instanceof Date ? value.toISOString() : value ?? null),
      types: utcTypes,
    })).rows,
  };
  for (const table of Object.keys(tables)) {
    result[table[0].toLowerCase() + table.slice(1)] = repository(table, query, client);
  }
  return result;
}

export const db = { ...database(), transaction, close: () => globalThis.__nkdPool?.end() };
