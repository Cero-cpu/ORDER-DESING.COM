document.addEventListener('DOMContentLoaded', () => {
    // Flag to use LocalStorage instead of Backend (GitHub Pages Simulation)
    const USE_LOCAL_STORAGE = true; 
    const API_URL = 'http://127.0.0.1:8000/api';

    // ── AUTH GUARD ──
    const savedUser = localStorage.getItem('user');
    if (!savedUser && !window.location.pathname.includes('index.html')) {
        window.location.href = 'index.html';
        return;
    }

    const pageTitle = document.getElementById('page-title');
    const pageContent = document.getElementById('page-content');
    const navItems = document.querySelectorAll('.sidebar-nav li');
    const searchInput = document.getElementById('main-search');
    
    let currentView = 'dashboard';
    let pendingDelete = null; // { type, id }

    // Modal elements
    const modalOverlay = document.getElementById('modal-overlay');
    const modalTitle = document.getElementById('modal-title');
    const modalBody = document.getElementById('modal-body');
    const closeModalBtn = document.getElementById('close-modal');

    // Navigation logic
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const page = item.getAttribute('data-page');
            switchPage(page, item);
        });
    });

    // Search logic
    searchInput.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase();
        refreshView(query);
    });

    closeModalBtn.onclick = closeModal;
    modalOverlay.onclick = (e) => { if(e.target === modalOverlay) closeModal(); };

    function openModal(title, html) {
        modalTitle.innerText = title;
        modalBody.innerHTML = html;
        modalOverlay.classList.remove('hidden');
    }

    function closeModal() {
        modalOverlay.classList.add('hidden');
        pendingDelete = null;
    }

    function switchPage(page, navItem) {
        navItems.forEach(i => i.classList.remove('active'));
        navItem.classList.add('active');
        pageTitle.innerText = navItem.querySelector('.nav-text').innerText;
        currentView = page;
        searchInput.value = ''; 
        refreshView();
    }

    // refreshView is defined later with loading skeleton support

    // ── DELETE CONFIRMATION SYSTEM ──
    function showConfirmDelete(type, id) {
        pendingDelete = { type, id };
        const html = `
            <div style="text-align: center; padding: 20px;">
                <span class="material-symbols-rounded" style="font-size: 4rem; color: #ff5252; margin-bottom: 16px;">warning</span>
                <p style="font-size: 1.1rem; color: var(--text); margin-bottom: 24px;">¿Estás seguro de que deseas eliminar este ${type}?<br>Esta acción no se puede deshacer.</p>
                <div style="display: flex; gap: 12px; justify-content: center;">
                    <button class="btn-secondary" onclick="closeModal()">Cancelar</button>
                    <button class="btn-primary" style="background: #ff5252;" onclick="confirmDelete()">Eliminar Permanentemente</button>
                </div>
            </div>
        `;
        openModal('Confirmar Eliminación', html);
    }

    window.confirmDelete = async () => {
        if (!pendingDelete) return;
        const { type, id } = pendingDelete;
        
        if (USE_LOCAL_STORAGE) {
            const key = type === 'cliente' ? LocalDB.CLIENTES : (type === 'pedido' ? LocalDB.PEDIDOS : (type === 'pago' ? LocalDB.PAGOS : LocalDB.SERVICIOS));
            LocalDB.delete(key, id);
        } else {
            const endpoint = type === 'cliente' ? 'clientes' : (type === 'pedido' ? 'pedidos' : (type === 'pago' ? 'pagos' : 'servicios'));
            await fetch(`${API_URL}/${endpoint}/${id}`, { method: 'DELETE' });
        }
        
        closeModal();
        showToast('success', 'Eliminado', `El ${type} ha sido eliminado correctamente.`);
        refreshView();
    };

    // ── DASHBOARD SECTION — Enterprise Command Center ──
    async function renderDashboard(query = '') {
        const [pedidosAll, pagosAll, clientesAll, serviciosAll] = await Promise.all([
            fetchData('pedidos/'), fetchData('pagos/'), fetchData('clientes/'), fetchData('servicios/')
        ]);

        const pending  = pedidosAll.filter(p => p.estado?.toLowerCase() === 'pendiente');
        const process  = pedidosAll.filter(p => p.estado?.toLowerCase() === 'en proceso');
        const ready    = pedidosAll.filter(p => p.estado?.toLowerCase() === 'listo');
        const delivered = pedidosAll.filter(p => p.estado?.toLowerCase() === 'entregado');
        const totalRevenue = pedidosAll.reduce((a, p) => a + (p.total || 0), 0);
        const totalCobrado = pagosAll.reduce((a, p) => a + (p.monto || 0), 0);
        const pendingRevenue = totalRevenue - totalCobrado;

        // Monthly mini-chart data (last 6 months)
        const months = [];
        const now = new Date();
        for (let i = 5; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const mTotal = pedidosAll.filter(p => {
                if (!p.fecha_creacion) return false;
                const pd = new Date(p.fecha_creacion);
                return pd.getMonth() === d.getMonth() && pd.getFullYear() === d.getFullYear();
            }).reduce((a, p) => a + (p.total || 0), 0);
            months.push(mTotal);
        }
        const maxM = Math.max(...months, 1);

        // Top services by orders
        const svcCount = {};
        pedidosAll.forEach(p => {
            const name = p.detalles?.[0]?.servicio?.nombre || 'Otro';
            svcCount[name] = (svcCount[name] || 0) + 1;
        });
        const topServices = Object.entries(svcCount).sort((a, b) => b[1] - a[1]).slice(0, 4);
        const maxSvc = topServices[0]?.[1] || 1;

        // Upcoming deadlines
        const upcoming = pedidosAll
            .filter(p => p.fecha_entrega_estimada && p.estado?.toLowerCase() !== 'entregado')
            .sort((a, b) => new Date(a.fecha_entrega_estimada) - new Date(b.fecha_entrega_estimada))
            .slice(0, 4);

        // Pipeline percentages
        const total = pedidosAll.length || 1;
        const pctPending = ((pending.length / total) * 100).toFixed(0);
        const pctProcess = ((process.length / total) * 100).toFixed(0);
        const pctReady   = ((ready.length / total) * 100).toFixed(0);
        const pctDone    = ((delivered.length / total) * 100).toFixed(0);

        const userName = localStorage.getItem('user') || 'Admin';
        const h = new Date().getHours();
        const greeting = h < 12 ? 'Buenos días' : h < 18 ? 'Buenas tardes' : 'Buenas noches';

        let filtered = pedidosAll;
        if (query) {
            filtered = pedidosAll.filter(p =>
                (p.id?.toString().includes(query)) ||
                (p.cliente?.nombre?.toLowerCase().includes(query)) ||
                (p.detalles?.some(d => d.servicio?.nombre?.toLowerCase().includes(query)))
            );
        }

        pageContent.innerHTML = `
        <div class="dash">
            <div class="dash-hero">
                <div class="dash-hero-text">
                    <h2>${greeting}, <span class="dash-hero-name">${userName}</span></h2>
                    <p>Aquí tienes un resumen de tu negocio hoy.</p>
                </div>
                <div class="dash-hero-actions">
                    <button class="btn-primary" id="dash-new-order"><span class="material-symbols-rounded">add</span> Nuevo Pedido</button>
                    <button class="btn-secondary" id="dash-new-client"><span class="material-symbols-rounded">person_add</span> Nuevo Cliente</button>
                </div>
            </div>

            <div class="dash-kpi-row">
                <div class="dash-kpi" style="--kpi-delay:0">
                    <div class="dash-kpi-top">
                        <div class="dash-kpi-icon" style="background:var(--green-50);color:var(--primary);border-color:var(--green-200);"><span class="material-symbols-rounded">account_balance_wallet</span></div>
                        <div class="dash-kpi-spark">${months.map((v, i) => `<div class="spark-bar" style="--h:${Math.max((v / maxM) * 100, 6)}%;--d:${i}"></div>`).join('')}</div>
                    </div>
                    <div class="dash-kpi-value">$${totalRevenue.toLocaleString('es-DO')}</div>
                    <div class="dash-kpi-label">Ingresos Totales</div>
                    <div class="dash-kpi-sub success"><span class="material-symbols-rounded">trending_up</span> ${pedidosAll.length} pedidos</div>
                </div>
                <div class="dash-kpi" style="--kpi-delay:1">
                    <div class="dash-kpi-top">
                        <div class="dash-kpi-icon" style="background:var(--info-bg);color:var(--info);border-color:var(--info-border);"><span class="material-symbols-rounded">pending_actions</span></div>
                        <span class="dash-kpi-badge info">${pending.length} activos</span>
                    </div>
                    <div class="dash-kpi-value">${pending.length + process.length}</div>
                    <div class="dash-kpi-label">En Trabajo</div>
                    <div class="dash-kpi-sub info"><span class="material-symbols-rounded">schedule</span> ${pending.length} pend. · ${process.length} proceso</div>
                </div>
                <div class="dash-kpi" style="--kpi-delay:2">
                    <div class="dash-kpi-top">
                        <div class="dash-kpi-icon" style="background:var(--success-bg);color:var(--success);border-color:var(--success-border);"><span class="material-symbols-rounded">check_circle</span></div>
                        <span class="dash-kpi-badge success">${ready.length} listos</span>
                    </div>
                    <div class="dash-kpi-value">${ready.length}</div>
                    <div class="dash-kpi-label">Listos para Entrega</div>
                    <div class="dash-kpi-sub success"><span class="material-symbols-rounded">local_shipping</span> Disponibles</div>
                </div>
                <div class="dash-kpi" style="--kpi-delay:3">
                    <div class="dash-kpi-top">
                        <div class="dash-kpi-icon" style="background:var(--warning-bg);color:var(--warning);border-color:var(--warning-border);"><span class="material-symbols-rounded">payments</span></div>
                    </div>
                    <div class="dash-kpi-value">$${pendingRevenue > 0 ? pendingRevenue.toLocaleString('es-DO') : '0'}</div>
                    <div class="dash-kpi-label">Por Cobrar</div>
                    <div class="dash-kpi-sub ${pendingRevenue > 0 ? 'warning' : 'success'}"><span class="material-symbols-rounded">${pendingRevenue > 0 ? 'warning' : 'verified'}</span> ${pendingRevenue > 0 ? 'Pagos pendientes' : 'Todo cobrado'}</div>
                </div>
            </div>

            <div class="dash-mid-row">
                <div class="dash-card dash-pipeline-card">
                    <div class="card-header"><h2><span class="material-symbols-rounded" style="font-size:1.1rem;color:var(--primary);vertical-align:middle;">timeline</span> Pipeline de Pedidos</h2><span class="dash-total-badge">${pedidosAll.length} total</span></div>
                    <div class="dash-pipeline">
                        <div class="pipe-stage"><div class="pipe-bar-track"><div class="pipe-bar-fill info" style="--pw:${pctPending}%"></div></div><div class="pipe-info"><span class="pipe-dot info"></span> Pendientes <strong>${pending.length}</strong></div></div>
                        <div class="pipe-stage"><div class="pipe-bar-track"><div class="pipe-bar-fill warning" style="--pw:${pctProcess}%"></div></div><div class="pipe-info"><span class="pipe-dot warning"></span> En Proceso <strong>${process.length}</strong></div></div>
                        <div class="pipe-stage"><div class="pipe-bar-track"><div class="pipe-bar-fill success" style="--pw:${pctReady}%"></div></div><div class="pipe-info"><span class="pipe-dot success"></span> Listos <strong>${ready.length}</strong></div></div>
                        <div class="pipe-stage"><div class="pipe-bar-track"><div class="pipe-bar-fill neutral" style="--pw:${pctDone}%"></div></div><div class="pipe-info"><span class="pipe-dot neutral"></span> Entregados <strong>${delivered.length}</strong></div></div>
                    </div>
                </div>
                <div class="dash-card">
                    <div class="card-header"><h2><span class="material-symbols-rounded" style="font-size:1.1rem;color:var(--warning);vertical-align:middle;">event</span> Próximas Entregas</h2></div>
                    <div class="dash-deadlines">${upcoming.length === 0 ? '<p class="dash-empty">Sin entregas próximas</p>' : upcoming.map((p, i) => {
                        const daysLeft = Math.ceil((new Date(p.fecha_entrega_estimada) - new Date()) / 86400000);
                        const urgency = daysLeft < 0 ? 'overdue' : daysLeft <= 2 ? 'urgent' : 'normal';
                        return `<div class="deadline-item" style="--dl-delay:${i}"><div class="deadline-days ${urgency}"><span class="deadline-num">${Math.abs(daysLeft)}</span><span class="deadline-unit">${daysLeft < 0 ? 'atraso' : 'días'}</span></div><div class="deadline-info"><span class="deadline-title">${p.cliente?.nombre || 'Cliente'}</span><span class="deadline-meta">${p.detalles?.[0]?.servicio?.nombre || 'Servicio'} · $${p.total || 0}</span></div><span class="status-badge status-${(p.estado?.toLowerCase() || '').replace(' ', '-')}">${p.estado}</span></div>`;
                    }).join('')}</div>
                </div>
            </div>

            <div class="dash-bottom-row">
                <div class="dash-card dash-card-wide">
                    <div class="card-header"><h2><span class="material-symbols-rounded" style="font-size:1.1rem;color:var(--primary);vertical-align:middle;">receipt_long</span> Pedidos Recientes</h2><button class="btn-text" id="view-all-orders">Ver todos →</button></div>
                    <div class="table-wrapper"><table><thead><tr><th>ID</th><th>Cliente</th><th>Servicio</th><th>Fecha</th><th>Estado</th><th>Total</th><th></th></tr></thead><tbody id="recent-orders-table"></tbody></table></div>
                </div>
            </div>
        </div>`;

        const tableBody = document.getElementById('recent-orders-table');
        filtered.slice(-6).reverse().forEach((order, i) => {
            const tr = document.createElement('tr');
            tr.style.cssText = `animation: fadeInUp 0.3s ease-out ${i * 60}ms both;`;
            tr.innerHTML = `<td style="font-weight:600;color:var(--text-secondary);">#${order.id}</td><td style="font-weight:600;">${order.cliente?.nombre || 'N/A'}</td><td>${order.detalles?.[0]?.servicio?.nombre || 'Varios'}</td><td>${formatDate(order.fecha_creacion)}</td><td><span class="status-badge status-${order.estado?.toLowerCase().replace(' ', '-') || 'pendiente'}">${order.estado || 'Pendiente'}</span></td><td class="price">$${order.total || 0}</td><td><button class="btn-icon-small" title="Editar" onclick="showEditOrderModal(${order.id})"><span class="material-symbols-rounded">edit</span></button></td>`;
            tableBody.appendChild(tr);
        });

        document.getElementById('view-all-orders').onclick = () => switchPage('pedidos', Array.from(navItems).find(i => i.getAttribute('data-page') === 'pedidos'));
        document.getElementById('dash-new-order').onclick = showNewOrderModal;
        document.getElementById('dash-new-client').onclick = showNewClientModal;
    }

    // ── PEDIDOS SECTION ──
    async function renderPedidos(query = '') {
        const ordersAll = await fetchData('pedidos/');
        
        // Orders Analytics
        const totalOrders = ordersAll.length;
        const totalRevenue = ordersAll.reduce((sum, o) => sum + (o.total || 0), 0);
        const avgTicket = totalOrders > 0 ? (totalRevenue / totalOrders) : 0;
        const listos = ordersAll.filter(o => o.estado?.toLowerCase() === 'listo').length;

        pageContent.innerHTML = `
            <div class="dash-kpi-row" style="margin-bottom: 24px;">
                <div class="dash-kpi" style="--kpi-delay:0">
                    <div class="dash-kpi-top">
                        <div class="dash-kpi-icon" style="background:var(--primary-light);color:var(--primary);border-color:var(--green-200);"><span class="material-symbols-rounded">receipt_long</span></div>
                    </div>
                    <div class="dash-kpi-value">${totalOrders}</div>
                    <div class="dash-kpi-label">Total Pedidos</div>
                </div>
                <div class="dash-kpi" style="--kpi-delay:1">
                    <div class="dash-kpi-top">
                        <div class="dash-kpi-icon" style="background:var(--success-bg);color:var(--success);border-color:var(--success-border);"><span class="material-symbols-rounded">shopping_cart_checkout</span></div>
                    </div>
                    <div class="dash-kpi-value">$${avgTicket.toLocaleString('es-DO', {maximumFractionDigits:0})}</div>
                    <div class="dash-kpi-label">Ticket Promedio</div>
                </div>
                <div class="dash-kpi" style="--kpi-delay:2">
                    <div class="dash-kpi-top">
                        <div class="dash-kpi-icon" style="background:var(--info-bg);color:var(--info);border-color:var(--info-border);"><span class="material-symbols-rounded">inventory_2</span></div>
                        <span class="dash-kpi-badge success">Para entregar</span>
                    </div>
                    <div class="dash-kpi-value">${listos}</div>
                    <div class="dash-kpi-label">Listos para Entrega</div>
                </div>
            </div>

            <div class="dash-card">
                <div class="card-header">
                    <h2><span class="material-symbols-rounded" style="font-size:1.1rem;color:var(--primary);vertical-align:middle;">view_list</span> Listado de Pedidos</h2>
                    <button class="btn-primary" id="btn-new-order"><span class="material-symbols-rounded">add</span> Nuevo Pedido</button>
                </div>
                <div class="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Nº Pedido</th>
                                <th>Cliente / Proyecto</th>
                                <th>Fecha Entrega</th>
                                <th>Estado</th>
                                <th>Total</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody id="orders-list"></tbody>
                    </table>
                </div>
            </div>
        `;
        document.getElementById('btn-new-order').onclick = showNewOrderModal;

        let orders = ordersAll;
        if (query) orders = orders.filter(o => (o.id?.toString().includes(query)) || (o.cliente?.nombre?.toLowerCase().includes(query)) || (o.detalles?.some(d => d.servicio?.nombre?.toLowerCase().includes(query))));

        const list = document.getElementById('orders-list');
        orders.reverse().forEach((o, i) => {
            const tr = document.createElement('tr');
            tr.style.cssText = `animation: fadeInUp 0.3s ease-out ${i * 40}ms both;`;
            
            const clientName = o.cliente?.nombre || 'Cliente Desconocido';
            const servicesNames = o.detalles?.map(d => d.servicio?.nombre || 'Servicio').join(', ') || 'Varios';
            const daysLeft = Math.ceil((new Date(o.fecha_entrega_estimada) - new Date()) / 86400000);
            let urgencyClass = '';
            if (o.estado?.toLowerCase() !== 'entregado') {
                if (daysLeft < 0) urgencyClass = 'color: var(--danger); font-weight: 700;';
                else if (daysLeft <= 2) urgencyClass = 'color: var(--warning); font-weight: 600;';
            }

            tr.innerHTML = `
                <td>
                    <div style="font-size:1rem; font-weight:800; color:var(--text-secondary);">#${o.id}</div>
                    <div style="font-size:0.75rem; color:var(--text-tertiary);">${formatDate(o.fecha_creacion).split(',')[0]}</div>
                </td>
                <td>
                    <div class="client-name-wrap">
                        <span class="client-name-bold">${clientName}</span>
                        <span class="client-id-sub" style="display:flex; align-items:center; gap:4px;">
                            <span class="material-symbols-rounded" style="font-size:0.9rem;">design_services</span>
                            ${servicesNames}
                        </span>
                    </div>
                </td>
                <td>
                    <div style="${urgencyClass}">
                        ${formatDate(o.fecha_entrega_estimada).split(',')[0]}
                    </div>
                </td>
                <td><span class="status-badge status-${o.estado?.toLowerCase().replace(' ', '-') || 'pendiente'}">${o.estado || 'Pendiente'}</span></td>
                <td><span class="client-spent">$${(o.total || 0).toLocaleString('es-DO')}</span></td>
                <td>
                    <button class="btn-icon-small" onclick="showEditOrderModal(${o.id})" title="Editar"><span class="material-symbols-rounded">edit</span></button>
                    <button class="btn-icon-small" style="color:var(--danger);" onclick="showConfirmDelete('pedido', ${o.id})" title="Eliminar"><span class="material-symbols-rounded">delete</span></button>
                </td>
            `;
            list.appendChild(tr);
        });
    }

    // ── CLIENTES SECTION ──
    async function renderClientes(query = '') {
        const [clientsAll, pedidosAll] = await Promise.all([
            fetchData('clientes/'), 
            fetchData('pedidos/')
        ]);

        // Analytics
        const totalClientes = clientsAll.length;
        
        // Calculate LTV and order count per client
        const clientStats = {};
        pedidosAll.forEach(p => {
            const cid = p.id_cliente;
            if (!clientStats[cid]) clientStats[cid] = { count: 0, spent: 0 };
            clientStats[cid].count += 1;
            clientStats[cid].spent += (p.total || 0);
        });

        // Top Zone
        const zones = {};
        clientsAll.forEach(c => {
            const z = c.zona || 'Sin Zona';
            zones[z] = (zones[z] || 0) + 1;
        });
        const topZone = Object.entries(zones).sort((a,b) => b[1] - a[1])[0]?.[0] || 'N/A';

        // Best Client
        const bestClientData = Object.entries(clientStats).sort((a,b) => b[1].spent - a[1].spent)[0];
        const bestClientName = bestClientData ? clientsAll.find(c => c.id == bestClientData[0])?.nombre : 'N/A';

        pageContent.innerHTML = `
            <div class="dash-kpi-row" style="margin-bottom: 24px;">
                <div class="dash-kpi" style="--kpi-delay:0">
                    <div class="dash-kpi-top">
                        <div class="dash-kpi-icon" style="background:var(--info-bg);color:var(--info);border-color:var(--info-border);"><span class="material-symbols-rounded">groups</span></div>
                    </div>
                    <div class="dash-kpi-value">${totalClientes}</div>
                    <div class="dash-kpi-label">Total Clientes</div>
                </div>
                <div class="dash-kpi" style="--kpi-delay:1">
                    <div class="dash-kpi-top">
                        <div class="dash-kpi-icon" style="background:var(--success-bg);color:var(--success);border-color:var(--success-border);"><span class="material-symbols-rounded">map</span></div>
                    </div>
                    <div class="dash-kpi-value" style="font-size: 1.2rem; align-self: center; margin-top: auto;">${topZone}</div>
                    <div class="dash-kpi-label">Zona Principal</div>
                </div>
                <div class="dash-kpi" style="--kpi-delay:2">
                    <div class="dash-kpi-top">
                        <div class="dash-kpi-icon" style="background:var(--warning-bg);color:var(--warning);border-color:var(--warning-border);"><span class="material-symbols-rounded">star</span></div>
                    </div>
                    <div class="dash-kpi-value" style="font-size: 1.2rem; align-self: center; margin-top: auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${bestClientName}</div>
                    <div class="dash-kpi-label">Cliente Top</div>
                </div>
            </div>

            <div class="dash-card">
                <div class="card-header">
                    <h2><span class="material-symbols-rounded" style="font-size:1.1rem;color:var(--primary);vertical-align:middle;">contact_page</span> Directorio de Clientes</h2>
                    <button class="btn-primary" id="btn-new-client"><span class="material-symbols-rounded">person_add</span> Nuevo Cliente</button>
                </div>
                <div class="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Cliente</th>
                                <th>Contacto</th>
                                <th>Ubicación</th>
                                <th>Pedidos</th>
                                <th>Total Invertido</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody id="clients-list"></tbody>
                    </table>
                </div>
            </div>
        `;
        document.getElementById('btn-new-client').onclick = showNewClientModal;

        let clients = clientsAll;
        if (query) clients = clients.filter(c => (c.nombre?.toLowerCase().includes(query)) || (c.telefono?.includes(query)) || (c.zona?.toLowerCase().includes(query)));

        const list = document.getElementById('clients-list');
        clients.forEach((c, i) => {
            const stats = clientStats[c.id] || { count: 0, spent: 0 };
            const initials = c.nombre ? c.nombre.substring(0, 2).toUpperCase() : 'NA';
            const tr = document.createElement('tr');
            tr.style.cssText = `animation: fadeInUp 0.3s ease-out ${i * 50}ms both;`;
            tr.innerHTML = `
                <td>
                    <div class="client-avatar-cell">
                        <div class="avatar-initials">${initials}</div>
                        <div class="client-name-wrap">
                            <span class="client-name-bold">${c.nombre || 'N/A'}</span>
                            <span class="client-id-sub">ID: #${c.id}</span>
                        </div>
                    </div>
                </td>
                <td>
                    <div class="client-contact">
                        <span class="material-symbols-rounded">call</span> ${c.telefono || 'Sin teléfono'}
                    </div>
                </td>
                <td>
                    <div class="client-location">
                        <span class="loc-zone">${c.zona || 'Sin zona'}</span>
                        <span class="loc-address">${c.direccion || 'Sin dirección'}</span>
                    </div>
                </td>
                <td>
                    <span class="client-orders-badge">${stats.count} pedidos</span>
                </td>
                <td>
                    <span class="client-spent">$${stats.spent.toLocaleString('es-DO')}</span>
                </td>
                <td>
                    <button class="btn-icon-small" onclick="showEditClientModal(${c.id})" title="Editar"><span class="material-symbols-rounded">edit</span></button>
                    <button class="btn-icon-small" style="color:var(--danger);" onclick="showConfirmDelete('cliente', ${c.id})" title="Eliminar"><span class="material-symbols-rounded">delete</span></button>
                </td>
            `;
            list.appendChild(tr);
        });
    }

    // ── CATALOGO SECTION ──
    async function renderCatalogo(query = '') {
        const services = await fetchData('servicios/');
        const totalServices = services.length;
        const avgPrice = services.length ? services.reduce((acc, s) => acc + (s.precio_base || 0), 0) / services.length : 0;

        pageContent.innerHTML = `
        <style>
            .catalog-header-banner {
                background: linear-gradient(135deg, var(--primary) 0%, var(--green-800) 100%);
                color: white;
                border-radius: 12px;
                padding: 24px 32px;
                margin-bottom: 24px;
                display: flex;
                justify-content: space-between;
                align-items: center;
                box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            }
            .catalog-header-info h2 {
                font-size: 1.75rem;
                font-weight: 700;
                margin-bottom: 4px;
                letter-spacing: -0.025em;
            }
            .catalog-header-info p {
                color: #94a3b8;
                font-size: 1rem;
            }
            .catalog-stats {
                display: flex;
                gap: 24px;
            }
            .stat-box {
                background: rgba(255, 255, 255, 0.05);
                border: 1px solid rgba(255, 255, 255, 0.1);
                padding: 16px 24px;
                border-radius: 8px;
                text-align: center;
                backdrop-filter: blur(4px);
            }
            .stat-value {
                font-size: 1.5rem;
                font-weight: 700;
                color: #e2e8f0;
                margin-bottom: 2px;
            }
            .stat-label {
                font-size: 0.75rem;
                text-transform: uppercase;
                letter-spacing: 0.05em;
                color: #94a3b8;
            }
            .catalog-toolbar {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 24px;
                padding-bottom: 16px;
                border-bottom: 1px solid var(--border);
            }
            .catalog-grid-pro {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
                gap: 20px;
            }
            .service-card-pro {
                background: var(--surface);
                border: 1px solid var(--border);
                border-radius: 10px;
                padding: 24px;
                display: flex;
                flex-direction: column;
                transition: all 0.2s ease;
                box-shadow: 0 1px 3px rgba(0,0,0,0.05);
                position: relative;
                overflow: hidden;
            }
            .service-card-pro:hover {
                transform: translateY(-4px);
                box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);
                border-color: var(--primary);
            }
            .service-card-pro::before {
                content: '';
                position: absolute;
                top: 0; left: 0; width: 4px; height: 100%;
                background: var(--primary);
                opacity: 0;
                transition: opacity 0.2s;
            }
            .service-card-pro:hover::before {
                opacity: 1;
            }
            .svc-pro-header {
                display: flex;
                justify-content: space-between;
                align-items: flex-start;
                margin-bottom: 16px;
            }
            .svc-pro-title {
                font-size: 1.1rem;
                font-weight: 600;
                color: var(--text-primary);
                margin: 0;
                line-height: 1.3;
            }
            .svc-pro-id {
                font-size: 0.75rem;
                color: var(--text-tertiary);
                background: var(--bg-body);
                padding: 2px 6px;
                border-radius: 4px;
            }
            .svc-pro-desc {
                font-size: 0.9rem;
                color: var(--text-secondary);
                line-height: 1.5;
                flex-grow: 1;
                margin-bottom: 20px;
            }
            .svc-pro-footer {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding-top: 16px;
                border-top: 1px dashed var(--border);
            }
            .svc-pro-price {
                font-size: 1.25rem;
                font-weight: 700;
                color: var(--primary);
            }
            .svc-pro-price span {
                font-size: 0.8rem;
                font-weight: 500;
                color: var(--text-tertiary);
            }
            .svc-pro-actions {
                display: flex;
                gap: 8px;
            }
            .btn-svc-action {
                width: 32px;
                height: 32px;
                border-radius: 6px;
                display: flex;
                align-items: center;
                justify-content: center;
                border: 1px solid transparent;
                background: var(--bg-body);
                color: var(--text-secondary);
                cursor: pointer;
                transition: all 0.2s;
            }
            .btn-svc-action:hover {
                background: var(--surface);
                border-color: var(--border);
                color: var(--primary);
            }
            .btn-svc-action.delete:hover {
                color: var(--danger);
                border-color: rgba(239, 68, 68, 0.3);
                background: rgba(239, 68, 68, 0.05);
            }
        </style>

        <div class="catalog-header-banner">
            <div class="catalog-header-info">
                <h2>Catálogo de Servicios</h2>
                <p>Gestión centralizada del portafolio comercial</p>
            </div>
            <div class="catalog-stats">
                <div class="stat-box">
                    <div class="stat-value">${totalServices}</div>
                    <div class="stat-label">Servicios Activos</div>
                </div>
                <div class="stat-box">
                    <div class="stat-value">$${avgPrice.toLocaleString('es-DO', {maximumFractionDigits:0})}</div>
                    <div class="stat-label">Precio Promedio</div>
                </div>
            </div>
        </div>

        <div class="catalog-toolbar">
            <h3 style="font-size: 1.1rem; color: var(--text-primary); font-weight: 600;">Listado de Productos</h3>
            <button class="btn-primary" id="btn-new-service">
                <span class="material-symbols-rounded">add</span> Nuevo Servicio
            </button>
        </div>
        
        <div class="catalog-grid-pro" id="catalog-list"></div>
        `;

        document.getElementById('btn-new-service').onclick = () => { 
            openModal('Añadir Servicio', getServiceFormHtml()); 
            setupServiceFormSubmit(); 
        };

        let filteredServices = services;
        if (query) {
            filteredServices = services.filter(s => 
                (s.nombre?.toLowerCase().includes(query)) || 
                (s.descripcion?.toLowerCase().includes(query))
            );
        }

        const list = document.getElementById('catalog-list');
        if(filteredServices.length === 0) {
            list.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding: 40px; color: var(--text-tertiary);">No se encontraron servicios.</div>`;
        }

        filteredServices.forEach((s, i) => {
            const div = document.createElement('div');
            div.className = 'service-card-pro';
            div.style.cssText = `animation: fadeInUp 0.4s ease-out ${i * 50}ms both;`;
            div.innerHTML = `
                <div class="svc-pro-header">
                    <h3 class="svc-pro-title">${s.nombre || 'Servicio Sin Nombre'}</h3>
                    <span class="svc-pro-id">ID: #${s.id}</span>
                </div>
                <div class="svc-pro-desc">${s.descripcion || 'Sin descripción detallada.'}</div>
                <div class="svc-pro-footer">
                    <div class="svc-pro-price">
                        <span>Desde</span> $${s.precio_base ? s.precio_base.toLocaleString('es-DO') : '0'}
                    </div>
                    <div class="svc-pro-actions">
                        <button class="btn-svc-action" onclick="showEditServiceModal(${s.id})" title="Editar Servicio">
                            <span class="material-symbols-rounded" style="font-size: 18px;">edit</span>
                        </button>
                        <button class="btn-svc-action delete" onclick="showConfirmDelete('servicio', ${s.id})" title="Eliminar Servicio">
                            <span class="material-symbols-rounded" style="font-size: 18px;">delete</span>
                        </button>
                    </div>
                </div>
            `;
            list.appendChild(div);
        });
    }

    // ── PAGOS SECTION ──
    async function renderPagos(query = '') {
        pageContent.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <h2>Registro de Pagos</h2>
                    <button class="btn-primary" id="btn-new-payment"><span class="material-symbols-rounded">add_card</span> Registrar Pago</button>
                </div>
                <div class="table-wrapper">
                    <table>
                        <thead><tr><th>ID Pedido</th><th>Monto</th><th>Tipo</th><th>Fecha</th><th>Anticipo</th><th>Acciones</th></tr></thead>
                        <tbody id="payments-list"></tbody>
                    </table>
                </div>
            </div>
        `;
        document.getElementById('btn-new-payment').onclick = showNewPaymentModal;

        let payments = await fetchData('pagos/');
        if (query) payments = payments.filter(p => (p.id_pedido?.toString().includes(query)) || (p.tipo_pago?.toLowerCase().includes(query)));

        const list = document.getElementById('payments-list');
        payments.reverse().forEach(p => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>#${p.id_pedido}</td><td class="price">$${p.monto || 0}</td><td>${p.tipo_pago}</td><td>${formatDate(p.fecha)}</td>
                <td><span class="badge ${p.es_anticipo ? 'badge-yellow' : 'badge-green'}">${p.es_anticipo ? 'Anticipo' : 'Total'}</span></td>
                <td>
                    <button class="btn-icon-small" onclick="showEditPagoModal(${p.id})"><span class="material-symbols-rounded">edit</span></button>
                    <button class="btn-icon-small" onclick="showConfirmDelete('pago', ${p.id})"><span class="material-symbols-rounded">delete</span></button>
                </td>
            `;
            list.appendChild(tr);
        });
    }

    // Modal Form Generators (Simplified reuse)
    async function showNewOrderModal() {
        const [clientes, servicios] = await Promise.all([fetchData('clientes/'), fetchData('servicios/')]);
        openModal('Crear Nuevo Pedido', getOrderFormHtml(clientes, servicios));
        setupOrderFormSubmit();
    }

    window.showEditOrderModal = async (id) => {
        const [clientes, servicios, pedidos] = await Promise.all([fetchData('clientes/'), fetchData('servicios/'), fetchData('pedidos/')]);
        const pedido = pedidos.find(p => p.id == id);
        if (pedido) { openModal(`Editar Pedido #${id}`, getOrderFormHtml(clientes, servicios, pedido)); setupOrderFormSubmit(id); }
    };

    function getOrderFormHtml(clientes, servicios, data = null) {
        return `
            <form id="order-form" class="modal-form">
                <div class="form-group"><label>Cliente</label><select id="order-cliente" required>${clientes.map(c => `<option value="${c.id}" ${c.id == data?.id_cliente ? 'selected' : ''}>${c.nombre}</option>`).join('')}</select></div>
                <div class="form-group"><label>Servicio</label><select id="order-servicio" required>${servicios.map(s => `<option value="${s.id}" ${s.id == data?.detalles?.[0]?.id_servicio ? 'selected' : ''}>${s.nombre} ($${s.precio_base})</option>`).join('')}</select></div>
                <div class="form-group"><label>Estado</label><select id="order-estado"><option value="Pendiente" ${data?.estado == 'Pendiente' ? 'selected' : ''}>Pendiente</option><option value="En proceso" ${data?.estado == 'En proceso' ? 'selected' : ''}>En proceso</option><option value="Listo" ${data?.estado == 'Listo' ? 'selected' : ''}>Listo</option><option value="Entregado" ${data?.estado == 'Entregado' ? 'selected' : ''}>Entregado</option></select></div>
                <div class="form-group"><label>Fecha Entrega</label><input type="date" id="order-fecha" value="${data?.fecha_entrega_estimada?.split('T')[0] || ''}" required></div>
                <div class="form-group"><label>Notas</label><textarea id="order-notas" rows="3">${data?.notas_internas || ''}</textarea></div>
                <div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button><button type="submit" class="btn-primary">${data ? 'Actualizar' : 'Crear'}</button></div>
            </form>
        `;
    }

    function setupOrderFormSubmit(id = null) {
        document.getElementById('order-form').onsubmit = async (e) => {
            e.preventDefault();
            const serviceId = parseInt(document.getElementById('order-servicio').value);
            const payload = { id_cliente: parseInt(document.getElementById('order-cliente').value), fecha_entrega_estimada: new Date(document.getElementById('order-fecha').value).toISOString(), notas_internas: document.getElementById('order-notas').value, estado: document.getElementById('order-estado').value, detalles: [{ id_servicio: serviceId, cantidad: 1, precio_final: 0 }] };
            const res = id ? await updateData(`pedidos/${id}`, payload) : await postData('pedidos/', payload);
            if (res) { closeModal(); showToast('success', id ? 'Pedido actualizado' : 'Pedido creado', id ? 'Los cambios han sido guardados.' : 'El nuevo pedido ha sido registrado.'); refreshView(); }
        };
    }

    async function showNewClientModal() { openModal('Añadir Cliente', getClientFormHtml()); setupClientFormSubmit(); }
    window.showEditClientModal = async (id) => { const clients = await fetchData('clientes/'); const client = clients.find(c => c.id == id); if (client) { openModal('Editar Cliente', getClientFormHtml(client)); setupClientFormSubmit(id); } };
    function getClientFormHtml(data = null) { return `<form id="client-form" class="modal-form"><div class="form-group"><label>Nombre</label><input type="text" id="client-nombre" value="${data?.nombre || ''}" required></div><div class="form-group"><label>Teléfono</label><input type="text" id="client-telefono" value="${data?.telefono || ''}"></div><div class="form-group"><label>Dirección</label><input type="text" id="client-direccion" value="${data?.direccion || ''}"></div><div class="form-group"><label>Zona</label><input type="text" id="client-zona" value="${data?.zona || ''}"></div><div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button><button type="submit" class="btn-primary">${data ? 'Actualizar' : 'Guardar'}</button></div></form>`; }
    function setupClientFormSubmit(id = null) { document.getElementById('client-form').onsubmit = async (e) => { e.preventDefault(); const payload = { nombre: document.getElementById('client-nombre').value, telefono: document.getElementById('client-telefono').value, direccion: document.getElementById('client-direccion').value, zona: document.getElementById('client-zona').value }; const res = id ? await updateData(`clientes/${id}`, payload) : await postData('clientes/', payload); if (res) { closeModal(); showToast('success', id ? 'Cliente actualizado' : 'Cliente añadido', `${payload.nombre} ha sido ${id ? 'actualizado' : 'registrado'}.`); refreshView(); } }; }

    window.showEditServiceModal = async (id) => { const services = await fetchData('servicios/'); const s = services.find(x => x.id == id); if (s) { openModal('Editar Servicio', getServiceFormHtml(s)); setupServiceFormSubmit(id); } };
    function getServiceFormHtml(data = null) { return `<form id="service-form" class="modal-form"><div class="form-group"><label>Nombre</label><input type="text" id="service-nombre" value="${data?.nombre || ''}" required></div><div class="form-group"><label>Descripción</label><textarea id="service-desc" rows="2">${data?.descripcion || ''}</textarea></div><div class="form-group"><label>Precio</label><input type="number" id="service-precio" value="${data?.precio_base || 100}" required></div><div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button><button type="submit" class="btn-primary">${data ? 'Actualizar' : 'Guardar'}</button></div></form>`; }
    function setupServiceFormSubmit(id = null) { document.getElementById('service-form').onsubmit = async (e) => { e.preventDefault(); const payload = { nombre: document.getElementById('service-nombre').value, descripcion: document.getElementById('service-desc').value, precio_base: parseFloat(document.getElementById('service-precio').value) }; const res = id ? await updateData(`servicios/${id}`, payload) : await postData('servicios/', payload); if (res) { closeModal(); showToast('success', id ? 'Servicio actualizado' : 'Servicio añadido', `${payload.nombre} guardado correctamente.`); refreshView(); } }; }

    async function showNewPaymentModal() { const pedidos = await fetchData('pedidos/'); openModal('Registrar Pago', getPagoFormHtml(pedidos)); setupPagoFormSubmit(); }
    window.showEditPagoModal = async (id) => { const [payments, pedidos] = await Promise.all([fetchData('pagos/'), fetchData('pedidos/')]); const p = payments.find(x => x.id == id); if (p) { openModal('Editar Pago', getPagoFormHtml(pedidos, p)); setupPagoFormSubmit(id); } };
    function getPagoFormHtml(pedidos, data = null) { return `<form id="payment-form" class="modal-form"><div class="form-group"><label>Pedido</label><select id="payment-pedido" required>${pedidos.map(p => `<option value="${p.id}" ${p.id == data?.id_pedido ? 'selected' : ''}>Pedido #${p.id} - ${p.cliente?.nombre || 'N/A'}</option>`).join('')}</select></div><div class="form-group"><label>Monto</label><input type="number" id="payment-monto" value="${data?.monto || ''}" required></div><div class="form-group"><label>Método</label><select id="payment-tipo"><option value="Efectivo" ${data?.tipo_pago == 'Efectivo' ? 'selected' : ''}>Efectivo</option><option value="Transferencia" ${data?.tipo_pago == 'Transferencia' ? 'selected' : ''}>Transferencia</option><option value="Tarjeta" ${data?.tipo_pago == 'Tarjeta' ? 'selected' : ''}>Tarjeta</option></select></div><div class="form-group" style="display: flex; gap: 10px; align-items: center;"><input type="checkbox" id="payment-anticipo" ${data?.es_anticipo ? 'checked' : ''} style="width: auto;"><label style="margin: 0;">Anticipo</label></div><div class="modal-footer"><button type="button" class="btn-secondary" onclick="closeModal()">Cancelar</button><button type="submit" class="btn-primary">${data ? 'Actualizar' : 'Registrar'}</button></div></form>`; }
    function setupPagoFormSubmit(id = null) { document.getElementById('payment-form').onsubmit = async (e) => { e.preventDefault(); const payload = { id_pedido: parseInt(document.getElementById('payment-pedido').value), monto: parseFloat(document.getElementById('payment-monto').value), tipo_pago: document.getElementById('payment-tipo').value, es_anticipo: document.getElementById('payment-anticipo').checked, fecha: new Date().toISOString() }; const res = id ? await updateData(`pagos/${id}`, payload) : await postData('pagos/', payload); if (res) { closeModal(); showToast('success', id ? 'Pago actualizado' : 'Pago registrado', `$${payload.monto} vía ${payload.tipo_pago}`); refreshView(); } }; }

    async function renderReportes() {
        const [pedidos, pagos, clientes] = await Promise.all([
            fetchData('pedidos/'), fetchData('pagos/'), fetchData('clientes/')
        ]);

        const totalVentas = pedidos.reduce((acc, p) => acc + (p.total || 0), 0);
        const totalCobrado = pagos.reduce((acc, p) => acc + (p.monto || 0), 0);
        const promedio = totalVentas / (pedidos.length || 1);
        const pendientes = pedidos.filter(p => p.estado?.toLowerCase() === 'pendiente').length;
        const enProceso = pedidos.filter(p => p.estado?.toLowerCase() === 'en proceso').length;
        const listos = pedidos.filter(p => p.estado?.toLowerCase() === 'listo').length;
        const entregados = pedidos.filter(p => p.estado?.toLowerCase() === 'entregado').length;
        const totalP = pedidos.length || 1;
        const porPendientes = ((pendientes / totalP) * 100).toFixed(0);
        const porProceso = ((enProceso / totalP) * 100).toFixed(0);
        const porListos = ((listos / totalP) * 100).toFixed(0);
        const porEntregados = ((entregados / totalP) * 100).toFixed(0);

        // Monthly revenue (last 6 months)
        const months = [];
        const now = new Date();
        for (let i = 5; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const label = d.toLocaleDateString('es-DO', { month: 'short' }).replace('.', '');
            const monthPedidos = pedidos.filter(p => {
                if (!p.fecha_creacion) return false;
                const pd = new Date(p.fecha_creacion);
                return pd.getMonth() === d.getMonth() && pd.getFullYear() === d.getFullYear();
            });
            const monthTotal = monthPedidos.reduce((acc, p) => acc + (p.total || 0), 0);
            months.push({ label: label.charAt(0).toUpperCase() + label.slice(1), total: monthTotal });
        }
        const maxMonth = Math.max(...months.map(m => m.total), 1);

        // Top clients by spending
        const clientMap = {};
        pedidos.forEach(p => {
            const name = p.cliente?.nombre || 'Desconocido';
            clientMap[name] = (clientMap[name] || 0) + (p.total || 0);
        });
        const topClients = Object.entries(clientMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
        const maxClientSpend = topClients[0]?.[1] || 1;

        // Donut chart segments
        const donutSegments = buildDonutSegments([
            { pct: +porPendientes, color: '#3b82f6' },
            { pct: +porProceso,    color: '#f97316' },
            { pct: +porListos,     color: '#059669' },
            { pct: +porEntregados, color: '#94a3b8' }
        ]);

        // Recent activity
        const recentPedidos = [...pedidos].sort((a, b) => new Date(b.fecha_creacion || 0) - new Date(a.fecha_creacion || 0)).slice(0, 6);

        pageContent.innerHTML = `
        <div class="rpt">
            <!-- KPI CARDS ROW -->
            <div class="rpt-kpi-row">
                <div class="rpt-kpi" style="--delay: 0">
                    <div class="rpt-kpi-icon" style="background: var(--green-50); color: var(--primary); border: 1px solid var(--green-200);">
                        <span class="material-symbols-rounded">account_balance_wallet</span>
                    </div>
                    <div class="rpt-kpi-data">
                        <span class="rpt-kpi-label">Ingresos Totales</span>
                        <span class="rpt-kpi-value">$${totalVentas.toLocaleString('es-DO', {minimumFractionDigits: 2})}</span>
                    </div>
                    <div class="rpt-kpi-trend up">
                        <span class="material-symbols-rounded">trending_up</span>
                    </div>
                </div>
                <div class="rpt-kpi" style="--delay: 1">
                    <div class="rpt-kpi-icon" style="background: var(--info-bg); color: var(--info); border: 1px solid var(--info-border);">
                        <span class="material-symbols-rounded">receipt_long</span>
                    </div>
                    <div class="rpt-kpi-data">
                        <span class="rpt-kpi-label">Total Pedidos</span>
                        <span class="rpt-kpi-value">${pedidos.length}</span>
                    </div>
                    <div class="rpt-kpi-badge">${pendientes} pendientes</div>
                </div>
                <div class="rpt-kpi" style="--delay: 2">
                    <div class="rpt-kpi-icon" style="background: var(--warning-bg); color: var(--warning); border: 1px solid var(--warning-border);">
                        <span class="material-symbols-rounded">payments</span>
                    </div>
                    <div class="rpt-kpi-data">
                        <span class="rpt-kpi-label">Total Cobrado</span>
                        <span class="rpt-kpi-value">$${totalCobrado.toLocaleString('es-DO', {minimumFractionDigits: 2})}</span>
                    </div>
                    <div class="rpt-kpi-trend ${totalCobrado >= totalVentas ? 'up' : 'down'}">
                        <span class="material-symbols-rounded">${totalCobrado >= totalVentas ? 'check_circle' : 'warning'}</span>
                    </div>
                </div>
                <div class="rpt-kpi" style="--delay: 3">
                    <div class="rpt-kpi-icon" style="background: #f5f3ff; color: #7c3aed; border: 1px solid #ddd6fe;">
                        <span class="material-symbols-rounded">group</span>
                    </div>
                    <div class="rpt-kpi-data">
                        <span class="rpt-kpi-label">Clientes Activos</span>
                        <span class="rpt-kpi-value">${clientes.length}</span>
                    </div>
                    <div class="rpt-kpi-badge">Promedio $${promedio.toFixed(0)}</div>
                </div>
            </div>

            <!-- CHARTS ROW -->
            <div class="rpt-charts-row">
                <!-- BAR CHART: Monthly Revenue -->
                <div class="rpt-panel rpt-panel-wide">
                    <div class="rpt-panel-header">
                        <div>
                            <h3>Ingresos Mensuales</h3>
                            <p class="rpt-panel-sub">Últimos 6 meses</p>
                        </div>
                        <div class="rpt-panel-tag">
                            <span class="material-symbols-rounded">bar_chart</span> Tendencia
                        </div>
                    </div>
                    <div class="rpt-bar-chart">
                        ${months.map((m, i) => `
                        <div class="rpt-bar-col" style="--bar-delay: ${i}">
                            <div class="rpt-bar-value">$${m.total > 0 ? m.total.toLocaleString('es-DO') : '0'}</div>
                            <div class="rpt-bar-track">
                                <div class="rpt-bar-fill" style="--bar-height: ${Math.max((m.total / maxMonth) * 100, 4)}%"></div>
                            </div>
                            <span class="rpt-bar-label">${m.label}</span>
                        </div>`).join('')}
                    </div>
                </div>

                <!-- DONUT CHART: Status Distribution -->
                <div class="rpt-panel">
                    <div class="rpt-panel-header">
                        <div>
                            <h3>Estado de Pedidos</h3>
                            <p class="rpt-panel-sub">Distribución actual</p>
                        </div>
                    </div>
                    <div class="rpt-donut-container">
                        <div class="rpt-donut">
                            <svg viewBox="0 0 36 36" class="rpt-donut-svg">
                                ${donutSegments}
                            </svg>
                            <div class="rpt-donut-center">
                                <span class="rpt-donut-number">${pedidos.length}</span>
                                <span class="rpt-donut-text">Total</span>
                            </div>
                        </div>
                        <div class="rpt-donut-legend">
                            <div class="rpt-legend-item"><span class="rpt-legend-dot" style="background: #3b82f6;"></span> Pendientes <strong>${pendientes}</strong></div>
                            <div class="rpt-legend-item"><span class="rpt-legend-dot" style="background: #f97316;"></span> En Proceso <strong>${enProceso}</strong></div>
                            <div class="rpt-legend-item"><span class="rpt-legend-dot" style="background: #059669;"></span> Listos <strong>${listos}</strong></div>
                            <div class="rpt-legend-item"><span class="rpt-legend-dot" style="background: #94a3b8;"></span> Entregados <strong>${entregados}</strong></div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- BOTTOM ROW -->
            <div class="rpt-charts-row">
                <!-- TOP CLIENTS -->
                <div class="rpt-panel">
                    <div class="rpt-panel-header">
                        <div>
                            <h3>Top Clientes</h3>
                            <p class="rpt-panel-sub">Por volumen de ventas</p>
                        </div>
                        <div class="rpt-panel-tag">
                            <span class="material-symbols-rounded">emoji_events</span> Ranking
                        </div>
                    </div>
                    <div class="rpt-top-clients">
                        ${topClients.length === 0 ? '<p style="color:var(--text-tertiary);text-align:center;padding:24px;">Sin datos aún</p>' :
                        topClients.map((c, i) => `
                        <div class="rpt-client-row" style="--row-delay: ${i}">
                            <div class="rpt-client-rank ${i < 3 ? 'rpt-rank-top' : ''}">${i + 1}</div>
                            <div class="rpt-client-info">
                                <span class="rpt-client-name">${c[0]}</span>
                                <div class="rpt-client-bar-track">
                                    <div class="rpt-client-bar-fill" style="--fill-w: ${(c[1] / maxClientSpend) * 100}%"></div>
                                </div>
                            </div>
                            <span class="rpt-client-amount">$${c[1].toLocaleString('es-DO')}</span>
                        </div>`).join('')}
                    </div>
                </div>

                <!-- RECENT ACTIVITY -->
                <div class="rpt-panel">
                    <div class="rpt-panel-header">
                        <div>
                            <h3>Actividad Reciente</h3>
                            <p class="rpt-panel-sub">Últimos pedidos creados</p>
                        </div>
                    </div>
                    <div class="rpt-activity">
                        ${recentPedidos.length === 0 ? '<p style="color:var(--text-tertiary);text-align:center;padding:24px;">Sin actividad</p>' :
                        recentPedidos.map((p, i) => `
                        <div class="rpt-activity-item" style="--act-delay: ${i}">
                            <div class="rpt-activity-dot ${(p.estado?.toLowerCase() || 'pendiente').replace(' ', '-')}"></div>
                            <div class="rpt-activity-body">
                                <span class="rpt-activity-title">Pedido #${p.id} — ${p.cliente?.nombre || 'Cliente'}</span>
                                <span class="rpt-activity-meta">${p.detalles?.[0]?.servicio?.nombre || 'Servicio'} · $${p.total || 0} · ${formatDate(p.fecha_creacion)}</span>
                            </div>
                            <span class="status-badge status-${(p.estado?.toLowerCase() || 'pendiente').replace(' ', '-')}">${p.estado || 'Pendiente'}</span>
                        </div>`).join('')}
                    </div>
                </div>
            </div>
        </div>`;
    }

    // Helper: Build SVG donut segments
    function buildDonutSegments(segments) {
        const radius = 15.915;
        const circumference = 2 * Math.PI * radius;
        let accumulated = 0;
        let svgParts = '';
        segments.forEach(seg => {
            if (seg.pct <= 0) { accumulated += seg.pct; return; }
            const dashLen = (seg.pct / 100) * circumference;
            const gapLen = circumference - dashLen;
            const offset = circumference - (accumulated / 100) * circumference + (circumference * 0.25);
            svgParts += `<circle cx="18" cy="18" r="${radius}" fill="none" stroke="${seg.color}" stroke-width="3.5"
                stroke-dasharray="${dashLen} ${gapLen}" stroke-dashoffset="${offset}" stroke-linecap="round"
                class="rpt-donut-segment" style="--seg-delay: ${accumulated}"/>`;
            accumulated += seg.pct;
        });
        if (accumulated === 0) {
            svgParts = `<circle cx="18" cy="18" r="${radius}" fill="none" stroke="#e5e7eb" stroke-width="3.5"/>`;
        }
        return svgParts;
    }

    // ── SETTINGS PAGE ──
    function renderConfiguracion() {
        const user = localStorage.getItem('user') || 'Admin';
        const loginTime = localStorage.getItem('login_time');
        const pedidos = LocalDB.getAll(LocalDB.PEDIDOS);
        const clientes = LocalDB.getAll(LocalDB.CLIENTES);

        pageContent.innerHTML = `
        <style>
            .settings-header-banner {
                background: linear-gradient(135deg, var(--primary) 0%, var(--green-800) 100%);
                color: white;
                border-radius: 16px;
                padding: 32px;
                margin-bottom: 24px;
                display: flex;
                align-items: center;
                gap: 24px;
                box-shadow: 0 10px 30px rgba(0,0,0,0.1);
                animation: slideDown 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
            }
            .settings-header-icon {
                font-size: 4rem;
                background: rgba(255,255,255,0.1);
                padding: 16px;
                border-radius: 20px;
                backdrop-filter: blur(10px);
                border: 1px solid rgba(255,255,255,0.2);
            }
            .settings-header-info h2 {
                font-size: 2rem;
                margin-bottom: 8px;
                font-weight: 800;
            }
            .settings-header-info p {
                opacity: 0.8;
                font-size: 1.1rem;
            }
            .settings-grid-epic {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
                gap: 24px;
            }
            .settings-card-epic {
                background: var(--surface);
                border-radius: 16px;
                padding: 24px;
                border: 1px solid var(--border);
                box-shadow: 0 4px 20px rgba(0,0,0,0.03);
                transition: all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
                animation: fadeInUp 0.5s ease-out both;
                position: relative;
                overflow: hidden;
            }
            .settings-card-epic:hover {
                transform: translateY(-5px);
                box-shadow: 0 12px 30px rgba(0,0,0,0.08);
                border-color: var(--primary);
            }
            .settings-card-epic::before {
                content: '';
                position: absolute;
                top: 0; left: 0; width: 100%; height: 4px;
                background: linear-gradient(90deg, var(--primary), #a855f7);
                opacity: 0;
                transition: opacity 0.3s;
            }
            .settings-card-epic:hover::before {
                opacity: 1;
            }
            .epic-icon-wrapper {
                width: 48px;
                height: 48px;
                border-radius: 12px;
                display: flex;
                align-items: center;
                justify-content: center;
                margin-bottom: 20px;
                font-size: 1.5rem;
            }
            .epic-icon-user { background: #e0e7ff; color: #4f46e5; }
            .epic-icon-db { background: #dcfce7; color: #16a34a; }
            .epic-icon-info { background: #f3e8ff; color: #9333ea; }
            .epic-icon-danger { background: #fee2e2; color: #dc2626; }
            
            .settings-card-epic h3 {
                font-size: 1.25rem;
                font-weight: 700;
                color: var(--text-primary);
                margin-bottom: 16px;
            }
            .epic-row {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 12px 0;
                border-bottom: 1px dashed var(--border);
            }
            .epic-row:last-child {
                border-bottom: none;
                padding-bottom: 0;
            }
            .epic-label {
                font-weight: 600;
                color: var(--text-primary);
                font-size: 0.95rem;
            }
            .epic-desc {
                font-size: 0.8rem;
                color: var(--text-tertiary);
                margin-top: 2px;
            }
            .epic-value {
                font-weight: 700;
                color: var(--primary);
                background: var(--bg-body);
                padding: 4px 10px;
                border-radius: 8px;
                font-size: 0.9rem;
            }
            .btn-epic-danger {
                background: linear-gradient(135deg, #ef4444, #b91c1c);
                color: white;
                border: none;
                padding: 10px 16px;
                border-radius: 8px;
                font-weight: 600;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 8px;
                transition: transform 0.2s, box-shadow 0.2s;
            }
            .btn-epic-danger:hover {
                transform: scale(1.05);
                box-shadow: 0 4px 15px rgba(239, 68, 68, 0.4);
            }
        </style>

        <div class="settings-header-banner">
            <span class="material-symbols-rounded settings-header-icon">admin_panel_settings</span>
            <div class="settings-header-info">
                <h2>Centro de Control</h2>
                <p>Gestiona tu perfil, bases de datos y preferencias del sistema</p>
            </div>
        </div>

        <div class="settings-grid-epic">
            <div class="settings-card-epic" style="animation-delay: 0.1s">
                <div class="epic-icon-wrapper epic-icon-user">
                    <span class="material-symbols-rounded">person</span>
                </div>
                <h3>Perfil de Usuario</h3>
                <div class="epic-row">
                    <div><div class="epic-label">Nombre</div><div class="epic-desc">Nombre de acceso</div></div>
                    <span class="epic-value">${user}</span>
                </div>
                <div class="epic-row">
                    <div><div class="epic-label">Rol</div><div class="epic-desc">Nivel de acceso</div></div>
                    <span class="epic-value" style="color:#059669;background:#d1fae5;">Administrador</span>
                </div>
                <div class="epic-row">
                    <div><div class="epic-label">Última sesión</div><div class="epic-desc">Registro de ingreso</div></div>
                    <span class="epic-value" style="color:#64748b;background:#f1f5f9;">${loginTime ? formatDate(loginTime) : 'Ahora'}</span>
                </div>
            </div>

            <div class="settings-card-epic" style="animation-delay: 0.2s">
                <div class="epic-icon-wrapper epic-icon-db">
                    <span class="material-symbols-rounded">database</span>
                </div>
                <h3>Almacenamiento Local</h3>
                <div class="epic-row">
                    <div><div class="epic-label">Pedidos en caché</div><div class="epic-desc">Registros totales</div></div>
                    <span class="epic-value">${pedidos.length}</span>
                </div>
                <div class="epic-row">
                    <div><div class="epic-label">Clientes en caché</div><div class="epic-desc">Registros totales</div></div>
                    <span class="epic-value">${clientes.length}</span>
                </div>
                <div class="epic-row">
                    <div><div class="epic-label">Modo Activo</div><div class="epic-desc">Estado de persistencia</div></div>
                    <span class="epic-value" style="color:#d97706;background:#fef3c7;">LocalStorage</span>
                </div>
            </div>

            <div class="settings-card-epic" style="animation-delay: 0.3s">
                <div class="epic-icon-wrapper epic-icon-info">
                    <span class="material-symbols-rounded">rocket_launch</span>
                </div>
                <h3>Acerca del Sistema</h3>
                <div class="epic-row">
                    <div><div class="epic-label">Versión de Build</div><div class="epic-desc">Canal estable</div></div>
                    <span class="epic-value">v2.0 PRO</span>
                </div>
                <div class="epic-row">
                    <div><div class="epic-label">Desarrollado por</div><div class="epic-desc">Arquitectura y Diseño</div></div>
                    <span class="epic-value" style="background: linear-gradient(90deg, #4f46e5, #9333ea); color: white; border-radius: 20px; padding: 4px 12px; box-shadow: 0 2px 10px rgba(147, 51, 234, 0.3);">ORDER DESING</span>
                </div>
            </div>

            <div class="settings-card-epic" style="animation-delay: 0.4s; border: 1px solid #fecaca; background: #fffcfc;">
                <div class="epic-icon-wrapper epic-icon-danger">
                    <span class="material-symbols-rounded">warning</span>
                </div>
                <h3 style="color: #dc2626;">Zona de Riesgo</h3>
                <div class="epic-row">
                    <div style="flex:1;">
                        <div class="epic-label">Restaurar de fábrica</div>
                        <div class="epic-desc" style="margin-bottom:12px;">Eliminará todos los registros y restaurará los datos de prueba iniciales.</div>
                        <button class="btn-epic-danger" id="btn-reset-demo">
                            <span class="material-symbols-rounded">delete_sweep</span> Purgar Datos
                        </button>
                    </div>
                </div>
            </div>
        </div>`;

        document.getElementById('btn-reset-demo')?.addEventListener('click', () => {
            LocalDB.resetDemo();
            showToast('success', 'Datos restaurados', 'Los datos de demostración han sido restablecidos.');
            renderConfiguracion();
        });
    }

    // ── DAL (Data Access Layer) ──
    async function fetchData(endpoint) {
        if (USE_LOCAL_STORAGE) {
            const key = endpoint.replace('/', '').toUpperCase();
            return LocalDB.getAll(LocalDB[key]) || [];
        }
        try {
            const r = await fetch(`${API_URL}/${endpoint}`);
            return r.ok ? await r.json() : [];
        } catch (e) { return []; }
    }

    async function postData(endpoint, payload) {
        if (USE_LOCAL_STORAGE) {
            const key = endpoint.replace('/', '').toUpperCase();
            return LocalDB.add(LocalDB[key], payload);
        }
        return await apiRequest(endpoint, 'POST', payload);
    }

    async function updateData(endpoint, payload) {
        const [path, id] = endpoint.split('/');
        if (USE_LOCAL_STORAGE) {
            LocalDB.update(LocalDB[path.toUpperCase()], id, payload);
            return true;
        }
        return await apiRequest(endpoint, 'PATCH', payload);
    }

    async function apiRequest(endpoint, method, payload) {
        try {
            const r = await fetch(`${API_URL}/${endpoint}`, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (!r.ok) throw new Error((await r.json()).detail || 'Error');
            return await r.json();
        } catch (e) {
            showToast('error', 'Error', e.message);
            return null;
        }
    }

    function formatDate(dateStr) {
        if (!dateStr) return 'N/A';
        const d = new Date(dateStr);
        return d.toLocaleDateString('es-DO', { day: '2-digit', month: '2-digit', year: 'numeric' });
    }

    // ── TOAST NOTIFICATION SYSTEM ──
    function showToast(type, title, message) {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const icons = { success: 'check_circle', error: 'error', info: 'info', warning: 'warning' };
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <div class="toast-icon"><span class="material-symbols-rounded">${icons[type] || 'info'}</span></div>
            <div class="toast-body">
                <div class="toast-title">${title}</div>
                ${message ? `<div class="toast-msg">${message}</div>` : ''}
            </div>
            <button class="toast-close" onclick="this.parentElement.classList.add('removing'); setTimeout(() => this.parentElement.remove(), 300);">
                <span class="material-symbols-rounded">close</span>
            </button>
        `;
        container.appendChild(toast);

        // Auto dismiss
        setTimeout(() => {
            if (toast.parentElement) {
                toast.classList.add('removing');
                setTimeout(() => toast.remove(), 300);
            }
        }, 4000);
    }

    // ── LOADING SKELETON ──
    function showLoading() {
        pageContent.innerHTML = `
            <div class="page-loading">
                <div class="skel-row">
                    <div class="skel-block"></div>
                    <div class="skel-block"></div>
                    <div class="skel-block"></div>
                    <div class="skel-block"></div>
                </div>
                <div class="skel-row">
                    <div class="skel-block tall"></div>
                    <div class="skel-block tall"></div>
                </div>
            </div>
        `;
    }

    // ── DYNAMIC USERNAME ──
    const sidebarUsername = document.getElementById('sidebar-username');
    if (savedUser && sidebarUsername) {
        sidebarUsername.textContent = savedUser;
    }

    // ── LOGOUT ──
    document.getElementById('btn-logout')?.addEventListener('click', () => {
        localStorage.removeItem('user');
        localStorage.removeItem('user_role');
        localStorage.removeItem('login_time');
        window.location.href = 'index.html';
    });

    // ── NOTIFICATION DROPDOWN ──
    document.getElementById('btn-notifications')?.addEventListener('click', () => {
        const pedidos = LocalDB.getAll(LocalDB.PEDIDOS);
        const pending = pedidos.filter(p => p.estado?.toLowerCase() === 'pendiente');
        const late = pedidos.filter(p => {
            if (!p.fecha_entrega_estimada) return false;
            return new Date(p.fecha_entrega_estimada) < new Date() && p.estado?.toLowerCase() !== 'entregado';
        });

        let notifHtml = '<div style="display:flex;flex-direction:column;gap:12px;">';
        if (pending.length > 0) {
            notifHtml += `<div style="display:flex;align-items:center;gap:12px;padding:12px;background:var(--info-bg);border-radius:var(--radius-md);border:1px solid var(--info-border);">
                <span class="material-symbols-rounded" style="color:var(--info);">pending_actions</span>
                <div><strong>${pending.length} pedido(s) pendiente(s)</strong><br><span style="font-size:0.78rem;color:var(--text-secondary);">Requieren atención inmediata</span></div>
            </div>`;
        }
        if (late.length > 0) {
            notifHtml += `<div style="display:flex;align-items:center;gap:12px;padding:12px;background:var(--danger-bg);border-radius:var(--radius-md);border:1px solid var(--danger-border);">
                <span class="material-symbols-rounded" style="color:var(--danger);">schedule</span>
                <div><strong>${late.length} pedido(s) atrasado(s)</strong><br><span style="font-size:0.78rem;color:var(--text-secondary);">Pasaron su fecha de entrega</span></div>
            </div>`;
        }
        if (pending.length === 0 && late.length === 0) {
            notifHtml += `<div style="text-align:center;padding:20px;color:var(--text-tertiary);">
                <span class="material-symbols-rounded" style="font-size:2.5rem;display:block;margin-bottom:8px;">notifications_off</span>
                Todo al día — sin alertas pendientes
            </div>`;
        }
        notifHtml += '</div>';
        openModal('Notificaciones', notifHtml);
    });

    // ── Update refreshView to include new pages ──
    function refreshView(query = '') {
        const q = query || searchInput.value.toLowerCase();
        // Show skeleton briefly for that polished feel
        showLoading();
        setTimeout(() => {
            switch(currentView) {
                case 'dashboard':      renderDashboard(q); break;
                case 'pedidos':        renderPedidos(q); break;
                case 'clientes':       renderClientes(q); break;
                case 'catalogo':       renderCatalogo(q); break;
                case 'pagos':          renderPagos(q); break;
                case 'reportes':       renderReportes(); break;
                case 'configuracion':  renderConfiguracion(); break;
                default:               renderDashboard(q);
            }
        }, 250);
    }

    // ── Expose globals & boot ──
    window.showConfirmDelete = showConfirmDelete;
    window.closeModal = closeModal;
    window.showToast = showToast;

    // Show welcome toast on first load
    if (savedUser) {
        setTimeout(() => {
            showToast('success', `¡Bienvenido, ${savedUser}!`, 'Sesión iniciada correctamente.');
        }, 500);
    }

    renderDashboard();

    // ── MOBILE MENU LOGIC ──
    const menuToggle = document.getElementById('menu-toggle');
    const sidebar = document.getElementById('sidebar');
    const sidebarOverlay = document.getElementById('sidebar-overlay');

    if (menuToggle && sidebar && sidebarOverlay) {
        const toggleMenu = () => {
            sidebar.classList.toggle('active');
            sidebarOverlay.classList.toggle('active');
            document.body.style.overflow = sidebar.classList.contains('active') ? 'hidden' : '';
        };

        menuToggle.addEventListener('click', toggleMenu);
        sidebarOverlay.addEventListener('click', toggleMenu);

        // Close menu when clicking a nav item on mobile
        navItems.forEach(item => {
            item.addEventListener('click', () => {
                if (window.innerWidth <= 1024) toggleMenu();
            });
        });
    }
});

