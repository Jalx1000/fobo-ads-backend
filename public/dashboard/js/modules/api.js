export class ApiService {
    static async fetchClients() {
        const res = await fetch('/metrics/clients');
        return res.json();
    }

    static async fetchSummary(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/metrics/summary?${query}`);
        return res.json();
    }

    static async fetchMetrics(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/metrics?${query}`);
        return res.json();
    }

    static async fetchOrganic(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/metrics/organic?${query}`);
        return res.json();
    }

    static async fetchPosts(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/metrics/posts?${query}`);
        return res.json();
    }
}
