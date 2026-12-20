/**
 * Script utilitário (Node) para analisar o grupo de automorfismos |Aut(H)|
 * e as órbitas de simetria do hipergrafo de vitórias nas 6 superfícies topológicas.
 */
import { AIPlayer } from '../src/core/AIPlayer.js';

// Busca por backtracking todas as permutações de células que preservam
// graus e mapeiam cada hiperaresta em outra hiperaresta válida, depois agrupa órbitas.
function analyzeAutomorphismsAndOrbits(topology, size = 3) {
  const ai = new AIPlayer({ topology, size });
  const nCells = size * size;

  const edgeSet = new Set(
    ai.hyperedges.map((e) => [...e].sort((a, b) => a - b).join(','))
  );

  const validTargets = Array.from({ length: nCells }, (_, v) =>
    Array.from({ length: nCells }, (_, u) => u)
      .filter((u) => ai.cellDegrees[u] === ai.cellDegrees[v])
  );

  const automorphisms = [];
  const perm = new Array(nCells).fill(-1);
  const used = new Array(nCells).fill(false);

  function search(v) {
    if (v === nCells) {
      for (const edge of ai.hyperedges) {
        const mapped = edge.map((x) => perm[x]).sort((a, b) => a - b).join(',');
        if (!edgeSet.has(mapped)) return;
      }
      automorphisms.push([...perm]);
      return;
    }

    for (const u of validTargets[v]) {
      if (!used[u]) {
        used[u] = true;
        perm[v] = u;
        search(v + 1);
        used[u] = false;
      }
    }
  }

  search(0);

  const visited = new Array(nCells).fill(false);
  const orbits = [];
  for (let v = 0; v < nCells; v++) {
    if (!visited[v]) {
      const orbit = new Set();
      for (const phi of automorphisms) {
        orbit.add(phi[v]);
        visited[phi[v]] = true;
      }
      orbits.push([...orbit].sort((a, b) => a - b));
    }
  }

  console.log(`\n=== ${topology.toUpperCase()} ===`);
  console.log(`Hiperarestas (|E|): ${ai.hyperedges.length}`);
  console.log(`Graus 3x3:`, [0, 3, 6].map((r) => Array.from(ai.cellDegrees.slice(r, r + 3))));
  console.log(`Ordem do Grupo |Aut(H)|: ${automorphisms.length}`);
  console.log(`Órbitas (${orbits.length}):`, orbits);
}

for (const topo of ['plane', 'cylinder', 'mobius', 'torus', 'klein', 'rp2']) {
  analyzeAutomorphismsAndOrbits(topo, 3);
}
