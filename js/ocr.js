'use strict';

const TIPOS_SERVICO = [
  // ================= AJUSTES =================
  {
    assunto: /\bAJUSTE\s+(?:DE\s+)?CAMERA\s+(?:DE\s+)?FADIGA\b/i,
    codigo: '1',
    camera: 'CAMERA FADIGA',
    tipoServico: 'AJUSTE CÂMERA FADIGA',
    equipamento: 'Camera'
  },
  {
    assunto: /\bAJUSTE\s+(?:DE\s+)?CAMERA\s+(?:DE\s+)?COLISAO\b/i,
    codigo: '2',
    camera: 'CAMERA COLISÃO',
    tipoServico: 'AJUSTE CÂMERA COLISÃO',
    equipamento: 'Camera'
  },
  {
    assunto: /\bAJUSTE\s+(?:DE\s+)?CAMERA\s+AUXILIAR\b/i,
    codigo: '3',
    camera: 'CAMERA AUXILIAR',
    tipoServico: 'AJUSTE CÂMERA AUXILIAR',
    equipamento: 'Camera'
  },

  // ================= MANUTENÇÕES =================
  {
    assunto: /\bMANUTENCAO\s+(?:DE\s+)?CAMERA\s+(?:DE\s+)?FADIGA\b/i,
    codigo: '4',
    camera: 'CAMERA FADIGA',
    tipoServico: 'MANUTENÇÃO CÂMERA FADIGA',
    equipamento: 'Camera'
  },
  {
    assunto: /\bMANUTENCAO\s+(?:DE\s+)?CAMERA\s+(?:DE\s+)?COLISAO\b/i,
    codigo: '5',
    camera: 'CAMERA COLISÃO',
    tipoServico: 'MANUTENÇÃO CÂMERA COLISÃO',
    equipamento: 'Camera'
  },
  {
    assunto: /\bMANUTENCAO\s+(?:DE\s+)?CAMERA\s+AUXILIAR\b/i,
    codigo: '6',
    camera: 'CAMERA AUXILIAR',
    tipoServico: 'MANUTENÇÃO CÂMERA AUXILIAR',
    equipamento: 'Camera'
  },
  {
  assunto: /\bMANUTENCAO\s+(?:DE\s+)?DVR\b/i,
  codigo: '20',
  camera: 'CAMERA',
  tipoServico: 'MANUTENÇÃO DVR',
  equipamento: 'Camera'
  },

  // ================= OUTROS =================
  {
    assunto: /\bDVR\s+INOPERANTE\b/i,
    codigo: '7',
    camera: 'CAMERA',
    tipoServico: 'DVR INOPERANTE',
    equipamento: 'Camera'
  },
  {
    assunto: /\bGPS\s+SEM\s+COMUNICACAO\b/i,
    codigo: '8',
    camera: 'TELEMETRIA',
    tipoServico: 'GPS SEM COMUNICAÇÃO',
    equipamento: 'Telemetria'
  },

  // ================= FALLBACK =================
  {
    assunto: /\bMANUTENCAO\s+(?:DE\s+)?CAMERA\b/i,
    codigo: '4',
    camera: 'CAMERA',
    tipoServico: 'MANUTENÇÃO CÂMERA',
    equipamento: 'Camera'
  },
  {
    assunto: /\bAJUSTE\s+(?:DE\s+)?CAMERA\b/i,
    codigo: '1',
    camera: 'CAMERA',
    tipoServico: 'AJUSTE CÂMERA',
    equipamento: 'Camera'
  }
];

let ocrProcessando = false;
let ocrFila = [];
let ocrFilaId = 0;
// Exibe apenas os chamados do print/batch atual (TSV e Copy por Filial).
// A Mensagem acumulada continua lendo do histórico persistente.
let chamadosImagemAtual = [];

