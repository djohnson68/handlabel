/**
 * Wilson score interval for binomial proportions.
 *
 * The audit's pass/fail gate uses the lower bound: a rate of (k/n)
 * with a 95% confidence interval whose lower bound exceeds the
 * threshold is what counts as "passes."
 *
 * Reference: Wilson EB (1927). "Probable inference, the law of
 * succession, and statistical inference." J Amer Stat Assoc 22:209-212.
 */

const Z_95 = 1.96;

export function wilsonLower(successes: number, n: number, z = Z_95): number {
  if (n === 0) return 0;
  const p = successes / n;
  const denom = 1 + (z * z) / n;
  const centre = p + (z * z) / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return (centre - margin) / denom;
}

export function wilsonUpper(successes: number, n: number, z = Z_95): number {
  if (n === 0) return 1;
  const p = successes / n;
  const denom = 1 + (z * z) / n;
  const centre = p + (z * z) / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return (centre + margin) / denom;
}

export interface CI {
  rate: number;
  lower: number;
  upper: number;
  successes: number;
  n: number;
}

export function wilsonCI(successes: number, n: number, z = Z_95): CI {
  return {
    rate: n === 0 ? 0 : successes / n,
    lower: wilsonLower(successes, n, z),
    upper: wilsonUpper(successes, n, z),
    successes,
    n,
  };
}
