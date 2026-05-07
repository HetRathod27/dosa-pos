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
    console.log('Creating test orders for merge demo...\n');
    
    // Create orders on tables 5 and 6 so we can test merge
    await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/orders', headers: {'Content-Type':'application/json'} }, { 
      table_id: 5, 
      items: [{menu_item_id:1, name:'Plain Dosa', price:60, qty:1}] 
    });
    console.log('✓ Created order on Table 5');

    await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/orders', headers: {'Content-Type':'application/json'} }, { 
      table_id: 6, 
      items: [{menu_item_id:2, name:'Masala Dosa', price:80, qty:1}] 
    });
    console.log('✓ Created order on Table 6');

    await req({ method: 'POST', host: 'localhost', port: 3000, path: '/api/orders', headers: {'Content-Type':'application/json'} }, { 
      table_id: 7, 
      items: [{menu_item_id:3, name:'Rava Dosa', price:90, qty:1}] 
    });
    console.log('✓ Created order on Table 7');

    console.log('\n📱 Now go to Waiter page and:');
    console.log('  1. Click on Table 5 (occupied)');
    console.log('  2. You will see the Merge button');
    console.log('  3. Click Merge button → select Table 6');
    console.log('  4. Tables 5 & 6 items merge into Table 5');
    console.log('  5. Bill will show both table numbers!\n');

  } catch (e) {
    console.error('Error:', e.message);
  }
})();
