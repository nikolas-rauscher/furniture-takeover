import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adminMigration,
  applyMigrations,
  buyer,
  marketplace,
  pickupMigration,
  reviewMigration,
} from "./supabase-fixture.ts";

type Budget = { allowed: boolean; limit: number; remaining: number };

test("the higher limits apply to both allowances and are still enforced", async () => {
  const { db } = await marketplace();
  try {
    await db.exec("reset role");
    await applyMigrations(db, [
      pickupMigration,
      adminMigration,
      reviewMigration,
      "202612030001_higher_ai_limits.sql",
    ]);
    await db.exec("set role service_role");
    const spend = async (kind: string, times: number) =>
      (
        await db.query<{ budget: Budget }>(
          "select public.ai_quota_spend($1,$2,true) as budget from generate_series(1,$3)",
          [buyer, kind, times],
        )
      ).rows.at(-1)!.budget;
    assert.deepEqual(
      { ...(await spend("marketplace", 150)), resetAt: undefined },
      { allowed: true, limit: 150, remaining: 0, resetAt: undefined },
    );
    assert.equal((await spend("marketplace", 1)).allowed, false);
    const thread = await spend("thread", 400);
    assert.equal(thread.limit, 400);
    assert.equal(thread.remaining, 0);
    assert.equal((await spend("thread", 1)).allowed, false);
  } finally {
    await db.close();
  }
});
