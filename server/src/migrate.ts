import { pool } from './db.js';
import { MIGRATION_SQL } from './schema.js';
await pool.query(MIGRATION_SQL);
console.log('migrated');
await pool.end();
