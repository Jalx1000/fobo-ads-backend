// Pagination state for posts view
const postsState = { page: 1, hasMore: false, loading: false, total: 0 };

export const PostsView = {
    render: async () => `
        <div class="space-y-8">
            <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-wrap gap-4 items-end">
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Empresa</label>
                    <select id="clientFilter" class="block w-48 px-3 py-2 border rounded-lg text-sm bg-white font-bold text-blue-600"></select>
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Fecha Publicacion</label>
                    <div class="flex gap-2">
                        <input type="date" id="postStartDate" class="px-3 py-2 border rounded-lg text-sm bg-gray-50">
                        <input type="date" id="postEndDate" class="px-3 py-2 border rounded-lg text-sm bg-gray-50">
                    </div>
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Red Social</label>
                    <div class="flex gap-1" id="sourceTabsContainer">
                        <button data-source="all"       class="source-tab active-tab px-3 py-2 rounded-lg text-xs font-bold border transition-colors bg-blue-600 text-white border-blue-600">Todos</button>
                        <button data-source="facebook"  class="source-tab px-3 py-2 rounded-lg text-xs font-bold border transition-colors bg-white text-gray-600 border-gray-200 hover:bg-gray-50"><i class="fab fa-facebook-f mr-1"></i>Facebook</button>
                        <button data-source="instagram" class="source-tab px-3 py-2 rounded-lg text-xs font-bold border transition-colors bg-white text-gray-600 border-gray-200 hover:bg-gray-50"><i class="fab fa-instagram mr-1"></i>Instagram</button>
                    </div>
                </div>
                <div class="flex items-end gap-3 ml-auto">
                    <button id="postsSyncBtn"
                        class="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-bold border-2 border-blue-600 text-blue-600 hover:bg-blue-50 transition-all">
                        <i class="fas fa-sync-alt text-xs" id="postsSyncIcon"></i>
                        Sincronizar
                    </button>
                    <div id="postsCount" class="text-xl font-bold text-gray-800">0 publicaciones</div>
                </div>
            </div>

            <div id="postsGrid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"></div>

            <div id="loadMoreContainer" class="hidden flex justify-center pt-4 pb-8">
                <button id="loadMoreBtn"
                    onclick="PostsView.loadMore()"
                    class="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition-colors shadow-sm">
                    Cargar mas
                </button>
            </div>
        </div>
    `,
    afterRender: async () => {
        const now = new Date();
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(now.getDate() - 30);

        document.getElementById('postStartDate').value = thirtyDaysAgo.toISOString().split('T')[0];
        document.getElementById('postEndDate').value = now.toISOString().split('T')[0];

        await PostsView._loadClients();
        PostsView._resetAndLoad();

        ['clientFilter', 'postStartDate', 'postEndDate'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('change', () => PostsView._resetAndLoad());
        });

        // Sync button
        document.getElementById('postsSyncBtn').addEventListener('click', () => {
            const client = document.getElementById('clientFilter')?.value;
            const start  = document.getElementById('postStartDate')?.value;
            const end    = document.getElementById('postEndDate')?.value;
            PostsView._syncPosts(start, end, client);
        });

        // Source tabs
        document.getElementById('sourceTabsContainer').addEventListener('click', (e) => {
            const btn = e.target.closest('.source-tab');
            if (!btn) return;
            document.querySelectorAll('.source-tab').forEach(b => {
                b.classList.remove('active-tab', 'bg-blue-600', 'text-white', 'border-blue-600');
                b.classList.add('bg-white', 'text-gray-600', 'border-gray-200');
            });
            btn.classList.add('active-tab', 'bg-blue-600', 'text-white', 'border-blue-600');
            btn.classList.remove('bg-white', 'text-gray-600', 'border-gray-200');
            PostsView._resetAndLoad();
        });
    },

    _getActiveSource() {
        const active = document.querySelector('.source-tab.active-tab');
        return active ? active.dataset.source : 'all';
    },

    async _loadClients() {
        const select = document.getElementById('clientFilter');
        if (!select) return;
        try {
            const res = await fetch('/posts/clients');
            const clients = await res.json();
            if (!res.ok) throw new Error(clients.error || 'Error cargando empresas');
            select.innerHTML = '<option value="all">Todas las empresas Meta</option>' +
                clients.map(client => `<option value="${client}">${client}</option>`).join('');
        } catch (error) {
            console.error('Error loading posts clients:', error);
            select.innerHTML = '<option value="">Sin empresas Meta</option>';
        }
    },

    _resetAndLoad() {
        postsState.page = 1;
        postsState.hasMore = false;
        const grid = document.getElementById('postsGrid');
        if (grid) grid.innerHTML = '';
        PostsView._loadPage(false);
    },

    async loadMore() {
        if (postsState.loading || !postsState.hasMore) return;
        postsState.page += 1;
        PostsView._loadPage(true);
    },

    async _loadPage(append) {
        if (postsState.loading) return;
        postsState.loading = true;

        const btn = document.getElementById('loadMoreBtn');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Cargando...';
        }

        const clientSelect = document.getElementById('clientFilter');
        const startInput   = document.getElementById('postStartDate');
        const endInput     = document.getElementById('postEndDate');
        if (!clientSelect || !startInput) { postsState.loading = false; return; }

        if (!clientSelect.value) {
            const grid = document.getElementById('postsGrid');
            if (grid && !append) grid.innerHTML = `<div class="col-span-4 text-center py-16 text-gray-400 text-sm">Selecciona una empresa para ver sus publicaciones</div>`;
            postsState.loading = false;
            if (btn) { btn.disabled = false; btn.innerHTML = 'Cargar mas'; }
            return;
        }

        const source = PostsView._getActiveSource();

        const params = new URLSearchParams({
            client: clientSelect.value,
            start:  startInput.value,
            end:    endInput?.value || '',
            source: source,
            page:   String(postsState.page),
            limit:  '20',
        });

        try {
            const res  = await fetch(`/metrics/posts?${params}`);
            const data = await res.json();

            const posts = data.data ?? data;
            const total = data.total ?? posts.length;
            postsState.hasMore = data.hasMore ?? false;
            postsState.total = total;

            const countEl = document.getElementById('postsCount');
            if (countEl) countEl.innerText = `${total} publicaciones`;

            if (!append && total === 0 && clientSelect.value) {
                PostsView._renderEmptyState(clientSelect.value, startInput.value, endInput?.value || '');
            } else {
                PostsView._renderPosts(posts, append);
            }
            PostsView._updateLoadMore();
        } catch (err) {
            console.error('Error loading posts:', err);
        } finally {
            postsState.loading = false;
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = 'Cargar mas';
            }
        }
    },

    _renderEmptyState(client, start, end) {
        const grid = document.getElementById('postsGrid');
        if (!grid) return;
        grid.innerHTML = `
            <div class="col-span-4 flex flex-col items-center py-20 text-center space-y-4">
                <i class="fas fa-photo-video text-5xl text-gray-200"></i>
                <p class="text-gray-400 font-semibold">No hay publicaciones para este periodo</p>
                <button id="syncPostsBtn" class="bg-blue-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-blue-700 transition">
                    <i class="fas fa-sync-alt mr-2"></i>Sincronizar desde Meta
                </button>
            </div>
        `;
        document.getElementById('syncPostsBtn').addEventListener('click', () => {
            const client = document.getElementById('clientFilter')?.value || '';
            PostsView._syncPosts(start, end, client);
        });
    },

    async _syncPosts(start, end, client) {
        // Disable the main sync button + spin icon (GA4 pattern)
        const mainBtn  = document.getElementById('postsSyncBtn');
        const mainIcon = document.getElementById('postsSyncIcon');
        const emptyBtn = document.getElementById('syncPostsBtn');

        if (!client) {
            PostsView._showToast('Selecciona una empresa primero', 'error');
            return;
        }

        if (mainBtn)  { mainBtn.disabled = true; }
        if (mainIcon) { mainIcon.className = 'fas fa-spinner fa-spin text-xs'; }
        if (emptyBtn) { emptyBtn.disabled = true; emptyBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Sincronizando...'; }

        PostsView._showToast(`Sincronizando publicaciones de ${client}...`, 'info');

        const params = new URLSearchParams();
        if (client !== 'all') params.set('client', client);
        if (start) params.set('start', start);
        if (end)   params.set('end', end);

        try {
            const res  = await fetch(`/posts/sync?${params}`);
            const data = await res.json();

            if (!res.ok) throw new Error(data.error || 'Error al sincronizar');

            PostsView._showToast(`✓ ${data.posts_processed ?? 0} publicaciones sincronizadas`, 'success');
            PostsView._resetAndLoad();
        } catch (err) {
            console.error('Error syncing posts:', err);
            PostsView._showToast(`Error: ${err.message}`, 'error');
        } finally {
            if (mainBtn)  { mainBtn.disabled = false; }
            if (mainIcon) { mainIcon.className = 'fas fa-sync-alt text-xs'; }
        }
    },

    _showToast(message, kind = 'success') {
        const existing = document.getElementById('postsToast');
        if (existing) existing.remove();

        const colors = kind === 'success'
            ? 'bg-green-50 border border-green-200 text-green-700'
            : kind === 'info'
            ? 'bg-blue-50 border border-blue-200 text-blue-700'
            : 'bg-red-50 border border-red-200 text-red-700';

        const toast = document.createElement('div');
        toast.id = 'postsToast';
        toast.className = `fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold ${colors}`;
        toast.innerText = message;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 4000);
    },

    _renderPosts(posts, append) {
        const grid = document.getElementById('postsGrid');
        if (!grid) return;

        if (!append && posts.length === 0) {
            grid.innerHTML = '<div class="col-span-4 text-center py-16 text-gray-400 text-sm">No hay publicaciones para los filtros seleccionados</div>';
            return;
        }

        const html = posts.map(p => {
            const date = new Date(p.published_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
            const likes    = (p.likes    || 0).toLocaleString();
            const comments = (p.comments || 0).toLocaleString();
            const shares   = (p.shares   || 0).toLocaleString();
            const reach    = (p.reach    || 0).toLocaleString();
            const engagements = (p.engagements || 0).toLocaleString();

            const isFacebook  = p.source === 'facebook';
            const isInstagram = p.source === 'instagram';

            const badge = isFacebook
                ? `<span class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#1877F2] text-white text-[10px]"><i class="fab fa-facebook-f"></i></span>`
                : isInstagram
                ? `<span class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gradient-to-br from-purple-500 via-pink-500 to-orange-400 text-white text-[10px]"><i class="fab fa-instagram"></i></span>`
                : `<span class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-400 text-white text-[10px]"><i class="fas fa-globe"></i></span>`;

            const fallbackImg = 'https://via.placeholder.com/300x375?text=Post';
            const imgSrc = p.image_url || fallbackImg;

            return `
                <a href="${p.permalink || '#'}" target="_blank" class="card bg-white overflow-hidden rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow flex flex-col no-underline">
                    <div class="relative aspect-[4/5] bg-gray-100">
                        <img src="${imgSrc}" class="w-full h-full object-cover" onerror="this.src='${fallbackImg}'" alt="Post">
                        <div class="absolute top-2 left-2">${badge}</div>
                        <div class="absolute top-2 right-2 bg-black/50 text-white text-[9px] px-2 py-0.5 rounded backdrop-blur-sm font-bold">${date}</div>
                    </div>
                    <div class="p-4 space-y-3 flex-1 flex flex-col">
                        <p class="text-xs text-gray-700 line-clamp-3 font-medium flex-1">${p.content || p.title || ''}</p>
                        <div class="flex items-center justify-between bg-blue-50 rounded-lg px-3 py-2">
                            <div class="text-[9px] uppercase font-bold text-blue-400 tracking-wider">Interacciones</div>
                            <div class="text-sm font-black text-blue-700">${engagements}</div>
                        </div>
                        <div class="grid grid-cols-4 gap-1 pt-3 border-t border-gray-50">
                            <div class="text-center">
                                <div class="text-[9px] text-gray-400 font-bold"><i class="far fa-heart"></i></div>
                                <div class="text-xs font-black text-gray-800">${likes}</div>
                            </div>
                            <div class="text-center">
                                <div class="text-[9px] text-gray-400 font-bold"><i class="far fa-comment"></i></div>
                                <div class="text-xs font-black text-gray-800">${comments}</div>
                            </div>
                            <div class="text-center">
                                <div class="text-[9px] text-gray-400 font-bold"><i class="fas fa-share"></i></div>
                                <div class="text-xs font-black text-gray-800">${shares}</div>
                            </div>
                            <div class="text-center">
                                <div class="text-[9px] text-gray-400 font-bold"><i class="fas fa-users"></i></div>
                                <div class="text-xs font-black text-gray-800">${reach}</div>
                            </div>
                        </div>
                    </div>
                </a>
            `;
        }).join('');

        if (append) {
            grid.insertAdjacentHTML('beforeend', html);
        } else {
            grid.innerHTML = html;
        }
    },

    _updateLoadMore() {
        const container = document.getElementById('loadMoreContainer');
        if (!container) return;
        if (postsState.hasMore) {
            container.classList.remove('hidden');
            container.classList.add('flex');
        } else {
            container.classList.add('hidden');
            container.classList.remove('flex');
        }
    },
};

// Expose globally so inline onclick can reach it
window.PostsView = PostsView;
