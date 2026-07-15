const storageKeys = {
  entries: 'camera-disarm-entries',
  reasons: 'camera-disarm-reasons',
  users: 'camera-disarm-users',
  currentUser: 'camera-disarm-current-user',
  shiftTracker: 'camera-disarm-shift-tracker',
  savedIncidents: 'camera-disarm-saved-incidents',
};

const defaultReasons = [
  'Lived In',
  'Detection Outside',
  'Moving Items',
  'Unsecured/Lived In',
  'Unsecured Area',
];

let entries = loadEntries();
let reasons = loadReasons();
let editingId = null;
let currentUser = null;
let currentUserRole = 'user';
let currentUserCanManageUsers = false;
const validRoles = ['user', 'administrator', 'superuser'];
let shiftTrackerState = loadShiftTrackerState();
let savedIncidents = loadSavedIncidents();

const form = document.getElementById('disarmForm');
const unitInput = document.getElementById('unitNumber');
const reasonSelect = document.getElementById('reason');
const newReasonInput = document.getElementById('newReason');
const addReasonBtn = document.getElementById('addReasonBtn');
const disarmDateInput = document.getElementById('disarmDate');
const disarmedByInput = document.getElementById('disarmedBy');
const noteInput = document.getElementById('noteDescription');
const currentTimeLabel = document.getElementById('currentTimeLabel');
const shiftTrackerPanel = document.getElementById('shiftTrackerPanel');
const shiftTrackerStatus = document.getElementById('shiftTrackerStatus');
const shiftTrackerSummary = document.getElementById('shiftTrackerSummary');
const startShiftBtn = document.getElementById('startShiftBtn');
const endShiftBtn = document.getElementById('endShiftBtn');
const startBreakBtn = document.getElementById('startBreakBtn');
const endBreakBtn = document.getElementById('endBreakBtn');
const resetWeekBtn = document.getElementById('resetWeekBtn');
const suspectCountSelect = document.getElementById('suspectCount');
const suspectDetailsContainer = document.getElementById('suspectDetails');
const incidentNotesInput = document.getElementById('incidentNotes');
const policeCalledCheckbox = document.getElementById('policeCalled');
const policeDetails = document.getElementById('policeDetails');
const policeCalledAtInput = document.getElementById('policeCalledAt');
const policeArrivedAtInput = document.getElementById('policeArrivedAt');
const incidentNumberInput = document.getElementById('incidentNumber');
const contact1Input = document.getElementById('contact1');
const contact2Input = document.getElementById('contact2');
const contact3Input = document.getElementById('contact3');
const policeLeftAtInput = document.getElementById('policeLeftAt');
const attachmentInput = document.getElementById('attachmentInput');
const attachmentList = document.getElementById('attachmentList');
const cancelEditBtn = document.getElementById('cancelEditBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const printReportBtn = document.getElementById('printReportBtn');
const searchInput = document.getElementById('searchInput');
const filterReasonSelect = document.getElementById('filterReasonSelect');
const entriesBody = document.getElementById('entriesTableBody');
const entryCount = document.getElementById('entryCount');
const authScreen = document.getElementById('authScreen');
const appContent = document.getElementById('appContent');
const loginForm = document.getElementById('loginForm');
const adminSetupForm = document.getElementById('adminSetupForm');
const createUserForm = document.getElementById('createUserForm');
const changePasswordForm = document.getElementById('changePasswordForm');
const changeRoleForm = document.getElementById('changeRoleForm');
const authMessage = document.getElementById('authMessage');
const logoutBtn = document.getElementById('logoutBtn');
const currentUserLabel = document.getElementById('currentUserLabel');
const adminPanel = document.getElementById('adminPanel');
const adminIncidentPanel = document.getElementById('adminIncidentPanel');
const userTableBody = document.getElementById('userTableBody');
const passwordTargetSelect = document.getElementById('passwordTargetSelect');
const roleTargetSelect = document.getElementById('roleTargetSelect');
const roleSelect = document.getElementById('roleSelect');
const adminEntriesBody = document.getElementById('adminEntriesTableBody');
const saveLocationModal = document.getElementById('saveLocationModal');
const modalOverlay = document.getElementById('modalOverlay');
const modalCloseBtn = document.getElementById('modalCloseBtn');
const modalCancelBtn = document.getElementById('modalCancelBtn');
const browseLocationBtn = document.getElementById('browseLocationBtn');
const defaultLocationBtn = document.getElementById('defaultLocationBtn');
const downloadReportBtn = document.getElementById('downloadReportBtn');
const adminLayoutContainer = document.getElementById('adminLayoutContainer');
const fileBrowserPanel = document.getElementById('fileBrowserPanel');
const roleManagementPanel = document.getElementById('roleManagementPanel');
const incidentsList = document.getElementById('incidentsList');
const refreshIncidentsBtn = document.getElementById('refreshIncidentsBtn');
const userIncidentPanel = document.getElementById('userIncidentPanel');
const userIncidentsList = document.getElementById('userIncidentsList');
const refreshUserIncidentsBtn = document.getElementById('refreshUserIncidentsBtn');
const manifestViewerModal = document.getElementById('manifestViewerModal');
const manifestOverlay = document.getElementById('manifestOverlay');
const manifestCloseBtn = document.getElementById('manifestCloseBtn');
const manifestCloseBtnFooter = document.getElementById('manifestCloseBtnFooter');
const manifestOpenBtn = document.getElementById('manifestOpenBtn');
const manifestTitle = document.getElementById('manifestTitle');
const manifestContent = document.getElementById('manifestContent');
const deleteIncidentModal = document.getElementById('deleteIncidentModal');
const deleteIncidentOverlay = document.getElementById('deleteIncidentOverlay');
const deleteIncidentCloseBtn = document.getElementById('deleteIncidentCloseBtn');
const deleteIncidentCancelBtn = document.getElementById('deleteIncidentCancelBtn');
const deleteIncidentConfirmCheckbox = document.getElementById('deleteIncidentConfirmCheckbox');
const deleteIncidentConfirmBtn = document.getElementById('deleteIncidentConfirmBtn');
const deleteIncidentPrompt = document.getElementById('deleteIncidentPrompt');

let pendingSaveIncidentId = null;
let currentManifestIncidentId = null;
let pendingDeleteIncidentId = null;
let savedIncidentReports = [];

function loadEntries() {
  try {
    return JSON.parse(localStorage.getItem(storageKeys.entries) || '[]');
  } catch (error) {
    console.warn('Unable to load entries', error);
    return [];
  }
}

function saveEntries() {
  localStorage.setItem(storageKeys.entries, JSON.stringify(entries));
}

function loadReasons() {
  try {
    const storedReasons = JSON.parse(localStorage.getItem(storageKeys.reasons) || 'null');
    if (Array.isArray(storedReasons) && storedReasons.length) {
      return storedReasons;
    }
  } catch (error) {
    console.warn('Unable to load reasons', error);
  }

  return [...defaultReasons];
}

function saveReasons() {
  localStorage.setItem(storageKeys.reasons, JSON.stringify(reasons));
}

function loadShiftTrackerState() {
  try {
    return JSON.parse(localStorage.getItem(storageKeys.shiftTracker) || '{}');
  } catch (error) {
    console.warn('Unable to load shift tracker state', error);
    return {};
  }
}

function saveShiftTrackerState() {
  localStorage.setItem(storageKeys.shiftTracker, JSON.stringify(shiftTrackerState));
}

function loadSavedIncidents() {
  try {
    return JSON.parse(localStorage.getItem(storageKeys.savedIncidents) || '{}');
  } catch (error) {
    console.warn('Unable to load saved incidents', error);
    return {};
  }
}

function saveSavedIncidents(savedIncidents) {
  localStorage.setItem(storageKeys.savedIncidents, JSON.stringify(savedIncidents));
}

async function apiFetch(url, options = {}) {
  return await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.headers || {}),
    },
  });
}

function isIncidentSaved(incidentId) {
  const savedIncidents = loadSavedIncidents();
  return Boolean(savedIncidents[incidentId]);
}

