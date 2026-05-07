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
    console.log('Create order table 1');
    console.log(await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/orders', headers: {'Content-Type':'application/json'} }, { table_id:1, items:[{menu_item_id:1,name:'Plain Dosa',price:60,qty:1}] }));

    console.log('Create order table 2');
    console.log(await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/orders', headers: {'Content-Type':'application/json'} }, { table_id:2, items:[{menu_item_id:2,name:'Masala Dosa',price:80,qty:1}] }));

    console.log('Order table 1');
    console.log(await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/orders/table/1' }));
    console.log('Order table 2');
    console.log(await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/orders/table/2' }));

    console.log('Merge 1 -> 2');
    console.log(await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/tables/merge', headers: {'Content-Type':'application/json'} }, { from_table_id:1, to_table_id:2 }));

    console.log('Order table 2 after merge');
    console.log(await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/orders/table/2' }));

      // Fetch bill for table 2 (to assign bill_serial) and then close it
      console.log('Get bill for table 2');
      const billResp = await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/bill/2' });
      console.log(billResp);
      const serial = billResp.body && billResp.body.bill_serial;
      if (serial) {
        console.log('Closing bill for table 2');
        console.log(await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/bill/2/close', headers: {'Content-Type':'application/json'} }));
        console.log('Reprint history for serial', serial);
        console.log(await req({ method: 'GET', host: 'localhost', port: 3000, path: `/api/bill-reprint/${serial}` }));
      }

    console.log('Tables');
    console.log(await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/tables' }));

    console.log('Create order table 3');
    console.log(await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/orders', headers: {'Content-Type':'application/json'} }, { table_id:3, items:[{menu_item_id:3,name:'Rava Dosa',price:90,qty:1}] }));

    console.log('Move 3 -> 4');
    console.log(await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/tables/move', headers: {'Content-Type':'application/json'} }, { from_table_id:3, to_table_id:4 }));

    console.log('Order table 4 after move');
    console.log(await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/orders/table/4' }));

    console.log('Tables final');
    console.log(await req({ method: 'GET', host: 'localhost', port: 3000, path: '/api/tables' }));

  } catch (e) {
    console.error('Error', e);
  }
})();
