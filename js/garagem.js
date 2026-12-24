'use strict';

/* ===================== GARAGEM PE ===================== */

const GARAGEM_PE_LOCALIZACAO_PARTS = ['avenida recife', 'ibura'];

function normalizarTexto(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/* ---------- Parser TSV (aspas + newline dentro da célula) ---------- */
function parseTSV(texto) {
  const s = String(texto || '').replace(/\r\n?/g, '\n');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; }
        else inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"' && cell.length === 0) {
        inQuotes = true;
      } else if (ch === '\t') {
        row.push(cell);
        cell = '';
      } else if (ch === '\n') {
        row.push(cell);
        cell = '';
        rows.push(row);
        row = [];
      } else {
        cell += ch;
      }
    }
  }
  row.push(cell);
  if (row.length > 1 || row[0] !== '') rows.push(row);
  return rows;
}

/* ---------- Cabeçalho: primeira célula tem letra => header ---------- */
function pareceCabecalho(cols) {
  const first = String(cols[0] || '').trim();
  if (/^\d+$/.test(first)) return false;
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}/.test(first)) return false;
  return /[a-zA-ZÀ-ÿ]/.test(first);
}

function acharIndiceColuna(header, nomes, opcoes = {}) {
  const h = header.map(c => normalizarTexto(c).trim());
  const excluir = (opcoes.excluir || []).map(normalizarTexto);

  // 1) match exato
  for (const nome of nomes) {
    const n = normalizarTexto(nome);
    for (let i = 0; i < h.length; i++) {
      if (h[i] === n) return i;
    }
  }
  // 2) match parcial, respeitando exclusões
  for (const nome of nomes) {
    const n = normalizarTexto(nome);
    for (let i = 0; i < h.length; i++) {
      if (h[i].includes(n) && !excluir.some(e => h[i].includes(e))) return i;
    }
  }
  return -1;
}

/* ---------- Junta linhas quebradas por descrição sem aspas ---------- */
function mergeLinhasQuebradas(rows, expectedCols) {
  const out = [];
  let pending = null;

  for (const row of rows) {
    const first = String(row[0] || '').trim();
    const pareceNovoRegistro =
      /^\d{1,2}\/\d{1,2}\/\d{2,4}/.test(first) ||
      /^\d{5,7}$/.test(first);

    if (pending && pending.length < expectedCols && !pareceNovoRegistro) {
      const lastIdx = pending.length - 1;
      const cont = row[0] || '';
      pending[lastIdx] = pending[lastIdx]
        ? pending[lastIdx] + '\n' + cont
        : cont;
      for (let i = 1; i < row.length; i++) pending.push(row[i]);
    } else {
      if (pending) out.push(pending);
      pending = [...row];
    }
  }
  if (pending) out.push(pending);
  return out;
}

/* ===================== VEÍCULOS DA GARAGEM ===================== */

function parseVeiculosGaragem(texto) {
  let rows = parseTSV(texto);
  if (!rows.length) return [];

  let idxVeiculo = 0;
  let idxLocalizacao = 3;
  let inicio = 0;
  let expectedCols = rows[0].length;

  if (pareceCabecalho(rows[0])) {
    const header = rows[0];
    expectedCols = header.length;
    const iV = acharIndiceColuna(header, ['agrupamento']);
    const iL = acharIndiceColuna(header, ['localizacao', 'localiza']);
    if (iV !== -1) idxVeiculo = iV;
    if (iL !== -1) idxLocalizacao = iL;
    inicio = 1;
  }

  rows = rows.slice(inicio);
  rows = mergeLinhasQuebradas(rows, expectedCols);

  const veiculos = [];
  for (const cols of rows) {
    const veiculo = String(cols[idxVeiculo] || '').replace(/\D/g, '');
    if (!veiculo) continue;
    veiculos.push({
      veiculo,
      localizacao: String(cols[idxLocalizacao] || '').trim()
    });
  }
  return veiculos;
}

function isLocalizacaoPE(localizacao) {
  const t = normalizarTexto(localizacao);
  return GARAGEM_PE_LOCALIZACAO_PARTS.every(parte => t.includes(parte));
}

/* ===================== CHAMADOS ===================== */

