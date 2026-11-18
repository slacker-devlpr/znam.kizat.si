import assert from 'node:assert/strict';
import test from 'node:test';
import { migrateCardScoreScale } from './migrations.js';

test('card score migration remaps legacy scores once and tightens the database constraint', async () => {
  const queries = [];
  let migrationApplied = false;
  const client = {
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      queries.push(normalized);
      if (normalized === 'SELECT id FROM schema_migrations WHERE id = $1') {
        return { rows: migrationApplied ? [{ id: params[0] }] : [] };
      }
      if (normalized.startsWith('INSERT INTO schema_migrations')) migrationApplied = true;
      return { rows: [] };
    },
    release() {},
  };
  const pool = { connect: async () => client };

  await migrateCardScoreScale(pool);
  const updateIndex = queries.findIndex((query) => query.startsWith('UPDATE cards'));
  const dropIndex = queries.findIndex((query) => query.startsWith('ALTER TABLE cards DROP'));
  const addIndex = queries.findIndex((query) => query.startsWith('ALTER TABLE cards ADD'));
  const insertIndex = queries.findIndex((query) => query.startsWith('INSERT INTO schema_migrations'));

  assert.match(queries[updateIndex], /WHEN score = 0 THEN 0 WHEN score = 3 THEN 2 ELSE 1/);
  assert.ok(updateIndex < dropIndex && dropIndex < addIndex && addIndex < insertIndex);
  assert.match(queries[addIndex], /score >= 0 AND score <= 2/);

  queries.length = 0;
  await migrateCardScoreScale(pool);
  assert.equal(queries.some((query) => query.startsWith('UPDATE cards')), false);
  assert.equal(queries.at(-1), 'COMMIT');
});
