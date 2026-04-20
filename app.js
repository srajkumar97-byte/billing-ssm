/* ═══════════════════════════════════════════════
   VoltRide E-Bike Billing Portal — App v2
   Multi-shop, P&L, Expenses, Customer Types,
   Vehicle Info, Staff Restrictions
   ═══════════════════════════════════════════════ */

// ─── DEFAULTS ───
const DEFAULT_PRODUCTS = [
    { id:'P001', name:'VoltRide Pro 5000', category:'E-Bike', price:85000, costPrice:68000, stock:5 },
    { id:'P002', name:'VoltRide City Cruiser', category:'E-Bike', price:62000, costPrice:49000, stock:8 },
    { id:'P003', name:'VoltRide Sport X', category:'E-Bike', price:110000, costPrice:88000, stock:3 },
    { id:'P004', name:'VoltRide Mini Fold', category:'E-Bike', price:48000, costPrice:38000, stock:12 },
    { id:'P005', name:'Lithium Battery 48V 20Ah', category:'Battery', price:18000, costPrice:14000, stock:15 },
    { id:'P006', name:'Lithium Battery 60V 30Ah', category:'Battery', price:26000, costPrice:20000, stock:10 },
    { id:'P007', name:'Fast Charger 5A', category:'Charger', price:3500, costPrice:2500, stock:20 },
    { id:'P008', name:'Standard Charger 3A', category:'Charger', price:2000, costPrice:1400, stock:25 },
    { id:'P009', name:'Full Body Kit', category:'Parts', price:8500, costPrice:6000, stock:6 },
    { id:'P010', name:'Hub Motor 1000W', category:'Parts', price:12000, costPrice:9000, stock:8 },
    { id:'P011', name:'Controller 48V-60V', category:'Parts', price:4500, costPrice:3200, stock:14 },
    { id:'P012', name:'LED Headlamp Assembly', category:'Parts', price:1800, costPrice:1200, stock:18 },
    { id:'P013', name:'Disc Brake Set', category:'Parts', price:2200, costPrice:1500, stock:20 },
    { id:'P014', name:'General Checkup', category:'Service', price:500, costPrice:0, stock:999 },
    { id:'P015', name:'Battery Replacement', category:'Service', price:1500, costPrice:0, stock:999 },
    { id:'P016', name:'Motor Repair', category:'Service', price:2500, costPrice:0, stock:999 },
];

function getStore() {
    const raw = localStorage.getItem('voltride_data_v2');
    if (raw) return JSON.parse(raw);
    const store = {
        owner: { phone: '9999999999', password: 'owner@123' },
        shops: [{ id: 'S1', name: 'Main Shop', address: '', phone: '' }],
        staff: [],
        customers: [],
        products: JSON.parse(JSON.stringify(DEFAULT_PRODUCTS)),
        bills: [],
        expenses: [],
        businessInfo: { name: 'VoltRide E-Bikes', phone: '', address: '' },
        billCounter: 1000
    };
    saveStore(store);
    return store;
}

function saveStore(s) {
    localStorage.setItem('voltride_data_v2', JSON.stringify(s));
    saveToCloud();
}

let store = getStore();
let currentUser = null; // { name, phone, role, shopId }
let itemIndex = 1;
let revenueView = 'daily';

// Cloud sync state
let db = null;
let cloudSyncEnabled = false;
let saveCloudTimer = null;

// ═══════════════════════════════════════════════
//  AUTH
// ═══════════════════════════════════════════════
const loginScreen = document.getElementById('loginScreen');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const appEl = document.getElementById('app');

(function checkSession() {
    const s = sessionStorage.getItem('voltride_session_v2');
    if (s) { currentUser = JSON.parse(s); showApp(); }
})();

loginForm.addEventListener('submit', e => {
    e.preventDefault();
    const phone = document.getElementById('loginPhone').value.trim();
    const pw = document.getElementById('loginPassword').value;

    if (phone === store.owner.phone && pw === store.owner.password) {
        currentUser = { name: 'Owner', phone, role: 'owner', shopId: null };
    } else {
        const staff = store.staff.find(s => s.phone === phone && s.password === pw);
        if (staff) {
            currentUser = { name: staff.name, phone, role: 'staff', shopId: staff.shopId };
        } else {
            loginError.hidden = false;
            document.getElementById('loginPassword').value = '';
            return;
        }
    }
    sessionStorage.setItem('voltride_session_v2', JSON.stringify(currentUser));
    loginError.hidden = true;
    showApp();
});

document.getElementById('togglePw').addEventListener('click', () => {
    const f = document.getElementById('loginPassword');
    f.type = f.type === 'password' ? 'text' : 'password';
});

function showApp() {
    loginScreen.classList.add('hidden');
    appEl.hidden = false;
    document.getElementById('userName').textContent = currentUser.name;
    document.getElementById('userRole').textContent = currentUser.role;
    document.getElementById('userAvatar').textContent = currentUser.name[0].toUpperCase();

    const isOwner = currentUser.role === 'owner';
    document.querySelectorAll('.owner-only').forEach(el => {
        el.classList.toggle('visible', isOwner);
    });
    document.querySelectorAll('.owner-filter').forEach(el => {
        el.classList.toggle('visible', isOwner);
    });

    if (!isOwner) {
        const shop = store.shops.find(s => s.id === currentUser.shopId);
        document.getElementById('shopNameTag').textContent = shop ? shop.name : 'Staff';
    } else {
        document.getElementById('shopNameTag').textContent = 'Billing Portal';
    }

    refreshAll();
    startClock();
    initFirebaseSync();
}

document.getElementById('btnLogout').addEventListener('click', () => {
    sessionStorage.removeItem('voltride_session_v2');
    currentUser = null;
    loginScreen.classList.remove('hidden');
    appEl.hidden = true;
    document.getElementById('loginPhone').value = '';
    document.getElementById('loginPassword').value = '';
});

// ═══════════════════════════════════════════════
//  NAVIGATION
// ═══════════════════════════════════════════════
const navItems = document.querySelectorAll('.nav-item');
const pages = document.querySelectorAll('.page');
const pageTitle = document.getElementById('pageTitle');
const pageTitles = { dashboard:'Dashboard', newBill:'New Bill', bills:'All Bills', customers:'Customers', inventory:'Inventory', expenses:'Shop Expenses', revenue:'Revenue & P/L', settings:'Settings' };

navItems.forEach(btn => btn.addEventListener('click', () => navigateTo(btn.dataset.page)));

function navigateTo(page) {
    const isOwner = currentUser?.role === 'owner';
    if (['settings','inventory','revenue'].includes(page) && !isOwner) return;

    navItems.forEach(b => b.classList.remove('active'));
    const nav = document.querySelector(`[data-page="${page}"]`);
    if (nav) nav.classList.add('active');
    pages.forEach(p => p.classList.remove('active'));
    const id = 'page' + page.charAt(0).toUpperCase() + page.slice(1);
    const el = document.getElementById(id);
    if (el) { el.classList.add('active'); el.style.animation = 'none'; el.offsetHeight; el.style.animation = ''; }
    pageTitle.textContent = pageTitles[page] || page;
    document.getElementById('sidebar').classList.remove('open');

    if (page === 'revenue') refreshRevenuePage();
}

document.getElementById('menuToggle').addEventListener('click', () => document.getElementById('sidebar').classList.toggle('open'));

// ─── CLOCK ───
function startClock() {
    const tick = () => {
        document.getElementById('clock').textContent = new Date().toLocaleString('en-IN', { weekday:'short', day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:true });
    };
    tick(); setInterval(tick, 1000);
}

// ─── TOAST ───
function showToast(msg, type='info') {
    const c = document.getElementById('toastContainer');
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    const icons = { success:'✓', error:'✕', info:'ℹ' };
    t.innerHTML = `<span>${icons[type]||'ℹ'}</span> ${msg}`;
    c.appendChild(t);
    setTimeout(() => t.remove(), 3000);
}

// ─── MODAL ───
function openModal(title, html) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = html;
    document.getElementById('modalOverlay').hidden = false;
}
function closeModal() { document.getElementById('modalOverlay').hidden = true; }
document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalOverlay').addEventListener('click', e => { if (e.target.id==='modalOverlay') closeModal(); });

// ─── HELPERS ───
function fmt(n) { return '₹' + Number(n||0).toLocaleString('en-IN'); }
function fmtDate(d) { return new Date(d).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}); }
function genBillNo() { store.billCounter++; saveStore(store); return 'VR-' + store.billCounter; }
function today() { return new Date().toISOString().slice(0,10); }
function thisMonth() { return new Date().toISOString().slice(0,7); }

