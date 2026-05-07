const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Database setup ─────────────────────────────────────────────
const db = new Database(path.join(__dirname, 'restaurant.db'));

// Add columns for tables tracking if missing (safe on existing DBs)
try {
  db.prepare("ALTER TABLE orders ADD COLUMN tables_involved TEXT DEFAULT NULL").run();
} catch (e) {}
try {
  db.prepare("ALTER TABLE bill_history ADD COLUMN tables TEXT DEFAULT NULL").run();
} catch (e) {}

db.exec(`
  CREATE TABLE IF NOT EXISTS menu (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    category TEXT DEFAULT 'Main',
    available INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS modifiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    type TEXT DEFAULT 'dosa'  -- dosa, general
  );

  CREATE TABLE IF NOT EXISTS tables (
    id INTEGER PRIMARY KEY,
    status TEXT DEFAULT 'free'  -- free | occupied | bill_requested | parcel
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_id INTEGER,
    bill_serial INTEGER,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    status TEXT DEFAULT 'active'  -- active | billed | cancelled
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    menu_item_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    qty INTEGER DEFAULT 1,
    item_status TEXT DEFAULT 'pending',  -- pending | cooking | served
    note TEXT DEFAULT '',
    modifier TEXT DEFAULT '',
    kitchen_special TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS bill_serial (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bill_number INTEGER NOT NULL,
    month_year TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS bill_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    bill_serial INTEGER NOT NULL,
    bill_date TEXT NOT NULL,
    subtotal REAL NOT NULL,
    total REAL NOT NULL,
    payment_method TEXT DEFAULT 'cash',
    status TEXT DEFAULT 'printed'  -- printed | reprinted | closed
  );

  CREATE TABLE IF NOT EXISTS parcel_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bill_serial INTEGER,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    status TEXT DEFAULT 'active'  -- active | billed | cancelled
  );

  CREATE TABLE IF NOT EXISTS parcel_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parcel_id INTEGER NOT NULL,
    menu_item_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    qty INTEGER DEFAULT 1,
    modifier TEXT DEFAULT '',
    note TEXT DEFAULT ''
  );
`);

// Seed 16 tables if empty
const tableCount = db.prepare('SELECT COUNT(*) as c FROM tables').get().c;
if (tableCount === 0) {
  const insert = db.prepare(
    "INSERT INTO tables (id, status) VALUES (?, ?)"
  );
  
  for (let i = 1; i <= 16; i++) {
    insert.run(i, 'free');
  }
}

// Seed modifiers if empty
const modCount = db.prepare('SELECT COUNT(*) as c FROM modifiers').get().c;
if (modCount === 0) {
  const insMod = db.prepare('INSERT INTO modifiers (name, type) VALUES (?, ?)');
  insMod.run('Medium', 'dosa');
  insMod.run('Kadak', 'dosa');
  insMod.run('Soft', 'dosa');
}
// Seed default menu if empty
const menuCount = db.prepare('SELECT COUNT(*) as c FROM menu').get().c;
if (menuCount === 0) {
  const items = [
    ['Plain Dosa', 60, 'Dosa'],
    ['Masala Dosa', 80, 'Dosa'],
    ['Rava Dosa', 90, 'Dosa'],
    ['Onion Dosa', 80, 'Dosa'],
    ['Ghee Dosa', 100, 'Dosa'],
    ['Uttapam', 90, 'Dosa'],
    ['Idli (2 pcs)', 60, 'Snacks'],
    ['Vada (2 pcs)', 60, 'Snacks'],
    ['Idli Vada Combo', 100, 'Snacks'],
    ['Pongal', 80, 'Snacks'],
    ['Filter Coffee', 30, 'Drinks'],
    ['Masala Chai', 25, 'Drinks'],
    ['Lassi', 50, 'Drinks'],
    ['Buttermilk', 30, 'Drinks'],
    ['Sambar Rice', 100, 'Rice'],
    ['Curd Rice', 90, 'Rice'],
    ['Lemon Rice', 90, 'Rice'],
  ];
  const ins = db.prepare('INSERT INTO menu (name, price, category) VALUES (?, ?, ?)');
  items.forEach(i => ins.run(...i));
}

