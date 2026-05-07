import { ApiService } from './api.js';

const GA_COLOR = '#E37400';

function formatDuration(seconds) {
    const s = Math.round(seconds || 0);
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return m > 0 ? `${m}m ${rem}s` : `${rem}s`;
}

function sumMetrics(metrics) {
    return metrics.reduce((acc, m) => {
        acc.sessions          += m.sessions           || 0;
        acc.active_users      += m.active_users       || 0;
        acc.screen_page_views += m.screen_page_views  || 0;
        acc.key_events        += m.key_events         || 0;
        acc.event_count       += m.event_count        || 0;
        acc.new_users         += m.new_users          || 0;
        acc.total_revenue     += m.total_revenue      || 0;
        // Weighted averages
        acc._bounce_sum   += (m.bounce_rate          || 0) * (m.screen_page_views || 1);
        acc._dur_sum      += (m.avg_session_duration || 0) * (m.sessions          || 1);
        acc._views_total  += m.screen_page_views || 1;
        acc._sess_total   += m.sessions          || 1;
        return acc;
    }, {
        sessions: 0, active_users: 0, screen_page_views: 0,
        key_events: 0, event_count: 0, new_users: 0, total_revenue: 0,
        _bounce_sum: 0, _dur_sum: 0, _views_total: 0, _sess_total: 0,
    });
}

function groupBySource(metrics) {
    const map = {};
    for (const m of metrics) {
        const src = m.session_source || 'Directo';
        const med = m.session_medium || '(none)';
        const key = `${src}|||${med}`;
        if (!map[key]) {
            map[key] = {
                source: src, medium: med,
                sessions: 0, active_users: 0, screen_page_views: 0,
                key_events: 0, event_count: 0,
            };
        }
        map[key].sessions          += m.sessions           || 0;
        map[key].active_users      += m.active_users       || 0;
        map[key].screen_page_views += m.screen_page_views  || 0;
        map[key].key_events        += m.key_events         || 0;
        map[key].event_count       += m.event_count        || 0;
    }
    return Object.values(map).sort((a, b) => b.sessions - a.sessions);
}

