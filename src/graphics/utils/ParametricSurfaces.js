import * as THREE from 'three';

const SQRT5 = Math.sqrt(5);
const TWO_PI = 2 * Math.PI;
const HALF_PI = Math.PI / 2;

/**
 * Deforma uma malha plana (baseUVs em [0,1]²) na superfície topológica desejada.
 * `t1` controla o enrolamento no eixo U (formando o tubo) e `t2` controla o fechamento
 * no eixo V (torção/colagem final); valores em [0, 1] permitem interpolar 2D ↔ 3D.
 */
export function evaluateTopologyGeometry(posAttr, baseUVs, topology, L0, t1, t2) {
  const count = posAttr.count;

  const rMinor = topology === 'cylinder' ? 2.5 : 1.2;
  const rMajor = 3.0;
  const currLu = THREE.MathUtils.lerp(L0, TWO_PI * rMinor, t1);
  const currLv = THREE.MathUtils.lerp(L0, TWO_PI * rMajor, t2);
  const invTwoPiT1 = t1 >= 1e-4 ? 1 / (TWO_PI * t1) : 0;
  const invTwoPiT2 = t2 >= 1e-4 ? 1 / (TWO_PI * t2) : 0;
  const zShiftU = rMinor * Math.sin(HALF_PI * t1);
  const zShiftV = rMajor * Math.sin(HALF_PI * t2);

  const rMobius = 2.4;
  const wMobius = THREE.MathUtils.lerp(L0, 2.5, t2);
  const rhoMobius =
    t2 >= 1e-4 ? THREE.MathUtils.lerp(L0, TWO_PI * rMobius, t2) / (TWO_PI * t2) : 0;
  const mobiusShiftX = rMobius * Math.sin(HALF_PI * t2);

  for (let i = 0; i < count; i++) {
    const u = baseUVs[i * 2];
    const v = baseUVs[i * 2 + 1];
    const uCentered = u - 0.5;
    const vCentered = v - 0.5;

    if (topology === 'plane') {
      posAttr.setXYZ(i, uCentered * L0, vCentered * L0, 0);
      continue;
    }

    // Faixa de Möbius: enrola em V com meia-torção (alpha = π·v·t2) antes de fechar
    if (topology === 'mobius') {
      const w = uCentered * wMobius;
      if (t2 < 1e-4) {
        posAttr.setXYZ(i, w, vCentered * L0, 0);
      } else {
        const phi = TWO_PI * vCentered * t2;
        const alpha = Math.PI * vCentered * t2;
        const cosAlpha = Math.cos(alpha);
        const sinPhi = Math.sin(phi);
        const cosPhi = Math.cos(phi);

        const x = w * cosAlpha * cosPhi + rhoMobius * (cosPhi - 1) + mobiusShiftX;
        const y = (rhoMobius + w * cosAlpha) * sinPhi;
        const z = w * Math.sin(alpha);
        posAttr.setXYZ(i, x, y, z);
      }
      continue;
    }

    // Plano Projetivo (ℝP²): mapeia o quadrado no hemisfério, projeta estereograficamente
    // para ℂ e aplica a imersão de Boy via polinômios complexos (z², z³, z⁴, z⁶)
    if (topology === 'rp2') {
      const xFlat = uCentered * L0;
      const yFlat = vCentered * L0;

      if (t2 < 1e-4) {
        posAttr.setXYZ(i, xFlat, yFlat, 0);
        continue;
      }

      const s = 2 * u - 1;
      const t = 2 * v - 1;
      const m = Math.max(Math.abs(s), Math.abs(t));

      let sx = 0;
      let sy = 0;
      let sz = 1;
      if (m > 1e-7) {
        const psi = Math.atan2(t, s);
        const colat = HALF_PI * m;
        const sinColat = Math.sin(colat);
        sx = sinColat * Math.cos(psi);
        sy = sinColat * Math.sin(psi);
        sz = Math.cos(colat);
      }

      const invDenom = 1 / (1 + sz);
      const a = sx * invDenom;
      const b = sy * invDenom;

      const a2 = a * a;
      const b2 = b * b;
      const ab = a * b;
      const z2r = a2 - b2;
      const z2i = 2 * ab;
      const z3r = z2r * a - z2i * b;
      const z3i = z2r * b + z2i * a;
      const z4r = z2r * z2r - z2i * z2i;
      const z4i = 2 * z2r * z2i;
      const z6r = z3r * z3r - z3i * z3i;
      const z6i = 2 * z3r * z3i;

      const pr = z6r + SQRT5 * z3r - 1;
      const pi = z6i + SQRT5 * z3i;
      const pMagSq = pr * pr + pi * pi;

      const oneMinusZ4r = 1 - z4r;
      const oneMinusZ4i = -z4i;
      const w1r = a * oneMinusZ4r - b * oneMinusZ4i;
      const w1i = a * oneMinusZ4i + b * oneMinusZ4r;
      const u1 = -1.5 * (w1i * pr - w1r * pi);

      const onePlusZ4r = 1 + z4r;
      const w2r = a * onePlusZ4r - b * z4i;
      const w2i = a * z4i + b * onePlusZ4r;
      const u2 = -1.5 * (w2r * pr + w2i * pi);

      const w3r = 1 + z6r;
      const w3i = z6i;
      const u3 = w3i * pr - w3r * pi - 0.5 * pMagSq;

      const normSq = u1 * u1 + u2 * u2 + u3 * u3;
      const scale = normSq > 1e-12 ? (1.65 * pMagSq) / normSq : 0;

      const bx = u1 * scale;
      const by = u3 * scale + 0.85;
      const bz = u2 * scale;

      posAttr.setXYZ(
        i,
        THREE.MathUtils.lerp(xFlat, bx, t2),
        THREE.MathUtils.lerp(yFlat, by, t2),
        THREE.MathUtils.lerp(0, bz, t2)
      );
      continue;
    }

    // Estágio 1 comum a Cilindro, Toro e Klein: dobra o eixo U em arco/tubo
    const theta = uCentered * TWO_PI * t1;
    const xCyl = t1 < 1e-4 ? uCentered * L0 : currLu * Math.sin(theta) * invTwoPiT1;
    const zRaw = t1 < 1e-4 ? 0 : currLu * (1 - Math.cos(theta)) * invTwoPiT1;
    const zCentered = zRaw - zShiftU;

    if (topology === 'cylinder') {
      posAttr.setXYZ(i, xCyl, vCentered * L0, zCentered);
    } else if (topology === 'torus') {
      const phi = vCentered * TWO_PI * t2;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);
      const yBend = t2 < 1e-4 ? vCentered * L0 : currLv * sinPhi * invTwoPiT2;
      const zBend = t2 < 1e-4 ? 0 : currLv * (1 - cosPhi) * invTwoPiT2;

      posAttr.setXYZ(
        i,
        xCyl,
        yBend - zCentered * sinPhi,
        zBend + zCentered * cosPhi - zShiftV
      );
    } else if (topology === 'klein') {
      // Garrafa de Klein (parametrização clássica em "garrafa"): interpola do cilindro para (kx, ky, kz)
      const yCyl = vCentered * L0;
      const ku = v * TWO_PI;
      const kv = u * TWO_PI;
      const halfKu = ku * 0.5;
      const cosKu = Math.cos(ku);
      const sinKu = Math.sin(ku);
      const sinHalfKu = Math.sin(halfKu);
      const cosKv = Math.cos(kv);
      const sinKv = Math.sin(kv);
      const tubeProfile = 2 * (1 - cosKu * 0.5);

      let kx;
      let kz;
      if (ku < Math.PI) {
        kx = 3 * cosKu * (1 + sinKu) + tubeProfile * cosKu * cosKv;
        kz = -8 * sinKu - tubeProfile * sinKu * cosKv;
      } else {
        kx = 3 * cosKu * (1 + sinKu) + tubeProfile * Math.cos(kv + Math.PI);
        kz = -8 * sinKu;
      }
      const ky = -tubeProfile * sinHalfKu * sinKv;

      posAttr.setXYZ(
        i,
        THREE.MathUtils.lerp(xCyl, kx * 0.4, t2),
        THREE.MathUtils.lerp(yCyl, ky * 0.4, t2),
        THREE.MathUtils.lerp(zCentered, kz * 0.4, t2)
      );
    }
  }

  posAttr.needsUpdate = true;
}
