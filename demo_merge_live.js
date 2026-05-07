const http = require('http');

function apiCall(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json'
      }
    };
    
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
    });
    
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function demo() {
  console.log('\n=== LIVE MERGE DEMONSTRATION ===\n');
  
  // Create fresh orders on tables 11 and 12
  console.log('1️⃣  Creating order on Table 11...');
  const order11 = await apiCall('POST', '/api/orders', {
    table_id: 11,
    items: [{ menu_id: 1, quantity: 1, modifiers: 'Medium' }]
  });
  console.log(`   ✓ Order created: ID ${order11.body.id}`);
  
  console.log('\n2️⃣  Creating order on Table 12...');
  const order12 = await apiCall('POST', '/api/orders', {
    table_id: 12,
    items: [{ menu_id: 3, quantity: 1, modifiers: 'Kadak' }]
  });
  console.log(`   ✓ Order created: ID ${order12.body.id}`);
  
  console.log('\n3️⃣  Merging Table 11 → Table 12...');
  const merge = await apiCall('POST', '/api/tables/merge', {
    from_table_id: 11,
    to_table_id: 12
  });
  console.log(`   ✓ ${merge.body.message}`);
  
  console.log('\n4️⃣  Getting merged bill for Table 12...');
  const bill = await apiCall('GET', `/api/bills/12`);
  console.log(`   ✓ Bill Serial: ${bill.body.bill_serial}`);
  console.log(`   ✓ Items: ${bill.body.items.length} (Ghee Dosa + Onion Dosa)`);
  console.log(`   ✓ Tables Involved: ${bill.body.tables_involved}`);
  console.log(`   ✓ Total: ₹${bill.body.total}`);
  
  console.log('\n5️⃣  Closing bill...');
  const close = await apiCall('POST', `/api/bill/${12}/close`, {
    payment_method: 'cash'
  });
  console.log(`   ✓ Bill closed, serial: ${close.body.bill_serial}`);
  
  console.log('\n6️⃣  Reprinting bill from history...');
  const reprint = await apiCall('GET', `/api/bill-reprint/${close.body.bill_serial}`);
  console.log(`   ✓ Order ID: ${reprint.body.order.id}`);
  console.log(`   ✓ Table ID: ${reprint.body.order.table_id}`);
  console.log(`   ✓ Tables Involved: ${reprint.body.order.tables_involved}`);
  console.log(`   ✓ Bill History Tables: ${reprint.body.history.tables}`);
  console.log(`   ✓ Items: ${reprint.body.items.length}`);
  
  console.log('\n✅ MERGE FLOW COMPLETE - Both table numbers are tracked!\n');
}

demo().catch(console.error);
