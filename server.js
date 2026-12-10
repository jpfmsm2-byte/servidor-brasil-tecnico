const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cron = require('node-cron');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'CHAVE_SECRETA_SERVIDOR_BRASIL_TECNICO_2026';
const EMAIL_ADMIN_OFICIAL = process.env.EMAIL_ADMIN_OFICIAL || 'jpfmsm4@gmail.com';
const SENHA_ADMIN_INICIAL = process.env.SENHA_ADMIN_INICIAL || '@81532797JpfmSERVER';

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

async function notificarTelegram(mensagem) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return;
  try {
    await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: mensagem,
        parse_mode: 'HTML'
      })
    });
  } catch (err) {
    console.error('Erro ao enviar notificação Telegram:', err.message);
  }
}

const CATALOGO_COMPLETO = [
  // ================= ALUGUÉIS DE FERRAMENTAS =================
  ["UnlockTool — 6 Horas", "aluguel", "FRP Samsung, Xiaomi Mi Cloud, Huawei, Oppo, Vivo, Realme e Apple Ramdisk.", 15.00, 6, null],
  ["UnlockTool — 12 Horas", "aluguel", "Acesso completo por 12h para serviços Qualcomm, MTK, Samsung, Xiaomi e Apple.", 22.00, 12, null],
  ["UnlockTool — 24 Horas", "aluguel", "Aluguel diário completo para bancada com suporte multimarcas.", 32.00, 24, null],
  ["Chimera Tool Pro — 12 Horas", "aluguel", "Reparo avançado, leitura de códigos, certificado, IMEI e firmware Samsung/Motorola.", 25.00, 12, null],
  ["Chimera Tool Pro — 24 Horas", "aluguel", "Acesso completo de 24h a todos os módulos Chimera Pro.", 38.00, 24, null],
  ["Android Multi Tool (AMT) — 6 Horas", "aluguel", "Flash, FRP e Reset de fábrica para Vivo, Tecno, Infinix, Xiaomi, Realme e Oppo.", 14.00, 6, null],
  ["Android Multi Tool (AMT) — 12 Horas", "aluguel", "Operações rápidas via EDL, BROM, Preloader e Fastboot.", 20.00, 12, null],
  ["TSM Pro Tool — 12 Horas", "aluguel", "Ferramenta rápida Qualcomm, MediaTek e remoção FRP em 1 clique.", 14.00, 12, null],
  ["TSM Pro Tool — 24 Horas", "aluguel", "Acesso de 24h para FRP Samsung MTP/ADB, Xiaomi e Motorola.", 18.00, 24, null],
  ["DFT Pro Tool — 12 Horas", "aluguel", "Especialista em Xiaomi, MediaTek, Qualcomm, Samsung e Huawei.", 20.00, 12, null],
  ["DFT Pro Tool — 24 Horas", "aluguel", "Acesso completo de 24h para reparos avançados Xiaomi e MTK.", 28.00, 24, null],
  ["EFT Pro Dongle — 12 Horas", "aluguel", "Suporte completo Samsung, Huawei, MTK e Qualcomm sem box física.", 16.00, 12, null],
  ["EFT Pro Dongle — 24 Horas", "aluguel", "Aluguel de 24h para FRP, Flash e Root automático.", 24.00, 24, null],
  ["TFM Tool Pro — 12 Horas", "aluguel", "Remoção de conta Google, Mi Account e operações em dispositivos MTK/SPD.", 15.00, 12, null],
  ["Hydra Tool Digital — 12 Horas", "aluguel", "Soluções avançadas Qualcomm, MediaTek, Spreadtrum e Samsung.", 18.00, 12, null],
  ["Octoplus Samsung Tool — 12 Horas", "aluguel", "Desbloqueio de rede, FRP, escrita de firmware e reparo Samsung.", 22.00, 12, null],
  ["Octoplus FRP Tool — 12 Horas", "aluguel", "Remoção dedicada de conta Google para dezenas de marcas Android.", 18.00, 12, null],
  ["Griffin-Unlocker Pro — 12 Horas", "aluguel", "Ferramenta completa para Apple, Samsung, Xiaomi e Qualcomm/MTK.", 20.00, 12, null],
  ["Cheetah Tool Pro — 12 Horas", "aluguel", "Reparo de rede, FRP, Flash e desbloqueio Samsung, Xiaomi e LG.", 18.00, 12, null],
  ["Pandora Digital Tool — 12 Horas", "aluguel", "Ferramenta poderosa para chipsets MediaTek, Motorola, Xiaomi e Samsung.", 26.00, 12, null],
  ["Sigma Plus Digital — 12 Horas", "aluguel", "Serviços avançados Huawei, Motorola, MTK e Qualcomm.", 25.00, 12, null],
  ["AnonySHU Tool — 12 Horas", "aluguel", "Soluções rápidas para remoção de bloqueios e FRP.", 16.00, 12, null],
  ["MDM Fix Tool — 12 Horas", "aluguel", "Remoção e gerenciamento técnico de bloqueios corporativos/MDM.", 22.00, 12, null],
  ["Pure Unlocker Pro — 12 Horas", "aluguel", "Desbloqueio FRP, Mi Account e operações rápidas multimarcas.", 16.00, 12, null],
  ["Borneo Schematics — 24 Horas", "aluguel", "Acesso por 24h a esquemas elétricos, bitmaps e soluções de hardware.", 12.00, 24, null],
  ["XinZhiZao (XZZ) Schematics — 24 Horas", "aluguel", "Diagramas de placa, layout PCB e medições para iPhone e Android.", 12.00, 24, null],

  // ================= LICENÇAS & CRÉDITOS OFICIAIS =================
  ["UnlockTool — Licença 3 Meses", "licenca", "Ativação oficial de 90 dias vinculada ao seu usuário/e-mail.", 115.00, null, "Usuário ou E-mail UnlockTool"],
  ["UnlockTool — Licença 6 Meses", "licenca", "Ativação oficial de 180 dias vinculada ao seu usuário/e-mail.", 165.00, null, "Usuário ou E-mail UnlockTool"],
  ["UnlockTool — Licença 1 Ano", "licenca", "Ativação oficial de 12 meses vinculada ao seu usuário/e-mail.", 245.00, null, "Usuário ou E-mail UnlockTool"],
  ["Chimera Tool — Licença Samsung (1 Ano)", "licenca", "Licença anual oficial para dispositivos Samsung.", 380.00, null, "Username Chimera"],
  ["Chimera Tool — Licença Pro (1 Ano)", "licenca", "Licença anual completa para todas as marcas suportadas.", 690.00, null, "Username Chimera"],
  ["Android Multi Tool (AMT) — Licença 1 Ano", "licenca", "Ativação anual oficial da ferramenta AMT.", 230.00, null, "E-mail ou Username AMT"],
  ["DFT Pro Tool — Licença 1 Ano", "licenca", "Ativação oficial de 12 meses no seu login DFT Pro.", 390.00, null, "Username DFT Pro"],
  ["TFM Tool Pro — Licença 1 Ano", "licenca", "Licença anual oficial para módulos MTK, Qualcomm e SPD.", 220.00, null, "E-mail ou Username TFM"],
  ["Cheetah Tool Pro — Licença 1 Ano", "licenca", "Ativação oficial de 1 ano para sua conta Cheetah Tool.", 260.00, null, "Username Cheetah Tool"],
  ["Borneo Schematics — Licença 3 Meses (1 PC)", "licenca", "Código de ativação oficial de 90 dias para 1 computador.", 95.00, null, "E-mail para envio do Código"],
  ["Borneo Schematics — Licença 1 Ano (1 PC)", "licenca", "Código de ativação oficial de 12 meses para 1 computador.", 235.00, null, "E-mail para envio do Código"],
  ["XinZhiZao (XZZ) — Licença 1 Ano", "licenca", "Ativação oficial de 12 meses de esquemas elétricos.", 225.00, null, "Usuário ou E-mail XZZ"],
  ["10 Créditos Chimera Tool", "licenca", "Créditos oficiais adicionados direto na sua conta Chimera.", 55.00, null, "Username Chimera"],
  ["50 Créditos Chimera Tool", "licenca", "Pacote com 50 créditos oficiais para serviços via servidor.", 260.00, null, "Username Chimera"],
  ["10 Créditos Android Multi Tool (AMT)", "licenca", "Recarga de créditos oficiais na sua conta AMT.", 60.00, null, "E-mail ou Username AMT"],
  ["10 Créditos SamKey Code Reader", "licenca", "Créditos oficiais para leitura de códigos e desbloqueio Samsung.", 75.00, null, "Username SamKey"],
  ["10 Créditos Magma Tool", "licenca", "Créditos oficiais para serviços Samsung via servidor.", 65.00, null, "Username Magma Tool"],
  ["10 Créditos Global Unlocker Pro", "licenca", "Créditos para desbloqueio de rede Samsung, Motorola e LG.", 65.00, null, "Username Global Unlocker"],
  ["100 Créditos Octoplus Server", "licenca", "Recarga oficial de créditos para operações no servidor Octoplus.", 85.00, null, "Username Octoplus"],
  ["10 Créditos Griffin-Unlocker", "licenca", "Créditos para operações exclusivas via servidor Griffin.", 60.00, null, "Username Griffin-Unlocker"],

  // ================= IMEI / SERVIÇOS REMOTOS =================
  ["Remoção Mi Cloud Brasil (Limpo / Clean)", "imei", "Desbloqueio definitivo via servidor para aparelhos Xiaomi nacionais.", 85.00, null, "IMEI (15 dígitos) ou Código Lock"],
  ["Remoção Mi Cloud Mundial (Clean)", "imei", "Desbloqueio definitivo de conta Mi para aparelhos importados.", 135.00, null, "IMEI (15 dígitos) ou Código Lock"],
  ["FRP Samsung via Servidor (IMEI / SN) — Mundial", "imei", "Remoção de conta Google Samsung de qualquer binário e Android via serial.", 40.00, null, "IMEI ou Número de Série (SN)"],
  ["FRP Motorola / Lenovo via Servidor", "imei", "Remoção remota de conta Google via código/serial.", 45.00, null, "IMEI ou Serial do Aparelho"],
  ["FRP Xiaomi / Redmi / Poco via Servidor", "imei", "Remoção remota de conta Google sem precisar abrir o aparelho.", 50.00, null, "IMEI ou Código de Solicitação"],
  ["FRP Honor / Huawei via Chave (Key)", "imei", "Geração de código oficial FRP Key pelo número de série.", 65.00, null, "Número de Série (SN) e Modelo"],
  ["Consulta Apple GSX / iCloud (FMI) / Blacklist", "imei", "Relatório completo de status Find My iPhone, operadora e bloqueios.", 12.00, null, "IMEI ou Serial (SN) Apple"],
  ["Consulta Completa Samsung (Garantia / Operadora / Knox)", "imei", "Verificação de país de origem, operadora, Knox Guard e status.", 10.00, null, "IMEI ou Serial (SN) Samsung"],
  ["Consulta Blacklist Anatel / Mundial (IMEI)", "imei", "Verifica restrições de rede e impedimentos no IMEI.", 8.00, null, "IMEI (15 dígitos)"],
  ["Desbloqueio de Operadora (SIM Unlock) — Importados", "imei", "Liberação oficial de rede para aparelhos bloqueados de fábrica.", 95.00, null, "IMEI (15 dígitos) e Operadora Original"],
  ["Remoção MDM / KG Lock Samsung (Serviço Remoto)", "imei", "Serviço técnico especializado via servidor/acesso remoto.", 120.00, null, "Modelo, Binário e SN/IMEI"],

  // ================= ARQUIVOS & FIRMWARES =================
  ["Pacote Engenharia / Combination Samsung", "arquivo", "Arquivo técnico específico para testes, diagnóstico e desbloqueio.", 15.00, null, "Modelo Exato e Binário (Ex: A546E U8)"],
  ["Arquivo MDM / KG Bypass (Engenharia)", "arquivo", "Arquivo especializado para procedimentos técnicos em bancada.", 25.00, null, "Modelo Exato e Binário do Aparelho"],
  ["Dump / Firehose / Loader XML Exclusivo", "arquivo", "Arquivos autenticados para gravação via EDL / JTAG / UFS.", 20.00, null, "Modelo e Processador do Aparelho"],
  ["Eng Firmware (ROM Engenharia) Xiaomi / Motorola", "arquivo", "Firmware de fábrica para reparo de base, calibração e testes.", 22.00, null, "Modelo Exato / Codinome do Aparelho"],
  ["Arquivo EFS / QCN / NV Backup Certificado", "arquivo", "Arquivos de calibração de rede e baseband para restauração.", 18.00, null, "Modelo Exato do Aparelho"],
  ["Firmware Oficial Patch / Unbrick Direto", "arquivo", "ROM testada para recuperação de aparelho travado no logo ou brickado.", 15.00, null, "Modelo Exato e Região/Operadora"],

  // ================= CONNECT / BOX (USB REDIRECTOR) =================
  ["USB Redirector / Connect — Acesso 24 Horas", "box", "Compartilhamento remoto de porta USB para serviços à distância.", 15.00, 24, "E-mail ou ID para Vinculação"],
  ["USB Redirector / Connect — Plano 7 Dias", "box", "Acesso de 7 dias ao servidor de redirecionamento USB remoto.", 25.00, 168, "E-mail ou ID para Vinculação"],
  ["USB Redirector / Connect — Plano 30 Dias", "box", "Acesso ilimitado por 30 dias ao sistema de conexão remota USB.", 45.00, 720, "E-mail ou ID para Vinculação"],
  ["USB Redirector / Connect — Plano 3 Meses", "box", "Plano trimestral para bancadas e técnicos remotos.", 110.00, 2160, "E-mail ou ID para Vinculação"],
  ["USB Redirector / Connect — Plano 1 Ano", "box", "Assinatura anual completa para técnicos e servidores remotos.", 290.00, 8760, "E-mail ou ID para Vinculação"],
  ["TrinkUnlock Box Virtual — Acesso Remoto 12 Horas", "box", "Acesso remoto a box física compartilhada via servidor.", 28.00, 12, "WhatsApp e Ferramenta Desejada"]
];