// ═══════════════════════════════════════════════
//  DASHBOARD
// ═══════════════════════════════════════════════
function refreshDashboard() {
    const isOwner = currentUser.role === 'owner';
    const bills = store.bills;
    const todayStr = today();
    const monthStr = thisMonth();

    const todayBills = bills.filter(b => b.date === todayStr);
    const monthBills = bills.filter(b => b.date.startsWith(monthStr));

    const todayRevenue = todayBills.reduce((s,b) => s + (b.status!=='unpaid'? b.grandTotal:0), 0);
    const monthRevenue = monthBills.reduce((s,b) => s + (b.status!=='unpaid'? b.grandTotal:0), 0);
    const totalPending = bills.reduce((s,b) => s + (b.status==='unpaid'?b.grandTotal:(b.status==='partial'?b.grandTotal*0.5:0)), 0);

    let statsHtml = '';
    if (isOwner) {
        statsHtml += statCard('Today Revenue', fmt(todayRevenue), 'green', dollarIcon);
        statsHtml += statCard('Monthly Revenue', fmt(monthRevenue), 'indigo', dollarIcon);
        statsHtml += statCard('Pending Amount', fmt(totalPending), 'amber', clockIcon);
    }
    statsHtml += statCard('Today Bills', todayBills.length, 'cyan', billIcon);
    statsHtml += statCard('Total Bills', bills.length, 'indigo', billIcon);
    statsHtml += statCard('Customers', store.customers.length, 'purple', userIcon);

    document.getElementById('dashboardStats').innerHTML = statsHtml;

    // Recent bills
    const recent = bills.slice(-5).reverse();
    const c = document.getElementById('recentBillsList');
    if (!recent.length) { c.innerHTML = '<p class="empty-state">No bills yet. Create your first bill!</p>'; return; }
    c.innerHTML = `<table><thead><tr><th>Bill #</th><th>Customer</th><th>Vehicle</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead><tbody>${recent.map(b=>`<tr><td><strong>${b.billNo}</strong></td><td>${b.customerName}</td><td>${b.vehicleName||'—'}</td><td>${fmt(b.grandTotal)}</td><td><span class="badge badge-${b.status}">${b.status}</span></td><td>${fmtDate(b.date)}</td></tr>`).join('')}</tbody></table>`;
}

const dollarIcon='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>';
const billIcon='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
const userIcon='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>';
const clockIcon='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';

function statCard(label,value,color,icon) {
    return `<div class="stat-card"><div class="stat-icon ${color}">${icon}</div><div class="stat-info"><span class="stat-label">${label}</span><span class="stat-value">${value}</span></div></div>`;
}

// ═══════════════════════════════════════════════
//  NEW BILL
// ═══════════════════════════════════════════════
function populateCustomerDropdown() {
    const sel = document.getElementById('billCustomer');
    sel.innerHTML = '<option value="">Select customer</option>';
    store.customers.forEach(c => {
        const tag = c.type ? ` [${c.type}]` : '';
        sel.innerHTML += `<option value="${c.id}">${c.name}${tag} — ${c.phone||'N/A'}</option>`;
    });
}

// When customer is selected, auto-fill vehicle info
document.getElementById('billCustomer').addEventListener('change', function() {
    const cust = store.customers.find(c => c.id === this.value);
    if (cust) {
        document.getElementById('billVehicleName').value = cust.vehicleName || '';
        document.getElementById('billChassisNo').value = cust.chassisNo || '';
    } else {
        document.getElementById('billVehicleName').value = '';
        document.getElementById('billChassisNo').value = '';
    }
});

function populateItemDropdowns() {
    document.querySelectorAll('.item-select').forEach(sel => {
        const cur = sel.value;
        sel.innerHTML = '<option value="">Choose item...</option>';
        store.products.forEach(p => {
            sel.innerHTML += `<option value="${p.id}">${p.name} — ${fmt(p.price)} (Stk:${p.stock})</option>`;
        });
        sel.value = cur;
    });
}

function toggleItemSource(selectEl) {
    const row = selectEl.closest('.item-row');
    const isManual = selectEl.value === 'manual';
    row.querySelector('.stock-field').style.display = isManual ? 'none' : '';
    row.querySelector('.manual-field').style.display = isManual ? '' : 'none';
    if (isManual) row.querySelector('.item-manual-name').focus();
}

function fillItemPrice(selectEl) {
    const row = selectEl.closest('.item-row');
    const prod = store.products.find(p => p.id === selectEl.value);
    if (prod) {
        row.querySelector('.price').value = prod.price;
        calcLineTotal(row.querySelector('.price'));
    }
}

function calcLineTotal(input) {
    const row = input.closest('.item-row');
    const qty = parseFloat(row.querySelector('.qty').value)||0;
    const price = parseFloat(row.querySelector('.price').value)||0;
    row.querySelector('.line-total').textContent = fmt(qty*price);
    updateBillTotal();
}

function updateBillTotal() {
    let sub = 0;
    document.querySelectorAll('.item-row').forEach(row => {
        sub += (parseFloat(row.querySelector('.qty').value)||0) * (parseFloat(row.querySelector('.price').value)||0);
    });
    const disc = parseFloat(document.getElementById('discountInput').value)||0;
    const grand = Math.max(0, sub - disc);
    document.getElementById('subtotal').textContent = fmt(sub);
    document.getElementById('grandTotal').textContent = fmt(grand);
}

function createItemRow() {
    const row = document.createElement('div');
    row.className = 'item-row';
    row.dataset.index = itemIndex++;
    row.innerHTML = `
        <div class="input-group item-source"><label>Source</label><select class="item-source-select" onchange="toggleItemSource(this)"><option value="stock">From Stock</option><option value="manual">Manual Entry</option></select></div>
        <div class="input-group item-desc stock-field"><label>Select Item</label><select class="item-select" onchange="fillItemPrice(this)"><option value="">Choose item...</option></select></div>
        <div class="input-group item-manual-desc manual-field" style="display:none"><label>Item Name</label><input type="text" class="item-manual-name" placeholder="Type item name"></div>
        <div class="input-group item-qty"><label>Qty</label><input type="number" class="qty" value="1" min="1" oninput="calcLineTotal(this)"></div>
        <div class="input-group item-price"><label>Price (₹)</label><input type="number" class="price" value="0" min="0" oninput="calcLineTotal(this)"></div>
        <div class="input-group item-total"><label>Total</label><span class="line-total">₹0</span></div>
        <button type="button" class="btn-remove-item" onclick="removeItem(this)">×</button>`;
    document.getElementById('billItems').appendChild(row);
    populateItemDropdowns();
}

document.getElementById('btnAddItem').addEventListener('click', createItemRow);

function removeItem(btn) {
    if (document.querySelectorAll('.item-row').length <= 1) { showToast('At least one item required','error'); return; }
    btn.closest('.item-row').remove();
    updateBillTotal();
}

document.getElementById('billDate').valueAsDate = new Date();

document.getElementById('billForm').addEventListener('submit', e => { e.preventDefault(); saveBill(false); });
document.getElementById('btnSaveAndPrint').addEventListener('click', () => saveBill(true));

function saveBill(print) {
    const custId = document.getElementById('billCustomer').value;
    if (!custId) { showToast('Please select a customer','error'); return; }
    const cust = store.customers.find(c => c.id === custId);
    const items = [];
    let valid = true;

    document.querySelectorAll('.item-row').forEach(row => {
        const source = row.querySelector('.item-source-select').value;
        let desc = '';
        let productId = null;
        if (source === 'manual') {
            desc = row.querySelector('.item-manual-name').value.trim();
        } else {
            const selVal = row.querySelector('.item-select').value;
            if (selVal) { const p = store.products.find(x=>x.id===selVal); desc = p?p.name:''; productId = selVal; }
        }
        const qty = parseFloat(row.querySelector('.qty').value)||0;
        const price = parseFloat(row.querySelector('.price').value)||0;
        if (!desc||qty<=0||price<=0) valid = false;
        items.push({ description:desc, qty, price, total:qty*price, productId, source });
    });

    if (!valid||!items.length) { showToast('Fill all item details','error'); return; }

    const sub = items.reduce((s,i)=>s+i.total,0);
    const disc = parseFloat(document.getElementById('discountInput').value)||0;
    const grand = Math.max(0, sub - disc);
    const costPrice = parseFloat(document.getElementById('billCostPrice').value)||0;

    const bill = {
        id: Date.now().toString(),
        billNo: genBillNo(),
        customerId: cust.id,
        customerName: cust.name,
        customerPhone: cust.phone,
        customerType: cust.type,
        vehicleName: document.getElementById('billVehicleName').value.trim(),
        chassisNo: document.getElementById('billChassisNo').value.trim(),
        date: document.getElementById('billDate').value,
        items, subtotal: sub, discount: disc, grandTotal: grand,
        costPrice,
        status: document.getElementById('paymentStatus').value,
        paymentMethod: document.getElementById('paymentMethod').value,
        notes: document.getElementById('billNotes').value.trim(),
        createdBy: currentUser.name,
        shopId: currentUser.shopId || store.shops[0]?.id,
        createdAt: new Date().toISOString()
    };

    store.bills.push(bill);
    saveStore(store);
    showToast(`Bill ${bill.billNo} created!`, 'success');
    refreshAll();
    if (print) printBill(bill);
    resetBillForm();
}

