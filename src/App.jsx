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
} from './utils/mongoApi';
import {
  ACTIVITY_FACTORS,
  calculateBMR,
  calculateExerciseCalories,
  calculateGoalNutrition,
  calculateTDEE,
} from './utils/calculators';
import { EXERCISES_DB, MUSCLE_GROUPS } from './data/exercises';
import { GOAL_GUIDES, generateWeeklyMealPlan } from './data/mealPlans';
import PeakLogo from './components/PeakLogo';
import './App.css';

const STORAGE_PREFIX = 'peakcoach_client_v3_';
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
          status: item.status || 'completed',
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
    // ignoriši greške skladištenja ako nije dostupno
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
        Još nema upisanih treninga za prikaz grafika. Dodaj prvi trening u
        sekciji „Moji treninzi“ i ovdje će se prikazati linija napretka.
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

  const gridTicks = [0, 0.5, 1];

  return (
    <div className="mt-12" style={{ width: '100%', overflowX: 'auto' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{
          width: '100%',
          minWidth: '320px',
          height: 'auto',
          display: 'block',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
        }}
        role="img"
        aria-label="Grafik potrošenih kalorija po danima"
      >
        {gridTicks.map((ratio) => {
          const y = padTop + innerH - ratio * innerH;
          const labelVal = Math.round(maxVal * ratio);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="#64748b"
              >
                {labelVal}
              </text>
            </g>
          );
        })}

        {areaPoints && (
          <polygon points={areaPoints} fill="rgba(15, 118, 110, 0.12)" />
        )}

        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#0f766e"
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
              fill="#0f766e"
              stroke="#ffffff"
              strokeWidth="2"
            />
            <text
              x={p.x}
              y={p.y - 10}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#0f172a"
            >
              {p.kcal}
            </text>
            <text
              x={p.x}
              y={height - 12}
              textAnchor="middle"
              fontSize="11"
              fill="#475569"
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

  // Uloga (admin = trener, client = klijent) i prijava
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

  // Jedinstveni kod trenera (admin)
  const [adminTrainerCode, setAdminTrainerCode] = useState('');
  const [regeneratingCode, setRegeneratingCode] = useState(false);

  // Promjena admin šifre
  const [oldAdminPass, setOldAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [changingPass, setChangingPass] = useState(false);

  // Brendiranje i lista klijenata
  const [brandName, setBrandName] = useState('PeakCoach');
  const [brandInput, setBrandInput] = useState('');
  const [brandSaving, setBrandSaving] = useState(false);
  const [clientsList, setClientsList] = useState([]);
  const [inspectedClientKey, setInspectedClientKey] = useState('');

  // Zadavanje treninga klijentu i označavanje kao urađeno
  const [assignClientKey, setAssignClientKey] = useState('');
  const [assignTitle, setAssignTitle] = useState('');
  const [assignDate, setAssignDate] = useState(todayIso);
  const [assignType, setAssignType] = useState('Snaga');
  const [assignGroup, setAssignGroup] = useState('Noge');
  const [assignEquipment, setAssignEquipment] = useState('Sprava');
  const [assignSets, setAssignSets] = useState(3);
  const [assignReps, setAssignReps] = useState(12);
  const [assignWeightKg, setAssignWeightKg] = useState(0);
  const [assignMinutes, setAssignMinutes] = useState(25);
  const [assignKcal, setAssignKcal] = useState(180);
  const [assigningWorkout, setAssigningWorkout] = useState(false);
  const [completingWorkoutId, setCompletingWorkoutId] = useState('');

  // Prilagođeni 7-dnevni jelovnik iz MongoDB-a
  const [editableWeeklyMeals, setEditableWeeklyMeals] = useState(null);
  const [editingMealId, setEditingMealId] = useState(null);
  const [mealStatusMessage, setMealStatusMessage] = useState('');
  const [mealSaving, setMealSaving] = useState(false);

  // PWA instalacija
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installHint, setInstallHint] = useState('');

  // Aktivna sekcija nakon prijave
  const [activeTab, setActiveTab] = useState(
    savedAdminToken ? 'klijenti' : 'trening'
  );
  const [workoutType, setWorkoutType] = useState('Snaga');
  const [selectedGroup, setSelectedGroup] = useState('Noge');
  const [equipmentFilter, setEquipmentFilter] = useState('Sve');

  const firstGroupExercise =
    EXERCISES_DB.find((ex) => ex.grupa === 'Noge') || EXERCISES_DB[0];

  const [selectedExerciseId, setSelectedExerciseId] = useState(
    firstGroupExercise.id
  );
  const [sets, setSets] = useState(3);
  const [reps, setReps] = useState(12);
  const [workingWeightKg, setWorkingWeightKg] = useState(20);
  const [cardioMinutes, setCardioMinutes] = useState(25);
  const [cardioType, setCardioType] = useState('Eliptični trenažer (Orbitek)');
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);

  const activeUserKey =
    inspectedClientKey || (authUser?.email ? getUserKey(email, authUser) : '');

  useEffect(() => {
    if (inspectedClientKey) {
      setAssignClientKey(inspectedClientKey);
    } else if (clientsList.length > 0 && !assignClientKey) {
      setAssignClientKey(clientsList[0].userKey);
    }
  }, [inspectedClientKey, clientsList, assignClientKey]);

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
        const nextWorkouts = Array.isArray(data?.workouts)
          ? data.workouts
          : localBundle?.loggedWorkouts || [];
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
      setActiveTab('trening');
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
          ? `Povezani ste sa trenerom (kod: ${nextCode}). Vaš profil je vidljiv tom treneru.`
          : 'Kod trenera je uklonjen (nalog nije povezan ni sa jednim trenerom).'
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
      setAuthMessage(`Novi jedinstveni kod trenera je kreiran: ${data.trainerCode}`);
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
      setAuthMessage('Šifra je uspješno promijenjena i sačuvana u bazi.');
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
      setAuthMessage(
        data.brandName === 'PeakCoach'
          ? 'Prikazuje se zadani naziv brenda: PeakCoach.'
          : `Naziv brenda je sačuvan: ${data.brandName}.`
      );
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
      setAuthMessage(`Klijent ${clientUserKey} je obrisan iz vaše liste i baze.`);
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
    setAuthMessage('');
    localStorage.removeItem(LAST_CLIENT_EMAIL_KEY);
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_EMAIL_KEY);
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
    if (role !== 'admin' || !adminToken) {
      setMealStatusMessage(
        'Samo prijavljeni trener može sačuvati izmjene jelovnika.'
      );
      return;
    }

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
      setMealStatusMessage(
        `Jelovnik za cilj „${profile.cilj}“ je sačuvan u bazu i vidljiv klijentima.`
      );
    } catch (err) {
      setMealStatusMessage(`Greška pri čuvanju: ${err.message}`);
    } finally {
      setMealSaving(false);
    }
  };

  const filteredExercises = EXERCISES_DB.filter((ex) => {
    const matchesGroup = ex.grupa === selectedGroup;
    const matchesEquipment =
      equipmentFilter === 'Sve' || ex.oprema === equipmentFilter;
    return matchesGroup && matchesEquipment;
  });

  const activeExercise =
    EXERCISES_DB.find((ex) => ex.id === selectedExerciseId) ||
    filteredExercises[0] ||
    EXERCISES_DB[0];

  const handleGroupChange = (group) => {
    setSelectedGroup(group);
    const nextList = EXERCISES_DB.filter(
      (ex) =>
        ex.grupa === group &&
        (equipmentFilter === 'Sve' || ex.oprema === equipmentFilter)
    );
    const fallback = nextList[0] || EXERCISES_DB.find((ex) => ex.grupa === group);
    if (fallback) {
      setSelectedExerciseId(fallback.id);
    }
  };

  const handleEquipmentFilterChange = (eq) => {
    setEquipmentFilter(eq);
    const nextList = EXERCISES_DB.filter(
      (ex) => ex.grupa === selectedGroup && (eq === 'Sve' || ex.oprema === eq)
    );
    if (nextList[0]) {
      setSelectedExerciseId(nextList[0].id);
    }
  };

  const estimatedExerciseKcal =
    workoutType === 'Snaga'
      ? calculateExerciseCalories({
          met: activeExercise.met,
          userWeightKg: profile.tezinaKg,
          workingWeightKg: activeExercise.koristiTezinu ? workingWeightKg : 0,
          sets,
          reps,
        })
      : Math.max(
          1,
          Math.round(
            ((5.5 * 3.5 * (Number(profile.tezinaKg) || 65)) / 200) *
              (Number(cardioMinutes) || 1)
          )
        );

  const handleLogWorkout = async (e) => {
    e.preventDefault();
    const targetIso = workoutDate || todayIso;

    const entry =
      workoutType === 'Snaga'
        ? {
            id: `local-${Date.now()}`,
            isoDate: targetIso,
            datum: formatReadableDate(targetIso),
            tip: 'Snaga',
            grupa: activeExercise.grupa,
            naziv: activeExercise.naziv,
            oprema: activeExercise.oprema,
            serije: Number(sets) || 1,
            ponavljanja: Number(reps) || 1,
            kilazaKg: activeExercise.koristiTezinu
              ? Number(workingWeightKg) || 0
              : 0,
            kcal: estimatedExerciseKcal,
            status: 'completed',
          }
        : {
            id: `local-${Date.now()}`,
            isoDate: targetIso,
            datum: formatReadableDate(targetIso),
            tip: 'Kardio',
            grupa: 'Kardio',
            naziv: cardioType,
            oprema: 'Sprava / Aktivnost',
            trajanjeMin: Number(cardioMinutes) || 1,
            kcal: estimatedExerciseKcal,
            status: 'completed',
          };

    const nextWorkouts = [entry, ...loggedWorkouts];
    setLoggedWorkouts(nextWorkouts);
    setSelectedDate(targetIso);
    const [y, m] = targetIso.split('-').map(Number);
    if (y && m) {
      setCalendarMonth({ year: y, month: m - 1 });
    }

    const userKey = inspectedClientKey || getUserKey(email, authUser);
    if (userKey && userKey !== 'default_user') {
      const existing = readLocalClientBundle(userKey);
      writeLocalClientBundle(userKey, {
        profile,
        trainerCode: existing?.trainerCode || clientTrainerCode,
        loggedWorkouts: nextWorkouts,
      });
    }

    try {
      const saved = await createCloudWorkout(userKey, entry);
      if (saved?.id) {
        setLoggedWorkouts((prev) =>
          prev.map((w) => (w.id === entry.id ? { ...w, id: saved.id } : w))
        );
      }
    } catch {
      // Ostaje sačuvano lokalno ako backend nije dostupan
    }
  };

  const handleAssignWorkout = async (e) => {
    e.preventDefault();
    const targetClient = assignClientKey || inspectedClientKey;
    const cleanTitle = assignTitle.trim();
    const targetIso = assignDate || todayIso;

    if (!targetClient) {
      setAuthMessage('Izaberi klijenta kojem zadaješ trening.');
      return;
    }
    if (!cleanTitle) {
      setAuthMessage('Unesi naziv treninga ili vježbe.');
      return;
    }

    const workoutPayload =
      assignType === 'Snaga'
        ? {
            isoDate: targetIso,
            datum: formatReadableDate(targetIso),
            tip: 'Snaga',
            grupa: assignGroup,
            naziv: cleanTitle,
            oprema: assignEquipment,
            serije: Number(assignSets) || 3,
            ponavljanja: Number(assignReps) || 12,
            kilazaKg: Number(assignWeightKg) || 0,
            kcal: Number(assignKcal) || 0,
          }
        : {
            isoDate: targetIso,
            datum: formatReadableDate(targetIso),
            tip: 'Kardio',
            grupa: 'Kardio',
            naziv: cleanTitle,
            oprema: assignEquipment || 'Sprava / Aktivnost',
            trajanjeMin: Number(assignMinutes) || 20,
            kcal: Number(assignKcal) || 0,
          };

    setAssigningWorkout(true);
    try {
      const created = await assignWorkoutToClient(targetClient, workoutPayload, adminToken);
      setAssignTitle('');
      setAuthMessage(`Trening „${created.naziv}“ je zadat klijentu ${targetClient}.`);

      if (inspectedClientKey === targetClient) {
        setLoggedWorkouts((prev) => [created, ...prev]);
        setSelectedDate(targetIso);
      }

      const existingLocal = readLocalClientBundle(targetClient);
      if (existingLocal) {
        writeLocalClientBundle(targetClient, {
          ...existingLocal,
          loggedWorkouts: [created, ...(existingLocal.loggedWorkouts || [])],
        });
      }
    } catch (err) {
      setAuthMessage(err.message || 'Greška pri zadavanju treninga.');
    } finally {
      setAssigningWorkout(false);
    }
  };

  const handleCompleteWorkout = async (workoutId) => {
    if (!workoutId) return;
    setCompletingWorkoutId(workoutId);
    try {
      await markWorkoutCompleted(workoutId);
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
    } catch (err) {
      setAuthMessage(err.message || 'Greška pri označavanju treninga.');
    } finally {
      setCompletingWorkoutId('');
    }
  };

  const handleDeleteWorkout = async (id) => {
    setLoggedWorkouts((prev) => prev.filter((item) => item.id !== id));
    try {
      await deleteCloudWorkout(id);
    } catch {
      // ignoriši
    }
  };

  const handleSelectCalendarDay = (iso) => {
    setSelectedDate(iso);
    setWorkoutDate(iso);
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

  const selectedDayWorkouts = workoutsByDate[selectedDate] || [];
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

  // =====================================================================
  // 1. POČETNI EKRAN (SAMO PRIJAVA — DOK SE KORISNIK NE PRIJAVI)
  // =====================================================================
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

        <section className="card auth-card">
          <h2>Dobrodošli — odaberi ulogu za nastavak</h2>
          <p className="muted small mt-8">
            {selectedRoleChoice === 'trainer'
              ? 'Prijava za trenera: unesi svoju e-mail adresu i šifru.'
              : 'Prijava za klijenta: unesi svoju e-mail adresu (kod trenera unosiš nakon prijave u postavkama).'}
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

  // =====================================================================
  // 2. GLAVNI PRIKAZ NAKON PRIJAVE (ODVOJEN MENI ZA TRENERA I KLIJENTA)
  // =====================================================================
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
                onClick={() => setInspectedClientKey('')}
              >
                Zatvori pregled klijenta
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

      {/* NAVIGACIJA PO ULOZI */}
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
            className={activeTab === 'jelovnik' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('jelovnik')}
          >
            7-dnevni jelovnik
          </button>
          {inspectedClientKey && (
            <button
              type="button"
              className={activeTab === 'trening' ? 'tab active' : 'tab'}
              onClick={() => setActiveTab('trening')}
            >
              Treninzi klijenta ({inspectedClientKey})
            </button>
          )}
          <button
            type="button"
            className={activeTab === 'postavke' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('postavke')}
          >
            Postavke trenera
          </button>
        </nav>
      ) : (
        <nav className="tabs">
          <button
            type="button"
            className={activeTab === 'trening' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('trening')}
          >
            Moji treninzi
          </button>
          <button
            type="button"
            className={activeTab === 'napredak' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('napredak')}
          >
            Moj napredak
          </button>
          <button
            type="button"
            className={activeTab === 'jelovnik' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('jelovnik')}
          >
            Jelovnik i vodiči
          </button>
          <button
            type="button"
            className={activeTab === 'postavke' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('postavke')}
          >
            Profil i postavke
          </button>
        </nav>
      )}

      {authMessage && <p className="auth-status mb-16">{authMessage}</p>}

      {/* TRENER: KLIJENTI I ZADAVANJE TRENINGA */}
      {role === 'admin' && activeTab === 'klijenti' && (
        <section className="card">
          <div className="row-between">
            <div>
              <h2>Moji klijenti ({clientsList.length})</h2>
              <p className="muted small">
                Klijenti se povezuju unosom tvog koda trenera:{' '}
                <strong className="badge">{adminTrainerCode || '...'}</strong>
              </p>
            </div>
          </div>

          {clientsList.length === 0 ? (
            <p className="muted small mt-12">
              Još nema klijenata povezanih na tvoj kod trenera. Podijeli im kod{' '}
              <strong>{adminTrainerCode}</strong> da se povežu iz svojih
              postavki.
            </p>
          ) : (
            <div className="log-list mt-12">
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
                      className={
                        inspectedClientKey === client.userKey
                          ? 'btn-primary'
                          : 'btn-secondary'
                      }
                      onClick={() => {
                        setInspectedClientKey(client.userKey);
                        setAssignClientKey(client.userKey);
                        setActiveTab('trening');
                      }}
                    >
                      Otvori treninge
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

          <form className="mt-16" onSubmit={handleAssignWorkout}>
            <h3>Zadaj trening klijentu</h3>
            <div className="grid-inputs mt-12">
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
                Naziv treninga / vježbe
                <input
                  type="text"
                  placeholder="npr. Čučanj + Rumunsko mrtvo dizanje"
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                />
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
                Tip treninga
                <select
                  value={assignType}
                  onChange={(e) => setAssignType(e.target.value)}
                >
                  <option value="Snaga">Snaga</option>
                  <option value="Kardio">Kardio</option>
                </select>
              </label>

              {assignType === 'Snaga' ? (
                <>
                  <label>
                    Mišićna grupa
                    <select
                      value={assignGroup}
                      onChange={(e) => setAssignGroup(e.target.value)}
                    >
                      {MUSCLE_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Oprema
                    <input
                      type="text"
                      value={assignEquipment}
                      onChange={(e) => setAssignEquipment(e.target.value)}
                    />
                  </label>
                  <label>
                    Serije
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={assignSets}
                      onChange={(e) => setAssignSets(e.target.value)}
                    />
                  </label>
                  <label>
                    Ponavljanja
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={assignReps}
                      onChange={(e) => setAssignReps(e.target.value)}
                    />
                  </label>
                  <label>
                    Težina (kg)
                    <input
                      type="number"
                      min="0"
                      max="500"
                      step="0.5"
                      value={assignWeightKg}
                      onChange={(e) => setAssignWeightKg(e.target.value)}
                    />
                  </label>
                </>
              ) : (
                <label>
                  Trajanje (min)
                  <input
                    type="number"
                    min="1"
                    max="300"
                    value={assignMinutes}
                    onChange={(e) => setAssignMinutes(e.target.value)}
                  />
                </label>
              )}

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

            <button
              type="submit"
              className="btn-primary mt-12"
              disabled={assigningWorkout || clientsList.length === 0}
            >
              {assigningWorkout ? 'Zadavanje...' : '+ Zadaj trening klijentu'}
            </button>
          </form>
        </section>
      )}

      {/* TRENER: POSTAVKE (KOD, BREND, PROMJENA ŠIFRE) */}
      {role === 'admin' && activeTab === 'postavke' && (
        <section className="card">
          <h2>Postavke trenera</h2>

          <div className="row-between mt-12">
            <div>
              <strong>Jedinstveni kod trenera:</strong>{' '}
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
              Naziv brenda / teretane (ostavi prazno za PeakCoach)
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

      {/* KLIJENT: MOJ NAPREDAK + GRAFIK */}
      {role !== 'admin' && activeTab === 'napredak' && (
        <section className="card">
          <div className="row-between">
            <div>
              <h2>Moj napredak</h2>
              <p className="muted small">
                Pregled potrošenih kalorija po danima i rekorda po vježbama.
              </p>
            </div>
          </div>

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
              <span>Ukupno potrošeno</span>
              <strong>{totalBurnedKcal} kcal</strong>
            </div>
          </div>

          <div className="mt-16">
            <h3>Potrošnja kalorija po danima (zadnjih 10 aktivnih dana)</h3>
            <ProgressChart workouts={visibleWorkouts} />
          </div>

          <div className="mt-16">
            <h3>
              Najveće podignute kilaže po vježbi{' '}
              {maxLiftKg > 0 ? `(rekord: ${maxLiftKg} kg)` : ''}
            </h3>
            {bestWeightsByExercise.length === 0 ? (
              <p className="muted small mt-8">
                Još nema upisanih vježbi sa radnom kilažom.
              </p>
            ) : (
              <div className="log-list mt-8">
                {bestWeightsByExercise.map((item) => (
                  <div key={item.naziv} className="log-item">
                    <div className="log-meta">
                      <strong>{item.naziv}</strong>
                      <div className="muted small">
                        {item.grupa} • Zadnji rekord: {item.datum}
                      </div>
                    </div>
                    <div className="log-right">
                      <span className="kcal-tag">{item.kilazaKg} kg</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* KLIJENT: PROFIL, BMR KALKULATOR I KOD TRENERA */}
      {role !== 'admin' && activeTab === 'postavke' && (
        <>
          <section className="card">
            <h2>Povezivanje sa trenerom</h2>
            <p className="muted small mt-8">
              {clientTrainerCode
                ? `Trenutno si povezan/a sa trenerom (kod: ${clientTrainerCode}).`
                : 'Unesi kod koji ti je dao trener kako bi mogao pratiti tvoj napredak.'}
            </p>
            <form
              className="auth-form mt-12"
              onSubmit={handleSaveClientTrainerCode}
            >
              <label>
                Kod trenera (ostavi prazno ako nemaš trenera)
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
                Poveži sa trenerom
              </button>
            </form>
          </section>

          <section className="card">
            <h2>Profil i bazalni metabolizam (BMR)</h2>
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
                Nivo aktivnosti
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
                Sekcija / Cilj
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
                  Željeni tempo / sedmici (0.5–2 kg)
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
                Preporučeni makrosi dnevno:{' '}
                <strong>{nutrition.proteinG}g</strong> proteina •{' '}
                <strong>{nutrition.carbsG}g</strong> UH •{' '}
                <strong>{nutrition.fatsG}g</strong> masti
              </span>
              <span>
                Ukupno potrošeno u logu: <strong>{totalBurnedKcal} kcal</strong>
              </span>
            </div>

            {profile.cilj === 'deficit' && (
              <div className="deficit-note">
                <span>
                  Tempo:{' '}
                  <strong>
                    -{Number(profile.sedmicniGubitakKg).toFixed(1)} kg / sedmično
                  </strong>{' '}
                  (dnevni deficit:{' '}
                  <strong>-{nutrition.dailyDeltaKcal} kcal</strong>)
                </span>
                {nutrition.clampedToFloor && (
                  <span className="warn-text">
                    Primijenjen siguran donji prag ({nutrition.minSafeCalories}{' '}
                    kcal/dan) da unos ne bude prenizak.
                  </span>
                )}
              </div>
            )}
          </section>
        </>
      )}

      {/* MOJI TRENINZI I KALENDAR (KLIJENT ILI TRENER KAD OTVORI KLIJENTA) */}
      {activeTab === 'trening' && (
        <>
          <section className="card">
            <div className="row-between">
              <h2>Šta radiš?</h2>
              <div className="pill-group">
                {['Snaga', 'Kardio'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={workoutType === mode ? 'pill active' : 'pill'}
                    onClick={() => setWorkoutType(mode)}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {workoutType === 'Snaga' ? (
              <>
                <div className="pill-group mt-12">
                  {MUSCLE_GROUPS.map((group) => (
                    <button
                      key={group}
                      type="button"
                      className={
                        selectedGroup === group ? 'pill active' : 'pill'
                      }
                      onClick={() => handleGroupChange(group)}
                    >
                      {group}
                    </button>
                  ))}
                </div>

                <div className="pill-group mt-8">
                  {['Sve', 'Sprava', 'Slobodna težina', 'Bez sprava'].map((eq) => (
                    <button
                      key={eq}
                      type="button"
                      className={
                        equipmentFilter === eq
                          ? 'pill subtle active'
                          : 'pill subtle'
                      }
                      onClick={() => handleEquipmentFilterChange(eq)}
                    >
                      {eq}
                    </button>
                  ))}
                </div>

                <form
                  className="workout-builder mt-16"
                  onSubmit={handleLogWorkout}
                >
                  <div className="exercise-picker">
                    <label>
                      Izaberi vježbu ({filteredExercises.length} dostupno za{' '}
                      {selectedGroup})
                      <select
                        value={activeExercise.id}
                        onChange={(e) => setSelectedExerciseId(e.target.value)}
                      >
                        {filteredExercises.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.naziv} — [{ex.oprema}]
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="exercise-info-box">
                      <div className="badge-row">
                        <span className="badge">{activeExercise.grupa}</span>
                        <span className="badge">{activeExercise.oprema}</span>
                        <span className="badge">MET {activeExercise.met}</span>
                      </div>
                      <p className="mt-8">{activeExercise.uputstvo}</p>
                      <a
                        href={activeExercise.mediaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="video-link"
                      >
                        ▶ Pogledaj video / demonstraciju forme
                      </a>
                    </div>
                  </div>

                  <div className="inputs-column">
                    <label>
                      Datum treninga
                      <input
                        type="date"
                        value={workoutDate}
                        onChange={(e) => {
                          setWorkoutDate(e.target.value);
                          if (e.target.value) setSelectedDate(e.target.value);
                        }}
                      />
                    </label>

                    <label>
                      Broj serija
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={sets}
                        onChange={(e) => setSets(e.target.value)}
                      />
                    </label>

                    <label>
                      Ponavljanja po seriji
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={reps}
                        onChange={(e) => setReps(e.target.value)}
                      />
                    </label>

                    {activeExercise.koristiTezinu ? (
                      <label>
                        Radna kilaža / težina (kg)
                        <input
                          type="number"
                          min="0"
                          max="500"
                          step="0.5"
                          value={workingWeightKg}
                          onChange={(e) => setWorkingWeightKg(e.target.value)}
                        />
                      </label>
                    ) : (
                      <div className="bodyweight-note">
                        Vježba bez dodatne težine (koristi tvoju tjelesnu masu:{' '}
                        <strong>{profile.tezinaKg} kg</strong>)
                      </div>
                    )}

                    <div className="kcal-preview">
                      <span>Procijenjena potrošnja:</span>
                      <strong>~ {estimatedExerciseKcal} kcal</strong>
                    </div>

                    <button type="submit" className="btn-primary">
                      + Sačuvaj vježbu u dnevnik
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <form className="grid-inputs mt-16" onSubmit={handleLogWorkout}>
                <label>
                  Datum treninga
                  <input
                    type="date"
                    value={workoutDate}
                    onChange={(e) => {
                      setWorkoutDate(e.target.value);
                      if (e.target.value) setSelectedDate(e.target.value);
                    }}
                  />
                </label>
                <label>
                  Kardio aktivnost / sprava
                  <input
                    type="text"
                    value={cardioType}
                    onChange={(e) => setCardioType(e.target.value)}
                  />
                </label>
                <label>
                  Trajanje (minute)
                  <input
                    type="number"
                    min="1"
                    max="300"
                    value={cardioMinutes}
                    onChange={(e) => setCardioMinutes(e.target.value)}
                  />
                </label>
                <div className="kcal-preview">
                  <span>Procijenjeno:</span>
                  <strong>~ {estimatedExerciseKcal} kcal</strong>
                </div>
                <button type="submit" className="btn-primary">
                  + Sačuvaj kardio
                </button>
              </form>
            )}
          </section>

          <section className="card">
            <div className="row-between">
              <div>
                <h2>Kalendar treninga i težina</h2>
                <p className="muted small">
                  Klikni bilo koji datum da vidiš šta si radila i s kojim težinama.
                </p>
              </div>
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
                  {['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'].map(
                    (wd) => (
                      <span key={wd}>{wd}</span>
                    )
                  )}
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
                          <span
                            className="cal-dot"
                            title={`${dayItems.length} vježbi`}
                          >
                            {dayItems.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="day-detail-box">
                <div className="day-detail-top">
                  <div>
                    <h3>Pregled za {formatReadableDate(selectedDate)}</h3>
                    <p className="muted small">
                      Vježbi: <strong>{selectedDayWorkouts.length}</strong> •
                      Ukupno: <strong>{selectedDayKcal} kcal</strong>
                    </p>
                  </div>
                </div>

                {selectedDayWorkouts.length === 0 ? (
                  <p className="muted mt-12">
                    Za ovaj datum nema upisanih vježbi. Odaberi datum, unesi
                    vježbu i težinu iznad i klikni „Sačuvaj vježbu u dnevnik“.
                  </p>
                ) : (
                  <div className="log-list mt-12">
                    {selectedDayWorkouts.map((item) => (
                      <div key={item.id} className="log-item">
                        <div className="log-meta">
                          <strong>{item.naziv}</strong>{' '}
                          <span className="badge">
                            {item.status === 'assigned'
                              ? 'Zadano od trenera'
                              : 'Urađeno'}
                          </span>
                          <div className="muted small">
                            {item.grupa} • {item.oprema}
                            {item.tip === 'Snaga'
                              ? ` • ${item.serije}x${item.ponavljanja} • Težina: ${
                                  item.kilazaKg
                                    ? `${item.kilazaKg} kg`
                                    : 'tijelo (0 kg)'
                                }`
                              : ` • ${item.trajanjeMin} min`}
                          </div>
                        </div>
                        <div className="log-right">
                          <span className="kcal-tag">{item.kcal || 0} kcal</span>
                          {role !== 'admin' && item.status === 'assigned' && (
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
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      )}

      {/* 7-DNEVNI JELOVNIK I VODIČI PO CILJU */}
      {activeTab === 'jelovnik' && (
        <section className="card">
          <div className="row-between">
            <div>
              <h2>7-dnevni jelovnik ({profile.cilj})</h2>
              <p className="muted small">
                {activeGuide.naslov} • Dnevni okvir: ~{nutrition.targetCalories}{' '}
                kcal
              </p>
            </div>
            {role === 'admin' && (
              <button
                type="button"
                className="btn-primary"
                onClick={handleSaveCustomMealPlan}
                disabled={mealSaving}
              >
                {mealSaving ? 'Čuvanje...' : 'Sačuvaj izmjene jelovnika'}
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