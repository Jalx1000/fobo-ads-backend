const NETWORKS = {
  facebook:          { label: 'Facebook Pages',              color: '#1877F2', icon: 'fab fa-facebook',  bg: 'bg-blue-600'   },
  instagram:         { label: 'Instagram',                   color: '#E4405F', icon: 'fab fa-instagram', bg: 'bg-pink-600'   },
  meta_ads:          { label: 'Meta Ads',                    color: '#0A66FF', icon: 'fas fa-rectangle-ad', bg: 'bg-blue-700' },
  threads:           { label: 'Threads',                     color: '#111827', icon: 'fas fa-at',        bg: 'bg-gray-900'   },
  whatsapp:          { label: 'WhatsApp',                    color: '#25D366', icon: 'fab fa-whatsapp',  bg: 'bg-green-500'  },
  tiktok:            { label: 'TikTok',                      color: '#000000', icon: 'fab fa-tiktok',    bg: 'bg-gray-900'   },
  tiktok_ads:        { label: 'TikTok Ads',                  color: '#000000', icon: 'fab fa-tiktok',    bg: 'bg-gray-900'   },
  google_ads:        { label: 'Google Ads',                  color: '#EA4335', icon: 'fab fa-google',    bg: 'bg-red-600'    },
  google_analytics:  { label: 'Google Analytics 4',          color: '#E37400', icon: 'fab fa-google',    bg: 'bg-orange-500' },
};

const TOKEN_STATUS = {
  valid:         { dot: 'bg-green-400',  text: 'text-green-700',  label: '● Activo'         },
  expiring_soon: { dot: 'bg-yellow-400', text: 'text-yellow-700', label: '⚠ Por expirar'    },
  expired:       { dot: 'bg-red-400',    text: 'text-red-700',    label: '✕ Expirado'       },
  no_expiry:     { dot: 'bg-gray-300',   text: 'text-gray-500',   label: '∞ Sin expiración' },
};

export class AccountsView {

    static async render() {
        return `
        <div class="space-y-6 animate-fade-in">
            <!-- Toast -->
            <div id="accToast" class="hidden fixed top-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold text-white"></div>

            <!-- Header -->
            <div class="flex items-center justify-between">
                <div>
                    <h1 class="text-2xl font-bold text-gray-900">Cuentas Conectadas</h1>
                    <p class="text-sm text-gray-400 mt-1">Conecta y gestiona activos por plataforma. Meta se separa por Facebook, Instagram y cuentas publicitarias.</p>
                </div>
            </div>

            <!-- Resumen -->
            <div id="accSummary" class="grid grid-cols-3 gap-4">
                ${['Activas','Por expirar','Expiradas'].map((l,i) => `
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 text-center">
                    <div class="text-2xl font-bold text-gray-900" id="sum-${i}">—</div>
                    <div class="text-xs text-gray-400 font-semibold mt-1">${l}</div>
                </div>`).join('')}
            </div>

            <!-- Secciones por red -->
            <div id="accSections" class="space-y-6">
                <!-- skeleton -->
                ${[0,1].map(() => `
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden animate-pulse">
                    <div class="h-16 bg-gray-100"></div>
                    <div class="p-5 space-y-3">
                        ${[0,1].map(() => `<div class="h-24 bg-gray-50 rounded-xl"></div>`).join('')}
                    </div>
                </div>`).join('')}
            </div>
        </div>`;
    }

    static async afterRender() {
        await AccountsView.load();

        // Detectar resultado del callback OAuth de Google
        const params = new URLSearchParams(window.location.search);
        if (params.has('google_connected')) {
            AccountsView.toast('✅ Cuenta de Google Analytics conectada correctamente', 'green');
            // Limpiar el query string sin recargar la página
            history.replaceState(null, '', window.location.pathname);
        } else if (params.has('tiktok_business_connected')) {
            const count = params.get('tiktok_business_connected') || '0';
            AccountsView.toast(`✅ ${count} cuenta${count === '1' ? '' : 's'} de TikTok Ads conectada${count === '1' ? '' : 's'}`, 'green');
            history.replaceState(null, '', window.location.pathname);
        } else if (params.has('tiktok_business_error')) {
            AccountsView.toast(`❌ ${params.get('tiktok_business_error')}`, 'red');
            history.replaceState(null, '', window.location.pathname);
        } else if (params.has('google_error')) {
            const errMap = {
                invalid_state:   'Error de seguridad: sesión inválida. Intenta de nuevo.',
                missing_code:    'Google no envió el código de autorización.',
                exchange_failed: 'No se pudo completar la conexión con Google. Intenta de nuevo.',
            };
            const msg = errMap[params.get('google_error')] || `Error: ${params.get('google_error')}`;
            AccountsView.toast(`❌ ${msg}`, 'red');
            history.replaceState(null, '', window.location.pathname);
        }
    }

    static async load() {
        try {
            const [accRes, gaRes] = await Promise.all([
                fetch('/accounts'),
                fetch('/google/accounts'),
            ]);
            const accData = await accRes.json();
            if (!accRes.ok) throw new Error(accData.error);

            // Normalizar cuentas de Google Analytics al mismo formato que las demás
            let gaAccounts = [];
            if (gaRes.ok) {
                const gaData = await gaRes.json();
                gaAccounts = (Array.isArray(gaData) ? gaData : []).map(ga => ({
                    id:                     ga.id,
                    network:                'google_analytics',
                    display_name:           ga.email || ga.google_user_id,
                    external_id:            ga.google_user_id,
                    google_user_id:         ga.google_user_id,
                    active_properties_count: ga.active_properties_count ?? 0,
                    active_properties:      ga.active_properties ?? [],
                    token_status:           ga.token_expiry && new Date(ga.token_expiry) > new Date() ? 'valid' : 'expired',
                    expires_at:             ga.token_expiry,
                    last_synced_at:         ga.updated_at,
                    brandId:                null,
                }));
            }

            const allAccounts = [...(accData.accounts || []), ...gaAccounts];
            AccountsView._render(allAccounts, accData.brands || []);
        } catch(e) {
            document.getElementById('accSections').innerHTML =
                `<div class="text-center py-12 text-red-500">Error cargando cuentas: ${e.message}</div>`;
        }
    }

