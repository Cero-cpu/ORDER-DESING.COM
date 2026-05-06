/* ═══════════════════════════════════════════════════════════════
   ORDER DESIGN — Local Storage Engine + Demo Data Seed
   Fully self-contained, no backend needed (GitHub Pages ready)
   ═══════════════════════════════════════════════════════════════ */

const LocalDB = {
    PEDIDOS:   'od_pedidos',
    CLIENTES:  'od_clientes',
    SERVICIOS: 'od_servicios',
    PAGOS:     'od_pagos',

    init() {
        // Always seed demo data if empty
        if (!localStorage.getItem(this.CLIENTES) || JSON.parse(localStorage.getItem(this.CLIENTES)).length === 0) {
            this._seedDemoData();
        }
        // Ensure all keys exist
        [this.PEDIDOS, this.CLIENTES, this.SERVICIOS, this.PAGOS].forEach(key => {
            if (!localStorage.getItem(key)) localStorage.setItem(key, '[]');
        });
    },

    _seedDemoData() {
        // ── CLIENTES ──
        const clientes = [
            { id: 1001, nombre: 'Carlos Méndez',    telefono: '809-555-1234', direccion: 'Av. 27 de Febrero #45',   zona: 'Bonao Centro' },
            { id: 1002, nombre: 'María Santos',     telefono: '829-555-5678', direccion: 'Calle Duarte #12',        zona: 'La Vega' },
            { id: 1003, nombre: 'Roberto Peña',     telefono: '849-555-9012', direccion: 'Sector Los Jardines',     zona: 'Santiago' },
            { id: 1004, nombre: 'Ana García',       telefono: '809-555-3456', direccion: 'Residencial El Edén',     zona: 'Bonao Norte' },
            { id: 1005, nombre: 'Luis Hernández',   telefono: '829-555-7890', direccion: 'Plaza Central, Local 8',  zona: 'Moca' },
            { id: 1006, nombre: 'Sofía Ramírez',    telefono: '849-555-2345', direccion: 'Calle Restauración #30',  zona: 'Bonao Centro' },
            { id: 1007, nombre: 'Miguel Torres',    telefono: '809-555-6789', direccion: 'Urb. Villa Rosa',         zona: 'Santo Domingo' },
            { id: 1008, nombre: 'Daniela Cruz',     telefono: '829-555-0123', direccion: 'Av. Independencia #88',   zona: 'San Francisco' },
        ];

        // ── SERVICIOS ──
        const servicios = [
            { id: 2001, nombre: 'Autógrafo Premium',     descripcion: 'Diseño de firma personalizada con acabado especial',  precio_base: 800 },
            { id: 2002, nombre: 'Estampado Camiseta',     descripcion: 'Impresión full color en camisetas de algodón',       precio_base: 450 },
            { id: 2003, nombre: 'Logo Empresarial',       descripcion: 'Diseño de logotipo profesional con manual de marca', precio_base: 2500 },
            { id: 2004, nombre: 'Tarjetas de Presentación',descripcion: 'Diseño e impresión (500 unidades)',                 precio_base: 1200 },
            { id: 2005, nombre: 'Banner Publicitario',    descripcion: 'Diseño e impresión de banner 3x6 pies',              precio_base: 1800 },
            { id: 2006, nombre: 'Branding Completo',      descripcion: 'Logo + tarjetas + papelería + redes sociales',       precio_base: 5000 },
        ];

        // ── PEDIDOS (spread across last 5 months for chart data) ──
        const now = new Date();
        const monthAgo = (m) => {
            const d = new Date(now);
            d.setMonth(d.getMonth() - m);
            d.setDate(Math.floor(Math.random() * 20) + 5);
            return d.toISOString();
        };

        const pedidos = [
            {
                id: 3001, id_cliente: 1001, estado: 'Entregado', total: 800,
                fecha_creacion: monthAgo(5), fecha_entrega_estimada: monthAgo(4),
                notas_internas: 'Diseño con colores corporativos del cliente',
                cliente: clientes[0],
                detalles: [{ id_servicio: 2001, cantidad: 1, precio_final: 800, servicio: servicios[0] }]
            },
            {
                id: 3002, id_cliente: 1002, estado: 'Entregado', total: 2500,
                fecha_creacion: monthAgo(4), fecha_entrega_estimada: monthAgo(3),
                notas_internas: 'Incluir versiones en positivo y negativo',
                cliente: clientes[1],
                detalles: [{ id_servicio: 2003, cantidad: 1, precio_final: 2500, servicio: servicios[2] }]
            },
            {
                id: 3003, id_cliente: 1003, estado: 'Entregado', total: 1800,
                fecha_creacion: monthAgo(4), fecha_entrega_estimada: monthAgo(3),
                notas_internas: 'Banner para evento deportivo',
                cliente: clientes[2],
                detalles: [{ id_servicio: 2005, cantidad: 1, precio_final: 1800, servicio: servicios[4] }]
            },
            {
                id: 3004, id_cliente: 1004, estado: 'Entregado', total: 1200,
                fecha_creacion: monthAgo(3), fecha_entrega_estimada: monthAgo(2),
                notas_internas: 'Papel satinado, esquinas redondeadas',
                cliente: clientes[3],
                detalles: [{ id_servicio: 2004, cantidad: 1, precio_final: 1200, servicio: servicios[3] }]
            },
            {
                id: 3005, id_cliente: 1005, estado: 'Entregado', total: 5000,
                fecha_creacion: monthAgo(3), fecha_entrega_estimada: monthAgo(2),
                notas_internas: 'Paquete completo para nueva pizzería',
                cliente: clientes[4],
                detalles: [{ id_servicio: 2006, cantidad: 1, precio_final: 5000, servicio: servicios[5] }]
            },
            {
                id: 3006, id_cliente: 1001, estado: 'Listo', total: 900,
                fecha_creacion: monthAgo(2), fecha_entrega_estimada: monthAgo(1),
                notas_internas: '3 camisetas estampadas con logo del equipo',
                cliente: clientes[0],
                detalles: [{ id_servicio: 2002, cantidad: 2, precio_final: 900, servicio: servicios[1] }]
            },
            {
                id: 3007, id_cliente: 1006, estado: 'Listo', total: 2500,
                fecha_creacion: monthAgo(1), fecha_entrega_estimada: monthAgo(0),
                notas_internas: 'Estilo minimalista, colores pasteles',
                cliente: clientes[5],
                detalles: [{ id_servicio: 2003, cantidad: 1, precio_final: 2500, servicio: servicios[2] }]
            },
            {
                id: 3008, id_cliente: 1007, estado: 'En proceso', total: 5000,
                fecha_creacion: monthAgo(1), fecha_entrega_estimada: monthAgo(0),
                notas_internas: 'Restaurante fusion, identidad moderna',
                cliente: clientes[6],
                detalles: [{ id_servicio: 2006, cantidad: 1, precio_final: 5000, servicio: servicios[5] }]
            },
            {
                id: 3009, id_cliente: 1008, estado: 'En proceso', total: 1800,
                fecha_creacion: monthAgo(0), fecha_entrega_estimada: new Date(now.getTime() + 7 * 86400000).toISOString(),
                notas_internas: 'Banner para inauguración de local',
                cliente: clientes[7],
                detalles: [{ id_servicio: 2005, cantidad: 1, precio_final: 1800, servicio: servicios[4] }]
            },
            {
                id: 3010, id_cliente: 1002, estado: 'Pendiente', total: 1200,
                fecha_creacion: monthAgo(0), fecha_entrega_estimada: new Date(now.getTime() + 10 * 86400000).toISOString(),
                notas_internas: 'Tarjetas para despacho de abogados',
                cliente: clientes[1],
                detalles: [{ id_servicio: 2004, cantidad: 1, precio_final: 1200, servicio: servicios[3] }]
            },
            {
                id: 3011, id_cliente: 1003, estado: 'Pendiente', total: 800,
                fecha_creacion: new Date().toISOString(), fecha_entrega_estimada: new Date(now.getTime() + 5 * 86400000).toISOString(),
                notas_internas: 'Autógrafo para equipo de béisbol',
                cliente: clientes[2],
                detalles: [{ id_servicio: 2001, cantidad: 1, precio_final: 800, servicio: servicios[0] }]
            },
            {
                id: 3012, id_cliente: 1006, estado: 'Pendiente', total: 450,
                fecha_creacion: new Date().toISOString(), fecha_entrega_estimada: new Date(now.getTime() + 3 * 86400000).toISOString(),
                notas_internas: 'Camiseta personalizada para cumpleaños',
                cliente: clientes[5],
                detalles: [{ id_servicio: 2002, cantidad: 1, precio_final: 450, servicio: servicios[1] }]
            },
        ];

        // ── PAGOS ──
        const pagos = [
            { id: 4001, id_pedido: 3001, monto: 800,  tipo_pago: 'Efectivo',      es_anticipo: false, fecha: monthAgo(5) },
            { id: 4002, id_pedido: 3002, monto: 1500, tipo_pago: 'Transferencia', es_anticipo: true,  fecha: monthAgo(4) },
            { id: 4003, id_pedido: 3002, monto: 1000, tipo_pago: 'Transferencia', es_anticipo: false, fecha: monthAgo(3) },
            { id: 4004, id_pedido: 3003, monto: 1800, tipo_pago: 'Efectivo',      es_anticipo: false, fecha: monthAgo(4) },
            { id: 4005, id_pedido: 3004, monto: 600,  tipo_pago: 'Tarjeta',       es_anticipo: true,  fecha: monthAgo(3) },
            { id: 4006, id_pedido: 3004, monto: 600,  tipo_pago: 'Efectivo',      es_anticipo: false, fecha: monthAgo(2) },
            { id: 4007, id_pedido: 3005, monto: 2500, tipo_pago: 'Transferencia', es_anticipo: true,  fecha: monthAgo(3) },
            { id: 4008, id_pedido: 3005, monto: 2500, tipo_pago: 'Transferencia', es_anticipo: false, fecha: monthAgo(2) },
            { id: 4009, id_pedido: 3006, monto: 900,  tipo_pago: 'Efectivo',      es_anticipo: false, fecha: monthAgo(2) },
            { id: 4010, id_pedido: 3008, monto: 2500, tipo_pago: 'Transferencia', es_anticipo: true,  fecha: monthAgo(0) },
        ];

        localStorage.setItem(this.CLIENTES,  JSON.stringify(clientes));
        localStorage.setItem(this.SERVICIOS, JSON.stringify(servicios));
        localStorage.setItem(this.PEDIDOS,   JSON.stringify(pedidos));
        localStorage.setItem(this.PAGOS,     JSON.stringify(pagos));
    },

    // ── Reset to demo data ──
    resetDemo() {
        [this.PEDIDOS, this.CLIENTES, this.SERVICIOS, this.PAGOS].forEach(k => localStorage.removeItem(k));
        this._seedDemoData();
    },

    getAll(key) {
        return JSON.parse(localStorage.getItem(key) || '[]');
    },

    save(key, data) {
        localStorage.setItem(key, JSON.stringify(data));
    },

    add(key, item) {
        const data = this.getAll(key);
        item.id = Date.now();
        if (key === this.PEDIDOS) {
            item.fecha_creacion = new Date().toISOString();
            if (!item.estado) item.estado = 'Pendiente';
            item.total = item.detalles.reduce((acc, d) => acc + (d.precio_final || 0), 0);
            const clients = this.getAll(this.CLIENTES);
            const services = this.getAll(this.SERVICIOS);
            item.cliente = clients.find(c => c.id == item.id_cliente) || { nombre: 'N/A' };
            item.detalles = item.detalles.map(d => ({
                ...d,
                servicio: services.find(s => s.id == d.id_servicio) || { nombre: 'Servicio' }
            }));
        }
        data.push(item);
        this.save(key, data);
        return item;
    },

    delete(key, id) {
        let data = this.getAll(key);
        data = data.filter(item => Number(item.id) !== Number(id));
        this.save(key, data);
    },

    update(key, id, updates) {
        let data = this.getAll(key);
        const index = data.findIndex(item => Number(item.id) === Number(id));
        if (index !== -1) {
            data[index] = { ...data[index], ...updates };
            this.save(key, data);
            return data[index];
        }
        return null;
    }
};

LocalDB.init();
window.LocalDB = LocalDB;
