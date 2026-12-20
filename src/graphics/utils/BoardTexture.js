import { THEME } from './Theme.js';
import { TopologyRules } from '../../core/TopologyRules.js';

// Paleta compartilhada entre renderização 2D e textura 3D para cada direção geodésica
export const GEODESIC_COLORS = {
  horizontal: '#38bdf8', // Ciano
  vertical: '#f43f5e',   // Coral
  diagMain: '#f59e0b',   // Âmbar
  diagAnti: '#a855f7',   // Violeta
};

/**
 * Desenha o estado atual do tabuleiro em um canvas 2D usado como textura 3D.
 * Renderiza fundo, destaque de hover, geodésicas do Raio-X, grade, peças e linha vencedora.
 */
export function renderBoardToTexture(ctx, board, hoveredCell, topology = 'torus', xrayEnabled = false) {
  const size = THEME.textureSize;
  const n = board.size;
  const cellSize = size / n;

  ctx.fillStyle = THEME.boardBg;
  ctx.fillRect(0, 0, size, size);

  if (hoveredCell && (xrayEnabled || board.grid[hoveredCell.row][hoveredCell.col] === 0)) {
    ctx.fillStyle = THEME.hoverColor;
    ctx.fillRect(hoveredCell.col * cellSize, hoveredCell.row * cellSize, cellSize, cellSize);
  }

  if (xrayEnabled) {
    const incidentGeodesics = TopologyRules.getXRayGeodesics(board, hoveredCell, topology);
    const halfCell = cellSize / 2;

    ctx.save();
    ctx.lineCap = 'round';

    for (const geo of incidentGeodesics) {
      ctx.globalAlpha = geo.isThreat ? 0.92 : 0.45;
      ctx.lineWidth = geo.isThreat ? Math.max(8, cellSize * 0.12) : Math.max(6, cellSize * 0.085);
      ctx.strokeStyle = GEODESIC_COLORS[geo.kind] || '#38bdf8';

      for (const step of geo.steps) {
        const cx = step.col * cellSize + halfCell;
        const cy = step.row * cellSize + halfCell;
        ctx.beginPath();
        ctx.moveTo(cx - step.inDx * halfCell, cy - step.inDy * halfCell);
        ctx.lineTo(cx + step.outDx * halfCell, cy + step.outDy * halfCell);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Grade interna e costura externa
  ctx.strokeStyle = THEME.gridColor;
  ctx.lineWidth = THEME.gridWidth3D;
  ctx.beginPath();
  for (let i = 1; i < n; i++) {
    ctx.moveTo(i * cellSize, 0);
    ctx.lineTo(i * cellSize, size);
    ctx.moveTo(0, i * cellSize);
    ctx.lineTo(size, i * cellSize);
  }
  ctx.stroke();

  ctx.strokeStyle = THEME.centerBorderColor;
  ctx.lineWidth = THEME.centerBorderWidth3D;
  ctx.strokeRect(0, 0, size, size);

  // Peças
  ctx.font = `${Math.floor(cellSize * 0.6)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const val = board.grid[row][col];
      if (val !== 0) {
        const pConfig = val === 1 ? THEME.player1 : THEME.player2;
        ctx.fillStyle = pConfig.color;
        ctx.fillText(pConfig.symbol, col * cellSize + cellSize / 2, row * cellSize + cellSize / 2);
      }
    }
  }

  // Linha de vitória segmentada célula a célula usando os vetores de entrada/saída
  if (board.winningPath) {
    ctx.strokeStyle = THEME.winLineColor;
    ctx.lineWidth = THEME.winLineWidth3D;
    ctx.lineCap = 'round';

    const halfCell = cellSize / 2;
    board.winningPath.forEach((step) => {
      const cx = step.col * cellSize + halfCell;
      const cy = step.row * cellSize + halfCell;

      ctx.beginPath();
      ctx.moveTo(cx - step.inDx * halfCell, cy - step.inDy * halfCell);
      ctx.lineTo(cx + step.outDx * halfCell, cy + step.outDy * halfCell);
      ctx.stroke();
    });
  }
}
