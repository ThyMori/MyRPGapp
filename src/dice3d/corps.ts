// Matière du corps d'un dé : un MeshPhysicalMaterial (reflets, vernis, métal) dont le SHADER est complété pour dessiner le motif
// (marbre, veines de bois, grain de pierre, pores d'os) en 3D à partir de la position dans le dé : aucune texture, aucune couture.
import { Color, MeshPhysicalMaterial, Vector3 } from 'three'; // matière
import { PARAMS_MATIERE, tonCreux, tonVeine, type Rgb } from './matieres'; // réglages
import type { Matiere } from '../table/des'; // matières

// Bruit de valeur 3D et fbm, puis le motif choisi par uMotif.
const FRAG_FONCTIONS = `
uniform float uMotif; uniform vec3 uGraine; uniform vec3 uVeine; uniform vec3 uCreux; uniform float uForce;
varying vec3 vObj;
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bruit(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int k = 0; k < 4; k++) { s += a * bruit(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
vec3 motif(vec3 base){
  vec3 p = vObj * 1.5 + uGraine;
  if (uMotif < 0.5) return base;
  if (uMotif < 1.5) { // marbré : bandes tordues par le bruit, fines fissures sombres
    float w = fbm(p * 1.2 + 1.8 * fbm(p * 0.8 + 3.1));
    float bande = sin((p.x * 1.1 + p.y * 0.8 + p.z * 0.6 + w * 6.0) * 2.6);
    vec3 c = mix(base, uVeine, smoothstep(-0.95, 0.85, bande) * uForce);
    float fissure = 1.0 - smoothstep(0.0, 0.09, abs(bande - 0.15));
    return mix(c, uCreux, fissure * 0.5);
  }
  if (uMotif < 2.5) { // bois : cernes autour d'un axe, fibres fines
    float r = length(p.xz + 0.35 * vec2(fbm(p * 1.5), fbm(p * 1.5 + 5.0))) * 5.0 + fbm(p * vec3(2.0, 0.6, 2.0)) * 2.5;
    float cerne = 0.5 + 0.5 * sin(r * 6.2831);
    float fibre = bruit(p * vec3(30.0, 2.0, 30.0));
    return mix(uCreux * 1.6, base * 1.12, cerne * 0.6 + 0.4) * (0.9 + 0.2 * fibre);
  }
  if (uMotif < 3.5) { // pierre : taches douces et grains clairs
    float n = fbm(p * 3.5);
    float grain = step(0.74, bruit(p * 16.0));
    return mix(base * (0.72 + 0.5 * n), uVeine, grain * 0.55 * uForce);
  }
  float n = fbm(p * 3.0); // os : ivoire un peu veiné, pores sombres
  float pore = step(0.86, bruit(p * 22.0));
  return mix(base * (0.9 + 0.2 * n), uCreux, pore * 0.5);
}
`;

// Fabrique la matière du corps. `graine` varie le motif d'un dé à l'autre.
export function materiauCorps(matiere: Matiere, couleur: Rgb, graine: number, reflets: number): MeshPhysicalMaterial {
  const p = PARAMS_MATIERE[matiere];
  const m = new MeshPhysicalMaterial({
    color: new Color().setRGB(couleur[0], couleur[1], couleur[2], 'srgb'), roughness: p.rugosite, metalness: p.metal,
    clearcoat: p.vernis, clearcoatRoughness: 0.12, transparent: p.opacite < 1, opacity: p.opacite, envMapIntensity: p.reflets * reflets,
  });
  const veine = tonVeine(couleur), creux = tonCreux(couleur);
  const l = (c: Rgb): Vector3 => { const k = new Color().setRGB(c[0], c[1], c[2], 'srgb'); return new Vector3(k.r, k.g, k.b); }; // couleurs en espace linéaire
  m.onBeforeCompile = (s) => {
    s.uniforms.uMotif = { value: p.motif }; s.uniforms.uGraine = { value: new Vector3(graine * 7.13, graine * 3.71, graine * 5.29) };
    s.uniforms.uVeine = { value: l(veine) }; s.uniforms.uCreux = { value: l(creux) }; s.uniforms.uForce = { value: p.veines };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_FONCTIONS}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = motif(diffuseColor.rgb);');
  };
  m.customProgramCacheKey = () => 'de3d-motif'; // un seul programme pour tous les dés
  return m;
}
