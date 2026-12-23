import { esc } from './store.js';

const STORE = 'm2commerce_ops_v1';
const SOURCES = ['Alibaba', 'IndiaMART', '1688', 'Made-in-China', 'Global Sources', 'Direct / Other'];
const readOps = () => {
  try { return JSON.parse(localStorage.getItem(STORE) || '{"inventory":{},"externalSuppliers":[],"products":[]}'); }
  catch { return { inventory: {}, externalSuppliers: [], products: [] }; }
};
const writeOps = (data) => localStorage.setItem(STORE, JSON.stringify(data));
const fmt = (v) => Number(v || 0).toLocaleString('en-IN');

export function renderOperations(state, tab = 'overview') {
  const data = readOps();
  const active = ['overview', 'suppliers', 'products', 'inventory', 'integrations'].includes(tab) ? tab : 'overview';
  const supplierRows = [...state.suppliers.map(s => ({ id:s.id, name:s.name, source:s.channel || 'Direct / Other', location:s.country || s.region || '-', status:s.status || 'Review' })), ...data.externalSuppliers];
  const products = [...state.skus.map(s => ({ id:s.id, name:s.title, category:s.category || 'Uncategorised', status:s.status || 'Active' })), ...data.products];
  const tabs = [['overview','Overview'],['suppliers','Suppliers'],['products','Products'],['inventory','Inventory'],['integrations','API & integrations']];
  const stat = (label, value, note) => `<article class="ops-stat"><div class="ops-stat-label">${label}</div><strong>${value}</strong><small>${note}</small></article>`;
  const top = `<section class="ops-hero"><div><div class="ops-eyebrow">M2COMMERCE · OPERATIONS</div><h2>Supply operations</h2><p>Manage supplier relationships, product records, stock and system connections in one workspace.</p></div><div class="ops-mode"><i></i> Prototype data · this browser</div></section>
  <nav class="ops-tabs" aria-label="Operations sections">${tabs.map(([id,label])=>`<button class="ops-tab ${active===id?'active':''}" data-ops-tab="${id}">${label}</button>`).join('')}</nav>`;
  let body = '';
  if (active === 'overview') body = `<div class="ops-stats">${stat('Suppliers',fmt(supplierRows.length),'Marketplace + direct relationships')}${stat('Products',fmt(products.length),'SKUs and catalog records')}${stat('Tracked SKUs',fmt(Object.keys(data.inventory).length),'Inventory records')}${stat('API status','Not connected','Connect a backend to expose live data')}</div>
    <div class="ops-grid"><article class="ops-card"><div class="ops-card-head"><div><h3>Supplier channels</h3><p>Support for global sourcing and India-based vendors</p></div><button class="ops-link" data-ops-tab="suppliers">Manage suppliers →</button></div><div class="ops-channels">${[['Alibaba','Global supplier marketplace','AL'],['IndiaMART','India supplier directory','IM'],['1688','China domestic marketplace','16'],['Direct / Other','Factory, distributor or referral','DR']].map(([n,d,i])=>`<div class="ops-channel"><span>${i}</span><div><b>${n}</b><small>${d}</small></div><em>${supplierRows.filter(s=>s.source.toLowerCase().includes(n.toLowerCase())).length}</em></div>`).join('')}</div></article>
    <article class="ops-card"><div class="ops-card-head"><div><h3>Inventory health</h3><p>Set on-hand and reorder quantities for each SKU</p></div><button class="ops-link" data-ops-tab="inventory">Open inventory →</button></div><div class="ops-empty"><div class="ops-empty-icon">▤</div><b>Inventory workspace ready</b><p>Record stock counts and reorder points in the Inventory tab.</p></div></article></div>
    <article class="ops-card"><div class="ops-card-head"><div><h3>Integration foundation</h3><p>REST API contract is available for external systems</p></div><button class="ops-link" data-ops-tab="integrations">View API setup →</button></div><div class="ops-api-strip"><code>GET /api/v1/suppliers</code><code>GET /api/v1/products</code><code>GET /api/v1/inventory</code><span>Requires API server + API key</span></div></article>`;
  if (active === 'suppliers') body = `<div class="ops-section-head"><div><h3>Supplier directory</h3><p>Track sourcing channel, location and relationship status. Add vendors from Alibaba, IndiaMART, 1688 and direct sourcing.</p></div><button class="btn btn-primary" data-ops-add="supplier">＋ Add supplier</button></div><div class="ops-filter-row"><input class="input ops-search" data-ops-filter="suppliers" placeholder="Search supplier or source…"><select class="input" data-ops-source><option value="">All sources</option>${SOURCES.map(x=>`<option>${x}</option>`).join('')}</select></div><div class="ops-table-wrap"><table class="ops-table"><thead><tr><th>Supplier</th><th>Source</th><th>Location</th><th>Status</th><th></th></tr></thead><tbody>${supplierRows.map(s=>`<tr data-source="${esc(s.source)}"><td><b>${esc(s.name)}</b><small class="ops-sub">${esc(s.id)}</small></td><td><span class="ops-source">${esc(s.source)}</span></td><td>${esc(s.location)}</td><td><span class="ops-status">${esc(s.status)}</span></td><td>${s.external?`<button class="ops-delete" data-ops-delete="supplier" data-id="${esc(s.id)}">Remove</button>`:''}</td></tr>`).join('')}</tbody></table></div><p class="ops-footnote">Marketplace names are sourcing references only; this prototype does not scrape listings or connect marketplace accounts.</p>`;
  if (active === 'products') body = `<div class="ops-section-head"><div><h3>Product catalog</h3><p>Maintain SKUs and product data that feed RFQs, purchasing and stock tracking.</p></div><button class="btn btn-primary" data-ops-add="product">＋ Add product</button></div><div class="ops-filter-row"><input class="input ops-search" data-ops-filter="products" placeholder="Search SKU or product…"></div><div class="ops-table-wrap"><table class="ops-table"><thead><tr><th>SKU</th><th>Product</th><th>Category</th><th>Status</th><th></th></tr></thead><tbody>${products.map(p=>`<tr><td><b class="mono">${esc(p.id)}</b></td><td>${esc(p.name)}</td><td>${esc(p.category)}</td><td><span class="ops-status">${esc(p.status)}</span></td><td>${p.external?`<button class="ops-delete" data-ops-delete="product" data-id="${esc(p.id)}">Remove</button>`:''}</td></tr>`).join('')}</tbody></table></div>`;
  if (active === 'inventory') body = `<div class="ops-section-head"><div><h3>Inventory</h3><p>Set available, reserved and reorder levels. Low-stock status is calculated from the reorder point.</p></div><button class="btn btn-secondary" data-ops-export>Export inventory CSV</button></div><div class="ops-table-wrap"><table class="ops-table"><thead><tr><th>SKU</th><th>Product</th><th>On hand</th><th>Reserved</th><th>Available</th><th>Reorder at</th><th>Health</th><th></th></tr></thead><tbody>${products.map(p=>{const q=data.inventory[p.id]||{onHand:0,reserved:0,reorderAt:10};const available=Math.max(0,+q.onHand-(+q.reserved));return `<tr><td><b class="mono">${esc(p.id)}</b></td><td>${esc(p.name)}</td><td>${fmt(q.onHand)}</td><td>${fmt(q.reserved)}</td><td><b>${fmt(available)}</b></td><td>${fmt(q.reorderAt)}</td><td><span class="ops-status ${available<=q.reorderAt?'low':''}">${available<=q.reorderAt?'Reorder':'In stock'}</span></td><td><button class="ops-edit" data-ops-stock="${esc(p.id)}">Update</button></td></tr>`;}).join('')}</tbody></table></div><p class="ops-footnote">Prototype stock counts are stored locally. Connect the REST API to sync authoritative inventory with your ERP, warehouse or commerce platform.</p>`;
  if (active === 'integrations') body = `<div class="ops-section-head"><div><h3>API & external integrations</h3><p>Use a versioned REST interface to connect commerce, ERP, accounting and warehouse systems.</p></div><span class="ops-status low">API server not connected</span></div><div class="ops-callout"><b>Local UI data is not yet exposed over a live network API.</b><p>The repository includes an API contract and starter service. Run it on a trusted server, set an API key, then configure your external system with its base URL. Never put a private API key in browser code.</p></div><div class="ops-card ops-doc-card"><h3>REST API v1</h3><p>JSON over HTTPS · Bearer API key · OpenAPI 3.1 contract</p><div class="ops-endpoints">${[['GET','/api/v1/health','Health check'],['GET · POST','/api/v1/suppliers','List or create suppliers'],['GET · POST','/api/v1/products','List or create products'],['GET · PATCH','/api/v1/inventory','Read stock or adjust a SKU'],['GET','/api/v1/openapi.json','Machine-readable API schema']].map(([m,p,d])=>`<div><span>${m}</span><code>${p}</code><small>${d}</small></div>`).join('')}</div><p class="ops-footnote">Provider API access is separate: Alibaba Open Platform and IndiaMART lead/CRM integrations require their own approved credentials, permissions and terms. This interface records suppliers sourced from those channels; it does not imply marketplace API access.</p></div><div class="ops-integration-grid">${[['Alibaba','Supplier sourcing reference','alibaba.com'],['IndiaMART','India supplier sourcing reference','indiamart.com'],['Commerce / ERP','Connect your store or ERP via REST','']].map(([n,d,u])=>`<article class="ops-card"><div class="ops-provider-mark">${n==='Alibaba'?'AL':n==='IndiaMART'?'IM':'API'}</div><h3>${n}</h3><p>${d}</p>${u?`<a class="ops-link" href="https://${u}" target="_blank" rel="noopener noreferrer">Visit ${n} ↗</a>`:'<code>Use /api/v1/*</code>'}</article>`).join('')}</div>`;
  return `<div class="ops-workspace">${top}<main class="ops-content">${body}</main></div>`;
}