function getShiftTrackerStateForCurrentUser() {
  const userKey = currentUser || 'default';
  if (!shiftTrackerState[userKey]) {
    shiftTrackerState[userKey] = {
      activeShift: null,
      completedShifts: [],
      breakInProgress: false,
      currentBreakStart: null,
    };
  }
  return shiftTrackerState[userKey];
}

function updateCurrentClock() {
  if (currentTimeLabel) {
    currentTimeLabel.textContent = formatDateTime(new Date());
  }
}

async function init() {
  await initializeAuthView();

  populateReasonOptions();
  populateDate();
  updateSuspectSections();
  updatePoliceSection();
  updateCurrentClock();
  renderEntries();
  renderShiftTracker();

  form.addEventListener('submit', handleFormSubmit);
  attachmentInput.addEventListener('change', handleAttachmentSelection);
  addReasonBtn.addEventListener('click', handleAddReason);
  suspectCountSelect.addEventListener('change', updateSuspectSections);
  policeCalledCheckbox.addEventListener('change', updatePoliceSection);
  cancelEditBtn.addEventListener('click', resetForm);
  exportCsvBtn.addEventListener('click', handleExportCsv);
  printReportBtn.addEventListener('click', () => window.print());
  searchInput.addEventListener('input', renderEntries);
  filterReasonSelect.addEventListener('change', renderEntries);
  loginForm.addEventListener('submit', handleLogin);
  adminSetupForm.addEventListener('submit', handleAdminSetup);
  createUserForm.addEventListener('submit', handleCreateUser);
  changePasswordForm.addEventListener('submit', handleChangePassword);
  changeRoleForm.addEventListener('submit', handleChangeRole);
  logoutBtn.addEventListener('click', handleLogout);
  startShiftBtn.addEventListener('click', handleStartShift);
  endShiftBtn.addEventListener('click', handleEndShift);
  startBreakBtn.addEventListener('click', handleStartBreak);
  endBreakBtn.addEventListener('click', handleEndBreak);
  resetWeekBtn.addEventListener('click', handleResetWeekHours);
  
  // Modal event listeners
  modalOverlay.addEventListener('click', closeSaveLocationModal);
  modalCloseBtn.addEventListener('click', closeSaveLocationModal);
  modalCancelBtn.addEventListener('click', closeSaveLocationModal);
  browseLocationBtn.addEventListener('click', handleBrowseLocation);
  defaultLocationBtn.addEventListener('click', handleDefaultLocation);
  downloadReportBtn.addEventListener('click', handleDownloadReport);
  
  // File browser listeners
  if (refreshIncidentsBtn) {
    refreshIncidentsBtn.addEventListener('click', loadIncidentsList);
  }
  if (refreshUserIncidentsBtn) {
    refreshUserIncidentsBtn.addEventListener('click', loadUserIncidents);
  }
  
  // Manifest viewer listeners
  if (manifestOverlay) {
    manifestOverlay.addEventListener('click', closeManifestViewer);
  }
  if (manifestCloseBtn) {
    manifestCloseBtn.addEventListener('click', closeManifestViewer);
  }
  if (manifestCloseBtnFooter) {
    manifestCloseBtnFooter.addEventListener('click', closeManifestViewer);
  }
  if (manifestOpenBtn) {
    manifestOpenBtn.addEventListener('click', openManifestReport);
  }
  if (deleteIncidentOverlay) {
    deleteIncidentOverlay.addEventListener('click', closeDeleteIncidentModal);
  }
  if (deleteIncidentCloseBtn) {
    deleteIncidentCloseBtn.addEventListener('click', closeDeleteIncidentModal);
  }
  if (deleteIncidentCancelBtn) {
    deleteIncidentCancelBtn.addEventListener('click', closeDeleteIncidentModal);
  }
  if (deleteIncidentConfirmCheckbox) {
    deleteIncidentConfirmCheckbox.addEventListener('change', updateDeleteIncidentConfirmState);
  }
  if (deleteIncidentConfirmBtn) {
    deleteIncidentConfirmBtn.addEventListener('click', confirmDeleteSavedIncident);
  }
  
  populateFilterReasonOptions();
  setInterval(updateCurrentClock, 1000);
  await initializeAuthView();
}

function populateDate() {
  disarmDateInput.value = new Date().toISOString().split('T')[0];
}

function updateSuspectSections() {
  const suspectCount = Number(suspectCountSelect.value || 0);
  const blocks = suspectDetailsContainer.querySelectorAll('.suspect-block');

  blocks.forEach((block, index) => {
    const isVisible = index < suspectCount;
    block.classList.toggle('hidden', !isVisible);
    block.querySelectorAll('input, textarea').forEach((input) => {
      input.disabled = !isVisible;
      input.required = isVisible;
    });
  });
}

function updatePoliceSection() {
  const isVisible = policeCalledCheckbox.checked;
  policeDetails.classList.toggle('hidden', !isVisible);
  policeDetails.querySelectorAll('input').forEach((input) => {
    input.disabled = !isVisible;
  });
}

function populateReasonOptions(selectedReason = '') {
  reasonSelect.innerHTML = '';

  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Choose a reason';
  reasonSelect.appendChild(placeholder);

  reasons.forEach((reason) => {
    const option = document.createElement('option');
    option.value = reason;
    option.textContent = reason;
    if (reason === selectedReason) {
      option.selected = true;
    }
    reasonSelect.appendChild(option);
  });
}

function populateFilterReasonOptions() {
  filterReasonSelect.innerHTML = '<option value="">All reasons</option>';

  reasons.forEach((reason) => {
    const option = document.createElement('option');
    option.value = reason;
    option.textContent = reason;
    filterReasonSelect.appendChild(option);
  });
}

function handleAddReason() {
  const reasonText = newReasonInput.value.trim();
  if (!reasonText) {
    return;
  }

  if (!reasons.includes(reasonText)) {
    reasons.push(reasonText);
    saveReasons();
  }

  populateReasonOptions(reasonText);
  populateFilterReasonOptions();
  newReasonInput.value = '';
  reasonSelect.value = reasonText;
}

async function handleLogin(event) {
  event.preventDefault();
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;

  const response = await apiFetch('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const payload = await response.json();

  if (!response.ok || !payload.success) {
    authMessage.textContent = payload.message || 'Invalid username or password.';
    return;
  }

  currentUser = payload.username;
  currentUserRole = payload.role || 'user';
  currentUserCanManageUsers = Boolean(payload.canCreateUsers);
  localStorage.setItem(storageKeys.currentUser, JSON.stringify({ username: currentUser, role: currentUserRole }));
  loginForm.reset();
  await updateAuthView();
}

async function handleAdminSetup(event) {
  event.preventDefault();
  const username = document.getElementById('adminUsername').value.trim();
  const password = document.getElementById('adminPassword').value;
  const confirmPassword = document.getElementById('adminConfirmPassword').value;

  const response = await apiFetch('/auth/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, confirmPassword }),
  });
  const payload = await response.json();

  if (!response.ok || !payload.success) {
    authMessage.textContent = payload.message || 'Unable to create Super User account.';
    return;
  }

  authMessage.textContent = payload.message;
  adminSetupForm.reset();
  await initializeAuthView();
}

async function handleCreateUser(event) {
  event.preventDefault();
  const username = document.getElementById('newUserUsername').value.trim();
  const password = document.getElementById('newUserPassword').value;
  const confirmPassword = document.getElementById('newUserConfirmPassword').value;

  const response = await apiFetch('/auth/users/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, confirmPassword }),
  });
  const payload = await response.json();

  if (!response.ok || !payload.success) {
    authMessage.textContent = payload.message || 'Unable to create user account.';
    return;
  }

  authMessage.textContent = payload.message;
  createUserForm.reset();
  await refreshUserManagement();
}

async function handleChangePassword(event) {
  event.preventDefault();
  const username = passwordTargetSelect.value;
  const password = document.getElementById('changePasswordNew').value;
  const confirmPassword = document.getElementById('changePasswordConfirm').value;

  const response = await apiFetch('/auth/users/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, confirmPassword }),
  });
  const payload = await response.json();

  if (!response.ok || !payload.success) {
    authMessage.textContent = payload.message || 'Unable to change password.';
    return;
  }

  authMessage.textContent = payload.message;
  changePasswordForm.reset();
}

