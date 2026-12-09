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
const EMAIL_ADMIN_OFICIAL = 'jpfmsm4@gmail.com';
const SENHA_ADMIN_INICIAL = '@81532797JpfmSERVER';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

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
      produto_id INTEGER NOT NULL REFERENCES produtos(id),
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
        "UPDATE usuarios SET senha_hash = $1, is_admin = 1 WHERE email = $2",
        [senhaAdminHash, EMAIL_ADMIN_OFICIAL]
      );
    } else {
      await pool.query(
        "INSERT INTO usuarios (nome, whatsapp, email, senha_hash, saldo, is_admin) VALUES ($1, $2, $3, $4, $5, 1)",
        ['Administrador Oficial', '', EMAIL_ADMIN_OFICIAL, senhaAdminHash, 500.00]
      );
    }

    const resProd = await pool.query("SELECT COUNT(*) AS total FROM produtos");
    if (parseInt(resProd.rows[0].total, 10) === 0) {
      const catalogo = [
        ["Unlock Tool — 6 Horas", "aluguel", "FRP Samsung, Xiaomi Mi Cloud, Huawei, Oppo e Apple Ramdisk.", 15.00, 6, null],
        ["Chimera Tool Pro — 12 Horas", "aluguel", "Reparo avançado, códigos, certificado e firmware Samsung/Motorola.", 25.00, 12, null],
        ["TSM Pro Tool — 24 Horas", "aluguel", "Ferramenta rápida Qualcomm, MediaTek e remoção FRP em 1 clique.", 18.00, 24, null],
        ["EFT Pro Dongle — 12 Horas", "aluguel", "Suporte completo Samsung, Huawei, MTK e Qualcomm sem box física.", 16.00, 12, null],
        ["Unlock Tool — Licença 1 Ano", "licenca", "Ativação oficial de 12 meses vinculada ao seu usuário/e-mail.", 245.00, null, "Usuário ou E-mail Unlock Tool"],
        ["10 Créditos Chimera Tool", "licenca", "Créditos oficiais adicionados direto na sua conta Chimera.", 55.00, null, "Username Chimera"],
        ["Remoção Mi Cloud Brasil (Limpo)", "imei", "Desbloqueio definitivo via servidor para aparelhos Xiaomi nacionais.", 85.00, null, "IMEI (15 dígitos) ou Código Lock"],
        ["FRP Samsung via Servidor (IMEI/SN)", "imei", "Remoção de conta Google Samsung de qualquer binário via serial.", 40.00, null, "IMEI ou Número de Série (SN)"]
      ];
      for (const item of catalogo) {
        await pool.query(
          "INSERT INTO produtos (nome, categoria, descricao, preco, duracao_horas, requer_campo) VALUES ($1, $2, $3, $4, $5, $6)",
          item
        );
      }
    }
    console.log('🇧🇷 PostgreSQL conectado e conta administradora sincronizada!');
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
  try {
    const { produto_id, dado_cliente } = req.body;

    const uRes = await pool.query("SELECT * FROM usuarios WHERE id = $1", [req.user.id]);
    const usuario = uRes.rows[0];
    if (!usuario) return res.status(404).json({ erro: 'Usuário não encontrado.' });

    const pRes = await pool.query("SELECT * FROM produtos WHERE id = $1", [produto_id]);
    const produto = pRes.rows[0];
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });

    const saldoAtual = parseFloat(usuario.saldo);
    const precoProduto = parseFloat(produto.preco);

    if (saldoAtual < precoProduto) {
      return res.status(400).json({ erro: 'Saldo insuficiente. Adicione créditos via PIX.' });
    }

    if (produto.requer_campo && (!dado_cliente || !dado_cliente.trim())) {
      return res.status(400).json({ erro: `Informe: ${produto.requer_campo}` });
    }

    const novoSaldo = saldoAtual - precoProduto;

    if (produto.categoria === 'aluguel') {
      const cRes = await pool.query(
        "SELECT * FROM estoque_contas WHERE produto_id = $1 AND status = 'disponivel' LIMIT 1",
        [produto.id]
      );
      const conta = cRes.rows[0];
      await pool.query("UPDATE usuarios SET saldo = $1 WHERE id = $2", [novoSaldo, usuario.id]);

      if (conta) {
        const agora = new Date();
        const fimAcesso = new Date(agora.getTime() + (produto.duracao_horas || 6) * 3600 * 1000);
        const dadosEntrega = `Login: ${conta.login_ferramenta} | Senha: ${conta.senha_ferramenta}`;

        await pool.query("UPDATE estoque_contas SET status = 'em_uso' WHERE id = $1", [conta.id]);
        await pool.query(
          `INSERT INTO pedidos (usuario_id, produto_id, conta_estoque_id, categoria, nome_servico, dados_entrega, valor, inicio_acesso, fim_acesso, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ativo')`,
          [usuario.id, produto.id, conta.id, produto.categoria, produto.nome, dadosEntrega, precoProduto, agora, fimAcesso]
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

        await pool.query(
          `INSERT INTO pedidos (usuario_id, produto_id, categoria, nome_servico, dados_entrega, valor, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'processando')`,
          [usuario.id, produto.id, produto.categoria, produto.nome, dadosEntrega, precoProduto]
        );

        res.json({
          mensagem: 'Pedido enviado! O tempo de horas começará a contar assim que o administrador liberar seu acesso.',
          novo_saldo: novoSaldo,
          dados_entrega: dadosEntrega
        });
      }
    } else {
      const dadosEntrega = `Dados enviados: ${dado_cliente.trim()}`;
      await pool.query("UPDATE usuarios SET saldo = $1 WHERE id = $2", [novoSaldo, usuario.id]);
      await pool.query(
        `INSERT INTO pedidos (usuario_id, produto_id, categoria, nome_servico, dados_entrega, valor, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'processando')`,
        [usuario.id, produto.id, produto.categoria, produto.nome, dadosEntrega, precoProduto]
      );

      res.json({
        mensagem: 'Ordem enviada para processamento no servidor!',
        novo_saldo: novoSaldo,
        dados_entrega: dadosEntrega
      });
    }
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao processar pedido.' });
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

app.post('/api/pix/confirmar', async (req, res) => {
  try {
    const { txid } = req.body;
    const tRes = await pool.query("SELECT * FROM transacoes_pix WHERE txid = $1 AND status = 'pendente'", [txid]);
    const tx = tRes.rows[0];
    if (!tx) return res.status(404).json({ erro: 'Transação não encontrada ou já paga.' });

    await pool.query("UPDATE transacoes_pix SET status = 'aprovado' WHERE id = $1", [tx.id]);
    await pool.query("UPDATE usuarios SET saldo = saldo + $1 WHERE id = $2", [tx.valor, tx.usuario_id]);
    res.json({ mensagem: 'Pagamento PIX confirmado e saldo creditado na hora!' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao confirmar PIX.' });
  }
});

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
    if (!resposta || !resposta.trim()) return res.status(400).json({ erro: 'Digite o login/senha ou código de liberação.' });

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

    await pool.query("UPDATE usuarios SET saldo = saldo + $1 WHERE id = $2", [valor, req.params.id]);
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
