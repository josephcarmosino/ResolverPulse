const {
	  ChatInputCommandInteraction,
	SlashCommandBuilder,
	EmbedBuilder,
	MessageFlags,
} = require('discord.js');
const { getBreakdown } = require('../api/analytics');
const { errorSend } = require('../functions/error');

const choices = [
	{ name: 'Query status', value: 'status' },
	{ name: 'Domains', value: 'domains' },
	{ name: 'Blocking reasons', value: 'reasons' },
	{ name: 'Devices', value: 'devices' },
	{ name: 'Client IPs', value: 'ips' },
	{ name: 'DNS protocols', value: 'protocols' },
	{ name: 'IP versions', value: 'ipVersions' },
	{ name: 'Encryption', value: 'encryption' },
	{ name: 'Query types', value: 'queryTypes' },
	{ name: 'DNSSEC', value: 'dnssec' },
	{ name: 'Destinations', value: 'destinations' },
];

module.exports = {
	developer: true,
	cooldown: 5,

	data: new SlashCommandBuilder()
		.setName('analytics')
		.setDescription('View a NextDNS analytics breakdown.')
		.addStringOption((option) =>
			option
				.setName('breakdown')
				.setDescription('What to group queries by')
				.setRequired(true)
				.addChoices(...choices),
		)
		.addStringOption((option) =>
			option
				.setName('profile')
				.setDescription('Profile ID (defaults to configured profile)'),
		)
		.addStringOption((option) =>
			option
				.setName('from')
				.setDescription('Start time, e.g. -1d or an ISO timestamp'),
		)
		.addStringOption((option) =>
			option
				.setName('to')
				.setDescription('End time, e.g. an ISO timestamp'),
		)
		.addStringOption((option) =>
			option
				.setName('device')
				.setDescription('Filter by device ID'),
		)
		.addStringOption((option) =>
			option
				.setName('cursor')
				.setDescription('Cursor from the previous page'),
		)
		.addIntegerOption((option) =>
			option
				.setName('limit')
				.setDescription('Groups per page')
				.setMinValue(1)
				.setMaxValue(10),
		)
		.addStringOption((option) =>
			option
				.setName('destination_type')
				.setDescription('Group destinations by country or company')
				.addChoices(
					{ name: 'Countries', value: 'countries' },
					{ name: 'Companies', value: 'gafam' },
				),
		)
		.addBooleanOption((option) =>
			option
				.setName('series')
				.setDescription('Return counts over time (requires from)'),
		),

	/**
   * @param {ChatInputCommandInteraction} interaction
    */
	async execute(interaction) {
		await interaction.reply({
			content: 'Fetching NextDNS analytics...',
			flags: MessageFlags.Ephemeral,
		});
		try {
			const dimension = interaction.options.getString('breakdown');
			const series = interaction.options.getBoolean('series') || false;
			const from = interaction.options.getString('from');
			if (series && (dimension === 'domains' || !from)) {
				return interaction.editReply(
					'Time series requires a start time and does not support domains.',
				);
			}
			const profile =
      interaction.options.getString('profile') ||
      process.env.NEXTDNS_PROFILE_ID;
			if (!profile || !/^[a-zA-Z0-9_-]+$/.test(profile)) {
				return interaction.editReply('Invalid or missing profile ID.');
			}
			const params = { limit: interaction.options.getInteger('limit') || 10 };
			if (dimension === 'destinations') {
				params.type =
        interaction.options.getString('destination_type') || 'countries';
			}
			for (const key of ['from', 'to', 'device', 'cursor']) {
				const value = interaction.options.getString(key);
				if (value) params[key] = value;
			}
			const result = await getBreakdown(dimension, profile, params, series);
			if (!Array.isArray(result.data)) {
				throw new Error('NextDNS returned unexpected analytics information.');
			}
			if (result.data.length === 0) {
				return interaction.editReply({
					content: 'No analytics were found for the selected filters.',
				});
			}
			if (series && (!Array.isArray(result.series?.times) ||
				result.data.some((item) => !Array.isArray(item.queries) ||
					item.queries.length !== result.series.times.length))) {
				throw new Error('NextDNS returned unexpected time series information.');
			}

			const lines = result.data
				.slice(0, 10)
				.map((item, index) => {
					const details = Object.entries(item)
						.filter(([key]) => !series || key !== 'queries')
						.map(([key, value]) =>
							`${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`,
						)
						.join(' | ');
					if (series) {
						const start = Math.max(result.series.times.length - 3, 0);
						const points = result.series.times.slice(start)
							.map((time, point) => `${time}: ${item.queries[start + point]}`)
							.join(' | ');
						return `**${index + 1}.** ${details}\n${points}`;
					}
					return `**${index + 1}.** ${details}`;
				})
				.join('\n\n');
			const label =
        choices.find((choice) => choice.value === dimension)?.name || dimension;
			const embed = new EmbedBuilder()
				.setTitle(`NextDNS Analytics | ${label}${series ? ' over time' : ''}`)
				.setDescription('Analytics for the selected NextDNS profile.')
				.setColor('White')
				.addFields(
					{
						name: 'Analytics',
						value: lines.length > 1024 ? lines.slice(0, 1021) + '...' : lines,
						inline: false,
					},
				)
				.addFields({
					name: 'Results',
					value: `${result.data.length} in page; preview up to 10; full data attached${series ? ' | Last 3 buckets' : ''}`,
					inline: true,
				})
				.setFooter({ text: 'ResolverPulse | Powered by the NextDNS API' })
				.setTimestamp();
			if (result.cursor) {
				embed.addFields({
					name: 'Next page cursor',
					value: result.cursor.slice(0, 1024),
					inline: false,
				});
			}
			return interaction.editReply({
				content: '',
				embeds: [embed],
				files: [
					{
						attachment: Buffer.from(JSON.stringify(result, null, 2)),
						name: 'analytics.json',
					},
				],
				allowedMentions: { parse: [] },
			});
		}
		catch (err) {
			return errorSend(
				{
					user: interaction.user.tag,
					command: interaction.commandName,
					time: Math.floor(Date.now() / 1000),
					error: err.message,
					status: err.status,
					code: err.code,
					source: err.source,
				},
				interaction,
			);
		}
	},
};
