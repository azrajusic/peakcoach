const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:4000';

export function getUserKey(email, authUser) {
  const raw = authUser?.email || email?.trim() || 'default_user';
  return raw.toLowerCase();
}

export async function loginAdmin(email, password) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Neuspješna prijava.');
  }
  return data; // { role: 'admin', email, trainerCode, token }
}

export async function changeAdminPassword(oldPassword, newPassword, token) {
  const res = await fetch(`${API_BASE}/api/auth/password`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ oldPassword, newPassword }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Greška pri promjeni šifre.');
  }
  return data;
}

export async function fetchTrainerCode(token) {
  const res = await fetch(`${API_BASE}/api/admin/trainer-code`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Greška pri učitavanju koda trenera.');
  }
  return data;
}

export async function regenerateTrainerCode(token) {
  const res = await fetch(`${API_BASE}/api/admin/trainer-code/regenerate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Greška pri generisanju novog koda trenera.');
  }
  return data;
}

export async function fetchBranding(adminEmail = '') {
  const query = adminEmail
    ? `?adminEmail=${encodeURIComponent(String(adminEmail).trim().toLowerCase())}`
    : '';
  const res = await fetch(`${API_BASE}/api/branding${query}`);
  if (!res.ok) throw new Error('Greška pri učitavanju naziva brenda.');
  return res.json();
}

export async function saveBranding(brandName, token) {
  const res = await fetch(`${API_BASE}/api/branding`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ brandName }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Greška pri čuvanju naziva brenda.');
  }
  return data;
}

export async function fetchAdminClients(token) {
  const res = await fetch(`${API_BASE}/api/admin/clients`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Greška pri učitavanju klijenata.');
  }
  return data;
}

export async function deleteAdminClient(userKey, token) {
  const res = await fetch(`${API_BASE}/api/admin/clients/${encodeURIComponent(userKey)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Greška pri brisanju klijenta.');
  }
  return data;
}

export async function fetchCustomMealPlan(goalKey) {
  const res = await fetch(
    `${API_BASE}/api/meal-plans?goalKey=${encodeURIComponent(goalKey)}`
  );
  if (!res.ok) throw new Error('Greška pri učitavanju jelovnika iz MongoDB-a');
  return res.json();
}

export async function saveCustomMealPlan(goalKey, weeklyPlan, token) {
  const res = await fetch(`${API_BASE}/api/meal-plans`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ goalKey, weeklyPlan }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Greška pri čuvanju jelovnika u MongoDB');
  }
  return data;
}

export async function fetchCloudState(userKey) {
  const res = await fetch(
    `${API_BASE}/api/state?userKey=${encodeURIComponent(userKey)}`
  );
  if (!res.ok) throw new Error('Greška pri učitavanju iz MongoDB-a');
  return res.json();
}

export async function saveCloudProfile(userKey, profile, trainerCode) {
  const payload = { userKey, profile };
  if (trainerCode !== undefined) {
    payload.trainerCode = trainerCode;
  }
  const res = await fetch(`${API_BASE}/api/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Greška pri čuvanju profila u MongoDB');
  return res.json();
}

export async function createCloudWorkout(userKey, workout) {
  const res = await fetch(`${API_BASE}/api/workouts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userKey, workout }),
  });
  if (!res.ok) throw new Error('Greška pri upisu treninga u MongoDB');
  return res.json();
}

export async function assignWorkoutToClient(userKey, workout, token) {
  const res = await fetch(`${API_BASE}/api/admin/assign-workout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ userKey, workout }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Greška pri zadavanju treninga klijentu.');
  }
  return data;
}

export async function markWorkoutCompleted(id) {
  if (!id || typeof id === 'number') return { ok: true, id, status: 'completed' };
  const res = await fetch(`${API_BASE}/api/workouts/${encodeURIComponent(id)}/complete`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Greška pri označavanju treninga kao urađenog.');
  }
  return data;
}

export async function deleteCloudWorkout(id) {
  if (!id || typeof id === 'number') return;
  const res = await fetch(`${API_BASE}/api/workouts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Greška pri brisanju treninga iz MongoDB');
  return res.json();
}
export async function fetchCoachNotes(clientKey) {
  const cleanKey = String(clientKey || '').trim().toLowerCase();
  if (!cleanKey) return { notes: [] };
  const res = await fetch(
    `${API_BASE}/api/coach-notes?clientKey=${encodeURIComponent(cleanKey)}`
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Greška pri učitavanju poruka trenera.');
  }
  return data;
}

export async function saveCoachNote(clientKey, isoDate, message, token) {
  const res = await fetch(`${API_BASE}/api/coach-notes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ clientKey, isoDate, message }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Greška pri čuvanju poruke trenera.');
  }
  return data;
}