async function sincronizarCatalogoPadrao() {
  for (const item of CATALOGO_COMPLETO) {
    const existe = await pool.query("SELECT id FROM produtos WHERE nome = $1", [item[0]]);
    if (existe.rows.length === 0) {
      await pool.query(
        "INSERT INTO produtos (nome, categoria, descricao, preco, duracao_horas, requer_campo) VALUES ($1, $2, $3, $4, $5, $6)",
        item
      );
    }
  }
}

async function inicializarBanco() {
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS usuarios (
      id SERIAL PRIMARY KEY,
      nome TEXT NOT NULL,
      whatsapp TEXT,
      email TEXT UNIQUE NOT NULL,
      senha_hash TEXT NOT NULL,
      saldo NUMERIC(10, 2) DEFAULT 0.00,
      is_admin INTEGER DEFAULT 0,
      criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    await pool.query(`CREATE TABLE IF NOT EXISTS produtos (
      id SERIAL PRIMARY KEY,
      nome TEXT NOT NULL,
      categoria TEXT NOT NULL,
      descricao TEXT,
      preco NUMERIC(10, 2) NOT NULL,
      duracao_horas INTEGER,
      requer_campo TEXT
    )`);

    await pool.query(`CREATE TABLE IF NOT EXISTS estoque_contas (
      id SERIAL PRIMARY KEY,
      produto_id INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
      login_ferramenta TEXT NOT NULL,
      senha_ferramenta TEXT NOT NULL,
      status TEXT DEFAULT 'disponivel'
    )`);

    await pool.query(`CREATE TABLE IF NOT EXISTS pedidos (
      id SERIAL PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
      produto_id INTEGER NOT NULL,
      conta_estoque_id INTEGER,
      categoria TEXT NOT NULL,
      nome_servico TEXT NOT NULL,
      dados_entrega TEXT NOT NULL,
      valor NUMERIC(10, 2) NOT NULL,
      inicio_acesso TIMESTAMP,
      fim_acesso TIMESTAMP,
      status TEXT DEFAULT 'ativo'
    )`);

    await pool.query(`CREATE TABLE IF NOT EXISTS transacoes_pix (
      id SERIAL PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
      txid TEXT UNIQUE NOT NULL,
      valor NUMERIC(10, 2) NOT NULL,
      status TEXT DEFAULT 'pendente',
      criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    const senhaAdminHash = bcrypt.hashSync(SENHA_ADMIN_INICIAL, 10);
    const adminCheck = await pool.query("SELECT id FROM usuarios WHERE email = $1", [EMAIL_ADMIN_OFICIAL]);
    if (adminCheck.rows.length > 0) {
      await pool.query(
        "UPDATE usuarios SET is_admin = 1 WHERE email = $1",
        [EMAIL_ADMIN_OFICIAL]
      );
    } else {
      await pool.query(
        "INSERT INTO usuarios (nome, whatsapp, email, senha_hash, saldo, is_admin) VALUES ($1, $2, $3, $4, $5, 1)",
        ['Administrador Oficial', '', EMAIL_ADMIN_OFICIAL, senhaAdminHash, 500.00]
      );
    }

    await sincronizarCatalogoPadrao();
    console.log('🇧🇷 PostgreSQL conectado e catálogo completo sincronizado!');
  } catch (err) {
    console.error('Erro ao inicializar PostgreSQL:', err.message);
  }
}

inicializarBanco();

function autenticar(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ erro: 'Acesso negado. Faça login.' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ erro: 'Sessão inválida ou expirada.' });
    req.user = user;
    next();
  });
}

function apenasAdmin(req, res, next) {
  if (!req.user || !req.user.is_admin || req.user.email !== EMAIL_ADMIN_OFICIAL) {
    return res.status(403).json({ erro: 'Acesso restrito ao administrador oficial.' });
  }
  next();
}

app.post('/api/cadastro', async (req, res) => {
  try {
    const { nome, whatsapp, email, senha } = req.body;
    if (!nome || !email || !senha) return res.status(400).json({ erro: 'Preencha todos os campos obrigatórios.' });

    const senhaHash = bcrypt.hashSync(senha, 10);
    const emailLimpo = email.trim().toLowerCase();
    const isAdmin = (emailLimpo === EMAIL_ADMIN_OFICIAL) ? 1 : 0;
    const saldoInicial = isAdmin ? 500.00 : 0.00;

    const result = await pool.query(
      "INSERT INTO usuarios (nome, whatsapp, email, senha_hash, saldo, is_admin) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [nome.trim(), whatsapp || '', emailLimpo, senhaHash, saldoInicial, isAdmin]
    );

    const novoId = result.rows[0].id;
    const token = jwt.sign({ id: novoId, email: emailLimpo, is_admin: isAdmin }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      mensagem: 'Conta criada com sucesso!',
      token,
      usuario: { id: novoId, nome: nome.trim(), email: emailLimpo, saldo: saldoInicial, is_admin: isAdmin }
    });
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ erro: 'Este e-mail já está cadastrado.' });
    res.status(500).json({ erro: 'Erro interno ao cadastrar usuário.' });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, senha } = req.body;
    if (!email || !senha) return res.status(400).json({ erro: 'Informe e-mail e senha.' });

    const emailLimpo = email.trim().toLowerCase();
    const result = await pool.query("SELECT * FROM usuarios WHERE email = $1", [emailLimpo]);
    const user = result.rows[0];

    if (!user) return res.status(400).json({ erro: 'E-mail ou senha incorretos.' });

    const senhaValida = bcrypt.compareSync(senha, user.senha_hash);
    if (!senhaValida) return res.status(400).json({ erro: 'E-mail ou senha incorretos.' });

    const isAdmin = (user.email === EMAIL_ADMIN_OFICIAL) ? 1 : 0;
    if (user.is_admin !== isAdmin) {
      await pool.query("UPDATE usuarios SET is_admin = $1 WHERE id = $2", [isAdmin, user.id]);
    }

    const token = jwt.sign({ id: user.id, email: user.email, is_admin: isAdmin }, JWT_SECRET, { expiresIn: '7d' });
    res.json({
      token,
      usuario: { id: user.id, nome: user.nome, email: user.email, saldo: parseFloat(user.saldo), is_admin: isAdmin }
    });
  } catch (err) {
    res.status(500).json({ erro: 'Erro interno ao realizar login.' });
  }
});

app.post('/api/alterar-senha', autenticar, async (req, res) => {
  try {
    const { senha_atual, nova_senha } = req.body;
    if (!senha_atual || !nova_senha || nova_senha.length < 6) {
      return res.status(400).json({ erro: 'Informe a senha atual e uma nova senha com pelo menos 6 caracteres.' });
    }

    const result = await pool.query("SELECT * FROM usuarios WHERE id = $1", [req.user.id]);
    const user = result.rows[0];
    if (!user) return res.status(404).json({ erro: 'Usuário não encontrado.' });

    const senhaValida = bcrypt.compareSync(senha_atual, user.senha_hash);
    if (!senhaValida) return res.status(400).json({ erro: 'Senha atual incorreta.' });

    const novoHash = bcrypt.hashSync(nova_senha, 10);
    await pool.query("UPDATE usuarios SET senha_hash = $1 WHERE id = $2", [novoHash, user.id]);

    res.json({ mensagem: 'Senha alterada com sucesso!' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao alterar senha.' });
  }
});

app.get('/api/perfil', autenticar, async (req, res) => {
  try {
    const result = await pool.query("SELECT id, nome, whatsapp, email, saldo, is_admin FROM usuarios WHERE id = $1", [req.user.id]);
    const user = result.rows[0];
    if (!user) return res.status(404).json({ erro: 'Usuário não encontrado.' });
    user.saldo = parseFloat(user.saldo);
    user.is_admin = (user.email === EMAIL_ADMIN_OFICIAL) ? 1 : 0;
    res.json(user);
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao carregar perfil.' });
  }
});

app.get('/api/produtos', async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM produtos ORDER BY id ASC");
    const produtos = result.rows.map(p => ({ ...p, preco: parseFloat(p.preco) }));
    res.json(produtos);
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.post('/api/comprar', autenticar, async (req, res) => {
  const client = await pool.connect();
  try {
    const { produto_id, dado_cliente } = req.body;

    await client.query('BEGIN');

    const uRes = await client.query("SELECT * FROM usuarios WHERE id = $1 FOR UPDATE", [req.user.id]);
    const usuario = uRes.rows[0];
    if (!usuario) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Usuário não encontrado.' });
    }

    const pRes = await client.query("SELECT * FROM produtos WHERE id = $1", [produto_id]);
    const produto = pRes.rows[0];
    if (!produto) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Produto não encontrado.' });
    }

    const saldoAtual = parseFloat(usuario.saldo);
    const precoProduto = parseFloat(produto.preco);

    if (saldoAtual < precoProduto) {
      await client.query('ROLLBACK');
      return res.status(400).json({ erro: 'Saldo insuficiente. Adicione créditos via PIX.' });
    }

    if (produto.requer_campo && (!dado_cliente || !dado_cliente.trim())) {
      await client.query('ROLLBACK');
      return res.status(400).json({ erro: `Informe: ${produto.requer_campo}` });
    }

    const novoSaldo = saldoAtual - precoProduto;
    await client.query("UPDATE usuarios SET saldo = $1 WHERE id = $2", [novoSaldo, usuario.id]);

    if (produto.categoria === 'aluguel') {
      const cRes = await client.query(
        "SELECT * FROM estoque_contas WHERE produto_id = $1 AND status = 'disponivel' LIMIT 1 FOR UPDATE SKIP LOCKED",
        [produto.id]
      );
      const conta = cRes.rows[0];

      if (conta) {
        const agora = new Date();
        const fimAcesso = new Date(agora.getTime() + (produto.duracao_horas || 6) * 3600 * 1000);
        const dadosEntrega = `Login: ${conta.login_ferramenta} | Senha: ${conta.senha_ferramenta}`;

        await client.query("UPDATE estoque_contas SET status = 'em_uso' WHERE id = $1", [conta.id]);
        await client.query(
          `INSERT INTO pedidos (usuario_id, produto_id, conta_estoque_id, categoria, nome_servico, dados_entrega, valor, inicio_acesso, fim_acesso, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ativo')`,
          [usuario.id, produto.id, conta.id, produto.categoria, produto.nome, dadosEntrega, precoProduto, agora, fimAcesso]
        );

        await client.query('COMMIT');

        await notificarTelegram(
          `⚡ <b>NOVA ORDEM — ALUGUEL AUTOMÁTICO</b>\n\n` +
          `👤 <b>Lojista:</b> ${usuario.nome}\n` +
          `🛠 <b>Ferramenta:</b> ${produto.nome}\n` +
          `🔑 <b>Conta:</b> <code>${conta.login_ferramenta}</code>\n` +
          `💵 <b>Valor:</b> R$ ${precoProduto.toFixed(2)}`
        );

        res.json({
          mensagem: 'Aluguel liberado na hora!',
          novo_saldo: novoSaldo,
          dados_entrega: dadosEntrega,
          fim_acesso: fimAcesso.toISOString()
        });
      } else {
        const obsCliente = dado_cliente && dado_cliente.trim() ? ` (${dado_cliente.trim()})` : '';
        const dadosEntrega = `Aguardando liberação de Login/Senha pelo Administrador (${produto.duracao_horas || 6}h)${obsCliente}`;

        await client.query(
          `INSERT INTO pedidos (usuario_id, produto_id, categoria, nome_servico, dados_entrega, valor, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'processando')`,
          [usuario.id, produto.id, produto.categoria, produto.nome, dadosEntrega, precoProduto]
        );

        await client.query('COMMIT');

        await notificarTelegram(
          `🚨 <b>NOVA ORDEM — ALUGUEL PENDENTE</b>\n\n` +
          `👤 <b>Lojista:</b> ${usuario.nome}\n` +
          `📱 <b>WhatsApp:</b> ${usuario.whatsapp || 'Não informado'}\n` +
          `🛠 <b>Ferramenta:</b> ${produto.nome}\n` +
          `💵 <b>Valor:</b> R$ ${precoProduto.toFixed(2)}\n` +
          `⚠️ <i>Cofre vazio! Libere o acesso no Painel ADM.</i>`
        );

        res.json({
          mensagem: 'Pedido enviado! O tempo de horas começará a contar assim que o administrador liberar seu acesso.',
          novo_saldo: novoSaldo,
          dados_entrega: dadosEntrega
        });
      }
    } else {
      const dadosEntrega = `Dados enviados: ${dado_cliente ? dado_cliente.trim() : 'Solicitação padrão'}`;
      await client.query(
        `INSERT INTO pedidos (usuario_id, produto_id, categoria, nome_servico, dados_entrega, valor, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'processando')`,
        [usuario.id, produto.id, produto.categoria, produto.nome, dadosEntrega, precoProduto]
      );

      await client.query('COMMIT');

      await notificarTelegram(
        `📋 <b>NOVA ORDEM DE SERVIÇO (${produto.categoria.toUpperCase()})</b>\n\n` +
        `👤 <b>Lojista:</b> ${usuario.nome}\n` +
        `📱 <b>WhatsApp:</b> ${usuario.whatsapp || 'Não informado'}\n` +
        `📦 <b>Serviço:</b> ${produto.nome}\n` +
        `🔎 <b>Dados:</b> <code>${dado_cliente ? dado_cliente.trim() : 'Solicitação padrão'}</code>\n` +
        `💵 <b>Valor:</b> R$ ${precoProduto.toFixed(2)}`
      );

      res.json({
        mensagem: 'Ordem enviada para processamento no servidor!',
        novo_saldo: novoSaldo,
        dados_entrega: dadosEntrega
      });
    }
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ erro: 'Erro ao processar pedido.' });
  } finally {
    client.release();
  }
});

