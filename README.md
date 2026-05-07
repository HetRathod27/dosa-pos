# Only Dosa POS — Setup Guide

## Requirements
- Node.js (v18+) installed on the owner's laptop

## First Time Setup

```bash
# 1. Extract this folder anywhere
# 2. Open terminal in that folder
cd dosa-pos

# 3. Install dependencies
npm install

# 4. Start the server
node server.js
```

You'll see:
```
🍽️  Only Dosa POS running at http://localhost:3000
   Waiter  → http://localhost:3000/waiter.html
   Kitchen → http://localhost:3000/kitchen.html
   Counter → http://localhost:3000/counter.html
   Menu Mgmt → http://localhost:3000/menu.html
```

## Network Setup (All Tablets)

1. Connect ALL tablets and the laptop to the SAME WiFi router
2. Find the laptop's local IP:
   - Windows: open CMD → type `ipconfig` → look for IPv4 Address (e.g. 192.168.1.5)
   - Mac/Linux: open Terminal → type `ifconfig` → look for inet address

3. On each tablet, open the browser and go to:
   - Waiter tablet:  `http://192.168.1.5:3000/waiter.html`
   - Kitchen screen: `http://192.168.1.5:3000/kitchen.html`
   - Counter tablet: `http://192.168.1.5:3000/counter.html`
   - Owner (menu):   `http://192.168.1.5:3000/menu.html`

Replace `192.168.1.5` with your actual laptop IP.

## Daily Use

1. Start laptop → open terminal → run `node server.js`
2. All tablets open their respective pages in browser
3. Works fully offline — no internet needed

## Data

All data is stored in `restaurant.db` (SQLite file in this folder).
This file is your database — back it up occasionally.

## Printing Bills

The counter page uses `window.print()`.
Works with:
- Any printer connected to the counter tablet/laptop via USB
- Bluetooth receipt printers (pair first, set as default printer)
- For thermal receipt printers: set paper size to 80mm in printer settings