    static _render(accounts, brands) {
        // Calcular resumen
        const active   = accounts.filter(a => a.token_status === 'valid' || a.token_status === 'no_expiry').length;
        const expiring = accounts.filter(a => a.token_status === 'expiring_soon').length;
        const expired  = accounts.filter(a => a.token_status === 'expired').length;
        document.getElementById('sum-0').textContent = active;
        document.getElementById('sum-1').textContent = expiring;
        document.getElementById('sum-2').textContent = expired;

        const facebook = accounts.filter(a => a.network === 'facebook');
        const instagram = accounts.filter(a => a.network === 'instagram');
        const metaAds = accounts.filter(a => a.network === 'meta_ads');
        const tiktok = accounts.filter(a => a.network === 'tiktok');
        
        const sections = document.getElementById('accSections');
        sections.innerHTML = '';
        
        sections.appendChild(AccountsView._metaSection({ facebook, instagram, metaAds }, brands));
        // Sección TikTok
        sections.appendChild(AccountsView._section('tiktok', tiktok, brands, {}));
        // Sección Google Analytics
        const googleAnalytics = accounts.filter(a => a.network === 'google_analytics');
        sections.appendChild(AccountsView._section('google_analytics', googleAnalytics, brands, {}));
        // Sección TikTok Ads
        const tiktok_ads = accounts.filter(a => a.network === 'tiktok_ads');
        sections.appendChild(AccountsView._section('tiktok_ads', tiktok_ads, brands, {}));
    }

    static _metaSection(groups, brands) {
        const total = groups.facebook.length + groups.instagram.length + groups.metaAds.length;
        const div = document.createElement('div');
        div.className = 'bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden';
        div.innerHTML = `
            <div class="flex items-center justify-between px-6 py-4 border-b border-gray-50" style="background: linear-gradient(135deg, #1877F210, white)">
                <div class="flex items-center gap-3">
                    <div class="w-9 h-9 rounded-xl flex items-center justify-center text-white text-sm bg-blue-600">
                        <i class="fab fa-facebook"></i>
                    </div>
                    <div>
                        <h2 class="font-bold text-gray-900 text-sm">Meta</h2>
                        <p class="text-[10px] text-gray-400">${total} activo${total !== 1 ? 's' : ''} conectado${total !== 1 ? 's' : ''}</p>
                    </div>
                </div>
                <button onclick="AccountsView.openAddModal('facebook')"
                        class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-blue-600 transition-all hover:opacity-80">
                    <i class="fas fa-plus text-[10px]"></i> Agregar Meta
                </button>
            </div>
            <div class="p-5 space-y-5">
                ${AccountsView._assetSubsection('facebook', groups.facebook, brands)}
                ${AccountsView._assetSubsection('instagram', groups.instagram, brands)}
                ${AccountsView._assetSubsection('meta_ads', groups.metaAds, brands)}
                ${AccountsView._assetSubsection('threads', [], brands, 'No implementado todavía')}
                ${AccountsView._assetSubsection('whatsapp', [], brands, 'Pendiente de integración')}
            </div>`;
        return div;
    }

