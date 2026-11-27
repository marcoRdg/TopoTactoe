const GEODESIC_CACHE = new Map();

/**
 * Seletor de configuração do Raio-X (controle exclusivo via código, sem UI).
 * - onlyWinnable:
 *     true  -> Oculta trajetórias mortas (bloqueadas pelo adversário), exibindo apenas
 *              as geodésicas que ainda podem resultar em vitória.
 *     false -> Comportamento original (exibe todas as geodésicas incidentes).
 * - focusPlayer:
 *     1      -> Mantém apenas trajetórias onde o Jogador 1 ('X') ainda pode vencer.
 *     2      -> Mantém apenas trajetórias onde o Jogador 2 ('O') ainda pode vencer.
 *     'both' -> Mantém trajetórias ainda vencíveis por qualquer um dos jogadores.
 * - includePlacedPieces:
 *     true  -> Mantém os raios acesos nas peças já posicionadas no tabuleiro
 *              (ideal para capturar prints etapa a etapa sem depender do hover).
 *     false -> Exibe raios apenas na célula sob o cursor (hover).
 */
export const XRAY_CONFIG = {
    onlyWinnable: true,
    focusPlayer: 1,
    includePlacedPieces: true,
};

export class TopologyRules {
    static takeStep(col, row, dx, dy, N, topology = 'torus') {
        let nextCol = col + dx;
        let nextRow = row + dy;
        let nextDx = dx;
        let nextDy = dy;

        if (topology === 'plane') {
            if (nextCol < 0 || nextCol >= N || nextRow < 0 || nextRow >= N) return null; // Fronteiras abertas em X e Y
        }
        else if (topology === 'cylinder') {
            nextCol = (((nextCol % N) + N) % N);
            if (nextRow < 0 || nextRow >= N) return null; // Linha quebra
        }
        else if (topology === 'torus') {
            nextCol = (((nextCol % N) + N) % N);
            nextRow = (((nextRow % N) + N) % N);
        }
        else if (topology === 'klein') {
            nextCol = (((nextCol % N) + N) % N);
            
            // Se cruzou o topo ou a base, a orientação X inverte!
            if (nextRow < 0) {
                nextRow = N - 1;
                nextCol = (N - 1) - nextCol;
                nextDx = -dx; // A linha reflete horizontalmente
            } else if (nextRow >= N) {
                nextRow = 0;
                nextCol = (N - 1) - nextCol;
                nextDx = -dx; // A linha reflete horizontalmente
            }
        }else if (topology === 'mobius') {
            // Bordas esquerda/direita são abertas (fronteira S¹)
            if (nextCol < 0 || nextCol >= N) {
                return null;
            }

            // Topo e base colam com inversão de orientação horizontal
            if (nextRow < 0) {
                nextRow = N - 1;
                nextCol = (N - 1) - nextCol;
                nextDx = -dx;
            } else if (nextRow >= N) {
                nextRow = 0;
                nextCol = (N - 1) - nextCol;
                nextDx = -dx;
            }
        }else if (topology === 'rp2') {
            // Identificação antipodal nos dois pares de bordas opostas
            const wrappedCol = nextCol < 0 || nextCol >= N;
            const wrappedRow = nextRow < 0 || nextRow >= N;

            nextCol = ((nextCol % N) + N) % N;
            nextRow = ((nextRow % N) + N) % N;

            if (wrappedCol) {
                nextRow = (N - 1) - nextRow;
                nextDy = -dy; // Reflexão vertical ao atravessar bordas esquerda/direita
            }
            if (wrappedRow) {
                nextCol = (N - 1) - nextCol;
                nextDx = -dx; // Reflexão horizontal ao atravessar topo/base
            }
        }
        return { col: nextCol, row: nextRow, dx: nextDx, dy: nextDy };
    }

