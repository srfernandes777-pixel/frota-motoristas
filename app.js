"use strict";
(function () {
  const CFG = window.CONFIG || {};
  const TARAS = { 20: 1.8, 60: 3.5, 200: 8.5 };
  const MAX_SALTO = 3000, DIAS_ATRAS = 7, MAX_FOTOS = 5, OUTRO = "__outro__";
  const CATEGORIAS = { hidraulico_compactador: "Sistema Hidráulico e Compactador", freios_suspensao: "Freios e Suspensão", pneus_rodas: "Pneus e Rodas", motor_transmissao: "Motor e Transmissão", eletrico_iluminacao: "Sistema Elétrico e Iluminação", carroceria_seguranca: "Carroceria e Segurança" };
  const CHECK_STATUS = { ok: "✅ Tudo certo", atencao: "⚠️ Precisa de atenção", problema: "🔴 Problema identificado" };
  const MAX_FOTOS_ITEM = 3;
  const DIARIO_TIPOS = { inicio_jornada: ["🟢", "Início da jornada"], inspecao: ["📝", "Inspeção do caminhão"], abastecimento: ["⛽", "Abastecimento"], coleta: ["📦", "Coleta"], parada: ["⏸️", "Parada"], ocorrencia: ["⚠️", "Ocorrência"], fim_jornada: ["🏁", "Fim da jornada"] };
  const MOTIVOS_PARADA = ["Almoço / refeição", "Descanso", "Aguardando liberação", "Trânsito / bloqueio", "Problema no veículo", "Outro"];
  function categoriaDoItem(nome) {  // liga o item do checklist ao sistema do relato de manutenção
    const t = String(nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (/pneu|calibra|roda/.test(t)) return "pneus_rodas";
    if (/freio|suspens/.test(t)) return "freios_suspensao";
    if (/far[oó]|lanterna|seta|luz|eletric|bateria/.test(t)) return "eletrico_iluminacao";
    if (/oleo|motor|agua|arrefec|transmiss|embreag/.test(t)) return "motor_transmissao";
    if (/vazament|hidraul|compact/.test(t)) return "hidraulico_compactador";
    return "carroceria_seguranca";
  }
  const CRITICIDADES = { leve: "🟢 Leve / Pode rodar", atencao: "🟡 Atenção / Agendar", critico: "🔴 Crítico / Parar veículo" };
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ============================ formatação e máscaras ============================
  const num = (v, d) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
  const fmtInt = v => Math.round(Number(v)).toLocaleString("pt-BR");
  const fmtDec = v => String(Math.round(Number(v) * 100) / 100).replace(".", ",");
  const round2 = v => Math.round(v * 100) / 100;
  function litrosPorValores(valor, preco) {
    if (!Number.isFinite(valor) || !Number.isFinite(preco) || valor <= 0 || preco <= 0) return null;
    const centavos = Math.round(valor * 100), precoCentavos = Math.round(preco * 100);
    if (Number.isSafeInteger(centavos * 100) && Number.isSafeInteger(precoCentavos) && precoCentavos > 0 &&
        Math.abs(valor - centavos / 100) < 1e-9 && Math.abs(preco - precoCentavos / 100) < 1e-9) {
      return Math.round(centavos * 100 / precoCentavos) / 100;
    }
    return round2(valor / preco);
  }
  function parseNum(txt) {
    let t = String(txt || "").replace(/[^\d,.]/g, "");
    if (!t) return null;
    if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
    else if ((t.match(/\./g) || []).length === 1 && t.split(".")[1].length <= 2) { /* ponto decimal */ }
    else t = t.replace(/\./g, "");
    const v = parseFloat(t);
    return isNaN(v) ? null : v;
  }
  const parseIntBR = txt => { const d = String(txt || "").replace(/\D/g, ""); return d ? parseInt(d, 10) : null; };
  const milhar = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  function mask(kind, v) {
    if (kind === "money") { let d = v.replace(/\D/g, "").replace(/^0+/, ""); if (!d) return ""; d = d.padStart(3, "0"); return milhar(d.slice(0, -2)) + "," + d.slice(-2); }
    if (kind === "int") return milhar(v.replace(/\D/g, "").replace(/^0+(?=\d)/, ""));
    if (kind === "dec") { let t = v.replace(/[^\d,]/g, ""); const i = t.indexOf(","); if (i >= 0) t = t.slice(0, i + 1) + t.slice(i + 1).replace(/,/g, "").slice(0, 2); return t; }
    if (kind === "pin") return v.replace(/\D/g, "").slice(0, 6);
    return v;
  }
  function aplicarMascaras(root) {
    root.querySelectorAll("[data-mask]").forEach(el => {
      const k = el.dataset.mask;
      el.setAttribute("inputmode", k === "dec" ? "decimal" : "numeric");
      el.addEventListener("input", () => { const nv = mask(k, el.value); if (nv !== el.value) el.value = nv; });
    });
  }
  const isoData = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hoje = () => isoData(new Date());
  const diasAtras = n => { const d = new Date(); d.setDate(d.getDate() - n); return isoData(d); };
  const brData = s => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
  function dataOperacional(valor) {
    if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/.test(valor)) return null;
    const data = valor.slice(0, 10), d = new Date(data + "T00:00:00Z");
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === data ? data : null;
  }
  const uuid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });

  // ============================ armazenamento no celular (IndexedDB) ============================
  const idb = (() => {
    let dbp;
    const abrir = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open("frota", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("fila", { keyPath: "id_cliente" }); r.result.createObjectStore("cache", { keyPath: "k" }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (store, modo, fn) => {
      const d = await abrir();
      return new Promise((res, rej) => {
        const t = d.transaction(store, modo); const rq = fn(t.objectStore(store));
        t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
      });
    };
    return {
      get: (s, k) => tx(s, "readonly", o => o.get(k)), put: (s, v) => tx(s, "readwrite", o => o.put(v)),
      del: (s, k) => tx(s, "readwrite", o => o.delete(k)), all: s => tx(s, "readonly", o => o.getAll())
    };
  })();

  // ============================ comunicação com o servidor ============================
  class ApiErro extends Error { constructor(msg, rede) { super(msg); this.rede = !!rede; } }
  // Aceita a URL mesmo com "/rest/v1/" ou espaços sobrando: usa só https://xxxx.supabase.co
  const baseUrl = () => { try { return new URL(String(CFG.SUPABASE_URL).trim()).origin; } catch (e) { return String(CFG.SUPABASE_URL || "").trim().replace(/\/+$/, ""); } };
  const chaveApi = () => String(CFG.SUPABASE_KEY || "").trim();
  async function rpc(fn, args) {
    const h = { "Content-Type": "application/json", apikey: chaveApi() };
    if (chaveApi().startsWith("eyJ")) h.Authorization = "Bearer " + chaveApi();
    let r; const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 25000);
    try {
      r = await fetch(`${baseUrl()}/rest/v1/rpc/${fn}`, { method: "POST", headers: h, body: JSON.stringify(args || {}), signal: ac.signal });
    } catch (e) { throw new ApiErro("Sem conexão", true); } finally { clearTimeout(to); }
    let corpo = null; try { corpo = await r.json(); } catch (e) { /* sem corpo */ }
    if (!r.ok) throw new ApiErro((corpo && corpo.message) || ("Erro " + r.status), false);
    return corpo;
  }
  const MSG = { sessao_invalida: "Sua sessão expirou. Entre de novo.", dados_invalidos: "O servidor não aceitou os dados. Confira os valores.",
    foto_grande: "A foto é grande demais.", nao_alteravel: "Este registro já foi aprovado ou cancelado e não pode mais ser alterado.",
    veiculo_nao_cadastrado: "O veículo não está mais cadastrado. Avise o responsável para revisar o cadastro antes de reenviar.",
    data_invalida: "A data do registro está errada. Confira a data e a hora do celular.",
    id_cliente_em_uso: "Este identificador de relato já está em uso. Avise o responsável." };
  const msgErro = e => e.rede ? "Sem sinal no momento." : (MSG[e.message] || ("Erro no servidor: " + e.message));

  const configPendente = () => { const u = String(CFG.SUPABASE_URL || "").trim(), k = String(CFG.SUPABASE_KEY || "").trim(); return !/^https?:\/\//i.test(u) || /x{5,}/i.test(u) || !k || /x{8,}/i.test(k); };
  function diagnostico(e) {
    const m = String(e && e.message || "");
    if (e && e.rede) return "Não consegui falar com o servidor. Confira a internet e, se o problema continuar, peça um novo link ao responsável.";
    if (/invalid path/i.test(m)) return "O endereço da empresa está incorreto. Peça um novo link ou QR code ao responsável.";
    if (/PGRST202|find the function|schema cache/i.test(m)) return "O banco da empresa ainda não está pronto. Avise o responsável (ele precisa concluir a instalação da nuvem no sistema).";
    if (/api key|apikey|jwt|401|403|permission/i.test(m)) return "A chave da empresa foi recusada. Peça um novo link ou QR code ao responsável.";
    return "Erro do servidor: " + m;
  }

  // ============================ estado ============================
  const S = { protocolos: {}, dreDias: 30, tela: "login", sessao: null, listas: null, nomes: [], tipo: null, fase: "form", rasc: null, fotos: [], anexos: [], edit: null, filaN: 0, meus: null, meusErro: "", ultimosAbast: null, ultimosAbastErro: "", ultimosAbastCarregando: false, abastVeiculo: "", abastDias: 7, sync: false, okMsg: "", aviso: "", erroNomes: "", syncMsg: null, locais: {}, veiculo: "", listasErro: "", manutencoes: null, historico: null, manutErro: "" };
  const app = () => $("#app");
  const online = () => navigator.onLine !== false;

  function lerSessao() { try { return JSON.parse(localStorage.getItem("frota_sessao") || sessionStorage.getItem("frota_sessao") || "null"); } catch (e) { return null; } }
  function gravarSessao(s, manter) {
    localStorage.removeItem("frota_sessao"); sessionStorage.removeItem("frota_sessao");
    (manter ? localStorage : sessionStorage).setItem("frota_sessao", JSON.stringify(s));
  }
  function limparSessao() { localStorage.removeItem("frota_sessao"); sessionStorage.removeItem("frota_sessao"); }
  const token = () => S.sessao && S.sessao.token;
  const telasFluxo = ["abast", "coleta", "manutencao"];
  const telasPermitidas = ["veiculos", "home", "abast", "coleta", "manutencao", "manutencoes", "meus", "frota", "dre", "clientes"];
  const chaveRascunho = tela => tela + ":" + (S.veiculo || "");
  let escritaContexto = Promise.resolve();
  function camposAtuais() {
    const campos = {};
    app().querySelectorAll("input,select,textarea").forEach(el => {
      if (el.type === "file" || el.type === "password" || el.id === "cf_ok") return;
      const chave = el.type === "radio" ? `radio:${el.name}:${el.value}` : el.id;
      if (chave) campos[chave] = el.type === "checkbox" || el.type === "radio" ? el.checked : el.value;
    });
    return campos;
  }
  function capturarRascunho() {
    if (!telasFluxo.includes(S.tela) || S.fase === "ok") return;
    if (S.fase === "form" && (S.tela === "abast" || S.tela === "coleta") && (!S.listas || !S.listas.veiculos || !S.listas.veiculos.length || (S.tela === "abast" && (!S.listas.combustiveis || !S.listas.combustiveis.length)))) return;
    if (!S.rascunhoId) S.rascunhoId = uuid();
    S.rascunhos = S.rascunhos || {};
    S.rascunhos[chaveRascunho(S.tela)] = {
      id: S.rascunhoId, fase: S.fase, rasc: S.rasc, fotos: S.fotos.slice(), anexos: S.anexos.slice(),
      edit: S.edit, campos: S.fase === "form" ? camposAtuais() : {}
    };
  }
  function aplicarCampos(campos) {
    if (!campos) return;
    app().querySelectorAll("input,select,textarea").forEach(el => {
      const chave = el.type === "radio" ? `radio:${el.name}:${el.value}` : el.id;
      if (!chave || !(chave in campos)) return;
      if (el.type === "checkbox" || el.type === "radio") el.checked = campos[chave];
      else if (el.type !== "file" && el.type !== "password") el.value = campos[chave];
      if (el.tagName === "SELECT" && el.dataset.act === "outro") {
        const alvo = $("#" + el.dataset.alvo); if (alvo) alvo.style.display = el.value === OUTRO ? "" : "none";
      }
    });
    atualizarNav();
  }
  function guardarContexto(capturar) {
    if (!S.sessao || S.restaurandoContexto) return;
    if (capturar) capturarRascunho();
    const chave = "contexto:" + S.sessao.nome;
    const resultado = telasFluxo.includes(S.tela) && S.fase === "ok"
      ? { tipo: S.tipo, okMsg: S.okMsg, okNum: S.okNum, okIdc: S.okIdc, okReg: S.okReg, okErro: S.okErro } : null;
    const valor = { tela: S.tela, resultado, veiculo: S.veiculo, abastVeiculo: S.abastVeiculo, abastDias: S.abastDias,
      dreDias: S.dreDias, rascunhos: Object.assign({}, S.rascunhos || {}) };
    escritaContexto = escritaContexto.catch(() => {}).then(() => idb.put("cache", { k: chave, v: valor }));
    escritaContexto.then(() => {
      if (S.sessao && "contexto:" + S.sessao.nome === chave && S.erroContexto) { S.erroContexto = ""; const aviso = $("#erro-contexto"); if (aviso) { aviso.textContent = ""; aviso.className = ""; } }
    }, () => {
      if (S.sessao && "contexto:" + S.sessao.nome === chave) {
        S.erroContexto = "Não foi possível salvar o progresso neste celular. Mantenha o app aberto e libere espaço antes de continuar.";
        const aviso = $("#erro-contexto"); if (aviso) { aviso.textContent = S.erroContexto; aviso.className = "erro"; }
      }
    });
    return escritaContexto;
  }
  function carregarRascunho(tela) {
    const r = (S.rascunhos || {})[chaveRascunho(tela)];
    if (!r) return;
    S.rascunhoId = r.id || uuid(); S.fase = r.fase; S.rasc = r.rasc; S.fotos = r.fotos || []; S.anexos = r.anexos || []; S.edit = r.edit;
    S.camposRestaurar = r.campos;
  }
  async function restaurarContexto() {
    S.rascunhos = {}; S.veiculo = ""; S.tela = "veiculos";
    try {
      const c = await idb.get("cache", "contexto:" + S.sessao.nome);
      if (!c || !c.v) return;
      const v = c.v;
      S.rascunhos = v.rascunhos || {};
      S.veiculo = typeof v.veiculo === "string" ? v.veiculo : "";
      S.abastVeiculo = v.abastVeiculo || S.veiculo; S.abastDias = v.abastDias || 7; S.dreDias = v.dreDias || 30;
      S.tela = telasPermitidas.includes(v.tela) && (v.tela === "veiculos" || S.veiculo) ? v.tela : "veiculos";
      if (telasFluxo.includes(S.tela)) {
        S.tipo = S.tela;
        if (v.resultado && v.resultado.tipo === S.tela) {
          S.fase = "ok";
          for (const k of ["okMsg", "okNum", "okIdc", "okReg", "okErro"]) S[k] = v.resultado[k];
          if (S.okIdc && !(S._fila || []).some(i => i.id_cliente === S.okIdc)) {
            S.okErro = "Não foi possível confirmar o envio. Consulte seus registros ou avise o responsável.";
          }
        } else carregarRascunho(S.tela);
      }
    } catch (e) { S.erroContexto = "Não foi possível recuperar o progresso salvo neste celular."; }
  }

  async function contarFila() {
    const todos = await idb.all("fila");
    S.filaN = S.sessao ? todos.filter(i => i.motorista === S.sessao.nome).length : 0;
    return todos;
  }
  async function carregarNomes() {
    S.erroNomes = "";
    if (configPendente()) { S.erroNomes = "Este celular ainda não está ligado à empresa. Use o link ou o QR code do responsável."; return; }
    if (!online()) { if (!S.nomes.length) S.erroNomes = "Sem sinal. Na primeira vez é preciso abrir o app com internet."; return; }
    try {
      const n = await rpc("app_nomes"); S.nomes = n || []; await idb.put("cache", { k: "nomes", v: S.nomes });
      if (!S.nomes.length) S.erroNomes = "Nenhum motorista ativo foi encontrado. Cadastre os motoristas no sistema (aba Celular → Motoristas e PINs).";
    } catch (e) { if (!S.nomes.length) S.erroNomes = diagnostico(e); }
  }
  async function atualizarListas() {
    try {
      const l = await rpc("app_listas", { p_token: token() });
      if (!l || !Array.isArray(l.veiculos)) throw new Error("Resposta inválida da lista de veículos.");
      S.listas = l; S.listasErro = ""; await idb.put("cache", { k: "listas", v: l });
    } catch (e) {
      if (!e.rede && e.message === "sessao_invalida") { sessaoExpirada(); return false; }
      const c = await idb.get("cache", "listas"); S.listas = c ? c.v : null;
      S.listasErro = c ? `Não foi possível atualizar os veículos: ${msgErro(e)} Mostrando lista salva, que pode estar desatualizada.` : `Não foi possível carregar os veículos: ${msgErro(e)}`;
    }
    try {  // localizações aprovadas dos clientes (sem sinal, ou banco ainda sem a função: fica o que já está guardado)
      const lo = await rpc("app_locais", { p_token: token() });
      S.locais = Object.fromEntries((lo || []).map(x => [x.nome, x])); await idb.put("cache", { k: "locais", v: S.locais });
    } catch (e) { /* mantém o cache */ }
    return true;
  }
  function sessaoExpirada() {
    limparSessao(); S.sessao = null; S.veiculo = ""; S.rascunhos = {}; S.meus = null; S.manutencoes = null; S.historico = null; S.protocolos = {}; limparFluxo(); S.tela = "login"; S.aviso = "Sua sessão expirou. Entre de novo para continuar. Seus registros salvos no celular continuam guardados.";
    render();
  }
  const chaveUlt = () => "frota_ult_ab_" + ((S.sessao && S.sessao.nome) || "");
  function lerUltAb() { try { return JSON.parse(localStorage.getItem(chaveUlt()) || "{}") || {}; } catch (e) { return {}; } }
  function lembrarAb(r) { try { localStorage.setItem(chaveUlt(), JSON.stringify({ placa: r.placa, combustivel: r.combustivel, posto: r.posto })); } catch (e) { /* sem espaço: ignora */ } }
  function sugestaoAb() {  // preenche placa, combustível e posto com a última escolha (só o que ainda existe nas listas)
    const u = lerUltAb(), L = S.listas || {}, placaSel = S.veiculo, vs = L.veiculos || [];
    const ok = (lista, v) => v && (lista || []).includes(v);
    const placa = vs.some(x => x.placa === placaSel) ? placaSel : (vs.some(x => x.placa === u.placa) ? u.placa : "");
    return { placa, combustivel: ok(L.combustiveis, u.combustivel) ? u.combustivel : "", posto: ok(L.postos, u.posto) ? u.posto : "" };
  }
  const ehArla = c => /^arla/i.test(String(c || "").trim());
  function ultimoOdo(placa, excluirId) {
    const v = ((S.listas && S.listas.veiculos) || []).find(x => x.placa === placa);
    let base = v ? Number(v.ultimo_odometro || 0) : 0;
    (S._fila || []).forEach(i => { if (i.tipo === "abast" && !ehArla(i.reg.combustivel) && i.reg.placa === placa && i.id_cliente !== excluirId) base = Math.max(base, Number(i.reg.odometro)); });
    return base;
  }
  const tipoVeiculo = placa => { const v = ((S.listas && S.listas.veiculos) || []).find(x => x.placa === placa); return (v && v.tipo) || ""; };

  // ============================ envio da fila ============================
  async function bumpUltimo(placa, odo) {  // depois de enviar, o último odômetro guardado no celular acompanha
    const v = S.listas && S.listas.veiculos.find(x => x.placa === placa);
    if (v && Number(odo) > Number(v.ultimo_odometro || 0)) { v.ultimo_odometro = Number(odo); await idb.put("cache", { k: "listas", v: S.listas }); }
  }
  async function sincronizar(manual) {
    if (!S.sessao || S.sync) return;
    if (!online()) { if (manual) { S.syncMsg = { t: "Sem sinal no momento. O envio acontece sozinho quando o sinal voltar.", c: "aviso" }; render(); } return; }
    S.sync = true;
    let enviados = 0, falhas = 0, ultimoErro = "", semRede = false, expirou = false;
    if (manual) { S.syncMsg = { t: "Enviando…", c: "info" }; render(); }
    try {
      const todos = await idb.all("fila");
      const meus = todos.filter(i => i.motorista === S.sessao.nome).sort((a, b) => a.registrado_em < b.registrado_em ? -1 : 1);
      for (const it of meus) {
        try {
          const regEnv = Object.assign({}, it.reg, { id_cliente: it.id_cliente, registrado_em: it.registrado_em });
          let resp; if (it.tipo === "manutencao") resp = await enviarManutencao(it);
          else if (it.tipo === "evento") resp = await rpc("app_enviar_evento", { p_token: token(), p_reg: regEnv });
          else if (it.tipo === "checklist") resp = await rpc("app_enviar_checklist", { p_token: token(), p_reg: regEnv });
          else if (it.tipo === "local") resp = await rpc("app_enviar_local", { p_token: token(), p_reg: regEnv });
          else resp = await rpc("app_enviar", { p_token: token(), p_tabela: it.tipo, p_reg: regEnv, p_foto: null, p_fotos: it.fotos || (it.foto ? [it.foto] : []) });
          S.protocolos[it.id_cliente] = resp && resp.duplicado ? "dup" : resp && resp.id != null ? resp.id : "dup"; await idb.del("fila", it.id_cliente); enviados++;
          if (it.tipo === "abast") await bumpUltimo(it.reg.placa, it.reg.odometro);
        } catch (e) {
          if (e.rede) { semRede = true; break; }
          if (e.message === "sessao_invalida") { expirou = true; break; }
          falhas++; ultimoErro = msgErro(e); it.erro = ultimoErro; await idb.put("fila", it);
        }
      }
    } finally { S.sync = false; S._fila = await contarFila(); }
    if (expirou) return sessaoExpirada();
    if (S.fase === "ok" && S.okIdc && S.protocolos[S.okIdc] !== undefined) { S.okNum = S.protocolos[S.okIdc]; if (S.okNum === "dup") S.okReg = null; S.okIdc = null; S.okErro = ""; render(); }
    if (manual || falhas) {
      S.syncMsg = semRede ? { t: "Sem sinal: não consegui enviar agora. Tento de novo sozinho.", c: "aviso" }
        : falhas ? { t: `⚠️ ${falhas} registro(s) não aceito(s) pelo servidor: ${ultimoErro}`, c: "erro" }
        : enviados ? { t: `✅ ${enviados} registro(s) enviado(s)!`, c: "ok" } : { t: "Não há nada para enviar.", c: "info" };
    } else if (enviados) S.syncMsg = null;
    if (["home", "meus", "dre", "frota", "manutencoes"].includes(S.tela)) {
      if (S.tela === "meus" || S.tela === "dre" || S.tela === "home") await carregarMeus();
      if (S.tela === "frota") await carregarUltimosAbast();
      if (S.tela === "manutencoes" && enviados) await carregarManutencoes();
      render();
    }
  }

  // ============================ foto ============================
  const lerBase64 = blob => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(",")[1]); f.onerror = () => rej(f.error); f.readAsDataURL(blob); });
  async function enviarManutencao(it) {
    if (!it.servidor_id) {
      const resp = await rpc("app_enviar_manutencao", { p_token: token(), p_reg: Object.assign({}, it.reg, { id_cliente: it.id_cliente }) });
      if (!resp || !resp.ok || resp.id == null) throw new Error("Resposta inválida ao enviar relato.");
      it.servidor_id = resp.id;
      it.duplicado = !!resp.duplicado;
      await idb.put("fila", it);
    }
    for (const anexo of it.anexos || []) {
      const tamanho = 256 * 1024, total = Math.ceil(anexo.blob.size / tamanho);
      for (let indice = anexo.proximo || 0; indice < total; indice++) {
        const dados = await lerBase64(anexo.blob.slice(indice * tamanho, (indice + 1) * tamanho));
        const resp = await rpc("app_anexar_manutencao", { p_token: token(), p_manutencao_id: it.servidor_id, p_id_cliente: anexo.id, p_tipo: anexo.tipo, p_mime: anexo.mime, p_indice: indice, p_total: total, p_dados: dados });
        if (!resp || !resp.ok || (indice === total - 1 && !resp.completo)) throw new Error("O servidor não confirmou a evidência.");
        anexo.proximo = indice + 1;
        await idb.put("fila", it);
      }
    }
    return { id: it.servidor_id, duplicado: it.duplicado };
  }
  const listarAnexos = () => S.anexos.map((a, i) => `<div class="card">${a.tipo === "foto" ? "📷" : "🎬"} ${esc(a.nome)} <button data-act="rm-anexo" data-i="${i}">Remover</button></div>`).join("");
  function duracaoVideo(file) {
    return new Promise((resolve, reject) => {
      const video = document.createElement("video"), url = URL.createObjectURL(file);
      const timer = setTimeout(() => terminar(new Error("Não foi possível verificar a duração do vídeo.")), 15000);
      function terminar(erro) {
        clearTimeout(timer); video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url);
        if (erro) reject(erro); else resolve();
      }
      video.preload = "metadata";
      video.onloadedmetadata = () => terminar(!Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 15 ? new Error("O vídeo deve ter até 15 segundos e duração verificável.") : null);
      video.onerror = () => terminar(new Error("Não foi possível ler o vídeo neste aparelho."));
      video.src = url;
    });
  }
  async function processarFoto(file) {
    try {  // reduz para no máx. 1600 px e comprime (economiza dados móveis e espaço)
      if (typeof createImageBitmap !== "function" || !document.createElement("canvas").getContext) throw new Error("sem canvas");
      const bmp = await createImageBitmap(file);
      const esc1 = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas"); c.width = Math.round(bmp.width * esc1); c.height = Math.round(bmp.height * esc1);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.8));
      if (!blob) throw new Error("falhou");
      return await lerBase64(blob);
    } catch (e) {
      if (file.size > 1800000) throw new Error("A foto é grande demais para este aparelho. Tente outra.");
      return await lerBase64(file);
    }
  }

  // ============================ localização (GPS) ============================
  const LOC_PREC_MAX = 60;  // metros: pior que isso, pede para tentar de novo
  const round6 = v => Math.round(v * 1e6) / 1e6;
  const semAcento = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // Fica até 20 s ouvindo o GPS e guarda a melhor leitura (a primeira costuma ser imprecisa).
  function posicao(ms, alvo) {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) return rej(new Error("Este aparelho não oferece localização para o navegador."));
      let melhor = null, fim = false, id = null, t = null;
      const fechar = erro => {
        if (fim) return; fim = true; navigator.geolocation.clearWatch(id); clearTimeout(t);
        if (erro) rej(erro); else if (melhor) res(melhor); else rej(new Error("Não consegui achar o GPS. Vá para um local aberto e tente de novo."));
      };
      id = navigator.geolocation.watchPosition(p => { if (!melhor || p.coords.accuracy < melhor.accuracy) melhor = p.coords; if (melhor.accuracy <= alvo) fechar(); },
        e => { if (e.code === 1) fechar(new Error("A localização está bloqueada. Permita a localização para este app nas configurações do celular/navegador.")); },
        { enableHighAccuracy: true, maximumAge: 0, timeout: ms });
      t = setTimeout(() => fechar(), ms);
    });
  }
  async function marcarLocal(nome) {
    const c = await posicao(20000, 15), prec = Math.round(c.accuracy);
    if (prec > LOC_PREC_MAX) throw new Error(`O GPS está com pouca precisão (${prec} m). Vá para um local aberto, sem teto por cima, e tente de novo.`);
    await idb.put("fila", { id_cliente: uuid(), tipo: "local", motorista: S.sessao.nome, registrado_em: new Date().toISOString(),
      reg: { cliente: nome, latitude: round6(c.latitude), longitude: round6(c.longitude), precisao_m: prec }, fotos: [], erro: null });
    S._fila = await contarFila(); sincronizar();
    return prec;
  }
  async function acaoMarcar(nome, btn, alvo) {
    nome = String(nome || "").trim();
    const out = (h, tp) => { if (alvo) alvo.innerHTML = h ? `<div class="${tp || "erro"}">${h}</div>` : ""; };
    if (!nome) return out("Escolha ou digite o nome do cliente primeiro.");
    if (!confirm(`Você está no local de "${nome}"? A posição de agora será enviada para conferência.`)) return;
    const txt = btn.textContent; btn.disabled = true; btn.textContent = "📡 Buscando GPS…";
    out("📡 Buscando o sinal de GPS. Pode levar até 20 segundos: fique parado.", "info");
    try {
      const prec = await marcarLocal(nome);
      out(`✅ Localização de ${esc(nome)} guardada (precisão ${prec} m).${online() ? "" : " Será enviada quando houver sinal."}`, "ok");
    } catch (e) { out(esc(e.message)); }
    finally { btn.disabled = false; btn.textContent = txt; }
  }

  // ============================ telas ============================
  const opts = (lista, atual, vazio) => (vazio ? `<option value="">${vazio}</option>` : "") + lista.map(x => `<option value="${esc(x)}" ${x === atual ? "selected" : ""}>${esc(x)}</option>`).join("");
  const optsPlaca = atual => '<option value="">— selecione —</option>' + ((S.listas && S.listas.veiculos) || []).map(v => `<option value="${esc(v.placa)}" ${v.placa === atual ? "selected" : ""}>${esc(v.placa)} — ${esc(v.tipo || "")}</option>`).join("");
  function seletorOutro(id, rotulo, lista, atual, txtRotulo) {
    const outro = atual && !lista.includes(atual);
    return `<label>${rotulo}</label><select id="${id}" data-act="outro" data-alvo="${id}_txt"><option value="">— selecione —</option>${lista.map(x => `<option value="${esc(x)}" ${x === atual ? "selected" : ""}>${esc(x)}</option>`).join("")}<option value="${OUTRO}" ${outro ? "selected" : ""}>➕ Outro (digitar)</option></select>
      <input id="${id}_txt" placeholder="${txtRotulo}" value="${outro ? esc(atual) : ""}" style="margin-top:.5rem;${outro ? "" : "display:none"}">`;
  }
  const APP_VERSAO = "v26";
  const ICONES = {
    fuel: "M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6 8h6M14 9h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-3-3",
    box: "M21 8l-9-5-9 5v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8",
    wrench: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z",
    users: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
    book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z",
    chart: "M18 20V10M12 20V4M6 20v-6",
    truck: "M1 3h15v13H1zM16 8h4l3 3v5h-7zM5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
    heart: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8zM6 12h3l2-3 3 6 2-3h2",
    home: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10",
    clip: "M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 2h6v4H9zM9 12h6M9 16h6",
    user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
    chev: "M9 6l6 6-6 6",
    trend: "M23 6l-9.5 9.5-5-5L1 18M17 6h6v6",
    check: "M20 6L9 17l-5-5",
    sync: "M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8M18 2v4h-4M6 22v-4h4",
    cloud: "M18 10a6 6 0 0 0-11.6-1.5A4.5 4.5 0 0 0 7 17.5h11a3.75 3.75 0 0 0 0-7.5z",
    sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
  };
  const ico = (n, tam) => `<svg class="ic" width="${tam || 24}" height="${tam || 24}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONES[n]}"/></svg>`;
  const HEROI = `<svg class="hero-ilu" viewBox="0 0 320 150" aria-hidden="true" preserveAspectRatio="xMaxYMax slice">
    <defs><linearGradient id="gc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb84d"/><stop offset="1" stop-color="#ff7a3d" stop-opacity="0"/></linearGradient></defs>
    <circle class="hero-sol" cx="248" cy="82" r="34" fill="url(#gc)"/>
    <path d="M0 118 L90 96 L160 110 L230 92 L320 112 L320 150 L0 150Z" fill="#0b4d2e" opacity=".55"/>
    <path d="M0 132 L320 120 L320 150 L0 150Z" fill="#06361f" opacity=".85"/>
    <g class="hero-estrada" stroke="#e8f5ee" stroke-width="3" stroke-linecap="round" opacity=".7"><path d="M10 141h26M62 140h26M114 139h26M166 138h26M218 137h26M270 136h26"/></g>
    <g transform="translate(150 78)"><g class="hero-caminhao"><rect x="0" y="6" width="92" height="42" rx="5" fill="#f4f7f5"/><rect x="4" y="12" width="84" height="3" fill="#cdd7d1"/><path d="M92 18h20l12 14v16H92z" fill="#ffffff"/><path d="M99 22h12l8 10H99z" fill="#7fc7a0"/><rect x="0" y="46" width="124" height="6" rx="2" fill="#1f7a4d"/><circle cx="20" cy="54" r="8" fill="#10281c"/><circle cx="20" cy="54" r="3.4" fill="#cfd8d2"/><circle cx="46" cy="54" r="8" fill="#10281c"/><circle cx="46" cy="54" r="3.4" fill="#cfd8d2"/><circle cx="106" cy="54" r="8" fill="#10281c"/><circle cx="106" cy="54" r="3.4" fill="#cfd8d2"/></g></g>
  </svg>`;
  const LOGOTRUCK = `<svg class="logo-truck" viewBox="0 0 64 36" aria-hidden="true"><g fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h14M0 18h12M4 24h10"/><path d="M20 8h24v18H20zM44 13h9l6 7v6H44z"/><circle cx="29" cy="28" r="3.2" fill="#fff"/><circle cx="52" cy="28" r="3.2" fill="#fff"/></g></svg>`;
  const tile = (i, act, t, icone, rot) => `<button class="tile anim" style="--i:${i}" data-act="${act}" ${t ? `data-t="${t}"` : ""}>${ico(icone, 30)}<span class="tile-t">${rot}</span><span class="tile-seta">${ico("chev", 18)}</span></button>`;
  const cartaoLink = (i, t, icone, rot, sub) => `<button class="clink anim" style="--i:${i}" data-act="ir" data-t="${t}"><span class="clink-i">${ico(icone, 30)}</span><span class="clink-x"><b>${rot}</b><small>${sub}</small></span><span class="clink-s">${ico("chev", 20)}</span></button>`;
  function navInferior(ativo) {
    const it = (t, ic, r) => `<button class="nav-i ${ativo === t ? "on" : ""}" data-act="ir" data-t="${t}" ${ativo === t ? 'aria-current="page"' : ""}>${ico(ic, 26)}<span>${r}</span></button>`;
    return `<nav class="nav-inf" aria-label="Menu principal">${it("home", "home", "Início")}${it("meus", "clip", "Registros")}${it("dre", "chart", "Painel")}${it("perfil", "user", "Perfil")}</nav>`;
  }
  const TELAS_NAV = ["home", "meus", "dre", "perfil"];
  async function verificarEspaco() {  // avisa antes de faltar espaço para guardar registros e fotos offline
    try {
      if (!navigator.storage || !navigator.storage.estimate) return;
      const e = await navigator.storage.estimate();
      if (e && e.quota) { S.espacoLivreMB = Math.round((e.quota - (e.usage || 0)) / 1048576); S.espacoBaixo = S.espacoLivreMB < 100; }
      if (navigator.storage.persist) navigator.storage.persist().catch(() => { });
    } catch (x) { /* navegador sem suporte: segue sem aviso */ }
  }
  const avisoEspaco = () => S.espacoBaixo ? `<div class="aviso">💾 Pouco espaço livre neste celular (cerca de ${S.espacoLivreMB} MB). Apague fotos, vídeos ou apps que não usa para não perder registros feitos sem sinal.</div>` : "";
  const avisoVersao = () => S.novaVersao ? '<div class="aviso">🔄 O app foi atualizado. <button data-act="atualizar-app">Recarregar agora</button></div>' : "";
  function vPerfil() {
    const escuro = document.documentElement.dataset.tema === "escuro", f = document.documentElement.dataset.fonte || "normal";
    return `${barra({ home: true })}<header class="hero hero-peq"><div class="hero-saud"><h1>${esc(S.sessao.nome)}</h1><p>Seu perfil neste celular</p></div></header>
      <div class="home-corpo">
      <div class="card anim" style="--i:0"><b>🚚 Caminhão</b><br>${S.veiculo ? esc(S.veiculo) : "Nenhum escolhido"}<div style="height:.5rem"></div><button data-act="trocar-veiculo">Trocar caminhão</button></div>
      <div class="card anim" style="--i:1"><b>🎨 Aparência</b><div style="height:.5rem"></div><button data-act="tema">${escuro ? "☀️ Usar tema claro" : "🌙 Usar tema escuro"}</button>
        <p class="peq">Tamanho da letra</p><div class="linha" role="group" aria-label="Tamanho da letra"><button class="${f === "normal" ? "pri" : ""}" data-act="fonte" data-n="normal" aria-label="Letra normal">A</button><button class="${f === "grande" ? "pri" : ""}" data-act="fonte" data-n="grande" aria-label="Letra grande" style="font-size:1.25rem">A</button><button class="${f === "maior" ? "pri" : ""}" data-act="fonte" data-n="maior" aria-label="Letra maior" style="font-size:1.5rem">A</button></div></div>
      <div class="card anim" style="--i:2"><b>🔒 Privacidade</b><br><span class="peq">O que é guardado e como pedir correção ou exclusão.</span><div style="height:.5rem"></div><button data-act="ver-privacidade">Privacidade e seus dados</button></div>
      <div class="card anim" style="--i:3"><button class="perigo" data-act="trocar">Sair / trocar de motorista</button></div>
      <p class="peq" style="text-align:center">Versão do app: ${APP_VERSAO}</p></div>${navInferior("perfil")}`;
  }
  function vPrivacidade() {
    return `<button data-act="ir-voltar" style="width:auto;min-height:2.6rem">← Voltar</button><h2>🔒 Privacidade e seus dados</h2>
      <div class="card"><b>Quem cuida dos dados</b><br>A sua empresa. O app só envia os registros para a conta dela.</div>
      <div class="card"><b>O que é guardado</b><br>Seu nome, abastecimentos, coletas, checklist, diário de bordo, ocorrências, relatos de manutenção e as fotos ou vídeos que você anexar. O PIN é guardado criptografado e ninguém consegue ler.</div>
      <div class="card"><b>Localização</b><br>O app só usa o GPS quando você toca para marcar a localização de um cliente. Ele não acompanha seu trajeto e não usa a localização em segundo plano.</div>
      <div class="card"><b>Para quê</b><br>Gestão da frota: conferir registros, manutenção, segurança e comprovação do serviço. Não é usado para outra finalidade.</div>
      <div class="card"><b>Quem vê</b><br>Somente pessoas autorizadas da empresa, com login no sistema. Fotos e vídeos ficam em armazenamento privado, sem link público.</div>
      <div class="card"><b>Registro de atividades</b><br>Entradas no app e alterações de registros ficam anotadas (quem e quando), por até 18 meses.</div>
      <div class="card"><b>Seus direitos</b><br>Você pode pedir à empresa para ver, corrigir ou apagar seus dados, nos termos da LGPD (Lei 13.709/2018). Fale com o responsável pela frota.</div>
      <p class="peq">Versão do app: ${APP_VERSAO}</p>`;
  }
  function barra(op) {
    const home = op && op.home;
    const chip = online() ? '<span class="chip ok">● online</span>' : '<span class="chip off">● sem sinal</span>';
    const n = S.filaN;
    const comErro = (S._fila || []).filter(i => i.motorista === S.sessao.nome && i.erro);
    const msgEnvio = S.syncMsg ? `<div class="${S.syncMsg.c}">${esc(S.syncMsg.t)}</div>` : "";
    const msgErroFila = comErro.length && !(S.syncMsg && S.syncMsg.c === "erro")
      ? `<div class="erro">⚠️ ${comErro.length} registro(s) não aceito(s) pelo servidor: ${esc(comErro[0].erro)}<br>Consulte <b>Meus registros</b> ou <b>Manutenção</b> e avise o responsável se necessário. Toque em <b>Enviar agora</b> para tentar de novo.</div>` : "";
    return avisoVersao() + (home ? "" : `<div class="barra"><div>👤 <b>${esc(S.sessao.nome)}</b>${chip}</div><button data-act="trocar">Trocar</button></div>`) + `<div id="erro-contexto" class="${S.erroContexto ? "erro" : ""}" role="alert">${esc(S.erroContexto || "")}</div>` +
      avisoEspaco() + (n && !home ? `<div class="aviso">📥 ${n} registro(s) aguardando envio.${online() ? ' <button data-act="sincronizar">Enviar agora</button>' : " Serão enviados quando houver sinal."}</div>` : "") + msgEnvio + msgErroFila;
  }
  function vLogin() {
    return `<h1>🚛 Registros da Frota</h1>${avisoTroca()}${S.aviso ? `<div class="aviso">${esc(S.aviso)}</div>` : ""}
      <label>Quem é você?</label><select id="lg_nome">${opts(S.nomes, "", "— selecione —")}</select>
      <label>PIN (4 a 6 números)</label><input id="lg_pin" type="password" data-mask="pin" maxlength="6" autocomplete="off">
      <label class="chk"><input type="checkbox" id="lg_manter" checked> Manter conectado neste celular</label>
      <p class="peq">Desmarque se este celular for de outra pessoa ou se for emprestado.</p>
      <div id="msg"></div><button class="pri" data-act="entrar">Entrar</button>
      ${S.erroNomes ? `<div class="erro">${esc(S.erroNomes)}<br><br><button data-act="recarregar-nomes">🔄 Tentar de novo</button></div>` : ""}
      ${online() ? "" : '<div class="aviso">Sem sinal. Na primeira vez é preciso entrar com internet; depois o app funciona sem sinal.</div>'}
      <p class="peq">Seus registros (abastecimentos, coletas, fotos e ocorrências) ficam na conta da sua empresa e servem só para a gestão da frota. Entradas e alterações ficam registradas.</p>
      <p class="peq"><a href="#" data-act="ver-privacidade">🔒 Privacidade e seus dados</a> · Versão ${APP_VERSAO}</p>
      <p class="peq">Empresa: ${esc(CFG.NOME || (() => { try { return new URL(CFG.SUPABASE_URL).host; } catch (e) { return "não configurada"; } })())} · <a href="#" data-act="trocar-empresa">trocar</a></p>`;
  }
  function vConectar() {
    const qr = typeof BarcodeDetector !== "undefined" && navigator.mediaDevices;
    return `<h1>🚛 Registros da Frota</h1>
      <p>Este celular ainda não está ligado à sua empresa.</p>
      <p class="peq">Abra o <b>link</b> ou leia o <b>QR code</b> que o responsável da empresa enviou. Se preferir, cole o código abaixo.</p>
      ${window.CONEXAO_ERRO ? `<div class="erro">${esc(window.CONEXAO_ERRO)}</div>` : ""}
      <label>Código da empresa</label><textarea id="cn_codigo" rows="3" autocomplete="off" spellcheck="false" placeholder="Cole aqui o código ou o link completo"></textarea>
      <div id="msg"></div><button class="pri" data-act="conectar-codigo">Conectar</button>
      ${qr ? '<div style="height:10px"></div><button data-act="conectar-qr">📷 Ler QR code com a câmera</button><div id="cn_cam"></div>' : ""}`;
  }
  function avisoTroca() {
    const p = window.Conexao && window.Conexao.pendente();
    return p ? `<div class="aviso">Chegou um link da empresa <b>${esc(p.nome || new URL(p.url).host)}</b>. Quer trocar para ela?<br><button class="pri" data-act="aceitar-troca">Trocar de empresa</button><button data-act="recusar-troca">Continuar nesta</button></div>` : "";
  }
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const rotuloPeriodo = (p, nivel) => nivel === "mes" ? `${MESES[Number(p.ini.slice(5, 7)) - 1]}/${p.ini.slice(0, 4)}` : `${brDia(p.ini).slice(0, 5)} a ${brDia(p.fim).slice(0, 5)}`;
  const barraMeta = (rotulo, real, meta, unid, minimo) => {
    const pct = meta > 0 ? Math.min(100, Math.round(real / meta * 100)) : 0, bom = minimo ? real >= meta : real >= meta;
    return `<div class="card"><b>${rotulo}</b><br>Previsto: ${fmtInt(meta)} ${unid} · Realizado: ${fmtInt(real)} ${unid} (${meta > 0 ? Math.round(real / meta * 100) : 0}%)
      <div style="background:#d6dae0;border-radius:8px;height:14px;margin-top:.4rem" role="img" aria-label="${pct}% da meta"><div class="fill" style="width:${pct}%;height:14px;border-radius:8px;background:${bom ? "#1f7a4d" : "#b7791f"}"></div></div></div>`;
  };
  function vDesempenho() {
    const d = S.desemp, nivel = S.deNivel || "mes";
    const aviso = S.desempErro ? `<div class="aviso">${esc(S.desempErro)}</div>` : "";
    let corpo;
    if (!d) corpo = `<div class="info">${esc(S.desempErro ? "" : "Carregando…")}</div>`;
    else {
      const lista = nivel === "mes" ? d.meses : d.semanas, atual = lista[0], m = d.metas || {};
      const kml = v => v == null ? "—" : fmtDec(v) + " km/l";
      const metasHtml = nivel === "mes" ? ((m.coletas_mes ? barraMeta("📦 Coletas no mês", atual.coletas, m.coletas_mes, "coletas") : "")
        + (m.km_mes ? barraMeta("🛣️ Km no mês (planejamento)", atual.km, m.km_mes, "km") : "")
        + (m.consumo_min ? `<div class="card"><b>⛽ Consumo médio</b><br>Previsto: pelo menos ${fmtDec(m.consumo_min)} km/l · Realizado: ${kml(atual.consumo)}${atual.consumo != null ? (atual.consumo >= m.consumo_min ? " ✅" : " ⚠️") : ""}</div>` : "")) : "";
      corpo = `<div class="card"><b>${nivel === "mes" ? "Este mês" : "Esta semana"} (${esc(rotuloPeriodo(atual, nivel))})</b>
        <div class="grade3" style="grid-template-columns:repeat(2,1fr);margin-top:.5rem">
          <div><span class="ok-num">${atual.coletas}</span><br>coletas</div><div><span class="ok-num">${fmtInt(atual.km)}</span><br>km</div>
          <div><span class="ok-num">${atual.abastecimentos}</span><br>abastecimentos</div><div><span class="ok-num">${kml(atual.consumo)}</span><br>consumo médio</div></div>
        <p class="peq">${fmtDec(atual.peso_kg)} kg coletados · ${fmtDec(atual.litros)} L abastecidos · ${atual.jornadas} jornada(s) · ${atual.checklists} checklist(s) · ${atual.ocorrencias} ocorrência(s)</p></div>
        ${metasHtml}${nivel === "mes" && !metasHtml ? '<p class="peq">Sua empresa ainda não definiu metas para você.</p>' : ""}
        ${d.pendentes ? `<div class="aviso">⏳ ${d.pendentes} registro(s) aguardando conferência da empresa.</div>` : ""}
        ${d.rejeitados ? `<div class="erro">${d.rejeitados} registro(s) devolvido(s) nos últimos 30 dias. Veja em <b>Meus registros</b> para corrigir.</div>` : ""}
        ${(d.por_veiculo || []).length ? `<h3>Por caminhão (este mês)</h3>${d.por_veiculo.map(v => `<div class="card"><b>🚚 ${esc(v.placa)}</b><br>${fmtInt(v.km)} km · ${fmtDec(v.litros)} L · ${kml(v.consumo)}</div>`).join("")}` : ""}
        <h3>Histórico ${nivel === "mes" ? "mensal" : "semanal"}</h3>
        <table style="width:100%"><thead><tr><th>Período</th><th>Coletas</th><th>Km</th><th>Abast.</th><th>km/l</th></tr></thead><tbody>${lista.map(p => `<tr><td>${esc(rotuloPeriodo(p, nivel))}</td><td>${p.coletas}</td><td>${fmtInt(p.km)}</td><td>${p.abastecimentos}</td><td>${p.consumo == null ? "—" : fmtDec(p.consumo)}</td></tr>`).join("")}</tbody></table>
        <p class="peq">Dirija com segurança: o desempenho aqui não considera velocidade. Km e consumo vêm dos abastecimentos registrados.</p>`;
    }
    return `${barra()}<button data-act="ir" data-t="home" style="width:auto;min-height:2.6rem">← Início</button><h2>📈 Meu desempenho</h2>
      <div class="linha"><button class="${nivel === "semana" ? "pri" : ""}" data-act="de-nivel" data-n="semana">Semana</button><button class="${nivel === "mes" ? "pri" : ""}" data-act="de-nivel" data-n="mes">Mês</button></div>${aviso}${corpo}`;
  }
  async function carregarDesempenho() {
    if (!S.sessao) return;
    const chave = "desemp:" + S.sessao.nome;
    if (!S.desemp) { const c = await idb.get("cache", chave); if (c) S.desemp = c.v; }
    S.desempErro = "";
    if (!online()) S.desempErro = S.desemp ? "Sem sinal: mostrando os números salvos neste celular." : "Sem sinal: não foi possível carregar o desempenho.";
    else {
      try {
        const r = await rpc("app_desempenho", { p_token: token() });
        if (!r || !Array.isArray(r.meses) || !Array.isArray(r.semanas)) throw new Error("resposta_invalida");
        S.desemp = r; await idb.put("cache", { k: chave, v: r });
      } catch (e) {
        if (e.message === "sessao_invalida") return sessaoExpirada();
        S.desempErro = e.rede ? "Sem sinal: mostrando os números salvos neste celular." : "Não foi possível carregar o desempenho. Confirme se a atualização 5 do banco foi instalada.";
      }
    }
    if (S.tela === "desempenho") render();
  }
  const CRIT_TXT = { critico: "🔴 Crítico", atencao: "🟡 Atenção", baixa: "🟢 Baixa" };
  const STATUS_REL = { recebido: "Recebido", visualizado: "Visto pela oficina", agendado: "Agendado", em_andamento: "Em andamento", concluido: "Concluído", recusado: "Encerrado" };
  const brDia = d => d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—";
  function vSaude() {
    const placa = S.veiculo;
    if (!placa) return `${barra()}<button data-act="ir" data-t="home" style="width:auto;min-height:2.6rem">← Início</button><h2>🩺 Saúde do caminhão</h2><div class="info">Escolha o caminhão na tela inicial.</div>`;
    const h = S.saude && S.saude.placa === placa ? S.saude : null;
    const aviso = S.saudeErro ? `<div class="aviso">${esc(S.saudeErro)}</div>` : "";
    let corpo;
    if (!h) corpo = `<div class="info">${esc(S.saudeErro ? "" : "Carregando…")}</div>`;
    else {
      const r = h.resumo || {}, um = r.ultima_manutencao, pr = r.proxima_revisao, ua = h.ultimo_abastecimento, alertas = r.alertas || [];
      const normal = h.situacao === "normal";
      const proxTxt = pr ? `${esc(pr.regra)}${pr.km_alvo != null ? ` · aos ${fmtInt(pr.km_alvo)} km` : ""}${pr.falta_km != null ? ` (${pr.falta_km >= 0 ? "faltam " + fmtInt(pr.falta_km) : "passou " + fmtInt(-pr.falta_km)} km)` : pr.falta_dias != null ? ` (${pr.falta_dias >= 0 ? "faltam " + pr.falta_dias : "passou " + (-pr.falta_dias)} dias)` : ""}` : "Sem previsão cadastrada";
      corpo = `<div class="${normal ? "ok-grande" : "aviso"}" style="text-align:center"><div class="ok-titulo">${normal ? "✅ Normal" : "⚠️ Atenção"}</div>${h.relatos_abertos ? `<div class="peq">${h.relatos_abertos} relato(s) de manutenção em aberto</div>` : ""}</div>
        ${alertas.map(a => `<div class="${a.nivel === "err" ? "erro" : "aviso"}">${esc(a.texto)}</div>`).join("")}
        <div class="card"><b>⛽ Último abastecimento</b><br>${ua ? `${brDia(ua.data)} · ${fmtInt(ua.km)} km` : "Nenhum registrado"}</div>
        <div class="card"><b>🔧 Última manutenção</b><br>${um ? `${brDia(um.data)} · ${esc(um.servico)}${um.km ? ` · ${fmtInt(um.km)} km` : ""}` : "Nenhuma registrada"}</div>
        <div class="card"><b>📅 Próxima revisão</b><br>${proxTxt}</div>
        ${h.ultimo_checklist ? `<div class="card"><b>📝 Último checklist</b><br>${brDia(h.ultimo_checklist.data)} · ${({ ok: "Tudo certo", atencao: "Itens com atenção", problema: "Problema identificado" })[h.ultimo_checklist.resultado] || ""}</div>` : ""}
        <h3>Problemas dos últimos 90 dias</h3>${(h.problemas || []).length ? h.problemas.map(p => `<div class="card"><b>${CRIT_TXT[p.criticidade] || ""}</b> · ${brDia(p.data)} · ${esc(STATUS_REL[p.status] || p.status)}<br><span class="peq">${esc(p.descricao)}</span></div>`).join("") : '<p class="peq">Nenhum problema registrado.</p>'}
        <p class="peq">Resumo atualizado pelo sistema da empresa em ${h.atualizado_em ? brDia(h.atualizado_em) : "—"}.</p>`;
    }
    return `${barra()}<button data-act="ir" data-t="home" style="width:auto;min-height:2.6rem">← Início</button><h2>🩺 Saúde do caminhão</h2><p><b>🚚 ${esc(placa)}</b></p>${aviso}${corpo}`;
  }
  async function carregarSaude(silencioso) {
    const placa = S.veiculo; if (!placa || !S.sessao) return;
    const chave = "saude:" + placa;
    if (!S.saude || S.saude.placa !== placa) { const c = await idb.get("cache", chave); if (c) S.saude = c.v; }
    S.saudeErro = "";
    if (!online()) { if (!silencioso) S.saudeErro = S.saude && S.saude.placa === placa ? "Sem sinal: mostrando o último resumo salvo neste celular." : "Sem sinal: não foi possível carregar o resumo."; if (S.tela === "saude") render(); return; }
    try {
      const r = await rpc("app_saude", { p_token: token(), p_placa: placa });
      if (!r || typeof r !== "object" || r.placa !== placa) throw new Error("resposta_invalida");
      S.saude = r; await idb.put("cache", { k: chave, v: r });
    } catch (e) {
      if (e.message === "sessao_invalida") return sessaoExpirada();
      if (!silencioso) S.saudeErro = e.rede ? "Sem sinal: mostrando o último resumo salvo." : "Não foi possível carregar a saúde do caminhão. Confirme se a atualização 4 do banco foi instalada.";
    }
    if (S.tela === "saude" || S.tela === "home") render();
  }
  const horaBR = iso => { try { return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
  const tipoDiario = t => t === "inicio" ? "inicio_jornada" : t === "fim" ? "fim_jornada" : t;
  function eventosDoDia() {  // servidor + o que ainda está só neste celular
    const dia = S.diarioData || hoje(), lista = [];
    ((S.diario && S.diario.eventos) || []).forEach(e => lista.push(Object.assign({ nuvem: true }, e)));
    (S._fila || []).filter(i => i.motorista === S.sessao.nome).forEach(i => {
      const r = i.reg || {}, q = i.registrado_em;
      if (isoData(new Date(q)) !== dia) return;
      let e = null;
      if (i.tipo === "evento") e = { tipo: tipoDiario(r.tipo), placa: r.placa, odometro: r.odometro, texto: r.texto };
      else if (i.tipo === "checklist") e = { tipo: "inspecao", placa: r.placa, odometro: r.odometro, texto: (r.itens || []).some(x => x.status === "problema") ? "Problema identificado" : (r.itens || []).some(x => x.status === "atencao") ? "Itens com atenção" : "Tudo certo" };
      else if (i.tipo === "abast") e = { tipo: "abastecimento", placa: r.placa, odometro: r.odometro, texto: `${fmtDec(r.litros)} L${r.posto ? " · " + r.posto : ""}` };
      else if (i.tipo === "coleta") e = { tipo: "coleta", placa: r.placa, texto: `${r.cliente || "Cliente"}${r.peso_liquido != null ? " · " + fmtDec(r.peso_liquido) + " kg" : ""}` };
      else if (i.tipo === "manutencao") e = { tipo: "ocorrencia", placa: r.placa, odometro: r.odometro, texto: "Relato de manutenção: " + String(r.descricao || "").slice(0, 120) };
      if (e) lista.push(Object.assign(e, { quando: q, nuvem: false }));
    });
    return lista.sort((a, b) => new Date(a.quando).getTime() - new Date(b.quando).getTime());
  }
  function vDiario() {
    const dia = S.diarioData || hoje(), ehHoje = dia === hoje(), ev = eventosDoDia();
    const jornadas = ev.filter(e => e.tipo === "inicio_jornada" || e.tipo === "fim_jornada"), ultima = jornadas[jornadas.length - 1];
    const emJornada = !!ultima && ultima.tipo === "inicio_jornada";
    const f = S.djForm;
    let form = "";
    if (f && ehHoje) {
      const odoCampo = `<label for="dj_odo">Odômetro (km)</label><input id="dj_odo" data-mask="int" inputmode="numeric">`;
      const textoCampo = f === "parada" ? `<label for="dj_motivo">Motivo</label><select id="dj_motivo">${MOTIVOS_PARADA.map(m => `<option>${esc(m)}</option>`).join("")}</select><label for="dj_txt">Detalhe (opcional)</label><textarea id="dj_txt" maxlength="250" rows="2"></textarea>`
        : f === "ocorrencia" ? `<label for="dj_txt">O que aconteceu? (obrigatório)</label><textarea id="dj_txt" maxlength="300" rows="3"></textarea><p class="peq">Para problema mecânico, use também <b>Manutenção</b> (com foto).</p>`
        : `<label for="dj_txt">Observação (opcional)</label><textarea id="dj_txt" maxlength="300" rows="2"></textarea>`;
      form = `<div class="card"><b>${esc(DIARIO_TIPOS[tipoDiario(f)][1])}</b>${f === "inicio" || f === "fim" ? `<br><span class="peq">Caminhão: ${esc(S.veiculo || "—")}</span>${odoCampo}` : ""}${textoCampo}
        <div id="msg" role="alert"></div><button class="pri" data-act="dj-salvar">Salvar</button><div style="height:.4rem"></div><button data-act="dj-cancelar">Cancelar</button></div>`;
    }
    const botoes = !ehHoje || f ? "" : `<div class="grade3" style="grid-template-columns:repeat(2,1fr)">
      ${emJornada ? '<button class="pri" data-act="dj-abrir" data-f="fim">🏁<br>Finalizar jornada</button>' : '<button class="pri" data-act="dj-abrir" data-f="inicio">🟢<br>Iniciar jornada</button>'}
      <button data-act="dj-abrir" data-f="parada">⏸️<br>Parada</button><button data-act="dj-abrir" data-f="ocorrencia" style="grid-column:1/-1">⚠️ Registrar ocorrência</button></div>`;
    const linhas = ev.map(e => { const t = DIARIO_TIPOS[e.tipo] || ["•", e.tipo]; return `<li class="dj-item"><span class="dj-h">${esc(horaBR(e.quando))}</span><div class="dj-c"><b>${t[0]} ${esc(t[1])}</b>${e.placa ? ` · ${esc(e.placa)}` : ""}${e.odometro != null ? ` · ${fmtInt(e.odometro)} km` : ""}${e.texto ? `<br><span class="peq">${esc(e.texto)}</span>` : ""}${e.nuvem === false ? '<br><span class="peq">⏳ aguardando envio</span>' : ""}</div></li>`; }).join("");
    const aviso = S.diarioErro ? `<div class="aviso">${esc(S.diarioErro)}</div>` : "";
    return `${barra()}<button data-act="ir" data-t="home" style="width:auto;min-height:2.6rem">← Início</button><h2>📖 Meu diário de bordo</h2>
      <label for="dj_data">Dia</label><input type="date" id="dj_data" value="${dia}" max="${hoje()}" min="${diasAtras(30)}">
      ${ehHoje ? `<p class="peq">${emJornada ? "🟢 Jornada em andamento" : jornadas.length ? "🏁 Jornada finalizada" : "Jornada ainda não iniciada"}</p>` : ""}
      ${aviso}${botoes}${form}
      <h3>Linha do tempo</h3>${linhas ? `<ul class="dj-lista">${linhas}</ul>` : '<p class="peq">Nada registrado neste dia.</p>'}`;
  }
  async function carregarDiario() {
    const dia = S.diarioData || hoje();
    S.diarioErro = "";
    if (!online()) { S.diarioErro = "Sem sinal: mostrando só o que está neste celular."; S.diario = null; if (S.tela === "diario") render(); return; }
    try {
      const r = await rpc("app_diario", { p_token: token(), p_data: dia });
      S.diario = { data: dia, eventos: Array.isArray(r && r.eventos) ? r.eventos : [] };
    } catch (e) {
      S.diario = null;
      if (e.message === "sessao_invalida") return sessaoExpirada();
      S.diarioErro = e.rede ? "Sem sinal: mostrando só o que está neste celular." : "Não foi possível carregar o diário da nuvem. Confirme se a atualização 3 do banco foi instalada.";
    }
    if (S.tela === "diario") render();
  }
  async function salvarEvento() {
    const f = S.djForm; if (!f) return;
    const erros = [], txtEl = $("#dj_txt"), texto = (txtEl ? txtEl.value : "").trim();
    let odo = null;
    if (f === "inicio" || f === "fim") {
      if (!S.veiculo) erros.push("Escolha o caminhão antes (tela inicial → Trocar caminhão).");
      odo = parseIntBR($("#dj_odo").value);
      if (odo == null || !Number.isSafeInteger(odo)) erros.push("Informe o odômetro.");
      else if (S.veiculo && odo < ultimoOdo(S.veiculo) - 1) erros.push(`O odômetro (${fmtInt(odo)}) está menor que o último registrado (${fmtInt(ultimoOdo(S.veiculo))}). Confira.`);
    }
    let txt = texto;
    if (f === "parada") txt = $("#dj_motivo").value + (texto ? ": " + texto : "");
    if (f === "ocorrencia" && !texto) erros.push("Descreva a ocorrência.");
    if (erros.length) return msg(erros.map(esc).join("<br>"));
    const reg = { tipo: f, placa: S.veiculo || null, odometro: odo, texto: txt.slice(0, 300) };
    try {
      await idb.put("fila", { id_cliente: uuid(), tipo: "evento", motorista: S.sessao.nome, registrado_em: new Date().toISOString(), placa: reg.placa, reg, erro: null });
      S.djForm = null; S._fila = await contarFila(); render();
      sincronizar().then(() => carregarDiario()).catch(() => { });
    } catch (e) { msg("Não foi possível guardar neste celular. Libere espaço e tente de novo."); }
  }
  const checklistCfg = () => { const c = S.listas && S.listas.checklist; return c && c.ativo && Array.isArray(c.itens) && c.itens.length ? c : null; };
  function checklistPendente() {
    const c = checklistCfg(); if (!c || !S.veiculo || !S.sessao) return false;
    if ((c.feitos_hoje || []).includes(S.veiculo)) return false;
    return !(S._fila || []).some(i => i.tipo === "checklist" && i.motorista === S.sessao.nome && i.placa === S.veiculo && i.reg && i.reg.data === hoje());
  }
  const radiosItem = i => Object.entries(CHECK_STATUS).map(([v, t]) => `<label class="ckop ck-${v}"><input type="radio" name="ck_s_${i}" value="${v}"><span>${t}</span></label>`).join("");
  function vChecklist() {
    const c = checklistCfg(), itens = c ? c.itens : [];
    if (!c) return `${topo("📝 Checklist do dia")}<div class="info">O checklist não está ativo. <button data-act="ir" data-t="home">Voltar ao início</button></div>`;
    const blocos = itens.map((it, i) => `<div class="card ck-item" data-i="${i}"><b>${i + 1}. ${esc(it.nome)}</b>
      <div class="ckops">${radiosItem(i)}</div>
      <div class="ck-det" id="ck_d_${i}" style="display:none">
        <label for="ck_o_${i}">O que você viu? (obrigatório)</label><textarea id="ck_o_${i}" maxlength="500" rows="2"></textarea>
        <label class="chk ck-impede" id="ck_pw_${i}" style="display:none"><input type="checkbox" id="ck_p_${i}"> Impede o caminhão de rodar</label>
        <div class="linha"><button data-act="foto" data-alvo="ck_c_${i}">📷 Foto</button><button data-act="foto" data-alvo="ck_g_${i}">🖼️ Galeria</button></div>
        <input type="file" id="ck_c_${i}" accept="image/jpeg,image/png,image/webp" capture="environment" hidden><input type="file" id="ck_g_${i}" accept="image/jpeg,image/png,image/webp" multiple hidden>
        <div id="ck_fl_${i}"></div></div></div>`).join("");
    return `${topo("📝 Checklist do dia")}<div class="card"><b>Caminhão:</b> ${esc(S.veiculo)}<br><span class="peq">Confira o veículo antes de sair. Leva 1 minuto.</span></div>
      <label for="ck_odo">Odômetro (km)</label><input id="ck_odo" data-mask="int" inputmode="numeric">
      <button data-act="ck-todos-ok" style="margin:.6rem 0">✅ Marcar tudo certo nos que faltam</button>
      ${blocos}
      <div id="ck_hw" style="display:none"><label for="ck_hor">Horímetro (horas) — necessário para abrir o relato de manutenção</label><input id="ck_hor" data-mask="dec"></div>
      <label for="ck_obs">Observação geral (opcional)</label><textarea id="ck_obs" maxlength="500" rows="2"></textarea>
      <div id="msg" role="alert"></div><button class="pri" data-act="ck-salvar" id="ck_btn">✅ Concluir checklist</button>
      <div style="height:.6rem"></div><button data-act="ir" data-t="home">Fazer depois</button>`;
  }
  function vChecklistOk() {
    const r = S.chkOk || { res: "ok", relatos: 0 };
    const t = r.res === "problema" ? ["🔴 Problema registrado", "erro"] : r.res === "atencao" ? ["⚠️ Registrado com itens de atenção", "aviso"] : ["✅ Tudo certo! Bom trabalho.", "ok-grande"];
    return `${barra()}<div class="${t[1]}"><h2>${t[0]}</h2><p>Checklist do caminhão <b>${esc(r.placa || S.veiculo)}</b> registrado${S.okMsg ? " — " + esc(S.okMsg) : ""}.</p>
      ${r.relatos ? `<p>${r.relatos} relato(s) de manutenção foram abertos automaticamente. Acompanhe em <b>Manutenção</b>.</p>` : ""}</div>
      <button class="pri" data-act="ir" data-t="home">🏠 Ir para o início</button>`;
  }
  function vHome() {
    const nome = esc(S.sessao.nome.split(" ")[0]), on = online(), n = S.filaN || 0;
    const hero = `<header class="hero"><div class="hero-topo"><div class="hero-logo">${LOGOTRUCK}<span>FROTA DE<br><b>MOTORISTAS</b></span></div></div>${HEROI}
      <div class="hero-saud"><h1>Olá, ${nome}! <span class="aceno" aria-hidden="true">👋</span></h1><p>Tenha um ótimo trabalho hoje!</p></div></header>`;
    const veic = S.veiculo
      ? `<div class="vcard anim" style="--i:0"><span class="vcard-i">${ico("truck", 30)}</span><div class="vcard-x"><small>Meu caminhão</small><b>${esc(S.veiculo)}</b><span class="vcard-ok">${ico("check", 14)} Veículo selecionado</span></div>
          <div class="vcard-b"><button class="pilula" data-act="ir" data-t="saude">Detalhes ${ico("chev", 16)}</button><button class="link" data-act="trocar-veiculo">Trocar caminhão</button></div></div>`
      : `<div class="vcard anim" style="--i:0"><span class="vcard-i">${ico("truck", 34)}</span><div class="vcard-x"><small>Meu caminhão</small><b>Nenhum escolhido</b></div><div class="vcard-b"><button class="pilula" data-act="trocar-veiculo">Escolher ${ico("chev", 16)}</button></div></div>`;
    const status = n
      ? `<div class="stat sync anim" style="--i:1"><span class="stat-i ${S.sync ? "gira" : ""}">${ico(S.sync ? "sync" : "cloud", 30)}</span><div class="stat-x"><b>${S.sync ? "Sincronização em andamento…" : "Registros aguardando envio"}</b><small>${n} registro(s) aguardando envio${on ? "" : " · sem sinal"}</small></div>${on ? '<button class="pilula esc" data-act="sincronizar">Enviar agora</button>' : ""}</div>`
      : on ? `<div class="stat ok anim" style="--i:1"><span class="stat-i">${ico("check", 28)}</span><div class="stat-x"><b>Tudo certo!</b><small>Você está online e seus registros serão sincronizados.</small></div><span class="sinal" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>`
      : `<div class="stat off anim" style="--i:1"><span class="stat-i">${ico("cloud", 28)}</span><div class="stat-x"><b>Sem sinal</b><small>Seus registros ficam guardados no celular e serão enviados depois.</small></div></div>`;
    const alertaSaude = S.saude && S.saude.placa === S.veiculo && S.saude.situacao === "atencao"
      ? `<div class="aviso anim" style="--i:2">⚠️ Este caminhão tem alertas de manutenção.<br><button data-act="ir" data-t="saude">Ver saúde do caminhão</button></div>` : "";
    const chk = checklistPendente()
      ? `<div class="aviso anim" style="--i:2">📝 O checklist de hoje deste caminhão ainda não foi feito.<br><button class="pri" data-act="abrir-checklist">Fazer checklist agora</button></div>`
      : (checklistCfg() && S.veiculo ? '<p class="peq chk-ok">✅ Checklist de hoje feito.</p>' : "");
    return `${barra({ home: true })}${hero}<div class="home-corpo">${veic}${status}${devolvidosHome()}${alertaSaude}${chk}
      <div class="sec-t"><span>O que deseja fazer?</span><small>${ico("trend", 16)} Acesso rápido</small></div>
      <div class="tiles">${tile(3, "ir", "abast", "fuel", "Abastecer")}${tile(4, "ir", "coleta", "box", "Coletas")}${tile(5, "ir", "manutencao", "wrench", "Manutenção")}${tile(6, "ir", "clientes", "users", "Clientes")}${tile(7, "ir", "meus", "book", "Meus registros")}${tile(8, "ir", "dre", "chart", "Meu painel")}</div>
      <div class="clinks">${cartaoLink(9, "frota", "truck", "Registros da Frota", "Informações da frota")}${cartaoLink(10, "saude", "heart", "Saúde do Caminhão", "Condição do veículo")}${cartaoLink(11, "diario", "book", "Meu diário de bordo", "Linha do tempo do dia")}${cartaoLink(12, "desempenho", "trend", "Meu desempenho", "Metas e resultados")}</div></div>${navInferior("home")}`;
  }
  function vVeiculos() {
    const veiculos = (S.listas && S.listas.veiculos) || [];
    return `${barra()}<h1>Escolha seu caminhão</h1><p class="peq">Selecione o veículo que você está usando.</p>
      ${S.listasErro ? `<div class="aviso">${esc(S.listasErro)}</div>` : ""}
      ${veiculos.length ? `<label for="veiculo">Caminhão</label><select id="veiculo">${optsPlaca("")}</select><div id="msg" role="alert"></div><button class="pri" data-act="selecionar-veiculo">Continuar</button>` : '<div class="info">Nenhum veículo disponível. Atualize a lista ou avise o responsável.</div>'}
      <button data-act="recarregar-veiculos">🔄 Atualizar veículos</button>`;
  }
  function vManutencao() {
    const r = S.rasc || {};
    return `${topo("🔧 Relatar manutenção", true)}<div class="card"><b>Caminhão:</b> ${esc(S.veiculo)}</div>
      <label for="ma_odo">Odômetro (km)</label><input id="ma_odo" data-mask="int" value="${r.odometro != null ? fmtInt(r.odometro) : ""}">
      <label for="ma_hora">Horímetro (horas)</label><input id="ma_hora" data-mask="dec" value="${r.horimetro != null ? fmtDec(r.horimetro) : ""}">
      <label for="ma_cat">Sistema</label><select id="ma_cat"><option value="">— selecione —</option>${Object.entries(CATEGORIAS).map(([v, texto]) => `<option value="${v}" ${r.categoria === v ? "selected" : ""}>${esc(texto)}</option>`).join("")}</select>
      <fieldset><legend>Nível de criticidade</legend>${Object.entries(CRITICIDADES).map(([v, texto]) => `<label class="chk"><input type="radio" name="criticidade" value="${v}" ${r.criticidade === v ? "checked" : ""}> ${texto}</label>`).join("")}</fieldset>
      <label for="ma_desc">Descreva o problema</label><textarea id="ma_desc" maxlength="2000">${esc(r.descricao || "")}</textarea>
      <label>Fotos (opcional, até 5, 5 MiB cada)</label><div class="linha"><button data-act="foto" data-alvo="ma_cam">📷 Tirar foto</button><button data-act="foto" data-alvo="ma_fotos">🖼️ Galeria</button></div>
      <input type="file" id="ma_cam" accept="image/jpeg,image/png,image/webp" capture="environment" hidden><input type="file" id="ma_fotos" accept="image/jpeg,image/png,image/webp" multiple hidden>
      <label for="ma_video">Vídeo curto (opcional, até 15 segundos e 20 MiB)</label><input type="file" id="ma_video" accept="video/mp4,video/webm,video/quicktime"><div id="ma_anexos">${listarAnexos()}</div>
      <div id="msg"></div><button class="pri" data-act="validar-manutencao">Continuar</button>`;
  }
  function vConfManutencao() {
    const r = S.rasc;
    return `${topo("Confira o relato", true)}<div class="card"><b>Caminhão:</b> ${esc(r.placa)}<br><b>Odômetro:</b> ${fmtInt(r.odometro)} km<br><b>Horímetro:</b> ${fmtDec(r.horimetro)} h<br><b>Sistema:</b> ${esc(CATEGORIAS[r.categoria])}<br><b>Criticidade:</b> ${esc(CRITICIDADES[r.criticidade])}<br><b>Problema:</b> ${esc(r.descricao)}</div>
      <p>${S.anexos.length} evidência(s) selecionada(s)</p>
      <label class="chk"><input type="checkbox" id="cf_ok"> Confirmo os dados do relato</label><div id="msg"></div><div class="linha"><button data-act="voltar-form">← Corrigir</button><button class="pri" id="btn_salvar" data-act="salvar-manutencao" disabled>✅ Salvar relato</button></div>`;
  }
  function vManutencoes() {
    const fila = (S._fila || []).filter(i => i.tipo === "manutencao" && i.motorista === S.sessao.nome);
    const locais = fila.map(i => `<div class="card"><b>${esc(CATEGORIAS[i.reg.categoria])}</b> · ${esc(i.placa)}<br>${esc(CRITICIDADES[i.reg.criticidade])}<div class="st">📥 ${i.servidor_id ? "Relato enviado; evidências aguardando envio" : "Aguardando envio"}</div>${i.erro ? `<div class="erro">${esc(i.erro)}</div>` : ""}${!i.servidor_id ? `<button class="perigo" data-act="excluir-fila" data-id="${esc(i.id_cliente)}">Excluir relato local</button>` : ""}</div>`).join("");
    const estados = { recebido: "Recebido", visualizado: "Visualizado", agendado: "Agendado", em_andamento: "Em andamento", concluido: "Concluído", cancelado: "Cancelado" };
    const relatos = S.manutencoes == null ? `<div class="info">${esc(S.manutErro || "Carregando relatos…")}</div>` : S.manutencoes.length ? S.manutencoes.map(r => `<div class="card"><b>${esc(CATEGORIAS[r.categoria] || r.categoria)}</b> · ${esc(r.placa)}<br>${esc(CRITICIDADES[r.criticidade] || r.criticidade)}<br>${esc(r.descricao)}<div class="st">${r.visualizado_em ? "✅ Visto pelo responsável" : "⏳ Ainda não visualizado"}</div><div>Estado: ${esc(estados[r.status] || r.status || "registrado")}</div></div>`).join("") : '<p class="peq">Nenhum relato enviado.</p>';
    const hist = S.historico == null ? `<div class="info">${esc(S.manutErro || "Carregando histórico…")}</div>` : S.historico.length ? S.historico.map(r => `<div class="card"><b>${esc(CATEGORIAS[r.categoria] || r.categoria || "Manutenção")}</b>${r.concluido_em ? ` · ${esc(brData(String(r.concluido_em).slice(0, 10)))}` : ""}<br>${esc(r.descricao || "")}</div>`).join("") : '<p class="peq">Nenhuma manutenção concluída encontrada.</p>';
    return `${topo("📋 Manutenção")}<div id="msg"></div>${locais ? `<h2>No celular</h2>${locais}` : ""}<h2>Meus relatos</h2>${relatos}<h2>Últimas 5 manutenções concluídas · ${esc(S.veiculo)}</h2>${hist}<button data-act="atualizar-manutencoes">🔄 Atualizar</button>`;
  }
  const fotosExistentes = () => (S.edit && S.edit.fotosExistentes) || 0;
  const miniaturas = fotos => fotos.length ? `<div class="miniaturas">${fotos.map(f => `<div class="mini"><img src="data:image/jpeg;base64,${f}"></div>`).join("")}</div>` : "";
  function pintarFotos(pref) {
    const prev = $("#" + pref + "_prev"); if (!prev) return;
    const ex = fotosExistentes(), total = ex + S.fotos.length;
    prev.innerHTML = (ex ? `<p class="peq">✔ ${ex} foto(s) enviada(s) antes serão mantidas.</p>` : "")
      + (S.fotos.length ? `<div class="miniaturas">${S.fotos.map((f, i) => `<div class="mini"><img src="data:image/jpeg;base64,${f}"><button class="x" data-act="rm-foto" data-i="${i}" data-pref="${pref}" aria-label="Remover foto">✕</button></div>`).join("")}</div>` : "");
    const c = $("#" + pref + "_cont"); if (c) c.textContent = `(${total}/${MAX_FOTOS})`;
    ["cam", "gal"].forEach(k => { const bt = $("#" + pref + "_b" + k); if (bt) bt.disabled = total >= MAX_FOTOS; });
  }
  function blocoFoto(pref, obrigatoria) {
    return `<label>📷 Fotos ${obrigatoria ? "do comprovante (pelo menos 1)" : "(opcional)"} <span id="${pref}_cont" class="peq"></span></label>
      <div class="linha"><button data-act="foto" data-alvo="${pref}_cam" id="${pref}_bcam">📷 Tirar foto</button><button data-act="foto" data-alvo="${pref}_gal" id="${pref}_bgal">🖼️ Galeria</button></div>
      <input type="file" accept="image/*" capture="environment" id="${pref}_cam" hidden><input type="file" accept="image/*" multiple id="${pref}_gal" hidden>
      <div id="${pref}_prev"></div>`;
  }
  const topo = (titulo, relatos) => `${barra()}<div class="topo-acoes"><button data-act="ir" data-t="home">← Início</button>${relatos ? '<button data-act="ir" data-t="manutencoes">📋 Relatos</button>' : ""}</div><h2>${titulo}</h2>` +
    (S.edit ? '<div class="info">✏️ Você está corrigindo um registro. Ao salvar, ele volta para conferência.</div>' : "");

  function vAbast() {
    const L = S.listas, r = (S.rasc && Object.keys(S.rasc).length) ? S.rasc : (S.edit ? {} : sugestaoAb());
    if (!L || !L.veiculos.length || !L.combustiveis.length) return `${topo("⛽ Abastecimento")}<div class="erro">Faltam veículos ou combustíveis. Conecte-se à internet uma vez ou avise o responsável.</div>`;
    const minimo = r.data_abast && r.data_abast < diasAtras(DIAS_ATRAS) ? r.data_abast : diasAtras(DIAS_ATRAS);
    return `${topo("⛽ Abastecimento")}
      <label>Placa do veículo</label><select id="ab_placa">${optsPlaca(r.placa)}</select>
      <label>Combustível</label><select id="ab_comb">${opts(L.combustiveis, r.combustivel, "— selecione —")}</select>
      <label>Data do abastecimento</label><input type="date" id="ab_data" value="${r.data_abast || hoje()}" min="${minimo}" max="${hoje()}">
      ${seletorOutro("ab_posto", "Posto", L.postos || [], r.posto, "Nome do posto")}
      <label>Valor total pago (R$)</label><input id="ab_total" data-mask="money" placeholder="0,00" value="${r.valor_total ? num(r.valor_total) : ""}">
      <label>Litros abastecidos <span class="peq">(opcional: se não souber o valor por litro)</span></label><input id="ab_lit" data-mask="money" inputmode="decimal" placeholder="0,00">
      <label>Valor por litro (R$)</label><input id="ab_litro" data-mask="money" placeholder="0,00" value="${r.valor_litro ? num(r.valor_litro) : ""}">
      <label>Odômetro (km) — como está no painel <span class="peq">(opcional no ARLA)</span></label><input id="ab_odo" data-mask="int" placeholder="Ex.: 125.430" value="${r.odometro ? fmtInt(r.odometro) : ""}">
      ${blocoFoto("ab", true)}<div id="msg"></div><button class="pri" data-act="validar-abast" style="margin-top:1rem">Continuar</button>`;
  }
  function vConfAbast() {
    const r = S.rasc;
    return `${topo("Confira os dados")}<div class="card"><b>Motorista:</b> ${esc(S.sessao.nome)}<br><b>Placa:</b> ${esc(r.placa)}<br><b>Combustível:</b> ${esc(r.combustivel)}<br>
      <b>Data:</b> ${brData(r.data_abast)}<br><b>Posto:</b> ${esc(r.posto)}<br><b>Valor total:</b> R$ ${num(r.valor_total)}<br><b>Valor por litro:</b> R$ ${num(r.valor_litro)}<br>${ehArla(r.combustivel) && !r.odometro ? "" : `<b>Odômetro:</b> ${fmtInt(r.odometro)} km`}</div>
      <div class="metr"><div><b>${num(r.litros)}</b><span>Litros estimados</span></div><div><b>${r.km != null ? fmtInt(r.km) : "—"}</b><span>Km estimados</span></div><div><b>${r.consumo != null ? num(r.consumo) : "—"}</b><span>Km/L estimado</span></div></div>
      <p class="peq">Prévia baseada no último odômetro conhecido neste celular; pode mudar após o envio ou conferência. O rendimento pressupõe tanque cheio.</p>
      ${miniaturas(S.fotos)}${(r.alertas || []).map(a => `<div class="aviso">${esc(a)}</div>`).join("")}
      <label class="chk"><input type="checkbox" id="cf_ok"> Confirmo que os dados conferem com o comprovante</label><div id="msg"></div>
      <div class="linha" style="margin-top:1rem"><button data-act="voltar-form">← Corrigir</button><button class="pri" id="btn_salvar" data-act="salvar" disabled>${online() ? "✅ Enviar" : "💾 Salvar (envio depois)"}</button></div>`;
  }
  const passo = (id, rotulo, v) => `<label>${rotulo}</label><div class="passo"><button data-act="passo" data-alvo="${id}" data-d="-1">−</button><input id="${id}" type="number" inputmode="numeric" min="0" max="500" value="${v || 0}"><button data-act="passo" data-alvo="${id}" data-d="1">+</button></div>`;
  function vColeta() {
    const r = S.rasc || {}, L = S.listas;
    if (!L || !L.veiculos.length) return `${topo("📦 Coleta")}<div class="erro">Faltam veículos. Conecte-se à internet uma vez ou avise o responsável.</div>`;
    const minimo = r.data_coleta && r.data_coleta < diasAtras(DIAS_ATRAS) ? r.data_coleta : diasAtras(DIAS_ATRAS);
    return `${topo("📦 Coleta")}
      <label>Placa do veículo</label><select id="co_placa">${optsPlaca(r.placa)}</select>
      ${seletorOutro("co_cli", "Cliente / local da coleta (opcional)", L.clientes || [], r.cliente, "Nome do cliente")}
      <div id="nav_cli">${navCliente(r.cliente)}</div>
      <button data-act="marcar-coleta" style="margin-top:.6rem">📍 Marcar localização deste cliente</button><div id="msg_loc"></div><p class="peq">Toque só quando estiver no local do cliente.</p>
      <label>Data da coleta</label><input type="date" id="co_data" value="${r.data_coleta || hoje()}" min="${minimo}" max="${hoje()}">
      <h2>📥 Bombonas coletadas (com resíduo)</h2>${passo("co_q20", "Bombonas de 20 L", r.qtd_20)}${passo("co_q60", "Bombonas de 60 L", r.qtd_60)}${passo("co_q200", "Bombonas de 200 L", r.qtd_200)}
      <h2>📤 Bombonas entregues (vazias, deixadas no cliente)</h2><p class="peq">Deixe em 0 se não deixou nenhuma.</p>${passo("co_e20", "Bombonas de 20 L", r.qtd_ent_20)}${passo("co_e60", "Bombonas de 60 L", r.qtd_ent_60)}${passo("co_e200", "Bombonas de 200 L", r.qtd_ent_200)}
      <label>Peso na balança (kg) — só das coletadas, se já pesou</label><input id="co_peso" data-mask="dec" placeholder="Ex.: 245,5" value="${r.peso_bruto ? fmtDec(r.peso_bruto) : ""}">
      <label>Observações (opcional)</label><textarea id="co_obs" maxlength="300" placeholder="Ex.: cliente pediu retorno na sexta, bombona danificada...">${esc(r.observacoes || "")}</textarea>
      ${blocoFoto("co", false)}<div id="msg"></div><button class="pri" data-act="validar-coleta" style="margin-top:1rem">Continuar</button>`;
  }
  function vConfColeta() {
    const r = S.rasc;
    return `${topo("Confira a coleta")}<div class="card"><b>Motorista:</b> ${esc(S.sessao.nome)}<br><b>Placa:</b> ${esc(r.placa)}<br><b>Cliente:</b> ${esc(r.cliente || "—")}<br><b>Data:</b> ${brData(r.data_coleta)}</div>
      <p class="peq"><b>📥 Coletadas (com resíduo)</b></p><div class="metr"><div><b>${r.qtd_20}</b><span>20 L</span></div><div><b>${r.qtd_60}</b><span>60 L</span></div><div><b>${r.qtd_200}</b><span>200 L</span></div></div>
      <p class="peq"><b>📤 Entregues (vazias)</b></p><div class="metr"><div><b>${r.qtd_ent_20}</b><span>20 L</span></div><div><b>${r.qtd_ent_60}</b><span>60 L</span></div><div><b>${r.qtd_ent_200}</b><span>200 L</span></div></div>
      <div class="metr"><div><b>${fmtDec(r.tara)} kg</b><span>Tara</span></div><div><b>${r.peso_bruto ? fmtDec(r.peso_bruto) + " kg" : "—"}</b><span>Peso bruto</span></div><div><b>${r.peso_bruto ? fmtDec(r.peso_bruto - r.tara) + " kg" : "—"}</b><span>Peso líquido</span></div></div>
      ${r.observacoes ? `<p><b>Observações:</b> ${esc(r.observacoes)}</p>` : ""}${miniaturas(S.fotos)}
      ${(r.alertas || []).map(a => `<div class="aviso">${esc(a)}</div>`).join("")}
      <label class="chk"><input type="checkbox" id="cf_ok"> Confirmo que as quantidades coletadas e entregues estão corretas</label><div id="msg"></div>
      <div class="linha" style="margin-top:1rem"><button data-act="voltar-form">← Corrigir</button><button class="pri" id="btn_salvar" data-act="salvar" disabled>${online() ? "✅ Enviar" : "💾 Salvar (envio depois)"}</button></div>`;
  }
  function vOk() {
    const tipoTxt = S.tipo === "coleta" ? "Coleta" : S.tipo === "manutencao" ? "Manutenção" : "Abastecimento", enviado = S.okNum != null, corrigido = /Correção/.test(S.okMsg);
    const numTxt = S.okNum === "dup" ? "já registrado antes" : "Nº " + S.okNum;
    const caixa = enviado
      ? `<div class="ok-grande"><div class="ok-icone">✅</div><div class="ok-titulo">${S.okNum === "dup" ? "REGISTRO JÁ EXISTIA" : corrigido ? "CORREÇÃO ENVIADA" : "REGISTRO ENVIADO"}</div><div class="ok-tipo">${tipoTxt}</div><div class="ok-num">${esc(numTxt)}</div><p class="peq">${S.okNum === "dup" ? "Confira os dados em Meus registros ou Relatos; alterações neste rascunho não foram enviadas." : "Guarde este número. Se precisar, informe-o ao responsável."}</p></div>`
      : `<div class="ok-grande pend"><div class="ok-icone">📥</div><div class="ok-titulo">AINDA NÃO ENVIADO</div><div class="ok-tipo">${S.okErro ? esc(S.okErro) : "Salvo só neste celular. Será enviado sozinho quando houver sinal."}</div>${online() ? '<button class="pri" data-act="sincronizar" style="margin-top:.8rem">Enviar agora</button>' : ""}<p class="peq">Só vale como enviado quando aparecer o número do registro.</p></div>`;
    return `${barra()}${caixa}${S.okReg ? `<div class="card">${resumo(S.tipo, S.okReg)}</div>` : ""}
      <p class="peq">${S.tipo === "manutencao" ? 'Acompanhe o relato e as evidências em <b>Manutenção</b>.' : 'Errou algo? Em <b>Meus registros</b> você corrige ou cancela enquanto ele não for aprovado.'}</p>
      <button class="pri" data-act="ir" data-t="${S.tipo}">➕ Fazer outro registro</button><div style="height:.6rem"></div><button data-act="ir" data-t="home">🏠 Início</button>`;
  }
  const STATUS = { pendente: "🟡 Aguardando conferência", aprovado: "🟢 Aprovado", rejeitado: "🔴 Devolvido para correção", cancelado: "⚫ Cancelado" };
  function resumo(tipo, r) {
    if (tipo === "local") return `<b>📍 Localização</b><br>${esc(r.cliente)} · precisão ${esc(r.precisao_m)} m`;
    if (tipo === "evento") return `<b>${esc((DIARIO_TIPOS[r.tipo === "inicio" ? "inicio_jornada" : r.tipo === "fim" ? "fim_jornada" : r.tipo] || ["", r.tipo])[1])}</b><br>${esc(r.placa || "")}${r.texto ? " · " + esc(r.texto) : ""}`;
    if (tipo === "checklist") { const n = (r.itens || []).filter(x => x.status !== "ok").length; return `<b>📝 Checklist do caminhão</b><br>${esc(r.placa || "")} · ${n ? n + " item(ns) com atenção ou problema" : "tudo certo"}`; }
    if (tipo === "manutencao") return `<b>🔧 Manutenção</b><br>${esc(r.placa || "")} · ${esc(CATEGORIAS[r.categoria] || r.categoria)}<br>${esc(CRITICIDADES[r.criticidade] || r.criticidade)}`;
    const data = dataOperacional(tipo === "abast" ? r.data_abast : r.data_coleta);
    const dataExibida = data ? brData(data) : "Data ausente ou inválida";
    return tipo === "abast"
      ? `<b>⛽ Abastecimento</b> · ${dataExibida}<br>${esc(r.placa)} · ${esc(r.combustivel)}${r.posto ? " · " + esc(r.posto) : ""}<br>${r.valor_litro > 0 ? num(r.valor_total / r.valor_litro) + " L · " : ""}R$ ${num(r.valor_total)}${r.odometro > 0 ? " · odômetro " + fmtInt(r.odometro) : ""}`
      : `<b>📦 Coleta</b> · ${dataExibida}<br>${esc(r.placa)} · ${esc(r.cliente || "sem cliente")}<br>Coletou: 20 L × ${r.qtd_20} · 60 L × ${r.qtd_60} · 200 L × ${r.qtd_200}${(r.qtd_ent_20 || 0) + (r.qtd_ent_60 || 0) + (r.qtd_ent_200 || 0) ? `<br>Deixou: 20 L × ${r.qtd_ent_20 || 0} · 60 L × ${r.qtd_ent_60 || 0} · 200 L × ${r.qtd_ent_200 || 0}` : ""}`;
  }
  const mapsUrl = l => `https://www.google.com/maps/dir/?api=1&destination=${l.latitude},${l.longitude}`;
  const wazeUrl = l => `https://waze.com/ul?ll=${l.latitude},${l.longitude}&navigate=yes`;
  function navCliente(nome) {
    const l = S.locais && S.locais[String(nome || "").trim()];
    return l ? `<div class="linha" style="margin-top:.5rem"><a class="btn pri" href="${mapsUrl(l)}" target="_blank" rel="noopener">🧭 Como chegar</a><a class="btn" href="${wazeUrl(l)}" target="_blank" rel="noopener">Waze</a></div>` : "";
  }
  function atualizarNav() {
    const n = $("#nav_cli"), sel = $("#co_cli"); if (!n || !sel) return;
    n.innerHTML = navCliente(sel.value === OUTRO ? $("#co_cli_txt").value : sel.value);
  }
  function vClientes() {
    const nomes = ((S.listas && S.listas.clientes) || []).slice().sort((a, b) => a.localeCompare(b, "pt-BR"));
    const cartoes = nomes.map(n => {
      const l = S.locais[n];
      return `<div class="card cli" data-b="${esc(semAcento(n))}"><b>${esc(n)}</b>${l ? '<span class="chip ok">📍 localizado</span>' : '<span class="chip off">sem localização</span>'}
        ${l ? `<div class="linha" style="margin-top:.5rem"><a class="btn pri" href="${mapsUrl(l)}" target="_blank" rel="noopener">🧭 Google Maps</a><a class="btn" href="${wazeUrl(l)}" target="_blank" rel="noopener">Waze</a></div>` : ""}
        <button data-act="marcar-cli" data-n="${esc(n)}" style="margin-top:.5rem">📍 ${l ? "Atualizar" : "Marcar"} localização aqui</button><div class="mloc"></div></div>`;
    }).join("");
    return `${barra()}<button data-act="ir" data-t="home" style="width:auto;min-height:2.6rem">← Início</button><h2>🧭 Clientes</h2>
      <input id="cl_busca" type="search" placeholder="🔎 Buscar cliente" autocomplete="off">
      ${cartoes || '<p class="peq">Nenhum cliente na lista ainda. Use o campo abaixo para marcar o primeiro.</p>'}
      <h2>➕ Cliente novo</h2><p class="peq">Está no local de um cliente que ainda não está na lista? Digite o nome e marque.</p>
      <input id="cl_novo" placeholder="Nome do cliente" autocomplete="off"><button data-act="marcar-novo" style="margin-top:.5rem">📍 Marcar localização aqui</button><div id="cl_novo_msg"></div>
      <p class="peq">O escritório confere a localização antes de ela valer para todos. O GPS só é lido quando você toca no botão.</p>`;
  }
  function graf(pts, fmt, baixo) {
    if (!pts.length) return '<p class="peq">Sem dados no período.</p>';
    const mx = Math.max(...pts.map(p => p.v)) || 1;
    return `<div class="dre-graf">${pts.map(p => `<div class="dre-col${baixo && baixo(p.v) ? " baixo" : ""}"><em>${fmt(p.v)}</em><i style="height:${Math.max(3, p.v / mx * 80)}%"></i></div>`).join("")}</div><div class="dre-eixo">${pts.map(p => `<span>${esc(p.rot)}</span>`).join("")}</div>`;
  }
  const numeroValido = v => {
    if (v == null || (typeof v === "string" && !v.trim()) || (typeof v !== "string" && typeof v !== "number")) return null;
    const n = Number(v); return Number.isFinite(n) ? n : null;
  };
  function valoresAbastecimento(r) {
    const valor = numeroValido(r.valor_total), preco = numeroValido(r.valor_litro);
    const informado = numeroValido(r.litros), distancia = numeroValido(r.km_rodados);
    const litros = valor != null && valor > 0 && preco != null && preco > 0
      ? litrosPorValores(valor, preco) : informado != null && informado > 0 ? informado : null;
    return {
      valor: valor != null && valor >= 0 ? valor : null,
      litros: litros != null && litros > 0 ? litros : null,
      km: distancia != null && distancia > 0 ? distancia : null
    };
  }
  function diagnosticoMeus(dias) {
    if (S.meus == null) return `<details class="card diagnostico-meus"><summary>Diagnóstico da consulta</summary><p>Dados indisponíveis: a consulta ainda não terminou ou falhou. Nenhuma contagem foi calculada.</p></details>`;
    const inicio = diasAtras(dias - 1), fim = hoje();
    const linhas = ["abast", "coleta"].map(tipo => {
      const registros = S.meus.filter(r => r._tipo === tipo);
      const status = nome => registros.filter(r => r.status === nome).length;
      const elegiveis = registros.filter(r => r.status === "aprovado" || r.status === "pendente");
      const datas = elegiveis.map(r => dataOperacional(tipo === "abast" ? r.data_abast : r.data_coleta));
      const dentro = datas.filter(d => d && d >= inicio && d <= fim).length;
      const antes = datas.filter(d => d && d < inicio).length;
      const depois = datas.filter(d => d && d > fim).length;
      const invalidas = datas.filter(d => !d).length;
      const outros = registros.length - status("aprovado") - status("pendente") - status("rejeitado") - status("cancelado");
      return `<p><b>${tipo === "abast" ? "Abastecimentos" : "Coletas"}: ${registros.length}</b><br>
        Aprovados: ${status("aprovado")}; pendentes: ${status("pendente")}; rejeitados: ${status("rejeitado")}; cancelados: ${status("cancelado")}; outros estados: ${outros}.<br>
        Entre aprovados e pendentes: no período ${dentro}; antes ${antes}; depois ${depois}; data inválida ou ausente ${invalidas}.</p>`;
    }).join("");
    return `<details class="card diagnostico-meus"><summary>Diagnóstico da consulta</summary>
      <p>Resultado desta tela: ${S.meus.length} registro(s). Período do painel: últimos ${dias} dias, ${brData(inicio)} a ${brData(fim)}, conforme o relógio do celular.</p>${linhas}
      <p class="peq">Somente contagens da resposta carregada nesta tela; não inclui fila local. Não envia nem salva este diagnóstico.</p></details>`;
  }
  function vDre() {
    const dias = S.dreDias || 30, desde = diasAtras(dias - 1), ate = hoje();
    const cab = `${barra()}<button data-act="ir" data-t="home" style="width:auto;min-height:2.6rem">← Início</button><h2>📊 Meu painel</h2>
      <div class="dre-per">${[7, 30].map(d => `<button data-act="dre-dias" data-d="${d}" class="${dias === d ? "on" : ""}">Últimos ${d} dias</button>`).join("")}</div>
      <button data-act="atualizar-painel">🔄 Atualizar painel</button>`;
    if (S.meus == null) return `${cab}<div class="info">${esc(S.meusErro || "Carregando…")}</div>${diagnosticoMeus(dias)}`;
    const vale = r => ["pendente", "aprovado"].includes(r.status);
    const elegiveis = S.meus.filter(vale).map(r => ({ r, data: dataOperacional(r._tipo === "abast" ? r.data_abast : r.data_coleta) }));
    const antes = elegiveis.filter(x => x.data && x.data < desde).length;
    const depois = elegiveis.filter(x => x.data && x.data > ate).length;
    const invalidas = elegiveis.filter(x => !x.data).length;
    const periodo = elegiveis.filter(x => x.data && x.data >= desde && x.data <= ate);
    const ab = periodo.filter(x => x.r._tipo === "abast").map(x => Object.assign({}, x.r, { data_abast: x.data }))
      .sort((a, b) => String(a.data_abast).localeCompare(String(b.data_abast)) || String(a.criado_em).localeCompare(String(b.criado_em)));
    const co = periodo.filter(x => x.r._tipo === "coleta").map(x => x.r);
    const avisoPeriodo = [
      antes ? `${antes} registro(s) antes do período${dias === 7 ? "; tente os últimos 30 dias" : ""}.` : "",
      depois ? `${depois} registro(s) após o período; confira a data no celular e nos registros.` : "",
      invalidas ? `${invalidas} registro(s) com data ausente ou inválida; avise o responsável.` : ""
    ].filter(Boolean).join(" ");
    const dados = ab.map(r => ({ r, ...valoresAbastecimento(r) }));
    const soma = (lista, campo) => lista.reduce((total, item) => total + item[campo], 0);
    const comValor = dados.filter(x => x.valor != null), comLitros = dados.filter(x => x.litros != null);
    const gasto = soma(comValor, "valor"), litros = soma(comLitros, "litros");
    const pesoValores = co.map(r => numeroValido(r.peso_liquido)).filter(x => x != null && x >= 0);
    const peso = pesoValores.reduce((total, x) => total + x, 0);
    const cKm = dados.filter(x => x.km != null && x.litros != null && x.valor != null && x.valor > 0);
    const km = soma(cKm, "km"), lKm = soma(cKm, "litros");
    const cons = lKm > 0 ? km / lKm : null, custoKm = km > 0 ? soma(cKm, "valor") / km : null;
    const completosPreco = dados.filter(x => x.valor != null && x.valor > 0 && x.litros != null);
    const litrosPreco = soma(completosPreco, "litros"), valorPreco = soma(completosPreco, "valor");
    const kpi = (v, t) => `<div><b>${v}</b><span>${t}</span></div>`, tr = v => v == null ? "—" : v;
    const porDia = {}; comValor.forEach(x => { porDia[x.r.data_abast] = (porDia[x.r.data_abast] || 0) + x.valor; });
    const gDia = Object.keys(porDia).sort().slice(-15).map(d => ({ rot: brData(d).slice(0, 2), v: porDia[d] }));
    const gCons = cKm.slice(-15).map(x => ({ rot: brData(x.r.data_abast).slice(0, 2), v: x.km / x.litros }));
    const pl = Object.create(null); dados.forEach(x => { const p = pl[x.r.placa] = pl[x.r.placa] || { g: 0, l: 0, ng: 0, nl: 0, km: 0, lk: 0 }; if (x.valor != null) { p.g += x.valor; p.ng++; } if (x.litros != null) { p.l += x.litros; p.nl++; } if (x.km != null && x.litros != null && x.valor != null && x.valor > 0) { p.km += x.km; p.lk += x.litros; } });
    const linhasPl = Object.keys(pl).map(k => `<tr><td>${esc(k)}</td><td>${pl[k].ng ? "R$ " + num(pl[k].g) : "—"}</td><td>${pl[k].nl ? num(pl[k].l) + " L" : "—"}</td><td>${pl[k].lk ? num(pl[k].km / pl[k].lk) : "—"}</td></tr>`).join("");
    const ult = dados.slice().reverse().slice(0, 10).map(x => `<tr><td>${brData(x.r.data_abast).slice(0, 5)}</td><td>${esc(x.r.posto || "")}</td><td>${x.valor != null ? "R$ " + num(x.valor) : "—"}</td><td>${x.km != null && x.litros != null && x.valor != null && x.valor > 0 ? num(x.km / x.litros) : "—"}</td></tr>`).join("");
    return `${cab}
      <p class="peq">Período neste celular: ${brData(desde)} a ${brData(ate)}.</p>
      ${!ab.length && !co.length ? '<div class="info">Nenhum registro elegível neste período.</div>' : ""}
      ${avisoPeriodo ? `<div class="aviso">${esc(avisoPeriodo)}</div>` : ""}
      ${diagnosticoMeus(dias)}
      <h2>Resumo (DRE)</h2>
      <div class="dre-kpi">${kpi(comValor.length ? "R$ " + num(gasto) : "—", "Gasto combustível")}${kpi(comLitros.length ? num(litros) + " L" : "—", "Litros")}${kpi(litrosPreco > 0 ? "R$ " + num(valorPreco / litrosPreco) : "—", "Preço médio/L")}</div>
      <div class="dre-kpi">${kpi(km ? fmtInt(km) + " km" : "—", "Km rodados")}${kpi(tr(cons == null ? null : num(cons)), "Rendimento km/L")}${kpi(custoKm == null ? "—" : "R$ " + num(custoKm), "Custo por km")}</div>
      <div class="dre-kpi">${kpi(co.length, "Coletas")}${kpi(pesoValores.length ? num(peso, 0) + " kg" : "—", "Peso líquido")}${kpi(peso > 0 && comValor.length ? "R$ " + num(gasto / peso) : "—", "Combustível por kg")}</div>
      <h2>Gasto por dia (R$)</h2>${graf(gDia, v => fmtInt(v))}
      <h2>Rendimento (km/L)</h2>${graf(gCons, v => num(v), v => cons && v < cons * 0.9)}<p class="peq">Barra amarela = abaixo da sua média.</p>
      <h2>Por veículo</h2><div style="overflow-x:auto"><table class="dre-tab"><tr><th>Placa</th><th>Gasto</th><th>Litros</th><th>km/L</th></tr>${linhasPl}</table></div>
      <h2>Últimos abastecimentos</h2><div style="overflow-x:auto"><table class="dre-tab"><tr><th>Data</th><th>Posto</th><th>Valor</th><th>km/L</th></tr>${ult}</table></div>
      <p class="peq">Mostra somente seus registros enviados, pendentes ou aprovados, criados no servidor nos últimos 30 dias. O filtro de ${dias} dias usa a data do abastecimento ou coleta, incluindo hoje. Não inclui registros ainda na fila, de outros motoristas ou lançamentos feitos apenas no computador. Alterações feitas apenas no computador não aparecem aqui. Rendimento e custo por km usam somente abastecimentos com distância, litros e valor positivos; pressupõem tanque cheio. As distâncias são as informadas pelo servidor e podem estar incompletas ou desatualizadas.</p>
      ${dados.some(x => x.valor == null || x.litros == null) ? '<div class="aviso">Alguns abastecimentos não têm valor ou litros válidos; os totais podem estar incompletos.</div>' : ""}
      ${dados.some(x => x.km == null) ? '<div class="info">Alguns abastecimentos não têm distância calculada; não entram no rendimento nem no custo por km.</div>' : ""}
      ${pesoValores.length < co.length ? '<div class="info">Algumas coletas não têm peso líquido informado; o total de peso pode estar incompleto.</div>' : ""}`;
  }
  function vMeus() {
    const fila = (S._fila || []).filter(i => i.motorista === S.sessao.nome);
    const locais = fila.map(i => `<div class="card">${resumo(i.tipo, Object.assign({ placa: i.placa }, i.reg))}<div class="st">📥 ${i.servidor_id ? "Evidências aguardando envio" : "Aguardando envio"}</div>${i.erro ? `<div class="erro">${esc(i.erro)}</div>` : ""}
      <div class="linha">${i.tipo === "local" || i.tipo === "manutencao" ? "" : `<button data-act="corrigir-fila" data-id="${i.id_cliente}">✏️ Corrigir</button>`}${i.tipo === "manutencao" && i.servidor_id ? "" : `<button class="perigo" data-act="excluir-fila" data-id="${i.id_cliente}">🗑️ Excluir</button>`}</div></div>`).join("");
    let servidor;
    if (S.meus == null) servidor = `<div class="info">${esc(S.meusErro || "Carregando…")}</div>`;
    else if (!S.meus.length) servidor = '<p class="peq">Nenhum registro enviado nos últimos 30 dias.</p>';
    else servidor = S.meus.map(r => `<div class="card">${resumo(r._tipo, r)}<div class="st">${STATUS[r.status] || esc(r.status)}</div>${r.status === "rejeitado" && r.motivo ? `<div class="erro">Motivo: ${esc(r.motivo)}</div>` : ""}
      ${["pendente", "rejeitado"].includes(r.status) ? `<div class="linha"><button data-act="corrigir-srv" data-id="${r.id}" data-t="${r._tipo}">✏️ Corrigir</button><button class="perigo" data-act="cancelar-srv" data-id="${r.id}" data-t="${r._tipo}">🗑️ Cancelar</button></div>` : ""}</div>`).join("");
    return `${barra()}<button data-act="ir" data-t="home" style="width:auto;min-height:2.6rem">← Início</button><h2>📋 Meus registros</h2><div id="msg"></div>
      ${diagnosticoMeus(S.dreDias || 30)}
      ${locais ? `<h2>No celular (ainda não enviados)</h2>${locais}` : ""}<h2>Já enviados (últimos 30 dias)</h2>${servidor}`;
  }
  function vFrota() {
    const avisoAbast = S.ultimosAbastErro ? `<div class="aviso">${esc(S.ultimosAbastErro)}</div>` : "";
    const veiculos = ((S.listas && S.listas.veiculos) || []).slice().sort((a, b) => a.placa.localeCompare(b.placa, "pt-BR"));
    const opcoesAbast = veiculos.length
      ? `<label for="abast_veiculo">Caminhão</label><select id="abast_veiculo"><option value="">— escolha um caminhão —</option>${veiculos.map(v => `<option value="${esc(v.placa)}" ${S.abastVeiculo === v.placa ? "selected" : ""}>${esc(v.tipo ? `${v.tipo} · ` : "")}${esc(v.placa)}</option>`).join("")}</select>`
      : '<p class="peq">Não há veículos cadastrados para selecionar.</p>';
    let abast;
    if (S.ultimosAbast == null) abast = `<div class="info">${esc(S.ultimosAbastErro || (S.ultimosAbastCarregando ? "Carregando histórico…" : "Histórico indisponível."))}</div>`;
    else if (!S.abastVeiculo) abast = '<p class="peq">Selecione um veículo para consultar os abastecimentos.</p>';
    else {
      const desde = diasAtras(S.abastDias), todos = S.ultimosAbast
        .filter(r => r.placa === S.abastVeiculo)
        .sort((a, b) => String(b.data_abast).localeCompare(String(a.data_abast)) || String(b.criado_em || "").localeCompare(String(a.criado_em || "")));
      const registros = todos.filter(r => String(r.data_abast) >= desde);
      const fora = !registros.length && todos.length > 0;
      const exibidos = fora ? todos.slice(0, 1) : registros;
      abast = `${avisoAbast}<div class="dre-per abast-periodo">${[7, 30].map(d => `<button data-act="abast-dias" data-d="${d}" class="${S.abastDias === d ? "on" : ""}">Últimos ${d} dias</button>`).join("")}</div>
        ${fora ? `<div class="info">Nenhum abastecimento nos últimos ${S.abastDias} dias. Último conhecido, fora do período selecionado:</div>` : ""}
        ${exibidos.length ? `<div class="abast-historico">${exibidos.map(r => {
          const v = valoresAbastecimento(r), odometro = numeroValido(r.odometro);
          return `<div class="card abast-hist-card">
            <div class="abast-hist-top"><b>${brData(String(r.data_abast))}</b><span>${STATUS[r.status] || esc(r.status)}</span></div>
            <div><b>${esc(r.motorista)}</b> abasteceu ${esc(r.combustivel)}${r.posto ? ` no ${esc(r.posto)}` : ""}.</div>
            <div class="abast-hist-dados"><span><b>${v.litros != null ? num(v.litros) + " L" : "—"}</b><small>Quantidade</small></span><span><b>${odometro != null ? fmtInt(odometro) + " km" : "—"}</b><small>Odômetro</small></span><span><b>${v.valor != null ? "R$ " + num(v.valor) : "—"}</b><small>Valor total</small></span></div>
          </div>`; }).join("")}</div>` : `<p class="peq">Nenhum abastecimento nos últimos ${S.abastDias} dias para este veículo.</p>`}`;
    }
    return `${barra()}<button data-act="ir" data-t="home" style="width:auto;min-height:2.6rem">← Início</button><h2>🚚 Registros da Frota</h2>
      <p class="peq">Consulte os abastecimentos feitos por qualquer motorista. Escolha um veículo e o período.</p>${opcoesAbast}
      ${abast}`;
  }

  function render() {
    if (configPendente() && !S.sessao) S.tela = "conectar";
    let campos = S.camposRestaurar;
    if (!campos && S.sessao && S.tela === S.renderTela && S.fase === S.renderFase &&
        S.rascunhoId && S.rascunhoId === S.renderRascunhoId && telasFluxo.includes(S.tela) && S.fase === "form") campos = camposAtuais();
    const v = { login: vLogin, conectar: vConectar, veiculos: vVeiculos, home: vHome, meus: vMeus, frota: vFrota, dre: vDre, clientes: vClientes, manutencoes: vManutencoes, checklist: vChecklist, checklist_ok: vChecklistOk, diario: vDiario, saude: vSaude, desempenho: vDesempenho, privacidade: vPrivacidade, perfil: vPerfil }[S.tela]
      || (S.tela === "abast" ? (S.fase === "form" ? vAbast : S.fase === "confirmar" ? vConfAbast : vOk)
        : S.tela === "coleta" ? (S.fase === "form" ? vColeta : S.fase === "confirmar" ? vConfColeta : vOk)
        : S.tela === "manutencao" ? (S.fase === "form" ? vManutencao : S.fase === "confirmar" ? vConfManutencao : vOk) : vHome);
    const entrando = S.tela !== S.renderTela;
    if (app().classList) app().classList.toggle("entrando", entrando);
    if (document.body && document.body.dataset) document.body.dataset.nav = TELAS_NAV.includes(S.tela) && S.sessao ? "1" : "";
    let html = v();
    if (S.sessao && (S.tela === "meus" || S.tela === "dre")) html += navInferior(S.tela);
    // não redesenha quando nada mudou nas telas de consulta: evita a tela piscar e as animações recomeçarem a cada atualização
    const TELAS_ESTAVEIS = ["home", "meus", "frota", "dre", "clientes", "manutencoes", "saude", "desempenho", "diario", "perfil", "privacidade"];
    if (!entrando && !campos && TELAS_ESTAVEIS.includes(S.tela) && html === S.htmlAnterior && app().childNodes && app().childNodes.length) {
      guardarContexto(true);
      return;
    }
    const rolagem = !entrando && typeof window !== "undefined" && typeof window.scrollTo === "function" ? window.scrollY || 0 : null;
    S.htmlAnterior = html;
    app().innerHTML = html; aplicarMascaras(app()); ["ab", "co", "ma"].forEach(pintarFotos);
    if (rolagem) window.scrollTo(0, rolagem);
    if (campos) aplicarCampos(campos);
    S.camposRestaurar = null;
    guardarContexto(true);
    S.renderTela = S.tela; S.renderFase = S.fase; S.renderRascunhoId = S.rascunhoId;
  }
  const msg = (html, tipo) => { const m = $("#msg"); if (m) m.innerHTML = html ? `<div class="${tipo || "erro"}">${html}</div>` : ""; };

  // ============================ ações ============================
  function limparFluxo() { S.rasc = null; S.rascunhoId = null; S.camposRestaurar = null; S.fotos = []; S.anexos = []; S.edit = null; S.fase = "form"; S.okMsg = ""; }
  async function carregarManutencoes() {
    const placa = S.veiculo, sessao = S.sessao;
    const requisicao = S.manutRequisicao = (S.manutRequisicao || 0) + 1;
    S.manutencoes = null; S.historico = null; S.manutErro = ""; render();
    try {
      const [relatos, historico] = await Promise.all([
        rpc("app_manutencoes", { p_token: token() }),
        rpc("app_historico_manutencao", { p_token: token(), p_placa: placa })
      ]);
      if (!Array.isArray(relatos) || !Array.isArray(historico)) throw new Error("Resposta inválida do histórico.");
      if (S.sessao !== sessao || S.veiculo !== placa || S.manutRequisicao !== requisicao) return;
      S.manutencoes = relatos; S.historico = historico.slice(0, 5);
    } catch (e) {
      if (S.sessao !== sessao || S.veiculo !== placa || S.manutRequisicao !== requisicao) return;
      if (e.message === "sessao_invalida") return sessaoExpirada();
      S.manutErro = e.rede ? "Sem sinal: conecte-se para consultar relatos e histórico." : msgErro(e);
    }
    if (S.tela === "manutencoes") render();
  }
  async function carregarMeus() {
    const sessao = S.sessao;
    const requisicao = S.meusRequisicao = (S.meusRequisicao || 0) + 1;
    try { const dados = await rpc("app_meus", { p_token: token() }); if (!Array.isArray(dados) || dados.some(r => !r || typeof r !== "object" || !["abast", "coleta"].includes(r._tipo))) throw new Error("Resposta inválida da lista de registros. Avise o responsável para verificar a função app_meus."); if (S.sessao === sessao && S.meusRequisicao === requisicao) { S.meus = dados; S.meusErro = ""; } }
    catch (e) { if (S.sessao !== sessao || S.meusRequisicao !== requisicao) return; S.meus = null; S.meusErro = e.rede ? "Sem sinal: não consigo buscar os registros já enviados." : msgErro(e); if (!e.rede && e.message === "sessao_invalida") sessaoExpirada(); }
  }
  // Registros devolvidos pela empresa para correção: aparecem em destaque na tela inicial.
  async function carregarDevolvidos() {
    if (!S.sessao || !online()) return;
    const sessao = S.sessao;
    await carregarMeus();
    if (S.sessao === sessao && S.tela === "home") render();
  }
  function devolvidosHome() {
    const lista = (Array.isArray(S.meus) ? S.meus : []).filter(r => r && r.status === "rejeitado");
    if (!lista.length) return "";
    const r = lista[0];
    const tipo = r._tipo === "coleta" ? "coleta" : "abastecimento";
    return `<div class="erro anim" style="--i:2" role="alert"><b>↩️ ${lista.length === 1 ? "A empresa devolveu 1 registro" : `A empresa devolveu ${lista.length} registros`} para você corrigir.</b>
      ${r.motivo ? `<br>Motivo (${tipo}): ${esc(r.motivo)}` : ""}<br><button class="pri" data-act="ir" data-t="meus">Ver e corrigir</button></div>`;
  }
  async function carregarUltimosAbast() {
    if (!online()) {
      S.ultimosAbastErro = S.ultimosAbast == null
        ? "Sem sinal: o histórico será carregado quando houver conexão."
        : "Sem sinal: mostrando histórico salvo localmente, que pode estar desatualizado.";
      return;
    }
    S.ultimosAbastCarregando = true;
    try {
      const dados = await rpc("app_ultimos_abastecimentos", { p_token: token() });
      S.ultimosAbast = Array.isArray(dados) ? dados : [];
      S.ultimosAbastErro = "";
      await idb.put("cache", { k: "ultimos-abastecimentos", v: S.ultimosAbast });
    } catch (e) {
      S.ultimosAbastErro = e.rede
        ? "Sem sinal: não foi possível atualizar o histórico."
        : "Não foi possível carregar o histórico. Confirme se a função SQL do histórico foi instalada.";
      if (!e.rede && e.message === "sessao_invalida") sessaoExpirada();
    } finally { S.ultimosAbastCarregando = false; }
  }
  async function irPara(t) {
    capturarRascunho(); limparFluxo(); S.syncMsg = null; S.tela = t; S.tipo = (t === "abast" || t === "coleta" || t === "manutencao") ? t : S.tipo;
    if (telasFluxo.includes(t)) carregarRascunho(t);
    S._fila = await contarFila();
    if (t === "manutencoes") { await carregarManutencoes(); return; }
    if (t === "desempenho") { S.desempErro = ""; render(); await carregarDesempenho(); return; }
    if (t === "saude") { S.saudeErro = ""; render(); await carregarSaude(false); return; }
    if (t === "home" && S.veiculo) carregarSaude(true);
    if (t === "diario") { S.diarioData = hoje(); S.djForm = null; S.diario = null; render(); await carregarDiario(); return; }
    if (t === "meus" || t === "dre" || t === "frota") {
      if (t === "meus" || t === "dre") {
        S.meus = null; S.meusErro = online() ? "Carregando…" : "Sem sinal: não consigo buscar os registros já enviados.";
      }
      if (t === "frota") {
        S.ultimosAbastErro = online() ? "" : (S.ultimosAbast == null
          ? "Sem sinal: o histórico será carregado quando houver conexão."
          : "Sem sinal: mostrando histórico salvo localmente, que pode estar desatualizado.");
        S.ultimosAbastCarregando = online();
      }
      render();
      if (t === "meus" || t === "dre") await carregarMeus();
      if (t === "home") await carregarDevolvidos();
      if (t === "frota") await carregarUltimosAbast();
    }
    render();
  }
  function lerAbast() {
    const g = id => $("#" + id), erros = [], alertas = [];
    const placa = g("ab_placa").value, comb = g("ab_comb").value, data = g("ab_data").value;
    const sel = g("ab_posto").value, posto = sel === OUTRO ? g("ab_posto_txt").value.trim() : sel;
    let total = parseNum(g("ab_total").value), litro = parseNum(g("ab_litro").value), odo = parseIntBR(g("ab_odo").value);
    const litrosInf = g("ab_lit") ? parseNum(g("ab_lit").value) : null;
    if ((!litro || litro <= 0) && total > 0 && litrosInf > 0) litro = round2(total / litrosInf);  // valor por litro calculado a partir dos litros
    if (!placa) erros.push("Selecione a placa."); if (!comb) erros.push("Selecione o combustível."); if (!data) erros.push("Informe a data.");
    if (!posto) erros.push("Selecione o posto (ou escolha “Outro” e digite o nome).");
    else if (sel === OUTRO && !(S.listas.postos || []).includes(posto)) alertas.push("Posto novo (não está na lista): " + posto);
    if (!total || total <= 0) erros.push("Informe o valor total pago.");
    if (!litro || litro < 2 || litro > 20) erros.push("Valor por litro inválido (esperado entre R$ 2,00 e R$ 20,00).");
    const arla = ehArla(comb);
    if (!odo && !arla) erros.push("Informe o odômetro.");
    if (S.fotos.length + fotosExistentes() === 0) erros.push("Tire pelo menos 1 foto do comprovante (ou escolha da galeria).");
    let litros = null, km = null, consumo = null, odoMsg = null;
    if (!erros.length) {
      litros = litrosPorValores(total, litro);
      if (litros <= 0) erros.push("O valor informado resulta em menos de 0,01 litro. Confira o valor e o preço.");
      const ult = arla ? 0 : ultimoOdo(placa, S.edit && S.edit.origem === "fila" ? S.edit.id : null);
      if (arla) { /* ARLA: sem consumo em km/L e sem conferência de odômetro */ }
      else if (ult > 0) {
        if (odo <= ult) odoMsg = `O odômetro (${fmtInt(odo)} km) precisa ser maior que o último registrado desta placa (${fmtInt(ult)} km). Confira o número.`;
        else if (odo - ult > MAX_SALTO) odoMsg = `Diferença de ${fmtInt(odo - ult)} km desde o último registro é grande demais. Confira o odômetro.`;
        else {
          km = odo - ult; consumo = litros > 0 ? round2(km / litros) : null;
          const moto = tipoVeiculo(placa).toLowerCase() === "moto", f = moto ? [10, 70] : [1.5, 25];
          if (consumo != null && (consumo < f[0] || consumo > f[1])) alertas.push(`Consumo calculado de ${num(consumo, 1)} km/L está fora do comum. Confira os valores.`);
        }
      } else alertas.push("Primeiro registro deste veículo no sistema.");
      if (litros > 400 && !arla) alertas.push(`${fmtInt(litros)} litros é muito para um abastecimento. Confira o valor.`);
    }
    if (odoMsg) {
      if ($("#ovr") && $("#ovr").checked) alertas.push("Odômetro confirmado pelo motorista: " + odoMsg);
      else { erros.push(odoMsg + '<label class="chk" style="margin-top:.6rem"><input type="checkbox" id="ovr"> Conferi no painel: o odômetro está certo</label>'); }
    }
    return { erros, rasc: { placa, combustivel: comb, data_abast: data, posto, valor_total: total, valor_litro: litro, odometro: odo || 0, litros, km, consumo, alertas } };
  }
  function lerColeta() {
    const g = id => $("#" + id), erros = [], alertas = [];
    const placa = g("co_placa").value, data = g("co_data").value;
    const sel = g("co_cli").value, cliente = sel === OUTRO ? g("co_cli_txt").value.trim() : sel;
    const q = { 20: parseInt(g("co_q20").value, 10) || 0, 60: parseInt(g("co_q60").value, 10) || 0, 200: parseInt(g("co_q200").value, 10) || 0 };
    const e = { 20: parseInt(g("co_e20").value, 10) || 0, 60: parseInt(g("co_e60").value, 10) || 0, 200: parseInt(g("co_e200").value, 10) || 0 };
    const pesoTxt = g("co_peso").value.trim(); let peso = 0;
    if (!placa) erros.push("Selecione a placa."); if (!data) erros.push("Informe a data.");
    if (q[20] + q[60] + q[200] + e[20] + e[60] + e[200] === 0) erros.push("Informe ao menos uma bombona coletada ou entregue.");
    if ([...Object.values(q), ...Object.values(e)].some(v => v < 0 || v > 500)) erros.push("Quantidade de bombonas inválida.");
    if (pesoTxt) { peso = parseNum(pesoTxt); if (!peso || peso <= 0) { erros.push("Peso inválido. Digite só números (ex.: 245,5) ou deixe em branco."); peso = 0; } }
    const tara = round2(q[20] * TARAS[20] + q[60] * TARAS[60] + q[200] * TARAS[200]);
    if (peso && peso < tara) erros.push(`O peso na balança (${fmtDec(peso)} kg) é menor que a tara das bombonas (${fmtDec(tara)} kg). Confira os números.`);
    [[20, 40], [60, 25], [200, 10]].forEach(([k, lim]) => { if (q[k] > lim) alertas.push(`${q[k]} bombonas de ${k} L coletadas é bastante. Confira a quantidade.`); if (e[k] > lim) alertas.push(`${e[k]} bombonas de ${k} L entregues é bastante. Confira a quantidade.`); });
    if (sel === OUTRO && cliente && !(S.listas.clientes || []).includes(cliente)) alertas.push("Cliente novo (não está na lista): " + cliente);
    return { erros, rasc: { placa, cliente: cliente || null, data_coleta: data, qtd_20: q[20], qtd_60: q[60], qtd_200: q[200], qtd_ent_20: e[20], qtd_ent_60: e[60], qtd_ent_200: e[200], peso_bruto: peso, tara, observacoes: g("co_obs").value.trim() || null, alertas } };
  }
  const payload = (tipo, r) => tipo === "abast"
    ? { placa: r.placa, combustivel: r.combustivel, data_abast: r.data_abast, posto: r.posto, valor_total: r.valor_total, valor_litro: r.valor_litro, odometro: r.odometro }
    : { placa: r.placa, cliente: r.cliente, data_coleta: r.data_coleta, qtd_20: r.qtd_20, qtd_60: r.qtd_60, qtd_200: r.qtd_200, qtd_ent_20: r.qtd_ent_20 || 0, qtd_ent_60: r.qtd_ent_60 || 0, qtd_ent_200: r.qtd_ent_200 || 0, peso_bruto: r.peso_bruto, observacoes: r.observacoes };

  async function salvar() {
    if (!$("#cf_ok").checked) return msg("Marque a confirmação para continuar.");
    const btn = $("#btn_salvar"); btn.disabled = true;
    const tipo = S.tipo, r = S.rasc;
    try {
      if (S.edit && S.edit.origem === "servidor") {
        await rpc("app_corrigir", { p_token: token(), p_tabela: tipo, p_id: S.edit.id, p_reg: payload(tipo, r), p_foto: null, p_fotos: S.fotos });
        S.okMsg = "✅ Correção enviada!"; S.okNum = S.edit.id; S.okReg = payload(tipo, r); S.okIdc = null; S.okErro = "";
      } else {
        await guardarContexto(true);
        const id = S.edit && S.edit.origem === "fila" ? S.edit.id : S.rascunhoId;
        const existente = await idb.get("fila", id);
        if (existente && !(S.edit && S.edit.origem === "fila")) { btn.disabled = false; return msg("Este registro já está na fila. Consulte Meus registros antes de enviar novamente."); }
        if (!existente || (S.edit && S.edit.origem === "fila")) await idb.put("fila", { id_cliente: id, tipo, motorista: S.sessao.nome, registrado_em: (S.edit && S.edit.registrado_em) || new Date().toISOString(), reg: payload(tipo, r), fotos: S.fotos.slice(), erro: null });
        S.okIdc = id; S.okNum = null; S.okReg = payload(tipo, r);
        S._fila = await contarFila(); await sincronizar();
        const ainda = await idb.get("fila", id);
        S.okErro = ainda ? (ainda.erro || "") : ""; if (!ainda) { S.okNum = S.protocolos[id] !== undefined ? S.protocolos[id] : "dup"; if (S.okNum === "dup") S.okReg = null; S.okIdc = null; }
        S.okMsg = ainda ? "📥 Salvo no celular! Será enviado automaticamente quando houver sinal." : "✅ Enviado!";
      }
      if (S.rascunhos) delete S.rascunhos[chaveRascunho(tipo)];
      if (tipo === "abast") lembrarAb(r);
      try { if (navigator.vibrate) navigator.vibrate(S.okNum != null ? [60, 40, 60] : 200); } catch (e) { /* aparelho sem vibração */ }
      S.fase = "ok"; S._fila = await contarFila(); render();
    } catch (e) { btn.disabled = false; msg(esc(e instanceof ApiErro ? msgErro(e) : "Não foi possível guardar o registro neste celular. Libere espaço e tente novamente.") + (e.rede ? " A correção de um registro já enviado precisa de internet." : "")); if (!e.rede && e.message === "sessao_invalida") sessaoExpirada(); }
  }
  async function salvarManutencao() {
    if (!$("#cf_ok").checked) return msg("Marque a confirmação para continuar.");
    const btn = $("#btn_salvar"); btn.disabled = true;
    const r = Object.assign({}, S.rasc, { data: hoje() });
    try {
      await guardarContexto(true);
      const id = S.rascunhoId, existente = await idb.get("fila", id);
      if (existente) { btn.disabled = false; return msg("Este relato já está na fila. Consulte Relatos antes de enviar novamente."); }
      if (!existente) await idb.put("fila", { id_cliente: id, tipo: "manutencao", motorista: S.sessao.nome, registrado_em: new Date().toISOString(), placa: r.placa, reg: r, anexos: S.anexos.slice(), erro: null });
      S.okIdc = id; S.okNum = null; S.okReg = r; S.okErro = "";
      S._fila = await contarFila(); await sincronizar();
      const ainda = await idb.get("fila", id);
      if (ainda) S.okErro = ainda.erro || (ainda.servidor_id ? "Relato enviado; evidências ainda aguardam envio." : "");
      else { S.okNum = S.protocolos[id]; if (S.okNum === "dup") S.okReg = null; S.okIdc = null; }
      if (S.sessao) { if (S.rascunhos) delete S.rascunhos[chaveRascunho("manutencao")]; S.fase = "ok"; render(); }
    } catch (e) { btn.disabled = false; msg("Não foi possível guardar o relato no celular. Libere espaço e tente novamente. " + esc(e.message || "")); }
  }
  function pintarFotosItem(i) {
    const el = $("#ck_fl_" + i); if (!el) return;
    const f = (S.chk && S.chk.fotos[i]) || [];
    el.innerHTML = f.map((a, k) => `<div class="card">📷 ${esc(a.nome)} <button data-act="ck-rm-foto" data-i="${i}" data-k="${k}">Remover</button></div>`).join("");
  }
  async function salvarChecklist() {
    const c = checklistCfg(); if (!c || !S.chk) return;
    const btn = $("#ck_btn"), erros = [], itens = [];
    const odo = parseIntBR($("#ck_odo").value), hor = $("#ck_hor") ? parseNum($("#ck_hor").value) : null;
    if (odo == null || !Number.isSafeInteger(odo) || odo < 0) erros.push("Informe o odômetro.");
    else if (odo < ultimoOdo(S.veiculo) - 1) erros.push(`O odômetro (${fmtInt(odo)}) está menor que o último registrado (${fmtInt(ultimoOdo(S.veiculo))}). Confira.`);
    let temProblema = false;
    c.itens.forEach((it, i) => {
      const sel = document.querySelector(`input[name="ck_s_${i}"]:checked`), obs = ($("#ck_o_" + i).value || "").trim();
      if (!sel) { erros.push(`Marque a situação de: ${it.nome}.`); return; }
      if (sel.value !== "ok" && !obs) erros.push(`Descreva o que viu em: ${it.nome}.`);
      if (sel.value === "problema") temProblema = true;
      itens.push({ id: it.id, nome: it.nome, status: sel.value, obs: sel.value === "ok" ? "" : obs, impede: sel.value === "problema" && $("#ck_p_" + i).checked, i });
    });
    if (temProblema && (hor == null || !Number.isFinite(hor))) erros.push("Informe o horímetro para abrir o relato de manutenção.");
    if (erros.length) return msg(erros.slice(0, 6).map(esc).join("<br>") + (erros.length > 6 ? `<br>… e mais ${erros.length - 6}.` : ""));
    btn.disabled = true;
    const agora = new Date().toISOString(), data = hoje();
    const resultado = itens.some(x => x.status === "problema") ? "problema" : itens.some(x => x.status === "atencao") ? "atencao" : "ok";
    const reg = { placa: S.veiculo, data, odometro: odo, horimetro: hor != null && Number.isFinite(hor) ? hor : null, observacao: ($("#ck_obs").value || "").trim(),
      itens: itens.map(x => ({ id: x.id, nome: x.nome, status: x.status, obs: x.obs, impede: x.impede })) };
    try {
      const idChk = uuid();
      await idb.put("fila", { id_cliente: idChk, tipo: "checklist", motorista: S.sessao.nome, registrado_em: agora, placa: S.veiculo, reg, erro: null });
      let relatos = 0;
      for (const x of itens.filter(y => y.status === "problema")) {
        const rel = { placa: S.veiculo, data, odometro: odo, horimetro: hor, categoria: categoriaDoItem(x.nome), criticidade: x.impede ? "critico" : "atencao",
          descricao: `[Checklist diário] ${x.nome}: ${x.obs}`.slice(0, 2000) };
        await idb.put("fila", { id_cliente: uuid(), tipo: "manutencao", motorista: S.sessao.nome, registrado_em: agora, placa: S.veiculo, reg: rel, anexos: (S.chk.fotos[x.i] || []).slice(), erro: null });
        relatos++;
      }
      if (S.listas && S.listas.checklist) { const f = S.listas.checklist.feitos_hoje = S.listas.checklist.feitos_hoje || []; if (!f.includes(S.veiculo)) f.push(S.veiculo); await idb.put("cache", { k: "listas", v: S.listas }); }
      S._fila = await contarFila();
      S.okMsg = online() ? "enviando em segundo plano" : "será enviado quando houver sinal";
      S.chkOk = { res: resultado, relatos, placa: S.veiculo }; S.chk = null; S.tela = "checklist_ok"; render();
      sincronizar().catch(() => {});  // envia depois de mostrar a confirmação (fotos podem demorar)
    } catch (e) { btn.disabled = false; msg("Não foi possível guardar o checklist neste celular. Libere espaço e tente novamente. " + esc(e.message || "")); }
  }
  function abrirEdicao(tipo, r, edit, fotos) { capturarRascunho(); limparFluxo(); S.tela = tipo; S.tipo = tipo; S.rasc = r; S.edit = edit; S.fotos = fotos || []; S.fase = "form"; render(); }

  const acoes = {
    async entrar() {
      const nome = $("#lg_nome").value, pin = $("#lg_pin").value;
      if (!nome) return msg("Selecione o seu nome."); if (!/^\d{4,6}$/.test(pin)) return msg("Digite o seu PIN (4 a 6 números).");
      if (!online()) return msg("Sem sinal. Para entrar pela primeira vez é preciso estar com internet.");
      try {
        const r = await rpc("app_login", { p_nome: nome, p_pin: pin });
        if (!r.ok) return msg(esc(r.msg));
        S.sessao = { token: r.token, nome: r.nome }; gravarSessao(S.sessao, $("#lg_manter").checked); S.aviso = "";
        await atualizarListas(); if (!S.sessao) return;
        S._fila = await contarFila(); S.restaurandoContexto = true; await restaurarContexto(); S.restaurandoContexto = false; render(); retomarDados(); sincronizar();
      } catch (e) { msg(esc(msgErro(e))); }
    },
    async trocar() {
      if (S.sync) { alert("Aguarde o envio terminar antes de trocar de motorista."); return; }
      await contarFila();
      if (S.filaN && !confirm(`Você tem ${S.filaN} registro(s) ainda não enviados. Se trocar agora, eles ficam guardados no celular até você entrar de novo com sinal. Trocar mesmo assim?`)) return;
      try { await guardarContexto(true); } catch (e) { alert("Não foi possível guardar o progresso. Libere espaço e tente novamente antes de trocar."); return; }
      const tk = token(); if (tk && online()) { try { await rpc("app_sair", { p_token: tk }); } catch (e) { /* sem sinal ou nuvem sem a função nova: a sessão local é encerrada do mesmo jeito */ } }
      limparSessao(); S.sessao = null; S.veiculo = ""; S.rascunhos = {}; S.erroContexto = ""; S.meus = null; S.manutencoes = null; S.historico = null; S.protocolos = {}; S.tela = "login"; limparFluxo(); S.aviso = ""; render();
    },
    async "recarregar-veiculos"() { await atualizarListas(); if (S.sessao && S.tela === "veiculos") render(); },
    "selecionar-veiculo"() {
      const placa = $("#veiculo").value;
      if (!((S.listas && S.listas.veiculos) || []).some(v => v.placa === placa)) return msg("Selecione um caminhão da lista.");
      S.veiculo = placa; S.abastVeiculo = placa; S.tela = "home";
      if (checklistPendente()) { S.chk = { fotos: {} }; S.tela = "checklist"; }
      render();
      carregarSaude(true);
      carregarDevolvidos();
    },
    tema() { const t = $("#tema"); if (t) t.click(); render(); },
    "ver-privacidade"() { S.telaAntes = S.tela; S.tela = "privacidade"; render(); },
    "ir-voltar"() { S.tela = S.telaAntes || (S.sessao ? "home" : "login"); S.telaAntes = null; render(); },
    "atualizar-app"() { try { capturarRascunho(); } catch (e) { /* sem rascunho */ } location.reload(); },
    "fonte"(a) { aplicarFonte(a.dataset.n); render(); },
    "de-nivel"(a) { S.deNivel = a.dataset.n; render(); },
    "dj-abrir"(a) { S.djForm = a.dataset.f; render(); },
    "dj-cancelar"() { S.djForm = null; render(); },
    "dj-salvar"() { return salvarEvento(); },
    "abrir-checklist"() { S.chk = { fotos: {} }; S.tela = "checklist"; render(); },
    "ck-todos-ok"() { document.querySelectorAll(".ck-item").forEach(el => { const i = el.dataset.i; if (!document.querySelector(`input[name="ck_s_${i}"]:checked`)) document.querySelector(`input[name="ck_s_${i}"][value="ok"]`).checked = true; }); },
    "ck-salvar"() { return salvarChecklist(); },
    "ck-rm-foto"(a) { const i = a.dataset.i; (S.chk.fotos[i] || []).splice(Number(a.dataset.k), 1); pintarFotosItem(i); },
    "trocar-veiculo"() { capturarRascunho(); limparFluxo(); S.veiculo = ""; S.tela = "veiculos"; render(); },
    async "atualizar-manutencoes"() { await carregarManutencoes(); },
    "rm-anexo"(a) { S.anexos.splice(Number(a.dataset.i), 1); $("#ma_anexos").innerHTML = listarAnexos(); guardarContexto(true); },
    "validar-manutencao"() {
      if (S.anexoCarregando) return msg("Aguarde a verificação do arquivo.");
      const odometro = parseIntBR($("#ma_odo").value), horimetro = parseNum($("#ma_hora").value);
      const categoria = $("#ma_cat").value, criticidade = $('input[name="criticidade"]:checked');
      const descricao = $("#ma_desc").value.trim(), erros = [];
      if (odometro == null || !Number.isSafeInteger(odometro)) erros.push("Informe o odômetro.");
      if (horimetro == null || !Number.isFinite(horimetro)) erros.push("Informe o horímetro.");
      if (!CATEGORIAS[categoria]) erros.push("Selecione o sistema.");
      if (!criticidade || !CRITICIDADES[criticidade.value]) erros.push("Selecione a criticidade.");
      if (!descricao) erros.push("Descreva o problema.");
      if (erros.length) return msg(erros.join("<br>"));
      S.rasc = { placa: S.veiculo, odometro, horimetro, categoria, criticidade: criticidade.value, descricao }; S.fase = "confirmar"; render();
    },
    "salvar-manutencao"() { return salvarManutencao(); },
    ir(a) { return irPara(a.dataset.t); },
    "atualizar-painel"() { return irPara("dre"); },
    "dre-dias"(a) { S.dreDias = Number(a.dataset.d); render(); },
    "abast-dias"(a) { S.abastDias = Number(a.dataset.d); render(); },
    "marcar-cli"(a) { return acaoMarcar(a.dataset.n, a, a.closest(".card").querySelector(".mloc")); },
    "marcar-novo"(a) { return acaoMarcar($("#cl_novo").value, a, $("#cl_novo_msg")); },
    "marcar-coleta"(a) { const sel = $("#co_cli").value; return acaoMarcar(sel === OUTRO ? $("#co_cli_txt").value : sel, a, $("#msg_loc")); },
    sincronizar() { sincronizar(true); },
    "conectar-codigo"() {
      try { window.Conexao.salvar(window.Conexao.decodificar($("#cn_codigo").value)); location.reload(); }
      catch (e) { msg(esc(e.message)); }
    },
    async "conectar-qr"() {
      const alvo = $("#cn_cam"); if (!alvo) return;
      try {
        const det = new BarcodeDetector({ formats: ["qr_code"] });
        const fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        const v = document.createElement("video"); v.setAttribute("playsinline", ""); v.muted = true; v.srcObject = fluxo; v.style.cssText = "width:100%;border-radius:12px;margin-top:.6rem";
        alvo.innerHTML = ""; alvo.appendChild(v); await v.play();
        const parar = () => fluxo.getTracks().forEach(t => t.stop());
        const volta = async () => {
          if (!v.isConnected) { parar(); return; }
          try { const r = await det.detect(v); if (r.length) { try { window.Conexao.salvar(window.Conexao.decodificar(r[0].rawValue)); parar(); location.reload(); return; } catch (e) { msg(esc(e.message)); } } } catch (e) { /* tenta de novo */ }
          setTimeout(volta, 300);
        };
        volta();
      } catch (e) { msg("Não consegui abrir a câmera. Cole o código no campo acima."); }
    },
    async "trocar-empresa"() {
      const f = await idb.all("fila");
      if (f.length) { S.aviso = `Há ${f.length} registro(s) neste celular esperando envio. Envie-os (com internet) antes de trocar de empresa.`; render(); return; }
      if (!confirm("Desligar este celular da empresa atual?")) return;
      await limparDadosEmpresa(); window.Conexao.limpar(); location.reload();
    },
    async "aceitar-troca"() {
      const f = await idb.all("fila"), p = window.Conexao.pendente();
      if (f.length) { S.aviso = `Há ${f.length} registro(s) neste celular esperando envio. Envie-os (com internet) antes de trocar de empresa.`; render(); return; }
      await limparDadosEmpresa(); window.Conexao.salvar(p); location.reload();
    },
    "recusar-troca"() { window.Conexao.recusarPendente(); render(); },
    async "recarregar-nomes"() { await carregarNomes(); render(); },
    foto(a) { $("#" + a.dataset.alvo).click(); },
    outro(a) { /* tratado no evento change */ },
    passo(a) { const el = $("#" + a.dataset.alvo); el.value = Math.max(0, Math.min(500, (parseInt(el.value, 10) || 0) + parseInt(a.dataset.d, 10))); guardarContexto(true); },
    "validar-abast"() {
      const { erros, rasc } = lerAbast();
      if (erros.length) return msg(erros.join("<br>"));
      S.rasc = rasc; S.fase = "confirmar"; render();
    },
    "validar-coleta"() {
      const { erros, rasc } = lerColeta();
      if (erros.length) return msg(erros.join("<br>"));
      S.rasc = rasc; S.fase = "confirmar"; render();
    },
    "voltar-form"() { S.fase = "form"; render(); },
    "rm-foto"(a) { S.fotos.splice(Number(a.dataset.i), 1); pintarFotos(a.dataset.pref); msg(""); guardarContexto(true); },
    salvar() { salvar(); },
    async "corrigir-fila"(a) {
      const it = (await idb.get("fila", a.dataset.id)); if (!it) return;
      abrirEdicao(it.tipo, Object.assign({}, it.reg), { origem: "fila", id: it.id_cliente, registrado_em: it.registrado_em }, it.fotos || (it.foto ? [it.foto] : []));
    },
    async "excluir-fila"(a) {
      if (S.sync) return msg("Aguarde o envio terminar para excluir.");
      if (!confirm("Excluir este registro do celular? Ele não será enviado.")) return;
      await idb.del("fila", a.dataset.id); S._fila = await contarFila(); render();
    },
    "corrigir-srv"(a) {
      const r = (S.meus || []).find(x => String(x.id) === a.dataset.id && x._tipo === a.dataset.t); if (!r) return;
      const base = a.dataset.t === "abast"
        ? { placa: r.placa, combustivel: r.combustivel, data_abast: r.data_abast, posto: r.posto, valor_total: Number(r.valor_total), valor_litro: Number(r.valor_litro), odometro: Number(r.odometro) }
        : { placa: r.placa, cliente: r.cliente, data_coleta: r.data_coleta, qtd_20: r.qtd_20, qtd_60: r.qtd_60, qtd_200: r.qtd_200, qtd_ent_20: r.qtd_ent_20 || 0, qtd_ent_60: r.qtd_ent_60 || 0, qtd_ent_200: r.qtd_ent_200 || 0, peso_bruto: Number(r.peso_bruto), observacoes: r.observacoes };
      abrirEdicao(a.dataset.t, base, { origem: "servidor", id: Number(r.id), fotosExistentes: (r.fotos && r.fotos.length) || (r.foto_path ? 1 : 0) });
    },
    async "cancelar-srv"(a) {
      if (!confirm("Cancelar este registro?")) return;
      try {
        await rpc("app_cancelar", { p_token: token(), p_tabela: a.dataset.t, p_id: Number(a.dataset.id) });
        await carregarMeus();
        if (a.dataset.t === "abast") await carregarUltimosAbast();
        render();
      }
      catch (e) { msg(esc(msgErro(e))); if (!e.rede && e.message === "sessao_invalida") sessaoExpirada(); }
    }
  };

  document.addEventListener("click", ev => {
    const a = ev.target.closest("[data-act]"); if (!a || a.tagName === "SELECT") return;
    ev.preventDefault(); const f = acoes[a.dataset.act]; if (f) f(a);
  });
  document.addEventListener("input", ev => {
    guardarContexto(true);
    if (ev.target.id === "co_cli_txt") return atualizarNav();
    if (ev.target.id !== "cl_busca") return;
    const q = semAcento(ev.target.value.trim());
    document.querySelectorAll(".card.cli").forEach(c => { c.style.display = !q || c.dataset.b.includes(q) ? "" : "none"; });
  });
  document.addEventListener("change", async ev => {
    const el = ev.target;
    if ((el.id === "ma_cam" || el.id === "ma_fotos" || el.id === "ma_video") && el.files && el.files.length) {
      if (S.anexoCarregando) { el.value = ""; return msg("Aguarde a verificação do arquivo anterior."); }
      const video = el.id === "ma_video", arquivos = Array.from(el.files); el.disabled = true;
      const sessao = S.sessao, placa = S.veiculo;
      S.anexoCarregando = true;
      try {
        for (const f of arquivos) {
          if (video ? S.anexos.some(a => a.tipo === "video") : S.anexos.filter(a => a.tipo === "foto").length >= MAX_FOTOS) throw new Error(video ? "Remova o vídeo anterior antes de adicionar outro." : "Limite de 5 fotos por relato.");
          const permitidos = video ? ["video/mp4", "video/webm", "video/quicktime"] : ["image/jpeg", "image/png", "image/webp"];
          if (!permitidos.includes(f.type)) throw new Error("Formato de arquivo não aceito. Use JPEG, PNG, WebP, MP4, WebM ou MOV.");
          if (!f.size || f.size > (video ? 20 : 5) * 1024 * 1024) throw new Error(video ? "O vídeo deve ter até 20 MiB." : "Cada foto deve ter até 5 MiB.");
          if (video) await duracaoVideo(f);
          if (S.sessao !== sessao || S.veiculo !== placa || S.tela !== "manutencao" || S.fase !== "form") throw new Error("Volte ao relato para adicionar a evidência.");
          S.anexos.push({ id: uuid(), tipo: video ? "video" : "foto", mime: f.type, nome: f.name, blob: f, proximo: 0 });
        }
        msg("");
      } catch (e) { msg(esc(e.message)); }
      finally { S.anexoCarregando = false; el.value = ""; el.disabled = false; const lista = $("#ma_anexos"); if (lista) lista.innerHTML = listarAnexos(); guardarContexto(true); }
      return;
    }
    if (el.id === "dj_data") { S.diarioData = el.value || hoje(); S.djForm = null; S.diario = null; render(); carregarDiario(); return; }
    if (el.name && el.name.startsWith("ck_s_")) {
      const i = el.name.slice(5), det = $("#ck_d_" + i); if (det) det.style.display = el.value === "ok" ? "none" : "";
      const pw = $("#ck_pw_" + i); if (pw) pw.style.display = el.value === "problema" ? "" : "none";
      const hw = $("#ck_hw"); if (hw) hw.style.display = document.querySelector('input[type="radio"][name^="ck_s_"][value="problema"]:checked') ? "" : "none";
      return;
    }
    if (/^ck_[cg]_\d+$/.test(el.id) && el.files && el.files.length && S.chk) {
      const i = el.id.split("_")[2]; S.chk.fotos[i] = S.chk.fotos[i] || []; let erro = "";
      for (const f of Array.from(el.files)) {
        if (S.chk.fotos[i].length >= MAX_FOTOS_ITEM) { erro = `Até ${MAX_FOTOS_ITEM} fotos por item.`; break; }
        if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) { erro = "Formato de foto não aceito. Use JPEG, PNG ou WebP."; continue; }
        if (!f.size || f.size > 5 * 1024 * 1024) { erro = "Cada foto deve ter até 5 MiB."; continue; }
        S.chk.fotos[i].push({ id: uuid(), tipo: "foto", mime: f.type, nome: f.name, blob: f, proximo: 0 });
      }
      el.value = ""; pintarFotosItem(i); msg(erro ? esc(erro) : "");
      return;
    }
    if (el.id === "abast_veiculo") { S.abastVeiculo = el.value; render(); }
    if (el.tagName === "SELECT" && el.dataset.act === "outro") { const t = $("#" + el.dataset.alvo); if (t) { t.style.display = el.value === OUTRO ? "" : "none"; if (el.value === OUTRO) t.focus(); } }
    if (el.id === "co_cli") atualizarNav();
    if (el.id === "cf_ok") { const b = $("#btn_salvar"); if (b) b.disabled = !el.checked; }
    if (el.type === "file" && el.files && el.files.length) {
      const pref = el.id.split("_")[0]; let ignoradas = 0, erro = "";
      for (const f of Array.from(el.files)) {
        if (fotosExistentes() + S.fotos.length >= MAX_FOTOS) { ignoradas++; continue; }
        try { S.fotos.push(await processarFoto(f)); } catch (e) { erro = e.message; }
      }
      pintarFotos(pref);
      if (erro) msg(esc(erro)); else if (ignoradas) msg(`Limite de ${MAX_FOTOS} fotos por registro: ${ignoradas} não foram adicionadas.`, "aviso"); else msg("");
      el.value = "";
    }
    guardarContexto(true);
  });
  window.addEventListener("online", async () => { if (S.sessao) { await atualizarListas(); sincronizar(); if (S.tela === "frota") await carregarUltimosAbast(); if (S.tela === "dre") await carregarMeus(); } else if (S.tela === "login") await carregarNomes(); if (["home", "meus", "dre", "frota", "login", "veiculos"].includes(S.tela)) render(); });
  window.addEventListener("offline", () => { if (["home", "meus", "frota", "login"].includes(S.tela)) render(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) guardarContexto(true); else if (S.sessao) sincronizar(); });
  setInterval(() => { if (S.sessao && S.filaN && online()) sincronizar(); }, 30000);

  // ============================ início ============================
  const CSS_EXTRA = `:root[data-fonte="grande"],:root[data-fonte="grande"] body{font-size:20px}:root[data-fonte="maior"],:root[data-fonte="maior"] body{font-size:23px}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid #2563eb;outline-offset:2px}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
.dj-lista{list-style:none;margin:0;padding:0}.dj-item{display:flex;gap:.7rem;padding:.6rem 0;border-bottom:1px solid var(--borda,#d6dae0)}.dj-h{font-weight:800;min-width:3.2rem}.dj-c{flex:1}
.ckops{display:grid;gap:.4rem;margin:.5rem 0}.ckop{display:flex;align-items:center;gap:.6rem;min-height:48px;padding:.5rem .8rem;border:2px solid var(--borda,#c9ced3);border-radius:12px;cursor:pointer}
.ckop input{width:22px;height:22px;flex:none}.ckop:has(input:checked){border-width:3px}.ck-ok:has(input:checked){background:#e5f6ec;border-color:#1f7a4d}.ck-atencao:has(input:checked){background:#fff6df;border-color:#b7791f}.ck-problema:has(input:checked){background:#fde8e8;border-color:#c0392b}
`+`#btn_salvar{background:#1f7a4d!important;border-color:#1f7a4d!important;color:#fff!important}
#btn_salvar:disabled{background:#c9ced3!important;border-color:#c9ced3!important;color:#6b7280!important;cursor:not-allowed}
.ok-grande{text-align:center;background:var(--okBg);border:2px solid var(--ok);border-radius:16px;padding:1.4rem 1rem;margin:.8rem 0;color:var(--ok)}
.ok-grande.pend{background:var(--warnBg);border-color:var(--warn);color:var(--warn)}
.ok-icone{font-size:3.4rem;line-height:1}.ok-titulo{font-size:1.5rem;font-weight:800;margin:.4rem 0}.ok-tipo{font-size:1rem}
.ok-num{font-size:2.8rem;font-weight:800;margin:.3rem 0}
.dre-per{display:flex;gap:.5rem;margin:.6rem 0}.dre-per button{flex:1;min-height:2.6rem}
.dre-per button.on{background:#1f7a4d!important;color:#fff!important;border-color:#1f7a4d!important}
.dre-kpi{display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem;margin:.5rem 0}
.dre-kpi div{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:.6rem .3rem;text-align:center;color:var(--txt)}
.dre-kpi b{display:block;font-size:1rem}.dre-kpi span{font-size:.68rem;opacity:.75}
.dre-graf{display:flex;align-items:flex-end;gap:4px;height:140px;border-bottom:1px solid var(--bd);padding-top:.3rem}
.dre-col{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;min-width:0}
.dre-col i{display:block;width:100%;background:#1f7a4d;border-radius:4px 4px 0 0}.dre-col.baixo i{background:#d99a00}
.dre-col em{font-style:normal;font-size:.58rem;opacity:.8}
.dre-eixo{display:flex;gap:4px}.dre-eixo span{flex:1;text-align:center;font-size:.6rem;opacity:.7}
.dre-tab{width:100%;border-collapse:collapse;font-size:.88rem}.dre-tab td,.dre-tab th{padding:.35rem .3rem;border-bottom:1px solid var(--bd);text-align:right}
.dre-tab th:first-child,.dre-tab td:first-child{text-align:left}
.abast-historico{display:grid;gap:.2rem}
.abast-periodo{margin:.5rem 0}
.abast-hist-card{line-height:1.45}
.abast-hist-top{display:flex;justify-content:space-between;align-items:center;gap:.5rem}
.abast-hist-top b{font-size:1.08rem}
.abast-hist-top span{color:var(--mut);font-size:.88rem}
.abast-hist-dados{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.45rem;margin-top:.7rem}
.abast-hist-dados span{background:var(--bg);border-radius:9px;padding:.5rem .3rem;text-align:center}
.abast-hist-dados b,.abast-hist-dados small{display:block}
.abast-hist-dados b{font-size:.95rem}
.abast-hist-dados small{color:var(--mut);font-size:.72rem}
.tema{display:block;width:auto;min-height:2.6rem;margin:calc(env(safe-area-inset-top,0px) + 8px) auto 0}
.topo-acoes{display:flex;justify-content:space-between;gap:.6rem}.topo-acoes button{width:auto;min-height:2.6rem}`;
  async function retomarDados() {
    const tela = S.tela;
    if (tela === "manutencoes") await carregarManutencoes();
    else if (tela === "meus" || tela === "dre") { await carregarMeus(); if (S.tela === tela) render(); }
    else if (tela === "frota") { await carregarUltimosAbast(); if (S.tela === tela) render(); }
    else if (tela === "home") await carregarDevolvidos();
  }
  async function limparDadosEmpresa() {
    limparSessao();
    for (const k of ["nomes", "listas", "locais", "ultimos-abastecimentos"]) { try { await idb.del("cache", k); } catch (e) { /* já vazio */ } }
  }
  function aplicarFonte(n) {
    if (n) { try { localStorage.setItem("frota_fonte", n); } catch (e) { /* sem armazenamento */ } }
    let v = "normal"; try { v = localStorage.getItem("frota_fonte") || "normal"; } catch (e) { /* idem */ }
    document.documentElement.dataset.fonte = ["normal", "grande", "maior"].includes(v) ? v : "normal";
  }
  async function iniciar() {
    aplicarFonte(); verificarEspaco();
    document.addEventListener("pointerdown", ev => {  // onda de toque nos botões principais
      const b = ev.target.closest && ev.target.closest(".tile,.clink,.pilula,button.pri,.nav-i");
      if (!b || b.disabled) return;
      const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height), o = document.createElement("span");
      o.className = "onda"; o.style.cssText = `width:${d}px;height:${d}px;left:${ev.clientX - r.left - d / 2}px;top:${ev.clientY - r.top - d / 2}px`;
      b.appendChild(o); setTimeout(() => o.remove(), 650);
    }, { passive: true });
    document.head.appendChild(Object.assign(document.createElement("style"), { textContent: CSS_EXTRA }));
    const tema = $("#tema"), preferencia = window.matchMedia("(prefers-color-scheme: dark)");
    function aplicarTema() {
      const salvo = localStorage.getItem("frota_tema");
      const escuro = salvo === "escuro" || (salvo !== "claro" && preferencia.matches);
      document.documentElement.dataset.tema = escuro ? "escuro" : "claro";
      tema.textContent = escuro ? "☀️ Tema claro" : "🌙 Tema escuro";
      tema.setAttribute("aria-label", escuro ? "Ativar tema claro" : "Ativar tema escuro");
    }
    tema.addEventListener("click", () => { localStorage.setItem("frota_tema", document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro"); aplicarTema(); });
    if (preferencia.addEventListener) preferencia.addEventListener("change", aplicarTema);
    else if (preferencia.addListener) preferencia.addListener(aplicarTema);
    aplicarTema();
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      const tinhaControle = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register("sw.js").catch(() => { });
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (tinhaControle) { S.novaVersao = true; if (S.sessao) render(); } });
    }
    const c = await idb.get("cache", "nomes"); S.nomes = c ? c.v : [];
    const lc = await idb.get("cache", "locais"); S.locais = lc ? lc.v : {};
    const la = await idb.get("cache", "ultimos-abastecimentos"); S.ultimosAbast = la ? la.v : null;
    S.sessao = lerSessao();
    if (S.sessao) { const l = await idb.get("cache", "listas"); if (l) S.listas = l.v; S._fila = await contarFila(); await atualizarListas(); if (S.sessao) { S.restaurandoContexto = true; await restaurarContexto(); S.restaurandoContexto = false; render(); retomarDados(); sincronizar(); } }
    else render();
    await carregarNomes(); if (S.tela === "login") render();
  }
  window.__frota = { S, acoes, sincronizar, idb, iniciar };
  iniciar();
})();