async function handleChangeRole(event) {
  event.preventDefault();
  const username = roleTargetSelect.value;
  const role = roleSelect.value;
  const employeeHireDate = document.getElementById('employeeHireDate').value;
  const hrSetupDate = document.getElementById('hrSetupDate').value;
  const originalCompanyRole = document.getElementById('originalCompanyRole').value;
  const dateAdvancedFromRole = document.getElementById('dateAdvancedFromRole').value;
  const seanApprovalStatus = document.getElementById('seanApprovalStatus').value;
  const approvalDate = document.getElementById('approvalDate').value;
  const approvedBy = document.getElementById('roleApprovedBy').value;

  const response = await apiFetch('/auth/users/change-role', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ 
      username, 
      role, 
      employeeHireDate,
      hrSetupDate,
      originalCompanyRole,
      dateAdvancedFromRole,
      seanApprovalStatus,
      approvalDate,
      approvedBy
    }),
  });
  const payload = await response.json();

  if (!response.ok || !payload.success) {
    authMessage.textContent = payload.message || 'Unable to change role.';
    return;
  }

  authMessage.textContent = payload.message;
  changeRoleForm.reset();
  await refreshUserManagement();
}

async function handleLogout() {
  await apiFetch('/auth/logout', { method: 'POST' });
  currentUser = null;
  currentUserRole = 'user';
  currentUserCanManageUsers = false;
  localStorage.removeItem(storageKeys.currentUser);
  updateAuthView();
}

function handleStartShift() {
  const state = getShiftTrackerStateForCurrentUser();
  if (state.activeShift) {
    return;
  }

  const now = new Date();
  state.activeShift = {
    startedAt: now.toISOString(),
    startedAtLabel: formatDateTime(now),
    breakPeriods: [],
  };
  state.breakInProgress = false;
  state.currentBreakStart = null;
  saveShiftTrackerState();
  renderShiftTracker();
}

function handleEndShift() {
  const state = getShiftTrackerStateForCurrentUser();
  if (!state.activeShift) {
    return;
  }

  const now = new Date();
  const shiftDurationMs = calculateShiftDuration(state.activeShift, now);
  state.completedShifts.push({
    ...state.activeShift,
    endedAt: now.toISOString(),
    endedAtLabel: formatDateTime(now),
    hoursWorked: roundHours(shiftDurationMs / 3600000),
  });
  state.activeShift = null;
  state.breakInProgress = false;
  state.currentBreakStart = null;
  saveShiftTrackerState();
  renderShiftTracker();
}

function handleStartBreak() {
  const state = getShiftTrackerStateForCurrentUser();
  if (!state.activeShift || state.breakInProgress) {
    return;
  }

  const now = new Date();
  state.breakInProgress = true;
  state.currentBreakStart = now.toISOString();
  state.activeShift.breakPeriods.push({
    startedAt: now.toISOString(),
    startedAtLabel: formatDateTime(now),
  });
  saveShiftTrackerState();
  renderShiftTracker();
}

function handleEndBreak() {
  const state = getShiftTrackerStateForCurrentUser();
  if (!state.activeShift || !state.breakInProgress) {
    return;
  }

  const now = new Date();
  const activeBreak = state.activeShift.breakPeriods[state.activeShift.breakPeriods.length - 1];
  if (activeBreak) {
    activeBreak.endedAt = now.toISOString();
    activeBreak.endedAtLabel = formatDateTime(now);
  }
  state.breakInProgress = false;
  state.currentBreakStart = null;
  saveShiftTrackerState();
  renderShiftTracker();
}

function handleResetWeekHours() {
  if (currentUserRole !== 'superuser') {
    return;
  }

  Object.keys(shiftTrackerState).forEach((userKey) => {
    const state = shiftTrackerState[userKey];
    if (!state) {
      return;
    }

    state.completedShifts = [];
    state.activeShift = null;
    state.breakInProgress = false;
    state.currentBreakStart = null;
  });

  saveShiftTrackerState();
  renderShiftTracker();
}

function renderShiftTracker() {
  if (!shiftTrackerPanel || !shiftTrackerStatus || !shiftTrackerSummary) {
    return;
  }

  if (!currentUser) {
    shiftTrackerPanel.classList.add('hidden');
    return;
  }

  shiftTrackerPanel.classList.remove('hidden');
  const state = getShiftTrackerStateForCurrentUser();
  const hasActiveShift = Boolean(state.activeShift);
  startShiftBtn.disabled = hasActiveShift;
  endShiftBtn.disabled = !hasActiveShift;
  startBreakBtn.disabled = !hasActiveShift || state.breakInProgress;
  endBreakBtn.disabled = !hasActiveShift || !state.breakInProgress;
  if (resetWeekBtn) {
    resetWeekBtn.classList.toggle('hidden', currentUserRole !== 'superuser');
    resetWeekBtn.disabled = currentUserRole !== 'superuser';
  }

  if (!hasActiveShift) {
    shiftTrackerStatus.textContent = 'No shift started';
  } else if (state.breakInProgress) {
    shiftTrackerStatus.textContent = `On break since ${formatDateTime(new Date(state.currentBreakStart))}`;
  } else {
    shiftTrackerStatus.textContent = `Shift active since ${state.activeShift.startedAtLabel}`;
  }

  const weeklyHours = getWeeklyHours(state);
  const lastShift = state.completedShifts[state.completedShifts.length - 1];
  const lastShiftHours = lastShift ? lastShift.hoursWorked : 0;
  shiftTrackerSummary.innerHTML = `
    <div><strong>Week total:</strong> ${weeklyHours.toFixed(2)} hrs</div>
    <div><strong>Last shift:</strong> ${lastShiftHours.toFixed(2)} hrs</div>
    <div><strong>Start time:</strong> ${state.activeShift ? state.activeShift.startedAtLabel : '—'}</div>
    <div><strong>Break status:</strong> ${state.breakInProgress ? 'In progress' : 'Not active'}</div>
  `;
}

function calculateShiftDuration(shift, referenceDate = new Date()) {
  const startedAt = new Date(shift.startedAt);
  let durationMs = Math.max(referenceDate - startedAt, 0);

  (shift.breakPeriods || []).forEach((period) => {
    const breakStart = new Date(period.startedAt);
    const breakEnd = period.endedAt ? new Date(period.endedAt) : referenceDate;
    durationMs -= Math.max(0, breakEnd - breakStart);
  });

  return Math.max(durationMs, 0);
}

function getWeeklyHours(state) {
  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setHours(0, 0, 0, 0);
  const day = startOfWeek.getDay();
  const diff = (day + 6) % 7;
  startOfWeek.setDate(startOfWeek.getDate() - diff);

  let totalMs = 0;
  (state.completedShifts || []).forEach((shift) => {
    const startedAt = new Date(shift.startedAt);
    if (startedAt >= startOfWeek && startedAt <= now) {
      totalMs += calculateShiftDuration(shift, new Date(shift.endedAt || now));
    }
  });

  if (state.activeShift) {
    const startedAt = new Date(state.activeShift.startedAt);
    if (startedAt >= startOfWeek && startedAt <= now) {
      totalMs += calculateShiftDuration(state.activeShift, now);
    }
  }

  return roundHours(totalMs / 3600000);
}

function roundHours(value) {
  return Number(value.toFixed(2));
}

function formatDateTime(date) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

