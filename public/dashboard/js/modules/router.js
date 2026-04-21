export class Router {
    constructor(routes, containerId) {
        this.routes = routes;
        this.container = document.getElementById(containerId);
        this.currentPath = null;
        
        window.addEventListener('popstate', () => this.handleRoute());
        
        document.addEventListener('click', (e) => {
            if (e.target.matches('[data-link]')) {
                e.preventDefault();
                this.navigateTo(e.target.getAttribute('href'));
            }
        });
    }

    navigateTo(url) {
        history.pushState(null, null, url);
        this.handleRoute();
    }

    async handleRoute() {
        let path = window.location.pathname;
        if (path === '/' || path === '/dashboard' || path === '/dashboard/') path = '/ads';
        
        const route = this.routes[path] || this.routes['/ads'];
        
        if (this.currentPath === path) return;
        this.currentPath = path;

        try {
            // Start Transition
            this.container.style.opacity = '0';
            this.container.style.transition = 'opacity 0.2s ease-in-out';
            
            // Wait for fade out
            await new Promise(resolve => setTimeout(resolve, 200));

            // Render new content
            const html = await route.render();
            this.container.innerHTML = html;

            // Execute afterRender logic
            if (route.afterRender) {
                await route.afterRender();
            }
            
            // End Transition
            this.container.style.opacity = '1';
            this.updateActiveLinks(path);

        } catch (error) {
            console.error(`[Router Error] Failed to navigate to ${path}:`, error);
            this.container.innerHTML = `
                <div class="flex flex-col items-center justify-center p-20 text-center">
                    <i class="fas fa-exclamation-triangle text-4xl text-orange-500 mb-4"></i>
                    <h2 class="text-xl font-bold mb-2">Error de Navegación</h2>
                    <p class="text-gray-500 mb-6">Hubo un problema al cargar esta vista.</p>
                    <button onclick="location.reload()" class="bg-blue-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-blue-700 transition">
                        Recargar Página
                    </button>
                </div>
            `;
            this.container.style.opacity = '1';
        }
    }

    updateActiveLinks(path) {
        document.querySelectorAll('[data-link]').forEach(link => {
            if (link.getAttribute('href') === path) {
                link.classList.add('text-blue-600', 'border-b-2', 'border-blue-600');
                link.classList.remove('text-gray-400');
            } else {
                link.classList.remove('text-blue-600', 'border-b-2', 'border-blue-600');
                link.classList.add('text-gray-400');
            }
        });
    }
}