export function handleOperationsClick(e, state, rerender, notify) {
  const data = readOps();
  const add = e.target.closest('[data-ops-add]');
  if (add) {
    if (add.dataset.opsAdd === 'supplier') {
      const name = prompt('Supplier or company name'); if (!name?.trim()) return true;
      const source = prompt(`Source (${SOURCES.join(', ')})`, 'Alibaba') || 'Direct / Other';
      const location = prompt('Country or region', 'India') || '-';
      data.externalSuppliers.push({ id:`SUP-EXT-${Date.now().toString().slice(-6)}`,name:name.trim(),source,location,status:'New',external:true });
    } else {
      const name = prompt('Product name'); if (!name?.trim()) return true;
      const id = prompt('SKU / product code', `SKU-${Date.now().toString().slice(-5)}`) || `SKU-${Date.now().toString().slice(-5)}`;
      data.products.push({ id:id.trim(),name:name.trim(),category:prompt('Category','General')||'General',status:'Active',external:true });
    }
    writeOps(data); notify('Record added'); rerender(); return true;
  }
  const stock = e.target.closest('[data-ops-stock]');
  if (stock) {
    const sku = stock.dataset.opsStock;
    const prev = data.inventory[sku] || { onHand:0,reserved:0,reorderAt:10 };
    const onHand = prompt(`On-hand units for ${sku}`, prev.onHand); if (onHand===null) return true;
    const reserved = prompt(`Reserved units for ${sku}`, prev.reserved); if (reserved===null) return true;
    const reorderAt = prompt(`Reorder threshold for ${sku}`, prev.reorderAt); if (reorderAt===null) return true;
    data.inventory[sku] = { onHand:Math.max(0,+onHand||0),reserved:Math.max(0,+reserved||0),reorderAt:Math.max(0,+reorderAt||0) };
    writeOps(data); notify('Inventory updated'); rerender(); return true;
  }
  const del = e.target.closest('[data-ops-delete]');
  if (del) {
    if (!confirm('Remove this prototype record?')) return true;
    const list = del.dataset.opsDelete==='supplier'?'externalSuppliers':'products';
    data[list] = data[list].filter(x=>x.id!==del.dataset.id); writeOps(data); rerender(); return true;
  }
  const exp = e.target.closest('[data-ops-export]');
  if (exp) {
    const rows = [['sku','product','on_hand','reserved','available','reorder_at']];
    for(const p of [...state.skus.map(s=>({id:s.id,name:s.title})),...data.products]) { const q=data.inventory[p.id]||{onHand:0,reserved:0,reorderAt:10}; rows.push([p.id,p.name,q.onHand,q.reserved,Math.max(0,q.onHand-q.reserved),q.reorderAt]); }
    const csv=rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(',')).join('\n');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='m2commerce-inventory.csv';a.click();URL.revokeObjectURL(a.href);return true;
  }
  return false;
}
