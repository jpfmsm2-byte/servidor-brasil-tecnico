const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cron = require('node-cron');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'CHAVE_SECRETA_SERVIDOR_BRASIL_TECNICO_2026';
const EMAIL_ADMIN_OFICIAL = 'jpfmsm4@gmail.com';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const db = new sqlite3.Database('./servidor_brasil_tecnico.db', (err) => {
  if (err) console.error('Erro ao abrir banco de dados:', err.message);
  else console.log('🇧🇷 Banco de dados Servidor Brasil Técnico conectado!');
});

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    whatsapp TEXT,
    email TEXT UNIQUE NOT NULL,
    senha_hash TEXT NOT NULL,
    saldo REAL DEFAULT 0.00,
    is_admin INTEGER DEFAULT 0,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS produtos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    categoria TEXT NOT NULL,
    descricao TEXT,
    preco REAL NOT NULL,
    duracao_horas INTEGER,
    requer_campo TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS estoque_contas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    produto_id INTEGER NOT NULL,
    login_ferramenta TEXT NOT NULL,
    senha_ferramenta TEXT NOT NULL,
    status TEXT DEFAULT 'disponivel',
    FOREIGN KEY(produto_id) REFERENCES produtos(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS pedidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL,
    produto_id INTEGER NOT NULL,
    conta_estoque_id INTEGER,
    categoria TEXT NOT NULL,
    nome_servico TEXT NOT NULL,
    dados_entrega TEXT NOT NULL,
    valor REAL NOT NULL,
    inicio_acesso DATETIME DEFAULT CURRENT_TIMESTAMP,
    fim_acesso DATETIME,
    status TEXT DEFAULT 'ativo',
    FOREIGN KEY(usuario_id) REFERENCES usuarios(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS transacoes_pix (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL,
    txid TEXT UNIQUE NOT NULL,
    valor REAL NOT NULL,
    status TEXT DEFAULT 'pendente',
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.get("SELECT COUNT(*) as total FROM produtos", (err, row) => {
    if (row && row.total === 0) {
      const stmtProd = db.prepare("INSERT INTO produtos (nome, categoria, descricao, preco, duracao_horas, requer_campo) VALUES (?, ?, ?, ?, ?, ?)");
      stmtProd.run("Unlock Tool — 6 Horas", "aluguel", "FRP Samsung, Xiaomi Mi Cloud, Huawei, Oppo e Apple Ramdisk.", 15.00, 6, null);
      stmtProd.run("Chimera Tool Pro — 12 Horas", "aluguel", "Reparo avançado, códigos, certificado e firmware Samsung/Motorola.", 25.00, 12, null);
      stmtProd.run("TSM Pro Tool — 24 Horas", "aluguel", "Ferramenta rápida Qualcomm, MediaTek e remoção FRP em 1 clique.", 18.00, 24, null);
      stmtProd.run("EFT Pro Dongle — 12 Horas", "aluguel", "Suporte completo Samsung, Huawei, MTK e Qualcomm sem box física.", 16.00, 12, null);
      stmtProd.run("Unlock Tool — Licença 1 Ano", "licenca", "Ativação oficial de 12 meses vinculada ao seu usuário/e-mail.", 245.00, null, "Usuário ou E-mail Unlock Tool");
      stmtProd.run("10 Créditos Chimera Tool", "licenca", "Créditos oficiais adicionados direto na sua conta Chimera.", 55.00, null, "Username Chimera");
      stmtProd.run("Remoção Mi Cloud Brasil (Limpo)", "imei", "Desbloqueio definitivo via servidor para aparelhos Xiaomi nacionais.", 85.00, null, "IMEI (15 dígitos) ou Código Lock");
      stmtProd.run("FRP Samsung via Servidor (IMEI/SN)", "imei", "Remoção de conta Google Samsung de qualquer binário via serial.", 40.00, null, "IMEI ou Número de Série (SN)");
      stmtProd.finalize();
    }
  });
});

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

// ================= ROTAS PÚBLICAS E LOJISTA =================

app.post('/api/cadastro', (req, res) => {
  const { nome, whatsapp, email, senha } = req.body;
  if (!nome || !email || !senha) return res.status(400).json({ erro: 'Preencha todos os campos obrigatórios.' });

  const senhaHash = bcrypt.hashSync(senha, 10);
  const emailLimpo = email.trim().toLowerCase();
  const isAdmin = (emailLimpo === EMAIL_ADMIN_OFICIAL) ? 1 : 0;
  const saldoInicial = isAdmin ? 500.00 : 0.00;

  db.run(
    "INSERT INTO usuarios (nome, whatsapp, email, senha_hash, saldo, is_admin) VALUES (?, ?, ?, ?, ?, ?)",
    [nome.trim(), whatsapp || '', emailLimpo, senhaHash, saldoInicial, isAdmin],
    function (err) {
      if (err) return res.status(400).json({ erro: 'Este e-mail já está cadastrado.' });

      const token = jwt.sign({ id: this.lastID, email: emailLimpo, is_admin: isAdmin }, JWT_SECRET, { expiresIn: '7d' });
      res.json({
        mensagem: 'Conta criada com sucesso!',
        token,
        usuario: { id: this.lastID, nome: nome.trim(), email: emailLimpo, saldo: saldoInicial, is_admin: isAdmin }
      });
    }
  );
});

app.post('/api/login', (req, res) => {
  const { email, senha } = req.body;
  if (!email || !senha) return res.status(400).json({ erro: 'Informe e-mail e senha.' });

  const emailLimpo = email.trim().toLowerCase();

  db.get("SELECT * FROM usuarios WHERE email = ?", [emailLimpo], (err, user) => {
    if (err || !user) return res.status(400).json({ erro: 'E-mail ou senha incorretos.' });

    const senhaValida = bcrypt.compareSync(senha, user.senha_hash);
    if (!senhaValida) return res.status(400).json({ erro: 'E-mail ou senha incorretos.' });

    const isAdmin = (user.email === EMAIL_ADMIN_OFICIAL) ? 1 : 0;
    if (user.is_admin !== isAdmin) {
      db.run("UPDATE usuarios SET is_admin = ? WHERE id = ?", [isAdmin, user.id]);
    }

    const token = jwt.sign({ id: user.id, email: user.email, is_admin: isAdmin }, JWT_SECRET, { expiresIn: '7d' });
    res.json({
      token,
      usuario: { id: user.id, nome: user.nome, email: user.email, saldo: user.saldo, is_admin: isAdmin }
    });
  });
});

app.get('/api/perfil', autenticar, (req, res) => {
  db.get("SELECT id, nome, whatsapp, email, saldo, is_admin FROM usuarios WHERE id = ?", [req.user.id], (err, user) => {
    if (!user) return res.status(404).json({ erro: 'Usuário não encontrado.' });
    user.is_admin = (user.email === EMAIL_ADMIN_OFICIAL) ? 1 : 0;
    res.json(user);
  });
});

app.post('/api/alterar-senha', autenticar, (req, res) => {
  const { senha_atual, nova_senha } = req.body;
  if (!senha_atual || !nova_senha) return res.status(400).json({ erro: 'Informe a senha atual e a nova senha.' });
  if (nova_senha.length < 4) return res.status(400).json({ erro: 'A nova senha deve ter pelo menos 4 caracteres.' });

  db.get("SELECT * FROM usuarios WHERE id = ?", [req.user.id], (err, user) => {
    if (!user) return res.status(404).json({ erro: 'Usuário não encontrado.' });

    const senhaValida = bcrypt.compareSync(senha_atual, user.senha_hash);
    if (!senhaValida) return res.status(400).json({ erro: 'A senha atual está incorreta.' });

    const novoHash = bcrypt.hashSync(nova_senha, 10);
    db.run("UPDATE usuarios SET senha_hash = ? WHERE id = ?", [novoHash, user.id], function (err) {
      if (err) return res.status(500).json({ erro: 'Erro ao atualizar a senha.' });
      res.json({ mensagem: 'Senha alterada com sucesso!' });
    });
  });
});

app.get('/api/produtos', (req, res) => {
  db.all("SELECT * FROM produtos", [], (err, rows) => {
    if (err) return res.status(500).json({ erro: err.message });
    res.json(rows);
  });
});

app.post('/api/comprar', autenticar, (req, res) => {
  const { produto_id, dado_cliente } = req.body;

  db.get("SELECT * FROM usuarios WHERE id = ?", [req.user.id], (err, usuario) => {
    if (!usuario) return res.status(404).json({ erro: 'Usuário não encontrado.' });

    db.get("SELECT * FROM produtos WHERE id = ?", [produto_id], (err, produto) => {
      if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });
      if (usuario.saldo < produto.preco) return res.status(400).json({ erro: 'Saldo insuficiente. Adicione créditos via PIX.' });

      if (produto.requer_campo && (!dado_cliente || !dado_cliente.trim())) {
        return res.status(400).json({ erro: `Informe: ${produto.requer_campo}` });
      }

      if (produto.categoria === 'aluguel') {
        db.get("SELECT * FROM estoque_contas WHERE produto_id = ? AND status = 'disponivel' LIMIT 1", [produto.id], (err, conta) => {
          const novoSaldo = usuario.saldo - produto.preco;
          const fimAcesso = new Date(Date.now() + (produto.duracao_horas || 6) * 3600 * 1000).toISOString();

          db.run("UPDATE usuarios SET saldo = ? WHERE id = ?", [novoSaldo, usuario.id]);

          if (conta) {
            const dadosEntrega = `Login: ${conta.login_ferramenta} | Senha: ${conta.senha_ferramenta}`;
            db.run("UPDATE estoque_contas SET status = 'em_uso' WHERE id = ?", [conta.id]);

            db.run(
              `INSERT INTO pedidos (usuario_id, produto_id, conta_estoque_id, categoria, nome_servico, dados_entrega, valor, fim_acesso, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ativo')`,
              [usuario.id, produto.id, conta.id, produto.categoria, produto.nome, dadosEntrega, produto.preco, fimAcesso],
              function (err) {
                res.json({
                  mensagem: 'Aluguel liberado!',
                  novo_saldo: novoSaldo,
                  dados_entrega: dadosEntrega,
                  fim_acesso: fimAcesso
                });
              }
            );
          } else {
            const obsCliente = dado_cliente && dado_cliente.trim() ? ` (${dado_cliente.trim()})` : '';
            const dadosEntrega = `Aguardando envio de Login/Senha pelo Administrador${obsCliente}`;

            db.run(
              `INSERT INTO pedidos (usuario_id, produto_id, categoria, nome_servico, dados_entrega, valor, fim_acesso, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'processando')`,
              [usuario.id, produto.id, produto.categoria, produto.nome, dadosEntrega, produto.preco, fimAcesso],
              function (err) {
                res.json({
                  mensagem: 'Pedido de aluguel enviado! O administrador vai liberar seu login e senha em instantes.',
                  novo_saldo: novoSaldo,
                  dados_entrega: dadosEntrega
                });
              }
            );
          }
        });
      } else {
        const novoSaldo = usuario.saldo - produto.preco;
        const dadosEntrega = `Dados enviados: ${dado_cliente.trim()}`;

        db.run("UPDATE usuarios SET saldo = ? WHERE id = ?", [novoSaldo, usuario.id]);
        db.run(
          `INSERT INTO pedidos (usuario_id, produto_id, categoria, nome_servico, dados_entrega, valor, status)
           VALUES (?, ?, ?, ?, ?, ?, 'processando')`,
          [usuario.id, produto.id, produto.categoria, produto.nome, dadosEntrega, produto.preco],
          function (err) {
            res.json({
              mensagem: 'Ordem enviada para processamento no servidor!',
              novo_saldo: novoSaldo,
              dados_entrega: dadosEntrega
            });
          }
        );
      }
    });
  });
});