function resetBillForm() {
    document.getElementById('billForm').reset();
    document.getElementById('billDate').valueAsDate = new Date();
    const c = document.getElementById('billItems');
    c.querySelectorAll('.item-row').forEach((r,i) => { if(i>0) r.remove(); });
    const first = c.querySelector('.item-row');
    if (first) {
        first.querySelector('.item-source-select').value = 'stock';
        first.querySelector('.stock-field').style.display = '';
        first.querySelector('.manual-field').style.display = 'none';
        first.querySelector('.item-select').value = '';
        first.querySelector('.item-manual-name').value = '';
        first.querySelector('.qty').value = 1;
        first.querySelector('.price').value = 0;
        first.querySelector('.line-total').textContent = '₹0';
    }
    updateBillTotal();
}

// ═══════════════════════════════════════════════
//  ALL BILLS
// ═══════════════════════════════════════════════
function refreshBillsList() {
    const search = (document.getElementById('billSearch')?.value||'').toLowerCase();
    const sf = document.getElementById('billStatusFilter')?.value||'all';
    const shopF = document.getElementById('billShopFilter')?.value||'all';
    let list = [...store.bills].reverse();
    if (search) list = list.filter(b => b.billNo.toLowerCase().includes(search) || b.customerName.toLowerCase().includes(search) || (b.vehicleName||'').toLowerCase().includes(search) || (b.chassisNo||'').toLowerCase().includes(search));
    if (sf!=='all') list = list.filter(b => b.status===sf);
    if (shopF!=='all') list = list.filter(b => b.shopId===shopF);

    const shopCol = currentUser?.role === 'owner' ? '<th>Shop</th>' : '';
    const c = document.getElementById('allBillsList');
    if (!list.length) { c.innerHTML = '<p class="empty-state">No bills found.</p>'; return; }
    c.innerHTML = `<table><thead><tr><th>Bill #</th><th>Customer</th><th>Vehicle</th><th>Chassis</th>${shopCol}<th>Date</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>${list.map(b=>{
        const shopName = store.shops.find(s=>s.id===b.shopId)?.name || '—';
        const shopTd = currentUser?.role === 'owner' ? `<td>${shopName}</td>` : '';
        return `<tr><td><strong>${b.billNo}</strong></td><td>${b.customerName}</td><td>${b.vehicleName||'—'}</td><td>${b.chassisNo||'—'}</td>${shopTd}<td>${fmtDate(b.date)}</td><td>${fmt(b.grandTotal)}</td><td><span class="badge badge-${b.status}">${b.status}</span></td><td><button class="btn-icon" onclick="viewBill('${b.id}')" title="View"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg></button> <button class="btn-icon" onclick="printBillById('${b.id}')" title="Print"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg></button> <button class="btn-icon danger" onclick="deleteBill('${b.id}')" title="Delete"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button></td></tr>`;
    }).join('')}</tbody></table>`;
}

document.getElementById('billSearch')?.addEventListener('input', refreshBillsList);
document.getElementById('billStatusFilter')?.addEventListener('change', refreshBillsList);
document.getElementById('billShopFilter')?.addEventListener('change', refreshBillsList);

function viewBill(id) {
    const b = store.bills.find(x=>x.id===id);
    if (!b) return;
    openModal(`Bill ${b.billNo}`, `
        <div style="font-size:14px;">
            <p><strong>Customer:</strong> ${b.customerName} (${b.customerPhone||'—'}) <span class="badge badge-${b.customerType||'walkin'}">${b.customerType||'walkin'}</span></p>
            <p><strong>Vehicle:</strong> ${b.vehicleName||'—'} &nbsp;|&nbsp; <strong>Chassis:</strong> ${b.chassisNo||'—'}</p>
            <p><strong>Date:</strong> ${fmtDate(b.date)} &nbsp;|&nbsp; <strong>Status:</strong> <span class="badge badge-${b.status}">${b.status}</span> &nbsp;|&nbsp; <strong>Payment:</strong> ${b.paymentMethod.toUpperCase()}</p>
            ${b.notes?`<p><strong>Notes:</strong> ${b.notes}</p>`:''}
            <table style="margin-top:14px"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>${b.items.map(i=>`<tr><td>${i.description}${i.source==='manual'?' <em style="color:var(--accent-amber)">(manual)</em>':''}</td><td>${i.qty}</td><td>${fmt(i.price)}</td><td>${fmt(i.total)}</td></tr>`).join('')}</tbody></table>
            <div style="margin-top:14px;text-align:right">
                <p>Subtotal: ${fmt(b.subtotal)}</p>
                ${b.discount>0?`<p>Discount: -${fmt(b.discount)}</p>`:''}
                <p style="font-size:18px;font-weight:700;color:var(--accent-emerald);margin-top:8px">Grand Total: ${fmt(b.grandTotal)}</p>
            </div>
            <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn-primary btn-sm" onclick="printBillById('${b.id}');closeModal();">🖨 Print</button>
                <select id="modalStatusChange" style="padding:6px 10px;background:var(--bg-input);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);font-family:inherit;font-size:13px">
                    <option value="paid" ${b.status==='paid'?'selected':''}>Paid</option><option value="partial" ${b.status==='partial'?'selected':''}>Partial</option><option value="unpaid" ${b.status==='unpaid'?'selected':''}>Unpaid</option>
                </select>
                <button class="btn-sm" style="padding:6px 14px;background:rgba(99,102,241,.08);border:1px solid rgba(99,102,241,.15);border-radius:6px;color:var(--accent-indigo);font-family:inherit;font-weight:500;cursor:pointer" onclick="updateBillStatus('${b.id}')">Update Status</button>
            </div>
        </div>
    `);
}

function updateBillStatus(id) {
    const b = store.bills.find(x=>x.id===id);
    if (!b) return;
    b.status = document.getElementById('modalStatusChange').value;
    saveStore(store);
    showToast(`Bill ${b.billNo} updated to ${b.status}`, 'success');
    closeModal(); refreshAll();
}

function deleteBill(id) {
    if (!confirm('Delete this bill?')) return;
    store.bills = store.bills.filter(b=>b.id!==id);
    saveStore(store); showToast('Bill deleted','info'); refreshAll();
}

function printBillById(id) { const b = store.bills.find(x=>x.id===id); if(b) printBill(b); }

function printBill(bill) {
    const biz = store.businessInfo;
    document.getElementById('printArea').innerHTML = `
        <h2>${biz.name||'VoltRide E-Bikes'}</h2>
        <p class="print-subtitle">${biz.address||''} ${biz.phone?'| Ph: '+biz.phone:''}</p><hr>
        <p><strong>Bill No:</strong> ${bill.billNo} &nbsp;&nbsp; <strong>Date:</strong> ${fmtDate(bill.date)}</p>
        <p><strong>Customer:</strong> ${bill.customerName} ${bill.customerPhone?'('+bill.customerPhone+')':''}</p>
        <p><strong>Vehicle:</strong> ${bill.vehicleName||'—'} &nbsp;&nbsp; <strong>Chassis No:</strong> ${bill.chassisNo||'—'}</p>
        <table><thead><tr><th>#</th><th>Description</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>${bill.items.map((it,i)=>`<tr><td>${i+1}</td><td>${it.description}</td><td>${it.qty}</td><td>${fmt(it.price)}</td><td>${fmt(it.total)}</td></tr>`).join('')}</tbody></table>
        <div style="text-align:right;margin-top:10px"><p>Subtotal: ${fmt(bill.subtotal)}</p>${bill.discount>0?`<p>Discount: -${fmt(bill.discount)}</p>`:''}</div>
        <p class="print-total">Grand Total: ${fmt(bill.grandTotal)}</p>
        <p style="margin-top:8px"><strong>Status:</strong> ${bill.status.toUpperCase()} | <strong>Payment:</strong> ${bill.paymentMethod.toUpperCase()}</p>
        ${bill.notes?`<p><strong>Notes:</strong> ${bill.notes}</p>`:''}
        <p class="print-footer">Thank you for choosing ${biz.name||'VoltRide E-Bikes'}! 🛵⚡</p>`;
    setTimeout(() => window.print(), 200);
}

