export async function migrateCardScoreScale(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", ['znam:card-score-0-2']);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at BIGINT NOT NULL
      )
    `);
    const { rows } = await client.query(
      'SELECT id FROM schema_migrations WHERE id = $1',
      ['card-score-0-2']
    );
    if (rows.length === 0) {
      await client.query(`
        UPDATE cards
           SET score = CASE
             WHEN score = 0 THEN 0
             WHEN score = 3 THEN 2
             ELSE 1
           END
      `);
      await client.query('ALTER TABLE cards DROP CONSTRAINT IF EXISTS cards_score_check');
      await client.query(
        'ALTER TABLE cards ADD CONSTRAINT cards_score_check CHECK (score >= 0 AND score <= 2)'
      );
      await client.query(
        'INSERT INTO schema_migrations (id, applied_at) VALUES ($1, $2)',
        ['card-score-0-2', Date.now()]
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
