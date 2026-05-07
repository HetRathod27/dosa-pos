const db = require('better-sqlite3')('./restaurant.db');

console.log('\n=== Recent Orders (Last 10) ===');
const orders = db.prepare('SELECT id, table_id, tables_involved, status FROM orders ORDER BY id DESC LIMIT 10').all();
console.log(JSON.stringify(orders, null, 2));

console.log('\n=== Merged Orders (multiple tables) ===');
const merged = db.prepare("SELECT id, table_id, tables_involved, status FROM orders WHERE tables_involved LIKE '%,%'").all();
console.log(JSON.stringify(merged, null, 2));

console.log('\n=== Bill History (Last 10) ===');
const bills = db.prepare('SELECT id, order_id, bill_serial, tables FROM bill_history ORDER BY id DESC LIMIT 10').all();
console.log(JSON.stringify(bills, null, 2));