app.get('/api/meus-pedidos', autenticar, (req, res) => {
  db.all("SELECT * FROM pedidos WHERE usuario_id = ? ORDER BY id DESC", [req.user.id], (err, rows) => {
    if (err) return res.status(500).json({ erro: err.message });
    res.json(rows);
  });
});

app.post('/api/pix/gerar', autenticar, (req, res) => {
  const valor = parseFloat(req.body.valor);
  if (!valor || valor < 5) return res.status(400).json({ erro: 'Valor mínimo de recarga: R$ 5,00.' });

  const txid = 'SBTPIX' + Date.now() + Math.floor(100 + Math.random() * 899);
  const copiaECola = `00020126580014BR.GOV.BCB.PIX0136servidorbrasiltecnico@pix.com.br5204000053039865405${valor.toFixed(2)}5802BR5925SERVIDOR BRASIL TECNICO6009SAO PAULO62150511${txid}6304ABCD`;

  db.run("INSERT INTO transacoes_pix (usuario_id, txid, valor) VALUES (?, ?, ?)", [req.user.id, txid, valor], function (err) {
    if (err) return res.status(500).json({ erro: 'Erro ao gerar cobrança PIX.' });
    res.json({ txid, valor, copia_e_cola: copiaECola });
  });
});

app.post('/api/pix/confirmar', (req, res) => {
  const { txid } = req.body;
  db.get("SELECT * FROM transacoes_pix WHERE txid = ? AND status = 'pendente'", [txid], (err, tx) => {
    if (!tx) return res.status(404).json({ erro: 'Transação não encontrada ou já paga.' });

    db.run("UPDATE transacoes_pix SET status = 'aprovado' WHERE id = ?", [tx.id]);
    db.run("UPDATE usuarios SET saldo = saldo + ? WHERE id = ?", [tx.valor, tx.usuario_id], () => {
      res.json({ mensagem: 'Pagamento PIX confirmado e saldo creditado na hora!' });
    });
  });
});

