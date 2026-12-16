'use strict';

/* ============================================================
   BACKUP, RASCUNHOS E METADADOS
   Tudo continua local: nenhum dado sai do navegador.
   ============================================================ */

const BACKUP_PREFIXOS = ['gpsdvr_', 'frotaops_'];
const BACKUP_CHAVES_EXTRAS = ['historico_chamados_ocr'];
const RASCUNHO_PREFIXO = 'frotaops_rascunho_';
const CONFIG_OCR_KEY = 'frotaops_config_ocr_v1';

const CAMPOS_RASCUNHO = [
  'veic-gps', 'cham-gps',
  'veic-dvr', 'cham-dvr',
  'txt-alocacao', 'txt-retidos', 'txt-motoristas', 'txt-vendidos'
];

const INSUMO_POR_TEXTAREA = {
  'txt-alocacao': 'alocacao',
  'txt-retidos': 'retidos',
  'txt-motoristas': 'motoristas',
  'txt-vendidos': 'vendidos'
};

function chaveEhDoSistema(chave) {
  return BACKUP_CHAVES_EXTRAS.includes(chave) ||
    BACKUP_PREFIXOS.some(prefixo => chave.startsWith(prefixo));
}

function coletarBackup() {
  const dados = {};
  for (let i = 0; i < localStorage.length; i++) {
    const chave = localStorage.key(i);
    if (chave && chaveEhDoSistema(chave)) {
      dados[chave] = localStorage.getItem(chave);
    }
  }
  return {
    app: 'frota-ops',
    versao: 1,
    exportadoEm: new Date().toISOString(),
    dados
  };
}

function exportarBackup() {
  const backup = coletarBackup();
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `frota-ops-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 200);
  mostrarStatusRascunho('Backup exportado');
}

function validarBackup(backup) {
  if (!backup || backup.app !== 'frota-ops' || !backup.dados || typeof backup.dados !== 'object') {
    throw new Error('Arquivo não reconhecido como backup do Frota Ops.');
  }
  const entradas = Object.entries(backup.dados)
    .filter(([chave, valor]) => chaveEhDoSistema(chave) && typeof valor === 'string');
  if (!entradas.length) throw new Error('O backup não contém dados do sistema.');
  return entradas;
}

function restaurarBackup(backup) {
  const entradas = validarBackup(backup);

  // Remove apenas os dados atuais do Frota Ops; outras chaves do navegador ficam intactas.
  const atuais = [];
  for (let i = 0; i < localStorage.length; i++) {
    const chave = localStorage.key(i);
    if (chave && chaveEhDoSistema(chave)) atuais.push(chave);
  }
  atuais.forEach(chave => localStorage.removeItem(chave));
  entradas.forEach(([chave, valor]) => localStorage.setItem(chave, valor));
  return entradas.length;
}

async function importarBackupArquivo(file) {
  if (!file) return;
  try {
    const backup = JSON.parse(await file.text());
    const total = validarBackup(backup).length;
    const data = backup.exportadoEm
      ? new Date(backup.exportadoEm).toLocaleString('pt-BR')
      : 'data desconhecida';
    if (!confirm(`Importar backup de ${data}?\n\n${total} conjunto(s) de dados substituirão os dados atuais deste navegador.`)) return;
    restaurarBackup(backup);
    alert('Backup importado. A página será recarregada para aplicar os dados.');
    location.reload();
  } catch (erro) {
    console.error('Erro ao importar backup:', erro);
    alert('Não foi possível importar: ' + erro.message);
  }
}

/* ---------------- Rascunhos automáticos ---------------- */

let rascunhoTimer = null;

function mostrarStatusRascunho(texto) {
  const el = document.getElementById('rascunho-status');
  if (!el) return;
  el.textContent = texto;
  el.hidden = false;
  clearTimeout(mostrarStatusRascunho._timer);
  mostrarStatusRascunho._timer = setTimeout(() => { el.hidden = true; }, 3500);
}

function salvarRascunho(id) {
  const el = document.getElementById(id);
  if (!el) return;
  localStorage.setItem(RASCUNHO_PREFIXO + id, JSON.stringify({
    texto: el.value,
    ts: Date.now()
  }));
  const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  mostrarStatusRascunho('Rascunho salvo às ' + hora);
}

function agendarRascunho(id) {
  clearTimeout(rascunhoTimer);
  rascunhoTimer = setTimeout(() => salvarRascunho(id), 450);
}

function lerRascunho(id) {
  try {
    const raw = localStorage.getItem(RASCUNHO_PREFIXO + id);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function restaurarRascunho(id) {
  const el = document.getElementById(id);
  const rascunho = lerRascunho(id);
  if (el && rascunho && typeof rascunho.texto === 'string') {
    el.value = rascunho.texto;
    return true;
  }
  return false;
}

function limparRascunho(id) {
  localStorage.removeItem(RASCUNHO_PREFIXO + id);
}

function limparRascunhoInsumo(tipo) {
  const id = Object.keys(INSUMO_POR_TEXTAREA)
    .find(textareaId => INSUMO_POR_TEXTAREA[textareaId] === tipo);
  if (id) limparRascunho(id);
}

function limparTodosRascunhosInsumos() {
  Object.keys(INSUMO_POR_TEXTAREA).forEach(limparRascunho);
}

function restaurarRascunhosInsumos() {
  let restaurou = false;
  Object.keys(INSUMO_POR_TEXTAREA).forEach(id => {
    const el = document.getElementById(id);
    const rascunho = lerRascunho(id);
    if (el && rascunho && rascunho.texto !== el.value) {
      el.value = rascunho.texto;
      restaurou = true;
    }
  });
  if (restaurou) mostrarStatusRascunho('Rascunho de insumos restaurado');
}

function limparCamposProcessamento(tipo) {
  if (!confirm('Limpar os campos e o resultado desta análise?')) return;
  ['veic-' + tipo, 'cham-' + tipo].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
    limparRascunho(id);
  });
  const resultado = document.getElementById('result-' + tipo);
  if (resultado) resultado.innerHTML = '';
  mostrarStatusRascunho('Campos limpos');
}

/* ---------------- Metadados dos insumos ---------------- */

function contarRegistrosInsumo(tipo, texto) {
  const linhas = String(texto || '').split(/\r?\n/).filter(l => l.trim());
  if (!linhas.length) return 0;
  return (tipo === 'alocacao' || tipo === 'motoristas')
    ? Math.max(0, linhas.length - 1)
    : linhas.length;
}

function textoIdadeInsumo(info) {
  if (!info || !info.existe) return 'nunca salvo';
  const minutos = Math.floor(info.idadeMs / 60000);
  if (minutos < 1) return 'agora mesmo';
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas}h`;
  const dias = Math.floor(horas / 24);
  return `há ${dias} dia${dias === 1 ? '' : 's'}`;
}

