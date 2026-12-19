const https = require('https');

class StreamAPI {
	static streamLogs(profile, params, onEntry, duration) {
		return new Promise((resolve, reject) => {
			if (!profile || !/^[a-zA-Z0-9_-]+$/.test(profile)) {
				return reject(new Error('Invalid profile ID.'));
			}
			const url = new URL(`https://api.nextdns.io/profiles/${profile}/logs/stream`);
			for (const key of ['id', 'device', 'status']) {
				if (params[key]) url.searchParams.set(key, params[key]);
			}

			let finished = false;
			let connected = false;
			let buffer = '';
			let eventData = [];
			let eventId = '';
			const finish = (err) => {
				if (finished) return;
				finished = true;
				clearTimeout(timer);
				if (request) request.destroy();
				if (err) reject(err);
				else resolve();
			};

			const request = https.get(url, {
				headers: {
					'X-Api-Key': process.env.NEXTDNS_API_KEY,
					Accept: 'text/event-stream',
				},
			}, (response) => {
				if (response.statusCode !== 200) {
					const error = new Error(`NextDNS stream returned HTTP ${response.statusCode}.`);
					error.status = response.statusCode;
					response.resume();
					return finish(error);
				}
				connected = true;
				response.setEncoding('utf8');
				response.on('data', (chunk) => {
					buffer += chunk;
					if (buffer.length > 1048576) {
						return finish(new Error('NextDNS stream event was too large.'));
					}
					let newline;
					while ((newline = buffer.indexOf('\n')) !== -1) {
						const line = buffer.slice(0, newline).replace(/\r$/, '');
						buffer = buffer.slice(newline + 1);
						if (line === '') {
							if (eventData.length > 0) {
								try {
									onEntry(JSON.parse(eventData.join('\n')), eventId);
								}
								catch (err) {
									return finish(err);
								}
								eventData = [];
							}
						}
						else if (line.startsWith('data:')) {
							eventData.push(line.slice(5).replace(/^ /, ''));
							if (eventData.join('').length > 1048576) {
								return finish(new Error('NextDNS stream event was too large.'));
							}
						}
						else if (line.startsWith('id:')) {
							eventId = line.slice(3).replace(/^ /, '');
						}
					}
				});
				response.on('error', finish);
				response.on('end', () => finish(new Error('NextDNS stream disconnected.')));
			});
			request.on('error', finish);
			const timer = setTimeout(() => {
				finish(connected ? null : new Error('NextDNS stream timed out before connecting.'));
			}, duration);
		});
	}
}

module.exports = StreamAPI;
