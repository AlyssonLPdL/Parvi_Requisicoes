'use strict';

/* Downloads do processamento. Os copys só são gerados depois da confirmação no checklist/OCR. */

/* ===================== DOWNLOADS ===================== */
function baixarArquivo(nome, conteudo, mime) {
  const blob = new Blob([conteudo], { type: mime || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 200);
}

function gerarTSV(resultados) {
  const linhas = [['Veiculo', 'Filial', 'Tempo', 'Status'].join('\t')];
  for (const r of resultados) {
    if (!r.aprovado) continue;
    linhas.push([
      r.veiculo,
      r.filial || '',
      r.tempoFormatado || '',
      r.status || ''
    ].join('\t'));
  }
  return linhas.join('\n');
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function gerarCSV(resultados) {
  const cols = ['Veiculo', 'VeiculoOriginal', 'Filial', 'TempoOriginal',
                'TempoHoras', 'TempoFormatado', 'Status', 'Resultado', 'Etapa', 'Motivo'];
  const linhas = [cols.map(csvCell).join(',')];

  for (const r of resultados) {
    linhas.push([
      r.veiculo,
      r.veiculoOriginal || '',
      r.filial || '',
      r.tempoTexto || '',
      r.horas != null && !isNaN(r.horas) ? r.horas.toFixed(2) : '',
      r.tempoFormatado || '',
      r.status || '',
      r.aprovado ? 'Aprovado' : 'Removido',
      r.etapa || '',
      r.motivo || ''
    ].map(csvCell).join(','));
  }
  return linhas.join('\n');
}

function renderDownloads(container, resultados, tipo) {
  const card = el('div', { class: 'card' });
  card.appendChild(el('h2', { text: 'Downloads' }));

  const wrap = el('div', { class: 'downloads' });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  wrap.appendChild(el('button', {
    class: 'btn',
    text: 'Baixar resultado (TSV)',
    onclick: () => baixarArquivo(
      'resultado_' + tipo + '_' + stamp + '.tsv',
      gerarTSV(resultados),
      'text/tab-separated-values;charset=utf-8'
    )
  }));

  wrap.appendChild(el('button', {
    class: 'btn',
    text: 'Baixar relatório completo (CSV)',
    onclick: () => baixarArquivo(
      'relatorio_' + tipo + '_' + stamp + '.csv',
      gerarCSV(resultados),
      'text/csv;charset=utf-8'
    )
  }));

  card.appendChild(wrap);
  container.appendChild(card);
}