document.addEventListener('DOMContentLoaded', () => {
  sincronizarChecklistMarcadosComOCR();

  const dropzone = document.getElementById('ocr-dropzone');
  const fileInput = document.getElementById('ocr-file-input');

  if (!dropzone) return;

  dropzone.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) processarImagensOCR(e.target.files);
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files.length) processarImagensOCR(e.dataTransfer.files);
  });

  document.addEventListener('paste', (e) => {
    const painelOcr = document.getElementById('painel-ocr');
    if (!painelOcr || painelOcr.hidden) return;

    // Não intercepta colagem normal dentro dos campos de resultado/configuração.
    const alvo = e.target;
    if (alvo && (alvo.matches?.('textarea, input, select') || alvo.isContentEditable)) return;

    const imagens = [...(e.clipboardData?.items || [])]
      .filter(item => item.type.indexOf('image') !== -1)
      .map(item => item.getAsFile())
      .filter(Boolean);
    if (imagens.length) {
      e.preventDefault();
      processarImagensOCR(imagens);
      return;
    }

    const texto = e.clipboardData?.getData('text') || '';
    if (texto.trim().length > 10) processarTextoPuro(texto);
  });
});

/* ===================== HISTÓRICO ===================== */

function getHistorico() {
  try {
    return JSON.parse(localStorage.getItem('historico_chamados_ocr') || '[]');
  } catch (e) {
    return [];
  }
}

function salvarHistorico(lista) {
  localStorage.setItem('historico_chamados_ocr', JSON.stringify(lista));
}

function ordenarChamadosPorOS(chamados) {
  return [...chamados].sort((a, b) => {
    const textoA = String(a.os || '').trim();
    const textoB = String(b.os || '').trim();
    const numeroA = /^\d{6}$/.test(textoA) ? Number(textoA) : Infinity;
    const numeroB = /^\d{6}$/.test(textoB) ? Number(textoB) : Infinity;

    if (numeroA !== numeroB) return numeroA - numeroB;
    return String(a.veiculo || '').localeCompare(String(b.veiculo || ''), 'pt-BR', { numeric: true });
  });
}

