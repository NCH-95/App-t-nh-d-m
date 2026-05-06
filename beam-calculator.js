/**
 * beam-calculator.js
 * Core calculation engine for BeamCalc Pro
 * Supports: Simply Supported, Cantilever, Fixed-Pinned, Fixed-Fixed
 * Loads: Point Load, UDL, Concentrated Moment
 */

class BeamCalculator {
  constructor() {
    this.N = 500; // number of segments for numerical integration
  }

  /**
   * Main calculation entry point
   * @param {Object} params - beam parameters
   * @returns {Object} results
   */
  calculate(params) {
    const { beamType, L, loads, EI } = params;

    // Normalize loads (convert positions from % if needed)
    const normalizedLoads = loads.map(ld => ({ ...ld }));

    let reactions = {};
    let shear = [];
    let moment = [];
    let deflection = [];

    switch (beamType) {
      case 'simply':
        reactions = this._reactionsSimply(L, normalizedLoads);
        break;
      case 'cantilever':
        reactions = this._reactionsCantilever(L, normalizedLoads);
        break;
      case 'fixedPinned':
        reactions = this._reactionsFixedPinned(L, normalizedLoads);
        break;
      case 'fixedFixed':
        reactions = this._reactionsFixedFixed(L, normalizedLoads);
        break;
      default:
        reactions = this._reactionsSimply(L, normalizedLoads);
    }

    // Build shear force and bending moment arrays
    const xs = this._linspace(0, L, this.N);
    shear   = this._buildShear(xs, L, normalizedLoads, reactions, beamType);
    moment  = this._buildMoment(xs, shear, L);
    deflection = this._buildDeflection(xs, moment, EI, beamType);

    // Extremes
    const Vmax = Math.max(...shear.map(Math.abs));
    const Mmax = Math.max(...moment.map(Math.abs));
    const ymax = Math.max(...deflection.map(Math.abs));

    const iMmax = moment.map(Math.abs).indexOf(Math.max(...moment.map(Math.abs)));
    const xMmax = xs[iMmax];

    return {
      reactions,
      xs,
      shear,
      moment,
      deflection,
      Vmax,
      Mmax,
      ymax,
      xMmax,
    };
  }

  // ── REACTIONS ────────────────────────────────────────────────

  _reactionsSimply(L, loads) {
    let RA = 0, RB = 0, MA = 0, MB = 0;
    for (const ld of loads) {
      if (ld.type === 'P') {
        const P = ld.P, a = ld.a;
        const b = L - a;
        RB += P * a / L;
        RA += P * b / L;
      } else if (ld.type === 'W') {
        // UDL from a to b
        const w = ld.w, a = ld.a1, b = ld.a2;
        const len = b - a;
        const Ftotal = w * len;
        const xc = (a + b) / 2;
        RB += Ftotal * xc / L;
        RA += Ftotal * (L - xc) / L;
      } else if (ld.type === 'M') {
        // Concentrated moment
        const Mo = ld.Mo, a = ld.a;
        RB += Mo / L;
        RA -= Mo / L;
      }
    }
    return { RA, RB, MA, MB };
  }

  _reactionsCantilever(L, loads) {
    // Fixed at A (x=0), free at B
    let RA = 0, MA = 0;
    for (const ld of loads) {
      if (ld.type === 'P') {
        RA += ld.P;
        MA += ld.P * ld.a;
      } else if (ld.type === 'W') {
        const w = ld.w, a = ld.a1, b = ld.a2;
        const F = w * (b - a);
        RA += F;
        MA += F * (a + b) / 2;
      } else if (ld.type === 'M') {
        MA += ld.Mo;
      }
    }
    return { RA, RB: 0, MA, MB: 0 };
  }

