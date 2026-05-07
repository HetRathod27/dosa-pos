const Database = require('better-sqlite3');
const db = new Database('restaurant.db');

console.log('Running migrations...');
try {
  db.prepare("ALTER TABLE orders ADD COLUMN tables_involved TEXT DEFAULT NULL").run();
  console.log('Added orders.tables_involved');
} catch (e) {
  console.log('orders.tables_involved exists or failed to add');
}
try {
  db.prepare("ALTER TABLE bill_history ADD COLUMN tables TEXT DEFAULT NULL").run();
  console.log('Added bill_history.tables');
} catch (e) {
  console.log('bill_history.tables exists or failed to add');
}

// Backfill orders.tables_involved
try {
  const orders = db.prepare('SELECT id, table_id, tables_involved FROM orders').all();
  const upd = db.prepare('UPDATE orders SET tables_involved=? WHERE id=?');
  orders.forEach(o => {
    if (!o.tables_involved) upd.run(String(o.table_id), o.id);
  });
  console.log('Backfilled orders.tables_involved');
} catch (e) { console.error(e); }

// Backfill bill_history.tables from orders
try {
  const histories = db.prepare('SELECT id, order_id, tables FROM bill_history').all();
  const updH = db.prepare('UPDATE bill_history SET tables=? WHERE id=?');
  histories.forEach(h => {
    if (!h.tables && h.order_id) {
      const ord = db.prepare('SELECT tables_involved FROM orders WHERE id=?').get(h.order_id);
      if (ord && ord.tables_involved) updH.run(ord.tables_involved, h.id);
    }
  });
  console.log('Backfilled bill_history.tables');
} catch (e) { console.error(e); }

console.log('Migrations complete');
