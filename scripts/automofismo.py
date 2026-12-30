# Mapeamento de coordenadas (linha, coluna) -> índice 0..8
def idx(r, c):
    return r * 3 + c

def normalizar_aresta(aresta):
    """Remove duplicatas e ordena os vértices para manter o hipergrafo simples."""
    return tuple(sorted(set(aresta)))

def gerar_linhas_por_colagem(wrap_h=None, wrap_v=None):
    """
    Gera todas as linhas vencedoras de tamanho 3 seguindo direções fixas
    (horizontal, vertical e diagonais ±1) e aplicando as regras de colagem:
      wrap_h: None | 'normal' | 'twist'   (ao sair pela direita/esquerda)
      wrap_v: None | 'normal' | 'twist'   (ao sair por cima/baixo)
    """
    def mapear_coord(r, c):
        # Número de voltas dadas em cada direção
        qr, r_mod = divmod(r, 3)
        qc, c_mod = divmod(c, 3)

        # Verifica se cruza borda inexistente
        if qr != 0 and wrap_v is None:
            return None
        if qc != 0 and wrap_h is None:
            return None

        # Aplica torção (se houver) de acordo com a paridade de cruzamentos
        rr, cc = r_mod, c_mod
        if wrap_v == 'twist' and (qr % 2 == 1):
            cc = 2 - cc
        if wrap_h == 'twist' and (qc % 2 == 1):
            rr = 2 - rr

        return idx(rr, cc)

    direcoes = [(0, 1), (1, 0), (1, 1), (1, -1)]
    arestas = set()

    for r0 in range(3):
        for c0 in range(3):
            for dr, dc in direcoes:
                linha = []
                valida = True
                for t in range(3):
                    p = mapear_coord(r0 + t * dr, c0 + t * dc)
                    if p is None:
                        valida = False
                        break
                    linha.append(p)
                if valida:
                    aresta = normalizar_aresta(linha)
                    # Garante apenas linhas com 3 casas distintas
                    if len(aresta) == 3:
                        arestas.add(aresta)

    return [list(a) for a in sorted(arestas)]

# Dicionário com as topologias do tabuleiro 3x3
superficies = {
    "Plano Euclidiano":     (None,     None),
    "Cilindro":             ('normal', None),
    "Faixa de Möbius":      ('twist',  None),
    "Toro":                 ('normal', 'normal'),
    "Garrafa de Klein":     ('twist',  'normal'),
    "Plano Projetivo (RP2)":('twist',  'twist'),
}

resultados = {}

print("=" * 78)
print(f"{'Superfície':<24} | {'|E|':>3} | {'|Aut(H)|':>8} | {'Órbitas':>7} | Estrutura (GAP)")
print("-" * 78)

for nome, (wh, wv) in superficies.items():
    arestas = gerar_linhas_por_colagem(wrap_h=wh, wrap_v=wv)
    H = IncidenceStructure(range(9), arestas)
    G = H.automorphism_group()

    ordem = G.order()
    orbitas = G.orbits()
    estrutura = G.structure_description()

    resultados[nome] = (H, G, orbitas, arestas)

    print(f"{nome:<24} | {len(arestas):>3} | {ordem:>8} | {len(orbitas):>7} | {estrutura}")

print("=" * 78)

# Detalhando as órbitas nos vértices (classes de equivalência do 1º movimento)
print("\n--- Órbitas nos Vértices (mapa 3x3) ---")
for nome, (_, _, orbitas, _) in resultados.items():
    print(f"\n{nome}: {len(orbitas)} órbita(s) -> {orbitas}")
    mapa = [[0]*3 for _ in range(3)]
    for oid, orb in enumerate(orbitas):
        for v in orb:
            mapa[v // 3][v % 3] = oid
    for linha in mapa:
        print("  " + " ".join(str(x) for x in linha))

# Verificando se algum par de hipergrafos é isomorfo
print("\n--- Teste de Isomorfismo entre Hipergrafos ---")
nomes = list(resultados.keys())
achou = False
for i in range(len(nomes)):
    for j in range(i + 1, len(nomes)):
        n1, n2 = nomes[i], nomes[j]
        H1, H2 = resultados[n1][0], resultados[n2][0]
        if H1.is_isomorphic(H2):
            print(f"ISOMORFOS: {n1} ≅ {n2}")
            achou = True
if not achou:
    print("Nenhum par distinto de hipergrafos é isomorfo.")