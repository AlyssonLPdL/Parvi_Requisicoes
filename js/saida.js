
'use strict';

/*
 * Downloads do processamento.
 * As copys só são geradas depois da confirmação no checklist/OCR.
 */

/* ===================== MENSAGENS DAS COPYS ===================== */

function getSaudacao() {
  const hora = new Date().getHours();

  if (hora >= 5 && hora < 12) return 'Bom dia';
  if (hora >= 12 && hora < 18) return 'Boa tarde';

  return 'Boa noite';
}

function nomeEquipamento(tipo) {
  if (String(tipo).toLowerCase() === 'gps') return 'GPS inoperante';
  if (String(tipo).toLowerCase() === 'dvr') return 'DVR inoperante';

  return 'Equipamento inoperante';
}

const MSG_BASE = tipo =>
  `${getSaudacao()}! Preciso saber, por gentileza, se os veículos abaixo estão rodando, retidos, vendidos ou desmobilizados. Se possível, preciso dessa informação ainda hoje — se não der, fico disponível até às 06:00 de amanhã. Cada veículo está com o ${nomeEquipamento(tipo)}. Basta copiar esta mensagem e responder ao lado de cada um.`;


/* ===================== AGRUPAMENTO POR FILIAL ===================== */

function agruparPorFilial(resultados) {
  const mapa = Object.create(null);

  for (const r of resultados) {
    // Somente veículos aprovados e com status Abrir
    if (!r.aprovado) continue;
    if (r.status !== 'Abrir') continue;

    const filial = String(r.filial || 'Sem filial').trim();

    if (!mapa[filial]) {
      mapa[filial] = [];
    }

    mapa[filial].push(r);
  }

  const saida = [];

  // Mantém a ordem de filiais configurada no sistema
  const ordemBase =
    typeof ORDEM_FILIAIS !== 'undefined' &&
    Array.isArray(ORDEM_FILIAIS)
      ? ORDEM_FILIAIS
      : [];

  // Acrescenta eventuais filiais não cadastradas na ordem padrão
  const ordemFinal = [
    ...ordemBase,
    ...Object.keys(mapa)
      .filter(f => !ordemBase.includes(f))
      .sort()
  ];

  for (const filial of ordemFinal) {
    if (mapa[filial] && mapa[filial].length) {

      // Ordena pelo tempo de funcionamento/inatividade
      const veiculosOrdenados = mapa[filial].sort(
        (a, b) => (Number(a.horas) || 0) - (Number(b.horas) || 0)
      );

      saida.push({
        filial,
        veiculos: veiculosOrdenados
      });
    }
  }

  return saida;
}


/* ===================== TEXTO DA COPY ===================== */

function textoCopy(grupo, tipo) {
  let t = MSG_BASE(tipo) + '\n\n';

  t += '🔧 ' + nomeEquipamento(tipo) + '\n\n';

  // Bloco monoespaçado para facilitar o preenchimento no WhatsApp
  t += '```\n';

  for (const v of grupo.veiculos) {
    const veic = String(v.veiculo || '').padEnd(12, ' ');
    const tempo = String(v.tempoFormatado || '').padEnd(17, ' ');

    t += `${veic}${tempo}Situação:\n`;
  }

  t += '```';

  return t;
}


/* ===================== COPIAR TEXTO ===================== */

async function copiarTexto(texto) {
  // Tenta utilizar a API moderna do navegador
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch (e) {
      console.warn('Clipboard API indisponível. Tentando alternativa.', e);
    }
  }

  // Alternativa para navegadores sem suporte à Clipboard API
  const ta = document.createElement('textarea');

  ta.value = texto;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';

  document.body.appendChild(ta);
  ta.select();

  let sucesso = false;

  try {
    sucesso = document.execCommand('copy');
  } catch (e) {
    console.error('Erro ao copiar texto:', e);
  }

  document.body.removeChild(ta);

  if (!sucesso) {
    throw new Error('Não foi possível copiar o texto.');
  }

  return true;
}


/* ===================== RENDERIZAR COPYS ===================== */

