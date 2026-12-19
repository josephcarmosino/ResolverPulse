const superagent = require('superagent');
const NextDNSError = require('./errors');

class AnalyticsAPI {
	static async getStatus() {
		try {
			const response = await superagent
				.get(
					`https://api.nextdns.io/profiles/${process.env.NEXTDNS_PROFILE_ID}/analytics/status`,
				)
				.set('X-Api-Key', process.env.NEXTDNS_API_KEY)
				.set('Accept', 'application/json');

			return NextDNSError.validateResponse(response);
		}
		catch (error) {
			NextDNSError.handle(error);
		}
	}

	static async getDomains(status, root) {
		try {
			let url = `https://api.nextdns.io/profiles/${process.env.NEXTDNS_PROFILE_ID}/analytics/domains`;

			const params = [];

			if (status && status !== 'all') {
				params.push(`status=${status}`);
			}

			if (root !== null && root !== undefined) {
				params.push(`root=${root}`);
			}

			if (params.length > 0) {
				url += `?${params.join('&')}`;
			}

			const response = await superagent
				.get(url)
				.set('X-Api-Key', process.env.NEXTDNS_API_KEY)
				.set('Accept', 'application/json');

			return NextDNSError.validateResponse(response);
		}
		catch (error) {
			NextDNSError.handle(error);
		}
	}

	static async getReasons() {
		try {
			const response = await superagent
				.get(
					`https://api.nextdns.io/profiles/${process.env.NEXTDNS_PROFILE_ID}/analytics/reasons`,
				)
				.set('X-Api-Key', process.env.NEXTDNS_API_KEY)
				.set('Accept', 'application/json');

			return NextDNSError.validateResponse(response);
		}
		catch (error) {
			NextDNSError.handle(error);
		}
	}

	static async getDevices() {
		try {
			const data = [];
			let cursor = null;

			do {
				const request = superagent
					.get(
						`https://api.nextdns.io/profiles/${process.env.NEXTDNS_PROFILE_ID}/analytics/devices`,
					)
					.query({ limit: 500 })
					.set('X-Api-Key', process.env.NEXTDNS_API_KEY)
					.set('Accept', 'application/json');

				if (cursor) {
					request.query({ cursor });
				}

				const response = await request;

				const devices = NextDNSError.validateResponse(response);

				data.push(...devices);

				cursor = response.body?.meta?.pagination?.cursor ?? null;
			}
			while (cursor);

			return data;
		}
		catch (error) {
			NextDNSError.handle(error);
		}
	}
	static async getBreakdown(dimension, profile, params = {}, series = false) {
		const allowed = ['status', 'domains', 'reasons', 'devices', 'ips', 'protocols', 'ipVersions', 'encryption', 'queryTypes', 'dnssec', 'destinations'];
		if (!allowed.includes(dimension) || (series && dimension === 'domains')) throw new Error('Invalid analytics breakdown.');
		if (!profile || !/^[a-zA-Z0-9_-]+$/.test(profile)) throw new Error('Invalid profile ID.');
		try {
			const path = `${dimension}${series ? ':series' : ''}`;
			const response = await superagent
				.get(`https://api.nextdns.io/profiles/${profile}/analytics/${path}`)
				.set('X-Api-Key', process.env.NEXTDNS_API_KEY)
				.set('Accept', 'application/json')
				.query(params)
				.timeout({ response: 10000, deadline: 20000 });
			const data = NextDNSError.validateResponse(response);
			return { data, cursor: response.body?.meta?.pagination?.cursor ?? null, series: response.body?.meta?.series ?? null };
		}
		catch (error) {
			NextDNSError.handle(error);
		}
	}

}

module.exports = AnalyticsAPI;