// ═══════════════════════════════════════════════
//  CUSTOMERS — Walk-in / Vehicle / Spare
// ═══════════════════════════════════════════════
function refreshCustomersList() {
    const typeFilter = document.getElementById('customerTypeFilter')?.value||'all';
    let list = store.customers;
    if (typeFilter!=='all') list = list.filter(c => c.type===typeFilter);

    const c = document.getElementById('customersList');
    if (!list.length) { c.innerHTML = '<p class="empty-state">No customers found.</p>'; return; }
    c.innerHTML = `<table><thead><tr><th>Name</th><th>Type</th><th>Phone</th><th>Vehicle</th><th>Chassis</th><th>Note</th><th>Bills</th><th>Actions</th></tr></thead><tbody>${list.map(cu=>{
        const bc = store.bills.filter(b=>b.customerId===cu.id).length;
        return `<tr><td><strong>${cu.name}</strong></td><td><span class="badge badge-${cu.type}">${cu.type}</span></td><td>${cu.phone||'—'}</td><td>${cu.vehicleName||'—'}</td><td>${cu.chassisNo||'—'}</td><td style="max-width:150px;overflow:hidden;text-overflow:ellipsis">${cu.note||'—'}</td><td>${bc}</td><td><button class="btn-icon" onclick="editCustomer('${cu.id}')" title="Edit"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button> <button class="btn-icon danger" onclick="deleteCustomer('${cu.id}')" title="Delete"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button></td></tr>`;
    }).join('')}</tbody></table>`;
}

document.getElementById('customerTypeFilter')?.addEventListener('change', refreshCustomersList);

document.getElementById('btnAddCustomer').addEventListener('click', () => {
    openModal('Add Customer', `
        <form id="custForm" autocomplete="off">
            <div class="form-row"><div class="input-group"><label for="custName">Name *</label><input type="text" id="custName" required placeholder="Customer name"></div><div class="input-group"><label for="custType">Type *</label><select id="custType"><option value="walkin">Walk-in</option><option value="vehicle">Vehicle</option><option value="spare">Spare</option></select></div></div>
            <div class="input-group"><label for="custPhone">Phone</label><input type="tel" id="custPhone" placeholder="Phone number"></div>
            <div class="form-row"><div class="input-group"><label for="custVehicle">Vehicle Name</label><input type="text" id="custVehicle" placeholder="e.g. VoltRide Pro 5000"></div><div class="input-group"><label for="custChassis">Chassis Number</label><input type="text" id="custChassis" placeholder="Chassis number"></div></div>
            <div class="input-group"><label for="custEmail">Email</label><input type="email" id="custEmail" placeholder="email@example.com"></div>
            <div class="input-group"><label for="custAddress">Address</label><textarea id="custAddress" rows="2" placeholder="Address"></textarea></div>
            <div class="input-group"><label for="custNote">Note</label><textarea id="custNote" rows="2" placeholder="Small note about this customer..."></textarea></div>
            <div class="form-actions"><button type="submit" class="btn-primary">Save Customer</button></div>
        </form>
    `);
    setTimeout(() => {
        document.getElementById('custForm').addEventListener('submit', e => {
            e.preventDefault();
            store.customers.push({
                id:'C'+Date.now(),
                name:document.getElementById('custName').value.trim(),
                type:document.getElementById('custType').value,
                phone:document.getElementById('custPhone').value.trim(),
                vehicleName:document.getElementById('custVehicle').value.trim(),
                chassisNo:document.getElementById('custChassis').value.trim(),
                email:document.getElementById('custEmail').value.trim(),
                address:document.getElementById('custAddress').value.trim(),
                note:document.getElementById('custNote').value.trim()
            });
            saveStore(store);
            showToast('Customer added!','success');
            closeModal(); refreshAll();
        });
    },50);
});

function editCustomer(id) {
    const cu = store.customers.find(x=>x.id===id);
    if (!cu) return;
    openModal('Edit Customer', `
        <form id="editCustForm" autocomplete="off">
            <div class="form-row"><div class="input-group"><label>Name *</label><input type="text" id="eCustName" value="${cu.name}" required></div><div class="input-group"><label>Type</label><select id="eCustType"><option value="walkin" ${cu.type==='walkin'?'selected':''}>Walk-in</option><option value="vehicle" ${cu.type==='vehicle'?'selected':''}>Vehicle</option><option value="spare" ${cu.type==='spare'?'selected':''}>Spare</option></select></div></div>
            <div class="input-group"><label>Phone</label><input type="tel" id="eCustPhone" value="${cu.phone||''}"></div>
            <div class="form-row"><div class="input-group"><label>Vehicle Name</label><input type="text" id="eCustVehicle" value="${cu.vehicleName||''}"></div><div class="input-group"><label>Chassis Number</label><input type="text" id="eCustChassis" value="${cu.chassisNo||''}"></div></div>
            <div class="input-group"><label>Email</label><input type="email" id="eCustEmail" value="${cu.email||''}"></div>
            <div class="input-group"><label>Address</label><textarea id="eCustAddress" rows="2">${cu.address||''}</textarea></div>
            <div class="input-group"><label>Note</label><textarea id="eCustNote" rows="2">${cu.note||''}</textarea></div>
            <div class="form-actions"><button type="submit" class="btn-primary">Update Customer</button></div>
        </form>
    `);
    setTimeout(() => {
        document.getElementById('editCustForm').addEventListener('submit', e => {
            e.preventDefault();
            cu.name=document.getElementById('eCustName').value.trim();
            cu.type=document.getElementById('eCustType').value;
            cu.phone=document.getElementById('eCustPhone').value.trim();
            cu.vehicleName=document.getElementById('eCustVehicle').value.trim();
            cu.chassisNo=document.getElementById('eCustChassis').value.trim();
            cu.email=document.getElementById('eCustEmail').value.trim();
            cu.address=document.getElementById('eCustAddress').value.trim();
            cu.note=document.getElementById('eCustNote').value.trim();
            saveStore(store); showToast('Customer updated!','success'); closeModal(); refreshAll();
        });
    },50);
}

function deleteCustomer(id) {
    if (store.bills.some(b=>b.customerId===id)) { showToast('Cannot delete — has bills','error'); return; }
    if (!confirm('Delete this customer?')) return;
    store.customers = store.customers.filter(c=>c.id!==id);
    saveStore(store); showToast('Customer deleted','info'); refreshAll();
}

