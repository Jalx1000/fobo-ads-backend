export class BrandsView {

    static async render() {
        return `
        <div class="animate-fade-in">
            <div class="flex items-center justify-between mb-8">
                <div>
                    <h1 class="text-2xl font-bold text-gray-900">Marcas</h1>
                    <p class="text-sm text-gray-500 mt-1">Gestiona las cuentas de redes sociales conectadas por marca</p>
                </div>
            </div>
            <div id="brandsToast" class="hidden fixed top-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold text-white transition-all"></div>
            <div class="flex gap-2 mb-6">
                <button id="tab-all"    onclick="BrandsView.filterAgency('all')"       class="agency-tab px-4 py-2 rounded-lg text-sm font-bold transition-all">Todas</button>
                <button id="tab-fobo"   onclick="BrandsView.filterAgency('FOBO')"      class="agency-tab px-4 py-2 rounded-lg text-sm font-bold transition-all">FOBO</button>
                <button id="tab-sofopo" onclick="BrandsView.filterAgency('SOFOPOLIS')" class="agency-tab px-4 py-2 rounded-lg text-sm font-bold transition-all">SOFOPOLIS</button>
            </div>
            <div id="brandsGrid" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                <div class="col-span-3 flex justify-center py-16">
                    <i class="fas fa-spinner fa-spin text-2xl text-blue-500"></i>
                </div>
            </div>
        </div>`;
    }

    static async afterRender() {
        const params      = new URLSearchParams(window.location.search);
        const selectPages = params.get('selectPages');
        const brandId     = params.get('brandId');
        const error       = params.get('error');

        if (error) BrandsView.toast(`❌ ${decodeURIComponent(error)}`, 'red');
        history.replaceState(null, '', window.location.pathname);

        await BrandsView.loadBrands();

        if (selectPages && brandId) {
            await BrandsView.openPagePicker(selectPages, brandId);
        }

        document.querySelectorAll('.agency-tab').forEach(t => {
            t.classList.add('bg-gray-100', 'text-gray-600', 'hover:bg-gray-200');
        });
        BrandsView.filterAgency('all');
    }

    static async loadBrands() {
        try {
            const res    = await fetch('/brands');
            const brands = await res.json();
            window._brandsData = brands;
            BrandsView.renderGrid(brands);
        } catch (e) {
            document.getElementById('brandsGrid').innerHTML =
                `<div class="col-span-3 text-center py-16 text-red-500">Error cargando marcas: ${e.message}</div>`;
        }
    }

    static renderGrid(brands) {
        const grid = document.getElementById('brandsGrid');
        if (!brands || !brands.length) {
            grid.innerHTML = `<div class="col-span-3 text-center py-16 text-gray-400">No hay marcas registradas</div>`;
            return;
        }
        grid.innerHTML = brands.map(b => BrandsView.brandCard(b)).join('');
    }

    static brandCard(b) {
        const metaConnected = b.meta && b.meta.connected;
        const accounts      = (b.meta && b.meta.accounts) || [];

        const statusBadge = (status) => {
            const map = {
                valid:         ['bg-green-100 text-green-700',   'fa-check-circle',       'Activo'],
                expiring_soon: ['bg-yellow-100 text-yellow-700', 'fa-exclamation-circle', 'Por expirar'],
                expired:       ['bg-red-100 text-red-700',       'fa-times-circle',       'Expirado'],
                unknown:       ['bg-gray-100 text-gray-500',     'fa-question-circle',    'Desconocido'],
            };
            const [cls, icon, label] = map[status] || map.unknown;
            return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${cls}">
                        <i class="fas ${icon} text-[10px]"></i>${label}
                    </span>`;
        };

        const accountRows = accounts.map(a => `
            <div class="bg-gray-50 rounded-xl p-3 space-y-2">
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2">
                        <i class="fab fa-facebook text-blue-600 text-sm"></i>
                        <span class="text-xs font-semibold text-gray-800 truncate max-w-[140px]">${a.page_name || a.page_id}</span>
                    </div>
                    ${statusBadge(a.token_status)}
                </div>
                ${a.ig_username ? `<div class="flex items-center gap-2"><i class="fab fa-instagram text-pink-500 text-sm"></i><span class="text-xs text-gray-600">@${a.ig_username}</span></div>` : ''}
                ${a.ad_account_id ? `<div class="flex items-center gap-2"><i class="fas fa-rectangle-ad text-gray-400 text-xs"></i><span class="text-[10px] text-gray-400 font-mono">${a.ad_account_id}</span></div>` : ''}
                <div class="flex items-center justify-between pt-1 border-t border-gray-200">
                    <span class="text-[10px] text-gray-400">
                        ${a.last_synced_at
                            ? 'Sync: ' + new Date(a.last_synced_at).toLocaleDateString('es-ES', {day:'numeric',month:'short'})
                            : 'Sin sincronizar'}
                    </span>
                    <button onclick="BrandsView.disconnect('${a.id}', '${b.slug}')"
                            class="text-[10px] text-red-400 hover:text-red-600 font-semibold transition-colors">
                        Desconectar
                    </button>
                </div>
            </div>`).join('');

        const agencyColor = b.agency === 'FOBO' ? 'bg-blue-50 text-blue-600' : 'bg-purple-50 text-purple-600';

        return `
        <div class="bg-white rounded-2xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow p-5 space-y-4"
             data-agency="${b.agency}" data-brand-card>
            <div class="flex items-start justify-between">
                <div>
                    <h3 class="font-bold text-gray-900 text-sm">${b.name}</h3>
                    <span class="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${agencyColor}">${b.agency || 'Sin agencia'}</span>
                </div>
                <div class="flex items-center gap-1.5">
                    <div class="w-2 h-2 rounded-full ${metaConnected ? 'bg-green-400' : 'bg-gray-300'}"></div>
                    <span class="text-[10px] text-gray-500 font-semibold">${metaConnected ? 'Conectado' : 'Sin conectar'}</span>
                </div>
            </div>
            <div class="space-y-1.5">
                <p class="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Cuentas conectadas</p>
                ${accountRows || '<p class="text-xs text-gray-400 py-2">Sin cuentas Meta conectadas</p>'}
            </div>
            <div class="space-y-2 pt-1">
                <div class="flex gap-2">
                    <button onclick="BrandsView.connectBM('${b.id}', '${b.name}')"
                            class="flex-1 text-xs font-bold py-2 px-3 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-all flex items-center justify-center gap-1">
                        <i class="fas fa-building text-[10px]"></i> Conectar vía BM
                    </button>
                    <button onclick="BrandsView.connectOAuth('${b.id}', '', '')"
                            class="flex-1 text-xs font-bold py-2 px-3 rounded-xl bg-[#1877F2] text-white hover:bg-blue-800 transition-all flex items-center justify-center gap-1">
                        <i class="fab fa-facebook text-[10px]"></i> OAuth
                    </button>
                </div>
                ${metaConnected ? `
                <button onclick="BrandsView.syncBrand('${b.id}', this)"
                        class="w-full text-xs font-bold py-2 px-3 rounded-xl bg-green-50 text-green-700 hover:bg-green-100 transition-all flex items-center justify-center gap-1">
                    <i class="fas fa-sync-alt text-[10px]"></i> Sincronizar ahora
                </button>` : ''}
            </div>
        </div>`;
    }

    static filterAgency(agency) {
        window._currentAgencyFilter = agency;
        document.querySelectorAll('.agency-tab').forEach(t => {
            t.classList.remove('bg-blue-600', 'text-white', 'shadow');
            t.classList.add('bg-gray-100', 'text-gray-600');
        });
        const activeId = agency === 'all' ? 'tab-all' : agency === 'FOBO' ? 'tab-fobo' : 'tab-sofopo';
        const active = document.getElementById(activeId);
        if (active) {
            active.classList.remove('bg-gray-100', 'text-gray-600');
            active.classList.add('bg-blue-600', 'text-white', 'shadow');
        }
        document.querySelectorAll('[data-brand-card]').forEach(card => {
            card.style.display = (agency === 'all' || card.dataset.agency === agency) ? '' : 'none';
        });
    }

    static async disconnect(accountId, brandSlug) {
        if (!confirm('¿Desconectar esta cuenta Meta?')) return;
        try {
            const res = await fetch(`/meta/accounts/${accountId}`, { method: 'DELETE' });
            if (!res.ok) throw new Error((await res.json()).error);
            BrandsView.toast('Cuenta desconectada', 'gray');
            await BrandsView.loadBrands();
            if (window._currentAgencyFilter) BrandsView.filterAgency(window._currentAgencyFilter);
        } catch (e) {
            BrandsView.toast(`❌ ${e.message}`, 'red');
        }
    }

    static async syncBrand(brandId, btn) {
        const today = new Date().toISOString().slice(0, 10);
        const start = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin text-[10px]"></i> Syncing...';
        try {
            const res  = await fetch(`/meta/sync?brandId=${brandId}&start=${start}&end=${today}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            BrandsView.toast(`✅ Sync OK — ${data.summary?.ads_records ?? 0} ads, ${data.summary?.posts ?? 0} posts`, 'green');
        } catch (e) {
            BrandsView.toast(`❌ ${e.message}`, 'red');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-sync-alt text-[10px]"></i> Sincronizar ahora';
        }
    }

    // ── BM ────────────────────────────────────────────────────────────

    static async connectBM(brandId, brandName) {
        BrandsView.toast('Cargando páginas del Business Manager...', 'gray');
        try {
            const [pagesRes, adsRes] = await Promise.all([
                fetch('/meta/bm/pages'),
                fetch('/meta/bm/adaccounts'),
            ]);
            const pagesData = await pagesRes.json();
            const adsData   = await adsRes.json();
            if (!pagesRes.ok) throw new Error(pagesData.error);
            BrandsView.openBmPicker(brandId, brandName, pagesData.pages || [], adsData.accounts || []);
        } catch (e) {
            BrandsView.toast(`❌ ${e.message}`, 'red');
        }
    }

    static openBmPicker(brandId, brandName, pages, adAccounts) {
        document.getElementById('pagePickerModal')?.remove();
        const modal = document.createElement('div');
        modal.id = 'pagePickerModal';
        modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm';
        modal.innerHTML = `
            <div class="bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 overflow-hidden max-h-[90vh] flex flex-col">
                <div class="px-6 py-5 border-b border-gray-100 flex-shrink-0">
                    <span class="text-xs font-bold bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">Business Manager</span>
                    <h2 class="text-base font-bold text-gray-900 mt-2">Selecciona la página de <span class="text-blue-600">${brandName}</span></h2>
                    <p class="text-xs text-gray-400 mt-1">Páginas disponibles en tu Business Manager.</p>
                </div>
                <div class="overflow-y-auto flex-1 px-6 py-4 space-y-2">
                    ${pages.map(p => `
                    <label class="flex items-center gap-3 p-3 rounded-xl border border-gray-100 hover:bg-blue-50 hover:border-blue-200 cursor-pointer transition-all">
                        <input type="radio" name="bmPage" value="${p.id}"
                               data-name="${p.name}" data-ig-id="${p.ig_account_id || ''}" data-ig-user="${p.ig_username || ''}"
                               class="w-4 h-4 text-blue-600">
                        <div class="flex-1 min-w-0">
                            <div class="text-sm font-semibold text-gray-800">${p.name}</div>
                            ${p.ig_username ? `<div class="text-xs text-pink-500"><i class="fab fa-instagram"></i> @${p.ig_username}</div>` : ''}
                            <div class="text-[10px] text-gray-400 font-mono">${p.id}</div>
                        </div>
                    </label>`).join('')}
                </div>
                <div class="px-6 py-4 border-t border-gray-100 space-y-3 flex-shrink-0 bg-gray-50">
                    <div class="space-y-1">
                        <label class="text-[10px] font-bold text-gray-400 uppercase">Cuenta publicitaria (opcional)</label>
                        <select id="bmAdAccount" class="w-full px-3 py-2 border rounded-xl text-sm bg-white">
                            <option value="">Sin cuenta publicitaria</option>
                            ${adAccounts.map(a => `<option value="${a.id}">${a.name} (${a.id})</option>`).join('')}
                        </select>
                    </div>
                    <div class="flex items-center justify-between gap-3">
                        <button onclick="BrandsView.closePagePicker()" class="text-sm text-gray-500 hover:text-gray-700 font-semibold">Cancelar</button>
                        <button id="btnConfirmBm" onclick="BrandsView.confirmBmAssign('${brandId}')"
                                class="px-5 py-2 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition-all disabled:opacity-40"
                                disabled>
                            Asignar página
                        </button>
                    </div>
                </div>
            </div>`;
        document.body.appendChild(modal);
        modal.querySelectorAll('input[name="bmPage"]').forEach(r => {
            r.addEventListener('change', () => {
                document.getElementById('btnConfirmBm').disabled = false;
            });
        });
    }

    static async confirmBmAssign(brandId) {
        const selected = document.querySelector('input[name="bmPage"]:checked');
        if (!selected) return;
        const adAccountId = document.getElementById('bmAdAccount').value || undefined;
        const btn = document.getElementById('btnConfirmBm');
        btn.disabled = true;
        btn.textContent = 'Asignando...';
        try {
            const res = await fetch('/meta/bm/assign', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    brandId,
                    pageId:      selected.value,
                    pageName:    selected.dataset.name,
                    igAccountId: selected.dataset.igId   || undefined,
                    igUsername:  selected.dataset.igUser || undefined,
                    adAccountId,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            BrandsView.closePagePicker();
            BrandsView.toast('✅ Página asignada desde el Business Manager', 'green');
            await BrandsView.loadBrands();
            if (window._currentAgencyFilter) BrandsView.filterAgency(window._currentAgencyFilter);
        } catch (e) {
            BrandsView.toast(`❌ ${e.message}`, 'red');
            btn.disabled = false;
            btn.textContent = 'Asignar página';
        }
    }

    // ── OAUTH POPUP ───────────────────────────────────────────────────

    static connectOAuth(brandId, _brandSlug, _brandName) {
        const SCOPES = 'pages_show_list,pages_read_engagement,pages_read_user_content,pages_manage_metadata,read_insights,instagram_basic,instagram_manage_insights,ads_read,business_management';

        if (typeof FB === 'undefined') {
            BrandsView.toast('❌ SDK de Facebook no cargado. Recarga la página.', 'red');
            return;
        }

        const handleToken = async (accessToken) => {
            BrandsView.toast('Procesando credenciales...', 'gray');
            try {
                const res = await fetch('/meta/auth/sdk-token', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ accessToken, brandId }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error);
                await BrandsView.loadBrands();
                BrandsView.toast(`✅ Meta conectado: ${data.pages || 0} páginas · ${data.adAccounts || 0} cuentas publicitarias`, 'green');
            } catch (e) {
                BrandsView.toast(`❌ ${e.message}`, 'red');
            }
        };

        // Verificar estado actual antes de abrir popup (patrón oficial Meta)
        FB.getLoginStatus(function(statusResponse) {
            if (statusResponse.status === 'connected') {
                // Ya autorizado → usar token existente sin popup
                handleToken(statusResponse.authResponse.accessToken);
            } else {
                // not_authorized o unknown → abrir login
                FB.login(function(loginResponse) {
                    if (loginResponse.status === 'connected' && loginResponse.authResponse) {
                        handleToken(loginResponse.authResponse.accessToken);
                    } else if (loginResponse.status === 'not_authorized') {
                        BrandsView.toast('❌ Debes autorizar los permisos de Facebook para continuar.', 'red');
                    } else {
                        BrandsView.toast('Inicio de sesión cancelado.', 'gray');
                    }
                }, { scope: SCOPES, return_scopes: true });
            }
        });
    }

    // ── PAGE PICKER (OAuth) ───────────────────────────────────────────

    static async openPagePicker(sessionId, brandId) {
        try {
            const res  = await fetch(`/meta/pages/pending?session=${sessionId}`);
            const data = await res.json();
            if (!res.ok) { BrandsView.toast(`❌ ${data.error}`, 'red'); return; }
            const brand     = (window._brandsData || []).find(b => b.id === brandId || b.slug === brandId);
            const brandName = brand ? brand.name : brandId;
            document.getElementById('pagePickerModal')?.remove();
            const modal = document.createElement('div');
            modal.id = 'pagePickerModal';
            modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm';
            modal.innerHTML = `
                <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden">
                    <div class="px-6 py-5 border-b border-gray-100">
                        <h2 class="text-base font-bold text-gray-900">Selecciona las páginas de <span class="text-blue-600">${brandName}</span></h2>
                        <p class="text-xs text-gray-400 mt-1">Selecciona solo las que pertenecen a esta marca.</p>
                    </div>
                    <div class="px-6 py-4 max-h-80 overflow-y-auto space-y-2">
                        ${data.pages.map(p => `
                        <label class="flex items-center gap-3 p-3 rounded-xl border border-gray-100 hover:bg-blue-50 hover:border-blue-200 cursor-pointer transition-all">
                            <input type="checkbox" value="${p.id}" class="w-4 h-4 text-blue-600 rounded page-picker-check">
                            <div class="flex-1 min-w-0">
                                <div class="text-sm font-semibold text-gray-800">${p.name}</div>
                                ${p.ig_username ? `<div class="text-xs text-pink-500"><i class="fab fa-instagram"></i> @${p.ig_username}</div>` : ''}
                                <div class="text-[10px] text-gray-400 font-mono">${p.id}</div>
                            </div>
                        </label>`).join('')}
                    </div>
                    <div class="px-6 py-4 border-t border-gray-100 flex items-center justify-between gap-3 bg-gray-50">
                        <button onclick="BrandsView.closePagePicker()" class="text-sm text-gray-500 hover:text-gray-700 font-semibold">Cancelar</button>
                        <div class="flex items-center gap-3">
                            <span class="text-xs text-gray-400" id="pagePickerCount">0 seleccionadas</span>
                            <button id="btnConfirmPages" onclick="BrandsView.confirmPages('${sessionId}')"
                                    class="px-5 py-2 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition-all disabled:opacity-40"
                                    disabled>
                                Confirmar
                            </button>
                        </div>
                    </div>
                </div>`;
            document.body.appendChild(modal);
            modal.querySelectorAll('.page-picker-check').forEach(cb => {
                cb.addEventListener('change', () => {
                    const count = modal.querySelectorAll('.page-picker-check:checked').length;
                    document.getElementById('pagePickerCount').textContent = `${count} seleccionada${count !== 1 ? 's' : ''}`;
                    document.getElementById('btnConfirmPages').disabled = count === 0;
                });
            });
        } catch (e) {
            BrandsView.toast(`❌ Error cargando páginas: ${e.message}`, 'red');
        }
    }

    static closePagePicker() {
        document.getElementById('pagePickerModal')?.remove();
    }

    static async confirmPages(sessionId) {
        const checked = [...document.querySelectorAll('.page-picker-check:checked')].map(cb => cb.value);
        if (!checked.length) return;
        const btn = document.getElementById('btnConfirmPages');
        btn.disabled = true;
        btn.textContent = 'Guardando...';
        try {
            const res = await fetch('/meta/pages/confirm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ session: sessionId, pageIds: checked }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            BrandsView.closePagePicker();
            BrandsView.toast(`✅ ${checked.length} página${checked.length !== 1 ? 's' : ''} conectada${checked.length !== 1 ? 's' : ''} correctamente`, 'green');
            await BrandsView.loadBrands();
            if (window._currentAgencyFilter) BrandsView.filterAgency(window._currentAgencyFilter);
        } catch (e) {
            BrandsView.toast(`❌ ${e.message}`, 'red');
            btn.disabled = false;
            btn.textContent = 'Confirmar';
        }
    }

    // ── TOAST ─────────────────────────────────────────────────────────

    static toast(msg, color) {
        const map = { green: 'bg-green-500', red: 'bg-red-500', gray: 'bg-gray-600' };
        const el  = document.getElementById('brandsToast');
        if (!el) return;
        el.textContent = msg;
        el.className = `fixed top-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold text-white ${map[color] || 'bg-gray-600'}`;
        el.classList.remove('hidden');
        setTimeout(() => el.classList.add('hidden'), 4000);
    }
}

window.BrandsView = BrandsView;