// ================= ROTAS DO PAINEL ADMINISTRATIVO =================

app.get('/api/admin/pedidos', autenticar, apenasAdmin, (req, res) => {
  const sql = `
    SELECT p.*, u.nome as lojista_nome, u.email as lojista_email, u.whatsapp as lojista_whatsapp
    FROM pedidos p
    JOIN usuarios u ON p.usuario_id = u.id
    ORDER BY p.id DESC
  `;
  db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ erro: err.message });
    res.json(rows || []);
  });
});

app.post('/api/admin/pedidos/:id/concluir', autenticar, apenasAdmin, (req, res) => {
  const { resposta } = req.body;
  const pedidoId = req.params.id;
  if (!resposta || !resposta.trim()) return res.status(400).json({ erro: 'Digite o login/senha ou código de liberação.' });

  db.get("SELECT * FROM pedidos WHERE id = ?", [pedidoId], (err, pedido) => {
    if (!pedido) return res.status(404).json({ erro: 'Pedido não encontrado.' });

    const novaEntrega = pedido.categoria === 'aluguel'
      ? `Acesso Liberado: ${resposta.trim()}`
      : `${pedido.dados_entrega} | Resposta ADM: ${resposta.trim()}`;

    const novoStatus = pedido.categoria === 'aluguel' ? 'ativo' : 'concluido';

    db.run(
      "UPDATE pedidos SET status = ?, dados_entrega = ? WHERE id = ?",
      [novoStatus, novaEntrega, pedidoId],
      function (err) {
        if (err) return res.status(500).json({ erro: err.message });
        res.json({ mensagem: `OS #${pedidoId} liberada e enviada ao painel do lojista!` });
      }
    );
  });
});

