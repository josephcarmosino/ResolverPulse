const {
	ChatInputCommandInteraction,
	EmbedBuilder,
	MessageFlags,
	SlashCommandBuilder,
	escapeMarkdown,
} = require('discord.js');

const { getProfile } = require('../api/profile');
const { errorSend } = require('../functions/error');

module.exports = {
	developer: true,
	cooldown: 5,

	data: new SlashCommandBuilder()
		.setName('lists')
		.setDescription('View NextDNS allowlist, denylist, or DNS rewrites.')
		.addStringOption((option) =>
			option
				.setName('type')
				.setDescription('The list to view.')
				.setRequired(true)
				.addChoices(
					{ name: 'Allowlist', value: 'allowlist' },
					{ name: 'Denylist', value: 'denylist' },
					{ name: 'DNS rewrites', value: 'rewrites' },
				),
		)
		.addStringOption((option) =>
			option
				.setName('profile')
				.setDescription('NextDNS profile ID (defaults to the configured profile).'),
		)
		.addStringOption((option) =>
			option
				.setName('search')
				.setDescription('Filter entries by name or content.'),
		)
		.addIntegerOption((option) =>
			option
				.setName('page')
				.setDescription('Page number.')
				.setMinValue(1),
		),

	/**
   * @param {ChatInputCommandInteraction} interaction
   */
	async execute(interaction) {
		await interaction.reply({
			content: 'Fetching NextDNS list...',
			flags: MessageFlags.Ephemeral,
		});

		try {
			const type = interaction.options.getString('type');
			const profile = interaction.options.getString('profile') || process.env.NEXTDNS_PROFILE_ID;
			const search = interaction.options.getString('search') || '';
			const page = interaction.options.getInteger('page') || 1;
			if (!['allowlist', 'denylist', 'rewrites'].includes(type)) {
				return interaction.editReply('Invalid list type.');
			}
			if (!profile || !/^[a-zA-Z0-9_-]+$/.test(profile)) {
				return interaction.editReply('Invalid or missing profile ID.');
			}

			const data = await getProfile(profile);
			const entries = data?.[type];
			if (!Array.isArray(entries)) {
				throw new Error('NextDNS returned unexpected list information.');
			}

			const filtered = entries.filter((entry) =>
				JSON.stringify(entry).toLowerCase().includes(search.toLowerCase()),
			);
			if (filtered.length === 0) {
				return interaction.editReply('No entries were found for the selected filters.');
			}

			const pages = Math.ceil(filtered.length / 5);
			if (page > pages) {
				return interaction.editReply(`Page must be between 1 and ${pages}.`);
			}
			const selected = filtered.slice((page - 1) * 5, page * 5);
			const list = selected
				.map((entry, index) => {
					const details = type === 'rewrites'
						? `${entry.name || 'Unknown'} → ${entry.content || 'Unknown'} (${entry.type || 'Unknown'})`
						: `${entry.id || 'Unknown'} (${entry.active === false ? 'Inactive' : 'Active'})`;
					return `**${(page - 1) * 5 + index + 1}.** ${escapeMarkdown(details).slice(0, 600)}`;
				})
				.join('\n\n');

			const name = type.charAt(0).toUpperCase() + type.slice(1);
			const embed = new EmbedBuilder()
				.setTitle(`NextDNS ${name}`)
				.setDescription('Entries for the selected NextDNS profile.')
				.setColor('White')
				.addFields(
					{
						name: 'Entries',
						value: list.length > 1024 ? list.slice(0, 1021) + '...' : list,
						inline: false,
					},
					{
						name: 'Page',
						value: `${page} of ${pages}`,
						inline: true,
					},
					{
						name: 'Results',
						value: `${filtered.length} entries; full page attached`,
						inline: true,
					},
				)
				.setFooter({
					text: 'ResolverPulse | Powered by the NextDNS API',
				})
				.setTimestamp();

			return interaction.editReply({
				content: '',
				embeds: [embed],
				files: [{ attachment: Buffer.from(JSON.stringify(selected, null, 2)), name: `${type}.json` }],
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
