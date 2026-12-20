/**
 * @fileoverview Metadados e SVGs dos 6 polígonos fundamentais exibidos no popover 3×2.
 */

export const TOPOLOGY_ORDER = ['plane', 'cylinder', 'mobius', 'torus', 'klein', 'rp2'];

export const TOPOLOGY_META = {
  plane: {
    name: 'Plano (D²)',
    cardLabel: 'Plano (D²)',
    svg: `<svg viewBox="0 0 80 80">
      <rect x="16" y="16" width="48" height="48" fill="rgba(99,102,241,0.14)" stroke="currentColor" stroke-width="2.5" />
      <text x="40" y="44" text-anchor="middle" fill="currentColor" font-size="13" font-weight="bold">D²</text>
    </svg>`,
  },
  cylinder: {
    name: 'Cilindro (S¹×I)',
    cardLabel: 'Cilindro (S¹×I)',
    svg: `<svg viewBox="0 0 80 80">
      <rect x="16" y="16" width="48" height="48" fill="rgba(20,184,166,0.14)" />
      <line x1="16" y1="16" x2="64" y2="16" stroke="currentColor" stroke-width="2.5" />
      <line x1="16" y1="64" x2="64" y2="64" stroke="currentColor" stroke-width="2.5" />
      <line x1="16" y1="64" x2="16" y2="16" stroke="#f43f5e" stroke-width="2.5" />
      <polyline points="11,43 16,35 21,43" fill="none" stroke="#f43f5e" stroke-width="2.2" />
      <line x1="64" y1="64" x2="64" y2="16" stroke="#f43f5e" stroke-width="2.5" />
      <polyline points="59,43 64,35 69,43" fill="none" stroke="#f43f5e" stroke-width="2.2" />
      <text x="40" y="44" text-anchor="middle" fill="currentColor" font-size="11" font-weight="bold">S¹×I</text>
    </svg>`,
  },
  mobius: {
    name: 'Faixa de Möbius (M²)',
    cardLabel: 'Faixa de Möbius',
    svg: `<svg viewBox="0 0 80 80">
      <rect x="16" y="16" width="48" height="48" fill="rgba(245,158,11,0.15)" />
      <line x1="16" y1="16" x2="16" y2="64" stroke="currentColor" stroke-width="2.5" />
      <line x1="64" y1="16" x2="64" y2="64" stroke="currentColor" stroke-width="2.5" />
      <line x1="16" y1="16" x2="64" y2="16" stroke="#38bdf8" stroke-width="2.5" />
      <polyline points="46,11 39,16 46,21" fill="none" stroke="#38bdf8" stroke-width="2" />
      <polyline points="39,11 32,16 39,21" fill="none" stroke="#38bdf8" stroke-width="2" />
      <line x1="16" y1="64" x2="64" y2="64" stroke="#38bdf8" stroke-width="2.5" />
      <polyline points="34,59 41,64 34,69" fill="none" stroke="#38bdf8" stroke-width="2" />
      <polyline points="41,59 48,64 41,69" fill="none" stroke="#38bdf8" stroke-width="2" />
      <text x="40" y="44" text-anchor="middle" fill="currentColor" font-size="12" font-weight="bold">M²</text>
    </svg>`,
  },
  torus: {
    name: 'Toro (T²)',
    cardLabel: 'Toro (T²)',
    svg: `<svg viewBox="0 0 80 80">
      <rect x="16" y="16" width="48" height="48" fill="rgba(99,102,241,0.18)" />
      <line x1="16" y1="64" x2="16" y2="16" stroke="#f43f5e" stroke-width="2.5" />
      <polyline points="11,43 16,35 21,43" fill="none" stroke="#f43f5e" stroke-width="2.2" />
      <line x1="64" y1="64" x2="64" y2="16" stroke="#f43f5e" stroke-width="2.5" />
      <polyline points="59,43 64,35 69,43" fill="none" stroke="#f43f5e" stroke-width="2.2" />
      <line x1="16" y1="16" x2="64" y2="16" stroke="#38bdf8" stroke-width="2.5" />
      <polyline points="34,11 41,16 34,21" fill="none" stroke="#38bdf8" stroke-width="2" />
      <polyline points="41,11 48,16 41,21" fill="none" stroke="#38bdf8" stroke-width="2" />
      <line x1="16" y1="64" x2="64" y2="64" stroke="#38bdf8" stroke-width="2.5" />
      <polyline points="34,59 41,64 34,69" fill="none" stroke="#38bdf8" stroke-width="2" />
      <polyline points="41,59 48,64 41,69" fill="none" stroke="#38bdf8" stroke-width="2" />
      <text x="40" y="44" text-anchor="middle" fill="currentColor" font-size="13" font-weight="bold">T²</text>
    </svg>`,
  },
  klein: {
    name: 'Garrafa de Klein (K)',
    cardLabel: 'Garrafa de Klein',
    svg: `<svg viewBox="0 0 80 80">
      <rect x="16" y="16" width="48" height="48" fill="rgba(168,85,247,0.18)" />
      <line x1="16" y1="64" x2="16" y2="16" stroke="#f43f5e" stroke-width="2.5" />
      <polyline points="11,43 16,35 21,43" fill="none" stroke="#f43f5e" stroke-width="2.2" />
      <line x1="64" y1="64" x2="64" y2="16" stroke="#f43f5e" stroke-width="2.5" />
      <polyline points="59,43 64,35 69,43" fill="none" stroke="#f43f5e" stroke-width="2.2" />
      <line x1="16" y1="16" x2="64" y2="16" stroke="#38bdf8" stroke-width="2.5" />
      <polyline points="46,11 39,16 46,21" fill="none" stroke="#38bdf8" stroke-width="2" />
      <polyline points="39,11 32,16 39,21" fill="none" stroke="#38bdf8" stroke-width="2" />
      <line x1="16" y1="64" x2="64" y2="64" stroke="#38bdf8" stroke-width="2.5" />
      <polyline points="34,59 41,64 34,69" fill="none" stroke="#38bdf8" stroke-width="2" />
      <polyline points="41,59 48,64 41,69" fill="none" stroke="#38bdf8" stroke-width="2" />
      <text x="40" y="44" text-anchor="middle" fill="currentColor" font-size="13" font-weight="bold">K</text>
    </svg>`,
  },
  rp2: {
    name: 'Plano Projetivo (ℝP²)',
    cardLabel: 'Plano Projetivo',
    svg: `<svg viewBox="0 0 80 80">
      <rect x="16" y="16" width="48" height="48" fill="rgba(236,72,153,0.18)" />
      <line x1="16" y1="64" x2="16" y2="16" stroke="#f43f5e" stroke-width="2.5" />
      <polyline points="11,43 16,35 21,43" fill="none" stroke="#f43f5e" stroke-width="2.2" />
      <line x1="64" y1="16" x2="64" y2="64" stroke="#f43f5e" stroke-width="2.5" />
      <polyline points="59,37 64,45 69,37" fill="none" stroke="#f43f5e" stroke-width="2.2" />
      <line x1="16" y1="16" x2="64" y2="16" stroke="#38bdf8" stroke-width="2.5" />
      <polyline points="46,11 39,16 46,21" fill="none" stroke="#38bdf8" stroke-width="2" />
      <polyline points="39,11 32,16 39,21" fill="none" stroke="#38bdf8" stroke-width="2" />
      <line x1="16" y1="64" x2="64" y2="64" stroke="#38bdf8" stroke-width="2.5" />
      <polyline points="34,59 41,64 34,69" fill="none" stroke="#38bdf8" stroke-width="2" />
      <polyline points="41,59 48,64 41,69" fill="none" stroke="#38bdf8" stroke-width="2" />
      <text x="40" y="44" text-anchor="middle" fill="currentColor" font-size="12" font-weight="bold">ℝP²</text>
    </svg>`,
  },
};

/**
 * Popula o grid do popover 3×2 com os botões `.topo-card` a partir de `TOPOLOGY_META`,
 * destacando a superfície ativa inicial.
 */
export function renderTopologyCards(popoverEl, activeTopology = 'torus') {
  if (!popoverEl) return;
  popoverEl.innerHTML = TOPOLOGY_ORDER.map((key) => {
    const meta = TOPOLOGY_META[key];
    const activeClass = key === activeTopology ? ' is-active' : '';
    return `<button class="topo-card${activeClass}" type="button" data-topology="${key}">
      ${meta.svg}
      <span class="topo-card-name">${meta.cardLabel}</span>
    </button>`;
  }).join('');
}
