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
                <div class="flex gap-4">
                    <a href="/tiktok/auth" class="bg-black text-white px-6 py-2 rounded-lg font-bold hover:bg-gray-800 transition flex items-center gap-2">
                        <i class="fab fa-tiktok"></i>
                        Conectar Nueva Cuenta
                    </a>
                </div>
            </div>

            <!-- Profile Info Section -->
            <div id="tiktokProfileContent" class="hidden animate-fade-in">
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

        const loadAccounts = async () => {
            try {
                const accounts = await ApiService.fetchTiktokClients();
                if (accounts.length === 0) {
                    selector.innerHTML = '<option value="">Sin cuentas vinculadas</option>';
                    return;
                }

                selector.innerHTML = accounts.map(acc => 
                    `<option value="${acc.open_id}">${acc.name} (@${acc.display_name || acc.open_id})</option>`
                ).join('');
                
                // Cargar la primera cuenta automáticamente
                if (accounts[0]) {
                    loadProfile(accounts[0].open_id);
                }
            } catch (err) {
                console.error('Error loading tiktok accounts:', err);
                selector.innerHTML = '<option value="">Error al cargar</option>';
            }
        };

        const loadProfile = async (openId) => {
            if (!openId) return;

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

                loadingState.classList.add('hidden');
                content.classList.remove('hidden');
            } catch (err) {
                console.error('Error loading tiktok profile:', err);
                emptyState.classList.remove('hidden');
                loadingState.classList.add('hidden');
                alert('Error al obtener datos de TikTok: ' + err.message);
            }
        };

        selector.addEventListener('change', (e) => loadProfile(e.target.value));
        
        await loadAccounts();
    }
};
