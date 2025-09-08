// Importa as bibliotecas necessárias
const { Client, GatewayIntentBits, Partials, SlashCommandBuilder, InteractionType } = require('discord.js');
const { google } = require('googleapis');
const credenciais = require('./creds.json');
const express = require('express');
const cors = require('cors');

// --- SEUS DADOS AQUI ---
const discordToken = 'MTQxNDU5NDQ5NjM1NTg5MzMwOQ.GxVFDc.DT6wOm2izRTKk76Xkiv5Gtttw754Yifb4yjTU4'; 
const spreadsheetId = '1MCKyM_TJN0OSwWd0HtUZkH9SXp7VxbvEzAXm88y5Zpo'; 
const officialRoleName = 'Oficial'; 
const memberRoleName = 'Membro'; 

// Cria o cliente do Discord e o servidor Express
const client = new Client({ intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers
],
partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User, Partials.GuildMember]
});
const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Conecta-se à planilha do Google Sheets
async function connectToSheet() {
    try {
        const auth = new google.auth.GoogleAuth({
            credentials: {
                client_email: credenciais.client_email,
                private_key: credenciais.private_key,
            },
            scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });
        const sheets = google.sheets({ version: 'v4', auth });
        return sheets;
    } catch (err) {
        console.error('Erro ao conectar na planilha:', err);
        return null;
    }
}

let sheets = null;

// Lógica para lidar com as conexões e interações
client.once('ready', async () => {
    console.log(`Bot online como ${client.user.tag}!`);
    sheets = await connectToSheet();

    if (!sheets) {
        return console.error('Conexão com a planilha falhou. Verifique as credenciais no arquivo creds.json.');
    }

    // Código para registrar os comandos de barra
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

    await client.application.commands.set([addPointsCommand, rankCommand]);
});

// Lógica para adicionar membros automaticamente
client.on('guildMemberUpdate', async (oldMember, newMember) => {
    const hasMemberRole = newMember.roles.cache.some(role => role.name === memberRoleName);
    const didNotHaveMemberRoleBefore = oldMember.roles.cache.some(role => role.name === memberRoleName);

    if (hasMemberRole && !didNotHaveMemberRoleBefore) {
        try {
            const response = await sheets.spreadsheets.values.get({
                spreadsheetId,
                range: 'B:B',
            });
            const existingIds = response.data.values ? response.data.values.flat() : [];
            
            if (!existingIds.includes(newMember.user.id)) {
                const newRow = [[newMember.user.username, newMember.user.id, 0, 0, 0, 0, 0]];
                await sheets.spreadsheets.values.append({
                    spreadsheetId,
                    range: 'A1',
                    valueInputOption: 'USER_ENTERED',
                    resource: {
                        values: newRow,
                    },
                });
                console.log(`Novo membro adicionado: ${newMember.user.username}`);
            }
        } catch (err) {
            console.error('Erro ao adicionar novo membro na planilha:', err);
        }
    }
});

// Lógica para lidar com os comandos de barra do Discord
client.on('interactionCreate', async interaction => {
    if (!interaction.isCommand()) return;

    const memberRoles = interaction.member.roles.cache;
    const isOfficial = memberRoles.some(role => role.name === officialRoleName);

    if (!isOfficial) {
        return interaction.reply({ content: 'Você não tem permissão para usar este comando.', ephemeral: true });
    }

    if (interaction.commandName === 'addpontos') {
        await interaction.deferReply({ ephemeral: true });

        const player = interaction.options.getUser('jogador');
        const scoreType = interaction.options.getString('tipo').toLowerCase();
        const scoreAmount = interaction.options.getInteger('quantidade');
        
        const columnMap = {
            'coleta': 'Pontos de Coleta',
            'pve': 'Pontos de PvE',
            'pvp': 'Pontos de PvP',
            'manual': 'Pontos Manuais'
        };
        const columnName = columnMap[scoreType];
        if (!columnName) {
            return interaction.editReply('Tipo de pontuação inválido.');
        }

        try {
            const response = await sheets.spreadsheets.values.get({
                spreadsheetId,
                range: 'A:H',
            });

            const rows = response.data.values;
            const header = rows[0];

            // Procura o jogador pelo nome (índice 0 da linha)
            const playerIndex = rows.findIndex(row => row[0] === player.username);
            
            if (playerIndex === -1) {
                return interaction.editReply(`O jogador ${player.username} não foi encontrado na planilha. Verifique se o nome está correto na primeira coluna.`);
            }

            const columnIndex = header.indexOf(columnName);
            const currentScore = parseInt(rows[playerIndex][columnIndex]) || 0;
            const newScore = currentScore + scoreAmount;
            
            await sheets.spreadsheets.values.update({
                spreadsheetId,
                range: `${String.fromCharCode(65 + columnIndex)}${playerIndex + 1}`,
                valueInputOption: 'USER_ENTERED',
                resource: {
                    values: [[newScore]],
                },
            });

            interaction.editReply(`Pontos de ${scoreType} de ${player.username} atualizados para ${newScore}.`);
        } catch (err) {
            console.error('Erro ao atualizar a planilha:', err);
            interaction.editReply('Ocorreu um erro ao tentar atualizar a planilha.');
        }
    }

    if (interaction.commandName === 'rank') {
        try {
            const response = await sheets.spreadsheets.values.get({
                spreadsheetId,
                range: 'A:H', 
            });

            const rows = response.data.values;
            const header = rows[0];
            const totalPointsIndex = header.indexOf('Pontuação Total');

            const players = rows.slice(1).map(row => ({
                name: row[0],
                totalPoints: parseInt(row[totalPointsIndex]) || 0,
            }));

            const rankedPlayers = players.sort((a, b) => b.totalPoints - a.totalPoints);
            
            let rankMessage = '## Ranking Semanal da Guilda\n\n';
            rankedPlayers.slice(0, 10).forEach((player, index) => {
                rankMessage += `${index + 1}. **${player.name}**: ${player.totalPoints} pontos\n`;
            });

            interaction.reply({ content: rankMessage, ephemeral: false });

        } catch (err) {
            console.error('Erro ao ler a planilha para o ranking:', err);
            interaction.reply({ content: 'Ocorreu um erro ao tentar gerar o ranking.', ephemeral: true });
        }
    }
});

// Cria o endpoint para a API do ranking
app.get('/api/rank', async (req, res) => {
    try {
        if (!sheets) {
            return res.status(503).json({ error: 'O bot ainda não se conectou com a planilha. Por favor, tente novamente em alguns segundos.' });
        }
        
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId,
            range: 'A:H',
        });

        const rows = response.data.values;
        if (!rows) {
            return res.status(404).json({ error: 'Nenhum dado encontrado na planilha.' });
        }
        
        const header = rows[0];
        const totalPointsIndex = header.indexOf('Pontuação Total');

        const players = rows.slice(1).map(row => ({
            name: row[0],
            totalPoints: parseInt(row[totalPointsIndex]) || 0,
        }));

        const rankedPlayers = players.sort((a, b) => b.totalPoints - a.totalPoints);
        
        res.json(rankedPlayers);
        
    } catch (err) {
        console.error('Erro ao buscar o ranking para a API:', err);
        res.status(500).json({ error: 'Ocorreu um erro ao buscar os dados do ranking.' });
    }
});

// Faz o bot logar no Discord e o servidor Express escutar
client.login(discordToken);
app.listen(port, () => {
    console.log(`Servidor Express rodando na porta ${port}`);
});