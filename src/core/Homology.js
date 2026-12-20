/**
 * @fileoverview Classificação algébrica de ciclos vencedores em H₁(S; ℤ)
 * para as 6 superfícies topológicas suportadas pelo TopoTacToe.
 */

export const HOMOLOGY_GROUP_META = {
  plane: 'H₁(D²; ℤ) = 0 (contraível)',
  cylinder: 'H₁(S¹×I; ℤ) ≅ ℤ',
  mobius: 'H₁(M²; ℤ) ≅ ℤ',
  torus: 'H₁(T²; ℤ) ≅ ℤ ⊕ ℤ',
  klein: 'H₁(K; ℤ) ≅ ℤ₂ ⊕ ℤ',
  rp2: 'H₁(ℝP²; ℤ) ≅ ℤ₂',
};

// Ajusta um salto entre células vizinhas para o deslocamento mínimo em módulo n (detecta wrap)
function wrapStep(delta, n) {
  if (delta > 1) return delta - n;
  if (delta < -1) return delta + n;
  return delta;
}

/**
 * Classifica o caminho vencedor `winPath` como classe em H₁(S; ℤ),
 * somando deslocamentos desembrulhados e contando travessias de costura.
 */
export function classifyHomology(winPath, size, topology) {
  if (!Array.isArray(winPath) || winPath.length === 0) return '';

  const pts = winPath.map((cell) => ({
    x: cell.col !== undefined ? cell.col : cell.x,
    y: cell.row !== undefined ? cell.row : cell.y,
  }));

  if (topology === 'plane') {
    return 'Ciclo relativo em ∂D² · H₁(D²) = 0';
  }

  let sumDx = 0;
  let sumDy = 0;
  let seamCrossX = 0;
  let seamCrossY = 0;

  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const rawDx = next.x - curr.x;
    const rawDy = next.y - curr.y;

    if (Math.abs(rawDx) > 1) seamCrossX += 1;
    if (Math.abs(rawDy) > 1) seamCrossY += 1;

    sumDx += wrapStep(rawDx, size);
    sumDy += wrapStep(rawDy, size);
  }

  if (topology === 'cylinder') {
    const p = Math.abs(Math.round(sumDx / size));
    return p > 0
      ? `Homologia ${p} ∈ H₁(S¹×I; ℤ) ≅ ℤ`
      : 'Ciclo relativo 0 ∈ H₁(S¹×I; ℤ) (borda a borda)';
  }

  if (topology === 'mobius') {
    if (seamCrossY === 0 && pts[0].y === pts[pts.length - 1].y) {
      return 'Ciclo relativo 0 ∈ H₁(M²; ℤ) (borda a borda)';
    }
    const isTwistedDiagonal = pts[0].x !== pts[pts.length - 1].x;
    const winding = isTwistedDiagonal ? 2 : 1;
    return `Homologia ${winding} ∈ H₁(M²; ℤ) ≅ ℤ`;
  }

  if (topology === 'torus') {
    let p = Math.round(sumDx / size);
    let q = Math.round(sumDy / size);
    if (p < 0 || (p === 0 && q < 0)) {
      p = -p;
      q = -q;
    }
    return `Homologia (${p}, ${q}) ∈ H₁(T²; ℤ)`;
  }

  if (topology === 'klein') {
    // H₁(K; ℤ) ≅ ℤ₂ (torção horizontal) ⊕ ℤ (gerador livre vertical)
    const isHorizontal = pts.every((pt) => pt.y === pts[0].y);
    const isVertical = pts.every((pt) => pt.x === pts[0].x);

    if (isHorizontal) {
      return 'Homologia (1, 0) ∈ H₁(K; ℤ) ≅ ℤ₂ ⊕ ℤ';
    }
    if (isVertical) {
      return 'Homologia (0, 1) ∈ H₁(K; ℤ) ≅ ℤ₂ ⊕ ℤ';
    }
    const torsionP = seamCrossX % 2;
    const freeQ = seamCrossY > 0 ? 2 : 1;
    return `Homologia (${torsionP}, ${freeQ}) ∈ H₁(K; ℤ) ≅ ℤ₂ ⊕ ℤ`;
  }

  if (topology === 'rp2') {
    return 'Homologia 1 ∈ H₁(ℝP²; ℤ) ≅ ℤ₂';
  }

  return '';
}
