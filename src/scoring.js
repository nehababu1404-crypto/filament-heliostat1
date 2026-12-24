/**
 * Scoring & Star Rating Engine for Filament Heliostat.
 */

export const SCORE_WEIGHTS = {
  TERRITORY_COMPLETE: 500,
  VALVE_ACTIVATED: 100,
  MAX_ENERGY_BONUS: 300,
  NO_FRACTURE_BONUS: 150,
  NO_RESTART_BONUS: 100,
};

export function calculateLevelScore({
  regionsCompleted = 1,
  valvesActivated = 1,
  energyRemaining = 0,
  maxEnergy = 1,
  fractureHits = 0,
  restarts = 0,
}) {
  const safeMax = Math.max(1, maxEnergy);
  const ratio = Math.max(0, Math.min(1, energyRemaining / safeMax));

  const territoryPoints = regionsCompleted * SCORE_WEIGHTS.TERRITORY_COMPLETE;
  const valvePoints = valvesActivated * SCORE_WEIGHTS.VALVE_ACTIVATED;
  const energyBonus = Math.round(ratio * SCORE_WEIGHTS.MAX_ENERGY_BONUS);
  const noFractureBonus = fractureHits === 0 ? SCORE_WEIGHTS.NO_FRACTURE_BONUS : 0;
  const noRestartBonus = restarts === 0 ? SCORE_WEIGHTS.NO_RESTART_BONUS : 0;

  const total = territoryPoints + valvePoints + energyBonus + noFractureBonus + noRestartBonus;

  let stars = 1;
  if (fractureHits === 0 && ratio >= 0.32) {
    stars = 3;
  } else if (ratio >= 0.18 || fractureHits === 0) {
    stars = 2;
  }

  return {
    total,
    stars,
    ratio,
    breakdown: {
      territoryPoints,
      valvePoints,
      energyBonus,
      noFractureBonus,
      noRestartBonus,
    },
  };
}

export function getOverallRating(totalStars, maxStars = 18) {
  const pct = maxStars > 0 ? totalStars / maxStars : 0;
  if (pct >= 0.88) return 'APEX CRYOGENIC ARCHITECT';
  if (pct >= 0.66) return 'SENIOR PLANIMETER SPECIALIST';
  if (pct >= 0.44) return 'VAULT TECHNICIAN';
  return 'CERTIFIED OPERATOR';
}