    /**
     * Constrói e armazena em cache todas as geodésicas discretas de comprimento N
     * com os vetores de entrada/saída de cada célula para renderização.
     */
    static getGeodesicPaths(N, topology = 'torus') {
        const cacheKey = `${N}:${topology}`;
        if (GEODESIC_CACHE.has(cacheKey)) {
            return GEODESIC_CACHE.get(cacheKey);
        }

        const directions = [
            { dx: 1, dy: 0, kind: 'horizontal' },
            { dx: -1, dy: 0, kind: 'horizontal' },
            { dx: 0, dy: 1, kind: 'vertical' },
            { dx: 0, dy: -1, kind: 'vertical' },
            { dx: 1, dy: 1, kind: 'diagMain' },
            { dx: -1, dy: -1, kind: 'diagMain' },
            { dx: 1, dy: -1, kind: 'diagAnti' },
            { dx: -1, dy: 1, kind: 'diagAnti' },
        ];

        const edgeMap = new Map();

        for (let row0 = 0; row0 < N; row0++) {
            for (let col0 = 0; col0 < N; col0++) {
                for (const { dx: dx0, dy: dy0, kind } of directions) {
                    let col = col0;
                    let row = row0;
                    let dx = dx0;
                    let dy = dy0;

                    const visited = new Set([row * N + col]);
                    const steps = [
                        { col, row, inDx: dx, inDy: dy, outDx: dx, outDy: dy },
                    ];
                    let valid = true;

                    for (let s = 1; s < N; s++) {
                        const next = TopologyRules.takeStep(col, row, dx, dy, N, topology);
                        if (!next) {
                            valid = false;
                            break;
                        }

                        col = next.col;
                        row = next.row;
                        dx = next.dx;
                        dy = next.dy;

                        visited.add(row * N + col);
                        steps.push({ col, row, inDx: dx, inDy: dy, outDx: dx, outDy: dy });
                    }

                    if (valid && visited.size === N) {
                        const key = Array.from(visited).sort((a, b) => a - b).join(',');
                        if (!edgeMap.has(key)) {
                            edgeMap.set(key, { key, kind, cellSet: visited, steps });
                        }
                    }
                }
            }
        }

        const result = Array.from(edgeMap.values());
        GEODESIC_CACHE.set(cacheKey, result);
        return result;
    }

    /**
     * Retorna todas as hiperarestas e ∈ E_S incidentes na célula (col, row).
     */
    static getIncidentGeodesics(col, row, N, topology = 'torus') {
        const targetIdx = row * N + col;
        return TopologyRules.getGeodesicPaths(N, topology).filter((edge) =>
            edge.cellSet.has(targetIdx)
        );
    }

    /**
     * Avalia a ocupação de uma hiperaresta `edge` na matriz `grid` do Board.
     */
    static evaluateGeodesicState(edge, grid) {
        const N = grid.length;
        let p1Count = 0;
        let p2Count = 0;

        for (const idx of edge.cellSet) {
            const row = Math.floor(idx / N);
            const col = idx % N;
            const owner = grid[row][col];
            if (owner === 1) p1Count += 1;
            else if (owner === 2) p2Count += 1;
        }

        const winnableForP1 = p2Count === 0;
        const winnableForP2 = p1Count === 0;
        const isThreatP1 = winnableForP1 && p1Count === N - 1;
        const isThreatP2 = winnableForP2 && p2Count === N - 1;

        return {
            p1Count,
            p2Count,
            winnableForP1,
            winnableForP2,
            isThreatP1,
            isThreatP2,
        };
    }

    /**
     * Consulta de domínio (Model) para o modo Raio-X:
     * Retorna as geodésicas ativas segundo `XRAY_CONFIG`, filtrando trajetórias
     * bloqueadas e sinalizando ameaças de vitória (N - 1 peças) para as Views.
     */
    static getXRayGeodesics(board, hoveredCell = null, topology = 'torus', config = XRAY_CONFIG) {
        if (!board || !board.grid) return [];

        const N = board.size;
        const grid = board.grid;
        const allPaths = TopologyRules.getGeodesicPaths(N, topology);
        const targetCells = new Set();

        if (hoveredCell && hoveredCell.col !== undefined && hoveredCell.row !== undefined) {
            targetCells.add(hoveredCell.row * N + hoveredCell.col);
        }

        if (config.includePlacedPieces) {
            for (let row = 0; row < N; row++) {
                for (let col = 0; col < N; col++) {
                    const owner = grid[row][col];
                    if (owner === 0) continue;
                    if (config.focusPlayer === 'both' || owner === config.focusPlayer) {
                        targetCells.add(row * N + col);
                    }
                }
            }
        }

        if (targetCells.size === 0) return [];

        const visibleGeodesics = [];

        for (const edge of allPaths) {
            let isIncident = false;
            for (const cellIdx of targetCells) {
                if (edge.cellSet.has(cellIdx)) {
                    isIncident = true;
                    break;
                }
            }
            if (!isIncident) continue;

            const state = TopologyRules.evaluateGeodesicState(edge, grid);

            if (config.onlyWinnable) {
                if (config.focusPlayer === 1 && !state.winnableForP1) continue;
                if (config.focusPlayer === 2 && !state.winnableForP2) continue;
                if (config.focusPlayer === 'both' && !state.winnableForP1 && !state.winnableForP2) {
                    continue;
                }
            }

            const isThreat =
                config.focusPlayer === 1
                    ? state.isThreatP1
                    : config.focusPlayer === 2
                      ? state.isThreatP2
                      : state.isThreatP1 || state.isThreatP2;

            visibleGeodesics.push({
                ...edge,
                isThreat,
            });
        }

        return visibleGeodesics;
    }
}