// ── Helper ─────────────────────────────────────────────────────
function getActiveOrderForTable(tableId) {
  const tableIdStr = String(tableId);
  let order = db.prepare(`SELECT * FROM orders WHERE table_id=? AND status='active' ORDER BY id DESC LIMIT 1`).get(tableId);
  if (!order) {
    const activeOrders = db.prepare(`SELECT * FROM orders WHERE status='active'`).all();
    order = activeOrders.find(o => {
      if (!o.tables_involved) return false;
      return o.tables_involved.split(',').map(x=>x.trim()).includes(tableIdStr);
    });
  }
  return order;
}

// ── Tables ─────────────────────────────────────────────────────
app.get('/api/tables', (req, res) => {
  res.json(db.prepare('SELECT * FROM tables ORDER BY id').all());
});

// ── Menu ───────────────────────────────────────────────────────
app.get('/api/menu', (req, res) => {
  res.json(db.prepare('SELECT * FROM menu ORDER BY category, name').all());
});

app.post('/api/menu', (req, res) => {
  const { name, price, category } = req.body;
  const result = db.prepare('INSERT INTO menu (name, price, category) VALUES (?, ?, ?)').run(name, price, category || 'Main');
  res.json({ id: result.lastInsertRowid, name, price, category });
});

app.patch('/api/menu/:id', (req, res) => {
  const { name, price, category, available } = req.body;
  db.prepare('UPDATE menu SET name=COALESCE(?,name), price=COALESCE(?,price), category=COALESCE(?,category), available=COALESCE(?,available) WHERE id=?')
    .run(name, price, category, available, req.params.id);
  res.json({ ok: true });
});