    static _assetSubsection(network, accounts, brands, emptyLabel = 'Sin activos conectados') {
        const net = NETWORKS[network] || NETWORKS.facebook;
        return `
            <div class="space-y-3">
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2">
                        <i class="${net.icon} text-sm" style="color:${net.color}"></i>
                        <h3 class="text-xs font-bold text-gray-700 uppercase tracking-wide">${net.label}</h3>
                        <span class="text-[10px] text-gray-400">${accounts.length}</span>
                    </div>
                </div>
                ${accounts.length
                    ? `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">${accounts.map(a => AccountsView._card(a, brands, null)).join('')}</div>`
                    : `<div class="rounded-xl border border-dashed border-gray-100 px-4 py-3 text-xs text-gray-400">${emptyLabel}</div>`}
            </div>`;
    }

    static _section(network, accounts, brands, igMap) {
        const net = NETWORKS[network] || NETWORKS.facebook;
        const div = document.createElement('div');
        div.className = 'bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden';

        // Header de sección
        div.innerHTML = `
            <div class="flex items-center justify-between px-6 py-4 border-b border-gray-50" style="background: linear-gradient(135deg, ${net.color}10, white)">
                <div class="flex items-center gap-3">
                    <div class="w-9 h-9 rounded-xl flex items-center justify-center text-white text-sm" style="background:${net.color}">
                        <i class="${net.icon}"></i>
                    </div>
                    <div>
                        <h2 class="font-bold text-gray-900 text-sm">${net.label}</h2>
                        <p class="text-[10px] text-gray-400">${accounts.length} cuenta${accounts.length !== 1 ? 's' : ''} conectada${accounts.length !== 1 ? 's' : ''}</p>
                    </div>
                </div>
                <button onclick="AccountsView.openAddModal('${network}')"
                        class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white transition-all hover:opacity-80"
                        style="background:${net.color}">
                    <i class="fas fa-plus text-[10px]"></i> Agregar
                </button>
            </div>
            <div class="p-5 ${accounts.length > 0 ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4' : ''}" id="section-${network}">
                ${accounts.length === 0
                    ? `<div class="col-span-3 text-center py-10 space-y-3">
                           <i class="${net.icon} text-3xl text-gray-200"></i>
                           <p class="text-sm text-gray-400">Sin cuentas conectadas</p>
                           <button onclick="AccountsView.openAddModal('${network}')"
                                   class="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white transition-all hover:opacity-80"
                                   style="background:${net.color}">
                               <i class="fas fa-plus text-xs"></i> Conectar primera cuenta
                           </button>
                       </div>`
                    : accounts.map(a => AccountsView._card(a, brands, igMap[a.id])).join('')}
            </div>`;
        return div;
    }

    static _card(acc, brands, igAccount) {
        const net    = NETWORKS[acc.network] || NETWORKS.facebook;
        const status = TOKEN_STATUS[acc.token_status] || TOKEN_STATUS.no_expiry;
        const expires = acc.expires_at
            ? new Date(acc.expires_at).toLocaleDateString('es-ES', { day:'numeric', month:'short', year:'numeric' })
            : null;

        const brandOptions = `
            <option value="">Sin asignar</option>
            ${brands.map(b => `<option value="${b.id}" ${acc.brandId === b.id ? 'selected' : ''}>${b.name}</option>`).join('')}`;

        const syncLabel = acc.last_synced_at
            ? 'Sync: ' + new Date(acc.last_synced_at).toLocaleDateString('es-ES', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })
            : 'Sin sincronizar';

        return `<div class="border border-gray-100 rounded-2xl p-4 space-y-3 hover:border-gray-200 transition-all max-w-[300px] w-[300px] min-h-full" id="card-${acc.id}">
            <!-- Fila 1: nombre + status -->
            <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-2 min-w-0">
                    <i class="${net.icon} text-sm flex-shrink-0" style="color:${net.color}"></i>
                    <div class="min-w-0">
                        <div class="font-semibold text-gray-900 text-sm truncate">${acc.display_name || acc.external_id}</div>
                        <div class="text-[10px] text-gray-400 font-mono">${acc.external_id}</div>
                    </div>
                </div>
                <div class="flex items-center gap-2 flex-shrink-0">
                    <span class="text-[10px] font-bold ${status.text}">${status.label}</span>
                    ${expires ? `<span class="text-[10px] text-gray-400">· ${expires}</span>` : ''}
                </div>
            </div>

            <!-- Instagram vinculado -->
            ${igAccount ? `
            <div class="flex items-center gap-2 px-3 py-2 bg-pink-50 rounded-xl">
                <i class="fab fa-instagram text-pink-500 text-sm"></i>
                <div>
                    <span class="text-xs font-semibold text-gray-700">@${igAccount.username || igAccount.external_id}</span>
                    <span class="text-[10px] text-gray-400 ml-1">(Instagram)</span>
                </div>
            </div>` : ''}

            <!-- Stats TikTok -->
            ${acc.follower_count != null ? `
            <div class="flex items-center gap-3 text-xs text-gray-500 bg-gray-50 rounded-xl px-3 py-2">
                <span><i class="fas fa-users text-gray-300 mr-1"></i>${(acc.follower_count||0).toLocaleString()} seg.</span>
                <span><i class="fas fa-video text-gray-300 mr-1"></i>${(acc.video_count||0).toLocaleString()} videos</span>
            </div>` : ''}

            <!-- Ad account -->
            ${acc.network === 'facebook' ? `
            <div class="flex items-center gap-2 text-[10px] text-gray-400">
                <i class="fas fa-rectangle-ad text-gray-300"></i>
                <span class="font-mono">${acc.ad_account_id || 'Sin cuenta publicitaria detectada'}</span>
            </div>` : ''}
            ${acc.network !== 'facebook' && acc.ad_account_id ? `
            <div class="flex items-center gap-2 text-[10px] text-gray-400">
                <i class="fas fa-rectangle-ad text-gray-300"></i>
                <span class="font-mono">${acc.ad_account_id}</span>
            </div>` : ''}

            <!-- Fila: Marca + Sync info -->
            <div class="flex items-center justify-between gap-3 pt-1 border-t border-gray-50">
                <div class="flex items-center gap-2 min-w-0">
                    <label class="text-[10px] font-bold text-gray-400 uppercase flex-shrink-0">Marca</label>
                    ${acc.network === 'facebook' ? `
                    <span class="text-xs font-semibold text-gray-700 truncate max-w-[160px]">${acc.brand?.name || 'Auto'}</span>
                    ` : `
                    <select onchange="AccountsView.assignBrand('${acc.id}', this.value)"
                            class="text-xs font-semibold text-gray-700 border-0 bg-transparent focus:ring-0 cursor-pointer truncate max-w-[160px]">
                        ${brandOptions}
                    </select>
                    `}
                </div>
                <span class="text-[10px] text-gray-400 flex-shrink-0">${syncLabel}</span>
            </div>

            <!-- Propiedades GA4 -->
            ${acc.network === 'google_analytics' ? `
            <div class="pt-1 space-y-1">
                <label class="text-[10px] font-bold text-gray-400 uppercase">Propiedades GA4</label>
                ${acc.active_properties && acc.active_properties.length > 0
                    ? acc.active_properties.map(p => `
                        <div class="flex items-center gap-2 px-2 py-1 bg-orange-50 rounded-lg">
                            <i class="fas fa-chart-line text-orange-400 text-[9px]"></i>
                            <span class="text-xs font-semibold text-gray-700 truncate">${p.property_name || p.property_id}</span>
                            <span class="text-[9px] font-mono text-gray-400 ml-auto">${p.property_id}</span>
                        </div>`).join('')
                    : '<p class="text-[10px] text-gray-300 italic">Sin propiedades detectadas</p>'
                }
            </div>
            ` : ''}