// ═══════════════════════════════════════════════
//  INVENTORY (Owner only)
// ═══════════════════════════════════════════════
function refreshInventory() {
    const c = document.getElementById('inventoryList');
    if (!store.products.length) { c.innerHTML='<p class="empty-state">No products.</p>'; return; }
    c.innerHTML = `<table><thead><tr><th>ID</th><th>Name</th><th>Category</th><th>Sell Price</th><th>Cost Price</th><th>Stock</th><th>Actions</th></tr></thead><tbody>${store.products.map(p=>`<tr><td>${p.id}</td><td><strong>${p.name}</strong></td><td>${p.category}</td><td>${fmt(p.price)}</td><td>${fmt(p.costPrice||0)}</td><td>${p.stock}</td><td><button class="btn-icon" onclick="editProduct('${p.id}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button> <button class="btn-icon danger" onclick="deleteProduct('${p.id}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button></td></tr>`).join('')}</tbody></table>`;
}

document.getElementById('btnAddProduct').addEventListener('click', () => {
    openModal('Add Product', `
        <form id="prodForm" autocomplete="off">
            <div class="input-group"><label>Product Name *</label><input type="text" id="pName" required placeholder="Product name"></div>
            <div class="form-row"><div class="input-group"><label>Category</label><select id="pCat"><option>E-Bike</option><option>Battery</option><option>Charger</option><option>Parts</option><option>Service</option><option>Accessories</option></select></div><div class="input-group"><label>Sell Price (₹) *</label><input type="number" id="pPrice" required min="0"></div></div>
            <div class="form-row"><div class="input-group"><label>Cost Price (₹)</label><input type="number" id="pCost" min="0" value="0"></div><div class="input-group"><label>Stock *</label><input type="number" id="pStock" required min="0" value="1"></div></div>
            <div class="form-actions"><button type="submit" class="btn-primary">Add Product</button></div>
        </form>
    `);
    setTimeout(() => {
        document.getElementById('prodForm').addEventListener('submit', e => {
            e.preventDefault();
            store.products.push({ id:'P'+Date.now(), name:document.getElementById('pName').value.trim(), category:document.getElementById('pCat').value, price:parseFloat(document.getElementById('pPrice').value), costPrice:parseFloat(document.getElementById('pCost').value)||0, stock:parseInt(document.getElementById('pStock').value) });
            saveStore(store); showToast('Product added!','success'); closeModal(); refreshAll();
        });
    },50);
});

function editProduct(id) {
    const p = store.products.find(x=>x.id===id);
    if (!p) return;
    const cats = ['E-Bike','Battery','Charger','Parts','Service','Accessories'];
    openModal('Edit Product', `
        <form id="eProdForm" autocomplete="off">
            <div class="input-group"><label>Product Name *</label><input type="text" id="epName" value="${p.name}" required></div>
            <div class="form-row"><div class="input-group"><label>Category</label><select id="epCat">${cats.map(c=>`<option ${c===p.category?'selected':''}>${c}</option>`).join('')}</select></div><div class="input-group"><label>Sell Price (₹)</label><input type="number" id="epPrice" value="${p.price}" min="0" required></div></div>
            <div class="form-row"><div class="input-group"><label>Cost Price (₹)</label><input type="number" id="epCost" value="${p.costPrice||0}" min="0"></div><div class="input-group"><label>Stock</label><input type="number" id="epStock" value="${p.stock}" min="0" required></div></div>
            <div class="form-actions"><button type="submit" class="btn-primary">Update Product</button></div>
        </form>
    `);
    setTimeout(() => {
        document.getElementById('eProdForm').addEventListener('submit', e => {
            e.preventDefault();
            p.name=document.getElementById('epName').value.trim();
            p.category=document.getElementById('epCat').value;
            p.price=parseFloat(document.getElementById('epPrice').value);
            p.costPrice=parseFloat(document.getElementById('epCost').value)||0;
            p.stock=parseInt(document.getElementById('epStock').value);
            saveStore(store); showToast('Product updated!','success'); closeModal(); refreshAll();
        });
    },50);
}

function deleteProduct(id) {
    if (!confirm('Delete this product?')) return;
    store.products = store.products.filter(p=>p.id!==id);
    saveStore(store); showToast('Product deleted','info'); refreshAll();
}

// ═══════════════════════════════════════════════
//  EXPENSES
// ═══════════════════════════════════════════════
function refreshExpenses() {
    const monthInput = document.getElementById('expenseMonth');
    if (!monthInput.value) monthInput.value = thisMonth();
    const month = monthInput.value;
    const filtered = store.expenses.filter(e => e.date.startsWith(month)).sort((a,b) => b.date.localeCompare(a.date));

    const total = filtered.reduce((s,e) => s+e.amount, 0);
    const categories = {};
    filtered.forEach(e => { categories[e.category] = (categories[e.category]||0) + e.amount; });

    const bar = document.getElementById('expenseSummaryBar');
    bar.innerHTML = `<div class="es-item"><span class="es-label">Total Expenses</span><span class="es-value" style="color:var(--accent-rose)">${fmt(total)}</span></div>` +
        Object.entries(categories).map(([k,v]) => `<div class="es-item"><span class="es-label">${k}</span><span class="es-value">${fmt(v)}</span></div>`).join('');

    const c = document.getElementById('expensesList');
    if (!filtered.length) { c.innerHTML='<p class="empty-state">No expenses this month.</p>'; return; }
    c.innerHTML = `<table><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Amount</th><th>Actions</th></tr></thead><tbody>${filtered.map(e=>`<tr><td>${fmtDate(e.date)}</td><td>${e.category}</td><td>${e.description||'—'}</td><td style="color:var(--accent-rose);font-weight:600">${fmt(e.amount)}</td><td><button class="btn-icon danger" onclick="deleteExpense('${e.id}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button></td></tr>`).join('')}</tbody></table>`;
}

document.getElementById('expenseMonth')?.addEventListener('change', refreshExpenses);

document.getElementById('btnAddExpense').addEventListener('click', () => {
    openModal('Add Expense', `
        <form id="expForm" autocomplete="off">
            <div class="form-row"><div class="input-group"><label>Date *</label><input type="date" id="expDate" value="${today()}" required></div><div class="input-group"><label>Category *</label><select id="expCat"><option>Rent</option><option>Electricity</option><option>Salary</option><option>Purchase</option><option>Transport</option><option>Maintenance</option><option>Marketing</option><option>Miscellaneous</option></select></div></div>
            <div class="input-group"><label>Description</label><input type="text" id="expDesc" placeholder="What was this expense for?"></div>
            <div class="input-group"><label>Amount (₹) *</label><input type="number" id="expAmt" required min="1" placeholder="0"></div>
            <div class="form-actions"><button type="submit" class="btn-primary">Add Expense</button></div>
        </form>
    `);
    setTimeout(() => {
        document.getElementById('expForm').addEventListener('submit', e => {
            e.preventDefault();
            store.expenses.push({
                id:'E'+Date.now(),
                date:document.getElementById('expDate').value,
                category:document.getElementById('expCat').value,
                description:document.getElementById('expDesc').value.trim(),
                amount:parseFloat(document.getElementById('expAmt').value),
                shopId: currentUser.shopId || store.shops[0]?.id,
                createdBy: currentUser.name
            });
            saveStore(store); showToast('Expense added!','success'); closeModal(); refreshAll();
        });
    },50);
});

function deleteExpense(id) {
    if (!confirm('Delete this expense?')) return;
    store.expenses = store.expenses.filter(e=>e.id!==id);
    saveStore(store); showToast('Expense deleted','info'); refreshAll();
}

// ═══════════════════════════════════════════════
//  REVENUE & P/L (Owner only)
// ═══════════════════════════════════════════════
function switchRevenueTab(view) {
    revenueView = view;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.rev===view));
    refreshRevenuePage();
}

function refreshRevenuePage() {
    const mInput = document.getElementById('revenueMonth');
    if (!mInput.value) mInput.value = thisMonth();
    const month = mInput.value;
    const shopFilter = document.getElementById('revenueShopFilter')?.value||'all';

    let monthBills = store.bills.filter(b => b.date.startsWith(month));
    let monthExpenses = store.expenses.filter(e => e.date.startsWith(month));
    if (shopFilter !== 'all') {
        monthBills = monthBills.filter(b => b.shopId === shopFilter);
        monthExpenses = monthExpenses.filter(e => e.shopId === shopFilter);
    }

    const totalRevenue = monthBills.reduce((s,b) => s + (b.status!=='unpaid'?b.grandTotal:0), 0);
    const totalCost = monthBills.reduce((s,b) => s + (b.costPrice||0), 0);
    const totalExpenses = monthExpenses.reduce((s,e) => s + e.amount, 0);
    const profit = totalRevenue - totalCost - totalExpenses;

    document.getElementById('revenueSummary').innerHTML = `
        ${statCard('Monthly Revenue', fmt(totalRevenue), 'green', dollarIcon)}
        ${statCard('Total Cost', fmt(totalCost), 'amber', clockIcon)}
        ${statCard('Expenses', fmt(totalExpenses), 'rose', billIcon)}
        ${statCard(profit >= 0 ? 'Profit' : 'Loss', fmt(Math.abs(profit)), profit >= 0 ? 'green' : 'rose', dollarIcon)}
    `;

    // ── Shop-wise Breakdown ──
    const sbCard = document.getElementById('shopBreakdownCard');
    if (shopFilter === 'all' && store.shops.length > 1) {
        sbCard.style.display = '';
        const sbTable = document.getElementById('shopBreakdownTable');
        const allMonthBills = store.bills.filter(b => b.date.startsWith(month));
        const allMonthExpenses = store.expenses.filter(e => e.date.startsWith(month));
        sbTable.innerHTML = `<table><thead><tr><th>Shop</th><th>Bills</th><th>Revenue</th><th>Cost</th><th>Expenses</th><th>P/L</th></tr></thead><tbody>${store.shops.map(sh => {
            const sBills = allMonthBills.filter(b => b.shopId === sh.id);
            const sExp = allMonthExpenses.filter(e => e.shopId === sh.id);
            const sRev = sBills.reduce((s,b) => s + (b.status!=='unpaid'?b.grandTotal:0), 0);
            const sCost = sBills.reduce((s,b) => s + (b.costPrice||0), 0);
            const sExpTotal = sExp.reduce((s,e) => s + e.amount, 0);
            const sPl = sRev - sCost - sExpTotal;
            return `<tr><td><strong>${sh.name}</strong></td><td>${sBills.length}</td><td style="color:var(--accent-emerald)">${fmt(sRev)}</td><td>${fmt(sCost)}</td><td style="color:var(--accent-rose)">${fmt(sExpTotal)}</td><td><span class="badge badge-${sPl>=0?'profit':'loss'}">${sPl>=0?'+':''}${fmt(sPl)}</span></td></tr>`;
        }).join('')}</tbody></table>`;
    } else {
        sbCard.style.display = 'none';
    }

    const title = document.getElementById('revenueTableTitle');
    const table = document.getElementById('revenueTable');

    if (revenueView === 'daily') {
        title.textContent = 'Daily Breakdown';
        const days = {};
        monthBills.forEach(b => {
            if (!days[b.date]) days[b.date] = { revenue:0, cost:0, bills:0 };
            days[b.date].bills++;
            if (b.status !== 'unpaid') days[b.date].revenue += b.grandTotal;
            days[b.date].cost += (b.costPrice||0);
        });
        monthExpenses.forEach(e => {
            if (!days[e.date]) days[e.date] = { revenue:0, cost:0, bills:0 };
            if (!days[e.date].expense) days[e.date].expense = 0;
            days[e.date].expense += e.amount;
        });

        const sorted = Object.entries(days).sort((a,b) => b[0].localeCompare(a[0]));
        if (!sorted.length) { table.innerHTML='<p class="empty-state">No data for this month.</p>'; return; }

        table.innerHTML = `<table><thead><tr><th>Date</th><th>Bills</th><th>Revenue</th><th>Cost</th><th>Expenses</th><th>P/L</th></tr></thead><tbody>${sorted.map(([date, d]) => {
            const exp = d.expense||0;
            const pl = d.revenue - d.cost - exp;
            return `<tr><td>${fmtDate(date)}</td><td>${d.bills}</td><td style="color:var(--accent-emerald)">${fmt(d.revenue)}</td><td>${fmt(d.cost)}</td><td style="color:var(--accent-rose)">${fmt(exp)}</td><td><span class="badge badge-${pl>=0?'profit':'loss'}">${pl>=0?'+':''}${fmt(pl)}</span></td></tr>`;
        }).join('')}</tbody></table>`;
    } else {
        title.textContent = 'Monthly Breakdown';
        const months = {};
        let allBills = shopFilter !== 'all' ? store.bills.filter(b=>b.shopId===shopFilter) : store.bills;
        let allExp = shopFilter !== 'all' ? store.expenses.filter(e=>e.shopId===shopFilter) : store.expenses;
        allBills.forEach(b => {
            const m = b.date.slice(0,7);
            if (!months[m]) months[m] = { revenue:0, cost:0, bills:0, expense:0 };
            months[m].bills++;
            if (b.status !== 'unpaid') months[m].revenue += b.grandTotal;
            months[m].cost += (b.costPrice||0);
        });
        allExp.forEach(e => {
            const m = e.date.slice(0,7);
            if (!months[m]) months[m] = { revenue:0, cost:0, bills:0, expense:0 };
            months[m].expense += e.amount;
        });

        const sorted = Object.entries(months).sort((a,b) => b[0].localeCompare(a[0]));
        if (!sorted.length) { table.innerHTML='<p class="empty-state">No data yet.</p>'; return; }

        table.innerHTML = `<table><thead><tr><th>Month</th><th>Bills</th><th>Revenue</th><th>Cost</th><th>Expenses</th><th>P/L</th></tr></thead><tbody>${sorted.map(([m, d]) => {
            const pl = d.revenue - d.cost - d.expense;
            return `<tr><td>${m}</td><td>${d.bills}</td><td style="color:var(--accent-emerald)">${fmt(d.revenue)}</td><td>${fmt(d.cost)}</td><td style="color:var(--accent-rose)">${fmt(d.expense)}</td><td><span class="badge badge-${pl>=0?'profit':'loss'}">${pl>=0?'+':''}${fmt(pl)}</span></td></tr>`;
        }).join('')}</tbody></table>`;
    }
}