app.delete('/api/menu/:id', (req, res) => {
  db.prepare('DELETE FROM menu WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// ── Orders ─────────────────────────────────────────────────────
// Get active order for a table
app.get('/api/orders/table/:tableId', (req, res) => {
  const order = getActiveOrderForTable(req.params.tableId);
  if (!order) return res.json(null);
  order.items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id);
  res.json(order);
});

// Create new order
app.post('/api/orders', (req, res) => {
  const { table_id, items } = req.body;

  // Close any existing active order for this table
  const existing = getActiveOrderForTable(table_id);
  if (existing) {
    db.prepare(`UPDATE orders SET status='billed' WHERE id=?`).run(existing.id);
  }

  const order = db.prepare('INSERT INTO orders (table_id, tables_involved) VALUES (?, ?)').run(table_id, String(table_id));
  const orderId = order.lastInsertRowid;

  const insItem = db.prepare('INSERT INTO order_items (order_id, menu_item_id, name, price, qty, note) VALUES (?,?,?,?,?,?)');
  items.forEach(item => insItem.run(orderId, item.menu_item_id, item.name, item.price, item.qty || 1, item.note || ''));

  db.prepare(`UPDATE tables SET status='occupied' WHERE id=?`).run(table_id);
  res.json({ id: orderId });
});

// Add items to existing order
app.post('/api/orders/:orderId/items', (req, res) => {
  const { items } = req.body;
  const ins = db.prepare('INSERT INTO order_items (order_id, menu_item_id, name, price, qty, note) VALUES (?,?,?,?,?,?)');
  items.forEach(item => ins.run(req.params.orderId, item.menu_item_id, item.name, item.price, item.qty || 1, item.note || ''));
  res.json({ ok: true });
});

// Update item qty or remove
app.patch('/api/orders/items/:itemId', (req, res) => {
  const { qty, item_status, note } = req.body;
  if (qty === 0) {
    db.prepare('DELETE FROM order_items WHERE id=?').run(req.params.itemId);
  } else {
    db.prepare('UPDATE order_items SET qty=COALESCE(?,qty), item_status=COALESCE(?,item_status), note=COALESCE(?,note) WHERE id=?')
      .run(qty, item_status, note, req.params.itemId);
  }
  res.json({ ok: true });
});

// All active orders (for kitchen)
app.get('/api/orders/active', (req, res) => {
  const orders = db.prepare(`SELECT * FROM orders WHERE status='active' ORDER BY created_at`).all();
  orders.forEach(o => o.items = db.prepare('SELECT * FROM order_items WHERE order_id=? ORDER BY id').all(o.id));
  res.json(orders);
});

// ── Bill Serial Management ────────────────────────────────────
function getNextBillSerial() {
  const monthYear = new Date().toLocaleString('default', { month: '2-digit', year: 'numeric' });
  const existing = db.prepare('SELECT bill_number FROM bill_serial WHERE month_year=?').get(monthYear);
  
  if (existing) {
    return existing.bill_number + 1;
  } else {
    db.prepare('INSERT INTO bill_serial (bill_number, month_year) VALUES (?, ?)').run(1, monthYear);
    return 1;
  }
}

function updateBillSerial(billSerial) {
  const monthYear = new Date().toLocaleString('default', { month: '2-digit', year: 'numeric' });
  db.prepare('UPDATE bill_serial SET bill_number=? WHERE month_year=?').run(billSerial, monthYear);
}

// ── Modifiers ────────────────────────────────────────────────
app.get('/api/modifiers', (req, res) => {
  res.json(db.prepare("SELECT * FROM modifiers WHERE type='dosa'").all());
});

// ── Billing ────────────────────────────────────────────────────
app.get('/api/bill/:tableId', (req, res) => {
  const order = getActiveOrderForTable(req.params.tableId);
  if (!order) return res.status(404).json({ error: 'No active order for this table' });
  order.items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id);
  const subtotal = order.items.reduce((sum, i) => sum + i.price * i.qty, 0);
  
  // Get bill serial if exists, otherwise get next
  let billSerial = order.bill_serial;
  if (!billSerial) {
    billSerial = getNextBillSerial();
    db.prepare('UPDATE orders SET bill_serial=? WHERE id=?').run(billSerial, order.id);
    updateBillSerial(billSerial);
  }
  
  // ensure tables_involved is present
  order.tables_involved = order.tables_involved || String(order.table_id);
  res.json({ ...order, bill_serial: billSerial, subtotal, total: +subtotal.toFixed(2), tables: order.tables_involved });
});

app.post('/api/bill/:tableId/close', (req, res) => {
  const order = getActiveOrderForTable(req.params.tableId);
  if (!order) return res.status(404).json({ error: 'No active order' });
  
  const items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id);
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  
  db.prepare(`UPDATE orders SET status='billed' WHERE id=?`).run(order.id);
  // include tables involved in bill history
  const tablesInvolved = order.tables_involved || String(order.table_id);
  db.prepare(`INSERT INTO bill_history (order_id, bill_serial, bill_date, subtotal, total, tables, status) VALUES (?, ?, datetime('now','localtime'), ?, ?, ?, 'closed')`).run(order.id, order.bill_serial, subtotal, subtotal, tablesInvolved);
  
  const involvedArray = tablesInvolved.split(',').map(x=>x.trim()).filter(Boolean);
  involvedArray.forEach(tid => {
    db.prepare(`UPDATE tables SET status='free' WHERE id=?`).run(tid);
  });
  
  res.json({ ok: true, bill_serial: order.bill_serial });
});

