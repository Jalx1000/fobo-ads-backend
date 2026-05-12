import { ApiService } from './api.js';

// ─── Formatters ───────────────────────────────────────────────────────────────
const fmt = {
  usd: v => `Bs. ${(v||0).toLocaleString('es-BO',{minimumFractionDigits:2,maximumFractionDigits:2})}`,
  num: v => (v||0).toLocaleString('es-BO'),
  mm:  v => { const n=v||0; return n>=1e6?`${(n/1e6).toFixed(2)}MM`:n>=1e3?`${(n/1e3).toFixed(1)}K`:String(n); },
  pct: v => `${(v||0).toFixed(2)}%`,
};

// ─── KPI card catalog ─────────────────────────────────────────────────────────
const KPI_CATALOG = [
  { key:'spend',          label:'Inversión',         icon:'fa-dollar-sign', color:'#3b82f6', fmt:'usd' },
  { key:'reach',          label:'Alcance',            icon:'fa-users',       color:'#10b981', fmt:'mm'  },
  { key:'impressions',    label:'Impresiones',        icon:'fa-eye',         color:'#8b5cf6', fmt:'mm'  },
  { key:'clicks',         label:'Clics',              icon:'fa-mouse-pointer',color:'#f59e0b',fmt:'num' },
  { key:'conversions',    label:'Leads / Conv.',      icon:'fa-bullseye',    color:'#6366f1', fmt:'num' },
  { key:'cpm',            label:'CPM',                icon:'fa-tag',         color:'#f97316', fmt:'usd' },
  { key:'ctr',            label:'CTR',                icon:'fa-percent',     color:'#ec4899', fmt:'pct' },
  { key:'cpc',            label:'CPC',                icon:'fa-coins',       color:'#14b8a6', fmt:'usd' },
  { key:'cost_per_result',label:'Costo / Resultado',  icon:'fa-chart-line',  color:'#ef4444', fmt:'usd' },
  { key:'engagements',    label:'Interacciones',      icon:'fa-heart',       color:'#f43f5e', fmt:'num' },
];

const DEFAULT_KPI_KEYS = ['spend','reach','impressions','conversions','cpm','cost_per_result'];

// ─── ISO → TopoJSON map for world map ────────────────────────────────────────
const ISO2_TO_TOPO_ID = {
  MX:44,US:840,CO:170,AR:32,CL:152,PE:604,EC:218,VE:862,
  BO:68,PY:600,UY:858,CR:188,PA:591,GT:320,HN:340,SV:222,
  NI:558,DO:214,CU:192,PR:630,ES:724,BR:76,CA:124,GB:826,
  DE:276,FR:250,IT:380,PT:620,NL:528,BE:56,CH:756,AU:36,
  JP:392,CN:156,IN:356,KR:410,ZA:710,NG:566,EG:818,AE:784,
};

// ─── GridStack instance + ApexCharts registry ────────────────────────────────
let _grid = null;
let _apexSpend = null;
let _apexPlatform = null;
let _apexMonthly = null;

function destroyApex() {
  if (_apexSpend)    { _apexSpend.destroy();    _apexSpend    = null; }
  if (_apexPlatform) { _apexPlatform.destroy();  _apexPlatform = null; }
  if (_apexMonthly)  { _apexMonthly.destroy();   _apexMonthly  = null; }
}

function monthLabel(m) {
  if (!m) return m;
  const [y, mo] = m.split('-');
  const names = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  return `${names[parseInt(mo,10)-1]} ${y.slice(2)}`;
}

