import { useState, useEffect } from 'react';
import {
  getUserKey,
  loginAdmin,
  changeAdminPassword,
  fetchTrainerCode,
  regenerateTrainerCode,
  fetchBranding,
  saveBranding,
  fetchAdminClients,
  deleteAdminClient,
  fetchCustomMealPlan,
  saveCustomMealPlan,
  fetchCloudState,
  saveCloudProfile,
  createCloudWorkout,
  assignWorkoutToClient,
  markWorkoutCompleted,
  deleteCloudWorkout,
  fetchCoachNotes,
  saveCoachNote,
} from './utils/mongoApi';
import {
  ACTIVITY_FACTORS,
  calculateBMR,
  calculateGoalNutrition,
  calculateTDEE,
} from './utils/calculators';
import { EXERCISES_DB } from './data/exercises';
import { GOAL_GUIDES, generateWeeklyMealPlan } from './data/mealPlans';
import PeakLogo from './components/PeakLogo';
import './App.css';

const STORAGE_PREFIX = 'peakcoach_client_v4_';
const NOTES_PREFIX = 'peakcoach_notes_v1_';
const LAST_CLIENT_EMAIL_KEY = 'peakcoach_last_client_email_v1';
const ADMIN_TOKEN_KEY = 'peakcoach_admin_token_v1';
const ADMIN_EMAIL_KEY = 'peakcoach_admin_email_v1';

const DEFAULT_PROFILE = {
  spol: 'zenski',
  godine: 22,
  visinaCm: 168,
  tezinaKg: 62,
  aktivnost: 'umjereni',
  cilj: 'definicija',
  sedmicniGubitakKg: 0.5,
};

const WORKOUT_OFFERS = [
  {
    id: 'offer-glute-legs',
    naziv: 'Donji dio i gluteus (fokus)',
    opis: 'Trening snage za noge i gluteus',
    tip: 'Snaga',
    grupa: 'Noge',
    oprema: 'Sprava / Šipka',
    serije: 4,
    ponavljanja: 12,
    kilazaKg: 40,
    kcal: 240,
    bazenVjezbi: [
      'Čučanj sa šipkom — 4x12',
      'Leg press (potisak nogama) — 4x12',
      'Rumunsko mrtvo dizanje (RDL) — 3x12',
      'Ekstenzija / pregib nogu na spravi — 3x15',
      'Bugarski iskorak — 3x10 po nozi',
      'Hip thrust — 4x12',
      'Iskoraci u hodu — 3x12 po nozi',
      'Listovi na spravi — 4x15',
    ],
  },
  {
    id: 'offer-upper-tone',
    naziv: 'Gornji dio i definicija ruku',
    opis: 'Trening snage za prsa, leđa i ruke',
    tip: 'Snaga',
    grupa: 'Prsa',
    oprema: 'Sprava / Bučice',
    serije: 3,
    ponavljanja: 12,
    kilazaKg: 25,
    kcal: 195,
    bazenVjezbi: [
      'Potisak sa grudi (bench / sprava) — 3x12',
      'Veslanje na sajli / spravi — 3x12',
      'Lat pulldown — 3x12',
      'Kosi potisak bučicama — 3x12',
      'Potisak iznad glave za ramena — 3x12',
      'Bočno podizanje za ramena — 3x15',
      'Biceps pregib + triceps ekstenzija — 3x15',
      'Face pull na sajli — 3x15',
    ],
  },
  {
    id: 'offer-full-cardio',
    naziv: 'Kardio i sagorijevanje kalorija',
    opis: 'Kardio blokovi za izdržljivost i kondiciju',
    tip: 'Kardio',
    grupa: 'Kardio',
    oprema: 'Orbitek / Traka / Pod',
    trajanjeMin: 30,
    kcal: 260,
    bazenVjezbi: [
      '5 min lagano zagrijavanje i mobilnost',
      '15 min eliptični trenažer (umjereni tempo)',
      '10 min brzi hod na nagibu ili trčanje',
      '8 min intervali na trenažeru',
      '5 min smirivanje i istezanje',
      'Skokovi sa konopcem ili jumping jacks — 3x45s',
    ],
  },
  {
    id: 'offer-core-conditioning',
    naziv: 'Core i kondicija (bez sprava)',
    opis: 'Funkcionalni trening vlastitom težinom',
    tip: 'Snaga',
    grupa: 'Core',
    oprema: 'Bez sprava',
    serije: 4,
    ponavljanja: 15,
    kilazaKg: 0,
    kcal: 170,
    bazenVjezbi: [
      'Čučnjevi vlastitom težinom — 4x15',
      'Iskoraci naizmjenično — 3x12 po nozi',
      'Plank — 3x45 sekundi',
      'Trbušnjaci (crunches) — 3x20',
      'Mountain climbers — 3x40s',
      'Dead bug — 3x12 po strani',
      'Russian twist — 3x20',
      'Sklekovi — 3x10–15',
    ],
  },
];

const EXTRA_HIIT_POOL = [
  'Burpees (40s rad / 20s pauza)',
  'High Knees / Visoki skip (40s rad / 20s pauza)',
  'Jumping Jacks (40s rad / 20s pauza)',
  'Skaters / Bočni skokovi (40s rad / 20s pauza)',
  'Mountain Climbers (40s rad / 20s pauza)',
  'Jump Squats / Skok čučnjevi (40s rad / 20s pauza)',
  'Alternating Reverse Lunges (40s rad / 20s pauza)',
  'Push-Ups / Sklekovi (40s rad / 20s pauza)',
  'Plank Shoulder Taps (40s rad / 20s pauza)',
  'Bicycle Crunches (40s rad / 20s pauza)',
  'Russian Twists (40s rad / 20s pauza)',
  'Flutter Kicks (40s rad / 20s pauza)',
  'Bear Crawl / Medvjeđi hod (40s rad / 20s pauza)',
  'Inchworms / Hod na šake (40s rad / 20s pauza)',
];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeYtSearchUrl(exerciseLabel) {
  const cleaned = String(exerciseLabel || '')
    .split('—')[0]
    .split('(')[0]
    .trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${cleaned} exercise form`
  )}`;
}

// Svaki put daje drugačiji izbor vježbi za gotov trening
function pickRandomOfferExercises(offer, count = 4) {
  if (!offer) return [];
  const pool =
    Array.isArray(offer.bazenVjezbi) && offer.bazenVjezbi.length > 0
      ? offer.bazenVjezbi
      : offer.vjezbe || [];
  const shuffled = shuffleArray(pool);
  return shuffled.slice(0, Math.min(shuffled.length, count));
}

// Random funkcija za HIIT trening od 8 do 10 vježbi
function pickRandomHiitExercises() {
  const dbLabels = EXERCISES_DB.map((ex) => `${ex.naziv} (40s rad / 20s pauza)`);
  const combined = Array.from(new Set([...EXTRA_HIIT_POOL, ...dbLabels]));
  const shuffled = shuffleArray(combined);
  const count = 8 + Math.floor(Math.random() * 3); // 8, 9 ili 10 vježbi
  return shuffled.slice(0, Math.min(shuffled.length, count));
}

function cleanCodeInput(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
}

function toIsoDate(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadableDate(isoStr) {
  if (!isoStr) return '';
  const [y, m, d] = isoStr.split('-').map(Number);
  if (!y || !m || !d) return isoStr;
  return new Date(y, m - 1, d).toLocaleDateString('bs-BA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatShortDay(isoStr) {
  if (!isoStr) return '';
  const [, m, d] = isoStr.split('-');
  return d && m ? `${d}.${m}.` : isoStr;
}

function buildCalendarCells(year, monthIndex) {
  const firstDayMondayBased = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [];

  for (let i = 0; i < firstDayMondayBased; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(
      day
    ).padStart(2, '0')}`;
    cells.push({ day, iso });
  }
  return cells;
}

function recalculateDayTotals(weekArray) {
  return weekArray.map((dayItem) => {
    const meals = Array.isArray(dayItem.obroci) ? dayItem.obroci : [];
    const totalKcal = meals.reduce(
      (sum, meal) => sum + (Number(meal.kcal) || 0),
      0
    );
    return {
      ...dayItem,
      ukupnoKcal: totalKcal,
      obroci: meals,
    };
  });
}

function readLocalClientBundle(userKey) {
  if (!userKey || userKey === 'default_user') return null;
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const todayIso = toIsoDate();
    const workouts = Array.isArray(parsed.loggedWorkouts)
      ? parsed.loggedWorkouts.map((item) => ({
          ...item,
          isoDate: item.isoDate || todayIso,
          status: item.status === 'completed' ? 'completed' : 'assigned',
          vjezbe: Array.isArray(item.vjezbe) ? item.vjezbe : [],
        }))
      : [];
    return {
      profile: { ...DEFAULT_PROFILE, ...(parsed.profile || {}) },
      trainerCode: cleanCodeInput(parsed.trainerCode || ''),
      loggedWorkouts: workouts,
    };
  } catch {
    return null;
  }
}

function writeLocalClientBundle(userKey, bundle) {
  if (!userKey || userKey === 'default_user') return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userKey}`, JSON.stringify(bundle));
  } catch {
    // ignoriši
  }
}

function appendWorkoutToLocalClient(clientKey, workoutItem) {
  const cleanKey = String(clientKey || '').trim().toLowerCase();
  if (!cleanKey) return;
  const existing = readLocalClientBundle(cleanKey) || {
    profile: DEFAULT_PROFILE,
    trainerCode: '',
    loggedWorkouts: [],
  };
  const filtered = (existing.loggedWorkouts || []).filter(
    (w) => w.id !== workoutItem.id
  );
  writeLocalClientBundle(cleanKey, {
    ...existing,
    loggedWorkouts: [workoutItem, ...filtered],
  });
}

