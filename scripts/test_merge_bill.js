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
  try {
    console.log('\n=== TEST: Merge Tables 5 & 6, Bill Should Show Both ===\n');

    console.log('1. Create order on table 5');
    await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/orders', headers: {'Content-Type':'application/json'} }, { table_id:5, items:[{menu_item_id:1,name:'Plain Dosa',price:60,qty:1}] });

    console.log('2. Create order on table 6');
    await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/orders', headers: {'Content-Type':'application/json'} }, { table_id:6, items:[{menu_item_id:2,name:'Masala Dosa',price:80,qty:1}] });

    console.log('3. Merge table 5 into table 6');
    const mergeResp = await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/tables/merge', headers: {'Content-Type':'application/json'} }, { from_table_id:5, to_table_id:6 });
    console.log('   Response:', mergeResp.body);

    console.log('4. Get bill for table 6 (merged)');
    const billResp = await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/bill/6' });
    console.log('   Bill serial:', billResp.body.bill_serial);
    console.log('   Items:', billResp.body.items.length);
    console.log('   Tables involved:', billResp.body.tables);

    console.log('5. Close bill for table 6');
    const closeResp = await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/bill/6/close', headers: {'Content-Type':'application/json'} }, {});
    console.log('   Response:', closeResp.body);

    console.log('6. Reprint bill using serial');
    const serial = billResp.body.bill_serial;
    const reprintResp = await req({ method: 'GET', host: 'localhost', port: 3000, path: `/api/bill-reprint/${serial}` });
    console.log('   Bill history.tables:', reprintResp.body.history.tables);
    console.log('   Order.table_id:', reprintResp.body.order.table_id);
    console.log('   Order.tables_involved:', reprintResp.body.order.tables_involved);

    console.log('\n✅ Test complete - check that tables field shows both "5,6" or similar\n');

  } catch (e) {
    console.error('Error', e);
  }
})();