export const AnalyticsView = {
    render: async () => {
        const today = new Date().toISOString().slice(0, 10);
        const thirtyAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

        return `
        <div class="space-y-6 animate-fade-in">
            <!-- Toast -->
            <div id="gaToast" class="hidden fixed top-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold text-white"></div>

            <!-- Header -->
            <div class="flex items-center justify-between">
                <div>
                    <h1 class="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <span class="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm" style="background:${GA_COLOR}">
                            <i class="fas fa-chart-line text-xs"></i>
                        </span>
                        Google Analytics 4
                    </h1>
                    <p class="text-sm text-gray-400 mt-1">Métricas de tráfico web y conversiones desde GA4.</p>
                </div>
            </div>

            <!-- Filtros -->
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-wrap gap-4 items-end">
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Propiedad GA4</label>
                    <select id="gaProperty" class="block px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white font-semibold text-gray-700 focus:outline-none focus:border-orange-400 min-w-[180px]">
                        <option value="">Cargando...</option>
                    </select>
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Desde</label>
                    <input type="date" id="gaStart" value="${thirtyAgo}"
                           class="block px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white text-gray-700 focus:outline-none focus:border-orange-400">
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Hasta</label>
                    <input type="date" id="gaEnd" value="${today}"
                           class="block px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white text-gray-700 focus:outline-none focus:border-orange-400">
                </div>
                <button id="gaApplyBtn"
                        class="px-5 py-2 rounded-lg text-sm font-bold text-white transition-all hover:opacity-80"
                        style="background:${GA_COLOR}">
                    Aplicar
                </button>
                <button id="gaSyncBtn"
                        class="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold border-2 transition-all hover:opacity-80"
                        style="border-color:${GA_COLOR}; color:${GA_COLOR}">
                    <i class="fas fa-sync-alt text-xs" id="gaSyncIcon"></i>
                    Sincronizar
                </button>
            </div>

            <!-- Banner -->
            <div id="gaBanner" class="hidden rounded-xl px-4 py-3 text-sm font-medium"></div>

            <!-- Aviso sin propiedad configurada -->
            <div id="gaNoProperty" class="hidden rounded-xl px-5 py-4 bg-orange-50 border border-orange-200 flex items-start gap-3">
                <i class="fas fa-exclamation-circle mt-0.5 flex-shrink-0" style="color:${GA_COLOR}"></i>
                <div class="text-sm text-orange-800">
                    <span class="font-bold">Sin propiedad GA4 configurada.</span>
                    Ve a <a href="/cuentas" data-link class="underline font-bold">Cuentas</a> y haz clic en "Seleccionar" en la tarjeta de Google Analytics para elegir qué sitio web sincronizar.
                </div>
            </div>

            <!-- Loading -->
            <div id="gaLoading" class="hidden flex flex-col items-center justify-center py-20 text-center">
                <div class="animate-spin rounded-full h-10 w-10 border-b-2 mb-4" style="border-color:${GA_COLOR}"></div>
                <p class="text-sm text-gray-400">Cargando métricas de Google Analytics...</p>
            </div>

            <!-- Estado vacío -->
            <div id="gaEmpty" class="hidden flex flex-col items-center justify-center py-16 text-center space-y-5">
                <div class="w-16 h-16 rounded-full bg-orange-50 flex items-center justify-center">
                    <i class="fas fa-chart-line text-2xl" style="color:${GA_COLOR}"></i>
                </div>
                <h3 class="text-lg font-bold text-gray-700">Sin datos sincronizados</h3>
                <p class="text-sm text-gray-400 max-w-sm">
                    Aún no hay métricas para el rango seleccionado. Sigue estos pasos:
                </p>
                <ol class="text-left text-sm text-gray-600 space-y-2 max-w-xs">
                    <li class="flex items-start gap-2">
                        <span class="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0 mt-0.5" style="background:${GA_COLOR}">1</span>
                        Ve a <a href="/cuentas" data-link class="font-bold underline mx-1" style="color:${GA_COLOR}">Cuentas</a> y conecta tu cuenta de Google.
                    </li>
                    <li class="flex items-start gap-2">
                        <span class="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0 mt-0.5" style="background:${GA_COLOR}">2</span>
                        Haz clic en "Seleccionar" en la tarjeta de Google Analytics para elegir una propiedad GA4.
                    </li>
                    <li class="flex items-start gap-2">
                        <span class="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0 mt-0.5" style="background:${GA_COLOR}">3</span>
                        Vuelve aquí y haz clic en "Sincronizar" para traer los datos.
                    </li>
                </ol>
                <button id="gaEmptySyncBtn"
                        class="mt-2 flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold text-white transition-all hover:opacity-80"
                        style="background:${GA_COLOR}">
                    <i class="fas fa-sync-alt text-xs"></i>
                    Sincronizar ahora
                </button>
            </div>

            <!-- Error -->
            <div id="gaError" class="hidden flex flex-col items-center justify-center py-20 text-center space-y-4">
                <i class="fas fa-exclamation-triangle text-3xl text-red-400"></i>
                <p id="gaErrorMsg" class="text-sm text-red-600 font-semibold"></p>
                <button id="gaRetryBtn" class="px-5 py-2 bg-red-50 text-red-600 rounded-lg text-sm font-bold hover:bg-red-100 transition-all">
                    Reintentar
                </button>
            </div>

            <!-- Contenido con datos -->
            <div id="gaContent" class="hidden space-y-6">

                <!-- Cards primarias -->
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                    ${[
                        { id: 'gaUsers',       label: 'Usuarios Activos',   icon: 'fa-users',         color: '#3b82f6' },
                        { id: 'gaEvents',      label: 'Eventos',            icon: 'fa-bolt',          color: '#0ea5e9' },
                        { id: 'gaConversions', label: 'Eventos Clave',      icon: 'fa-bullseye',      color: '#8b5cf6' },
                        { id: 'gaSessions',    label: 'Sesiones',           icon: 'fa-mouse-pointer', color: GA_COLOR },
                    ].map(c => `
                    <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                        <div class="flex items-center gap-2 mb-2">
                            <i class="fas ${c.icon} text-sm" style="color:${c.color}"></i>
                            <span class="text-[10px] uppercase font-bold text-gray-400">${c.label}</span>
                        </div>
                        <div id="${c.id}" class="text-2xl font-bold text-gray-900">—</div>
                    </div>`).join('')}
                </div>

                <!-- Cards secundarias -->
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                    ${[
                        { id: 'gaNewUsers',   label: 'Nuevos Usuarios',    icon: 'fa-user-plus',    color: '#f97316' },
                        { id: 'gaPageviews',  label: 'Vistas de Página',   icon: 'fa-eye',          color: '#10b981' },
                        { id: 'gaBounce',     label: 'Tasa de Rebote',     icon: 'fa-person-walking-arrow-right', color: '#ef4444' },
                        { id: 'gaDuration',   label: 'Duración Promedio',  icon: 'fa-clock',        color: '#6366f1' },
                    ].map(c => `
                    <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                        <div class="flex items-center gap-2 mb-2">
                            <i class="fas ${c.icon} text-sm" style="color:${c.color}"></i>
                            <span class="text-[10px] uppercase font-bold text-gray-400">${c.label}</span>
                        </div>
                        <div id="${c.id}" class="text-2xl font-bold text-gray-900">—</div>
                    </div>`).join('')}
                </div>

                <!-- Tabla de fuentes -->
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    <div class="px-6 py-4 border-b border-gray-50 flex items-center gap-2">
                        <i class="fas fa-table text-sm text-gray-400"></i>
                        <h2 class="font-bold text-gray-900 text-sm">Fuentes de Tráfico</h2>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-xs">
                            <thead>
                                <tr class="border-b border-gray-50">
                                    <th class="text-left py-3 px-6 text-[10px] uppercase font-bold text-gray-400">Fuente / Medium</th>
                                    <th class="text-right py-3 px-4 text-[10px] uppercase font-bold text-gray-400">Sesiones</th>
                                    <th class="text-right py-3 px-4 text-[10px] uppercase font-bold text-gray-400">Usuarios</th>
                                    <th class="text-right py-3 px-4 text-[10px] uppercase font-bold text-gray-400">Vistas</th>
                                    <th class="text-right py-3 px-4 text-[10px] uppercase font-bold text-gray-400">Eventos Clave</th>
                                    <th class="text-right py-3 px-6 text-[10px] uppercase font-bold text-gray-400">Eventos</th>
                                </tr>
                            </thead>
                            <tbody id="gaTableBody">
                                <tr><td colspan="6" class="text-center py-8 text-gray-400">Sin datos</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>

            </div>
        </div>`;
    },

    afterRender: async () => {
        const elLoading      = document.getElementById('gaLoading');
        const elEmpty        = document.getElementById('gaEmpty');
        const elError        = document.getElementById('gaError');
        const elErrorMsg     = document.getElementById('gaErrorMsg');
        const elContent      = document.getElementById('gaContent');
        const elProperty     = document.getElementById('gaProperty');
        const elStart        = document.getElementById('gaStart');
        const elEnd          = document.getElementById('gaEnd');
        const elApplyBtn     = document.getElementById('gaApplyBtn');
        const elRetryBtn     = document.getElementById('gaRetryBtn');
        const elSyncBtn      = document.getElementById('gaSyncBtn');
        const elSyncIcon     = document.getElementById('gaSyncIcon');
        const elNoProperty   = document.getElementById('gaNoProperty');
        const elEmptySyncBtn = document.getElementById('gaEmptySyncBtn');

        // Cuentas GA4 disponibles (con property configurada)
        let gaAccounts = [];

        const showState = (state) => {
            elLoading.classList.add('hidden');
            elEmpty.classList.add('hidden');
            elError.classList.add('hidden');
            elContent.classList.add('hidden');
            elNoProperty.classList.add('hidden');
            if (state === 'loading')     elLoading.classList.remove('hidden');
            else if (state === 'empty')      elEmpty.classList.remove('hidden');
            else if (state === 'error')      elError.classList.remove('hidden');
            else if (state === 'content')    elContent.classList.remove('hidden');
            else if (state === 'noproperty') elNoProperty.classList.remove('hidden');
        };

        const showToast = (msg, color) => {
            const map = { green: 'bg-green-500', red: 'bg-red-500', gray: 'bg-gray-600' };
            const el = document.getElementById('gaToast');
            if (!el) return;
            el.textContent = msg;
            el.className = `fixed top-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold text-white ${map[color] || 'bg-gray-600'}`;
            el.classList.remove('hidden');
            clearTimeout(window._gaToastTimer);
            window._gaToastTimer = setTimeout(() => el.classList.add('hidden'), 4000);
        };

        // Cargar cuentas GA4 desde /google/accounts
        try {
            const res = await fetch('/google/accounts');
            if (res.ok) {
                const data = await res.json();
                gaAccounts = Array.isArray(data) ? data : [];
            }
        } catch {
            gaAccounts = [];
        }

        // Poblar selector de propiedades — una opción por cada propiedad activa de cada cuenta
        const allProperties = gaAccounts.flatMap(a =>
            (a.active_properties || []).map(p => ({
                google_user_id: a.google_user_id,
                client:         a.client ?? '',
                email:          a.email || a.google_user_id,
                property_id:    p.property_id,
                property_name:  p.property_name || p.property_id,
            }))
        );

        if (gaAccounts.length === 0) {
            elProperty.innerHTML = '<option value="">Sin cuentas conectadas</option>';
        } else {
            if (allProperties.length > 0) {
                elProperty.innerHTML = allProperties.map(p =>
                    `<option value="${p.google_user_id}" data-client="${p.client}" data-property="${p.property_id}">${p.property_name} (${p.email})</option>`
                ).join('');
            } else {
                elProperty.innerHTML = '<option value="">Sin propiedades detectadas</option>';
            }

            // Advertir sobre cuentas sin propiedad
            if (allProperties.length === 0) {
                showState('noproperty');
                return;
            }
        }

        // Devuelve el client real del option seleccionado (puede ser string vacío)
        const getSelectedClient = () => {
            const opt = elProperty.options[elProperty.selectedIndex];
            return opt ? (opt.dataset.client ?? '') : null;
        };

        // Sincronizar con el backend
        const getSelectedPropertyId = () => {
            const opt = elProperty.options[elProperty.selectedIndex];
            return opt ? (opt.dataset.property ?? '') : '';
        };

        const syncData = async () => {
            const googleUserId = elProperty.value;

            if (!googleUserId) {
                showToast('Selecciona una propiedad GA4 primero', 'gray');
                return;
            }

            const propertyId = getSelectedPropertyId();
            if (!propertyId) {
                showToast('La cuenta seleccionada no tiene propiedad GA4 configurada', 'gray');
                return;
            }

            elSyncBtn.disabled = true;
            elSyncIcon.className = 'fas fa-spinner fa-spin text-xs';
            showToast('Sincronizando con Google Analytics...', 'gray');

            try {
                const start = elStart.value;
                const end   = elEnd.value;
                const url   = `/google-metrics/sync?property_id=${encodeURIComponent(propertyId)}&start=${start}&end=${end}`;
                const res   = await fetch(url);
                const data  = await res.json();

                if (!res.ok) {
                    // Bubble up specific Google API errors (e.g. SERVICE_DISABLED)
                    if (data.reason === 'SERVICE_DISABLED') {
                        const url = data.google_error?.details?.[0]?.metadata?.activationUrl
                            || 'https://console.developers.google.com/apis/api/analyticsdata.googleapis.com/overview';
                        elErrorMsg.innerHTML = `Google Analytics Data API está deshabilitada en tu proyecto de Google Cloud. <a href="${url}" target="_blank" class="underline font-bold">Habilítala aquí</a> y espera 1-2 minutos antes de reintentar.`;
                        showState('error');
                        return;
                    }
                    throw new Error(data.error || 'Error al sincronizar');
                }

                showToast('Sincronizacion completada', 'green');
                await loadMetrics();
            } catch (err) {
                console.error('[Analytics] Error sincronizando:', err);
                showToast(`Error: ${err.message}`, 'red');
            } finally {
                elSyncBtn.disabled = false;
                elSyncIcon.className = 'fas fa-sync-alt text-xs';
            }
        };

        const loadMetrics = async () => {
            const googleUserId = elProperty.value;

            // Si no hay propiedad seleccionada, mostrar aviso correspondiente
            if (!googleUserId) {
                const hasAccounts = gaAccounts.length > 0;
                const hasProperty = gaAccounts.some(a => a.property_id);
                if (hasAccounts && !hasProperty) {
                    showState('noproperty');
                } else {
                    showState('empty');
                }
                return;
            }

            const propertyId = getSelectedPropertyId();
            if (!propertyId) {
                showState('noproperty');
                return;
            }

            showState('loading');
            const params = new URLSearchParams({
                property_id: propertyId,
                start: elStart.value,
                end:   elEnd.value,
            });

            try {
                const res = await fetch(`/google-metrics?${params}`);
                if (!res.ok) throw new Error((await res.json()).error || 'Error al cargar métricas');
                const metrics = await res.json();

                if (!metrics || metrics.length === 0) {
                    showState('empty');
                    return;
                }

                const totals = sumMetrics(metrics);
                const bounce = totals._views_total > 0 ? totals._bounce_sum / totals._views_total : 0;
                const dur    = totals._sess_total  > 0 ? totals._dur_sum    / totals._sess_total  : 0;

                document.getElementById('gaSessions').textContent    = totals.sessions.toLocaleString();
                document.getElementById('gaUsers').textContent       = totals.active_users.toLocaleString();
                document.getElementById('gaPageviews').textContent   = totals.screen_page_views.toLocaleString();
                document.getElementById('gaConversions').textContent = totals.key_events.toLocaleString();
                document.getElementById('gaEvents').textContent      = totals.event_count.toLocaleString();
                document.getElementById('gaNewUsers').textContent    = totals.new_users.toLocaleString();
                // GA4 returns bounceRate as decimal 0-1 → multiply by 100 for percentage display.
                document.getElementById('gaBounce').textContent      = `${(bounce * 100).toFixed(1)}%`;
                document.getElementById('gaDuration').textContent    = formatDuration(dur);

                const groups = groupBySource(metrics);
                const tbody  = document.getElementById('gaTableBody');
                tbody.innerHTML = groups.length === 0
                    ? '<tr><td colspan="6" class="text-center py-8 text-gray-400">Sin datos de fuentes</td></tr>'
                    : groups.map(g => `
                    <tr class="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                        <td class="py-3 px-6">
                            <div class="font-semibold text-gray-800">${g.source}</div>
                            <div class="text-[10px] text-gray-400">${g.medium}</div>
                        </td>
                        <td class="text-right py-3 px-4 font-mono text-gray-700">${g.sessions.toLocaleString()}</td>
                        <td class="text-right py-3 px-4 font-mono text-gray-700">${g.active_users.toLocaleString()}</td>
                        <td class="text-right py-3 px-4 font-mono text-gray-700">${g.screen_page_views.toLocaleString()}</td>
                        <td class="text-right py-3 px-4 font-bold" style="color:#8b5cf6">${g.key_events.toLocaleString()}</td>
                        <td class="text-right py-3 px-6 font-mono text-gray-700">${g.event_count.toLocaleString()}</td>
                    </tr>`).join('');

                showState('content');
            } catch (err) {
                console.error('[Analytics] Error cargando métricas:', err);
                elErrorMsg.textContent = err.message || 'Error al cargar las métricas de Google Analytics.';
                showState('error');
            }
        };

        elApplyBtn.addEventListener('click', loadMetrics);
        elRetryBtn.addEventListener('click', loadMetrics);
        elProperty.addEventListener('change', loadMetrics);
        elSyncBtn.addEventListener('click', syncData);
        elEmptySyncBtn.addEventListener('click', syncData);

        // Carga inicial
        await loadMetrics();
    }
};
