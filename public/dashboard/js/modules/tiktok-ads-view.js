import { ApiService } from './api.js';

const money = (value) => `$${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const number = (value) => Number(value || 0).toLocaleString();
const percent = (value) => `${Number(value || 0).toFixed(2)}%`;

export const TiktokAdsView = {
    render: async () => `
        <div class="space-y-6">
            <div id="tkAdsToast" class="hidden fixed top-6 right-6 z-50 px-5 py-3 rounded-lg shadow-lg text-sm font-semibold text-white"></div>

            <div class="bg-white p-6 rounded-lg shadow-sm border border-gray-100 flex flex-wrap gap-4 items-end justify-between">
                <div class="flex items-center gap-4">
                    <div class="w-12 h-12 bg-black rounded-full flex items-center justify-center text-white shadow-sm">
                        <i class="fab fa-tiktok text-xl"></i>
                    </div>
                    <div>
                        <h2 class="text-xl font-black text-gray-800">TikTok Ads</h2>
                        <p class="text-xs font-bold text-gray-400 uppercase tracking-widest">Campañas publicitarias</p>
                    </div>
                </div>
                <div class="flex flex-wrap gap-3">
                    <div class="space-y-1">
                        <label class="text-[10px] uppercase font-bold text-gray-400">Cuenta</label>
                        <select id="adsClientFilter" class="block w-64 px-3 py-2 border rounded-lg text-sm bg-gray-50 font-bold">
                            <option value="">Cargando cuentas...</option>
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

            <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                <div class="bg-white p-5 rounded-lg shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">Inversión</div>
                    <div id="tkAdsSpend" class="text-2xl font-black text-gray-900">$0.00</div>
                </div>
                <div class="bg-white p-5 rounded-lg shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">Conversiones</div>
                    <div id="tkAdsConversions" class="text-2xl font-black text-blue-600">0</div>
                </div>
                <div class="bg-white p-5 rounded-lg shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">Costo por resultado</div>
                    <div id="tkAdsCpr" class="text-2xl font-black text-gray-900">$0.00</div>
                </div>
                <div class="bg-white p-5 rounded-lg shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">CTR</div>
                    <div id="tkAdsCtr" class="text-2xl font-black text-gray-900">0.00%</div>
                </div>
            </div>

            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div class="bg-white p-4 rounded-lg shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400">Impresiones</div>
                    <div id="tkAdsImpressions" class="text-lg font-black text-gray-800">0</div>
                </div>
                <div class="bg-white p-4 rounded-lg shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400">Alcance</div>
                    <div id="tkAdsReach" class="text-lg font-black text-gray-800">0</div>
                </div>
                <div class="bg-white p-4 rounded-lg shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400">Clicks</div>
                    <div id="tkAdsClicks" class="text-lg font-black text-gray-800">0</div>
                </div>
                <div class="bg-white p-4 rounded-lg shadow-sm border border-gray-100">
                    <div class="text-[10px] uppercase font-bold text-gray-400">CPM</div>
                    <div id="tkAdsCpm" class="text-lg font-black text-gray-800">$0.00</div>
                </div>
            </div>

            <div class="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <div class="xl:col-span-2 bg-white rounded-lg shadow-sm border border-gray-100 p-5">
                    <div class="flex items-center justify-between mb-4">
                        <h3 class="font-black text-gray-800 uppercase tracking-wider text-sm">Tendencia diaria</h3>
                    </div>
                    <div class="h-72">
                        <canvas id="tkAdsDailyChart"></canvas>
                    </div>
                </div>
                <div class="bg-white rounded-lg shadow-sm border border-gray-100 p-5">
                    <h3 class="font-black text-gray-800 uppercase tracking-wider text-sm mb-4">Campañas por inversión</h3>
                    <div id="tkAdsCampaignList" class="space-y-3"></div>
                </div>
            </div>

            <div class="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
                <div class="p-5 border-b border-gray-50 flex flex-wrap gap-3 justify-between items-center">
                    <h3 class="font-black text-gray-800 uppercase tracking-wider text-sm">Detalle de anuncios</h3>
                    <div id="tkAdsRecordCount" class="text-xs font-bold text-gray-400">0 registros</div>
                </div>
                <div class="overflow-x-auto">
                    <table class="w-full text-left">
                        <thead>
                            <tr class="bg-gray-50/50">
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Anuncio</th>
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Objetivo</th>
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">Gasto</th>
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">Imp.</th>
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">Clicks</th>
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">Conv.</th>
                                <th class="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">CPL</th>
                            </tr>
                        </thead>
                        <tbody id="tkAdsTableBody" class="divide-y divide-gray-50"></tbody>
                    </table>
                </div>
            </div>

            <div id="tkAdsLoadingState" class="hidden flex flex-col items-center justify-center py-16 text-center">
                <div class="animate-spin rounded-full h-10 w-10 border-b-2 border-black mb-4"></div>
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
        const campaignList = document.getElementById('tkAdsCampaignList');
        let accounts = [];
        let dailyChart = null;

        const today = new Date();
        const start = new Date(Date.now() - 29 * 86400000);
        endInput.value = today.toISOString().slice(0, 10);
        startInput.value = start.toISOString().slice(0, 10);

        const toast = (msg, color = 'gray') => {
            const map = { green: 'bg-green-500', red: 'bg-red-500', gray: 'bg-gray-700' };
            const el = document.getElementById('tkAdsToast');
            el.textContent = msg;
            el.className = `fixed top-6 right-6 z-50 px-5 py-3 rounded-lg shadow-lg text-sm font-semibold text-white ${map[color] || map.gray}`;
            el.classList.remove('hidden');
            clearTimeout(window._tkAdsToastTimer);
            window._tkAdsToastTimer = setTimeout(() => el.classList.add('hidden'), 4000);
        };

        const selectedAccount = () => accounts.find(a => a.id === clientFilter.value);
        const selectedClient = () => {
            const selected = selectedAccount();
            return selected ? (selected.brand?.name || selected.advertiser_name || selected.advertiser_id) : '';
        };
        const params = () => ({
            client: selectedClient(),
            start: startInput.value,
            end: endInput.value,
        });

        const renderChart = (daily) => {
            const ctx = document.getElementById('tkAdsDailyChart');
            if (!ctx || typeof Chart === 'undefined') return;
            if (dailyChart) dailyChart.destroy();
            dailyChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: daily.map(row => row.date),
                    datasets: [
                        { label: 'Inversión', data: daily.map(row => Number(row.spend || 0)), borderColor: '#111827', backgroundColor: 'rgba(17, 24, 39, 0.08)', fill: true, tension: 0.25 },
                        { label: 'Conversiones', data: daily.map(row => Number(row.conversions || 0)), borderColor: '#2563eb', backgroundColor: 'rgba(37, 99, 235, 0.08)', fill: false, tension: 0.25 },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { position: 'top' }, datalabels: { display: false } },
                    scales: { y: { beginAtZero: true } },
                },
            });
        };

        const loadMetrics = async () => {
            if (!selectedAccount()) return;
            loadingState.classList.remove('hidden');
            tableBody.innerHTML = '';

            try {
                const [summary, metrics, daily, campaigns] = await Promise.all([
                    ApiService.fetchTiktokBusinessSummary(params()),
                    ApiService.fetchTiktokBusinessMetrics(params()),
                    ApiService.fetchTiktokBusinessDaily(params()),
                    ApiService.fetchTiktokBusinessCampaigns({ ...params(), limit: 8 }),
                ]);

                document.getElementById('tkAdsSpend').innerText = money(summary.spend);
                document.getElementById('tkAdsConversions').innerText = number(summary.conversions);
                document.getElementById('tkAdsCpr').innerText = money(summary.cost_per_result);
                document.getElementById('tkAdsCtr').innerText = percent(summary.ctr);
                document.getElementById('tkAdsImpressions').innerText = number(summary.impressions);
                document.getElementById('tkAdsReach').innerText = number(summary.reach);
                document.getElementById('tkAdsClicks').innerText = number(summary.clicks);
                document.getElementById('tkAdsCpm').innerText = money(summary.cpm);
                document.getElementById('tkAdsRecordCount').innerText = `${number(metrics.length)} registros`;

                renderChart(daily);

                campaignList.innerHTML = campaigns.length
                    ? campaigns.map(row => `
                        <div>
                            <div class="flex items-center justify-between gap-3">
                                <div class="text-xs font-bold text-gray-800 truncate">${row.campaign || 'Sin campaña'}</div>
                                <div class="text-xs font-mono font-bold text-gray-700">${money(row.spend)}</div>
                            </div>
                            <div class="mt-2 h-2 bg-gray-100 rounded-full overflow-hidden">
                                <div class="h-full bg-black" style="width:${Math.min(100, (Number(row.spend || 0) / Math.max(Number(campaigns[0]?.spend || 1), 1)) * 100)}%"></div>
                            </div>
                            <div class="mt-1 text-[10px] text-gray-400">${number(row.conversions)} conv. · ${percent(row.ctr)} CTR</div>
                        </div>
                    `).join('')
                    : '<div class="text-sm text-gray-400 py-8 text-center">Sin campañas en el rango.</div>';

                tableBody.innerHTML = metrics.length
                    ? metrics.map(m => `
                        <tr class="hover:bg-gray-50 transition-colors">
                            <td class="px-6 py-4 min-w-72">
                                <div class="text-xs font-bold text-gray-800">${m.ad || 'Sin nombre'}</div>
                                <div class="text-[10px] text-gray-400 font-medium truncate">${m.campaign || ''}</div>
                            </td>
                            <td class="px-6 py-4 text-xs text-gray-500">${m.objective || '-'}</td>
                            <td class="px-6 py-4 text-right text-xs font-mono font-bold">${money(m.spend)}</td>
                            <td class="px-6 py-4 text-right text-xs text-gray-600">${number(m.impressions)}</td>
                            <td class="px-6 py-4 text-right text-xs text-gray-600">${number(m.clicks)}</td>
                            <td class="px-6 py-4 text-right text-xs font-bold text-blue-600">${number(m.conversions)}</td>
                            <td class="px-6 py-4 text-right text-xs font-bold text-gray-800">${money(m.cost_per_result)}</td>
                        </tr>
                    `).join('')
                    : `
                        <tr>
                            <td colspan="7" class="px-6 py-10 text-center text-gray-400 text-sm">
                                No hay métricas para esta cuenta y rango.
                            </td>
                        </tr>
                    `;
            } catch (err) {
                console.error('Error loading TikTok Ads metrics:', err);
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="7" class="px-6 py-10 text-center text-red-500 text-sm">
                            Error al cargar TikTok Ads: ${err.message}
                        </td>
                    </tr>
                `;
                campaignList.innerHTML = '<div class="text-sm text-red-500 py-8 text-center">Error cargando campañas.</div>';
            } finally {
                loadingState.classList.add('hidden');
            }
        };

        const syncSelected = async () => {
            const selected = selectedAccount();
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
                toast(`${result.count} filas sincronizadas`, 'green');
                await loadMetrics();
            } catch (err) {
                toast(err.message, 'red');
            } finally {
                syncBtn.disabled = false;
                syncBtn.innerHTML = '<i class="fas fa-sync-alt"></i> Sincronizar';
            }
        };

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
                await loadMetrics();
            } else {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="7" class="px-6 py-10 text-center text-gray-400 text-sm">
                            Conecta una cuenta TikTok Ads desde Cuentas para ver métricas.
                        </td>
                    </tr>
                `;
                campaignList.innerHTML = '<div class="text-sm text-gray-400 py-8 text-center">Sin cuentas conectadas.</div>';
            }
        } catch (err) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="px-6 py-10 text-center text-red-500 text-sm">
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