  _reactionsFixedPinned(L, loads) {
    // Fixed at A, pin at B — use force method (compatibility)
    // Remove B as redundant, compute deflection at B from released structure (cantilever)
    // then find RB to bring back to zero
    let EI_unit = 1; // relative, will scale
    // Deflection at free end of cantilever due to loads:
    let deltaB_loads = 0;
    for (const ld of loads) {
      if (ld.type === 'P') {
        const P = ld.P, a = ld.a;
        // Deflection at x=L for cantilever fixed at A with P at x=a
        // y(L) = P*a²*(3L-a)/(6EI)
        deltaB_loads += P * a * a * (3 * L - a) / 6;
      } else if (ld.type === 'W') {
        const w = ld.w, a1 = ld.a1, a2 = ld.a2;
        // Numerical: integrate moment contribution
        const n = 100;
        const dx = (a2 - a1) / n;
        for (let i = 0; i < n; i++) {
          const xi = a1 + i * dx + dx / 2;
          // equivalent point load dP = w*dx at xi
          deltaB_loads += w * dx * xi * xi * (3 * L - xi) / 6;
        }
      } else if (ld.type === 'M') {
        const Mo = ld.Mo, a = ld.a;
        // y(L) = Mo*a*(2L-a)/(2EI) - but use numerical below
        deltaB_loads += Mo * a * (2 * L - a) / 2;
      }
    }
    // Flexibility at B due to unit load at B on cantilever: fBB = L³/3EI
    const fBB = L * L * L / 3;
    const RB = deltaB_loads / fBB;

    // Now find RA, MA from equilibrium
    let sumFy = 0, sumM = 0;
    for (const ld of loads) {
      if (ld.type === 'P')  { sumFy += ld.P; sumM += ld.P * ld.a; }
      else if (ld.type === 'W') {
        const F = ld.w * (ld.a2 - ld.a1);
        sumFy += F; sumM += F * (ld.a1 + ld.a2) / 2;
      } else if (ld.type === 'M') { sumM += ld.Mo; }
    }
    const RA = sumFy - RB;
    const MA = sumM - RB * L;
    return { RA, RB, MA, MB: 0 };
  }

  _reactionsFixedFixed(L, loads) {
    // Both ends fixed: 2 redundants (MB, RB)
    // Use force method with released structure = cantilever at A
    // Compatibility: y(L)=0, θ(L)=0
    // Solve: [f11 f12; f21 f22] * [RB; MB] = [Δ1; Δ2]
    // f11=L³/3, f12=-L²/2, f21=-L²/2, f22=L (flexibility matrix for cantilever)

    let delta1 = 0, delta2 = 0; // deflection and slope at B from loads (cantilever)
    for (const ld of loads) {
      if (ld.type === 'P') {
        const P = ld.P, a = ld.a;
        // deflection at L: P*a²*(3L-a)/6
        // slope at L:     P*a²/2
        delta1 += P * a * a * (3 * L - a) / 6;
        delta2 += P * a * a / 2;
      } else if (ld.type === 'W') {
        const w = ld.w, a1 = ld.a1, a2 = ld.a2;
        const n = 100;
        const dx = (a2 - a1) / n;
        for (let i = 0; i < n; i++) {
          const xi = a1 + i * dx + dx / 2;
          delta1 += w * dx * xi * xi * (3 * L - xi) / 6;
          delta2 += w * dx * xi * xi / 2;
        }
      } else if (ld.type === 'M') {
        const Mo = ld.Mo, a = ld.a;
        delta1 += Mo * a * (2 * L - a) / 2;
        delta2 += Mo * a;
      }
    }

    // f matrix (cantilever flexibility)
    const f11 = L * L * L / 3;
    const f12 = -L * L / 2;
    const f21 = -L * L / 2;
    const f22 = L;

    // Solve 2x2 system: F*X = D
    const det = f11 * f22 - f12 * f21;
    const RB = (f22 * delta1 - f12 * delta2) / det;
    const MB = (-f21 * delta1 + f11 * delta2) / det;

    let sumFy = 0, sumM = 0;
    for (const ld of loads) {
      if (ld.type === 'P')  { sumFy += ld.P; sumM += ld.P * ld.a; }
      else if (ld.type === 'W') {
        const F = ld.w * (ld.a2 - ld.a1);
        sumFy += F; sumM += F * (ld.a1 + ld.a2) / 2;
      } else if (ld.type === 'M') { sumM += ld.Mo; }
    }
    const RA = sumFy - RB;
    const MA = sumM - RB * L + MB;
    return { RA, RB, MA, MB };
  }

