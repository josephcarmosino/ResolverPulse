const {
	ChatInputCommandInteraction,
	EmbedBuilder,
	MessageFlags,
	SlashCommandBuilder,
	escapeMarkdown,
} = require('discord.js');

const { getProfiles } = require('../api/profile');
const { errorSend } = require('../functions/error');

module.exports = {
	developer: true,
	cooldown: 5,

	data: new SlashCommandBuilder()
		.setName('profiles')
		.setDescription('View accessible NextDNS profiles.')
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
			content: 'Fetching NextDNS profiles...',
			flags: MessageFlags.Ephemeral,
		});

		try {
			const profiles = await getProfiles();
			if (!Array.isArray(profiles)) {
				throw new Error('NextDNS returned unexpected profile information.');
			}
			if (profiles.length === 0) {
				return interaction.editReply('No accessible profiles were found.');
			}

			const page = interaction.options.getInteger('page') || 1;
			const pages = Math.ceil(profiles.length / 10);
			if (page > pages) {
				return interaction.editReply(`Page must be between 1 and ${pages}.`);
			}
			const selected = profiles.slice((page - 1) * 10, page * 10);
			const list = selected
				.map((profile, index) => {
					const details = `${profile.name || 'Unnamed'} • ID: ${profile.id || 'Unknown'} • Role: ${profile.role || 'Unknown'}`;
					return `**${(page - 1) * 10 + index + 1}.** ${escapeMarkdown(details).slice(0, 300)}`;
				})
				.join('\n\n');

			const embed = new EmbedBuilder()
				.setTitle('NextDNS Profiles')
				.setDescription('Accessible NextDNS profiles.')
				.setColor('White')
				.addFields(
					{
						name: 'Profiles',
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
						value: `${profiles.length} profiles; full page attached`,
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
				files: [{ attachment: Buffer.from(JSON.stringify(selected, null, 2)), name: 'profiles.json' }],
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