app.post('/api/admin/pedidos/:id/estornar', autenticar, apenasAdmin, (req, res) => {
  const pedidoId = req.params.id;

  db.get("SELECT * FROM pedidos WHERE id = ?", [pedidoId], (err, pedido) => {
    if (!pedido) return res.status(404).json({ erro: 'Pedido não encontrado.' });
    if (pedido.status === 'estornado') return res.status(400).json({ erro: 'Este pedido já foi estornado.' });

    const novaEntrega = `${pedido.dados_entrega} | [ESTORNADO PELO ADM - Saldo devolvido]`;
    db.run("UPDATE pedidos SET status = 'estornado', dados_entrega = ? WHERE id = ?", [novaEntrega, pedidoId]);
    db.run("UPDATE usuarios SET saldo = saldo + ? WHERE id = ?", [pedido.valor, pedido.usuario_id]);

    if (pedido.conta_estoque_id) {
      db.run("UPDATE estoque_contas SET status = 'disponivel' WHERE id = ?", [pedido.conta_estoque_id]);
    }

    res.json({ mensagem: `OS #${pedidoId} estornada! R$ ${pedido.valor.toFixed(2)} devolvidos ao lojista.` });
  });
});

app.get('/api/admin/estoque', autenticar, apenasAdmin, (req, res) => {
  db.all(`SELECT e.*, p.nome as produto_nome FROM estoque_contas e JOIN produtos p ON e.produto_id = p.id ORDER BY e.id DESC`, [], (err, rows) => {
    res.json(rows || []);
  });
});