async function initializeAuthView() {
  try {
    const sessionResponse = await apiFetch('/auth/session');
    if (sessionResponse.ok) {
      const sessionPayload = await sessionResponse.json();
      if (sessionPayload.success) {
        currentUser = sessionPayload.username || null;
        currentUserRole = sessionPayload.role || 'user';
        currentUserCanManageUsers = Boolean(sessionPayload.canCreateUsers);
        localStorage.setItem(storageKeys.currentUser, JSON.stringify({ username: currentUser, role: currentUserRole }));
        await updateAuthView();
        return;
      }
    }

    currentUser = null;
    currentUserRole = 'user';
    currentUserCanManageUsers = false;
    localStorage.removeItem(storageKeys.currentUser);

    const bootstrapResponse = await apiFetch('/auth/bootstrap-status');
    const bootstrapPayload = await bootstrapResponse.json();
    const needsSetup = Boolean(bootstrapPayload.needsSetup);

    if (currentUser) {
      await updateAuthView();
      await refreshUserManagement();
      return;
    }

    if (needsSetup) {
      loginForm.classList.add('hidden');
      adminSetupForm.classList.remove('hidden');
      authMessage.textContent = 'Create the initial Super User account to continue.';
    } else {
      loginForm.classList.remove('hidden');
      adminSetupForm.classList.add('hidden');
      authMessage.textContent = '';
    }
  } catch (error) {
    authMessage.textContent = 'Unable to reach authentication service.';
  }
}

async function refreshUserManagement() {
  try {
    const response = await apiFetch('/auth/users');
    const users = await response.json();
    renderUserManagement(users);
  } catch (error) {
    console.warn('Unable to refresh user management', error);
  }
}

function renderUserManagement(users) {
  userTableBody.innerHTML = users
    .map((user) => `
      <tr>
        <td>${escapeHtml(user.username)}</td>
        <td>${escapeHtml(user.role)}</td>
      </tr>
    `)
    .join('');

  const passwordSelection = passwordTargetSelect.value;
  passwordTargetSelect.innerHTML = '';
  const passwordPlaceholder = document.createElement('option');
  passwordPlaceholder.value = '';
  passwordPlaceholder.textContent = 'Select account';
  passwordTargetSelect.appendChild(passwordPlaceholder);

  const roleSelection = roleTargetSelect.value;
  roleTargetSelect.innerHTML = '';
  const rolePlaceholder = document.createElement('option');
  rolePlaceholder.value = '';
  rolePlaceholder.textContent = 'Select account';
  roleTargetSelect.appendChild(rolePlaceholder);

  users.forEach((user) => {
    const passwordOption = document.createElement('option');
    passwordOption.value = user.username;
    passwordOption.textContent = user.username;
    if (passwordSelection === user.username) {
      passwordOption.selected = true;
    }
    passwordTargetSelect.appendChild(passwordOption);

    const roleOption = document.createElement('option');
    roleOption.value = user.username;
    roleOption.textContent = user.username;
    if (roleSelection === user.username) {
      roleOption.selected = true;
    }
    roleTargetSelect.appendChild(roleOption);
  });
}

async function updateAuthView() {
  if (currentUser) {
    authScreen.classList.add('hidden');
    appContent.classList.remove('hidden');
    const canManageUsers = currentUserCanManageUsers && currentUser === 'Dragon';
    if (adminLayoutContainer) {
      adminLayoutContainer.classList.toggle('hidden', !canManageUsers);
    }
    if (adminIncidentPanel) {
      adminIncidentPanel.classList.toggle('hidden', !canManageUsers);
    }
    if (fileBrowserPanel) {
      fileBrowserPanel.classList.toggle('hidden', !canManageUsers);
    }
    if (userIncidentPanel) {
      userIncidentPanel.classList.toggle('hidden', canManageUsers);
    }
    currentUserLabel.textContent = `Signed in as ${currentUser}`;
    renderEntries();
    renderShiftTracker();
    if (canManageUsers) {
      await refreshUserManagement();
      if (fileBrowserPanel && !fileBrowserPanel.classList.contains('hidden')) {
        await loadIncidentsList();
      }
    } else {
      // Load incidents for regular users
      if (userIncidentPanel && !userIncidentPanel.classList.contains('hidden')) {
        await loadUserIncidents();
      }
    }
  } else {
    authScreen.classList.remove('hidden');
    appContent.classList.add('hidden');
    loginForm.reset();
    adminSetupForm.reset();
    createUserForm.reset();
    adminPanel.classList.add('hidden');
    if (adminIncidentPanel) {
      adminIncidentPanel.classList.add('hidden');
    }
    if (userIncidentPanel) {
      userIncidentPanel.classList.add('hidden');
    }
    authMessage.textContent = '';
    renderEntries();
    renderShiftTracker();
  }
}

function handleAttachmentSelection(event) {
  const files = Array.from(event.target.files || []);
  if (!files.length) {
    return;
  }

  const existing = attachmentInput.dataset.attachments ? JSON.parse(attachmentInput.dataset.attachments) : [];
  let processedCount = 0;

  files.forEach((file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const attachment = {
        name: file.name,
        size: file.size,
        type: file.type,
        data: e.target.result, // Base64 encoded data
      };
      existing.push(attachment);
      processedCount += 1;

      if (processedCount === files.length) {
        attachmentInput.dataset.attachments = JSON.stringify(existing);
        renderAttachmentList();
      }
    };
    reader.readAsDataURL(file);
  });

  event.target.value = '';
}

function renderAttachmentList() {
  const attachments = attachmentInput.dataset.attachments ? JSON.parse(attachmentInput.dataset.attachments) : [];
  if (!attachments.length) {
    attachmentList.innerHTML = '';
    return;
  }

  attachmentList.innerHTML = attachments
    .map((attachment, index) => {
      const isImage = attachment.type && attachment.type.startsWith('image/');
      return `
        <div class="attachment-item ${isImage ? 'has-preview' : ''}">
          ${isImage ? `<img src="${escapeHtml(attachment.data)}" alt="${escapeHtml(attachment.name)}" class="attachment-preview" />` : ''}
          <div class="attachment-info">
            <span>${escapeHtml(attachment.name)}</span>
            <button type="button" class="secondary-btn small-btn" data-attachment-index="${index}">Remove</button>
          </div>
        </div>
      `;
    })
    .join('');

  attachmentList.querySelectorAll('button[data-attachment-index]').forEach((button) => {
    button.addEventListener('click', () => {
      const index = Number(button.getAttribute('data-attachment-index'));
      const attachmentsAfterRemoval = attachments.filter((_, itemIndex) => itemIndex !== index);
      attachmentInput.dataset.attachments = JSON.stringify(attachmentsAfterRemoval);
      renderAttachmentList();
    });
  });
}

function handleFormSubmit(event) {
  event.preventDefault();

  const noteDescription = noteInput?.value?.trim() || '';
  const unitNumber = unitInput.value.trim() || extractUnitNumber(noteDescription) || 'Unspecified';
  const reason = reasonSelect.value || 'Incident Copy';
  const disarmDate = disarmDateInput.value || new Date().toISOString().split('T')[0];
  const disarmedBy = disarmedByInput.value.trim();
  const attachments = attachmentInput.dataset.attachments ? JSON.parse(attachmentInput.dataset.attachments) : [];
  const incidentDetails = collectIncidentDetails();

  if (!unitNumber || !reason || !disarmDate) {
    alert('Please fill in the unit number, reason, and date.');
    return;
  }

  if (incidentDetails.count > 0) {
    const requiredSuspectFields = incidentDetails.suspects.some((suspect) => !suspect.date || !suspect.reportingPerson || !suspect.gender || !suspect.height || !suspect.weight || !suspect.complexion || !suspect.clothesDescription);
    if (requiredSuspectFields) {
      alert('Please complete all suspect details for the selected number of suspects.');
      return;
    }
  }

  if (incidentDetails.policeCalled) {
    const requiredPoliceFields = [incidentDetails.policeCalledAt, incidentDetails.policeArrivedAt, incidentDetails.incidentNumber, incidentDetails.contacts[0], incidentDetails.contacts[1], incidentDetails.contacts[2], incidentDetails.policeLeftAt].some((value) => !value);
    if (requiredPoliceFields) {
      alert('Please complete the police response details and all three contact entries.');
      return;
    }
  }

  if (editingId) {
    entries = entries.map((entry) =>
      entry.id === editingId ? { ...entry, unitNumber, reason, disarmDate, disarmedBy, noteDescription, attachments, incidentDetails } : entry
    );
  } else {
    entries.unshift({
      id: crypto.randomUUID(),
      unitNumber,
      reason,
      disarmDate,
      disarmedBy,
      noteDescription,
      attachments,
      incidentDetails,
      createdBy: currentUser || 'Unknown',
    });
  }

  saveEntries();
  renderEntries();
  resetForm();
}

