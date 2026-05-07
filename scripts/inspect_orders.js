const Database = require('better-sqlite3');
const db = new Database('restaurant.db');
const rows = db.prepare('SELECT id, table_id, tables_involved, status, created_at FROM orders ORDER BY id DESC LIMIT 20').all();
console.log(rows);
