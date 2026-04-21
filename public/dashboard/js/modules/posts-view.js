export const PostsView = {
    render: async () => `
        <div class="space-y-8">
            <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-wrap gap-4 items-end">
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Empresa</label>
                    <select id="clientFilter" class="block w-48 px-3 py-2 border rounded-lg text-sm bg-white font-bold text-blue-600"></select>
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Fecha Publicación</label>
                    <div class="flex gap-2">
                        <input type="date" id="postStartDate" class="px-3 py-2 border rounded-lg text-sm bg-gray-50">
                        <input type="date" id="postEndDate" class="px-3 py-2 border rounded-lg text-sm bg-gray-50">
                    </div>
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Fuente</label>
                    <select id="postSource" class="block w-40 px-3 py-2 border rounded-lg text-sm bg-gray-50">
                        <option value="all">Ver todo</option>
                        <option value="facebook">Facebook</option>
                        <option value="instagram">Instagram</option>
                    </select>
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Categoría</label>
                    <select id="postCategory" class="block w-40 px-3 py-2 border rounded-lg text-sm bg-gray-50">
                        <option value="all">Todas</option>
                        <option value="promocion">Promociones</option>
                        <option value="educativo">Educativo</option>
                        <option value="lifestyle">Lifestyle</option>
                    </select>
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Estado</label>
                    <select id="postStatus" class="block w-40 px-3 py-2 border rounded-lg text-sm bg-gray-50">
                        <option value="all">Ver todo</option>
                        <option value="published">Publicado</option>
                        <option value="sponsored">Patrocinada</option>
                        <option value="unpublished">No publicado</option>
                    </select>
                </div>
                <div class="flex-1 text-right">
                    <div id="postsCount" class="text-xl font-bold text-gray-800">0 publicaciones</div>
                </div>
            </div>

            <div id="postsGrid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"></div>
        </div>
    `,
    afterRender: async () => {
        const now = new Date();
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(now.getDate() - 30);
        
        document.getElementById('postStartDate').value = thirtyDaysAgo.toISOString().split('T')[0];
        document.getElementById('postEndDate').value = now.toISOString().split('T')[0];

        // Load clients first then posts
        await window.app.loadClients();
        window.app.loadPosts();
        
        ['clientFilter', 'postStartDate', 'postEndDate', 'postSource', 'postCategory', 'postStatus'].forEach(id => {
            document.getElementById(id).addEventListener('change', () => window.app.loadPosts());
        });
    }
};