function collectIncidentDetails() {
  const suspectCount = Number(suspectCountSelect.value || 0);
  const suspects = Array.from({ length: suspectCount }, (_, index) => {
    const suspectNumber = index + 1;
    return {
      date: document.getElementById(`suspect${suspectNumber}Date`).value.trim(),
      reportingPerson: document.getElementById(`suspect${suspectNumber}Reporter`).value.trim(),
      gender: document.getElementById(`suspect${suspectNumber}Gender`).value.trim(),
      height: document.getElementById(`suspect${suspectNumber}Height`).value.trim(),
      weight: document.getElementById(`suspect${suspectNumber}Weight`).value.trim(),
      complexion: document.getElementById(`suspect${suspectNumber}Complexion`).value.trim(),
      clothesDescription: document.getElementById(`suspect${suspectNumber}Clothes`).value.trim(),
    };
  });

  return {
    count: suspectCount,
    suspects,
    detailNotes: incidentNotesInput.value.trim(),
    policeCalled: policeCalledCheckbox.checked,
    policeCalledAt: policeCalledAtInput.value.trim(),
    policeArrivedAt: policeArrivedAtInput.value.trim(),
    incidentNumber: incidentNumberInput.value.trim(),
    contacts: [contact1Input.value.trim(), contact2Input.value.trim(), contact3Input.value.trim()],
    policeLeftAt: policeLeftAtInput.value.trim(),
  };
}

function extractUnitNumber(text) {
  const match = text.match(/unit\s*#?\s*[:#-]?\s*([A-Za-z0-9\/\-]+)/i);
  return match ? match[1].trim() : '';
}

function resetForm() {
  form.reset();
  editingId = null;
  attachmentInput.dataset.attachments = '[]';
  renderAttachmentList();
  populateReasonOptions();
  populateDate();
  disarmedByInput.value = '';
  suspectCountSelect.value = '0';
  incidentNotesInput.value = '';
  policeCalledCheckbox.checked = false;
  updateSuspectSections();
  updatePoliceSection();
  cancelEditBtn.classList.add('hidden');
  document.getElementById('submitEntryBtn').textContent = 'Save Entry';
}

function renderEntries() {
  const searchTerm = searchInput.value.trim().toLowerCase();
  const selectedReason = filterReasonSelect.value;

  const filteredEntries = entries.filter((entry) => {
    const matchesSearch = !searchTerm ||
      entry.unitNumber.toLowerCase().includes(searchTerm) ||
      entry.reason.toLowerCase().includes(searchTerm);
    const matchesReason = !selectedReason || entry.reason === selectedReason;
    return matchesSearch && matchesReason;
  });

  const sortedEntries = [...filteredEntries].sort((a, b) => b.disarmDate.localeCompare(a.disarmDate));

  entryCount.textContent = `${sortedEntries.length} ${sortedEntries.length === 1 ? 'entry' : 'entries'}`;

  if (!sortedEntries.length) {
    entriesBody.innerHTML = '<tr><td colspan="4" class="empty-state">No disarm entries yet.</td></tr>';
    renderAdminEntryManagement([]);
    return;
  }

  entriesBody.innerHTML = sortedEntries
    .map(
      (entry) => `
        <tr>
          <td>${entry.unitNumber}</td>
          <td>${entry.reason}</td>
          <td>${formatDate(entry.disarmDate)}</td>
          <td>${escapeHtml(buildEntryDescription(entry))}</td>
        </tr>
      `
    )
    .join('');

  renderAdminEntryManagement(sortedEntries);
}

function renderAdminEntryManagement(entriesToManage) {
  const isAdmin = currentUserRole === 'superuser';
  if (!adminEntriesBody) {
    return;
  }

  if (!isAdmin) {
    adminEntriesBody.innerHTML = '';
    return;
  }

  if (!entriesToManage.length) {
    adminEntriesBody.innerHTML = '<tr><td colspan="5" class="empty-state">No incident logs available.</td></tr>';
    return;
  }

  adminEntriesBody.innerHTML = entriesToManage
    .map(
      (entry) => {
        const isSaved = isIncidentSaved(entry.id);
        const statusBadge = isSaved ? '<span class="status-badge saved">Saved</span>' : '<span class="status-badge unsaved">Unsaved</span>';
        return `
        <tr>
          <td>${escapeHtml(entry.unitNumber)}</td>
          <td>${escapeHtml(entry.reason)}</td>
          <td>${formatDate(entry.disarmDate)}</td>
          <td>${statusBadge}</td>
          <td>
            <div class="action-btns">
              ${!isSaved ? `<button type="button" class="primary-btn small-btn" data-action="save" data-id="${entry.id}">Save</button>` : ''}
              <button type="button" class="secondary-btn small-btn" data-action="edit" data-id="${entry.id}">Edit</button>
              <button type="button" class="secondary-btn small-btn" data-action="delete" data-id="${entry.id}">Delete</button>
            </div>
          </td>
        </tr>
      `;
      }
    )
    .join('');

  adminEntriesBody.querySelectorAll('button[data-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.getAttribute('data-action');
      const id = button.getAttribute('data-id');
      if (action === 'edit') {
        startEditing(id);
      } else if (action === 'delete') {
        deleteEntry(id);
      } else if (action === 'save') {
        saveIncidentReport(id);
      }
    });
  });
}

