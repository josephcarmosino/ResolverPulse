const {
	ChatInputCommandInteraction,
	SlashCommandBuilder,
	EmbedBuilder,
	MessageFlags,
} = require('discord.js');

const { list, download } = require('../api/logs');
const { errorSend } = require('../functions/error');

module.exports = {
	developer: true,
	cooldown: 5,

	data: new SlashCommandBuilder()
		.setName('logs')
		.setDescription('View or download NextDNS query logs.')
		.addStringOption((option) =>
			option
				.setName('action')
				.setDescription('Choose an action.')
				.setRequired(true)
				.addChoices(
					{ name: 'List', value: 'list' },
					{ name: 'Download All', value: 'download' },
				),
		)
		.addStringOption((option) =>
			option
				.setName('profile')
				.setDescription('Profile ID (defaults to configured profile).'),
		)
		.addStringOption((option) =>
			option
				.setName('from')
				.setDescription('Start time, e.g. -6h or an ISO timestamp.'),
		)
		.addStringOption((option) =>
			option
				.setName('to')
				.setDescription('End time, e.g. an ISO timestamp.'),
		)
		.addStringOption((option) =>
			option
				.setName('device')
				.setDescription('Filter by device ID.'),
		)
		.addStringOption((option) =>
			option
				.setName('search')
				.setDescription('Case-sensitive domain substring.'),
		)
		.addStringOption((option) =>
			option
				.setName('status')
				.setDescription('Filter by query status.')
				.addChoices(
					{ name: 'Default', value: 'default' },
					{ name: 'Error', value: 'error' },
					{ name: 'Blocked', value: 'blocked' },
					{ name: 'Allowed', value: 'allowed' },
					{ name: 'Rewritten', value: 'rewritten' },
					{ name: 'Relayed', value: 'relayed' },
				),
		)
		.addStringOption((option) =>
			option
				.setName('cursor')
				.setDescription('Cursor from the previous page.'),
		)
		.addStringOption((option) =>
			option
				.setName('sort')
				.setDescription('Sort order.')
				.addChoices(
					{ name: 'Newest First', value: 'desc' },
					{ name: 'Oldest First', value: 'asc' },
				),
		)
		.addIntegerOption((option) =>
			option
				.setName('limit')
				.setDescription('Entries per page (10 to 100).')
				.setMinValue(10)
				.setMaxValue(100),
		)
		.addBooleanOption((option) =>
			option
				.setName('raw')
				.setDescription('Include all recorded query types.'),
		),

	/**
   * @param {ChatInputCommandInteraction} interaction
  */
	async execute(interaction) {
		await interaction.reply({
			content: 'Fetching NextDNS query logs...',
			flags: MessageFlags.Ephemeral,
		});

		try {
			const profile = interaction.options.getString('profile') || process.env.NEXTDNS_PROFILE_ID;
			if (!profile || !/^[a-zA-Z0-9_-]+$/.test(profile)) {
				return interaction.editReply('Invalid or missing profile ID.');
			}

			const params = {};
			for (const key of ['from', 'to', 'device', 'search', 'status', 'cursor', 'sort']) {
				const value = interaction.options.getString(key);
				if (value) params[key] = value;
			}
			const limit = interaction.options.getInteger('limit');
			const raw = interaction.options.getBoolean('raw');
			if (limit !== null) params.limit = limit;
			if (raw !== null) params.raw = raw;

			if (interaction.options.getString('action') === 'download') {
				if (Object.keys(params).length) {
					return interaction.editReply('Download exports all retained logs and does not accept filters.');
				}

				const result = await download(profile);
				const url = new URL(result.url);
				if (url.protocol !== 'https:' || url.hostname !== 'api.nextdns.io') {
					throw new Error('Unexpected download URL.');
				}

				return interaction.editReply({
					content: `Download all retained logs: ${url.href}\nAnyone with this link can retrieve the export.`,
					allowedMentions: { parse: [] },
				});
			}

			const result = await list(profile, params);
			if (!result.data || !Array.isArray(result.data)) {
				throw new Error('NextDNS returned no log information.');
			}

			if (result.data.length === 0) {
				return interaction.editReply('No logs were found for the selected filters.');
			}

			const lines = result.data.slice(0, 10).map((entry) => {
				const values = [entry.timestamp, entry.domain || '(domain unavailable)', entry.status || 'default'];
				return values.map((value) => String(value || '').replace(/`/g, '\'')).join(' | ');
			});

			const embed = new EmbedBuilder()
				.setTitle('NextDNS Query Logs')
				.setDescription('Query logs for the selected NextDNS profile.')
				.setColor('White')
				.addFields(
					{
						name: 'Queries',
						value: lines.map((line, index) => `**${index + 1}.** ${line}`).join('\n\n').slice(0, 1024),
						inline: false,
					},
					{
						name: 'Results',
						value: `${result.data.length} in this page; preview up to 10; may be truncated; full page attached`,
						inline: true,
					},
				)
				.setFooter({
					text: 'ResolverPulse | Powered by the NextDNS API',
				})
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
				files: [{ attachment: Buffer.from(JSON.stringify(result, null, 2)), name: 'logs.json' }],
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