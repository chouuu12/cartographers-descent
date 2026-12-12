// lantern.js — oil, light and the three route-changing tools. Oil is
// the cost of a wrong turn: it burns with every step, the light radius
// shrinks as it runs low, and an empty lantern leaves you charting by
// touch. Chalk marks the way back, the compass pulse points at the
// exit for a breath, and a powder charge opens a cracked wall.

export function createLantern(config) {
  return {
    oil: config.oil,
    maxOil: 100,
    chalk: 6,
    charges: 1,
    compassReadyAt: 0,
    compassCooldownMs: 8000,
    flickerSeed: Math.random() * 1000,
  };
}

export function burnOilForStep(lantern) {
  lantern.oil = Math.max(0, lantern.oil - 0.22);
}

export function burnOilOverTime(lantern, dtMs) {
  lantern.oil = Math.max(0, lantern.oil - dtMs * 0.00035);
}

export function refillOil(lantern, amount) {
  lantern.oil = Math.min(lantern.maxOil, lantern.oil + amount);
}

export function lightRadiusCells(config, lantern, nowMs) {
  const oilFactor = lantern.oil <= 0 ? 0.34
    : 0.55 + 0.45 * Math.min(1, lantern.oil / 45);
  const flicker = 1 + Math.sin(nowMs * 0.011 + lantern.flickerSeed) * 0.03
    + Math.sin(nowMs * 0.037) * 0.015;
  return config.light * oilFactor * flicker;
}

export function oilState(lantern) {
  if (lantern.oil <= 0) return 'empty';
  if (lantern.oil < 18) return 'low';
  return 'lit';
}

export function tryCompassPulse(lantern, nowMs) {
  if (nowMs < lantern.compassReadyAt) return false;
  lantern.compassReadyAt = nowMs + lantern.compassCooldownMs;
  return true;
}

export function compassCooldownFraction(lantern, nowMs) {
  const left = lantern.compassReadyAt - nowMs;
  if (left <= 0) return 1;
  return 1 - left / lantern.compassCooldownMs;
}
