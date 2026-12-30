/**
 * @fileoverview Grupo de automorfismos G_S = Aut(H_S), órbitas de vértices
 * e propagação de estabilizadores para redução de simetrias na busca adversarial.
 */

const AUTOMORPHISM_CACHE = new Map();

function buildEdgeKeySet(hyperedges) {
  const edgeSet = new Set();
  for (let i = 0; i < hyperedges.length; i++) {
    edgeSet.add([...hyperedges[i]].sort((a, b) => a - b).join(','));
  }
  return edgeSet;
}

function isHypergraphAutomorphism(perm, hyperedges, edgeSet) {
  for (let i = 0; i < hyperedges.length; i++) {
    const edge = hyperedges[i];
    const mapped = new Array(edge.length);
    for (let j = 0; j < edge.length; j++) {
      mapped[j] = perm[edge[j]];
    }
    mapped.sort((a, b) => a - b);
    if (!edgeSet.has(mapped.join(','))) return false;
  }
  return true;
}

/**
 * Busca exata por backtracking com poda incremental de hiperarestas (ideal para N <= 3).
 * Verifica cada hiperaresta assim que seu último vértice é atribuído, encontrando
 * todo o grupo Aut(H_S) em < 1 ms mesmo quando |Aut(H_S)| = 432.
 */
function computeExactAutomorphisms(nCells, hyperedges, cellDegrees, edgeSet) {
  const validTargets = Array.from({ length: nCells }, (_, v) => {
    const targets = [];
    for (let u = 0; u < nCells; u++) {
      if (cellDegrees[u] === cellDegrees[v]) targets.push(u);
    }
    return targets;
  });

  // Agrupa cada hiperaresta pelo maior índice de vértice que ela contém
  const edgesEndingAt = Array.from({ length: nCells }, () => []);
  for (let i = 0; i < hyperedges.length; i++) {
    const edge = hyperedges[i];
    let maxV = edge[0];
    for (let j = 1; j < edge.length; j++) {
      if (edge[j] > maxV) maxV = edge[j];
    }
    edgesEndingAt[maxV].push(edge);
  }

  const automorphisms = [];
  const perm = new Int8Array(nCells);
  const used = new Uint8Array(nCells);

  function search(v) {
    if (v === nCells) {
      automorphisms.push(new Int8Array(perm));
      return;
    }

    const targets = validTargets[v];
    const checks = edgesEndingAt[v];

    for (let i = 0; i < targets.length; i++) {
      const u = targets[i];
      if (used[u]) continue;

      perm[v] = u;
      let valid = true;

      for (let c = 0; c < checks.length; c++) {
        const edge = checks[c];
        const mapped = new Array(edge.length);
        for (let j = 0; j < edge.length; j++) {
          mapped[j] = perm[edge[j]];
        }
        mapped.sort((a, b) => a - b);
        if (!edgeSet.has(mapped.join(','))) {
          valid = false;
          break;
        }
      }

      if (valid) {
        used[u] = 1;
        search(v + 1);
        used[u] = 0;
      }
    }
  }

  search(0);
  return automorphisms;
}

/**
 * Para N >= 4, gera um subgrupo geométrico de simetrias da malha (translações,
 * translações com torção/glide, reflexões e transposições) e valida cada permutação
 * explicitamente contra o conjunto de hiperarestas E_S.
 */
function computeVerifiedGeometricAutomorphisms(size, hyperedges, edgeSet) {
  const nCells = size * size;
  const perms = new Map();

  for (let dx = 0; dx < size; dx++) {
    for (let dy = 0; dy < size; dy++) {
      for (const twistX of [false, true]) {
        for (const twistY of [false, true]) {
          for (const flipX of [false, true]) {
            for (const flipY of [false, true]) {
              for (const transpose of [false, true]) {
                const perm = new Int8Array(nCells);
                for (let r = 0; r < size; r++) {
                  for (let c = 0; c < size; c++) {
                    let nr = r + dy;
                    let nc = c + dx;
                    const wrapY = nr >= size;
                    const wrapX = nc >= size;
                    nr %= size;
                    nc %= size;
                    if (twistY && wrapY) nc = size - 1 - nc;
                    if (twistX && wrapX) nr = size - 1 - nr;
                    if (flipX) nc = size - 1 - nc;
                    if (flipY) nr = size - 1 - nr;
                    if (transpose) {
                      const tmp = nr;
                      nr = nc;
                      nc = tmp;
                    }
                    perm[r * size + c] = nr * size + nc;
                  }
                }
                const key = perm.join(',');
                if (!perms.has(key) && isHypergraphAutomorphism(perm, hyperedges, edgeSet)) {
                  perms.set(key, perm);
                }
              }
            }
          }
        }
      }
    }
  }

  // Garante que a identidade esteja sempre presente
  if (perms.size === 0) {
    const id = new Int8Array(nCells);
    for (let i = 0; i < nCells; i++) id[i] = i;
    return [id];
  }

  return [...perms.values()];
}