app.get('/api/bill-reprint/:billSerial', (req, res) => {
  const history = db.prepare('SELECT * FROM bill_history WHERE bill_serial=?').get(req.params.billSerial);
  if (!history) return res.status(404).json({ error: 'Bill not found' });
  
  const order = db.prepare('SELECT * FROM orders WHERE id=?').get(history.order_id);
  const items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(history.order_id);
  
  db.prepare("UPDATE bill_history SET status='reprinted' WHERE bill_serial=?").run(req.params.billSerial);
  res.json({ order, items, history, tables: history.tables || order.tables_involved || (order && order.table_id) });
});

// ── Table Operations (Split/Merge/Move) ─────────────────────
app.post('/api/tables/merge', (req, res) => {
  const { from_table_id, to_table_id } = req.body;
  
  const destOrder = getActiveOrderForTable(to_table_id);
  if (!destOrder) return res.status(404).json({ error: 'No active order on destination table' });
  
  const sourceOrder = getActiveOrderForTable(from_table_id);
  if (sourceOrder && sourceOrder.id === destOrder.id) {
    return res.status(400).json({ error: 'Tables already merged' });
  }
  
  let srcTables = [String(from_table_id)];
  
  if (sourceOrder) {
    // Move all items from source to destination
    db.prepare('UPDATE order_items SET order_id=? WHERE order_id=?').run(destOrder.id, sourceOrder.id);
    srcTables = (sourceOrder.tables_involved || String(sourceOrder.table_id)).split(',').map(x=>x.trim()).filter(Boolean);
    // Cancel source order
    db.prepare("UPDATE orders SET status='cancelled' WHERE id=?").run(sourceOrder.id);
  }
  
  // Update destination order to record both table ids
  const destTables = (destOrder.tables_involved || String(destOrder.table_id)).split(',').map(x=>x.trim()).filter(Boolean);
  const mergedSet = Array.from(new Set([...destTables, ...srcTables]));
  db.prepare('UPDATE orders SET tables_involved=? WHERE id=?').run(mergedSet.join(','), destOrder.id);

  // Ensure all involved tables are marked occupied
  mergedSet.forEach(tid => {
    db.prepare("UPDATE tables SET status='occupied' WHERE id=?").run(tid);
  });
  
  res.json({ ok: true, message: `Table ${from_table_id} merged into Table ${to_table_id}` });
});

app.post('/api/tables/split', (req, res) => {
  const { table_id, item_ids } = req.body;  // item_ids: [1, 2, 3] to move to new bill
  
  const sourceOrder = getActiveOrderForTable(table_id);
  if (!sourceOrder) return res.status(404).json({ error: 'No active order' });
  
  // Create new order for same table (will be separate bill)
  const newOrder = db.prepare('INSERT INTO orders (table_id, tables_involved) VALUES (?, ?)').run(table_id, String(table_id));
  const newOrderId = newOrder.lastInsertRowid;
  
  // Move specified items to new order
  item_ids.forEach(id => {
    db.prepare('UPDATE order_items SET order_id=? WHERE id=?').run(newOrderId, id);
  });
  
  res.json({ ok: true, original_bill: sourceOrder.id, new_bill: newOrderId });
});

app.post('/api/tables/move', (req, res) => {
  const { from_table_id, to_table_id } = req.body;
  
  // Get active order
  const order = getActiveOrderForTable(from_table_id);
  if (!order) return res.status(404).json({ error: 'No active order' });
  
  // Check if to_table_id is free
  const toTable = db.prepare('SELECT * FROM tables WHERE id=?').get(to_table_id);
  if (!toTable) return res.status(404).json({ error: 'Table does not exist' });
  if (toTable.status !== 'free') return res.status(400).json({ error: 'Target table is not free' });
  
  // Move order
  const existingTables = (order.tables_involved || String(order.table_id)).split(',').map(x=>x.trim()).filter(Boolean);
  const updatedTables = existingTables.filter(x => x !== String(from_table_id));
  updatedTables.push(String(to_table_id));
  const dedupedTables = Array.from(new Set(updatedTables));
  
  const newTableId = (String(order.table_id) === String(from_table_id)) ? to_table_id : order.table_id;
  
  db.prepare('UPDATE orders SET table_id=?, tables_involved=? WHERE id=?').run(newTableId, dedupedTables.join(','), order.id);
  db.prepare("UPDATE tables SET status='occupied' WHERE id=?").run(to_table_id);
  db.prepare("UPDATE tables SET status='free' WHERE id=?").run(from_table_id);
  
  res.json({ ok: true, message: `Table order moved from ${from_table_id} to ${to_table_id}` });
});