function parseChamadosGaragem(texto) {
  let rows = parseTSV(texto);
  if (!rows.length) return [];

  // Fallback posicional (usado só se o cabeçalho não vier)
  let idxData = 0;
  let idxVeiculo = 1;
  let idxOS = 2;
  let idxEquip = 4;
  let idxDesc = 6;
  let idxSituacao = 23;
  let idxStatus = 22;
  let idxDataResol = 20;
  let idxDias = 21;
  let inicio = 0;
  let expectedCols = rows[0].length;

  if (pareceCabecalho(rows[0])) {
    const header = rows[0];
    expectedCols = header.length;
    const map = {
      data:       acharIndiceColuna(header, ['data']),
      veiculo:    acharIndiceColuna(header, ['veiculo']),
      os:         acharIndiceColuna(header, ['n° o. s', 'o. s', 'o.s', 'ordem']),
      equip:      acharIndiceColuna(header, ['equipamento']),
      desc:       acharIndiceColuna(header, ['descricao'], { excluir: ['cod'] }),
      situacao:   acharIndiceColuna(header, ['situacao']),
      status:     acharIndiceColuna(header, ['status']),
      dataResol:  acharIndiceColuna(header, ['data resolucao', 'data resolu']),
      dias:       acharIndiceColuna(header, ['dias'])
    };
    if (map.data      !== -1) idxData      = map.data;
    if (map.veiculo   !== -1) idxVeiculo   = map.veiculo;
    if (map.os        !== -1) idxOS        = map.os;
    if (map.equip     !== -1) idxEquip     = map.equip;
    if (map.desc      !== -1) idxDesc      = map.desc;
    if (map.situacao  !== -1) idxSituacao  = map.situacao;
    if (map.status    !== -1) idxStatus    = map.status;
    if (map.dataResol !== -1) idxDataResol = map.dataResol;
    if (map.dias      !== -1) idxDias      = map.dias;
    inicio = 1;
  }

  rows = rows.slice(inicio);
  rows = mergeLinhasQuebradas(rows, expectedCols);

  const chamados = [];
  for (const cols of rows) {
    const veiculo = String(cols[idxVeiculo] || '').replace(/\D/g, '');
    if (!veiculo) continue;

    chamados.push({
      data:          String(cols[idxData]      || '').trim(),
      veiculo,
      os:            String(cols[idxOS]        || '').trim(),
      equipamento:   String(cols[idxEquip]     || '').trim(),
      descricao:     String(cols[idxDesc]      || '').replace(/\s+/g, ' ').trim(),
      situacao:      String(cols[idxSituacao]  || '').trim(),
      status:        String(cols[idxStatus]    || '').trim(),
      dataResolucao: String(cols[idxDataResol] || '').trim(),
      dias:          String(cols[idxDias]      || '').trim()
    });
  }
  return chamados;
}

/* ---------- Regra de "aberto" ---------- */
function isChamadoAberto(chamado) {
  const situacao = normalizarTexto(chamado.situacao).trim();
  const status   = normalizarTexto(chamado.status).trim();
  const dataResol = String(chamado.dataResolucao || '').trim();

  // Tem data de resolução preenchida -> fechado
  if (dataResol) return false;

  const tokensFechado = [
    'fechad', 'conclu', 'cancel', 'resolv', 'finaliz', 'encerrad'
  ];

  if (tokensFechado.some(t => situacao.includes(t))) return false;
  if (tokensFechado.some(t => status.includes(t)))   return false;

  // Status "Ok" isolado não fecha sozinho; precisa da situação indicar
  // (no seu exemplo real: Status=Ok + Situação=Fechada + Data Resolução).
  if (status === 'ok' && !situacao.includes('abert') && !situacao.includes('pendente')) {
    // Se tem "Ok" no status e não tem nada aberto na situação -> considera fechado
    return false;
  }

  // Sem data de resolução e sem marcação explícita de fechado -> aberto
  return true;
}

/* ===================== PROCESSAMENTO ===================== */

