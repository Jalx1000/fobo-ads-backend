export const AdsView = {
    render: async () => `
        <div class="space-y-8">
            <!-- Dashboard Specific Filters -->
            <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-wrap gap-4 items-end">
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Empresa</label>
                    <select id="clientFilter" class="block w-48 px-3 py-2 border rounded-lg text-sm bg-white font-bold text-blue-600"></select>
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Rango de Fechas</label>
                    <div class="flex gap-2">
                        <input type="date" id="dashStartDate" class="px-3 py-2 border rounded-lg text-sm bg-gray-50">
                        <input type="date" id="dashEndDate" class="px-3 py-2 border rounded-lg text-sm bg-gray-50">
                    </div>
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Plataforma</label>
                    <select id="dashPlatform" class="block w-40 px-3 py-2 border rounded-lg text-sm bg-gray-50">
                        <option value="all">Todas</option>
                        <option value="facebook">Facebook</option>
                        <option value="instagram">Instagram</option>
                    </select>
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Estado Elementos</label>
                    <select id="dashStatus" class="block w-40 px-3 py-2 border rounded-lg text-sm bg-gray-50">
                        <option value="all">Ver todo</option>
                        <option value="active">Activos</option>
                        <option value="paused">Pausados</option>
                    </select>
                </div>
                <div class="space-y-1">
                    <label class="text-[10px] uppercase font-bold text-gray-400">Prioridad</label>
                    <select id="dashPriority" class="block w-32 px-3 py-2 border rounded-lg text-sm bg-gray-50">
                        <option value="all">Todas</option>
                        <option value="high">Alta</option>
                        <option value="medium">Media</option>
                        <option value="low">Baja</option>
                    </select>
                </div>
            </div>

            <!-- Stats Grid -->
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div class="card">
                    <div class="stat-label">Inversión Total</div>
                    <div class="stat-value" id="totalSpend">$0.00</div>
                </div>
                <div class="card">
                    <div class="stat-label">Conversiones</div>
                    <div class="stat-value" id="totalConversions">0</div>
                </div>
                <div class="card">
                    <div class="stat-label">Costo por Result</div>
                    <div class="stat-value" id="cpr">$0.00</div>
                </div>
                <div class="card">
                    <div class="stat-label">Seguidores / Fans</div>
                    <div class="stat-value" id="totalFollowers">0</div>
                    <div class="text-xs text-green-500 mt-2" id="newFollowers">+0 nuevos</div>
                </div>
            </div>

            <!-- Charts Section -->
            <div class="grid grid-cols-1 lg:grid-cols-1 gap-8">
                <div class="card">
                    <h3 class="text-lg font-semibold mb-4 text-gray-700">Gasto vs Conversiones</h3>
                    <canvas id="mainChart" height="80"></canvas>
                </div>
                <div class="card">
                    <h3 class="text-lg font-semibold mb-4 text-gray-700">Crecimiento de Comunidad</h3>
                    <canvas id="organicChart" height="250"></canvas>
                </div>
            </div>

            <!-- Details Table -->
            <div class="card overflow-hidden">
                <h3 class="text-lg font-semibold mb-6">Detalle de Campañas</h3>
                <div class="overflow-x-auto">
                    <table class="w-full text-left">
                        <thead>
                            <tr class="text-xs text-gray-400 uppercase tracking-wider border-b">
                                <th class="pb-3 font-bold">Anuncio</th>
                                <th class="pb-3 text-right font-bold">Inversión</th>
                                <th class="pb-3 text-right font-bold">Impresiones</th>
                                <th class="pb-3 text-right font-bold">Clics</th>
                                <th class="pb-3 text-right font-bold">Leads</th>
                                <th class="pb-3 text-right font-bold">CPL</th>
                            </tr>
                        </thead>
                        <tbody id="metricsTableBody" class="divide-y divide-gray-100"></tbody>
                    </table>
                </div>
            </div>
        </div>
    `,
    afterRender: async () => {
        const now = new Date();
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(now.getDate() - 30);
        
        document.getElementById('dashStartDate').value = thirtyDaysAgo.toISOString().split('T')[0];
        document.getElementById('dashEndDate').value = now.toISOString().split('T')[0];

        // Load clients first then dashboard
        await window.app.loadClients();
        window.app.loadDashboard();
        
        // Bind events
        ['clientFilter', 'dashStartDate', 'dashEndDate', 'dashPlatform', 'dashStatus', 'dashPriority'].forEach(id => {
            document.getElementById(id).addEventListener('change', () => window.app.loadDashboard());
        });
    }
};