/**
 * Retorna (com cache) a lista de automorfismos válidos de H_S.
 * Para N <= 3 retorna o grupo completo Aut(H_S); para N >= 4 retorna o subgrupo
 * geométrico verificado sobre E_S.
 */
export function getAutomorphisms(size, topology, hyperedges, cellDegrees) {
  const cacheKey = `${size}:${topology}`;
  if (AUTOMORPHISM_CACHE.has(cacheKey)) {
    return AUTOMORPHISM_CACHE.get(cacheKey);
  }

  const nCells = size * size;
  const edgeSet = buildEdgeKeySet(hyperedges);
  const automorphisms =
    size <= 3
      ? computeExactAutomorphisms(nCells, hyperedges, cellDegrees, edgeSet)
      : computeVerifiedGeometricAutomorphisms(size, hyperedges, edgeSet);

  AUTOMORPHISM_CACHE.set(cacheKey, automorphisms);
  return automorphisms;
}

/**
 * Calcula a partição de V = {0, ..., nCells - 1} nas órbitas sob um grupo de permutações.
 */
export function computeVertexOrbits(nCells, automorphisms) {
  const visited = new Uint8Array(nCells);
  const orbits = [];

  for (let v = 0; v < nCells; v++) {
    if (visited[v]) continue;
    const orbit = new Set();
    for (let k = 0; k < automorphisms.length; k++) {
      const target = automorphisms[k][v];
      orbit.add(target);
      visited[target] = 1;
    }
    orbits.push([...orbit].sort((a, b) => a - b));
  }

  return orbits;
}

/**
 * Calcula o subgrupo estabilizador Stab(s) = { phi in G : phi . s = s }
 * para uma configuração qualquer do tabuleiro `board`.
 */
export function computeStabilizer(board, automorphisms) {
  if (!automorphisms || automorphisms.length <= 1) return automorphisms || [];

  const nCells = board.length;
  const stabilizer = [];

  for (let k = 0; k < automorphisms.length; k++) {
    const phi = automorphisms[k];
    let preservesBoard = true;
    for (let i = 0; i < nCells; i++) {
      if (board[i] !== board[phi[i]]) {
        preservesBoard = false;
        break;
      }
    }
    if (preservesBoard) stabilizer.push(phi);
  }

  return stabilizer;
}

/**
 * Propagação incremental (monotônica) do estabilizador ao jogar na casa `moveIdx`:
 * retorna o subgrupo { phi in stabilizer : phi(moveIdx) = moveIdx }.
 * Como esse conjunto é sempre um subgrupo válido de Stab(s (+) (moveIdx, J)),
 * pode ser herdado diretamente na recursão e tem custo O(1) assim que |Stab| <= 1.
 */
export function filterStabilizerByMove(stabilizer, moveIdx) {
  if (!stabilizer || stabilizer.length <= 1) return null;

  const next = [];
  for (let k = 0; k < stabilizer.length; k++) {
    const phi = stabilizer[k];
    if (phi[moveIdx] === moveIdx) {
      next.push(phi);
    }
  }

  return next.length > 1 ? next : null;
}

/**
 * Reduz uma lista já ordenada de lances candidatos a um único representante por órbita
 * sob `stabilizer`, preservando a ordem de prioridade original de `_orderMoves`.
 */
export function reduceMovesByStabilizer(moves, stabilizer, nCells) {
  if (!stabilizer || stabilizer.length <= 1 || moves.length <= 1) {
    return moves;
  }

  const kept = [];
  const seen = new Uint8Array(nCells);

  for (let i = 0; i < moves.length; i++) {
    const v = moves[i];
    if (seen[v]) continue;

    kept.push(v);
    for (let k = 0; k < stabilizer.length; k++) {
      seen[stabilizer[k][v]] = 1;
    }
  }

  return kept;
}