// ── Order Cancellation ─────────────────────────────────────────
app.post('/api/orders/:orderId/cancel', (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.orderId);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  
  db.prepare("UPDATE orders SET status='cancelled' WHERE id=?").run(order.id);
  const tablesInvolved = (order.tables_involved || String(order.table_id)).split(',').map(x=>x.trim()).filter(Boolean);
  tablesInvolved.forEach(tid => {
    db.prepare(`UPDATE tables SET status='free' WHERE id=?`).run(tid);
  });
  
  res.json({ ok: true, message: 'Order cancelled, table freed' });
});

app.post('/api/tables/:tableId/free', (req, res) => {
  const order = getActiveOrderForTable(req.params.tableId);
  if (order) {
    db.prepare("UPDATE orders SET status='cancelled' WHERE id=?").run(order.id);
    const tablesInvolved = (order.tables_involved || String(order.table_id)).split(',').map(x=>x.trim()).filter(Boolean);
    tablesInvolved.forEach(tid => {
      db.prepare(`UPDATE tables SET status='free' WHERE id=?`).run(tid);
    });
  } else {
    db.prepare("UPDATE tables SET status='free' WHERE id=?").run(req.params.tableId);
  }
  res.json({ ok: true });
});

// ── Kitchen Special Instructions ────────────────────────────
app.patch('/api/kitchen/instruction/:itemId', (req, res) => {
  const { kitchen_special } = req.body;
  db.prepare('UPDATE order_items SET kitchen_special=? WHERE id=?').run(kitchen_special, req.params.itemId);
  res.json({ ok: true });
});

// ── EOD Accounts Report ──────────────────────────────────────
app.get('/api/eod-report', (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const bills = db.prepare(`SELECT * FROM bill_history WHERE bill_date LIKE ? AND status IN ('closed', 'reprinted')`).all(`${today}%`);
  
  let totalRevenue = 0;
  let itemMap = {};
  let paymentMap = { cash: 0, card: 0, upi: 0 };
  
  bills.forEach(bill => {
    totalRevenue += bill.total;
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(bill.order_id);
    const items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(bill.order_id);
    
    items.forEach(item => {
      itemMap[item.name] = (itemMap[item.name] || { qty: 0, amount: 0 });
      itemMap[item.name].qty += item.qty;
      itemMap[item.name].amount += item.price * item.qty;
    });
    
    paymentMap[bill.payment_method] = (paymentMap[bill.payment_method] || 0) + bill.total;
  });
  
  const tableWiseSales = db.prepare(`
    SELECT table_id, COUNT(*) as bill_count, SUM(bh.total) as total 
    FROM bill_history bh
    JOIN orders o ON bh.order_id = o.id
    WHERE bh.bill_date LIKE ? AND bh.status IN ('closed', 'reprinted')
    GROUP BY table_id
  `).all(`${today}%`);
  
  const itemList = Object.entries(itemMap).map(([name, data]) => ({ name, ...data }));
  
  res.json({
    date: today,
    totalRevenue: +totalRevenue.toFixed(2),
    billCount: bills.length,
    itemWiseSales: itemList,
    paymentWise: paymentMap,
    tableWiseSales: tableWiseSales || []
  });
});

