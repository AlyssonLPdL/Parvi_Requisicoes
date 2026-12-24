'use strict';

/* ===================== GARAGEM PE ===================== */

// Endereço procurado (ambas as partes precisam aparecer na Localização)
const GARAGEM_PE_LOCALIZACAO_PARTS = ['avenida recife', 'ibura'];

function normalizarTexto(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function temCabecalho(linha) {
  const cols = linha.split('\t');
  return cols.some(c => {
    const t = c.trim();
    return t !== '' && !/^\d+$/.test(t) && !/^\d{2}\/\d{2}\/\d{4}/.test(t);
  });
}

function acharIndiceColuna(header, nomes) {
  const h = header.map(c => normalizarTexto(c));
  for (let i = 0; i < h.length; i++) {
    for (const nome of nomes) {
      if (h[i] === nome || h[i].includes(nome)) return i;
    }
  }
  return -1;
}

function parseVeiculosGaragem(texto) {
  const linhas = String(texto || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(l => l.replace(/\s+$/, ''))
    .filter(l => l.trim());

  if (!linhas.length) return [];

  let idxVeiculo = 0;
  let idxLocalizacao = 3;
  let inicio = 0;

  if (temCabecalho(linhas[0])) {
    const header = linhas[0].split('\t');
    const iV = acharIndiceColuna(header, ['agrupamento']);
    const iL = acharIndiceColuna(header, ['localiza']);
    if (iV !== -1) idxVeiculo = iV;
    if (iL !== -1) idxLocalizacao = iL;
    inicio = 1;
  }

  const veiculos = [];
  for (let i = inicio; i < linhas.length; i++) {
    const cols = linhas[i].split('\t');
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

function parseChamadosGaragem(texto) {
  const linhas = String(texto || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(l => l.replace(/\s+$/, ''))
    .filter(l => l.trim());

  if (!linhas.length) return [];

  // Defaults (fallback posicional caso o cabeçalho não venha)
  let idxData = 0;
  let idxVeiculo = 1;
  let idxOS = 2;
  let idxEquip = 4;
  let idxCodDesc = 5;
  let idxDesc = 6;
  let idxSituacao = 20;
  let idxStatus = 19;
  let idxDataResol = 17;
  let idxDias = 18;
  let inicio = 0;

  if (temCabecalho(linhas[0])) {
    const header = linhas[0].split('\t');
    const map = {
      data: acharIndiceColuna(header, ['data']),
      veiculo: acharIndiceColuna(header, ['veiculo']),
      os: acharIndiceColuna(header, ['o. s', 'o.s', 'ordem']),
      equip: acharIndiceColuna(header, ['equipamento']),
      codDesc: acharIndiceColuna(header, ['cod. descri', 'cod descri']),
      desc: acharIndiceColuna(header, ['descricao']),
      situacao: acharIndiceColuna(header, ['situa']),
      status: acharIndiceColuna(header, ['status']),
      dataResol: acharIndiceColuna(header, ['data resolu']),
      dias: acharIndiceColuna(header, ['dias'])
    };
    if (map.data !== -1) idxData = map.data;
    if (map.veiculo !== -1) idxVeiculo = map.veiculo;
    if (map.os !== -1) idxOS = map.os;
    if (map.equip !== -1) idxEquip = map.equip;
    if (map.codDesc !== -1) idxCodDesc = map.codDesc;
    if (map.desc !== -1) idxDesc = map.desc;
    else idxDesc = idxCodDesc + 1;
    if (map.situacao !== -1) idxSituacao = map.situacao;
    if (map.status !== -1) idxStatus = map.status;
    if (map.dataResol !== -1) idxDataResol = map.dataResol;
    if (map.dias !== -1) idxDias = map.dias;
    inicio = 1;
  }

  const chamados = [];
  for (let i = inicio; i < linhas.length; i++) {
    const cols = linhas[i].split('\t');
    const veiculo = String(cols[idxVeiculo] || '').replace(/\D/g, '');
    if (!veiculo) continue;

    chamados.push({
      data: String(cols[idxData] || '').trim(),
      veiculo,
      os: String(cols[idxOS] || '').trim(),
      equipamento: String(cols[idxEquip] || '').trim(),
      codDescricao: String(cols[idxCodDesc] || '').trim(),
      descricao: String(cols[idxDesc] || '').trim(),
      situacao: String(cols[idxSituacao] || '').trim(),
      status: String(cols[idxStatus] || '').trim(),
      dataResolucao: String(cols[idxDataResol] || '').trim(),
      dias: String(cols[idxDias] || '').trim()
    });
  }
  return chamados;
}

function isChamadoAberto(chamado) {
  const sit = normalizarTexto(chamado.situacao);
  const status = normalizarTexto(chamado.status);
  const dataResol = String(chamado.dataResolucao || '').trim();

  if (dataResol) return false;
  if (sit.includes('abert') || status.includes('pendente')) return true;
  return true;
}

function isChamadoCamera(chamado) {
  const eq = normalizarTexto(chamado.equipamento);
  return eq.includes('camera');
}

function processarGaragem() {
  const textoVeic = document.getElementById('garagem-veiculos')?.value || '';
  const textoCham = document.getElementById('garagem-chamados')?.value || '';

  const veiculos = parseVeiculosGaragem(textoVeic);
  const chamados = parseChamadosGaragem(textoCham);

  const veiculosPE = veiculos.filter(v => isLocalizacaoPE(v.localizacao));
  const numerosPE = new Set(veiculosPE.map(v => v.veiculo));

  const chamadosPE = chamados.filter(c =>
    numerosPE.has(c.veiculo) &&
    isChamadoCamera(c) &&
    isChamadoAberto(c)
  );

  window._garagemUltimoResultado = {
    totalGaragem: veiculos.length,
    totalGaragemPE: veiculosPE.length,
    totalChamados: chamados.length,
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
        <p>Veículos em PE com chamado de câmera em aberto</p>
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
        <span style="font-size:0.8rem;opacity:0.75">em PE + câmera + aberto</span>
      </div>
    </div>
  `;
  box.appendChild(resumo);

  if (!resultado.chamadosPE.length) {
    const vazio = document.createElement('div');
    vazio.className = 'input-card';
    vazio.innerHTML = '<p style="text-align:center;padding:22px;opacity:0.7">Nenhum veículo em PE com chamado de câmera em aberto.</p>';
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
          <th>Cód.</th>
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
            <td>${escapeHtml(c.codDescricao)}</td>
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
  doc.text('Garagem PE — Chamados de câmera em aberto', 14, 15);
  doc.setFontSize(10);
  doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')}`, 14, 22);

  const body = resultado.chamadosPE.map(c => [
    c.veiculo,
    c.os || 'S/N',
    c.equipamento,
    c.codDescricao,
    c.descricao,
    c.dias || 'Em aberto'
  ]);

  doc.autoTable({
    startY: 28,
    head: [['Veículo', 'O.S.', 'Equipamento', 'Cód.', 'Descrição', 'Tempo até resolução']],
    body,
    styles: { fontSize: 8, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [59, 130, 246], textColor: 255 },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 24 },
      2: { cellWidth: 26 },
      3: { cellWidth: 14 },
      4: { cellWidth: 'auto' },
      5: { cellWidth: 32 }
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