app.get('/api/meus-pedidos', autenticar, async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM pedidos WHERE usuario_id = $1 ORDER BY id DESC", [req.user.id]);
    res.json(result.rows.map(r => ({ ...r, valor: parseFloat(r.valor) })));
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.post('/api/pix/gerar', autenticar, async (req, res) => {
  try {
    const valor = parseFloat(req.body.valor);
    if (!valor || valor < 5) return res.status(400).json({ erro: 'Valor mínimo de recarga: R$ 5,00.' });

    const txid = 'SBTPIX' + Date.now() + Math.floor(100 + Math.random() * 899);
    const copiaECola = `00020126580014BR.GOV.BCB.PIX0136servidorbrasiltecnico@pix.com.br5204000053039865405${valor.toFixed(2)}5802BR5925SERVIDOR BRASIL TECNICO6009SAO PAULO62150511${txid}6304ABCD`;

    await pool.query("INSERT INTO transacoes_pix (usuario_id, txid, valor) VALUES ($1, $2, $3)", [req.user.id, txid, valor]);
    res.json({ txid, valor, copia_e_cola: copiaECola });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao gerar cobrança PIX.' });
  }
});

app.post('/api/pix/confirmar', autenticar, async (req, res) => {
  try {
    const { txid } = req.body;
    const tRes = await pool.query(
      `SELECT t.*, u.nome, u.whatsapp 
       FROM transacoes_pix t 
       JOIN usuarios u ON t.usuario_id = u.id 
       WHERE t.txid = $1 AND t.usuario_id = $2 AND t.status = 'pendente'`,
      [txid, req.user.id]
    );
    const tx = tRes.rows[0];
    if (!tx) return res.status(404).json({ erro: 'Transação não encontrada ou já enviada para análise.' });

    await pool.query("UPDATE transacoes_pix SET status = 'em_analise' WHERE id = $1", [tx.id]);

    await notificarTelegram(
      `💰 <b>SOLICITAÇÃO DE CRÉDITO (PIX)</b>\n\n` +
      `👤 <b>Lojista:</b> ${tx.nome}\n` +
      `📱 <b>WhatsApp:</b> ${tx.whatsapp || 'Não informado'}\n` +
      `💵 <b>Valor:</b> R$ ${parseFloat(tx.valor).toFixed(2)}\n` +
      `🆔 <b>TXID:</b> <code>${tx.txid}</code>\n\n` +
      `👉 <i>Confira o recebimento no banco e libere o saldo no Painel ADM.</i>`
    );

    res.json({ mensagem: 'Aviso de pagamento enviado! O administrador foi notificado e liberará seu saldo.' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao informar pagamento PIX.' });
  }
});

// ================= ROTAS ADM: RECARGAS PIX =================
app.get('/api/admin/pix', autenticar, apenasAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT t.*, u.nome AS lojista_nome, u.email AS lojista_email, u.whatsapp AS lojista_whatsapp 
       FROM transacoes_pix t 
       JOIN usuarios u ON t.usuario_id = u.id 
       ORDER BY t.id DESC`
    );
    res.json(result.rows.map(r => ({ ...r, valor: parseFloat(r.valor) })));
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.post('/api/admin/pix/:id/aprovar', autenticar, apenasAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const tRes = await client.query(
      "SELECT * FROM transacoes_pix WHERE id = $1 AND status != 'aprovado' FOR UPDATE",
      [req.params.id]
    );
    const tx = tRes.rows[0];
    if (!tx) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Transação não encontrada ou já aprovada.' });
    }

    await client.query("UPDATE transacoes_pix SET status = 'aprovado' WHERE id = $1", [tx.id]);
    const uRes = await client.query(
      "UPDATE usuarios SET saldo = saldo + $1 WHERE id = $2 RETURNING nome, saldo",
      [tx.valor, tx.usuario_id]
    );
    await client.query('COMMIT');

    const usuario = uRes.rows[0];
    if (usuario) {
      await notificarTelegram(
        `✅ <b>RECARGA PIX APROVADA</b>\n\n` +
        `👤 <b>Lojista:</b> ${usuario.nome}\n` +
        `💵 <b>Valor:</b> R$ ${parseFloat(tx.valor).toFixed(2)}\n` +
        `💳 <b>Novo Saldo:</b> R$ ${parseFloat(usuario.saldo).toFixed(2)}`
      );
    }

    res.json({ mensagem: `PIX de R$ ${parseFloat(tx.valor).toFixed(2)} aprovado e creditado com sucesso!` });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ erro: err.message });
  } finally {
    client.release();
  }
});

// ================= ROTAS ADM: CATÁLOGO DE PRODUTOS =================
app.post('/api/admin/sincronizar-catalogo', autenticar, apenasAdmin, async (req, res) => {
  try {
    await sincronizarCatalogoPadrao();
    res.json({ mensagem: 'Catálogo completo sincronizado com sucesso!' });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.post('/api/admin/produtos', autenticar, apenasAdmin, async (req, res) => {
  try {
    const { nome, categoria, descricao, preco, duracao_horas, requer_campo } = req.body;
    if (!nome || !categoria || !preco) {
      return res.status(400).json({ erro: 'Preencha nome, categoria e preço.' });
    }
    await pool.query(
      "INSERT INTO produtos (nome, categoria, descricao, preco, duracao_horas, requer_campo) VALUES ($1, $2, $3, $4, $5, $6)",
      [
        nome.trim(),
        categoria.trim(),
        descricao ? descricao.trim() : '',
        parseFloat(preco),
        duracao_horas ? parseInt(duracao_horas, 10) : null,
        requer_campo && requer_campo.trim() ? requer_campo.trim() : null
      ]
    );
    res.json({ mensagem: 'Item adicionado ao catálogo com sucesso!' });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.put('/api/admin/produtos/:id', autenticar, apenasAdmin, async (req, res) => {
  try {
    const { nome, categoria, descricao, preco, duracao_horas, requer_campo } = req.body;
    await pool.query(
      "UPDATE produtos SET nome = $1, categoria = $2, descricao = $3, preco = $4, duracao_horas = $5, requer_campo = $6 WHERE id = $7",
      [
        nome.trim(),
        categoria.trim(),
        descricao ? descricao.trim() : '',
        parseFloat(preco),
        duracao_horas ? parseInt(duracao_horas, 10) : null,
        requer_campo && requer_campo.trim() ? requer_campo.trim() : null,
        req.params.id
      ]
    );
    res.json({ mensagem: 'Item atualizado com sucesso!' });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.delete('/api/admin/produtos/:id', autenticar, apenasAdmin, async (req, res) => {
  try {
    await pool.query("DELETE FROM produtos WHERE id = $1", [req.params.id]);
    res.json({ mensagem: 'Item excluído do catálogo.' });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// ================= ROTAS ADM: PEDIDOS, ESTOQUE E USUÁRIOS =================
app.get('/api/admin/pedidos', autenticar, apenasAdmin, async (req, res) => {
  try {
    const sql = `
      SELECT p.*, pr.duracao_horas, u.nome AS lojista_nome, u.email AS lojista_email, u.whatsapp AS lojista_whatsapp
      FROM pedidos p
      JOIN usuarios u ON p.usuario_id = u.id
      LEFT JOIN produtos pr ON p.produto_id = pr.id
      ORDER BY p.id DESC
    `;
    const result = await pool.query(sql);
    res.json(result.rows.map(r => ({ ...r, valor: parseFloat(r.valor) })));
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.post('/api/admin/pedidos/:id/concluir', autenticar, apenasAdmin, async (req, res) => {
  try {
    const { resposta } = req.body;
    const pedidoId = req.params.id;
    if (!resposta || !resposta.trim()) return res.status(400).json({ erro: 'Digite o login/senha, link ou código de liberação.' });

    const pRes = await pool.query(
      "SELECT p.*, pr.duracao_horas FROM pedidos p LEFT JOIN produtos pr ON p.produto_id = pr.id WHERE p.id = $1",
      [pedidoId]
    );
    const pedido = pRes.rows[0];
    if (!pedido) return res.status(404).json({ erro: 'Pedido não encontrado.' });

    if (pedido.categoria === 'aluguel') {
      const horas = pedido.duracao_horas || 6;
      const agora = new Date();
      const fimAcesso = new Date(agora.getTime() + horas * 3600 * 1000);
      const novaEntrega = `Acesso Liberado (${horas}h): ${resposta.trim()}`;

      await pool.query(
        "UPDATE pedidos SET status = 'ativo', dados_entrega = $1, inicio_acesso = $2, fim_acesso = $3 WHERE id = $4",
        [novaEntrega, agora, fimAcesso, pedidoId]
      );
      res.json({ mensagem: `OS #${pedidoId} liberada! Contagem de ${horas} horas iniciada.` });
    } else {
      const novaEntrega = `${pedido.dados_entrega} | Resposta ADM: ${resposta.trim()}`;
      await pool.query("UPDATE pedidos SET status = 'concluido', dados_entrega = $1 WHERE id = $2", [novaEntrega, pedidoId]);
      res.json({ mensagem: `OS #${pedidoId} concluída e enviada ao painel do lojista!` });
    }
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.post('/api/admin/pedidos/:id/estornar', autenticar, apenasAdmin, async (req, res) => {
  try {
    const pedidoId = req.params.id;
    const pRes = await pool.query("SELECT * FROM pedidos WHERE id = $1", [pedidoId]);
    const pedido = pRes.rows[0];
    if (!pedido) return res.status(404).json({ erro: 'Pedido não encontrado.' });
    if (pedido.status === 'estornado') return res.status(400).json({ erro: 'Este pedido já foi estornado.' });

    const valorEstorno = parseFloat(pedido.valor);
    const novaEntrega = `${pedido.dados_entrega} | [ESTORNADO PELO ADM - Saldo devolvido]`;

    await pool.query("UPDATE pedidos SET status = 'estornado', dados_entrega = $1 WHERE id = $2", [novaEntrega, pedidoId]);
    await pool.query("UPDATE usuarios SET saldo = saldo + $1 WHERE id = $2", [valorEstorno, pedido.usuario_id]);

    if (pedido.conta_estoque_id) {
      await pool.query("UPDATE estoque_contas SET status = 'disponivel' WHERE id = $1", [pedido.conta_estoque_id]);
    }

    res.json({ mensagem: `OS #${pedidoId} estornada! R$ ${valorEstorno.toFixed(2)} devolvidos ao lojista.` });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.get('/api/admin/estoque', autenticar, apenasAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT e.*, p.nome AS produto_nome FROM estoque_contas e JOIN produtos p ON e.produto_id = p.id ORDER BY e.id DESC"
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.post('/api/admin/estoque', autenticar, apenasAdmin, async (req, res) => {
  try {
    const { produto_id, login_ferramenta, senha_ferramenta } = req.body;
    if (!produto_id || !login_ferramenta || !senha_ferramenta) {
      return res.status(400).json({ erro: 'Preencha ferramenta, login e senha.' });
    }
    await pool.query(
      "INSERT INTO estoque_contas (produto_id, login_ferramenta, senha_ferramenta) VALUES ($1, $2, $3)",
      [produto_id, login_ferramenta.trim(), senha_ferramenta.trim()]
    );
    res.json({ mensagem: 'Conta adicionada ao Cofre Próprio com sucesso!' });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.delete('/api/admin/estoque/:id', autenticar, apenasAdmin, async (req, res) => {
  try {
    await pool.query("DELETE FROM estoque_contas WHERE id = $1", [req.params.id]);
    res.json({ mensagem: 'Conta removida do cofre.' });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.get('/api/admin/usuarios', autenticar, apenasAdmin, async (req, res) => {
  try {
    const result = await pool.query("SELECT id, nome, whatsapp, email, saldo, is_admin, criado_em FROM usuarios ORDER BY id DESC");
    res.json(result.rows.map(u => ({ ...u, saldo: parseFloat(u.saldo) })));
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.post('/api/admin/usuarios/:id/creditar', autenticar, apenasAdmin, async (req, res) => {
  try {
    const valor = parseFloat(req.body.valor);
    if (!valor || valor === 0) return res.status(400).json({ erro: 'Informe um valor válido.' });

    const uRes = await pool.query(
      "UPDATE usuarios SET saldo = GREATEST(0, saldo + $1) WHERE id = $2 RETURNING nome, saldo",
      [valor, req.params.id]
    );
    const usuario = uRes.rows[0];

    if (usuario && valor > 0) {
      await notificarTelegram(
        `✅ <b>CRÉDITO ADICIONADO PELO ADM</b>\n\n` +
        `👤 <b>Lojista:</b> ${usuario.nome}\n` +
        `➕ <b>Valor Adicionado:</b> R$ ${valor.toFixed(2)}\n` +
        `💳 <b>Novo Saldo:</b> R$ ${parseFloat(usuario.saldo).toFixed(2)}`
      );
    }

    res.json({ mensagem: `Saldo ajustado em R$ ${valor.toFixed(2)} com sucesso!` });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

cron.schedule('* * * * *', async () => {
  try {
    const expirados = await pool.query("SELECT * FROM pedidos WHERE status = 'ativo' AND fim_acesso <= NOW()");
    for (const pedido of expirados.rows) {
      await pool.query("UPDATE pedidos SET status = 'expirado' WHERE id = $1", [pedido.id]);
      if (pedido.conta_estoque_id) {
        await pool.query("UPDATE estoque_contas SET status = 'disponivel' WHERE id = $1", [pedido.conta_estoque_id]);
      }
    }
  } catch (err) {
    console.error('Erro no cron de expiração:', err.message);
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🇧🇷 SERVIDOR BRASIL TÉCNICO OFICIAL RODANDO NA PORTA: ${PORT}`);
});