function readLocalNotes(clientKey) {
  if (!clientKey) return {};
  try {
    const raw = localStorage.getItem(`${NOTES_PREFIX}${clientKey}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLocalNotes(clientKey, notesMap) {
  if (!clientKey) return;
  try {
    localStorage.setItem(`${NOTES_PREFIX}${clientKey}`, JSON.stringify(notesMap));
  } catch {
    // ignoriši
  }
}

function ProgressChart({ workouts }) {
  const grouped = workouts.reduce((acc, w) => {
    const key = w.isoDate || toIsoDate();
    if (!acc[key]) {
      acc[key] = { date: key, kcal: 0, count: 0 };
    }
    acc[key].kcal += Number(w.kcal) || 0;
    acc[key].count += 1;
    return acc;
  }, {});

  const series = Object.values(grouped)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-10);

  if (series.length === 0) {
    return (
      <p className="muted small mt-12">
        Još nema upisanih treninga za prikaz grafika.
      </p>
    );
  }

  const width = 640;
  const height = 220;
  const padLeft = 46;
  const padRight = 22;
  const padTop = 22;
  const padBottom = 36;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const maxVal = Math.max(...series.map((s) => s.kcal), 100);
  const stepX = series.length > 1 ? innerW / (series.length - 1) : 0;

  const points = series.map((item, idx) => {
    const x =
      series.length === 1 ? padLeft + innerW / 2 : padLeft + idx * stepX;
    const y = padTop + innerH - (item.kcal / maxVal) * innerH;
    return { ...item, x, y };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPoints =
    points.length > 1
      ? `${points[0].x},${padTop + innerH} ${polylinePoints} ${
          points[points.length - 1].x
        },${padTop + innerH}`
      : '';

  return (
    <div className="mt-12" style={{ width: '100%', overflowX: 'auto' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{
          width: '100%',
          minWidth: '320px',
          height: 'auto',
          display: 'block',
          background: '#0b101b',
          border: '1px solid #22304a',
          borderRadius: '14px',
        }}
        role="img"
        aria-label="Grafik potrošenih kalorija po danima"
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + innerH - ratio * innerH;
          const labelVal = Math.round(maxVal * ratio);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#1e293b"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="#94a3b8"
              >
                {labelVal}
              </text>
            </g>
          );
        })}

        {areaPoints && (
          <polygon points={areaPoints} fill="rgba(16, 185, 129, 0.16)" />
        )}

        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#10b981"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />
        )}

        {points.map((p) => (
          <g key={p.date}>
            <circle
              cx={p.x}
              cy={p.y}
              r="5"
              fill="#34d399"
              stroke="#0b101b"
              strokeWidth="2"
            />
            <text
              x={p.x}
              y={p.y - 10}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#f8fafc"
            >
              {p.kcal}
            </text>
            <text
              x={p.x}
              y={height - 12}
              textAnchor="middle"
              fontSize="11"
              fill="#94a3b8"
            >
              {formatShortDay(p.date)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function App() {
  const todayIso = toIsoDate();

  const savedAdminToken = sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
  const savedAdminEmail = sessionStorage.getItem(ADMIN_EMAIL_KEY) || '';
  const savedClientEmail = !savedAdminToken
    ? localStorage.getItem(LAST_CLIENT_EMAIL_KEY) || ''
    : '';

  const initialClientBundle = savedClientEmail
    ? readLocalClientBundle(savedClientEmail)
    : null;

  const [profile, setProfile] = useState(
    initialClientBundle?.profile || DEFAULT_PROFILE
  );
  const [loggedWorkouts, setLoggedWorkouts] = useState(
    initialClientBundle?.loggedWorkouts || []
  );

  const now = new Date();
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [workoutDate, setWorkoutDate] = useState(todayIso);
  const [calendarMonth, setCalendarMonth] = useState({
    year: now.getFullYear(),
    month: now.getMonth(),
  });

  const [role, setRole] = useState(savedAdminToken ? 'admin' : 'client');
  const [selectedRoleChoice, setSelectedRoleChoice] = useState(
    savedAdminToken ? 'trainer' : 'client'
  );
  const [adminToken, setAdminToken] = useState(savedAdminToken);
  const [authUser, setAuthUser] = useState(
    savedAdminToken && savedAdminEmail
      ? { email: savedAdminEmail }
      : savedClientEmail
      ? { email: savedClientEmail }
      : null
  );
  const [email, setEmail] = useState(savedAdminEmail || savedClientEmail || '');
  const [password, setPassword] = useState('');
  const [clientTrainerCode, setClientTrainerCode] = useState(
    initialClientBundle?.trainerCode || ''
  );
  const [trainerCodeInput, setTrainerCodeInput] = useState(
    initialClientBundle?.trainerCode || ''
  );
  const [authMessage, setAuthMessage] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [adminTrainerCode, setAdminTrainerCode] = useState('');
  const [regeneratingCode, setRegeneratingCode] = useState(false);

  const [oldAdminPass, setOldAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  const [brandName, setBrandName] = useState('PeakCoach');
  const [brandInput, setBrandInput] = useState('');
  const [brandSaving, setBrandSaving] = useState(false);
  const [clientsList, setClientsList] = useState([]);
  const [inspectedClientKey, setInspectedClientKey] = useState('');

  // Mod: 'gotov' | 'rucno' | 'hiit'
  const [builderMode, setBuilderMode] = useState('gotov');

  // Gotov trening + nasumično izvučene vježbe za taj odabir
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [currentOfferExercises, setCurrentOfferExercises] = useState([]);

  // Ručno odabrane vježbe za klijenta
  const [customTitle, setCustomTitle] = useState('Trening po izboru trenera');
  const [pickedExerciseIds, setPickedExerciseIds] = useState([]);

  // Nasumični HIIT trening (8–10 vježbi)
  const [hiitExercises, setHiitExercises] = useState(() =>
    pickRandomHiitExercises()
  );

  // Poruke trenera po datumu ({ [isoDate]: string })
  const [coachNotesByDate, setCoachNotesByDate] = useState({});
  const [noteDateInput, setNoteDateInput] = useState(todayIso);
  const [noteTextInput, setNoteTextInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [assignClientKey, setAssignClientKey] = useState('');
  const [assignDate, setAssignDate] = useState(todayIso);
  const [assignKcal, setAssignKcal] = useState(240);
  const [assigningWorkout, setAssigningWorkout] = useState(false);
  const [completingWorkoutId, setCompletingWorkoutId] = useState('');

  const [editableWeeklyMeals, setEditableWeeklyMeals] = useState(null);
  const [editingMealId, setEditingMealId] = useState(null);
  const [mealStatusMessage, setMealStatusMessage] = useState('');
  const [mealSaving, setMealSaving] = useState(false);

  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installHint, setInstallHint] = useState('');

  const [activeTab, setActiveTab] = useState(
    savedAdminToken ? 'klijenti' : 'danas'
  );
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);

  const activeUserKey =
    inspectedClientKey || (authUser?.email ? getUserKey(email, authUser) : '');

  const noteTargetClientKey =
    role === 'admin' ? assignClientKey || inspectedClientKey : activeUserKey;

  useEffect(() => {
    if (inspectedClientKey) {
      setAssignClientKey(inspectedClientKey);
    } else if (clientsList.length > 0 && !assignClientKey) {
      setAssignClientKey(clientsList[0].userKey);
    }
  }, [inspectedClientKey, clientsList, assignClientKey]);

  useEffect(() => {
    if (!noteTargetClientKey) {
      setCoachNotesByDate({});
      setNoteTextInput('');
      return;
    }

    let active = true;
    const localMap = readLocalNotes(noteTargetClientKey);
    setCoachNotesByDate(localMap);
    setNoteTextInput(localMap[noteDateInput] || '');

    fetchCoachNotes(noteTargetClientKey)
      .then((data) => {
        if (!active || !Array.isArray(data?.notes)) return;
        const mapFromCloud = { ...localMap };
        data.notes.forEach((n) => {
          if (n.isoDate && n.message) {
            mapFromCloud[n.isoDate] = n.message;
          }
        });
        setCoachNotesByDate(mapFromCloud);
        writeLocalNotes(noteTargetClientKey, mapFromCloud);
        setNoteTextInput(mapFromCloud[noteDateInput] || '');
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [noteTargetClientKey]);

  useEffect(() => {
    setNoteTextInput(coachNotesByDate[noteDateInput] || '');
  }, [noteDateInput, coachNotesByDate]);

  useEffect(() => {
    let active = true;
    const activeAdminEmail = role === 'admin' ? authUser?.email || email : '';

    if (!activeAdminEmail) {
      setBrandName('PeakCoach');
      setBrandInput('');
      return () => {
        active = false;
      };
    }

    fetchBranding(activeAdminEmail)
      .then((data) => {
        if (!active) return;
        const resolvedName = data?.brandName || 'PeakCoach';
        setBrandName(resolvedName);
        setBrandInput(resolvedName === 'PeakCoach' ? '' : resolvedName);
      })
      .catch(() => {
        if (!active) return;
        setBrandName('PeakCoach');
        setBrandInput('');
      });

    return () => {
      active = false;
    };
  }, [role, authUser, email]);

  useEffect(() => {
    if (role !== 'admin' || !adminToken) {
      setClientsList([]);
      setAdminTrainerCode('');
      return;
    }
    let active = true;
    fetchTrainerCode(adminToken)
      .then((data) => {
        if (!active || !data?.trainerCode) return;
        setAdminTrainerCode(data.trainerCode);
      })
      .catch(() => {});

    fetchAdminClients(adminToken)
      .then((data) => {
        if (!active || !Array.isArray(data?.clients)) return;
        setClientsList(data.clients);
        if (data?.trainerCode) setAdminTrainerCode(data.trainerCode);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [role, adminToken, inspectedClientKey]);

  useEffect(() => {
    if (!activeUserKey) {
      setProfile(DEFAULT_PROFILE);
      setLoggedWorkouts([]);
      return;
    }

    let active = true;
    const localBundle = readLocalClientBundle(activeUserKey);
    if (localBundle) {
      setProfile(localBundle.profile);
      setLoggedWorkouts(localBundle.loggedWorkouts);
      if (!inspectedClientKey && role !== 'admin' && localBundle.trainerCode) {
        setClientTrainerCode(localBundle.trainerCode);
        setTrainerCodeInput(localBundle.trainerCode);
      }
    }

    fetchCloudState(activeUserKey)
      .then((data) => {
        if (!active) return;
        const nextProfile = data?.profile
          ? { ...DEFAULT_PROFILE, ...data.profile }
          : localBundle?.profile || DEFAULT_PROFILE;

        const cloudWorkouts = Array.isArray(data?.workouts)
          ? data.workouts.map((item) => ({
              ...item,
              status: item.status === 'completed' ? 'completed' : 'assigned',
              vjezbe: Array.isArray(item.vjezbe) ? item.vjezbe : [],
            }))
          : [];

        const localWorkouts = localBundle?.loggedWorkouts || [];
        const mergedMap = new Map();
        [...cloudWorkouts, ...localWorkouts].forEach((w) => {
          const k = w.id || `${w.isoDate}-${w.naziv}`;
          const prev = mergedMap.get(k);
          if (!prev) {
            mergedMap.set(k, w);
          } else {
            mergedMap.set(k, {
              ...prev,
              ...w,
              status:
                prev.status === 'completed' || w.status === 'completed'
                  ? 'completed'
                  : 'assigned',
              vjezbe:
                Array.isArray(w.vjezbe) && w.vjezbe.length > 0
                  ? w.vjezbe
                  : prev.vjezbe || [],
            });
          }
        });

        const nextWorkouts = Array.from(mergedMap.values());
        const cloudCode = cleanCodeInput(data?.trainerCode || '');
        const resolvedCode = cloudCode || localBundle?.trainerCode || '';

        setProfile(nextProfile);
        setLoggedWorkouts(nextWorkouts);

        if (!inspectedClientKey && role !== 'admin') {
          setClientTrainerCode(resolvedCode);
          setTrainerCodeInput(resolvedCode);
        }

        writeLocalClientBundle(activeUserKey, {
          profile: nextProfile,
          trainerCode: resolvedCode,
          loggedWorkouts: nextWorkouts,
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [activeUserKey, inspectedClientKey, role]);

  useEffect(() => {
    if (!activeUserKey) return;
    if (role === 'admin' && !inspectedClientKey) return;

    const codeForLocal = inspectedClientKey
      ? readLocalClientBundle(inspectedClientKey)?.trainerCode || ''
      : clientTrainerCode;

    writeLocalClientBundle(activeUserKey, {
      profile,
      trainerCode: codeForLocal,
      loggedWorkouts,
    });

    const timer = setTimeout(() => {
      const codeToSave = inspectedClientKey ? undefined : clientTrainerCode;
      saveCloudProfile(activeUserKey, profile, codeToSave).catch(() => {});
    }, 400);

    return () => clearTimeout(timer);
  }, [
    activeUserKey,
    profile,
    loggedWorkouts,
    role,
    inspectedClientKey,
    clientTrainerCode,
  ]);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const bmr = calculateBMR(profile);
  const tdee = calculateTDEE(bmr, profile.aktivnost);
  const nutrition = calculateGoalNutrition(
    tdee,
    profile.cilj,
    profile.tezinaKg,
    profile.sedmicniGubitakKg,
    profile.spol
  );

  useEffect(() => {
    let active = true;
    setEditingMealId(null);
    setMealStatusMessage('');

    const defaultPlan = generateWeeklyMealPlan({
      targetCalories: nutrition.targetCalories,
      goalKey: profile.cilj,
    });

    fetchCustomMealPlan(profile.cilj)
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data?.weeklyPlan) && data.weeklyPlan.length > 0) {
          setEditableWeeklyMeals(recalculateDayTotals(data.weeklyPlan));
        } else {
          setEditableWeeklyMeals(recalculateDayTotals(defaultPlan));
        }
      })
      .catch(() => {
        if (!active) return;
        setEditableWeeklyMeals(recalculateDayTotals(defaultPlan));
      });

    return () => {
      active = false;
    };
  }, [profile.cilj, nutrition.targetCalories]);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      setInstallHint('');
      return;
    }
    setInstallHint(
      'Na telefonu: u meniju preglednika odaberi „Instaliraj aplikaciju“ (Android/Chrome) ili „Dodaj na početni zaslon“ (iPhone/Safari).'
    );
  };

  const handleSelectRoleChoice = (choice) => {
    setSelectedRoleChoice(choice);
    setAuthMessage('');
    if (choice === 'client') {
      setPassword('');
    }
  };

  const handleEmailAuth = async (e) => {
    e.preventDefault();
    setAuthMessage('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setAuthMessage('Unesi e-mail adresu.');
      return;
    }

    if (selectedRoleChoice === 'trainer' && !password.trim()) {
      setAuthMessage('Unesi šifru za trener nalog.');
      return;
    }

    setAuthLoading(true);
    try {
      if (selectedRoleChoice === 'trainer') {
        const adminData = await loginAdmin(cleanEmail, password);
        setRole('admin');
        setAdminToken(adminData.token);
        setAuthUser({ email: adminData.email });
        setAdminTrainerCode(adminData.trainerCode || '');
        setInspectedClientKey('');
        setActiveTab('klijenti');
        localStorage.removeItem(LAST_CLIENT_EMAIL_KEY);
        sessionStorage.setItem(ADMIN_TOKEN_KEY, adminData.token);
        sessionStorage.setItem(ADMIN_EMAIL_KEY, adminData.email);
        setPassword('');
        setAuthMessage('');
        return;
      }

      const existingLocal = readLocalClientBundle(cleanEmail);
      const savedCode = existingLocal?.trainerCode || '';
      setRole('client');
      setAdminToken('');
      setAdminTrainerCode('');
      setInspectedClientKey('');
      setPassword('');
      setClientTrainerCode(savedCode);
      setTrainerCodeInput(savedCode);
      setActiveTab('danas');
      localStorage.setItem(LAST_CLIENT_EMAIL_KEY, cleanEmail);
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      sessionStorage.removeItem(ADMIN_EMAIL_KEY);
      setAuthUser({ email: cleanEmail });
      setAuthMessage('');
    } catch (err) {
      setAuthMessage(err.message || 'Greška pri prijavi.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveClientTrainerCode = async (e) => {
    e.preventDefault();
    const cleanEmail = (authUser?.email || email || '').trim().toLowerCase();
    if (!cleanEmail) return;
    const nextCode = cleanCodeInput(trainerCodeInput);
    setClientTrainerCode(nextCode);
    setTrainerCodeInput(nextCode);
    localStorage.setItem(LAST_CLIENT_EMAIL_KEY, cleanEmail);
    writeLocalClientBundle(cleanEmail, {
      profile,
      trainerCode: nextCode,
      loggedWorkouts,
    });
    try {
      await saveCloudProfile(cleanEmail, profile, nextCode);
      setAuthMessage(
        nextCode
          ? `Povezani ste sa trenerom (kod: ${nextCode}).`
          : 'Kod trenera je uklonjen.'
      );
    } catch (err) {
      setAuthMessage(err.message || 'Greška pri povezivanju sa trenerom.');
    }
  };

  const handleRegenerateTrainerCode = async () => {
    if (!adminToken) return;
    setRegeneratingCode(true);
    try {
      const data = await regenerateTrainerCode(adminToken);
      setAdminTrainerCode(data.trainerCode);
      setAuthMessage(`Novi kod trenera: ${data.trainerCode}`);
    } catch (err) {
      setAuthMessage(err.message || 'Greška pri generisanju koda.');
    } finally {
      setRegeneratingCode(false);
    }
  };

  const handleChangeAdminPassword = async (e) => {
    e.preventDefault();
    setAuthMessage('');

    if (!oldAdminPass.trim() || !newAdminPass.trim()) {
      setAuthMessage('Unesi trenutnu i novu šifru.');
      return;
    }

    setChangingPass(true);
    try {
      await changeAdminPassword(oldAdminPass, newAdminPass, adminToken);
      setOldAdminPass('');
      setNewAdminPass('');
      setAuthMessage('Šifra je uspješno promijenjena.');
    } catch (err) {
      setAuthMessage(err.message);
    } finally {
      setChangingPass(false);
    }
  };

  const handleSaveBrandName = async (e) => {
    e.preventDefault();
    const cleanBrand = brandInput.trim();
    setBrandSaving(true);
    try {
      const data = await saveBranding(cleanBrand, adminToken);
      setBrandName(data.brandName);
      setBrandInput(data.brandName === 'PeakCoach' ? '' : data.brandName);
      setAuthMessage(`Naziv brenda: ${data.brandName}`);
    } catch (err) {
      setAuthMessage(err.message);
    } finally {
      setBrandSaving(false);
    }
  };

  const handleDeleteClient = async (clientUserKey) => {
    if (!adminToken) return;
    try {
      await deleteAdminClient(clientUserKey, adminToken);
      setClientsList((prev) => prev.filter((c) => c.userKey !== clientUserKey));
      if (inspectedClientKey === clientUserKey) {
        setInspectedClientKey('');
      }
      try {
        localStorage.removeItem(`${STORAGE_PREFIX}${clientUserKey}`);
      } catch {
        // ignoriši
      }
      setAuthMessage(`Klijent ${clientUserKey} je obrisan.`);
    } catch (err) {
      setAuthMessage(err.message || 'Greška pri brisanju klijenta.');
    }
  };

  const handleSignOut = () => {
    setRole('client');
    setSelectedRoleChoice('client');
    setAdminToken('');
    setAdminTrainerCode('');
    setAuthUser(null);
    setInspectedClientKey('');
    setBrandName('PeakCoach');
    setBrandInput('');
    setProfile(DEFAULT_PROFILE);
    setLoggedWorkouts([]);
    setClientTrainerCode('');
    setTrainerCodeInput('');
    setEmail('');
    setPassword('');
    setOldAdminPass('');
    setNewAdminPass('');
    setEditingMealId(null);
    setSelectedOfferId('');
    setCurrentOfferExercises([]);
    setPickedExerciseIds([]);
    setAuthMessage('');
    localStorage.removeItem(LAST_CLIENT_EMAIL_KEY);
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_EMAIL_KEY);
  };

  const handleSaveCoachNote = async (e) => {
    e.preventDefault();
    if (!noteTargetClientKey || !noteDateInput) return;
    const cleanMsg = noteTextInput.trim();

    setSavingNote(true);
    const nextMap = { ...coachNotesByDate };
    if (cleanMsg) {
      nextMap[noteDateInput] = cleanMsg;
    } else {
      delete nextMap[noteDateInput];
    }
    setCoachNotesByDate(nextMap);
    writeLocalNotes(noteTargetClientKey, nextMap);

    try {
      await saveCoachNote(
        noteTargetClientKey,
        noteDateInput,
        cleanMsg,
        adminToken
      );
      setAuthMessage(
        cleanMsg
          ? `Poruka trenera za ${formatReadableDate(noteDateInput)} je sačuvana.`
          : `Poruka za ${formatReadableDate(noteDateInput)} je obrisana.`
      );
    } catch {
      setAuthMessage(
        cleanMsg
          ? `Poruka za ${formatReadableDate(noteDateInput)} je sačuvana za klijenta ${noteTargetClientKey}.`
          : `Poruka za ${formatReadableDate(noteDateInput)} je uklonjena.`
      );
    } finally {
      setSavingNote(false);
    }
  };

  const handleMealFieldChange = (mealId, field, value) => {
    setEditableWeeklyMeals((prev) => {
      const base =
        prev ||
        generateWeeklyMealPlan({
          targetCalories: nutrition.targetCalories,
          goalKey: profile.cilj,
        });

      const updated = base.map((dayItem, idx) => {
        if (idx !== selectedDayIndex) return dayItem;
        const updatedMeals = dayItem.obroci.map((meal) => {
          if (meal.id !== mealId) return meal;
          if (field === 'naziv' || field === 'obrok') {
            return { ...meal, [field]: value };
          }
          return { ...meal, [field]: Math.max(0, Number(value) || 0) };
        });
        return { ...dayItem, obroci: updatedMeals };
      });

      return recalculateDayTotals(updated);
    });
  };

  const handleSaveCustomMealPlan = async () => {
    if (role !== 'admin' || !adminToken) return;

    const planToSave =
      editableWeeklyMeals ||
      generateWeeklyMealPlan({
        targetCalories: nutrition.targetCalories,
        goalKey: profile.cilj,
      });

    setMealSaving(true);
    setMealStatusMessage('');
    try {
      await saveCustomMealPlan(profile.cilj, planToSave, adminToken);
      setEditingMealId(null);
      setMealStatusMessage(`Jelovnik za cilj „${profile.cilj}“ je sačuvan.`);
    } catch (err) {
      setMealStatusMessage(`Greška: ${err.message}`);
    } finally {
      setMealSaving(false);
    }
  };

  const handleSelectOffer = (offerId) => {
    setSelectedOfferId(offerId);
    const offer = WORKOUT_OFFERS.find((o) => o.id === offerId);
    if (!offer) {
      setCurrentOfferExercises([]);
      return;
    }
    setCurrentOfferExercises(pickRandomOfferExercises(offer, 4));
    setAssignKcal(offer.kcal || 220);
  };

  const handleShuffleOfferExercises = () => {
    const offer =
      WORKOUT_OFFERS.find((o) => o.id === selectedOfferId) || WORKOUT_OFFERS[0];
    setCurrentOfferExercises(pickRandomOfferExercises(offer, 4));
  };

  const togglePickedExercise = (exId) => {
    setPickedExerciseIds((prev) =>
      prev.includes(exId) ? prev.filter((id) => id !== exId) : [...prev, exId]
    );
  };

  const handleRefreshRandomHiit = () => {
    setHiitExercises(pickRandomHiitExercises());
  };

  const buildWorkoutPayloadFromSelection = (targetIso) => {
    if (builderMode === 'hiit') {
      const list =
        hiitExercises.length >= 8 ? hiitExercises : pickRandomHiitExercises();
      return {
        isoDate: targetIso,
        datum: formatReadableDate(targetIso),
        tip: 'HIIT',
        grupa: 'Kardio',
        naziv: `HIIT trening (${list.length} vježbi)`,
        oprema: 'Intervalni trening',
        trajanjeMin: 30,
        kcal: Number(assignKcal) || 280,
        status: 'assigned',
        vjezbe: list,
      };
    }

    if (builderMode === 'rucno') {
      const selectedObjects = EXERCISES_DB.filter((ex) =>
        pickedExerciseIds.includes(ex.id)
      );
      const hasCardio = selectedObjects.some((ex) => ex.grupa === 'Kardio');
      const labels = selectedObjects.map(
        (ex) => `${ex.naziv} (${ex.grupa} • ${ex.oprema})`
      );
      return {
        isoDate: targetIso,
        datum: formatReadableDate(targetIso),
        tip: hasCardio && selectedObjects.length === 1 ? 'Kardio' : 'Snaga',
        grupa: selectedObjects[0]?.grupa || 'Snaga',
        naziv: (customTitle || 'Trening po izboru trenera').trim(),
        oprema: selectedObjects[0]?.oprema || 'Po izboru',
        serije: 3,
        ponavljanja: 12,
        kilazaKg: 0,
        kcal: Number(assignKcal) || Math.max(120, labels.length * 45),
        status: 'assigned',
        vjezbe: labels,
      };
    }

    const offer =
      WORKOUT_OFFERS.find((o) => o.id === selectedOfferId) || WORKOUT_OFFERS[0];
    const chosenList =
      currentOfferExercises.length > 0
        ? currentOfferExercises
        : pickRandomOfferExercises(offer, 4);

    return offer.tip === 'Kardio'
      ? {
          isoDate: targetIso,
          datum: formatReadableDate(targetIso),
          tip: 'Kardio',
          grupa: 'Kardio',
          naziv: offer.naziv,
          oprema: offer.oprema,
          trajanjeMin: offer.trajanjeMin || 30,
          kcal: Number(assignKcal) || offer.kcal || 220,
          status: 'assigned',
          vjezbe: chosenList,
        }
      : {
          isoDate: targetIso,
          datum: formatReadableDate(targetIso),
          tip: 'Snaga',
          grupa: offer.grupa,
          naziv: offer.naziv,
          oprema: offer.oprema,
          serije: offer.serije || 4,
          ponavljanja: offer.ponavljanja || 12,
          kilazaKg: offer.kilazaKg || 0,
          kcal: Number(assignKcal) || offer.kcal || 200,
          status: 'assigned',
          vjezbe: chosenList,
        };
  };

  const handleAssignWorkout = async (e) => {
    e.preventDefault();
    const targetClient = (assignClientKey || inspectedClientKey || '')
      .trim()
      .toLowerCase();
    const targetIso = assignDate || todayIso;

    if (!targetClient) {
      setAuthMessage('Izaberi klijenta kojem zadaješ trening.');
      return;
    }

    if (builderMode === 'rucno' && pickedExerciseIds.length === 0) {
      setAuthMessage('Izaberi barem jednu vježbu sa liste za klijenta.');
      return;
    }

    const payload = buildWorkoutPayloadFromSelection(targetIso);
    const localId = `assigned-${Date.now()}`;
    const localRecord = {
      ...payload,
      id: localId,
      status: 'assigned',
    };

    setAssigningWorkout(true);
    appendWorkoutToLocalClient(targetClient, localRecord);
    if (inspectedClientKey === targetClient) {
      setLoggedWorkouts((prev) => [localRecord, ...prev]);
      setSelectedDate(targetIso);
    }

    try {
      const created = await assignWorkoutToClient(
        targetClient,
        payload,
        adminToken
      );
      const finalRecord = {
        ...localRecord,
        ...(created || {}),
        id: created?.id || localId,
        status: 'assigned',
        vjezbe:
          Array.isArray(created?.vjezbe) && created.vjezbe.length > 0
            ? created.vjezbe
            : payload.vjezbe,
      };

      appendWorkoutToLocalClient(targetClient, finalRecord);
      if (inspectedClientKey === targetClient) {
        setLoggedWorkouts((prev) =>
          prev.map((w) => (w.id === localId ? finalRecord : w))
        );
      }

      if (builderMode === 'hiit') {
        setHiitExercises(pickRandomHiitExercises());
      } else if (builderMode === 'gotov') {
        const offer =
          WORKOUT_OFFERS.find((o) => o.id === selectedOfferId) ||
          WORKOUT_OFFERS[0];
        setCurrentOfferExercises(pickRandomOfferExercises(offer, 4));
      }

      setAuthMessage(
        `Trening „${finalRecord.naziv}“ je zadat klijentu ${targetClient} i ostaje sačuvan kao Zadano dok ga klijent ne označi kao urađeno.`
      );
    } catch {
      setAuthMessage(
        `Trening „${localRecord.naziv}“ je sačuvan za klijenta ${targetClient} (status: Zadano — čeka potvrdu klijenta).`
      );
    } finally {
      setAssigningWorkout(false);
    }
  };

  const handleClientAddWorkout = async (e) => {
    e.preventDefault();
    const targetIso = workoutDate || todayIso;
    if (builderMode === 'rucno' && pickedExerciseIds.length === 0) {
      setAuthMessage('Izaberi barem jednu vježbu.');
      return;
    }

    const payload = buildWorkoutPayloadFromSelection(targetIso);
    const entry = {
      ...payload,
      id: `local-${Date.now()}`,
      status: 'assigned',
    };

    const userKey = inspectedClientKey || getUserKey(email, authUser);
    const nextWorkouts = [entry, ...loggedWorkouts];
    setLoggedWorkouts(nextWorkouts);
    setSelectedDate(targetIso);
    if (userKey) {
      appendWorkoutToLocalClient(userKey, entry);
    }

    try {
      const saved = await createCloudWorkout(userKey, entry);
      if (saved?.id) {
        const updated = nextWorkouts.map((w) =>
          w.id === entry.id ? { ...w, id: saved.id, status: 'assigned' } : w
        );
        setLoggedWorkouts(updated);
        if (userKey) {
          appendWorkoutToLocalClient(userKey, {
            ...entry,
            id: saved.id,
            status: 'assigned',
          });
        }
      }
    } catch {
      // ostaje lokalno sačuvano
    }

    if (builderMode === 'hiit') {
      setHiitExercises(pickRandomHiitExercises());
    } else if (builderMode === 'gotov') {
      const offer =
        WORKOUT_OFFERS.find((o) => o.id === selectedOfferId) ||
        WORKOUT_OFFERS[0];
      setCurrentOfferExercises(pickRandomOfferExercises(offer, 4));
    }

    setAuthMessage(
      `Dodan trening „${entry.naziv}“ — označi ga kao urađeno kad ga završiš.`
    );
    setActiveTab('danas');
  };

  const handleCompleteWorkout = async (workoutId) => {
    if (!workoutId) return;
    setCompletingWorkoutId(workoutId);

    const nextWorkouts = loggedWorkouts.map((item) =>
      item.id === workoutId
        ? { ...item, status: 'completed', completedAt: new Date().toISOString() }
        : item
    );
    setLoggedWorkouts(nextWorkouts);

    if (activeUserKey && activeUserKey !== 'default_user') {
      const existingLocal = readLocalClientBundle(activeUserKey);
      writeLocalClientBundle(activeUserKey, {
        profile,
        trainerCode: existingLocal?.trainerCode || clientTrainerCode,
        loggedWorkouts: nextWorkouts,
      });
    }

    try {
      await markWorkoutCompleted(workoutId);
    } catch {
      // ostaje označeno kao urađeno
    } finally {
      setCompletingWorkoutId('');
    }
  };

  const handleDeleteWorkout = async (id) => {
    const filtered = loggedWorkouts.filter((item) => item.id !== id);
    setLoggedWorkouts(filtered);
    if (activeUserKey && activeUserKey !== 'default_user') {
      const existingLocal = readLocalClientBundle(activeUserKey);
      writeLocalClientBundle(activeUserKey, {
        profile,
        trainerCode: existingLocal?.trainerCode || clientTrainerCode,
        loggedWorkouts: filtered,
      });
    }
    try {
      await deleteCloudWorkout(id);
    } catch {
      // ignoriši
    }
  };

  const handleSelectCalendarDay = (iso) => {
    setSelectedDate(iso);
    setWorkoutDate(iso);
    setNoteDateInput(iso);
  };

  const handleChangeMonth = (delta) => {
    setCalendarMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const visibleWorkouts = activeUserKey ? loggedWorkouts : [];
  const workoutsByDate = visibleWorkouts.reduce((acc, item) => {
    const key = item.isoDate || todayIso;
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  const todayWorkouts = workoutsByDate[todayIso] || [];
  const assignedPendingWorkouts = visibleWorkouts.filter(
    (w) => w.status !== 'completed'
  );
  const selectedDayWorkouts = workoutsByDate[selectedDate] || [];
  const selectedDayNote = coachNotesByDate[selectedDate] || '';
  const selectedDayKcal = selectedDayWorkouts.reduce(
    (sum, item) => sum + (Number(item.kcal) || 0),
    0
  );
  const totalBurnedKcal = visibleWorkouts.reduce(
    (sum, item) => sum + (Number(item.kcal) || 0),
    0
  );
  const activeDaysCount = Object.keys(workoutsByDate).length;
  const maxLiftKg = visibleWorkouts.reduce(
    (max, item) => Math.max(max, Number(item.kilazaKg) || 0),
    0
  );

  const bestWeightsByExercise = Object.values(
    visibleWorkouts
      .filter((w) => w.tip === 'Snaga' && Number(w.kilazaKg) > 0)
      .reduce((acc, w) => {
        const kg = Number(w.kilazaKg) || 0;
        if (!acc[w.naziv] || kg > acc[w.naziv].kilazaKg) {
          acc[w.naziv] = {
            naziv: w.naziv,
            grupa: w.grupa,
            kilazaKg: kg,
            datum: w.datum || formatReadableDate(w.isoDate),
          };
        }
        return acc;
      }, {})
  ).sort((a, b) => b.kilazaKg - a.kilazaKg);

  const calendarCells = buildCalendarCells(
    calendarMonth.year,
    calendarMonth.month
  );
  const monthLabel = new Date(
    calendarMonth.year,
    calendarMonth.month,
    1
  ).toLocaleDateString('bs-BA', { month: 'long', year: 'numeric' });

  const activeGuide = GOAL_GUIDES[profile.cilj] || GOAL_GUIDES.definicija;
  const weeklyMeals =
    editableWeeklyMeals ||
    generateWeeklyMealPlan({
      targetCalories: nutrition.targetCalories,
      goalKey: profile.cilj,
    });
  const currentDayPlan = weeklyMeals[selectedDayIndex] || weeklyMeals[0];

  // Grupisanje vježbi za ručno čekiranje: Snaga (podijeljeno po grupama: Noge, Leđa, Prsa, Core...) i Kardio
  const strengthExercises = EXERCISES_DB.filter((ex) => ex.grupa !== 'Kardio');
  const cardioExercises = EXERCISES_DB.filter((ex) => ex.grupa === 'Kardio');
  const strengthGroupsMap = strengthExercises.reduce((acc, ex) => {
    const g = ex.grupa || 'Ostalo';
    if (!acc[g]) acc[g] = [];
    acc[g].push(ex);
    return acc;
  }, {});

  const renderExerciseCheckboxList = (list) => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
        gap: '8px',
        marginTop: '8px',
      }}
    >
      {list.map((ex) => {
        const checked = pickedExerciseIds.includes(ex.id);
        return (
          <label
            key={ex.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 10px',
              borderRadius: '10px',
              background: checked ? '#112722' : '#0b101b',
              border: checked ? '1px solid #10b981' : '1px solid #22304a',
              cursor: 'pointer',
              fontSize: '0.86rem',
            }}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => togglePickedExercise(ex.id)}
            />
            <span>{ex.naziv}</span>
          </label>
        );
      })}
    </div>
  );

  const renderBuilderControls = () => {
    if (builderMode === 'hiit') {
      return (
        <div className="exercise-info-box mt-12">
          <div className="row-between">
            <div>
              <strong>
                Nasumični HIIT trening ({hiitExercises.length} vježbi)
              </strong>
              <p className="muted small mt-8">
                Svaki put kad klikneš „Novi nasumični HIIT“, izvlači se 8–10
                drugih vježbi.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleRefreshRandomHiit}
            >
              ↻ Novi nasumični HIIT
            </button>
          </div>

          <ul
            className="small mt-12"
            style={{ paddingLeft: '18px', marginBottom: 0, color: '#e2e8f0' }}
          >
            {hiitExercises.map((vj, idx) => (
              <li key={`${vj}-${idx}`}>
                {idx + 1}. {vj}
              </li>
            ))}
          </ul>
        </div>
      );
    }

    if (builderMode === 'rucno') {
      return (
        <div className="exercise-info-box mt-12">
          <label>
            Naziv treninga za klijenta
            <input
              type="text"
              placeholder="npr. Fokus noge i leđa"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
            />
          </label>

          <p className="muted small mt-12">
            Odabrano vježbi: <strong>{pickedExerciseIds.length}</strong> —
            kategorisano po tipu i mišićnoj grupi:
          </p>

          <div className="mt-16">
            <h3>1. Snaga</h3>
            {Object.entries(strengthGroupsMap).map(([groupName, groupItems]) => (
              <div key={groupName} className="mt-12">
                <strong className="small" style={{ color: '#34d399' }}>
                  {groupName}
                </strong>
                {renderExerciseCheckboxList(groupItems)}
              </div>
            ))}
          </div>

          <div className="mt-16">
            <h3>2. Kardio</h3>
            {cardioExercises.length > 0 ? (
              renderExerciseCheckboxList(cardioExercises)
            ) : (
              <div className="mt-8">
                {renderExerciseCheckboxList([
                  {
                    id: 'cardio-trcanje-3200',
                    naziv: 'Trčanje / izdržljivost (intervali ili tempo)',
                  },
                  {
                    id: 'cardio-orbitek',
                    naziv: 'Eliptični trenažer / sprava za kardio',
                  },
                  {
                    id: 'cardio-vijaca',
                    naziv: 'Preskakanje vijače / brzi rad nogama',
                  },
                ])}
              </div>
            )}
          </div>
        </div>
      );
    }

    const chosen = WORKOUT_OFFERS.find((o) => o.id === selectedOfferId);
    return (
      <div className="mt-12">
        <label>
          Gotov trening (padajući meni)
          <select
            value={selectedOfferId}
            onChange={(e) => handleSelectOffer(e.target.value)}
          >
            <option value="">-- Izaberi gotov trening --</option>
            {WORKOUT_OFFERS.map((offer) => (
              <option key={offer.id} value={offer.id}>
                {offer.naziv} (~{offer.kcal} kcal)
              </option>
            ))}
          </select>
        </label>

        {chosen && (
          <div className="exercise-info-box mt-12">
            <div className="row-between">
              <div>
                <strong>{chosen.naziv}</strong>
                <p className="muted small mt-8">{chosen.opis}</p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleShuffleOfferExercises}
              >
                ↻ Druge vježbe
              </button>
            </div>
            <ul
              className="small mt-8"
              style={{ paddingLeft: '18px', marginBottom: 0, color: '#e2e8f0' }}
            >
              {currentOfferExercises.map((vj) => (
                <li key={vj}>{vj}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  const renderWorkoutRow = (item) => {
    const isCompleted = item.status === 'completed';
    const offerFallback = WORKOUT_OFFERS.find((o) => o.naziv === item.naziv);
    const exercisesList =
      Array.isArray(item.vjezbe) && item.vjezbe.length > 0
        ? item.vjezbe
        : offerFallback?.bazenVjezbi?.slice(0, 4) || [];

    return (
      <div key={item.id} className="log-item">
        <div className="log-meta">
          <strong>{item.naziv}</strong>{' '}
          <span className={isCompleted ? 'badge done' : 'badge'}>
            {isCompleted ? 'Urađeno' : 'Zadano (nije još urađeno)'}
          </span>
          <div className="muted small">
            {item.datum ? `${item.datum} • ` : ''}
            {item.grupa} • {item.oprema}
            {item.tip === 'Snaga'
              ? ` • ${item.serije}x${item.ponavljanja}`
              : ` • ${item.trajanjeMin || 30} min`}
          </div>
          {exercisesList.length > 0 && (
            <div className="mt-8">
              <strong className="muted small">Vježbe u treningu:</strong>
              <ul
                className="small mt-8"
                style={{ paddingLeft: '18px', marginBottom: 0 }}
              >
                {exercisesList.map((vj, i) => (
                  <li key={`${vj}-${i}`} style={{ marginBottom: '4px' }}>
                    <span>{vj}</span>{' '}
                    <a
                      href={makeYtSearchUrl(vj)}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        color: '#34d399',
                        marginLeft: '6px',
                        textDecoration: 'underline',
                        fontSize: '0.82rem',
                      }}
                    >
                      YouTube forma
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="log-right">
          <span className="kcal-tag">{item.kcal || 0} kcal</span>
          {role !== 'admin' && !isCompleted && (
            <button
              type="button"
              className="btn-primary"
              disabled={completingWorkoutId === item.id}
              onClick={() => handleCompleteWorkout(item.id)}
            >
              {completingWorkoutId === item.id
                ? 'Čuvanje...'
                : 'Označi kao urađeno'}
            </button>
          )}
          <button
            type="button"
            className="btn-danger"
            onClick={() => handleDeleteWorkout(item.id)}
          >
            Obriši
          </button>
        </div>
      </div>
    );
  };

  if (!authUser) {
    return (
      <div className="page">
        <header className="top-header">
          <div className="header-brand-row">
            <div className="brand-title-wrap">
              <PeakLogo size={42} />
              <strong>PeakCoach</strong>
            </div>
            <button
              type="button"
              className="btn-install"
              onClick={handleInstallClick}
            >
              Instaliraj aplikaciju
            </button>
          </div>
          {installHint && <p className="install-hint">{installHint}</p>}
        </header>

        <section className="card">
          <h2>Dobrodošli — odaberi ulogu</h2>
          <p className="muted small mt-8">
            {selectedRoleChoice === 'trainer'
              ? 'Prijava za trenera: unesi e-mail i šifru.'
              : 'Prijava za klijenta: unesi svoju e-mail adresu.'}
          </p>

          <div className="pill-group mt-16">
            <button
              type="button"
              className={selectedRoleChoice === 'client' ? 'pill active' : 'pill'}
              onClick={() => handleSelectRoleChoice('client')}
            >
              Klijent
            </button>
            <button
              type="button"
              className={selectedRoleChoice === 'trainer' ? 'pill active' : 'pill'}
              onClick={() => handleSelectRoleChoice('trainer')}
            >
              Trener
            </button>
          </div>

          {selectedRoleChoice === 'client' ? (
            <form className="auth-form mt-16" onSubmit={handleEmailAuth}>
              <label>
                E-mail adresa
                <input
                  type="email"
                  placeholder="tvoj.mail@domena.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <button
                type="submit"
                className="btn-primary auth-submit"
                disabled={authLoading}
              >
                {authLoading ? 'Prijava...' : 'Nastavi kao Klijent'}
              </button>
            </form>
          ) : (
            <form className="auth-form mt-16" onSubmit={handleEmailAuth}>
              <label>
                E-mail adresa
                <input
                  type="email"
                  placeholder="trener@domena.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                Šifra
                <input
                  type="password"
                  placeholder="peakcoach2026"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <button
                type="submit"
                className="btn-primary auth-submit"
                disabled={authLoading}
              >
                {authLoading ? 'Provjera...' : 'Prijavi se kao Trener'}
              </button>
            </form>
          )}

          {authMessage && <p className="auth-status mt-12">{authMessage}</p>}
        </section>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="top-header">
        <div className="header-brand-row">
          <div className="brand-title-wrap">
            <PeakLogo size={42} />
            <strong>{brandName}</strong>
          </div>
          <div className="pill-group">
            <span className="badge">
              {role === 'admin' ? 'Trener' : 'Klijent'}: {authUser.email}
            </span>
            {role === 'admin' && inspectedClientKey && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setInspectedClientKey('');
                  setActiveTab('klijenti');
                }}
              >
                Nazad na klijente
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              onClick={handleSignOut}
            >
              Odjavi se
            </button>
          </div>
        </div>

        {(role !== 'admin' || inspectedClientKey) && (
          <div className="header-stats">
            <div className="mini-stat">
              <span>BMR</span>
              <strong>{bmr} kcal</strong>
            </div>
            <div className="mini-stat">
              <span>TDEE</span>
              <strong>{tdee} kcal</strong>
            </div>
            <div className="mini-stat highlight">
              <span>Cilj ({profile.cilj})</span>
              <strong>{nutrition.targetCalories} kcal</strong>
            </div>
          </div>
        )}
      </header>

      {role === 'admin' ? (
        <nav className="tabs">
          <button
            type="button"
            className={activeTab === 'klijenti' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('klijenti')}
          >
            Klijenti ({clientsList.length})
          </button>
          <button
            type="button"
            className={activeTab === 'zadaj' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('zadaj')}
          >
            Zadaj trening
          </button>
          <button
            type="button"
            className={activeTab === 'poruke' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('poruke')}
          >
            Poruke za dan
          </button>
          {inspectedClientKey && (
            <button
              type="button"
              className={activeTab === 'kalendar' ? 'tab active' : 'tab'}
              onClick={() => setActiveTab('kalendar')}
            >
              Kalendar klijenta
            </button>
          )}
          <button
            type="button"
            className={activeTab === 'jelovnik' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('jelovnik')}
          >
            Jelovnik
          </button>
          <button
            type="button"
            className={activeTab === 'postavke' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('postavke')}
          >
            Postavke
          </button>
        </nav>
      ) : (
        <nav className="tabs">
          <button
            type="button"
            className={activeTab === 'danas' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('danas')}
          >
            Danas ({assignedPendingWorkouts.length})
          </button>
          <button
            type="button"
            className={activeTab === 'treninzi' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('treninzi')}
          >
            Treninzi
          </button>
          <button
            type="button"
            className={activeTab === 'kalendar' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('kalendar')}
          >
            Kalendar
          </button>
          <button
            type="button"
            className={activeTab === 'napredak' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('napredak')}
          >
            Napredak
          </button>
          <button
            type="button"
            className={activeTab === 'jelovnik' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('jelovnik')}
          >
            Jelovnik
          </button>
          <button
            type="button"
            className={activeTab === 'profil' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('profil')}
          >
            Profil
          </button>
        </nav>
      )}

      {authMessage && <p className="auth-status mb-16">{authMessage}</p>}

      {role === 'admin' && activeTab === 'klijenti' && (
        <section className="card">
          <div className="row-between">
            <div>
              <h2>Moji klijenti ({clientsList.length})</h2>
              <p className="muted small mt-8">
                Kod trenera:{' '}
                <strong className="badge">{adminTrainerCode || '...'}</strong>
              </p>
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => setActiveTab('zadaj')}
            >
              + Zadaj trening
            </button>
          </div>

          {clientsList.length === 0 ? (
            <p className="muted small mt-16">
              Još nema klijenata povezanih na kod{' '}
              <strong>{adminTrainerCode}</strong>.
            </p>
          ) : (
            <div className="log-list mt-16">
              {clientsList.map((client) => (
                <div key={client.userKey} className="log-item">
                  <div className="log-meta">
                    <strong>{client.userKey}</strong>
                    <div className="muted small">
                      Cilj: {client.profile?.cilj || 'definicija'} • Težina:{' '}
                      {client.profile?.tezinaKg || '-'} kg • Treninga:{' '}
                      {client.workoutsCount}
                    </div>
                  </div>
                  <div className="log-right">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setAssignClientKey(client.userKey);
                        setActiveTab('zadaj');
                      }}
                    >
                      Zadaj trening
                    </button>
                    <button
                      type="button"
                      className={
                        inspectedClientKey === client.userKey
                          ? 'btn-primary'
                          : 'btn-secondary'
                      }
                      onClick={() => {
                        setInspectedClientKey(client.userKey);
                        setActiveTab('kalendar');
                      }}
                    >
                      Kalendar
                    </button>
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={() => handleDeleteClient(client.userKey)}
                    >
                      Obriši
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {role === 'admin' && activeTab === 'zadaj' && (
        <section className="card">
          <h2>Zadaj trening klijentu</h2>
          <p className="muted small mt-8">
            Izaberi gotov trening, ručno čekiraj vježbe (Snaga / Kardio) ili
            generiši nasumični HIIT (8–10 vježbi).
          </p>

          <div className="pill-group mt-16">
            <button
              type="button"
              className={builderMode === 'gotov' ? 'pill active' : 'pill'}
              onClick={() => setBuilderMode('gotov')}
            >
              Gotov trening
            </button>
            <button
              type="button"
              className={builderMode === 'rucno' ? 'pill active' : 'pill'}
              onClick={() => setBuilderMode('rucno')}
            >
              Odaberi vježbe ručno
            </button>
            <button
              type="button"
              className={builderMode === 'hiit' ? 'pill active' : 'pill'}
              onClick={() => {
                setBuilderMode('hiit');
                setHiitExercises(pickRandomHiitExercises());
              }}
            >
              HIIT (8–10 random vježbi)
            </button>
          </div>

          <form className="mt-16" onSubmit={handleAssignWorkout}>
            <div className="grid-inputs">
              <label>
                Klijent
                <select
                  value={assignClientKey}
                  onChange={(e) => setAssignClientKey(e.target.value)}
                >
                  <option value="">-- Izaberi klijenta --</option>
                  {clientsList.map((c) => (
                    <option key={c.userKey} value={c.userKey}>
                      {c.userKey}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Datum
                <input
                  type="date"
                  value={assignDate}
                  onChange={(e) => setAssignDate(e.target.value)}
                />
              </label>

              <label>
                Okvirno kcal
                <input
                  type="number"
                  min="0"
                  max="5000"
                  value={assignKcal}
                  onChange={(e) => setAssignKcal(e.target.value)}
                />
              </label>
            </div>

            {renderBuilderControls()}

            <button
              type="submit"
              className="btn-primary mt-16"
              disabled={assigningWorkout || clientsList.length === 0}
            >
              {assigningWorkout ? 'Zadavanje...' : '+ Zadaj trening klijentu'}
            </button>
          </form>
        </section>
      )}

      {role === 'admin' && activeTab === 'poruke' && (
        <section className="card">
          <h2>Poruka trenera za određeni dan</h2>
          <p className="muted small mt-8">
            Ostavi napomenu ili naglasak za vježbe na izabrani datum — klijent
            će je vidjeti na taj dan.
          </p>

          <form className="mt-16" onSubmit={handleSaveCoachNote}>
            <div className="grid-inputs">
              <label>
                Klijent
                <select
                  value={assignClientKey}
                  onChange={(e) => setAssignClientKey(e.target.value)}
                >
                  <option value="">-- Izaberi klijenta --</option>
                  {clientsList.map((c) => (
                    <option key={c.userKey} value={c.userKey}>
                      {c.userKey}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Datum
                <input
                  type="date"
                  value={noteDateInput}
                  onChange={(e) => setNoteDateInput(e.target.value)}
                />
              </label>
            </div>

            <label className="mt-12">
              Poruka / naglasak za vježbe na taj dan
              <input
                type="text"
                placeholder="npr. Fokus na kontrolisan spust i pauzu u donjoj tački"
                value={noteTextInput}
                onChange={(e) => setNoteTextInput(e.target.value)}
              />
            </label>

            <button
              type="submit"
              className="btn-primary mt-16"
              disabled={savingNote || !noteTargetClientKey}
            >
              {savingNote ? 'Čuvanje...' : 'Sačuvaj poruku za dan'}
            </button>
          </form>

          {Object.keys(coachNotesByDate).length > 0 && (
            <div className="log-list mt-16">
              <h3>Sačuvane poruke za klijenta</h3>
              {Object.entries(coachNotesByDate)
                .sort((a, b) => b[0].localeCompare(a[0]))
                .map(([iso, msg]) => (
                  <div key={iso} className="log-item">
                    <div className="log-meta">
                      <strong>{formatReadableDate(iso)}</strong>
                      <div className="muted small">{msg}</div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>
      )}

      {role === 'admin' && activeTab === 'postavke' && (
        <section className="card">
          <h2>Postavke trenera</h2>

          <div className="row-between mt-16">
            <div>
              <strong>Kod trenera:</strong>{' '}
              <span className="badge">{adminTrainerCode || 'Učitavanje...'}</span>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleRegenerateTrainerCode}
              disabled={regeneratingCode}
            >
              {regeneratingCode ? 'Generisanje...' : 'Generiši novi kod'}
            </button>
          </div>

          <form className="auth-form mt-16" onSubmit={handleSaveBrandName}>
            <label>
              Naziv brenda (ostavi prazno za PeakCoach)
              <input
                type="text"
                placeholder="npr. Forma Gym"
                value={brandInput}
                onChange={(e) => setBrandInput(e.target.value)}
              />
            </label>
            <button
              type="submit"
              className="btn-primary auth-submit"
              disabled={brandSaving}
            >
              {brandSaving ? 'Čuvanje...' : 'Sačuvaj naziv brenda'}
            </button>
          </form>

          <form className="auth-form mt-16" onSubmit={handleChangeAdminPassword}>
            <label>
              Trenutna šifra
              <input
                type="password"
                placeholder="Trenutna šifra"
                value={oldAdminPass}
                onChange={(e) => setOldAdminPass(e.target.value)}
              />
            </label>
            <label>
              Nova šifra
              <input
                type="password"
                placeholder="Nova šifra"
                value={newAdminPass}
                onChange={(e) => setNewAdminPass(e.target.value)}
              />
            </label>
            <button
              type="submit"
              className="btn-secondary auth-submit"
              disabled={changingPass}
            >
              {changingPass ? 'Čuvanje...' : 'Promijeni šifru'}
            </button>
          </form>
        </section>
      )}

      {role !== 'admin' && activeTab === 'danas' && (
        <>
          {coachNotesByDate[todayIso] && (
            <section className="card">
              <h3>Poruka trenera za danas ({formatReadableDate(todayIso)})</h3>
              <p className="auth-status mt-8">{coachNotesByDate[todayIso]}</p>
            </section>
          )}

          <section className="card">
            <div className="row-between">
              <div>
                <h2>Zadano za potvrdu ({assignedPendingWorkouts.length})</h2>
                <p className="muted small mt-8">
                  Klikni „Označi kao urađeno“ tek kad završiš trening.
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setActiveTab('treninzi')}
              >
                + Treninzi
              </button>
            </div>

            {assignedPendingWorkouts.length === 0 ? (
              <p className="muted small mt-16">
                Trenutno nema neoznačenih treninga.
              </p>
            ) : (
              <div className="log-list mt-16">
                {assignedPendingWorkouts.map(renderWorkoutRow)}
              </div>
            )}
          </section>

          <section className="card">
            <div className="row-between">
              <h2>Današnji treninzi ({formatReadableDate(todayIso)})</h2>
            </div>

            {todayWorkouts.length === 0 ? (
              <p className="muted small mt-16">
                Za danas još nema upisanih treninga.
              </p>
            ) : (
              <div className="log-list mt-16">
                {todayWorkouts.map(renderWorkoutRow)}
              </div>
            )}
          </section>
        </>
      )}

      {role !== 'admin' && activeTab === 'treninzi' && (
        <section className="card">
          <h2>Treninzi</h2>
          <p className="muted small mt-8">
            Izaberi gotov trening, čekiraj vježbe po kategorijama ili generiši
            nasumični HIIT (8–10 vježbi).
          </p>

          <div className="pill-group mt-16">
            <button
              type="button"
              className={builderMode === 'gotov' ? 'pill active' : 'pill'}
              onClick={() => setBuilderMode('gotov')}
            >
              Gotov trening
            </button>
            <button
              type="button"
              className={builderMode === 'rucno' ? 'pill active' : 'pill'}
              onClick={() => setBuilderMode('rucno')}
            >
              Odaberi vježbe
            </button>
            <button
              type="button"
              className={builderMode === 'hiit' ? 'pill active' : 'pill'}
              onClick={() => {
                setBuilderMode('hiit');
                setHiitExercises(pickRandomHiitExercises());
              }}
            >
              HIIT (8–10 random vježbi)
            </button>
          </div>

          <form className="mt-16" onSubmit={handleClientAddWorkout}>
            <div className="grid-inputs">
              <label>
                Datum
                <input
                  type="date"
                  value={workoutDate}
                  onChange={(e) => {
                    setWorkoutDate(e.target.value);
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                />
              </label>
            </div>

            {renderBuilderControls()}

            <button type="submit" className="btn-primary mt-16">
              + Sačuvaj trening
            </button>
          </form>
        </section>
      )}

      {role !== 'admin' && activeTab === 'napredak' && (
        <section className="card">
          <h2>Moj napredak</h2>
          <div className="header-stats mt-16">
            <div className="mini-stat">
              <span>Ukupno treninga</span>
              <strong>{visibleWorkouts.length}</strong>
            </div>
            <div className="mini-stat">
              <span>Aktivnih dana</span>
              <strong>{activeDaysCount}</strong>
            </div>
            <div className="mini-stat highlight">
              <span>Potrošeno</span>
              <strong>{totalBurnedKcal} kcal</strong>
            </div>
          </div>

          <div className="mt-16">
            <h3>Potrošnja po danima</h3>
            <ProgressChart workouts={visibleWorkouts} />
          </div>

          <div className="mt-16">
            <h3>
              Rekordi po vježbi {maxLiftKg > 0 ? `(max ${maxLiftKg} kg)` : ''}
            </h3>
            {bestWeightsByExercise.length === 0 ? (
              <p className="muted small mt-8">Još nema unosa sa kilažom.</p>
            ) : (
              <div className="log-list mt-8">
                {bestWeightsByExercise.map((item) => (
                  <div key={item.naziv} className="log-item">
                    <div className="log-meta">
                      <strong>{item.naziv}</strong>
                      <div className="muted small">
                        {item.grupa} • {item.datum}
                      </div>
                    </div>
                    <span className="kcal-tag">{item.kilazaKg} kg</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {role !== 'admin' && activeTab === 'profil' && (
        <>
          <section className="card">
            <h2>Povezivanje sa trenerom</h2>
            <p className="muted small mt-8">
              {clientTrainerCode
                ? `Povezan/a sa trenerom (kod: ${clientTrainerCode}).`
                : 'Unesi kod trenera da ti može zadavati treninge.'}
            </p>
            <form
              className="auth-form mt-12"
              onSubmit={handleSaveClientTrainerCode}
            >
              <label>
                Kod trenera
                <input
                  type="text"
                  placeholder="npr. 8K4M2P9X"
                  value={trainerCodeInput}
                  onChange={(e) =>
                    setTrainerCodeInput(cleanCodeInput(e.target.value))
                  }
                />
              </label>
              <button type="submit" className="btn-primary auth-submit">
                Sačuvaj kod
              </button>
            </form>
          </section>

          <section className="card">
            <h2>Profil i ciljevi</h2>
            <div className="grid-inputs">
              <label>
                Spol
                <select
                  value={profile.spol}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, spol: e.target.value }))
                  }
                >
                  <option value="zenski">Ženski</option>
                  <option value="muski">Muški</option>
                </select>
              </label>

              <label>
                Godine
                <input
                  type="number"
                  min="12"
                  max="100"
                  value={profile.godine}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, godine: e.target.value }))
                  }
                />
              </label>

              <label>
                Visina (cm)
                <input
                  type="number"
                  min="120"
                  max="230"
                  value={profile.visinaCm}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, visinaCm: e.target.value }))
                  }
                />
              </label>

              <label>
                Težina (kg)
                <input
                  type="number"
                  min="35"
                  max="250"
                  step="0.5"
                  value={profile.tezinaKg}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, tezinaKg: e.target.value }))
                  }
                />
              </label>

              <label>
                Aktivnost
                <select
                  value={profile.aktivnost}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, aktivnost: e.target.value }))
                  }
                >
                  {Object.entries(ACTIVITY_FACTORS).map(([key, cfg]) => (
                    <option key={key} value={key}>
                      {cfg.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Cilj
                <select
                  value={profile.cilj}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, cilj: e.target.value }))
                  }
                >
                  <option value="bulk">Bulk (Masa)</option>
                  <option value="definicija">Definicija</option>
                  <option value="deficit">Deficit</option>
                </select>
              </label>

              {profile.cilj === 'deficit' && (
                <label>
                  Tempo / sedmici (0.5–2 kg)
                  <div className="pace-row">
                    <input
                      type="range"
                      min="0.5"
                      max="2"
                      step="0.1"
                      value={profile.sedmicniGubitakKg}
                      onChange={(e) =>
                        setProfile((p) => ({
                          ...p,
                          sedmicniGubitakKg: Number(e.target.value),
                        }))
                      }
                    />
                    <strong>
                      {Number(profile.sedmicniGubitakKg).toFixed(1)} kg
                    </strong>
                  </div>
                  <div className="pace-presets">
                    {[0.5, 1, 1.5, 2].map((val) => (
                      <button
                        key={val}
                        type="button"
                        className={
                          Number(profile.sedmicniGubitakKg) === val
                            ? 'pill subtle active'
                            : 'pill subtle'
                        }
                        onClick={() =>
                          setProfile((p) => ({ ...p, sedmicniGubitakKg: val }))
                        }
                      >
                        {val} kg
                      </button>
                    ))}
                  </div>
                </label>
              )}
            </div>

            <div className="macro-strip">
              <span>
                Makrosi: <strong>{nutrition.proteinG}g</strong> P •{' '}
                <strong>{nutrition.carbsG}g</strong> UH •{' '}
                <strong>{nutrition.fatsG}g</strong> M
              </span>
              <span>
                Ukupno potrošeno: <strong>{totalBurnedKcal} kcal</strong>
              </span>
            </div>

            {profile.cilj === 'deficit' && (
              <div className="deficit-note">
                <span>
                  Deficit: <strong>-{nutrition.dailyDeltaKcal} kcal/dan</strong>
                </span>
                {nutrition.clampedToFloor && (
                  <span className="warn-text">
                    Min. prag: {nutrition.minSafeCalories} kcal/dan
                  </span>
                )}
              </div>
            )}
          </section>
        </>
      )}

      {activeTab === 'kalendar' && (
        <section className="card">
          <div className="row-between">
            <h2>
              Kalendar
              {role === 'admin' && inspectedClientKey
                ? ` (${inspectedClientKey})`
                : ''}
            </h2>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setSelectedDate(todayIso);
                setWorkoutDate(todayIso);
                setCalendarMonth({
                  year: now.getFullYear(),
                  month: now.getMonth(),
                });
              }}
            >
              Danas
            </button>
          </div>

          <div className="calendar-layout mt-16">
            <div className="calendar-box">
              <div className="calendar-header">
                <button
                  type="button"
                  className="cal-nav-btn"
                  onClick={() => handleChangeMonth(-1)}
                  aria-label="Prethodni mjesec"
                >
                  ‹
                </button>
                <strong className="cal-month-title">{monthLabel}</strong>
                <button
                  type="button"
                  className="cal-nav-btn"
                  onClick={() => handleChangeMonth(1)}
                  aria-label="Sljedeći mjesec"
                >
                  ›
                </button>
              </div>

              <div className="cal-weekdays">
                {['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'].map((wd) => (
                  <span key={wd}>{wd}</span>
                ))}
              </div>

              <div className="cal-grid">
                {calendarCells.map((cell, idx) => {
                  if (!cell) {
                    return <div key={`empty-${idx}`} className="cal-empty" />;
                  }
                  const dayItems = workoutsByDate[cell.iso] || [];
                  const isSelected = cell.iso === selectedDate;
                  const isToday = cell.iso === todayIso;
                  const hasWorkouts = dayItems.length > 0;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => handleSelectCalendarDay(cell.iso)}
                      className={[
                        'cal-day',
                        isSelected ? 'selected' : '',
                        isToday ? 'today' : '',
                        hasWorkouts ? 'has-workout' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <span>{cell.day}</span>
                      {hasWorkouts && (
                        <span className="cal-dot">{dayItems.length}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="day-detail-box">
              <h3>Pregled za {formatReadableDate(selectedDate)}</h3>
              <p className="muted small">
                Treninga: <strong>{selectedDayWorkouts.length}</strong> •{' '}
                <strong>{selectedDayKcal} kcal</strong>
              </p>

              {selectedDayNote && (
                <p className="auth-status mt-12">
                  Poruka trenera: {selectedDayNote}
                </p>
              )}

              {selectedDayWorkouts.length === 0 ? (
                <p className="muted mt-12">Nema upisanih treninga za datum.</p>
              ) : (
                <div className="log-list mt-12">
                  {selectedDayWorkouts.map(renderWorkoutRow)}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'jelovnik' && (
        <section className="card">
          <div className="row-between">
            <div>
              <h2>7-dnevni jelovnik ({profile.cilj})</h2>
              <p className="muted small mt-8">
                {activeGuide.naslov} • ~{nutrition.targetCalories} kcal
              </p>
            </div>
            {role === 'admin' && (
              <button
                type="button"
                className="btn-primary"
                onClick={handleSaveCustomMealPlan}
                disabled={mealSaving}
              >
                {mealSaving ? 'Čuvanje...' : 'Sačuvaj izmjene'}
              </button>
            )}
          </div>

          {mealStatusMessage && (
            <p className="auth-status mt-12">{mealStatusMessage}</p>
          )}

          <div className="pill-group mt-12">
            {weeklyMeals.map((dayItem, idx) => (
              <button
                key={dayItem.dan || idx}
                type="button"
                className={selectedDayIndex === idx ? 'pill active' : 'pill'}
                onClick={() => {
                  setSelectedDayIndex(idx);
                  setEditingMealId(null);
                }}
              >
                {dayItem.dan || `Dan ${idx + 1}`} ({dayItem.ukupnoKcal || 0}{' '}
                kcal)
              </button>
            ))}
          </div>

          {currentDayPlan && (
            <div className="log-list mt-16">
              {(currentDayPlan.obroci || []).map((meal) => {
                const isEditing = editingMealId === meal.id;
                return (
                  <div key={meal.id} className="log-item">
                    {isEditing && role === 'admin' ? (
                      <div className="grid-inputs" style={{ width: '100%' }}>
                        <label>
                          Obrok
                          <input
                            type="text"
                            value={meal.obrok || ''}
                            onChange={(e) =>
                              handleMealFieldChange(
                                meal.id,
                                'obrok',
                                e.target.value
                              )
                            }
                          />
                        </label>
                        <label>
                          Naziv jela
                          <input
                            type="text"
                            value={meal.naziv || ''}
                            onChange={(e) =>
                              handleMealFieldChange(
                                meal.id,
                                'naziv',
                                e.target.value
                              )
                            }
                          />
                        </label>
                        <label>
                          Kalorije (kcal)
                          <input
                            type="number"
                            min="0"
                            value={meal.kcal || 0}
                            onChange={(e) =>
                              handleMealFieldChange(
                                meal.id,
                                'kcal',
                                e.target.value
                              )
                            }
                          />
                        </label>
                        <div className="log-right">
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => setEditingMealId(null)}
                          >
                            Gotovo
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="log-meta">
                          <strong>
                            {meal.obrok ? `${meal.obrok}: ` : ''}
                            {meal.naziv}
                          </strong>
                          <div className="muted small">
                            {meal.opis || activeGuide.savjet}
                          </div>
                        </div>
                        <div className="log-right">
                          <span className="kcal-tag">{meal.kcal || 0} kcal</span>
                          {role === 'admin' && (
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => setEditingMealId(meal.id)}
                            >
                              Uredi
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}