const { REST, SlashCommandBuilder, Routes } = require('discord.js');
const { clientId, guildId, token } = require('./config.json');

const addPointsCommand = new SlashCommandBuilder()
    .setName('addpontos')
    .setDescription('Adiciona pontos a um jogador da guilda.')
    .addUserOption(option =>
        option.setName('jogador')
            .setDescription('O jogador para adicionar os pontos')
            .setRequired(true))
    .addStringOption(option =>
        option.setName('tipo')
            .setDescription('O tipo de pontuação')
            .setRequired(true)
            .addChoices(
                { name: 'Coleta', value: 'coleta' },
                { name: 'PvE', value: 'pve' },
                { name: 'PvP', value: 'pvp' },
                { name: 'Manual', value: 'manual' },
            ))
    .addIntegerOption(option =>
        option.setName('quantidade')
            .setDescription('A quantidade de pontos a adicionar')
            .setRequired(true));

const rankCommand = new SlashCommandBuilder()
    .setName('rank')
    .setDescription('Mostra o ranking semanal da guilda.');

const commands = [addPointsCommand, rankCommand].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(token);

(async () => {
    try {
        console.log('Iniciando o registro dos comandos de barra da aplicação...');
        await rest.put(
            Routes.applicationGuildCommands(clientId, guildId),
            { body: commands },
        );
        console.log('Comandos de barra registrados com sucesso!');
    } catch (error) {
        console.error(error);
    }
})();