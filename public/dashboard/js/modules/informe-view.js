import { ApiService } from './api.js';

// ─── Formatters ───────────────────────────────────────────────────────────────
const fmtBs  = v => `Bs. ${Number(v||0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtNum = v => Number(v||0).toLocaleString('es-BO');
const fmtK   = v => { const n = Number(v||0); return n >= 1e6 ? `${(n/1e6).toFixed(1)}M` : n >= 1000 ? `${(n/1000).toFixed(1)}K` : String(n); };

function deltaHtml(pct) {
    if (pct === null || pct === undefined) return '<span class="text-xs text-gray-300">—</span>';
    const abs = Math.abs(pct);
    const up  = pct >= 0;
    const color = up ? 'text-green-600' : 'text-red-500';
    return `<span class="text-xs font-semibold ${color}">${up ? '↑' : '↓'} ${abs}%</span>`;
}

function complianceBar(pct) {
    if (pct === null || pct === undefined) return '';
    const color = pct >= 100 ? 'bg-green-500' : pct >= 70 ? 'bg-yellow-400' : 'bg-red-400';
    const width  = Math.min((pct / 200) * 100, 100);
    return `<div class="mt-2">
        <div class="flex justify-between text-xs mb-0.5">
            <span class="text-gray-400">Cumplimiento</span>
            <span class="font-semibold ${pct >= 100 ? 'text-green-600' : 'text-gray-600'}">${pct}%</span>
        </div>
        <div class="w-full bg-gray-100 rounded-full h-1.5">
            <div class="${color} h-1.5 rounded-full" style="width:${width}%"></div>
        </div>
    </div>`;
}

function kpiCard(label, value, deltaVal, compPct) {
    return `<div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col gap-1">
        <span class="text-xs text-gray-400 uppercase tracking-wide">${label}</span>
        <span class="text-2xl font-bold text-gray-800">${value}</span>
        ${deltaHtml(deltaVal)}
        ${complianceBar(compPct)}
    </div>`;
}

function adCard(ad) {
    const src = ad.image_url || '';
    const fallback = `this.style.display='none'`;
    return `<div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col">
        ${src ? `<img src="${src}" alt="" class="w-full h-32 object-cover bg-gray-100" onerror="${fallback}">` : '<div class="w-full h-32 bg-gray-100 flex items-center justify-center"><i class="fas fa-image text-gray-300 text-2xl"></i></div>'}
        <div class="p-4 flex flex-col gap-1 flex-1">
            <p class="text-xs font-semibold text-gray-700 line-clamp-2">${ad.ad || 'Sin nombre'}</p>
            <p class="text-xs text-gray-400 truncate">${ad.campaign || ''}</p>
            <div class="mt-auto grid grid-cols-2 gap-2 pt-2 border-t border-gray-50">
                ${ad.conversions !== undefined ? `<div><p class="text-xs text-gray-400">Leads</p><p class="font-bold text-sm text-blue-600">${fmtNum(ad.conversions)}</p></div>` : ''}
                ${ad.cpl > 0 ? `<div><p class="text-xs text-gray-400">CPL</p><p class="font-bold text-sm">${fmtBs(ad.cpl)}</p></div>` : ''}
                ${ad.impressions ? `<div><p class="text-xs text-gray-400">Impresiones</p><p class="font-bold text-sm">${fmtK(ad.impressions)}</p></div>` : ''}
                ${ad.cpm > 0 ? `<div><p class="text-xs text-gray-400">CPM</p><p class="font-bold text-sm">${fmtBs(ad.cpm)}</p></div>` : ''}
            </div>
        </div>
    </div>`;
}

// ─── State (module-level, reset on each afterRender) ─────────────────────────
let _s = {};

function _reset() {
    if (_s.chartMeta)     { try { _s.chartMeta.destroy();    } catch(_) {} }
    if (_s.chartTiktok)   { try { _s.chartTiktok.destroy();  } catch(_) {} }
    _s = { brands: [], brand: null, period: _currentMonth(), report: null, loading: false,
           chartMeta: null, chartTiktok: null };
}

function _currentMonth() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
}

function _monthLabel(period) {
    if (!period) return '';
    const [y, m] = period.split('-');
    const names = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    return `${names[parseInt(m,10)-1]} ${y}`;
}

function _periodOptions(current) {
    const now = new Date();
    return Array.from({ length: 12 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const v = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
        return `<option value="${v}" ${v === current ? 'selected' : ''}>${_monthLabel(v)}</option>`;
    }).join('');
}

// ─── View interface ───────────────────────────────────────────────────────────
export const InformeView = {
    render: async () => `
        <div id="infShell">
            <div class="flex items-center justify-center py-16">
                <i class="fas fa-spinner fa-spin text-3xl text-blue-500 mr-3"></i>
                <span class="text-gray-400">Cargando informe...</span>
            </div>
        </div>`,

    afterRender: async () => {
        _reset();
        try {
            const brands = await ApiService.fetchMetaMetricBrands();
            _s.brands = brands || [];
            _s.brand  = _s.brands[0] || null;
            _paintShell();
            if (_s.brand) await _loadReport();
        } catch (e) {
            document.getElementById('infShell').innerHTML =
                `<div class="text-red-500 p-8">Error cargando marcas: ${e.message}</div>`;
        }
    },
};

// ─── Shell painting ───────────────────────────────────────────────────────────
function _paintShell() {
    const brandOpts = _s.brands.map(b =>
        `<option value="${b.id}" ${_s.brand?.id === b.id ? 'selected' : ''}>${b.name}</option>`
    ).join('');

    document.getElementById('infShell').innerHTML = `
        <!-- Header -->
        <div class="flex flex-wrap items-end gap-3 mb-4">
            <div>
                <label class="text-xs text-gray-400 uppercase tracking-wide block mb-1">Marca</label>
                <select id="infBrand" class="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white shadow-sm">
                    ${brandOpts}
                </select>
            </div>
            <div>
                <label class="text-xs text-gray-400 uppercase tracking-wide block mb-1">Período</label>
                <select id="infPeriod" class="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white shadow-sm">
                    ${_periodOptions(_s.period)}
                </select>
            </div>
            <div class="flex gap-2 ml-auto">
                <button id="infGoalsBtn" class="flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 shadow-sm">
                    <i class="fas fa-bullseye text-blue-500"></i> Metas
                </button>
                <button id="infAiBtn" class="flex items-center gap-2 px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg text-sm font-medium shadow-sm">
                    <i class="fas fa-robot"></i> Analizar IA
                </button>
                <button id="infPdfBtn" class="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium shadow-sm">
                    <i class="fas fa-file-pdf"></i> PDF
                </button>
            </div>
        </div>
        <h1 id="infTitle" class="text-2xl font-bold text-gray-800 mb-6">
            Informe <span class="">${_monthLabel(_s.period)}</span>
            ${_s.brand ? `— <span class="">${_s.brand.name}</span>` : ''}
        </h1>

        <!-- Report body -->
        <div id="infBody"></div>

        <!-- Goals modal -->
        <div id="infGoalsModal" class="fixed inset-0 z-50 hidden items-center justify-center bg-black/40">
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 max-h-screen overflow-y-auto">
                <div class="flex justify-between items-center mb-4">
                    <h3 class="font-bold text-gray-800">Metas del período</h3>
                    <button id="infGoalsClose" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times"></i></button>
                </div>
                <div id="infGoalsForm" class="space-y-3"></div>
                <div class="flex justify-end gap-2 mt-5">
                    <button id="infGoalsCancel" class="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg">Cancelar</button>
                    <button id="infGoalsSave" class="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg font-medium">Guardar</button>
                </div>
            </div>
        </div>
    `;

    _bindEvents();
}

function _bindEvents() {
    document.getElementById('infBrand')?.addEventListener('change', async e => {
        _s.brand = _s.brands.find(b => b.id === e.target.value) || null;
        _updateTitle();
        await _loadReport();
    });
    document.getElementById('infPeriod')?.addEventListener('change', async e => {
        _s.period = e.target.value;
        _updateTitle();
        await _loadReport();
    });
    document.getElementById('infGoalsBtn')?.addEventListener('click', _openGoals);
    document.getElementById('infAiBtn')?.addEventListener('click', _runAI);
    document.getElementById('infPdfBtn')?.addEventListener('click', _downloadPdf);
}

function _updateTitle() {
    const el = document.getElementById('infTitle');
    if (el) el.innerHTML = `Informe <span class="text-blue-600">${_monthLabel(_s.period)}</span>${_s.brand ? ` — <span class="text-blue-600">${_s.brand.name}</span>` : ''}`;
}

// ─── Report loading ───────────────────────────────────────────────────────────
async function _loadReport() {
    if (!_s.brand) return;
    _setBodyLoading();
    try {
        _s.report = await ApiService.fetchReport(_s.brand.id, _s.period);
        _paintReport();
        // Wait for DOM + CSS transitions to finish before measuring widths for charts
        setTimeout(_renderCharts, 350);
    } catch (e) {
        document.getElementById('infBody').innerHTML =
            `<div class="text-red-400 py-8 text-center">Error: ${e.message}</div>`;
    }
}

function _setBodyLoading() {
    const body = document.getElementById('infBody');
    if (body) body.innerHTML = `<div class="flex items-center justify-center py-16">
        <i class="fas fa-spinner fa-spin text-2xl text-blue-400 mr-3"></i>
        <span class="text-gray-400">Cargando datos...</span>
    </div>`;
}

// ─── Report painting ──────────────────────────────────────────────────────────
function _paintReport() {
    const body = document.getElementById('infBody');
    if (!body) return;
    const r = _s.report;
    if (!r) { body.innerHTML = '<p class="text-gray-400 text-center py-12">Sin datos para este período.</p>'; return; }

    body.innerHTML = `<div id="rptContent" class="space-y-10">
        ${_aiBlock(r.analyses?.executive, 'Resumen Ejecutivo', 'fa-chart-line')}
        ${_metaSection(r)}
        ${_tiktokOrgSection(r)}
        ${_tiktokAdsSection(r)}
        ${_funnelSection(r)}
        ${_aiBlock(r.analyses?.recommendations, 'Recomendaciones', 'fa-lightbulb', true)}
    </div>`;
}

// ─── Sections ─────────────────────────────────────────────────────────────────
function _secTitle(title) {
    return `<h2 class="text-base font-bold text-gray-700 mb-4 flex items-center gap-2">
        <span class="w-1 h-5 bg-blue-500 rounded inline-block"></span>${title}</h2>`;
}

function _metaSection(r) {
    const m = r.meta; const c = m.current; const d = m.delta; const cmp = m.compliance;
    const kpis = [
        kpiCard('Inversión', fmtBs(c.spend), d.spend, cmp?.budget),
        kpiCard('Impresiones', fmtK(c.impressions), d.impressions, cmp?.impressions),
        kpiCard('Alcance', fmtK(c.reach), d.reach, cmp?.reach),
        kpiCard('Leads', fmtNum(c.conversions), d.conversions, cmp?.leads),
        kpiCard('CPL', fmtBs(c.cpl), d.cpl !== null ? -(d.cpl??0) : null),
        kpiCard('Interacciones', fmtK(c.engagements), d.engagements, cmp?.interactions),
        kpiCard('Frecuencia', Number(c.frequency||0).toFixed(2), null),
    ].join('');

    return `<div class="pdf-no-break">
        <div class="flex items-center gap-3 mb-4">
            <div class="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                <i class="fab fa-facebook-f text-blue-600"></i>
            </div>
            ${_secTitle('Meta Ads — Facebook & Instagram')}
        </div>
        <div class="grid gap-4" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))">${kpis}</div>
        ${m.monthly?.length ? `<div class="mt-6 bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            ${_secTitle('Evolutivo Mensual')}
            <div id="chartMetaEvo" class="w-full" style="min-height:220px"></div>
        </div>` : ''}
        ${m.topAds?.length ? `<div class="mt-6">
            ${_secTitle('Top Anuncios')}
            <div class="grid gap-4" style="grid-template-columns:repeat(auto-fill,minmax(190px,1fr))">
                ${m.topAds.map(adCard).join('')}
            </div>
        </div>` : ''}
        ${_aiBlock(r.analyses?.meta, 'Análisis Meta Ads', 'fa-robot')}
    </div>`;
}

function _tiktokOrgSection(r) {
    const tk = r.tiktokOrganic;
    const hasData = tk && (tk.followersEnd > 0 || tk.snapshots?.length > 0 || tk.topVideos?.length > 0);
    if (!hasData) return '';

    const gained = tk.followersGained;

    // Badge when showing current-state fallback instead of period historical data
    const fallbackBadge = tk.isCurrentSnapshot ? `
        <div class="flex items-center gap-2 mb-4 px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-700">
            <i class="fas fa-info-circle"></i>
            <span>Dato actual al <strong>${tk.currentSnapshotDate}</strong> — el histórico diario se acumula desde la fecha de conexión.</span>
        </div>` : '';

    const kpis = [
        kpiCard('Seguidores', fmtNum(tk.followersEnd), null),
        ...(!tk.isCurrentSnapshot ? [kpiCard('Nuevos Seguidores', `${gained >= 0 ? '+' : ''}${fmtNum(gained)}`, null)] : []),
        kpiCard('Me Gusta Acum.', fmtK(tk.totalLikes), null),
    ].join('');

    const topVideos = tk.topVideos?.length ? `<div class="mt-6">
        ${_secTitle('Videos publicados en el período')}
        <div class="overflow-x-auto">
            <table class="w-full text-sm">
                <thead><tr class="text-left text-xs text-gray-400 border-b">
                    <th class="pb-2 pr-4">Video</th>
                    <th class="pb-2 pr-4 text-right">Reprod.</th>
                    <th class="pb-2 pr-4 text-right">Interacciones</th>
                    <th class="pb-2 pr-4 text-right">Shares</th>
                </tr></thead>
                <tbody>${tk.topVideos.map(v => `
                <tr class="border-b border-gray-50 hover:bg-gray-50">
                    <td class="py-3 pr-4">
                        <div class="flex items-center gap-3">
                            ${v.image_url ? `<img src="${v.image_url}" class="w-10 h-10 rounded object-cover bg-gray-100" onerror="this.style.display='none'">` : ''}
                            <span class="font-medium text-gray-700 text-xs line-clamp-2">${v.title || 'Sin título'}</span>
                        </div>
                    </td>
                    <td class="py-3 pr-4 text-right font-mono text-blue-600 text-xs">${fmtK(v.impressions)}</td>
                    <td class="py-3 pr-4 text-right font-mono text-xs">${fmtNum(v.engagements)}</td>
                    <td class="py-3 pr-4 text-right font-mono text-xs">${fmtNum(v.shares || 0)}</td>
                </tr>`).join('')}</tbody>
            </table>
        </div>
    </div>` : '';

    return `<div class="pdf-no-break">
        <div class="flex items-center gap-3 mb-4">
            <div class="w-8 h-8 rounded-full bg-gray-900 flex items-center justify-center">
                <i class="fab fa-tiktok text-white text-sm"></i>
            </div>
            ${_secTitle('TikTok Orgánico')}
        </div>
        ${fallbackBadge}
        <div class="grid gap-4" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))">${kpis}</div>
        ${tk.snapshots?.length ? `<div class="mt-6 bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            ${_secTitle('Histórico de Seguidores')}
            <div id="chartTkOrg" class="w-full" style="min-height:200px"></div>
        </div>` : ''}
        ${topVideos}
        ${_aiBlock(r.analyses?.tiktok, 'Análisis TikTok', 'fa-robot')}
    </div>`;
}

function _tiktokAdsSection(r) {
    const ta = r.tiktokAds;
    if (!ta || (ta.current.spend === 0 && ta.current.impressions === 0)) return '';
    const c = ta.current; const d = ta.delta; const cmp = ta.compliance;

    const kpis = [
        kpiCard('Inversión TK', fmtBs(c.spend), d.spend),
        kpiCard('Impresiones', fmtK(c.impressions), d.impressions, cmp?.impressions),
        kpiCard('Alcance', fmtK(c.reach), d.reach),
        kpiCard('Conversiones', fmtNum(c.conversions), d.conversions, cmp?.leads),
        kpiCard('CPL', fmtBs(c.cpl), d.cpl !== null ? -(d.cpl??0) : null),
        kpiCard('CPM', fmtBs(c.cpm), null),
        kpiCard('Frecuencia', (c.frequency||0).toFixed(2), null),
        kpiCard('Visitas al Perfil', fmtNum(c.profile_visits), null),
        kpiCard('Nuevos Seguidores', `+${fmtNum(c.followers_gained)}`, null),
    ].join('');

    // Video performance block
    const hasVideo = c.video_plays > 0;
    const videoBlock = hasVideo ? `
        <div class="mt-6 bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div class="flex items-center gap-2 mb-4">
                <i class="fas fa-play-circle text-gray-500"></i>
                <span class="text-sm font-semibold text-gray-700 uppercase tracking-wide">Rendimiento de Video</span>
            </div>
            <div class="grid gap-4" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">
                <div class="text-center p-3 bg-gray-50 rounded-xl">
                    <p class="text-2xl font-bold text-gray-800">${fmtK(c.video_plays)}</p>
                    <p class="text-xs text-gray-400 mt-0.5">Reproducciones</p>
                </div>
                <div class="text-center p-3 bg-gray-50 rounded-xl">
                    <p class="text-2xl font-bold text-gray-800">${fmtK(c.video_watched_2s)}</p>
                    <p class="text-xs text-gray-400 mt-0.5">Vistas 2 seg.</p>
                </div>
                <div class="text-center p-3 bg-gray-50 rounded-xl">
                    <p class="text-2xl font-bold text-gray-800">${fmtK(c.video_watched_6s)}</p>
                    <p class="text-xs text-gray-400 mt-0.5">Vistas 6 seg.</p>
                </div>
                <div class="text-center p-3 bg-blue-50 rounded-xl border border-blue-100">
                    <p class="text-2xl font-bold text-blue-700">${(c.video_completion_rate||0).toFixed(1)}%</p>
                    <p class="text-xs text-blue-400 mt-0.5">% Completado</p>
                </div>
                <div class="text-center p-3 bg-gray-50 rounded-xl">
                    <p class="text-2xl font-bold text-gray-800">${(c.average_video_play||0).toFixed(1)}s</p>
                    <p class="text-xs text-gray-400 mt-0.5">Tiempo promedio</p>
                </div>
            </div>
        </div>` : '';

    // Demographics block
    const demo = ta.demographics;
    const hasDemographics = (demo?.age?.length || demo?.gender?.length || demo?.country?.length);
    const demoBlock = hasDemographics ? `
        <div class="mt-6 bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div class="flex items-center gap-2 mb-4">
                <i class="fas fa-users text-gray-500"></i>
                <span class="text-sm font-semibold text-gray-700 uppercase tracking-wide">Audiencia Demográfica</span>
            </div>
            <div class="grid gap-6 md:grid-cols-3">
                ${demo?.gender?.length ? `<div>
                    <p class="text-xs text-gray-400 uppercase font-medium mb-2">Género</p>
                    ${_demoBar(demo.gender, 'value', 'impressions')}
                </div>` : ''}
                ${demo?.age?.length ? `<div>
                    <p class="text-xs text-gray-400 uppercase font-medium mb-2">Edad</p>
                    ${_demoBar(demo.age, 'value', 'impressions')}
                </div>` : ''}
                ${demo?.country?.length ? `<div>
                    <p class="text-xs text-gray-400 uppercase font-medium mb-2">Top Países</p>
                    ${_demoBar(demo.country, 'value', 'impressions')}
                </div>` : ''}
            </div>
        </div>` : '';

    // Engagement breakdown
    const hasEngagement = c.likes > 0 || c.comments > 0 || c.shares > 0;
    const engagementBlock = hasEngagement ? `
        <div class="mt-4 grid gap-3" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr))">
            <div class="bg-white border border-gray-100 rounded-xl p-3 text-center shadow-sm">
                <i class="far fa-heart text-red-400 text-lg mb-1"></i>
                <p class="text-sm font-bold text-gray-800">${fmtK(c.likes)}</p>
                <p class="text-xs text-gray-400">Likes</p>
            </div>
            <div class="bg-white border border-gray-100 rounded-xl p-3 text-center shadow-sm">
                <i class="far fa-comment text-blue-400 text-lg mb-1"></i>
                <p class="text-sm font-bold text-gray-800">${fmtK(c.comments)}</p>
                <p class="text-xs text-gray-400">Comentarios</p>
            </div>
            <div class="bg-white border border-gray-100 rounded-xl p-3 text-center shadow-sm">
                <i class="fas fa-share text-green-400 text-lg mb-1"></i>
                <p class="text-sm font-bold text-gray-800">${fmtK(c.shares)}</p>
                <p class="text-xs text-gray-400">Compartidos</p>
            </div>
        </div>` : '';

    return `<div class="pdf-no-break">
        <div class="flex items-center gap-3 mb-4">
            <div class="w-8 h-8 rounded-full bg-gray-800 flex items-center justify-center">
                <span class="text-white text-xs font-bold">TK</span>
            </div>
            ${_secTitle('TikTok Ads')}
        </div>
        <div class="grid gap-4" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))">${kpis}</div>
        ${engagementBlock}
        ${videoBlock}
        ${demoBlock}
        ${ta.topAds?.length ? `<div class="mt-6">
            ${_secTitle('Top Anuncios TikTok')}
            <div class="grid gap-4" style="grid-template-columns:repeat(auto-fill,minmax(190px,1fr))">
                ${ta.topAds.map(adCard).join('')}
            </div>
        </div>` : ''}
        ${_aiBlock(r.analyses?.tiktokAds, 'Análisis TikTok Ads', 'fa-robot')}
    </div>`;
}

function _demoBar(rows, labelKey, valueKey) {
    const total = rows.reduce((s, r) => s + Number(r[valueKey] || 0), 0);
    if (!total) return '<p class="text-xs text-gray-300">Sin datos</p>';
    return rows.map(r => {
        const val = Number(r[valueKey] || 0);
        const pct = total > 0 ? Math.round((val / total) * 100) : 0;
        const label = String(r[labelKey] || '').replace('MALE', 'Hombre').replace('FEMALE', 'Mujer').replace('UNKNOWN', 'N/D');
        return `<div class="flex items-center gap-2 mb-1.5">
            <span class="text-xs text-gray-500 w-20 flex-shrink-0 truncate">${label}</span>
            <div class="flex-1 bg-gray-100 rounded-full h-2">
                <div class="bg-blue-500 h-2 rounded-full" style="width:${pct}%"></div>
            </div>
            <span class="text-xs font-medium text-gray-600 w-10 text-right">${pct}%</span>
        </div>`;
    }).join('');
}

function _funnelSection(r) {
    const m = r.meta.current;
    const stages = [
        { n: 1, label: 'Conocimiento', icon: 'fa-eye',          val: fmtK(m.reach),       sub: 'Alcance',       bg: 'bg-blue-50   border-blue-200' },
        { n: 2, label: 'Consideración', icon: 'fa-hand-pointer', val: fmtK(m.engagements), sub: 'Interacciones', bg: 'bg-indigo-50  border-indigo-200' },
        { n: 3, label: 'Conversión',    icon: 'fa-comments',     val: fmtNum(m.conversions),sub: 'Leads',        bg: 'bg-purple-50  border-purple-200' },
        { n: 4, label: 'Inversión',     icon: 'fa-coins',        val: fmtBs(m.spend),      sub: 'Spend',         bg: 'bg-orange-50  border-orange-200' },
    ];
    return `<div class="pdf-no-break">
        ${_secTitle('Análisis de Funnel')}
        <div class="grid grid-cols-2 gap-4 md:grid-cols-4">
            ${stages.map(s => `<div class="relative ${s.bg} border rounded-2xl p-5 flex flex-col items-center text-center">
                <span class="absolute -top-3 -left-2 w-7 h-7 bg-white border border-gray-200 rounded-full flex items-center justify-center text-xs font-bold text-gray-500 shadow-sm">${s.n}</span>
                <i class="fas ${s.icon} text-2xl text-gray-500 mb-2"></i>
                <p class="text-xs text-gray-500 uppercase tracking-wide">${s.label}</p>
                <p class="text-xl font-bold text-gray-800 mt-1">${s.val}</p>
                <p class="text-xs text-gray-400">${s.sub}</p>
            </div>`).join('')}
        </div>
    </div>`;
}

function _aiBlock(text, title, icon = 'fa-robot', isList = false) {
    if (!text) return '';
    let body;
    if (isList) {
        const items = text.split('\n').filter(Boolean)
            .map(l => `<li class="flex items-start gap-2"><i class="fas fa-check-circle text-green-500 mt-0.5 flex-shrink-0 text-xs"></i><span>${l.replace(/^[-•]\s*/,'')}</span></li>`).join('');
        body = `<ul class="space-y-2 text-sm text-gray-700">${items}</ul>`;
    } else {
        body = `<p class="text-sm text-gray-700 leading-relaxed whitespace-pre-line">${text}</p>`;
    }
    const bg = isList ? 'bg-green-50 border-green-100' : 'bg-blue-50 border-blue-100';
    const ic = isList ? 'fa-lightbulb text-green-500' : `${icon} text-blue-500`;
    const tt = isList ? 'text-green-700' : 'text-blue-700';
    return `<div class="${bg} border rounded-2xl p-5 mt-4 pdf-no-break">
        <div class="flex items-center gap-2 mb-2">
            <i class="fas ${ic}"></i>
            <span class="text-sm font-semibold ${tt}">${title}</span>
        </div>
        ${body}
    </div>`;
}

// ─── Charts (always after DOM painted) ───────────────────────────────────────
function _renderCharts() {
    const r = _s.report;
    if (!r) return;

    // Meta monthly
    const monthly = r.meta?.monthly;
    const metaEl = document.getElementById('chartMetaEvo');
    if (metaEl && monthly?.length) {
        // Guard: if container has no width yet, retry after another tick
        if (metaEl.clientWidth === 0) { setTimeout(_renderCharts, 150); return; }
        if (_s.chartMeta) { try { _s.chartMeta.destroy(); } catch(_) {} }
        _s.chartMeta = new ApexCharts(metaEl, {
            chart: { type: 'bar', height: 220, toolbar: { show: false }, fontFamily: 'Poppins, sans-serif', animations: { enabled: false } },
            series: [
                { name: 'Inversión (Bs.)', type: 'bar',  data: monthly.map(m => m.spend) },
                { name: 'Leads',           type: 'line', data: monthly.map(m => m.conversions) },
            ],
            xaxis: { categories: monthly.map(m => m.month), labels: { style: { fontSize: '11px' } } },
            yaxis: [
                { title: { text: 'Bs.' }, labels: { formatter: v => `Bs.${Number(v).toFixed(0)}` } },
                { opposite: true, title: { text: 'Leads' } },
            ],
            colors: ['#3b82f6', '#f97316'],
            dataLabels: { enabled: false },
            stroke: { curve: 'smooth', width: [0, 3] },
            plotOptions: { bar: { borderRadius: 4, columnWidth: '50%' } },
            legend: { position: 'top' },
            tooltip: { shared: true },
        });
        _s.chartMeta.render();
    }

    // TikTok organic snapshots
    const snaps = r.tiktokOrganic?.snapshots;
    const tkEl  = document.getElementById('chartTkOrg');
    if (tkEl && snaps?.length) {
        if (_s.chartTiktok) { try { _s.chartTiktok.destroy(); } catch(_) {} }
        _s.chartTiktok = new ApexCharts(tkEl, {
            chart: { type: 'area', height: 200, toolbar: { show: false }, fontFamily: 'Poppins, sans-serif', animations: { enabled: false } },
            series: [{ name: 'Seguidores', data: snaps.map(s => Number(s.follower_count)) }],
            xaxis: { categories: snaps.map(s => s.date), labels: { style: { fontSize: '10px' }, rotate: -30, rotateAlways: false } },
            colors: ['#111827'],
            fill: { type: 'gradient', gradient: { opacityFrom: 0.3, opacityTo: 0 } },
            stroke: { curve: 'smooth', width: 2 },
            dataLabels: { enabled: false },
        });
        _s.chartTiktok.render();
    }
}

// ─── Goals modal ──────────────────────────────────────────────────────────────
const GOAL_FIELDS = [
    { group: 'Meta Ads',        fields: [
        { name: 'budget',       label: 'Presupuesto (Bs.)' },
        { name: 'leads',        label: 'Leads / Conversiones' },
        { name: 'impressions',  label: 'Impresiones' },
        { name: 'reach',        label: 'Alcance' },
        { name: 'interactions', label: 'Interacciones' },
    ]},
    { group: 'TikTok Ads',      fields: [
        { name: 'tiktok_ads_leads',        label: 'Conversiones TikTok' },
        { name: 'tiktok_ads_impressions',  label: 'Impresiones TikTok' },
    ]},
    { group: 'TikTok Orgánico', fields: [
        { name: 'tiktok_views',     label: 'Visualizaciones' },
        { name: 'tiktok_followers', label: 'Nuevos seguidores meta' },
    ]},
];

function _openGoals() {
    const modal = document.getElementById('infGoalsModal');
    const form  = document.getElementById('infGoalsForm');
    if (!modal || !form) return;

    const goals = _s.report?.goals || {};
    form.innerHTML = GOAL_FIELDS.map(g => `
        <div class="text-xs text-gray-400 uppercase tracking-wide font-semibold pt-2 pb-1 border-b">${g.group}</div>
        ${g.fields.map(f => `<div class="flex items-center gap-3">
            <label class="text-sm text-gray-600 w-48 flex-shrink-0">${f.label}</label>
            <input type="number" name="${f.name}" value="${goals[f.name] || 0}"
                class="flex-1 border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-blue-500">
        </div>`).join('')}
    `).join('');

    modal.classList.remove('hidden'); modal.classList.add('flex');

    document.getElementById('infGoalsClose')?.addEventListener('click',  _closeGoals);
    document.getElementById('infGoalsCancel')?.addEventListener('click', _closeGoals);
    document.getElementById('infGoalsSave')?.addEventListener('click',   _saveGoals);
}

function _closeGoals() {
    const m = document.getElementById('infGoalsModal');
    m?.classList.add('hidden'); m?.classList.remove('flex');
}

async function _saveGoals() {
    if (!_s.brand || !_s.period) return;
    const inputs = document.getElementById('infGoalsForm')?.querySelectorAll('input') || [];
    const data = {};
    inputs.forEach(i => { data[i.name] = Number(i.value) || 0; });

    const btn = document.getElementById('infGoalsSave');
    btn.textContent = 'Guardando...'; btn.disabled = true;
    try {
        await ApiService.saveReportGoals(_s.brand.id, _s.period, data);
        _closeGoals();
        await _loadReport();
    } catch (e) {
        alert('Error: ' + e.message);
    } finally {
        btn.textContent = 'Guardar'; btn.disabled = false;
    }
}

// ─── AI analysis ─────────────────────────────────────────────────────────────
async function _runAI() {
    if (!_s.brand || !_s.period) return;
    const btn = document.getElementById('infAiBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Analizando...';
    try {
        await ApiService.analyzeReport(_s.brand.id, _s.period);
        await _loadReport();
    } catch (e) {
        alert('Error IA: ' + e.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-robot"></i> Analizar IA';
    }
}

// ─── PDF ──────────────────────────────────────────────────────────────────────
function _downloadPdf() {
    const content = document.getElementById('rptContent');
    if (!content) return;

    const hideEls = ['#infGoalsBtn','#infAiBtn','#infPdfBtn','#infGoalsModal'].flatMap(s => [...document.querySelectorAll(s)]);
    hideEls.forEach(el => { el._pd = el.style.display; el.style.display = 'none'; });

    const hdr = document.createElement('div');
    hdr.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;padding-bottom:12px;border-bottom:2px solid #e5e7eb">
        <div>
            <h1 style="font-size:18px;font-weight:700;color:#111827;margin:0">Informe Mensual FOBO</h1>
            <p style="font-size:12px;color:#6b7280;margin:2px 0 0">${_monthLabel(_s.period)} — ${_s.brand?.name || ''}</p>
        </div>
        <p style="font-size:10px;color:#9ca3af">Generado ${new Date().toLocaleDateString('es-BO')}</p>
    </div>`;
    content.insertBefore(hdr, content.firstChild);

    html2pdf().set({
        margin: [10,10,10,10],
        filename: `Informe_${_s.brand?.name || 'FOBO'}_${_s.period}.pdf`,
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['avoid-all','css'] },
    }).from(content).save().then(() => {
        content.removeChild(hdr);
        hideEls.forEach(el => { el.style.display = el._pd ?? ''; });
    });
}
