// =============================================================================
// quadrature.js — Gauss-Legendre and Gauss-Hermite quadrature tables, and a rule for the inverse square root of a matrix
// =============================================================================
// 20-point nodes and weights on [-1, 1]; Σ w = 2. The nodes are the roots of P₂₀(x).
// Exact for polynomials up to degree 39; tests.js checks that, so a mistyped digit is found.
// Used by utils.js (bivariate normal CDF), selection.js and glmm-core.js.
//
// 30-point Gauss-Hermite rule for ∫ f(x) exp(−x²) dx over the whole line; Σ w = √π. The nodes are the roots of H₃₀(x).
// Exact for polynomials up to degree 59, also checked in tests.js. Used by glmm-core.js.
//
// inverseRootRule(kc), with the Jacobi elliptic functions it needs: λ^(−½) as a sum of fractions. Used by robust.js.
const X = [
  0.076526521133497338, 0.22778585114164507, 0.37370608871541955, 0.51086700195082713, 0.63605368072651502,
  0.7463319064601508,   0.83911697182221878, 0.91223442825132595, 0.96397192727791381, 0.993128599185095,
];
const W = [
  0.15275338713072628, 0.14917298647260424,  0.1420961093183824,  0.13168863844917689,  0.11819453196151861,
  0.10193011981724071, 0.083276741576704713, 0.06267204833410879, 0.040601429800386446, 0.017614007139150893,
];
export const GL20_X = [...X.map(x => -x).reverse(), ...X];
export const GL20_W = [...W.slice().reverse(), ...W];

const HX = [
  0.20112857654887148, 0.60392105862555234, 1.0083382710467235, 1.4155278001981886, 1.826741143603688,
  2.2433914677615041, 2.667132124535617, 3.0999705295864417, 3.54444387315535, 4.0039086038612286,
  4.4830553570925185, 4.9889189685899442, 5.5331471515674959, 6.1382792201239349, 6.8633452935298918,
];
const HW = [
  0.38639488954181384, 0.28013093083921264, 0.14673584754089011, 0.055144176870234249, 0.014703829704826683,
  0.0027379224730676587, 0.0003483101243186855, 2.9387252289229877e-05, 1.5790948873247103e-06, 5.1085224507759461e-08,
  9.1785804243785277e-10, 8.106186297463044e-12, 2.8786070805487061e-14, 2.8103336027509036e-17, 2.9082547001312263e-21,
];
export const GH30_X = [...HX.map(x => -x).reverse(), ...HX];
export const GH30_W = [...HW.slice().reverse(), ...HW];

// The Jacobi elliptic functions { sn, cn, dn } of u, for the parameter 1 − kc² (0 < kc ≤ 1): Bulirsch's method (1965, Numerische Mathematik 7, 78–90), with the arithmetic-geometric
// mean of 1 and kc. It takes kc itself, because 1 − kc² has no digits of kc left if kc is small. `K` is the quarter period, where sn = 1; u is given as a share of it (0 < share ≤ 1).
export function jacobiElliptic(share, kc) {
  const as = [], gs = [];
  let a = 1, g = kc;
  for (;;) { as.push(a); gs.push(g); if (Math.abs(a - g) <= 1e-9 * a) break; [a, g] = [(a + g) / 2, Math.sqrt(a * g)]; }       // then the next mean is exact
  const mean = (a + g) / 2, angle = Math.PI / 2 * share, K = Math.PI / (2 * mean);
  let ratio = Math.cos(angle) / Math.sin(angle), c = mean * ratio, dn = 1;                                                    // c becomes cn/sn
  for (let i = as.length - 1; i >= 0; i--) { ratio *= c; c *= dn; dn = (gs[i] + ratio) / (as[i] + ratio); ratio = c / as[i]; }
  const sn = 1 / Math.sqrt(1 + c * c);
  return { sn, cn: c * sn, dn, K };
}

// λ^(−½) ≈ Σⱼ weights[j] / (λ + poles[j]) for every λ from kc² to 1, with an error of about 1e-15 (relative): "Method 3" of Hale, Higham & Trefethen (2008, SIAM Journal on Numerical
// Analysis 46, 2505–2523), eqs. 4.3 to 4.5, for the inverse root: without their factor A in front. With M = 1 and m = kc², sn, cn and dn at uⱼ = (j − ½)·K/N, where K is their K′:
//   pole m·(sn/cn)²,  weight 2K√m/(πN) · dn/cn²
// So for a symmetric matrix B with its eigenvalues in that range, B^(−½) ≈ Σⱼ weights[j] · (B + poles[j]·I)⁻¹, without eigenvectors. All poles and weights are positive.
// The number of points N from the rate of their eq. 4.7, exp(−2π²N/(ln(M/m) + 3)), down to 1e-16, and 2 more: 8 for a range of 1, 77 for one of 1e16.
export function inverseRootRule(kc) {
  const N = Math.ceil(Math.log(1e16) * (3 - 2 * Math.log(kc)) / (2 * Math.PI ** 2)) + 2, poles = [], weights = [];
  for (let j = 1; j <= N; j++) {
    const { sn, cn, dn, K } = jacobiElliptic((j - 0.5) / N, kc);
    poles.push((kc * sn / cn) ** 2);
    weights.push(2 * K * kc / (Math.PI * N) * dn / cn ** 2);
  }
  return { poles, weights };
}
