import { ApiService } from './modules/api.js';
import { Router } from './modules/router.js';
import { AdsView } from './modules/ads-view.js';
import { PostsView } from './modules/posts-view.js';
import { TiktokView } from './modules/tiktok-view.js';
import { TiktokAdsView } from './modules/tiktok-ads-view.js';
import { BrandsView } from './modules/brands-view.js';
import { AccountsView } from './modules/accounts-view.js';
import { AnalyticsView } from './modules/analytics-view.js';

class App {
    constructor() {
        this.router = new Router({
            '/ads': AdsView,
            '/publicaciones': PostsView,
            '/tiktok': TiktokView,
            '/tiktok-ads': TiktokAdsView,
            '/marcas': BrandsView,
            '/cuentas': AccountsView,
            '/analytics': AnalyticsView,
        }, 'viewContainer');
        
        this.charts = { main: null, organic: null };
        this.init();
    }

    async init() {
        this.router.handleRoute();
    }

    async loadClients() {
        try {
            const clients = await ApiService.fetchClients();
            const select = document.getElementById('clientFilter');
            if (!select) return;

            const currentVal = select.value;
            select.innerHTML = clients.map(c => `<option value="${c}" ${c === currentVal ? 'selected' : ''}>${c}</option>`).join('');
            if (!select.value && clients.length > 0) select.value = clients[0];
        } catch (err) {
            console.error('Error loading clients:', err);
        }
    }

    async loadDashboard() {
        const clientSelect = document.getElementById('clientFilter');
        const startInput = document.getElementById('dashStartDate');
        if (!clientSelect || !startInput) return;

        const params = {
            client: clientSelect.value,
            start: startInput.value,
            end: document.getElementById('dashEndDate').value,
            platform: document.getElementById('dashPlatform').value
        };

        try {
            const [summary, metrics, organic] = await Promise.all([
                ApiService.fetchSummary(params),
                ApiService.fetchMetrics(params),
                ApiService.fetchOrganic(params)
            ]);

            this.updateStats(summary);
            this.updateOrganicStats(organic);
            this.updateTable(metrics);
            this.renderCharts(metrics, organic);
        } catch (err) {
            console.error('Error loading dashboard:', err);
        }
    }

    updateStats(s) {
        document.getElementById('totalSpend').innerText = `$${(s.spend || 0).toLocaleString(undefined, {minimumFractionDigits: 2})}`;
        document.getElementById('totalConversions').innerText = (s.conversions || 0).toLocaleString();
        document.getElementById('cpr').innerText = `$${(s.cost_per_result || 0).toFixed(2)}`;
    }

    updateOrganicStats(organic) {
        const totalFollowers = document.getElementById('totalFollowers');
        const newFollowers = document.getElementById('newFollowers');
        if (!totalFollowers || !organic || organic.length === 0) return;

        const latest = organic[organic.length - 1];
        const totalNew = organic.reduce((acc, curr) => acc + (curr.new_followers || 0), 0);

        totalFollowers.innerText = (latest.followers_count || 0).toLocaleString();
        newFollowers.innerText = `+${totalNew.toLocaleString()} nuevos`;
    }

    async loadPosts() {
        const clientSelect = document.getElementById('clientFilter');
        const startInput = document.getElementById('postStartDate');
        if (!clientSelect || !startInput) return;

        const params = {
            client: clientSelect.value,
            start: startInput.value,
            end: document.getElementById('postEndDate').value,
            source: document.getElementById('postSource').value
        };

        try {
            const posts = await ApiService.fetchPosts(params);
            document.getElementById('postsCount').innerText = `${posts.length} publicaciones`;
            this.renderPosts(posts);
        } catch (err) {
            console.error('Error loading posts:', err);
        }
    }

