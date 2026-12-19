const {
	ChatInputCommandInteraction,
	EmbedBuilder,
	MessageFlags,
	SlashCommandBuilder,
	escapeMarkdown,
} = require('discord.js');

const { streamLogs } = require('../api/stream');
const { errorSend } = require('../functions/error');

const activeStreams = new Set();

module.exports = {
	developer: true,
	cooldown: 5,

	data: new SlashCommandBuilder()
		.setName('stream')
		.setDescription('Follow new NextDNS queries for a short period.')
		.addStringOption((option) =>
			option
				.setName('profile')
				.setDescription('NextDNS profile ID (defaults to the configured profile).'),
		)
		.addStringOption((option) =>
			option
				.setName('status')
				.setDescription('Filter by query status.')
				.addChoices(
					{ name: 'Default', value: 'default' },
					{ name: 'Blocked', value: 'blocked' },
					{ name: 'Allowed', value: 'allowed' },
				),
		)
		.addStringOption((option) =>
			option
				.setName('device')
				.setDescription('Filter by device ID.'),
		)
		.addStringOption((option) =>
			option
				.setName('id')
				.setDescription('Resume after a previous stream ID.'),
		)
		.addIntegerOption((option) =>
			option
				.setName('seconds')
				.setDescription('Stream duration (10 to 60 seconds, default 30).')
				.setMinValue(10)
				.setMaxValue(60),
		),

	/**
   * @param {ChatInputCommandInteraction} interaction
   */
	async execute(interaction) {
		await interaction.reply({
			content: 'Connecting to NextDNS stream...',
			flags: MessageFlags.Ephemeral,
		});

		try {
			const profile = interaction.options.getString('profile') || process.env.NEXTDNS_PROFILE_ID;
			if (!profile || !/^[a-zA-Z0-9_-]+$/.test(profile)) {
				return interaction.editReply('Invalid or missing profile ID.');
			}
			if (activeStreams.has(interaction.user.id)) {
				return interaction.editReply('You already have an active stream.');
			}
			const params = {};
			for (const key of ['status', 'device', 'id']) {
				const value = interaction.options.getString(key);
				if (value) params[key] = value;
			}
			const seconds = interaction.options.getInteger('seconds') || 30;
			const entries = [];
			let count = 0;
			let lastId = '';
			let updates = Promise.resolve();

			const render = async (state, err) => {
				const list = entries.length
					? entries.map((entry) => {
						const details = `${entry.timestamp || 'Unknown time'} • ${entry.domain || 'Unknown domain'} • ${entry.status || 'Unknown status'}`;
						return escapeMarkdown(details).slice(0, 300);
					}).join('\n')
					: 'No queries received yet.';
				const embed = new EmbedBuilder()
					.setTitle(`NextDNS Stream | ${state}`)
					.setDescription('Real-time query logs for the selected NextDNS profile.')
					.setColor('White')
					.addFields(
						{
							name: 'Recent Queries',
							value: list.length > 1024 ? list.slice(0, 1021) + '...' : list,
							inline: false,
						},
						{
							name: 'Results',
							value: `${count} received; up to 10 shown`,
							inline: true,
						},
					)
					.setFooter({
						text: 'ResolverPulse | Powered by the NextDNS API',
					})
					.setTimestamp();
				if (lastId) {
					embed.addFields({ name: 'Resume ID', value: lastId.slice(0, 1024), inline: false });
				}
				return interaction.editReply({
					content: err ? `Stream interrupted: ${escapeMarkdown(err.message).slice(0, 300)}` : '',
					embeds: [embed],
					allowedMentions: { parse: [] },
				});
			};

			activeStreams.add(interaction.user.id);
			const interval = setInterval(() => {
				updates = updates.then(() => render('Live')).catch(() => null);
			}, 5000);
			let streamError;
			try {
				await streamLogs(profile, params, (entry, id) => {
					count++;
					lastId = id;
					entries.push(entry);
					if (entries.length > 10) entries.shift();
				}, seconds * 1000);
			}
			catch (err) {
				streamError = err;
			}
			finally {
				clearInterval(interval);
				activeStreams.delete(interaction.user.id);
				await updates;
			}
			return render(streamError ? 'Interrupted' : 'Complete', streamError);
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
