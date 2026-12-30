/**
 * Script utilitário (Node) para analisar o grupo de automorfismos |Aut(H)|,
 * as órbitas de simetria e validar a redução por estabilizador herdado nas 6 superfícies.
 */
import { AIPlayer } from '../src/core/AIPlayer.js';
import {
  getAutomorphisms,
  computeVertexOrbits,
  computeStabilizer,
  filterStabilizerByMove,
} from '../src/core/SymmetryGroup.js';

const WIN_SCORE = 1_000_000;

function analyzeAutomorphismsAndOrbits(topology, size = 3) {
  const ai = new AIPlayer({
    topology,
    size,
    aiPlayerId: 1,
    humanPlayerId: 2,
    difficulty: 'hard',
  });
  const nCells = size * size;
  const automorphisms = getAutomorphisms(size, topology, ai.hyperedges, ai.cellDegrees);
  const orbits = computeVertexOrbits(nCells, automorphisms);

  const emptyBoard = new Int8Array(nCells);
  const emptyIndices = Array.from({ length: nCells }, (_, i) => i);
  const rootStab = computeStabilizer(emptyBoard, automorphisms);
  const rootCandidates = ai._getRootCandidates(emptyBoard, emptyIndices, rootStab);

  // Avalia o desfecho exato na raiz (incluindo superfícies com 1 órbita, sem o atalho O(1))
  let bestScore = -Infinity;
  ai.transpositionTable.clear();
  ai.lastSearchStats.nodesVisited = 0;
  ai.lastSearchStats.alphaBetaCutoffs = 0;
  ai.lastSearchStats.ttHits = 0;
  ai.lastSearchStats.symmetryPrunedMoves = 0;

  let alpha = -Infinity;
  for (const idx of rootCandidates) {
    emptyBoard[idx] = 1;
    const score = ai._minimax(
      emptyBoard,
      1,
      size <= 3 ? 9 : 5,
      alpha,
      Infinity,
      false,
      nCells - 1,
      ai.zobristTable[idx][0],
      filterStabilizerByMove(rootStab, idx)
    );
    emptyBoard[idx] = 0;
    if (score > bestScore) bestScore = score;
    if (bestScore > alpha) alpha = bestScore;
  }

  const plies =
    bestScore > 0 ? WIN_SCORE - bestScore : bestScore < 0 ? WIN_SCORE + bestScore : nCells;
  const outcome =
    bestScore > 0
      ? `Vitória J1 (${plies} jogadas)`
      : bestScore < 0
        ? `Vitória J2 (${plies} jogadas)`
        : `Empate (${nCells} jogadas)`;

  console.log(`\n=== ${topology.toUpperCase()} (N=${size}) ===`);
  console.log(`Hiperarestas (|E|): ${ai.hyperedges.length}`);
  console.log(
    `Graus ${size}x${size}:`,
    Array.from({ length: size }, (_, r) =>
      Array.from(ai.cellDegrees.slice(r * size, (r + 1) * size))
    )
  );
  console.log(`Ordem do Grupo |G_S|: ${automorphisms.length}`);
  console.log(`Órbitas (${orbits.length}):`, orbits);
  console.log(`Candidatos na raiz (${rootCandidates.length}):`, rootCandidates);
  console.log(
    `Desfecho ótimo: ${outcome} | Nós=${ai.lastSearchStats.nodesVisited}, Cortes α-β=${ai.lastSearchStats.alphaBetaCutoffs}, TT hits=${ai.lastSearchStats.ttHits}, Podas estabilizador=${ai.lastSearchStats.symmetryPrunedMoves}`
  );
}

for (const topo of ['plane', 'cylinder', 'mobius', 'torus', 'klein', 'rp2']) {
  analyzeAutomorphismsAndOrbits(topo, 3);
}