function startEditing(id) {
  if (currentUserRole !== 'superuser') {
    return;
  }

  const entry = entries.find((item) => item.id === id);
  if (!entry) {
    return;
  }

  editingId = id;
  unitInput.value = entry.unitNumber;
  populateReasonOptions(entry.reason);
  disarmDateInput.value = entry.disarmDate;
  disarmedByInput.value = entry.disarmedBy || '';
  if (noteInput) {
    noteInput.value = entry.noteDescription || '';
  }
  const incidentDetails = entry.incidentDetails || {};
  suspectCountSelect.value = String(incidentDetails.count || 0);
  incidentNotesInput.value = incidentDetails.detailNotes || '';
  policeCalledCheckbox.checked = Boolean(incidentDetails.policeCalled);

  const suspectCount = Number(suspectCountSelect.value || 0);
  for (let index = 1; index <= 3; index += 1) {
    const suspect = incidentDetails.suspects?.[index - 1] || {};
    document.getElementById(`suspect${index}Date`).value = suspect.date || '';
    document.getElementById(`suspect${index}Reporter`).value = suspect.reportingPerson || '';
    document.getElementById(`suspect${index}Gender`).value = suspect.gender || '';
    document.getElementById(`suspect${index}Height`).value = suspect.height || '';
    document.getElementById(`suspect${index}Weight`).value = suspect.weight || '';
    document.getElementById(`suspect${index}Complexion`).value = suspect.complexion || '';
    document.getElementById(`suspect${index}Clothes`).value = suspect.clothesDescription || '';
  }

  policeCalledAtInput.value = incidentDetails.policeCalledAt || '';
  policeArrivedAtInput.value = incidentDetails.policeArrivedAt || '';
  incidentNumberInput.value = incidentDetails.incidentNumber || '';
  contact1Input.value = incidentDetails.contacts?.[0] || '';
  contact2Input.value = incidentDetails.contacts?.[1] || '';
  contact3Input.value = incidentDetails.contacts?.[2] || '';
  policeLeftAtInput.value = incidentDetails.policeLeftAt || '';

  updateSuspectSections();
  updatePoliceSection();
  cancelEditBtn.classList.remove('hidden');
  document.getElementById('submitEntryBtn').textContent = 'Update Entry';
  unitInput.focus();
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function deleteEntry(id) {
  if (currentUserRole !== 'superuser') {
    return;
  }

  const entry = entries.find((item) => item.id === id);
  if (!entry) {
    return;
  }

  // Check if incident is saved
  if (!isIncidentSaved(id)) {
    alert(`Cannot delete unsaved incident. Please save this incident first (Unit ${entry.unitNumber} on ${formatDate(entry.disarmDate)}) before deleting it.`);
    return;
  }

  const confirmed = window.confirm(`Delete incident log for Unit ${entry.unitNumber} on ${formatDate(entry.disarmDate)}?`);
  if (!confirmed) {
    return;
  }

  entries = entries.filter((entry) => entry.id !== id);
  saveEntries();
  renderEntries();
  if (editingId === id) {
    resetForm();
  }
}

function showSaveLocationModal(id) {
  if (currentUserRole !== 'superuser') {
    return;
  }

  const entry = entries.find((item) => item.id === id);
  if (!entry) {
    return;
  }

  // Check if already saved
  if (isIncidentSaved(id)) {
    alert(`Incident for Unit ${entry.unitNumber} is already saved.`);
    return;
  }

  pendingSaveIncidentId = id;
  saveLocationModal.classList.remove('hidden');
}

function closeSaveLocationModal() {
  saveLocationModal.classList.add('hidden');
  pendingSaveIncidentId = null;
}

async function performSave(saveLocation) {
  if (!pendingSaveIncidentId) {
    return;
  }

  const id = pendingSaveIncidentId;
  const entry = entries.find((item) => item.id === id);
  if (!entry) {
    return;
  }

  try {
    const response = await apiFetch('/api/incidents/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        incidentId: id,
        unitNumber: entry.unitNumber,
        reason: entry.reason,
        disarmDate: entry.disarmDate,
        disarmedBy: entry.disarmedBy || '',
        noteDescription: entry.noteDescription || '',
        saveLocation: saveLocation,
        incidentDetails: entry.incidentDetails || {},
        attachments: entry.attachments || [],
      }),
    });

    const payload = await response.json();

    if (!response.ok || !payload.success) {
      alert(payload.message || 'Failed to save incident report.');
      closeSaveLocationModal();
      return;
    }

    // Mark incident as saved
    savedIncidents[id] = {
      savedAt: new Date().toISOString(),
      folderPath: payload.folderPath,
      saveLocation: saveLocation,
    };
    saveSavedIncidents(savedIncidents);

    // Re-render admin entries table to update status
    renderEntries();
    
    // Reload file browser if it's visible
    if (fileBrowserPanel && !fileBrowserPanel.classList.contains('hidden')) {
      await loadIncidentsList();
    }
    
    alert(`Incident report for Unit ${entry.unitNumber} saved successfully!\nLocation: ${payload.folderPath}`);
    closeSaveLocationModal();
  } catch (error) {
    console.error('Error saving incident report:', error);
    alert('Error saving incident report. Please try again.');
    closeSaveLocationModal();
  }
}

async function handleBrowseLocation() {
  try {
    if ('showDirectoryPicker' in window) {
      const dirHandle = await window.showDirectoryPicker();
      await performSave(`custom:${dirHandle.name}`);
    } else {
      alert('Your browser does not support file system access. Please use Chrome, Edge, or Safari to browse locations.');
      closeSaveLocationModal();
    }
  } catch (error) {
    if (error.name !== 'AbortError') {
      console.error('Error selecting directory:', error);
      alert('Error selecting directory. Please try again.');
    }
    closeSaveLocationModal();
  }
}

function handleDefaultLocation() {
  performSave('default');
}

function handleDownloadReport() {
  const id = pendingSaveIncidentId;
  const entry = entries.find((item) => item.id === id);
  if (!entry) {
    return;
  }

  // Create a report object
  const reportData = {
    incidentId: id,
    unitNumber: entry.unitNumber,
    reason: entry.reason,
    disarmDate: entry.disarmDate,
    disarmedBy: entry.disarmedBy || '',
    timestamp: new Date().toISOString(),
    incidentDetails: entry.incidentDetails || {},
  };

  // Create JSON file
  const jsonString = JSON.stringify(reportData, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `incident-report-unit-${entry.unitNumber}-${entry.disarmDate}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  // Still mark as saved in default location
  performSave('download');
}

async function loadIncidentsList() {
  try {
    const response = await apiFetch('/api/incidents/list');
    const payload = await response.json();

    if (!response.ok || !payload.success) {
      incidentsList.innerHTML = '<div class="empty-incidents"><div class="empty-incidents-icon">❌</div><div class="empty-incidents-text">Error loading incidents</div></div>';
      return;
    }

    renderIncidentsList(payload.incidents || [], incidentsList, true);
  } catch (error) {
    console.error('Error loading incidents list:', error);
    incidentsList.innerHTML = '<div class="empty-incidents"><div class="empty-incidents-icon">❌</div><div class="empty-incidents-text">Error loading incidents</div></div>';
  }
}

async function loadUserIncidents() {
  try {
    const response = await apiFetch('/api/incidents/list');
    const payload = await response.json();

    if (!response.ok || !payload.success) {
      userIncidentsList.innerHTML = '<div class="empty-incidents"><div class="empty-incidents-icon">❌</div><div class="empty-incidents-text">Error loading incidents</div></div>';
      return;
    }

    renderIncidentsList(payload.incidents || [], userIncidentsList, false);
  } catch (error) {
    console.error('Error loading user incidents list:', error);
    userIncidentsList.innerHTML = '<div class="empty-incidents"><div class="empty-incidents-icon">❌</div><div class="empty-incidents-text">Error loading incidents</div></div>';
  }
}

function renderIncidentsList(incidents, containerElement, showDeleteButton) {
  savedIncidentReports = incidents || [];

  if (!incidents || incidents.length === 0) {
    containerElement.innerHTML = '<div class="empty-incidents"><div class="empty-incidents-icon">📁</div><div class="empty-incidents-text">No saved incident reports yet</div></div>';
    return;
  }

  containerElement.innerHTML = incidents.map((incident) => {
    const unitNumber = incident.unitNumber || 'Unknown';
    const reason = incident.reason || 'Unknown';
    const date = incident.disarmDate || incident.savedAt || 'Unknown';
    const savedAt = incident.savedAt ? new Date(incident.savedAt).toLocaleString() : 'Unknown';
    const files = incident.files || [];

    return `
      <div class="incident-card">
        <div class="incident-card-header">
          <div>
            <div class="incident-card-title">Unit ${escapeHtml(unitNumber)}</div>
            <div class="incident-card-id">ID: ${escapeHtml(incident.id)}</div>
          </div>
          <div class="incident-card-actions">
            <button type="button" class="secondary-btn small-btn" data-incident-action="view" data-incident-id="${escapeHtml(incident.id)}">View</button>
            <button type="button" class="primary-btn small-btn" data-incident-action="print" data-incident-id="${escapeHtml(incident.id)}">Print</button>
            ${showDeleteButton ? `<button type="button" class="danger-btn small-btn" data-incident-action="delete" data-incident-id="${escapeHtml(incident.id)}">Delete</button>` : ''}
          </div>
        </div>
        <div class="incident-card-meta">
          <div class="incident-meta-item">
            <span class="incident-meta-label">Reason</span>
            <span class="incident-meta-value">${escapeHtml(reason)}</span>
          </div>
          <div class="incident-meta-item">
            <span class="incident-meta-label">Date</span>
            <span class="incident-meta-value">${escapeHtml(date)}</span>
          </div>
          <div class="incident-meta-item">
            <span class="incident-meta-label">Saved</span>
            <span class="incident-meta-value">${escapeHtml(savedAt)}</span>
          </div>
          <div class="incident-meta-item">
            <span class="incident-meta-label">Location</span>
            <span class="incident-meta-value">${escapeHtml(incident.saveLocation || 'default')}</span>
          </div>
        </div>
        <div class="incident-photo-gallery" id="photo-gallery-${escapeHtml(incident.id)}"></div>
        ${files.length > 0 ? `
          <div class="incident-files">
            <span class="incident-files-title">📂 Files (${files.length})</span>
            <div class="file-list">
              ${files.map((file) => {
                let fileIcon = '📄';
                let fileType = 'other';
                if (file.name.endsWith('.json')) {
                  fileIcon = '📋';
                  fileType = 'json';
                }
                else if (file.name.endsWith('.jpg') || file.name.endsWith('.jpeg') || file.name.endsWith('.png')) {
                  fileIcon = '🖼️';
                  fileType = 'image';
                }
                else if (file.name.endsWith('.pdf')) {
                  fileIcon = '📕';
                  fileType = 'pdf';
                }

                const fileSizeMB = (file.size / 1024 / 1024).toFixed(2);
                const fileSizeDisplay = fileSizeMB > 0 ? `${fileSizeMB} MB` : `${(file.size / 1024).toFixed(2)} KB`;

                // Only explicit PDF report files are clickable from the file list UI.
                const isPdfFile = fileType === 'pdf';
                const clickHandler = isPdfFile ? ` onclick="openManifestViewer('${incident.id}'); return false;"` : '';
                const cursorStyle = isPdfFile ? 'style="cursor: pointer;"' : '';

                return `
                  <div class="file-item"${cursorStyle}${clickHandler}>
                    <span class="file-icon">${fileIcon}</span>
                    <div class="file-info">
                      <span class="file-name">${escapeHtml(file.name)}</span>
                      <span class="file-size">${fileSizeDisplay}</span>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  containerElement.querySelectorAll('button[data-incident-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.getAttribute('data-incident-action');
      const id = button.getAttribute('data-incident-id');

      if (action === 'view') {
        // Always open the rendered PDF report for viewing.
        openManifestViewer(id);
        return;
      }

      if (action === 'print') {
        printIncidentPDF(id, button);
        return;
      }

      if (action === 'delete') {
        promptDeleteSavedIncident(id);
      }
    });
  });

  // Load photos for each incident asynchronously
  incidents.forEach((incident) => {
    loadAndDisplayPhotosForIncident(incident.id);
  });
}

