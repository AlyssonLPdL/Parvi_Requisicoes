'use strict';

function normHeader(h) {
  return String(h || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

function splitLinhas(texto) {
  return String(texto || '').split(/\r?\n/);
}

/* ---------------- ALOCAÇÃO ---------------- */
function parseAlocacao(texto) {
  const linhas = String(texto || "").split(/\r?\n/).filter(l => l.trim() !== "");
  if (linhas.length < 2) throw new Error("Alocação vazia ou sem cabeçalho.");

  const headerRaw = linhas[0].split("\t");
  const headerNorm = headerRaw.map(normHeader);
  
  let idxOrdem = -1, idxLocalizado = -1, idxPlaca = -1;

  for (let i = 0; i < headerNorm.length; i++) {
    const h = headerNorm[i];
    if (h === "NORDEM") idxOrdem = i;
    if (h === "LOCALIZADO") idxLocalizado = i;
    if (h === "PLACA") idxPlaca = i;
  }

  if (idxOrdem === -1 || idxLocalizado === -1) {
    throw new Error("Colunas 'Nº ORDEM' e/ou 'LOCALIZADO' não encontradas.");
  }

  const mapa = new Map();
  for (let i = 1; i < linhas.length; i++) {
    let cols = linhas[i].split("\t");
    
    // O CORRETIVO ESTÁ AQUI: Se a linha de dados tiver mais colunas que o cabeçalho,
    // significa que veio com aquele espaço/TAB invisível da coluna QTD. Nós ignoramos ele.
    if (cols.length > headerRaw.length) {
      cols.shift(); 
    }

    if (cols.length <= idxOrdem) continue;
    
    const ordem = normalizarVeiculo(cols[idxOrdem]);
    if (!ordem) continue;
    
    const localizado = cols[idxLocalizado] ? cols[idxLocalizado].trim() : "";
    const placa = (idxPlaca !== -1 && cols[idxPlaca]) ? cols[idxPlaca].trim().toUpperCase() : "";
    
    mapa.set(ordem, {
      localizado_original: localizado,
      filial: normalizarFilialDVR(localizado),
      placa: placa,
      linha_original: linhas[i]
    });
  }
  return mapa;
}


/* ---------------- MOTORISTAS ---------------- */
function parseMotoristas(texto) {
  const linhas = String(texto || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter(l => l.trim() !== '');

  if (linhas.length < 2) return [];

  // Identifica o separador da planilha
  function separarColunas(linha) {
    if (linha.includes('\t')) return linha.split('\t');
    if (linha.includes(';')) return linha.split(';');
    if (linha.includes('|')) return linha.split('|');
    return null;
  }

  // Procura o cabeçalho
  let indiceCabecalho = -1;
  let idxMatricula = 0;
  let idxNome = 1;
  let idxAdmissao = 2;

  for (let i = 0; i < linhas.length; i++) {
    const colunas = separarColunas(linhas[i]);
    if (!colunas) continue;

    const header = colunas.map(normHeader);

    const mat = header.findIndex(h => h.includes('MATRICULA'));
    const nome = header.findIndex(h => h === 'NOME');
    const admissao = header.findIndex(h =>
      h.includes('ADMISSAO') || h.includes('CONTRATACAO')
    );

    if (mat >= 0 && nome >= 0 && admissao >= 0) {
      indiceCabecalho = i;
      idxMatricula = mat;
      idxNome = nome;
      idxAdmissao = admissao;
      break;
    }
  }

  // Sem cabeçalho, considera a ordem:
  // MATRÍCULA | NOME | ADMISSÃO
  const inicio = indiceCabecalho >= 0
    ? indiceCabecalho + 1
    : 0;

  const motoristas = [];

  for (let i = inicio; i < linhas.length; i++) {
    const linha = linhas[i].trim();

    let matricula = '';
    let nome = '';
    let admissao = '';

    const colunas = separarColunas(linha);

    if (colunas) {
      matricula = String(colunas[idxMatricula] || '').trim();
      nome = String(colunas[idxNome] || '').trim();
      admissao = String(colunas[idxAdmissao] || '').trim();

    } else {
      // Compatibilidade com linhas separadas por espaços
      // Exemplo: 1 JOSE PEDRO DA SILVA 02/04/2001
      const match = linha.match(
        /^(\S+)\s+(.+?)\s+(\d{2}\/\d{2}\/\d{4})$/
      );

      if (!match) continue;

      matricula = match[1].trim();
      nome = match[2].trim();
      admissao = match[3].trim();
    }

    if (!matricula || !nome || !admissao) continue;

    // Evita importar novamente o cabeçalho
    if (
      normHeader(matricula) === 'MATRICULA' ||
      normHeader(nome) === 'NOME'
    ) continue;

    motoristas.push({
      matricula,
      nome,
      admissao
    });
  }

  return motoristas;
}

/* ---------- RETIDOS ---------- */
function parseRetidos(texto) {
  const linhas = splitLinhas(texto);
  const out = [];
  let primeiraNaoVazia = true;

  for (const l of linhas) {
    const t = l.trim();
    if (!t) continue;
    if (primeiraNaoVazia) {
      primeiraNaoVazia = false;
      if (!/\d/.test(t)) continue;
    }
    const n = normalizarVeiculo(t);
    if (n) out.push(n);
  }
  return out;
}

/* ---------- GPS ---------- */
function parseGPS(texto) {
  const linhas = splitLinhas(texto).filter(l => l.trim());
  if (!linhas.length) return [];

  const header = linhas[0].split('\t').map(normHeader);
  const idxAgrup = header.findIndex(h => h.includes('AGRUPAMENTO'));
  const idxCoord = header.findIndex(h => h.includes('COORDENADAS'));
  const idxLoc   = header.findIndex(h => h.includes('LOCALIZA'));

  if (idxAgrup < 0 || idxCoord < 0) return [];

  const out = [];
  for (let i = 1; i < linhas.length; i++) {
    const cols = linhas[i].split('\t');
    const veiculoOriginal = (cols[idxAgrup] || '').trim();
    const veiculo = normalizarVeiculo(veiculoOriginal);
    if (!veiculo) continue;
    out.push({
      veiculo,
      veiculoOriginal,
      tempoTexto: (cols[idxCoord] || '').trim(),
      localizacao: idxLoc >= 0 ? (cols[idxLoc] || '').trim() : ''
    });
  }
  return out;
}

/* ---------- DVR ---------- */
function parseDVR(texto) {
  const linhas = splitLinhas(texto);
  const out = [];

  for (let i = 0; i < linhas.length; i++) {
    const veicStr = linhas[i].trim();
    if (!veicStr) continue;
    let j = i + 1;
    while (j < linhas.length && !linhas[j].trim()) j++;
    if (j >= linhas.length) break;

    const tempoStr = linhas[j].trim();
    if (/\d{1,3}:\d{2}:\d{2}/.test(tempoStr)) {
      out.push({
        veiculo: normalizarVeiculo(veicStr),
        veiculoOriginal: veicStr,
        tempoTexto: tempoStr
      });
      i = j;
    }
  }
  return out;
}

/* ---------- CHAMADOS ---------- */
function parseChamados(texto) {
  const linhas = splitLinhas(texto).filter(l => l.trim());
  if (!linhas.length) return [];

  const header = linhas[0].split('\t').map(normHeader);
  const idxVeic   = header.findIndex(h => h === 'VEICULO');
  const idxCod    = header.findIndex(h => h.includes('COD') && h.includes('DESCRI'));
  const idxDataRes= header.findIndex(h => h.includes('DATA') && h.includes('RESOLU'));

  if (idxVeic < 0 || idxCod < 0) return [];

  const out = [];
  for (let i = 1; i < linhas.length; i++) {
    const cols = linhas[i].split('\t');
    const veiculo = normalizarVeiculo(cols[idxVeic]);
    if (!veiculo) continue;

    const codRaw = String(cols[idxCod] || '').trim();
    const codM   = codRaw.match(/\d+/);
    const cod    = codM ? parseInt(codM[0], 10) : null;

    const drRaw = String(idxDataRes >= 0 ? (cols[idxDataRes] || '') : '').trim();
    const resolvida = !(drRaw === '' || drRaw === '-' || drRaw === '—' || drRaw === '–');

    out.push({ veiculo, codDescricao: cod, resolvida });
  }
  return out;
}