    renderPosts(posts) {
        const grid = document.getElementById('postsGrid');
        if (!grid) return;
        
        grid.innerHTML = posts.map(p => {
            const date = new Date(p.published_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
            
            return `
                <a href="${p.permalink || '#'}" target="_blank" class="card flex flex-col gap-4 hover:shadow-lg transition-shadow p-2 bg-white rounded-lg no-underline block">
                    <div class="flex items-center justify-between">
                        <div class="flex items-center gap-2">
                            <div class="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs">
                                <i class="fab fa-${p.source}"></i>
                            </div>
                            <span class="text-xs font-bold text-gray-800">${p.author || 'Sin autor'}</span>
                        </div>
                        <span class="text-[10px] text-gray-400 font-bold uppercase">${date}</span>
                    </div>
                    <p class="text-xs text-gray-600 line-clamp-2 leading-relaxed">${p.content || ''}</p>
                    <div class="aspect-square bg-gray-50 rounded-lg overflow-hidden border">
                        <img src="${p.image_url}" class="w-full h-full object-cover" onerror="this.src='https://via.placeholder.com/300?text=Post'">
                    </div>
                    <div class="grid grid-cols-2 gap-4 pt-2 border-t">
                        <div class="text-center">
                            <div class="text-[9px] text-gray-400 font-bold uppercase">Engagement</div>
                            <div class="text-sm font-bold text-gray-800">${(p.engagements || 0).toLocaleString()}</div>
                        </div>
                        <div class="text-center">
                            <div class="text-[9px] text-gray-400 font-bold uppercase">Vistas</div>
                            <div class="text-sm font-bold text-gray-800">${(p.impressions || 0).toLocaleString()}</div>
                        </div>
                    </div>
                </a>
            `;
        }).join('');
    }

    renderCharts(metrics, organic) {
        if (!metrics || metrics.length === 0) {
            if (this.charts.main) this.charts.main.destroy();
            if (this.charts.organic) this.charts.organic.destroy();
            return;
        }

        const groupedByMonth = {};
        metrics.forEach(m => {
            const month = m.date.substring(0, 7);
            if (!groupedByMonth[month]) {
                groupedByMonth[month] = { spend: 0, conversions: 0 };
            }
            groupedByMonth[month].spend += m.spend;
            groupedByMonth[month].conversions += m.conversions;
        });

        const labels = Object.keys(groupedByMonth).sort();
        const ctx = document.getElementById('mainChart');
        if (ctx) {
            if (this.charts.main) this.charts.main.destroy();
            this.charts.main = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels,
                    datasets: [
                        { label: 'Leads', data: labels.map(l => groupedByMonth[l].conversions), backgroundColor: '#3b82f6', borderRadius: 4 },
                        { label: 'Inversión', data: labels.map(l => groupedByMonth[l].spend), backgroundColor: '#f97316', borderRadius: 4 }
                    ]
                },
                options: { responsive: true, plugins: { legend: { position: 'top' } } }
            });
        }

        const oCtx = document.getElementById('organicChart');
        if (oCtx && organic && organic.length > 0) {
            if (this.charts.organic) this.charts.organic.destroy();
            this.charts.organic = new Chart(oCtx, {
                type: 'line',
                data: {
                    labels: organic.map(o => o.date),
                    datasets: [{ label: 'Seguidores', data: organic.map(o => o.followers_count), borderColor: '#10b981', fill: true, backgroundColor: 'rgba(16, 185, 129, 0.1)' }]
                },
                options: { responsive: true, plugins: { datalabels: { display: false } } }
            });
        }
    }

    updateTable(metrics) {
        const tbody = document.getElementById('metricsTableBody');
        if (!tbody) return;
        tbody.innerHTML = metrics.map(m => `
            <tr class="hover:bg-gray-50 transition-colors">
                <td class="py-4 font-bold text-xs text-gray-700">${m.ad || 'Sin nombre'}</td>
                <td class="text-right text-xs font-mono">$${m.spend.toFixed(2)}</td>
                <td class="text-right text-xs">${m.impressions.toLocaleString()}</td>
                <td class="text-right text-xs">${m.clicks.toLocaleString()}</td>
                <td class="text-right text-xs font-bold text-blue-600">${m.conversions}</td>
                <td class="text-right text-xs font-medium">$${m.cost_per_result.toFixed(2)}</td>
            </tr>
        `).join('');
    }
}

window.app = new App();
window.refreshCurrentView = () => {
    if (window.location.pathname === '/publicaciones') window.app.loadPosts();
    else window.app.loadDashboard();
};
