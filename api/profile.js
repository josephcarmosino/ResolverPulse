const superagent = require('superagent');
const NextDNSError = require('./errors');

class ProfileAPI {
	static async getProfile(profile = process.env.NEXTDNS_PROFILE_ID) {
		try {
			const response = await superagent
				.get(`https://api.nextdns.io/profiles/${profile}`)
				.set('X-Api-Key', process.env.NEXTDNS_API_KEY)
				.set('Accept', 'application/json');

			return NextDNSError.validateResponse(response);
		}
		catch (error) {
			NextDNSError.handle(error);
		}
	}
	static async getProfiles() {
		try {
			const response = await superagent
				.get('https://api.nextdns.io/profiles')
				.set('X-Api-Key', process.env.NEXTDNS_API_KEY)
				.set('Accept', 'application/json');

			return NextDNSError.validateResponse(response);
		}
		catch (error) {
			NextDNSError.handle(error);
		}
	}

	// static async deleteProfile() {

	// }
}

module.exports = ProfileAPI;
