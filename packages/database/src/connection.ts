import type { NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import {
  accounts,
  accountsRelations,
  sessions,
  sessionsRelations,
  users,
  usersRelations,
  verifications,
} from "./auth/auth.schema";
import { categories, categoriesRelations } from "./categories/category.schema";
import { creationReceipts } from "./idempotency/creation-receipt.schema";
import {
  transactionChanges,
  transactions,
  transactionsRelations,
} from "./transactions/transaction.schema";
import {
  walletChanges,
  wallets,
  walletsRelations,
} from "./wallets/wallet.schema";

const schema = {
  accounts,
  accountsRelations,
  sessions,
  sessionsRelations,
  users,
  usersRelations,
  verifications,
  wallets,
  walletsRelations,
  walletChanges,
  categories,
  categoriesRelations,
  creationReceipts,
  transactions,
  transactionsRelations,
  transactionChanges,
};

/**
 * The database handle feature operations accept. Both the pooled client and
 * a transaction satisfy it, so tests can run operations inside a rollback.
 */
export type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>;

export interface DatabaseConnection {
  db: Database;
  /** The pool behind `db`, for raw checks that need no schema. */
  pool: Pool;
  close: () => Promise<void>;
}

export function createDatabase(connectionString: string): DatabaseConnection {
  const pool = new Pool({ connectionString });
  // An idle client loses its connection when the database restarts; the pool
  // drops it and the next query connects afresh, so log instead of exiting.
  pool.on("error", (error) => {
    console.error("Idle database client failed", error);
  });
  const db = drizzle({ client: pool, schema });
  return {
    db,
    pool,
    close: () => pool.end(),
  };
}
