'use strict';

/* ===================== GARAGEM PE ===================== */

function normalizarTexto(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function normalizarVeiculo(v) {
  return String(v || '').replace(/\D/g, '').replace(/^0+/, '');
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

function pareceCabecalho(cols) {
  const first = String(cols[0] || '').trim();
  if (/^\d+$/.test(first)) return false;
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}/.test(first)) return false;
  return /[a-zA-ZÀ-ÿ]/.test(first);
}

function acharIndiceColuna(header, nomes, opcoes = {}) {
  const h = header.map(c => normalizarTexto(c).trim());
  const excluir = (opcoes.excluir || []).map(normalizarTexto);

  for (const nome of nomes) {
    const n = normalizarTexto(nome);
    for (let i = 0; i < h.length; i++) {
      if (h[i] === n) return i;
    }
  }
  for (const nome of nomes) {
    const n = normalizarTexto(nome);
    for (let i = 0; i < h.length; i++) {
      if (h[i].includes(n) && !excluir.some(e => h[i].includes(e))) return i;
    }
  }
  return -1;
}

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

/* ===================== LISTA MANUAL DE VEÍCULOS ===================== */

function parseListaVeiculos(texto) {
  const tokens = String(texto || '')
    .split(/[^\d]+/)
    .map(normalizarVeiculo)
    .filter(t => t.length >= 4 && t.length <= 7);
  return [...new Set(tokens)];
}

/* ===================== CHAMADOS ===================== */