function processarGaragem() {
  const textoVeic = document.getElementById('garagem-veiculos')?.value || '';
  const textoCham = document.getElementById('garagem-chamados')?.value || '';

  const veiculos = parseVeiculosGaragem(textoVeic);
  const chamados = parseChamadosGaragem(textoCham);

  const veiculosPE = veiculos.filter(v => isLocalizacaoPE(v.localizacao));
  const numerosPE = new Set(veiculosPE.map(v => v.veiculo));

  // Todos os chamados ABERTOS de veículos que estão em PE (sem filtro de equipamento)
  const chamadosPE = chamados.filter(c =>
    numerosPE.has(c.veiculo) &&
    isChamadoAberto(c)
  );

  window._garagemUltimoResultado = {
    totalGaragem:    veiculos.length,
    totalGaragemPE:  veiculosPE.length,
    totalChamados:   chamados.length,
    chamadosPE
  };

  renderResultadoGaragem(window._garagemUltimoResultado);
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderResultadoGaragem(resultado) {
  const box = document.getElementById('result-garagem');
  if (!box) return;
  box.innerHTML = '';

  const resumo = document.createElement('div');
  resumo.className = 'input-card';
  resumo.innerHTML = `
    <div class="input-head">
      <span class="step">Σ</span>
      <div class="input-titles">
        <h2>Resumo</h2>
        <p>Veículos em PE com chamado em aberto</p>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:14px">
      <div style="padding:14px;border-radius:10px;background:rgba(59,130,246,0.10);border:1px solid rgba(59,130,246,0.25)">
        <strong style="display:block;font-size:1.6rem">${resultado.totalGaragem}</strong>
        <span style="font-size:0.8rem;opacity:0.75">linhas na garagem</span>
      </div>
      <div style="padding:14px;border-radius:10px;background:rgba(59,130,246,0.10);border:1px solid rgba(59,130,246,0.25)">
        <strong style="display:block;font-size:1.6rem">${resultado.totalGaragemPE}</strong>
        <span style="font-size:0.8rem;opacity:0.75">veículos em PE</span>
      </div>
      <div style="padding:14px;border-radius:10px;background:rgba(59,130,246,0.10);border:1px solid rgba(59,130,246,0.25)">
        <strong style="display:block;font-size:1.6rem">${resultado.totalChamados}</strong>
        <span style="font-size:0.8rem;opacity:0.75">chamados lidos</span>
      </div>
      <div style="padding:14px;border-radius:10px;background:rgba(34,197,94,0.14);border:1px solid rgba(34,197,94,0.35)">
        <strong style="display:block;font-size:1.6rem">${resultado.chamadosPE.length}</strong>
        <span style="font-size:0.8rem;opacity:0.75">em PE + aberto</span>
      </div>
    </div>
  `;
  box.appendChild(resumo);

  if (!resultado.chamadosPE.length) {
    const vazio = document.createElement('div');
    vazio.className = 'input-card';
    vazio.innerHTML = '<p style="text-align:center;padding:22px;opacity:0.7">Nenhum veículo em PE com chamado em aberto.</p>';
    box.appendChild(vazio);
    return;
  }

  const card = document.createElement('div');
  card.className = 'input-card';

  const toolbar = document.createElement('div');
  toolbar.className = 'card-toolbar';
  toolbar.innerHTML = `
    <div class="input-head">
      <span class="step">▦</span>
      <div class="input-titles">
        <h2>Resultado</h2>
        <p>${resultado.chamadosPE.length} chamado(s)</p>
      </div>
    </div>
  `;

  const btnPdf = document.createElement('button');
  btnPdf.className = 'btn btn-primario';
  btnPdf.textContent = 'Baixar PDF';
  btnPdf.onclick = baixarPDFGaragem;
  toolbar.appendChild(btnPdf);
  card.appendChild(toolbar);

  const tabela = document.createElement('div');
  tabela.className = 'tabela-preview';
  tabela.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Veículo</th>
          <th>O.S.</th>
          <th>Equipamento</th>
          <th>Descrição</th>
          <th>Tempo até resolução</th>
        </tr>
      </thead>
      <tbody>
        ${resultado.chamadosPE.map(c => `
          <tr>
            <td>${escapeHtml(c.veiculo)}</td>
            <td>${escapeHtml(c.os || 'S/N')}</td>
            <td>${escapeHtml(c.equipamento)}</td>
            <td>${escapeHtml(c.descricao)}</td>
            <td>${escapeHtml(c.dias || 'Em aberto')}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
  card.appendChild(tabela);
  box.appendChild(card);
}

function baixarPDFGaragem() {
  const resultado = window._garagemUltimoResultado;
  if (!resultado || !resultado.chamadosPE.length) {
    alert('Nada para gerar PDF.');
    return;
  }
  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert('Biblioteca de PDF não carregada.');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(16);
  doc.text('Garagem PE — Chamados em aberto', 14, 15);
  doc.setFontSize(10);
  doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')}`, 14, 22);

  const body = resultado.chamadosPE.map(c => [
    c.veiculo,
    c.os || 'S/N',
    c.equipamento,
    c.descricao,
    c.dias || 'Em aberto'
  ]);

  doc.autoTable({
    startY: 28,
    head: [['Veículo', 'O.S.', 'Equipamento', 'Descrição', 'Tempo até resolução']],
    body,
    styles: { fontSize: 8, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [59, 130, 246], textColor: 255 },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 24 },
      2: { cellWidth: 28 },
      3: { cellWidth: 'auto' },
      4: { cellWidth: 34 }
    }
  });

  doc.save(`garagem-pe-${new Date().toISOString().slice(0, 10)}.pdf`);
}

function limparCamposGaragem() {
  const v = document.getElementById('garagem-veiculos');
  const c = document.getElementById('garagem-chamados');
  const r = document.getElementById('result-garagem');
  if (v) v.value = '';
  if (c) c.value = '';
  if (r) r.innerHTML = '';
  window._garagemUltimoResultado = null;
}

document.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('btn-processar-garagem');
  if (btn) btn.addEventListener('click', processarGaragem);
});