// ─── Main view export ────────────────────────────────────────────────────────
export const AdsView = {
  _allBrands: [],
  _currentConfig: null,
  _currentReport: null,

  render: async () => `
    <div class="space-y-6 animate-fade-in" id="adsRoot">

      <!-- FILTROS -->
      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-wrap gap-4 items-end">
        <div class="space-y-1">
          <label class="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Marca</label>
          <select id="brandFilter" class="block w-52 px-3 py-2 border rounded-xl text-sm bg-white font-bold text-blue-600">
            <option value="">Cargando...</option>
          </select>
        </div>
        <div class="space-y-1">
          <label class="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Período</label>
          <div class="flex gap-2 items-center">
            <input type="date" id="rptStart" class="px-3 py-2 border rounded-xl text-sm bg-gray-50">
            <span class="text-gray-300 text-xs">→</span>
            <input type="date" id="rptEnd"   class="px-3 py-2 border rounded-xl text-sm bg-gray-50">
          </div>
        </div>
        <div class="space-y-1">
          <label class="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Plataforma</label>
          <select id="rptPlatform" class="block w-40 px-3 py-2 border rounded-xl text-sm bg-gray-50">
            <option value="all">Todas</option>
            <option value="facebook">Facebook</option>
            <option value="instagram">Instagram</option>
          </select>
        </div>
        <button id="btnSync"
          class="px-5 py-2 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition flex items-center gap-2">
          <i class="fas fa-sync-alt text-xs" id="syncIcon"></i> Sincronizar
        </button>
        <button id="btnConfig"
          class="hidden px-5 py-2 border-2 border-blue-600 text-blue-600 text-sm font-bold rounded-xl hover:bg-blue-50 transition flex items-center gap-2">
          <i class="fas fa-sliders-h text-xs"></i> Editar Informe
        </button>
        <button id="btnPdf"
          class="hidden px-5 py-2 border-2 border-gray-200 text-gray-600 text-sm font-bold rounded-xl hover:bg-gray-50 transition flex items-center gap-2">
          <i class="fas fa-file-pdf text-xs text-red-500" id="pdfIcon"></i> Descargar PDF
        </button>
        <div id="syncBadge" class="hidden ml-auto flex items-center gap-1 text-xs font-bold text-green-600 bg-green-50 px-3 py-1 rounded-full border border-green-200">
          <i class="fas fa-sync-alt text-[10px]"></i> Datos actualizados
        </div>
      </div>

      <!-- SPINNER -->
      <div id="rptSpinner" class="hidden bg-white rounded-2xl border border-blue-100 p-16 text-center space-y-4">
        <div class="flex justify-center">
          <div class="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        </div>
        <p class="text-sm font-semibold text-gray-600" id="spinnerMsg">Cargando...</p>
      </div>

      <!-- SIN CUENTAS -->
      <div id="rptNoAccounts" class="hidden bg-white rounded-2xl border border-yellow-100 p-16 text-center space-y-4">
        <i class="fab fa-facebook text-5xl text-gray-200"></i>
        <h3 class="font-bold text-gray-700">Sin cuentas Meta conectadas</h3>
        <p class="text-sm text-gray-400">Esta marca no tiene cuentas de anuncios conectadas.</p>
        <a href="/cuentas" data-link class="inline-block px-5 py-2 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition">
          Conectar en Cuentas
        </a>
      </div>

      <!-- SIN DATOS -->
      <div id="rptNoData" class="hidden bg-white rounded-2xl border border-gray-100 p-16 text-center space-y-3">
        <i class="fas fa-inbox text-5xl text-gray-200"></i>
        <h3 class="font-bold text-gray-700">Sin datos para este período</h3>
        <p class="text-sm text-gray-400">Haz clic en <strong>Sincronizar</strong> para traer datos desde Meta.</p>
      </div>

      <!-- SIN CONFIG: estado vacío de informe -->
      <div id="rptUnconfigured" class="hidden bg-white rounded-2xl border-2 border-dashed border-blue-200 p-16 text-center space-y-4">
        <div class="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto">
          <i class="fas fa-sliders-h text-2xl text-blue-400"></i>
        </div>
        <h3 class="font-bold text-gray-700 text-lg">Informe no configurado</h3>
        <p class="text-sm text-gray-400 max-w-sm mx-auto">Configura qué KPIs mostrar para esta marca y cuál es el evento de conversión principal.</p>
        <button id="btnConfigureNow"
          class="inline-flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition">
          <i class="fas fa-plus"></i> Crear Informe
        </button>
      </div>

      <!-- CONTENIDO DEL REPORTE -->
      <div id="rptContent" class="hidden space-y-6">

        <!-- Header -->
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-xl font-bold text-gray-900" id="rptBrandName"></h2>
            <p class="text-sm text-gray-400" id="rptPeriodLabel"></p>
          </div>
        </div>

        <!-- KPI GridStack -->
        <div class="grid-stack" id="kpiGrid"></div>

        <!-- Monthly chart -->
        <div id="monthlyChartWrap" class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <div class="text-xs font-bold text-gray-400 uppercase tracking-wide mb-4">Evolución mensual — Leads · Inversión · CPL · CTR</div>
          <div id="chartMonthly"></div>
        </div>

        <!-- Charts row -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div class="text-xs font-bold text-gray-400 uppercase tracking-wide mb-4">Inversión por plataforma</div>
            <div id="chartSpend"></div>
          </div>
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div class="text-xs font-bold text-gray-400 uppercase tracking-wide mb-4">Distribución plataforma</div>
            <div id="chartPlatform"></div>
          </div>
        </div>

        <!-- By brand table -->
        <div id="rptByBrand" class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden hidden">
          <div class="px-5 py-4 border-b border-gray-50">
            <div class="text-xs font-bold text-gray-400 uppercase tracking-wide">Por marca</div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm" id="tblByBrand">
              <thead class="bg-gray-50 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                <tr>
                  <th class="px-4 py-3 text-left">Marca</th>
                  <th class="px-4 py-3 text-right">Inversión</th>
                  <th class="px-4 py-3 text-right">Alcance</th>
                  <th class="px-4 py-3 text-right">Impresiones</th>
                  <th class="px-4 py-3 text-right">Leads</th>
                  <th class="px-4 py-3 text-right">CPR</th>
                </tr>
              </thead>
              <tbody id="tblByBrandBody"></tbody>
            </table>
          </div>
        </div>

        <!-- Expandable campaigns table -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div class="px-5 py-4 border-b border-gray-50 flex items-center justify-between">
            <div class="text-xs font-bold text-gray-400 uppercase tracking-wide">Campañas</div>
            <span id="campaignCount" class="text-[10px] text-gray-400 font-semibold"></span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm" id="tblCampaigns">
              <thead class="bg-gray-50 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                <tr>
                  <th class="px-4 py-3 text-left w-8"></th>
                  <th class="px-4 py-3 text-left">Campaña</th>
                  <th class="px-4 py-3 text-right">Inversión</th>
                  <th class="px-4 py-3 text-right">Alcance</th>
                  <th class="px-4 py-3 text-right">Impresiones</th>
                  <th class="px-4 py-3 text-right">Leads</th>
                  <th class="px-4 py-3 text-right">CPL</th>
                  <th class="px-4 py-3 text-right">CTR</th>
                </tr>
              </thead>
              <tbody id="tblCampaignsBody"></tbody>
            </table>
          </div>
        </div>

      </div>
    </div>

    <!-- PANEL LATERAL DE CONFIGURACIÓN -->
    <div id="configPanel" class="hidden fixed inset-0 z-50 flex">
      <div class="absolute inset-0 bg-black/40 backdrop-blur-sm" id="configOverlay"></div>
      <div class="relative ml-auto w-full max-w-md bg-white h-full overflow-y-auto shadow-2xl flex flex-col">
        <div class="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 class="text-base font-bold text-gray-900">Configurar Informe</h2>
            <p class="text-xs text-gray-400 mt-0.5" id="configBrandLabel"></p>
          </div>
          <button id="configClose" class="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 transition">
            <i class="fas fa-times text-xs"></i>
          </button>
        </div>

        <!-- Sección: Evento de conversión -->
        <div class="px-6 py-5 border-b border-gray-50">
          <div class="text-xs font-bold text-gray-700 uppercase tracking-wide mb-3">Evento de conversión</div>
          <p class="text-xs text-gray-400 mb-3">Selecciona cuál acción cuenta como lead/conversión para esta marca.</p>
          <div id="actionsList" class="space-y-2">
            <div class="animate-pulse h-8 bg-gray-100 rounded-lg"></div>
            <div class="animate-pulse h-8 bg-gray-100 rounded-lg"></div>
            <div class="animate-pulse h-8 bg-gray-100 rounded-lg"></div>
          </div>
        </div>

        <!-- Sección: Gráfico mensual -->
        <div class="px-6 py-4 border-b border-gray-50">
          <div class="flex items-center justify-between">
            <div>
              <div class="text-xs font-bold text-gray-700 uppercase tracking-wide">Gráfico mensual</div>
              <p class="text-xs text-gray-400 mt-0.5">Evolución de Leads, Inversión, CPL y CTR por mes</p>
            </div>
            <label class="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" id="monthlyChartToggle" class="sr-only" checked>
              <div class="monthly-toggle w-9 h-5 rounded-full transition-colors bg-blue-600">
                <div class="monthly-knob w-3.5 h-3.5 bg-white rounded-full shadow transition-transform mt-0.5 translate-x-4"></div>
              </div>
            </label>
          </div>
        </div>

        <!-- Sección: KPI Cards -->
        <div class="px-6 py-5 flex-1">
          <div class="text-xs font-bold text-gray-700 uppercase tracking-wide mb-1">KPI Cards</div>
          <p class="text-xs text-gray-400 mb-4">Arrastra para reordenar. Activa o desactiva cada métrica.</p>
          <div id="kpiSortable" class="space-y-2"></div>
        </div>

        <!-- Footer -->
        <div class="px-6 py-5 border-t border-gray-100 flex gap-3">
          <button id="configSave"
            class="flex-1 px-5 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition">
            Guardar
          </button>
          <button id="configCancel"
            class="px-5 py-2.5 border border-gray-200 text-gray-600 text-sm font-bold rounded-xl hover:bg-gray-50 transition">
            Cancelar
          </button>
        </div>
      </div>
    </div>
  `,

  afterRender: async () => {
    // Default dates: last 30 days
    const now = new Date();
    const ago = new Date(Date.now() - 30 * 86400000);
    document.getElementById('rptStart').value = ago.toISOString().slice(0,10);
    document.getElementById('rptEnd').value   = now.toISOString().slice(0,10);

    await AdsView._loadBrands();

    document.getElementById('btnSync').addEventListener('click', () => AdsView._loadReport({ sync: true }));
    document.getElementById('btnConfig').addEventListener('click', AdsView._openConfig);
    document.getElementById('btnPdf').addEventListener('click', AdsView._downloadPdf);
    document.getElementById('btnConfigureNow')?.addEventListener('click', AdsView._openConfig);
    document.getElementById('configClose').addEventListener('click', AdsView._closeConfig);
    document.getElementById('configOverlay').addEventListener('click', AdsView._closeConfig);
    document.getElementById('configCancel').addEventListener('click', AdsView._closeConfig);
    document.getElementById('configSave').addEventListener('click', AdsView._saveConfig);

    AdsView._loadReport({ sync: false });
  },

  // ── BRANDS ────────────────────────────────────────────────────────────────
  _loadBrands: async () => {
    try {
      const brands = await ApiService.fetchMetaMetricBrands();
      AdsView._allBrands = brands;
      const sel = document.getElementById('brandFilter');
      sel.innerHTML = '<option value="all">Todas las marcas</option>' +
        brands.map(b => `<option value="${b.id}">${b.name}</option>`).join('');
    } catch (e) {
      console.error('Error loading brands:', e);
    }
  },

  // ── LOAD REPORT ──────────────────────────────────────────────────────────
  _loadReport: async ({ sync = false } = {}) => {
    const brandId  = document.getElementById('brandFilter').value;
    const start    = document.getElementById('rptStart').value;
    const end      = document.getElementById('rptEnd').value;
    const platform = document.getElementById('rptPlatform').value;

    if (!start || !end) return;

    AdsView._show('rptSpinner');
    document.getElementById('spinnerMsg').textContent = sync ? 'Sincronizando con Meta...' : 'Cargando reporte...';
    document.getElementById('syncIcon').className = sync ? 'fas fa-spinner fa-spin text-xs' : 'fas fa-sync-alt text-xs';
    document.getElementById('btnSync').disabled = true;

    try {
      if (sync) {
        await ApiService.syncMetaMetrics({ brandId, start, end });
        document.getElementById('spinnerMsg').textContent = 'Cargando reporte...';
      }

      const [data, config] = await Promise.all([
        ApiService.fetchMetaMetricsReport({ brandId, start, end, platform }),
        brandId && brandId !== 'all'
          ? fetch(`/meta-metrics/brands/${brandId}/config`).then(r => r.json()).catch(() => null)
          : Promise.resolve(null),
      ]);

      AdsView._currentReport = data;
      AdsView._currentConfig = config;

      if (sync) document.getElementById('syncBadge').classList.remove('hidden');

      if (!data.hasAccounts) { AdsView._show('rptNoAccounts'); return; }
      if (!data.hasData)     {
        // Has accounts but no data — show unconfigured or no data
        if (!config && brandId && brandId !== 'all') {
          AdsView._show('rptUnconfigured');
        } else {
          AdsView._show('rptNoData');
        }
        return;
      }

      AdsView._renderReport(data, config);
    } catch (e) {
      console.error('Error loading report:', e);
      AdsView._show('rptNoData');
    } finally {
      document.getElementById('syncIcon').className = 'fas fa-sync-alt text-xs';
      document.getElementById('btnSync').disabled = false;
    }
  },

  // ── RENDER REPORT ─────────────────────────────────────────────────────────
  _renderReport: (data, config) => {
    const { summary, byPlatform, byBrand, scope } = data;
    const brandId = document.getElementById('brandFilter').value;

    // Header
    const brandLabel = scope.brandId === 'all'
      ? (scope.agency && scope.agency !== 'all' ? scope.agency : 'Todas las marcas')
      : (AdsView._allBrands.find(b => b.id === scope.brandId)?.name || scope.brandId);
    document.getElementById('rptBrandName').textContent = brandLabel;
    document.getElementById('rptPeriodLabel').textContent =
      `${data.period.start} → ${data.period.end}  ·  ${scope.accountCount} cuenta(s)`;

    // Determine which KPI keys to show
    let kpiKeys = DEFAULT_KPI_KEYS;
    if (config?.kpi_cards && Array.isArray(config.kpi_cards) && config.kpi_cards.length > 0) {
      kpiKeys = config.kpi_cards.map(c => c.key || c).filter(Boolean);
    }

    // Show/hide config + PDF buttons
    if (brandId && brandId !== 'all') {
      document.getElementById('btnConfig').classList.remove('hidden');
    }
    document.getElementById('btnPdf').classList.remove('hidden');

    // Build KPI grid with GridStack
    AdsView._buildKpiGrid(kpiKeys, summary);

    // Charts with ApexCharts
    destroyApex();
    AdsView._renderSpendChart(data);
    AdsView._renderPlatformChart(byPlatform);

    // Monthly chart
    const showMonthly = !config?.show_monthly_chart === false; // default: true
    const monthlyWrap = document.getElementById('monthlyChartWrap');
    if (monthlyWrap) monthlyWrap.style.display = showMonthly === false ? 'none' : '';
    AdsView._renderMonthlyChart(data.monthly || []);

    // Tables
    AdsView._renderByBrandTable(byBrand);
    AdsView._renderCampaignTable(data.campaigns || []);

    AdsView._show('rptContent');
  },

  // ── KPI GRID (GridStack) ─────────────────────────────────────────────────
  _buildKpiGrid: (kpiKeys, summary) => {
    // Destroy previous instance cleanly
    if (_grid) { _grid.destroy(true); _grid = null; }

    // Replace container to avoid stale GridStack state
    const old = document.getElementById('kpiGrid');
    const container = document.createElement('div');
    container.id = 'kpiGrid';
    container.className = 'grid-stack';
    old.replaceWith(container);

    // Calculate card width to fill 12 columns evenly
    const count  = kpiKeys.filter(k => KPI_CATALOG.find(c => c.key === k)).length;
    const perRow = count <= 3 ? count : count <= 6 ? Math.ceil(count / 2) : 4;
    const cardW  = Math.floor(12 / perRow);

    const widgets = kpiKeys
      .map(key => KPI_CATALOG.find(c => c.key === key))
      .filter(Boolean)
      .map(cfg => {
        const value   = summary[cfg.key] ?? 0;
        const display = fmt[cfg.fmt] ? fmt[cfg.fmt](value) : value;
        return { cfg, display };
      });

    // Init first, then add items — avoids coordinate conflicts
    _grid = GridStack.init({
      column:      12,
      cellHeight:  80,
      margin:      8,
      animate:     false,
      float:       false,
      disableResize: true,
    }, container);

    widgets.forEach(({ cfg, display }) => {
      const el = document.createElement('div');
      el.innerHTML = `
        <div class="grid-stack-item-content">
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 h-full flex flex-col justify-between hover:shadow-md transition-shadow">
            <div class="flex items-center justify-between">
              <span class="text-[10px] font-bold text-gray-400 uppercase tracking-wider">${cfg.label}</span>
              <span class="w-8 h-8 rounded-xl flex items-center justify-center" style="background:${cfg.color}18">
                <i class="fas ${cfg.icon} text-xs" style="color:${cfg.color}"></i>
              </span>
            </div>
            <div class="mt-3">
              <div class="text-2xl font-black text-gray-900">${display}</div>
            </div>
          </div>
        </div>
      `;
      _grid.addWidget(el, { w: cardW, h: 2, minW: 2 });
    });
  },

  // ── APEX: Inversión diaria ────────────────────────────────────────────────
  _renderSpendChart: (data) => {
    const el = document.getElementById('chartSpend');
    if (!el || typeof ApexCharts === 'undefined') return;

    // Build daily spend from byBrand or summary — use byPlatform for series
    const byPlatform = data.byPlatform || [];
    const platforms  = [...new Set(byPlatform.map(p => p.platform))];
    const labels     = byPlatform.length ? byPlatform.map(p => p.platform) : ['Total'];
    const spendData  = byPlatform.length ? byPlatform.map(p => +(p.spend||0).toFixed(2)) : [+(data.summary.spend||0).toFixed(2)];

    _apexSpend = new ApexCharts(el, {
      chart: { type: 'bar', height: 220, toolbar: { show: false }, fontFamily: 'Poppins, sans-serif' },
      series: [{ name: 'Inversión', data: spendData }],
      xaxis: { categories: labels.map(l => l.charAt(0).toUpperCase() + l.slice(1)) },
      yaxis: { labels: { formatter: v => `Bs. ${(v||0).toLocaleString('es-BO',{maximumFractionDigits:0})}` } },
      colors: ['#3b82f6'],
      plotOptions: { bar: { borderRadius: 6, columnWidth: '50%' } },
      dataLabels: { enabled: false },
      grid: { borderColor: '#f1f5f9', strokeDashArray: 4 },
      tooltip: { y: { formatter: v => fmt.usd(v) } },
    });
    _apexSpend.render();
  },

  // ── APEX: Por plataforma (donut) ──────────────────────────────────────────
  _renderPlatformChart: (byPlatform) => {
    const el = document.getElementById('chartPlatform');
    if (!el || typeof ApexCharts === 'undefined' || !byPlatform?.length) return;

    const labels = byPlatform.map(p => p.platform.charAt(0).toUpperCase() + p.platform.slice(1));
    const series = byPlatform.map(p => +(p.spend||0).toFixed(2));

    _apexPlatform = new ApexCharts(el, {
      chart: { type: 'donut', height: 220, fontFamily: 'Poppins, sans-serif' },
      series,
      labels,
      colors: ['#3b82f6','#ec4899','#8b5cf6','#f59e0b','#10b981'],
      legend: { position: 'bottom', fontSize: '11px' },
      plotOptions: { pie: { donut: { size: '65%' } } },
      dataLabels: { formatter: (v) => `${v.toFixed(1)}%` },
      tooltip: { y: { formatter: v => fmt.usd(v) } },
    });
    _apexPlatform.render();
  },

  // ── TABLES ────────────────────────────────────────────────────────────────
  _renderByBrandTable: (byBrand) => {
    const section = document.getElementById('rptByBrand');
    const tbody   = document.getElementById('tblByBrandBody');
    if (!byBrand?.length || byBrand.length < 2) { section.classList.add('hidden'); return; }

    section.classList.remove('hidden');
    tbody.innerHTML = byBrand.map(row => `
      <tr class="border-t border-gray-50 hover:bg-gray-50 transition">
        <td class="px-4 py-3 font-semibold text-gray-800">${row.client || row.brand || '—'}</td>
        <td class="px-4 py-3 text-right font-mono text-sm">${fmt.usd(row.spend)}</td>
        <td class="px-4 py-3 text-right text-sm">${fmt.mm(row.reach)}</td>
        <td class="px-4 py-3 text-right text-sm">${fmt.mm(row.impressions)}</td>
        <td class="px-4 py-3 text-right font-bold text-blue-600">${fmt.num(row.conversions)}</td>
        <td class="px-4 py-3 text-right font-mono text-sm">${fmt.usd(row.cost_per_result)}</td>
      </tr>
    `).join('');
  },

  _renderCampaignTable: (campaigns) => {
    const tbody   = document.getElementById('tblCampaignsBody');
    const counter = document.getElementById('campaignCount');
    if (!tbody) return;

    if (counter) counter.textContent = campaigns.length ? `${campaigns.length} campañas` : '';

    // Show approximate reach note if no campaign-level stats available
    let anyApprox = campaigns.some(r => r.reach_approximate);
    const reachHeader = document.querySelector('#tblCampaigns thead th:nth-child(4)');
    if (reachHeader) {
      reachHeader.innerHTML = anyApprox
        ? 'Alcance <span class="text-amber-400 font-normal" title="Datos aproximados — sincroniza para alcance exacto deduplicado">~</span>'
        : 'Alcance';
    }

    if (!campaigns.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="px-4 py-8 text-center text-gray-400 text-sm">Sin datos de campaña para este período</td></tr>';
      return;
    }

    anyApprox = campaigns.some(r => r.reach_approximate);

    tbody.innerHTML = campaigns.map((row, idx) => `
      <tr class="campaign-row border-t border-gray-50 hover:bg-gray-50 transition cursor-pointer"
          data-campaign="${encodeURIComponent(row.campaign)}" data-idx="${idx}">
        <td class="px-4 py-3">
          <button class="expand-btn w-5 h-5 rounded flex items-center justify-center bg-gray-100 hover:bg-blue-100 transition text-gray-400 hover:text-blue-600">
            <i class="fas fa-chevron-right text-[9px] expand-icon transition-transform"></i>
          </button>
        </td>
        <td class="px-4 py-3 font-semibold text-gray-800 max-w-xs">
          <div class="truncate" title="${row.campaign}">${row.campaign || '—'}</div>
        </td>
        <td class="px-4 py-3 text-right font-mono text-sm">${fmt.usd(row.spend)}</td>
        <td class="px-4 py-3 text-right text-sm ${row.reach_approximate ? 'text-amber-500' : 'text-gray-600'}">
          ${fmt.mm(row.reach)}${row.reach_approximate ? ' <span title="Alcance aproximado — sincroniza para datos exactos" class="text-[9px] cursor-help">~</span>' : ''}
        </td>
        <td class="px-4 py-3 text-right text-sm text-gray-600">${fmt.mm(row.impressions)}</td>
        <td class="px-4 py-3 text-right font-bold text-blue-600">${fmt.num(row.conversions)}</td>
        <td class="px-4 py-3 text-right font-mono text-sm">${fmt.usd(row.cost_per_result)}</td>
        <td class="px-4 py-3 text-right text-sm">${fmt.pct(row.ctr)}</td>
      </tr>
      <tr class="adset-container hidden" id="adsets-${idx}">
        <td colspan="8" class="p-0 bg-gray-50/50">
          <div class="adset-content pl-10 pr-4"></div>
        </td>
      </tr>
    `).join('');

    // Wire expand buttons
    tbody.querySelectorAll('.campaign-row').forEach(row => {
      row.addEventListener('click', () => AdsView._toggleCampaign(row));
    });
  },

  _toggleCampaign: async (row) => {
    const idx      = row.dataset.idx;
    const campaign = decodeURIComponent(row.dataset.campaign);
    const container= document.getElementById(`adsets-${idx}`);
    const icon     = row.querySelector('.expand-icon');
    if (!container) return;

    const isOpen = !container.classList.contains('hidden');
    if (isOpen) {
      container.classList.add('hidden');
      icon.style.transform = 'rotate(0deg)';
      return;
    }

    icon.style.transform = 'rotate(90deg)';
    container.classList.remove('hidden');
    const content = container.querySelector('.adset-content');
    content.innerHTML = '<div class="py-4 text-xs text-gray-400 text-center"><i class="fas fa-spinner fa-spin mr-1"></i>Cargando adsets...</div>';

    try {
      const brandId  = document.getElementById('brandFilter').value;
      const start    = document.getElementById('rptStart').value;
      const end      = document.getElementById('rptEnd').value;
      const platform = document.getElementById('rptPlatform').value;
      const params   = new URLSearchParams({ brandId, start, end, platform, campaign });
      const res      = await fetch(`/meta-metrics/adsets?${params}`);
      const adsets   = await res.json();

      if (!adsets.length) { content.innerHTML = '<div class="py-3 px-4 text-xs text-gray-400">Sin adsets</div>'; return; }

      content.innerHTML = `
        <table class="w-full text-xs mb-2">
          <thead class="text-[9px] font-bold text-gray-400 uppercase">
            <tr>
              <th class="py-2 pr-2 text-left w-6"></th>
              <th class="py-2 pr-4 text-left">Adset</th>
              <th class="py-2 text-right">Inversión</th>
              <th class="py-2 text-right">Leads</th>
              <th class="py-2 text-right">CPL</th>
              <th class="py-2 text-right">CTR</th>
            </tr>
          </thead>
          <tbody>
            ${adsets.map((a, ai) => `
              <tr class="adset-row border-t border-gray-100 hover:bg-white cursor-pointer"
                  data-campaign="${encodeURIComponent(campaign)}" data-adset="${encodeURIComponent(a.adset)}" data-ai="${ai}-${idx}">
                <td class="py-2 pr-2">
                  <button class="expand-adset-btn w-4 h-4 rounded flex items-center justify-center bg-gray-200 hover:bg-blue-100 transition text-gray-400">
                    <i class="fas fa-chevron-right text-[8px] expand-adset-icon transition-transform"></i>
                  </button>
                </td>
                <td class="py-2 pr-4 font-medium text-gray-700 max-w-xs truncate" title="${a.adset}">${a.adset || '—'}</td>
                <td class="py-2 text-right font-mono">${fmt.usd(a.spend)}</td>
                <td class="py-2 text-right font-bold text-blue-600">${fmt.num(a.conversions)}</td>
                <td class="py-2 text-right font-mono">${fmt.usd(a.cost_per_result)}</td>
                <td class="py-2 text-right">${fmt.pct(a.ctr)}</td>
              </tr>
              <tr class="ads-container hidden" id="ads-${ai}-${idx}">
                <td colspan="6" class="p-0">
                  <div class="ads-content pl-8 pr-2 bg-blue-50/30"></div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;

      content.querySelectorAll('.adset-row').forEach(aRow => {
        aRow.addEventListener('click', () => AdsView._toggleAdset(aRow));
      });
    } catch (e) {
      content.innerHTML = '<div class="py-3 px-4 text-xs text-red-400">Error cargando adsets</div>';
    }
  },

  _toggleAdset: async (aRow) => {
    const campaign = decodeURIComponent(aRow.dataset.campaign);
    const adset    = decodeURIComponent(aRow.dataset.adset);
    const ai       = aRow.dataset.ai;
    const container= document.getElementById(`ads-${ai}`);
    const icon     = aRow.querySelector('.expand-adset-icon');
    if (!container) return;

    const isOpen = !container.classList.contains('hidden');
    if (isOpen) { container.classList.add('hidden'); icon.style.transform = 'rotate(0deg)'; return; }

    icon.style.transform = 'rotate(90deg)';
    container.classList.remove('hidden');
    const content = container.querySelector('.ads-content');
    content.innerHTML = '<div class="py-3 text-xs text-gray-400 text-center"><i class="fas fa-spinner fa-spin mr-1"></i>Cargando anuncios...</div>';

    try {
      const brandId  = document.getElementById('brandFilter').value;
      const start    = document.getElementById('rptStart').value;
      const end      = document.getElementById('rptEnd').value;
      const platform = document.getElementById('rptPlatform').value;
      const params   = new URLSearchParams({ brandId, start, end, platform, campaign, adset });
      const res      = await fetch(`/meta-metrics/ads?${params}`);
      const ads      = await res.json();

      if (!ads.length) { content.innerHTML = '<div class="py-2 px-4 text-xs text-gray-400">Sin anuncios</div>'; return; }

      content.innerHTML = `
        <table class="w-full text-xs py-1">
          <tbody>
            ${ads.map(ad => `
              <tr class="border-t border-blue-100/50 hover:bg-white/50">
                <td class="py-2 pl-2 pr-3 w-8">
                  ${ad.image_url
                    ? `<img src="${ad.image_url}" class="w-7 h-7 rounded object-cover border" onerror="this.style.display='none'">`
                    : `<div class="w-7 h-7 rounded bg-gray-200 flex items-center justify-center"><i class="fas fa-image text-[9px] text-gray-400"></i></div>`}
                </td>
                <td class="py-2 pr-4 font-medium text-gray-600 max-w-xs truncate" title="${ad.ad}">${ad.ad || '—'}</td>
                <td class="py-2 text-right font-mono text-gray-700">${fmt.usd(ad.spend)}</td>
                <td class="py-2 text-right text-blue-600 font-bold">${fmt.num(ad.conversions)}</td>
                <td class="py-2 text-right font-mono text-gray-600">${fmt.usd(ad.cost_per_result)}</td>
                <td class="py-2 text-right text-gray-500">${fmt.pct(ad.ctr)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } catch (e) {
      content.innerHTML = '<div class="py-2 px-4 text-xs text-red-400">Error cargando anuncios</div>';
    }
  },

  // ── MONTHLY CHART ─────────────────────────────────────────────────────────
  _renderMonthlyChart: (monthly) => {
    const el = document.getElementById('chartMonthly');
    if (!el || typeof ApexCharts === 'undefined') return;
    if (_apexMonthly) { _apexMonthly.destroy(); _apexMonthly = null; }

    if (!monthly.length) {
      el.innerHTML = '<div class="py-8 text-center text-xs text-gray-400">Sin datos mensuales para el período</div>';
      return;
    }

    const labels      = monthly.map(m => monthLabel(m.month));
    const spendData   = monthly.map(m => +(m.spend || 0).toFixed(2));
    const leadsData   = monthly.map(m => Math.round(m.conversions || 0));
    const cplData     = monthly.map(m => +(m.cpl || 0).toFixed(2));
    const ctrData     = monthly.map(m => +(m.ctr || 0).toFixed(2));

    _apexMonthly = new ApexCharts(el, {
      chart: {
        type: 'bar',
        height: 280,
        toolbar: { show: false },
        fontFamily: 'Poppins, sans-serif',
      },
      series: [
        { name: 'Inversión ($)',  type: 'bar',  data: spendData },
        { name: 'Leads',          type: 'bar',  data: leadsData },
        { name: 'CPL ($)',        type: 'line', data: cplData   },
        { name: 'CTR (%)',        type: 'line', data: ctrData   },
      ],
      xaxis: { categories: labels },
      yaxis: [
        {
          title: { text: 'Inversión ($)', style: { fontSize: '10px', color: '#3b82f6' } },
          labels: { formatter: v => `Bs. ${(v||0).toLocaleString('es-BO',{maximumFractionDigits:0})}`, style: { colors: '#3b82f6' } },
        },
        {
          opposite: false,
          show: false, // hidden — shares scale with Inversión visually; Leads shown via bar
        },
        {
          opposite: true,
          title: { text: 'CPL ($) / CTR (%)', style: { fontSize: '10px', color: '#f97316' } },
          labels: { formatter: v => `${(v||0).toFixed(1)}`, style: { colors: '#f97316' } },
        },
        {
          opposite: true,
          show: false,
        },
      ],
      colors: ['#3b82f6', '#10b981', '#f97316', '#8b5cf6'],
      stroke: { width: [0, 0, 2.5, 2.5], curve: 'smooth' },
      markers: { size: [0, 0, 4, 4] },
      plotOptions: { bar: { borderRadius: 4, columnWidth: '55%' } },
      dataLabels: { enabled: false },
      legend: { position: 'top', fontSize: '11px' },
      grid: { borderColor: '#f1f5f9', strokeDashArray: 4 },
      tooltip: {
        shared: true,
        intersect: false,
        y: [
          { formatter: v => fmt.usd(v) },
          { formatter: v => fmt.num(v) },
          { formatter: v => fmt.usd(v) },
          { formatter: v => fmt.pct(v) },
        ],
      },
    });
    _apexMonthly.render();
  },

  // ── CONFIG PANEL ──────────────────────────────────────────────────────────
  _openConfig: async () => {
    const brandId = document.getElementById('brandFilter').value;
    if (!brandId || brandId === 'all') {
      alert('Selecciona una marca específica para configurar su informe.');
      return;
    }
    const brand = AdsView._allBrands.find(b => b.id === brandId);
    document.getElementById('configBrandLabel').textContent = brand?.name || brandId;
    document.getElementById('configPanel').classList.remove('hidden');

    // Sync monthly chart toggle with saved config
    const toggle = document.getElementById('monthlyChartToggle');
    const knob   = toggle?.closest('label')?.querySelector('.monthly-knob');
    const bar    = toggle?.closest('label')?.querySelector('.monthly-toggle');
    const showMonthly = AdsView._currentConfig?.show_monthly_chart !== false;
    if (toggle) toggle.checked = showMonthly;
    if (bar)  bar.className  = `monthly-toggle w-9 h-5 rounded-full transition-colors ${showMonthly ? 'bg-blue-600' : 'bg-gray-200'}`;
    if (knob) knob.className = `monthly-knob w-3.5 h-3.5 bg-white rounded-full shadow transition-transform mt-0.5 ${showMonthly ? 'translate-x-4' : 'translate-x-0.5'}`;

    toggle?.addEventListener('change', () => {
      const on = toggle.checked;
      if (bar)  bar.className  = `monthly-toggle w-9 h-5 rounded-full transition-colors ${on ? 'bg-blue-600' : 'bg-gray-200'}`;
      if (knob) knob.className = `monthly-knob w-3.5 h-3.5 bg-white rounded-full shadow transition-transform mt-0.5 ${on ? 'translate-x-4' : 'translate-x-0.5'}`;
    });

    // Load available actions for this brand
    AdsView._loadConfigActions(brandId);
    AdsView._renderKpiSortable();
  },

  _closeConfig: () => {
    document.getElementById('configPanel').classList.add('hidden');
  },

  _loadConfigActions: async (brandId) => {
    const start = document.getElementById('rptStart').value;
    const end   = document.getElementById('rptEnd').value;
    const list  = document.getElementById('actionsList');

    try {
      const res     = await fetch(`/meta-metrics/brands/${brandId}/actions?start=${start}&end=${end}`);
      const actions = await res.json();

      const config  = AdsView._currentConfig;
      const selected = config?.conversion_action_types
        ? (Array.isArray(config.conversion_action_types) ? config.conversion_action_types : JSON.parse(config.conversion_action_types))
        : ['lead','onsite_conversion.lead_grouped','onsite_conversion.messaging_conversation_started'];

      if (!actions.length) {
        list.innerHTML = '<p class="text-xs text-gray-400">No hay acciones disponibles. Sincroniza primero.</p>';
        return;
      }

      list.innerHTML = actions.map(a => `
        <label class="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-100 hover:bg-gray-50 cursor-pointer transition">
          <div class="flex items-center gap-2 min-w-0">
            <input type="checkbox" class="action-check w-4 h-4 accent-blue-600 flex-shrink-0" value="${a.action_type}"
              ${selected.includes(a.action_type) ? 'checked' : ''}>
            <span class="text-xs font-semibold text-gray-700 truncate">${a.action_type}</span>
          </div>
          <span class="text-xs font-bold text-blue-600 flex-shrink-0 ml-2">${fmt.num(a.total)}</span>
        </label>
      `).join('');
    } catch (e) {
      list.innerHTML = '<p class="text-xs text-red-400">Error cargando acciones. Intenta de nuevo.</p>';
    }
  },

  _renderKpiSortable: () => {
    const container = document.getElementById('kpiSortable');
    const config    = AdsView._currentConfig;
    const active    = config?.kpi_cards?.length
      ? (Array.isArray(config.kpi_cards) ? config.kpi_cards.map(c => c.key || c) : JSON.parse(config.kpi_cards))
      : DEFAULT_KPI_KEYS;

    // Sort: active first in order, then inactive
    const orderedActive   = active.map(k => KPI_CATALOG.find(c => c.key === k)).filter(Boolean);
    const orderedInactive = KPI_CATALOG.filter(c => !active.includes(c.key));
    const all = [...orderedActive, ...orderedInactive];

    container.innerHTML = all.map(cfg => `
      <div class="kpi-sort-item flex items-center gap-3 p-3 rounded-xl border border-gray-100 bg-white hover:bg-gray-50 transition cursor-grab active:cursor-grabbing"
           data-key="${cfg.key}">
        <i class="fas fa-grip-vertical text-gray-300 text-xs flex-shrink-0"></i>
        <span class="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style="background:${cfg.color}18">
          <i class="fas ${cfg.icon} text-[10px]" style="color:${cfg.color}"></i>
        </span>
        <span class="text-xs font-semibold text-gray-700 flex-1">${cfg.label}</span>
        <label class="relative inline-flex items-center cursor-pointer">
          <input type="checkbox" class="kpi-check sr-only" data-key="${cfg.key}" ${active.includes(cfg.key) ? 'checked' : ''}>
          <div class="kpi-toggle w-9 h-5 rounded-full transition-colors ${active.includes(cfg.key) ? 'bg-blue-600' : 'bg-gray-200'}">
            <div class="kpi-knob w-3.5 h-3.5 bg-white rounded-full shadow transition-transform mt-0.5 ${active.includes(cfg.key) ? 'translate-x-4' : 'translate-x-0.5'}"></div>
          </div>
        </label>
      </div>
    `).join('');

    // Wire toggle visual feedback
    container.querySelectorAll('.kpi-check').forEach(cb => {
      cb.addEventListener('change', () => {
        const toggle = cb.closest('.kpi-sort-item').querySelector('.kpi-toggle');
        const knob   = cb.closest('.kpi-sort-item').querySelector('.kpi-knob');
        if (cb.checked) {
          toggle.classList.replace('bg-gray-200','bg-blue-600');
          knob.classList.replace('translate-x-0.5','translate-x-4');
        } else {
          toggle.classList.replace('bg-blue-600','bg-gray-200');
          knob.classList.replace('translate-x-4','translate-x-0.5');
        }
      });
    });

    // Simple drag-and-drop for reordering
    AdsView._initSortable(container);
  },

  _initSortable: (container) => {
    let dragSrc = null;

    container.querySelectorAll('.kpi-sort-item').forEach(item => {
      item.addEventListener('dragstart', e => {
        dragSrc = item;
        item.style.opacity = '0.4';
        e.dataTransfer.effectAllowed = 'move';
      });
      item.addEventListener('dragend', () => { item.style.opacity = '1'; });
      item.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
      item.addEventListener('drop', e => {
        e.preventDefault();
        if (dragSrc !== item) {
          const items = [...container.querySelectorAll('.kpi-sort-item')];
          const srcIdx = items.indexOf(dragSrc);
          const tgtIdx = items.indexOf(item);
          if (srcIdx < tgtIdx) item.after(dragSrc);
          else item.before(dragSrc);
        }
      });
      item.setAttribute('draggable', 'true');
    });
  },

  _saveConfig: async () => {
    const brandId = document.getElementById('brandFilter').value;
    if (!brandId || brandId === 'all') return;

    const conversionTypes  = [...document.querySelectorAll('.action-check:checked')].map(cb => cb.value);
    const kpiCards         = [...document.querySelectorAll('.kpi-sort-item')]
      .filter(el => el.querySelector('.kpi-check')?.checked)
      .map(el => ({ key: el.dataset.key }));
    const showMonthlyChart = document.getElementById('monthlyChartToggle')?.checked !== false;

    if (!kpiCards.length) { alert('Selecciona al menos una KPI card.'); return; }

    const btn = document.getElementById('configSave');
    btn.disabled = true;
    btn.textContent = 'Guardando...';

    try {
      await fetch(`/meta-metrics/brands/${brandId}/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversion_action_types: conversionTypes,
          kpi_cards: kpiCards,
          show_monthly_chart: showMonthlyChart,
        }),
      });
      AdsView._closeConfig();
      AdsView._loadReport({ sync: false });
    } catch (e) {
      alert('Error guardando configuración. Intenta de nuevo.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Guardar';
    }
  },

  // ── PDF DOWNLOAD ──────────────────────────────────────────────────────────
  _downloadPdf: async () => {
    if (typeof html2pdf === 'undefined') {
      alert('La librería de PDF no está disponible. Recarga la página e intenta de nuevo.');
      return;
    }

    const btn  = document.getElementById('btnPdf');
    const icon = document.getElementById('pdfIcon');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin text-xs mr-1"></i> Generando PDF...';

    // Elements to hide during PDF generation
    const hideSelectors = ['#btnSync','#btnConfig','#btnPdf','#syncBadge','.expand-btn','.expand-adset-btn'];
    const hidden = hideSelectors.map(sel => {
      const els = document.querySelectorAll(sel);
      els.forEach(el => { el._origDisplay = el.style.display; el.style.display = 'none'; });
      return els;
    }).flat();

    // Collapse all expanded adsets/ads rows before capture
    document.querySelectorAll('.adset-container, .ads-container').forEach(r => r.classList.add('hidden'));

    const brandName = document.getElementById('rptBrandName')?.textContent || 'Informe';
    const period    = document.getElementById('rptPeriodLabel')?.textContent || '';
    const start     = document.getElementById('rptStart')?.value || '';
    const end       = document.getElementById('rptEnd')?.value   || '';
    const filename  = `${brandName.replace(/\s+/g,'-')}_${start}_${end}.pdf`;

    const content = document.getElementById('rptContent');
    if (!content) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-file-pdf text-xs text-red-500"></i> Descargar PDF'; return; }

    // Inject a PDF header with logo + brand + period
    const header = document.createElement('div');
    header.id = 'pdf-header';
    header.style.cssText = 'padding:20px 0 16px;border-bottom:2px solid #3b82f6;margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;';
    header.innerHTML = `
      <div>
        <div style="font-size:18px;font-weight:900;color:#1e293b;">${brandName}</div>
        <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${period}</div>
      </div>
      <div style="font-size:10px;color:#94a3b8;text-align:right;">
        Generado el ${new Date().toLocaleDateString('es-BO',{day:'2-digit',month:'long',year:'numeric'})}<br>
        <span style="color:#3b82f6;font-weight:700;">FOBO Metrics</span>
      </div>
    `;
    content.prepend(header);

    try {
      await html2pdf()
        .set({
          margin:      [8, 8, 8, 8],
          filename,
          image:       { type: 'jpeg', quality: 0.95 },
          html2canvas: { scale: 2, useCORS: true, allowTaint: true, logging: false },
          jsPDF:       { unit: 'mm', format: 'a4', orientation: 'portrait' },
          pagebreak:   { mode: ['avoid-all', 'css'] },
        })
        .from(content)
        .save();
    } finally {
      // Restore hidden elements
      hidden.forEach(el => { el.style.display = el._origDisplay || ''; });
      header.remove();
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-file-pdf text-xs text-red-500"></i> Descargar PDF';
    }
  },

  // ── HELPERS ───────────────────────────────────────────────────────────────
  _show: (id) => {
    ['rptSpinner','rptNoAccounts','rptNoData','rptUnconfigured','rptContent']
      .forEach(s => document.getElementById(s)?.classList.add('hidden'));
    document.getElementById(id)?.classList.remove('hidden');
  },
};
