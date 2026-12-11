// Mifflin-St Jeor formula za bazalni metabolizam (kcal / dan)
export function calculateBMR({ spol = 'zenski', tezinaKg, visinaCm, godine }) {
  const w = Number(tezinaKg);
  const h = Number(visinaCm);
  const a = Number(godine);

  if (!w || !h || !a || w <= 0 || h <= 0 || a <= 0) return 0;

  const base = 10 * w + 6.25 * h - 5 * a;
  return Math.round(spol === 'muski' ? base + 5 : base - 161);
}

// Faktori aktivnosti za TDEE
export const ACTIVITY_FACTORS = {
  sedentarni: { label: 'Slabo kretanje (1–2x trening / sedmično)', factor: 1.375 },
  umjereni: { label: 'Umjereno aktivno (3–4x trening / sedmično)', factor: 1.55 },
  aktivni: { label: 'Visoka aktivnost (5–6x trening + posao u pokretu)', factor: 1.725 },
};

export function calculateTDEE(bmr, activityKey = 'umjereni') {
  if (!bmr) return 0;
  const factor = ACTIVITY_FACTORS[activityKey]?.factor ?? 1.55;
  return Math.round(bmr * factor);
}

// Ciljani kalorije i makrosi za Bulk, Deficit i Definiciju
// Kod deficita podržava izbor sedmičnog gubitka težine od 0.5 kg do 2.0 kg
export function calculateGoalNutrition(
  tdee,
  goalKey = 'definicija',
  tezinaKg = 70,
  weeklyLossKg = 0.5,
  spol = 'zenski'
) {
  if (!tdee) {
    return {
      targetCalories: 0,
      proteinG: 0,
      carbsG: 0,
      fatsG: 0,
      dailyDeltaKcal: 0,
      clampedToFloor: false,
      minSafeCalories: 1200,
    };
  }

  const w = Number(tezinaKg) || 70;
  const minSafeCalories = spol === 'muski' ? 1500 : 1200;

  let targetCalories = tdee;
  let dailyDeltaKcal = 0;
  let proteinPerKg = 1.8;
  let fatRatio = 0.25;
  let clampedToFloor = false;

  if (goalKey === 'deficit') {
    const pace = Math.min(2, Math.max(0.5, Number(weeklyLossKg) || 0.5));
    const desiredDeficit = Math.round((pace * 7700) / 7);
    const rawTarget = tdee - desiredDeficit;

    if (rawTarget < minSafeCalories) {
      targetCalories = minSafeCalories;
      clampedToFloor = true;
    } else {
      targetCalories = Math.round(rawTarget);
    }

    dailyDeltaKcal = Math.max(0, tdee - targetCalories);
    proteinPerKg = 2.0;
    fatRatio = 0.25;
  } else if (goalKey === 'definicija') {
    targetCalories = Math.max(minSafeCalories, Math.round(tdee - 250));
    dailyDeltaKcal = Math.max(0, tdee - targetCalories);
    proteinPerKg = 2.1;
    fatRatio = 0.25;
  } else if (goalKey === 'bulk') {
    targetCalories = Math.round(tdee + 350);
    dailyDeltaKcal = 350;
    proteinPerKg = 1.9;
    fatRatio = 0.25;
  }

  const proteinG = Math.round(w * proteinPerKg);
  const proteinCalories = proteinG * 4;
  const fatsG = Math.round((targetCalories * fatRatio) / 9);
  const fatCalories = fatsG * 9;
  const carbsG = Math.max(
    20,
    Math.round((targetCalories - proteinCalories - fatCalories) / 4)
  );

  return {
    targetCalories,
    proteinG,
    carbsG,
    fatsG,
    dailyDeltaKcal,
    clampedToFloor,
    minSafeCalories,
  };
}

/**
 * Procjena potrošenih kalorija za jednu vježbu (npr. 3 x 12 Lat Pulldown na 83 kg tjelesne mase)
 */
export function calculateExerciseCalories({
  met = 5.0,
  userWeightKg,
  workingWeightKg = 0,
  sets = 3,
  reps = 10,
  restSecondsPerSet = 60,
}) {
  const bodyWeight = Number(userWeightKg);
  const numSets = Math.max(1, Number(sets) || 1);
  const numReps = Math.max(1, Number(reps) || 1);
  const workWeight = Number(workingWeightKg) || 0;

  if (!bodyWeight || bodyWeight <= 0) return 0;

  const activeWorkMinutes = (numSets * numReps * 3.5) / 60;
  const restMinutes =
    (Math.max(0, numSets - 1) * Number(restSecondsPerSet || 60)) / 60;
  const totalMinutes = activeWorkMinutes + restMinutes * 0.45;

  const loadRatio =
    workWeight > 0 ? Math.min(1.35, Math.max(0.85, workWeight / bodyWeight)) : 1;
  const adjustedMet = met * (0.85 + 0.15 * loadRatio);

  const kcal = ((adjustedMet * 3.5 * bodyWeight) / 200) * totalMinutes;
  return Math.max(1, Math.round(kcal));
}