// ═══════════════════════════════════════════════
//  SETTINGS (Owner only)
// ═══════════════════════════════════════════════

// Shops
function refreshShops() {
    const c = document.getElementById('shopsList');
    if (!store.shops.length) { c.innerHTML='<p class="empty-state">No shops.</p>'; return; }
    c.innerHTML = `<table><thead><tr><th>Name</th><th>Address</th><th>Phone</th><th>Staff Count</th><th>Actions</th></tr></thead><tbody>${store.shops.map(s=>{
        const sc = store.staff.filter(st=>st.shopId===s.id).length;
        return `<tr><td><strong>${s.name}</strong></td><td>${s.address||'—'}</td><td>${s.phone||'—'}</td><td>${sc}</td><td><button class="btn-icon" onclick="editShop('${s.id}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button> <button class="btn-icon danger" onclick="deleteShop('${s.id}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button></td></tr>`;
    }).join('')}</tbody></table>`;
}

document.getElementById('btnAddShop').addEventListener('click', () => {
    openModal('Add Shop', `
        <form id="shopForm" autocomplete="off">
            <div class="input-group"><label>Shop Name *</label><input type="text" id="sName" required></div>
            <div class="input-group"><label>Address</label><textarea id="sAddr" rows="2"></textarea></div>
            <div class="input-group"><label>Phone</label><input type="tel" id="sPhone"></div>
            <div class="form-actions"><button type="submit" class="btn-primary">Add Shop</button></div>
        </form>
    `);
    setTimeout(() => {
        document.getElementById('shopForm').addEventListener('submit', e => {
            e.preventDefault();
            store.shops.push({ id:'S'+Date.now(), name:document.getElementById('sName').value.trim(), address:document.getElementById('sAddr').value.trim(), phone:document.getElementById('sPhone').value.trim() });
            saveStore(store); showToast('Shop added!','success'); closeModal(); refreshAll();
        });
    },50);
});

function editShop(id) {
    const s = store.shops.find(x=>x.id===id);
    if (!s) return;
    openModal('Edit Shop', `
        <form id="eShopForm" autocomplete="off">
            <div class="input-group"><label>Shop Name *</label><input type="text" id="esName" value="${s.name}" required></div>
            <div class="input-group"><label>Address</label><textarea id="esAddr" rows="2">${s.address||''}</textarea></div>
            <div class="input-group"><label>Phone</label><input type="tel" id="esPhone" value="${s.phone||''}"></div>
            <div class="form-actions"><button type="submit" class="btn-primary">Update</button></div>
        </form>
    `);
    setTimeout(() => {
        document.getElementById('eShopForm').addEventListener('submit', e => {
            e.preventDefault();
            s.name=document.getElementById('esName').value.trim();
            s.address=document.getElementById('esAddr').value.trim();
            s.phone=document.getElementById('esPhone').value.trim();
            saveStore(store); showToast('Shop updated!','success'); closeModal(); refreshAll();
        });
    },50);
}

function deleteShop(id) {
    if (store.staff.some(s=>s.shopId===id)) { showToast('Remove staff first','error'); return; }
    if (store.shops.length<=1) { showToast('At least one shop required','error'); return; }
    if (!confirm('Delete this shop?')) return;
    store.shops = store.shops.filter(s=>s.id!==id);
    saveStore(store); showToast('Shop deleted','info'); refreshAll();
}

// Staff
function refreshStaff() {
    const c = document.getElementById('staffList');
    if (!store.staff.length) { c.innerHTML='<p class="empty-state">No staff members added.</p>'; return; }
    c.innerHTML = `<table><thead><tr><th>Name</th><th>Phone</th><th>Shop</th><th>Actions</th></tr></thead><tbody>${store.staff.map(st=>{
        const shop = store.shops.find(s=>s.id===st.shopId);
        return `<tr><td><strong>${st.name}</strong></td><td>${st.phone}</td><td>${shop?shop.name:'—'}</td><td><button class="btn-icon" onclick="editStaff('${st.id}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button> <button class="btn-icon danger" onclick="deleteStaff('${st.id}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button></td></tr>`;
    }).join('')}</tbody></table>`;
}

function shopOptions(selectedId) {
    return store.shops.map(s => `<option value="${s.id}" ${s.id===selectedId?'selected':''}>${s.name}</option>`).join('');
}

document.getElementById('btnAddStaff').addEventListener('click', () => {
    openModal('Add Staff', `
        <form id="staffForm" autocomplete="off">
            <div class="input-group"><label>Name *</label><input type="text" id="stName" required></div>
            <div class="form-row"><div class="input-group"><label>Phone (login) *</label><input type="tel" id="stPhone" required placeholder="Phone number for login"></div><div class="input-group"><label>Password *</label><input type="text" id="stPw" required placeholder="Login password"></div></div>
            <div class="input-group"><label>Assign to Shop *</label><select id="stShop">${shopOptions('')}</select></div>
            <div class="form-actions"><button type="submit" class="btn-primary">Add Staff</button></div>
        </form>
    `);
    setTimeout(() => {
        document.getElementById('staffForm').addEventListener('submit', e => {
            e.preventDefault();
            const phone = document.getElementById('stPhone').value.trim();
            if (phone === store.owner.phone || store.staff.some(s=>s.phone===phone)) { showToast('Phone already exists','error'); return; }
            store.staff.push({ id:'ST'+Date.now(), name:document.getElementById('stName').value.trim(), phone, password:document.getElementById('stPw').value, shopId:document.getElementById('stShop').value });
            saveStore(store); showToast('Staff added!','success'); closeModal(); refreshAll();
        });
    },50);
});

function editStaff(id) {
    const st = store.staff.find(x=>x.id===id);
    if (!st) return;
    openModal('Edit Staff', `
        <form id="eStaffForm" autocomplete="off">
            <div class="input-group"><label>Name *</label><input type="text" id="estName" value="${st.name}" required></div>
            <div class="form-row"><div class="input-group"><label>Phone (login) *</label><input type="tel" id="estPhone" value="${st.phone}" required></div><div class="input-group"><label>Password *</label><input type="text" id="estPw" value="${st.password}" required></div></div>
            <div class="input-group"><label>Assign to Shop</label><select id="estShop">${shopOptions(st.shopId)}</select></div>
            <div class="form-actions"><button type="submit" class="btn-primary">Update</button></div>
        </form>
    `);
    setTimeout(() => {
        document.getElementById('eStaffForm').addEventListener('submit', e => {
            e.preventDefault();
            const phone = document.getElementById('estPhone').value.trim();
            if ((phone!==st.phone) && (phone===store.owner.phone || store.staff.some(s=>s.id!==id&&s.phone===phone))) { showToast('Phone already exists','error'); return; }
            st.name=document.getElementById('estName').value.trim();
            st.phone=phone;
            st.password=document.getElementById('estPw').value;
            st.shopId=document.getElementById('estShop').value;
            saveStore(store); showToast('Staff updated!','success'); closeModal(); refreshAll();
        });
    },50);
}

function deleteStaff(id) {
    if (!confirm('Delete this staff member?')) return;
    store.staff = store.staff.filter(s=>s.id!==id);
    saveStore(store); showToast('Staff deleted','info'); refreshAll();
}

// Owner password
document.getElementById('ownerPwForm').addEventListener('submit', e => {
    e.preventDefault();
    const pw = document.getElementById('ownerNewPw').value;
    if (!pw) return;
    store.owner.password = pw;
    saveStore(store); showToast('Owner password updated!','success');
    document.getElementById('ownerNewPw').value = '';
});

// Business info + WhatsApp + report time
document.getElementById('bizForm').addEventListener('submit', e => {
    e.preventDefault();
    store.businessInfo.name = document.getElementById('bizName').value.trim();
    store.businessInfo.phone = document.getElementById('bizPhone').value.trim();
    store.businessInfo.address = document.getElementById('bizAddress').value.trim();
    store.businessInfo.whatsapp = document.getElementById('ownerWhatsApp').value.trim();
    store.businessInfo.reportTime = document.getElementById('reportTime').value;
    saveStore(store); showToast('Business info & report settings saved!','success');
    scheduleAutoReport();
});

function loadBusinessInfo() {
    document.getElementById('bizName').value = store.businessInfo.name||'';
    document.getElementById('bizPhone').value = store.businessInfo.phone||'';
    document.getElementById('bizAddress').value = store.businessInfo.address||'';
    document.getElementById('ownerWhatsApp').value = store.businessInfo.whatsapp||'';
    document.getElementById('reportTime').value = store.businessInfo.reportTime||'23:00';
}

// Export / Clear
document.getElementById('btnExportData').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store,null,2)], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `voltride_backup_${today()}.json`;
    a.click(); URL.revokeObjectURL(a.href);
    showToast('Data exported!','success');
});

document.getElementById('btnClearData').addEventListener('click', () => {
    if (!confirm('⚠️ DELETE ALL DATA?')) return;
    if (!confirm('Are you really sure? This cannot be undone!')) return;
    localStorage.removeItem('voltride_data_v2');
    store = getStore();
    showToast('All data cleared','info'); refreshAll();
});

// ═══════════════════════════════════════════════
//  REFRESH ALL
// ═══════════════════════════════════════════════
function populateShopFilters() {
    const selectors = [document.getElementById('billShopFilter'), document.getElementById('revenueShopFilter')];
    selectors.forEach(sel => {
        if (!sel) return;
        const cur = sel.value;
        sel.innerHTML = '<option value="all">All Shops</option>';
        store.shops.forEach(s => { sel.innerHTML += `<option value="${s.id}">${s.name}</option>`; });
        sel.value = cur || 'all';
    });
}

function refreshAll() {
    store = getStore();
    populateShopFilters();
    refreshDashboard();
    refreshBillsList();
    refreshCustomersList();
    if (currentUser?.role === 'owner') {
        refreshInventory();
        refreshShops();
        refreshStaff();
    }
    refreshExpenses();
    populateCustomerDropdown();
    populateItemDropdowns();
    loadBusinessInfo();
}

// ═══════════════════════════════════════════════
//  PDF REPORT GENERATION (jsPDF)
// ═══════════════════════════════════════════════
function fmtPlain(n) { return '₹' + Number(n||0).toLocaleString('en-IN'); }

function generateDailyReport(manualDownload) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const biz = store.businessInfo;
    const todayStr = today();
    const now = new Date();

    // ── Header ──
    doc.setFontSize(20);
    doc.setTextColor(99, 102, 241);
    doc.text(biz.name || 'VoltRide E-Bikes', 14, 20);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Daily Report — ${fmtDate(todayStr)}`, 14, 28);
    doc.text(`Generated: ${now.toLocaleString('en-IN')}`, 14, 34);
    if (biz.address) doc.text(biz.address, 14, 40);
    if (biz.phone) doc.text('Ph: ' + biz.phone, 14, 46);

    let yPos = biz.phone ? 54 : (biz.address ? 48 : 42);

    // ── Overall Summary ──
    const todayBills = store.bills.filter(b => b.date === todayStr);
    const todayExpenses = store.expenses.filter(e => e.date === todayStr);
    const todayRevenue = todayBills.reduce((s,b) => s + (b.status!=='unpaid'?b.grandTotal:0), 0);
    const todayCost = todayBills.reduce((s,b) => s + (b.costPrice||0), 0);
    const todayExpTotal = todayExpenses.reduce((s,e) => s + e.amount, 0);
    const todayProfit = todayRevenue - todayCost - todayExpTotal;

    doc.setFontSize(14);
    doc.setTextColor(30);
    doc.text('Summary', 14, yPos);
    yPos += 4;

    doc.autoTable({
        startY: yPos,
        head: [['Metric', 'Value']],
        body: [
            ['Total Bills', todayBills.length.toString()],
            ['Revenue (Paid)', fmtPlain(todayRevenue)],
            ['Cost Price', fmtPlain(todayCost)],
            ['Expenses', fmtPlain(todayExpTotal)],
            [todayProfit >= 0 ? 'PROFIT' : 'LOSS', fmtPlain(Math.abs(todayProfit))],
            ['Pending Bills', todayBills.filter(b=>b.status==='unpaid').length.toString()],
            ['Partial Bills', todayBills.filter(b=>b.status==='partial').length.toString()],
        ],
        theme: 'grid',
        headStyles: { fillColor: [99, 102, 241] },
        styles: { fontSize: 10 },
        margin: { left: 14 },
    });
    yPos = doc.lastAutoTable.finalY + 10;

    // ── Per-Shop Breakdown ──
    if (store.shops.length > 1) {
        doc.setFontSize(14);
        doc.text('Shop-wise Breakdown', 14, yPos);
        yPos += 4;
        const shopRows = store.shops.map(sh => {
            const sBills = todayBills.filter(b => b.shopId === sh.id);
            const sExp = todayExpenses.filter(e => e.shopId === sh.id);
            const sRev = sBills.reduce((s,b) => s + (b.status!=='unpaid'?b.grandTotal:0), 0);
            const sCost = sBills.reduce((s,b) => s + (b.costPrice||0), 0);
            const sExpT = sExp.reduce((s,e) => s + e.amount, 0);
            const sPl = sRev - sCost - sExpT;
            return [sh.name, sBills.length.toString(), fmtPlain(sRev), fmtPlain(sCost), fmtPlain(sExpT), (sPl>=0?'+':'') + fmtPlain(sPl)];
        });
        doc.autoTable({
            startY: yPos,
            head: [['Shop', 'Bills', 'Revenue', 'Cost', 'Expenses', 'P/L']],
            body: shopRows,
            theme: 'grid',
            headStyles: { fillColor: [99, 102, 241] },
            styles: { fontSize: 9 },
            margin: { left: 14 },
        });
        yPos = doc.lastAutoTable.finalY + 10;
    }

    // ── Bills Detail ──
    if (todayBills.length) {
        if (yPos > 230) { doc.addPage(); yPos = 20; }
        doc.setFontSize(14);
        doc.text('Bills Detail', 14, yPos);
        yPos += 4;
        const billRows = todayBills.map(b => {
            const shopName = store.shops.find(s=>s.id===b.shopId)?.name || '—';
            return [b.billNo, b.customerName, b.vehicleName||'—', shopName, fmtPlain(b.grandTotal), b.status.toUpperCase(), b.paymentMethod.toUpperCase()];
        });
        doc.autoTable({
            startY: yPos,
            head: [['Bill #', 'Customer', 'Vehicle', 'Shop', 'Amount', 'Status', 'Payment']],
            body: billRows,
            theme: 'striped',
            headStyles: { fillColor: [99, 102, 241] },
            styles: { fontSize: 8 },
            margin: { left: 14 },
        });
        yPos = doc.lastAutoTable.finalY + 10;
    }

    // ── Expenses Detail ──
    if (todayExpenses.length) {
        if (yPos > 230) { doc.addPage(); yPos = 20; }
        doc.setFontSize(14);
        doc.text('Expenses Detail', 14, yPos);
        yPos += 4;
        const expRows = todayExpenses.map(e => [e.category, e.description || '—', fmtPlain(e.amount)]);
        doc.autoTable({
            startY: yPos,
            head: [['Category', 'Description', 'Amount']],
            body: expRows,
            theme: 'striped',
            headStyles: { fillColor: [244, 63, 94] },
            styles: { fontSize: 9 },
            margin: { left: 14 },
        });
        yPos = doc.lastAutoTable.finalY + 10;
    }

    // ── Footer ──
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(150);
        doc.text(`${biz.name} — Daily Report | Page ${i}/${pageCount}`, 14, doc.internal.pageSize.height - 10);
    }

    const filename = `VoltRide_DailyReport_${todayStr}.pdf`;
    doc.save(filename);
    if (manualDownload) showToast('PDF Report downloaded!', 'success');
    return { filename, todayRevenue, todayCost, todayExpTotal, todayProfit, billCount: todayBills.length };
}