app.post('/api/admin/estoque', autenticar, apenasAdmin, (req, res) => {
  const { produto_id, login_ferramenta, senha_ferramenta } = req.body;
  if (!produto_id || !login_ferramenta || !senha_ferramenta) {
    return res.status(400).json({ erro: 'Preencha ferramenta, login e senha.' });
  }
  db.run(
    "INSERT INTO estoque_contas (produto_id, login_ferramenta, senha_ferramenta) VALUES (?, ?, ?)",
    [produto_id, login_ferramenta.trim(), senha_ferramenta.trim()],
    function (err) {
      if (err) return res.status(500).json({ erro: err.message });
      res.json({ mensagem: 'Conta adicionada ao Cofre Próprio com sucesso!' });
    }
  );
});

app.delete('/api/admin/estoque/:id', autenticar, apenasAdmin, (req, res) => {
  db.run("DELETE FROM estoque_contas WHERE id = ?", [req.params.id], function (err) {
    if (err) return res.status(500).json({ erro: err.message });
    res.json({ mensagem: 'Conta removida do cofre.' });
  });
});

app.get('/api/admin/usuarios', autenticar, apenasAdmin, (req, res) => {
  db.all("SELECT id, nome, whatsapp, email, saldo, is_admin, criado_em FROM usuarios ORDER BY id DESC", [], (err, rows) => {
    if (err) return res.status(500).json({ erro: err.message });
    res.json(rows || []);
  });
});

app.post('/api/admin/usuarios/:id/creditar', autenticar, apenasAdmin, (req, res) => {
  const valor = parseFloat(req.body.valor);
  if (!valor || valor === 0) return res.status(400).json({ erro: 'Informe um valor válido.' });

  db.run("UPDATE usuarios SET saldo = saldo + ? WHERE id = ?", [valor, req.params.id], function (err) {
    if (err) return res.status(500).json({ erro: err.message });
    res.json({ mensagem: `Saldo ajustado em R$ ${valor.toFixed(2)} com sucesso!` });
  });
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

cron.schedule('* * * * *', () => {
  const agora = new Date().toISOString();
  db.all("SELECT * FROM pedidos WHERE status = 'ativo' AND fim_acesso <= ?", [agora], (err, expirados) => {
    if (expirados && expirados.length > 0) {
      expirados.forEach(pedido => {
        db.run("UPDATE pedidos SET status = 'expirado' WHERE id = ?", [pedido.id]);
        if (pedido.conta_estoque_id) {
          db.run("UPDATE estoque_contas SET status = 'disponivel' WHERE id = ?", [pedido.conta_estoque_id]);
        }
      });
    }
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🇧🇷 SERVIDOR BRASIL TÉCNICO OFICIAL RODANDO NA PORTA: ${PORT}`);
});
