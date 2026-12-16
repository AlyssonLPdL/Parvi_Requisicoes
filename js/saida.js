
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


function copiarTexto(texto) {
  return new Promise((resolve, reject) => {
    // Método principal
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(texto)
        .then(() => resolve(true))
        .catch(() => copiarAlternativo(texto, resolve, reject));
    } else {
      copiarAlternativo(texto, resolve, reject);
    }
  });
}

function copiarAlternativo(texto, resolve, reject) {
  const ta = document.createElement('textarea');

  ta.value = texto;
  ta.readOnly = true;

  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  ta.style.top = '0';
  ta.style.opacity = '0';

  document.body.appendChild(ta);

  ta.focus();
  ta.select();
  ta.setSelectionRange(0, ta.value.length);

  try {
    const sucesso = document.execCommand('copy');

    document.body.removeChild(ta);

    if (sucesso) {
      resolve(true);
    } else {
      reject(new Error('Falha ao copiar.'));
    }
  } catch (e) {
    document.body.removeChild(ta);
    reject(e);
  }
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

    // Cria botão sem depender do onclick do el()
    const btn = el('button', {
      class: 'btn btn-pequeno',
      text: '📋 Copiar'
    });

    btn.type = 'button';

    btn.addEventListener('click', async function () {
      const texto = textoCopy(g, tipo);

      try {
        btn.disabled = true;
        btn.textContent = 'Copiando...';

        await copiarTexto(texto);

        btn.textContent = '✓ Copiado!';

      } catch (erro) {
        console.error('Erro ao copiar:', erro);

        btn.textContent = 'Erro ao copiar';

      } finally {
        setTimeout(() => {
          btn.textContent = '📋 Copiar';
          btn.disabled = false;
        }, 1800);
      }
    });

    header.appendChild(btn);
    bloco.appendChild(header);

    const pre = el('pre', {
      class: 'copy-preview'
    });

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