// ═══════════════════════════════════════════════
//  WHATSAPP REPORT
// ═══════════════════════════════════════════════
function sendReportWhatsApp() {
    const whatsapp = store.businessInfo.whatsapp;
    if (!whatsapp) {
        showToast('Set WhatsApp number in Settings first', 'error');
        return;
    }

    const todayStr = today();
    const todayBills = store.bills.filter(b => b.date === todayStr);
    const todayExpenses = store.expenses.filter(e => e.date === todayStr);
    const todayRevenue = todayBills.reduce((s,b) => s + (b.status!=='unpaid'?b.grandTotal:0), 0);
    const todayCost = todayBills.reduce((s,b) => s + (b.costPrice||0), 0);
    const todayExpTotal = todayExpenses.reduce((s,e) => s + e.amount, 0);
    const todayProfit = todayRevenue - todayCost - todayExpTotal;
    const biz = store.businessInfo;

    let msg = `📊 *${biz.name || 'VoltRide'} — Daily Report*\n`;
    msg += `📅 Date: ${fmtDate(todayStr)}\n\n`;
    msg += `💰 *Revenue:* ${fmtPlain(todayRevenue)}\n`;
    msg += `📦 *Cost:* ${fmtPlain(todayCost)}\n`;
    msg += `💸 *Expenses:* ${fmtPlain(todayExpTotal)}\n`;
    msg += `${todayProfit >= 0 ? '✅' : '❌'} *${todayProfit >= 0 ? 'Profit' : 'Loss'}:* ${fmtPlain(Math.abs(todayProfit))}\n\n`;
    msg += `🧾 *Total Bills:* ${todayBills.length}\n`;
    msg += `⏳ *Pending:* ${todayBills.filter(b=>b.status==='unpaid').length}\n`;

    // Per-shop
    if (store.shops.length > 1) {
        msg += `\n🏪 *Shop-wise:*\n`;
        store.shops.forEach(sh => {
            const sBills = todayBills.filter(b => b.shopId === sh.id);
            const sRev = sBills.reduce((s,b) => s + (b.status!=='unpaid'?b.grandTotal:0), 0);
            msg += `  • ${sh.name}: ${fmtPlain(sRev)} (${sBills.length} bills)\n`;
        });
    }

    msg += `\n_Auto-generated by ${biz.name}_`;

    // Generate PDF first, then open WhatsApp
    generateDailyReport(false);

    const url = `https://wa.me/${whatsapp}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
    showToast('WhatsApp opened — share the downloaded PDF!', 'success');
}

// ═══════════════════════════════════════════════
//  AUTO DAILY REPORT SCHEDULER
// ═══════════════════════════════════════════════
let autoReportTimer = null;
let lastAutoReportDate = null;

function scheduleAutoReport() {
    if (autoReportTimer) clearInterval(autoReportTimer);

    autoReportTimer = setInterval(() => {
        if (!currentUser || currentUser.role !== 'owner') return;
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const timeNow = `${hh}:${mm}`;
        const reportTime = store.businessInfo.reportTime || '23:00';
        const todayStr = today();

        if (timeNow === reportTime && lastAutoReportDate !== todayStr) {
            lastAutoReportDate = todayStr;
            const result = generateDailyReport(false);
            showToast(`📋 Auto daily report downloaded! Revenue: ${fmtPlain(result.todayRevenue)}`, 'success');

            // Auto-send WhatsApp if number is set
            if (store.businessInfo.whatsapp) {
                setTimeout(() => sendReportWhatsApp(), 2000);
            }
        }
    }, 30000); // Check every 30 seconds
}

// Start scheduler on load
scheduleAutoReport();

// ═══════════════════════════════════════════════
//  FIREBASE CLOUD SYNC
// ═══════════════════════════════════════════════
function initFirebaseSync() {
    if (cloudSyncEnabled) return; // Already initialized
    if (typeof firebase === 'undefined') {
        updateSyncStatus('offline', 'Local only');
        return;
    }
    if (!window.FIREBASE_CONFIG || !window.FIREBASE_CONFIG.apiKey) {
        updateSyncStatus('offline', 'No config — local only');
        return;
    }

    try {
        // Initialize Firebase (only once)
        if (!firebase.apps.length) {
            firebase.initializeApp(window.FIREBASE_CONFIG);
        }
        db = firebase.firestore();
        cloudSyncEnabled = true;
        updateSyncStatus('syncing', 'Connecting...');
        console.log('☁️ Cloud sync: initializing');

        // Load data from cloud first
        loadFromCloud();

        // Listen for real-time changes from other devices
        db.collection('voltride').doc('data')
            .onSnapshot((doc) => {
                // Skip if this change came from us (pending local write)
                if (doc.metadata.hasPendingWrites) return;
                if (!doc.exists) return;

                try {
                    const cloudStore = JSON.parse(doc.data().storeData);
                    if (cloudStore) {
                        store = cloudStore;
                        localStorage.setItem('voltride_data_v2', JSON.stringify(store));
                        if (currentUser) refreshAll();
                        updateSyncStatus('synced', 'Cloud synced');
                    }
                } catch(e) {
                    console.warn('Cloud data parse error', e);
                }
            }, (error) => {
                console.warn('Snapshot listener error', error);
                updateSyncStatus('error', 'Sync error');
            });

    } catch(e) {
        console.warn('Firebase init failed:', e);
        updateSyncStatus('error', 'Init failed');
    }
}

async function loadFromCloud() {
    if (!cloudSyncEnabled || !db) return;
    try {
        updateSyncStatus('syncing', 'Loading...');
        const doc = await db.collection('voltride').doc('data').get();

        if (doc.exists) {
            const cloudStore = JSON.parse(doc.data().storeData);
            if (cloudStore) {
                store = cloudStore;
                localStorage.setItem('voltride_data_v2', JSON.stringify(store));
                if (currentUser) refreshAll();
            }
            updateSyncStatus('synced', 'Cloud synced');
        } else {
            // First time — push local data to cloud
            console.log('☁️ First sync — uploading local data to cloud');
            await pushToCloud();
        }
    } catch(e) {
        console.warn('Cloud load failed, using local data:', e);
        updateSyncStatus('error', 'Load failed — using local');
    }
}

async function pushToCloud() {
    if (!cloudSyncEnabled || !db) return;
    try {
        await db.collection('voltride').doc('data').set({
            storeData: JSON.stringify(store),
            updatedAt: new Date().toISOString()
        });
        updateSyncStatus('synced', 'Cloud synced');
    } catch(e) {
        console.warn('Cloud save failed:', e);
        updateSyncStatus('error', 'Save failed');
    }
}

function saveToCloud() {
    if (!cloudSyncEnabled) return;
    // Debounce — wait 500ms of inactivity before saving to cloud
    if (saveCloudTimer) clearTimeout(saveCloudTimer);
    saveCloudTimer = setTimeout(() => {
        updateSyncStatus('syncing', 'Saving...');
        pushToCloud();
    }, 500);
}

function updateSyncStatus(status, label) {
    const el = document.getElementById('syncStatus');
    if (!el) return;
    el.className = 'sync-status ' + status;
    const icons = {
        syncing: '<span class="sync-spin">↻</span>',
        synced: '☁️',
        error: '⚠️',
        offline: '💾'
    };
    el.innerHTML = `${icons[status] || ''} ${label || ''}`;
}