function atualizarMetadadosInsumos(ins) {
  const mapa = {
    alocacao: 'meta-alocacao',
    retidos: 'meta-retidos',
    motoristas: 'meta-motoristas',
    vendidos: 'meta-vendidos'
  };
  Object.entries(mapa).forEach(([tipo, id]) => {
    const el = document.getElementById(id);
    if (!el || !ins[tipo]) return;
    const registros = contarRegistrosInsumo(tipo, ins[tipo].texto);
    const estado = !ins[tipo].existe ? 'Sem dados' : (ins[tipo].vencido ? 'Vencido' : 'Atualizado');
    el.textContent = `${registros} registro(s) · ${estado.toLowerCase()} ${textoIdadeInsumo(ins[tipo])}`;
    el.classList.toggle('meta-vencido', Boolean(ins[tipo].existe && ins[tipo].vencido));
    el.classList.toggle('meta-ok', Boolean(ins[tipo].existe && !ins[tipo].vencido));
  });
}

/* ---------------- Configuração da assinatura OCR ---------------- */

function carregarConfigOCR() {
  try {
    return {
      nome: 'Alysson leite',
      turno: '18:00 às 06:00',
      ...(JSON.parse(localStorage.getItem(CONFIG_OCR_KEY) || '{}'))
    };
  } catch {
    return { nome: 'Alysson leite', turno: '18:00 às 06:00' };
  }
}

function salvarConfigOCR() {
  const nome = document.getElementById('ocr-assinatura-nome')?.value.trim() || 'Alysson leite';
  const turno = document.getElementById('ocr-assinatura-turno')?.value.trim() || '18:00 às 06:00';
  localStorage.setItem(CONFIG_OCR_KEY, JSON.stringify({ nome, turno }));
  if (typeof atualizarMensagemAcumulada === 'function') atualizarMensagemAcumulada();
  mostrarStatusRascunho('Assinatura salva');
}

function preencherConfigOCR() {
  const config = carregarConfigOCR();
  const nome = document.getElementById('ocr-assinatura-nome');
  const turno = document.getElementById('ocr-assinatura-turno');
  if (nome) nome.value = config.nome;
  if (turno) turno.value = config.turno;
}

/* ---------------- Inicialização ---------------- */

document.addEventListener('DOMContentLoaded', () => {
  CAMPOS_RASCUNHO.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (!id.startsWith('txt-')) restaurarRascunho(id);
    el.addEventListener('input', () => agendarRascunho(id));
  });

  document.getElementById('btn-exportar-backup')
    ?.addEventListener('click', exportarBackup);

  const inputImportar = document.getElementById('input-importar-backup');
  document.getElementById('btn-importar-backup')
    ?.addEventListener('click', () => inputImportar?.click());
  inputImportar?.addEventListener('change', event => {
    importarBackupArquivo(event.target.files[0]);
    event.target.value = '';
  });

  preencherConfigOCR();
  ['ocr-assinatura-nome', 'ocr-assinatura-turno'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', salvarConfigOCR);
  });
});
