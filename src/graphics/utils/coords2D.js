/**
 * Define os limites do ladrilhamento 3×3 ao redor do domínio fundamental (dx, dy ∈ {-1, 0, 1}).
 * Apenas direções com bordas identificadas exibem cópias vizinhas.
 */
export function getTilingBounds(topology) {
  switch (topology) {
    case 'plane':
      return { startX: 0, endX: 0, startY: 0, endY: 0 };
    case 'cylinder':
      return { startX: -1, endX: 1, startY: 0, endY: 0 };
    case 'mobius':
      return { startX: 0, endX: 0, startY: -1, endY: 1 };
    default:
      return { startX: -1, endX: 1, startY: -1, endY: 1 };
  }
}

/**
 * Indica se o bloco (dx, dy) relativo ao centro pertence ao ladrilhamento válido da topologia.
 */
export function isValidTilingBlock(topology, dx, dy) {
  const { startX, endX, startY, endY } = getTilingBounds(topology);
  return dx >= startX && dx <= endX && dy >= startY && dy <= endY;
}

/**
 * Retorna as reflexões de eixo aplicadas em uma cópia fantasma (dx, dy ≠ 0)
 * para respeitar as colagens não-orientáveis (Klein, Möbius e ℝP²).
 */
export function getCopyTransforms(topology, dx, dy) {
  const invertX =
    (topology === 'klein' || topology === 'mobius' || topology === 'rp2') && dy !== 0;
  const invertY = topology === 'rp2' && dx !== 0;
  return { invertX, invertY };
}

/**
 * Converte índices (col, row) aplicando reflexão opcional nos eixos X e/ou Y.
 * É involutiva: serve tanto para desenhar cópias quanto para mapear cliques de volta à célula real.
 */
export function mapCellWithReflection(col, row, size, invertX, invertY) {
  return {
    col: invertX ? size - 1 - col : col,
    row: invertY ? size - 1 - row : row,
  };
}