  // ── INTERNAL FORCES ──────────────────────────────────────────

  _buildShear(xs, L, loads, reactions, beamType) {
    const { RA, MA } = reactions;
    return xs.map(x => {
      let V = 0;

      // Reaction at A
      if (beamType === 'cantilever') {
        V += RA; // upward
      } else {
        V += RA;
      }

      // Contributions from loads to the left of x
      for (const ld of loads) {
        if (ld.type === 'P') {
          if (ld.a <= x) V -= ld.P;
        } else if (ld.type === 'W') {
          const start = ld.a1, end = ld.a2, w = ld.w;
          if (x >= start) {
            const covered = Math.min(x, end) - start;
            if (covered > 0) V -= w * covered;
          }
        } else if (ld.type === 'M') {
          // moment doesn't affect shear
        }
      }
      return V;
    });
  }

  _buildMoment(xs, shear, L) {
    // Integrate shear to get moment
    const M = new Array(xs.length).fill(0);
    for (let i = 1; i < xs.length; i++) {
      const dx = xs[i] - xs[i - 1];
      M[i] = M[i - 1] + (shear[i - 1] + shear[i]) / 2 * dx;
    }
    return M;
  }

  _buildDeflection(xs, moment, EI, beamType) {
    const N = xs.length;
    const y = new Array(N).fill(0);
    const theta = new Array(N).fill(0);

    // Integrate M/EI twice to get deflection
    // First integration: slope (theta)
    for (let i = 1; i < N; i++) {
      const dx = xs[i] - xs[i - 1];
      theta[i] = theta[i - 1] + (moment[i - 1] + moment[i]) / 2 / EI * dx;
    }

    // Second integration: deflection
    for (let i = 1; i < N; i++) {
      const dx = xs[i] - xs[i - 1];
      y[i] = y[i - 1] + (theta[i - 1] + theta[i]) / 2 * dx;
    }

    // Apply boundary conditions
    if (beamType === 'simply') {
      // y(0) = 0, y(L) = 0 → correct slope
      const correction = -y[N - 1] / xs[N - 1];
      for (let i = 0; i < N; i++) {
        y[i] += correction * xs[i];
      }
    } else if (beamType === 'cantilever') {
      // y(0) = 0, theta(0) = 0 — already satisfied by initial conditions
      // flip sign (cantilever deflects downward)
    } else if (beamType === 'fixedPinned') {
      // y(0)=0, y(L)=0, theta(0)=0
      const correction = -y[N - 1] / xs[N - 1];
      for (let i = 0; i < N; i++) {
        y[i] += correction * xs[i];
      }
    } else if (beamType === 'fixedFixed') {
      // y(0)=0, y(L)=0, theta(0)=0
      const correction = -y[N - 1] / xs[N - 1];
      for (let i = 0; i < N; i++) {
        y[i] += correction * xs[i];
      }
    }

    return y;
  }

  // ── CROSS-SECTION PROPERTIES ──────────────────────────────────

  static sectionProps(sectionType, dims) {
    let I, W, A;
    switch (sectionType) {
      case 'rect': {
        const b = dims.b / 1000, h = dims.h / 1000; // mm → m
        A = b * h;
        I = b * h * h * h / 12;
        W = I / (h / 2);
        break;
      }
      case 'circle': {
        const r = dims.D / 2 / 1000;
        A = Math.PI * r * r;
        I = Math.PI * r * r * r * r / 4;
        W = I / r;
        break;
      }
      case 'ibeam': {
        const H = dims.H / 1000, B = dims.B / 1000;
        const tf = dims.tf / 1000, tw = dims.tw / 1000;
        const hw = H - 2 * tf;
        A = 2 * B * tf + hw * tw;
        I = (B * H * H * H - (B - tw) * hw * hw * hw) / 12;
        W = I / (H / 2);
        break;
      }
      default:
        A = 0; I = 1e-6; W = 1e-6;
    }
    return { I, W, A };
  }

  // ── UTILITIES ────────────────────────────────────────────────

  _linspace(start, end, n) {
    const arr = [];
    for (let i = 0; i < n; i++) {
      arr.push(start + (end - start) * i / (n - 1));
    }
    return arr;
  }
}