function renderCopys(container, resultados, tipo) {
  const grupos = agruparPorFilial(resultados);

  const card = el('div', { class: 'card' });

  card.appendChild(el('h2', {
    text: 'Copys por filial — ' +
      nomeEquipamento(tipo) +
      ' (status "Abrir")'
  }));

  if (!grupos.length) {
    card.appendChild(el('div', {
      class: 'vazio',
      text: 'Nenhum veículo com status "Abrir" para gerar copy.'
    }));

    container.appendChild(card);
    return;
  }

  for (const g of grupos) {
    const bloco = el('div', { class: 'copy-bloco' });

    const header = el('div', { class: 'copy-header' });

    header.appendChild(el('span', {
      class: 'copy-filial',
      text: g.filial + ' (' + g.veiculos.length + ')'
    }));

    const btn = el('button', {
      class: 'btn btn-pequeno',
      text: 'Copiar',

      onclick: async () => {
        try {
          const txt = textoCopy(g, tipo);

          btn.disabled = true;
          btn.textContent = 'Copiando...';

          await copiarTexto(txt);

          btn.textContent = 'Copiado!';

          setTimeout(() => {
            btn.textContent = 'Copiar';
            btn.disabled = false;
          }, 1500);

        } catch (e) {
          console.error('Erro ao copiar:', e);

          btn.textContent = 'Erro ao copiar';

          setTimeout(() => {
            btn.textContent = 'Copiar';
            btn.disabled = false;
          }, 2000);
        }
      }
    });

    header.appendChild(btn);
    bloco.appendChild(header);

    const pre = el('pre', { class: 'copy-preview' });

    pre.textContent = textoCopy(g, tipo);

    bloco.appendChild(pre);
    card.appendChild(bloco);
  }

  container.appendChild(card);
}


/* ===================== DOWNLOADS ===================== */

function baixarArquivo(nome, conteudo, mime) {
  const blob = new Blob([conteudo], {
    type: mime || 'text/plain;charset=utf-8'
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');

  a.href = url;
  a.download = nome;

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  setTimeout(() => URL.revokeObjectURL(url), 200);
}


/* ===================== GERAR TSV ===================== */

function gerarTSV(resultados) {
  const linhas = [
    ['Veiculo', 'Filial', 'Tempo', 'Status'].join('\t')
  ];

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


/* ===================== GERAR CSV ===================== */

function csvCell(v) {
  const s = String(v == null ? '' : v);

  if (/[",\n\r]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }

  return s;
}

function gerarCSV(resultados) {
  const cols = [
    'Veiculo',
    'VeiculoOriginal',
    'Filial',
    'TempoOriginal',
    'TempoHoras',
    'TempoFormatado',
    'Status',
    'Resultado',
    'Etapa',
    'Motivo'
  ];

  const linhas = [
    cols.map(csvCell).join(',')
  ];

  for (const r of resultados) {
    linhas.push([
      r.veiculo,
      r.veiculoOriginal || '',
      r.filial || '',
      r.tempoTexto || '',
      r.horas != null && !isNaN(r.horas)
        ? r.horas.toFixed(2)
        : '',
      r.tempoFormatado || '',
      r.status || '',
      r.aprovado ? 'Aprovado' : 'Removido',
      r.etapa || '',
      r.motivo || ''
    ].map(csvCell).join(','));
  }

  return linhas.join('\n');
}


/* ===================== RENDERIZAR DOWNLOADS ===================== */

function renderDownloads(container, resultados, tipo) {
  const card = el('div', { class: 'card' });

  card.appendChild(el('h2', {
    text: 'Downloads'
  }));

  const wrap = el('div', { class: 'downloads' });

  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, '-')
    .slice(0, 19);

  // Download TSV
  wrap.appendChild(el('button', {
    class: 'btn',
    text: 'Baixar resultado (TSV)',

    onclick: () => baixarArquivo(
      'resultado_' + tipo + '_' + stamp + '.tsv',
      gerarTSV(resultados),
      'text/tab-separated-values;charset=utf-8'
    )
  }));

  // Download CSV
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

  // Gera as copys por filial após a etapa de confirmação
  renderCopys(container, resultados, tipo);
}
