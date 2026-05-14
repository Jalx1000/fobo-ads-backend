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

    static async fetchMetaMetricBrands(params = {}) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/meta-metrics/brands${query ? `?${query}` : ''}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchMetaMetricsReport(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/meta-metrics/report?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchMetaMetricsGeo(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/meta-metrics/geo?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchMetaMetricsDevices(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/meta-metrics/devices?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async syncMetaMetrics(params) {
        const res = await fetch('/meta-metrics/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(params),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
        return data;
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

    static async fetchTiktokBusinessAccounts() {
        const res = await fetch('/tiktok-business/accounts');
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async syncTiktokBusiness(params) {
        const res = await fetch('/tiktok-business-metrics/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(params),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
        return data;
    }

    static async fetchTiktokBusinessMetrics(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/tiktok-business-metrics?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchTiktokBusinessSummary(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/tiktok-business-metrics/summary?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchTiktokBusinessDaily(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/tiktok-business-metrics/daily?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchTiktokBusinessCampaigns(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/tiktok-business-metrics/campaigns?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchTiktokProfile(openId) {
        const res = await fetch(`/tiktok/profile?open_id=${openId}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            const e = new Error(err.error || `Error ${res.status}`);
            e.status = res.status;
            throw e;
        }
        return res.json();
    }

    static async fetchTiktokVideos(openId, cursor = null) {
        let url = `/tiktok/videos?open_id=${openId}`;
        if (cursor) url += `&cursor=${cursor}`;

        const res = await fetch(url);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            const e = new Error(err.error || `Error ${res.status}`);
            e.status = res.status;
            throw e;
        }
        return res.json();
    }

    static async revokeTiktokAccount(openId) {
        const res = await fetch('/tiktok/auth/revoke', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ open_id: openId }),
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async refreshTiktokAccount(openId) {
        const res = await fetch('/tiktok/auth/refresh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ open_id: openId }),
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchGoogleAccounts(client) {
        const query = client ? `?client=${encodeURIComponent(client)}` : '';
        const res = await fetch(`/google/accounts${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchGoogleMetrics(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/metrics?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async revokeGoogleAccount(googleUserId) {
        const res = await fetch('/google/auth/revoke', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ google_user_id: googleUserId }),
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async updateGoogleProperty(googleUserId, propertyId) {
        const res = await fetch('/google/auth/property', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ google_user_id: googleUserId, property_id: propertyId }),
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchGeoMetrics(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/metrics/geo?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchDeviceMetrics(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/metrics/devices?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchGoogleGeoMetrics(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/google-metrics/geo?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchGoogleDeviceMetrics(params) {
        const query = new URLSearchParams(params).toString();
        const res = await fetch(`/google-metrics/devices?${query}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchReport(brandId, period) {
        const res = await fetch(`/reports/${encodeURIComponent(brandId)}?period=${period}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async fetchReportGoals(brandId, period) {
        const res = await fetch(`/reports/${encodeURIComponent(brandId)}/goals?period=${period}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        return res.json();
    }

    static async saveReportGoals(brandId, period, data) {
        const res = await fetch(`/reports/${encodeURIComponent(brandId)}/goals`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ period, ...data }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || `Error ${res.status}`);
        return json;
    }

    static async analyzeReport(brandId, period) {
        const res = await fetch(`/reports/${encodeURIComponent(brandId)}/analyze?period=${period}`, {
            method: 'POST',
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || `Error ${res.status}`);
        return json;
    }
}