            <!-- Acciones -->
            <div class="flex gap-2 flex-wrap">
                <button onclick="AccountsView.syncAccount('${acc.id}', '${acc.network}', '${acc.google_user_id || ''}', '${acc.client ?? ''}', this)"
                        class="flex items-center gap-1 text-[11px] font-bold px-3 py-1.5 rounded-lg bg-gray-50 text-gray-600 hover:bg-gray-100 transition-all">
                    <i class="fas fa-sync-alt text-[9px]"></i> Sync
                </button>
                ${acc.token_status === 'expiring_soon' && acc.network !== 'tiktok_ads' ? `
                <button onclick="AccountsView.refreshToken('${acc.id}', this)"
                        class="flex items-center gap-1 text-[11px] font-bold px-3 py-1.5 rounded-lg bg-yellow-50 text-yellow-700 hover:bg-yellow-100 transition-all">
                    <i class="fas fa-key text-[9px]"></i> Renovar token
                </button>` : ''}
                ${acc.token_status === 'expired' ? `
                <button onclick="AccountsView.openAddModal('${acc.network}')"
                        class="flex items-center gap-1 text-[11px] font-bold px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 transition-all">
                    <i class="fas fa-plug text-[9px]"></i> Reconectar
                </button>` : ''}
                <button onclick="AccountsView.disconnect('${acc.id}', '${acc.network}', '${acc.google_user_id || ''}')"
                        class="flex items-center gap-1 text-[11px] font-bold px-3 py-1.5 rounded-lg bg-gray-50 text-gray-400 hover:bg-red-50 hover:text-red-500 transition-all ml-auto">
                    <i class="fas fa-unlink text-[9px]"></i> Desconectar
                </button>
            </div>
        </div>
        `;
    }

    static _comingSoon(network, desc) {
        const net = NETWORKS[network] || { label: 'Google', color: '#EA4335', icon: 'fab fa-google' };
        const div = document.createElement('div');
        div.className = 'bg-white rounded-2xl border border-dashed border-gray-200 p-6 flex items-center justify-between opacity-60';
        div.innerHTML = `
            <div class="flex items-center gap-3">
                <div class="w-9 h-9 rounded-xl flex items-center justify-center text-white text-sm bg-gray-300">
                    <i class="${net.icon}"></i>
                </div>
                <div>
                    <h2 class="font-bold text-gray-500 text-sm">${net.label}</h2>
                    <p class="text-[10px] text-gray-400">${desc}</p>
                </div>
            </div>
            <span class="text-xs font-bold text-gray-300 bg-gray-100 px-3 py-1 rounded-full">Próximamente</span>`;
        return div;
    }

    // ── ACCIONES ──────────────────────────────────────────────────────

    static async assignBrand(accountId, brandId) {
        try {
            const url = brandId
                ? `/accounts/${accountId}/assign`
                : `/accounts/${accountId}/unassign`;
            const body = brandId ? { brandId } : undefined;
            const res  = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: body ? JSON.stringify(body) : undefined,
            });
            if (!res.ok) throw new Error((await res.json()).error);
            AccountsView.toast(brandId ? '✅ Marca asignada' : 'Marca removida', brandId ? 'green' : 'gray');
        } catch(e) {
            AccountsView.toast(`❌ ${e.message}`, 'red');
        }
    }

    static async refreshToken(accountId, btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin text-[9px]"></i> Renovando...';
        try {
            const res  = await fetch(`/accounts/${accountId}/refresh`, { method: 'POST' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            AccountsView.toast('✅ Token renovado correctamente', 'green');
            await AccountsView.load();
        } catch(e) {
            AccountsView.toast(`❌ ${e.message}`, 'red');
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-key text-[9px]"></i> Renovar token';
        }
    }

    static async syncAccount(accountId, network, googleUserId, propertyId, btn) {
        const today = new Date().toISOString().slice(0,10);
        const start = new Date(Date.now() - 30*86400000).toISOString().slice(0,10);
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin text-[9px]"></i>';
        try {
            let res;
            if (network === 'google_analytics') {
                if (!propertyId) {
                    AccountsView.toast('Configura una propiedad GA4 antes de sincronizar', 'red');
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fas fa-sync-alt text-[9px]"></i> Sync';
                    return;
                }
                const params = new URLSearchParams({ property_id: propertyId, start, end: today });
                res = await fetch(`/google-metrics/sync?${params}`);
            } else {
                if (network === 'tiktok_ads') {
                    res = await fetch('/tiktok-business/sync', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ accountId, start, end: today }),
                    });
                } else {
                    res = await fetch('/meta-metrics/sync', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ start, end: today }),
                    });
                }
            }
            const data = await res.json();
            AccountsView.toast(res.ok ? '✅ Sincronizado' : `❌ ${data.error}`, res.ok ? 'green' : 'red');
            await AccountsView.load();
        } catch(e) {
            AccountsView.toast(`❌ ${e.message}`, 'red');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-sync-alt text-[9px]"></i> Sync';
        }
    }

    static async disconnect(accountId, network, googleUserId) {
        if (!confirm('¿Desconectar esta cuenta? Se eliminará su acceso pero no los datos ya sincronizados.')) return;
        try {
            let res;
            if (network === 'google_analytics') {
                res = await fetch('/google/auth/revoke', {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ google_user_id: googleUserId }),
                });
            } else {
                res = await fetch(`/accounts/${accountId}`, { method: 'DELETE' });
            }
            if (!res.ok) throw new Error((await res.json()).error);
            AccountsView.toast('Cuenta desconectada', 'gray');
            await AccountsView.load();
        } catch(e) {
            AccountsView.toast(`❌ ${e.message}`, 'red');
        }
    }

    // ── MODALES DE CONEXIÓN ───────────────────────────────────────────

    static openAddModal(network) {
        if (network === 'facebook') AccountsView._openMetaModal();
        else if (network === 'tiktok') AccountsView._openTikTokModal();
        else if (network === 'tiktok_ads') AccountsView._openTikTokAdsModal();
        else if (network === 'google_analytics') AccountsView._openGoogleModal();
    }

    static _modal(id, html) {
        document.getElementById(id)?.remove();
        const el = document.createElement('div');
        el.id = id;
        el.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm';
        el.innerHTML = html;
        document.body.appendChild(el);
        return el;
    }

    static closeModal(id) {
        document.getElementById(id)?.remove();
        if (id === 'tiktokModal') clearInterval(window._qrInterval);
    }

    // ── META MODAL ────────────────────────────────────────────────────

    static _openMetaModal() {
        AccountsView._modal('metaModal', `
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
                <div class="px-6 py-5 border-b border-gray-100">
                    <h2 class="text-base font-bold text-gray-900">Agregar cuenta de Facebook / Instagram</h2>
                    <p class="text-xs text-gray-400 mt-1">Elige cómo conectar la cuenta.</p>
                </div>
                <div class="p-6 space-y-3">
                    <button onclick="AccountsView._discoverBM()"
                            class="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-blue-100 hover:border-blue-400 hover:bg-blue-50 transition-all text-left group">
                        <div class="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center flex-shrink-0">
                            <i class="fas fa-building text-white text-sm"></i>
                        </div>
                        <div>
                            <div class="font-bold text-gray-800 text-sm">Business Manager</div>
                            <div class="text-xs text-gray-400">Auto-descubre todas las páginas del BM. Recomendado para la agencia.</div>
                        </div>
                        <i class="fas fa-arrow-right text-gray-300 group-hover:text-blue-500 ml-auto transition-colors"></i>
                    </button>
                    <button onclick="AccountsView._oauthFacebook()"
                            class="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-gray-100 hover:border-blue-300 hover:bg-gray-50 transition-all text-left group">
                        <div class="w-10 h-10 bg-[#1877F2] rounded-xl flex items-center justify-center flex-shrink-0">
                            <i class="fab fa-facebook text-white text-sm"></i>
                        </div>
                        <div>
                            <div class="font-bold text-gray-800 text-sm">Iniciar sesión con Facebook</div>
                            <div class="text-xs text-gray-400">Para clientes o externos que conectan su propia cuenta.</div>
                        </div>
                        <i class="fas fa-arrow-right text-gray-300 group-hover:text-blue-500 ml-auto transition-colors"></i>
                    </button>
                </div>
                <div class="px-6 pb-5">
                    <button onclick="AccountsView.closeModal('metaModal')" class="w-full text-sm text-gray-400 hover:text-gray-600 font-semibold py-2">Cancelar</button>
                </div>
            </div>`);
    }

    static async _discoverBM() {
        const modal = document.getElementById('metaModal');
        if (modal) {
            modal.querySelector('.bg-white').innerHTML = `
                <div class="px-6 py-12 text-center space-y-4">
                    <div class="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
                    <p class="font-semibold text-gray-700">Descubriendo páginas del Business Manager...</p>
                    <p class="text-xs text-gray-400">Esto puede tardar unos segundos</p>
                </div>`;
        }
        try {
            const res  = await fetch('/accounts/discover', { method: 'POST' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            AccountsView.closeModal('metaModal');
            AccountsView.toast(`✅ ${data.created} nuevas · ${data.updated} actualizadas`, 'green');
            await AccountsView.load();
        } catch(e) {
            AccountsView.closeModal('metaModal');
            AccountsView.toast(`❌ ${e.message}`, 'red');
        }
    }

    // Espera a que el SDK esté listo (puede tardar si la red es lenta)
    static _waitForFB(timeout = 8000) {
        return new Promise((resolve, reject) => {
            if (typeof FB !== 'undefined') { resolve(); return; }
            const start = Date.now();
            const interval = setInterval(() => {
                if (typeof FB !== 'undefined') { clearInterval(interval); resolve(); return; }
                if (Date.now() - start > timeout) {
                    clearInterval(interval);
                    reject(new Error('El SDK de Facebook no cargó. Verifica tu conexión y recarga la página.'));
                }
            }, 150);
        });
    }

    static async _oauthFacebook() {
        AccountsView.closeModal('metaModal');

        try {
            await AccountsView._waitForFB();
        } catch(e) {
            AccountsView.toast(`❌ ${e.message}`, 'red');
            return;
        }

        const SCOPES = 'pages_show_list,pages_read_engagement,pages_read_user_content,pages_manage_metadata,read_insights,instagram_basic,instagram_manage_insights,ads_read,business_management';

        // Paso 1: verificar estado actual de sesión de Facebook
        FB.getLoginStatus(function(statusResponse) {
            if (statusResponse.status === 'connected') {
                // Ya está conectado y autorizado → usar el token existente directamente
                AccountsView.toast('Sesión de Facebook activa, procesando...', 'gray');
                AccountsView._processFBToken(statusResponse.authResponse.accessToken);

            } else if (statusResponse.status === 'not_authorized') {
                // Está en Facebook pero NO autorizó la app → pedir permisos
                FB.login(function(loginResponse) {
                    AccountsView._handleFBLoginResponse(loginResponse);
                }, { scope: SCOPES, return_scopes: true });

            } else {
                // 'unknown' → no está en Facebook o hizo logout → login completo
                FB.login(function(loginResponse) {
                    AccountsView._handleFBLoginResponse(loginResponse);
                }, { scope: SCOPES, return_scopes: true });
            }
        });
    }

    static _handleFBLoginResponse(response) {
        if (response.status === 'connected' && response.authResponse) {
            AccountsView.toast('Procesando credenciales...', 'gray');
            AccountsView._processFBToken(response.authResponse.accessToken);

        } else if (response.status === 'not_authorized') {
            AccountsView.toast('❌ Debes autorizar los permisos de Facebook para continuar.', 'red');

        } else {
            // unknown — el usuario cerró el popup sin iniciar sesión
            AccountsView.toast('Inicio de sesión cancelado.', 'gray');
        }
    }

    static async _processFBToken(accessToken) {
        try {
            const res = await fetch('/meta/auth/sdk-token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ accessToken }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            AccountsView.toast(`✅ Meta conectado: ${data.pages || 0} páginas · ${data.adAccounts || 0} cuentas publicitarias`, 'green');
            await AccountsView.load();
        } catch(e) {
            AccountsView.toast(`❌ ${e.message}`, 'red');
        }
    }

    static async _openOAuthPagePicker(sessionId) {
        const res  = await fetch(`/meta/pages/pending?session=${sessionId}`);
        const data = await res.json();
        if (!res.ok) { AccountsView.toast(`❌ ${data.error}`, 'red'); return; }

        AccountsView._modal('oauthPickerModal', `
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden">
                <div class="px-6 py-5 border-b border-gray-100">
                    <h2 class="text-base font-bold text-gray-900">Selecciona las páginas a conectar</h2>
                    <p class="text-xs text-gray-400 mt-1">Selecciona solo las páginas que quieres agregar a la plataforma.</p>
                </div>
                <div class="px-6 py-4 max-h-72 overflow-y-auto space-y-2">
                    ${data.pages.map(p => `
                    <label class="flex items-center gap-3 p-3 rounded-xl border border-gray-100 hover:bg-blue-50 hover:border-blue-200 cursor-pointer transition-all">
                        <input type="checkbox" value="${p.id}" class="w-4 h-4 text-blue-600 rounded page-cb">
                        <div class="flex-1">
                            <div class="text-sm font-semibold text-gray-800">${p.name}</div>
                            ${p.ig_username ? `<div class="text-xs text-pink-500">@${p.ig_username}</div>` : ''}
                            <div class="text-[10px] text-gray-400 font-mono">${p.id}</div>
                        </div>
                    </label>`).join('')}
                </div>
                <div class="px-6 py-4 border-t bg-gray-50 flex items-center justify-between">
                    <button onclick="AccountsView.closeModal('oauthPickerModal')" class="text-sm text-gray-400 font-semibold">Cancelar</button>
                    <button id="btnConfirmOAuth" onclick="AccountsView._confirmOAuthPages('${sessionId}')"
                            class="px-5 py-2 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition-all disabled:opacity-40" disabled>
                        Confirmar
                    </button>
                </div>
            </div>`);

        document.querySelectorAll('.page-cb').forEach(cb => {
            cb.addEventListener('change', () => {
                const count = document.querySelectorAll('.page-cb:checked').length;
                document.getElementById('btnConfirmOAuth').disabled = count === 0;
            });
        });
    }

    static async _confirmOAuthPages(sessionId) {
        const pageIds = [...document.querySelectorAll('.page-cb:checked')].map(cb => cb.value);
        try {
            const res = await fetch('/meta/pages/confirm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ session: sessionId, pageIds }),
            });
            if (!res.ok) throw new Error((await res.json()).error);
            AccountsView.closeModal('oauthPickerModal');
            AccountsView.toast(`✅ ${pageIds.length} páginas conectadas`, 'green');
            await AccountsView.load();
        } catch(e) {
            AccountsView.toast(`❌ ${e.message}`, 'red');
        }
    }

    // ── TIKTOK MODAL ──────────────────────────────────────────────────

    static _openTikTokModal() {
        AccountsView._modal('tiktokModal', `
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
                <div class="px-6 py-5 border-b border-gray-100">
                    <h2 class="text-base font-bold text-gray-900">Conectar cuenta TikTok</h2>
                    <p class="text-xs text-gray-400 mt-1">Elige cómo iniciar sesión.</p>
                </div>
                <div class="p-6 space-y-3">
                    <button onclick="AccountsView._startTikTokQR()"
                            class="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-gray-100 hover:border-gray-300 hover:bg-gray-50 transition-all text-left group">
                        <div class="w-10 h-10 bg-black rounded-xl flex items-center justify-center flex-shrink-0">
                            <i class="fas fa-qrcode text-white text-sm"></i>
                        </div>
                        <div>
                            <div class="font-bold text-gray-800 text-sm">Escanear código QR</div>
                            <div class="text-xs text-gray-400">Abre TikTok en tu celular y escanea el código.</div>
                        </div>
                        <i class="fas fa-arrow-right text-gray-300 group-hover:text-gray-500 ml-auto transition-colors"></i>
                    </button>
                    <button onclick="AccountsView._startTikTokOAuth()"
                            class="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-gray-100 hover:border-gray-300 hover:bg-gray-50 transition-all text-left group">
                        <div class="w-10 h-10 bg-black rounded-xl flex items-center justify-center flex-shrink-0">
                            <i class="fab fa-tiktok text-white text-sm"></i>
                        </div>
                        <div>
                            <div class="font-bold text-gray-800 text-sm">Iniciar sesión con TikTok</div>
                            <div class="text-xs text-gray-400">Se abrirá una ventana de autorización.</div>
                        </div>
                        <i class="fas fa-arrow-right text-gray-300 group-hover:text-gray-500 ml-auto transition-colors"></i>
                    </button>
                </div>
                <div class="px-6 pb-5">
                    <button onclick="AccountsView.closeModal('tiktokModal')" class="w-full text-sm text-gray-400 hover:text-gray-600 font-semibold py-2">Cancelar</button>
                </div>
            </div>`);
    }

    static async _startTikTokQR() {
        // Muestra QR dentro del mismo modal
        try {
            const res  = await fetch('/tiktok/auth/qr');
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            const modal = document.getElementById('tiktokModal');
            modal.querySelector('.bg-white').innerHTML = `
                <div class="px-6 py-5 border-b border-gray-100">
                    <h2 class="text-base font-bold text-gray-900">Escanea con TikTok</h2>
                    <p class="text-xs text-gray-400 mt-1">Abre TikTok → Perfil → Escanear QR</p>
                </div>
                <div class="p-6 text-center space-y-4">
                    <div class="inline-block p-3 bg-white border-2 border-gray-200 rounded-2xl">
                        <img src="https://api.qrserver.com/v1/create-qr-code/?size=192x192&data=${encodeURIComponent(data.scan_qrcode_url)}" class="w-48 h-48 object-contain" onerror="this.parentElement.innerHTML='<p class=\'text-xs text-red-400\'>Error generando QR</p>'">
                    </div>
                    <p class="text-xs text-gray-400" id="qrStatus">Esperando escaneo...</p>
                </div>
                <div class="px-6 pb-5">
                    <button onclick="AccountsView.closeModal('tiktokModal')" class="w-full text-sm text-gray-400 font-semibold py-2">Cancelar</button>
                </div>`;

            // Polling
            window._qrInterval = setInterval(async () => {
                try {
                    const r = await fetch(`/tiktok/auth/qr/check?token=${data.token}`);
                    const s = await r.json();
                    const el = document.getElementById('qrStatus');
                    if (!el) { clearInterval(window._qrInterval); return; }

                    if (!r.ok) {
                        clearInterval(window._qrInterval);
                        if (el) el.textContent = `❌ Error verificando QR (${r.status}). Cierra y vuelve a intentar.`;
                        return;
                    }
                    if (s.status === 'scanned')    el.textContent = '✅ Código escaneado, confirma en TikTok...';
                    if (s.status === 'expired')  { clearInterval(window._qrInterval); el.textContent = '❌ QR expirado, cierra y vuelve a intentar.'; }
                    if (s.status === 'confirmed') {
                        clearInterval(window._qrInterval);
                        AccountsView.closeModal('tiktokModal');
                        AccountsView.toast('✅ Cuenta TikTok conectada', 'green');
                        await AccountsView.load();
                    }
                } catch { clearInterval(window._qrInterval); }
            }, 2000);

        } catch(e) {
            AccountsView.toast(`❌ ${e.message}`, 'red');
            AccountsView.closeModal('tiktokModal');
        }
    }

    static _startTikTokOAuth() {
        AccountsView.closeModal('tiktokModal');
        window.location.href = '/tiktok/auth';
    }

    // ── TIKTOK ADS MODAL ──────────────────────────────────────────────

    static _openTikTokAdsModal() {
        AccountsView._modal('tiktokAdsModal', `
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
                <div class="px-6 py-5 border-b border-gray-100">
                    <h2 class="text-base font-bold text-gray-900">Conectar TikTok Ads</h2>
                    <p class="text-xs text-gray-400 mt-1">Vincula tu cuenta publicitaria de TikTok.</p>
                </div>
                <div class="p-6 space-y-3">
                    <button onclick="AccountsView._startTikTokAdsOAuth()"
                            class="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-gray-100 hover:border-gray-300 hover:bg-gray-50 transition-all text-left group">
                        <div class="w-10 h-10 bg-black rounded-xl flex items-center justify-center flex-shrink-0">
                            <i class="fab fa-tiktok text-white text-sm"></i>
                        </div>
                        <div>
                            <div class="font-bold text-gray-800 text-sm">Iniciar sesión con TikTok Ads</div>
                            <div class="text-xs text-gray-400">Se abrirá la ventana de autorización oficial.</div>
                        </div>
                        <i class="fas fa-arrow-right text-gray-300 group-hover:text-gray-500 ml-auto transition-colors"></i>
                    </button>
                </div>
                <div class="px-6 pb-5">
                    <button onclick="AccountsView.closeModal('tiktokAdsModal')" class="w-full text-sm text-gray-400 hover:text-gray-600 font-semibold py-2">Cancelar</button>
                </div>
            </div>`);
    }

    static _startTikTokAdsOAuth() {
        AccountsView.closeModal('tiktokAdsModal');
        window.location.href = '/tiktok-business/auth';
    }

    // ── GOOGLE ANALYTICS MODAL ───────────────────────────────────────

    static _openGoogleModal() {
        AccountsView._modal('googleModal', `
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
                <div class="px-6 py-5 border-b border-gray-100">
                    <h2 class="text-base font-bold text-gray-900">Conectar Google Analytics 4</h2>
                    <p class="text-xs text-gray-400 mt-1">Autoriza el acceso a tus propiedades de GA4.</p>
                </div>
                <div class="p-6 space-y-3">
                    <button onclick="AccountsView._startGoogleOAuth()"
                            class="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-gray-100 hover:border-orange-300 hover:bg-orange-50 transition-all text-left group">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style="background:#E37400">
                            <i class="fab fa-google text-white text-sm"></i>
                        </div>
                        <div>
                            <div class="font-bold text-gray-800 text-sm">Iniciar sesión con Google</div>
                            <div class="text-xs text-gray-400">Se abrirá una ventana de autorización de Google.</div>
                        </div>
                        <i class="fas fa-arrow-right text-gray-300 group-hover:text-orange-500 ml-auto transition-colors"></i>
                    </button>
                </div>
                <div class="px-6 pb-5">
                    <button onclick="AccountsView.closeModal('googleModal')" class="w-full text-sm text-gray-400 hover:text-gray-600 font-semibold py-2">Cancelar</button>
                </div>
            </div>`);
    }

    static _startGoogleOAuth() {
        AccountsView.closeModal('googleModal');
        window.location.href = '/google/auth';
    }

    static async openPropertySelector(accountId, googleUserId) {
        AccountsView._modal('gaPropModal', `
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
                <div class="px-6 py-5 border-b border-gray-100">
                    <h2 class="text-base font-bold text-gray-900">Seleccionar propiedad GA4</h2>
                    <p class="text-xs text-gray-400 mt-1">Elige la propiedad de Google Analytics que quieres conectar.</p>
                </div>
                <div class="px-6 py-8 text-center">
                    <div class="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
                    <p class="text-xs text-gray-400 mt-3">Cargando propiedades...</p>
                </div>
            </div>`);

        try {
            const res = await fetch(`/google/auth/properties?google_user_id=${encodeURIComponent(googleUserId)}`);
            const properties = await res.json();
            if (!res.ok) throw new Error(properties.error);

            const modal = document.getElementById('gaPropModal');
            if (!modal) return;

            if (!properties.length) {
                modal.querySelector('.bg-white').innerHTML = `
                    <div class="px-6 py-5 border-b border-gray-100">
                        <h2 class="text-base font-bold text-gray-900">Seleccionar propiedad GA4</h2>
                    </div>
                    <div class="px-6 py-8 text-center text-gray-400">
                        <i class="fas fa-inbox text-3xl mb-3 text-gray-200"></i>
                        <p class="text-sm">No se encontraron propiedades GA4 en esta cuenta.</p>
                        <p class="text-xs mt-1">Verifica que la cuenta tenga acceso a propiedades de Google Analytics 4.</p>
                    </div>
                    <div class="px-6 pb-5">
                        <button onclick="AccountsView.closeModal('gaPropModal')" class="w-full text-sm text-gray-400 hover:text-gray-600 font-semibold py-2">Cerrar</button>
                    </div>`;
                return;
            }

            modal.querySelector('.bg-white').innerHTML = `
                <div class="px-6 py-5 border-b border-gray-100">
                    <h2 class="text-base font-bold text-gray-900">Seleccionar propiedad GA4</h2>
                    <p class="text-xs text-gray-400 mt-1">${properties.length} propiedad${properties.length !== 1 ? 'es' : ''} encontrada${properties.length !== 1 ? 's' : ''}.</p>
                </div>
                <div class="px-6 py-4 max-h-72 overflow-y-auto space-y-2" id="gaPropList">
                    ${properties.map((p, i) => `
                    <button data-prop-index="${i}"
                            class="ga-prop-btn w-full flex items-start gap-3 p-3 rounded-xl border border-gray-100 hover:bg-orange-50 hover:border-orange-200 cursor-pointer transition-all text-left">
                        <div class="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5" style="background:#E37400">
                            <i class="fas fa-chart-line text-white text-xs"></i>
                        </div>
                        <div class="min-w-0">
                            <div class="text-sm font-semibold text-gray-800 truncate">${p.displayName}</div>
                            <div class="text-[10px] text-gray-400">${p.accountName}</div>
                            <div class="text-[10px] font-mono text-gray-300">${p.propertyId}</div>
                        </div>
                    </button>`).join('')}
                </div>
                <div class="px-6 pb-5 border-t pt-4">
                    <button onclick="AccountsView.closeModal('gaPropModal')" class="w-full text-sm text-gray-400 hover:text-gray-600 font-semibold py-2">Cancelar</button>
                </div>`;

            // Bind clicks en memoria — evita problemas con comillas en onclick
            document.querySelectorAll('.ga-prop-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const p = properties[parseInt(btn.dataset.propIndex)];
                    AccountsView._selectProperty(googleUserId, p.propertyId, p.displayName);
                });
            });

        } catch(e) {
            AccountsView.closeModal('gaPropModal');
            AccountsView.toast(`❌ Error cargando propiedades: ${e.message}`, 'red');
        }
    }

    static async _selectProperty(googleUserId, propertyId, displayName) {
        AccountsView.closeModal('gaPropModal');
        try {
            const res = await fetch('/google/auth/property', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ google_user_id: googleUserId, property_id: propertyId, property_name: displayName }),
            });
            if (!res.ok) throw new Error((await res.json()).error);
            AccountsView.toast(`✅ Propiedad "${displayName}" configurada`, 'green');
            await AccountsView.load();
        } catch(e) {
            AccountsView.toast(`❌ ${e.message}`, 'red');
        }
    }

    static async savePropertyId(accountId, googleUserId) {
        const input = document.getElementById(`propId-${accountId}`);
        if (!input) return;
        const propertyId = input.value.trim();
        if (!propertyId.startsWith('properties/')) {
            AccountsView.toast('El Property ID debe tener formato properties/XXXXXXXXX', 'red');
            return;
        }
        try {
            const res = await fetch('/google/auth/property', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ google_user_id: googleUserId, property_id: propertyId }),
            });
            if (!res.ok) throw new Error((await res.json()).error);
            AccountsView.toast('✅ Property ID guardado', 'green');
        } catch(e) {
            AccountsView.toast(`❌ ${e.message}`, 'red');
        }
    }

    // ── TOAST ─────────────────────────────────────────────────────────

    static toast(msg, color) {
        const map = { green:'bg-green-500', red:'bg-red-500', gray:'bg-gray-600' };
        const el  = document.getElementById('accToast');
        if (!el) return;
        el.textContent = msg;
        el.className = `fixed top-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold text-white ${map[color]||'bg-gray-600'}`;
        el.classList.remove('hidden');
        clearTimeout(window._toastTimer);
        window._toastTimer = setTimeout(() => el.classList.add('hidden'), 4000);
    }
}

window.AccountsView = AccountsView;
