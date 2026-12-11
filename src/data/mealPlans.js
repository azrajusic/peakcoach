export const GOAL_GUIDES = {
  bulk: {
    id: 'bulk',
    naslov: 'Bulk (Izgradnja mišićne mase)',
    kalorijskiPristup: 'Blagi suficit (+300 do +400 kcal iznad TDEE)',
    ishrana: [
      'Ciljaj oko 1.8–2.0 g proteina po kg tjelesne mase dnevno.',
      'Ugljikohidrati su glavni izvor energije za težak trening snage (riža, zob, krompir, tjestenina, voće).',
      'Zdrave masti (maslinovo ulje, orašasti plodovi, jaja, riba) drži na umjerenom nivou za hormonalnu ravnotežu.',
      'Prati težinu sedmično — idealan tempo je oko 0.25–0.5 kg sedmično da višak bude što čistiji.',
    ],
    trening: [
      'Fokus na progresivno opterećenje (dodavanje ponavljanja ili kilaže kroz sedmice) u glavnim vježbama za noge, leđa, prsa i core.',
      'Trening snage 4–5x sedmično uz dovoljno odmora i sna (7–9 h).',
      'Kardio drži umjereno (2–3x sedmično kraće sesije ili šetnja) radi kondicije i apetita.',
    ],
  },
  definicija: {
    id: 'definicija',
    naslov: 'Definicija (Očuvanje mišića i bolji tonus)',
    kalorijskiPristup: 'Blagi deficit (-200 do -300 kcal ispod TDEE)',
    ishrana: [
      'Visok unos proteina (~2.0–2.2 g po kg tjelesne mase) štiti mišićnu masu dok se smanjuje masno tkivo.',
      'Ugljikohidrate rasporedi oko treninga za snagu i performanse, uz dovoljno vlakana i povrća za sitost.',
      'Pij dovoljno vode i drži unos elektrolita stabilnim, posebno tokom intenzivnijih treninga.',
    ],
    trening: [
      'Zadrži radne težine na treningu snage što je moguće bliže maksimumu — to signalizira tijelu da zadrži mišiće.',
      'Kombinuj trening snage (3–5x sedmično) sa 2–3x kardio sesije (bicikl, orbitrek, brzi hod ili intervali).',
    ],
  },
  deficit: {
    id: 'deficit',
    naslov: 'Deficit (Smanjenje tjelesne mase)',
    kalorijskiPristup: 'Umjereni deficit (-400 do -500 kcal ispod TDEE)',
    ishrana: [
      'Baziraj obroke na namirnicama velike zapremine i niže kalorijske gustoće (povrće, nemasno meso, jaja, grčki jogurt/posni sir, mahunarke).',
      'Drži proteine visokim (~2.0 g/kg) da smanjiš osjećaj gladi i gubitak mišićne mase.',
      'Izbjegavaj tečne kalorije i previše dodatnih ulja/grickalica koje lako probiju budžet.',
    ],
    trening: [
      'Trening snage 3–4x sedmično za cijelo tijelo ili podijeljene grupe (noge, leđa, prsa, core).',
      'Dnevni koraci / šetnja + 2–4 kardio treninga sedmično kao održiv način povećanja potrošnje.',
    ],
  },
};

const DAYS_OF_WEEK = [
  'Ponedjeljak',
  'Utorak',
  'Srijeda',
  'Četvrtak',
  'Petak',
  'Subota',
  'Nedjelja',
];

const DAILY_MEAL_SLOTS = [
  { slot: 'Doručak', share: 0.25 },
  { slot: 'Ručak', share: 0.35 },
  { slot: 'Užina', share: 0.15 },
  { slot: 'Večera', share: 0.25 },
];