function removerDuplicadosPorIdentidade(chamados) {
  const vistos = new Set();

  return chamados.filter(c => {
    const chave = [
      String(c.data || ''),
      String(c.veiculo || ''),
      String(c.filial || ''),
      equipamentoDoChamado(c),
      String(c.tipoServico || ''),
      String(c.os || '')
    ].join('|');

    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

function adicionarAoHistorico(novosChamados) {
  let historico = getHistorico();
  let adicionou = false;

  // Um chamado lido de verdade, já com O.S., substitui o item provisório do checklist.
  const antes = historico.length;
  historico = historico.filter(c => !(c.origem === 'checklist' && novosChamados.some(novo =>
    String(novo.veiculo) === String(c.veiculo) &&
    String(novo.filial) === String(c.filial) &&
    String(novo.tipoServico) === String(c.tipoServico)
  )));
  if (historico.length !== antes) adicionou = true;

  for (const novo of novosChamados) {
    const chaveNovo = [novo.data, novo.veiculo, novo.filial, equipamentoDoChamado(novo), novo.tipoServico, novo.os || ''].join('|');
    
    // CORRIGIDO: usar equipamentoDoChamado(c) dos dois lados
    const jaExiste = historico.some(c =>
      [c.data, c.veiculo, c.filial, equipamentoDoChamado(c), c.tipoServico, c.os || ''].join('|') === chaveNovo
    );

    if (!jaExiste) {
      historico.push(novo);
      adicionou = true;
    }
  }

  if (adicionou) {
    salvarHistorico(ordenarChamadosPorOS(historico));
    sincronizarSaidasOCR();
  }
}

function limparHistoricoOCR() {
  if (confirm('Tem certeza que deseja limpar todo o histórico de chamados lidos? Os itens marcados no checklist serão desmarcados.')) {
    localStorage.removeItem('historico_chamados_ocr');
    chamadosImagemAtual = []; // também limpa o que está sendo exibido
    if (typeof getChecklist === 'function' && typeof salvarChecklistDB === 'function') {
      const lista = getChecklist().map(item => ({ ...item, checked: false }));
      salvarChecklistDB(lista);
      if (typeof renderChecklist === 'function') renderChecklist();
    }
    sincronizarSaidasOCR();
  }
}

function atualizarMensagemAcumulada() {
  const historico = ordenarChamadosPorOS(getHistorico());
  const txtMsg = document.getElementById('ocr-mensagem');
  if (!txtMsg) return;

  if (historico.length === 0) {
    txtMsg.value = '';
    return;
  }

  const dataAtual = new Date().toLocaleDateString('pt-BR');

  let mensagem = `Chamados abertos ${dataAtual}:\n\n`;

  for (const c of historico) {
    mensagem += `${c.data}\t${c.veiculo}\t${c.os || 'S/N'}\t${c.filial}\t${c.tipoServico}\n`;
  }

  const config = typeof carregarConfigOCR === 'function'
    ? carregarConfigOCR()
    : { nome: 'Alysson leite', turno: '18:00 às 06:00' };
  mensagem += `\nAtt: ${config.nome}, ${dataAtual}, ${config.turno}`;

  txtMsg.value = mensagem;
}


/* ===================== CHECKLIST -> EXCEL/MENSAGEM ===================== */

function chaveChecklistOCR(item) {
  return String(item.tipo || '') + '|' + String(item.veiculo || '');
}

function chamadoDoChecklist(item) {
  const gps = item.tipo === 'gps';
  return {
    data: new Date().toLocaleDateString('pt-BR'),
    veiculo: String(item.veiculo || ''),
    os: '',
    filial: item.filial || '',
    tipoServico: gps ? 'GPS SEM COMUNICAÇÃO' : 'DVR INOPERANTE',
    codigo: gps ? '8' : '7',
    origem: 'checklist',
    checklistKey: chaveChecklistOCR(item)
  };
}

/* ===================== EXIBIÇÃO (TSV / COPY POR FILIAL) ===================== */

/**
 * Monta a lista exibida em TSV e Copy por Filial.
 * - Usa apenas os chamados do print/batch atual (`chamadosImagemAtual`).
 * - Adiciona itens do checklist que NÃO estejam representados por um chamado
 *   "real" do print atual (para não duplicar).
 * A Mensagem acumulada NÃO usa esta função — ela lê do histórico completo.
 */
function obterChamadosParaExibicao() {
  const checklist = getHistorico().filter(c => c.origem === 'checklist');
  const lista = [...chamadosImagemAtual];

  for (const item of checklist) {
    const jaTemReal = lista.some(c =>
      String(c.veiculo) === String(item.veiculo) &&
      String(c.filial) === String(item.filial) &&
      String(c.tipoServico) === String(item.tipoServico)
    );
    if (!jaTemReal) lista.push(item);
  }

  return ordenarChamadosPorOS(lista);
}

function sincronizarSaidasOCR() {
  const chamadosExibicao = obterChamadosParaExibicao();
  const resultado = document.getElementById('ocr-resultado');
  const output = document.getElementById('ocr-output');

  if (output) output.value = chamadosExibicao.length ? gerarTSV(chamadosExibicao) : '';
  atualizarMensagemAcumulada();        // continua lendo o histórico persistente
  renderCopysFilial(chamadosExibicao); // apenas o print/batch atual
  if (resultado) resultado.classList.toggle('hidden', chamadosExibicao.length === 0);
}

function sincronizarChecklistComOCR(item, marcado) {
  if (!item) return;
  const chave = chaveChecklistOCR(item);
  let historico = getHistorico().filter(c =>
    !(c.origem === 'checklist' && c.checklistKey === chave)
  );

  if (marcado) {
    const novo = chamadoDoChecklist(item);
    const jaTemChamadoReal = historico.some(c =>
      c.origem !== 'checklist' &&
      String(c.veiculo) === novo.veiculo &&
      String(c.filial) === novo.filial &&
      String(c.tipoServico) === novo.tipoServico
    );
    if (!jaTemChamadoReal) historico.push(novo);
  }

  salvarHistorico(ordenarChamadosPorOS(historico));
  sincronizarSaidasOCR();
}

function removerChecklistDoOCR(item) {
  if (!item) return;
  const chave = chaveChecklistOCR(item);
  salvarHistorico(getHistorico().filter(c =>
    !(c.origem === 'checklist' && c.checklistKey === chave)
  ));
  sincronizarSaidasOCR();
}

function limparChecklistDoOCR() {
  salvarHistorico(getHistorico().filter(c => c.origem !== 'checklist'));
  sincronizarSaidasOCR();
}

function sincronizarChecklistMarcadosComOCR() {
  if (typeof getChecklist !== 'function') {
    sincronizarSaidasOCR();
    return;
  }
  const marcados = getChecklist().filter(item => item.checked);
  let historico = getHistorico().filter(c => c.origem !== 'checklist');
  marcados.forEach(item => {
    const novo = chamadoDoChecklist(item);
    const jaTemChamadoReal = historico.some(c =>
      String(c.veiculo) === novo.veiculo &&
      String(c.filial) === novo.filial &&
      String(c.tipoServico) === novo.tipoServico
    );
    if (!jaTemChamadoReal) historico.push(novo);
  });
  salvarHistorico(ordenarChamadosPorOS(historico));
  sincronizarSaidasOCR();
}

/* ===================== OCR REFORÇADO DO PROTOCOLO ===================== */

async function reconhecerProtocoloNoRecorte(img, dadosOCR, chamado) {

  const palavras = dadosOCR.words || [];
  const veiculo = String(chamado.veiculo);

  const palavraVeiculo = palavras.find(p =>
    String(p.text).replace(/\D/g, '') === veiculo
  );

  if (!palavraVeiculo) {
    console.warn('Veículo não localizado:', veiculo);
    return null;
  }

  const box = palavraVeiculo.bbox;

  const alturaTexto = Math.max(
    box.y1 - box.y0,
    img.height * 0.008
  );

  const margemSuperior = alturaTexto * 5;
  const margemInferior = alturaTexto * 5;

  const yInicial = Math.max(
    0,
    Math.floor(box.y0 - margemSuperior)
  );

  const yFinal = Math.min(
    img.height,
    Math.ceil(box.y1 + margemInferior)
  );

  const altura = yFinal - yInicial;

  const escala = 4;

  const canvas = document.createElement('canvas');

  canvas.width = img.width * escala;
  canvas.height = altura * escala;

  const ctx = canvas.getContext('2d', {
    willReadFrequently: true
  });

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.drawImage(
    img,
    0,
    yInicial,
    img.width,
    altura,
    0,
    0,
    canvas.width,
    canvas.height
  );

  const imagemCinza = ctx.getImageData(
    0, 0, canvas.width, canvas.height
  );

  const imagemContraste = ctx.createImageData(
    canvas.width,
    canvas.height
  );

  for (let i = 0; i < imagemCinza.data.length; i += 4) {

    const r = imagemCinza.data[i];
    const g = imagemCinza.data[i + 1];
    const b = imagemCinza.data[i + 2];

    const cinza = (
      r * 0.299 +
      g * 0.587 +
      b * 0.114
    );

    imagemCinza.data[i] = cinza;
    imagemCinza.data[i + 1] = cinza;
    imagemCinza.data[i + 2] = cinza;

    const contraste = cinza > 155 ? 255 : 0;

    imagemContraste.data[i] = contraste;
    imagemContraste.data[i + 1] = contraste;
    imagemContraste.data[i + 2] = contraste;
    imagemContraste.data[i + 3] = 255;
  }

  ctx.putImageData(imagemCinza, 0, 0);

  const baseCinza = canvas.toDataURL('image/png');

  ctx.putImageData(imagemContraste, 0, 0);

  const baseContraste = canvas.toDataURL('image/png');

  function extrairProtocolos(texto) {

    const normalizado = String(texto || '')
      .replace(/[OQ]/gi, '0')
      .replace(/[IL|]/g, '1');

    const encontrados = normalizado.match(
      /(?:\d[\s.]*){6}/g
    ) || [];

    return encontrados
      .map(n => n.replace(/\D/g, ''))
      .filter(n =>
        n.length === 6 &&
        n !== veiculo
      );
  }

  const resultados = [];

  const leitura1 = await Tesseract.recognize(
    baseCinza,
    'eng',
    {
      tessedit_char_whitelist: '0123456789#',
      tessedit_pageseg_mode: '11'
    }
  );

  resultados.push(...extrairProtocolos(leitura1.data.text));

  const leitura2 = await Tesseract.recognize(
    baseContraste,
    'eng',
    {
      tessedit_char_whitelist: '0123456789#',
      tessedit_pageseg_mode: '6'
    }
  );

  resultados.push(...extrairProtocolos(leitura2.data.text));

  const candidatos = [...new Set(resultados)];

  return candidatos.find(n => n.startsWith('10'))
    || candidatos[0]
    || null;
}

/* ===================== OCR E PROCESSAMENTO ===================== */

function processarTextoPuro(texto) {
  const statusEl = document.getElementById('ocr-status');
  const resultEl = document.getElementById('ocr-resultado');
  const outputEl = document.getElementById('ocr-output');

  statusEl.classList.remove('hidden');
  statusEl.className = 'status ocr-loading';
  statusEl.textContent = 'Formatando texto...';

  const chamados = extrairDados(texto);

  if (chamados.length > 0) {
    const chamadosOrdenados = ordenarChamadosPorOS(chamados);

    // Texto colado é um "novo print": reseta a exibição (TSV / Copy por Filial)
    chamadosImagemAtual = removerDuplicadosPorIdentidade(chamadosOrdenados);

    adicionarAoHistorico(chamadosOrdenados);
    sincronizarSaidasOCR();
    statusEl.classList.add('hidden');
  } else {
    statusEl.textContent = 'Texto colado não contém chamados válidos no formato esperado.';
    statusEl.style.color = 'var(--danger)';
  }
}

function renderFilaOCR() {
  const container = document.getElementById('ocr-fila');
  if (!container) return;
  container.innerHTML = '';
  container.classList.toggle('hidden', ocrFila.length === 0);
  if (!ocrFila.length) return;

  const titulo = document.createElement('div');
  titulo.className = 'ocr-fila-titulo';
  titulo.textContent = `Fila de imagens (${ocrFila.length})`;
  container.appendChild(titulo);

  ocrFila.forEach(item => {
    const linha = document.createElement('div');
    linha.className = 'ocr-fila-item';

    const img = document.createElement('img');
    img.src = item.preview;
    img.alt = '';
    linha.appendChild(img);

    const info = document.createElement('div');
    info.className = 'ocr-fila-info';
    const nome = document.createElement('strong');
    nome.textContent = item.file.name || 'Imagem colada';
    const estado = document.createElement('span');
    estado.textContent = {
      aguardando: 'Aguardando',
      processando: 'Processando...',
      concluido: 'Concluído',
      erro: 'Erro ao processar'
    }[item.estado] || item.estado;
    info.append(nome, estado);
    linha.appendChild(info);

    if (item.estado === 'aguardando' || item.estado === 'erro' || item.estado === 'concluido') {
      const btn = document.createElement('button');
      btn.className = 'btn btn-pequeno';
      btn.textContent = item.estado === 'aguardando' ? 'Remover' : 'Reprocessar';
      btn.onclick = () => {
        if (item.estado === 'aguardando') {
          URL.revokeObjectURL(item.preview);
          ocrFila = ocrFila.filter(x => x.id !== item.id);
          renderFilaOCR();
        } else {
          item.estado = 'aguardando';
          renderFilaOCR();
          processarFilaOCR();
        }
      };
      linha.appendChild(btn);
    }
    container.appendChild(linha);
  });
}

async function processarFilaOCR() {
  if (ocrProcessando) return;
  const proximo = ocrFila.find(item => item.estado === 'aguardando');
  if (!proximo) return;
  proximo.estado = 'processando';
  renderFilaOCR();
  const ok = await processarImagemOCR(proximo.file);
  proximo.estado = ok ? 'concluido' : 'erro';
  renderFilaOCR();
  processarFilaOCR();
}

function processarImagensOCR(files) {
  const imagens = [...files].filter(file => file && file.type.startsWith('image/'));
  if (!imagens.length) return;

  // Novo print/batch -> reseta o que é exibido em TSV e Copy por Filial.
  // (A Mensagem acumulada continua usando o histórico persistente.)
  chamadosImagemAtual = [];

  imagens.slice(0, 20).forEach(file => {
    ocrFila.push({
      id: ++ocrFilaId,
      file,
      preview: URL.createObjectURL(file),
      estado: 'aguardando'
    });
  });
  renderFilaOCR();
  processarFilaOCR();
}

function processarImagemOCR(file) {
  if (ocrProcessando || !file) return Promise.resolve(false);

  ocrProcessando = true;

  const statusEl = document.getElementById('ocr-status');
  const resultEl = document.getElementById('ocr-resultado');
  const outputEl = document.getElementById('ocr-output');

  if (!getHistorico().length) resultEl.classList.add('hidden');
  statusEl.classList.remove('hidden');
  statusEl.className = 'status ocr-loading';
  statusEl.style.color = '';
  statusEl.textContent = 'Preparando imagem...';

  return new Promise(resolve => {
    const img = new Image();
    const objectURL = URL.createObjectURL(file);

    img.onload = () => {
      iniciarTesseract(img, statusEl, resultEl, outputEl)
        .then(() => resolve(true))
        .catch(err => {
          console.error('Erro no processamento:', err);
          statusEl.textContent = 'Erro ao processar imagem.';
          statusEl.style.color = 'var(--danger)';
          resolve(false);
        })
        .finally(() => {
          ocrProcessando = false;
          URL.revokeObjectURL(objectURL);
        });
    };

    img.onerror = () => {
      ocrProcessando = false;
      URL.revokeObjectURL(objectURL);
      statusEl.textContent = 'Não foi possível abrir a imagem.';
      statusEl.style.color = 'var(--danger)';
      resolve(false);
    };

    img.src = objectURL;
  });
}

/* ===================== OCR EM DUAS ETAPAS ===================== */

async function iniciarTesseract(img, statusEl, resultEl, outputEl) {

  statusEl.textContent = 'Primeira leitura: identificando chamados...';

  const primeiraLeitura = await Tesseract.recognize(
    img,
    'por',
    {
      logger: m => {
        if (m.status === 'recognizing text') {
          statusEl.textContent =
            `Identificando chamados... ${Math.round(m.progress * 100)}%`;
        }
      }
    }
  );

  const texto = primeiraLeitura.data.text;
  const chamados = extrairDados(texto);

  if (chamados.length === 0) {
    statusEl.textContent =
      'Não foram encontrados chamados válidos na imagem.';
    statusEl.style.color = 'var(--danger)';
    return;
  }

  for (let i = 0; i < chamados.length; i++) {

    const chamado = chamados[i];

    statusEl.textContent =
      `Conferindo protocolo ${i + 1} de ${chamados.length}...`;

    try {

      const protocolo = await reconhecerProtocoloNoRecorte(
        img,
        primeiraLeitura.data,
        chamado
      );

      if (protocolo) {
        chamado.os = protocolo;
      }

    } catch (erro) {
      console.error(
        'Erro ao reconhecer protocolo:',
        chamado.veiculo,
        erro
      );
    }
  }

  const chamadosFinais = removerDuplicadosPorIdentidade(chamados);
  const chamadosOrdenados = ordenarChamadosPorOS(chamadosFinais);

  // Vai acumulando dentro do MESMO batch (drop de várias imagens de uma vez).
  // O reset acontece em processarImagensOCR/processarTextoPuro.
  chamadosImagemAtual = removerDuplicadosPorIdentidade([
    ...chamadosImagemAtual,
    ...chamadosOrdenados
  ]);

  adicionarAoHistorico(chamadosOrdenados);
  sincronizarSaidasOCR();
  statusEl.classList.add('hidden');
}

/* ===================== IDENTIFICAÇÃO DO PROTOCOLO ===================== */

function normalizarTextoOCR(texto) {
  return String(texto || '')
    // Remove acentos
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

    // Padroniza travessões
    .replace(/[‐‑‒–—]/g, '-')

    // Deixa tudo em maiúsculo
    .toUpperCase()

    // Variações de AJUSTE
    .replace(/\bAJUSTAR\b/g, 'AJUSTE')
    .replace(/\bAJUSTES\b/g, 'AJUSTE')
    .replace(/\bAJUSTAD[OA]S?\b/g, 'AJUSTE')

    // Variações de MANUTENÇÃO
    .replace(/\bMANUTENCOES\b/g, 'MANUTENCAO')

    // Variações de CÂMERA
    .replace(/\bCAMARAS?\b/g, 'CAMERA')
    .replace(/\bCAM\b/g, 'CAMERA')

    // Padroniza preposições
    .replace(/\bDA\b/g, 'DE')
    .replace(/\bDO\b/g, 'DE')

    // Remove pontuações desnecessárias
    .replace(/[,:;]+/g, ' ')

    // Remove espaços duplicados
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizarDigitosOCR(valor) {
  return String(valor || '')
    .toUpperCase()
    .replace(/[OQ]/g, '0')
    .replace(/[IL|]/g, '1')
    .replace(/\D/g, '');
}

function normalizarNumeroOS(valor) {
  const numero = normalizarDigitosOCR(valor);

  return /^\d{6}$/.test(numero) ? numero : null;
}

function localizarNumeroOS(linhas, indice, veiculo) {

  const indices = [];

  for (let distancia = 0; distancia <= 2; distancia++) {

    if (indice - distancia >= 0) {
      indices.push(indice - distancia);
    }

    if (distancia > 0 && indice + distancia < linhas.length) {
      indices.push(indice + distancia);
    }
  }

  for (const i of indices) {

    const linha = linhas[i];

    const encontrados = linha.matchAll(
      /#\s*([0-9OQIL|]{6})/gi
    );

    for (const encontrado of encontrados) {

      const numero = normalizarNumeroOS(encontrado[1]);

      if (numero && numero !== String(veiculo)) {
        return numero;
      }
    }
  }

  const textoJanela = indices
    .map(i => linhas[i])
    .join(' ');

  const rotulos = [
    /PROTOCOLO\D{0,15}([0-9OQIL|]{6})/i,
    /N[ÚU]MERO\s+DO\s+CHAMADO\D{0,15}([0-9OQIL|]{6})/i
  ];

  for (const regex of rotulos) {

    const resultado = textoJanela.match(regex);

    if (resultado) {

      const numero = normalizarNumeroOS(resultado[1]);

      if (numero && numero !== String(veiculo)) {
        return numero;
      }
    }
  }

  const candidatos = [];

  for (const i of indices) {

    const linha = linhas[i];

    if (
      i !== indice &&
      TIPOS_SERVICO.some(t => t.assunto.test(linha))
    ) {
      continue;
    }

    const encontrados = linha.match(
      /[0-9OQIL|]{6}/g
    ) || [];

    for (const encontrado of encontrados) {

      const numero = normalizarNumeroOS(encontrado);

      if (
        numero &&
        numero !== String(veiculo) &&
        !candidatos.includes(numero)
      ) {
        candidatos.push(numero);
      }
    }
  }

  return candidatos.find(numero => numero.startsWith('10'))
    || candidatos[0]
    || null;
}

/* ===================== EXTRAÇÃO E FORMATAÇÃO ===================== */

function extrairDados(textoBruto) {

  const linhas = String(textoBruto || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l);

  const chamados = [];

  let dataAtual = new Date().toLocaleDateString('pt-BR');

  for (let i = 0; i < linhas.length; i++) {

  const linhaOriginal = linhas[i];

  // Normaliza o texto antes da identificação
  const linha = normalizarTextoOCR(linhaOriginal);

  const matchData = linhaOriginal.match(/(\d{2}\/\d{2}\/\d{4})/);

  if (matchData) {
    dataAtual = matchData[1];
  }

  let tipoEncontrado = null;
  let matchVeiculo = null;

  for (const tipo of TIPOS_SERVICO) {

    const fullRegex = new RegExp(
      tipo.assunto.source +
      '\\s*[-:|]\\s*([0-9OQIL|](?:[\\s.]?[0-9OQIL|]){4,5})\\s*[-:|]\\s*([A-Z]{2,3})\\b',
      'i'
    );

    const resultado = linha.match(fullRegex);

    if (resultado) {

      const veiculoNormalizado = normalizarDigitosOCR(resultado[1]);

      if (/^\d{5,6}$/.test(veiculoNormalizado)) {

        tipoEncontrado = tipo;

        matchVeiculo = {
          veiculo: veiculoNormalizado,
          filial: resultado[2].toUpperCase()
        };

        break;
      }
    }
  }

  if (!tipoEncontrado || !matchVeiculo) continue;

  const veiculo = matchVeiculo.veiculo;
  const filial = matchVeiculo.filial;

  const osFinal = localizarNumeroOS(linhas, i, veiculo);

    chamados.push({
    data: dataAtual,
    veiculo,
    os: osFinal,
    filial,
    camera: tipoEncontrado.camera,
    codigo: tipoEncontrado.codigo,
    tipoServico: tipoEncontrado.tipoServico,
    equipamento: tipoEncontrado.equipamento
  });

  }

  return chamados;

}

function gerarTSV(chamados) {
  return ordenarChamadosPorOS(chamados).map(c =>
    `${c.data}\t${c.veiculo}\t${c.os || 'NÃO IDENTIFICADA'}\t${c.filial}\t${equipamentoDoChamado(c).toUpperCase()}\t${c.codigo}`
  ).join('\n');
}

/* ===================== NOVO CARD: COPY POR FILIAL ===================== */

function equipamentoDoChamado(c) {
  const tipo = c.tipoServico || '';
  if (tipo.includes('GPS'))       return 'Telemetria';
  if (/DVR/i.test(tipo))          return 'Camera';
  if (/C[ÂA]MERA/i.test(tipo))    return 'Camera';
  return 'Camera';
}

function renderCopysFilial(chamados) {
  const container = document.getElementById('ocr-copys-filial');
  if (!container) return;
  container.innerHTML = '';

  if (!chamados || chamados.length === 0) {
    container.innerHTML = '<div class="vazio">Nenhum chamado lido.</div>';
    return;
  }

  // Agrupa por filial
  const grupos = {};
  for (const c of chamados) {
    const f = c.filial || 'SEM FILIAL';
    if (!grupos[f]) grupos[f] = [];
    grupos[f].push(c);
  }

  // Ordena as filiais alfabeticamente
  const filiais = Object.keys(grupos).sort();

  for (const filial of filiais) {
    const div = document.createElement('div');
    const temOSDuvidosa = grupos[filial].some(c => !/^\d{6}$/.test(String(c.os || '')));
    div.className = 'copy-bloco' + (temOSDuvidosa ? ' copy-bloco-alerta' : '');

    const header = document.createElement('div');
    header.className = 'copy-header';

    const title = document.createElement('span');
    title.className = 'copy-filial';
    title.textContent = `Filial ${filial} (${grupos[filial].length})`;
    header.appendChild(title);

    const btn = document.createElement('button');
    btn.className = 'btn btn-pequeno';
    btn.textContent = 'Copiar';

    // Formata a string: Veiculo; O.S.; Filial; Problema; Equipamento
    const texto = grupos[filial].map(c => {
      const equipamento = equipamentoDoChamado(c);
      const problema    = c.tipoServico; // já vem com acento correto
      const os          = c.os || 'S/N';

      return `${c.veiculo}; ${os}; ${c.filial}; ${problema}; ${equipamento}`;
    }).join('\n');

    btn.onclick = () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texto).then(() => {
          btn.textContent = 'Copiado!';
          setTimeout(() => { btn.textContent = 'Copiar'; }, 1500);
        });
      } else {
        const ta = document.createElement('textarea');
        ta.value = texto;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        btn.textContent = 'Copiado!';
        setTimeout(() => { btn.textContent = 'Copiar'; }, 1500);
      }
    };
    if (temOSDuvidosa) {
      const alerta = document.createElement('span');
      alerta.className = 'copy-alerta';
      alerta.textContent = 'Conferir O.S.';
      header.appendChild(alerta);
    }
    header.appendChild(btn);
    div.appendChild(header);

    const pre = document.createElement('pre');
    pre.className = 'copy-preview';
    pre.textContent = texto;
    div.appendChild(pre);

    container.appendChild(div);
  }
}

/* ===================== UTILITÁRIOS ===================== */

function copiarTexto(idTextarea, event) {
  const textarea = document.getElementById(idTextarea);

  if (!textarea) {
    console.error('Campo não encontrado:', idTextarea);
    return;
  }

  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);

  let copiado = false;

  try {
    copiado = document.execCommand('copy');
  } catch (erro) {
    console.error('Erro ao copiar:', erro);
  }

  const btn = event?.currentTarget || event?.target;

  if (btn && copiado) {
    const textoOriginal = btn.textContent;
    btn.textContent = 'Copiado!';

    setTimeout(() => {
      btn.textContent = textoOriginal;
    }, 2000);
  }
}

// Disponibiliza a função para os onclick do HTML
window.copiarTexto = copiarTexto;