async function loadAndDisplayPhotosForIncident(incidentId) {
  try {
    const response = await apiFetch(`/api/incidents/${incidentId}/manifest/json`);
    if (!response.ok) return;

    const manifest = await response.json();
    const attachments = manifest.attachments || [];
    const imageAttachments = attachments.filter((att) => att.type && att.type.startsWith('image/') && att.data);

    if (imageAttachments.length === 0) return;

    const gallery = document.getElementById(`photo-gallery-${incidentId}`);
    if (!gallery) return;

    const galleryHtml = `
      <div class="incident-photos-section">
        <span class="incident-photos-title">📸 Photos (${imageAttachments.length})</span>
        <div class="incident-photos-grid">
          ${imageAttachments.map((att) => `
            <div class="incident-photo-thumbnail">
              <img src="${att.data}" alt="${escapeHtml(att.name)}" />
            </div>
          `).join('')}
        </div>
      </div>
    `;

    gallery.innerHTML = galleryHtml;
  } catch (error) {
    console.warn(`Failed to load photos for incident ${incidentId}:`, error);
  }
}

function promptDeleteSavedIncident(incidentId) {
  if (!currentUserCanManageUsers || currentUser !== 'Dragon') {
    return;
  }

  const incident = savedIncidentReports.find((item) => item.id === incidentId);
  if (!incident) {
    alert('Saved incident report not found. Please refresh the list and try again.');
    return;
  }

  const unitNumber = incident.unitNumber || 'Unknown';
  const confirmed = window.confirm(`Do you want to delete the saved incident report for Unit ${unitNumber}?`);
  if (!confirmed) {
    return;
  }

  pendingDeleteIncidentId = incidentId;
  deleteIncidentPrompt.textContent = `Before you delete this file, are you completely positive you want to remove the saved incident report for Unit ${unitNumber}?`;
  deleteIncidentConfirmCheckbox.checked = false;
  updateDeleteIncidentConfirmState();
  deleteIncidentModal.classList.remove('hidden');
}

function closeDeleteIncidentModal(force = false) {
  if (!force && deleteIncidentConfirmBtn?.disabled && deleteIncidentConfirmBtn.dataset.deleting === 'true') {
    return;
  }

  pendingDeleteIncidentId = null;
  if (deleteIncidentConfirmCheckbox) {
    deleteIncidentConfirmCheckbox.checked = false;
  }
  if (deleteIncidentPrompt) {
    deleteIncidentPrompt.textContent = '';
  }
  if (deleteIncidentConfirmBtn) {
    deleteIncidentConfirmBtn.disabled = true;
    deleteIncidentConfirmBtn.dataset.deleting = 'false';
    deleteIncidentConfirmBtn.textContent = 'Delete Saved Report';
  }
  deleteIncidentModal.classList.add('hidden');
}

function updateDeleteIncidentConfirmState() {
  if (!deleteIncidentConfirmBtn || !deleteIncidentConfirmCheckbox) {
    return;
  }

  const isDeleting = deleteIncidentConfirmBtn.dataset.deleting === 'true';
  deleteIncidentConfirmBtn.disabled = isDeleting || !deleteIncidentConfirmCheckbox.checked;
}

async function confirmDeleteSavedIncident() {
  if (!currentUserCanManageUsers || currentUser !== 'Dragon' || !pendingDeleteIncidentId) {
    return;
  }

  const incidentId = pendingDeleteIncidentId;
  deleteIncidentConfirmBtn.disabled = true;
  deleteIncidentConfirmBtn.dataset.deleting = 'true';
  deleteIncidentConfirmBtn.textContent = 'Deleting...';

  try {
    const response = await apiFetch('/api/incidents/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ incidentId }),
    });

    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error(payload.message || 'Failed to delete saved incident report.');
    }

    delete savedIncidents[incidentId];
    saveSavedIncidents(savedIncidents);
    renderEntries();

    if (currentManifestIncidentId === incidentId) {
      closeManifestViewer();
    }

    closeDeleteIncidentModal(true);
    await loadIncidentsList();
    alert(payload.message || 'Saved incident report deleted successfully.');
  } catch (error) {
    console.error('Error deleting saved incident report:', error);
    alert(error.message || 'Error deleting saved incident report. Please try again.');
    if (deleteIncidentConfirmBtn) {
      deleteIncidentConfirmBtn.dataset.deleting = 'false';
      deleteIncidentConfirmBtn.textContent = 'Delete Saved Report';
    }
    updateDeleteIncidentConfirmState();
  }
}


async function saveIncidentReport(id) {
  showSaveLocationModal(id);
}

async function openManifestViewer(incidentId) {
  currentManifestIncidentId = incidentId;
  try {
    // Always view as PDF to avoid opening raw JSON manifests.
    downloadPDF(`/api/incidents/${incidentId}/manifest/pdf`, `incident-report-${incidentId}.pdf`);
  } catch (error) {
    console.error('Error opening manifest:', error);
    alert('Error loading incident report PDF');
  }
}

