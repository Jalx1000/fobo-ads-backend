import { ApiService } from './api.js';

export const TiktokView = {
    render: async () => `
        <div class="space-y-8">
            <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-wrap gap-4 items-end justify-between">
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Seleccionar Cuenta</label>
                    <select id="tiktokAccountSelector" class="block w-64 px-3 py-2 border rounded-lg text-sm bg-white font-bold text-blue-600">
                        <option value="">Cargando cuentas...</option>
                    </select>
                </div>
                <div class="flex gap-3">
                    <button id="tkRevokeBtn" class="hidden bg-white border border-red-200 text-red-600 px-4 py-2 rounded-lg font-bold hover:bg-red-50 transition text-sm">
                        <i class="fas fa-unlink mr-1"></i> Desvincular
                    </button>
                    <a href="/tiktok/auth" class="bg-black text-white px-6 py-2 rounded-lg font-bold hover:bg-gray-800 transition flex items-center gap-2">
                        <i class="fab fa-tiktok"></i>
                        Conectar Nueva Cuenta
                    </a>
                </div>
            </div>

            <div id="tkBanner" class="hidden rounded-lg px-4 py-3 text-sm font-medium"></div>

            <div id="tkReauthNotice" class="hidden bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-lg text-sm">
                <i class="fas fa-exclamation-triangle mr-2"></i>
                La sesión con TikTok expiró o fue revocada.
                <a href="/tiktok/auth" class="font-bold underline">Volvé a conectar la cuenta</a>.
            </div>

            <!-- Profile Info Section -->
            <div id="tiktokProfileContent" class="hidden animate-fade-in space-y-8">
                <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <!-- User Card -->
                    <div class="card bg-white p-8 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center text-center">
                        <div class="w-32 h-32 rounded-full overflow-hidden border-4 border-blue-50 mb-4 shadow-inner">
                            <img id="tkAvatar" src="" class="w-full h-full object-cover" alt="Avatar">
                        </div>
                        <h2 id="tkDisplayName" class="text-2xl font-black text-gray-800 mb-1"></h2>
                        <p id="tkBio" class="text-sm text-gray-500 mb-6 px-4 italic"></p>
                        <div class="flex gap-3 w-full">
                            <a id="tkDeepLink" href="#" target="_blank" class="flex-1 bg-gray-50 text-gray-700 py-2 rounded-lg text-xs font-bold hover:bg-gray-100 transition">
                                Ver Perfil <i class="fas fa-external-link-alt ml-1"></i>
                            </a>
                        </div>
                    </div>

                    <!-- Stats Grid -->
                    <div class="lg:col-span-2 grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div class="card bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                            <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">Seguidores</div>
                            <div id="tkFollowers" class="text-2xl font-black text-blue-600">0</div>
                        </div>
                        <div class="card bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                            <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">Siguiendo</div>
                            <div id="tkFollowing" class="text-2xl font-black text-gray-800">0</div>
                        </div>
                        <div class="card bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                            <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">Likes Totales</div>
                            <div id="tkLikes" class="text-2xl font-black text-pink-500">0</div>
                        </div>
                        <div class="card bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                            <div class="text-[10px] uppercase font-bold text-gray-400 mb-1">Videos</div>
                            <div id="tkVideos" class="text-2xl font-black text-gray-800">0</div>
                        </div>
                        <div class="card lg:col-span-4 bg-blue-50 p-6 rounded-xl border border-blue-100 flex items-center justify-between">
                            <div class="flex items-center gap-4">
                                <div class="w-12 h-12 bg-white rounded-full flex items-center justify-center text-blue-600 shadow-sm">
                                    <i class="fas fa-id-card text-xl"></i>
                                </div>
                                <div>
                                    <div class="text-[10px] uppercase font-bold text-blue-400">Open ID de TikTok</div>
                                    <div id="tkOpenId" class="text-sm font-mono font-bold text-blue-800"></div>
                                </div>
                            </div>
                            <div id="tkVerified" class="hidden bg-blue-600 text-white px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                                Verificado
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Videos Section -->
                <div class="space-y-4">
                    <div class="flex items-center justify-between">
                        <h3 class="text-xl font-black text-gray-800">Últimos Videos</h3>
                        <div class="text-xs font-bold text-gray-400 uppercase tracking-widest" id="tkVideoCountLabel">0 videos cargados</div>
                    </div>
                    
                    <div id="tkVideosGrid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <!-- Videos will be injected here -->
                    </div>

                    <div id="tkLoadMoreContainer" class="hidden flex justify-center pt-8">
                        <button id="tkLoadMoreBtn" class="bg-white border-2 border-gray-100 text-gray-600 px-8 py-3 rounded-xl font-bold hover:bg-gray-50 transition shadow-sm">
                            Cargar más videos
                        </button>
                    </div>
                </div>
            </div>

            <!-- Empty State -->
            <div id="tiktokEmptyState" class="flex flex-col items-center justify-center py-20 text-center">
                <div class="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center text-gray-400 mb-4">
                    <i class="fab fa-tiktok text-4xl"></i>
                </div>
                <h3 class="text-lg font-bold text-gray-700">No hay cuenta seleccionada</h3>
                <p class="text-sm text-gray-400 max-w-xs">Selecciona una cuenta vinculada para ver su información detallada o conecta una nueva.</p>
            </div>

            <!-- Loading State -->
            <div id="tiktokLoadingState" class="hidden flex flex-col items-center justify-center py-20 text-center">
                <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
                <p class="text-sm text-gray-400">Obteniendo información de TikTok...</p>
            </div>
        </div>
    `,
    afterRender: async () => {
        const selector = document.getElementById('tiktokAccountSelector');
        const emptyState = document.getElementById('tiktokEmptyState');
        const loadingState = document.getElementById('tiktokLoadingState');
        const content = document.getElementById('tiktokProfileContent');
        const videosGrid = document.getElementById('tkVideosGrid');
        const loadMoreBtn = document.getElementById('tkLoadMoreBtn');
        const loadMoreContainer = document.getElementById('tkLoadMoreContainer');
        const revokeBtn = document.getElementById('tkRevokeBtn');
        const banner = document.getElementById('tkBanner');
        const reauthNotice = document.getElementById('tkReauthNotice');

        let currentCursor = null;
        let currentOpenId = null;

        const showBanner = (text, kind = 'success') => {
            const styles = {
                success: 'bg-green-50 border border-green-200 text-green-700',
                error: 'bg-red-50 border border-red-200 text-red-700',
            };
            banner.className = `rounded-lg px-4 py-3 text-sm font-medium ${styles[kind] || styles.success}`;
            banner.innerText = text;
            banner.classList.remove('hidden');
            setTimeout(() => banner.classList.add('hidden'), 5000);
        };

        const params = new URLSearchParams(window.location.search);
        if (params.get('connected')) {
            showBanner('Cuenta de TikTok vinculada correctamente.', 'success');
            history.replaceState({}, '', '/tiktok');
        } else if (params.get('error')) {
            showBanner(`Error vinculando TikTok: ${params.get('error')}`, 'error');
            history.replaceState({}, '', '/tiktok');
        }

        const loadAccounts = async () => {
            try {
                const accounts = await ApiService.fetchTiktokClients();
                if (accounts.length === 0) {
                    selector.innerHTML = '<option value="">Sin cuentas vinculadas</option>';
                    revokeBtn.classList.add('hidden');
                    emptyState.classList.remove('hidden');
                    return;
                }

                selector.innerHTML = accounts.map(acc =>
                    `<option value="${acc.open_id}">${acc.display_name || acc.open_id}</option>`
                ).join('');

                if (accounts[0]) {
                    loadProfile(accounts[0].open_id);
                }
            } catch (err) {
                console.error('Error loading tiktok accounts:', err);
                selector.innerHTML = '<option value="">Error al cargar</option>';
                revokeBtn.classList.add('hidden');
            }
        };

        const loadProfile = async (openId) => {
            if (!openId) {
                revokeBtn.classList.add('hidden');
                return;
            }
            currentOpenId = openId;
            currentCursor = null;
            videosGrid.innerHTML = '';
            reauthNotice.classList.add('hidden');
            revokeBtn.classList.remove('hidden');

            emptyState.classList.add('hidden');
            content.classList.add('hidden');
            loadingState.classList.remove('hidden');

            try {
                const p = await ApiService.fetchTiktokProfile(openId);
                
                document.getElementById('tkAvatar').src = p.avatar_url || 'https://via.placeholder.com/150';
                document.getElementById('tkDisplayName').innerText = p.display_name || 'Sin nombre';
                document.getElementById('tkBio').innerText = p.bio_description || 'Sin biografía';
                document.getElementById('tkFollowers').innerText = (p.follower_count || 0).toLocaleString();
                document.getElementById('tkFollowing').innerText = (p.following_count || 0).toLocaleString();
                document.getElementById('tkLikes').innerText = (p.likes_count || 0).toLocaleString();
                document.getElementById('tkVideos').innerText = (p.video_count || 0).toLocaleString();
                document.getElementById('tkOpenId').innerText = p.open_id;
                document.getElementById('tkDeepLink').href = p.profile_deep_link || '#';
                
                const verifiedTag = document.getElementById('tkVerified');
                if (p.is_verified) verifiedTag.classList.remove('hidden');
                else verifiedTag.classList.add('hidden');

                await loadVideos(openId);

                loadingState.classList.add('hidden');
                content.classList.remove('hidden');
            } catch (err) {
                console.error('Error loading tiktok profile:', err);
                loadingState.classList.add('hidden');
                if (err && (err.status === 401 || /reauthor/i.test(err.message || ''))) {
                    reauthNotice.classList.remove('hidden');
                    emptyState.classList.add('hidden');
                } else {
                    emptyState.classList.remove('hidden');
                }
            }
        };

        const loadVideos = async (openId, cursor = null) => {
            try {
                const data = await ApiService.fetchTiktokVideos(openId, cursor);
                const videos = data.videos || [];
                
                if (videos.length > 0) {
                    renderVideos(videos);
                }

                currentCursor = data.cursor;
                if (data.has_more) {
                    loadMoreContainer.classList.remove('hidden');
                } else {
                    loadMoreContainer.classList.add('hidden');
                }

                document.getElementById('tkVideoCountLabel').innerText = `${videosGrid.children.length} videos cargados`;
            } catch (err) {
                console.error('Error loading tiktok videos:', err);
            }
        };

        const renderVideos = (videos) => {
            videos.forEach(v => {
                const date = new Date(v.create_time * 1000).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
                const duration = Math.round(v.duration) + 's';
                const likes = v.like_count || 0;
                const comments = v.comment_count || 0;
                const shares = v.share_count || 0;
                const totalInteractions = likes + comments + shares;

                const videoCard = document.createElement('div');
                videoCard.className = 'card bg-white overflow-hidden rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow flex flex-col';
                videoCard.innerHTML = `
                    <div class="relative aspect-[9/16] bg-black">
                        <img src="${v.cover_image_url}" class="w-full h-full object-cover opacity-90" alt="Video cover">
                        <div class="absolute bottom-3 left-3 right-3 flex justify-between items-center">
                            <span class="bg-black/60 text-white text-[10px] px-2 py-1 rounded backdrop-blur-md font-bold">${duration}</span>
                            <span class="bg-blue-600/80 text-white text-[10px] px-2 py-1 rounded backdrop-blur-md font-bold">${(v.view_count || 0).toLocaleString()} views</span>
                        </div>
                        <a href="${v.share_url}" target="_blank" class="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity bg-black/20">
                            <i class="fas fa-play text-white text-3xl"></i>
                        </a>
                    </div>
                    <div class="p-4 space-y-3 flex-1 flex flex-col">
                        <div class="text-[10px] text-gray-400 font-bold uppercase tracking-wider">${date}</div>
                        <p class="text-xs text-gray-700 line-clamp-3 font-medium flex-1">${v.video_description || 'Sin descripción'}</p>
                        <div class="flex items-center justify-between bg-blue-50 rounded-lg px-3 py-2">
                            <div class="text-[9px] uppercase font-bold text-blue-400 tracking-wider">Interacciones</div>
                            <div class="text-sm font-black text-blue-700">${totalInteractions.toLocaleString()}</div>
                        </div>
                        <div class="grid grid-cols-3 gap-2 pt-3 border-t border-gray-50">
                            <div class="text-center">
                                <div class="text-[9px] text-gray-400 font-bold uppercase"><i class="far fa-heart"></i></div>
                                <div class="text-xs font-black text-gray-800">${likes.toLocaleString()}</div>
                            </div>
                            <div class="text-center">
                                <div class="text-[9px] text-gray-400 font-bold uppercase"><i class="far fa-comment"></i></div>
                                <div class="text-xs font-black text-gray-800">${comments.toLocaleString()}</div>
                            </div>
                            <div class="text-center">
                                <div class="text-[9px] text-gray-400 font-bold uppercase"><i class="fas fa-share"></i></div>
                                <div class="text-xs font-black text-gray-800">${shares.toLocaleString()}</div>
                            </div>
                        </div>
                    </div>
                `;
                videosGrid.appendChild(videoCard);
            });
        };

        loadMoreBtn.addEventListener('click', () => {
            if (currentOpenId && currentCursor) {
                loadVideos(currentOpenId, currentCursor);
            }
        });

        selector.addEventListener('change', (e) => loadProfile(e.target.value));

        revokeBtn.addEventListener('click', async () => {
            if (!currentOpenId) return;
            const name = selector.options[selector.selectedIndex]?.text || currentOpenId;
            if (!confirm(`¿Desvincular la cuenta "${name}"? Tendrás que volver a autorizar para reconectarla.`)) return;

            revokeBtn.disabled = true;
            try {
                await ApiService.revokeTiktokAccount(currentOpenId);
                showBanner('Cuenta desvinculada.', 'success');
                currentOpenId = null;
                content.classList.add('hidden');
                reauthNotice.classList.add('hidden');
                await loadAccounts();
            } catch (err) {
                console.error('Error revoking tiktok account:', err);
                showBanner(`No se pudo desvincular: ${err.message}`, 'error');
            } finally {
                revokeBtn.disabled = false;
            }
        });

        await loadAccounts();
    }
};
