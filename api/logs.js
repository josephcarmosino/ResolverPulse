const superagent = require('superagent');
const NextDNSError = require('./errors');

class LogsAPI {
	static async list(profile, params = {}) {
		if (!profile || !/^[a-zA-Z0-9_-]+$/.test(profile)) {throw new Error('Invalid profile ID.');}
		try {
			const response = await superagent
				.get(`https://api.nextdns.io/profiles/${profile}/logs`)
				.set('X-Api-Key', process.env.NEXTDNS_API_KEY)
				.set('Accept', 'application/json')
				.query(params)
				.timeout({ response: 10000, deadline: 20000 });
			const data = NextDNSError.validateResponse(response);
			return {
				data,
				cursor: response.body?.meta?.pagination?.cursor ?? null,
				streamId: response.body?.meta?.stream?.id ?? null,
			};
		}
		catch (error) {
			NextDNSError.handle(error);
		}
	}

	static async download(profile) {
		if (!profile || !/^[a-zA-Z0-9_-]+$/.test(profile)) {throw new Error('Invalid profile ID.');}
		try {
			const response = await superagent
				.get(`https://api.nextdns.io/profiles/${profile}/logs/download`)
				.set('X-Api-Key', process.env.NEXTDNS_API_KEY)
				.set('Accept', 'application/json')
				.query({ redirect: false })
				.timeout({ response: 10000, deadline: 20000 });
			return NextDNSError.validateResponse(response);
		}
		catch (error) {
			NextDNSError.handle(error);
		}
	}
}

module.exports = LogsAPI;