const MEAL_OPTIONS_BY_GOAL = {
  bulk: [
    // Pon
    [
      { naziv: 'Zobena kaša sa mlijekom, bananom, puterom od kikirikija i whey/sir', p: 0.22, c: 0.52, f: 0.26 },
      { naziv: 'Piletina na grillu, basmati riža, maslinovo ulje i zelena salata', p: 0.32, c: 0.46, f: 0.22 },
      { naziv: 'Grčki jogurt + šaka badema i med', p: 0.28, c: 0.36, f: 0.36 },
      { naziv: 'Losos ili junetina, krompir iz rerne i brokula', p: 0.32, c: 0.42, f: 0.26 },
    ],
    // Uto
    [
      { naziv: '3–4 jaja, integralni tost, sir i paradajz', p: 0.28, c: 0.42, f: 0.3 },
      { naziv: 'Ćuretina ili junetina, tjestenina i sos od paradajza', p: 0.3, c: 0.48, f: 0.22 },
      { naziv: 'Smoothie sa bananom, zobenim pahuljicama i kefirom', p: 0.24, c: 0.54, f: 0.22 },
      { naziv: 'Piletina, kus-kus ili bulgur i tikvice', p: 0.34, c: 0.44, f: 0.22 },
    ],
    // Sri
    [
      { naziv: 'Proteinske palačinke sa zobenim brašnom i voćem', p: 0.28, c: 0.5, f: 0.22 },
      { naziv: 'Riba (oslić/skuša), pire krompir i kupus salata', p: 0.32, c: 0.45, f: 0.23 },
      { naziv: 'Posni sir / skyr sa orasima i jabukom', p: 0.34, c: 0.34, f: 0.32 },
      { naziv: 'Juneći steak ili ćevapi bez viška masnoće, riža i paprika', p: 0.34, c: 0.42, f: 0.24 },
    ],
    // Čet
    [
      { naziv: 'Zobene pahuljice, čia sjemenke, borovnice i mlijeko', p: 0.24, c: 0.52, f: 0.24 },
      { naziv: 'Piletina, slatki krompir (batat) i miks povrća', p: 0.33, c: 0.46, f: 0.21 },
      { naziv: 'Raženi sendvič sa purećim prsima i avokadom', p: 0.28, c: 0.44, f: 0.28 },
      { naziv: 'Tunjvina/riba, integralna riža i mahune', p: 0.35, c: 0.45, f: 0.2 },
    ],
    // Pet
    [
      { naziv: 'Omlet od 3 jaja sa spanaćem, feti sirom i hljebom', p: 0.28, c: 0.4, f: 0.32 },
      { naziv: 'Piletina sa kari sosom, riža i karfiol', p: 0.32, c: 0.46, f: 0.22 },
      { naziv: 'Jogurt + šaka lješnjaka i banana', p: 0.25, c: 0.46, f: 0.29 },
      { naziv: 'Mljevena junetina ili piletina, krompir i salata', p: 0.34, c: 0.42, f: 0.24 },
    ],
    // Sub
    [
      { naziv: 'Tost sa jajima, sirom i voćni tanjir', p: 0.27, c: 0.46, f: 0.27 },
      { naziv: 'Pileći file, riža i grilovano povrće', p: 0.34, c: 0.45, f: 0.21 },
      { naziv: 'Posni sir + bademi + med', p: 0.34, c: 0.34, f: 0.32 },
      { naziv: 'Riba po izboru, krompir salata i maslinovo ulje', p: 0.32, c: 0.43, f: 0.25 },
    ],
    // Ned
    [
      { naziv: 'Zobena kaša sa kakaom, medom i bademima', p: 0.24, c: 0.5, f: 0.26 },
      { naziv: 'Piletina ili teletina, riža i sezonsko povrće', p: 0.34, c: 0.45, f: 0.21 },
      { naziv: 'Grčki jogurt i voće', p: 0.3, c: 0.45, f: 0.25 },
      { naziv: 'Jaja / tunjevina sa integralnim hljebom i povrćem', p: 0.33, c: 0.42, f: 0.25 },
    ],
  ],
  definicija: [
    [
      { naziv: 'Zobene pahuljice, grčki jogurt i bobičasto voće', p: 0.32, c: 0.44, f: 0.24 },
      { naziv: 'Pileća prsa, riža, brokula i maslinovo ulje', p: 0.4, c: 0.38, f: 0.22 },
      { naziv: 'Posni sir / skyr i krastavac/paprika', p: 0.45, c: 0.3, f: 0.25 },
      { naziv: 'File bijele ribe ili oslića, tikvice i krompir', p: 0.42, c: 0.36, f: 0.22 },
    ],
    [
      { naziv: '2 cijela jaja + 2 bjelanjka, integralni tost i svježi sir', p: 0.36, c: 0.38, f: 0.26 },
      { naziv: 'Ćureći file, bulgur ili riža i kupus salata', p: 0.4, c: 0.38, f: 0.22 },
      { naziv: 'Grčki jogurt + pola banane', p: 0.36, c: 0.42, f: 0.22 },
      { naziv: 'Piletina sa povrćem iz woka i manja porcija riže', p: 0.42, c: 0.35, f: 0.23 },
    ],
    [
      { naziv: 'Proteinska zobena kaša sa cimetom i jabukom', p: 0.34, c: 0.44, f: 0.22 },
      { naziv: 'Losos ili pastrmka, batat i zelena salata', p: 0.36, c: 0.36, f: 0.28 },
      { naziv: 'Kefir ili jogurt + šaka badema (10–12 kom)', p: 0.32, c: 0.34, f: 0.34 },
      { naziv: 'Pureći medaljoni, karfiol pire i boranija', p: 0.44, c: 0.32, f: 0.24 },
    ],
    [
      { naziv: 'Jaja na oko bez viška ulja, raženi hljeb i paradajz', p: 0.35, c: 0.38, f: 0.27 },
      { naziv: 'Piletina, integralna tjestenina i tikvice', p: 0.38, c: 0.4, f: 0.22 },
      { naziv: 'Posni sir sa začinskim biljem i rotkvicama', p: 0.45, c: 0.28, f: 0.27 },
      { naziv: 'Tunjevina u vodi, miks salata i maslinovo ulje', p: 0.44, c: 0.3, f: 0.26 },
    ],
    [
      { naziv: 'Grčki jogurt, zobene pahuljice i maline', p: 0.34, c: 0.43, f: 0.23 },
      { naziv: 'Piletina na žaru, krompir i šopska/zelena salata', p: 0.4, c: 0.38, f: 0.22 },
      { naziv: 'Kuhana jaja + krastavac', p: 0.42, c: 0.2, f: 0.38 },
      { naziv: 'Riba i dinstano povrće (brokula, mrkva)', p: 0.42, c: 0.35, f: 0.23 },
    ],
    [
      { naziv: 'Omlet sa povrćem i kriška integralnog hljeba', p: 0.35, c: 0.38, f: 0.27 },
      { naziv: 'Pileći file, riža i svježa salata', p: 0.4, c: 0.38, f: 0.22 },
      { naziv: 'Posni sir ili skyr + bobičasto voće', p: 0.44, c: 0.32, f: 0.24 },
      { naziv: 'Nemasan biftek/piletina, tikvice i salata', p: 0.44, c: 0.3, f: 0.26 },
    ],
    [
      { naziv: 'Zobena kaša sa proteinom i voćem', p: 0.36, c: 0.42, f: 0.22 },
      { naziv: 'Piletina ili ćuretina, riža i povrće', p: 0.4, c: 0.38, f: 0.22 },
      { naziv: 'Grčki jogurt', p: 0.38, c: 0.34, f: 0.28 },
      { naziv: 'Riba sa limunom, salata i malo maslinovog ulja', p: 0.42, c: 0.32, f: 0.26 },
    ],
  ],
  deficit: [
    [
      { naziv: 'Omlet od 2 jaja + bjelanjci, špinat i kriška integralnog hljeba', p: 0.38, c: 0.35, f: 0.27 },
      { naziv: 'Pileća prsa, velika porcija salate i manja porcija riže', p: 0.44, c: 0.34, f: 0.22 },
      { naziv: 'Grčki jogurt (0%–2% masti) + bobičasto voće', p: 0.44, c: 0.38, f: 0.18 },
      { naziv: 'Riba ili piletina na grillu + brokula i tikvice', p: 0.46, c: 0.3, f: 0.24 },
    ],
    [
      { naziv: 'Posni sir / skyr sa zobenim pahuljicama i cimetom', p: 0.44, c: 0.36, f: 0.2 },
      { naziv: 'Ćureći file, kupus/zelena salata i krompir', p: 0.44, c: 0.35, f: 0.21 },
      { naziv: 'Jabuka + šaka badema ili jogurt', p: 0.32, c: 0.44, f: 0.24 },
      { naziv: 'Piletina sa povrćem i salatom', p: 0.46, c: 0.3, f: 0.24 },
    ],
    [
      { naziv: '2 kuhana jaja, svježi sir i krastavac/paradajz', p: 0.4, c: 0.26, f: 0.34 },
      { naziv: 'Oslić ili oslić/piletina, riža i tikvice', p: 0.45, c: 0.35, f: 0.2 },
      { naziv: 'Grčki jogurt', p: 0.45, c: 0.32, f: 0.23 },
      { naziv: 'Pureći file + povrće na pari i salata', p: 0.46, c: 0.3, f: 0.24 },
    ],
    [
      { naziv: 'Zobene pahuljice + whey/posni sir + bobičasto voće', p: 0.38, c: 0.4, f: 0.22 },
      { naziv: 'Piletina, integralna tjestenina (manja porcija) i povrće', p: 0.42, c: 0.36, f: 0.22 },
      { naziv: 'Posni sir + krastavac', p: 0.48, c: 0.26, f: 0.26 },
      { naziv: 'Tunjevina u vodi sa salatom i limunovim sokom', p: 0.5, c: 0.28, f: 0.22 },
    ],
    [
      { naziv: 'Omlet sa tikvicama i paprikom + integralni tost', p: 0.38, c: 0.36, f: 0.26 },
      { naziv: 'Piletina na žaru, batat/krompir i zelena salata', p: 0.44, c: 0.35, f: 0.21 },
      { naziv: 'Grčki jogurt + jagode/borovnice', p: 0.44, c: 0.38, f: 0.18 },
      { naziv: 'Riba sa povrćem i salatom', p: 0.46, c: 0.3, f: 0.24 },
    ],
    [
      { naziv: 'Posni sir sa zobenim mekinjama/pahuljicama', p: 0.44, c: 0.36, f: 0.2 },
      { naziv: 'Pileći file, povrće i salata', p: 0.46, c: 0.32, f: 0.22 },
      { naziv: 'Kefir ili jogurt', p: 0.4, c: 0.36, f: 0.24 },
      { naziv: 'Nemasan file piletine ili ribe + salata', p: 0.48, c: 0.28, f: 0.24 },
    ],
    [
      { naziv: 'Jaja sa povrćem i salatom', p: 0.4, c: 0.28, f: 0.32 },
      { naziv: 'Piletina ili ćuretina, riža i povrće', p: 0.44, c: 0.35, f: 0.21 },
      { naziv: 'Grčki jogurt', p: 0.45, c: 0.32, f: 0.23 },
      { naziv: 'Riba ili piletina + povrće', p: 0.46, c: 0.3, f: 0.24 },
    ],
  ],
};

