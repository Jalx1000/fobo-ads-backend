import { ApiService } from './api.js';

export const TiktokAdsView = {
    render: async () => `
        <div class="space-y-8">
            <div id="tkAdsToast" class="hidden fixed top-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold text-white"></div>
            <!-- Header section for TikTok Ads -->
            <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-wrap gap-4 items-end justify-between">
                <div class="flex items-center gap-4">
                    <div class="w-12 h-12 bg-black rounded-full flex items-center justify-center text-white shadow-sm">
                        <i class="fab fa-tiktok text-xl"></i>
                    </div>
                    <div>
                        <h2 class="text-xl font-black text-gray-800">TikTok Ads</h2>
                        <p class="text-xs font-bold text-gray-400 uppercase tracking-widest">Métricas de Campañas Publicitarias</p>
                    </div>
                </div>
                <div class="flex flex-wrap gap-3">
                    <div class="space-y-1">
                        <label class="text-[10px] uppercase font-bold text-gray-400">Cuenta</label>
                        <select id="adsClientFilter" class="block w-48 px-3 py-2 border rounded-lg text-sm bg-gray-50 font-bold">
                            <option value="">Cargando clientes...</option>
                        </select>
                    </div>
                    <div class="space-y-1">
                        <label class="text-[10px] uppercase font-bold text-gray-400">Inicio</label>
                        <input id="tkAdsStartDate" type="date" class="block px-3 py-2 border rounded-lg text-sm bg-gray-50 font-bold">
                    </div>
                    <div class="space-y-1">
                        <label class="text-[10px] uppercase font-bold text-gray-400">Fin</label>
                        <input id="tkAdsEndDate" type="date" class="block px-3 py-2 border rounded-lg text-sm bg-gray-50 font-bold">
                    </div>
                    <button id="tkAdsSyncBtn" class="bg-black text-white px-5 py-2 rounded-lg font-bold hover:bg-gray-800 transition flex items-center gap-2 self-end">
                        <i class="fas fa-sync-alt"></i>
                        Sincronizar
                    </button>
                    <a href="/cuentas" data-link class="bg-gray-100 text-gray-700 px-5 py-2 rounded-lg font-bold hover:bg-gray-200 transition flex items-center gap-2 self-end">
                        <i class="fas fa-plug"></i>
                        Cuentas
                    </a>
                </div>
            </div>

            <!-- Stats Grid -->
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div class="card bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">Inversión Total</div>
                    <div id="tkAdsSpend" class="text-2xl font-black text-orange-600">$0.00</div>
                </div>
                <div class="card bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">Conversiones</div>
                    <div id="tkAdsConversions" class="text-2xl font-black text-blue-600">0</div>
                </div>
                <div class="card bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">Costo por Lead</div>
                    <div id="tkAdsCpr" class="text-2xl font-black text-gray-800">$0.00</div>
                </div>
                <div class="card bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">Impresiones</div>
                    <div id="tkAdsImpressions" class="text-2xl font-black text-gray-800">0</div>
                </div>
            </div>

            <!-- Table Section -->
            <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div class="p-6 border-b border-gray-50 flex justify-between items-center">
                    <h3 class="font-black text-gray-800 uppercase tracking-wider text-sm">Detalle de Campañas</h3>
                </div>
                <div class="overflow-x-auto">
                    <table class="w-full text-left">
                        <thead>
                            <tr class="bg-gray-50/50">
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Campaña / Anuncio</th>
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">Gasto</th>
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">Imp.</th>
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">Clicks</th>
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">Leads</th>
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">CPL</th>
                            </tr>
                        </thead>
                        <tbody id="tkAdsTableBody" class="divide-y divide-gray-50">
                            <!-- Data will be injected here -->
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Loading State -->
            <div id="tkAdsLoadingState" class="hidden flex flex-col items-center justify-center py-20 text-center">
                <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-black mb-4"></div>
                <p class="text-sm text-gray-400">Obteniendo métricas de TikTok Ads...</p>
            </div>
        </div>
    `,
    afterRender: async () => {
        const clientFilter = document.getElementById('adsClientFilter');
        const startInput = document.getElementById('tkAdsStartDate');
        const endInput = document.getElementById('tkAdsEndDate');
        const syncBtn = document.getElementById('tkAdsSyncBtn');
        const tableBody = document.getElementById('tkAdsTableBody');
        const loadingState = document.getElementById('tkAdsLoadingState');
        let accounts = [];

        const today = new Date();
        const start = new Date(Date.now() - 6 * 86400000);
        endInput.value = today.toISOString().slice(0, 10);
        startInput.value = start.toISOString().slice(0, 10);

        const toast = (msg, color = 'gray') => {
            const map = { green:'bg-green-500', red:'bg-red-500', gray:'bg-gray-600' };
            const el = document.getElementById('tkAdsToast');
            el.textContent = msg;
            el.className = `fixed top-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold text-white ${map[color] || map.gray}`;
            el.classList.remove('hidden');
            clearTimeout(window._tkAdsToastTimer);
            window._tkAdsToastTimer = setTimeout(() => el.classList.add('hidden'), 4000);
        };

        const loadMetrics = async () => {
            const selected = accounts.find(a => a.id === clientFilter.value);
            if (!selected) return;
            const client = selected.brand?.name || selected.advertiser_name || selected.advertiser_id;

            loadingState.classList.remove('hidden');
            tableBody.innerHTML = '';

            try {
                const params = {
                    client,
                    source: 'tiktok',
                    platform: 'ads',
                    start: startInput.value,
                    end: endInput.value,
                };
                const [summary, metrics] = await Promise.all([
                    ApiService.fetchSummary(params),
                    ApiService.fetchMetrics(params)
                ]);

                // Update Stats
                document.getElementById('tkAdsSpend').innerText = `$${(summary.spend || 0).toLocaleString(undefined, {minimumFractionDigits: 2})}`;
                document.getElementById('tkAdsConversions').innerText = (summary.conversions || 0).toLocaleString();
                document.getElementById('tkAdsCpr').innerText = `$${(summary.cost_per_result || 0).toFixed(2)}`;
                document.getElementById('tkAdsImpressions').innerText = (summary.impressions || 0).toLocaleString();

                // Update Table
                tableBody.innerHTML = metrics.map(m => `
                    <tr class="hover:bg-gray-50 transition-colors">
                        <td class="px-6 py-4">
                            <div class="text-xs font-bold text-gray-800">${m.ad || 'Sin nombre'}</div>
                            <div class="text-[9px] text-gray-400 font-medium">${m.campaign || ''}</div>
                        </td>
                        <td class="px-6 py-4 text-right text-xs font-mono font-bold">$${m.spend.toFixed(2)}</td>
                        <td class="px-6 py-4 text-right text-xs text-gray-600">${m.impressions.toLocaleString()}</td>
                        <td class="px-6 py-4 text-right text-xs text-gray-600">${m.clicks.toLocaleString()}</td>
                        <td class="px-6 py-4 text-right text-xs font-bold text-blue-600">${m.conversions}</td>
                        <td class="px-6 py-4 text-right text-xs font-bold text-gray-800">$${m.cost_per_result.toFixed(2)}</td>
                    </tr>
                `).join('');

                if (metrics.length === 0) {
                    tableBody.innerHTML = `
                        <tr>
                            <td colspan="6" class="px-6 py-10 text-center text-gray-400 text-sm">
                                No se encontraron métricas para este cliente en TikTok Ads.
                            </td>
                        </tr>
                    `;
                }

            } catch (err) {
                console.error('Error loading TikTok Ads metrics:', err);
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="6" class="px-6 py-10 text-center text-red-500 text-sm">
                            Error al cargar los datos. Por favor reintenta.
                        </td>
                    </tr>
                `;
            } finally {
                loadingState.classList.add('hidden');
            }
        };

        const syncSelected = async () => {
            const selected = accounts.find(a => a.id === clientFilter.value);
            if (!selected) {
                toast('Selecciona una cuenta TikTok Ads conectada', 'red');
                return;
            }
            syncBtn.disabled = true;
            syncBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sincronizando';
            try {
                const result = await ApiService.syncTiktokBusiness({
                    accountId: selected.id,
                    start: startInput.value,
                    end: endInput.value,
                });
                toast(`✅ ${result.count} filas sincronizadas`, 'green');
                await loadMetrics();
            } catch (err) {
                toast(`❌ ${err.message}`, 'red');
            } finally {
                syncBtn.disabled = false;
                syncBtn.innerHTML = '<i class="fas fa-sync-alt"></i> Sincronizar';
            }
        };

        // Load all connected TikTok Ads accounts
        try {
            accounts = await ApiService.fetchTiktokBusinessAccounts();
            clientFilter.innerHTML = accounts.length
                ? accounts.map(a => {
                    const label = a.brand?.name || a.advertiser_name || a.advertiser_id;
                    const suffix = a.brand ? ` · ${a.advertiser_name || a.advertiser_id}` : ' · sin marca';
                    return `<option value="${a.id}">${label}${suffix}</option>`;
                  }).join('')
                : '<option value="">Sin cuentas conectadas</option>';

            if (accounts.length > 0) {
                loadMetrics();
            } else {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="6" class="px-6 py-10 text-center text-gray-400 text-sm">
                            Conecta una cuenta TikTok Ads desde Cuentas para ver metricas.
                        </td>
                    </tr>
                `;
            }
        } catch (err) {
            console.error('Error loading clients for TikTok Ads:', err);
            tableBody.innerHTML = `
                <tr>
                    <td colspan="6" class="px-6 py-10 text-center text-red-500 text-sm">
                        Error cargando cuentas TikTok Ads: ${err.message}
                    </td>
                </tr>
            `;
        }

        clientFilter.addEventListener('change', loadMetrics);
        startInput.addEventListener('change', loadMetrics);
        endInput.addEventListener('change', loadMetrics);
        syncBtn.addEventListener('click', syncSelected);
    }
};
