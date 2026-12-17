// Tests du mouvement des dés.
import { describe, expect, it } from 'vitest'; // outils de test
import { Quaternion, Vector3 } from 'three'; // 3D
import { dureeJet, etatVol, planVol } from './mouvement'; // fonctions testées
import { FORMES } from './formes'; // formes
import { quaternionForFace } from './orientation'; // orientation

const suite = (): (() => number) => { let s = 3; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

describe('mouvement', () => {
  it("s'arrête exactement sur la place et l'orientation finales", () => {
    const v = planVol({ x: 2, z: -1 }, 5, suite()), fin = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.4);
    const e = etatVol(v, dureeJet([v]) + 0.01, fin, 1, 1.3);
    expect(e.fini).toBe(true); expect(e.x).toBe(2); expect(e.z).toBe(-1); expect(e.y).toBe(1); expect(e.q.angleTo(fin)).toBeLessThan(1e-9);
  });
  it('reste continu et ne passe jamais sous la table', () => {
    const v = planVol({ x: 0, z: 0 }, 5, suite()), fin = new Quaternion();
    let prec = etatVol(v, 0, fin, 1, 1.3);
    for (let t = 0.01; t < dureeJet([v]); t += 0.01) {
      const e = etatVol(v, t, fin, 1, 1.3);
      expect(e.y).toBeGreaterThanOrEqual(1 - 1e-9); expect(Math.hypot(e.x - prec.x, e.z - prec.z)).toBeLessThan(0.6); prec = e;
    }
  });
  it('le dé montre bien la face voulue vers le haut à l’arrivée', () => {
    for (const forme of ['d6', 'd8', 'd10', 'd12', 'd20'] as const) {
      const f = FORMES[forme].faces();
      f.forEach((face) => {
        const q = quaternionForFace(face.normal, face.up, 0.3);
        expect(face.normal.clone().applyQuaternion(q).y).toBeCloseTo(1, 6);
      });
    }
  });
});
