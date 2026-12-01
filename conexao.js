// Conexão do app com a empresa (Supabase). A URL e a chave PUBLICÁVEL chegam por link/QR e ficam guardadas no celular.
// Assim o mesmo app serve várias empresas. A chave secreta NUNCA entra aqui (é recusada).
(function (g) {
  "use strict";
  var CH = "frota_conexao", PEND = "frota_conexao_pendente";

  function b64u(s) { s = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return decodeURIComponent(escape(atob(s))); }
  function b64uEnc(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }

  function papelJwt(k) { try { return JSON.parse(atob(k.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role; } catch (e) { return ""; } }

  // Confere os dados; devolve {url, chave, nome} ou lança Error com texto para o motorista/gestor.
  function validar(o) {
    if (!o || typeof o !== "object") throw new Error("Código inválido.");
    var url, k = String(o.k || o.chave || "").trim();
    var bruto = String(o.u || o.url || "").trim(); if (!bruto && o.r && /^[a-z0-9]{15,30}$/i.test(String(o.r))) bruto = "https://" + o.r + ".supabase.co";
    try { url = new URL(bruto); } catch (e) { throw new Error("O código não tem um endereço válido."); }
    if (url.protocol !== "https:" || !/^[a-z0-9]{15,30}\.supabase\.co$/i.test(url.hostname)) throw new Error("O endereço do código não é de um projeto Supabase.");
    if (/^sb_secret_/i.test(k) || papelJwt(k) === "service_role") throw new Error("Esse código contém a chave SECRETA. Gere o código de novo no sistema (ele usa a chave publicável).");
    var ok = /^sb_publishable_[A-Za-z0-9_\-]{16,}$/.test(k) || (/^eyJ/.test(k) && k.split(".").length === 3 && papelJwt(k) === "anon");
    if (!ok) throw new Error("A chave do código não é a chave publicável.");
    return { url: url.origin, chave: k, nome: String(o.n || o.nome || "").slice(0, 60) };
  }

  // Aceita o link inteiro, só o trecho "#c=...", ou só o código.
  function decodificar(texto) {
    var t = String(texto || "").trim();
    var m = t.match(/[#?&]c=([A-Za-z0-9_\-]+)/);
    if (m) t = m[1];
    t = t.replace(/\s+/g, "");
    var o; try { o = JSON.parse(b64u(t)); } catch (e) { throw new Error("Não consegui ler o código. Confira se copiou inteiro."); }
    return validar(o);
  }
  function codificar(o) { var m = /^https:\/\/([a-z0-9]+)\.supabase\.co$/i.exec(o.url || ""); var d = m ? { r: m[1], k: o.chave } : { u: o.url, k: o.chave }; if (o.nome) d.n = o.nome; return b64uEnc(JSON.stringify(d)); }

  function lerSalvo() { try { var o = JSON.parse(localStorage.getItem(CH) || "null"); return o ? validar({ u: o.url, k: o.chave, n: o.nome }) : null; } catch (e) { return null; } }
  function salvar(c) { localStorage.setItem(CH, JSON.stringify(c)); localStorage.removeItem(PEND); aplicar(c); }
  function aplicar(c) { g.CONFIG = c ? { SUPABASE_URL: c.url, SUPABASE_KEY: c.chave, NOME: c.nome } : (g.CONFIG || {}); }
  function pendente() { try { var o = JSON.parse(localStorage.getItem(PEND) || "null"); return o ? validar({ u: o.url, k: o.chave, n: o.nome }) : null; } catch (e) { return null; } }

  // Chamado ao abrir o app: se a página veio de um link com #c=..., guarda (ou deixa pendente, se já havia outra empresa).
  function iniciar() {
    var erro = "", c = lerSalvo();
    var loc = g.location || {};
    if (/[#?&]c=/.test((loc.hash || "") + (loc.search || ""))) {
      try {
        var novo = decodificar((loc.hash || "") + (loc.search || ""));
        if (!c) { salvar(novo); c = novo; }
        else if (c.url !== novo.url) localStorage.setItem(PEND, JSON.stringify(novo));
        else salvar(novo), c = novo;
      } catch (e) { erro = e.message; }
      try { g.history.replaceState(null, "", loc.pathname); } catch (e) { /* sem histórico */ }
    }
    if (c) aplicar(c);
    g.CONEXAO_ERRO = erro;
  }
  function limpar() { localStorage.removeItem(CH); localStorage.removeItem(PEND); }

  var API = { validar: validar, decodificar: decodificar, codificar: codificar, lerSalvo: lerSalvo, salvar: salvar, pendente: pendente, limpar: limpar, iniciar: iniciar,
    recusarPendente: function () { localStorage.removeItem(PEND); } };
  g.Conexao = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else { iniciar(); g.addEventListener("hashchange", function () { if (/[#?&]c=/.test(g.location.hash)) g.location.reload(); }); }
})(typeof window !== "undefined" ? window : globalThis);
