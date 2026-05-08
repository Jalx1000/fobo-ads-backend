import { ApiService } from './api.js';

const fmt = {
  usd: v => `$${(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`,
  num: v => (v||0).toLocaleString('en-US'),
  mm:  v => { const n=v||0; return n>=1e6?`${(n/1e6).toFixed(2)}MM`:n>=1e3?`${(n/1e3).toFixed(1)}K`:String(n); },
  pct: v => `${(v||0).toFixed(2)}%`,
};

const TILE_CFG = [
  { id:'rptSpend', label:'Inversión',      icon:'fa-dollar-sign', color:'text-blue-600'   },
  { id:'rptReach', label:'Alcance',         icon:'fa-users',       color:'text-green-600'  },
  { id:'rptImpr',  label:'Impresiones',     icon:'fa-eye',         color:'text-purple-600' },
  { id:'rptEngag', label:'Interacciones',   icon:'fa-heart',       color:'text-pink-600'   },
  { id:'rptCPM',   label:'CPM Prom.',       icon:'fa-tag',         color:'text-orange-600' },
  { id:'rptConv',  label:'Leads / Conv.',   icon:'fa-bullseye',    color:'text-indigo-600' },
];

// Mapeo ISO alpha-2 → ID numérico TopoJSON (countries-110m)
// Cubre los países más frecuentes para agencias LATAM + España + USA
const ISO2_TO_TOPO_ID = {
  MX:44, US:840, CO:170, AR:32, CL:152, PE:604, EC:218, VE:862,
  BO:68, PY:600, UY:858, CR:188, PA:591, GT:320, HN:340, SV:222,
  NI:558, DO:214, CU:192, PR:630, ES:724, BR:76, CA:124, GB:826,
  DE:276, FR:250, IT:380, PT:620, NL:528, BE:56, CH:756, AU:36,
  JP:392, CN:156, IN:356, KR:410, ZA:710, NG:566, EG:818, AE:784,
};

const DEVICE_LABELS = {
  mobile:       'Mobile',
  desktop:      'Desktop',
  connected_tv: 'Connected TV',
  unknown:      'Desconocido',
};

const DEVICE_ICONS = {
  mobile:       'fa-mobile-alt',
  desktop:      'fa-desktop',
  connected_tv: 'fa-tv',
  unknown:      'fa-question-circle',
};