// ── Parcel Orders ────────────────────────────────────────────
app.post('/api/parcel-orders', (req, res) => {
  const { items } = req.body;
  
  const parcelOrder = db.prepare('INSERT INTO parcel_orders (status) VALUES (?)').run('active');
  const parcelId = parcelOrder.lastInsertRowid;
  
  const insItem = db.prepare('INSERT INTO parcel_items (parcel_id, menu_item_id, name, price, qty, modifier, note) VALUES (?,?,?,?,?,?,?)');
  items.forEach(item => insItem.run(parcelId, item.menu_item_id, item.name, item.price, item.qty || 1, item.modifier || '', item.note || ''));
  
  res.json({ id: parcelId });
});

app.get('/api/parcel-orders/:parcelId', (req, res) => {
  const parcel = db.prepare('SELECT * FROM parcel_orders WHERE id=?').get(req.params.parcelId);
  if (!parcel) return res.status(404).json({ error: 'Parcel order not found' });
  parcel.items = db.prepare('SELECT * FROM parcel_items WHERE parcel_id=?').all(parcel.id);
  res.json(parcel);
});

app.get('/api/parcel-bill/:parcelId', (req, res) => {
  const parcel = db.prepare('SELECT * FROM parcel_orders WHERE id=?').get(req.params.parcelId);
  if (!parcel) return res.status(404).json({ error: 'Parcel order not found' });
  
  const items = db.prepare('SELECT * FROM parcel_items WHERE parcel_id=?').all(parcel.id);
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  
  // Get bill serial
  let billSerial = parcel.bill_serial;
  if (!billSerial) {
    billSerial = getNextBillSerial();
    db.prepare('UPDATE parcel_orders SET bill_serial=? WHERE id=?').run(billSerial, parcel.id);
    updateBillSerial(billSerial);
  }
  
  res.json({ parcel, items, bill_serial: billSerial, subtotal, total: +subtotal.toFixed(2) });
});

app.post('/api/parcel-orders/:parcelId/close', (req, res) => {
  const parcel = db.prepare('SELECT * FROM parcel_orders WHERE id=?').get(req.params.parcelId);
  if (!parcel) return res.status(404).json({ error: 'Parcel order not found' });
  
  const items = db.prepare('SELECT * FROM parcel_items WHERE parcel_id=?').all(parcel.id);
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  
  // Ensure bill_serial is set
  let billSerial = parcel.bill_serial;
  if (!billSerial) {
    billSerial = getNextBillSerial();
    db.prepare('UPDATE parcel_orders SET bill_serial=? WHERE id=?').run(billSerial, parcel.id);
    updateBillSerial(billSerial);
  }
  
  db.prepare("UPDATE parcel_orders SET status='billed' WHERE id=?").run(parcel.id);
  db.prepare(`INSERT INTO bill_history (bill_serial, bill_date, subtotal, total, tables, status) VALUES (?, datetime('now','localtime'), ?, ?, 'parcel', 'closed')`).run(billSerial, subtotal, subtotal);
  
  res.json({ ok: true, bill_serial: billSerial });
});

// ── Daily Summary ──────────────────────────────────────────────
app.get('/api/summary', (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const orders = db.prepare(`SELECT * FROM orders WHERE status='billed' AND created_at LIKE ?`).all(`${today}%`);
  let total = 0, itemMap = {};
  orders.forEach(o => {
    const items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(o.id);
    items.forEach(i => {
      total += i.price * i.qty;
      itemMap[i.name] = (itemMap[i.name] || 0) + i.qty;
    });
  });
  const topItems = Object.entries(itemMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
  res.json({ orders: orders.length, revenue: +total.toFixed(2), topItems });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🍽️  Only Dosa POS running at http://localhost:${PORT}`);
  console.log(`   Waiter  → http://localhost:${PORT}/waiter.html`);
  console.log(`   Kitchen → http://localhost:${PORT}/kitchen.html`);
  console.log(`   Counter → http://localhost:${PORT}/counter.html`);
  console.log(`   Menu Mgmt → http://localhost:${PORT}/menu.html`);
  console.log(`   Parcel  → http://localhost:${PORT}/parcel.html\n`);
});