export function generateWeeklyMealPlan({ targetCalories = 2000, goalKey = 'definicija' }) {
  const safeCalories = Math.max(1100, Number(targetCalories) || 2000);
  const pool = MEAL_OPTIONS_BY_GOAL[goalKey] || MEAL_OPTIONS_BY_GOAL.definicija;

  return DAYS_OF_WEEK.map((dan, dayIndex) => {
    const dayMealsRaw = pool[dayIndex % pool.length];
    const obroci = DAILY_MEAL_SLOTS.map((slotInfo, mealIndex) => {
      const mealTemplate = dayMealsRaw[mealIndex] || dayMealsRaw[0];
      const kcal = Math.round(safeCalories * slotInfo.share);
      const proteiniG = Math.round((kcal * mealTemplate.p) / 4);
      const ugljikohidratiG = Math.round((kcal * mealTemplate.c) / 4);
      const mastiG = Math.round((kcal * mealTemplate.f) / 9);

      return {
        id: `${dan}-${slotInfo.slot}`,
        obrok: slotInfo.slot,
        naziv: mealTemplate.naziv,
        kcal,
        proteiniG,
        ugljikohidratiG,
        mastiG,
      };
    });

    const ukupnoKcal = obroci.reduce((acc, item) => acc + item.kcal, 0);

    return {
      dan,
      ukupnoKcal,
      obroci,
    };
  });
}