export const AdsView = {
  _allBrands: [],

  render: async () => `
    <div class="space-y-6 animate-fade-in">

      <!-- FILTROS -->
      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-wrap gap-4 items-end">
        <div class="space-y-1">
          <label class="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Agencia</label>
          <select id="agencyFilter" class="block w-36 px-3 py-2 border rounded-xl text-sm bg-gray-50 font-semibold">
            <option value="all">Todas</option>
            <option value="FOBO">FOBO</option>
            <option value="SOFOPOLIS">SOFOPOLIS</option>
          </select>
        </div>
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
        <div class="space-y-1">
          <label class="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Dispositivo</label>
          <select id="deviceFilter" class="block w-44 px-3 py-2 border rounded-xl text-sm bg-gray-50">
            <option value="all">Todos los dispositivos</option>
            <option value="mobile">Mobile</option>
            <option value="desktop">Desktop</option>
            <option value="connected_tv">Connected TV</option>
          </select>
        </div>
        <button id="btnLoadReport"
          class="px-5 py-2 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition-all flex items-center gap-2">
          <i class="fas fa-chart-bar text-xs"></i> Ver reporte
        </button>
      </div>

      <!-- SPINNER -->
      <div id="rptSpinner" class="hidden">
        <div class="bg-white rounded-2xl border border-blue-100 p-12 text-center space-y-4">
          <div class="flex justify-center">
            <div class="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          </div>
          <p class="text-sm font-semibold text-gray-600" id="spinnerMsg">Obteniendo datos de Meta...</p>
          <p class="text-xs text-gray-400">Esto puede tomar hasta 30 segundos la primera vez</p>
        </div>
      </div>

      <!-- SIN CUENTAS CONECTADAS -->
      <div id="rptNoAccounts" class="hidden">
        <div class="bg-white rounded-2xl border border-yellow-100 p-12 text-center space-y-4">
          <i class="fab fa-facebook text-4xl text-gray-300"></i>
          <h3 class="font-bold text-gray-700">Sin cuentas Meta conectadas</h3>
          <p class="text-sm text-gray-400">Esta marca no tiene cuentas de Facebook/Instagram conectadas aún.</p>
          <a href="/cuentas" data-link
             class="inline-block px-5 py-2 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition">
            Conectar en Cuentas
          </a>
        </div>
      </div>

      <!-- SIN DATOS -->
      <div id="rptNoData" class="hidden">
        <div class="bg-white rounded-2xl border border-gray-100 p-12 text-center space-y-3">
          <i class="fas fa-inbox text-4xl text-gray-300"></i>
          <h3 class="font-bold text-gray-700">Sin datos para este período</h3>
          <p class="text-sm text-gray-400">No se encontraron métricas para el rango de fechas seleccionado.</p>
        </div>
      </div>

      <!-- CONTENIDO DEL REPORTE -->
      <div id="rptContent" class="hidden space-y-6">

        <!-- Header de marca -->
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-xl font-bold text-gray-900" id="rptBrandName"></h2>
            <p class="text-sm text-gray-400" id="rptPeriodLabel"></p>
          </div>
          <span id="rptSyncedBadge" class="hidden text-xs bg-green-100 text-green-700 font-bold px-3 py-1 rounded-full">
            <i class="fas fa-sync-alt text-[10px] mr-1"></i>Datos actualizados
          </span>
        </div>

        <!-- RESUMEN EJECUTIVO -->
        <div>
          <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Resumen Ejecutivo</p>
          <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            ${TILE_CFG.map(t => `
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-2">
                <div class="flex items-center gap-2">
                  <i class="fas ${t.icon} ${t.color} text-xs"></i>
                  <span class="text-[9px] font-bold text-gray-400 uppercase tracking-wide">${t.label}</span>
                </div>
                <div class="text-xl font-bold text-gray-900" id="${t.id}">—</div>
              </div>`).join('')}
          </div>
        </div>

        <!-- TABLA POR PLATAFORMA -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div class="px-6 py-4 border-b border-gray-50">
            <h3 class="text-sm font-bold text-gray-700">Performance por Plataforma</h3>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="text-[10px] font-bold text-gray-400 uppercase tracking-wide bg-gray-50">
                  <th class="px-6 py-3 text-left">Plataforma</th>
                  <th class="px-4 py-3 text-right">Inversión</th>
                  <th class="px-4 py-3 text-right">Alcance</th>
                  <th class="px-4 py-3 text-right">Impresiones</th>
                  <th class="px-4 py-3 text-right">Interacciones</th>
                  <th class="px-4 py-3 text-right">CPM</th>
                  <th class="px-4 py-3 text-right">ER</th>
                </tr>
              </thead>
              <tbody id="rptPlatformBody" class="divide-y divide-gray-50"></tbody>
            </table>
          </div>
        </div>

        <!-- TABLA POR MARCA -->
        <div id="rptBrandSection" class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div class="px-6 py-4 border-b border-gray-50">
            <h3 class="text-sm font-bold text-gray-700">Performance por Marca</h3>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="text-[10px] font-bold text-gray-400 uppercase tracking-wide bg-gray-50">
                  <th class="px-6 py-3 text-left">Marca</th>
                  <th class="px-4 py-3 text-right">Inversión</th>
                  <th class="px-4 py-3 text-right">Alcance</th>
                  <th class="px-4 py-3 text-right">Impresiones</th>
                  <th class="px-4 py-3 text-right">Clicks</th>
                  <th class="px-4 py-3 text-right">Conv.</th>
                  <th class="px-4 py-3 text-right">CPR</th>
                </tr>
              </thead>
              <tbody id="rptBrandBody" class="divide-y divide-gray-50"></tbody>
            </table>
          </div>
        </div>

        <!-- MAPA MUNDIAL Y DISPOSITIVOS -->
        <div id="rptGeoSection" class="space-y-4">
          <!-- Mapa de calor mundial -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div class="px-6 py-4 border-b border-gray-50 flex items-center justify-between flex-wrap gap-3">
              <h3 class="text-sm font-bold text-gray-700">
                <i class="fas fa-globe-americas text-blue-600 mr-2"></i>Distribución Geográfica
              </h3>
              <div class="flex items-center gap-3">
                <span class="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Métrica:</span>
                <select id="geoMetricSelect" class="px-3 py-1.5 border rounded-lg text-xs bg-gray-50 font-semibold">
                  <option value="spend">Inversión</option>
                  <option value="impressions">Impresiones</option>
                  <option value="clicks">Clics</option>
                </select>
              </div>
            </div>
            <div class="p-4">
              <div id="worldMapContainer" class="w-full" style="min-height:320px;"></div>
            </div>
          </div>

          <!-- Distribución por dispositivo -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div class="px-6 py-4 border-b border-gray-50">
              <h3 class="text-sm font-bold text-gray-700">
                <i class="fas fa-mobile-alt text-blue-600 mr-2"></i>Distribución por Dispositivo
              </h3>
            </div>
            <div class="p-6" id="deviceChartContainer"></div>
          </div>
        </div>

        <!-- COMUNIDAD -->
        <div>
          <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Comunidad</p>
          <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-1">
              <div class="flex items-center gap-2"><i class="fab fa-facebook text-blue-600 text-sm"></i>
                <span class="text-[10px] font-bold text-gray-400 uppercase">Fans FB</span></div>
              <div class="text-xl font-bold text-gray-900" id="rptFbFollowers">—</div>
              <div class="text-xs text-green-500 font-semibold" id="rptFbNew"></div>
            </div>
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-1">
              <div class="flex items-center gap-2"><i class="fab fa-instagram text-pink-500 text-sm"></i>
                <span class="text-[10px] font-bold text-gray-400 uppercase">Seguidores IG</span></div>
              <div class="text-xl font-bold text-gray-900" id="rptIgFollowers">—</div>
              <div class="text-xs text-green-500 font-semibold" id="rptIgNew"></div>
            </div>
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-1">
              <div class="flex items-center gap-2"><i class="fas fa-file-alt text-gray-500 text-sm"></i>
                <span class="text-[10px] font-bold text-gray-400 uppercase">Publicaciones</span></div>
              <div class="text-xl font-bold text-gray-900" id="rptPostCount">—</div>
            </div>
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-1">
              <div class="flex items-center gap-2"><i class="fas fa-percent text-orange-500 text-sm"></i>
                <span class="text-[10px] font-bold text-gray-400 uppercase">Eng. Rate</span></div>
              <div class="text-xl font-bold text-gray-900" id="rptER">—</div>
            </div>
          </div>
        </div>

        <!-- TOP PUBLICACIONES -->
        <div>
          <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">
            Top Publicaciones — Awareness (Mayor Alcance)
          </p>
          <div id="rptTopReach" class="grid grid-cols-1 md:grid-cols-3 gap-4"></div>
        </div>
        <div>
          <p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">
            Top Publicaciones — Engagement (Mayor Interacciones)
          </p>
          <div id="rptTopEngag" class="grid grid-cols-1 md:grid-cols-3 gap-4"></div>
        </div>

      </div>
    </div>
  `,

  afterRender: async () => {
    const now   = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0,10);
    const end   = now.toISOString().slice(0,10);
    document.getElementById('rptStart').value = start;
    document.getElementById('rptEnd').value   = end;

    await AdsView._loadBrands();

    document.getElementById('btnLoadReport').addEventListener('click', () => AdsView._loadReport());
    document.getElementById('agencyFilter').addEventListener('change', () => AdsView._filterBrands());
    await AdsView._loadReport();
  },

  _loadBrands: async () => {
    try {
      const brands = await ApiService.fetchMetaMetricBrands();
      AdsView._allBrands = brands;
      AdsView._fillBrandSelect(brands);
    } catch(e) {
      console.error('Error cargando marcas', e);
    }
  },

  _filterBrands: () => {
    const agency   = document.getElementById('agencyFilter').value;
    const filtered = agency === 'all'
      ? AdsView._allBrands
      : AdsView._allBrands.filter(b => b.agency === agency);
    AdsView._fillBrandSelect(filtered);
  },

  _fillBrandSelect: (brands) => {
    const sel = document.getElementById('brandFilter');
    if (!brands || !brands.length) {
      sel.innerHTML = '<option value="">Sin marcas</option>';
      return;
    }
    const grouped = {};
    brands.forEach(b => {
      const g = b.agency || 'Sin agencia';
      if (!grouped[g]) grouped[g] = [];
      grouped[g].push(b);
    });
    sel.innerHTML = '<option value="all">Todas las marcas</option>' + Object.entries(grouped).map(([agency, list]) =>
      `<optgroup label="${agency}">${list.map(b =>
        `<option value="${b.slug}">${b.name}${b.metaAccountCount ? ` · ${b.metaAccountCount}` : ''}</option>`).join('')}</optgroup>`
    ).join('');
  },

  _loadReport: async () => {
    const brandId  = document.getElementById('brandFilter').value;
    const start    = document.getElementById('rptStart').value;
    const end      = document.getElementById('rptEnd').value;
    const platform = document.getElementById('rptPlatform').value;
    const device   = document.getElementById('deviceFilter').value;

    if (!brandId || !start || !end) return;

    ['rptContent','rptNoData','rptNoAccounts'].forEach(id => {
      document.getElementById(id)?.classList.add('hidden');
    });
    document.getElementById('rptSpinner').classList.remove('hidden');
    document.getElementById('spinnerMsg').textContent = 'Verificando datos...';

    try {
      const agency = document.getElementById('agencyFilter').value;
      const reportParams = { brandId, agency, start, end, platform };
      if (device !== 'all') reportParams.device = device;

      const [data, geoData, deviceData] = await Promise.all([
        ApiService.fetchMetaMetricsReport(reportParams),
        ApiService.fetchMetaMetricsGeo(reportParams).catch(() => []),
        ApiService.fetchMetaMetricsDevices(reportParams).catch(() => []),
      ]);

      document.getElementById('rptSpinner').classList.add('hidden');

      if (!data.hasAccounts) {
        document.getElementById('rptNoAccounts').classList.remove('hidden');
        return;
      }
      if (!data.hasData) {
        document.getElementById('rptNoData').classList.remove('hidden');
        return;
      }

      AdsView._renderReport(data, geoData, deviceData);
      document.getElementById('rptContent').classList.remove('hidden');

    } catch(e) {
      document.getElementById('rptSpinner').classList.add('hidden');
      document.getElementById('rptNoData').classList.remove('hidden');
      console.error('Report error:', e);
    }
  },

  _renderReport: (data, geoData, deviceData) => {
    const { scope, period, synced, summary, byPlatform, byBrand, organic, topPosts } = data;

    const brandLabel = scope.brandId === 'all'
      ? `Todas las marcas (${scope.brandCount})`
      : (byBrand?.[0]?.brand?.name || 'Meta Ads');
    const agencyLabel = scope.agency && scope.agency !== 'all' ? ` · ${scope.agency}` : '';
    document.getElementById('rptBrandName').textContent   = brandLabel;
    document.getElementById('rptPeriodLabel').textContent = `${period.start} → ${period.end}${agencyLabel} · ${scope.accountCount} cuenta(s)`;

    const badge = document.getElementById('rptSyncedBadge');
    synced ? badge.classList.remove('hidden') : badge.classList.add('hidden');

    document.getElementById('rptSpend').textContent = fmt.usd(summary.spend);
    document.getElementById('rptReach').textContent = fmt.mm(summary.reach);
    document.getElementById('rptImpr').textContent  = fmt.mm(summary.impressions);
    document.getElementById('rptEngag').textContent = fmt.mm(summary.engagements);
    document.getElementById('rptCPM').textContent   = fmt.usd(summary.cpm);
    document.getElementById('rptConv').textContent  = fmt.num(summary.conversions);

    const platformIcons = {
      facebook:  '<i class="fab fa-facebook text-blue-600"></i>',
      instagram: '<i class="fab fa-instagram text-pink-500"></i>',
      audience_network: '<i class="fas fa-network-wired text-gray-500"></i>',
      messenger: '<i class="fab fa-facebook-messenger text-blue-500"></i>',
    };

    const totalRow = `
      <tr class="bg-gray-50 text-xs font-bold">
        <td class="px-6 py-3 text-gray-700">TOTAL</td>
        <td class="px-4 py-3 text-right font-mono">${fmt.usd(summary.spend)}</td>
        <td class="px-4 py-3 text-right">${fmt.mm(summary.reach)}</td>
        <td class="px-4 py-3 text-right">${fmt.mm(summary.impressions)}</td>
        <td class="px-4 py-3 text-right">${fmt.mm(summary.engagements)}</td>
        <td class="px-4 py-3 text-right font-mono">${fmt.usd(summary.cpm)}</td>
        <td class="px-4 py-3 text-right">${fmt.pct(summary.engagement_rate)}</td>
      </tr>`;

    document.getElementById('rptPlatformBody').innerHTML =
      byPlatform.map(p => `
        <tr class="hover:bg-gray-50 transition-colors text-xs">
          <td class="px-6 py-3 font-semibold text-gray-700">
            <div class="flex items-center gap-2">
              ${platformIcons[p.platform] || ''}
              ${(p.platform||'').charAt(0).toUpperCase() + (p.platform||'').slice(1)}
            </div>
          </td>
          <td class="px-4 py-3 text-right font-mono">${fmt.usd(p.spend)}</td>
          <td class="px-4 py-3 text-right">${fmt.mm(p.reach)}</td>
          <td class="px-4 py-3 text-right">${fmt.mm(p.impressions)}</td>
          <td class="px-4 py-3 text-right">${fmt.mm(p.engagements)}</td>
          <td class="px-4 py-3 text-right font-mono">${fmt.usd(p.cpm)}</td>
          <td class="px-4 py-3 text-right">${fmt.pct(p.engagement_rate)}</td>
        </tr>`).join('') + totalRow;

    const brandSection = document.getElementById('rptBrandSection');
    const brandRows = byBrand || [];
    if (brandRows.length > 1) {
      brandSection.classList.remove('hidden');
      document.getElementById('rptBrandBody').innerHTML = brandRows.map(row => `
        <tr class="hover:bg-gray-50 transition-colors text-xs">
          <td class="px-6 py-3">
            <div class="font-bold text-gray-800">${row.brand?.name || 'Sin marca'}</div>
            <div class="text-[10px] text-gray-400">${row.brand?.agency || ''}</div>
          </td>
          <td class="px-4 py-3 text-right font-mono">${fmt.usd(row.spend)}</td>
          <td class="px-4 py-3 text-right">${fmt.mm(row.reach)}</td>
          <td class="px-4 py-3 text-right">${fmt.mm(row.impressions)}</td>
          <td class="px-4 py-3 text-right">${fmt.num(row.clicks)}</td>
          <td class="px-4 py-3 text-right">${fmt.num(row.conversions)}</td>
          <td class="px-4 py-3 text-right font-mono">${fmt.usd(row.cost_per_result)}</td>
        </tr>
      `).join('');
    } else {
      brandSection.classList.add('hidden');
    }

    document.getElementById('rptFbFollowers').textContent = fmt.num(organic.facebook.followers);
    document.getElementById('rptFbNew').textContent       = organic.facebook.new_followers
      ? `+${fmt.num(organic.facebook.new_followers)} nuevos` : '';
    document.getElementById('rptIgFollowers').textContent = fmt.num(organic.instagram.followers);
    document.getElementById('rptIgNew').textContent       = organic.instagram.new_followers
      ? `+${fmt.num(organic.instagram.new_followers)} nuevos` : '';
    document.getElementById('rptPostCount').textContent   = fmt.num(summary.posts);
    document.getElementById('rptER').textContent          = fmt.pct(summary.engagement_rate);

    const postCard = p => {
      const date = new Date(p.published_at).toLocaleDateString('es-ES',{day:'numeric',month:'short'});
      const icon = p.source === 'instagram'
        ? 'fab fa-instagram text-pink-500'
        : 'fab fa-facebook text-blue-600';
      return `
        <a href="${p.permalink||'#'}" target="_blank"
           class="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden block">
          ${p.image_url
            ? `<img src="${p.image_url}" class="w-full aspect-video object-cover"
                    onerror="this.style.display='none'">`
            : ''}
          <div class="p-4 space-y-3">
            <div class="flex items-center justify-between">
              <i class="${icon} text-sm"></i>
              <span class="text-[10px] text-gray-400 font-semibold">${date}</span>
            </div>
            <p class="text-xs text-gray-600 line-clamp-2">${p.content||p.title||''}</p>
            <div class="grid grid-cols-3 gap-2 pt-2 border-t border-gray-50 text-center">
              <div>
                <div class="text-[9px] text-gray-400 font-bold uppercase">Alcance</div>
                <div class="text-sm font-bold">${fmt.mm(p.reach)}</div>
              </div>
              <div>
                <div class="text-[9px] text-gray-400 font-bold uppercase">Interact.</div>
                <div class="text-sm font-bold">${fmt.mm(p.engagements)}</div>
              </div>
              <div>
                <div class="text-[9px] text-gray-400 font-bold uppercase">Impr.</div>
                <div class="text-sm font-bold">${fmt.mm(p.impressions)}</div>
              </div>
            </div>
          </div>
        </a>`;
    };

    const empty = '<p class="text-xs text-gray-400 col-span-3 py-6 text-center">Sin publicaciones en este período</p>';
    document.getElementById('rptTopReach').innerHTML =
      topPosts.byReach.length ? topPosts.byReach.map(postCard).join('') : empty;
    document.getElementById('rptTopEngag').innerHTML =
      topPosts.byEngagement.length ? topPosts.byEngagement.map(postCard).join('') : empty;

    const geoMetricSelect = document.getElementById('geoMetricSelect');
    AdsView._renderWorldMap(geoData, geoMetricSelect.value);
    geoMetricSelect.addEventListener('change', () => {
      AdsView._renderWorldMap(geoData, geoMetricSelect.value);
    });

    AdsView._renderDeviceChart(deviceData);
  },

  _renderWorldMap: async (geoData, metric) => {
    const container = document.getElementById('worldMapContainer');
    if (!container) return;
    container.innerHTML = '';

    if (!geoData || !geoData.length) {
      container.innerHTML = `
        <div class="flex flex-col items-center justify-center py-16 text-center">
          <i class="fas fa-map text-4xl text-gray-200 mb-3"></i>
          <p class="text-sm text-gray-400">Sin datos geográficos para este período</p>
        </div>`;
      return;
    }

    let world;
    try {
      const res = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json');
      world = await res.json();
    } catch(e) {
      container.innerHTML = `<p class="text-sm text-gray-400 text-center py-8">No se pudo cargar el mapa</p>`;
      return;
    }

    // Construir lookup por ID numérico
    const dataById = {};
    geoData.forEach(d => {
      const id = ISO2_TO_TOPO_ID[d.country];
      if (id) dataById[id] = d;
    });

    const metricLabels = { spend: 'Inversión', impressions: 'Impresiones', clicks: 'Clics' };
    const metricFmt    = { spend: fmt.usd, impressions: fmt.mm, clicks: fmt.num };

    const values = geoData.map(d => d[metric] || 0).filter(v => v > 0);
    const maxVal  = values.length ? Math.max(...values) : 1;

    const colorScale = d3.scaleSequential()
      .domain([0, maxVal])
      .interpolator(d3.interpolateBlues);

    const width  = container.clientWidth || 700;
    const height = Math.round(width * 0.5);

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('preserveAspectRatio', 'xMidYMid meet')
      .style('font-family', 'Poppins, sans-serif');

    const projection = d3.geoNaturalEarth1()
      .scale(width / 6.3)
      .translate([width / 2, height / 2]);

    const path = d3.geoPath().projection(projection);

    const countries = topojson.feature(world, world.objects.countries);

    // Tooltip
    const tooltip = d3.select(container)
      .append('div')
      .style('position', 'absolute')
      .style('pointer-events', 'none')
      .style('background', 'rgba(15,23,42,0.92)')
      .style('color', '#fff')
      .style('padding', '8px 12px')
      .style('border-radius', '8px')
      .style('font-size', '11px')
      .style('line-height', '1.6')
      .style('display', 'none')
      .style('z-index', '100')
      .style('white-space', 'nowrap');

    // Posicionamiento relativo para el tooltip
    d3.select(container).style('position', 'relative');

    svg.selectAll('path')
      .data(countries.features)
      .join('path')
      .attr('d', path)
      .attr('fill', d => {
        const row = dataById[d.id];
        if (!row || !row[metric]) return '#e5e7eb';
        return colorScale(row[metric]);
      })
      .attr('stroke', '#fff')
      .attr('stroke-width', 0.4)
      .style('cursor', d => dataById[d.id] ? 'pointer' : 'default')
      .on('mousemove', (event, d) => {
        const row = dataById[d.id];
        if (!row) return;
        const [mx, my] = d3.pointer(event, container);
        tooltip
          .style('display', 'block')
          .style('left', `${mx + 14}px`)
          .style('top',  `${my - 10}px`)
          .html(`
            <div style="font-weight:700;margin-bottom:4px">${row.country}</div>
            <div>Inversión: <b>${fmt.usd(row.spend)}</b></div>
            <div>Impresiones: <b>${fmt.mm(row.impressions)}</b></div>
            <div>Clics: <b>${fmt.num(row.clicks)}</b></div>
          `);
      })
      .on('mouseleave', () => tooltip.style('display', 'none'));

    // Leyenda de color
    const legendW = 140, legendH = 10;
    const legendX = width - legendW - 20;
    const legendY = height - 36;

    const defs = svg.append('defs');
    const grad = defs.append('linearGradient').attr('id', 'geoGradient');
    grad.append('stop').attr('offset', '0%').attr('stop-color', colorScale(0));
    grad.append('stop').attr('offset', '100%').attr('stop-color', colorScale(maxVal));

    svg.append('rect')
      .attr('x', legendX).attr('y', legendY)
      .attr('width', legendW).attr('height', legendH)
      .attr('rx', 3)
      .style('fill', 'url(#geoGradient)');

    svg.append('text')
      .attr('x', legendX).attr('y', legendY - 4)
      .style('font-size', '9px').style('fill', '#6b7280').style('font-weight', '600')
      .text(metricLabels[metric] || metric);

    svg.append('text')
      .attr('x', legendX).attr('y', legendY + legendH + 11)
      .style('font-size', '8px').style('fill', '#9ca3af')
      .text('0');

    svg.append('text')
      .attr('x', legendX + legendW).attr('y', legendY + legendH + 11)
      .style('font-size', '8px').style('fill', '#9ca3af')
      .attr('text-anchor', 'end')
      .text(metricFmt[metric](maxVal));
  },

  _renderDeviceChart: (deviceData) => {
    const container = document.getElementById('deviceChartContainer');
    if (!container) return;

    if (!deviceData || !deviceData.length) {
      container.innerHTML = `
        <div class="text-center py-8">
          <i class="fas fa-mobile-alt text-3xl text-gray-200 mb-2"></i>
          <p class="text-sm text-gray-400">Sin datos de dispositivos para este período</p>
        </div>`;
      return;
    }

    const totalImpr = deviceData.reduce((s, d) => s + (d.impressions || 0), 0) || 1;
    const sorted    = [...deviceData].sort((a, b) => (b.impressions || 0) - (a.impressions || 0));

    const colorMap = {
      mobile:       'bg-blue-500',
      desktop:      'bg-indigo-500',
      connected_tv: 'bg-purple-500',
      unknown:      'bg-gray-400',
    };

    container.innerHTML = `
      <div class="space-y-4">
        ${sorted.map(d => {
          const pct     = totalImpr > 0 ? ((d.impressions || 0) / totalImpr * 100) : 0;
          const label   = DEVICE_LABELS[d.device_platform] || d.device_platform;
          const icon    = DEVICE_ICONS[d.device_platform]  || 'fa-question-circle';
          const barColor = colorMap[d.device_platform] || 'bg-gray-400';
          return `
            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-xs">
                <div class="flex items-center gap-2 font-semibold text-gray-700">
                  <i class="fas ${icon} text-blue-500 w-4 text-center"></i>
                  ${label}
                </div>
                <div class="flex items-center gap-3 text-gray-500">
                  <span>${fmt.mm(d.impressions)} impr.</span>
                  <span class="font-bold text-gray-700 w-12 text-right">${pct.toFixed(1)}%</span>
                </div>
              </div>
              <div class="w-full bg-gray-100 rounded-full h-2">
                <div class="${barColor} h-2 rounded-full transition-all duration-500"
                     style="width:${pct.toFixed(2)}%"></div>
              </div>
              <div class="flex gap-4 text-[10px] text-gray-400">
                <span>Spend: ${fmt.usd(d.spend)}</span>
                <span>Clics: ${fmt.num(d.clicks)}</span>
                <span>Alcance: ${fmt.mm(d.reach)}</span>
              </div>
            </div>`;
        }).join('')}
      </div>
    `;
  },
};
