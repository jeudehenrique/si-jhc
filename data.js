/* Camada de dados e login.
   Modo online (Supabase): liga sozinho quando config.js tem a URL e a chave pública do projeto.
   Modo teste: sem configuração, os dados ficam só neste navegador. */
// link de "recuperar senha" do e-mail: guarda antes de o Supabase limpar o endereço
const SI_RECOVERY = /type=recovery/.test(location.hash);
const DB = (() => {
  const cfg = window.JH_CONFIG || {};
  const configured = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  const online = configured && !!window.supabase;
  // configurado, mas a biblioteca do Supabase não carregou (sem internet ou bloqueio)
  const configError = configured && !online;
  const LOCAL = 'jh-escritorio-v1', SESSION = 'jh-sessao', MANTER = 'jh-si:manter-conectado';

  /* "Lembrar neste dispositivo" (igual ao CRM): marcado, a sessão fica salva neste aparelho e a pessoa não precisa entrar de novo.
     Desmarcado, a sessão some quando a janela do navegador é fechada. */
  const manter = () => { try { return localStorage.getItem(MANTER) !== '0'; } catch { return true; } };
  const definirManter = v => { try { localStorage.setItem(MANTER, v ? '1' : '0'); } catch {} };
  const armazenamento = {
    getItem(k) { try { return sessionStorage.getItem(k) ?? localStorage.getItem(k); } catch { return null; } },
    setItem(k, v) {
      try {
        const alvo = manter() ? localStorage : sessionStorage, outro = alvo === localStorage ? sessionStorage : localStorage;
        outro.removeItem(k); alvo.setItem(k, v);
      } catch {}
    },
    removeItem(k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch {} }
  };
  const sb = online ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { storage: armazenamento, persistSession: true, autoRefreshToken: true } }) : null;

  /* Tabelas, na ordem de criação (pais antes dos filhos). Ao apagar, a ordem se inverte.
     "optional": a tabela pode não existir ainda no Supabase (migração não rodada);
     nesse caso o resto do app continua funcionando e essa parte só não é salva. */
  const TABLES = [
    { key: 'clients', table: 'clients', order: 'created_at',
      to: c => ({ id: c.id, name: c.name, phone: c.phone || null, start_date: c.startDate || null, notes: c.notes || null,
        services: c.services || {}, fee: Number(c.fee) || 0, pay_days: c.payDays || [] }),
      from: r => ({ id: r.id, name: r.name, phone: r.phone || '', startDate: r.start_date || '', notes: r.notes || '',
        services: r.services || {}, fee: Number(r.fee) || 0, payDays: r.pay_days || [] }) },
    { key: 'demands', table: 'demands',
      to: d => ({ id: d.id, client_id: d.clientId, description: d.desc, room: d.room, priority: d.priority, due: d.due,
        status: d.status, owner: d.owner, delegable: !!d.delegable, created_at: d.createdAt, done_at: d.doneAt || null }),
      from: r => ({ id: r.id, clientId: r.client_id, desc: r.description, room: r.room, priority: r.priority, due: r.due,
        status: r.status, owner: r.owner, delegable: r.delegable, createdAt: r.created_at, doneAt: r.done_at }) },
    { key: 'posts', table: 'posts', optional: true,
      to: p => ({ id: p.id, client_id: p.clientId, title: p.title, type: p.type, network: p.network || null,
        publish_date: p.publishDate, delivery_date: p.deliveryDate, status: p.status, link: p.link || null,
        demand_id: p.demandId || null, created_at: p.createdAt }),
      from: r => ({ id: r.id, clientId: r.client_id, title: r.title, type: r.type, network: r.network || '',
        publishDate: r.publish_date, deliveryDate: r.delivery_date, status: r.status, link: r.link || '',
        demandId: r.demand_id || null, createdAt: r.created_at }) },
    { key: 'goals', table: 'goals', optional: true, order: 'created_at',
      to: g => ({ id: g.id, name: g.name, period: g.period, target: Number(g.target) || 0, source: g.source, created_at: g.createdAt }),
      from: r => ({ id: r.id, name: r.name, period: r.period, target: Number(r.target), source: r.source, createdAt: r.created_at }) },
    { key: 'goalLogs', table: 'goal_logs', optional: true,
      to: l => ({ id: l.id, goal_id: l.goalId, log_date: l.date, amount: Math.round(Number(l.amount) || 0), created_at: l.createdAt }),
      from: r => ({ id: r.id, goalId: r.goal_id, date: r.log_date, amount: r.amount, createdAt: r.created_at }) },
    // status dos agentes: quem escreve são os próprios agentes (si-ponte); a SI só lê
    { key: 'agents', table: 'agents', optional: true,
      to: a => ({ id: a.id, key: a.key, status: a.status, task: a.task || null, updated_at: a.updatedAt }),
      from: r => ({ id: r.id, key: r.key, status: r.status, task: r.task || '', updatedAt: r.updated_at }) },
    { key: 'costs', table: 'costs', optional: true, order: 'created_at',
      to: c => ({ id: c.id, name: c.name, category: c.category, kind: c.kind, amount: Number(c.amount) || 0,
        date: c.date || null, valid_until: c.validUntil || null, pay_day: c.payDay || null, active: c.active !== false, created_at: c.createdAt }),
      from: r => ({ id: r.id, name: r.name, category: r.category, kind: r.kind, amount: Number(r.amount),
        date: r.date || null, validUntil: r.valid_until || null, payDay: r.pay_day || null, active: r.active, createdAt: r.created_at }) },
    { key: 'receipts', table: 'receipts', optional: true,
      to: r => ({ id: r.id, client_id: r.clientId || null, description: r.description, kind: r.kind, amount: Number(r.amount) || 0,
        month: r.month || null, installment: r.installment ?? null, due_date: r.dueDate, paid_at: r.paidAt || null, created_at: r.createdAt }),
      from: r => ({ id: r.id, clientId: r.client_id || null, description: r.description, kind: r.kind, amount: Number(r.amount),
        month: r.month || null, installment: r.installment ?? null, dueDate: r.due_date, paidAt: r.paid_at || null, createdAt: r.created_at }) },
    // gastos pessoais (temporário): ficam separados dos custos da empresa
    { key: 'gastosPessoais', table: 'gastos_pessoais', optional: true, order: 'date',
      to: g => ({ id: g.id, date: g.date, category: g.category, card: g.card || null, description: g.description || '', amount: Number(g.amount) || 0, created_at: g.createdAt }),
      from: r => ({ id: r.id, date: r.date, category: r.category, card: r.card || null, description: r.description || '', amount: Number(r.amount) || 0, createdAt: r.created_at }) },
    // resumo do Painel Meta Ads: só LEITURA aqui (o script sync-meta.mjs é quem escreve)
    { key: 'ads', table: 'ads_accounts', optional: true, readonly: true,
      to: a => ({ id: a.id }),
      from: r => ({ id: r.id, company: r.company, accountName: r.account_name, spendToday: r.spend_today === null ? null : Number(r.spend_today),
        spend7d: r.spend_7d === null ? null : Number(r.spend_7d), spendMonth: r.spend_month === null ? null : Number(r.spend_month),
        results7d: r.results_7d, costPerResult: r.cost_per_result === null ? null : Number(r.cost_per_result),
        funds: r.funds === null ? null : Number(r.funds), fundsType: r.funds_type, fundsLevel: r.funds_level, delivery: r.delivery, syncedAt: r.synced_at }) },
    // números do CRM (Agente 7): só LEITURA aqui; o CRM escreve com a chave secreta dele (tabela metricas_crm)
    { key: 'crm', table: 'metricas_crm', optional: true, readonly: true,
      to: m => ({ id: m.id }),
      from: r => ({ id: r.chave, dados: r.dados || {}, updatedAt: r.atualizado_em }) },
    // CRM na nuvem (mesmo banco da SI): só LEITURA. Mostra o funil real do CRM que você usa no link.
    { key: 'crmEmpresas', table: 'empresas', optional: true, readonly: true,
      to: e => ({ id: e.id }),
      from: r => { const d = r.dados || {}; return { id: r.id, nome: d.nome_empresa, status: d.status, dataCadastro: d.data_cadastro, proximoFollowup: d.proximo_followup }; } },
    { key: 'crmMensagens', table: 'mensagens', optional: true, readonly: true,
      to: m => ({ id: m.id }),
      from: r => { const d = r.dados || {}; return { id: r.id, empresaId: d.empresa_id, direcao: d.direcao, enviadoEm: d.data_envio }; } },
    { key: 'crmEtapas', table: 'etapas', optional: true, readonly: true,
      to: e => ({ id: e.id }),
      from: r => { const d = r.dados || {}; return { id: r.id, nome: d.nome, ordem: d.ordem }; } },
    { key: 'settings', table: 'settings', optional: true,
      to: s => ({ id: s.id, key: s.key, data: s.data || {} }),
      from: r => ({ id: r.id, key: r.key, data: r.data || {} }) }
  ];
  const ok = Object.fromEntries(TABLES.map(t => [t.key, true]));
  const emptyData = () => Object.fromEntries(TABLES.map(t => [t.key, []]));

  function readLocal() {
    try {
      const s = JSON.parse(localStorage.getItem(LOCAL));
      if (!s || !Array.isArray(s.clients)) return null;
      return Object.fromEntries(TABLES.map(t => [t.key, s[t.key] || []]));
    } catch { return null; }
  }

  /* Sincronização: guarda a última versão salva no banco e, a cada mudança,
     envia só o que mudou (novos/alterados) e apaga o que foi removido.
     Se falhar, a versão salva não muda, então a próxima gravação tenta de novo. */
  let snap = null;
  let queue = Promise.resolve();
  const snapshot = s => Object.fromEntries(TABLES.map(t => [t.key, new Map((s[t.key] || []).map(x => [x.id, JSON.stringify(t.to(x))]))]));
  const changed = (prev, next) => [...next].filter(([id, j]) => prev.get(id) !== j).map(([, j]) => JSON.parse(j));
  const removed = (prev, next) => [...prev.keys()].filter(id => !next.has(id));
  const check = ({ error }) => { if (error) throw error; };

  async function push(next) {
    const prev = snap || snapshot(emptyData());
    const live = TABLES.filter(t => ok[t.key] && !t.readonly);
    for (const t of live) {
      const up = changed(prev[t.key], next[t.key]);
      if (up.length) check(await sb.from(t.table).upsert(up));
    }
    for (const t of [...live].reverse()) {
      const del = removed(prev[t.key], next[t.key]);
      if (del.length) check(await sb.from(t.table).delete().in('id', del));
    }
    snap = next;
  }

  function loginMessage(err) {
    const m = (err && err.message) || '';
    if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/email not confirmed/i.test(m)) return 'Este e-mail ainda não foi confirmado no Supabase.';
    if (/fetch|network/i.test(m)) return 'Sem conexão com o servidor. Verifique a internet.';
    return 'Não foi possível entrar: ' + m;
  }

  return {
    online, configError, localData: readLocal,
    // true quando a tabela existe no banco (ou no modo teste)
    ready: key => ok[key] !== false,
    // espera terminar as gravações que estão na fila
    idle: () => queue,
    async user() {
      if (!online) return localStorage.getItem(SESSION);
      const { data } = await sb.auth.getSession();
      return data.session?.user?.email || null;
    },
    manterConectado: manter,
    async login(email, password, lembrar = true) {
      definirManter(lembrar);
      if (!online) { localStorage.setItem(SESSION, email); return; }
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(loginMessage(error));
    },
    // entra com a conta Google (o Google mostra as contas já conectadas no aparelho para escolher)
    async loginGoogle(lembrar = true) {
      if (!online) throw new Error('O login com Google funciona só com o banco online.');
      definirManter(lembrar);
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
      if (error) throw new Error(/provider|not enabled|unsupported/i.test(error.message) ? 'O login com Google ainda não está ativado neste projeto.' : 'Não consegui abrir o Google: ' + error.message);
    },
    async setPassword(password) {
      if (!online) return;
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw new Error(/same|different/i.test(error.message) ? 'Escolha uma senha diferente da anterior.' : /weak|short|least/i.test(error.message) ? 'Senha muito curta ou fraca. Use pelo menos 8 caracteres.' : 'Não consegui salvar a senha: ' + error.message);
    },
    async resetPassword(email) {
      if (!online) throw new Error('A recuperação de senha funciona só com o banco online.');
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      if (error) throw new Error(/rate|too many|seconds/i.test(error.message) ? 'Já enviamos um e-mail há pouco. Espere um minuto e tente de novo.' : 'Não consegui enviar o e-mail: ' + error.message);
    },
    async logout() {
      snap = null;
      if (!online) localStorage.removeItem(SESSION);
      else await sb.auth.signOut();
    },
    onSignedOut(cb) {
      if (online) sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') cb(); });
    },
    async load() {
      if (!online) return readLocal() || emptyData();
      const res = await Promise.all(TABLES.map(t => {
        const q = sb.from(t.table).select('*');
        return t.order ? q.order(t.order) : q;
      }));
      const s = emptyData();
      TABLES.forEach((t, i) => {
        const r = res[i];
        if (r.error) {
          if (!t.optional) throw r.error;
          ok[t.key] = false;
          console.warn(`Tabela "${t.table}" indisponível (rode a migração correspondente):`, r.error.message);
        } else { ok[t.key] = true; s[t.key] = r.data.map(t.from); }
      });
      snap = snapshot(s);
      return s;
    },
    // leitura leve só do status dos agentes (para a SI mostrar "trabalhando" em poucos segundos, sem recarregar tudo)
    async loadAgents() {
      if (!online || !ok.agents) return null;
      const t = TABLES.find(x => x.key === 'agents');
      const r = await sb.from(t.table).select('*');
      if (r.error) return null;
      const rows = r.data.map(t.from);
      if (snap) snap.agents = new Map(rows.map(x => [x.id, JSON.stringify(t.to(x))]));   // evita regravar o que acabou de ser lido
      return rows;
    },
    save(state, onError) {
      if (!online) {
        localStorage.setItem(LOCAL, JSON.stringify(Object.fromEntries(TABLES.map(t => [t.key, state[t.key] || []]))));
        return Promise.resolve();
      }
      queue = queue.then(() => push(snapshot(state))).catch(err => { console.error(err); onError && onError(err); });
      return queue;
    }
  };
})();
