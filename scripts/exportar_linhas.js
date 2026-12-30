// exportar_linhas.mjs (ajuste o caminho e o nome do método conforme o seu TopologyRules)
import fs from 'node:fs';
import { TopologyRules } from '../src/core/TopologyRules.js';

const topologias = ['plane', 'cylinder', 'mobius', 'torus', 'klein', 'rp2'];
const saida = {};

for (const nome of topologias) {

  saida[nome] = TopologyRules.getGeodesicPaths(3, nome);
}

fs.writeFileSync('linhas_topotactoe.json', JSON.stringify(saida, null, 2));
console.log('Salvo em linhas_topotactoe.json');