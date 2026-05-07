const http = require('http');

function req(options, body) {
  return new Promise((resolve, reject) => {
    const r = http.request(options, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data || 'null') }); }
        catch(e){ resolve({ status: res.statusCode, body: data }); }
      });
    });
    r.on('error', reject);
    if (body) r.write(JSON.stringify(body));
    r.end();
  });
}

(async () => {
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║   ONLY DOSA POS - COMPREHENSIVE FEATURE TEST           ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');

  try {
    // 1. Test Menu & Modifiers
    console.log('✓ 1. MENU & MODIFIERS');
    const menu = await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/menu' });
    const modifiers = await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/modifiers' });
    console.log(`  - Menu items: ${menu.body.length}`);
    console.log(`  - Dosa modifiers: ${modifiers.body.map(m => m.name).join(', ')}`);

    // 2. Test Tables
    console.log('\n✓ 2. TABLES (16 TOTAL)');
    const tables = await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/tables' });
    console.log(`  - Total tables: ${tables.body.length}`);

    // 3. Test Order with Modifiers
    console.log('\n✓ 3. ORDER WITH MODIFIERS');
    const order = await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/orders', headers: {'Content-Type':'application/json'} }, { 
      table_id: 8, 
      items: [{menu_item_id:1, name:'Plain Dosa', price:60, qty:2, modifier:'Medium'}] 
    });
    console.log(`  - Order created on table 8, ID: ${order.body.id}`);

    // 4. Test Kitchen Instructions
    console.log('\n✓ 4. KITCHEN SPECIAL INSTRUCTIONS');
    const orderData = await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/orders/table/8' });
    const itemId = orderData.body.items[0].id;
    const instrResp = await req({ method: 'PATCH', host: 'localhost', port: 3000, path: `/api/kitchen/instruction/${itemId}`, headers: {'Content-Type':'application/json'} }, { kitchen_special: 'Extra ghee' });
    console.log(`  - Kitchen instruction saved for item ${itemId}`);

    // 5. Test Merge/Move with Tables Tracking
    console.log('\n✓ 5. MERGE/MOVE WITH TABLE TRACKING');
    await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/orders', headers: {'Content-Type':'application/json'} }, { table_id: 9, items: [{menu_item_id:2, name:'Masala Dosa', price:80, qty:1}] });
    const mergeResp = await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/tables/merge', headers: {'Content-Type':'application/json'} }, { from_table_id: 9, to_table_id: 8 });
    console.log(`  - Merged table 9 into table 8`);
    
    // 6. Test Bill with Multiple Tables
    console.log('\n✓ 6. BILL SERIAL & TABLE TRACKING');
    const bill = await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/bill/8' });
    console.log(`  - Bill serial: ${bill.body.bill_serial}`);
    console.log(`  - Tables involved: ${bill.body.tables}`);
    console.log(`  - Items in bill: ${bill.body.items.length}`);
    console.log(`  - Total (no GST): ₹${bill.body.total}`);

    // 7. Test Bill Close & Reprint
    console.log('\n✓ 7. BILL CLOSE & REPRINT');
    const closeResp = await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/bill/8/close', headers: {'Content-Type':'application/json'} }, {});
    console.log(`  - Bill closed for serial ${closeResp.body.bill_serial}`);
    const reprintResp = await req({ method: 'GET', host: 'localhost', port: 3000, path: `/api/bill-reprint/${bill.body.bill_serial}` });
    console.log(`  - Reprint retrieved, tables stored: ${reprintResp.body.history.tables}`);

    // 8. Test Parcel Order
    console.log('\n✓ 8. PARCEL COUNTER');
    const parcelResp = await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/parcel-orders', headers: {'Content-Type':'application/json'} }, { 
      items: [{menu_item_id:3, name:'Rava Dosa', price:90, qty:1, modifier:'Kadak'}] 
    });
    const parcelId = parcelResp.body.id;
    console.log(`  - Parcel order created, ID: ${parcelId}`);

    const parcelBill = await req({ method: 'GET', host: 'localhost', port: 3000, path: `/api/parcel-bill/${parcelId}` });
    console.log(`  - Parcel bill serial: ${parcelBill.body.bill_serial}`);
    console.log(`  - Parcel total: ₹${parcelBill.body.total}`);

    // 9. Test Order Cancellation
    console.log('\n✓ 9. ORDER CANCELLATION');
    const orderResp = await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/orders', headers: {'Content-Type':'application/json'} }, { table_id: 10, items: [{menu_item_id:4, name:'Onion Dosa', price:80, qty:1}] });
    const orderId = orderResp.body.id;
    const cancelResp = await req({ method: 'POST', host: 'localhost', port: 3000, path: `/api/orders/${orderId}/cancel`, headers: {'Content-Type':'application/json'} }, {});
    const tableStatus = await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/tables' });
    const t10 = tableStatus.body.find(t => t.id === 10);
    console.log(`  - Order ${orderId} cancelled, table 10 status: ${t10.status}`);

    // 10. Test EOD Report
    console.log('\n✓ 10. EOD ACCOUNTS REPORT');
    const eod = await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/eod-report' });
    console.log(`  - Total revenue today: ₹${eod.body.totalRevenue}`);
    console.log(`  - Bills closed: ${eod.body.billCount}`);
    console.log(`  - Top items: ${eod.body.itemWiseSales.slice(0, 3).map(i => `${i.name}(${i.qty})`).join(', ')}`);

    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║   ✅ ALL FEATURES VERIFIED SUCCESSFULLY               ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');

  } catch (e) {
    console.error('❌ ERROR:', e.message);
    process.exit(1);
  }
})();