function parseChamadosGaragem(texto) {
  let rows = parseTSV(texto);
  if (!rows.length) return [];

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
    const veiculo = normalizarVeiculo(cols[idxVeiculo]);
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

function isChamadoAberto(chamado) {
  const situacao = normalizarTexto(chamado.situacao).trim();
  const status   = normalizarTexto(chamado.status).trim();
  const dataResol = String(chamado.dataResolucao || '').trim();

  if (dataResol) return false;

  const fechadoTokens = ['fechad', 'conclu', 'cancel', 'resolv', 'finaliz', 'encerrad'];
  if (fechadoTokens.some(t => situacao.includes(t))) return false;
  if (fechadoTokens.some(t => status.includes(t)))   return false;

  if (status === 'ok' && !situacao.includes('abert') && !situacao.includes('pendente')) {
    return false;
  }

  return true;
}

/* ===================== AGRUPAMENTO ===================== */

function agruparPorProblema(chamados) {
  const mapa = new Map();
  for (const c of chamados) {
    const chave = (c.descricao || 'SEM DESCRIÇÃO').trim() || 'SEM DESCRIÇÃO';
    if (!mapa.has(chave)) mapa.set(chave, []);
    mapa.get(chave).push(c);
  }
  return [...mapa.entries()]
    .sort((a, b) => {
      if (b[1].length !== a[1].length) return b[1].length - a[1].length;
      return a[0].localeCompare(b[0], 'pt-BR');
    })
    .map(([problema, lista]) => ({ problema, chamados: lista }));
}

/* ===================== PROCESSAMENTO ===================== */

function processarGaragem() {
  const textoVeic = document.getElementById('garagem-veiculos')?.value || '';
  const textoCham = document.getElementById('garagem-chamados')?.value || '';

  const listaVeiculos = parseListaVeiculos(textoVeic);
  const chamados = parseChamadosGaragem(textoCham);

  const setVeiculos = new Set(listaVeiculos);

  const chamadosAbertos = chamados.filter(c =>
    setVeiculos.has(c.veiculo) &&
    isChamadoAberto(c)
  );

  // Atribui ID único a cada item (para o controle de seleção)
  chamadosAbertos.forEach((c, i) => { c._id = `item-${i}`; });

  window._garagemUltimoResultado = {
    totalLista: listaVeiculos.length,
    totalChamados: chamados.length,
    chamadosAbertos,
    selecionados: new Set(chamadosAbertos.map(c => c._id))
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

/* ===================== SELEÇÃO ===================== */

function toggleItemGaragem(id, checked) {
  const r = window._garagemUltimoResultado;
  if (!r) return;
  if (checked) r.selecionados.add(id);
  else r.selecionados.delete(id);
  atualizarSelecaoGaragem();
}

function toggleGrupoGaragem(problema, checked) {
  const r = window._garagemUltimoResultado;
  if (!r) return;

  const itens = r.chamadosAbertos.filter(c => c.descricao === problema);
  itens.forEach(c => {
    if (checked) r.selecionados.add(c._id);
    else r.selecionados.delete(c._id);
  });

  // Sincroniza checkboxes dos itens desse grupo no DOM
  document.querySelectorAll('#result-garagem input[data-id]').forEach(input => {
    if (input.dataset.grupo === problema) input.checked = checked;
  });

  atualizarSelecaoGaragem();
}

function selecionarTodosGaragem(checked) {
  const r = window._garagemUltimoResultado;
  if (!r) return;

  r.selecionados = checked
    ? new Set(r.chamadosAbertos.map(c => c._id))
    : new Set();

  document.querySelectorAll('#result-garagem input[type="checkbox"]').forEach(input => {
    input.checked = checked;
    input.indeterminate = false;
  });

  atualizarSelecaoGaragem();
}

function atualizarSelecaoGaragem() {
  const r = window._garagemUltimoResultado;
  if (!r) return;

  const contador = document.getElementById('garagem-contador');
  if (contador) {
    contador.textContent = `${r.selecionados.size} de ${r.chamadosAbertos.length} selecionado(s)`;
  }

  // Atualiza estado (checked / indeterminate) dos checkboxes de grupo
  document.querySelectorAll('#result-garagem input[data-grupo]:not([data-id])').forEach(gc => {
    const problema = gc.dataset.grupo;
    const itens = r.chamadosAbertos.filter(c => c.descricao === problema);
    const marcados = itens.filter(c => r.selecionados.has(c._id)).length;

    gc.checked = marcados === itens.length && itens.length > 0;
    gc.indeterminate = marcados > 0 && marcados < itens.length;
  });
}

/* ===================== RENDER ===================== */

function renderResultadoGaragem(resultado) {
  const box = document.getElementById('result-garagem');
  if (!box) return;
  box.innerHTML = '';

  /* Resumo */
  const resumo = document.createElement('div');
  resumo.className = 'input-card';
  resumo.innerHTML = `
    <div class="input-head">
      <span class="step">Σ</span>
      <div class="input-titles">
        <h2>Resumo</h2>
        <p>Veículos da lista que possuem chamado em aberto</p>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:14px">
      <div style="padding:14px;border-radius:10px;background:rgba(59,130,246,0.10);border:1px solid rgba(59,130,246,0.25)">
        <strong style="display:block;font-size:1.6rem">${resultado.totalLista}</strong>
        <span style="font-size:0.8rem;opacity:0.75">veículos na lista</span>
      </div>
      <div style="padding:14px;border-radius:10px;background:rgba(59,130,246,0.10);border:1px solid rgba(59,130,246,0.25)">
        <strong style="display:block;font-size:1.6rem">${resultado.totalChamados}</strong>
        <span style="font-size:0.8rem;opacity:0.75">chamados lidos</span>
      </div>
      <div style="padding:14px;border-radius:10px;background:rgba(34,197,94,0.14);border:1px solid rgba(34,197,94,0.35)">
        <strong style="display:block;font-size:1.6rem">${resultado.chamadosAbertos.length}</strong>
        <span style="font-size:0.8rem;opacity:0.75">com chamado aberto</span>
      </div>
    </div>
  `;
  box.appendChild(resumo);

  if (!resultado.chamadosAbertos.length) {
    const vazio = document.createElement('div');
    vazio.className = 'input-card';
    vazio.innerHTML = '<p style="text-align:center;padding:22px;opacity:0.7">Nenhum veículo da lista possui chamado em aberto.</p>';
    box.appendChild(vazio);
    return;
  }

  /* Card de resultado com seleção */
  const card = document.createElement('div');
  card.className = 'input-card';

  const toolbar = document.createElement('div');
  toolbar.className = 'card-toolbar';
  toolbar.innerHTML = `
    <div class="input-head">
      <span class="step">▦</span>
      <div class="input-titles">
        <h2>Resultado</h2>
        <p id="garagem-contador">${resultado.selecionados.size} de ${resultado.chamadosAbertos.length} selecionado(s)</p>
      </div>
    </div>
  `;

  const acoes = document.createElement('div');
  acoes.style.display = 'flex';
  acoes.style.gap = '8px';
  acoes.style.flexWrap = 'wrap';

  const btnTodos = document.createElement('button');
  btnTodos.className = 'btn btn-pequeno';
  btnTodos.textContent = 'Selecionar todos';
  btnTodos.onclick = () => selecionarTodosGaragem(true);

  const btnNenhum = document.createElement('button');
  btnNenhum.className = 'btn btn-pequeno';
  btnNenhum.textContent = 'Nenhum';
  btnNenhum.onclick = () => selecionarTodosGaragem(false);

  const btnPdf = document.createElement('button');
  btnPdf.className = 'btn btn-primario';
  btnPdf.textContent = 'Baixar PDF';
  btnPdf.onclick = baixarPDFGaragem;

  acoes.appendChild(btnTodos);
  acoes.appendChild(btnNenhum);
  acoes.appendChild(btnPdf);
  toolbar.appendChild(acoes);
  card.appendChild(toolbar);

  /* Grupos */
  const grupos = agruparPorProblema(resultado.chamadosAbertos);
  const gruposContainer = document.createElement('div');
  gruposContainer.style.display = 'flex';
  gruposContainer.style.flexDirection = 'column';
  gruposContainer.style.gap = '12px';
  gruposContainer.style.marginTop = '14px';

  grupos.forEach(grupo => {
    const grupoEl = document.createElement('div');
    grupoEl.style.borderRadius = '10px';
    grupoEl.style.background = 'rgba(59,130,246,0.06)';
    grupoEl.style.border = '1px solid rgba(59,130,246,0.18)';
    grupoEl.style.overflow = 'hidden';

    /* Header do grupo */
    const grupoHeader = document.createElement('label');
    grupoHeader.style.display = 'flex';
    grupoHeader.style.alignItems = 'center';
    grupoHeader.style.gap = '10px';
    grupoHeader.style.padding = '10px 14px';
    grupoHeader.style.background = 'rgba(59,130,246,0.10)';
    grupoHeader.style.cursor = 'pointer';
    grupoHeader.style.fontWeight = '600';
    grupoHeader.style.color = '#93c5fd';

    const grupoCheck = document.createElement('input');
    grupoCheck.type = 'checkbox';
    grupoCheck.dataset.grupo = grupo.problema;
    grupoCheck.checked = grupo.chamados.every(c => resultado.selecionados.has(c._id));
    grupoCheck.onchange = (e) => toggleGrupoGaragem(grupo.problema, e.target.checked);

    const grupoLabel = document.createElement('span');
    grupoLabel.textContent = grupo.problema;
    grupoLabel.style.flex = '1';

    const grupoCount = document.createElement('span');
    grupoCount.textContent = `${grupo.chamados.length} chamado(s)`;
    grupoCount.style.fontSize = '0.8rem';
    grupoCount.style.opacity = '0.75';
    grupoCount.style.fontWeight = '400';

    grupoHeader.appendChild(grupoCheck);
    grupoHeader.appendChild(grupoLabel);
    grupoHeader.appendChild(grupoCount);
    grupoEl.appendChild(grupoHeader);

    /* Tabela */
    const table = document.createElement('table');
    table.style.width = '100%';
    table.style.borderCollapse = 'collapse';
    table.style.fontSize = '0.9rem';
    table.innerHTML = `
      <thead>
        <tr style="background: rgba(255,255,255,0.03); font-size:0.75rem; text-transform:uppercase; letter-spacing:0.05em; opacity:0.85;">
          <th style="text-align:left; padding:8px 14px; width:36px;"></th>
          <th style="text-align:left; padding:8px;">Veículo</th>
          <th style="text-align:left; padding:8px;">O.S.</th>
          <th style="text-align:left; padding:8px;">Equipamento</th>
          <th style="text-align:left; padding:8px;">Tempo até resolução</th>
        </tr>
      </thead>
      <tbody>
        ${grupo.chamados.map(c => `
          <tr style="border-top: 1px solid rgba(255,255,255,0.06);">
            <td style="padding:8px 14px;">
              <input type="checkbox"
                     data-id="${c._id}"
                     data-grupo="${escapeHtml(grupo.problema)}"
                     ${resultado.selecionados.has(c._id) ? 'checked' : ''}>
            </td>
            <td style="padding:8px;">${escapeHtml(c.veiculo)}</td>
            <td style="padding:8px;">${escapeHtml(c.os || 'S/N')}</td>
            <td style="padding:8px;">${escapeHtml(c.equipamento)}</td>
            <td style="padding:8px;">${escapeHtml(c.dias || 'Em aberto')}</td>
          </tr>
        `).join('')}
      </tbody>
    `;

    table.querySelectorAll('input[data-id]').forEach(input => {
      input.addEventListener('change', (e) => {
        toggleItemGaragem(e.target.dataset.id, e.target.checked);
      });
    });

    grupoEl.appendChild(table);
    gruposContainer.appendChild(grupoEl);
  });

  card.appendChild(gruposContainer);
  box.appendChild(card);
}

/* ===================== PDF (SÓ SELECIONADOS) ===================== */

function baixarPDFGaragem() {
  const resultado = window._garagemUltimoResultado;
  if (!resultado || !resultado.chamadosAbertos.length) {
    alert('Nada para gerar PDF.');
    return;
  }

  const selecionados = resultado.chamadosAbertos
    .filter(c => resultado.selecionados.has(c._id));

  if (!selecionados.length) {
    alert('Nenhum chamado selecionado. Marque ao menos um item antes de gerar o PDF.');
    return;
  }

  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert('Biblioteca de PDF não carregada.');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  const grupos = agruparPorProblema(selecionados);

  /* Cabeçalho */
  doc.setFillColor(59, 130, 246);
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('Garagem PE — Chamados em aberto', 14, 12);
  doc.setFontSize(9);
  doc.text(
    `Gerado em ${new Date().toLocaleString('pt-BR')}  ·  ` +
    `${selecionados.length} chamado(s) selecionado(s) em ${grupos.length} grupo(s) de problema`,
    14, 18
  );
  doc.setTextColor(0, 0, 0);

  let y = 30;

  grupos.forEach((grupo, idx) => {
    if (y > 250) {
      doc.addPage();
      y = 20;
    }

    doc.setFillColor(240, 244, 248);
    doc.rect(14, y - 6, 269, 8, 'F');
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(30, 64, 175);
    doc.text(`${idx + 1}. ${grupo.problema}`, 17, y);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(0, 0, 0);

    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text(`${grupo.chamados.length} chamado(s)`, 280, y, { align: 'right' });
    doc.setTextColor(0, 0, 0);

    y += 6;

    doc.autoTable({
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Veículo', 'O.S.', 'Equipamento', 'Tempo até resolução']],
      body: grupo.chamados.map(c => [
        c.veiculo,
        c.os || 'S/N',
        c.equipamento,
        c.dias || 'Em aberto'
      ]),
      styles: {
        fontSize: 8.5,
        cellPadding: 2.5,
        overflow: 'linebreak',
        lineColor: [220, 226, 235],
        lineWidth: 0.2
      },
      headStyles: {
        fillColor: [59, 130, 246],
        textColor: 255,
        fontStyle: 'bold'
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 25 },
        1: { cellWidth: 30 },
        2: { cellWidth: 45 },
        3: { cellWidth: 'auto' }
      },
      theme: 'grid'
    });

    y = doc.lastAutoTable.finalY + 10;
  });

  /* Rodapé com paginação */
  const totalPaginas = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPaginas; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text(`Página ${p} de ${totalPaginas}`, 283, 205, { align: 'right' });
  }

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
