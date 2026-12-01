"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
const C = require("../conexao.js");
const ok = { url: "https://abcdefghijklmnopqrst.supabase.co", chave: "sb_publishable_" + "a".repeat(30), nome: "Empresa X" };

test("código gerado é aceito, mesmo dentro de um link", () => {
  const cod = C.codificar(ok);
  assert.deepEqual(C.decodificar(cod), ok);
  assert.deepEqual(C.decodificar("https://app.exemplo.com/#c=" + cod), ok);
});
test("recusa chave secreta, endereço de fora e http", () => {
  assert.throws(() => C.validar({ u: ok.url, k: "sb_secret_" + "a".repeat(30) }), /SECRETA/);
  assert.throws(() => C.validar({ u: "https://evil.com", k: ok.chave }), /Supabase/);
  assert.throws(() => C.validar({ u: "http://abcdefghijklmnopqrst.supabase.co", k: ok.chave }), /Supabase/);
  assert.throws(() => C.decodificar("lixo"), /código/);
});
test("salvar e ler; link de outra empresa fica pendente em vez de trocar sozinho", () => {
  global.window = undefined;
  C.salvar(ok);
  assert.equal(C.lerSalvo().url, ok.url);
  const outra = { ...ok, url: "https://zzzzzzzzzzzzzzzzzzzz.supabase.co", nome: "Outra" };
  const g = globalThis; g.location = { hash: "#c=" + C.codificar(outra), search: "", pathname: "/" }; g.history = { replaceState() { } };
  C.iniciar();
  assert.equal(C.lerSalvo().url, ok.url);
  assert.equal(C.pendente().nome, "Outra");
});