async function viewManifestJSON(incidentId) {
  try {
    const response = await apiFetch(`/api/incidents/${incidentId}/manifest/json`);
    if (!response.ok) throw new Error('Failed to load manifest');
    const manifest = await response.json();
    const inc = manifest.incidentDetails || {};
    const suspects = inc.suspects || [];
    const attachments = manifest.attachments || [];

    function row(label, value) {
      return `<div class="manifest-field"><div class="manifest-label">${label}</div><div class="manifest-value">${escapeHtml(String(value ?? 'N/A'))}</div></div>`;
    }

    let html = '<div class="manifest-header"><h3>Incident Report</h3></div>';
    html += '<div class="manifest-fields">';

    // Core details
    html += row('Incident ID', manifest.incidentId);
    html += row('Unit Number', manifest.unitNumber);
    html += row('Reason', manifest.reason);
    html += row('Date', manifest.disarmDate);
    html += row('Disarmed By', manifest.disarmedBy || '—');
    html += row('Saved At', manifest.savedAt);
    if (manifest.noteDescription) {
      html += row('Notes', manifest.noteDescription);
    }

    // Incident notes
    if (inc.detailNotes) {
      html += `<div class="manifest-section-title">Incident Notes</div>`;
      html += row('Notes', inc.detailNotes);
    }

    // Suspect details
    if (suspects.length > 0) {
      html += `<div class="manifest-section-title">Suspect Details</div>`;
      suspects.forEach((suspect, index) => {
        html += `<div class="manifest-suspect-header">Suspect ${index + 1}</div>`;
        html += row('Date', suspect.date);
        html += row('Reported By', suspect.reportingPerson);
        html += row('Gender', suspect.gender);
        html += row('Height', suspect.height);
        html += row('Weight', suspect.weight);
        html += row('Complexion', suspect.complexion);
        html += row('Clothing Description', suspect.clothesDescription);
      });
    }

    // Police details
    if (inc.policeCalled) {
      const contacts = inc.contacts || [];
      html += `<div class="manifest-section-title">Police Response</div>`;
      html += row('Police Called At', inc.policeCalledAt);
      html += row('Police Arrived At', inc.policeArrivedAt);
      html += row('Police Left At', inc.policeLeftAt);
      html += row('Incident Number', inc.incidentNumber);
      html += row('Contact 1', contacts[0] || '—');
      html += row('Contact 2', contacts[1] || '—');
      html += row('Contact 3', contacts[2] || '—');
    }

    // Attachments
    if (attachments.length > 0) {
      html += `<div class="manifest-section-title">Attachments</div>`;
      html += `<div class="manifest-attachments-container">`;
      attachments.forEach((att) => {
        const isImage = att.type && att.type.startsWith('image/');
        if (isImage && att.data) {
          html += `
            <div class="manifest-photo-item">
              <img src="${att.data}" alt="${escapeHtml(att.name)}" class="manifest-photo" />
              <div class="manifest-photo-name">${escapeHtml(att.name)}</div>
            </div>
          `;
        } else {
          html += row('File', att.name || 'Unknown');
        }
      });
      html += `</div>`;
    }

    html += '</div>';

    manifestTitle.textContent = `Incident Report — Unit ${manifest.unitNumber || incidentId}`;
    manifestContent.innerHTML = html;
    manifestViewerModal.classList.remove('hidden');
  } catch (error) {
    console.error('Error viewing JSON manifest:', error);
    alert('Error loading JSON manifest');
  }
}

async function downloadFile(url, filename) {
  try {
    const response = await apiFetch(url);
    if (!response.ok) throw new Error(`Failed to download file: ${response.statusText}`);
    
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  } catch (error) {
    console.error('Error downloading file:', error);
    alert('Error downloading file: ' + error.message);
  }
}

function downloadPDF(url, filename) {
  // Open PDF in new window/tab which will trigger Adobe Reader to open
  // Add timestamp to prevent caching
  const urlWithTimestamp = `${url}?t=${Date.now()}`;
  
  // Open in new window - this will trigger OS to launch Adobe Reader
  window.open(urlWithTimestamp, '_blank', 'noopener,noreferrer');
  
  console.log(`PDF opened in new window: ${filename}`);
}

async function printIncidentPDF(incidentId, triggerButton = null) {
  const originalButtonLabel = triggerButton?.textContent || 'Print';
  if (triggerButton) {
    triggerButton.disabled = true;
    triggerButton.textContent = 'Printing...';
  }

  const pdfUrl = `/api/incidents/${incidentId}/manifest/pdf?t=${Date.now()}`;
  const printWindow = window.open(pdfUrl, '_blank');

  if (!printWindow) {
    if (triggerButton) {
      triggerButton.disabled = false;
      triggerButton.textContent = originalButtonLabel;
    }
    alert('Unable to open print window. Please allow pop-ups and try again.');
    return;
  }

  // Trigger print once the PDF viewer in the new tab has had time to load.
  const triggerPrint = () => {
    try {
      printWindow.focus();
      printWindow.print();
    } catch (error) {
      console.warn('Auto print trigger failed, user can print manually from PDF tab.', error);
    }
  };

  // Run an immediate attempt and a delayed fallback for browsers that load PDF plugins slowly.
  setTimeout(triggerPrint, 500);
  setTimeout(triggerPrint, 1400);

  // Keep feedback visible while popup/PDF viewer initializes, then restore button state.
  setTimeout(() => {
    if (triggerButton) {
      triggerButton.disabled = false;
      triggerButton.textContent = originalButtonLabel;
    }
  }, 1700);
}

async function viewManifestPDF(incidentId) {
  try {
    const response = await apiFetch(`/api/incidents/${incidentId}/manifest/pdf`);
    if (!response.ok) throw new Error('Failed to load manifest PDF');
    
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    
    manifestTitle.textContent = `Incident Report - ${incidentId}`;
    manifestContent.innerHTML = `
      <iframe 
        src="${url}" 
        style="width: 100%; height: 60vh; border: none; border-radius: 4px;" 
        title="Incident Report PDF">
      </iframe>
    `;
    manifestViewerModal.classList.remove('hidden');
  } catch (error) {
    console.error('Error viewing PDF manifest:', error);
    alert('Error loading PDF manifest');
  }
}

function closeManifestViewer() {
  manifestViewerModal.classList.add('hidden');
  manifestContent.innerHTML = '';
  currentManifestIncidentId = null;
}

async function openManifestReport() {
  if (!currentManifestIncidentId) return;
  try {
    // Get the file location information
    const savedIncidents = loadSavedIncidents();
    const incidentInfo = savedIncidents[currentManifestIncidentId];
    const folderPath = incidentInfo?.folderPath || `documents/incident/${currentManifestIncidentId}`;
    
    // Open PDF in new tab for full readable report
    const pdfUrl = `/api/incidents/${currentManifestIncidentId}/manifest/pdf`;
    const newWindow = window.open(pdfUrl, '_blank');
    
    // Show file location info
    if (newWindow) {
      setTimeout(() => {
        console.log(`Report location: ${folderPath}`);
      }, 100);
    }
  } catch (error) {
    console.error('Error opening report:', error);
    alert('Error opening report');
  }
}

function handleExportCsv() {
  const csvContent = buildCsvContent(entries);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `camera-disarm-log-${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function buildCsvContent(entriesToExport) {
  const rows = [
    ['Unit #', 'Reason', 'Date', 'Description', 'Suspect Details', 'Police Details', 'Created By'],
    ...entriesToExport.map((entry) => {
      const incidentDetails = entry.incidentDetails || {};
      const suspectSummary = (incidentDetails.suspects || [])
        .map((suspect, index) => `Suspect ${index + 1}: ${[suspect.date, suspect.reportingPerson, suspect.gender, suspect.height, suspect.weight, suspect.complexion, suspect.clothesDescription].filter(Boolean).join(' | ')}`)
        .join(' || ');
      const policeSummary = incidentDetails.policeCalled
        ? `Called: ${incidentDetails.policeCalledAt || ''}; Arrived: ${incidentDetails.policeArrivedAt || ''}; Left: ${incidentDetails.policeLeftAt || ''}; Incident #: ${incidentDetails.incidentNumber || ''}; Contacts: ${incidentDetails.contacts?.join(' | ') || ''}`
        : 'No police response';

      return [entry.unitNumber, entry.reason, entry.disarmDate, entry.noteDescription || '', suspectSummary, policeSummary, entry.createdBy || ''];
    }),
  ];

  return rows
    .map((row) => row.map(escapeCsvValue).join(','))
    .join('\n');
}

function escapeCsvValue(value) {
  const stringValue = String(value ?? '');
  return /[",\n]/.test(stringValue)
    ? `"${stringValue.replace(/"/g, '""')}"`
    : stringValue;
}

function buildEntryDescription(entry) {
  const incidentDetails = entry.incidentDetails || {};
  const parts = [];

  if (entry.noteDescription) {
    parts.push(entry.noteDescription);
  }

  if (incidentDetails.detailNotes) {
    parts.push(`Notes: ${incidentDetails.detailNotes}`);
  }

  if (incidentDetails.count) {
    parts.push(`Suspects: ${incidentDetails.count}`);
  }

  if (incidentDetails.policeCalled) {
    parts.push('Police called');
  }

  return parts.join(' • ') || '—';
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(dateString) {
  const date = new Date(dateString);
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

init().catch(() => {
  authMessage.textContent = 'Unable to initialize the application.';
});
