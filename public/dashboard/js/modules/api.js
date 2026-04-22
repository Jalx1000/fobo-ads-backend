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

    static async fetchTiktokMetrics(params) {
        const query = new URLSearchParams({
            client: params.client,
            start: params.start,
            end: params.end,
        }).toString();
        const res = await fetch(`/tiktok/metrics?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchTiktokClients() {
        const res = await fetch('/tiktok/accounts');
        return res.json();
    }

    static async fetchTiktokProfile(openId) {
        const res = await fetch(`/tiktok/profile?open_id=${openId}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchTiktokVideos(openId, cursor = null) {
        let url = `/tiktok/videos?open_id=${openId}`;
        if (cursor) url += `&cursor=${cursor}`;
        
        const res = await fetch(url);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }
}
