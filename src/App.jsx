import React, { useState, useEffect, useMemo } from 'react';
import {
  Ticket, Users, Shield, Palette, Download, LogOut,
  Award, PieChart, ChevronLeft, CheckCircle2, X, AlertTriangle, Trash2, Star, Search,
  Crown, BarChart3, TrendingUp, GitMerge, ArrowRight, Lock, Plus, HelpCircle, Settings, Gamepad2, Tv,
  Eye, Smartphone, Contrast, ShieldCheck, Share, ZoomIn, Volume2, ArrowUpDown, Layers, Shuffle, CheckSquare, Square,
  Upload, Key, Menu, Printer, History, Clock, Calendar, AlertCircle, RefreshCw, Sparkles, Filter, Undo2, Info,
  ShoppingBag, FileText, ChevronDown, Home
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8080' : 'https://ticket-tracker-639453420405.us-east1.run.app');

// Clean up any stale legacy mock tokens or client db from localStorage
try {
  const currentToken = localStorage.getItem('token');
  if (currentToken && currentToken.startsWith('client-token-')) {
    localStorage.removeItem('token');
  }
  localStorage.removeItem('rrd_client_db');
} catch (e) { }

const api = {
  token: localStorage.getItem('token'),
  setToken(token) {
    this.token = token;
    if (token) localStorage.setItem('token', token);
    else localStorage.removeItem('token');
  },
  async fetch(endpoint, options = {}, retries = 3) {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    let res;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        res = await fetch(`${API_URL}${endpoint}`, {
          ...options,
          headers
        });

        // Retry on transient throttling (429) or temporary gateway unavailability (502, 503, 504)
        if ((res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) && attempt < retries) {
          await new Promise(r => setTimeout(r, Math.min(3000, 800 * Math.pow(2, attempt))));
          continue;
        }

        break;
      } catch (netErr) {
        if (attempt < retries) {
          // Exponential backoff: 500ms, 1000ms, 2000ms - allows iPad Wi-Fi to reconnect after sleep
          await new Promise(r => setTimeout(r, Math.min(3000, 500 * Math.pow(2, attempt))));
          continue;
        }
        const error = new Error('Unable to connect to the server. Please check your internet connection.');
        error.isNetworkError = true;
        error.status = 0;
        throw error;
      }
    }

    // Capture renewed sliding session token if provided by server
    const renewedToken = res.headers.get('x-renewed-token');
    if (renewedToken && renewedToken !== this.token) {
      this.setToken(renewedToken);
    }

    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();

    const isHTML = contentType.includes('text/html') || text.trim().startsWith('<') || text.trim().toLowerCase().startsWith('<!doctype');

    if (!res.ok) {
      let errData = {};
      try { errData = JSON.parse(text); } catch (e) { }
      const error = new Error(errData.message || `API error (${res.status})`);
      error.status = res.status;
      error.code = errData.code;

      // Handle 401 Unauthorized or 403 Session Expired globally
      const isAuthExpired = res.status === 401 || (res.status === 403 && errData.message && errData.message.toLowerCase().includes('expired'));
      if (isAuthExpired && this.token) {
        error.isAuthError = true;
        window.dispatchEvent(new CustomEvent('app-auth-expired', { detail: { message: errData.message || 'Your session has expired. Please log in again.' } }));
      }

      throw error;
    }

    if (isHTML) {
      const error = new Error(`Unexpected HTML response from server at ${endpoint}`);
      error.status = res.status;
      throw error;
    }

    try {
      return JSON.parse(text);
    } catch (err) {
      const error = new Error(`Invalid JSON response from server: ${text.slice(0, 100)}`);
      error.status = res.status;
      throw error;
    }
  }
};

// --- Mock Firestore Layer for compatibility with existing dashboards ---
const db = {}; // dummy

const collection = (db, ...paths) => {
  return { type: 'collection', path: paths[paths.length - 1] };
};

const doc = (dbOrColl, ...paths) => {
  if (dbOrColl && dbOrColl.type === 'collection') {
    const id = paths[0] || Math.random().toString(36).substring(2);
    return { collection: dbOrColl.path, id };
  }
  const isDocReference = paths.length === 2 && typeof paths[0] === 'string';
  if (isDocReference) {
    return { collection: paths[0], id: paths[1] };
  }
  const collectionName = paths.length >= 2 ? paths[paths.length - 2] : dbOrColl;
  const id = paths.length >= 1 ? paths[paths.length - 1] : Math.random().toString(36).substring(2);
  return { collection: collectionName, id };
};

// --- Audio Synthesizer helper for Web Audio API Chimes ---
const playTicketSound = (type = 'ticket') => {
  if (localStorage.getItem('accessibility_sound') === 'false') return;

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    if (type === 'golden') {
      // Golden Ticket Sparkle Fanfare (C5 -> E5 -> G5 -> C6 -> E6)
      const notes = [523.25, 659.25, 783.99, 1046.50, 1318.51];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.18, ctx.currentTime + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.08 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.08);
        osc.stop(ctx.currentTime + idx * 0.08 + 0.38);
      });
    } else if (type === 'spend') {
      // Reward redemption / spend chime
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.22);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.24);
    } else {
      // Standard Green Ticket Chime (E5 -> G5 -> C6)
      const notes = [659.25, 783.99, 1046.50];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.2, ctx.currentTime + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.09 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.09);
        osc.stop(ctx.currentTime + idx * 0.09 + 0.32);
      });
    }
  } catch (e) {
    // Audio Context uninitialized or muted
  }
};

const addDoc = async (collOrName, data) => {
  const collName = typeof collOrName === 'object' && collOrName.path ? collOrName.path : collOrName;
  const payload = { ...data };
  if (payload.timestamp && typeof payload.timestamp === 'object') {
    payload.timestamp = new Date().toISOString();
  }
  const endpointMap = {
    'tickets': '/api/tickets',
    'goldenTickets': '/api/golden-tickets',
    'goldenSpending': '/api/golden-spending',
    'spending': '/api/spending'
  };
  const url = endpointMap[collName] || `/api/${collName}`;
  const result = await api.fetch(url, {
    method: 'POST',
    body: JSON.stringify(payload)
  });

  if (collName === 'tickets') playTicketSound('ticket');
  else if (collName === 'goldenTickets') playTicketSound('golden');
  else if (collName === 'spending' || collName === 'goldenSpending') playTicketSound('spend');

  if (window.triggerRefresh) window.triggerRefresh();
  return { id: result.id };
};

const addDocsBatch = async (collName, items) => {
  if (!items || items.length === 0) return [];
  if (items.length === 1) {
    const res = await addDoc(collName, items[0]);
    return [res];
  }

  const endpointMap = {
    'tickets': '/api/tickets/batch',
    'goldenTickets': '/api/golden-tickets/batch',
  };
  const url = endpointMap[collName] || `/api/${collName}/batch`;
  const payload = items.map(data => {
    const item = { ...data };
    if (item.timestamp && typeof item.timestamp === 'object') {
      item.timestamp = new Date().toISOString();
    }
    return item;
  });

  const result = await api.fetch(url, {
    method: 'POST',
    body: JSON.stringify({ tickets: payload, items: payload })
  });

  if (collName === 'tickets') playTicketSound('ticket');
  else if (collName === 'goldenTickets') playTicketSound('golden');
  else if (collName === 'spending') playTicketSound('spend');

  if (window.triggerRefresh) window.triggerRefresh();
  return result.tickets || [];
};

const deleteDoc = async (docRef) => {
  const collName = docRef.collection;
  const id = docRef.id;
  const endpointMap = {
    'tickets': `/api/tickets/${id}`,
    'goldenTickets': `/api/golden-tickets/${id}`,
    'goldenSpending': `/api/golden-spending/${id}`,
    'spending': `/api/spending/${id}`,
    'users': `/api/teachers/${id}`,
    'students': `/api/students/${id}`
  };
  const url = endpointMap[collName] || `/api/${collName}/${id}`;
  await api.fetch(url, {
    method: 'DELETE'
  });
  if (window.triggerRefresh) window.triggerRefresh();
};

const setDoc = async (docRef, data) => {
  const url = `/api/${docRef.collection}/${docRef.id}`;
  await api.fetch(url, {
    method: 'POST',
    body: JSON.stringify(data)
  });
  if (window.triggerRefresh) window.triggerRefresh();
};

const writeBatch = () => {
  const operations = [];
  return {
    set(docRef, data) {
      operations.push({ type: 'set', docRef, data });
    },
    delete(docRef) {
      operations.push({ type: 'delete', docRef });
    },
    async commit() {
      const isDeleteStudents = operations.every(op => op.type === 'delete' && op.docRef.collection === 'students');
      if (isDeleteStudents && operations.length > 0) {
        await api.fetch('/api/roster/clear', { method: 'POST' });
        if (window.triggerRefresh) window.triggerRefresh();
        return;
      }

      const isUploadRoster = operations.every(op => op.type === 'set' && op.docRef.collection === 'students');
      if (isUploadRoster && operations.length > 0) {
        const studentList = operations.map(op => ({
          name: op.data.name,
          homeroom: op.data.homeroom,
          grade: op.data.grade || 'N/A'
        }));
        await api.fetch('/api/roster/upload', {
          method: 'POST',
          body: JSON.stringify({ students: studentList })
        });
        if (window.triggerRefresh) window.triggerRefresh();
        return;
      }

      const deleteOp = operations.find(op => op.type === 'delete' && op.docRef.collection === 'students');
      const setOp = operations.find(op => op.type === 'set' && op.docRef.collection === 'tickets');
      if (deleteOp && setOp) {
        const sourceName = deleteOp.docRef.id;
        const targetName = setOp.data.recipient;
        await api.fetch('/api/roster/merge', {
          method: 'POST',
          body: JSON.stringify({ sourceName, targetName })
        });
        if (window.triggerRefresh) window.triggerRefresh();
        return;
      }
    }
  };
};

const serverTimestamp = () => {
  return new Date().toISOString();
};

// --- Name & Roster Sorting Helpers (First Name, Last Name, Most Tickets) ---
const getFirstName = (fullName) => {
  if (!fullName) return '';
  const parts = fullName.trim().split(/\s+/);
  return parts[0];
};

const getLastName = (fullName) => {
  if (!fullName) return '';
  const parts = fullName.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : parts[0];
};

const matchHomeroom = (studentHomeroom, targetHomeroom) => {
  if (!studentHomeroom || !targetHomeroom) return false;
  const s = studentHomeroom.trim().toLowerCase();
  const t = targetHomeroom.trim().toLowerCase();
  if (s === t) return true;
  if (s.includes(t) || t.includes(s)) return true;
  const sLast = getLastName(studentHomeroom).toLowerCase();
  const tLast = getLastName(targetHomeroom).toLowerCase();
  if (sLast && tLast && sLast === tLast && sLast.length > 2) return true;
  return false;
};

const sortStudentNames = (namesList, sortBy = 'firstName', balances = {}) => {
  return [...namesList].sort((a, b) => {
    if (sortBy === 'lastName') {
      const lastA = getLastName(a).toLowerCase();
      const lastB = getLastName(b).toLowerCase();
      if (lastA !== lastB) return lastA.localeCompare(lastB);
      return getFirstName(a).toLowerCase().localeCompare(getFirstName(b).toLowerCase());
    } else if (sortBy === 'tickets') {
      const countA = balances[a]?.earned || 0;
      const countB = balances[b]?.earned || 0;
      if (countA !== countB) return countB - countA;
      return a.localeCompare(b);
    } else {
      const firstA = getFirstName(a).toLowerCase();
      const firstB = getFirstName(b).toLowerCase();
      if (firstA !== firstB) return firstA.localeCompare(firstB);
      return getLastName(a).toLowerCase().localeCompare(getLastName(b).toLowerCase());
    }
  });
};

const sortStudentObjects = (studentsList, sortBy = 'firstName', balances = {}) => {
  return [...studentsList].sort((a, b) => {
    const nameA = a.name || '';
    const nameB = b.name || '';
    if (sortBy === 'lastName') {
      const lastA = getLastName(nameA).toLowerCase();
      const lastB = getLastName(nameB).toLowerCase();
      if (lastA !== lastB) return lastA.localeCompare(lastB);
      return getFirstName(nameA).toLowerCase().localeCompare(getFirstName(nameB).toLowerCase());
    } else if (sortBy === 'tickets') {
      const countA = balances[nameA]?.earned || 0;
      const countB = balances[nameB]?.earned || 0;
      if (countA !== countB) return countB - countA;
      return nameA.localeCompare(nameB);
    } else {
      const firstA = getFirstName(nameA).toLowerCase();
      const firstB = getFirstName(nameB).toLowerCase();
      if (firstA !== firstB) return firstA.localeCompare(firstB);
      return getLastName(nameA).toLowerCase().localeCompare(getLastName(nameB).toLowerCase());
    }
  });
};

// --- Helper to convert ISO dates into Firestore-like Timestamp objects ---
const formatTicket = (t) => {
  const date = t.timestamp ? new Date(t.timestamp) : new Date();
  return {
    ...t,
    timestamp: {
      toDate: () => date,
      toMillis: () => date.getTime()
    }
  };
};

// --- Main App Component ---
export default function App() {
  const [profile, setProfile] = useState(() => {
    try {
      const saved = localStorage.getItem('rrd_profile');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });
  const [role, setRole] = useState(() => {
    try {
      return localStorage.getItem('rrd_role') || null;
    } catch (e) {
      return null;
    }
  });
  const [loading, setLoading] = useState(!api.token);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [appUpdateAvailable, setAppUpdateAvailable] = useState(false);

  // Listen for PWA / Service Worker new version updates
  useEffect(() => {
    const handleUpdate = () => setAppUpdateAvailable(true);
    window.addEventListener('app-update-available', handleUpdate);
    return () => window.removeEventListener('app-update-available', handleUpdate);
  }, []);

  // Listen for global auth session expiration
  useEffect(() => {
    const handleAuthExpired = (event) => {
      api.setToken(null);
      try {
        localStorage.removeItem('rrd_profile');
        localStorage.removeItem('rrd_role');
      } catch (err) { }
      setProfile(null);
      setRole(null);
      setStudentData(null);
      showToast(event.detail?.message || "Your session has expired. Please log in again.");
    };
    window.addEventListener('app-auth-expired', handleAuthExpired);
    return () => window.removeEventListener('app-auth-expired', handleAuthExpired);
  }, []);

  // Teacher Data State
  const [tickets, setTickets] = useState([]);
  const [students, setStudents] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [goldenTickets, setGoldenTickets] = useState([]);
  const [goldenSpending, setGoldenSpending] = useState([]);
  const [spending, setSpending] = useState([]);
  const [classGoals, setClassGoals] = useState([]);
  const [gradeGoals, setGradeGoals] = useState([]);
  const [balances, setBalances] = useState({});
  const [raffleWinners, setRaffleWinners] = useState([]);
  const [studentGroups, setStudentGroups] = useState([]);

  // Student Data State
  const [studentData, setStudentData] = useState(null);

  // UI State
  const [toast, setToast] = useState({ visible: false, message: '' });
  const [initialError, setInitialError] = useState(null);

  // Role Switching Modal State
  const [showRoleSwitch, setShowRoleSwitch] = useState(false);
  const [newRole, setNewRole] = useState(role || 'homeroom');
  const [roleAdminPassword, setRoleAdminPassword] = useState('');
  const [roleChangeLoading, setRoleChangeLoading] = useState(false);

  // Help Modal State
  const [showHelp, setShowHelp] = useState(false);

  // Attendance & Student Modals & View States
  const [absentStudents, setAbsentStudents] = useState(new Set());
  const [editStudentData, setEditStudentData] = useState(null);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [activeView, setActiveView] = useState('dashboard'); // 'dashboard' or 'raffle'
  const [studentsToPrint, setStudentsToPrint] = useState(null);
  const [showSpendingReportModal, setShowSpendingReportModal] = useState(false);
  const [showTeacherTimelineModal, setShowTeacherTimelineModal] = useState(false);
  const [teacherTimelineTarget, setTeacherTimelineTarget] = useState(null);
  const [timelineReportToPrint, setTimelineReportToPrint] = useState(null);

  const handleOpenTeacherTimeline = (targetTeacher = null) => {
    setTeacherTimelineTarget(typeof targetTeacher === 'string' ? targetTeacher : null);
    setShowTeacherTimelineModal(true);
  };

  // Accessibility state
  const [highContrast, setHighContrast] = useState(() => localStorage.getItem('accessibility_highcontrast') === 'true');
  const [fontScale, setFontScale] = useState(() => localStorage.getItem('accessibility_fontscale') || '100');
  const [reducedMotion, setReducedMotion] = useState(() => localStorage.getItem('accessibility_reducedmotion') === 'true');
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('accessibility_sound') !== 'false');
  const [showAccessibilityModal, setShowAccessibilityModal] = useState(false);
  const [ariaAnnouncement, setAriaAnnouncement] = useState('');

  // PWA Install state
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    if (highContrast) {
      document.body.classList.add('high-contrast');
      localStorage.setItem('accessibility_highcontrast', 'true');
    } else {
      document.body.classList.remove('high-contrast');
      localStorage.setItem('accessibility_highcontrast', 'false');
    }
  }, [highContrast]);

  useEffect(() => {
    document.body.classList.remove('text-scale-100', 'text-scale-115', 'text-scale-130');
    document.body.classList.add(`text-scale-${fontScale}`);
    localStorage.setItem('accessibility_fontscale', fontScale);
  }, [fontScale]);

  useEffect(() => {
    if (reducedMotion) {
      document.body.classList.add('reduced-motion');
      localStorage.setItem('accessibility_reducedmotion', 'true');
    } else {
      document.body.classList.remove('reduced-motion');
      localStorage.setItem('accessibility_reducedmotion', 'false');
    }
  }, [reducedMotion]);

  useEffect(() => {
    localStorage.setItem('accessibility_sound', soundEnabled ? 'true' : 'false');
  }, [soundEnabled]);

  useEffect(() => {
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent) || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    setIsIOS(isIosDevice);

    const isInStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    setIsStandalone(isInStandalone);

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  // Expose triggerRefresh globally for the mock Firestore operations with debounce
  useEffect(() => {
    let debounceTimer = null;
    window.triggerRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        setRefreshTrigger(prev => prev + 1);
      }, 150);
    };
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      delete window.triggerRefresh;
    };
  }, []);

  const showToast = (message) => {
    setToast({ visible: true, message });
    setAriaAnnouncement(message);
    setTimeout(() => setToast({ visible: false, message: '' }), 3000);
  };

  // 1. Initial Load & Auth Check
  useEffect(() => {
    const loadInitialData = async () => {
      if (!api.token) {
        setLoading(false);
        return;
      }
      try {
        setIsSyncing(true);
        if (!profile) {
          setLoading(true);
        }
        const data = await api.fetch('/api/initial-data');
        setProfile(data.profile);
        setRole(data.role);
        try {
          localStorage.setItem('rrd_profile', JSON.stringify(data.profile));
          localStorage.setItem('rrd_role', data.role);
          if (data.profile?.email) localStorage.setItem('user_email', data.profile.email);
        } catch (err) { }
        setInitialError(null);
        if (data.role === 'student') {
          setStudentData(data);
        } else {
          setProfiles(data.profiles || []);
          setStudents(data.students || []);
          setTickets((data.tickets || []).map(formatTicket));
          setGoldenTickets((data.goldenTickets || []).map(formatTicket));
          setGoldenSpending(data.goldenSpending || []);
          setSpending(data.spending || []);
          setClassGoals(data.classGoals || []);
          setGradeGoals(data.gradeGoals || []);
          setBalances(data.balances || {});
          setRaffleWinners(data.raffleWinners || []);
          setStudentGroups(data.studentGroups || []);
        }
      } catch (e) {
        console.error("Session check/data load error:", e);
        // Clear session if server returns 401 Unauthorized or 403 (expired/invalid JWT)
        const isAuthError = e.status === 401 || e.status === 403 || e.isAuthError;

        if (isAuthError) {
          api.setToken(null);
          try {
            localStorage.removeItem('rrd_profile');
            localStorage.removeItem('rrd_role');
          } catch (err) { }
          setProfile(null);
          setRole(null);
          setStudentData(null);
          showToast(e.message || "Your session has expired. Please log in again.");
        } else {
          // Network hiccup, 500, 502/504 gateway timeout, or temporary Wi-Fi reconnect lag after sleep
          if (!profile) {
            setInitialError(e.message || "Unable to connect to the server. Please check your internet connection.");
          } else {
            showToast("Connection issue: Could not sync latest updates with server.");
          }
        }
      } finally {
        setLoading(false);
        setIsSyncing(false);
      }
    };
    loadInitialData();

    // Automatically re-sync when iPad reconnects to school Wi-Fi after waking up
    const handleOnline = () => {
      if (api.token) {
        setRefreshTrigger(prev => prev + 1);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [refreshTrigger]);

  // Automatic Live Data Sync (Visibility wake-up & 120-second periodic background poll)
  useEffect(() => {
    if (!api.token) return;

    // 1. Debounced sync when teacher wakes iPad or switches back to app (prevents dual visibility+focus burst)
    let wakeTimer = null;
    const handleWake = () => {
      if (document.visibilityState === 'visible' && api.token) {
        if (wakeTimer) clearTimeout(wakeTimer);
        wakeTimer = setTimeout(() => {
          setRefreshTrigger(prev => prev + 1);
        }, 600);
      }
    };
    document.addEventListener('visibilitychange', handleWake);
    window.addEventListener('focus', handleWake);

    // 2. Quiet periodic poll every 120 seconds while app is active (protects Google Sheets API quota)
    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible' && api.token) {
        setRefreshTrigger(prev => prev + 1);
      }
    }, 120000);

    return () => {
      if (wakeTimer) clearTimeout(wakeTimer);
      document.removeEventListener('visibilitychange', handleWake);
      window.removeEventListener('focus', handleWake);
      clearInterval(pollInterval);
    };
  }, []);

  // Calculate myUids for ticket filter mapping (includes linked devices and bidirectional co-teachers)
  const myUids = useMemo(() => {
    const uids = new Set([profile?.email].filter(Boolean));
    const myName = (profile?.name || '').trim().toLowerCase();
    const myEmail = (profile?.email || '').trim().toLowerCase();

    let myCo = [];
    try {
      if (Array.isArray(profile?.coTaughtHomerooms)) {
        myCo = profile.coTaughtHomerooms.map(h => (typeof h === 'string' ? h.trim().toLowerCase() : '')).filter(Boolean);
      } else if (typeof profile?.coTaughtHomerooms === 'string') {
        const parsed = JSON.parse(profile.coTaughtHomerooms);
        if (Array.isArray(parsed)) {
          myCo = parsed.map(h => (typeof h === 'string' ? h.trim().toLowerCase() : '')).filter(Boolean);
        }
      }
    } catch (e) {
      myCo = [];
    }

    if (Array.isArray(profiles)) {
      profiles.forEach(p => {
        if (!p) return;
        const pEmail = (p.email || '').trim().toLowerCase();
        const pName = (p.name || '').trim().toLowerCase();

        // Linked devices
        if (profile?.email && p.linkedTo === profile.email) {
          if (p.email) uids.add(p.email);
        }

        // Bidirectional co-teachers
        let pCo = [];
        try {
          if (Array.isArray(p.coTaughtHomerooms)) {
            pCo = p.coTaughtHomerooms.map(h => (typeof h === 'string' ? h.trim().toLowerCase() : '')).filter(Boolean);
          } else if (typeof p.coTaughtHomerooms === 'string') {
            const parsed = JSON.parse(p.coTaughtHomerooms);
            if (Array.isArray(parsed)) {
              pCo = parsed.map(h => (typeof h === 'string' ? h.trim().toLowerCase() : '')).filter(Boolean);
            }
          }
        } catch (e) {
          pCo = [];
        }

        if (
          (myName && (myCo.includes(pName) || pCo.includes(myName))) ||
          (myEmail && (myCo.includes(pEmail) || pCo.includes(myEmail)))
        ) {
          if (p.email) uids.add(p.email);
        }
      });
    }
    return uids;
  }, [profile, profiles]);

  const handleSignOut = () => {
    api.setToken(null);
    try {
      localStorage.removeItem('rrd_profile');
      localStorage.removeItem('rrd_role');
    } catch (e) { }
    setProfile(null);
    setRole(null);
    setStudentData(null);
    setInitialError(null);
    showToast("Signed out successfully");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-emerald-900 text-white p-4">
        <Ticket className="w-16 h-16 animate-bounce text-amber-300 mb-4" />
        <h2 className="text-2xl font-extrabold font-display">Loading Rolling Ridge Tracker...</h2>
        <p className="text-xs text-emerald-200 mt-2">Section 508 & VA State Public Schools Compliant</p>
      </div>
    );
  }

  // Network / Server error screen before initial profile is loaded
  if (!profile && initialError && api.token) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 text-white p-6 text-center">
        <div className="max-w-md w-full bg-white/10 backdrop-blur-md p-8 rounded-3xl border border-white/20 shadow-2xl flex flex-col items-center">
          <AlertTriangle className="w-14 h-14 text-amber-400 mb-4 animate-pulse" />
          <h2 className="text-2xl font-black font-display mb-2 text-white">Connection Problem</h2>
          <p className="text-sm text-emerald-100 mb-6">{initialError}</p>
          <div className="flex flex-col sm:flex-row gap-3 w-full justify-center">
            <button
              type="button"
              onClick={() => { setInitialError(null); setRefreshTrigger(prev => prev + 1); }}
              className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-extrabold rounded-xl shadow-lg transition text-sm cursor-pointer min-h-[44px]"
            >
              Retry Connection
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-6 py-3 bg-emerald-900/90 hover:bg-emerald-800 text-white font-bold rounded-xl border border-emerald-600 transition text-sm cursor-pointer min-h-[44px]"
            >
              Sign In Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <>
        {appUpdateAvailable && (
          <div
            role="alert"
            aria-live="assertive"
            className="fixed top-3 left-1/2 -translate-x-1/2 z-[9999] bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 text-emerald-950 px-4 py-2.5 rounded-2xl shadow-2xl border-2 border-emerald-950 flex items-center gap-3 animate-bounce"
          >
            <Sparkles className="w-5 h-5 text-emerald-950 shrink-0" aria-hidden="true" />
            <span className="text-xs sm:text-sm font-black tracking-tight">App update ready!</span>
            <button
              type="button"
              onClick={() => {
                if (typeof window.applyAppUpdate === 'function') window.applyAppUpdate();
                else window.location.reload();
              }}
              className="bg-emerald-950 hover:bg-emerald-900 text-white font-extrabold text-xs px-3 py-1.5 rounded-xl shadow transition cursor-pointer min-h-[32px] flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
              <span>Update Now</span>
            </button>
          </div>
        )}
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-3 focus:bg-emerald-800 focus:text-amber-300 focus:font-bold focus:rounded-xl focus:shadow-2xl focus:ring-4 focus:ring-amber-300 focus:outline-none">
          Skip to Main Content
        </a>
        <div aria-live="polite" aria-atomic="true" className="sr-only">{ariaAnnouncement}</div>
        <Login
          onLoginSuccess={(prof, token) => {
            api.setToken(token);
            try {
              localStorage.setItem('rrd_profile', JSON.stringify(prof));
              localStorage.setItem('rrd_role', prof.role);
              if (prof.email) localStorage.setItem('user_email', prof.email);
            } catch (err) { }
            setProfile(prof);
            setRole(prof.role);
            setRefreshTrigger(prev => prev + 1);
          }}
          showToast={showToast}
          onOpenAccessibility={() => setShowAccessibilityModal(true)}
          onOpenInstall={() => setShowInstallModal(true)}
          isStandalone={isStandalone}
        />
        <AccessibilityModal
          isOpen={showAccessibilityModal}
          onClose={() => setShowAccessibilityModal(false)}
          highContrast={highContrast}
          setHighContrast={setHighContrast}
          fontScale={fontScale}
          setFontScale={setFontScale}
          reducedMotion={reducedMotion}
          setReducedMotion={setReducedMotion}
          soundEnabled={soundEnabled}
          setSoundEnabled={setSoundEnabled}
        />
        <PWAInstallModal
          isOpen={showInstallModal}
          onClose={() => setShowInstallModal(false)}
          deferredPrompt={deferredPrompt}
          isIOS={isIOS}
          isStandalone={isStandalone}
        />
      </>
    );
  }

  if (role === 'student' && studentData) {
    return (
      <>
        {appUpdateAvailable && (
          <div
            role="alert"
            aria-live="assertive"
            className="fixed top-3 left-1/2 -translate-x-1/2 z-[9999] bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 text-emerald-950 px-4 py-2.5 rounded-2xl shadow-2xl border-2 border-emerald-950 flex items-center gap-3 animate-bounce"
          >
            <Sparkles className="w-5 h-5 text-emerald-950 shrink-0" aria-hidden="true" />
            <span className="text-xs sm:text-sm font-black tracking-tight">App update ready!</span>
            <button
              type="button"
              onClick={() => {
                if (typeof window.applyAppUpdate === 'function') window.applyAppUpdate();
                else window.location.reload();
              }}
              className="bg-emerald-950 hover:bg-emerald-900 text-white font-extrabold text-xs px-3 py-1.5 rounded-xl shadow transition cursor-pointer min-h-[32px] flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
              <span>Update Now</span>
            </button>
          </div>
        )}
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-3 focus:bg-emerald-800 focus:text-amber-300 focus:font-bold focus:rounded-xl focus:shadow-2xl focus:ring-4 focus:ring-amber-300 focus:outline-none">
          Skip to Main Content
        </a>
        <div aria-live="polite" aria-atomic="true" className="sr-only">{ariaAnnouncement}</div>
        <StudentDashboard
          studentData={studentData}
          onSignOut={handleSignOut}
          onOpenAccessibility={() => setShowAccessibilityModal(true)}
          onOpenInstall={() => setShowInstallModal(true)}
          isStandalone={isStandalone}
          onSync={() => setRefreshTrigger(prev => prev + 1)}
          isSyncing={isSyncing}
        />
        <AppFooter
          onOpenAccessibility={() => setShowAccessibilityModal(true)}
          onOpenInstall={() => setShowInstallModal(true)}
          isStandalone={isStandalone}
        />
        <AccessibilityModal
          isOpen={showAccessibilityModal}
          onClose={() => setShowAccessibilityModal(false)}
          highContrast={highContrast}
          setHighContrast={setHighContrast}
          fontScale={fontScale}
          setFontScale={setFontScale}
          reducedMotion={reducedMotion}
          setReducedMotion={setReducedMotion}
          soundEnabled={soundEnabled}
          setSoundEnabled={setSoundEnabled}
        />
        <PWAInstallModal
          isOpen={showInstallModal}
          onClose={() => setShowInstallModal(false)}
          deferredPrompt={deferredPrompt}
          isIOS={isIOS}
          isStandalone={isStandalone}
        />
      </>
    );
  }

  const handleRoleChange = async () => {
    if (!newRole || !profile) return;
    setRoleChangeLoading(true);
    try {
      const data = await api.fetch('/api/auth/change-role', {
        method: 'POST',
        body: JSON.stringify({ email: profile.email, newRole, adminPassword: newRole === 'admin' ? roleAdminPassword : undefined })
      });
      api.setToken(data.token);
      if (data.profile && data.profile.email) localStorage.setItem('user_email', data.profile.email);
      setProfile(data.profile);
      setRole(data.profile.role);
      setShowRoleSwitch(false);
      setRoleAdminPassword('');
      setRefreshTrigger(prev => prev + 1);
      showToast(`Role changed to ${newRole}!`);
    } catch (e) {
      showToast(e.message || 'Failed to change role.');
    } finally {
      setRoleChangeLoading(false);
    }
  };

  const handleToggleAbsent = (name) => {
    setAbsentStudents(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col font-sans text-gray-800">
      {appUpdateAvailable && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[9999] bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 text-emerald-950 px-4 py-2.5 rounded-2xl shadow-2xl border-2 border-emerald-950 flex items-center gap-3 animate-bounce"
        >
          <Sparkles className="w-5 h-5 text-emerald-950 shrink-0" aria-hidden="true" />
          <span className="text-xs sm:text-sm font-black tracking-tight">App update ready!</span>
          <button
            type="button"
            onClick={() => {
              if (typeof window.applyAppUpdate === 'function') window.applyAppUpdate();
              else window.location.reload();
            }}
            className="bg-emerald-950 hover:bg-emerald-900 text-white font-extrabold text-xs px-3 py-1.5 rounded-xl shadow transition cursor-pointer min-h-[32px] flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
            <span>Update Now</span>
          </button>
        </div>
      )}

      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-3 focus:bg-emerald-800 focus:text-amber-300 focus:font-bold focus:rounded-xl focus:shadow-2xl focus:ring-4 focus:ring-amber-300 focus:outline-none">
        Skip to Main Content
      </a>

      <div aria-live="polite" aria-atomic="true" className="sr-only">{ariaAnnouncement}</div>

      <Navbar
        profile={profile}
        tickets={tickets}
        onSignOut={handleSignOut}
        onRoleSwitch={() => { setNewRole(role); setShowRoleSwitch(true); }}
        onHelp={() => setShowHelp(true)}
        activeView={activeView}
        setActiveView={setActiveView}
        onChangePassword={() => setShowChangePassword(true)}
        onOpenAccessibility={() => setShowAccessibilityModal(true)}
        onOpenInstall={() => setShowInstallModal(true)}
        isStandalone={isStandalone}
        onOpenSpendingReport={() => setShowSpendingReportModal(true)}
        onOpenTeacherTimeline={() => handleOpenTeacherTimeline(null)}
        onSync={() => setRefreshTrigger(prev => prev + 1)}
        isSyncing={isSyncing}
      />

      <main id="main-content" tabIndex="-1" role="main" aria-label="Main Application Content" className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
        {activeView === 'raffle' ? (
          <RaffleDashboard
            tickets={tickets}
            students={students}
            profiles={profiles}
            profile={profile}
            role={role}
            raffleWinners={raffleWinners}
            setRaffleWinners={setRaffleWinners}
            showToast={showToast}
          />
        ) : (
          <>
            {role === 'admin' && (
              <AdminDashboard tickets={tickets} students={students} profiles={profiles} showToast={showToast} user={{ uid: profile.email }} effectiveUid={profile.email} profile={profile} goldenTickets={goldenTickets} goldenSpending={goldenSpending} myUids={myUids} balances={balances} spending={spending} gradeGoals={gradeGoals} classGoals={classGoals} absentStudents={absentStudents} onToggleAbsent={handleToggleAbsent} onEditStudent={setEditStudentData} onPrintLoginCards={setStudentsToPrint} onRoleSwitch={() => { setNewRole(role); setShowRoleSwitch(true); }} onOpenTeacherTimeline={handleOpenTeacherTimeline} onPrintTimelineReport={setTimelineReportToPrint} studentGroups={studentGroups} setStudentGroups={setStudentGroups} />
            )}
            {role === 'homeroom' && (
              <HomeroomDashboard profile={profile} students={students} tickets={tickets} showToast={showToast} user={{ uid: profile.email }} effectiveUid={profile.email} goldenTickets={goldenTickets} goldenSpending={goldenSpending} myUids={myUids} classGoals={classGoals} setClassGoals={setClassGoals} spending={spending} balances={balances} absentStudents={absentStudents} onToggleAbsent={handleToggleAbsent} onEditStudent={setEditStudentData} onPrintLoginCards={setStudentsToPrint} profiles={profiles} onRoleSwitch={() => { setNewRole(role); setShowRoleSwitch(true); }} onOpenTeacherTimeline={handleOpenTeacherTimeline} onPrintTimelineReport={setTimelineReportToPrint} studentGroups={studentGroups} setStudentGroups={setStudentGroups} />
            )}
            {role === 'specialist' && (
              <SpecialistDashboard profile={profile} students={students} tickets={tickets} showToast={showToast} user={{ uid: profile.email }} effectiveUid={profile.email} goldenTickets={goldenTickets} goldenSpending={goldenSpending} myUids={myUids} balances={balances} classGoals={classGoals} spending={spending} absentStudents={absentStudents} onToggleAbsent={handleToggleAbsent} onEditStudent={setEditStudentData} onPrintLoginCards={setStudentsToPrint} profiles={profiles} onRoleSwitch={() => { setNewRole(role); setShowRoleSwitch(true); }} onOpenTeacherTimeline={handleOpenTeacherTimeline} onPrintTimelineReport={setTimelineReportToPrint} studentGroups={studentGroups} setStudentGroups={setStudentGroups} />
            )}
          </>
        )}
      </main>

      <AppFooter
        onOpenAccessibility={() => setShowAccessibilityModal(true)}
        onOpenInstall={() => setShowInstallModal(true)}
        isStandalone={isStandalone}
      />

      {/* Role Switch Modal */}
      {showRoleSwitch && (
        <div
          className="fixed inset-0 bg-navy-950/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="role-modal-title"
          onKeyDown={(e) => { if (e.key === 'Escape') setShowRoleSwitch(false); }}
        >
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full border border-gray-150 shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 id="role-modal-title" className="font-display font-black text-navy-950 text-base flex items-center gap-2"><Settings className="w-5 h-5 text-gray-400" /> Change Role</h3>
              <button onClick={() => setShowRoleSwitch(false)} className="text-gray-400 hover:text-gray-700 p-2 min-h-[44px] min-w-[44px] flex items-center justify-center" aria-label="Close Role Switch Modal"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-sm text-gray-500">Current role: <span className="font-bold text-navy-950 capitalize">{role}</span></p>
            <div>
              <label htmlFor="role-select" className="block text-xs font-bold text-gray-500 mb-1">New Role</label>
              <select id="role-select" value={newRole} onChange={e => setNewRole(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-emerald-500 focus:border-emerald-500 outline-none bg-white">
                <option value="homeroom">Homeroom Teacher</option>
                <option value="specialist">Specialist</option>
                <option value="admin">Administrator</option>
              </select>
            </div>
            {newRole === 'admin' && (
              <div>
                <label htmlFor="role-admin-pwd" className="block text-xs font-bold text-gray-500 mb-1">Admin Password Required</label>
                <input id="role-admin-pwd" type="password" value={roleAdminPassword} onChange={e => setRoleAdminPassword(e.target.value)} placeholder="Enter admin password" className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-emerald-500 focus:border-emerald-500 outline-none" />
              </div>
            )}
            <div className="flex gap-2 justify-end pt-2">
              <button type="button" onClick={() => setShowRoleSwitch(false)} className="px-4 py-2 border rounded-xl text-sm font-bold text-gray-600 bg-white min-h-[44px]">Cancel</button>
              <button onClick={handleRoleChange} disabled={roleChangeLoading || newRole === role} className="px-4 py-2 border rounded-xl text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 min-h-[44px]">{roleChangeLoading ? 'Changing...' : 'Switch Role'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {editStudentData && (
        <EditStudentModal student={editStudentData} onClose={() => setEditStudentData(null)} showToast={showToast} />
      )}

      {/* Change Password Modal */}
      {showChangePassword && (
        <ChangePasswordModal onClose={() => setShowChangePassword(false)} showToast={showToast} />
      )}

      {/* Help Modal */}
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}

      {/* Admin Spending Report Modal */}
      {showSpendingReportModal && (
        <AdminSpendingReport
          spending={spending}
          students={students}
          profiles={profiles}
          showToast={showToast}
          isModal={true}
          goldenSpending={goldenSpending}
          goldenTickets={goldenTickets}
          onClose={() => setShowSpendingReportModal(false)}
        />
      )}

      {/* Teacher Ticket Timeline & Export Modal */}
      {showTeacherTimelineModal && (
        <TeacherTicketTimelineReport
          profile={profile}
          profiles={profiles}
          students={students}
          tickets={tickets}
          goldenTickets={goldenTickets}
          myUids={myUids}
          absentStudents={absentStudents}
          defaultHomeroom="all"
          defaultTeacherFilter={teacherTimelineTarget}
          showToast={showToast}
          isModal={true}
          onClose={() => setShowTeacherTimelineModal(false)}
          onPrintReport={setTimelineReportToPrint}
        />
      )}

      {/* Accessibility & PWA Modals */}
      <AccessibilityModal
        isOpen={showAccessibilityModal}
        onClose={() => setShowAccessibilityModal(false)}
        highContrast={highContrast}
        setHighContrast={setHighContrast}
        fontScale={fontScale}
        setFontScale={setFontScale}
        reducedMotion={reducedMotion}
        setReducedMotion={setReducedMotion}
        soundEnabled={soundEnabled}
        setSoundEnabled={setSoundEnabled}
      />

      <PWAInstallModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
        deferredPrompt={deferredPrompt}
        isIOS={isIOS}
        isStandalone={isStandalone}
      />

      {studentsToPrint && <PrintableLoginCards students={studentsToPrint} onClose={() => setStudentsToPrint(null)} />}
      {timelineReportToPrint && <PrintableTimelineReport data={timelineReportToPrint} onClose={() => setTimelineReportToPrint(null)} />}

      {/* Toast Notification */}
      <div className={`fixed bottom-4 right-4 bg-gray-900 text-white px-6 py-3 rounded-lg shadow-lg flex items-center gap-3 transition-all duration-300 z-50 ${toast.visible ? 'translate-y-0 opacity-100' : 'translate-y-20 opacity-0'}`} role="status" aria-live="polite">
        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
        <span>{toast.message}</span>
      </div>
    </div>
  );
}

// --- Shared Helpers ---
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function TicketBreakdownBar({ tickets: ticketList }) {
  const counts = { Respectful: 0, Responsible: 0, Determined: 0 };
  ticketList.forEach(t => { if (counts[t.reason] !== undefined) counts[t.reason]++; });
  const total = ticketList.length;
  if (total === 0) return null;
  const segments = [
    { key: 'Respectful', count: counts.Respectful, color: 'bg-blue-500', label: 'Respectful' },
    { key: 'Responsible', count: counts.Responsible, color: 'bg-amber-500', label: 'Responsible' },
    { key: 'Determined', count: counts.Determined, color: 'bg-purple-500', label: 'Determined' },
  ];
  return (
    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
      <h3 className="text-sm font-bold text-gray-700 mb-3">My Ticket Breakdown</h3>
      <div className="flex rounded-full overflow-hidden h-5 bg-gray-100 mb-3">
        {segments.map(s => s.count > 0 && (
          <div key={s.key} className={`${s.color} transition-all duration-500`} style={{ width: `${(s.count / total) * 100}%` }} title={`${s.label}: ${s.count}`} />
        ))}
      </div>
      <div className="flex justify-between text-xs font-semibold">
        {segments.map(s => (
          <div key={s.key} className="flex items-center gap-1.5">
            <span className={`inline-block w-2.5 h-2.5 rounded-full ${s.color}`} />
            <span className="text-gray-600">{s.label}</span>
            <span className="text-gray-900">{s.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function getStudentReasonCounts(studentName, ticketList) {
  const counts = { Respectful: 0, Responsible: 0, Determined: 0 };
  ticketList.forEach(t => { if (t.recipient === studentName && counts[t.reason] !== undefined) counts[t.reason]++; });
  return counts;
}

function hasRecentTicket(studentName, ticketList) {
  const cutoff = Date.now() - ONE_WEEK_MS;
  return ticketList.some(t => t.recipient === studentName && t.timestamp && t.timestamp.toMillis() > cutoff);
}

function RecentTicketsList({ ticketList, onRemove, label }) {
  const sorted = [...ticketList].sort((a, b) => (b.timestamp?.toMillis() || 0) - (a.timestamp?.toMillis() || 0)).slice(0, 10);
  if (sorted.length === 0) return null;
  return (
    <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
      <div className="px-5 py-3 border-b bg-gray-50 flex items-center justify-between">
        <h3 className="font-bold text-gray-800 text-sm">{label || 'My Recent Tickets'}</h3>
        <span className="text-xs text-gray-400">Tap trash to undo</span>
      </div>
      <div className="divide-y">
        {sorted.map(t => (
          <div key={t.id} className="flex items-center justify-between px-5 py-2.5 hover:bg-gray-50 transition">
            <div className="flex items-center gap-3 min-w-0">
              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${t.reason === 'Respectful' ? 'bg-blue-500' : t.reason === 'Responsible' ? 'bg-amber-500' : 'bg-purple-500'}`} />
              <span className="font-medium text-gray-800 text-sm truncate">{t.recipient}</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold flex-shrink-0 ${t.reason === 'Respectful' ? 'bg-blue-100 text-blue-700' : t.reason === 'Responsible' ? 'bg-amber-100 text-amber-700' : 'bg-purple-100 text-purple-700'}`}>{t.reason}</span>
              <span className="text-xs text-gray-400 flex-shrink-0">{t.timestamp ? (t.timestamp.toDate ? t.timestamp.toDate().toLocaleDateString() : new Date(t.timestamp).toLocaleDateString()) : 'Now'}</span>
            </div>
            <button onClick={() => onRemove(t.id, t.recipient)} className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition flex-shrink-0 ml-2">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function StudentSearch({ students, onSelect }) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);

  const allStudents = useMemo(() => {
    return [...new Set(students.map(s => s.name))].sort();
  }, [students]);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    return allStudents.filter(name => name.toLowerCase().includes(q)).slice(0, 8);
  }, [query, allStudents]);

  const getHomeroom = (name) => {
    const s = students.find(st => st.name === name);
    return s?.homeroom || 'Unknown';
  };

  const handleSelect = (name) => {
    onSelect({ recipient: name, type: 'student' });
    setQuery('');
    setFocused(false);
  };

  return (
    <div className="relative">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
        <h3 className="text-sm font-bold text-gray-700 mb-2 flex items-center gap-2">
          <Search className="w-4 h-4 text-gray-400" />
          Search Any Student
        </h3>
        <div className="relative">
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 200)}
            placeholder="Start typing a student name..."
            className="w-full border border-gray-300 rounded-lg p-3 pl-10 text-sm focus:ring-green-500 focus:border-green-500"
          />
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        </div>
        {focused && query.trim() && (
          <div className="absolute left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-40 overflow-hidden mx-4">
            {results.length === 0 ? (
              <div className="px-4 py-3 text-sm text-gray-400">No students found matching &quot;{query}&quot;</div>
            ) : (
              results.map(name => (
                <button key={name} onMouseDown={() => handleSelect(name)} className="w-full px-4 py-3 text-left hover:bg-green-50 transition flex items-center justify-between border-b last:border-b-0">
                  <span className="font-medium text-gray-800 text-sm">{name}</span>
                  <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{getHomeroom(name)}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Dynamic typography helpers to wrap and shrink-to-fit student names on teacher cards
const getStudentCardNameSizeClass = (name) => {
  const trimmed = (name || '').trim();
  const len = trimmed.length;
  const words = trimmed.split(/[\s-]+/);
  const maxWordLen = Math.max(...words.map(w => w.length), 0);

  if (len > 24 || maxWordLen >= 12) {
    return 'text-[11px] sm:text-xs leading-snug';
  }
  if (len > 16 || maxWordLen >= 9) {
    return 'text-xs sm:text-sm leading-snug';
  }
  return 'text-sm sm:text-base leading-tight';
};

const getDisplayCardNameSizeClass = (name) => {
  const trimmed = (name || '').trim();
  const len = trimmed.length;
  const words = trimmed.split(/[\s-]+/);
  const maxWordLen = Math.max(...words.map(w => w.length), 0);

  if (len > 22 || maxWordLen >= 12) {
    return 'text-xs leading-snug';
  }
  if (len > 15 || maxWordLen >= 9) {
    return 'text-xs sm:text-sm leading-snug';
  }
  return 'text-sm leading-tight';
};

// --- Student Ticket Card (Inline ticket giving) ---
function StudentTicketCard({ student, onGiveTicket, onGiveBonusTickets, bonusLabel, isSubmitting, submittingFor, balances, onSpend, students = [], onEditStudent, isAbsent, onToggleAbsent, tickets = [], teacherEmail, isMultiSelectMode, isSelected, onToggleSelect, showHomeroomBadge = false }) {
  const bal = balances[student] || { earned: 0, spent: 0, Respectful: 0, Responsible: 0, Determined: 0 };
  const spendable = Math.max(0, bal.earned - bal.spent);
  const isBusy = isSubmitting && submittingFor === student;

  const studentObj = students.find(s => s.name === student);

  // Calculate only tickets given by THIS teacher (if teacherEmail is provided)
  const teacherCounts = useMemo(() => {
    const counts = { Respectful: 0, Responsible: 0, Determined: 0 };
    if (!teacherEmail) {
      return {
        Respectful: bal.Respectful || 0,
        Responsible: bal.Responsible || 0,
        Determined: bal.Determined || 0
      };
    }
    tickets.forEach(t => {
      if (t.recipient === student && t.recipientType === 'student' && t.teacherEmail && t.teacherEmail.toLowerCase() === teacherEmail.toLowerCase()) {
        if (counts[t.reason] !== undefined) {
          counts[t.reason]++;
        }
      }
    });
    return counts;
  }, [tickets, student, teacherEmail, bal]);

  const earned = teacherCounts.Respectful + teacherCounts.Responsible + teacherCounts.Determined;

  return (
    <div className={`bg-white rounded-3xl p-4 border shadow-sm flex flex-col justify-between space-y-3 hover:shadow-md transition duration-200 ${isSelected ? 'ring-2 ring-emerald-500 border-emerald-500 bg-emerald-50/20' : ''} ${isAbsent ? 'opacity-55 border-red-200 bg-red-50/20' : 'border-gray-150'}`}>
      {/* Header */}
      <div className="flex justify-between items-start gap-1.5">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          {isMultiSelectMode && (
            <input
              type="checkbox"
              checked={!!isSelected}
              onChange={onToggleSelect}
              className="w-4.5 h-4.5 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer flex-shrink-0 mt-0.5"
              aria-label={`Select ${student}`}
            />
          )}
          <div className="min-w-0 flex-1">
            <span
              className={`font-display font-black text-navy-950 block break-words [overflow-wrap:anywhere] [word-break:break-word] ${getStudentCardNameSizeClass(student)}`}
              title={student}
            >
              {student}
            </span>
            {studentObj && (
              <span className="text-[10px] text-gray-400 block truncate mt-0.5">
                ID: {studentObj.id}
              </span>
            )}
            {showHomeroomBadge && studentObj && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-850 bg-emerald-100/80 border border-emerald-300/80 px-2 py-0.5 rounded-md mt-1 truncate max-w-full">
                <Home className="w-2.5 h-2.5 text-emerald-700 flex-shrink-0" />
                <span className="truncate">{studentObj.homeroom || 'Homeroom'} {studentObj.grade ? `· ${studentObj.grade}` : ''}</span>
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0 ml-1">
          {studentObj && onEditStudent && (
            <button
              onClick={() => onEditStudent(studentObj)}
              aria-label="Edit Student"
              type="button"
              className="text-gray-400 hover:text-navy-955 p-1 rounded-lg hover:bg-gray-100 transition"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          )}
          {onToggleAbsent && (
            <button
              onClick={onToggleAbsent}
              type="button"
              className={`px-1.5 py-0.5 rounded text-[9px] font-black tracking-wider uppercase transition ${isAbsent ? 'bg-red-100 text-red-750 border border-red-200' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
            >
              {isAbsent ? 'Absent' : 'Present'}
            </button>
          )}
        </div>
      </div>

      {/* Middle Stats Pill Container */}
      <div className="bg-slate-50 border border-slate-100 p-2.5 rounded-2xl flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1">
          {/* Spendable Group */}
          <div className="flex items-center gap-1.5">
            <div className="w-7 h-7 bg-brand-700 text-white rounded-full flex items-center justify-center font-black text-sm shadow-inner">
              {spendable}
            </div>
            <div className="text-left">
              <div className="text-[9px] font-bold text-gray-400 uppercase leading-none">Spendable</div>
              <button
                onClick={() => onSpend && onSpend(student, spendable)}
                disabled={spendable < 1 || isAbsent}
                type="button"
                className="text-brand-700 font-bold hover:underline text-[10px] disabled:opacity-40 disabled:no-underline text-left block leading-tight"
              >
                Spend
              </button>
            </div>
          </div>

          {/* Earned Summary */}
          <div className="text-right">
            <div className="text-[9px] font-bold text-gray-400 uppercase mb-0.5">Earned: {earned}</div>
            <div className="flex items-center gap-0.5 justify-end">
              <span className="text-[9px] font-bold bg-blue-50 border border-blue-100 text-blue-700 px-1 py-0.5 rounded-sm" title="Respectful">R:{teacherCounts.Respectful}</span>
              <span className="text-[9px] font-bold bg-amber-50 border border-amber-100 text-amber-700 px-1 py-0.5 rounded-sm" title="Responsible">S:{teacherCounts.Responsible}</span>
              <span className="text-[9px] font-bold bg-purple-50 border border-purple-100 text-purple-700 px-1 py-0.5 rounded-sm" title="Determined">D:{teacherCounts.Determined}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Roster Give Tickets Buttons */}
      <div className="flex flex-col gap-1">
        <button
          disabled={isBusy || isAbsent}
          onClick={() => onGiveTicket(student, 'Respectful')}
          type="button"
          className="w-full py-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 rounded-xl font-bold text-[11px] transition disabled:opacity-40"
        >
          {isBusy ? '...' : 'Respectful Ticket'}
        </button>
        <button
          disabled={isBusy || isAbsent}
          onClick={() => onGiveTicket(student, 'Responsible')}
          type="button"
          className="w-full py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 rounded-xl font-bold text-[11px] transition disabled:opacity-40"
        >
          {isBusy ? '...' : 'Responsible Ticket'}
        </button>
        <button
          disabled={isBusy || isAbsent}
          onClick={() => onGiveTicket(student, 'Determined')}
          type="button"
          className="w-full py-1.5 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 rounded-xl font-bold text-[11px] transition disabled:opacity-40"
        >
          {isBusy ? '...' : 'Determined Ticket'}
        </button>
        {onGiveBonusTickets && bonusLabel && (
          <div className="border-t border-gray-100 pt-1.5 mt-0.5">
            <button
              disabled={isBusy || isAbsent}
              onClick={() => onGiveBonusTickets(student)}
              type="button"
              title="Award 5 Responsible tickets in one click"
              className="w-full py-1.5 px-2 bg-gradient-to-r from-amber-100 to-emerald-100 hover:from-amber-200 hover:to-emerald-200 border border-amber-300 text-emerald-950 rounded-xl font-extrabold text-[11px] transition disabled:opacity-40 cursor-pointer shadow-2xs"
            >
              {isBusy ? '...' : bonusLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Spend Points Modal ---
function SpendPointsModal({ student, spendable, onClose, showToast }) {
  const [amount, setAmount] = useState(1);
  const [item, setItem] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (amount < 1 || amount > spendable) {
      showToast(`Invalid amount. Student only has ${spendable} spendable tickets.`);
      return;
    }
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'spending'), {
        recipient: student,
        amount: Number(amount),
        item: item.trim() || 'Class Store Reward',
        timestamp: serverTimestamp()
      });
      showToast(`Successfully redeemed ${amount} tickets for ${student}!`);
      onClose();
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast("Error redeeming tickets.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-navy-950/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white rounded-3xl p-6 max-w-sm w-full border border-gray-100 shadow-xl space-y-4">
        <div className="flex justify-between items-start border-b pb-3 gap-2">
          <h3 className="font-display font-black text-navy-950 text-base leading-tight break-words [overflow-wrap:anywhere] flex-1">Redeem Tickets for {student}</h3>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700 flex-shrink-0 mt-0.5">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="spend-amount" className="block text-xs font-bold text-gray-500 mb-1">Tickets to Deduct (Spendable: {spendable})</label>
            <input
              id="spend-amount"
              type="number"
              min="1"
              max={spendable}
              required
              value={amount}
              onChange={e => setAmount(Number(e.target.value))}
              className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-green-500 focus:border-green-500 outline-none text-navy-950"
            />
          </div>
          <div>
            <label htmlFor="spend-item" className="block text-xs font-bold text-gray-500 mb-1">Reward Item / Reason</label>
            <input
              id="spend-item"
              type="text"
              placeholder="e.g. Sit at teacher's desk"
              value={item}
              onChange={e => setItem(e.target.value)}
              className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-green-500 focus:border-green-500 outline-none text-navy-950"
            />
          </div>
          <div className="flex gap-2 justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border rounded-xl text-sm font-bold text-gray-600 bg-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || spendable < 1}
              className="px-4 py-2 border rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50"
            >
              {isSubmitting ? 'Processing...' : 'Confirm Spend'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Spend Golden Tickets Modal (Admin Class Redemption) ---
function SpendGoldenTicketsModal({ className, spendable, onClose, showToast }) {
  const [amount, setAmount] = useState(1);
  const [item, setItem] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const REWARD_SUGGESTIONS = [
    { label: 'Pizza Party', icon: '🍕' },
    { label: 'Extra Recess', icon: '🛝' },
    { label: 'Movie & Popcorn', icon: '🍿' },
    { label: 'Ice Cream Social', icon: '🍦' },
    { label: 'Game / Free Time', icon: '🎮' },
    { label: 'Pajama / Hat Day', icon: '🧢' },
    { label: 'Dance Party', icon: '🪩' }
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (amount < 1 || amount > spendable) {
      showToast(`Invalid amount. ${className}'s class only has ${spendable} spendable golden ticket(s).`);
      return;
    }
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'goldenSpending'), {
        className,
        amount: Number(amount),
        item: item.trim() || 'Class Reward',
        timestamp: serverTimestamp()
      });
      showToast(`Successfully redeemed ${amount} Golden Ticket(s) for ${className}'s class!`);
      onClose();
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast("Error redeeming golden tickets.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-amber-200 shadow-2xl space-y-4">
        {/* Modal Header */}
        <div className="flex justify-between items-start border-b border-amber-100 pb-3 gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-gradient-to-br from-amber-400 to-yellow-500 rounded-xl text-navy-950 shadow-xs">
              <Star className="w-5 h-5 fill-current" />
            </div>
            <div>
              <h3 className="font-display font-black text-navy-950 text-base leading-tight break-words [overflow-wrap:anywhere]">
                Redeem Golden Tickets
              </h3>
              <p className="text-xs text-amber-800 font-bold mt-0.5">{className}&apos;s Class</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700 flex-shrink-0 mt-0.5 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Balance Highlight Banner */}
        <div className="bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-200 rounded-2xl p-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400/30 text-amber-900 flex items-center justify-center font-black text-base border border-amber-300">
              {spendable}
            </div>
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">Available to Spend</div>
              <div className="text-xs font-semibold text-gray-600">Golden Tickets earned by this class</div>
            </div>
          </div>
          <span className="text-xxs font-black uppercase px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 border border-amber-300">
            Live Balance
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Amount to Deduct */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="golden-spend-amount" className="block text-xs font-bold text-gray-700">
                Golden Tickets to Deduct:
              </label>
              <span className="text-xs text-gray-400 font-medium">Max: {spendable}</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="golden-spend-amount"
                type="number"
                min="1"
                max={spendable}
                required
                value={amount}
                onChange={e => setAmount(Math.max(1, Math.min(spendable, Number(e.target.value) || 1)))}
                className="flex-1 p-2.5 border border-amber-300 rounded-xl text-base font-black text-navy-950 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
              />
              {spendable > 1 && (
                <button
                  type="button"
                  onClick={() => setAmount(spendable)}
                  className="px-3 py-2.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-xl text-xs font-black transition cursor-pointer"
                >
                  Max ({spendable})
                </button>
              )}
            </div>
            {/* Quick Amount Pills */}
            {spendable >= 2 && (
              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                <span className="text-[10px] font-bold text-gray-400">Presets:</span>
                {[1, 2, 3, 5].filter(n => n <= spendable).map(n => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setAmount(n)}
                    className={`px-2 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${amount === n ? 'bg-amber-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                  >
                    {n} {n === 1 ? 'ticket' : 'tickets'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Reward Item / Reason */}
          <div>
            <label htmlFor="golden-spend-item" className="block text-xs font-bold text-gray-700 mb-1">
              Class Reward / Reason:
            </label>
            <input
              id="golden-spend-item"
              type="text"
              placeholder="e.g. Class Pizza Party, Extra Recess, Movie..."
              required
              value={item}
              onChange={e => setItem(e.target.value)}
              className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none text-navy-950"
            />

            {/* Quick Suggestions */}
            <div className="mt-2 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Quick Reward Ideas:</div>
              <div className="flex flex-wrap gap-1.5">
                {REWARD_SUGGESTIONS.map(s => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setItem(s.label)}
                    className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 rounded-lg text-[11px] font-semibold transition cursor-pointer flex items-center gap-1"
                  >
                    <span>{s.icon}</span>
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex gap-2 justify-end pt-3 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-bold text-gray-600 bg-white hover:bg-gray-50 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || spendable < 1}
              className="px-5 py-2.5 rounded-xl text-sm font-bold text-navy-950 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-500 hover:to-yellow-500 shadow-md hover:shadow-lg disabled:opacity-50 transition flex items-center gap-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 text-navy-950" />
              <span>{isSubmitting ? 'Processing...' : 'Confirm Class Spend'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Class Display Mode (Projector/Fullscreen View) ---
function ClassDisplayMode({ className, students, balances, classGoals = [], goldenTickets = [], goldenSpending = [], isSubmitting, handleGiveTicketDirect, onClose }) {
  const [hideBalances, setHideBalances] = useState(false);
  const [activeDisplayStudent, setActiveDisplayStudent] = useState(null);
  const [sortBy, setSortBy] = useState('lastName');

  const myStudents = useMemo(() => {
    return sortStudentNames(students, sortBy, balances);
  }, [students, sortBy, balances]);

  const currentGoal = useMemo(() => {
    return classGoals.find(g => g.className === className);
  }, [classGoals, className]);

  const goalTarget = currentGoal?.goalTickets || 50;
  const rewardText = currentGoal?.rewardText || 'Pajama Party';

  const classTicketsEarned = useMemo(() => {
    return myStudents.reduce((sum, studentName) => sum + (balances[studentName]?.earned || 0), 0);
  }, [myStudents, balances]);

  const classGoldenEarned = useMemo(() => {
    return goldenTickets.filter(g => g.className === className).length;
  }, [goldenTickets, className]);

  const classGoldenSpent = useMemo(() => {
    return (goldenSpending || []).filter(s => s.className === className).reduce((sum, s) => sum + Number(s.amount || 0), 0);
  }, [goldenSpending, className]);

  const classGoldenBalance = Math.max(0, classGoldenEarned - classGoldenSpent);

  const goalProgress = Math.min(100, Math.round((classTicketsEarned / goalTarget) * 100));

  // Find highest earner for crown calculation
  let maxTickets = 0;
  let topEarner = '';
  myStudents.forEach(student => {
    const bal = balances[student] || { earned: 0 };
    if (bal.earned > maxTickets) {
      maxTickets = bal.earned;
      topEarner = student;
    }
  });

  return (
    <div className="fixed inset-0 bg-[#0b3c29] text-white flex flex-col font-sans z-50 p-4 pb-6 overflow-hidden animate-fade-in text-navy-950">
      {/* Display Mode Header Banner */}
      <header className="bg-[#05281a] border-b border-[#0f4630] px-6 py-3 flex justify-between items-center rounded-t-3xl text-white flex-shrink-0">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight font-display text-white">
            {className}&apos;s Roadrunners
          </h1>
          <p className="text-[#a3d9c1] text-[10px]">Tap a student to award a ticket!</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 bg-[#093322] border border-[#145339] px-2.5 py-1.5 rounded-lg text-white">
            <label htmlFor="display-sort" className="text-[10px] font-bold text-gray-300 flex items-center gap-1 cursor-pointer">
              <ArrowUpDown className="w-3 h-3 text-emerald-400" /> Sort:
            </label>
            <select
              id="display-sort"
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              className="text-[10px] font-bold text-white bg-transparent outline-none cursor-pointer"
            >
              <option value="lastName" className="bg-gray-900">Last Name (A-Z)</option>
              <option value="firstName" className="bg-gray-900">First Name (A-Z)</option>
              <option value="tickets" className="bg-gray-900">Most Tickets</option>
            </select>
          </div>

          <button
            onClick={() => setHideBalances(!hideBalances)}
            className="flex items-center gap-1.5 border border-white/20 hover:bg-white/10 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg transition cursor-pointer"
          >
            {hideBalances ? 'Show Balances' : 'Hide Balances'}
          </button>

          <button
            onClick={onClose}
            className="flex items-center gap-1.5 border border-white/20 hover:bg-white/10 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Exit
          </button>
        </div>
      </header>

      {/* Compact Class Goal Card */}
      <div className="max-w-7xl mx-auto w-full px-6 pt-3 flex-shrink-0">
        <div className="bg-white border border-gray-150 p-3 rounded-xl shadow-xs flex items-center justify-between text-navy-950">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-brand-50 flex items-center justify-center text-brand-700">
              <Star className="w-4 h-4 fill-current" />
            </div>
            <div>
              <h3 className="font-display font-black text-brand-800 text-sm">Class Goal: {rewardText}</h3>
              <div className="w-32 bg-gray-100 rounded-full h-1.5 overflow-hidden mt-1">
                <div className="bg-brand-500 h-full rounded-full transition-all duration-500" style={{ width: `${goalProgress}%` }} />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {classGoldenEarned > 0 && (
              <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl text-amber-900 text-xs font-bold shadow-2xs">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-600" />
                <span>{classGoldenBalance} Golden Ticket{classGoldenBalance === 1 ? '' : 's'}</span>
                {classGoldenSpent > 0 && (
                  <span className="text-[10px] text-amber-700/80 font-normal">({classGoldenEarned} earned)</span>
                )}
              </div>
            )}
            <span className="text-[10px] text-brand-700 font-black uppercase tracking-wider">{goalProgress}%</span>
            <div className="font-display font-black text-brand-800 text-base">
              {classTicketsEarned} / {goalTarget}
            </div>
          </div>
        </div>
      </div>

      {/* Roster Grid (Responsive, Auto-Fit, Horizontal Layout) */}
      <div className="flex-1 max-w-7xl mx-auto w-full p-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 content-start overflow-y-auto mt-4 pb-4">
        {myStudents.map(student => {
          const bal = balances[student] || { earned: 0, spent: 0 };
          const spendable = Math.max(0, bal.earned - bal.spent);
          const isTop = student === topEarner && maxTickets > 0;
          return (
            <button
              key={student}
              onClick={() => setActiveDisplayStudent(student)}
              className="bg-white border border-gray-150 rounded-xl shadow-xs hover:shadow-sm transition duration-150 relative flex items-center justify-between px-3.5 py-2.5 cursor-pointer group text-navy-950 min-h-[56px]"
            >
              <div className="flex items-center gap-2 min-w-0 pr-2 flex-1">
                {isTop && (
                  <div className="bg-yellow-400 text-amber-955 p-1 rounded-lg flex-shrink-0">
                    <Crown className="w-3.5 h-3.5 fill-current text-amber-955" />
                  </div>
                )}

                <span
                  className={`font-display font-black text-navy-950 text-left group-hover:text-brand-600 transition leading-tight break-words [overflow-wrap:anywhere] [word-break:break-word] ${getDisplayCardNameSizeClass(student)}`}
                  title={student}
                >
                  {student}
                </span>
              </div>

              <div className="w-10 h-10 bg-brand-700 text-white rounded-full flex items-center justify-center font-black text-base shadow-inner border-2 border-brand-100 flex-shrink-0">
                {hideBalances ? '?' : spendable}
              </div>
            </button>
          );
        })}
      </div>

      {/* Display Mode Award Modal */}
      {activeDisplayStudent && (
        <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in text-navy-950">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full border border-gray-100 shadow-2xl flex flex-col items-center space-y-6">
            <div className="text-center w-full px-2">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-1">
                AWARD A GREEN TICKET TO
              </span>
              <h2 className={`font-display font-black text-navy-950 leading-tight break-words [overflow-wrap:anywhere] [word-break:break-word] ${(activeDisplayStudent || '').length > 22 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                }`}>
                {activeDisplayStudent}
              </h2>
            </div>

            <div className="w-full flex flex-col gap-3">
              <button
                disabled={isSubmitting}
                onClick={async () => {
                  await handleGiveTicketDirect(activeDisplayStudent, 'Respectful');
                  setActiveDisplayStudent(null);
                }}
                className="w-full py-4 border border-blue-200 text-blue-700 bg-blue-50/50 hover:bg-blue-50 text-xl font-bold rounded-2xl transition disabled:opacity-50 cursor-pointer"
              >
                Respectful
              </button>
              <button
                disabled={isSubmitting}
                onClick={async () => {
                  await handleGiveTicketDirect(activeDisplayStudent, 'Responsible');
                  setActiveDisplayStudent(null);
                }}
                className="w-full py-4 border border-amber-200 text-amber-700 bg-amber-50/50 hover:bg-amber-50 text-xl font-bold rounded-2xl transition disabled:opacity-50 cursor-pointer"
              >
                Responsible
              </button>
              <button
                disabled={isSubmitting}
                onClick={async () => {
                  await handleGiveTicketDirect(activeDisplayStudent, 'Determined');
                  setActiveDisplayStudent(null);
                }}
                className="w-full py-4 border border-purple-200 text-purple-700 bg-purple-50/50 hover:bg-purple-50 text-xl font-bold rounded-2xl transition disabled:opacity-50 cursor-pointer"
              >
                Determined
              </button>
            </div>

            <button
              onClick={() => setActiveDisplayStudent(null)}
              className="text-gray-400 hover:text-gray-700 font-bold text-sm pt-2 cursor-pointer border-none outline-none bg-transparent"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Weekly Raffle Component ---
function RaffleDashboard({
  tickets,
  students,
  profiles,
  profile,
  role,
  raffleWinners = [],
  setRaffleWinners,
  showToast
}) {
  const isAdmin = role === 'admin';
  const isHomeroom = role === 'homeroom';
  const isSpecialist = role === 'specialist';

  // Navigation tab: 'drum' | 'history' | 'cooldown'
  const [activeTab, setActiveTab] = useState('drum');

  // Co-taught classes list (includes direct and bidirectional co-teacher shares)
  const coTaughtList = useMemo(() => {
    const set = new Set();
    if (Array.isArray(profile?.coTaughtHomerooms)) {
      profile.coTaughtHomerooms.forEach(h => {
        if (h && typeof h === 'string' && h.trim()) set.add(h.trim());
      });
    }
    const myName = (profile?.name || '').trim().toLowerCase();
    const myEmail = (profile?.email || '').trim().toLowerCase();
    if (Array.isArray(profiles)) {
      profiles.forEach(p => {
        if (!p || p.email === profile?.email) return;
        let pCo = [];
        try {
          pCo = Array.isArray(p.coTaughtHomerooms) ? p.coTaughtHomerooms : (p.coTaughtHomerooms ? JSON.parse(p.coTaughtHomerooms) : []);
        } catch (e) { }
        if (pCo.some(h => {
          const s = (h || '').trim().toLowerCase();
          return s === myName || s === myEmail;
        })) {
          if (p.name) set.add(p.name);
        }
      });
    }
    return [...set].sort();
  }, [profile, profiles]);

  // Allowed homerooms based on role
  const allowedHomerooms = useMemo(() => {
    if (isAdmin) {
      return [...new Set(students.map(s => s.homeroom).filter(Boolean))].sort();
    }
    const myClasses = [profile?.name, ...coTaughtList].filter(Boolean);
    return [...new Set(myClasses)].sort();
  }, [isAdmin, profile, coTaughtList, students]);

  // Initial targetType & selectedHomeroom based on role
  const [targetType, setTargetType] = useState('student'); // 'student' or 'teacher' (teacher only for admin)
  const [timeRange, setTimeRange] = useState('week'); // 'week', 'month', 'all'
  const [selectedGrade, setSelectedGrade] = useState('');
  const [selectedHomeroom, setSelectedHomeroom] = useState(() => {
    if (isAdmin) return '';
    return profile?.name || coTaughtList[0] || '';
  });

  // History search and filter state
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilterType, setHistoryFilterType] = useState('all');
  const [historyFilterHomeroom, setHistoryFilterHomeroom] = useState('');
  const [showClearHistoryConfirm, setShowClearHistoryConfirm] = useState(false);
  const [isClearingHistory, setIsClearingHistory] = useState(false);

  // Raffle animation and state
  const [isDrawing, setIsDrawing] = useState(false);
  const [winner, setWinner] = useState(null);
  const [tickerName, setTickerName] = useState('');
  const [showConfetti, setShowConfetti] = useState(false);
  const [recentlySavedWinner, setRecentlySavedWinner] = useState(null);
  const [isDeletingWinnerId, setIsDeletingWinnerId] = useState(null);

  // 4-Week (28 Days) Cooldown duration constant
  const FOUR_WEEKS_MS = 28 * 24 * 60 * 60 * 1000;

  // Active cooldown records within 28 days for current targetType
  const recentCooldownWinners = useMemo(() => {
    const now = Date.now();
    return (raffleWinners || []).filter(w => {
      if ((w.winnerType || 'student') !== targetType) return false;
      const winTime = new Date(w.timestamp).getTime();
      return !isNaN(winTime) && (now - winTime) < FOUR_WEEKS_MS;
    });
  }, [raffleWinners, targetType]);

  // Map of recently won names -> winner record
  const recentWinnerMap = useMemo(() => {
    const map = new Map();
    recentCooldownWinners.forEach(w => {
      const nameKey = (w.winnerName || '').trim().toLowerCase();
      if (!map.has(nameKey)) {
        map.set(nameKey, w);
      }
    });
    return map;
  }, [recentCooldownWinners]);

  // Candidate pool and excluded cooldown pool calculation
  const { candidates, cooldownExcluded } = useMemo(() => {
    const now = new Date();
    let cutoff = new Date(0); // all time
    if (timeRange === 'week') {
      cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (timeRange === 'month') {
      cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    const eligibleTickets = tickets.filter(t => {
      const ticketTime = t.timestamp ? new Date(t.timestamp.toDate ? t.timestamp.toDate() : t.timestamp) : new Date();
      return ticketTime >= cutoff;
    });

    if (targetType === 'student') {
      // Group tickets by student
      const counts = {};
      eligibleTickets.forEach(t => {
        if (t.recipientType === 'student') {
          counts[t.recipient] = (counts[t.recipient] || 0) + 1;
        }
      });

      const candidateList = [];
      const cooldownList = [];

      Object.entries(counts).forEach(([name, count]) => {
        const studentObj = students.find(s => s.name === name);
        const sHomeroom = studentObj?.homeroom || 'Unknown';
        const sGrade = studentObj?.grade || 'Unknown';

        // Filter by grade if selected (admin)
        if (selectedGrade && sGrade !== selectedGrade) return;

        // Filter by homeroom if selected (or required for homeroom teachers)
        if (selectedHomeroom) {
          if (!matchHomeroom(sHomeroom, selectedHomeroom)) return;
        } else if (!isAdmin) {
          // If non-admin has no specific homeroom selected, restrict to their allowed homerooms
          const isMyStudent = allowedHomerooms.some(h => matchHomeroom(sHomeroom, h));
          if (!isMyStudent) return;
        }

        const nameKey = name.trim().toLowerCase();
        const winRecord = recentWinnerMap.get(nameKey);

        if (winRecord) {
          const winTime = new Date(winRecord.timestamp).getTime();
          const elapsed = Date.now() - winTime;
          const daysLeft = Math.max(1, Math.ceil((FOUR_WEEKS_MS - elapsed) / (24 * 60 * 60 * 1000)));
          const eligibleDate = new Date(winTime + FOUR_WEEKS_MS);

          cooldownList.push({
            name,
            count,
            homeroom: sHomeroom,
            grade: sGrade,
            winRecord,
            daysLeft,
            eligibleDate
          });
        } else {
          candidateList.push({
            name,
            count,
            homeroom: sHomeroom,
            grade: sGrade
          });
        }
      });

      return { candidates: candidateList, cooldownExcluded: cooldownList };
    } else {
      // Teacher raffle (Admin only)
      const counts = {};
      eligibleTickets.forEach(t => {
        if (t.teacherName) {
          counts[t.teacherName] = (counts[t.teacherName] || 0) + 1;
        }
      });

      const candidateList = [];
      const cooldownList = [];

      Object.entries(counts).forEach(([name, count]) => {
        const nameKey = name.trim().toLowerCase();
        const winRecord = recentWinnerMap.get(nameKey);

        if (winRecord) {
          const winTime = new Date(winRecord.timestamp).getTime();
          const elapsed = Date.now() - winTime;
          const daysLeft = Math.max(1, Math.ceil((FOUR_WEEKS_MS - elapsed) / (24 * 60 * 60 * 1000)));
          const eligibleDate = new Date(winTime + FOUR_WEEKS_MS);

          cooldownList.push({
            name,
            count,
            winRecord,
            daysLeft,
            eligibleDate
          });
        } else {
          candidateList.push({
            name,
            count
          });
        }
      });

      return { candidates: candidateList, cooldownExcluded: cooldownList };
    }
  }, [tickets, students, targetType, timeRange, selectedGrade, selectedHomeroom, isAdmin, allowedHomerooms, recentWinnerMap, FOUR_WEEKS_MS]);

  const totalTickets = useMemo(() => {
    return candidates.reduce((sum, c) => sum + c.count, 0);
  }, [candidates]);

  // List of all candidate grades & homerooms for dropdowns
  const grades = useMemo(() => [...new Set(students.map(s => s.grade).filter(Boolean))].sort(), [students]);
  const allHomeroomsList = useMemo(() => [...new Set(students.map(s => s.homeroom).filter(Boolean))].sort(), [students]);

  // Handle draw execution and auto-recording
  const handleDraw = () => {
    if (candidates.length === 0) {
      showToast("No eligible candidates in this pool! (Check if past winners are on 4-week cooldown)");
      return;
    }
    setIsDrawing(true);
    setWinner(null);
    setShowConfetti(false);
    setRecentlySavedWinner(null);

    // Create the lottery pool (weighted by ticket counts)
    const pool = [];
    candidates.forEach(c => {
      for (let i = 0; i < c.count; i++) {
        pool.push(c.name);
      }
    });

    // Run custom ticker animation
    let duration = 4200; // 4.2 seconds total animation
    let start = Date.now();
    let speed = 40; // start fast (every 40ms change name)

    const tick = () => {
      const elapsed = Date.now() - start;
      if (elapsed >= duration) {
        // Finished! Pick final winner
        const finalWinnerName = pool[Math.floor(Math.random() * pool.length)];
        const finalWinner = candidates.find(c => c.name === finalWinnerName);
        setWinner(finalWinner);
        setTickerName(finalWinner.name);
        setIsDrawing(false);
        setShowConfetti(true);
        playTicketSound('golden');

        // Turn off confetti after 8 seconds
        setTimeout(() => setShowConfetti(false), 8000);

        // Record winner to backend
        recordWinner(finalWinner);
      } else {
        // Cycle names
        const randomCandidate = candidates[Math.floor(Math.random() * candidates.length)];
        setTickerName(randomCandidate.name);

        // Decelerate speed
        const progress = elapsed / duration;
        speed = 40 + Math.pow(progress, 2.5) * 520;
        setTimeout(tick, speed);
      }
    };

    tick();
  };

  // Record winner to backend API
  const recordWinner = async (winningCandidate) => {
    try {
      const scope = isAdmin
        ? (!selectedHomeroom ? (selectedGrade ? `Grade ${selectedGrade}` : 'Whole School') : selectedHomeroom)
        : (selectedHomeroom || profile?.name || 'Class');

      const savedRecord = await api.fetch('/api/raffle/winners', {
        method: 'POST',
        body: JSON.stringify({
          winnerName: winningCandidate.name,
          winnerType: targetType,
          homeroom: winningCandidate.homeroom || selectedHomeroom || profile?.name || '',
          grade: winningCandidate.grade || selectedGrade || '',
          ticketCount: winningCandidate.count,
          scope
        })
      });

      setRecentlySavedWinner(savedRecord);
      setRaffleWinners(prev => [savedRecord, ...prev]);
      if (window.triggerRefresh) window.triggerRefresh();
      if (targetType === 'student') {
        showToast(`🎉 ${winningCandidate.name} won! Awarded +5 Responsible tickets & saved to Raffle History (4-week victory cooldown active).`);
      } else {
        showToast(`🎉 ${winningCandidate.name} won! Recorded to Raffle History (4-week victory cooldown active).`);
      }
    } catch (err) {
      console.error("Failed to record raffle winner:", err);
      showToast(err.message || "Warning: Could not save raffle winner to history.");
    }
  };

  // Undo / Delete a winner record
  const handleDeleteWinner = async (winnerId) => {
    if (!winnerId) return;
    setIsDeletingWinnerId(winnerId);
    try {
      await api.fetch(`/api/raffle/winners/${winnerId}`, {
        method: 'DELETE'
      });
      setRaffleWinners(prev => prev.filter(w => w.id !== winnerId));
      if (recentlySavedWinner?.id === winnerId) {
        setRecentlySavedWinner(null);
        setWinner(null);
      }
      if (window.triggerRefresh) window.triggerRefresh();
      showToast("Raffle record removed. Candidate is back in the active pool.");
    } catch (err) {
      console.error("Error deleting winner record:", err);
      showToast(err.message || "Failed to delete winner record.");
    } finally {
      setIsDeletingWinnerId(null);
    }
  };

  // Clear all raffle history (Admin only)
  const handleClearAllHistory = async () => {
    setIsClearingHistory(true);
    try {
      await api.fetch('/api/raffle/clear', {
        method: 'POST'
      });
      setRaffleWinners([]);
      setShowClearHistoryConfirm(false);
      showToast("All raffle history has been reset.");
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to clear raffle history.");
    } finally {
      setIsClearingHistory(false);
    }
  };

  // Export history to CSV
  const handleExportCSV = () => {
    if (!raffleWinners || raffleWinners.length === 0) {
      showToast("No raffle history to export.");
      return;
    }
    const headers = ['Date', 'Winner Name', 'Type', 'Homeroom', 'Grade', 'Tickets At Draw', 'Scope', 'Drawn By Email', 'Drawn By Name'];
    const rows = raffleWinners.map(w => [
      `"${new Date(w.timestamp).toLocaleString()}"`,
      `"${(w.winnerName || '').replace(/"/g, '""')}"`,
      `"${w.winnerType || 'student'}"`,
      `"${(w.homeroom || '').replace(/"/g, '""')}"`,
      `"${(w.grade || '').replace(/"/g, '""')}"`,
      w.ticketCount || 1,
      `"${(w.scope || '').replace(/"/g, '""')}"`,
      `"${(w.drawnByEmail || '').replace(/"/g, '""')}"`,
      `"${(w.drawnByName || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `rrd_raffle_winners_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Downloaded raffle winners history CSV!");
  };

  // Filtered history list
  const filteredHistory = useMemo(() => {
    return (raffleWinners || []).filter(w => {
      if (historyFilterType !== 'all' && (w.winnerType || 'student') !== historyFilterType) {
        return false;
      }
      if (historyFilterHomeroom && (w.homeroom || '').toLowerCase() !== historyFilterHomeroom.toLowerCase()) {
        return false;
      }
      if (historySearch.trim()) {
        const q = historySearch.toLowerCase();
        const nameMatch = (w.winnerName || '').toLowerCase().includes(q);
        const homeroomMatch = (w.homeroom || '').toLowerCase().includes(q);
        const drawnByMatch = (w.drawnByName || '').toLowerCase().includes(q) || (w.drawnByEmail || '').toLowerCase().includes(q);
        if (!nameMatch && !homeroomMatch && !drawnByMatch) return false;
      }
      return true;
    });
  }, [raffleWinners, historyFilterType, historyFilterHomeroom, historySearch]);

  // Calculate cooldown items for the 4-Week Cooldown tab
  const allActiveCooldowns = useMemo(() => {
    const now = Date.now();
    return (raffleWinners || []).filter(w => {
      const winTime = new Date(w.timestamp).getTime();
      return !isNaN(winTime) && (now - winTime) < FOUR_WEEKS_MS;
    }).map(w => {
      const winTime = new Date(w.timestamp).getTime();
      const elapsed = now - winTime;
      const daysLeft = Math.max(1, Math.ceil((FOUR_WEEKS_MS - elapsed) / (24 * 60 * 60 * 1000)));
      const eligibleDate = new Date(winTime + FOUR_WEEKS_MS);
      return {
        ...w,
        daysLeft,
        eligibleDate
      };
    }).sort((a, b) => a.daysLeft - b.daysLeft);
  }, [raffleWinners, FOUR_WEEKS_MS]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto relative pb-12">
      {showConfetti && <ConfettiEffect />}

      {/* Main Header Banner */}
      <div className="bg-white p-6 rounded-3xl border border-gray-155 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-950 font-display flex items-center gap-2">
              <Star className="w-7 h-7 sm:w-8 h-8 text-yellow-500 fill-current animate-spin-slow" />
              <span>Weekly Raffle Drum</span>
            </h1>
            {isAdmin ? (
              <span className="bg-amber-100 text-amber-900 border border-amber-300/60 px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                <Crown className="w-3.5 h-3.5 text-amber-600 fill-current" />
                School-Wide Admin Access
              </span>
            ) : (
              <span className="bg-emerald-100 text-emerald-900 border border-emerald-300/60 px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-emerald-600" />
                Class Drawing Mode ({selectedHomeroom || profile?.name})
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-1.5">
            {isAdmin
              ? "Run whole-school or classroom drawings with automatic winner logging and 4-week victory cooldowns."
              : "Run weekly raffle drawings for your homeroom students. Winners are recorded and removed from drawing for 4 weeks."}
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex bg-slate-100 p-1 rounded-2xl border border-slate-200 w-full md:w-auto self-stretch md:self-auto justify-between md:justify-start">
          <button
            onClick={() => setActiveTab('drum')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${activeTab === 'drum' ? 'bg-white text-navy-950 shadow-sm' : 'text-slate-600 hover:text-navy-950'}`}
          >
            <Sparkles className="w-4 h-4 text-yellow-500" />
            <span>Raffle Drum</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${activeTab === 'history' ? 'bg-white text-navy-950 shadow-sm' : 'text-slate-600 hover:text-navy-950'}`}
          >
            <History className="w-4 h-4 text-brand-600" />
            <span>Winner History</span>
            <span className="bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded-full text-[10px] font-black">
              {raffleWinners.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('cooldown')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${activeTab === 'cooldown' ? 'bg-white text-navy-950 shadow-sm' : 'text-slate-600 hover:text-navy-950'}`}
          >
            <Clock className="w-4 h-4 text-purple-600" />
            <span className="hidden sm:inline">4-Week </span>Cooldown
            {allActiveCooldowns.length > 0 && (
              <span className="bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded-full text-[10px] font-black">
                {allActiveCooldowns.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* --- TAB 1: RAFFLE DRUM & LIVE DRAW --- */}
      {activeTab === 'drum' && (
        <div className="space-y-6">
          {/* Target Type Selector for Admins / Role Lock Banner */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-2xl border border-gray-155 shadow-xs">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Drawing Category:</span>
              <div className="flex gap-2">
                <button
                  onClick={() => { setTargetType('student'); setWinner(null); }}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition ${targetType === 'student' ? 'bg-brand-700 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                >
                  Student Raffle
                </button>
                {isAdmin ? (
                  <button
                    onClick={() => { setTargetType('teacher'); setWinner(null); }}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition ${targetType === 'teacher' ? 'bg-brand-700 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                  >
                    Teacher Raffle
                  </button>
                ) : (
                  <button
                    disabled
                    title="Only administrators can run school-wide teacher raffles"
                    className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-slate-100 text-slate-400 opacity-60 cursor-not-allowed flex items-center gap-1"
                  >
                    <Lock className="w-3 h-3" />
                    Teacher Raffle (Admin Only)
                  </button>
                )}
              </div>
            </div>

            {/* Cooldown pill shortcut */}
            {cooldownExcluded.length > 0 && (
              <button
                onClick={() => setActiveTab('cooldown')}
                className="text-xs bg-purple-50 text-purple-800 border border-purple-200/80 hover:bg-purple-100 px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
                <span>{cooldownExcluded.length} student{cooldownExcluded.length === 1 ? '' : 's'} currently on 4-week victory cooldown</span>
              </button>
            )}
          </div>

          {/* Control Filters and Visual Drawer */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-6">
            {/* Filters Sidebar */}
            <div className="bg-white p-5 rounded-3xl border border-gray-155 shadow-sm space-y-4">
              <h3 className="font-display font-black text-navy-950 text-sm border-b pb-2 uppercase tracking-wider flex items-center justify-between">
                <span>Configure Drawing Pool</span>
                <Filter className="w-4 h-4 text-gray-400" />
              </h3>

              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1">Ticket Time Period</label>
                <select
                  value={timeRange}
                  onChange={e => { setTimeRange(e.target.value); setWinner(null); }}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-emerald-500 focus:border-emerald-500 outline-none bg-white font-medium"
                >
                  <option value="week">This Week (Last 7 Days)</option>
                  <option value="month">This Month (Last 30 Days)</option>
                  <option value="all">All Time</option>
                </select>
              </div>

              {targetType === 'student' && (
                <>
                  {isAdmin ? (
                    <div>
                      <label className="block text-xs font-bold text-gray-500 mb-1">Grade Level Filter</label>
                      <select
                        value={selectedGrade}
                        onChange={e => { setSelectedGrade(e.target.value); setWinner(null); }}
                        className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-emerald-500 focus:border-emerald-500 outline-none bg-white font-medium"
                      >
                        <option value="">All Grades (School-Wide)</option>
                        {grades.map(g => <option key={g} value={g}>{g}</option>)}
                      </select>
                    </div>
                  ) : null}

                  <div>
                    <label className="block text-xs font-bold text-gray-500 mb-1">
                      {isAdmin ? 'Homeroom Filter' : 'Your Class Homeroom'}
                    </label>
                    <select
                      value={selectedHomeroom}
                      onChange={e => { setSelectedHomeroom(e.target.value); setWinner(null); }}
                      className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-emerald-500 focus:border-emerald-500 outline-none bg-white font-medium"
                    >
                      {isAdmin ? (
                        <>
                          <option value="">All Homerooms (Whole School)</option>
                          {allHomeroomsList.map(h => <option key={h} value={h}>{h}</option>)}
                        </>
                      ) : (
                        allowedHomerooms.map(h => (
                          <option key={h} value={h}>{h} (My Class)</option>
                        ))
                      )}
                    </select>
                    {!isAdmin && (
                      <p className="text-[11px] text-gray-400 mt-1 flex items-center gap-1">
                        <Info className="w-3 h-3 text-emerald-600 shrink-0" />
                        Homeroom teachers can only draw for their class students.
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* Pool Statistics Card */}
              <div className="bg-slate-50 border border-slate-200/80 p-3.5 rounded-2xl text-xs space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 font-bold">Eligible Candidates:</span>
                  <span className="font-black text-navy-950 text-sm bg-white px-2 py-0.5 rounded-lg border border-slate-200">
                    {candidates.length}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 font-bold">Total Weighted Entries:</span>
                  <span className="font-black text-brand-700 text-sm bg-brand-50 px-2 py-0.5 rounded-lg border border-brand-200">
                    {totalTickets}
                  </span>
                </div>
                {cooldownExcluded.length > 0 && (
                  <div className="flex justify-between items-center text-purple-900 bg-purple-50 p-2 rounded-xl border border-purple-200/60 font-semibold">
                    <span>On 4-Week Cooldown:</span>
                    <span className="font-black text-purple-700">-{cooldownExcluded.length}</span>
                  </div>
                )}
                <p className="text-[10px] text-gray-400 italic pt-1 border-t border-slate-200/60">
                  Each student's chance of winning is proportional to tickets earned during this period.
                </p>
              </div>
            </div>

            {/* Visual Drawing Stage */}
            <div className="bg-gradient-to-br from-navy-900 via-navy-950 to-slate-950 p-6 rounded-3xl border border-navy-700 shadow-xl flex flex-col items-center justify-center min-h-[420px] relative overflow-hidden text-center text-white">
              {/* Decorative Background Rays */}
              <div className="absolute inset-0 opacity-15 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-yellow-300 via-emerald-400 to-transparent pointer-events-none"></div>

              {!isDrawing && !winner ? (
                <div className="space-y-6 z-10 max-w-md">
                  <div className="w-24 h-24 bg-navy-800/90 border-2 border-yellow-500 rounded-full flex items-center justify-center mx-auto text-yellow-500 shadow-lg shadow-yellow-500/20 animate-pulse">
                    <Ticket className="w-12 h-12" />
                  </div>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-black font-display text-white">Ready for Draw</h2>
                    <p className="text-xs sm:text-sm text-navy-200 mt-2">
                      {targetType === 'student'
                        ? (isAdmin && !selectedHomeroom
                          ? "Drawing across the entire school with 4-week cooldown protection."
                          : `Drawing for class: ${selectedHomeroom || profile?.name || 'Students'}`)
                        : "Drawing among teachers who awarded tickets."}
                    </p>
                  </div>
                  <button
                    onClick={handleDraw}
                    disabled={candidates.length === 0}
                    className="bg-yellow-500 hover:bg-yellow-400 disabled:opacity-40 disabled:hover:bg-yellow-500 text-navy-950 font-black px-8 py-3.5 rounded-2xl shadow-lg shadow-yellow-500/20 transition text-base transform hover:scale-105 active:scale-95 cursor-pointer disabled:cursor-not-allowed"
                  >
                    Start Raffle Draw
                  </button>
                  {candidates.length === 0 && (
                    <p className="text-xs text-yellow-400 font-semibold">
                      No candidates currently meet criteria in this pool.
                    </p>
                  )}
                </div>
              ) : isDrawing ? (
                <div className="space-y-6 z-10 w-full max-w-md">
                  <div className="text-yellow-400 uppercase tracking-widest text-xs font-black animate-pulse flex items-center justify-center gap-1.5">
                    <Sparkles className="w-4 h-4 animate-spin" />
                    <span>Rolling the Weighted Ticket Drum...</span>
                  </div>
                  <div className="h-32 flex items-center justify-center border-2 border-yellow-500/40 bg-navy-950/80 p-4 rounded-2xl shadow-2xl backdrop-blur-xs">
                    <div className={`font-black font-display tracking-tight text-yellow-300 animate-fade-in break-words [overflow-wrap:anywhere] [word-break:break-word] w-full text-center ${(tickerName || '').length > 22 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                      }`}>
                      {tickerName}
                    </div>
                  </div>
                  <p className="text-xs text-navy-300 italic">Selecting winner weighted by ticket volume...</p>
                </div>
              ) : (
                <div className="space-y-6 z-10 animate-fade-in max-w-lg w-full">
                  <div className="text-yellow-400 uppercase tracking-widest text-xs font-black flex items-center justify-center gap-1.5">
                    <Crown className="w-4 h-4 fill-current text-yellow-400" />
                    <span>Winner Drawn & Recorded! 🎉</span>
                  </div>

                  <div className="bg-yellow-500 text-navy-950 p-6 rounded-3xl shadow-2xl shadow-yellow-500/30 border-4 border-white inline-block w-full text-center">
                    <Crown className="w-14 h-14 mx-auto mb-2 text-navy-950 fill-current animate-bounce" />
                    <h2 className={`font-black font-display leading-tight tracking-tight break-words [overflow-wrap:anywhere] [word-break:break-word] ${(winner.name || '').length > 22 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                      }`}>
                      {winner.name}
                    </h2>
                    {winner.homeroom && (
                      <p className="text-sm font-extrabold text-navy-900 mt-1 uppercase tracking-wider">
                        {winner.homeroom} {winner.grade ? `· ${winner.grade}` : ''}
                      </p>
                    )}
                    <div className="bg-navy-900 text-white rounded-2xl px-4 py-2 mt-4 inline-block text-xs font-bold shadow-inner">
                      {winner.count} Tickets This Period · {Math.round((winner.count / Math.max(1, totalTickets + winner.count)) * 100)}% Win Chance
                    </div>

                    {targetType === 'student' && (
                      <div className="mt-3">
                        <span className="inline-flex items-center gap-1.5 bg-emerald-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-black shadow-sm border border-emerald-500">
                          🎟️ +5 Responsible Tickets Automatically Awarded!
                        </span>
                      </div>
                    )}

                    {/* Auto-saved notice */}
                    <div className="mt-4 pt-3 border-t border-navy-900/20 text-xs font-bold text-navy-900 flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-800" />
                      <span>Saved to Raffle History · Excluded from drawing for 4 weeks</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 justify-center mt-6">
                    <button
                      onClick={handleDraw}
                      disabled={candidates.length === 0}
                      className="bg-navy-800 hover:bg-navy-700 disabled:opacity-50 text-white font-bold px-6 py-2.5 rounded-xl border border-navy-700 transition text-sm flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Draw Another
                    </button>
                    {recentlySavedWinner && (
                      <button
                        onClick={() => handleDeleteWinner(recentlySavedWinner.id)}
                        disabled={isDeletingWinnerId === recentlySavedWinner.id}
                        className="bg-red-500/80 hover:bg-red-600 text-white font-bold px-4 py-2.5 rounded-xl transition text-sm flex items-center gap-1.5"
                        title="Undo this drawing in case of a test or mistake"
                      >
                        <Undo2 className="w-4 h-4" />
                        Undo Draw
                      </button>
                    )}
                    <button
                      onClick={() => { setWinner(null); setShowConfetti(false); }}
                      className="bg-white hover:bg-gray-100 text-navy-950 font-bold px-6 py-2.5 rounded-xl transition text-sm"
                    >
                      Reset Stage
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Candidate List Table */}
          <div className="bg-white rounded-3xl border border-gray-155 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b bg-gray-50 flex items-center justify-between">
              <div>
                <h3 className="font-display font-black text-navy-955 text-sm">
                  Active Candidates Pool ({candidates.length})
                </h3>
                <p className="text-xs text-gray-500">Candidates with active tickets (excluding recent winners)</p>
              </div>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                {totalTickets} Total Tickets
              </span>
            </div>
            <div className="max-h-[300px] overflow-y-auto">
              {candidates.length === 0 ? (
                <div className="p-8 text-center text-gray-500 italic">
                  No eligible candidates matching the current filters.
                </div>
              ) : (
                <table className="w-full text-left text-sm text-gray-600">
                  <thead className="bg-gray-50 text-[10px] font-bold uppercase text-gray-450 border-b sticky top-0">
                    <tr>
                      <th className="px-6 py-3">Candidate</th>
                      {targetType === 'student' && <th className="px-6 py-3">Homeroom / Grade</th>}
                      <th className="px-6 py-3 text-center">Tickets Earned</th>
                      <th className="px-6 py-3 text-right">Win Probability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {candidates.sort((a, b) => b.count - a.count).map(c => (
                      <tr key={c.name} className="hover:bg-slate-50 transition">
                        <td className="px-6 py-3 font-bold text-navy-955">{c.name}</td>
                        {targetType === 'student' && (
                          <td className="px-6 py-3 text-xs text-gray-500">{c.homeroom} · {c.grade}</td>
                        )}
                        <td className="px-6 py-3 text-center font-bold text-brand-700">{c.count}</td>
                        <td className="px-6 py-3 text-right font-medium text-gray-500">
                          {Math.round((c.count / totalTickets) * 100)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* --- TAB 2: RAFFLE WINNERS HISTORY --- */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-3xl border border-gray-155 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 className="font-display font-black text-navy-950 text-base flex items-center gap-2">
                  <History className="w-5 h-5 text-brand-700" />
                  <span>Raffle Winners History Log</span>
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">Chronological record of every raffle winner drawn in RRD Ticket Tracker.</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={handleExportCSV}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition border border-slate-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                {isAdmin && (
                  <button
                    onClick={() => setShowClearHistoryConfirm(true)}
                    className="bg-red-50 hover:bg-red-100 text-red-700 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition border border-red-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Reset History</span>
                  </button>
                )}
              </div>
            </div>

            {/* Search and Filters for History */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="Search winner or teacher..."
                  value={historySearch}
                  onChange={e => setHistorySearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-xl text-xs outline-none focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>

              <div>
                <select
                  value={historyFilterType}
                  onChange={e => setHistoryFilterType(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium"
                >
                  <option value="all">All Winner Types</option>
                  <option value="student">Student Winners</option>
                  <option value="teacher">Teacher Winners</option>
                </select>
              </div>

              <div>
                <select
                  value={historyFilterHomeroom}
                  onChange={e => setHistoryFilterHomeroom(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium"
                >
                  <option value="">All Homerooms</option>
                  {allHomeroomsList.map(h => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* History Table */}
          <div className="bg-white rounded-3xl border border-gray-155 shadow-sm overflow-hidden">
            <div className="max-h-[500px] overflow-y-auto">
              {filteredHistory.length === 0 ? (
                <div className="p-12 text-center text-gray-500 italic">
                  No raffle history matches the selected filters.
                </div>
              ) : (
                <table className="w-full text-left text-sm text-gray-600">
                  <thead className="bg-gray-50 text-[10px] font-bold uppercase text-gray-450 border-b sticky top-0 z-10">
                    <tr>
                      <th className="px-6 py-3">Winner</th>
                      <th className="px-6 py-3">Type</th>
                      <th className="px-6 py-3">Homeroom / Grade</th>
                      <th className="px-6 py-3 text-center">Tickets</th>
                      <th className="px-6 py-3">Drawn By / Scope</th>
                      <th className="px-6 py-3">Date Drawn</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredHistory.map(w => {
                      const canDelete = isAdmin || (w.drawnByEmail || '').toLowerCase() === (profile?.email || '').toLowerCase();
                      const isRecentCooldown = (Date.now() - new Date(w.timestamp).getTime()) < FOUR_WEEKS_MS;

                      return (
                        <tr key={w.id || w.timestamp} className="hover:bg-slate-50 transition">
                          <td className="px-6 py-3 font-bold text-navy-955 flex items-center gap-2">
                            <Crown className="w-4 h-4 text-yellow-500 fill-current shrink-0" />
                            <span>{w.winnerName}</span>
                            {isRecentCooldown && (
                              <span className="bg-purple-100 text-purple-800 text-[10px] font-bold px-1.5 py-0.5 rounded-md" title="On 4-week cooldown">
                                Cooldown
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-3 text-xs">
                            <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] uppercase ${w.winnerType === 'teacher' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'}`}>
                              {w.winnerType || 'student'}
                            </span>
                          </td>
                          <td className="px-6 py-3 text-xs text-gray-600">
                            {w.homeroom ? `${w.homeroom}` : '—'} {w.grade ? `(${w.grade})` : ''}
                          </td>
                          <td className="px-6 py-3 text-center font-bold text-brand-700">
                            {w.ticketCount || 1}
                          </td>
                          <td className="px-6 py-3 text-xs text-gray-500">
                            <div><span className="font-semibold text-navy-900">{w.drawnByName || 'Admin'}</span></div>
                            <div className="text-[10px] text-gray-400">Scope: {w.scope || 'School'}</div>
                          </td>
                          <td className="px-6 py-3 text-xs text-gray-500">
                            {new Date(w.timestamp).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit'
                            })}
                          </td>
                          <td className="px-6 py-3 text-right">
                            {canDelete ? (
                              <button
                                onClick={() => handleDeleteWinner(w.id)}
                                disabled={isDeletingWinnerId === w.id}
                                className="text-gray-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 transition"
                                title="Delete this winner record"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ) : (
                              <span className="text-gray-300 text-xs">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* --- TAB 3: 4-WEEK COOLDOWN LIST --- */}
      {activeTab === 'cooldown' && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-3xl border border-gray-155 shadow-sm space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-800 flex items-center justify-center font-black">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-black text-navy-950 text-base">
                  4-Week Victory Cooldown System
                </h3>
                <p className="text-xs text-gray-500">
                  Winners are temporarily removed from the drawing drum for 28 days to give other students an equitable opportunity to win.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-gray-155 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b bg-gray-50 flex items-center justify-between">
              <h3 className="font-display font-black text-navy-955 text-sm">
                Students & Teachers Currently Ineligible ({allActiveCooldowns.length})
              </h3>
              <span className="text-xs text-gray-500">28-day window active</span>
            </div>

            <div className="max-h-[500px] overflow-y-auto">
              {allActiveCooldowns.length === 0 ? (
                <div className="p-12 text-center text-gray-500 italic space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto opacity-70" />
                  <p className="font-bold text-navy-950 text-base">All students are currently eligible!</p>
                  <p className="text-xs text-gray-400 max-w-sm mx-auto">There are no active 4-week victory cooldowns in effect. Every student with tickets can enter the next draw.</p>
                </div>
              ) : (
                <table className="w-full text-left text-sm text-gray-600">
                  <thead className="bg-gray-50 text-[10px] font-bold uppercase text-gray-450 border-b sticky top-0 z-10">
                    <tr>
                      <th className="px-6 py-3">Winner Name</th>
                      <th className="px-6 py-3">Type</th>
                      <th className="px-6 py-3">Homeroom / Grade</th>
                      <th className="px-6 py-3">Won On</th>
                      <th className="px-6 py-3">Days Remaining</th>
                      <th className="px-6 py-3 text-right">Eligible Again On</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {allActiveCooldowns.map(c => (
                      <tr key={c.id || c.timestamp} className="hover:bg-slate-50 transition">
                        <td className="px-6 py-3 font-bold text-navy-955 flex items-center gap-2">
                          <Clock className="w-4 h-4 text-purple-600 shrink-0" />
                          <span>{c.winnerName}</span>
                        </td>
                        <td className="px-6 py-3 text-xs">
                          <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] uppercase ${c.winnerType === 'teacher' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'}`}>
                            {c.winnerType || 'student'}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-xs text-gray-600">
                          {c.homeroom || '—'} {c.grade ? `(${c.grade})` : ''}
                        </td>
                        <td className="px-6 py-3 text-xs text-gray-500">
                          {new Date(c.timestamp).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric'
                          })}
                        </td>
                        <td className="px-6 py-3 text-xs">
                          <span className="bg-purple-100 text-purple-900 px-2.5 py-1 rounded-full font-extrabold text-xs inline-flex items-center gap-1">
                            <span>{c.daysLeft} day{c.daysLeft === 1 ? '' : 's'} left</span>
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right text-xs font-bold text-emerald-700">
                          {c.eligibleDate.toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric'
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Admin Clear History Confirmation Modal */}
      {showClearHistoryConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-gray-155 space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h3 className="text-lg font-black text-navy-950">Reset All Raffle History?</h3>
              <p className="text-xs text-gray-500 mt-1.5">
                This will permanently delete all past raffle winner records and reset all 4-week victory cooldowns across the school.
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setShowClearHistoryConfirm(false)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-gray-300 font-bold text-gray-700 hover:bg-gray-50 text-sm transition"
              >
                Cancel
              </button>
              <button
                onClick={handleClearAllHistory}
                disabled={isClearingHistory}
                className="flex-1 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition shadow-sm disabled:opacity-50"
              >
                {isClearingHistory ? 'Clearing...' : 'Confirm Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Confetti Particles Visual Element ---
const ConfettiEffect = () => {
  const colors = ['bg-red-500', 'bg-blue-500', 'bg-yellow-500', 'bg-green-500', 'bg-pink-500', 'bg-purple-500'];
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-50">
      {[...Array(80)].map((_, i) => {
        const left = Math.random() * 100;
        const delay = Math.random() * 3;
        const duration = 2 + Math.random() * 2;
        const size = 5 + Math.random() * 8;
        const color = colors[Math.floor(Math.random() * colors.length)];
        return (
          <div
            key={i}
            className={`absolute rounded-xs animate-confetti ${color}`}
            style={{
              left: `${left}%`,
              top: `-20px`,
              width: `${size}px`,
              height: `${size}px`,
              animationDelay: `${delay}s`,
              animationDuration: `${duration}s`
            }}
          />
        );
      })}
    </div>
  );
};

// --- Average Spendable Tickets Breakdown Modal ---
function SpendableTicketsBreakdownModal({ isOpen, onClose, students = [], balances = {}, tickets = [] }) {
  const [activeTab, setActiveTab] = useState('classroom'); // 'classroom' | 'grade' | 'students'
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('all');
  const [sortBy, setSortBy] = useState('highestAvg'); // 'highestAvg' | 'lowestAvg' | 'mostStudents' | 'name'
  const [dataLimit, setDataLimit] = useState('10'); // '5' | '10' | '25' | '50' | 'all'

  if (!isOpen) return null;

  const getSpendable = (name) => Math.max(0, (balances[name]?.earned || 0) - (balances[name]?.spent || 0));
  const getEarned = (name) => (balances[name]?.earned || 0);
  const getSpent = (name) => (balances[name]?.spent || 0);

  const totalStudents = students.length;
  const totalSpendableSchool = students.reduce((sum, s) => sum + getSpendable(s.name), 0);
  const totalEarnedSchool = students.reduce((sum, s) => sum + getEarned(s.name), 0);
  const totalSpentSchool = students.reduce((sum, s) => sum + getSpent(s.name), 0);
  const schoolAvg = totalStudents > 0 ? (totalSpendableSchool / totalStudents) : 0;

  // Grade list
  const allGrades = [...new Set(students.map(s => s.grade || 'N/A').filter(Boolean))].sort();

  // Grade Level Metrics
  const gradeMetrics = allGrades.map(g => {
    const gStudents = students.filter(s => (s.grade || 'N/A') === g);
    const count = gStudents.length;
    const spendable = gStudents.reduce((sum, s) => sum + getSpendable(s.name), 0);
    const earned = gStudents.reduce((sum, s) => sum + getEarned(s.name), 0);
    const spent = gStudents.reduce((sum, s) => sum + getSpent(s.name), 0);
    const avg = count > 0 ? (spendable / count) : 0;
    return {
      grade: g,
      studentCount: count,
      totalSpendable: spendable,
      totalEarned: earned,
      totalSpent: spent,
      avgSpendable: avg
    };
  });

  // Classroom Metrics
  const allHomerooms = [...new Set(students.map(s => s.homeroom || 'Unassigned').filter(Boolean))].sort();
  const classroomMetrics = allHomerooms.map(h => {
    const cStudents = students.filter(s => (s.homeroom || 'Unassigned') === h);
    const count = cStudents.length;
    const gradesInClass = [...new Set(cStudents.map(s => s.grade).filter(Boolean))].join(', ') || 'N/A';
    const spendable = cStudents.reduce((sum, s) => sum + getSpendable(s.name), 0);
    const earned = cStudents.reduce((sum, s) => sum + getEarned(s.name), 0);
    const spent = cStudents.reduce((sum, s) => sum + getSpent(s.name), 0);
    const avg = count > 0 ? (spendable / count) : 0;
    return {
      homeroom: h,
      grades: gradesInClass,
      studentCount: count,
      totalSpendable: spendable,
      totalEarned: earned,
      totalSpent: spent,
      avgSpendable: avg
    };
  });

  // Student Metrics
  const studentMetrics = students.map(s => {
    const spendable = getSpendable(s.name);
    const earned = getEarned(s.name);
    const spent = getSpent(s.name);
    return {
      id: s.id,
      name: s.name,
      homeroom: s.homeroom || 'Unassigned',
      grade: s.grade || 'N/A',
      spendable,
      earned,
      spent,
      avgSpendable: spendable
    };
  });

  // Filter & Sort
  let list = [];
  if (activeTab === 'classroom') list = [...classroomMetrics];
  else if (activeTab === 'grade') list = [...gradeMetrics];
  else list = [...studentMetrics];

  if (searchTerm.trim()) {
    const q = searchTerm.trim().toLowerCase();
    list = list.filter(item => {
      if (activeTab === 'classroom') {
        return item.homeroom.toLowerCase().includes(q) || item.grades.toLowerCase().includes(q);
      } else if (activeTab === 'grade') {
        return item.grade.toLowerCase().includes(q);
      } else {
        return item.name.toLowerCase().includes(q) || item.homeroom.toLowerCase().includes(q) || item.grade.toLowerCase().includes(q) || String(item.id).includes(q);
      }
    });
  }

  if (selectedGrade !== 'all') {
    list = list.filter(item => {
      if (activeTab === 'classroom') return item.grades.includes(selectedGrade);
      if (activeTab === 'grade') return item.grade === selectedGrade;
      return item.grade === selectedGrade;
    });
  }

  list.sort((a, b) => {
    if (sortBy === 'highestAvg') return b.avgSpendable - a.avgSpendable;
    if (sortBy === 'lowestAvg') return a.avgSpendable - b.avgSpendable;
    if (sortBy === 'mostStudents') return (b.studentCount || 0) - (a.studentCount || 0);
    if (sortBy === 'name') {
      const nameA = a.homeroom || a.grade || a.name;
      const nameB = b.homeroom || b.grade || b.name;
      return nameA.localeCompare(nameB);
    }
    return 0;
  });

  const totalBeforeLimit = list.length;
  const limitedItems = dataLimit === 'all' ? list : list.slice(0, Number(dataLimit));
  const maxAvg = Math.max(1, ...limitedItems.map(i => i.avgSpendable));

  const handleExportCSV = () => {
    let csv = '';
    if (activeTab === 'classroom') {
      csv = 'Classroom,Grade(s),Students,Avg Spendable Tickets,Total Spendable,Total Lifetime Earned,Total Spent\n';
      limitedItems.forEach(c => {
        csv += `"${c.homeroom}","${c.grades}",${c.studentCount},${c.avgSpendable.toFixed(2)},${c.totalSpendable},${c.totalEarned},${c.totalSpent}\n`;
      });
    } else if (activeTab === 'grade') {
      csv = 'Grade Level,Students,Avg Spendable Tickets,Total Spendable,Total Lifetime Earned,Total Spent\n';
      limitedItems.forEach(g => {
        csv += `"${g.grade}",${g.studentCount},${g.avgSpendable.toFixed(2)},${g.totalSpendable},${g.totalEarned},${g.totalSpent}\n`;
      });
    } else {
      csv = 'Student ID,Student Name,Homeroom,Grade,Spendable Balance,Lifetime Earned,Total Spent\n';
      limitedItems.forEach(s => {
        csv += `"${s.id}","${s.name}","${s.homeroom}","${s.grade}",${s.spendable},${s.earned},${s.spent}\n`;
      });
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Spendable_Tickets_${activeTab}_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl p-6 max-w-4xl w-full border border-gray-155 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-2xl">
              <Ticket className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black font-display text-navy-955">Average Spendable Tickets Breakdown</h2>
              <p className="text-xs text-gray-500">Compare average spendable wallet balances across classrooms, grade levels, and individual students.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold px-3 py-2 rounded-xl text-xs transition border border-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-700 p-1.5 rounded-lg hover:bg-gray-100 transition" aria-label="Close modal">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* KPI Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50/50 p-3.5 rounded-2xl border border-emerald-200/70">
          <div className="text-center sm:text-left sm:pl-2">
            <div className="text-[10px] font-extrabold uppercase text-emerald-700 tracking-wider">School-Wide Average</div>
            <div className="text-2xl font-black text-emerald-950">{schoolAvg.toFixed(1)} <span className="text-xs font-normal text-emerald-800">tickets/student</span></div>
          </div>
          <div className="text-center">
            <div className="text-[10px] font-extrabold uppercase text-teal-700 tracking-wider">Total Spendable Tickets</div>
            <div className="text-2xl font-black text-teal-950">{totalSpendableSchool} <span className="text-xs font-normal text-teal-800">in circulation</span></div>
          </div>
          <div className="text-center sm:text-right sm:pr-2">
            <div className="text-[10px] font-extrabold uppercase text-navy-700 tracking-wider">Total Students in School</div>
            <div className="text-2xl font-black text-navy-950">{totalStudents} <span className="text-xs font-normal text-navy-800">enrolled</span></div>
          </div>
        </div>

        {/* Tab Switcher & Filters */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
            <div className="flex bg-gray-100 p-1 rounded-xl gap-1">
              <button
                onClick={() => setActiveTab('classroom')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${activeTab === 'classroom' ? 'bg-white shadow-xs text-navy-950' : 'text-gray-500 hover:text-gray-900'}`}
              >
                By Classroom ({allHomerooms.length})
              </button>
              <button
                onClick={() => setActiveTab('grade')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${activeTab === 'grade' ? 'bg-white shadow-xs text-navy-950' : 'text-gray-500 hover:text-gray-900'}`}
              >
                By Grade Level ({allGrades.length})
              </button>
              <button
                onClick={() => setActiveTab('students')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${activeTab === 'students' ? 'bg-white shadow-xs text-navy-950' : 'text-gray-500 hover:text-gray-900'}`}
              >
                Individual Students ({students.length})
              </button>
            </div>

            {/* Data Points Shown Limit Control */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-xl">
              <span className="text-[11px] font-bold text-slate-500">Show:</span>
              {['5', '10', '25', '50', 'all'].map(lim => (
                <button
                  key={lim}
                  onClick={() => setDataLimit(lim)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-black transition cursor-pointer ${dataLimit === lim ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'}`}
                >
                  {lim === 'all' ? 'All' : lim}
                </button>
              ))}
            </div>
          </div>

          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder={activeTab === 'classroom' ? 'Search classroom or teacher...' : activeTab === 'grade' ? 'Search grade...' : 'Search student or ID...'}
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 border border-gray-300 rounded-xl text-xs outline-none focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>

            <div>
              <select
                value={selectedGrade}
                onChange={e => setSelectedGrade(e.target.value)}
                className="w-full p-1.5 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium"
              >
                <option value="all">All Grades</option>
                {allGrades.map(g => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>

            <div>
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value)}
                className="w-full p-1.5 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium"
              >
                <option value="highestAvg">Sort: Highest Average First</option>
                <option value="lowestAvg">Sort: Lowest Average First</option>
                {activeTab !== 'students' && <option value="mostStudents">Sort: Most Students First</option>}
                <option value="name">Sort: Alphabetical (A-Z)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Results List / Table */}
        <div className="overflow-y-auto flex-1 pr-1">
          {limitedItems.length === 0 ? (
            <div className="p-8 text-center text-gray-500 italic">No matching records found for the current filters.</div>
          ) : (
            <table className="w-full text-left text-xs text-gray-600">
              <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500 border-b sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2 w-10 text-center">#</th>
                  <th className="px-3 py-2">{activeTab === 'classroom' ? 'Classroom / Homeroom' : activeTab === 'grade' ? 'Grade Level' : 'Student Name'}</th>
                  <th className="px-3 py-2 text-right">Avg Spendable</th>
                  <th className="px-3 py-2 w-1/3">Comparison to Max</th>
                  {activeTab !== 'students' && <th className="px-3 py-2 text-center">Students</th>}
                  <th className="px-3 py-2 text-right">Total Spendable</th>
                  <th className="px-3 py-2 text-right">Earned / Spent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {limitedItems.map((item, idx) => {
                  const avgVal = item.avgSpendable || 0;
                  const ratio = (avgVal / maxAvg) * 100;
                  const isAboveSchoolAvg = avgVal >= schoolAvg;

                  return (
                    <tr key={item.homeroom || item.grade || item.id || idx} className="hover:bg-slate-50/80 transition">
                      <td className="px-3 py-2.5 text-center font-bold text-gray-400">{idx + 1}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-extrabold text-navy-950 text-xs">{item.homeroom || item.grade || item.name}</div>
                        {activeTab === 'classroom' && <div className="text-[10px] text-gray-400">{item.grades}</div>}
                        {activeTab === 'students' && <div className="text-[10px] text-gray-400">{item.homeroom} · {item.grade} (ID: {item.id})</div>}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md font-black text-xs ${isAboveSchoolAvg ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                          {avgVal.toFixed(1)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${isAboveSchoolAvg ? 'bg-gradient-to-r from-emerald-500 to-teal-400' : 'bg-gradient-to-r from-amber-400 to-amber-500'}`}
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                      </td>
                      {activeTab !== 'students' && (
                        <td className="px-3 py-2.5 text-center font-bold text-gray-700">{item.studentCount}</td>
                      )}
                      <td className="px-3 py-2.5 text-right font-black text-emerald-700">{item.totalSpendable || item.spendable}</td>
                      <td className="px-3 py-2.5 text-right text-[10px] text-gray-500">
                        <span className="text-green-700 font-bold">+{item.totalEarned || item.earned}</span> / <span className="text-red-600 font-bold">-{item.totalSpent || item.spent}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer info */}
        <div className="flex justify-between items-center text-[11px] text-gray-500 border-t pt-2">
          <span>Showing {limitedItems.length} of {totalBeforeLimit} {activeTab === 'classroom' ? 'classrooms' : activeTab === 'grade' ? 'grade levels' : 'students'}</span>
          <button onClick={onClose} className="px-4 py-2 border rounded-xl text-xs font-bold text-gray-700 bg-gray-50 hover:bg-gray-100 transition cursor-pointer">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Full Top Students Leaderboard Modal ---
function TopStudentsLeaderboardModal({ isOpen, onClose, students = [], balances = {}, tickets = [] }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [homeroomFilter, setHomeroomFilter] = useState('all');
  const [sortBy, setSortBy] = useState('earned'); // 'earned' | 'spendable' | 'spent' | 'name'
  const [dataLimit, setDataLimit] = useState('25'); // '10' | '25' | '50' | '100' | 'all'

  if (!isOpen) return null;

  const allGrades = [...new Set(students.map(s => s.grade).filter(Boolean))].sort();
  const allHomerooms = [...new Set(students.map(s => s.homeroom).filter(Boolean))].sort();

  let list = students.map(s => {
    const b = balances[s.name] || { earned: 0, spent: 0, Respectful: 0, Responsible: 0, Determined: 0 };
    const earned = b.earned || 0;
    const spent = b.spent || 0;
    const spendable = Math.max(0, earned - spent);
    return {
      ...s,
      earned,
      spent,
      spendable,
      Respectful: b.Respectful || 0,
      Responsible: b.Responsible || 0,
      Determined: b.Determined || 0
    };
  });

  if (searchTerm.trim()) {
    const q = searchTerm.trim().toLowerCase();
    list = list.filter(s => (s.name || '').toLowerCase().includes(q) || (s.homeroom || '').toLowerCase().includes(q) || (s.id || '').toLowerCase().includes(q));
  }
  if (gradeFilter !== 'all') {
    list = list.filter(s => s.grade === gradeFilter);
  }
  if (homeroomFilter !== 'all') {
    list = list.filter(s => s.homeroom === homeroomFilter);
  }

  list.sort((a, b) => {
    if (sortBy === 'earned') return b.earned - a.earned;
    if (sortBy === 'spendable') return b.spendable - a.spendable;
    if (sortBy === 'spent') return b.spent - a.spent;
    if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
    return 0;
  });

  const totalCount = list.length;
  const limited = dataLimit === 'all' ? list : list.slice(0, Number(dataLimit));
  const maxScore = Math.max(1, ...limited.map(s => (sortBy === 'spendable' ? s.spendable : s.earned)));

  const handleExportCSV = () => {
    let csv = 'Rank,Student ID,Student Name,Homeroom,Grade,Lifetime Earned,Spendable Balance,Total Spent,Respectful,Responsible,Determined\n';
    limited.forEach((s, i) => {
      csv += `${i + 1},"${s.id}","${s.name}","${s.homeroom}","${s.grade}",${s.earned},${s.spendable},${s.spent},${s.Respectful},${s.Responsible},${s.Determined}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Student_Leaderboard_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl p-6 max-w-4xl w-full border border-gray-155 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-yellow-100 text-yellow-800 rounded-2xl">
              <Crown className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black font-display text-navy-955">Student Ticket Leaderboard</h2>
              <p className="text-xs text-gray-500">Comprehensive student ticket standings, spendable wallet balances, and PBIS core value breakdowns.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold px-3 py-2 rounded-xl text-xs transition border border-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-700 p-1.5 rounded-lg hover:bg-gray-100 transition" aria-label="Close modal">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter controls */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search student or ID..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 border border-gray-300 rounded-xl text-xs outline-none focus:ring-emerald-500 focus:border-emerald-500"
            />
          </div>

          <div>
            <select
              value={gradeFilter}
              onChange={e => setGradeFilter(e.target.value)}
              className="w-full p-1.5 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium"
            >
              <option value="all">All Grades</option>
              {allGrades.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={homeroomFilter}
              onChange={e => setHomeroomFilter(e.target.value)}
              className="w-full p-1.5 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium"
            >
              <option value="all">All Homerooms</option>
              {allHomerooms.map(h => (
                <option key={h} value={h}>{h}</option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              className="w-full p-1.5 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium"
            >
              <option value="earned">Sort: Most Lifetime Tickets</option>
              <option value="spendable">Sort: Highest Spendable Balance</option>
              <option value="spent">Sort: Most Tickets Spent</option>
              <option value="name">Sort: Alphabetical (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Data points limit selector */}
        <div className="flex items-center justify-between text-xs border-b pb-2">
          <span className="text-gray-500">Showing <strong>{limited.length}</strong> of {totalCount} students</span>
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-xl">
            <span className="text-[11px] font-bold text-slate-500">Data Points:</span>
            {['10', '25', '50', '100', 'all'].map(lim => (
              <button
                key={lim}
                onClick={() => setDataLimit(lim)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-black transition cursor-pointer ${dataLimit === lim ? 'bg-amber-500 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'}`}
              >
                {lim === 'all' ? 'All' : lim}
              </button>
            ))}
          </div>
        </div>

        {/* Leaderboard Table */}
        <div className="overflow-y-auto flex-1 pr-1">
          {limited.length === 0 ? (
            <div className="p-8 text-center text-gray-500 italic">No matching students found for the selected filters.</div>
          ) : (
            <table className="w-full text-left text-xs text-gray-600">
              <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500 border-b sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2 w-12 text-center">Rank</th>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Homeroom / Grade</th>
                  <th className="px-3 py-2 text-right">Lifetime Earned</th>
                  <th className="px-3 py-2 text-right">Spendable Balance</th>
                  <th className="px-3 py-2 text-right">Spent</th>
                  <th className="px-3 py-2 text-center">Pillars (R / R / D)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {limited.map((s, idx) => {
                  const score = sortBy === 'spendable' ? s.spendable : s.earned;
                  const ratio = (score / maxScore) * 100;

                  return (
                    <tr key={s.id || s.name} className="hover:bg-slate-50/80 transition">
                      <td className="px-3 py-2.5 text-center font-extrabold">
                        {idx === 0 ? <span className="text-yellow-600 font-black">🥇 1</span> : idx === 1 ? <span className="text-gray-500 font-black">🥈 2</span> : idx === 2 ? <span className="text-amber-700 font-black">🥉 3</span> : <span className="text-gray-400">{idx + 1}</span>}
                      </td>
                      <td className="px-3 py-2.5 font-extrabold text-navy-950">
                        {s.name}
                        <span className="text-[10px] text-gray-400 block font-normal">ID: {s.id}</span>
                      </td>
                      <td className="px-3 py-2.5 text-gray-600">
                        {s.homeroom} <span className="text-gray-400">({s.grade})</span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-black text-green-700 text-sm">
                        {s.earned}
                      </td>
                      <td className="px-3 py-2.5 text-right font-black text-emerald-600 text-sm">
                        {s.spendable}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-red-600">
                        {s.spent}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="text-[10px] font-bold">
                          <span className="text-blue-600">{s.Respectful}</span> / <span className="text-amber-600">{s.Responsible}</span> / <span className="text-purple-600">{s.Determined}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t pt-2">
          <button onClick={onClose} className="px-4 py-2 border rounded-xl text-xs font-bold text-gray-700 bg-gray-50 hover:bg-gray-100 transition cursor-pointer">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Admin Spending Report Component (School, Grade Level, and Teacher) ---
function AdminSpendingReport({ spending = [], students = [], profiles = [], goldenTickets = [], goldenSpending = [], showToast, isModal = false, onClose = () => { } }) {
  const [activeSection, setActiveSection] = useState('grades'); // 'grades' | 'homerooms' | 'teachers' | 'transactions' | 'golden'
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | '7days' | '30days' | '90days'
  const [gradeFilter, setGradeFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [txPage, setTxPage] = useState(0);
  const TX_PAGE_SIZE = 25;

  const allGrades = useMemo(() => {
    return [...new Set(students.map(s => s.grade || 'Unassigned').filter(Boolean))].sort();
  }, [students]);

  const allHomerooms = useMemo(() => {
    return [...new Set(students.map(s => s.homeroom || 'Unassigned').filter(Boolean))].sort();
  }, [students]);

  // Golden tickets breakdown by classroom
  const goldenClassReport = useMemo(() => {
    const classSet = new Set(allHomerooms);
    goldenTickets.forEach(g => { if (g.className) classSet.add(g.className); });
    (goldenSpending || []).forEach(s => { if (s.className) classSet.add(s.className); });

    const classesArray = Array.from(classSet).sort();

    return classesArray.map(cls => {
      const clsStudents = students.filter(s => (s.homeroom || 'Unassigned') === cls);
      const gradesInClass = [...new Set(clsStudents.map(s => s.grade).filter(Boolean))].join(', ') || 'N/A';
      const earned = goldenTickets.filter(g => g.className === cls).length;
      const spendingList = (goldenSpending || []).filter(s => s.className === cls);
      const spent = spendingList.reduce((sum, s) => sum + Number(s.amount || 0), 0);
      const balance = Math.max(0, earned - spent);

      const itemMap = {};
      spendingList.forEach(s => {
        const it = s.item || 'Reward';
        itemMap[it] = (itemMap[it] || 0) + Number(s.amount || 0);
      });
      const topItemEntry = Object.entries(itemMap).sort((a, b) => b[1] - a[1])[0];

      return {
        className: cls,
        grade: gradesInClass,
        totalStudents: clsStudents.length,
        earned,
        spent,
        balance,
        transactions: spendingList.length,
        topReward: topItemEntry ? `${topItemEntry[0]} (${topItemEntry[1]} tickets)` : 'None'
      };
    }).sort((a, b) => b.balance - a.balance || b.earned - a.earned || a.className.localeCompare(b.className));
  }, [allHomerooms, students, goldenTickets, goldenSpending]);

  // Golden tickets breakdown aggregated by grade level
  const goldenGradeReport = useMemo(() => {
    const classToGrade = new Map();
    const classGradeCounts = new Map();
    students.forEach(s => {
      const cls = s.homeroom || 'Unassigned';
      const gr = s.grade || 'Unassigned';
      if (!classGradeCounts.has(cls)) classGradeCounts.set(cls, {});
      const counts = classGradeCounts.get(cls);
      counts[gr] = (counts[gr] || 0) + 1;
    });
    classGradeCounts.forEach((counts, cls) => {
      const topGrade = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Unassigned';
      classToGrade.set(cls, topGrade);
    });

    const gradeMap = new Map();
    allGrades.forEach(g => {
      gradeMap.set(g, { grade: g, classCount: 0, earned: 0, spent: 0, balance: 0, transactions: 0 });
    });

    goldenClassReport.forEach(c => {
      const assignedGrade = classToGrade.get(c.className) || 'Clubs / Unassigned';
      if (!gradeMap.has(assignedGrade)) {
        if (c.earned === 0 && c.spent === 0) return;
        gradeMap.set(assignedGrade, { grade: assignedGrade, classCount: 0, earned: 0, spent: 0, balance: 0, transactions: 0 });
      }
      const entry = gradeMap.get(assignedGrade);
      entry.classCount += 1;
      entry.earned += c.earned;
      entry.spent += c.spent;
      entry.balance += c.balance;
      entry.transactions += c.transactions;
    });

    return Array.from(gradeMap.values()).sort((a, b) => b.balance - a.balance || a.grade.localeCompare(b.grade));
  }, [allGrades, students, goldenClassReport]);

  const goldenSummary = useMemo(() => {
    const totalEarned = goldenTickets.length;
    const totalSpent = (goldenSpending || []).reduce((sum, s) => sum + Number(s.amount || 0), 0);
    const totalBalance = Math.max(0, totalEarned - totalSpent);
    const classesWithTickets = goldenClassReport.filter(c => c.earned > 0).length;
    const totalRedemptions = (goldenSpending || []).length;

    const itemMap = {};
    (goldenSpending || []).forEach(s => {
      const it = s.item || 'Reward';
      itemMap[it] = (itemMap[it] || 0) + Number(s.amount || 0);
    });
    const topReward = Object.entries(itemMap).sort((a, b) => b[1] - a[1])[0];

    return {
      totalEarned,
      totalSpent,
      totalBalance,
      classesWithTickets,
      totalRedemptions,
      topReward: topReward ? `${topReward[0]} (${topReward[1]} tickets)` : 'None'
    };
  }, [goldenTickets, goldenSpending, goldenClassReport]);

  const filteredGoldenTransactions = useMemo(() => {
    return (goldenSpending || []).map(s => {
      const d = s.timestamp ? new Date(s.timestamp) : null;
      return {
        ...s,
        timestampMs: d && !isNaN(d.getTime()) ? d.getTime() : 0,
        amount: Number(s.amount || 0)
      };
    }).sort((a, b) => b.timestampMs - a.timestampMs);
  }, [goldenSpending]);

  const studentMap = useMemo(() => {
    const map = new Map();
    students.forEach(s => {
      if (s.name) map.set(s.name.trim().toLowerCase(), s);
    });
    return map;
  }, [students]);

  // Enrich and filter transactions
  const filteredTransactions = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    return spending.map(s => {
      const student = studentMap.get((s.recipient || '').trim().toLowerCase());
      const ts = s.timestamp ? new Date(s.timestamp).getTime() : 0;
      return {
        ...s,
        studentId: student?.id || '',
        grade: student?.grade || 'Unassigned',
        homeroom: student?.homeroom || 'Unassigned',
        amount: Number(s.amount || 0),
        timestampMs: ts,
        teacherName: s.teacherName || 'Staff Member',
        teacherEmail: s.teacherEmail || '',
        item: s.item || 'Reward Item'
      };
    }).filter(t => {
      // Date range filter
      if (dateFilter === 'today') {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        if (t.timestampMs < todayStart.getTime()) return false;
      } else if (dateFilter === '7days') {
        if (now - t.timestampMs > 7 * dayMs) return false;
      } else if (dateFilter === '30days') {
        if (now - t.timestampMs > 30 * dayMs) return false;
      } else if (dateFilter === '90days') {
        if (now - t.timestampMs > 90 * dayMs) return false;
      }

      // Grade level filter
      if (gradeFilter !== 'all' && t.grade !== gradeFilter) {
        return false;
      }

      // Search filter
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matchRec = (t.recipient || '').toLowerCase().includes(q);
        const matchItem = (t.item || '').toLowerCase().includes(q);
        const matchTeach = (t.teacherName || '').toLowerCase().includes(q) || (t.teacherEmail || '').toLowerCase().includes(q);
        const matchClass = (t.homeroom || '').toLowerCase().includes(q);
        const matchGrade = (t.grade || '').toLowerCase().includes(q);
        const matchId = String(t.studentId || '').toLowerCase().includes(q);
        if (!matchRec && !matchItem && !matchTeach && !matchClass && !matchGrade && !matchId) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
  }, [spending, studentMap, dateFilter, gradeFilter, searchTerm]);

  // Reset pagination when filters change
  useEffect(() => {
    setTxPage(0);
  }, [dateFilter, gradeFilter, searchTerm]);

  // School-Wide Summary
  const schoolSummary = useMemo(() => {
    const totalSpent = filteredTransactions.reduce((acc, t) => acc + t.amount, 0);
    const totalTransactions = filteredTransactions.length;
    const spendersSet = new Set(filteredTransactions.map(t => (t.recipient || '').toLowerCase()).filter(Boolean));
    const uniqueSpenders = spendersSet.size;
    const filteredStudents = gradeFilter === 'all'
      ? students
      : students.filter(s => s.grade === gradeFilter);
    const totalEnrolled = filteredStudents.length;
    const avgPerEnrolled = totalEnrolled > 0 ? (totalSpent / totalEnrolled) : 0;
    const avgPerSpender = uniqueSpenders > 0 ? (totalSpent / uniqueSpenders) : 0;

    const itemMap = {};
    filteredTransactions.forEach(t => {
      itemMap[t.item] = (itemMap[t.item] || 0) + t.amount;
    });
    const topItems = Object.entries(itemMap)
      .map(([item, total]) => ({ item, total }))
      .sort((a, b) => b.total - a.total);

    return {
      totalSpent,
      totalTransactions,
      uniqueSpenders,
      totalEnrolled,
      avgPerEnrolled,
      avgPerSpender,
      topItems
    };
  }, [filteredTransactions, students, gradeFilter]);

  // Grade Level Breakdown
  const gradeReport = useMemo(() => {
    const map = new Map();
    allGrades.forEach(g => {
      const gStudents = students.filter(s => (s.grade || 'Unassigned') === g);
      map.set(g, {
        grade: g,
        totalStudents: gStudents.length,
        spenders: new Set(),
        totalSpent: 0,
        transactions: 0,
        itemCounts: {}
      });
    });

    filteredTransactions.forEach(t => {
      const g = t.grade || 'Unassigned';
      if (!map.has(g)) {
        map.set(g, {
          grade: g,
          totalStudents: 0,
          spenders: new Set(),
          totalSpent: 0,
          transactions: 0,
          itemCounts: {}
        });
      }
      const rec = map.get(g);
      rec.totalSpent += t.amount;
      rec.transactions++;
      if (t.recipient) rec.spenders.add(t.recipient.toLowerCase());
      rec.itemCounts[t.item] = (rec.itemCounts[t.item] || 0) + t.amount;
    });

    return Array.from(map.values()).map(g => {
      const topItemEntry = Object.entries(g.itemCounts).sort((a, b) => b[1] - a[1])[0];
      const uniqueSpenders = g.spenders.size;
      return {
        grade: g.grade,
        totalStudents: g.totalStudents,
        uniqueSpenders,
        totalSpent: g.totalSpent,
        transactions: g.transactions,
        avgPerStudent: g.totalStudents > 0 ? (g.totalSpent / g.totalStudents) : 0,
        avgPerSpender: uniqueSpenders > 0 ? (g.totalSpent / uniqueSpenders) : 0,
        topReward: topItemEntry ? `${topItemEntry[0]} (${topItemEntry[1]} tickets)` : 'None'
      };
    }).sort((a, b) => b.totalSpent - a.totalSpent || a.grade.localeCompare(b.grade));
  }, [allGrades, students, filteredTransactions]);

  // Homeroom Teachers Breakdown
  const homeroomReport = useMemo(() => {
    const allHomerooms = [...new Set(students.map(s => s.homeroom || 'Unassigned').filter(Boolean))].sort();
    const map = new Map();
    allHomerooms.forEach(h => {
      const hStudents = students.filter(s => (s.homeroom || 'Unassigned') === h);
      const gradesInClass = [...new Set(hStudents.map(s => s.grade).filter(Boolean))].join(', ') || 'N/A';
      map.set(h, {
        homeroom: h,
        grade: gradesInClass,
        totalStudents: hStudents.length,
        spenders: new Set(),
        totalSpent: 0,
        transactions: 0,
        itemCounts: {}
      });
    });

    filteredTransactions.forEach(t => {
      const h = t.homeroom || 'Unassigned';
      if (!map.has(h)) {
        map.set(h, {
          homeroom: h,
          grade: t.grade || 'N/A',
          totalStudents: 0,
          spenders: new Set(),
          totalSpent: 0,
          transactions: 0,
          itemCounts: {}
        });
      }
      const rec = map.get(h);
      rec.totalSpent += t.amount;
      rec.transactions++;
      if (t.recipient) rec.spenders.add(t.recipient.toLowerCase());
      rec.itemCounts[t.item] = (rec.itemCounts[t.item] || 0) + t.amount;
    });

    return Array.from(map.values()).map(h => {
      const topItemEntry = Object.entries(h.itemCounts).sort((a, b) => b[1] - a[1])[0];
      const uniqueSpenders = h.spenders.size;
      return {
        homeroom: h.homeroom,
        grade: h.grade,
        totalStudents: h.totalStudents,
        uniqueSpenders,
        totalSpent: h.totalSpent,
        transactions: h.transactions,
        avgPerStudent: h.totalStudents > 0 ? (h.totalSpent / h.totalStudents) : 0,
        avgPerSpender: uniqueSpenders > 0 ? (h.totalSpent / uniqueSpenders) : 0,
        topReward: topItemEntry ? `${topItemEntry[0]} (${topItemEntry[1]} tickets)` : 'None'
      };
    }).sort((a, b) => b.totalSpent - a.totalSpent || a.homeroom.localeCompare(b.homeroom));
  }, [students, filteredTransactions]);

  // Facilitating Store Staff Breakdown
  const staffReport = useMemo(() => {
    const map = new Map();
    filteredTransactions.forEach(t => {
      const key = (t.teacherEmail || t.teacherName || 'Unknown').trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          teacherName: t.teacherName || 'Staff Member',
          teacherEmail: t.teacherEmail || '',
          totalSpent: 0,
          transactions: 0,
          studentsServed: new Set(),
          itemCounts: {}
        });
      }
      const rec = map.get(key);
      rec.totalSpent += t.amount;
      rec.transactions++;
      if (t.recipient) rec.studentsServed.add(t.recipient.toLowerCase());
      rec.itemCounts[t.item] = (rec.itemCounts[t.item] || 0) + t.amount;
    });

    return Array.from(map.values()).map(s => {
      const topItemEntry = Object.entries(s.itemCounts).sort((a, b) => b[1] - a[1])[0];
      return {
        teacherName: s.teacherName,
        teacherEmail: s.teacherEmail,
        totalSpent: s.totalSpent,
        transactions: s.transactions,
        uniqueStudentsServed: s.studentsServed.size,
        topReward: topItemEntry ? `${topItemEntry[0]} (${topItemEntry[1]} tickets)` : 'None'
      };
    }).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [filteredTransactions]);

  // CSV Helpers
  const escapeCsv = (str) => `"${String(str ?? '').replace(/"/g, '""')}"`;

  const downloadCsv = (filename, csvContent) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (showToast) showToast(`Downloaded ${filename}!`);
    setShowExportMenu(false);
  };

  // 1. Comprehensive Full Spending Report CSV
  const handleExportComprehensiveCSV = () => {
    const dateStr = new Date().toISOString().split('T')[0];
    let csv = `ROLLING RIDGE ELEMENTARY - PBIS GREEN TICKET SPENDING REPORT\n`;
    csv += `Exported On: ${new Date().toLocaleString()}\n`;
    csv += `Timeframe: ${dateFilter.toUpperCase()}\n`;
    csv += `Grade Filter: ${gradeFilter}\n`;
    if (searchTerm.trim()) csv += `Search Query: ${searchTerm.trim()}\n`;
    csv += `\n`;

    // Section 1
    csv += `=== 1. SCHOOL-WIDE SPENDING SUMMARY ===\n`;
    csv += `Metric,Value\n`;
    csv += `Total Tickets Spent,${schoolSummary.totalSpent}\n`;
    csv += `Total Spending Transactions,${schoolSummary.totalTransactions}\n`;
    csv += `Active Spending Students,${schoolSummary.uniqueSpenders}\n`;
    csv += `Total Enrolled Students,${schoolSummary.totalEnrolled}\n`;
    csv += `Average Spent Per Enrolled Student,${schoolSummary.avgPerEnrolled.toFixed(2)}\n`;
    csv += `Average Spent Per Active Spender,${schoolSummary.avgPerSpender.toFixed(2)}\n`;
    csv += `Top Reward Item,${escapeCsv(schoolSummary.topItems[0] ? `${schoolSummary.topItems[0].item} (${schoolSummary.topItems[0].total} tickets)` : 'None')}\n\n`;

    // Section 2
    csv += `=== 2. SPENDING BY GRADE LEVEL ===\n`;
    csv += `Grade Level,Total Tickets Spent,Transactions,Active Spenders,Total Students,Avg Spent / Student,Top Reward\n`;
    gradeReport.forEach(g => {
      csv += `${escapeCsv(g.grade)},${g.totalSpent},${g.transactions},${g.uniqueSpenders},${g.totalStudents},${g.avgPerStudent.toFixed(2)},${escapeCsv(g.topReward)}\n`;
    });
    csv += `\n`;

    // Section 3
    csv += `=== 3. SPENDING BY HOMEROOM CLASSROOM (TEACHER'S CLASS) ===\n`;
    csv += `Homeroom Classroom,Grade(s),Total Tickets Spent,Transactions,Active Spenders,Total Students,Avg Spent / Student,Top Reward\n`;
    homeroomReport.forEach(h => {
      csv += `${escapeCsv(h.homeroom)},${escapeCsv(h.grade)},${h.totalSpent},${h.transactions},${h.uniqueSpenders},${h.totalStudents},${h.avgPerStudent.toFixed(2)},${escapeCsv(h.topReward)}\n`;
    });
    csv += `\n`;

    // Section 4
    csv += `=== 4. SPENDING BY FACILITATING TEACHER (STORE STAFF) ===\n`;
    csv += `Teacher Name,Teacher Email,Total Tickets Redeemed,Transactions Processed,Students Served,Top Reward\n`;
    staffReport.forEach(s => {
      csv += `${escapeCsv(s.teacherName)},${escapeCsv(s.teacherEmail)},${s.totalSpent},${s.transactions},${s.uniqueStudentsServed},${escapeCsv(s.topReward)}\n`;
    });
    csv += `\n`;

    // Section 5
    csv += `=== 5. DETAILED ITEMISED SPENDING TRANSACTIONS ===\n`;
    csv += `Date,Time,Student Name,Student ID,Grade,Homeroom,Reward Item,Tickets Spent,Logged By Teacher,Teacher Email,Transaction ID\n`;
    filteredTransactions.forEach(t => {
      const d = t.timestamp ? new Date(t.timestamp) : new Date();
      const dStr = isNaN(d.getTime()) ? '' : d.toLocaleDateString();
      const tStr = isNaN(d.getTime()) ? '' : d.toLocaleTimeString();
      csv += `${escapeCsv(dStr)},${escapeCsv(tStr)},${escapeCsv(t.recipient)},${escapeCsv(t.studentId)},${escapeCsv(t.grade)},${escapeCsv(t.homeroom)},${escapeCsv(t.item)},${t.amount},${escapeCsv(t.teacherName)},${escapeCsv(t.teacherEmail)},${escapeCsv(t.id || '')}\n`;
    });
    csv += `\n`;

    // Section 6
    csv += `=== 6. CLASS GOLDEN TICKET BALANCES & SPENDING ===\n`;
    csv += `Class Name,Grade(s),Students,Spendable Balance,Lifetime Earned,Total Spent,Redemption Count,Top Reward\n`;
    goldenClassReport.forEach(c => {
      csv += `${escapeCsv(c.className)},${escapeCsv(c.grade)},${c.totalStudents},${c.balance},${c.earned},${c.spent},${c.transactions},${escapeCsv(c.topReward)}\n`;
    });
    csv += `\n`;

    // Section 7
    csv += `=== 7. ITEMIZED CLASS GOLDEN TICKET REDEMPTIONS ===\n`;
    csv += `Date,Time,Class Name,Reward Item,Tickets Deducted,Logged By Staff,Staff Email,Redemption ID\n`;
    filteredGoldenTransactions.forEach(t => {
      const d = t.timestamp ? new Date(t.timestamp) : new Date();
      const dStr = isNaN(d.getTime()) ? '' : d.toLocaleDateString();
      const tStr = isNaN(d.getTime()) ? '' : d.toLocaleTimeString();
      csv += `${escapeCsv(dStr)},${escapeCsv(tStr)},${escapeCsv(t.className)},${escapeCsv(t.item)},${t.amount},${escapeCsv(t.teacherName || '')},${escapeCsv(t.teacherEmail || '')},${escapeCsv(t.id || '')}\n`;
    });

    downloadCsv(`RRD_PBIS_Comprehensive_Spending_Report_${dateStr}.csv`, csv);
  };

  // 1b. Class Golden Tickets CSV
  const handleExportGoldenCSV = () => {
    const dateStr = new Date().toISOString().split('T')[0];
    let csv = `ROLLING RIDGE ELEMENTARY - CLASS GOLDEN TICKET SPENDING REPORT\n`;
    csv += `Exported On: ${new Date().toLocaleString()}\n\n`;

    csv += `=== 1. GOLDEN TICKET SCHOOL SUMMARY ===\n`;
    csv += `Metric,Value\n`;
    csv += `Total Golden Tickets Earned,${goldenSummary.totalEarned}\n`;
    csv += `Total Golden Tickets Spent,${goldenSummary.totalSpent}\n`;
    csv += `Available Spendable Balance,${goldenSummary.totalBalance}\n`;
    csv += `Classes with Golden Tickets,${goldenSummary.classesWithTickets}\n`;
    csv += `Total Redemption Transactions,${goldenSummary.totalRedemptions}\n`;
    csv += `Top Class Reward,${escapeCsv(goldenSummary.topReward)}\n\n`;

    csv += `=== 2. CLASSROOM GOLDEN TICKET BALANCES & SPENDING ===\n`;
    csv += `Class Name,Grade(s),Students,Spendable Balance,Lifetime Earned,Total Spent,Redemption Count,Top Reward\n`;
    goldenClassReport.forEach(c => {
      csv += `${escapeCsv(c.className)},${escapeCsv(c.grade)},${c.totalStudents},${c.balance},${c.earned},${c.spent},${c.transactions},${escapeCsv(c.topReward)}\n`;
    });
    csv += `\n`;

    csv += `=== 3. ITEMIZED CLASS GOLDEN TICKET REDEMPTIONS ===\n`;
    csv += `Date,Time,Class Name,Reward Item,Tickets Deducted,Logged By Staff,Staff Email,Redemption ID\n`;
    filteredGoldenTransactions.forEach(t => {
      const d = t.timestamp ? new Date(t.timestamp) : new Date();
      const dStr = isNaN(d.getTime()) ? '' : d.toLocaleDateString();
      const tStr = isNaN(d.getTime()) ? '' : d.toLocaleTimeString();
      csv += `${escapeCsv(dStr)},${escapeCsv(tStr)},${escapeCsv(t.className)},${escapeCsv(t.item)},${t.amount},${escapeCsv(t.teacherName || '')},${escapeCsv(t.teacherEmail || '')},${escapeCsv(t.id || '')}\n`;
    });

    downloadCsv(`RRD_PBIS_Class_Golden_Ticket_Spending_${dateStr}.csv`, csv);
  };

  // 2. Grade Level CSV
  const handleExportGradeCSV = () => {
    const dateStr = new Date().toISOString().split('T')[0];
    let csv = `Grade Level,Total Tickets Spent,Transactions,Active Spenders,Total Students,Avg Spent / Student,Top Reward\n`;
    gradeReport.forEach(g => {
      csv += `${escapeCsv(g.grade)},${g.totalSpent},${g.transactions},${g.uniqueSpenders},${g.totalStudents},${g.avgPerStudent.toFixed(2)},${escapeCsv(g.topReward)}\n`;
    });
    downloadCsv(`RRD_PBIS_Spending_By_Grade_${dateStr}.csv`, csv);
  };

  // 3. Teacher CSV
  const handleExportTeacherCSV = () => {
    const dateStr = new Date().toISOString().split('T')[0];
    let csv = `=== HOMEROOM CLASSROOM TEACHERS ===\n`;
    csv += `Homeroom Classroom,Grade(s),Total Tickets Spent,Transactions,Active Spenders,Total Students,Avg Spent / Student,Top Reward\n`;
    homeroomReport.forEach(h => {
      csv += `${escapeCsv(h.homeroom)},${escapeCsv(h.grade)},${h.totalSpent},${h.transactions},${h.uniqueSpenders},${h.totalStudents},${h.avgPerStudent.toFixed(2)},${escapeCsv(h.topReward)}\n`;
    });
    csv += `\n=== FACILITATING STORE TEACHERS / STAFF ===\n`;
    csv += `Teacher Name,Teacher Email,Total Tickets Redeemed,Transactions Processed,Students Served,Top Reward\n`;
    staffReport.forEach(s => {
      csv += `${escapeCsv(s.teacherName)},${escapeCsv(s.teacherEmail)},${s.totalSpent},${s.transactions},${s.uniqueStudentsServed},${escapeCsv(s.topReward)}\n`;
    });
    downloadCsv(`RRD_PBIS_Spending_By_Teacher_${dateStr}.csv`, csv);
  };

  // 4. Detailed Transactions CSV
  const handleExportTransactionsCSV = () => {
    const dateStr = new Date().toISOString().split('T')[0];
    let csv = `Date,Time,Student Name,Student ID,Grade,Homeroom,Reward Item,Tickets Spent,Logged By Teacher,Teacher Email,Transaction ID\n`;
    filteredTransactions.forEach(t => {
      const d = t.timestamp ? new Date(t.timestamp) : new Date();
      const dStr = isNaN(d.getTime()) ? '' : d.toLocaleDateString();
      const tStr = isNaN(d.getTime()) ? '' : d.toLocaleTimeString();
      csv += `${escapeCsv(dStr)},${escapeCsv(tStr)},${escapeCsv(t.recipient)},${escapeCsv(t.studentId)},${escapeCsv(t.grade)},${escapeCsv(t.homeroom)},${escapeCsv(t.item)},${t.amount},${escapeCsv(t.teacherName)},${escapeCsv(t.teacherEmail)},${escapeCsv(t.id || '')}\n`;
    });
    downloadCsv(`RRD_PBIS_Spending_Transactions_${dateStr}.csv`, csv);
  };

  const paginatedTransactions = filteredTransactions.slice(txPage * TX_PAGE_SIZE, (txPage + 1) * TX_PAGE_SIZE);
  const totalTxPages = Math.ceil(filteredTransactions.length / TX_PAGE_SIZE);

  const content = (
    <div className="space-y-6">
      {/* Top Header & Export Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-black font-display text-gray-900 tracking-tight flex items-center gap-2">
              <ShoppingBag className="w-6 h-6 text-emerald-700" />
              PBIS Ticket Spending Report
            </h2>
            <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border border-emerald-300">
              Admin Audit
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Audit and export ticket redemptions across the school, grade levels, and teachers (both homeroom classes and store staff).
          </p>
        </div>

        {/* Export Button Group */}
        <div className="relative flex items-center gap-2 self-start md:self-auto">
          <button
            onClick={handleExportComprehensiveCSV}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black px-4 py-2.5 rounded-xl text-xs shadow-md transition cursor-pointer min-h-[40px]"
            title="Download Comprehensive Spending Report CSV"
          >
            <Download className="w-4 h-4" />
            <span>Export Full Report (CSV)</span>
          </button>

          <div className="relative">
            <button
              onClick={() => setShowExportMenu(prev => !prev)}
              aria-label="More export options"
              aria-expanded={showExportMenu}
              className="flex items-center justify-center p-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl transition border border-gray-200 cursor-pointer min-h-[40px] min-w-[40px]"
            >
              <ChevronDown className="w-4 h-4" />
            </button>

            {showExportMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-gray-150 py-2 z-30 animate-fade-in text-xs">
                <div className="px-3 py-1.5 font-extrabold uppercase text-[10px] text-gray-400 border-b border-gray-100">
                  Select CSV Report
                </div>
                <button
                  onClick={handleExportComprehensiveCSV}
                  className="w-full text-left px-3.5 py-2 hover:bg-emerald-50 text-emerald-900 font-bold flex items-center gap-2 transition"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-600" />
                  Full Report (All Sections in 1 CSV)
                </button>
                <button
                  onClick={handleExportGradeCSV}
                  className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-gray-800 font-medium flex items-center gap-2 transition"
                >
                  <Users className="w-3.5 h-3.5 text-blue-600" />
                  Grade Level Breakdown (CSV)
                </button>
                <button
                  onClick={handleExportTeacherCSV}
                  className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-gray-800 font-medium flex items-center gap-2 transition"
                >
                  <Award className="w-3.5 h-3.5 text-purple-600" />
                  Teacher Spending (CSV)
                </button>
                <button
                  onClick={handleExportTransactionsCSV}
                  className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-gray-800 font-medium flex items-center gap-2 transition"
                >
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  Detailed Itemized Log (CSV)
                </button>
                <button
                  onClick={handleExportGoldenCSV}
                  className="w-full text-left px-3.5 py-2 hover:bg-amber-50 text-amber-900 font-medium flex items-center gap-2 transition border-t border-gray-100"
                >
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  Class Golden Tickets (CSV)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Timeframe Filter */}
          <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
            <Calendar className="w-3.5 h-3.5 text-gray-400" />
            <select
              value={dateFilter}
              onChange={e => setDateFilter(e.target.value)}
              className="text-xs font-bold text-gray-700 bg-transparent outline-none cursor-pointer"
            >
              <option value="all">Timeframe: All Time</option>
              <option value="today">Today</option>
              <option value="7days">Last 7 Days</option>
              <option value="30days">Last 30 Days</option>
              <option value="90days">Last 90 Days / Quarter</option>
            </select>
          </div>

          {/* Grade Level Filter */}
          <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
            <Filter className="w-3.5 h-3.5 text-gray-400" />
            <select
              value={gradeFilter}
              onChange={e => setGradeFilter(e.target.value)}
              className="text-xs font-bold text-gray-700 bg-transparent outline-none cursor-pointer"
            >
              <option value="all">All Grade Levels</option>
              {allGrades.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search student, teacher, or item..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          />
        </div>
      </div>

      {/* 4 KPI Spotlight Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-gray-150">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Tickets Spent</span>
            <span className="p-1.5 bg-emerald-100 text-emerald-800 rounded-lg"><Ticket className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-black text-navy-950">{schoolSummary.totalSpent}</div>
          <div className="text-[11px] text-gray-400 mt-1">
            Across {schoolSummary.totalTransactions} transactions
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-xs border border-gray-150">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Active Spenders</span>
            <span className="p-1.5 bg-blue-100 text-blue-800 rounded-lg"><Users className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-black text-navy-950">{schoolSummary.uniqueSpenders}</div>
          <div className="text-[11px] text-gray-400 mt-1">
            {schoolSummary.totalEnrolled > 0 ? `${((schoolSummary.uniqueSpenders / schoolSummary.totalEnrolled) * 100).toFixed(0)}% of roster (${schoolSummary.totalEnrolled})` : 'No roster'}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-xs border border-gray-150">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Avg Spent / Student</span>
            <span className="p-1.5 bg-amber-100 text-amber-800 rounded-lg"><TrendingUp className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-black text-navy-950">{schoolSummary.avgPerEnrolled.toFixed(1)}</div>
          <div className="text-[11px] text-gray-400 mt-1">
            {schoolSummary.avgPerSpender.toFixed(1)} per active spender
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-xs border border-gray-150">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Top Reward Item</span>
            <span className="p-1.5 bg-purple-100 text-purple-800 rounded-lg"><ShoppingBag className="w-4 h-4" /></span>
          </div>
          <div className="text-base font-black text-navy-950 truncate" title={schoolSummary.topItems[0]?.item || 'None'}>
            {schoolSummary.topItems[0]?.item || 'None'}
          </div>
          <div className="text-[11px] text-gray-400 mt-1">
            {schoolSummary.topItems[0] ? `${schoolSummary.topItems[0].total} tickets redeemed` : 'No redemptions'}
          </div>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="flex border-b border-gray-200">
        <button
          onClick={() => setActiveSection('grades')}
          className={`px-4 py-2.5 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${activeSection === 'grades' ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>School & Grade Levels ({gradeReport.length})</span>
        </button>

        <button
          onClick={() => setActiveSection('homerooms')}
          className={`px-4 py-2.5 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${activeSection === 'homerooms' ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
        >
          <Users className="w-4 h-4" />
          <span>Homeroom Teachers ({homeroomReport.length})</span>
        </button>

        <button
          onClick={() => setActiveSection('teachers')}
          className={`px-4 py-2.5 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${activeSection === 'teachers' ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
        >
          <Award className="w-4 h-4" />
          <span>Store / Facilitating Staff ({staffReport.length})</span>
        </button>

        <button
          onClick={() => setActiveSection('transactions')}
          className={`px-4 py-2.5 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${activeSection === 'transactions' ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
        >
          <Clock className="w-4 h-4" />
          <span>Detailed Itemized Log ({filteredTransactions.length})</span>
        </button>

        <button
          onClick={() => setActiveSection('golden')}
          className={`px-4 py-2.5 text-xs font-bold transition border-b-2 flex items-center gap-1.5 cursor-pointer ${activeSection === 'golden' ? 'border-amber-500 text-amber-900' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
        >
          <Star className="w-4 h-4 fill-amber-400 text-amber-600" />
          <span>Golden Tickets / Classes ({goldenClassReport.length})</span>
        </button>
      </div>

      {/* Section 1: Grade Level Breakdown Table */}
      {activeSection === 'grades' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
          <div className="p-4 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-navy-950">Spending by Grade Level</h3>
              <p className="text-[11px] text-gray-500">Compare ticket spending volume, transactions, and student participation across grades.</p>
            </div>
            <button
              onClick={handleExportGradeCSV}
              className="flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-white border border-emerald-300 px-3 py-1.5 rounded-lg shadow-2xs transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Grade CSV</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-gray-600">
              <thead className="bg-slate-100/70 text-[10px] font-extrabold uppercase text-slate-500 border-b">
                <tr>
                  <th className="px-4 py-3">Grade Level</th>
                  <th className="px-4 py-3 text-right">Total Spent</th>
                  <th className="px-4 py-3 text-center">Transactions</th>
                  <th className="px-4 py-3 text-center">Spenders / Enrolled</th>
                  <th className="px-4 py-3 text-right">Avg / Student</th>
                  <th className="px-4 py-3 text-right">Avg / Spender</th>
                  <th className="px-4 py-3">Top Purchased Reward</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {gradeReport.length === 0 ? (
                  <tr><td colSpan="7" className="p-8 text-center text-gray-400 italic">No grade-level data found.</td></tr>
                ) : (
                  gradeReport.map(g => (
                    <tr key={g.grade} className="hover:bg-slate-50 transition">
                      <td className="px-4 py-3 font-extrabold text-navy-950 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                        {g.grade}
                      </td>
                      <td className="px-4 py-3 text-right font-black text-emerald-700">
                        {g.totalSpent} <span className="text-[10px] font-normal text-gray-400">tickets</span>
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-gray-700">{g.transactions}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="font-extrabold text-navy-950">{g.uniqueSpenders}</span>
                        <span className="text-gray-400"> / {g.totalStudents}</span>
                        {g.totalStudents > 0 && (
                          <span className="ml-1 text-[10px] text-gray-400">({((g.uniqueSpenders / g.totalStudents) * 100).toFixed(0)}%)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-gray-700">{g.avgPerStudent.toFixed(1)}</td>
                      <td className="px-4 py-3 text-right font-bold text-gray-700">{g.avgPerSpender.toFixed(1)}</td>
                      <td className="px-4 py-3 text-gray-600 truncate max-w-xs" title={g.topReward}>
                        {g.topReward}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 2: Homeroom Teacher Breakdown Table */}
      {activeSection === 'homerooms' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
          <div className="p-4 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-navy-950">Spending by Homeroom Classroom (Teacher's Class)</h3>
              <p className="text-[11px] text-gray-500">Ticket spending aggregated by the student's assigned classroom and homeroom teacher.</p>
            </div>
            <button
              onClick={handleExportTeacherCSV}
              className="flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-white border border-emerald-300 px-3 py-1.5 rounded-lg shadow-2xs transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Teacher CSV</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-gray-600">
              <thead className="bg-slate-100/70 text-[10px] font-extrabold uppercase text-slate-500 border-b">
                <tr>
                  <th className="px-4 py-3">Homeroom / Classroom</th>
                  <th className="px-4 py-3">Grade Level</th>
                  <th className="px-4 py-3 text-right">Total Spent</th>
                  <th className="px-4 py-3 text-center">Transactions</th>
                  <th className="px-4 py-3 text-center">Spenders / Class Size</th>
                  <th className="px-4 py-3 text-right">Avg / Student</th>
                  <th className="px-4 py-3">Most Popular Reward</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {homeroomReport.length === 0 ? (
                  <tr><td colSpan="7" className="p-8 text-center text-gray-400 italic">No homeroom classroom data found.</td></tr>
                ) : (
                  homeroomReport.map(h => (
                    <tr key={h.homeroom} className="hover:bg-slate-50 transition">
                      <td className="px-4 py-3 font-extrabold text-navy-950">
                        {h.homeroom}
                      </td>
                      <td className="px-4 py-3 text-gray-500">{h.grade}</td>
                      <td className="px-4 py-3 text-right font-black text-emerald-700">
                        {h.totalSpent} <span className="text-[10px] font-normal text-gray-400">tickets</span>
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-gray-700">{h.transactions}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="font-extrabold text-navy-950">{h.uniqueSpenders}</span>
                        <span className="text-gray-400"> / {h.totalStudents}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-gray-700">{h.avgPerStudent.toFixed(1)}</td>
                      <td className="px-4 py-3 text-gray-600 truncate max-w-xs" title={h.topReward}>
                        {h.topReward}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 3: Facilitating Staff Breakdown Table */}
      {activeSection === 'teachers' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
          <div className="p-4 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-navy-950">Spending by Store / Facilitating Staff</h3>
              <p className="text-[11px] text-gray-500">Breakdown of redemptions recorded by each teacher and staff member facilitating the PBIS store.</p>
            </div>
            <button
              onClick={handleExportTeacherCSV}
              className="flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-white border border-emerald-300 px-3 py-1.5 rounded-lg shadow-2xs transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Teacher CSV</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-gray-600">
              <thead className="bg-slate-100/70 text-[10px] font-extrabold uppercase text-slate-500 border-b">
                <tr>
                  <th className="px-4 py-3">Teacher / Staff Name</th>
                  <th className="px-4 py-3">Email Address</th>
                  <th className="px-4 py-3 text-right">Tickets Redeemed</th>
                  <th className="px-4 py-3 text-center">Transactions</th>
                  <th className="px-4 py-3 text-center">Students Assisted</th>
                  <th className="px-4 py-3">Top Item Redeemed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {staffReport.length === 0 ? (
                  <tr><td colSpan="6" className="p-8 text-center text-gray-400 italic">No facilitating staff records found.</td></tr>
                ) : (
                  staffReport.map(s => (
                    <tr key={s.teacherEmail || s.teacherName} className="hover:bg-slate-50 transition">
                      <td className="px-4 py-3 font-extrabold text-navy-950">
                        {s.teacherName}
                      </td>
                      <td className="px-4 py-3 text-gray-500 font-mono text-[11px]">{s.teacherEmail || 'N/A'}</td>
                      <td className="px-4 py-3 text-right font-black text-emerald-700">
                        {s.totalSpent} <span className="text-[10px] font-normal text-gray-400">tickets</span>
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-gray-700">{s.transactions}</td>
                      <td className="px-4 py-3 text-center font-extrabold text-navy-950">{s.uniqueStudentsServed}</td>
                      <td className="px-4 py-3 text-gray-600 truncate max-w-xs" title={s.topReward}>
                        {s.topReward}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 4: Itemized Transactions Log Table */}
      {activeSection === 'transactions' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
          <div className="p-4 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-navy-950">Detailed Itemized Spending Transactions</h3>
              <p className="text-[11px] text-gray-500">Every recorded point spending purchase with student details and facilitating staff member.</p>
            </div>
            <button
              onClick={handleExportTransactionsCSV}
              className="flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-white border border-emerald-300 px-3 py-1.5 rounded-lg shadow-2xs transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Log (CSV)</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-gray-600">
              <thead className="bg-slate-100/70 text-[10px] font-extrabold uppercase text-slate-500 border-b">
                <tr>
                  <th className="px-4 py-3">Date & Time</th>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Grade</th>
                  <th className="px-4 py-3">Homeroom</th>
                  <th className="px-4 py-3">Reward Item</th>
                  <th className="px-4 py-3 text-right">Tickets Spent</th>
                  <th className="px-4 py-3">Facilitating Staff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredTransactions.length === 0 ? (
                  <tr><td colSpan="7" className="p-8 text-center text-gray-400 italic">No transactions match the selected filters.</td></tr>
                ) : (
                  paginatedTransactions.map(t => {
                    const d = t.timestamp ? new Date(t.timestamp) : null;
                    const dateText = d && !isNaN(d.getTime()) ? `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'N/A';
                    return (
                      <tr key={t.id} className="hover:bg-slate-50 transition">
                        <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{dateText}</td>
                        <td className="px-4 py-2.5 font-bold text-navy-950">
                          {t.recipient}
                          {t.studentId && <span className="ml-1 text-[10px] text-gray-400">({t.studentId})</span>}
                        </td>
                        <td className="px-4 py-2.5 text-gray-600">{t.grade}</td>
                        <td className="px-4 py-2.5 text-gray-600">{t.homeroom}</td>
                        <td className="px-4 py-2.5 font-medium text-gray-800">{t.item}</td>
                        <td className="px-4 py-2.5 text-right font-black text-emerald-700">{t.amount}</td>
                        <td className="px-4 py-2.5 text-gray-600">{t.teacherName}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalTxPages > 1 && (
            <div className="p-3 bg-slate-50 border-t border-gray-200 flex items-center justify-between text-xs">
              <span className="text-gray-500">
                Showing {txPage * TX_PAGE_SIZE + 1} - {Math.min((txPage + 1) * TX_PAGE_SIZE, filteredTransactions.length)} of {filteredTransactions.length} transactions
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setTxPage(prev => Math.max(0, prev - 1))}
                  disabled={txPage === 0}
                  className="px-2.5 py-1 border rounded-lg bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-100 transition font-bold cursor-pointer"
                >
                  Prev
                </button>
                <span className="px-2 font-bold text-gray-700">Page {txPage + 1} of {totalTxPages}</span>
                <button
                  onClick={() => setTxPage(prev => Math.min(totalTxPages - 1, prev + 1))}
                  disabled={txPage >= totalTxPages - 1}
                  className="px-2.5 py-1 border rounded-lg bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-100 transition font-bold cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Section 5: Golden Tickets Classroom Breakdown & Redemptions */}
      {activeSection === 'golden' && (
        <div className="space-y-6">
          {/* Golden KPI Spotlight Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-gradient-to-br from-amber-50 to-yellow-50 p-4 rounded-2xl shadow-xs border border-amber-200">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-extrabold text-amber-800 uppercase tracking-wider">Available Balance</span>
                <span className="p-1.5 bg-amber-200/80 text-amber-900 rounded-lg"><Star className="w-4 h-4 fill-amber-500" /></span>
              </div>
              <div className="text-2xl font-black text-amber-950">{goldenSummary.totalBalance}</div>
              <div className="text-[11px] text-amber-700/80 mt-1">
                Live spendable across all classes
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl shadow-xs border border-gray-150">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Lifetime Earned</span>
                <span className="p-1.5 bg-yellow-100 text-yellow-800 rounded-lg"><Award className="w-4 h-4" /></span>
              </div>
              <div className="text-2xl font-black text-navy-950">{goldenSummary.totalEarned}</div>
              <div className="text-[11px] text-gray-400 mt-1">
                Awarded by teachers & specialists
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl shadow-xs border border-gray-150">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Total Redeemed</span>
                <span className="p-1.5 bg-emerald-100 text-emerald-800 rounded-lg"><ShoppingBag className="w-4 h-4" /></span>
              </div>
              <div className="text-2xl font-black text-navy-950">{goldenSummary.totalSpent}</div>
              <div className="text-[11px] text-gray-400 mt-1">
                Across {goldenSummary.totalRedemptions} class events
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl shadow-xs border border-gray-150">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Top Class Reward</span>
                <span className="p-1.5 bg-purple-100 text-purple-800 rounded-lg"><Sparkles className="w-4 h-4" /></span>
              </div>
              <div className="text-base font-black text-navy-950 truncate" title={goldenSummary.topReward}>
                {goldenSummary.topReward}
              </div>
              <div className="text-[11px] text-gray-400 mt-1">
                Most popular celebration
              </div>
            </div>
          </div>

          {/* Grade Level Spendable Golden Tickets Breakdown */}
          <div className="bg-white rounded-2xl border border-amber-200 overflow-hidden shadow-2xs">
            <div className="p-4 bg-gradient-to-r from-amber-50 to-yellow-50 border-b border-amber-200 flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-amber-950 flex items-center gap-2">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-600" />
                  Spendable Golden Tickets by Grade Level
                </h3>
                <p className="text-[11px] text-amber-800/80">
                  Total available spendable golden tickets summed across homerooms in each grade.
                </p>
              </div>
              <span className="text-xs font-black bg-amber-200/80 text-amber-950 px-3 py-1 rounded-full">
                {goldenGradeReport.reduce((sum, g) => sum + g.balance, 0)} Total Spendable
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-gray-600">
                <thead className="bg-slate-100/70 text-[10px] font-extrabold uppercase text-slate-500 border-b">
                  <tr>
                    <th className="px-4 py-3">Grade Level</th>
                    <th className="px-4 py-3 text-center">Classes</th>
                    <th className="px-4 py-3 text-right">Spendable Balance</th>
                    <th className="px-4 py-3 text-right">Lifetime Earned</th>
                    <th className="px-4 py-3 text-right">Total Spent</th>
                    <th className="px-4 py-3 text-center">Redemptions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {goldenGradeReport.length === 0 ? (
                    <tr><td colSpan="6" className="p-6 text-center text-gray-400 italic">No grade level golden ticket data found.</td></tr>
                  ) : (
                    goldenGradeReport.map(g => (
                      <tr key={g.grade} className="hover:bg-amber-50/40 transition">
                        <td className="px-4 py-3 font-extrabold text-navy-950">{g.grade}</td>
                        <td className="px-4 py-3 text-center font-semibold text-gray-500">{g.classCount}</td>
                        <td className="px-4 py-3 text-right font-black">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs ${g.balance > 0 ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-gray-100 text-gray-500'}`}>
                            {g.balance} spendable
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-gray-700">{g.earned}</td>
                        <td className="px-4 py-3 text-right font-bold text-red-600">{g.spent}</td>
                        <td className="px-4 py-3 text-center font-bold text-gray-700">{g.transactions}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Class Breakdown Table */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
            <div className="p-4 bg-slate-50 border-b border-gray-200 flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-navy-950 flex items-center gap-2">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-600" />
                  Class Golden Ticket Balances & Spending
                </h3>
                <p className="text-[11px] text-gray-500">
                  Track each classroom&apos;s available spendable tickets, lifetime earned, and redeemed reward celebrations.
                </p>
              </div>
              <button
                onClick={handleExportGoldenCSV}
                className="flex items-center gap-1 text-xs font-bold text-amber-800 hover:text-amber-950 bg-amber-50 border border-amber-300 px-3 py-1.5 rounded-lg shadow-2xs transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Golden CSV</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-gray-600">
                <thead className="bg-slate-100/70 text-[10px] font-extrabold uppercase text-slate-500 border-b">
                  <tr>
                    <th className="px-4 py-3">Classroom (Teacher)</th>
                    <th className="px-4 py-3">Grade</th>
                    <th className="px-4 py-3 text-right">Spendable Balance</th>
                    <th className="px-4 py-3 text-right">Lifetime Earned</th>
                    <th className="px-4 py-3 text-right">Total Spent</th>
                    <th className="px-4 py-3 text-center">Redemptions</th>
                    <th className="px-4 py-3">Top Redeemed Reward</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {goldenClassReport.length === 0 ? (
                    <tr><td colSpan="7" className="p-8 text-center text-gray-400 italic">No classroom golden ticket data found.</td></tr>
                  ) : (
                    goldenClassReport.map(c => (
                      <tr key={c.className} className="hover:bg-slate-50 transition">
                        <td className="px-4 py-3 font-extrabold text-navy-950 flex items-center gap-2">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 flex-shrink-0" />
                          <span>{c.className}</span>
                        </td>
                        <td className="px-4 py-3 text-gray-500 font-medium">{c.grade}</td>
                        <td className="px-4 py-3 text-right font-black">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs ${c.balance > 0 ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-gray-100 text-gray-500'}`}>
                            {c.balance} tickets
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-gray-700">{c.earned}</td>
                        <td className="px-4 py-3 text-right font-bold text-red-600">{c.spent}</td>
                        <td className="px-4 py-3 text-center font-bold text-gray-700">{c.transactions}</td>
                        <td className="px-4 py-3 text-gray-600 truncate max-w-xs" title={c.topReward}>{c.topReward}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Itemized Golden Spending History */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
            <div className="p-4 bg-slate-50 border-b border-gray-200">
              <h3 className="text-sm font-extrabold text-navy-950 flex items-center gap-2">
                <Clock className="w-4 h-4 text-gray-500" />
                Class Golden Ticket Redemption Log
              </h3>
              <p className="text-[11px] text-gray-500">Every redeemed class celebration and the staff member who logged it.</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-gray-600">
                <thead className="bg-slate-100/70 text-[10px] font-extrabold uppercase text-slate-500 border-b">
                  <tr>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3">Class</th>
                    <th className="px-4 py-3">Celebration / Reward Item</th>
                    <th className="px-4 py-3 text-right">Tickets Deducted</th>
                    <th className="px-4 py-3">Facilitating Staff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredGoldenTransactions.length === 0 ? (
                    <tr><td colSpan="5" className="p-8 text-center text-gray-400 italic">No golden ticket redemptions recorded yet.</td></tr>
                  ) : (
                    filteredGoldenTransactions.map(t => {
                      const d = t.timestamp ? new Date(t.timestamp) : null;
                      const dateText = d && !isNaN(d.getTime()) ? `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'N/A';
                      return (
                        <tr key={t.id} className="hover:bg-slate-50 transition">
                          <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{dateText}</td>
                          <td className="px-4 py-2.5 font-bold text-navy-950">{t.className}</td>
                          <td className="px-4 py-2.5 font-medium text-gray-800 flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" />
                            <span>{t.item}</span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-black text-amber-700">-{t.amount}</td>
                          <td className="px-4 py-2.5 text-gray-600">{t.teacherName || 'Admin'}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in" role="dialog" aria-modal="true">
        <div className="bg-white rounded-3xl p-6 max-w-5xl w-full border border-gray-155 shadow-2xl space-y-4 max-h-[92vh] flex flex-col">
          <div className="flex items-center justify-between border-b pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-emerald-700" />
              <h2 className="text-lg font-black font-display text-navy-950">Spending Report & Export</h2>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-700 p-1.5 rounded-lg hover:bg-gray-100 transition cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="overflow-y-auto flex-1 pr-1">
            {content}
          </div>
        </div>
      </div>
    );
  }

  return content;
}

// --- Helper to safely extract timestamp in milliseconds from any ticket object ---
function getTicketTimestampMs(t) {
  if (!t || !t.timestamp) return 0;
  if (typeof t.timestamp.toMillis === 'function') {
    const ms = t.timestamp.toMillis();
    return isNaN(ms) ? 0 : ms;
  }
  if (typeof t.timestamp.toDate === 'function') {
    const d = t.timestamp.toDate();
    return d && !isNaN(d.getTime()) ? d.getTime() : 0;
  }
  const d = new Date(t.timestamp);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function toLocalDateKey(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// --- Teacher Ticket Timeline & Export Report (Inline & Modal) ---
function TeacherTicketTimelineReport({
  profile,
  profiles = [],
  students = [],
  tickets = [],
  goldenTickets = [],
  myUids = new Set(),
  absentStudents = new Set(),
  defaultHomeroom = 'all',
  defaultTeacherFilter = null,
  showToast,
  isModal = false,
  onClose = () => { },
  onPrintReport = null
}) {
  const isAdmin = profile?.role === 'admin';
  const myEmailLower = (profile?.email || '').trim().toLowerCase();
  const myNameLower = (profile?.name || '').trim().toLowerCase();

  const myUidsLower = useMemo(() => {
    const set = new Set();
    if (myEmailLower) set.add(myEmailLower);
    if (myUids && typeof myUids.forEach === 'function') {
      myUids.forEach(u => {
        if (u) set.add(String(u).trim().toLowerCase());
      });
    }
    return set;
  }, [myEmailLower, myUids]);

  const hasCoTeachers = myUidsLower.size > 1;

  // Scope: 'me' (just logged-in teacher), 'team' (me + co-teachers), 'all' (admin all teachers), or specific teacher email/name
  const [teacherScope, setTeacherScope] = useState(() => {
    if (defaultTeacherFilter) return defaultTeacherFilter;
    return 'me';
  });

  useEffect(() => {
    if (defaultTeacherFilter) {
      setTeacherScope(defaultTeacherFilter);
    }
  }, [defaultTeacherFilter]);

  // Timeline Preset: 'today' | '7days' | '14days' | '30days' | '90days' | 'custom' | 'all'
  const [timelinePreset, setTimelinePreset] = useState('30days');
  const [customStartDate, setCustomStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return toLocalDateKey(d.getTime());
  });
  const [customEndDate, setCustomEndDate] = useState(() => toLocalDateKey(Date.now()));
  const [selectedDayKey, setSelectedDayKey] = useState(null);

  // Additional Filters (default to 'all' so teachers see ALL tickets they awarded across any class)
  const [homeroomFilter, setHomeroomFilter] = useState(defaultHomeroom || 'all');
  const [reasonFilter, setReasonFilter] = useState('all'); // 'all' | 'Respectful' | 'Responsible' | 'Determined' | 'golden'
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('students'); // 'students' | 'timeline' | 'log'
  const [studentSort, setStudentSort] = useState('most'); // 'most' | 'least' | 'name'
  const [includeZeroStudents, setIncludeZeroStudents] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [logPage, setLogPage] = useState(0);
  const LOG_PAGE_SIZE = 20;

  // Quick-action state
  const [submittingStudent, setSubmittingStudent] = useState(null);
  const [isBatchAwarding, setIsBatchAwarding] = useState(false);
  const [batchAwardReason, setBatchAwardReason] = useState('Respectful');
  const [showAllUnrecognized, setShowAllUnrecognized] = useState(false);

  // Map student name -> student object
  const studentMap = useMemo(() => {
    const map = new Map();
    students.forEach(s => {
      if (s && s.name) {
        map.set(s.name.trim().toLowerCase(), s);
      }
    });
    return map;
  }, [students]);

  // All available teachers for Admin filter dropdown
  const teacherOptions = useMemo(() => {
    const map = new Map();
    profiles.forEach(p => {
      if (p && (p.email || p.name)) {
        const key = (p.email || p.name).trim().toLowerCase();
        map.set(key, {
          key,
          name: p.name || p.email,
          email: (p.email || '').trim().toLowerCase(),
          role: p.role || 'teacher'
        });
      }
    });
    tickets.forEach(t => {
      const key = (t.teacherEmail || t.teacherName || '').trim().toLowerCase();
      if (key && !map.has(key)) {
        map.set(key, {
          key,
          name: t.teacherName || t.teacherEmail,
          email: (t.teacherEmail || '').trim().toLowerCase(),
          role: 'teacher'
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [profiles, tickets]);

  // Helper to check if a ticket or golden ticket matches the selected teacherScope
  const matchesTeacherScope = (item) => {
    const itemEmail = (item.teacherEmail || '').trim().toLowerCase();
    const itemName = (item.teacherName || '').trim().toLowerCase();
    const itemId = (item.teacherId || '').trim().toLowerCase();

    if (teacherScope === 'all') return true;
    if (teacherScope === 'me') {
      if (myEmailLower && (itemEmail === myEmailLower || itemId === myEmailLower)) return true;
      if (myNameLower && (itemName === myNameLower || itemId === myNameLower)) return true;
      return false;
    }
    if (teacherScope === 'team') {
      if (itemEmail && myUidsLower.has(itemEmail)) return true;
      if (itemId && myUidsLower.has(itemId)) return true;
      if (myNameLower && itemName === myNameLower) return true;
      return false;
    }
    // Specific teacher selected by admin (can be email or name key)
    const targetKey = teacherScope.trim().toLowerCase();
    const matchedOption = teacherOptions.find(o => o.key === targetKey || o.email === targetKey || (o.name || '').toLowerCase() === targetKey);
    if (matchedOption) {
      const optEmail = (matchedOption.email || '').toLowerCase();
      const optName = (matchedOption.name || '').toLowerCase();
      if (optEmail && (itemEmail === optEmail || itemId === optEmail)) return true;
      if (optName && (itemName === optName || itemId === optName)) return true;
    }
    return itemEmail === targetKey || itemName === targetKey || itemId === targetKey;
  };

  // Compute timeline startMs and endMs bounds
  const timelineBounds = useMemo(() => {
    const now = new Date();
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
    const dayMs = 24 * 60 * 60 * 1000;

    if (timelinePreset === 'today') {
      return {
        startMs: todayStart,
        endMs: todayEnd,
        label: `Today (${now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })})`,
        daysCount: 1
      };
    }
    if (timelinePreset === '7days') {
      const start = todayStart - 6 * dayMs;
      return {
        startMs: start,
        endMs: todayEnd,
        label: `Last 7 Days (${new Date(start).toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })})`,
        daysCount: 7
      };
    }
    if (timelinePreset === '14days') {
      const start = todayStart - 13 * dayMs;
      return {
        startMs: start,
        endMs: todayEnd,
        label: `Last 14 Days (${new Date(start).toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })})`,
        daysCount: 14
      };
    }
    if (timelinePreset === '30days') {
      const start = todayStart - 29 * dayMs;
      return {
        startMs: start,
        endMs: todayEnd,
        label: `Last 30 Days (${new Date(start).toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })})`,
        daysCount: 30
      };
    }
    if (timelinePreset === '90days') {
      const start = todayStart - 89 * dayMs;
      return {
        startMs: start,
        endMs: todayEnd,
        label: `Last 90 Days / Quarter (${new Date(start).toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })})`,
        daysCount: 90
      };
    }
    if (timelinePreset === 'custom') {
      const startParts = (customStartDate || '').split('-').map(Number);
      const endParts = (customEndDate || '').split('-').map(Number);
      const startD = startParts.length === 3 ? new Date(startParts[0], startParts[1] - 1, startParts[2], 0, 0, 0, 0) : new Date(todayStart - 6 * dayMs);
      const endD = endParts.length === 3 ? new Date(endParts[0], endParts[1] - 1, endParts[2], 23, 59, 59, 999) : new Date(todayEnd);
      const sMs = isNaN(startD.getTime()) ? todayStart - 6 * dayMs : startD.getTime();
      const eMs = isNaN(endD.getTime()) ? todayEnd : Math.max(sMs, endD.getTime());
      const days = Math.max(1, Math.round((eMs - sMs) / dayMs));
      return {
        startMs: sMs,
        endMs: eMs,
        label: `Custom Range (${new Date(sMs).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} – ${new Date(eMs).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })})`,
        daysCount: days
      };
    }
    return {
      startMs: 0,
      endMs: Infinity,
      label: 'All Time',
      daysCount: null
    };
  }, [timelinePreset, customStartDate, customEndDate]);

  // Clear selectedDayKey when preset or dates change
  useEffect(() => {
    setSelectedDayKey(null);
    setLogPage(0);
  }, [timelinePreset, customStartDate, customEndDate, teacherScope, homeroomFilter, reasonFilter, searchTerm]);

  // All tickets belonging to the teacherScope (before timeline/homeroom/reason filter)
  const scopedTickets = useMemo(() => {
    return tickets.filter(matchesTeacherScope).map(t => {
      const tsMs = getTicketTimestampMs(t);
      const studentObj = studentMap.get((t.recipient || '').trim().toLowerCase());
      return {
        ...t,
        entryType: 'regular',
        timestampMs: tsMs,
        dayKey: toLocalDateKey(tsMs),
        studentId: studentObj?.id || '',
        grade: studentObj?.grade || 'Unassigned',
        homeroom: studentObj?.homeroom || (t.recipientType === 'class' ? t.recipient.split(' (Whole Class)')[0] : 'Unassigned'),
        teacherName: t.teacherName || profile?.name || 'Teacher',
        teacherEmail: t.teacherEmail || profile?.email || ''
      };
    });
  }, [tickets, teacherScope, studentMap, profile, myUidsLower, teacherOptions]);

  const scopedGoldenTickets = useMemo(() => {
    return goldenTickets.filter(matchesTeacherScope).map(g => {
      const tsMs = getTicketTimestampMs(g);
      return {
        ...g,
        entryType: 'golden',
        recipient: g.className,
        recipientType: 'class',
        reason: 'Golden Ticket',
        timestampMs: tsMs,
        dayKey: toLocalDateKey(tsMs),
        studentId: '',
        grade: '',
        homeroom: g.className || 'Unassigned',
        teacherName: g.teacherName || profile?.name || 'Teacher',
        teacherEmail: g.teacherEmail || profile?.email || ''
      };
    });
  }, [goldenTickets, teacherScope, profile, myUidsLower, teacherOptions]);

  // Available homerooms across scoped tickets + teacher's own homeroom
  const availableHomerooms = useMemo(() => {
    const set = new Set();
    if (profile?.role === 'homeroom' && profile?.name) set.add(profile.name);
    if (defaultHomeroom && defaultHomeroom !== 'all') set.add(defaultHomeroom);
    students.forEach(s => { if (s.homeroom) set.add(s.homeroom); });
    scopedTickets.forEach(t => { if (t.homeroom && t.homeroom !== 'Unassigned') set.add(t.homeroom); });
    scopedGoldenTickets.forEach(g => { if (g.homeroom && g.homeroom !== 'Unassigned') set.add(g.homeroom); });
    return Array.from(set).sort();
  }, [students, scopedTickets, scopedGoldenTickets, profile, defaultHomeroom]);

  // Filter by timeline & homeroom & search (before reasonFilter so we can show accurate reason breakdown for the timeline)
  const timelineFilteredTickets = useMemo(() => {
    return scopedTickets.filter(t => {
      if (t.timestampMs < timelineBounds.startMs || t.timestampMs > timelineBounds.endMs) return false;
      if (selectedDayKey && t.dayKey !== selectedDayKey) return false;
      if (homeroomFilter !== 'all' && !matchHomeroom(t.homeroom, homeroomFilter)) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matchRec = (t.recipient || '').toLowerCase().includes(q);
        const matchHr = (t.homeroom || '').toLowerCase().includes(q);
        const matchId = String(t.studentId || '').toLowerCase().includes(q);
        const matchTeach = (t.teacherName || '').toLowerCase().includes(q);
        if (!matchRec && !matchHr && !matchId && !matchTeach) return false;
      }
      return true;
    });
  }, [scopedTickets, timelineBounds, selectedDayKey, homeroomFilter, searchTerm]);

  const timelineFilteredGolden = useMemo(() => {
    return scopedGoldenTickets.filter(g => {
      if (g.timestampMs < timelineBounds.startMs || g.timestampMs > timelineBounds.endMs) return false;
      if (selectedDayKey && g.dayKey !== selectedDayKey) return false;
      if (homeroomFilter !== 'all' && !matchHomeroom(g.homeroom, homeroomFilter)) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matchRec = (g.recipient || '').toLowerCase().includes(q);
        const matchTeach = (g.teacherName || '').toLowerCase().includes(q);
        if (!matchRec && !matchTeach) return false;
      }
      return true;
    });
  }, [scopedGoldenTickets, timelineBounds, selectedDayKey, homeroomFilter, searchTerm]);

  // Apply reasonFilter for the final displayed ticket list
  const finalRegularTickets = useMemo(() => {
    if (reasonFilter === 'golden') return [];
    if (reasonFilter === 'all') return timelineFilteredTickets;
    return timelineFilteredTickets.filter(t => t.reason === reasonFilter);
  }, [timelineFilteredTickets, reasonFilter]);

  const finalGoldenTickets = useMemo(() => {
    if (reasonFilter === 'all' || reasonFilter === 'golden') return timelineFilteredGolden;
    return [];
  }, [timelineFilteredGolden, reasonFilter]);

  const combinedLogEntries = useMemo(() => {
    return [...finalRegularTickets, ...finalGoldenTickets].sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
  }, [finalRegularTickets, finalGoldenTickets]);

  // Determine the target roster for coverage & "Who Needs Recognition?" actionable insights
  const targetRosterStudents = useMemo(() => {
    if (homeroomFilter !== 'all') {
      return students.filter(s => matchHomeroom(s.homeroom, homeroomFilter));
    }
    if (profile?.role === 'homeroom' && profile?.name) {
      return students.filter(s => matchHomeroom(s.homeroom, profile.name));
    }
    return students;
  }, [students, homeroomFilter, profile]);

  const targetRosterLabel = useMemo(() => {
    if (homeroomFilter !== 'all') return `${homeroomFilter}'s Class`;
    if (profile?.role === 'homeroom' && profile?.name) return `${profile.name}'s Homeroom`;
    return 'School Roster';
  }, [homeroomFilter, profile]);

  // KPI & Reason Summary for the timeline
  const summaryStats = useMemo(() => {
    const counts = { Respectful: 0, Responsible: 0, Determined: 0 };
    const uniqueStudents = new Set();
    const uniqueClasses = new Set();
    const activeDays = new Set();

    timelineFilteredTickets.forEach(t => {
      if (counts[t.reason] !== undefined) counts[t.reason]++;
      const isClassRecipient = String(t.recipientType || '').toLowerCase() === 'class';
      if (!isClassRecipient && t.recipient) {
        uniqueStudents.add(t.recipient.trim().toLowerCase());
      }
      if (t.homeroom && t.homeroom !== 'Unassigned') {
        uniqueClasses.add(t.homeroom);
      }
      if (t.dayKey) activeDays.add(t.dayKey);
    });

    const totalRegular = timelineFilteredTickets.length;
    const totalGolden = timelineFilteredGolden.length;

    // Roster coverage
    const rosterNamesLower = new Set(targetRosterStudents.map(s => (s.name || '').trim().toLowerCase()).filter(Boolean));
    let recognizedInRoster = 0;
    rosterNamesLower.forEach(nameLower => {
      if (uniqueStudents.has(nameLower)) recognizedInRoster++;
    });
    const coveragePct = rosterNamesLower.size > 0 ? Math.round((recognizedInRoster / rosterNamesLower.size) * 100) : 0;

    // Unrecognized students in target roster
    const unrecognizedStudents = targetRosterStudents.filter(s => {
      const nl = (s.name || '').trim().toLowerCase();
      return nl && !uniqueStudents.has(nl);
    });

    // Least & Most awarded PBIS traits
    const traitEntries = [
      { key: 'Respectful', count: counts.Respectful, pct: totalRegular > 0 ? Math.round((counts.Respectful / totalRegular) * 100) : 0, icon: '🤝', color: 'blue' },
      { key: 'Responsible', count: counts.Responsible, pct: totalRegular > 0 ? Math.round((counts.Responsible / totalRegular) * 100) : 0, icon: '📋', color: 'amber' },
      { key: 'Determined', count: counts.Determined, pct: totalRegular > 0 ? Math.round((counts.Determined / totalRegular) * 100) : 0, icon: '🔥', color: 'purple' }
    ];
    const sortedTraits = [...traitEntries].sort((a, b) => b.count - a.count);
    const topTrait = sortedTraits[0];
    const leastTrait = sortedTraits[sortedTraits.length - 1];

    const avgPerActiveDay = activeDays.size > 0 ? (totalRegular / activeDays.size) : 0;

    return {
      totalRegular,
      totalGolden,
      counts,
      traitEntries,
      topTrait,
      leastTrait,
      uniqueStudentsCount: uniqueStudents.size,
      uniqueClassesCount: uniqueClasses.size,
      activeDaysCount: activeDays.size,
      avgPerActiveDay,
      rosterTotal: rosterNamesLower.size,
      recognizedInRoster,
      coveragePct,
      unrecognizedStudents
    };
  }, [timelineFilteredTickets, timelineFilteredGolden, targetRosterStudents]);

  // Student-by-Student Breakdown in the selected timeline (includes ALL students recognized regardless of class)
  const studentBreakdown = useMemo(() => {
    const map = new Map();

    // Optionally seed with target roster if includeZeroStudents is toggled on
    if (includeZeroStudents) {
      targetRosterStudents.forEach(s => {
        if (!s || !s.name) return;
        if (searchTerm.trim()) {
          const q = searchTerm.trim().toLowerCase();
          if (
            !s.name.toLowerCase().includes(q) &&
            !(s.homeroom || '').toLowerCase().includes(q) &&
            !String(s.id || '').toLowerCase().includes(q)
          ) {
            return;
          }
        }
        const key = s.name.trim().toLowerCase();
        map.set(key, {
          name: s.name,
          studentId: s.id || '',
          grade: s.grade || 'Unassigned',
          homeroom: s.homeroom || 'Unassigned',
          total: 0,
          Respectful: 0,
          Responsible: 0,
          Determined: 0,
          lastAwardedMs: 0
        });
      });
    }

    finalRegularTickets.forEach(t => {
      const isClassRecipient = String(t.recipientType || '').toLowerCase() === 'class';
      if (isClassRecipient || !t.recipient) return;
      const key = t.recipient.trim().toLowerCase();
      if (!map.has(key)) {
        const sObj = studentMap.get(key);
        map.set(key, {
          name: t.recipient,
          studentId: sObj?.id || t.studentId || '',
          grade: sObj?.grade || t.grade || 'Unassigned',
          homeroom: sObj?.homeroom || t.homeroom || 'Unassigned',
          total: 0,
          Respectful: 0,
          Responsible: 0,
          Determined: 0,
          lastAwardedMs: 0
        });
      }
      const rec = map.get(key);
      rec.total++;
      if (rec[t.reason] !== undefined) rec[t.reason]++;
      if (t.timestampMs > rec.lastAwardedMs) rec.lastAwardedMs = t.timestampMs;
    });

    const list = Array.from(map.values());
    list.sort((a, b) => {
      if (studentSort === 'least') {
        if (a.total !== b.total) return a.total - b.total;
        return a.name.localeCompare(b.name);
      }
      if (studentSort === 'name') {
        return getLastName(a.name).localeCompare(getLastName(b.name)) || a.name.localeCompare(b.name);
      }
      if (b.total !== a.total) return b.total - a.total;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [finalRegularTickets, targetRosterStudents, includeZeroStudents, searchTerm, studentMap, studentSort]);

  // Daily Timeline Series (for visual bar chart and daily table)
  const dailyTimelineSeries = useMemo(() => {
    const dayMap = new Map();

    // If preset is <= 30 days (and not 'all'), pre-populate each calendar day in the window so gaps are visible
    const dayMs = 24 * 60 * 60 * 1000;
    if (timelineBounds.daysCount && timelineBounds.daysCount <= 31 && timelineBounds.startMs > 0 && timelineBounds.endMs < Infinity) {
      const startDay = new Date(timelineBounds.startMs);
      startDay.setHours(0, 0, 0, 0);
      const endDay = new Date(timelineBounds.endMs);
      endDay.setHours(0, 0, 0, 0);
      for (let cur = new Date(startDay); cur.getTime() <= endDay.getTime(); cur.setDate(cur.getDate() + 1)) {
        const key = toLocalDateKey(cur.getTime());
        dayMap.set(key, {
          dayKey: key,
          dateObj: new Date(cur.getTime()),
          Respectful: 0,
          Responsible: 0,
          Determined: 0,
          golden: 0,
          total: 0,
          students: new Set()
        });
      }
    }

    // Use scoped tickets within timelineBounds (ignoring selectedDayKey so chart shows all days in range)
    scopedTickets.forEach(t => {
      if (t.timestampMs < timelineBounds.startMs || t.timestampMs > timelineBounds.endMs) return;
      if (homeroomFilter !== 'all' && !matchHomeroom(t.homeroom, homeroomFilter)) return;
      if (reasonFilter !== 'all' && reasonFilter !== 'golden' && t.reason !== reasonFilter) return;
      if (reasonFilter === 'golden') return;
      if (!t.dayKey) return;
      if (!dayMap.has(t.dayKey)) {
        const parts = t.dayKey.split('-').map(Number);
        dayMap.set(t.dayKey, {
          dayKey: t.dayKey,
          dateObj: new Date(parts[0], parts[1] - 1, parts[2]),
          Respectful: 0,
          Responsible: 0,
          Determined: 0,
          golden: 0,
          total: 0,
          students: new Set()
        });
      }
      const entry = dayMap.get(t.dayKey);
      if (entry[t.reason] !== undefined) entry[t.reason]++;
      entry.total++;
      if (t.recipient) entry.students.add(t.recipient.toLowerCase());
    });

    scopedGoldenTickets.forEach(g => {
      if (g.timestampMs < timelineBounds.startMs || g.timestampMs > timelineBounds.endMs) return;
      if (homeroomFilter !== 'all' && !matchHomeroom(g.homeroom, homeroomFilter)) return;
      if (reasonFilter !== 'all' && reasonFilter !== 'golden') return;
      if (!g.dayKey) return;
      if (!dayMap.has(g.dayKey)) {
        const parts = g.dayKey.split('-').map(Number);
        dayMap.set(g.dayKey, {
          dayKey: g.dayKey,
          dateObj: new Date(parts[0], parts[1] - 1, parts[2]),
          Respectful: 0,
          Responsible: 0,
          Determined: 0,
          golden: 0,
          total: 0,
          students: new Set()
        });
      }
      const entry = dayMap.get(g.dayKey);
      entry.golden++;
    });

    return Array.from(dayMap.values())
      .map(d => ({
        ...d,
        uniqueStudents: d.students.size
      }))
      .sort((a, b) => a.dayKey.localeCompare(b.dayKey));
  }, [scopedTickets, scopedGoldenTickets, timelineBounds, homeroomFilter, reasonFilter]);

  // Quick Award Handler directly from the Timeline Report
  const handleQuickAward = async (studentName, reason) => {
    if (!profile || !studentName) return;
    setSubmittingStudent(`${studentName}_${reason}`);
    try {
      await addDoc(collection(db, 'tickets'), {
        teacherId: profile.email || profile.name,
        teacherName: profile.name,
        recipient: studentName,
        recipientType: 'student',
        reason,
        timestamp: serverTimestamp()
      });
      if (showToast) showToast(`Awarded ${reason} ticket to ${studentName}!`);
    } catch (e) {
      console.error(e);
      if (showToast) showToast('Error awarding ticket.');
    } finally {
      setSubmittingStudent(null);
    }
  };

  // Batch Award All Unrecognized Present Students
  const handleBatchAwardUnrecognized = async () => {
    const presentUnrecognized = summaryStats.unrecognizedStudents.filter(s => !absentStudents.has(s.name));
    if (presentUnrecognized.length === 0) {
      if (showToast) showToast('No present unrecognized students to award.');
      return;
    }
    setIsBatchAwarding(true);
    try {
      const payload = presentUnrecognized.map(s => ({
        teacherId: profile.email || profile.name,
        teacherName: profile.name,
        recipient: s.name,
        recipientType: 'student',
        reason: batchAwardReason,
        timestamp: serverTimestamp()
      }));
      await addDocsBatch('tickets', payload);
      if (showToast) {
        showToast(`Awarded ${batchAwardReason} tickets to ${presentUnrecognized.length} unrecognized student${presentUnrecognized.length !== 1 ? 's' : ''}!`);
      }
    } catch (e) {
      console.error(e);
      if (showToast) showToast('Error awarding batch tickets.');
    } finally {
      setIsBatchAwarding(false);
    }
  };

  const handleDeleteEntry = async (entry) => {
    try {
      if (entry.entryType === 'golden') {
        await deleteDoc(doc(db, 'goldenTickets', entry.id));
        if (showToast) showToast(`Removed Golden Ticket from ${entry.recipient}.`);
      } else {
        await deleteDoc(doc(db, 'tickets', entry.id));
        if (showToast) showToast(`Removed ticket from ${entry.recipient}.`);
      }
    } catch (e) {
      console.error(e);
      if (showToast) showToast('Error removing ticket.');
    }
  };

  // --- CSV Export Helpers ---
  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const downloadCsvFile = (filename, content) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (showToast) showToast(`Exported ${filename}!`);
    setShowExportMenu(false);
  };

  const getScopeTitle = () => {
    if (teacherScope === 'me') return `${profile?.name || 'Teacher'} (${profile?.email || ''})`;
    if (teacherScope === 'team') return `${profile?.name || 'Teacher'} & Co-Teachers`;
    if (teacherScope === 'all') return 'All Teachers (School-Wide)';
    const opt = teacherOptions.find(o => o.key === teacherScope);
    return opt ? `${opt.name} (${opt.email})` : teacherScope;
  };

  // 1. Export Itemized Tickets CSV (Within Set Timeline)
  const handleExportItemizedCSV = () => {
    const dateStr = toLocalDateKey(Date.now());
    let csv = `Date,Time,Teacher Name,Teacher Email,Recipient,Recipient Type,Student ID,Grade,Homeroom,PBIS Reason / Ticket Type\n`;
    combinedLogEntries.forEach(t => {
      const d = t.timestampMs ? new Date(t.timestampMs) : new Date();
      const dText = isNaN(d.getTime()) ? '' : d.toLocaleDateString();
      const tText = isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      csv += `${escapeCsv(dText)},${escapeCsv(tText)},${escapeCsv(t.teacherName)},${escapeCsv(t.teacherEmail)},${escapeCsv(t.recipient)},${escapeCsv(t.recipientType)},${escapeCsv(t.studentId)},${escapeCsv(t.grade)},${escapeCsv(t.homeroom)},${escapeCsv(t.reason)}\n`;
    });
    downloadCsvFile(`RRD_Tickets_Timeline_Log_${timelinePreset}_${dateStr}.csv`, csv);
  };

  // 2. Export Student Summary CSV (Within Set Timeline)
  const handleExportStudentSummaryCSV = () => {
    const dateStr = toLocalDateKey(Date.now());
    let csv = `Student Name,Student ID,Grade,Homeroom,Total Tickets in Timeline,Respectful,Responsible,Determined,Last Recognized Date,Recognition Status\n`;
    studentBreakdown.forEach(s => {
      const lastDate = s.lastAwardedMs ? new Date(s.lastAwardedMs).toLocaleDateString() : 'None in Period';
      const status = s.total > 0 ? 'Recognized' : 'Needs Recognition (0 in Period)';
      csv += `${escapeCsv(s.name)},${escapeCsv(s.studentId)},${escapeCsv(s.grade)},${escapeCsv(s.homeroom)},${s.total},${s.Respectful},${s.Responsible},${s.Determined},${escapeCsv(lastDate)},${escapeCsv(status)}\n`;
    });
    downloadCsvFile(`RRD_Student_Recognition_Summary_${timelinePreset}_${dateStr}.csv`, csv);
  };

  // 3. Export Full Comprehensive Timeline Report CSV
  const handleExportFullReportCSV = () => {
    const dateStr = toLocalDateKey(Date.now());
    let csv = `ROLLING RIDGE ELEMENTARY - TEACHER TICKET TIMELINE & RECOGNITION REPORT\n`;
    csv += `Exported On,${escapeCsv(new Date().toLocaleString())}\n`;
    csv += `Teacher Scope,${escapeCsv(getScopeTitle())}\n`;
    csv += `Timeline Window,${escapeCsv(timelineBounds.label)}\n`;
    csv += `Class / Homeroom Filter,${escapeCsv(homeroomFilter === 'all' ? 'All Classes' : homeroomFilter)}\n`;
    csv += `PBIS Value Filter,${escapeCsv(reasonFilter === 'all' ? 'All Values' : reasonFilter)}\n\n`;

    csv += `=== 1. TIMELINE SUMMARY METRICS ===\n`;
    csv += `Metric,Value\n`;
    csv += `Total Behavior Tickets Given,${summaryStats.totalRegular}\n`;
    csv += `Golden Tickets Awarded,${summaryStats.totalGolden}\n`;
    csv += `Unique Students Recognized,${summaryStats.uniqueStudentsCount}\n`;
    csv += `Active Recognition Days,${summaryStats.activeDaysCount}\n`;
    csv += `Average Tickets Per Active Day,${summaryStats.avgPerActiveDay.toFixed(1)}\n`;
    csv += `Target Roster Coverage (${targetRosterLabel}),${escapeCsv(`${summaryStats.recognizedInRoster} / ${summaryStats.rosterTotal} (${summaryStats.coveragePct}%)`)}\n`;
    csv += `Respectful Tickets,${summaryStats.counts.Respectful} (${summaryStats.traitEntries[0].pct}%)\n`;
    csv += `Responsible Tickets,${summaryStats.counts.Responsible} (${summaryStats.traitEntries[1].pct}%)\n`;
    csv += `Determined Tickets,${summaryStats.counts.Determined} (${summaryStats.traitEntries[2].pct}%)\n\n`;

    csv += `=== 2. STUDENT RECOGNITION BREAKDOWN (${targetRosterLabel}) ===\n`;
    csv += `Student Name,Student ID,Grade,Homeroom,Total Tickets in Timeline,Respectful,Responsible,Determined,Last Recognized Date,Status\n`;
    studentBreakdown.forEach(s => {
      const lastDate = s.lastAwardedMs ? new Date(s.lastAwardedMs).toLocaleDateString() : 'None in Period';
      const status = s.total > 0 ? 'Recognized' : 'Needs Recognition';
      csv += `${escapeCsv(s.name)},${escapeCsv(s.studentId)},${escapeCsv(s.grade)},${escapeCsv(s.homeroom)},${s.total},${s.Respectful},${s.Responsible},${s.Determined},${escapeCsv(lastDate)},${escapeCsv(status)}\n`;
    });
    csv += `\n`;

    csv += `=== 3. DAILY ACTIVITY TIMELINE ===\n`;
    csv += `Date,Total Behavior Tickets,Unique Students,Respectful,Responsible,Determined,Golden Tickets\n`;
    [...dailyTimelineSeries].reverse().forEach(d => {
      csv += `${escapeCsv(d.dayKey)},${d.total},${d.uniqueStudents},${d.Respectful},${d.Responsible},${d.Determined},${d.golden}\n`;
    });
    csv += `\n`;

    csv += `=== 4. ITEMIZED TICKETS AWARDED IN TIMELINE ===\n`;
    csv += `Date,Time,Teacher Name,Teacher Email,Recipient,Recipient Type,Student ID,Grade,Homeroom,PBIS Reason\n`;
    combinedLogEntries.forEach(t => {
      const d = t.timestampMs ? new Date(t.timestampMs) : new Date();
      const dText = isNaN(d.getTime()) ? '' : d.toLocaleDateString();
      const tText = isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      csv += `${escapeCsv(dText)},${escapeCsv(tText)},${escapeCsv(t.teacherName)},${escapeCsv(t.teacherEmail)},${escapeCsv(t.recipient)},${escapeCsv(t.recipientType)},${escapeCsv(t.studentId)},${escapeCsv(t.grade)},${escapeCsv(t.homeroom)},${escapeCsv(t.reason)}\n`;
    });

    downloadCsvFile(`RRD_Full_Teacher_Ticket_Report_${timelinePreset}_${dateStr}.csv`, csv);
  };

  // Trigger Printable View
  const handleOpenPrintableView = () => {
    if (onPrintReport) {
      onPrintReport({
        scopeTitle: getScopeTitle(),
        timelineLabel: timelineBounds.label,
        homeroomLabel: homeroomFilter === 'all' ? 'All Classes' : homeroomFilter,
        targetRosterLabel,
        summaryStats,
        studentBreakdown,
        combinedLogEntries
      });
      setShowExportMenu(false);
    } else {
      window.print();
    }
  };

  const paginatedLog = combinedLogEntries.slice(logPage * LOG_PAGE_SIZE, (logPage + 1) * LOG_PAGE_SIZE);
  const totalLogPages = Math.ceil(combinedLogEntries.length / LOG_PAGE_SIZE);

  const maxDailyCount = useMemo(() => {
    return Math.max(1, ...dailyTimelineSeries.map(d => d.total + d.golden));
  }, [dailyTimelineSeries]);

  const presentUnrecognizedCount = summaryStats.unrecognizedStudents.filter(s => !absentStudents.has(s.name)).length;

  const reportBody = (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white p-5 sm:p-6 rounded-3xl shadow-md border border-emerald-700/60">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="p-2 bg-amber-400/20 border border-amber-300/40 rounded-xl text-amber-300">
                <Calendar className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-display tracking-tight text-white">
                Awarded Tickets Timeline & Export
              </h2>
              <span className="bg-emerald-950/80 text-amber-300 border border-amber-300/40 text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full">
                {timelineBounds.label}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-emerald-100/90 max-w-2xl">
              Review the tickets you have given within your chosen timeline, spot students who need recognition, and export or print reports for conferences and PBIS tracking.
            </p>
          </div>

          {/* Export & Print Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap self-start lg:self-center">
            <button
              type="button"
              onClick={handleExportFullReportCSV}
              className="flex items-center gap-2 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-black px-4 py-2.5 rounded-xl text-xs sm:text-sm shadow-md transition cursor-pointer min-h-[44px]"
              title="Download comprehensive CSV report for the selected timeline"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Export Timeline CSV</span>
            </button>

            {onPrintReport && (
              <button
                type="button"
                onClick={handleOpenPrintableView}
                className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold px-3.5 py-2.5 rounded-xl text-xs sm:text-sm transition cursor-pointer min-h-[44px]"
                title="Open clean printable report view"
              >
                <Printer className="w-4 h-4 text-amber-300" aria-hidden="true" />
                <span>Print / PDF</span>
              </button>
            )}

            {/* Dropdown for specific CSV formats */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowExportMenu(prev => !prev)}
                aria-label="More export options"
                aria-expanded={showExportMenu}
                className="flex items-center justify-center p-2.5 bg-emerald-950/70 hover:bg-emerald-950 text-amber-200 rounded-xl border border-emerald-600 transition cursor-pointer min-h-[44px] min-w-[44px]"
              >
                <ChevronDown className="w-4 h-4" />
              </button>

              {showExportMenu && (
                <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-2xl border border-gray-200 py-2 z-40 text-gray-800 text-xs animate-fade-in">
                  <div className="px-3.5 py-1.5 font-extrabold uppercase text-[10px] text-gray-400 border-b border-gray-100">
                    Export Current Timeline ({timelinePreset.toUpperCase()})
                  </div>
                  <button
                    type="button"
                    onClick={handleExportFullReportCSV}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-emerald-50 text-emerald-950 font-bold flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <div>
                      <div>Full Timeline Report (CSV)</div>
                      <div className="text-[10px] text-gray-400 font-normal">Summary + Student Roster + Daily + Log</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportStudentSummaryCSV}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 text-gray-800 font-bold flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-blue-600 flex-shrink-0" />
                    <div>
                      <div>Student Recognition Summary (CSV)</div>
                      <div className="text-[10px] text-gray-400 font-normal">1 row per student with R/S/D counts</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportItemizedCSV}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 text-gray-800 font-bold flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <div>
                      <div>Itemized Ticket Log Only (CSV)</div>
                      <div className="text-[10px] text-gray-400 font-normal">Every individual ticket in date range</div>
                    </div>
                  </button>
                  {onPrintReport && (
                    <button
                      type="button"
                      onClick={handleOpenPrintableView}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-amber-50 text-amber-950 font-bold flex items-center gap-2.5 transition border-t border-gray-100 cursor-pointer"
                    >
                      <Printer className="w-4 h-4 text-amber-600 flex-shrink-0" />
                      <div>
                        <div>Printable Summary & Report</div>
                        <div className="text-[10px] text-gray-400 font-normal">Print or save as PDF for conferences</div>
                      </div>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Timeline Selector Bar */}
        <div className="mt-5 pt-4 border-t border-emerald-700/60 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Select Timeline Window">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-200 mr-1 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-300" /> Timeline:
              </span>
              {[
                { id: 'today', label: 'Today' },
                { id: '7days', label: 'Last 7 Days' },
                { id: '14days', label: 'Last 14 Days' },
                { id: '30days', label: 'Last 30 Days' },
                { id: '90days', label: 'Last 90 Days' },
                { id: 'all', label: 'All Time' },
                { id: 'custom', label: 'Custom Dates' }
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setTimelinePreset(p.id)}
                  aria-pressed={timelinePreset === p.id}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer min-h-[36px] ${timelinePreset === p.id
                    ? 'bg-amber-400 text-emerald-950 shadow-sm ring-2 ring-white/40'
                    : 'bg-emerald-950/60 hover:bg-emerald-950 text-emerald-100 border border-emerald-700'
                    }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Teacher Scope Switcher (Co-Teachers or Admin Teacher Picker) */}
            {isAdmin ? (
              <div className="flex items-center gap-2 bg-emerald-950/80 border border-emerald-600 px-3 py-1.5 rounded-xl">
                <label htmlFor="admin-teacher-scope" className="text-xs font-bold text-amber-300 whitespace-nowrap">
                  Teacher:
                </label>
                <select
                  id="admin-teacher-scope"
                  value={teacherScope}
                  onChange={e => setTeacherScope(e.target.value)}
                  className="text-xs font-extrabold text-white bg-transparent outline-none cursor-pointer"
                >
                  <option value="me" className="bg-gray-900">My Awarded Tickets ({profile?.name})</option>
                  <option value="all" className="bg-gray-900">All Teachers (School-Wide)</option>
                  {teacherOptions.map(t => (
                    <option key={t.key} value={t.key} className="bg-gray-900">
                      {t.name} ({t.role})
                    </option>
                  ))}
                </select>
              </div>
            ) : hasCoTeachers ? (
              <div className="flex items-center gap-1 bg-emerald-950/70 p-1 rounded-xl border border-emerald-700 self-start">
                <button
                  type="button"
                  onClick={() => setTeacherScope('me')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${teacherScope === 'me' ? 'bg-amber-400 text-emerald-950 font-black' : 'text-emerald-100 hover:text-white'}`}
                >
                  Just Me ({profile?.name})
                </button>
                <button
                  type="button"
                  onClick={() => setTeacherScope('team')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${teacherScope === 'team' ? 'bg-amber-400 text-emerald-950 font-black' : 'text-emerald-100 hover:text-white'}`}
                >
                  Me & Co-Teachers
                </button>
              </div>
            ) : null}
          </div>

          {/* Custom Date Range Pickers */}
          {timelinePreset === 'custom' && (
            <div className="flex flex-wrap items-center gap-3 bg-emerald-950/80 p-3.5 rounded-2xl border border-amber-300/40 animate-fade-in">
              <div className="flex items-center gap-2">
                <label htmlFor="timeline-start-date" className="text-xs font-bold text-amber-200">From:</label>
                <input
                  id="timeline-start-date"
                  type="date"
                  value={customStartDate}
                  onChange={e => setCustomStartDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-white text-navy-950 text-xs font-bold border border-emerald-400 outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="timeline-end-date" className="text-xs font-bold text-amber-200">To:</label>
                <input
                  id="timeline-end-date"
                  type="date"
                  value={customEndDate}
                  onChange={e => setCustomEndDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-white text-navy-950 text-xs font-bold border border-emerald-400 outline-none"
                />
              </div>
              <span className="text-xs text-emerald-200 font-medium">
                ({timelineBounds.daysCount} day{timelineBounds.daysCount !== 1 ? 's' : ''} selected)
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Secondary Filter Bar (Class, PBIS Value, Student Search) */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Class / Homeroom Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-gray-200 rounded-xl px-3 py-2">
            <Users className="w-4 h-4 text-emerald-700" aria-hidden="true" />
            <label htmlFor="timeline-homeroom-filter" className="text-xs font-bold text-gray-500">Student Class:</label>
            <select
              id="timeline-homeroom-filter"
              value={homeroomFilter}
              onChange={e => setHomeroomFilter(e.target.value)}
              className="text-xs font-extrabold text-navy-950 bg-transparent outline-none cursor-pointer"
            >
              <option value="all">All Classes (Every Student Awarded)</option>
              {availableHomerooms.map(h => (
                <option key={h} value={h}>{h}</option>
              ))}
            </select>
          </div>

          {/* PBIS Value Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-gray-200 rounded-xl px-3 py-2">
            <Filter className="w-4 h-4 text-emerald-700" aria-hidden="true" />
            <label htmlFor="timeline-reason-filter" className="text-xs font-bold text-gray-500">PBIS Value:</label>
            <select
              id="timeline-reason-filter"
              value={reasonFilter}
              onChange={e => setReasonFilter(e.target.value)}
              className="text-xs font-extrabold text-navy-950 bg-transparent outline-none cursor-pointer"
            >
              <option value="all">All Ticket Types</option>
              <option value="Respectful">🤝 Respectful</option>
              <option value="Responsible">📋 Responsible</option>
              <option value="Determined">🔥 Determined</option>
              <option value="golden">⭐ Golden Tickets</option>
            </select>
          </div>

          {selectedDayKey && (
            <button
              type="button"
              onClick={() => setSelectedDayKey(null)}
              className="flex items-center gap-1.5 bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer hover:bg-amber-200 transition"
            >
              <span>Date: {selectedDayKey}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Search Input */}
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search student name, ID, or class..."
            aria-label="Search tickets by student name, ID, or class"
            className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Helpful notice if 0 tickets in current preset but teacher has older tickets */}
      {summaryStats.totalRegular === 0 && summaryStats.totalGolden === 0 && timelinePreset !== 'all' && scopedTickets.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Info className="w-5 h-5 text-amber-600 flex-shrink-0" />
            <div className="text-xs text-amber-900">
              <span className="font-black">No tickets found in {timelineBounds.label}.</span> You have <span className="font-bold">{scopedTickets.length} total ticket{scopedTickets.length !== 1 ? 's' : ''}</span> recorded across all time.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTimelinePreset('all')}
            className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-xl text-xs transition cursor-pointer flex-shrink-0"
          >
            View All Time ({scopedTickets.length})
          </button>
        </div>
      )}

      {/* 4 Accessible KPI Spotlight Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Tickets Given */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-extrabold text-gray-500 uppercase tracking-wider">Tickets Given</span>
            <span className="p-2 bg-emerald-100 text-emerald-800 rounded-xl"><Ticket className="w-4 h-4" /></span>
          </div>
          <div className="flex items-baseline gap-2 my-1">
            <span className="text-3xl font-black text-navy-950">{summaryStats.totalRegular}</span>
            {summaryStats.totalGolden > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300">
                <Star className="w-3 h-3 fill-amber-400 text-amber-600" />
                +{summaryStats.totalGolden} Golden
              </span>
            )}
          </div>
          <div className="text-[11px] text-gray-500 font-medium">
            {summaryStats.activeDaysCount > 0
              ? `${summaryStats.avgPerActiveDay.toFixed(1)} avg/day across ${summaryStats.activeDaysCount} active day${summaryStats.activeDaysCount !== 1 ? 's' : ''}`
              : 'No ticket activity in this window'}
          </div>
        </div>

        {/* Card 2: Students Recognized & Roster Coverage */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-extrabold text-gray-500 uppercase tracking-wider">Students Recognized</span>
            <span className="p-2 bg-blue-100 text-blue-800 rounded-xl"><Users className="w-4 h-4" /></span>
          </div>
          <div className="flex items-baseline gap-2 my-1 flex-wrap">
            <span className="text-3xl font-black text-navy-950">{summaryStats.uniqueStudentsCount}</span>
            {summaryStats.uniqueClassesCount > 0 && (
              <span className="text-xs font-extrabold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200">
                Across {summaryStats.uniqueClassesCount} class{summaryStats.uniqueClassesCount !== 1 ? 'es' : ''}
              </span>
            )}
          </div>
          {summaryStats.rosterTotal > 0 ? (
            <div className="space-y-1">
              <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, summaryStats.coveragePct)}%` }}
                />
              </div>
              <div className="text-[11px] text-gray-500 font-medium">
                {summaryStats.recognizedInRoster} of {summaryStats.rosterTotal} in {targetRosterLabel} ({summaryStats.coveragePct}%)
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-gray-500 font-medium">Unique student recipients across all classes</div>
          )}
        </div>

        {/* Card 3: PBIS Value Breakdown */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-extrabold text-gray-500 uppercase tracking-wider">PBIS Value Balance</span>
            <span className="p-2 bg-purple-100 text-purple-800 rounded-xl"><PieChart className="w-4 h-4" /></span>
          </div>
          {summaryStats.totalRegular > 0 ? (
            <>
              <div className="flex rounded-full overflow-hidden h-3.5 bg-gray-100 my-2" role="img" aria-label={`Respectful ${summaryStats.counts.Respectful}, Responsible ${summaryStats.counts.Responsible}, Determined ${summaryStats.counts.Determined}`}>
                {summaryStats.counts.Respectful > 0 && (
                  <div className="bg-blue-500 transition-all" style={{ width: `${(summaryStats.counts.Respectful / summaryStats.totalRegular) * 100}%` }} title={`Respectful: ${summaryStats.counts.Respectful}`} />
                )}
                {summaryStats.counts.Responsible > 0 && (
                  <div className="bg-amber-500 transition-all" style={{ width: `${(summaryStats.counts.Responsible / summaryStats.totalRegular) * 100}%` }} title={`Responsible: ${summaryStats.counts.Responsible}`} />
                )}
                {summaryStats.counts.Determined > 0 && (
                  <div className="bg-purple-500 transition-all" style={{ width: `${(summaryStats.counts.Determined / summaryStats.totalRegular) * 100}%` }} title={`Determined: ${summaryStats.counts.Determined}`} />
                )}
              </div>
              <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200" title="Respectful">
                  🤝 R: {summaryStats.counts.Respectful} ({summaryStats.traitEntries[0].pct}%)
                </span>
                <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200" title="Responsible">
                  📋 S: {summaryStats.counts.Responsible} ({summaryStats.traitEntries[1].pct}%)
                </span>
                <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200" title="Determined">
                  🔥 D: {summaryStats.counts.Determined} ({summaryStats.traitEntries[2].pct}%)
                </span>
              </div>
            </>
          ) : (
            <div className="text-xs text-gray-400 italic py-3">Award tickets to see your R/S/D balance.</div>
          )}
        </div>

        {/* Card 4: Actionable Insight / Focus Tip */}
        <div className="bg-gradient-to-br from-amber-50 to-emerald-50 p-4 rounded-2xl border border-emerald-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-extrabold text-emerald-900 uppercase tracking-wider">Actionable Insight</span>
            <span className="p-2 bg-white text-emerald-700 rounded-xl shadow-2xs"><Sparkles className="w-4 h-4" /></span>
          </div>
          {summaryStats.totalRegular > 0 ? (
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold text-navy-950">
                {summaryStats.leastTrait.icon} Focus Opportunity: <span className="underline decoration-amber-500">{summaryStats.leastTrait.key}</span> ({summaryStats.leastTrait.pct}%)
              </div>
              <p className="text-[11px] text-gray-600 leading-snug">
                {summaryStats.unrecognizedStudents.length > 0
                  ? `${summaryStats.unrecognizedStudents.length} student${summaryStats.unrecognizedStudents.length !== 1 ? 's' : ''} in ${targetRosterLabel} haven't received a ticket in this timeline yet.`
                  : `Awesome! Every student in ${targetRosterLabel} has been recognized in this timeline!`}
              </p>
            </div>
          ) : (
            <p className="text-xs text-gray-600 leading-snug my-auto">
              Use the quick-award buttons below to recognize students for being Respectful, Responsible, or Determined!
            </p>
          )}
        </div>
      </div>

      {/* Actionable Panel: "Who Needs Recognition?" Roster Equity Bar */}
      {targetRosterStudents.length > 0 && targetRosterStudents.length <= 60 && (
        <div className={`rounded-2xl p-4 sm:p-5 border transition ${summaryStats.unrecognizedStudents.length === 0
          ? 'bg-emerald-50/80 border-emerald-200'
          : 'bg-white border-amber-200 shadow-2xs'
          }`}>
          {summaryStats.unrecognizedStudents.length === 0 ? (
            <div className="flex items-center gap-3 text-emerald-900">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 flex-shrink-0" />
              <div>
                <h3 className="text-sm font-black">100% Class Recognition Achieved in {timelineBounds.label}!</h3>
                <p className="text-xs text-emerald-700">Every student in {targetRosterLabel} ({summaryStats.rosterTotal} students) has earned at least one ticket during this timeline.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300">
                      Actionable Equity Check
                    </span>
                    <h3 className="text-sm font-black text-navy-950">
                      Students Not Yet Recognized in This Timeline ({summaryStats.unrecognizedStudents.length})
                    </h3>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Tap <strong className="text-blue-700">+R</strong> (Respectful), <strong className="text-amber-700">+S</strong> (Responsible), or <strong className="text-purple-700">+D</strong> (Determined) to recognize a student right now, or batch-award all present unrecognized students.
                  </p>
                </div>

                {/* Batch Award Unrecognized Controls */}
                {presentUnrecognizedCount > 0 && (
                  <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
                    <select
                      value={batchAwardReason}
                      onChange={e => setBatchAwardReason(e.target.value)}
                      aria-label="Select PBIS reason for batch award"
                      className="text-xs font-bold border border-gray-300 rounded-xl px-2.5 py-2 bg-slate-50 text-navy-950 outline-none"
                    >
                      <option value="Respectful">🤝 Respectful</option>
                      <option value="Responsible">📋 Responsible</option>
                      <option value="Determined">🔥 Determined</option>
                    </select>
                    <button
                      type="button"
                      disabled={isBatchAwarding}
                      onClick={handleBatchAwardUnrecognized}
                      className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-black px-3.5 py-2 rounded-xl text-xs shadow-xs transition cursor-pointer disabled:opacity-50 min-h-[38px]"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>
                        {isBatchAwarding
                          ? 'Awarding...'
                          : `Award All ${presentUnrecognizedCount} Unrecognized`}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Chips Grid for Unrecognized Students */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {(showAllUnrecognized ? summaryStats.unrecognizedStudents : summaryStats.unrecognizedStudents.slice(0, 8)).map(st => {
                  const isAbsent = absentStudents.has(st.name);
                  return (
                    <div
                      key={st.id || st.name}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${isAbsent ? 'bg-red-50/40 border-red-200 opacity-60' : 'bg-slate-50/80 border-slate-200 hover:border-emerald-300'
                        }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-navy-950 truncate" title={st.name}>
                          {st.name}
                        </div>
                        <div className="text-[10px] text-gray-400 truncate">
                          {st.homeroom} {isAbsent ? '• Absent' : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          disabled={isAbsent || submittingStudent === `${st.name}_Respectful`}
                          onClick={() => handleQuickAward(st.name, 'Respectful')}
                          title={`Award Respectful ticket to ${st.name}`}
                          aria-label={`Award Respectful ticket to ${st.name}`}
                          className="px-2 py-1 rounded-lg bg-blue-100 hover:bg-blue-600 text-blue-800 hover:text-white font-black text-[10px] transition cursor-pointer disabled:opacity-40"
                        >
                          +R
                        </button>
                        <button
                          type="button"
                          disabled={isAbsent || submittingStudent === `${st.name}_Responsible`}
                          onClick={() => handleQuickAward(st.name, 'Responsible')}
                          title={`Award Responsible ticket to ${st.name}`}
                          aria-label={`Award Responsible ticket to ${st.name}`}
                          className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-500 text-amber-900 hover:text-white font-black text-[10px] transition cursor-pointer disabled:opacity-40"
                        >
                          +S
                        </button>
                        <button
                          type="button"
                          disabled={isAbsent || submittingStudent === `${st.name}_Determined`}
                          onClick={() => handleQuickAward(st.name, 'Determined')}
                          title={`Award Determined ticket to ${st.name}`}
                          aria-label={`Award Determined ticket to ${st.name}`}
                          className="px-2 py-1 rounded-lg bg-purple-100 hover:bg-purple-600 text-purple-800 hover:text-white font-black text-[10px] transition cursor-pointer disabled:opacity-40"
                        >
                          +D
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {summaryStats.unrecognizedStudents.length > 8 && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAllUnrecognized(prev => !prev)}
                    className="text-xs font-bold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                  >
                    {showAllUnrecognized
                      ? 'Show Fewer'
                      : `Show All ${summaryStats.unrecognizedStudents.length} Unrecognized Students`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Interactive View Tabs */}
      <div className="flex flex-wrap border-b border-gray-200 gap-1" role="tablist" aria-label="Ticket Timeline Views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'students'}
          onClick={() => setActiveTab('students')}
          className={`px-4 py-2.5 text-xs sm:text-sm font-extrabold border-b-2 transition flex items-center gap-2 cursor-pointer ${activeTab === 'students'
            ? 'border-emerald-600 text-emerald-800 bg-emerald-50/50 rounded-t-xl'
            : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
        >
          <Users className="w-4 h-4" />
          <span>Student Breakdown & Quick Award ({studentBreakdown.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'timeline'}
          onClick={() => setActiveTab('timeline')}
          className={`px-4 py-2.5 text-xs sm:text-sm font-extrabold border-b-2 transition flex items-center gap-2 cursor-pointer ${activeTab === 'timeline'
            ? 'border-emerald-600 text-emerald-800 bg-emerald-50/50 rounded-t-xl'
            : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Daily Visual Timeline ({dailyTimelineSeries.filter(d => d.total + d.golden > 0).length} active days)</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'log'}
          onClick={() => setActiveTab('log')}
          className={`px-4 py-2.5 text-xs sm:text-sm font-extrabold border-b-2 transition flex items-center gap-2 cursor-pointer ${activeTab === 'log'
            ? 'border-emerald-600 text-emerald-800 bg-emerald-50/50 rounded-t-xl'
            : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
        >
          <History className="w-4 h-4" />
          <span>Itemized Ticket Log & Undo ({combinedLogEntries.length})</span>
        </button>
      </div>

      {/* TAB 1: Student Breakdown & Quick Award */}
      {activeTab === 'students' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
          <div className="p-4 bg-slate-50 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-navy-950">Student Recognition Breakdown ({timelineBounds.label})</h3>
              <p className="text-xs text-gray-500">
                See how many Respectful, Responsible, and Determined tickets each student received in this period and award directly.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 bg-white px-3 py-1.5 rounded-xl border border-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeZeroStudents}
                  onChange={e => setIncludeZeroStudents(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>Include 0-Ticket Roster Students</span>
              </label>

              <select
                value={studentSort}
                onChange={e => setStudentSort(e.target.value)}
                aria-label="Sort student breakdown"
                className="text-xs font-bold bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-navy-950 outline-none cursor-pointer"
              >
                <option value="most">Sort: Most Tickets in Period</option>
                <option value="least">Sort: Needs Recognition First (0 → High)</option>
                <option value="name">Sort: Last Name (A–Z)</option>
              </select>

              <button
                type="button"
                onClick={handleExportStudentSummaryCSV}
                className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 px-3 py-1.5 rounded-xl transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Student CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="w-full text-left text-xs text-gray-700">
              <thead className="bg-slate-100/90 text-[10px] font-extrabold uppercase text-slate-600 border-b sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Class / Grade</th>
                  <th className="px-4 py-3 text-center">Tickets in Timeline</th>
                  <th className="px-4 py-3">PBIS Breakdown (R / S / D)</th>
                  <th className="px-4 py-3">Last Recognized</th>
                  <th className="px-4 py-3 text-right">Quick Award Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {studentBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="p-8 text-center text-gray-400 italic">
                      No students match the selected timeline and filters.
                    </td>
                  </tr>
                ) : (
                  studentBreakdown.map(s => {
                    const isAbsent = absentStudents.has(s.name);
                    return (
                      <tr key={s.name} className={`hover:bg-slate-50/80 transition ${s.total === 0 ? 'bg-amber-50/20' : ''}`}>
                        <td className="px-4 py-3 font-extrabold text-navy-950">
                          <div>{s.name}</div>
                          {s.studentId && <div className="text-[10px] text-gray-400 font-normal">ID: {s.studentId}</div>}
                        </td>
                        <td className="px-4 py-3 text-gray-600">
                          <div className="font-bold text-gray-800">{s.homeroom}</div>
                          <div className="text-[10px] text-gray-400">{s.grade}</div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-flex items-center justify-center min-w-[32px] px-2.5 py-1 rounded-full font-black text-xs ${s.total > 0
                            ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                            }`}>
                            {s.total}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 font-bold text-[11px]">
                              🤝 R: {s.Respectful}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[11px]">
                              📋 S: {s.Responsible}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 font-bold text-[11px]">
                              🔥 D: {s.Determined}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {s.lastAwardedMs > 0 ? (
                            <span className="text-gray-600 font-medium">
                              {new Date(s.lastAwardedMs).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                              Needs Recognition
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isAbsent || submittingStudent === `${s.name}_Respectful`}
                              onClick={() => handleQuickAward(s.name, 'Respectful')}
                              className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-800 hover:text-white border border-blue-200 font-black text-[10px] transition cursor-pointer disabled:opacity-40"
                              title={`Award Respectful ticket to ${s.name}`}
                            >
                              +Respectful
                            </button>
                            <button
                              type="button"
                              disabled={isAbsent || submittingStudent === `${s.name}_Responsible`}
                              onClick={() => handleQuickAward(s.name, 'Responsible')}
                              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-500 text-amber-900 hover:text-white border border-amber-200 font-black text-[10px] transition cursor-pointer disabled:opacity-40"
                              title={`Award Responsible ticket to ${s.name}`}
                            >
                              +Responsible
                            </button>
                            <button
                              type="button"
                              disabled={isAbsent || submittingStudent === `${s.name}_Determined`}
                              onClick={() => handleQuickAward(s.name, 'Determined')}
                              className="px-2 py-1 rounded-lg bg-purple-50 hover:bg-purple-600 text-purple-800 hover:text-white border border-purple-200 font-black text-[10px] transition cursor-pointer disabled:opacity-40"
                              title={`Award Determined ticket to ${s.name}`}
                            >
                              +Determined
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Daily Visual Timeline & Trend */}
      {activeTab === 'timeline' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-navy-950 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-600" />
                  <span>Day-by-Day Ticket Activity Chart</span>
                </h3>
                <p className="text-xs text-gray-500">
                  Click any day&apos;s bar to filter the report to that specific date. Stacked by Respectful (Blue), Responsible (Amber), and Determined (Purple).
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs font-bold">
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-blue-500" /> Respectful</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Responsible</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-purple-500" /> Determined</span>
              </div>
            </div>

            {dailyTimelineSeries.length === 0 ? (
              <div className="p-8 text-center text-gray-400 italic text-xs">No daily activity in this timeline yet.</div>
            ) : (
              <div className="overflow-x-auto pb-2">
                <div className="flex items-end gap-2 min-h-[180px] pt-6 px-2" style={{ minWidth: `${Math.max(100, dailyTimelineSeries.length * 42)}px` }}>
                  {dailyTimelineSeries.map(d => {
                    const totalForDay = d.total + d.golden;
                    const heightPct = totalForDay > 0 ? Math.max(12, Math.round((totalForDay / maxDailyCount) * 130)) : 4;
                    const isSelected = selectedDayKey === d.dayKey;
                    const shortDate = d.dateObj.toLocaleDateString([], { month: 'numeric', day: 'numeric' });
                    const weekday = d.dateObj.toLocaleDateString([], { weekday: 'short' });
                    return (
                      <button
                        key={d.dayKey}
                        type="button"
                        onClick={() => setSelectedDayKey(isSelected ? null : d.dayKey)}
                        title={`${d.dayKey}: ${d.total} tickets (R:${d.Respectful}, S:${d.Responsible}, D:${d.Determined}${d.golden ? `, Golden:${d.golden}` : ''})`}
                        className={`flex-1 min-w-[34px] flex flex-col items-center group cursor-pointer focus:outline-none ${isSelected ? 'ring-2 ring-emerald-600 rounded-xl p-1 bg-emerald-50' : ''
                          }`}
                      >
                        <span className={`text-[10px] font-black mb-1 ${totalForDay > 0 ? 'text-navy-950' : 'text-gray-300'}`}>
                          {totalForDay}
                        </span>
                        <div
                          className={`w-full max-w-[28px] rounded-t-lg overflow-hidden flex flex-col-reverse transition-all ${totalForDay === 0 ? 'bg-gray-100' : 'shadow-2xs group-hover:opacity-90'
                            }`}
                          style={{ height: `${heightPct}px` }}
                        >
                          {d.Respectful > 0 && (
                            <div className="bg-blue-500 w-full" style={{ height: `${(d.Respectful / totalForDay) * 100}%` }} />
                          )}
                          {d.Responsible > 0 && (
                            <div className="bg-amber-500 w-full" style={{ height: `${(d.Responsible / totalForDay) * 100}%` }} />
                          )}
                          {d.Determined > 0 && (
                            <div className="bg-purple-500 w-full" style={{ height: `${(d.Determined / totalForDay) * 100}%` }} />
                          )}
                          {d.golden > 0 && (
                            <div className="bg-yellow-300 w-full" style={{ height: `${(d.golden / totalForDay) * 100}%` }} />
                          )}
                        </div>
                        <div className="mt-1.5 text-[10px] font-bold text-gray-600 leading-tight">{shortDate}</div>
                        <div className="text-[9px] text-gray-400">{weekday}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Daily Breakdown Table */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
            <div className="p-4 bg-slate-50 border-b border-gray-200">
              <h3 className="text-sm font-black text-navy-950">Daily Summary Table</h3>
            </div>
            <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
              <table className="w-full text-left text-xs text-gray-700">
                <thead className="bg-slate-100/90 text-[10px] font-extrabold uppercase text-slate-600 border-b sticky top-0">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-center">Total Tickets</th>
                    <th className="px-4 py-3 text-center">Students Recognized</th>
                    <th className="px-4 py-3 text-center">🤝 Respectful</th>
                    <th className="px-4 py-3 text-center">📋 Responsible</th>
                    <th className="px-4 py-3 text-center">🔥 Determined</th>
                    <th className="px-4 py-3 text-center">⭐ Golden</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {[...dailyTimelineSeries].reverse().filter(d => d.total + d.golden > 0).length === 0 ? (
                    <tr>
                      <td colSpan="7" className="p-8 text-center text-gray-400 italic">No active days in this timeline.</td>
                    </tr>
                  ) : (
                    [...dailyTimelineSeries]
                      .reverse()
                      .filter(d => d.total + d.golden > 0)
                      .map(d => (
                        <tr
                          key={d.dayKey}
                          onClick={() => setSelectedDayKey(selectedDayKey === d.dayKey ? null : d.dayKey)}
                          className={`hover:bg-slate-50 transition cursor-pointer ${selectedDayKey === d.dayKey ? 'bg-emerald-50 font-bold' : ''}`}
                        >
                          <td className="px-4 py-2.5 font-extrabold text-navy-950">
                            {d.dateObj.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                          </td>
                          <td className="px-4 py-2.5 text-center font-black text-emerald-700">{d.total}</td>
                          <td className="px-4 py-2.5 text-center font-bold text-gray-700">{d.uniqueStudents}</td>
                          <td className="px-4 py-2.5 text-center text-blue-700 font-bold">{d.Respectful}</td>
                          <td className="px-4 py-2.5 text-center text-amber-700 font-bold">{d.Responsible}</td>
                          <td className="px-4 py-2.5 text-center text-purple-700 font-bold">{d.Determined}</td>
                          <td className="px-4 py-2.5 text-center text-amber-600 font-bold">{d.golden}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Itemized Ticket Log & Undo */}
      {activeTab === 'log' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
          <div className="p-4 bg-slate-50 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-navy-950">Itemized Tickets Given ({combinedLogEntries.length})</h3>
              <p className="text-xs text-gray-500">Every individual ticket awarded in the selected timeline. Click the trash icon to undo an entry.</p>
            </div>
            <button
              type="button"
              onClick={handleExportItemizedCSV}
              className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 px-3 py-1.5 rounded-xl transition cursor-pointer self-start sm:self-auto"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Log CSV</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-gray-700">
              <thead className="bg-slate-100/90 text-[10px] font-extrabold uppercase text-slate-600 border-b">
                <tr>
                  <th className="px-4 py-3">Date & Time</th>
                  <th className="px-4 py-3">Recipient</th>
                  <th className="px-4 py-3">Class / Grade</th>
                  <th className="px-4 py-3">PBIS Value</th>
                  <th className="px-4 py-3">Awarded By</th>
                  <th className="px-4 py-3 text-right">Undo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {combinedLogEntries.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="p-8 text-center text-gray-400 italic">
                      No tickets match the selected timeline and filters.
                    </td>
                  </tr>
                ) : (
                  paginatedLog.map(entry => {
                    const d = entry.timestampMs ? new Date(entry.timestampMs) : null;
                    const dateStr = d && !isNaN(d.getTime())
                      ? `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : 'Recent';
                    const badgeClass =
                      entry.entryType === 'golden'
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : entry.reason === 'Respectful'
                          ? 'bg-blue-100 text-blue-800 border border-blue-200'
                          : entry.reason === 'Responsible'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-purple-100 text-purple-800 border border-purple-200';
                    return (
                      <tr key={`${entry.entryType}_${entry.id}`} className="hover:bg-slate-50 transition">
                        <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{dateStr}</td>
                        <td className="px-4 py-2.5 font-extrabold text-navy-950">
                          {entry.recipient}
                          {entry.studentId && <span className="ml-1 text-[10px] text-gray-400 font-normal">({entry.studentId})</span>}
                        </td>
                        <td className="px-4 py-2.5 text-gray-600">
                          {entry.homeroom}
                          {entry.grade && entry.grade !== 'Unassigned' && <span className="text-[10px] text-gray-400 ml-1">• {entry.grade}</span>}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${badgeClass}`}>
                            {entry.entryType === 'golden' ? '⭐ Golden Ticket' : entry.reason}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-gray-600">{entry.teacherName}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(entry)}
                            aria-label={`Remove ticket for ${entry.recipient}`}
                            title="Undo / Remove ticket"
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalLogPages > 1 && (
            <div className="p-3 bg-slate-50 border-t border-gray-200 flex items-center justify-between text-xs">
              <span className="text-gray-500">
                Showing {logPage * LOG_PAGE_SIZE + 1}–{Math.min((logPage + 1) * LOG_PAGE_SIZE, combinedLogEntries.length)} of {combinedLogEntries.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={logPage === 0}
                  onClick={() => setLogPage(p => Math.max(0, p - 1))}
                  className="px-2.5 py-1 border rounded-lg bg-white font-bold disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span className="px-2 font-bold text-gray-700">
                  Page {logPage + 1} of {totalLogPages}
                </span>
                <button
                  type="button"
                  disabled={logPage >= totalLogPages - 1}
                  onClick={() => setLogPage(p => Math.min(totalLogPages - 1, p + 1))}
                  className="px-2.5 py-1 border rounded-lg bg-white font-bold disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div
        className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-label="Teacher Ticket Timeline and Export Report"
        onKeyDown={e => { if (e.key === 'Escape') onClose(); }}
      >
        <div className="bg-gray-50 rounded-3xl p-4 sm:p-6 max-w-6xl w-full border border-gray-200 shadow-2xl space-y-4 max-h-[92vh] flex flex-col">
          <div className="flex items-center justify-between border-b border-gray-200 pb-3 bg-white px-4 py-3 rounded-2xl">
            <div className="flex items-center gap-2.5">
              <Calendar className="w-5 h-5 text-emerald-700" />
              <h2 className="text-base sm:text-lg font-black font-display text-navy-950">
                My Awarded Tickets Timeline & Export
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-700 p-1.5 rounded-xl hover:bg-gray-100 transition cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Close Timeline Report Modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="overflow-y-auto flex-1 pr-1">
            {reportBody}
          </div>
        </div>
      </div>
    );
  }

  return reportBody;
}

// --- Printable Teacher Ticket Timeline Report Overlay ---
function PrintableTimelineReport({ data, onClose }) {
  if (!data) return null;
  const {
    scopeTitle,
    timelineLabel,
    homeroomLabel,
    targetRosterLabel,
    summaryStats,
    studentBreakdown = [],
    combinedLogEntries = []
  } = data;

  return (
    <div className="printable-cards-wrapper fixed inset-0 bg-white z-[9999] overflow-y-auto p-6 sm:p-8 font-sans text-gray-900">
      <div className="max-w-5xl mx-auto print:max-w-full space-y-6">
        {/* Screen-only toolbar */}
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b pb-4 print:hidden">
          <div>
            <h2 className="text-xl font-black text-navy-950">Printable Ticket Timeline Report Preview</h2>
            <p className="text-xs text-gray-500">Formatted for printing or saving as PDF for parent-teacher conferences and PBIS records.</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white font-black py-2.5 px-6 rounded-xl shadow-sm transition text-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold py-2.5 px-5 rounded-xl transition text-sm cursor-pointer"
            >
              Close Preview
            </button>
          </div>
        </div>

        <style dangerouslySetInnerHTML={{
          __html: `
          @media print {
            #root > div > header,
            #root > div > nav,
            #root > div > main,
            #root > div > footer,
            .print\\:hidden {
              display: none !important;
            }
            .printable-cards-wrapper {
              position: static !important;
              inset: auto !important;
              width: 100% !important;
              height: auto !important;
              overflow: visible !important;
              padding: 0 !important;
              margin: 0 !important;
              background: transparent !important;
            }
          }
        `}} />

        {/* Printable Report Header */}
        <div className="border-b-2 border-emerald-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-widest text-emerald-700">Rolling Ridge Elementary • PBIS Roadrunner Tickets</div>
            <h1 className="text-2xl font-black text-gray-900 mt-0.5">Teacher Ticket Timeline Report</h1>
            <div className="text-xs text-gray-600 mt-1">
              <strong>Teacher Scope:</strong> {scopeTitle} &nbsp;|&nbsp; <strong>Class Filter:</strong> {homeroomLabel}
            </div>
          </div>
          <div className="text-left sm:text-right text-xs text-gray-600">
            <div className="font-black text-sm text-emerald-900">{timelineLabel}</div>
            <div>Generated: {new Date().toLocaleDateString()}</div>
          </div>
        </div>

        {/* Summary KPI Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="border border-gray-300 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase text-gray-500">Tickets Given</div>
            <div className="text-2xl font-black text-gray-900">{summaryStats.totalRegular}</div>
            {summaryStats.totalGolden > 0 && <div className="text-[11px] text-amber-800 font-bold">+{summaryStats.totalGolden} Golden Tickets</div>}
          </div>
          <div className="border border-gray-300 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase text-gray-500">Students Recognized</div>
            <div className="text-2xl font-black text-gray-900">{summaryStats.uniqueStudentsCount}</div>
            {summaryStats.rosterTotal > 0 && (
              <div className="text-[11px] text-gray-600">{summaryStats.recognizedInRoster}/{summaryStats.rosterTotal} ({summaryStats.coveragePct}%) of {targetRosterLabel}</div>
            )}
          </div>
          <div className="border border-gray-300 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase text-gray-500">PBIS Value Breakdown</div>
            <div className="text-xs font-bold text-gray-800 mt-1">
              Respectful: {summaryStats.counts.Respectful} ({summaryStats.traitEntries[0].pct}%)<br />
              Responsible: {summaryStats.counts.Responsible} ({summaryStats.traitEntries[1].pct}%)<br />
              Determined: {summaryStats.counts.Determined} ({summaryStats.traitEntries[2].pct}%)
            </div>
          </div>
          <div className="border border-gray-300 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase text-gray-500">Recognition Pace</div>
            <div className="text-2xl font-black text-gray-900">{summaryStats.avgPerActiveDay.toFixed(1)}</div>
            <div className="text-[11px] text-gray-600">avg tickets / active day ({summaryStats.activeDaysCount} days)</div>
          </div>
        </div>

        {/* Student Summary Table */}
        <div>
          <h3 className="text-sm font-black uppercase tracking-wider text-gray-800 mb-2">
            Student Recognition Summary ({studentBreakdown.length} Students)
          </h3>
          <table className="w-full text-left text-xs border border-gray-300 border-collapse">
            <thead className="bg-gray-100 text-[10px] font-extrabold uppercase text-gray-700">
              <tr>
                <th className="border border-gray-300 px-3 py-2">Student Name</th>
                <th className="border border-gray-300 px-3 py-2">Homeroom / Grade</th>
                <th className="border border-gray-300 px-3 py-2 text-center">Total in Period</th>
                <th className="border border-gray-300 px-3 py-2 text-center">Respectful</th>
                <th className="border border-gray-300 px-3 py-2 text-center">Responsible</th>
                <th className="border border-gray-300 px-3 py-2 text-center">Determined</th>
                <th className="border border-gray-300 px-3 py-2">Last Recognized</th>
              </tr>
            </thead>
            <tbody>
              {studentBreakdown.map(s => (
                <tr key={s.name}>
                  <td className="border border-gray-300 px-3 py-1.5 font-bold">{s.name}</td>
                  <td className="border border-gray-300 px-3 py-1.5">{s.homeroom} ({s.grade})</td>
                  <td className="border border-gray-300 px-3 py-1.5 text-center font-black">{s.total}</td>
                  <td className="border border-gray-300 px-3 py-1.5 text-center">{s.Respectful}</td>
                  <td className="border border-gray-300 px-3 py-1.5 text-center">{s.Responsible}</td>
                  <td className="border border-gray-300 px-3 py-1.5 text-center">{s.Determined}</td>
                  <td className="border border-gray-300 px-3 py-1.5">
                    {s.lastAwardedMs > 0 ? new Date(s.lastAwardedMs).toLocaleDateString() : 'Not yet in period'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Itemized Log (up to 150 entries for print) */}
        {combinedLogEntries.length > 0 && (
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-gray-800 mb-2">
              Itemized Ticket Log ({combinedLogEntries.length} Entries)
            </h3>
            <table className="w-full text-left text-xs border border-gray-300 border-collapse">
              <thead className="bg-gray-100 text-[10px] font-extrabold uppercase text-gray-700">
                <tr>
                  <th className="border border-gray-300 px-3 py-2">Date & Time</th>
                  <th className="border border-gray-300 px-3 py-2">Recipient</th>
                  <th className="border border-gray-300 px-3 py-2">Homeroom</th>
                  <th className="border border-gray-300 px-3 py-2">PBIS Reason</th>
                  <th className="border border-gray-300 px-3 py-2">Teacher</th>
                </tr>
              </thead>
              <tbody>
                {combinedLogEntries.slice(0, 200).map(e => {
                  const d = e.timestampMs ? new Date(e.timestampMs) : null;
                  return (
                    <tr key={`${e.entryType}_${e.id}`}>
                      <td className="border border-gray-300 px-3 py-1.5">
                        {d && !isNaN(d.getTime()) ? `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                      </td>
                      <td className="border border-gray-300 px-3 py-1.5 font-bold">{e.recipient}</td>
                      <td className="border border-gray-300 px-3 py-1.5">{e.homeroom}</td>
                      <td className="border border-gray-300 px-3 py-1.5">{e.reason}</td>
                      <td className="border border-gray-300 px-3 py-1.5">{e.teacherName}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Edit Student Modal ---
function EditStudentModal({ student, onClose, showToast }) {
  const [studentId, setStudentId] = useState(student.id);
  const [name, setName] = useState(student.name);
  const [homeroom, setHomeroom] = useState(student.homeroom);
  const [grade, setGrade] = useState(student.grade);
  const [pinCode, setPinCode] = useState(student.pinCode);
  const [loading, setLoading] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!studentId.trim() || !name.trim() || !homeroom.trim() || !grade.trim() || !pinCode.trim()) {
      showToast("All fields are required.");
      return;
    }
    setLoading(true);
    try {
      await api.fetch(`/api/students/${student.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          id: studentId.trim(),
          name: name.trim(),
          homeroom: homeroom.trim(),
          grade: grade.trim(),
          pinCode: pinCode.trim()
        })
      });
      showToast(`Student profile updated successfully!`);
      onClose();
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to update student.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStudent = async () => {
    setIsDeleting(true);
    try {
      await api.fetch(`/api/students/${student.id}`, {
        method: 'DELETE'
      });
      showToast(`Removed "${student.name}" from class roster.`);
      onClose();
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to remove student.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-navy-950/45 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white rounded-3xl p-6 max-w-sm w-full border border-gray-100 shadow-xl space-y-4">
        <div className="flex justify-between items-center border-b pb-3">
          <h3 className="font-display font-black text-navy-955 text-base">
            {showConfirmDelete ? 'Remove Student from Class' : 'Edit Student Credentials'}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-705 p-1 rounded-lg hover:bg-gray-100 transition" aria-label="Close modal">
            <X className="w-5 h-5" />
          </button>
        </div>

        {showConfirmDelete ? (
          <div className="space-y-4 py-1 animate-fade-in">
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-red-700 font-bold text-sm">
                <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0" />
                <span>Remove from Class Roster?</span>
              </div>
              <p className="text-xs text-gray-700 leading-relaxed">
                Are you sure you want to remove <strong className="text-gray-900 font-bold">{student.name}</strong> from <strong className="text-gray-900 font-bold">{student.homeroom || 'your class'}</strong>?
              </p>
              <p className="text-xxs text-gray-500 italic">
                This student will be removed from your active roster. Historical ticket and spending logs will remain safely recorded in the school system.
              </p>
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowConfirmDelete(false)}
                className="px-4 py-2 border border-gray-200 rounded-xl text-sm font-bold text-gray-600 bg-white hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteStudent}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 transition shadow-sm"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isDeleting ? 'Removing...' : 'Yes, Remove'}</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">Student Full Name</label>
              <input type="text" required value={name} onChange={e => setName(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-green-500 focus:border-green-500 outline-none" />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">Login Student ID (Editable)</label>
              <input type="text" required value={studentId} onChange={e => setStudentId(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-green-500 focus:border-green-500 outline-none" />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">Login PIN (4 digits)</label>
              <input type="text" required maxLength={6} value={pinCode} onChange={e => setPinCode(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-green-500 focus:border-green-500 outline-none" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1">Homeroom</label>
                <input type="text" required value={homeroom} onChange={e => setHomeroom(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-green-500 focus:border-green-500 outline-none" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 mb-1">Grade</label>
                <input type="text" required value={grade} onChange={e => setGrade(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-green-500 focus:border-green-500 outline-none" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setShowConfirmDelete(true)}
                className="flex items-center gap-1 px-2.5 py-2 border border-red-200 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 hover:border-red-300 transition"
                title="Remove student from class roster"
              >
                <Trash2 className="w-3.5 h-3.5 text-red-500" />
                <span>Remove</span>
              </button>
              <div className="flex gap-2">
                <button type="button" onClick={onClose} className="px-3.5 py-2 border rounded-xl text-sm font-bold text-gray-600 bg-white hover:bg-gray-50 transition">Cancel</button>
                <button type="submit" disabled={loading} className="px-3.5 py-2 border rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 transition">{loading ? 'Saving...' : 'Save'}</button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// --- Change Password Modal ---
function ChangePasswordModal({ onClose, showToast }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!currentPassword.trim() || !newPassword.trim()) {
      showToast("All fields are required.");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast("New passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await api.fetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      showToast(`Password updated successfully!`);
      onClose();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to reset password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-navy-950/45 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white rounded-3xl p-6 max-w-sm w-full border border-gray-100 shadow-xl space-y-4">
        <div className="flex justify-between items-center border-b pb-3">
          <h3 className="font-display font-black text-navy-955 text-base">Reset Account Password</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-705"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3" autoComplete="on">
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">Current Password</label>
            <input type="password" name="current-password" autoComplete="current-password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-green-500 focus:border-green-500 outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">New Password</label>
            <input type="password" name="new-password" autoComplete="new-password" required value={newPassword} onChange={e => setNewPassword(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-green-500 focus:border-green-500 outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">Confirm New Password</label>
            <input type="password" name="confirm-new-password" autoComplete="new-password" required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-green-500 focus:border-green-500 outline-none" />
          </div>
          <div className="flex gap-2 justify-end pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 border rounded-xl text-sm font-bold text-gray-600 bg-white">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 border rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50">{loading ? 'Updating...' : 'Update Password'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Accessibility & PWA Components ---
function AccessibilityModal({ isOpen, onClose, highContrast, setHighContrast, fontScale, setFontScale, reducedMotion, setReducedMotion, soundEnabled, setSoundEnabled }) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="accessibility-modal-title"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div className="bg-white text-gray-900 rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-emerald-200 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b border-gray-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-100 p-2.5 rounded-2xl text-emerald-700">
              <Eye className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h2 id="accessibility-modal-title" className="font-display font-extrabold text-gray-900 text-xl">
                Accessibility Settings
              </h2>
              <p className="text-xs text-gray-600 font-medium">Section 508 & VA State Public Schools Compliant</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Close Accessibility Settings Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Display Adjustments */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider flex items-center gap-2">
            <Contrast className="w-4 h-4 text-emerald-600" /> Display & Sound Controls
          </h3>

          {/* Sound Effects Toggle */}
          <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-2xl border border-gray-200">
            <div>
              <label htmlFor="sound-effects-toggle" className="font-bold text-sm text-gray-900 block cursor-pointer flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-emerald-600" /> Ticket Audio Chimes
              </label>
              <p className="text-xs text-gray-600">Play pleasant sound effects when tickets are awarded</p>
            </div>
            <button
              id="sound-effects-toggle"
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              onClick={() => {
                const nextState = !soundEnabled;
                setSoundEnabled(nextState);
                if (nextState) playTicketSound('ticket');
              }}
              className={`relative inline-flex h-7 w-14 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-4 focus:ring-emerald-500 ${soundEnabled ? 'bg-emerald-600' : 'bg-gray-300'}`}
            >
              <span className="sr-only">Toggle Sound Effects</span>
              <span className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${soundEnabled ? 'translate-x-7' : 'translate-x-0'}`} />
            </button>
          </div>

          {/* High Contrast Toggle */}
          <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-2xl border border-gray-200">
            <div>
              <label htmlFor="high-contrast-toggle" className="font-bold text-sm text-gray-900 block cursor-pointer">
                High Contrast Mode (WCAG AAA)
              </label>
              <p className="text-xs text-gray-600">Enhanced black & gold contrast for low vision users</p>
            </div>
            <button
              id="high-contrast-toggle"
              type="button"
              role="switch"
              aria-checked={highContrast}
              onClick={() => setHighContrast(!highContrast)}
              className={`relative inline-flex h-7 w-14 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-4 focus:ring-emerald-500 ${highContrast ? 'bg-emerald-600' : 'bg-gray-300'}`}
            >
              <span className="sr-only">Toggle High Contrast Mode</span>
              <span className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${highContrast ? 'translate-x-7' : 'translate-x-0'}`} />
            </button>
          </div>

          {/* Font Scaling */}
          <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-200 space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-sm text-gray-900 block">
                Text Scaling (Font Size)
              </label>
              <span className="text-xs font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">{fontScale}%</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { scale: '100', label: '100% (Normal)' },
                { scale: '115', label: '115% (Large)' },
                { scale: '130', label: '130% (XL)' }
              ].map(opt => (
                <button
                  key={opt.scale}
                  type="button"
                  onClick={() => setFontScale(opt.scale)}
                  aria-pressed={fontScale === opt.scale}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition min-h-[44px] flex items-center justify-center ${fontScale === opt.scale ? 'bg-emerald-700 text-white shadow-md' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reduced Motion */}
          <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-2xl border border-gray-200">
            <div>
              <label htmlFor="reduced-motion-toggle" className="font-bold text-sm text-gray-900 block cursor-pointer">
                Reduce Animations & Motion
              </label>
              <p className="text-xs text-gray-600">Disables background movement and floating effects</p>
            </div>
            <button
              id="reduced-motion-toggle"
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              onClick={() => setReducedMotion(!reducedMotion)}
              className={`relative inline-flex h-7 w-14 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-4 focus:ring-emerald-500 ${reducedMotion ? 'bg-emerald-600' : 'bg-gray-300'}`}
            >
              <span className="sr-only">Toggle Reduced Motion</span>
              <span className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${reducedMotion ? 'translate-x-7' : 'translate-x-0'}`} />
            </button>
          </div>
        </div>

        {/* Virginia Public Schools & Section 508 Statement */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2 text-xs text-emerald-950">
          <div className="flex items-center gap-2 font-bold text-emerald-900 text-sm">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <span>Public Schools Accessibility Statement</span>
          </div>
          <p className="leading-relaxed">
            Rolling Ridge Elementary School (Loudoun County Public Schools) is dedicated to ensuring digital accessibility for all students, staff, and families. This application complies with <strong>Section 508 of the Rehabilitation Act</strong>, <strong>ADA Title II regulations</strong> (WCAG 2.1 Level AA), and <strong>Virginia State IT Accessibility Guidelines (VITA SEC508 / VA Code § 2.2-3500)</strong>.
          </p>
          <p className="text-[11px] text-emerald-800">
            Need accommodations or assistance? Please contact the Rolling Ridge Elementary administrative team or LCPS Assistive Technology Services.
          </p>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-sm transition shadow-md min-h-[44px]"
          >
            Close & Save Preferences
          </button>
        </div>
      </div>
    </div>
  );
}

function PWAInstallModal({ isOpen, onClose, deferredPrompt, isIOS, isStandalone }) {
  if (!isOpen) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;
      if (choiceResult && choiceResult.outcome === 'accepted') {
        console.log('User accepted PWA install prompt');
      }
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div className="bg-white text-gray-900 rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-emerald-200 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b border-gray-200 pb-4">
          <div className="flex items-center gap-3">
            <img src="/favicon.svg" alt="Rolling Ridge Elementary School Crest" className="w-10 h-10 rounded-xl shadow-sm border border-emerald-300" />
            <div>
              <h2 id="install-modal-title" className="font-display font-extrabold text-gray-900 text-xl">
                Install RRD Ticket App
              </h2>
              <p className="text-xs text-emerald-700 font-bold">Use as a full App on iPad, iPhone & Android</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Close Install App Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isStandalone ? (
          <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-5 rounded-2xl text-center space-y-2">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h3 className="font-bold text-lg">App Already Installed!</h3>
            <p className="text-xs text-emerald-800">
              You are currently using the official Rolling Ridge Elementary installed Web App.
            </p>
          </div>
        ) : isIOS ? (
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-amber-900 text-xs flex items-start gap-3">
              <Smartphone className="w-6 h-6 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-sm block">iPad & iPhone Installation (Safari)</span>
                Follow the steps below to add the Rolling Ridge Green Ticket Tracker icon to your iPad or iPhone Home Screen.
              </div>
            </div>

            <ol className="space-y-3 text-sm text-gray-700">
              <li className="flex items-start gap-3 bg-gray-50 p-3 rounded-2xl border border-gray-200">
                <span className="bg-emerald-700 text-white font-extrabold text-xs rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-0.5">1</span>
                <div>
                  Tap the <strong className="text-emerald-800">Share</strong> icon <Share className="w-4 h-4 inline-block text-emerald-700" /> at the top or bottom of your Safari browser bar.
                </div>
              </li>
              <li className="flex items-start gap-3 bg-gray-50 p-3 rounded-2xl border border-gray-200">
                <span className="bg-emerald-700 text-white font-extrabold text-xs rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-0.5">2</span>
                <div>
                  Scroll down the menu options and tap <strong className="text-emerald-800">Add to Home Screen</strong> <Plus className="w-4 h-4 inline-block text-emerald-700" />.
                </div>
              </li>
              <li className="flex items-start gap-3 bg-gray-50 p-3 rounded-2xl border border-gray-200">
                <span className="bg-emerald-700 text-white font-extrabold text-xs rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-0.5">3</span>
                <div>
                  Tap <strong className="text-emerald-800">Add</strong> in the top right corner. The Rolling Ridge Roadrunner logo will appear on your Home Screen!
                </div>
              </li>
            </ol>
          </div>
        ) : (
          <div className="space-y-4 text-center">
            <div className="bg-emerald-50 border border-emerald-200 p-6 rounded-2xl space-y-3">
              <Smartphone className="w-12 h-12 text-emerald-600 mx-auto animate-bounce" />
              <h3 className="font-extrabold text-gray-900 text-lg">Instant One-Click App Install</h3>
              <p className="text-xs text-gray-600">
                Install the Rolling Ridge Green Ticket Tracker app for quick access, full screen experience, and offline capability.
              </p>
              {deferredPrompt ? (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="w-full py-3.5 px-6 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold rounded-2xl shadow-lg transition flex items-center justify-center gap-2 text-base min-h-[44px]"
                >
                  <Smartphone className="w-5 h-5" /> Install App Now
                </button>
              ) : (
                <div className="text-xs text-gray-600 bg-white p-3 rounded-xl border border-gray-200 text-left space-y-1">
                  <p className="font-bold text-gray-800">Manual Install Instructions:</p>
                  <p>1. Open your browser menu (⋮ or tap options).</p>
                  <p>2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-800 font-bold rounded-xl text-sm transition min-h-[44px]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function AppFooter({ onOpenAccessibility, onOpenInstall, isStandalone }) {
  return (
    <footer role="contentinfo" className="bg-emerald-950 text-emerald-200 py-6 px-4 border-t border-emerald-800 text-xs">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="Rolling Ridge Roadrunners" className="w-8 h-8 rounded-lg border border-emerald-600" />
          <div>
            <p className="font-extrabold text-white text-sm">Rolling Ridge Elementary School</p>
            <p className="text-emerald-300 text-[11px]">PBIS Green Ticket Tracker • Loudoun County Public Schools (LCPS)</p>
          </div>
        </div>

        <div className="flex items-center flex-wrap justify-center gap-4 text-xs font-semibold">
          <button
            type="button"
            onClick={onOpenAccessibility}
            className="text-amber-300 hover:text-white underline transition flex items-center gap-1 min-h-[44px]"
            aria-label="Section 508 and Virginia Public Schools Accessibility Compliance"
          >
            <Eye className="w-4 h-4 inline" /> Accessibility & Section 508
          </button>

          {!isStandalone && (
            <button
              type="button"
              onClick={onOpenInstall}
              className="text-amber-300 hover:text-white underline transition flex items-center gap-1 min-h-[44px]"
              aria-label="Install App on iPad, iPhone, or Android"
            >
              <Smartphone className="w-4 h-4 inline" /> Install App
            </button>
          )}

          <span className="text-emerald-400">Section 508 & VA State Compliant</span>
        </div>
      </div>
    </footer>
  );
}

// --- Components ---
function Navbar({ profile, tickets, onSignOut, onRoleSwitch, onHelp, activeView, setActiveView, onChangePassword, onOpenAccessibility, onOpenInstall, isStandalone, onOpenSpendingReport, onOpenTeacherTimeline, onSync, isSyncing }) {
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showAdminExportDropdown, setShowAdminExportDropdown] = useState(false);

  const handleExport = () => {
    let data = profile.role === 'admin' ? tickets : tickets.filter(t => t.teacherEmail === profile.email);
    if (data.length === 0) return alert("No data to export.");
    let csv = "Date,Time,Teacher Name,Recipient,Recipient Type,Reason\n";
    data.sort((a, b) => (b.timestamp?.toMillis() || 0) - (a.timestamp?.toMillis() || 0)).forEach(t => {
      const d = t.timestamp ? t.timestamp.toDate() : new Date();
      csv += `"${d.toLocaleDateString()}","${d.toLocaleTimeString()}","${t.teacherName}","${t.recipient}","${t.recipientType}","${t.reason}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Tickets_${profile.role}_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  return (
    <header role="banner">
      <nav className="bg-emerald-800 text-white shadow-lg relative" aria-label="Main Navigation">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <img src="/favicon.svg" alt="Rolling Ridge Elementary School Crest" className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg shadow-sm border border-emerald-400" />
            <span
              className="font-extrabold text-base sm:text-xl tracking-tight cursor-pointer flex items-center gap-1 hover:text-amber-200 transition"
              onClick={() => setActiveView('dashboard')}
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setActiveView('dashboard'); }}
              role="button"
              aria-label="Go to Dashboard"
            >
              <span className="hidden sm:inline">Rolling Ridge</span>
              <span className="sm:hidden">RRD</span>
              <span className="text-amber-300 font-black">Tickets</span>
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <span className="hidden xl:block text-xs font-bold bg-emerald-950/70 border border-emerald-600 px-3 py-1.5 rounded-full text-emerald-100">
              {profile.name} ({profile.role})
            </span>

            <button
              onClick={() => setActiveView('dashboard')}
              aria-label="View Main Dashboard"
              aria-current={activeView === 'dashboard' ? 'page' : undefined}
              className={`flex items-center gap-1 sm:gap-1.5 hover:bg-emerald-700 px-2.5 sm:px-3 py-2 rounded-xl transition text-xs sm:text-sm font-bold min-h-[44px] ${activeView === 'dashboard' ? 'bg-emerald-950 text-amber-300 border border-amber-300/40 shadow-inner' : ''}`}
            >
              Dashboard
            </button>

            <button
              onClick={() => setActiveView('raffle')}
              aria-label="View Weekly Raffle"
              aria-current={activeView === 'raffle' ? 'page' : undefined}
              className={`flex items-center gap-1 sm:gap-1.5 hover:bg-emerald-700 px-2.5 sm:px-3 py-2 rounded-xl transition text-xs sm:text-sm font-bold min-h-[44px] ${activeView === 'raffle' ? 'bg-emerald-950 text-amber-300 border border-amber-300/40 shadow-inner' : ''}`}
            >
              <span className="hidden sm:inline">Weekly </span>Raffle
            </button>

            {/* Sync Data Button */}
            <button
              onClick={onSync}
              disabled={isSyncing}
              aria-label={isSyncing ? "Syncing tickets and balances..." : "Sync latest data"}
              title="Sync latest tickets and balances with server"
              className="flex items-center gap-1 hover:bg-emerald-700 bg-emerald-900/60 lg:bg-transparent border border-amber-300/30 lg:border-none px-2 sm:px-2.5 py-2 rounded-xl transition text-xs sm:text-sm font-bold min-h-[44px] text-amber-200 lg:text-white disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 text-amber-300 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden xl:inline">{isSyncing ? 'Syncing...' : 'Sync'}</span>
            </button>

            {/* Role Button - accessible on all screen sizes */}
            <button
              onClick={onRoleSwitch}
              aria-label={`Switch Role (Current role: ${profile.role})`}
              title={`Switch Role (Current role: ${profile.role})`}
              className="flex items-center gap-1 hover:bg-emerald-700 bg-emerald-900/60 lg:bg-transparent border border-amber-300/30 lg:border-none px-2 sm:px-2.5 py-2 rounded-xl transition text-xs sm:text-sm font-bold min-h-[44px] text-amber-200 lg:text-white"
            >
              <Settings className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span className="hidden sm:inline">Role</span>
            </button>

            {/* Change Password Button */}
            <button
              onClick={onChangePassword}
              aria-label="Change Account Password"
              title="Change Account Password"
              className="hidden sm:flex items-center gap-1 hover:bg-emerald-700 bg-emerald-900/60 lg:bg-transparent border border-amber-300/30 lg:border-none px-2 sm:px-2.5 py-2 rounded-xl transition text-xs sm:text-sm font-bold min-h-[44px] text-amber-200 lg:text-white"
            >
              <Key className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span className="hidden lg:inline">Password</span>
            </button>

            <button
              onClick={onOpenAccessibility}
              aria-label="Accessibility Settings (Section 508 and WCAG)"
              title="Accessibility Settings"
              className="hidden sm:flex items-center gap-1 bg-emerald-900/60 hover:bg-emerald-700 text-amber-200 border border-amber-300/30 px-2.5 py-2 rounded-xl transition text-xs sm:text-sm font-bold min-h-[44px]"
            >
              <Eye className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span className="hidden lg:inline">Accessibility</span>
            </button>

            {!isStandalone && (
              <button
                onClick={onOpenInstall}
                aria-label="Install RRD Ticket Tracker App on iPad, iPhone or Android"
                title="Install App"
                className="hidden md:flex items-center gap-1 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-black px-2.5 py-2 rounded-xl transition text-xs sm:text-sm shadow-md min-h-[44px]"
              >
                <Smartphone className="w-4 h-4" aria-hidden="true" />
                <span className="hidden lg:inline">Install App</span>
              </button>
            )}

            <button onClick={onHelp} aria-label="Open Help" className="hidden lg:flex items-center gap-1 hover:bg-emerald-700 px-2.5 py-2 rounded-xl transition text-xs sm:text-sm font-bold min-h-[44px]">
              <HelpCircle className="w-4 h-4" aria-hidden="true" /> <span className="hidden xl:inline">Help</span>
            </button>

            {/* Export Button / Dropdown */}
            {profile.role === 'admin' ? (
              <div className="relative hidden lg:block">
                <button
                  onClick={() => setShowAdminExportDropdown(prev => !prev)}
                  aria-label="Export Reports Menu"
                  aria-expanded={showAdminExportDropdown}
                  className="flex items-center gap-1 hover:bg-emerald-700 px-2.5 py-2 rounded-xl transition text-xs sm:text-sm font-bold min-h-[44px] cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden xl:inline">Export</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                </button>

                {showAdminExportDropdown && (
                  <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-2xl border border-gray-150 py-2 z-50 text-gray-800 text-xs animate-fade-in">
                    <div className="px-3 py-1 font-extrabold uppercase text-[10px] text-gray-400 border-b border-gray-100">
                      Admin Export & Timeline Center
                    </div>
                    <button
                      onClick={() => {
                        setShowAdminExportDropdown(false);
                        if (onOpenTeacherTimeline) onOpenTeacherTimeline();
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-emerald-50 text-emerald-900 font-bold flex items-center gap-2 transition cursor-pointer"
                    >
                      <Calendar className="w-4 h-4 text-emerald-600" />
                      <span>Teacher Timeline & Export Report</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowAdminExportDropdown(false);
                        if (onOpenSpendingReport) onOpenSpendingReport();
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-emerald-50 text-emerald-900 font-bold flex items-center gap-2 transition cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4 text-emerald-600" />
                      <span>Spending Report & Export (CSV)</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowAdminExportDropdown(false);
                        handleExport();
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-emerald-50 text-gray-700 hover:text-emerald-950 font-bold flex items-center gap-2 transition cursor-pointer border-t border-gray-100"
                    >
                      <Ticket className="w-4 h-4 text-emerald-600" />
                      <span>Quick Export All Tickets (CSV)</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => onOpenTeacherTimeline ? onOpenTeacherTimeline() : handleExport()}
                aria-label="View and Export Awarded Tickets by Timeline"
                title="View and Export Awarded Tickets by Timeline"
                className="hidden lg:flex items-center gap-1.5 bg-emerald-900/70 hover:bg-emerald-700 border border-amber-300/40 text-amber-200 px-3 py-2 rounded-xl transition text-xs sm:text-sm font-bold min-h-[44px] cursor-pointer"
              >
                <Calendar className="w-4 h-4 text-amber-300" aria-hidden="true" />
                <span className="hidden xl:inline">My Tickets &amp; Export</span>
                <span className="xl:hidden">Export</span>
              </button>
            )}

            <button onClick={onSignOut} aria-label="Sign Out" className="hidden sm:flex items-center gap-1 bg-emerald-900 hover:bg-emerald-950 px-3 py-2 rounded-xl transition text-xs sm:text-sm font-bold min-h-[44px]">
              <LogOut className="w-4 h-4" aria-hidden="true" /> <span className="hidden md:inline">Sign Out</span>
            </button>

            {/* Mobile Menu Toggle */}
            <button
              onClick={() => setShowMobileMenu(prev => !prev)}
              aria-label={showMobileMenu ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={showMobileMenu}
              className="flex items-center justify-center p-2 rounded-xl text-white hover:bg-emerald-700 transition min-h-[44px] min-w-[44px] lg:hidden"
            >
              {showMobileMenu ? <X className="w-5 h-5 text-amber-300" /> : <Menu className="w-5 h-5 text-amber-300" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Drawer */}
        {showMobileMenu && (
          <div className="lg:hidden bg-emerald-900 border-t border-emerald-700 px-4 py-4 space-y-3 shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between bg-emerald-950/80 p-3 rounded-xl border border-emerald-700/70">
              <div>
                <div className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider">Signed in as</div>
                <div className="text-sm font-black text-white">{profile.name}</div>
                {profile.grade && <div className="text-xs text-emerald-300 font-medium">{profile.grade}</div>}
              </div>
              <button
                onClick={() => { setShowMobileMenu(false); onRoleSwitch(); }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 text-emerald-950 hover:bg-amber-300 rounded-lg text-xs font-black capitalize shadow-sm transition min-h-[36px]"
                aria-label={`Change Role (Current: ${profile.role})`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>{profile.role}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => { setShowMobileMenu(false); if (onSync) onSync(); }}
                disabled={isSyncing}
                className="flex items-center justify-center gap-2 bg-emerald-800 hover:bg-emerald-700 text-amber-200 border border-amber-300/30 p-2.5 rounded-xl font-bold text-xs transition min-h-[44px] col-span-2 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 text-amber-300 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Syncing Latest Data...' : 'Sync Latest Data Now'}</span>
              </button>

              <button
                onClick={() => { setShowMobileMenu(false); onRoleSwitch(); }}
                className="flex items-center gap-2 bg-emerald-800 hover:bg-emerald-700 text-amber-200 border border-amber-300/30 p-2.5 rounded-xl font-bold text-xs transition min-h-[44px]"
              >
                <Settings className="w-4 h-4 text-amber-300" />
                <span>Switch Role</span>
              </button>

              <button
                onClick={() => { setShowMobileMenu(false); onChangePassword(); }}
                className="flex items-center gap-2 bg-emerald-800 hover:bg-emerald-700 text-amber-200 border border-amber-300/30 p-2.5 rounded-xl font-bold text-xs transition min-h-[44px]"
              >
                <Key className="w-4 h-4 text-amber-300" />
                <span>Password</span>
              </button>

              <button
                onClick={() => { setShowMobileMenu(false); onHelp(); }}
                className="flex items-center gap-2 bg-emerald-800 hover:bg-emerald-700 text-white p-2.5 rounded-xl font-bold text-xs transition min-h-[44px]"
              >
                <HelpCircle className="w-4 h-4 text-emerald-300" />
                <span>Help Guide</span>
              </button>

              <button
                onClick={() => { setShowMobileMenu(false); if (onOpenTeacherTimeline) onOpenTeacherTimeline(); }}
                className="flex items-center gap-2 bg-emerald-800 hover:bg-emerald-700 text-amber-200 border border-amber-300/30 p-2.5 rounded-xl font-bold text-xs transition min-h-[44px]"
              >
                <Calendar className="w-4 h-4 text-amber-300" />
                <span>Tickets Timeline</span>
              </button>

              {profile.role === 'admin' && (
                <>
                  <button
                    onClick={() => { setShowMobileMenu(false); handleExport(); }}
                    className="flex items-center gap-2 bg-emerald-800 hover:bg-emerald-700 text-white p-2.5 rounded-xl font-bold text-xs transition min-h-[44px]"
                  >
                    <Ticket className="w-4 h-4 text-emerald-300" />
                    <span>Export All CSV</span>
                  </button>
                  <button
                    onClick={() => { setShowMobileMenu(false); if (onOpenSpendingReport) onOpenSpendingReport(); }}
                    className="flex items-center gap-2 bg-emerald-800 hover:bg-emerald-700 text-amber-200 border border-amber-300/30 p-2.5 rounded-xl font-bold text-xs transition min-h-[44px]"
                  >
                    <ShoppingBag className="w-4 h-4 text-amber-300" />
                    <span>Spending Report</span>
                  </button>
                </>
              )}

              <button
                onClick={() => { setShowMobileMenu(false); onOpenAccessibility(); }}
                className="flex items-center gap-2 bg-emerald-800 hover:bg-emerald-700 text-white p-2.5 rounded-xl font-bold text-xs transition min-h-[44px] col-span-2"
              >
                <Eye className="w-4 h-4 text-amber-300" />
                <span>Accessibility</span>
              </button>

              {!isStandalone && (
                <button
                  onClick={() => { setShowMobileMenu(false); onOpenInstall(); }}
                  className="flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-emerald-950 p-2.5 rounded-xl font-black text-xs transition min-h-[44px] col-span-2 shadow-sm"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Install App on Device</span>
                </button>
              )}

              <button
                onClick={() => { setShowMobileMenu(false); onSignOut(); }}
                className="flex items-center justify-center gap-2 bg-red-950/70 hover:bg-red-900 text-red-100 border border-red-800/50 p-2.5 rounded-xl font-bold text-xs transition min-h-[44px] col-span-2"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}

function Login({ onLoginSuccess, showToast, onOpenAccessibility, onOpenInstall, isStandalone }) {
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const savedTab = localStorage.getItem('rrd_last_login_tab');
      if (savedTab === 'teacher' || savedTab === 'student') return savedTab;
      if (localStorage.getItem('user_email')) return 'teacher';
    } catch (e) { }
    return 'student';
  });
  const [teacherMode, setTeacherMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Form Fields
  const [studentId, setStudentId] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem('user_email') || '';
    } catch (e) {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('homeroom');
  const [adminPassword, setAdminPassword] = useState('');

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setError('');
    try {
      localStorage.setItem('rrd_last_login_tab', tab);
    } catch (e) { }
  };

  const handleStudentSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.fetch('/api/auth/student', {
        method: 'POST',
        body: JSON.stringify({ studentId, pinCode })
      });
      try {
        localStorage.setItem('rrd_last_login_tab', 'student');
      } catch (err) { }
      showToast(`Welcome back, ${data.profile.name}!`);
      onLoginSuccess(data.profile, data.token);
    } catch (err) {
      setError(err.message || 'Invalid Student ID or PIN');
    } finally {
      setLoading(false);
    }
  };

  const handleTeacherSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (teacherMode === 'register') {
        await api.fetch('/api/auth/teacher/register', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password, name, role, adminPassword: role === 'admin' ? adminPassword : undefined })
        });
        showToast("Registration successful! Logging in...");
      }

      const data = await api.fetch('/api/auth/teacher', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password })
      });
      showToast(`Logged in as ${data.profile.name}`);

      try {
        localStorage.setItem('user_email', email.trim().toLowerCase());
        localStorage.setItem('rrd_last_login_tab', 'teacher');
      } catch (err) { }

      // Register with browser Password Manager / AutoFill API (Chrome & Safari WebKit)
      if (window.PasswordCredential && navigator.credentials?.store) {
        try {
          const cred = new window.PasswordCredential({
            id: email.trim().toLowerCase(),
            password: password,
            name: data.profile.name || email.trim()
          });
          navigator.credentials.store(cred).catch(() => { });
        } catch (credErr) { }
      }

      onLoginSuccess(data.profile, data.token);
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setError("Please enter your school email address.");
      return;
    }
    if (password !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    if (password.length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    setError('');
    setLoading(true);
    try {
      const data = await api.fetch('/api/auth/teacher/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), newPassword: password })
      });
      showToast(data.message || "Password reset successfully! Please log in.");
      setTeacherMode('login');
    } catch (err) {
      setError(err.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-between bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 px-4 py-8 text-gray-900">
      <div className="w-full max-w-md flex justify-end gap-2 mb-4">
        <button
          type="button"
          onClick={onOpenAccessibility}
          className="bg-emerald-950/80 hover:bg-emerald-950 text-amber-300 border border-amber-300/40 px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 min-h-[44px]"
          aria-label="Accessibility Options and Section 508 Statement"
        >
          <Eye className="w-4 h-4" aria-hidden="true" />
          <span>Accessibility</span>
        </button>

        {!isStandalone && (
          <button
            type="button"
            onClick={onOpenInstall}
            className="bg-amber-400 hover:bg-amber-300 text-emerald-950 font-extrabold px-3.5 py-2 rounded-xl text-xs transition shadow-md flex items-center gap-1.5 min-h-[44px]"
            aria-label="Install RRD Ticket Tracker App on iPad, iPhone or Android"
          >
            <Smartphone className="w-4 h-4" aria-hidden="true" />
            <span>Install App</span>
          </button>
        )}
      </div>

      <div className="max-w-md w-full space-y-6 bg-white p-8 rounded-3xl shadow-2xl border border-emerald-100">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <img src="/favicon.svg" alt="Rolling Ridge Elementary School Crest" className="w-20 h-20 rounded-2xl shadow-lg border-2 border-emerald-500" />
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-black text-gray-900 font-display tracking-tight">
            Rolling Ridge <span className="text-emerald-700">Tickets</span>
          </h1>
          <p className="text-xs font-bold text-emerald-800 uppercase tracking-widest">
            PBIS Green Ticket Tracker • LCPS
          </p>
        </div>

        {/* Tab Toggle */}
        <div role="tablist" aria-label="Portal Types" className="flex bg-emerald-50 p-1.5 rounded-2xl border border-emerald-200">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'student'}
            onClick={() => handleTabChange('student')}
            className={`flex-1 py-2.5 text-xs sm:text-sm font-extrabold rounded-xl transition-all min-h-[44px] ${activeTab === 'student' ? 'bg-emerald-700 text-white shadow-md' : 'text-emerald-900 hover:text-emerald-950'}`}
          >
            Student Portal
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'teacher'}
            onClick={() => handleTabChange('teacher')}
            className={`flex-1 py-2.5 text-xs sm:text-sm font-extrabold rounded-xl transition-all min-h-[44px] ${activeTab === 'teacher' ? 'bg-emerald-700 text-white shadow-md' : 'text-emerald-900 hover:text-emerald-950'}`}
          >
            Teacher Access
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-xl shadow-xs" role="alert">
            <div className="flex">
              <div className="flex-shrink-0">
                <AlertTriangle className="h-5 w-5 text-red-500" aria-hidden="true" />
              </div>
              <div className="ml-3">
                <p className="text-xs font-bold text-red-800">{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Student Portal Form */}
        <div className={activeTab === 'student' ? 'block' : 'hidden'} aria-hidden={activeTab !== 'student'}>
          <form key="student-portal-form" method="post" action="#" className="mt-4 space-y-4" onSubmit={handleStudentSubmit} autoComplete="on">
            <div>
              <label htmlFor="student-id" className="block text-xs font-bold text-gray-700 mb-1">Student ID Number</label>
              <input
                id="student-id"
                name="username"
                type="text"
                autoComplete="username"
                inputMode="numeric"
                required={activeTab === 'student'}
                value={studentId}
                onChange={e => setStudentId(e.target.value)}
                className="w-full p-3.5 border border-gray-300 rounded-xl focus:ring-4 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition text-center text-lg font-bold tracking-widest min-h-[44px]"
                placeholder="e.g. 1001"
              />
            </div>
            <div>
              <label htmlFor="student-pin" className="block text-xs font-bold text-gray-700 mb-1">4-Digit PIN</label>
              <input
                id="student-pin"
                name="current-password"
                type="password"
                autoComplete="current-password"
                maxLength={4}
                required={activeTab === 'student'}
                value={pinCode}
                onChange={e => setPinCode(e.target.value)}
                className="w-full p-3.5 border border-gray-300 rounded-xl focus:ring-4 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition tracking-widest text-center text-lg font-bold min-h-[44px]"
                placeholder="••••"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center items-center py-3.5 px-4 border border-transparent text-base font-extrabold rounded-2xl text-white bg-emerald-700 hover:bg-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-500 transition shadow-lg disabled:opacity-50 mt-6 min-h-[44px]"
            >
              {loading ? 'Logging in...' : 'Log In to Student Portal'}
            </button>
          </form>
        </div>

        {/* Teacher Access Form */}
        <div className={activeTab === 'teacher' ? 'block' : 'hidden'} aria-hidden={activeTab !== 'teacher'}>
          {teacherMode === 'forgot' ? (
            <form key="teacher-forgot-form" method="post" action="#" className="mt-4 space-y-4" onSubmit={handleForgotSubmit} autoComplete="on">
              <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-200 text-xs text-emerald-900 font-medium">
                Enter your school email address and your desired new password below to reset your credentials.
              </div>
              <div>
                <label htmlFor="forgot-teacher-email" className="block text-xs font-bold text-gray-700 mb-1">School Email Address</label>
                <input
                  id="forgot-teacher-email"
                  name="username"
                  type="email"
                  autoComplete="username"
                  required={activeTab === 'teacher' && teacherMode === 'forgot'}
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full p-3 border border-gray-300 rounded-xl focus:ring-4 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition text-sm font-semibold min-h-[44px]"
                  placeholder="teacher@lcps.org"
                />
              </div>
              <div>
                <label htmlFor="forgot-teacher-password" className="block text-xs font-bold text-gray-700 mb-1">New Password</label>
                <input
                  id="forgot-teacher-password"
                  name="new-password"
                  type="password"
                  autoComplete="new-password"
                  required={activeTab === 'teacher' && teacherMode === 'forgot'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full p-3 border border-gray-300 rounded-xl focus:ring-4 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition text-sm font-semibold min-h-[44px]"
                  placeholder="Minimum 4 characters"
                />
              </div>
              <div>
                <label htmlFor="forgot-teacher-confirm" className="block text-xs font-bold text-gray-700 mb-1">Confirm New Password</label>
                <input
                  id="forgot-teacher-confirm"
                  name="confirm-new-password"
                  type="password"
                  autoComplete="new-password"
                  required={activeTab === 'teacher' && teacherMode === 'forgot'}
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className="w-full p-3 border border-gray-300 rounded-xl focus:ring-4 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition text-sm font-semibold min-h-[44px]"
                  placeholder="Re-type new password"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center items-center py-3.5 px-4 border border-transparent text-base font-extrabold rounded-2xl text-white bg-emerald-700 hover:bg-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-500 transition shadow-lg disabled:opacity-50 mt-6 min-h-[44px]"
              >
                {loading ? 'Resetting Password...' : 'Reset Password & Log In'}
              </button>
              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 mt-4 text-xs">
                <button
                  type="button"
                  onClick={() => { setTeacherMode('login'); setError(''); }}
                  className="text-emerald-700 hover:underline font-bold py-1.5 px-2"
                >
                  ← Back to Login
                </button>
                <button
                  type="button"
                  onClick={() => { setTeacherMode('register'); setError(''); }}
                  className="text-emerald-700 hover:underline font-bold py-1.5 px-2"
                >
                  Register New Account
                </button>
              </div>
            </form>
          ) : (
            <form key={teacherMode === 'register' ? "teacher-register-form" : "teacher-login-form"} method="post" action="#" className="mt-4 space-y-4" onSubmit={handleTeacherSubmit} autoComplete="on">
              {teacherMode === 'register' && (
                <>
                  <div>
                    <label htmlFor="teacher-name" className="block text-xs font-bold text-gray-700 mb-1">Last Name</label>
                    <input
                      id="teacher-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      required={activeTab === 'teacher' && teacherMode === 'register'}
                      value={name}
                      onChange={e => setName(e.target.value)}
                      className="w-full p-3 border border-gray-300 rounded-xl focus:ring-4 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition text-sm font-semibold min-h-[44px]"
                      placeholder="e.g. Smith"
                    />
                  </div>
                  <div>
                    <label htmlFor="teacher-role" className="block text-xs font-bold text-gray-700 mb-1">Role</label>
                    <select
                      id="teacher-role"
                      name="role"
                      value={role}
                      onChange={e => setRole(e.target.value)}
                      className="w-full p-3 border border-gray-300 rounded-xl focus:ring-4 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition bg-white text-sm font-semibold min-h-[44px]"
                    >
                      <option value="homeroom">Homeroom Teacher</option>
                      <option value="specialist">Specialist</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </div>
                  {role === 'admin' && (
                    <div>
                      <label htmlFor="admin-password" className="block text-xs font-bold text-gray-700 mb-1">Admin Password</label>
                      <input
                        id="admin-password"
                        name="admin-password"
                        type="password"
                        autoComplete="new-password"
                        required={activeTab === 'teacher' && teacherMode === 'register' && role === 'admin'}
                        value={adminPassword}
                        onChange={e => setAdminPassword(e.target.value)}
                        className="w-full p-3 border border-gray-300 rounded-xl focus:ring-4 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition text-sm font-semibold min-h-[44px]"
                        placeholder="Enter admin password"
                      />
                    </div>
                  )}
                </>
              )}
              <div>
                <label htmlFor="teacher-email" className="block text-xs font-bold text-gray-700 mb-1">School Email Address</label>
                <input
                  id="teacher-email"
                  name="username"
                  type="email"
                  autoComplete="username"
                  required={activeTab === 'teacher' && teacherMode !== 'forgot'}
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full p-3 border border-gray-300 rounded-xl focus:ring-4 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition text-sm font-semibold min-h-[44px]"
                  placeholder="teacher@lcps.org"
                />
              </div>
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label htmlFor="teacher-password" className="block text-xs font-bold text-gray-700">Password</label>
                  {teacherMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => { setTeacherMode('forgot'); setError(''); }}
                      className="text-xs text-emerald-700 hover:underline font-bold"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="teacher-password"
                  name="password"
                  type="password"
                  autoComplete={teacherMode === 'register' ? "new-password" : "current-password"}
                  required={activeTab === 'teacher' && teacherMode !== 'forgot'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full p-3 border border-gray-300 rounded-xl focus:ring-4 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition text-sm font-semibold min-h-[44px]"
                  placeholder="••••••••"
                />
              </div>

              {isStandalone && (
                <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-xl p-3 text-xs text-emerald-900 flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <p className="font-bold text-[12px]">iPad Web App Autofill Tip</p>
                    <p className="text-[11px] text-emerald-800 leading-relaxed">
                      To autofill with Chrome or iCloud on this iPad, turn on AutoFill in: <span className="font-semibold">Settings → Passwords → Password Options → AutoFill from Chrome / Passwords</span>.
                    </p>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center items-center py-3.5 px-4 border border-transparent text-base font-extrabold rounded-2xl text-white bg-emerald-700 hover:bg-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-500 transition shadow-lg disabled:opacity-50 mt-6 min-h-[44px]"
              >
                {loading ? 'Processing...' : teacherMode === 'register' ? 'Register & Log In' : 'Log In to Teacher Portal'}
              </button>
              <div className="text-center mt-4">
                <button
                  type="button"
                  onClick={() => { setTeacherMode(teacherMode === 'register' ? 'login' : 'register'); setError(''); }}
                  className="text-xs text-emerald-700 hover:underline font-bold py-2 px-3 rounded-lg"
                >
                  {teacherMode === 'register' ? 'Already have an account? Log in instead' : 'Need a teacher account? Register here'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="mt-8 text-center text-xs text-emerald-200/90 font-medium max-w-sm">
        <p>Rolling Ridge Elementary School • Loudoun County Public Schools</p>
        <p className="text-[11px] text-emerald-300 mt-1">Section 508 & Virginia State Accessible Web Application</p>
      </div>
    </div>
  );
}

function MathSprintGame() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [num1, setNum1] = useState(0);
  const [num2, setNum2] = useState(0);
  const [op, setOp] = useState('+');
  const [answer, setAnswer] = useState('');
  const [highScore, setHighScore] = useState(() => Number(localStorage.getItem('math_sprint_highscore') || 0));
  const [message, setMessage] = useState('');
  const [correctAnswer, setCorrectAnswer] = useState(0);

  const generateQuestion = () => {
    const ops = ['+', '-', '*'];
    const selectedOp = ops[Math.floor(Math.random() * ops.length)];
    let n1, n2;
    if (selectedOp === '*') {
      n1 = Math.floor(Math.random() * 8) + 2;
      n2 = Math.floor(Math.random() * 8) + 2;
    } else {
      n1 = Math.floor(Math.random() * 40) + 10;
      n2 = Math.floor(Math.random() * 30) + 5;
      if (n1 < n2) {
        const temp = n1;
        n1 = n2;
        n2 = temp;
      }
    }
    setNum1(n1);
    setNum2(n2);
    setOp(selectedOp);
    let ans;
    if (selectedOp === '+') ans = n1 + n2;
    else if (selectedOp === '-') ans = n1 - n2;
    else ans = n1 * n2;
    setCorrectAnswer(ans);
    setAnswer('');
    setMessage('');
  };

  const startGame = () => {
    setIsPlaying(true);
    setScore(0);
    setTimeLeft(30);
    generateQuestion();
  };

  useEffect(() => {
    if (!isPlaying) return;
    if (timeLeft <= 0) {
      setIsPlaying(false);
      if (score > highScore) {
        setHighScore(score);
        localStorage.setItem('math_sprint_highscore', score);
        setMessage('New Personal Best! 🎉');
      } else {
        setMessage('Game Over! Great job! 🌟');
      }
      return;
    }
    const timer = setTimeout(() => setTimeLeft(timeLeft - 1), 1000);
    return () => clearTimeout(timer);
  }, [timeLeft, isPlaying, score, highScore]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const parsedAns = Number(answer.trim());
    if (parsedAns === correctAnswer) {
      setScore(s => s + 10);
      setMessage('Correct! +10 pts 🌟');
      setTimeout(generateQuestion, 500);
    } else {
      setMessage('Try again! ❌');
    }
  };

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-bold text-navy-950 text-lg flex items-center gap-2">
          <Gamepad2 className="w-5 h-5 text-purple-500" aria-hidden="true" />
          <span>Brain Sprint Math Game</span>
        </h2>
        <span className="text-xs font-bold text-purple-600 bg-purple-50 px-2.5 py-1 rounded-full">High Score: {highScore} pts</span>
      </div>

      {!isPlaying ? (
        <div className="text-center py-6 space-y-4 flex-1 flex flex-col justify-center">
          <p className="text-sm text-gray-500">Train your brain! Answer as many math equations as you can in 30 seconds!</p>
          <button
            onClick={startGame}
            className="bg-purple-600 hover:bg-purple-700 text-white font-bold py-2.5 px-6 rounded-xl transition text-sm shadow-sm w-fit mx-auto cursor-pointer"
          >
            Start Game 🚀
          </button>
          {message && <div className="text-sm font-bold text-brand-600 animate-bounce">{message}</div>}
        </div>
      ) : (
        <div className="space-y-4 flex-1 flex flex-col justify-between">
          <div className="flex justify-between items-center text-sm font-bold text-gray-600">
            <div>Score: <span className="text-purple-600">{score}</span></div>
            <div className={`${timeLeft <= 5 ? 'text-red-500 animate-pulse' : 'text-gray-500'}`}>Time Left: {timeLeft}s</div>
          </div>
          <div className="bg-purple-50/50 p-6 rounded-2xl text-center border border-purple-100">
            <div className="text-3xl font-black text-purple-900 font-display select-none">
              {num1} {op === '*' ? '×' : op} {num2} = ?
            </div>
          </div>
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="number"
              required
              autoFocus
              value={answer}
              onChange={e => setAnswer(e.target.value)}
              placeholder="Your answer"
              className="flex-1 p-3 border border-gray-300 rounded-xl text-center font-bold text-lg focus:ring-purple-500 focus:border-purple-500 outline-none"
            />
            <button type="submit" className="bg-purple-600 hover:bg-purple-700 text-white px-5 rounded-xl font-bold transition text-sm shadow-sm cursor-pointer">Submit</button>
          </form>
          {message && (
            <div className={`text-center text-xs font-bold ${message.includes('Correct') ? 'text-green-600' : 'text-red-500'}`}>
              {message}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StudentDashboard({ studentData, onSignOut, onOpenAccessibility, onOpenInstall, isStandalone, onSync, isSyncing }) {
  const { profile, tickets, spending, classGoal, gradeGoal, wallet, goldenCount, classTicketsEarned, gradeGoldenEarned } = studentData;
  const [avatar, setAvatar] = useState(() => {
    return localStorage.getItem(`avatar_${profile.name}`) || '🐼';
  });
  const [showAvatarModal, setShowAvatarModal] = useState(false);

  const avatars = [
    { emoji: '🐼', name: 'Friendly Panda' },
    { emoji: '🦁', name: 'Brave Lion' },
    { emoji: '🦊', name: 'Clever Fox' },
    { emoji: '🦖', name: 'Super Dino' },
    { emoji: '🦉', name: 'Wise Owl' },
    { emoji: '🦄', name: 'Cosmic Unicorn' },
    { emoji: '🐨', name: 'Happy Koala' },
    { emoji: '🚀', name: 'Space Explorer' },
    { emoji: '🐝', name: 'Busy Bee' },
    { emoji: '🐸', name: 'Leaping Frog' },
  ];

  const handleSelectAvatar = (emoji) => {
    setAvatar(emoji);
    localStorage.setItem(`avatar_${profile.name}`, emoji);
    setShowAvatarModal(false);
  };

  const reasonCounts = { Respectful: 0, Responsible: 0, Determined: 0 };
  tickets.forEach(t => {
    if (reasonCounts[t.reason] !== undefined) reasonCounts[t.reason]++;
  });

  const recentActivity = [
    ...tickets.map(t => ({ ...t, type: 'earned', key: `t-${t.id}` })),
    ...spending.map(s => ({ ...s, type: 'spent', key: `s-${s.id}` }))
  ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  const classProgress = classGoal && classGoal.goalTickets ? Math.min(100, Math.round((classTicketsEarned / classGoal.goalTickets) * 100)) : 0;
  const gradeProgress = gradeGoal && gradeGoal.goalGolden ? Math.min(100, Math.round((gradeGoldenEarned / gradeGoal.goalGolden) * 100)) : 0;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans text-gray-800">
      <header role="banner">
        <nav className="bg-emerald-800 text-white shadow-lg" aria-label="Student Navigation">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              <div className="flex items-center gap-3">
                <img src="/favicon.svg" alt="Rolling Ridge Elementary Crest" className="w-9 h-9 rounded-lg shadow-sm border border-emerald-400" />
                <span className="font-display font-extrabold text-lg sm:text-xl tracking-tight">Rolling Ridge <span className="text-amber-300">Student Portal</span></span>
              </div>
              <div className="flex items-center gap-2 sm:gap-3">
                <span className="text-xs sm:text-sm font-semibold text-emerald-100 hidden md:inline">Hello, {profile.name}</span>

                <button
                  type="button"
                  onClick={onSync}
                  disabled={isSyncing}
                  aria-label={isSyncing ? "Syncing tickets..." : "Sync latest tickets"}
                  title="Sync latest tickets and balances with server"
                  className="flex items-center gap-1 bg-emerald-900/70 hover:bg-emerald-700 text-amber-200 border border-amber-300/30 px-2.5 py-2 rounded-xl text-xs font-bold transition min-h-[44px] disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 text-amber-300 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span className="hidden sm:inline">{isSyncing ? 'Syncing...' : 'Sync'}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenAccessibility}
                  aria-label="Accessibility Settings"
                  className="flex items-center gap-1 bg-emerald-900/70 hover:bg-emerald-700 text-amber-200 border border-amber-300/30 px-2.5 py-2 rounded-xl text-xs font-bold transition min-h-[44px]"
                >
                  <Eye className="w-4 h-4 text-amber-300" aria-hidden="true" />
                  <span className="hidden sm:inline">Accessibility</span>
                </button>

                {!isStandalone && (
                  <button
                    type="button"
                    onClick={onOpenInstall}
                    aria-label="Install App"
                    className="flex items-center gap-1 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-extrabold px-2.5 py-2 rounded-xl text-xs transition shadow-md min-h-[44px]"
                  >
                    <Smartphone className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Install App</span>
                  </button>
                )}

                <button
                  onClick={onSignOut}
                  aria-label="Sign Out"
                  className="flex items-center gap-1 bg-emerald-900 hover:bg-emerald-950 px-3 py-2 rounded-xl text-xs font-bold transition min-h-[44px]"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        </nav>
      </header>

      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            {/* Mascot Avatar Display */}
            <div className="w-16 h-16 rounded-full bg-brand-100 flex items-center justify-center text-4xl shadow-inner border border-brand-200 flex-shrink-0 relative group">
              <span className="select-none">{avatar}</span>
              <button
                onClick={() => setShowAvatarModal(true)}
                title="Change Avatar"
                className="absolute inset-0 bg-black/40 text-white text-[10px] font-black rounded-full opacity-0 group-hover:opacity-100 transition flex items-center justify-center cursor-pointer border-none outline-none"
              >
                EDIT
              </button>
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-navy-950 font-display">Welcome Back, {profile.name}!</h1>
              <p className="text-gray-500 text-sm mt-1">Homeroom: <span className="font-bold text-navy-800">{profile.homeroom || 'N/A'}</span> • Grade: <span className="font-bold text-navy-800">{profile.grade || 'N/A'}</span></p>
            </div>
          </div>
          <div className="bg-brand-50 border border-brand-100 px-6 py-4 rounded-xl flex items-center gap-4">
            <div className="bg-brand-600 p-2.5 rounded-xl text-white">
              <Award className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs text-brand-700 font-bold uppercase tracking-wider">Spendable Balance</div>
              <div className="text-3xl font-black text-brand-900 leading-none mt-1">{wallet.balance} <span className="text-sm font-bold text-brand-700">Tickets</span></div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-navy-950 text-lg flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-500" aria-hidden="true" />
                <span>Class Reward Goal</span>
              </h2>
              {classGoal && <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">{classProgress}% Complete</span>}
            </div>
            {classGoal ? (
              <div className="space-y-3">
                <div className="text-navy-900 font-semibold">{classGoal.rewardText}</div>
                <div className="flex justify-between text-xs text-gray-500 font-medium">
                  <span>Class Tickets: {classTicketsEarned}</span>
                  <span>Goal: {classGoal.goalTickets}</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={classProgress}
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-label="Class reward goal progress"
                  className="w-full bg-gray-100 rounded-full h-3.5 overflow-hidden"
                >
                  <div className="bg-blue-500 h-full rounded-full transition-all duration-500" style={{ width: `${classProgress}%` }} />
                </div>
              </div>
            ) : (
              <div className="text-gray-400 text-sm text-center py-6">No class goal has been set by your homeroom teacher yet.</div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-navy-950 text-lg flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500" aria-hidden="true" />
                <span>Grade Golden Ticket Goal</span>
              </h2>
              {gradeGoal && <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full">{gradeProgress}% Complete</span>}
            </div>
            {gradeGoal ? (
              <div className="space-y-3">
                <div className="text-navy-900 font-semibold">{gradeGoal.rewardText}</div>
                <div className="flex justify-between text-xs text-gray-500 font-medium">
                  <span>Grade Golden Tickets: {gradeGoldenEarned}</span>
                  <span>Goal: {gradeGoal.goalGolden}</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={gradeProgress}
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-label="Grade golden ticket goal progress"
                  className="w-full bg-gray-100 rounded-full h-3.5 overflow-hidden"
                >
                  <div className="bg-amber-500 h-full rounded-full transition-all duration-500" style={{ width: `${gradeProgress}%` }} />
                </div>
              </div>
            ) : (
              <div className="text-gray-400 text-sm text-center py-6">No grade-level golden ticket goal has been set by the administrator yet.</div>
            )}
          </div>

          {/* Educational game for engagement */}
          <MathSprintGame />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-blue-50 border border-blue-100 p-5 rounded-2xl text-center space-y-1">
            <div className="text-2xl font-black text-blue-900">{reasonCounts.Respectful}</div>
            <div className="text-xs font-bold text-blue-700 uppercase tracking-wider">Respectful Tickets</div>
          </div>
          <div className="bg-amber-50 border border-amber-100 p-5 rounded-2xl text-center space-y-1">
            <div className="text-2xl font-black text-amber-900">{reasonCounts.Responsible}</div>
            <div className="text-xs font-bold text-amber-700 uppercase tracking-wider">Responsible Tickets</div>
          </div>
          <div className="bg-purple-50 border border-purple-100 p-5 rounded-2xl text-center space-y-1">
            <div className="text-2xl font-black text-purple-900">{reasonCounts.Determined}</div>
            <div className="text-xs font-bold text-purple-700 uppercase tracking-wider">Determined Tickets</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 bg-gray-50">
            <h3 className="font-bold text-navy-950 font-display text-base">My Recent Activity</h3>
          </div>
          <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto">
            {recentActivity.length > 0 ? (
              recentActivity.map(act => (
                <div key={act.key} className="flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition">
                  <div className="flex items-center gap-3">
                    <span className={`w-2.5 h-2.5 rounded-full ${act.type === 'earned' ? (act.reason === 'Respectful' ? 'bg-blue-500' : act.reason === 'Responsible' ? 'bg-amber-500' : 'bg-purple-500') : 'bg-red-500'}`} aria-hidden="true" />
                    <div>
                      <div className="font-semibold text-gray-900 text-sm">
                        {act.type === 'earned' ? `Earned ticket for being ${act.reason}` : `Redeemed points for ${act.item || 'Item'}`}
                      </div>
                      <div className="text-xs text-gray-400 mt-0.5">
                        {act.type === 'earned' ? `Given by ${act.teacherName}` : `Approved by ${act.teacherName}`} • {new Date(act.timestamp).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  <div className={`font-black text-sm ${act.type === 'earned' ? 'text-brand-600' : 'text-red-600'}`}>
                    {act.type === 'earned' ? '+1' : `-${act.amount}`}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-gray-400 text-center py-12 text-sm">You haven&apos;t earned or spent any tickets yet. Keep up the good work!</div>
            )}
          </div>
        </div>
      </main>

      {/* Avatar Modal */}
      {showAvatarModal && (
        <div className="fixed inset-0 bg-navy-950/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full border border-gray-100 shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-display font-black text-navy-950 text-base">Choose Your Mascot Avatar!</h3>
              <button onClick={() => setShowAvatarModal(false)} className="text-gray-400 hover:text-gray-700 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-5 gap-3">
              {avatars.map(av => (
                <button
                  key={av.emoji}
                  onClick={() => handleSelectAvatar(av.emoji)}
                  title={av.name}
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl border hover:bg-brand-50 hover:border-brand-500 transition duration-150 cursor-pointer ${avatar === av.emoji ? 'border-brand-600 bg-brand-50' : 'border-gray-200 bg-white'}`}
                >
                  {av.emoji}
                </button>
              ))}
            </div>
            <div className="flex justify-end pt-2">
              <button onClick={() => setShowAvatarModal(false)} className="px-4 py-2 border rounded-xl text-sm font-bold text-gray-600 bg-white cursor-pointer">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Clubs & Activity Groups Modal (School-wide Multi-Roster Classes) ---
function ClubsModal({
  isOpen,
  onClose,
  allStudents = [],
  studentGroups = [],
  onSaveGroup,
  onDeleteGroup,
  onSelectGroupAsActive,
  onAwardGroupTickets,
  currentUserEmail = '',
  currentUserName = '',
  profiles = [],
  isAdmin = false,
  isSubmitting = false
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState(null);
  const [clubName, setClubName] = useState('');
  const [clubDescription, setClubDescription] = useState('');
  const [selectedSponsors, setSelectedSponsors] = useState(new Set());
  const [selectedStudentIds, setSelectedStudentIds] = useState(new Set());

  // Search & Filters for student selection
  const [studentSearch, setStudentSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [homeroomFilter, setHomeroomFilter] = useState('all');

  useEffect(() => {
    if (!isOpen) {
      setIsEditing(false);
      setEditingGroupId(null);
      setClubName('');
      setClubDescription('');
      setSelectedSponsors(new Set());
      setSelectedStudentIds(new Set());
      setStudentSearch('');
      setGradeFilter('all');
      setHomeroomFilter('all');
    }
  }, [isOpen]);

  const allGrades = useMemo(() => [...new Set(allStudents.map(s => s.grade).filter(Boolean))].sort(), [allStudents]);
  const allHomerooms = useMemo(() => [...new Set(allStudents.map(s => s.homeroom).filter(Boolean))].sort(), [allStudents]);

  const filteredStudents = useMemo(() => {
    return allStudents.filter(s => {
      if (studentSearch) {
        const q = studentSearch.toLowerCase().trim();
        const matchesName = (s.name || '').toLowerCase().includes(q);
        const matchesId = String(s.id || '').toLowerCase().includes(q);
        if (!matchesName && !matchesId) return false;
      }
      if (gradeFilter !== 'all' && s.grade !== gradeFilter) return false;
      if (homeroomFilter !== 'all' && s.homeroom !== homeroomFilter) return false;
      return true;
    });
  }, [allStudents, studentSearch, gradeFilter, homeroomFilter]);

  if (!isOpen) return null;

  const handleStartCreate = () => {
    setEditingGroupId(null);
    setClubName('');
    setClubDescription('');
    const initialSponsors = new Set();
    if (currentUserEmail) initialSponsors.add(currentUserEmail);
    setSelectedSponsors(initialSponsors);
    setSelectedStudentIds(new Set());
    setStudentSearch('');
    setGradeFilter('all');
    setHomeroomFilter('all');
    setIsEditing(true);
  };

  const handleStartEdit = (grp) => {
    setEditingGroupId(grp.id);
    setClubName(grp.name || '');
    setClubDescription(grp.description || '');
    setSelectedSponsors(new Set(Array.isArray(grp.sponsors) ? grp.sponsors : []));

    const ids = new Set((grp.studentIds || []).map(String));
    if (Array.isArray(grp.studentNames)) {
      grp.studentNames.forEach(n => {
        const match = allStudents.find(s => (s.name || '').toLowerCase() === n.toLowerCase());
        if (match?.id) ids.add(String(match.id));
      });
    }
    setSelectedStudentIds(ids);
    setStudentSearch('');
    setGradeFilter('all');
    setHomeroomFilter('all');
    setIsEditing(true);
  };

  const toggleStudent = (sId) => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      if (next.has(sId)) next.delete(sId);
      else next.add(sId);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      filteredStudents.forEach(s => next.add(s.id));
      return next;
    });
  };

  const deselectAllFiltered = () => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      filteredStudents.forEach(s => next.delete(s.id));
      return next;
    });
  };

  const toggleSponsor = (email) => {
    setSelectedSponsors(prev => {
      const next = new Set(prev);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!clubName.trim()) return;
    const studentIdList = Array.from(selectedStudentIds);
    const selectedObjs = allStudents.filter(s => selectedStudentIds.has(s.id));
    const studentNameList = selectedObjs.map(s => s.name);

    const sponsorList = Array.from(selectedSponsors);
    if (sponsorList.length === 0 && currentUserEmail) {
      sponsorList.push(currentUserEmail);
    }

    onSaveGroup({
      id: editingGroupId || undefined,
      name: clubName.trim(),
      description: clubDescription.trim(),
      sponsors: sponsorList,
      studentIds: studentIdList,
      studentNames: studentNameList
    });
    setIsEditing(false);
  };

  // Filter groups visible to the current user (sponsors or admins)
  const myEmailLower = (currentUserEmail || '').trim().toLowerCase();
  const myNameLower = (currentUserName || '').trim().toLowerCase();
  const visibleGroups = isAdmin
    ? studentGroups
    : studentGroups.filter(g => {
      const sp = Array.isArray(g.sponsors) ? g.sponsors.map(s => String(s).trim().toLowerCase()) : [];
      return sp.length === 0 || sp.some(s => s === myEmailLower || s === myNameLower || (myNameLower && s.includes(myNameLower)));
    });

  return (
    <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl p-6 max-w-3xl w-full border border-emerald-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto flex flex-col justify-between">
        <div className="space-y-5">
          {/* Header */}
          <div className="flex justify-between items-center border-b pb-3">
            <div className="flex items-center gap-2.5">
              <div className="bg-gradient-to-br from-emerald-500 to-teal-600 p-2.5 rounded-xl text-white shadow-sm">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-extrabold text-gray-900 text-lg">
                  {isEditing ? (editingGroupId ? 'Edit Club & Roster' : 'Create New Club or Group') : 'Clubs & Activity Groups'}
                </h2>
                <p className="text-xs text-gray-500">
                  {isEditing ? 'Assign students across any grade or homeroom without altering their classroom teacher.' : 'Specialized rosters for clubs, interventions, or teams that keep students in their homerooms.'}
                </p>
              </div>
            </div>
            <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 rounded-full transition min-h-[44px] cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          {!isEditing ? (
            /* Clubs List View */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Active Clubs & Groups ({visibleGroups.length})
                </div>
                <button
                  type="button"
                  onClick={handleStartCreate}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Create New Club
                </button>
              </div>

              {visibleGroups.length === 0 ? (
                <div className="bg-emerald-50/50 border border-emerald-200/70 rounded-2xl p-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <h3 className="font-bold text-gray-900 text-base">No Clubs or Activity Groups Yet</h3>
                  <p className="text-xs text-gray-600 max-w-md mx-auto">
                    Create groups like <strong>Robotics Club</strong>, <strong>Safety Patrol</strong>, <strong>Chorus</strong>, or <strong>Reading Intervention</strong>. Students keep their regular homeroom teacher while having a dedicated class roster and goal in your dashboard!
                  </p>
                  <button
                    type="button"
                    onClick={handleStartCreate}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Create Your First Club
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleGroups.map(grp => {
                    const studentCount = (grp.studentIds?.length || grp.studentNames?.length || 0);
                    const memberNames = grp.studentNames || [];
                    const sponsorNames = (grp.sponsors || []).map(s => {
                      const p = profiles.find(prof => prof.email?.toLowerCase() === s.toLowerCase());
                      return p?.name || s.split('@')[0];
                    }).join(', ') || 'Self';

                    return (
                      <div key={grp.id} className="bg-white border border-emerald-200/80 rounded-2xl p-4 shadow-2xs hover:shadow-md transition flex flex-col justify-between space-y-3">
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-black text-gray-900 text-base">{grp.name}</span>
                                <span className="bg-emerald-100 text-emerald-800 text-xxs font-extrabold px-2 py-0.5 rounded-full border border-emerald-200">
                                  {studentCount} {studentCount === 1 ? 'student' : 'students'}
                                </span>
                              </div>
                              {grp.description && (
                                <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{grp.description}</p>
                              )}
                              <p className="text-xxs text-gray-400 mt-1">
                                <span className="font-semibold text-gray-600">Sponsors:</span> {sponsorNames}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteGroup(grp.id)}
                              className="text-gray-400 hover:text-red-600 p-1 rounded-lg hover:bg-red-50 transition cursor-pointer"
                              title="Delete Club"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Member Preview Chips */}
                          {memberNames.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {memberNames.slice(0, 5).map(name => {
                                const stObj = allStudents.find(s => s.name === name);
                                return (
                                  <span key={name} className="text-[10px] font-medium bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded-md" title={`${name} (${stObj?.homeroom || 'Homeroom'})`}>
                                    {name} {stObj?.homeroom ? `(${stObj.homeroom})` : ''}
                                  </span>
                                );
                              })}
                              {memberNames.length > 5 && (
                                <span className="text-[10px] font-bold text-gray-400 bg-gray-50 px-1.5 py-0.5 rounded-md">
                                  +{memberNames.length - 5} more
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="pt-2 border-t border-gray-150 space-y-2">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectGroupAsActive(grp.id);
                                onClose();
                              }}
                              className="flex-1 py-1.5 px-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                              title="Set this club as your active dashboard class"
                            >
                              <Users className="w-3.5 h-3.5" /> Open Active Class
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(grp)}
                              className="py-1.5 px-3 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                              title="Edit club name, description, and members"
                            >
                              <Settings className="w-3.5 h-3.5" /> Edit
                            </button>
                          </div>

                          {/* Quick 1-click group ticket awards */}
                          {onAwardGroupTickets && (
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1 flex items-center gap-1">
                                <Ticket className="w-3 h-3 text-emerald-600" /> Quick Award to All Members:
                              </div>
                              <div className="grid grid-cols-3 gap-1">
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => onAwardGroupTickets(grp.studentNames || [], grp.name, 'Respectful')}
                                  className="py-1 px-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xxs font-extrabold transition cursor-pointer text-center"
                                >
                                  +1 Respectful
                                </button>
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => onAwardGroupTickets(grp.studentNames || [], grp.name, 'Responsible')}
                                  className="py-1 px-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg text-xxs font-extrabold transition cursor-pointer text-center"
                                >
                                  +1 Responsible
                                </button>
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => onAwardGroupTickets(grp.studentNames || [], grp.name, 'Determined')}
                                  className="py-1 px-1 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xxs font-extrabold transition cursor-pointer text-center"
                                >
                                  +1 Determined
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Create / Edit Form */
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="club-name-input" className="block text-xs font-bold text-gray-700 mb-1">
                    Club or Group Name *
                  </label>
                  <input
                    id="club-name-input"
                    type="text"
                    required
                    placeholder="e.g. Safety Patrol / Robotics Club / Chorus"
                    value={clubName}
                    onChange={e => setClubName(e.target.value)}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm outline-none focus:ring-emerald-500 focus:border-emerald-500 bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="club-desc-input" className="block text-xs font-bold text-gray-700 mb-1">
                    Description or Meeting Schedule (Optional)
                  </label>
                  <input
                    id="club-desc-input"
                    type="text"
                    placeholder="e.g. Meets Tuesdays after school in Room 12"
                    value={clubDescription}
                    onChange={e => setClubDescription(e.target.value)}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm outline-none focus:ring-emerald-500 focus:border-emerald-500 bg-white"
                  />
                </div>
              </div>

              {/* Co-Sponsors */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Co-Sponsors & Leaders (Who can manage this club)
                </label>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 border border-gray-200 rounded-xl bg-gray-50">
                  {profiles.filter(p => p.email).map(p => {
                    const isChecked = selectedSponsors.has(p.email);
                    return (
                      <button
                        key={p.email}
                        type="button"
                        onClick={() => toggleSponsor(p.email)}
                        className={`text-xs px-2.5 py-1 rounded-lg border font-semibold transition cursor-pointer flex items-center gap-1 ${isChecked ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'}`}
                      >
                        {isChecked && <CheckCircle2 className="w-3 h-3 text-white" />}
                        <span>{p.name || p.email}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Student Roster Selection */}
              <div className="space-y-2 pt-2 border-t border-gray-200">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-gray-900 uppercase tracking-wider">
                      Select Club Students
                    </span>
                    <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
                      {selectedStudentIds.size} Selected
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={selectAllFiltered}
                      className="text-xs text-emerald-700 font-bold hover:underline cursor-pointer"
                    >
                      Select All Filtered ({filteredStudents.length})
                    </button>
                    <span className="text-gray-300">|</span>
                    <button
                      type="button"
                      onClick={deselectAllFiltered}
                      className="text-xs text-gray-500 font-bold hover:underline cursor-pointer"
                    >
                      Deselect Filtered
                    </button>
                  </div>
                </div>

                {/* Filters Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-3" />
                    <input
                      type="text"
                      placeholder="Search name or ID..."
                      value={studentSearch}
                      onChange={e => setStudentSearch(e.target.value)}
                      className="w-full pl-8 pr-2.5 py-1.5 border border-gray-300 rounded-xl text-xs outline-none focus:ring-emerald-500 focus:border-emerald-500 bg-white"
                    />
                  </div>
                  <select
                    value={gradeFilter}
                    onChange={e => setGradeFilter(e.target.value)}
                    className="p-1.5 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium cursor-pointer"
                  >
                    <option value="all">All Grades ({allGrades.length})</option>
                    {allGrades.map(g => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                  <select
                    value={homeroomFilter}
                    onChange={e => setHomeroomFilter(e.target.value)}
                    className="p-1.5 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium cursor-pointer"
                  >
                    <option value="all">All Homerooms ({allHomerooms.length})</option>
                    {allHomerooms.map(h => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>

                {/* Scrollable Students List */}
                <div className="max-h-60 overflow-y-auto border border-gray-200 rounded-2xl bg-white p-2 divide-y divide-gray-100">
                  {filteredStudents.length === 0 ? (
                    <div className="p-4 text-center text-xs text-gray-400">
                      No students match the selected search and filter criteria.
                    </div>
                  ) : (
                    filteredStudents.map(st => {
                      const isChecked = selectedStudentIds.has(st.id);
                      return (
                        <label
                          key={st.id}
                          className={`flex items-center justify-between p-2 hover:bg-gray-50 rounded-xl cursor-pointer transition text-xs ${isChecked ? 'bg-emerald-50/50' : ''}`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleStudent(st.id)}
                              className="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer"
                            />
                            <div className="truncate">
                              <span className="font-bold text-gray-900 block truncate">{st.name}</span>
                              <span className="text-[10px] text-gray-400">ID: {st.id}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
                            <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-100/70 border border-emerald-200 px-2 py-0.5 rounded-full">
                              🏠 {st.homeroom || 'No Homeroom'} {st.grade ? `· ${st.grade}` : ''}
                            </span>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Form Actions */}
              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 border rounded-xl text-xs font-bold text-gray-600 bg-white hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!clubName.trim() || isSubmitting}
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold disabled:opacity-50 transition shadow-sm cursor-pointer"
                >
                  {isSubmitting ? 'Saving...' : (editingGroupId ? 'Save Changes' : 'Save Club & Roster')}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Modal Footer */}
        <div className="border-t pt-3 flex justify-between items-center text-xxs text-gray-400">
          <span>Students retain their primary homerooms at all times.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 border rounded-lg text-xs font-bold text-gray-600 bg-white hover:bg-gray-50 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Group Management Modal ---
function GroupManagementModal({
  isOpen,
  onClose,
  students,
  customGroups = [],
  onSaveGroup,
  onDeleteGroup,
  onSelectGroupMembers,
  onAwardGroupTickets,
  currentSelectedCount = 0,
  isSubmitting = false
}) {
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState(new Set());
  const [isCreating, setIsCreating] = useState(false);
  const [selectedGroupIds, setSelectedGroupIds] = useState(new Set());

  useEffect(() => {
    if (!isOpen) {
      setSelectedGroupIds(new Set());
      setIsCreating(false);
      setNewGroupName('');
      setSelectedMembers(new Set());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleGroupSelection = (groupId) => {
    setSelectedGroupIds(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleSelectAllGroups = () => {
    if (selectedGroupIds.size === customGroups.length) {
      setSelectedGroupIds(new Set());
    } else {
      setSelectedGroupIds(new Set(customGroups.map(g => g.id)));
    }
  };

  const checkedGroups = customGroups.filter(g => selectedGroupIds.has(g.id));
  const uniqueSelectedMembers = Array.from(new Set(checkedGroups.flatMap(g => g.members)));

  const toggleMember = (name) => {
    setSelectedMembers(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const handleCreateGroup = (e) => {
    e.preventDefault();
    if (!newGroupName.trim() || selectedMembers.size === 0) return;
    onSaveGroup({
      id: Date.now().toString(),
      name: newGroupName.trim(),
      members: Array.from(selectedMembers)
    });
    setNewGroupName('');
    setSelectedMembers(new Set());
    setIsCreating(false);
  };

  return (
    <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl p-6 max-w-2xl w-full border border-emerald-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto flex flex-col justify-between">
        <div className="space-y-5">
          <div className="flex justify-between items-center border-b pb-3">
            <div className="flex items-center gap-2.5">
              <div className="bg-emerald-100 p-2.5 rounded-xl text-emerald-700">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-extrabold text-gray-900 text-lg">Custom Student Groups</h2>
                <p className="text-xs text-gray-500">Select multiple groups, manage tables, or award tickets by PBIS category</p>
              </div>
            </div>
            <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 rounded-full transition min-h-[44px] cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Existing Groups List */}
          {customGroups.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Your Saved Groups ({customGroups.length})
                </h3>
                <button
                  type="button"
                  onClick={handleSelectAllGroups}
                  className="text-xs text-emerald-700 font-bold hover:underline cursor-pointer flex items-center gap-1"
                >
                  {selectedGroupIds.size === customGroups.length ? (
                    <><Square className="w-3.5 h-3.5" /> Deselect All Groups</>
                  ) : (
                    <><CheckSquare className="w-3.5 h-3.5" /> Select All Groups ({customGroups.length})</>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {customGroups.map(grp => {
                  const isChecked = selectedGroupIds.has(grp.id);
                  return (
                    <div
                      key={grp.id}
                      className={`border rounded-2xl p-3.5 flex flex-col justify-between space-y-3 transition ${isChecked ? 'bg-emerald-50/70 border-emerald-400 shadow-sm ring-1 ring-emerald-300' : 'bg-gray-50 border-gray-200 hover:border-gray-300'}`}
                    >
                      <div>
                        <div className="flex justify-between items-start gap-2">
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleGroupSelection(grp.id)}
                              className="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer"
                            />
                            <span className="font-extrabold text-gray-900 text-sm">{grp.name}</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => onDeleteGroup(grp.id)}
                            className="text-gray-400 hover:text-red-600 p-1 transition cursor-pointer"
                            title="Delete group"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-gray-500 mt-1 pl-6">
                          <span className="font-semibold text-emerald-800 bg-emerald-100/70 px-1.5 py-0.5 rounded text-xxs mr-1.5">{grp.members.length} students</span>
                          {grp.members.slice(0, 3).join(', ')}{grp.members.length > 3 ? '...' : ''}
                        </p>
                      </div>

                      {/* Individual Group Action Buttons */}
                      <div className="space-y-2 pt-1 border-t border-gray-200/60">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => { onSelectGroupMembers(grp.members, false); onClose(); }}
                            className="flex-1 py-1.5 px-2 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition cursor-pointer text-center"
                            title="Select only this group's members"
                          >
                            Select
                          </button>
                          <button
                            type="button"
                            onClick={() => { onSelectGroupMembers(grp.members, true); onClose(); }}
                            className="flex-1 py-1.5 px-2 bg-emerald-100/70 hover:bg-emerald-200/70 text-emerald-900 border border-emerald-300 rounded-xl text-xs font-bold transition cursor-pointer text-center"
                            title="Add this group's members to active selection"
                          >
                            + Add
                          </button>
                        </div>

                        {/* PBIS Ticket Reason Award Buttons */}
                        <div>
                          <div className="text-xxs font-bold uppercase tracking-wider text-gray-500 mb-1 flex items-center gap-1">
                            <Ticket className="w-3 h-3 text-emerald-600" /> Award Ticket Type:
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => { onAwardGroupTickets(grp.members, grp.name, 'Respectful'); onClose(); }}
                              className="py-1 px-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xxs font-extrabold transition cursor-pointer disabled:opacity-50 text-center"
                              title="Award +1 Respectful Ticket to this group"
                            >
                              +1 Respectful
                            </button>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => { onAwardGroupTickets(grp.members, grp.name, 'Responsible'); onClose(); }}
                              className="py-1 px-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg text-xxs font-extrabold transition cursor-pointer disabled:opacity-50 text-center"
                              title="Award +1 Responsible Ticket to this group"
                            >
                              +1 Responsible
                            </button>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => { onAwardGroupTickets(grp.members, grp.name, 'Determined'); onClose(); }}
                              className="py-1 px-1 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xxs font-extrabold transition cursor-pointer disabled:opacity-50 text-center"
                              title="Award +1 Determined Ticket to this group"
                            >
                              +1 Determined
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Create Group Form */}
          {!isCreating ? (
            <button
              onClick={() => setIsCreating(true)}
              className="w-full py-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-2xl font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Create New Group
            </button>
          ) : (
            <form onSubmit={handleCreateGroup} className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-3">
              <h4 className="font-bold text-sm text-gray-900">Create New Group</h4>
              <div>
                <label htmlFor="group-name-input" className="block text-xs font-bold text-gray-600 mb-1">Group Name</label>
                <input
                  id="group-name-input"
                  type="text"
                  required
                  placeholder="e.g. Table 1 / Reading Group Blue"
                  value={newGroupName}
                  onChange={e => setNewGroupName(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm outline-none focus:ring-emerald-500 focus:border-emerald-500 bg-white"
                />
              </div>
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-bold text-gray-600">Select Group Members ({selectedMembers.size})</label>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedMembers.size === students.length) setSelectedMembers(new Set());
                      else setSelectedMembers(new Set(students));
                    }}
                    className="text-xs text-emerald-700 font-bold hover:underline cursor-pointer"
                  >
                    {selectedMembers.size === students.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-xl bg-white p-2 divide-y divide-gray-100">
                  {students.map(sName => (
                    <label key={sName} className="flex items-center gap-2.5 p-2 hover:bg-gray-50 rounded-lg cursor-pointer text-xs font-medium text-gray-800">
                      <input
                        type="checkbox"
                        checked={selectedMembers.has(sName)}
                        onChange={() => toggleMember(sName)}
                        className="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer"
                      />
                      <span>{sName}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsCreating(false)} className="px-4 py-2 border rounded-xl text-xs font-bold text-gray-600 bg-white cursor-pointer">Cancel</button>
                <button type="submit" disabled={!newGroupName.trim() || selectedMembers.size === 0} className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer">Save Group</button>
              </div>
            </form>
          )}
        </div>

        {/* Multi-Group Bottom Sticky Action Bar */}
        {selectedGroupIds.size > 0 && (
          <div className="sticky bottom-0 -mx-6 -mb-6 p-4 bg-navy-950 text-white rounded-b-3xl border-t border-emerald-500/40 shadow-2xl space-y-3 animate-slide-up">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="bg-emerald-600 text-white font-extrabold px-2.5 py-0.5 rounded-full text-xs">
                  {selectedGroupIds.size} {selectedGroupIds.size === 1 ? 'Group' : 'Groups'} Checked
                </span>
                <span className="text-xs text-gray-300 font-medium">
                  ({uniqueSelectedMembers.length} unique students)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGroupIds(new Set())}
                className="text-xs text-gray-400 hover:text-white underline cursor-pointer"
              >
                Clear Group Selection
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <div className="flex gap-2 flex-1">
                <button
                  type="button"
                  onClick={() => { onSelectGroupMembers(uniqueSelectedMembers, false); onClose(); }}
                  className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-extrabold transition shadow-xs cursor-pointer text-center"
                >
                  Select {uniqueSelectedMembers.length} Students
                </button>
                <button
                  type="button"
                  onClick={() => { onSelectGroupMembers(uniqueSelectedMembers, true); onClose(); }}
                  className="flex-1 py-2 px-3 bg-white/10 hover:bg-white/20 text-emerald-200 border border-emerald-400/40 rounded-xl text-xs font-extrabold transition cursor-pointer text-center"
                >
                  + Add to Active Selection {currentSelectedCount > 0 ? `(${currentSelectedCount} active)` : ''}
                </button>
              </div>

              <div className="flex items-center gap-1.5 justify-end">
                <span className="text-xxs font-bold uppercase tracking-wider text-gray-300 mr-1 hidden sm:inline">Award:</span>
                <button
                  type="button"
                  disabled={isSubmitting || uniqueSelectedMembers.length === 0}
                  onClick={() => {
                    const groupNames = checkedGroups.map(g => g.name).join(' & ');
                    onAwardGroupTickets(uniqueSelectedMembers, groupNames, 'Respectful');
                    onClose();
                  }}
                  className="px-2.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-extrabold transition disabled:opacity-50 cursor-pointer text-center"
                >
                  +1 Respectful
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || uniqueSelectedMembers.length === 0}
                  onClick={() => {
                    const groupNames = checkedGroups.map(g => g.name).join(' & ');
                    onAwardGroupTickets(uniqueSelectedMembers, groupNames, 'Responsible');
                    onClose();
                  }}
                  className="px-2.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-extrabold transition disabled:opacity-50 cursor-pointer text-center"
                >
                  +1 Responsible
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || uniqueSelectedMembers.length === 0}
                  onClick={() => {
                    const groupNames = checkedGroups.map(g => g.name).join(' & ');
                    onAwardGroupTickets(uniqueSelectedMembers, groupNames, 'Determined');
                    onClose();
                  }}
                  className="px-2.5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-extrabold transition disabled:opacity-50 cursor-pointer text-center"
                >
                  +1 Determined
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Automatic Group Generator Modal ("Specific Numbers in Groups") ---
function GroupGeneratorModal({
  isOpen,
  onClose,
  students,
  absentStudents = new Set(),
  onSelectGroupMembers,
  onAwardGroupTickets,
  onSaveGroup,
  currentSelectedCount = 0,
  isSubmitting = false
}) {
  const [splitMode, setSplitMode] = useState('size'); // 'size' (per group) or 'count' (total groups)
  const [groupVal, setGroupVal] = useState(3);
  const [excludeAbsent, setExcludeAbsent] = useState(true);
  const [generatedGroups, setGeneratedGroups] = useState([]);
  const [selectedTeamIds, setSelectedTeamIds] = useState(new Set());

  useEffect(() => {
    if (!isOpen) {
      setSelectedTeamIds(new Set());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const eligibleStudents = students.filter(s => !(excludeAbsent && absentStudents.has(s)));

  const handleGenerate = () => {
    if (eligibleStudents.length === 0) return;
    const shuffled = [...eligibleStudents].sort(() => Math.random() - 0.5);
    const groups = [];

    if (splitMode === 'size') {
      const size = Math.max(1, Number(groupVal));
      for (let i = 0; i < shuffled.length; i += size) {
        groups.push({
          id: `gen-${Date.now()}-${i}`,
          name: `Group ${groups.length + 1}`,
          members: shuffled.slice(i, i + size)
        });
      }
    } else {
      const count = Math.max(1, Number(groupVal));
      for (let i = 0; i < count; i++) {
        groups.push({
          id: `gen-${Date.now()}-${i}`,
          name: `Group ${i + 1}`,
          members: []
        });
      }
      shuffled.forEach((st, idx) => {
        groups[idx % count].members.push(st);
      });
    }

    const filtered = groups.filter(g => g.members.length > 0);
    setGeneratedGroups(filtered);
    setSelectedTeamIds(new Set());
  };

  const toggleTeamSelection = (teamId) => {
    setSelectedTeamIds(prev => {
      const next = new Set(prev);
      if (next.has(teamId)) next.delete(teamId);
      else next.add(teamId);
      return next;
    });
  };

  const handleSelectAllTeams = () => {
    if (selectedTeamIds.size === generatedGroups.length) {
      setSelectedTeamIds(new Set());
    } else {
      setSelectedTeamIds(new Set(generatedGroups.map(g => g.id)));
    }
  };

  const checkedTeams = generatedGroups.filter(g => selectedTeamIds.has(g.id));
  const uniqueSelectedMembers = Array.from(new Set(checkedTeams.flatMap(g => g.members)));

  return (
    <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl p-6 max-w-2xl w-full border border-emerald-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto flex flex-col justify-between">
        <div className="space-y-5">
          <div className="flex justify-between items-center border-b pb-3">
            <div className="flex items-center gap-2.5">
              <div className="bg-emerald-100 p-2.5 rounded-xl text-emerald-700">
                <Shuffle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-extrabold text-gray-900 text-lg">Automatic Group Generator</h2>
                <p className="text-xs text-gray-500">Split your class into teams with specific sizes, select multiple teams, or award tickets</p>
              </div>
            </div>
            <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 rounded-full transition min-h-[44px] cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Generator Controls */}
          <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="group-split-mode" className="block text-xs font-bold text-gray-600 mb-1">Group By</label>
                <select
                  id="group-split-mode"
                  value={splitMode}
                  onChange={e => setSplitMode(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm font-bold text-gray-800 bg-white"
                >
                  <option value="size">Students per Group (e.g. 3 per group)</option>
                  <option value="count">Total Number of Groups (e.g. 4 groups)</option>
                </select>
              </div>
              <div>
                <label htmlFor="group-val-input" className="block text-xs font-bold text-gray-600 mb-1">
                  {splitMode === 'size' ? 'Number of Students per Group' : 'Total Groups to Create'}
                </label>
                <input
                  id="group-val-input"
                  type="number"
                  min="1"
                  max={eligibleStudents.length || 30}
                  value={groupVal}
                  onChange={e => setGroupVal(Number(e.target.value))}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm font-bold text-gray-800 bg-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-gray-700 select-none">
                <input
                  type="checkbox"
                  checked={excludeAbsent}
                  onChange={e => setExcludeAbsent(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer"
                />
                <span>Exclude absent students ({absentStudents.size} absent)</span>
              </label>
              <span className="text-xs font-extrabold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                {eligibleStudents.length} Students Active
              </span>
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-extrabold text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Shuffle className="w-4 h-4" /> Generate Random Groups
            </button>
          </div>

          {/* Generated Teams Grid */}
          {generatedGroups.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex justify-between items-center flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Generated Teams ({generatedGroups.length})
                  </h3>
                  <button
                    type="button"
                    onClick={handleSelectAllTeams}
                    className="text-xs text-emerald-700 font-bold hover:underline cursor-pointer flex items-center gap-1"
                  >
                    {selectedTeamIds.size === generatedGroups.length ? (
                      <><Square className="w-3.5 h-3.5" /> Deselect All Teams</>
                    ) : (
                      <><CheckSquare className="w-3.5 h-3.5" /> Select All Teams ({generatedGroups.length})</>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    generatedGroups.forEach(g => onSaveGroup({ id: Date.now().toString() + Math.random(), name: g.name, members: g.members }));
                    onClose();
                  }}
                  className="text-xs text-emerald-700 font-extrabold hover:underline cursor-pointer"
                >
                  Save All as Saved Groups
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {generatedGroups.map(grp => {
                  const isChecked = selectedTeamIds.has(grp.id);
                  return (
                    <div
                      key={grp.id}
                      className={`border rounded-2xl p-4 space-y-3 transition ${isChecked ? 'bg-emerald-50/70 border-emerald-400 shadow-sm ring-1 ring-emerald-300' : 'bg-emerald-50/40 border-emerald-200 hover:border-emerald-300'}`}
                    >
                      <div className="flex justify-between items-start">
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleTeamSelection(grp.id)}
                            className="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer"
                          />
                          <span className="font-extrabold text-emerald-950 text-base">{grp.name}</span>
                        </label>
                        <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">{grp.members.length} students</span>
                      </div>

                      <ul className="text-xs text-gray-700 space-y-1 list-disc list-inside pl-6">
                        {grp.members.map(m => <li key={m} className="font-medium">{m}</li>)}
                      </ul>

                      <div className="space-y-2 pt-1 border-t border-emerald-200/60">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => { onSelectGroupMembers(grp.members, false); onClose(); }}
                            className="flex-1 py-1.5 bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 rounded-xl text-xs font-bold transition cursor-pointer text-center"
                          >
                            Select Team
                          </button>
                          <button
                            type="button"
                            onClick={() => { onSelectGroupMembers(grp.members, true); onClose(); }}
                            className="flex-1 py-1.5 bg-emerald-100/80 border border-emerald-300 text-emerald-900 hover:bg-emerald-200 rounded-xl text-xs font-bold transition cursor-pointer text-center"
                          >
                            + Add Team
                          </button>
                        </div>

                        {/* PBIS Ticket Reason Award Buttons */}
                        <div>
                          <div className="text-xxs font-bold uppercase tracking-wider text-emerald-800/80 mb-1 flex items-center gap-1">
                            <Ticket className="w-3 h-3 text-emerald-600" /> Award Ticket Type:
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => { onAwardGroupTickets(grp.members, grp.name, 'Respectful'); onClose(); }}
                              className="py-1 px-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xxs font-extrabold transition cursor-pointer disabled:opacity-50 text-center"
                            >
                              +1 Respectful
                            </button>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => { onAwardGroupTickets(grp.members, grp.name, 'Responsible'); onClose(); }}
                              className="py-1 px-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg text-xxs font-extrabold transition cursor-pointer disabled:opacity-50 text-center"
                            >
                              +1 Responsible
                            </button>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => { onAwardGroupTickets(grp.members, grp.name, 'Determined'); onClose(); }}
                              className="py-1 px-1 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xxs font-extrabold transition cursor-pointer disabled:opacity-50 text-center"
                            >
                              +1 Determined
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Multi-Team Bottom Sticky Action Bar */}
        {selectedTeamIds.size > 0 && (
          <div className="sticky bottom-0 -mx-6 -mb-6 p-4 bg-navy-950 text-white rounded-b-3xl border-t border-emerald-500/40 shadow-2xl space-y-3 animate-slide-up">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="bg-emerald-600 text-white font-extrabold px-2.5 py-0.5 rounded-full text-xs">
                  {selectedTeamIds.size} {selectedTeamIds.size === 1 ? 'Team' : 'Teams'} Checked
                </span>
                <span className="text-xs text-gray-300 font-medium">
                  ({uniqueSelectedMembers.length} unique students)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTeamIds(new Set())}
                className="text-xs text-gray-400 hover:text-white underline cursor-pointer"
              >
                Clear Team Selection
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <div className="flex gap-2 flex-1">
                <button
                  type="button"
                  onClick={() => { onSelectGroupMembers(uniqueSelectedMembers, false); onClose(); }}
                  className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-extrabold transition shadow-xs cursor-pointer text-center"
                >
                  Select {uniqueSelectedMembers.length} Students
                </button>
                <button
                  type="button"
                  onClick={() => { onSelectGroupMembers(uniqueSelectedMembers, true); onClose(); }}
                  className="flex-1 py-2 px-3 bg-white/10 hover:bg-white/20 text-emerald-200 border border-emerald-400/40 rounded-xl text-xs font-extrabold transition cursor-pointer text-center"
                >
                  + Add to Active Selection {currentSelectedCount > 0 ? `(${currentSelectedCount} active)` : ''}
                </button>
              </div>

              <div className="flex items-center gap-1.5 justify-end">
                <span className="text-xxs font-bold uppercase tracking-wider text-gray-300 mr-1 hidden sm:inline">Award:</span>
                <button
                  type="button"
                  disabled={isSubmitting || uniqueSelectedMembers.length === 0}
                  onClick={() => {
                    const teamNames = checkedTeams.map(g => g.name).join(' & ');
                    onAwardGroupTickets(uniqueSelectedMembers, teamNames, 'Respectful');
                    onClose();
                  }}
                  className="px-2.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-extrabold transition disabled:opacity-50 cursor-pointer text-center"
                >
                  +1 Respectful
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || uniqueSelectedMembers.length === 0}
                  onClick={() => {
                    const teamNames = checkedTeams.map(g => g.name).join(' & ');
                    onAwardGroupTickets(uniqueSelectedMembers, teamNames, 'Responsible');
                    onClose();
                  }}
                  className="px-2.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-extrabold transition disabled:opacity-50 cursor-pointer text-center"
                >
                  +1 Responsible
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || uniqueSelectedMembers.length === 0}
                  onClick={() => {
                    const teamNames = checkedTeams.map(g => g.name).join(' & ');
                    onAwardGroupTickets(uniqueSelectedMembers, teamNames, 'Determined');
                    onClose();
                  }}
                  className="px-2.5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-extrabold transition disabled:opacity-50 cursor-pointer text-center"
                >
                  +1 Determined
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Floating Batch Action Toolbar ---
function BatchActionToolbar({ selectedCount, totalCount, onSelectAll, onDeselectAll, onAwardBatch, isSubmitting, onCreateGroupFromSelected }) {
  if (selectedCount === 0) return null;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-navy-950 text-white px-6 py-3.5 rounded-2xl shadow-2xl z-40 border border-emerald-500/40 flex items-center gap-4 flex-wrap animate-slide-up max-w-4xl w-[92%] justify-between">
      <div className="flex items-center gap-3">
        <span className="bg-emerald-600 text-white font-extrabold px-3 py-1 rounded-full text-xs">
          {selectedCount} Selected
        </span>
        <button
          onClick={selectedCount === totalCount ? onDeselectAll : onSelectAll}
          className="text-xs font-bold text-emerald-300 hover:text-white underline cursor-pointer"
        >
          {selectedCount === totalCount ? 'Deselect All' : 'Select All'}
        </button>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-bold text-gray-300 mr-1">Award Ticket to All Selected:</span>
        <button
          disabled={isSubmitting}
          onClick={() => onAwardBatch('Respectful')}
          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
        >
          +1 Respectful
        </button>
        <button
          disabled={isSubmitting}
          onClick={() => onAwardBatch('Responsible')}
          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
        >
          +1 Responsible
        </button>
        <button
          disabled={isSubmitting}
          onClick={() => onAwardBatch('Determined')}
          className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
        >
          +1 Determined
        </button>

        {onCreateGroupFromSelected && (
          <button
            onClick={onCreateGroupFromSelected}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" /> Save as Group
          </button>
        )}
      </div>
    </div>
  );
}

// --- Share Class & Co-Teacher Modal ---
function ShareClassModal({ isOpen, onClose, profile, profiles = [], onShareClass, showToast, allSchoolClasses = [] }) {
  const [selectedTeacherEmail, setSelectedTeacherEmail] = useState('');
  const [customTeacherEmail, setCustomTeacherEmail] = useState('');
  const [classToShare, setClassToShare] = useState(profile?.name || '');
  const [selectedConnectClass, setSelectedConnectClass] = useState('');
  const [customSwitchClass, setCustomSwitchClass] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (profile?.name) setClassToShare(profile.name);
  }, [profile?.name, isOpen]);

  if (!isOpen) return null;

  const myShared = Array.isArray(profile?.coTaughtHomerooms) ? profile.coTaughtHomerooms : [];

  // Available teachers to share with (excluding current teacher)
  const availableTeachers = (profiles || [])
    .filter(p => p.email && p.email.toLowerCase() !== (profile?.email || '').toLowerCase())
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));

  // Available school classes not already the teacher's primary or connected
  const availableClassesToConnect = (allSchoolClasses || [])
    .filter(c => c && c.toLowerCase() !== (profile?.name || '').toLowerCase() && !myShared.includes(c));

  // Teachers who have the current user's class in their coTaughtHomerooms (Outgoing shares)
  const myNameLower = (profile?.name || '').trim().toLowerCase();
  const myEmailLower = (profile?.email || '').trim().toLowerCase();
  const outgoingCoTeachers = (profiles || []).filter(p => {
    if (!p || p.email === profile?.email) return false;
    let pCo = [];
    try {
      pCo = Array.isArray(p.coTaughtHomerooms) ? p.coTaughtHomerooms : (p.coTaughtHomerooms ? JSON.parse(p.coTaughtHomerooms) : []);
    } catch (e) { }
    return pCo.some(h => {
      const s = (h || '').trim().toLowerCase();
      return s === myNameLower || s === myEmailLower || s === (classToShare || '').trim().toLowerCase();
    });
  });

  const handleAddCoTeacher = async (e) => {
    e.preventDefault();
    const targetEmail = selectedTeacherEmail === 'manual'
      ? customTeacherEmail.trim()
      : (selectedTeacherEmail || customTeacherEmail).trim();

    if (!targetEmail) {
      showToast("Please select or enter a co-teacher's email.");
      return;
    }
    setIsSubmitting(true);
    try {
      const targetUser = profiles.find(p => p.email.toLowerCase() === targetEmail.toLowerCase());
      const shareName = (classToShare || profile.name).trim();
      await onShareClass(targetEmail, shareName, 'add');
      showToast(`Shared "${shareName}" with ${targetUser?.name || targetEmail}!`);
      setSelectedTeacherEmail('');
      setCustomTeacherEmail('');
    } catch (err) {
      showToast(err.message || 'Failed to add co-teacher.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConnectClass = async (e) => {
    e.preventDefault();
    const targetClass = (selectedConnectClass || customSwitchClass).trim();
    if (!targetClass) {
      showToast('Please select or type a class to connect.');
      return;
    }
    setIsSubmitting(true);
    try {
      await onShareClass(profile.email, targetClass, 'add');
      showToast(`Added "${targetClass}" to your class switcher!`);
      setSelectedConnectClass('');
      setCustomSwitchClass('');
    } catch (err) {
      showToast(err.message || 'Failed to add switch class.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl p-6 max-w-xl w-full border border-emerald-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b pb-3">
          <div className="flex items-center gap-2">
            <div className="bg-emerald-100 p-2 rounded-xl text-emerald-700">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-gray-900 text-lg">Co-Teachers & Switch Blocks</h2>
              <p className="text-xs text-gray-500">Share your class or connect to departmentalized blocks</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 rounded-full transition min-h-[44px]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Co-Teacher Invite Form */}
        <form onSubmit={handleAddCoTeacher} className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-3">
          <h3 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
            <Share className="w-4 h-4 text-emerald-600" /> Share My Class with a Co-Teacher
          </h3>
          <p className="text-xs text-gray-500">Grant another teacher full access to award tickets and view your roster.</p>

          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">Select Co-Teacher</label>
              <select
                value={selectedTeacherEmail}
                onChange={e => setSelectedTeacherEmail(e.target.value)}
                className="w-full p-2.5 border border-gray-300 rounded-xl text-xs bg-white focus:ring-emerald-500 focus:border-emerald-500 outline-none font-medium"
              >
                <option value="">-- Choose Registered Teacher (e.g. Nasir, Alexander...) --</option>
                {availableTeachers.map(t => (
                  <option key={t.email} value={t.email}>
                    {t.name} ({t.email}) — {t.role || 'Teacher'}
                  </option>
                ))}
                <option value="manual">Enter custom / outside email address...</option>
              </select>
            </div>

            {selectedTeacherEmail === 'manual' && (
              <input
                type="email"
                required
                placeholder="co-teacher@school.org"
                value={customTeacherEmail}
                onChange={e => setCustomTeacherEmail(e.target.value)}
                className="w-full p-2.5 border border-gray-300 rounded-xl text-xs bg-white focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              />
            )}

            <div className="flex gap-2 items-center">
              <div className="flex-1">
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Class Name to Share</label>
                <input
                  type="text"
                  required
                  value={classToShare}
                  onChange={e => setClassToShare(e.target.value)}
                  placeholder="e.g. Alexander"
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-xs bg-white focus:ring-emerald-500 focus:border-emerald-500 outline-none font-bold"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting || (!selectedTeacherEmail && !customTeacherEmail.trim())}
                className="self-end px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition disabled:opacity-50 min-h-[42px] cursor-pointer shadow-xs"
              >
                {isSubmitting ? 'Sharing...' : 'Share Class'}
              </button>
            </div>
          </div>
        </form>

        {/* Add Departmental Switch Block Form */}
        <form onSubmit={handleConnectClass} className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-3">
          <h3 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
            <GitMerge className="w-4 h-4 text-brand-600" /> Connect to Class or Switch Block
          </h3>
          <p className="text-xs text-gray-500">Add an existing school class or departmental block directly to your class switcher.</p>

          <div className="space-y-2.5">
            {availableClassesToConnect.length > 0 && (
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Quick Select School Homeroom</label>
                <select
                  value={selectedConnectClass}
                  onChange={e => setSelectedConnectClass(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-xs bg-white focus:ring-emerald-500 focus:border-emerald-500 outline-none font-medium"
                >
                  <option value="">-- Choose School Class to Connect --</option>
                  {availableClassesToConnect.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex gap-2 items-center">
              <input
                type="text"
                placeholder="Or custom block name (e.g. Block 2 Math / Davis Switch)"
                value={customSwitchClass}
                onChange={e => setCustomSwitchClass(e.target.value)}
                className="flex-1 p-2.5 border border-gray-300 rounded-xl text-xs bg-white focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              />
              <button
                type="submit"
                disabled={isSubmitting || (!selectedConnectClass && !customSwitchClass.trim())}
                className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold transition disabled:opacity-50 min-h-[42px] cursor-pointer shadow-xs"
              >
                {isSubmitting ? 'Connecting...' : 'Connect Class'}
              </button>
            </div>
          </div>
        </form>

        {/* Connected Classes in Switcher */}
        {myShared.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-gray-600 uppercase tracking-wider flex items-center justify-between">
              <span>Your Connected Classes & Switch Blocks ({myShared.length})</span>
              <span className="text-[10px] text-gray-400 font-normal">Shows in your class switcher</span>
            </h4>
            <div className="divide-y divide-gray-100 border border-gray-200 rounded-2xl bg-white overflow-hidden">
              {myShared.map(hName => (
                <div key={hName} className="p-3 flex justify-between items-center hover:bg-gray-50">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span className="text-xs font-bold text-gray-900">{hName}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await onShareClass(profile.email, hName, 'remove');
                      showToast(`Removed "${hName}".`);
                    }}
                    className="text-xs font-bold text-red-600 hover:underline p-1 cursor-pointer"
                  >
                    Disconnect
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Outgoing Shares to Other Teachers */}
        {outgoingCoTeachers.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-gray-600 uppercase tracking-wider">
              Co-Teachers With Access to Your Class ({outgoingCoTeachers.length})
            </h4>
            <div className="divide-y divide-gray-100 border border-gray-200 rounded-2xl bg-white overflow-hidden">
              {outgoingCoTeachers.map(teacher => (
                <div key={teacher.email} className="p-3 flex justify-between items-center hover:bg-gray-50">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                    <div>
                      <span className="text-xs font-bold text-gray-900">{teacher.name}</span>
                      <span className="text-[11px] text-gray-500 ml-1.5 font-normal">({teacher.email})</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const shareName = (classToShare || profile.name).trim();
                      await onShareClass(teacher.email, shareName, 'remove');
                      showToast(`Revoked access for ${teacher.name}.`);
                    }}
                    className="text-xs font-bold text-red-600 hover:underline p-1 cursor-pointer"
                  >
                    Revoke Access
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Award Golden Ticket Modal (Homeroom, Specialist & Admin Support) ---
function AwardGoldenTicketModal({ isOpen, onClose, defaultClass, classes = [], onAward, isSubmitting }) {
  const [targetClass, setTargetClass] = useState(defaultClass || '');

  useEffect(() => {
    if (defaultClass) setTargetClass(defaultClass);
  }, [defaultClass, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!targetClass) return;
    onAward(targetClass);
  };

  const otherClasses = classes.filter(c => c !== defaultClass);

  return (
    <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-scale-up border border-amber-200">
        <div className="bg-gradient-to-r from-yellow-400 via-amber-500 to-yellow-500 p-5 text-white flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <Star className="w-6 h-6 text-yellow-100 fill-yellow-200 animate-spin-slow" />
            <h3 className="text-lg font-black font-display tracking-tight">Award Golden Ticket</h3>
          </div>
          <button onClick={onClose} disabled={isSubmitting} className="text-yellow-100 hover:text-white cursor-pointer p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-sm text-gray-600">
            Award a Golden Ticket to your class or recognize any other homeroom class for outstanding hallway, cafeteria, assembly, or school-wide behavior!
          </p>

          <div>
            <label htmlFor="golden-target-class" className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
              Select Recipient Class:
            </label>
            <select
              id="golden-target-class"
              value={targetClass}
              onChange={(e) => setTargetClass(e.target.value)}
              required
              className="w-full p-3 border-2 border-amber-300 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 rounded-xl text-sm font-bold text-gray-900 bg-white outline-none cursor-pointer"
            >
              {defaultClass && (
                <option value={defaultClass}>
                  ⭐ My Homeroom ({defaultClass})
                </option>
              )}
              {otherClasses.length > 0 && (
                <optgroup label="Other School Classes">
                  {otherClasses.map(c => (
                    <option key={c} value={c}>
                      Class: {c}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 py-3 px-4 rounded-xl border border-gray-200 text-gray-700 font-bold text-sm hover:bg-gray-50 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !targetClass}
              className="flex-1 py-3 px-4 bg-gradient-to-r from-yellow-500 to-amber-600 hover:from-yellow-600 hover:to-amber-700 text-white font-black text-sm rounded-xl shadow-md transition disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Star className="w-4 h-4 text-yellow-200 fill-yellow-200" />
              <span>{isSubmitting ? 'Awarding...' : 'Award Ticket'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Homeroom Dashboard ---
function HomeroomDashboard({ profile, students, tickets, showToast, user, effectiveUid, goldenTickets, goldenSpending = [], myUids, classGoals, setClassGoals, spending, balances, absentStudents, onToggleAbsent, onEditStudent, onPrintLoginCards, profiles = [], onRoleSwitch, onOpenTeacherTimeline, onPrintTimelineReport, studentGroups = [], setStudentGroups }) {
  const [modalData, setModalData] = useState(null);
  const [showGoldenModal, setShowGoldenModal] = useState(false);
  const [isDisplayMode, setIsDisplayMode] = useState(false);
  const [awardDate, setAwardDate] = useState('today'); // 'today', 'yesterday', 'other'
  const [customDate, setCustomDate] = useState(''); // specific date picker value
  const [showGoalSettings, setShowGoalSettings] = useState(false);
  const [goalTarget, setGoalTarget] = useState(50);
  const [rewardText, setRewardText] = useState('Pajama Party');

  // Add individual student state
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentGrade, setNewStudentGrade] = useState(profile?.grade || '');

  // Spend points & display mode states
  const [spendData, setSpendData] = useState(null);
  const [hideBalances, setHideBalances] = useState(false);
  const [activeDisplayStudent, setActiveDisplayStudent] = useState(null);

  // Class Roster Sorting state ('lastName', 'firstName', 'tickets')
  const [sortBy, setSortBy] = useState('lastName');

  // Co-Teacher, Departmentalized & Clubs Class Switcher state
  const [selectedClassFilter, setSelectedClassFilter] = useState('primary');
  const [showShareModal, setShowShareModal] = useState(false);
  const [showClubsModal, setShowClubsModal] = useState(false);

  // Filter clubs where current teacher is a sponsor (or admin)
  const myClubsAndGroups = useMemo(() => {
    if (!Array.isArray(studentGroups)) return [];
    const myEmail = (profile?.email || '').trim().toLowerCase();
    const myName = (profile?.name || '').trim().toLowerCase();
    const isAdmin = profile?.role === 'admin';
    return studentGroups.filter(g => {
      if (isAdmin) return true;
      const sponsors = Array.isArray(g.sponsors) ? g.sponsors.map(s => String(s).trim().toLowerCase()) : [];
      return sponsors.length === 0 || sponsors.some(s => s === myEmail || s === myName || (myName && s.includes(myName)));
    });
  }, [studentGroups, profile]);

  const isGroupActive = selectedClassFilter.startsWith('group:');
  const activeGroupId = isGroupActive ? selectedClassFilter.replace('group:', '') : null;
  const activeGroupObj = isGroupActive ? (studentGroups || []).find(g => String(g.id) === String(activeGroupId)) : null;

  const handleSaveGroup = async (groupData) => {
    setIsSubmitting(true);
    try {
      const res = await api.fetch('/api/student-groups', {
        method: 'POST',
        body: JSON.stringify(groupData)
      });
      if (setStudentGroups) {
        setStudentGroups(prev => {
          const idx = prev.findIndex(g => String(g.id) === String(res.id));
          if (idx !== -1) {
            const next = [...prev];
            next[idx] = res;
            return next;
          }
          return [...prev, res];
        });
      }
      showToast(`Saved club "${res.name}" successfully!`);
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to save club.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteGroup = async (groupId) => {
    if (!window.confirm("Are you sure you want to delete this club? Students will not be affected.")) return;
    setIsSubmitting(true);
    try {
      await api.fetch(`/api/student-groups/${groupId}`, {
        method: 'DELETE'
      });
      if (setStudentGroups) {
        setStudentGroups(prev => prev.filter(g => String(g.id) !== String(groupId)));
      }
      if (selectedClassFilter === `group:${groupId}`) {
        setSelectedClassFilter('primary');
      }
      showToast("Club deleted successfully.");
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to delete club.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectGroupAsActive = (groupId) => {
    setSelectedClassFilter(`group:${groupId}`);
    showToast("Switched active class view to club!");
  };

  const handleAwardClubTickets = async (memberNames, clubName, reason = 'Respectful') => {
    if (!memberNames || memberNames.length === 0) return;
    setIsSubmitting(true);
    try {
      const ticketsToCreate = memberNames.map(recipient => ({
        teacherId: user?.uid || profile.name,
        teacherName: profile.name,
        recipient,
        recipientType: 'student',
        reason,
        customDate: resolveSelectedDate()
      }));
      await addDocsBatch('tickets', ticketsToCreate);
      showToast(`Awarded ${reason} tickets to all ${memberNames.length} students in "${clubName}"!`);
    } catch (e) {
      console.error(e);
      showToast("Error awarding club tickets.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const coTaughtList = useMemo(() => {
    const set = new Set();
    // 1. Direct coTaughtHomerooms on the current user's profile
    if (Array.isArray(profile?.coTaughtHomerooms)) {
      profile.coTaughtHomerooms.forEach(h => {
        if (h && typeof h === 'string' && h.trim()) set.add(h.trim());
      });
    }
    // 2. Bidirectional co-teacher links:
    // Any other teacher in profiles who has listed current user's name or email in their coTaughtHomerooms
    const myName = (profile?.name || '').trim().toLowerCase();
    const myEmail = (profile?.email || '').trim().toLowerCase();
    if (Array.isArray(profiles)) {
      profiles.forEach(p => {
        if (!p || p.email === profile?.email) return;
        let pCo = [];
        try {
          pCo = Array.isArray(p.coTaughtHomerooms) ? p.coTaughtHomerooms : (p.coTaughtHomerooms ? JSON.parse(p.coTaughtHomerooms) : []);
        } catch (e) { }
        if (pCo.some(h => {
          const s = (h || '').trim().toLowerCase();
          return s === myName || s === myEmail;
        })) {
          if (p.name) set.add(p.name);
        }
      });
    }
    return [...set].sort();
  }, [profile, profiles]);

  const handleShareClass = async (targetEmail, homeroomName, action) => {
    try {
      await api.fetch('/api/teachers/share-class', {
        method: 'POST',
        body: JSON.stringify({ targetEmail, homeroomName, action })
      });
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to update co-teacher class.");
    }
  };

  // Multi-Select & Custom Groups state
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [selectedStudentNames, setSelectedStudentNames] = useState(new Set());
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showGeneratorModal, setShowGeneratorModal] = useState(false);
  const [customGroups, setCustomGroups] = useState(() => {
    try {
      const saved = localStorage.getItem(`custom_groups_${profile?.name}`);
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const toggleStudentSelection = (name) => {
    setSelectedStudentNames(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedStudentNames(new Set(myStudents));
  };

  const handleDeselectAll = () => {
    setSelectedStudentNames(new Set());
  };

  const handleSaveCustomGroup = (groupObj) => {
    const next = [...customGroups.filter(g => g.id !== groupObj.id), groupObj];
    setCustomGroups(next);
    localStorage.setItem(`custom_groups_${profile?.name}`, JSON.stringify(next));
    showToast(`Saved custom group "${groupObj.name}"!`);
  };

  const handleDeleteCustomGroup = (groupId) => {
    const next = customGroups.filter(g => g.id !== groupId);
    setCustomGroups(next);
    localStorage.setItem(`custom_groups_${profile?.name}`, JSON.stringify(next));
    showToast("Deleted group.");
  };

  const handleSelectGroupMembers = (memberNames, append = false) => {
    setIsMultiSelectMode(true);
    if (append) {
      setSelectedStudentNames(prev => {
        const next = new Set(prev);
        memberNames.forEach(name => next.add(name));
        return next;
      });
      showToast(`Added ${memberNames.length} students to selection!`);
    } else {
      setSelectedStudentNames(new Set(memberNames));
      showToast(`Selected ${memberNames.length} group members!`);
    }
  };

  const handleBatchGiveTickets = async (reason) => {
    const list = Array.from(selectedStudentNames);
    if (list.length === 0) return;
    setIsSubmitting(true);
    try {
      const ticketsToCreate = list.map(recipient => ({
        teacherId: user?.uid || profile.name,
        teacherName: profile.name,
        recipient,
        recipientType: 'student',
        reason,
        customDate: resolveSelectedDate()
      }));
      await addDocsBatch('tickets', ticketsToCreate);
      showToast(`${reason} ticket awarded to ${list.length} selected students!`);
    } catch (e) {
      console.error(e);
      showToast("Error awarding tickets.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAwardGroupTickets = async (memberNames, groupName, reason = 'Respectful') => {
    if (memberNames.length === 0) return;
    setIsSubmitting(true);
    try {
      const ticketsToCreate = memberNames.map(recipient => ({
        teacherId: user?.uid || profile.name,
        teacherName: profile.name,
        recipient,
        recipientType: 'student',
        reason,
        customDate: resolveSelectedDate()
      }));
      await addDocsBatch('tickets', ticketsToCreate);
      showToast(`Awarded ${reason} ticket to ${memberNames.length} students in "${groupName}"!`);
    } catch (e) {
      console.error(e);
      showToast("Error awarding group tickets.");
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (profile?.grade) {
      setNewStudentGrade(profile.grade);
    }
  }, [profile]);

  const handleCreateStudent = async (e) => {
    e.preventDefault();
    if (!newStudentName.trim() || !newStudentGrade.trim()) {
      showToast("Name and Grade are required.");
      return;
    }
    try {
      await api.fetch('/api/students', {
        method: 'POST',
        body: JSON.stringify({
          name: newStudentName.trim(),
          homeroom: profile.name,
          grade: newStudentGrade.trim()
        })
      });
      showToast(`Student ${newStudentName} added successfully to your class!`);
      setNewStudentName('');
      setShowAddStudent(false);
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to add student.");
    }
  };

  const matchHomeroom = (studentHomeroom, targetHomeroom) => {
    if (!studentHomeroom || !targetHomeroom) return false;
    const s = studentHomeroom.trim().toLowerCase();
    const t = targetHomeroom.trim().toLowerCase();
    if (s === t) return true;
    if (s.includes(t) || t.includes(s)) return true;
    const sLast = getLastName(studentHomeroom).toLowerCase();
    const tLast = getLastName(targetHomeroom).toLowerCase();
    if (sLast && tLast && sLast === tLast && sLast.length > 2) return true;
    return false;
  };

  const myStudents = useMemo(() => {
    if (selectedClassFilter.startsWith('group:')) {
      const groupId = selectedClassFilter.replace('group:', '');
      const activeGroup = (studentGroups || []).find(g => String(g.id) === String(groupId));
      if (activeGroup) {
        const groupMemberIds = new Set((activeGroup.studentIds || []).map(String));
        const groupMemberNames = new Set((activeGroup.studentNames || []).map(n => (n || '').trim().toLowerCase()));
        const matched = students
          .filter(s => groupMemberIds.has(String(s.id)) || groupMemberNames.has((s.name || '').trim().toLowerCase()))
          .map(s => s.name);
        return sortStudentNames(matched, sortBy, balances);
      }
    }

    let targetHomerooms = [profile.name];
    if (selectedClassFilter === 'all') {
      targetHomerooms = [profile.name, ...coTaughtList];
    } else if (selectedClassFilter !== 'primary') {
      targetHomerooms = [selectedClassFilter];
    }

    // Resolve any corresponding profile names for homeroom matching
    const expandedTargets = [...new Set(targetHomerooms.flatMap(target => {
      const list = [target];
      const matchProf = (profiles || []).find(p => p.name && matchHomeroom(p.name, target));
      if (matchProf && matchProf.name && !list.includes(matchProf.name)) {
        list.push(matchProf.name);
      }
      return list;
    }))];

    const central = students
      .filter(s => expandedTargets.some(h => matchHomeroom(s.homeroom, h)))
      .map(s => s.name);

    const custom = (selectedClassFilter === 'primary' || selectedClassFilter === 'all') ? (profile.customStudents || []) : [];
    const allNames = [...new Set([...central, ...custom])];
    return sortStudentNames(allNames, sortBy, balances);
  }, [students, profile, profiles, coTaughtList, selectedClassFilter, sortBy, balances, studentGroups]);

  const myStudentObjects = useMemo(() => {
    return students.filter(s => myStudents.includes(s.name));
  }, [students, myStudents]);

  const myTickets = useMemo(() => {
    const myEmail = (profile?.email || '').trim().toLowerCase();
    const myName = (profile?.name || '').trim().toLowerCase();
    const lowerUids = new Set(Array.from(myUids || []).map(u => String(u || '').trim().toLowerCase()));
    if (myEmail) lowerUids.add(myEmail);
    return tickets.filter(t => {
      const tEmail = (t.teacherEmail || '').trim().toLowerCase();
      const tId = (t.teacherId || '').trim().toLowerCase();
      const tName = (t.teacherName || '').trim().toLowerCase();
      return (tEmail && lowerUids.has(tEmail)) ||
        (tId && (myUids.has(t.teacherId) || lowerUids.has(tId))) ||
        (myName && tName === myName);
    });
  }, [tickets, myUids, profile]);

  const ticketCounts = {};
  myStudents.forEach(s => ticketCounts[s] = 0);
  myTickets.forEach(t => { if (ticketCounts[t.recipient] !== undefined) ticketCounts[t.recipient]++; });

  // Calculate Class Goal
  const currentGoal = useMemo(() => {
    if (isGroupActive) {
      return classGoals.find(g => g.className === (activeGroupObj?.name || ''));
    }
    return classGoals.find(g => g.className === profile.name);
  }, [classGoals, profile.name, isGroupActive, activeGroupObj]);

  useEffect(() => {
    if (currentGoal) {
      setGoalTarget(currentGoal.goalTickets || 50);
      setRewardText(currentGoal.rewardText || 'Pajama Party');
    }
  }, [currentGoal]);

  const classTicketsEarned = useMemo(() => {
    return myStudents.reduce((sum, studentName) => sum + (balances[studentName]?.earned || 0), 0);
  }, [myStudents, balances]);
  const goalProgress = Math.min(100, Math.round((classTicketsEarned / goalTarget) * 100));

  // Calculate Tickets Spent
  const classStudentsSet = useMemo(() => new Set(myStudents), [myStudents]);
  const totalSpent = useMemo(() => {
    return spending
      .filter(s => classStudentsSet.has(s.recipient))
      .reduce((sum, s) => sum + Number(s.amount || 0), 0);
  }, [spending, classStudentsSet]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingFor, setSubmittingFor] = useState(null);

  const resolveSelectedDate = () => {
    if (awardDate === 'today') return new Date().toISOString().split('T')[0];
    if (awardDate === 'yesterday') {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      return yesterday.toISOString().split('T')[0];
    }
    return customDate || new Date().toISOString().split('T')[0];
  };

  const handleGiveTicketDirect = async (recipient, reason) => {
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    setIsSubmitting(true);
    setSubmittingFor(recipient);
    try {
      await addDoc(collection(db, 'tickets'), {
        teacherId: user.uid, teacherName: profile.name,
        recipient, recipientType: 'student', reason, timestamp: serverTimestamp(),
        customDate: resolveSelectedDate()
      });
      showToast(`${reason} ticket awarded to ${recipient}!`);
    } catch (e) {
      console.error("Error saving ticket:", e);
      showToast(`Error saving ticket. Please try again.`);
    } finally {
      setIsSubmitting(false);
      setSubmittingFor(null);
    }
  };

  const handleGiveBonusTickets = async (recipient) => {
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    setIsSubmitting(true);
    setSubmittingFor(recipient);
    try {
      const customDate = resolveSelectedDate();
      const ticketsToCreate = Array.from({ length: 5 }, () => ({
        teacherId: user.uid,
        teacherName: profile.name,
        recipient,
        recipientType: 'student',
        reason: 'Responsible',
        timestamp: serverTimestamp(),
        customDate
      }));
      await addDocsBatch('tickets', ticketsToCreate);
      showToast(`🏆 Awarded 5 Responsible tickets to ${recipient} for Roadrunner of the Month!`);
    } catch (e) {
      console.error("Error saving bonus tickets:", e);
      showToast(`Error saving Roadrunner of the Month tickets. Please try again.`);
    } finally {
      setIsSubmitting(false);
      setSubmittingFor(null);
    }
  };

  const allSchoolClasses = useMemo(() => {
    const fromStudents = students.map(s => s.homeroom).filter(Boolean);
    const fromProfiles = profiles.filter(p => p.role === 'homeroom' || p.name).map(p => p.name).filter(Boolean);
    return [...new Set([...fromStudents, ...fromProfiles, profile.name])].sort();
  }, [students, profiles, profile]);

  const activeHomeroom = isGroupActive
    ? (activeGroupObj?.name || 'Club Group')
    : (selectedClassFilter === 'primary' ? profile.name : (selectedClassFilter === 'all' ? profile.name : selectedClassFilter));

  const handleGiveTicket = async (reason) => {
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    if (!modalData) return;
    const { recipient, type } = modalData;
    setIsSubmitting(true);
    try {
      if (type === 'class') {
        const className = recipient.split(' (Whole Class)')[0];
        const isCurrentClass = matchHomeroom(profile.name, className) || (selectedClassFilter !== 'primary' && matchHomeroom(selectedClassFilter, className)) || (isGroupActive && className === activeHomeroom);
        const targetStudentNames = isCurrentClass ? myStudents : students.filter(s => matchHomeroom(s.homeroom, className)).map(s => s.name);
        const presentStudents = targetStudentNames.filter(name => !absentStudents.has(name));
        if (presentStudents.length === 0) {
          showToast("No present students to award tickets to.");
          setModalData(null);
          setIsSubmitting(false);
          return;
        }
        const ticketsToCreate = presentStudents.map(studentName => ({
          teacherId: user?.uid || profile.name,
          teacherName: profile.name,
          recipient: typeof studentName === 'string' ? studentName : studentName.name,
          recipientType: 'student',
          reason,
          customDate: resolveSelectedDate()
        }));
        await addDocsBatch('tickets', ticketsToCreate);
        showToast(`${reason} tickets awarded to all ${presentStudents.length} present students in ${className}!`);
      } else {
        await addDoc(collection(db, 'tickets'), {
          teacherId: user?.uid || profile.name,
          teacherName: profile.name,
          recipient,
          recipientType: type,
          reason,
          customDate: resolveSelectedDate()
        });
        showToast(`Ticket awarded to ${recipient}!`);
      }
      setModalData(null);
    } catch (e) {
      console.error("Error saving ticket:", e);
      showToast(`Error saving ticket. Please try again.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveTicket = async (ticketId, recipient) => {
    try {
      await deleteDoc(doc(db, 'tickets', ticketId));
      showToast(`Removed ticket from ${recipient}.`);
    } catch (e) {
      console.error("Error removing ticket:", e);
      showToast("Error removing ticket.");
    }
  };

  const handleGoldenTicket = async (targetClassName) => {
    const cls = targetClassName || profile.name;
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'goldenTickets'), {
        teacherId: user?.uid || profile.name,
        teacherName: profile.name,
        className: cls,
        timestamp: serverTimestamp()
      });
      showToast(`Golden Ticket awarded to ${cls}'s class!`);
      setShowGoldenModal(false);
    } catch (e) {
      console.error("Error awarding Golden Ticket:", e);
      showToast("Error awarding Golden Ticket.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveClassGoal = async (e) => {
    e.preventDefault();
    const targetName = isGroupActive ? (activeGroupObj?.name || activeHomeroom) : profile.name;
    try {
      await api.fetch('/api/class-goals', {
        method: 'POST',
        body: JSON.stringify({
          className: targetName,
          goalTickets: Number(goalTarget),
          rewardText
        })
      });
      showToast(`${targetName} goal updated successfully!`);
      setShowGoalSettings(false);
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error("Error saving class goal:", err);
      showToast("Failed to save class goal.");
    }
  };

  const myClassGoldenEarned = goldenTickets.filter(g => g.className === profile.name).length;
  const myClassGoldenSpent = (goldenSpending || []).filter(s => s.className === profile.name).reduce((sum, s) => sum + Number(s.amount || 0), 0);
  const myClassGoldenBalance = Math.max(0, myClassGoldenEarned - myClassGoldenSpent);

  if (isDisplayMode) {
    return (
      <ClassDisplayMode
        className={profile.name}
        students={myStudents}
        balances={balances}
        classGoals={classGoals}
        goldenTickets={goldenTickets}
        goldenSpending={goldenSpending}
        isSubmitting={isSubmitting}
        handleGiveTicketDirect={handleGiveTicketDirect}
        onClose={() => setIsDisplayMode(false)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Mobile Profile & Role Switch Banner */}
      <div className="sm:hidden flex items-center justify-between bg-white px-4 py-3 rounded-2xl border border-gray-150 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-bold text-navy-950">{profile.name}</span>
          <span className="text-xxs font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-800 text-amber-300">
            {profile.role}
          </span>
        </div>
        {onRoleSwitch && (
          <button
            type="button"
            onClick={onRoleSwitch}
            className="text-xs font-bold text-emerald-800 hover:text-emerald-950 underline flex items-center gap-1 min-h-[36px]"
          >
            <Settings className="w-3.5 h-3.5 text-amber-500" />
            Switch Role
          </button>
        )}
      </div>

      {/* Metrics & Mode Controls Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        {/* Award Date Group */}
        <div className="space-y-1.5 w-full md:w-auto">
          <label className="text-xs font-bold text-gray-500 uppercase tracking-wider block flex items-center gap-1">
            <Star className="w-3.5 h-3.5 text-gray-400" />
            <span>Award Date</span>
          </label>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setAwardDate('today')}
              className={`px-4 py-2 rounded-xl text-sm font-bold border transition ${awardDate === 'today' ? 'bg-amber-500 border-amber-600 text-white shadow-sm' : 'bg-gray-50 hover:bg-gray-100 text-gray-700'}`}
            >
              Today
            </button>
            <button
              onClick={() => setAwardDate('yesterday')}
              className={`px-4 py-2 rounded-xl text-sm font-bold border transition ${awardDate === 'yesterday' ? 'bg-amber-500 border-amber-600 text-white shadow-sm' : 'bg-gray-50 hover:bg-gray-100 text-gray-700'}`}
            >
              Yesterday
            </button>
            <button
              onClick={() => setAwardDate('other')}
              className={`px-4 py-2 rounded-xl text-sm font-bold border transition flex items-center gap-1.5 ${awardDate === 'other' ? 'bg-amber-500 border-amber-600 text-white shadow-sm' : 'bg-gray-50 hover:bg-gray-100 text-gray-700'}`}
            >
              <Star className="w-4 h-4" />
              <span>Other</span>
            </button>
            {awardDate === 'other' && (
              <input
                type="date"
                value={customDate}
                onChange={e => setCustomDate(e.target.value)}
                className="p-1.5 border border-gray-300 rounded-lg text-sm focus:ring-amber-500 focus:border-amber-500 outline-none"
              />
            )}
          </div>
        </div>

        {/* Display Mode Button */}
        <div className="flex items-center gap-3 w-full md:w-auto justify-end">
          <button
            type="button"
            onClick={() => {
              if (myStudentObjects.length === 0) {
                showToast("No students in your class to print cards for.");
                return;
              }
              onPrintLoginCards(myStudentObjects);
            }}
            className="flex items-center gap-2 bg-white hover:bg-gray-50 text-gray-700 font-bold py-2.5 px-4 rounded-xl shadow-sm border border-gray-200 transition text-sm cursor-pointer"
          >
            <Download className="w-4 h-4 text-gray-500" />
            <span>Print Login Cards</span>
          </button>

          <button
            onClick={() => setIsDisplayMode(true)}
            className="flex items-center gap-2 bg-brand-700 hover:bg-brand-800 text-white font-bold py-2.5 px-5 rounded-xl shadow-sm border border-brand-850 transition text-sm"
          >
            <Shield className="w-5 h-5 text-brand-200" />
            <span>Display Mode</span>
          </button>

          {/* Metrics Column */}
          <button
            type="button"
            onClick={() => onOpenTeacherTimeline && onOpenTeacherTimeline()}
            title="Click to view & export your tickets by timeline"
            className="bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-4 py-2 rounded-xl text-center transition cursor-pointer group"
          >
            <div className="text-xxs font-bold text-emerald-700 uppercase tracking-wider flex items-center justify-center gap-1">
              <span>Tickets Given</span>
              <Calendar className="w-3 h-3 text-emerald-600 group-hover:scale-110 transition" />
            </div>
            <div className="text-xl font-black text-brand-600 leading-tight">{myTickets.length}</div>
            <div className="text-[9px] font-bold text-emerald-700 underline">Timeline & Export</div>
          </button>

          <div className="bg-gray-50 border border-gray-100 px-4 py-2.5 rounded-xl text-center">
            <div className="text-xxs font-bold text-gray-400 uppercase tracking-wider">Tickets Spent</div>
            <div className="text-xl font-black text-red-600">{totalSpent}</div>
          </div>
        </div>
      </div>

      {/* Class Ticket Goal progress card */}
      <div className="bg-white border border-gray-150 p-6 rounded-2xl shadow-sm space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="font-display font-black text-navy-950 text-base flex items-center gap-2">
            <Star className="w-5 h-5 text-brand-500" />
            <span>MY CLASS TICKET GOAL</span>
          </h2>
          <button
            onClick={() => setShowGoalSettings(!showGoalSettings)}
            aria-label="Class Goal Settings"
            className="p-1.5 rounded-lg border border-gray-200 text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition"
          >
            <Shield className="w-4 h-4" />
          </button>
        </div>

        {showGoalSettings ? (
          <form onSubmit={handleSaveClassGoal} className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="goal-target" className="block text-xs font-bold text-gray-600 mb-1">Goal Target (Tickets)</label>
                <input
                  id="goal-target"
                  type="number"
                  required
                  value={goalTarget}
                  onChange={e => setGoalTarget(Number(e.target.value))}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label htmlFor="reward-text" className="block text-xs font-bold text-gray-600 mb-1">Reward Description</label>
                <input
                  id="reward-text"
                  type="text"
                  required
                  value={rewardText}
                  onChange={e => setRewardText(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  placeholder="e.g. Pajama Party"
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowGoalSettings(false)}
                className="px-3 py-1.5 border rounded-lg text-xs font-bold text-gray-600 bg-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 border rounded-lg text-xs font-bold text-white bg-brand-600 hover:bg-brand-700"
              >
                Save Goal
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-2">
            <div className="flex justify-between text-sm font-bold text-navy-900">
              <span>Goal Target: <span className="text-brand-700">{goalTarget} tickets</span></span>
              <span>Reward: <span className="text-brand-700">{rewardText}</span></span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={goalProgress}
              aria-valuemin="0"
              aria-valuemax="100"
              aria-label="Class ticket goal progress"
              className="w-full bg-gray-100 rounded-full h-3.5 overflow-hidden flex items-center p-0.5"
            >
              <div className="bg-brand-500 h-full rounded-full transition-all duration-500" style={{ width: `${goalProgress}%` }} />
            </div>
            <div className="flex justify-between text-xxs font-bold text-gray-400">
              <span>0 TICKETS</span>
              <span className="text-center">{classTicketsEarned} / {goalTarget} TICKETS ({goalProgress}%)</span>
              <span>REWARD REACHED!</span>
            </div>
            <p className="text-xxs text-gray-400 italic text-center mt-1">Goal progress counts lifetime tickets earned — spending tickets never lowers it.</p>
          </div>
        )}
      </div>

      {/* Golden Ticket Banner */}
      <div className="bg-gradient-to-r from-yellow-400 to-amber-500 p-5 rounded-2xl shadow-sm text-white flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Star className="w-8 h-8 text-yellow-100 animate-spin-slow" aria-hidden="true" />
          <div>
            <h3 className="text-lg font-bold">Golden Ticket</h3>
            <p className="text-yellow-100 text-sm">
              Award your class or recognize another homeroom class!{' '}
              <span className="font-bold text-white">
                ({myClassGoldenBalance} spendable • {myClassGoldenEarned} earned by your class)
              </span>
            </p>
          </div>
        </div>
        <button onClick={() => setShowGoldenModal(true)} className="bg-white text-amber-700 hover:bg-yellow-50 px-6 py-3 rounded-xl font-bold shadow-sm hover:shadow-md transition w-full sm:w-auto cursor-pointer">
          Award Golden Ticket
        </button>
      </div>

      {/* Class-Wide Recognition Banner */}
      <div className="bg-gradient-to-r from-green-500 to-green-600 p-5 rounded-2xl shadow-sm text-white flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Award className="w-8 h-8 text-green-100" aria-hidden="true" />
          <div>
            <h3 className="text-lg font-bold">Class-Wide Recognition</h3>
            <p className="text-green-100 text-sm">Award a regular behavior ticket to all present students in <span className="font-bold text-white">"{activeHomeroom}"</span>.</p>
          </div>
        </div>
        <button
          onClick={() => setModalData({ recipient: `${activeHomeroom} (Whole Class)`, type: 'class' })}
          className="bg-white text-green-700 hover:bg-green-50 px-6 py-3 rounded-xl font-bold shadow-sm hover:shadow-md transition w-full sm:w-auto cursor-pointer"
        >
          Award Whole Class
        </button>
      </div>

      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h2 className="text-2xl font-black text-navy-950 font-display">My Class Roster</h2>
          <p className="text-sm text-gray-500 mt-1">Award tickets, create student groups, or generate balanced activity teams below.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Class / Block Switcher Selector */}
          <div className="flex items-center gap-2 bg-emerald-50 px-3.5 py-2 rounded-xl border border-emerald-200 shadow-2xs">
            <label htmlFor="class-switcher" className="text-xs font-bold text-emerald-800 flex items-center gap-1.5 cursor-pointer">
              <Users className="w-3.5 h-3.5 text-emerald-700" /> Active Class:
            </label>
            <select
              id="class-switcher"
              value={selectedClassFilter}
              onChange={e => setSelectedClassFilter(e.target.value)}
              className="text-xs font-extrabold text-emerald-950 bg-transparent outline-none cursor-pointer"
            >
              <optgroup label="Homeroom & Switch Classes">
                <option value="primary">My Homeroom ({profile.name})</option>
                {coTaughtList.map(hName => (
                  <option key={hName} value={hName}>
                    Co-Taught / Switch: {hName}
                  </option>
                ))}
                {coTaughtList.length > 0 && (
                  <option value="all">Combined Roster (All Classes)</option>
                )}
              </optgroup>
              {myClubsAndGroups.length > 0 && (
                <optgroup label="Clubs & Groups">
                  {myClubsAndGroups.map(grp => (
                    <option key={grp.id} value={`group:${grp.id}`}>
                      🌟 {grp.name} ({grp.studentIds?.length || grp.studentNames?.length || 0} students)
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowClubsModal(true)}
            className="flex items-center gap-1.5 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100 hover:to-teal-100 text-emerald-900 font-bold py-2 px-3 rounded-xl border border-emerald-300 transition text-xs cursor-pointer min-h-[44px] shadow-2xs"
            title="Create and manage clubs or groups without changing students' homerooms"
          >
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <span>Clubs & Groups ({myClubsAndGroups.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="flex items-center gap-1.5 bg-white hover:bg-gray-50 text-gray-700 font-bold py-2 px-3 rounded-xl border border-gray-200 transition text-xs cursor-pointer min-h-[44px]"
            title="Share class with a co-teacher or add departmental switch blocks"
          >
            <Share className="w-4 h-4 text-emerald-600" />
            <span>Co-Teachers</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !isMultiSelectMode;
              setIsMultiSelectMode(next);
              if (!next) setSelectedStudentNames(new Set());
            }}
            className={`flex items-center gap-1.5 font-bold py-2 px-3 rounded-xl border text-xs transition cursor-pointer min-h-[44px] ${isMultiSelectMode ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}`}
          >
            {isMultiSelectMode ? <CheckSquare className="w-4 h-4 text-white" /> : <Square className="w-4 h-4 text-gray-400" />}
            <span>{isMultiSelectMode ? 'Multi-Select ON' : 'Multi-Select'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGroupModal(true)}
            className="flex items-center gap-1.5 bg-white hover:bg-gray-50 text-gray-700 font-bold py-2 px-3 rounded-xl border border-gray-200 transition text-xs cursor-pointer min-h-[44px]"
          >
            <Layers className="w-4 h-4 text-emerald-600" />
            <span>Groups ({customGroups.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGeneratorModal(true)}
            className="flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold py-2 px-3 rounded-xl border border-emerald-200 transition text-xs cursor-pointer min-h-[44px]"
          >
            <Shuffle className="w-4 h-4 text-emerald-700" />
            <span>Group Generator</span>
          </button>

          <div className="flex items-center gap-2 bg-white px-3.5 py-2 rounded-xl border border-gray-200 shadow-2xs">
            <label htmlFor="homeroom-sort" className="text-xs font-bold text-gray-500 flex items-center gap-1.5 cursor-pointer">
              <ArrowUpDown className="w-3.5 h-3.5 text-emerald-600" /> Sort:
            </label>
            <select
              id="homeroom-sort"
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              className="text-xs font-bold text-navy-950 bg-transparent outline-none cursor-pointer"
            >
              <option value="lastName">Last Name (A-Z)</option>
              <option value="firstName">First Name (A-Z)</option>
              <option value="tickets">Most Tickets Earned</option>
            </select>
          </div>

          <button
            onClick={() => setShowAddStudent(!showAddStudent)}
            className="flex items-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white font-bold py-2 px-4 rounded-xl shadow-sm border border-brand-700 transition text-sm min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Student</span>
          </button>
        </div>
      </div>

      {showAddStudent && (
        <form onSubmit={handleCreateStudent} className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm space-y-4 max-w-md">
          <h3 className="font-bold text-navy-950 text-sm">Add Individual Student to Class</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-student-name" className="block text-xs font-bold text-gray-600 mb-1">Student Full Name</label>
              <input
                id="new-student-name"
                type="text"
                required
                placeholder="e.g. Samuel Harbert"
                value={newStudentName}
                onChange={e => setNewStudentName(e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-lg text-sm focus:ring-green-500 focus:border-green-500 outline-none"
              />
            </div>
            <div>
              <label htmlFor="new-student-grade" className="block text-xs font-bold text-gray-600 mb-1">Grade Level</label>
              <input
                id="new-student-grade"
                type="text"
                required
                placeholder="e.g. 3rd Grade"
                value={newStudentGrade}
                onChange={e => setNewStudentGrade(e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-lg text-sm focus:ring-green-500 focus:border-green-500 outline-none"
              />
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowAddStudent(false)}
              className="px-3 py-1.5 border rounded-lg text-xs font-bold text-gray-600 bg-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1.5 border rounded-lg text-xs font-bold text-white bg-brand-600 hover:bg-brand-700"
            >
              Add Student
            </button>
          </div>
        </form>
      )}

      {/* Active Club / Group Notice Banner */}
      {isGroupActive && (
        <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-emerald-500/10 border border-emerald-300/80 rounded-2xl p-4 flex items-center justify-between flex-wrap gap-3 animate-fade-in shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 text-white p-2.5 rounded-xl shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-extrabold text-navy-950 text-base">{activeGroupObj?.name || 'Club Roster'}</span>
                <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full border border-emerald-200">
                  {myStudents.length} {myStudents.length === 1 ? 'student' : 'students'}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Multi-homeroom roster · All students remain in their classroom homerooms.
                {activeGroupObj?.description ? ` — ${activeGroupObj.description}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowClubsModal(true)}
              className="px-3 py-1.5 bg-white hover:bg-gray-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer min-h-[36px]"
            >
              <Settings className="w-3.5 h-3.5" />
              Edit Club Roster
            </button>
            <button
              type="button"
              onClick={() => setSelectedClassFilter('primary')}
              className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer min-h-[36px]"
            >
              Back to Homeroom
            </button>
          </div>
        </div>
      )}

      {myStudents.length === 0 ? (
        <div className="bg-white p-8 rounded-xl border text-center text-gray-500">
          <Users className="w-12 h-12 mx-auto mb-3 text-gray-300" aria-hidden="true" />
          <p>No students assigned to &quot;{profile.name}&quot;.</p>
          <p className="text-sm mt-1">Admins can upload the central roster, or you can add custom students in settings.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {myStudents.map(student => (
            <StudentTicketCard key={student} student={student}
              onGiveTicket={handleGiveTicketDirect} onGiveBonusTickets={handleGiveBonusTickets} bonusLabel="🏆 Roadrunner of Month (+5)" isSubmitting={isSubmitting} submittingFor={submittingFor}
              balances={balances} onSpend={(s, spendable) => setSpendData({ student: s, spendable })}
              students={students} onEditStudent={onEditStudent} isAbsent={absentStudents.has(student)}
              onToggleAbsent={() => onToggleAbsent(student)} tickets={tickets} teacherEmail={profile.email}
              isMultiSelectMode={isMultiSelectMode}
              isSelected={selectedStudentNames.has(student)}
              onToggleSelect={() => toggleStudentSelection(student)}
              showHomeroomBadge={isGroupActive}
            />
          ))}
        </div>
      )}

      <div className="mt-8 border-t pt-8 space-y-6">
        <StudentSearch students={students} onSelect={setModalData} />
        <TeacherTicketTimelineReport
          tickets={tickets}
          goldenTickets={goldenTickets}
          students={students}
          profile={profile}
          profiles={profiles}
          myUids={myUids}
          user={user}
          effectiveUid={effectiveUid}
          absentStudents={absentStudents}
          showToast={showToast}
          isModal={false}
          defaultHomeroom="all"
          onPrintReport={onPrintTimelineReport}
        />
      </div>

      {modalData && (
        <GiveTicketModal
          data={modalData}
          onClose={() => setModalData(null)}
          onSelect={handleGiveTicket}
          onQuickBonus={() => {
            const target = modalData.recipient;
            setModalData(null);
            handleGiveBonusTickets(target);
          }}
          quickBonusLabel="🏆 Roadrunner of Month (+5 Responsible)"
          isSubmitting={isSubmitting}
        />
      )}
      {spendData && <SpendPointsModal student={spendData.student} spendable={spendData.spendable} onClose={() => setSpendData(null)} showToast={showToast} />}

      <BatchActionToolbar
        selectedCount={selectedStudentNames.size}
        totalCount={myStudents.length}
        onSelectAll={handleSelectAll}
        onDeselectAll={handleDeselectAll}
        onAwardBatch={handleBatchGiveTickets}
        isSubmitting={isSubmitting}
        onCreateGroupFromSelected={() => setShowGroupModal(true)}
      />

      <GroupManagementModal
        isOpen={showGroupModal}
        onClose={() => setShowGroupModal(false)}
        students={myStudents}
        customGroups={customGroups}
        onSaveGroup={handleSaveCustomGroup}
        onDeleteGroup={handleDeleteCustomGroup}
        onSelectGroupMembers={handleSelectGroupMembers}
        onAwardGroupTickets={handleAwardGroupTickets}
        currentSelectedCount={selectedStudentNames.size}
        isSubmitting={isSubmitting}
      />

      <GroupGeneratorModal
        isOpen={showGeneratorModal}
        onClose={() => setShowGeneratorModal(false)}
        students={myStudents}
        absentStudents={absentStudents}
        onSelectGroupMembers={handleSelectGroupMembers}
        onAwardGroupTickets={handleAwardGroupTickets}
        onSaveGroup={handleSaveCustomGroup}
        currentSelectedCount={selectedStudentNames.size}
        isSubmitting={isSubmitting}
      />

      <ShareClassModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        profile={profile}
        profiles={profiles}
        onShareClass={handleShareClass}
        showToast={showToast}
        allSchoolClasses={allSchoolClasses}
      />

      <AwardGoldenTicketModal
        isOpen={showGoldenModal}
        onClose={() => setShowGoldenModal(false)}
        defaultClass={profile.name}
        classes={allSchoolClasses}
        onAward={handleGoldenTicket}
        isSubmitting={isSubmitting}
      />

      <ClubsModal
        isOpen={showClubsModal}
        onClose={() => setShowClubsModal(false)}
        allStudents={students}
        studentGroups={studentGroups}
        onSaveGroup={handleSaveGroup}
        onDeleteGroup={handleDeleteGroup}
        onSelectGroupAsActive={handleSelectGroupAsActive}
        onAwardGroupTickets={handleAwardClubTickets}
        currentUserEmail={profile.email}
        currentUserName={profile.name}
        profiles={profiles}
        isAdmin={profile.role === 'admin'}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}

// --- Specialist Dashboard (Nested View) ---
function SpecialistDashboard({ profile, students, tickets, showToast, user, effectiveUid, goldenTickets, goldenSpending = [], myUids, balances, classGoals = [], absentStudents, onToggleAbsent, onEditStudent, onPrintLoginCards, profiles = [], onRoleSwitch, onOpenTeacherTimeline, onPrintTimelineReport, studentGroups = [], setStudentGroups }) {
  const [selectedClass, setSelectedClass] = useState(null);
  const [modalData, setModalData] = useState(null);
  const [spendData, setSpendData] = useState(null);
  const [isDisplayMode, setIsDisplayMode] = useState(false);
  const [sortBy, setSortBy] = useState('lastName');
  const [showClubsModal, setShowClubsModal] = useState(false);
  const [classCategory, setClassCategory] = useState('homerooms'); // 'homerooms' | 'clubs'

  const isGroupActive = Boolean(selectedClass && selectedClass.startsWith('group:'));
  const activeGroupId = isGroupActive ? selectedClass.replace('group:', '') : null;
  const activeGroupObj = isGroupActive ? (studentGroups || []).find(g => String(g.id) === String(activeGroupId)) : null;

  const classes = useMemo(() => {
    const homerooms = students.map(s => s.homeroom).filter(Boolean);
    return [...new Set(homerooms)].sort();
  }, [students]);

  const studentsInClass = useMemo(() => {
    if (!selectedClass) return [];
    if (isGroupActive) {
      if (!activeGroupObj) return [];
      const idSet = new Set((activeGroupObj.studentIds || []).map(String));
      const nameSet = new Set((activeGroupObj.studentNames || []).map(n => (n || '').trim().toLowerCase()));
      const matched = students.filter(s => idSet.has(String(s.id)) || nameSet.has((s.name || '').trim().toLowerCase())).map(s => s.name);
      return sortStudentNames(matched, sortBy, balances);
    }
    const raw = students.filter(s => s.homeroom === selectedClass).map(s => s.name);
    return sortStudentNames(raw, sortBy, balances);
  }, [selectedClass, isGroupActive, activeGroupObj, students, sortBy, balances]);

  const classStudentObjects = useMemo(() => {
    if (!selectedClass) return [];
    if (isGroupActive) {
      if (!activeGroupObj) return [];
      const idSet = new Set((activeGroupObj.studentIds || []).map(String));
      const nameSet = new Set((activeGroupObj.studentNames || []).map(n => (n || '').trim().toLowerCase()));
      const matched = students.filter(s => idSet.has(String(s.id)) || nameSet.has((s.name || '').trim().toLowerCase()));
      return sortStudentObjects(matched, sortBy, balances);
    }
    const raw = students.filter(s => s.homeroom === selectedClass);
    return sortStudentObjects(raw, sortBy, balances);
  }, [selectedClass, isGroupActive, activeGroupObj, students, sortBy, balances]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingFor, setSubmittingFor] = useState(null);

  const handleSaveGroup = async (groupData) => {
    setIsSubmitting(true);
    try {
      const res = await api.fetch('/api/student-groups', {
        method: 'POST',
        body: JSON.stringify(groupData)
      });
      if (setStudentGroups) {
        setStudentGroups(prev => {
          const idx = prev.findIndex(g => String(g.id) === String(res.id));
          if (idx !== -1) {
            const next = [...prev];
            next[idx] = res;
            return next;
          }
          return [...prev, res];
        });
      }
      showToast(`Saved club "${res.name}" successfully!`);
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to save club.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteGroup = async (groupId) => {
    if (!window.confirm("Are you sure you want to delete this club? Students will not be affected.")) return;
    setIsSubmitting(true);
    try {
      await api.fetch(`/api/student-groups/${groupId}`, {
        method: 'DELETE'
      });
      if (setStudentGroups) {
        setStudentGroups(prev => prev.filter(g => String(g.id) !== String(groupId)));
      }
      if (selectedClass === `group:${groupId}`) {
        setSelectedClass(null);
      }
      showToast("Club deleted successfully.");
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to delete club.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectGroupAsActive = (groupId) => {
    setSelectedClass(`group:${groupId}`);
    setShowClubsModal(false);
  };

  const handleAwardClubTickets = async (memberNames, groupName, reason = 'Respectful') => {
    if (memberNames.length === 0) return;
    setIsSubmitting(true);
    try {
      const ticketsToCreate = memberNames.map(recipient => ({
        teacherId: user?.uid || profile.name,
        teacherName: profile.name,
        recipient,
        recipientType: 'student',
        reason
      }));
      await addDocsBatch('tickets', ticketsToCreate);
      showToast(`Awarded ${reason} ticket to ${memberNames.length} students in "${groupName}"!`);
    } catch (e) {
      console.error(e);
      showToast("Error awarding club tickets.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGiveTicketDirect = async (recipient, reason) => {
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    setIsSubmitting(true);
    setSubmittingFor(recipient);
    try {
      await addDoc(collection(db, 'tickets'), {
        teacherId: user.uid, teacherName: profile.name,
        recipient, recipientType: 'student', reason, timestamp: serverTimestamp()
      });
      showToast(`${reason} ticket awarded to ${recipient}!`);
    } catch (e) {
      console.error("Error saving ticket:", e);
      showToast(`Error saving ticket. Please try again.`);
    } finally {
      setIsSubmitting(false);
      setSubmittingFor(null);
    }
  };

  const handleGiveBonusTickets = async (recipient) => {
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    setIsSubmitting(true);
    setSubmittingFor(recipient);
    try {
      const ticketsToCreate = Array.from({ length: 5 }, () => ({
        teacherId: user.uid,
        teacherName: profile.name,
        recipient,
        recipientType: 'student',
        reason: 'Responsible',
        timestamp: serverTimestamp()
      }));
      await addDocsBatch('tickets', ticketsToCreate);
      showToast(`📅 Awarded 5 Responsible tickets to ${recipient} for Attendance!`);
    } catch (e) {
      console.error("Error saving attendance bonus tickets:", e);
      showToast(`Error saving Attendance tickets. Please try again.`);
    } finally {
      setIsSubmitting(false);
      setSubmittingFor(null);
    }
  };

  const handleGiveTicket = async (reason) => {
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    if (!modalData) return;
    const { recipient, type } = modalData;
    setIsSubmitting(true);
    try {
      if (type === 'class') {
        const className = recipient.split(' (Whole Class)')[0];
        let classStudents;
        if (isGroupActive && activeGroupObj && className === activeGroupObj.name) {
          const idSet = new Set((activeGroupObj.studentIds || []).map(String));
          const nameSet = new Set((activeGroupObj.studentNames || []).map(n => (n || '').trim().toLowerCase()));
          classStudents = students.filter(s => idSet.has(String(s.id)) || nameSet.has((s.name || '').trim().toLowerCase()));
        } else {
          classStudents = students.filter(s => matchHomeroom(s.homeroom, className));
        }
        const presentStudents = classStudents.filter(s => !absentStudents.has(s.name));
        if (presentStudents.length === 0) {
          showToast("No present students to award tickets to.");
          setModalData(null);
          setIsSubmitting(false);
          return;
        }
        const ticketsToCreate = presentStudents.map(student => ({
          teacherId: user?.uid || profile.name,
          teacherName: profile.name,
          recipient: student.name,
          recipientType: 'student',
          reason
        }));
        await addDocsBatch('tickets', ticketsToCreate);
        showToast(`Regular ticket awarded to ${presentStudents.length} present students in ${className}!`);
      } else {
        await addDoc(collection(db, 'tickets'), {
          teacherId: user?.uid || profile.name,
          teacherName: profile.name,
          recipient,
          recipientType: type,
          reason,
          timestamp: serverTimestamp()
        });
        showToast(`Ticket awarded to ${recipient}!`);
      }
      setModalData(null);
    } catch (e) {
      console.error("Error saving ticket:", e);
      showToast(`Error saving ticket. Please try again.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveTicket = async (ticketId, recipient) => {
    try {
      await deleteDoc(doc(db, 'tickets', ticketId));
      showToast(`Removed ticket from ${recipient}.`);
    } catch (e) {
      console.error("Error removing ticket:", e);
      showToast("Error removing ticket.");
    }
  };

  const handleGoldenTicket = async (cls) => {
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    const targetName = isGroupActive ? (activeGroupObj?.name || cls) : cls;
    try {
      await addDoc(collection(db, 'goldenTickets'), {
        teacherId: user.uid, teacherName: profile.name,
        className: targetName, timestamp: serverTimestamp()
      });
      showToast(`Golden Ticket awarded to ${targetName}!`);
    } catch (e) {
      console.error("Error awarding Golden Ticket:", e);
      showToast("Error awarding Golden Ticket.");
    }
  };

  const myTickets = tickets.filter(t => myUids.has(t.teacherEmail) || myUids.has(t.teacherId) || myUids.has((t.teacherEmail || '').toLowerCase()));

  if (isDisplayMode) {
    return (
      <ClassDisplayMode
        className={isGroupActive ? (activeGroupObj?.name || 'Club Roster') : selectedClass}
        students={studentsInClass}
        balances={balances}
        classGoals={classGoals}
        goldenTickets={goldenTickets}
        goldenSpending={goldenSpending}
        isSubmitting={isSubmitting}
        handleGiveTicketDirect={handleGiveTicketDirect}
        onClose={() => setIsDisplayMode(false)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Mobile Profile & Role Switch Banner */}
      <div className="sm:hidden flex items-center justify-between bg-white px-4 py-3 rounded-2xl border border-gray-150 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-bold text-navy-950">{profile.name}</span>
          <span className="text-xxs font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-800 text-amber-300">
            {profile.role}
          </span>
        </div>
        {onRoleSwitch && (
          <button
            type="button"
            onClick={onRoleSwitch}
            className="text-xs font-bold text-emerald-800 hover:text-emerald-950 underline flex items-center gap-1 min-h-[36px]"
          >
            <Settings className="w-3.5 h-3.5 text-amber-500" />
            Switch Role
          </button>
        )}
      </div>

      {!selectedClass ? (
        <>
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">School Classes & Clubs</h1>
              <p className="text-gray-500">Select a class or club to award whole-group tickets or recognize individual students.</p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => setShowClubsModal(true)}
                className="flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-bold px-4 py-2.5 rounded-xl shadow-xs border border-emerald-800 transition text-sm cursor-pointer min-h-[44px]"
                title="Create or manage clubs, intervention groups, and activities"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Clubs & Groups ({studentGroups.length})</span>
              </button>
              {onOpenTeacherTimeline && (
                <button
                  type="button"
                  onClick={() => onOpenTeacherTimeline()}
                  className="flex items-center justify-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-4 py-2.5 rounded-xl shadow-xs border border-emerald-800 transition text-sm cursor-pointer min-h-[44px]"
                >
                  <Calendar className="w-4 h-4 text-amber-300" />
                  <span>My Tickets & Export ({myTickets.length})</span>
                </button>
              )}
            </div>
          </div>

          <StudentSearch students={students} onSelect={setModalData} />

          {/* Category Toggle Tabs */}
          <div className="flex items-center justify-between flex-wrap gap-3 my-4">
            <div className="flex items-center bg-gray-100 p-1 rounded-xl border border-gray-200 text-xs font-bold shadow-2xs">
              <button
                type="button"
                onClick={() => setClassCategory('homerooms')}
                className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${classCategory === 'homerooms' ? 'bg-white text-navy-950 shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
              >
                <Home className="w-3.5 h-3.5 text-emerald-600" />
                <span>Homerooms ({classes.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setClassCategory('clubs')}
                className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${classCategory === 'clubs' ? 'bg-white text-emerald-950 shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Clubs & Groups ({studentGroups.length})</span>
              </button>
            </div>
            {classCategory === 'clubs' && (
              <button
                type="button"
                onClick={() => setShowClubsModal(true)}
                className="text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer transition min-h-[36px]"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>+ New Club / Group</span>
              </button>
            )}
          </div>

          {classCategory === 'clubs' ? (
            studentGroups.length === 0 ? (
              <div className="bg-white p-8 text-center rounded-2xl border border-gray-200 text-gray-500">
                <Sparkles className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
                <h3 className="text-base font-bold text-gray-800">No Clubs or Groups Created Yet</h3>
                <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
                  Create clubs, choir, safety patrol, or intervention groups that pull students from any homeroom without altering their official classes.
                </p>
                <button
                  type="button"
                  onClick={() => setShowClubsModal(true)}
                  className="mt-4 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Create Your First Club</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {studentGroups.map(grp => {
                  const memberCount = grp.studentIds?.length || grp.studentNames?.length || 0;
                  const sponsorsText = Array.isArray(grp.sponsors) && grp.sponsors.length > 0 ? grp.sponsors.join(', ') : 'All Teachers';
                  return (
                    <button
                      key={grp.id}
                      onClick={() => setSelectedClass(`group:${grp.id}`)}
                      className="bg-white p-5 rounded-xl shadow-xs border border-emerald-200 hover:border-emerald-500 hover:shadow-sm transition flex items-center justify-between group text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-3 rounded-xl shadow-2xs group-hover:scale-105 transition flex-shrink-0">
                          <Sparkles className="w-5 h-5 text-amber-200" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-extrabold text-base text-gray-900 truncate">{grp.name}</div>
                          <div className="text-xs text-gray-500 truncate mt-0.5">
                            {memberCount} {memberCount === 1 ? 'student' : 'students'} · <span className="text-emerald-700 font-semibold">{sponsorsText}</span>
                          </div>
                          {grp.description && (
                            <div className="text-xxs text-gray-400 truncate mt-0.5">{grp.description}</div>
                          )}
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-emerald-600 transition flex-shrink-0" />
                    </button>
                  );
                })}
              </div>
            )
          ) : classes.length === 0 ? (
            <div className="bg-white p-8 text-center rounded-xl border text-gray-500">No classes found in the central roster. Admin needs to upload CSV.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {classes.map(cls => {
                const gc = goldenTickets.filter(g => g.className === cls).length;
                const gs = (goldenSpending || []).filter(s => s.className === cls).reduce((sum, s) => sum + Number(s.amount || 0), 0);
                const gBal = Math.max(0, gc - gs);
                return (
                  <button key={cls} onClick={() => setSelectedClass(cls)} className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 hover:border-green-500 transition flex items-center justify-between group">
                    <div className="flex items-center gap-4">
                      <div className="bg-blue-50 p-3 rounded-lg text-blue-600 group-hover:bg-blue-100"><Users className="w-6 h-6" /></div>
                      <div className="text-left">
                        <div className="font-bold text-lg text-gray-800">{cls}</div>
                        <div className="text-sm text-gray-500">View Roster</div>
                      </div>
                    </div>
                    {gc > 0 && (
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center gap-1 bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-full text-xs font-bold" title={`${gBal} spendable balance, ${gc} lifetime earned`}>
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-600" />
                          <span>{gBal} Golden</span>
                        </div>
                        {gs > 0 && (
                          <span className="text-[10px] text-gray-400 font-semibold">{gc} earned</span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-8 border-t pt-8">
            <TeacherTicketTimelineReport
              tickets={tickets}
              goldenTickets={goldenTickets}
              students={students}
              profile={profile}
              profiles={profiles}
              myUids={myUids}
              user={user}
              effectiveUid={effectiveUid}
              absentStudents={absentStudents}
              showToast={showToast}
              isModal={false}
              defaultHomeroom="all"
              onPrintReport={onPrintTimelineReport}
            />
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              <button onClick={() => setSelectedClass(null)} className="p-2 bg-white border rounded-lg hover:bg-gray-50 text-gray-600 cursor-pointer"><ChevronLeft className="w-6 h-6" /></button>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl font-bold text-gray-900">
                    {isGroupActive ? (activeGroupObj?.name || 'Club Roster') : `${selectedClass}'s Class`}
                  </h1>
                  {isGroupActive && (
                    <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full border border-emerald-200">
                      Club Roster
                    </span>
                  )}
                </div>
                <p className="text-gray-500 text-xs mt-0.5">
                  {isGroupActive
                    ? `Multi-homeroom roster · All students remain in their classroom homerooms.${activeGroupObj?.description ? ` — ${activeGroupObj.description}` : ''}`
                    : 'Award the whole class, or pick a student.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 w-full sm:w-auto justify-end flex-wrap">
              <div className="flex items-center gap-2 bg-white px-3.5 py-2 rounded-xl border border-gray-200 shadow-2xs">
                <label htmlFor="specialist-sort" className="text-xs font-bold text-gray-500 flex items-center gap-1.5 cursor-pointer">
                  <ArrowUpDown className="w-3.5 h-3.5 text-emerald-600" /> Sort Roster:
                </label>
                <select
                  id="specialist-sort"
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value)}
                  className="text-xs font-bold text-navy-950 bg-transparent outline-none cursor-pointer"
                >
                  <option value="lastName">Last Name (A-Z)</option>
                  <option value="firstName">First Name (A-Z)</option>
                  <option value="tickets">Most Tickets Earned</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (classStudentObjects.length === 0) {
                    showToast("No students in this class to print cards for.");
                    return;
                  }
                  onPrintLoginCards(classStudentObjects);
                }}
                className="flex items-center gap-2 bg-white hover:bg-gray-50 text-gray-700 font-bold py-2.5 px-4 rounded-xl shadow-sm border border-gray-200 transition text-sm cursor-pointer min-h-[44px]"
              >
                <Download className="w-4 h-4 text-gray-500" />
                <span>Print Login Cards</span>
              </button>

              <button
                onClick={() => setIsDisplayMode(true)}
                className="bg-brand-600 hover:bg-brand-700 text-white font-bold py-2.5 px-5 rounded-xl transition flex items-center gap-2 shadow-xs text-sm sm:w-auto w-full justify-center min-h-[44px]"
              >
                <Tv className="w-4.5 h-4.5" />
                Class Display Mode
              </button>
            </div>
          </div>
          <div className="bg-gradient-to-r from-yellow-400 to-amber-500 p-5 rounded-2xl shadow-sm mb-4 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Star className="w-7 h-7 text-yellow-100" />
              <div>
                <h3 className="text-lg font-bold">Golden Ticket</h3>
                <p className="text-yellow-100 text-sm">Reward the group for awesome behavior! <span className="font-bold text-white">({goldenTickets.filter(g => g.className === (isGroupActive ? (activeGroupObj?.name || 'Club') : selectedClass)).length} earned)</span></p>
              </div>
            </div>
            <button onClick={() => handleGoldenTicket(selectedClass)} className="bg-white text-amber-700 px-6 py-3 rounded-xl font-bold shadow-sm hover:shadow-md transition w-full sm:w-auto cursor-pointer">
              Award Golden Ticket
            </button>
          </div>
          <div className="bg-gradient-to-r from-green-500 to-green-600 p-5 rounded-2xl shadow-sm mb-8 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold">{isGroupActive ? 'Club-Wide Recognition' : 'Class-Wide Recognition'}</h3>
              <p className="text-green-100 text-sm">Award a regular ticket to the entire {isGroupActive ? 'club roster' : 'class'}.</p>
            </div>
            <button onClick={() => setModalData({ recipient: `${isGroupActive ? (activeGroupObj?.name || 'Club') : selectedClass} (Whole Class)`, type: 'class' })} className="bg-white text-green-700 px-6 py-3 rounded-xl font-bold shadow-sm hover:shadow-md transition w-full sm:w-auto cursor-pointer">
              Award Whole {isGroupActive ? 'Club' : 'Class'}
            </button>
          </div>
          <h3 className="text-lg font-bold text-gray-800 mb-4 border-b pb-2">Individual Students</h3>
          {studentsInClass.length === 0 ? (
            <p className="text-gray-500 italic">No students found in this roster.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {studentsInClass.map(student => (
                <StudentTicketCard key={student} student={student}
                  onGiveTicket={handleGiveTicketDirect} onGiveBonusTickets={handleGiveBonusTickets} bonusLabel="📅 Attendance Award (+5)" isSubmitting={isSubmitting} submittingFor={submittingFor}
                  balances={balances} onSpend={(s, spendable) => setSpendData({ student: s, spendable })}
                  students={students} onEditStudent={onEditStudent} isAbsent={absentStudents.has(student)}
                  onToggleAbsent={() => onToggleAbsent(student)} tickets={tickets} teacherEmail={profile.email}
                  showHomeroomBadge={isGroupActive} />
              ))}
            </div>
          )}

          <div className="mt-8 border-t pt-8">
            <TeacherTicketTimelineReport
              tickets={tickets}
              goldenTickets={goldenTickets}
              students={students}
              profile={profile}
              profiles={profiles}
              myUids={myUids}
              user={user}
              effectiveUid={effectiveUid}
              absentStudents={absentStudents}
              showToast={showToast}
              isModal={false}
              defaultHomeroom="all"
              onPrintReport={onPrintTimelineReport}
            />
          </div>
        </>
      )}

      {modalData && (
        <GiveTicketModal
          data={modalData}
          onClose={() => setModalData(null)}
          onSelect={handleGiveTicket}
          onQuickBonus={() => {
            const target = modalData.recipient;
            setModalData(null);
            handleGiveBonusTickets(target);
          }}
          quickBonusLabel="📅 Attendance Award (+5 Responsible)"
          isSubmitting={isSubmitting}
        />
      )}
      {spendData && <SpendPointsModal student={spendData.student} spendable={spendData.spendable} onClose={() => setSpendData(null)} showToast={showToast} />}

      <ClubsModal
        isOpen={showClubsModal}
        onClose={() => setShowClubsModal(false)}
        allStudents={students}
        studentGroups={studentGroups}
        onSaveGroup={handleSaveGroup}
        onDeleteGroup={handleDeleteGroup}
        onSelectGroupAsActive={handleSelectGroupAsActive}
        onAwardGroupTickets={handleAwardClubTickets}
        currentUserEmail={profile.email}
        currentUserName={profile.name}
        profiles={profiles}
        isAdmin={profile.role === 'admin'}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}

// --- Admin Reset Teacher Password Modal ---
function ResetTeacherPasswordModal({ targetProfile, onClose, showToast }) {
  const [newPassword, setNewPassword] = useState('data4life');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!targetProfile) return null;

  const handleReset = async (e) => {
    e.preventDefault();
    if (!newPassword.trim()) return;
    setIsSubmitting(true);
    try {
      await api.fetch('/api/admin/reset-teacher-password', {
        method: 'POST',
        body: JSON.stringify({ targetEmail: targetProfile.email, newPassword: newPassword.trim() })
      });
      showToast(`Password for ${targetProfile.name || targetProfile.email} reset to "${newPassword.trim()}"!`);
      onClose();
    } catch (err) {
      showToast(err.message || 'Failed to reset password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-amber-200 shadow-2xl space-y-4">
        <div className="flex justify-between items-center border-b pb-3">
          <div className="flex items-center gap-2">
            <div className="bg-amber-100 p-2 rounded-xl text-amber-700">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-gray-900 text-lg">Reset Password</h2>
              <p className="text-xs text-gray-500">For {targetProfile.name} ({targetProfile.email})</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 rounded-full transition min-h-[44px]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleReset} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">New Password</label>
            <input
              type="text"
              required
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              className="w-full p-3 border border-gray-300 rounded-xl text-sm font-mono bg-white focus:ring-amber-500 focus:border-amber-500 outline-none"
              placeholder="e.g. data4life or School2026!"
            />
            <p className="text-xs text-gray-500 mt-1">Provide this new password to the teacher so they can log in.</p>
          </div>

          <div className="flex gap-2 justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 border border-gray-300 rounded-xl text-xs font-bold text-gray-600 bg-white hover:bg-gray-50 cursor-pointer min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !newPassword.trim()}
              className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition disabled:opacity-50 cursor-pointer min-h-[44px]"
            >
              {isSubmitting ? 'Resetting...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Admin Manage Co-Teachers Modal ---
function AdminManageCoTeachersModal({ isOpen, onClose, targetProfile, profiles = [], allSchoolClasses = [], showToast }) {
  const [selectedClassToAdd, setSelectedClassToAdd] = useState('');
  const [customClassToAdd, setCustomClassToAdd] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !targetProfile) return null;

  let currentCoTaught = [];
  try {
    currentCoTaught = Array.isArray(targetProfile.coTaughtHomerooms)
      ? targetProfile.coTaughtHomerooms
      : (targetProfile.coTaughtHomerooms ? JSON.parse(targetProfile.coTaughtHomerooms) : []);
  } catch (e) {
    currentCoTaught = typeof targetProfile.coTaughtHomerooms === 'string'
      ? targetProfile.coTaughtHomerooms.split(',').map(s => s.trim()).filter(Boolean)
      : [];
  }

  // Available classes in the school not already in teacher's list
  const availableClasses = (allSchoolClasses || []).filter(c =>
    c && c.toLowerCase() !== (targetProfile.name || '').toLowerCase() && !currentCoTaught.includes(c)
  );

  // Other teacher names
  const otherTeachers = (profiles || []).filter(p =>
    p.email && p.email.toLowerCase() !== targetProfile.email.toLowerCase() && !currentCoTaught.includes(p.name)
  );

  const handleAddClass = async (e) => {
    e.preventDefault();
    const className = (selectedClassToAdd || customClassToAdd).trim();
    if (!className) {
      showToast('Please select or enter a class name.');
      return;
    }
    setIsSubmitting(true);
    try {
      await api.fetch('/api/admin/manage-coteachers', {
        method: 'POST',
        body: JSON.stringify({
          targetEmail: targetProfile.email,
          homeroomName: className,
          action: 'add'
        })
      });
      showToast(`Added "${className}" to ${targetProfile.name || targetProfile.email}'s co-taught classes.`);
      setSelectedClassToAdd('');
      setCustomClassToAdd('');
      if (window.triggerRefresh) window.triggerRefresh();
      onClose();
    } catch (err) {
      showToast(err.message || 'Failed to update co-taught classes.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveClass = async (className) => {
    setIsSubmitting(true);
    try {
      await api.fetch('/api/admin/manage-coteachers', {
        method: 'POST',
        body: JSON.stringify({
          targetEmail: targetProfile.email,
          homeroomName: className,
          action: 'remove'
        })
      });
      showToast(`Removed "${className}" from ${targetProfile.name || targetProfile.email}.`);
      if (window.triggerRefresh) window.triggerRefresh();
      onClose();
    } catch (err) {
      showToast(err.message || 'Failed to remove co-taught class.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl p-6 max-w-lg w-full border border-emerald-200 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b pb-3">
          <div className="flex items-center gap-2">
            <div className="bg-emerald-100 p-2 rounded-xl text-emerald-700">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-gray-900 text-lg">Manage Co-Taught Classes</h2>
              <p className="text-xs text-gray-500">For {targetProfile.name} ({targetProfile.email})</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 rounded-full transition min-h-[44px]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Co-Taught Classes List */}
        <div>
          <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
            Current Co-Taught Classes / Switch Blocks ({currentCoTaught.length})
          </h3>
          {currentCoTaught.length === 0 ? (
            <p className="text-xs text-gray-400 italic bg-gray-50 p-3 rounded-xl border border-dashed border-gray-200">
              No co-taught or switch classes assigned to this teacher yet.
            </p>
          ) : (
            <div className="divide-y divide-gray-100 border border-gray-200 rounded-2xl bg-white overflow-hidden">
              {currentCoTaught.map(cName => (
                <div key={cName} className="p-3 flex justify-between items-center hover:bg-gray-50">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span className="text-xs font-bold text-gray-900">{cName}</span>
                  </div>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleRemoveClass(cName)}
                    className="text-xs font-bold text-red-600 hover:underline p-1 cursor-pointer disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add Class Form */}
        <form onSubmit={handleAddClass} className="bg-emerald-50/60 p-4 rounded-2xl border border-emerald-200 space-y-3">
          <h4 className="font-bold text-xs text-emerald-900 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-emerald-700" /> Assign Another Class / Co-Teacher
          </h4>

          <div className="space-y-2">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">Select Existing Homeroom or Teacher</label>
              <select
                value={selectedClassToAdd}
                onChange={e => setSelectedClassToAdd(e.target.value)}
                className="w-full p-2.5 border border-gray-300 rounded-xl text-xs bg-white focus:ring-emerald-500 focus:border-emerald-500 outline-none font-medium"
              >
                <option value="">-- Choose Class or Teacher to Assign --</option>
                {availableClasses.length > 0 && (
                  <optgroup label="School Homerooms">
                    {availableClasses.map(c => (
                      <option key={`c-${c}`} value={c}>{c}</option>
                    ))}
                  </optgroup>
                )}
                {otherTeachers.length > 0 && (
                  <optgroup label="Other Teachers">
                    {otherTeachers.map(t => (
                      <option key={`t-${t.email}`} value={t.name}>{t.name} ({t.email})</option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="flex gap-2 items-center">
              <input
                type="text"
                placeholder="Or custom class / block name..."
                value={customClassToAdd}
                onChange={e => setCustomClassToAdd(e.target.value)}
                className="flex-1 p-2.5 border border-gray-300 rounded-xl text-xs bg-white focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              />
              <button
                type="submit"
                disabled={isSubmitting || (!selectedClassToAdd && !customClassToAdd.trim())}
                className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition disabled:opacity-50 min-h-[42px] cursor-pointer shadow-xs"
              >
                {isSubmitting ? 'Saving...' : 'Assign Class'}
              </button>
            </div>
          </div>
        </form>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-xl text-xs font-bold text-gray-600 bg-white hover:bg-gray-50 cursor-pointer min-h-[40px]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Admin Dashboard (Includes CSV Upload + Give Tickets) ---
function AdminDashboard({ tickets, students, profiles, showToast, user, effectiveUid, profile, goldenTickets, goldenSpending = [], myUids, balances, spending = [], gradeGoals, classGoals = [], absentStudents, onToggleAbsent, onEditStudent, onPrintLoginCards, onRoleSwitch, onOpenTeacherTimeline, onPrintTimelineReport, studentGroups = [], setStudentGroups }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [csvText, setCsvText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedClass, setSelectedClass] = useState(null);
  const [modalData, setModalData] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [confirmDeleteProfile, setConfirmDeleteProfile] = useState(null);
  const [isDeletingProfile, setIsDeletingProfile] = useState(false);
  const [resetPasswordTarget, setResetPasswordTarget] = useState(null);
  const [manageCoTeacherTarget, setManageCoTeacherTarget] = useState(null);
  const [activityPage, setActivityPage] = useState(0);
  const [spendData, setSpendData] = useState(null);
  const [spendGoldenData, setSpendGoldenData] = useState(null);
  const [activeGoldenView, setActiveGoldenView] = useState('earned');
  const [showManualPaste, setShowManualPaste] = useState(false);
  const [isDisplayMode, setIsDisplayMode] = useState(false);
  const [sortBy, setSortBy] = useState('lastName');
  const [showClubsModal, setShowClubsModal] = useState(false);
  const [ticketsCategory, setTicketsCategory] = useState('homerooms'); // 'homerooms' | 'clubs'

  const isGroupActive = Boolean(selectedClass && selectedClass.startsWith('group:'));
  const activeGroupId = isGroupActive ? selectedClass.replace('group:', '') : null;
  const activeGroupObj = isGroupActive ? (studentGroups || []).find(g => String(g.id) === String(activeGroupId)) : null;

  const handleSaveGroup = async (groupData) => {
    setIsSubmitting(true);
    try {
      const res = await api.fetch('/api/student-groups', {
        method: 'POST',
        body: JSON.stringify(groupData)
      });
      if (setStudentGroups) {
        setStudentGroups(prev => {
          const idx = prev.findIndex(g => String(g.id) === String(res.id));
          if (idx !== -1) {
            const next = [...prev];
            next[idx] = res;
            return next;
          }
          return [...prev, res];
        });
      }
      showToast(`Saved club "${res.name}" successfully!`);
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to save club.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteGroup = async (groupId) => {
    if (!window.confirm("Are you sure you want to delete this club? Students will not be affected.")) return;
    setIsSubmitting(true);
    try {
      await api.fetch(`/api/student-groups/${groupId}`, {
        method: 'DELETE'
      });
      if (setStudentGroups) {
        setStudentGroups(prev => prev.filter(g => String(g.id) !== String(groupId)));
      }
      if (selectedClass === `group:${groupId}`) {
        setSelectedClass(null);
      }
      showToast("Club deleted successfully.");
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Failed to delete club.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectGroupAsActive = (groupId) => {
    setActiveTab('tickets');
    setSelectedClass(`group:${groupId}`);
    setShowClubsModal(false);
  };

  const handleAwardClubTickets = async (memberNames, groupName, reason = 'Respectful') => {
    if (memberNames.length === 0) return;
    setIsSubmitting(true);
    try {
      const ticketsToCreate = memberNames.map(recipient => ({
        teacherId: user?.uid || profile.name,
        teacherName: profile.name,
        recipient,
        recipientType: 'student',
        reason
      }));
      await addDocsBatch('tickets', ticketsToCreate);
      showToast(`Awarded ${reason} ticket to ${memberNames.length} students in "${groupName}"!`);
    } catch (e) {
      console.error(e);
      showToast("Error awarding club tickets.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Modals state
  const [showSpendableModal, setShowSpendableModal] = useState(false);
  const [showTopStudentsModal, setShowTopStudentsModal] = useState(false);
  const [showSpendingModal, setShowSpendingModal] = useState(false);

  // Overview quick-filters & data limit states
  const [overviewSpendableLimit, setOverviewSpendableLimit] = useState('5');
  const [topStudentLimit, setTopStudentLimit] = useState('10');
  const [topStudentGradeFilter, setTopStudentGradeFilter] = useState('all');
  const [topStudentSearch, setTopStudentSearch] = useState('');

  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherSort, setTeacherSort] = useState('tickets'); // 'tickets' | 'name'
  const [teacherLimit, setTeacherLimit] = useState('10');

  const [classSearch, setClassSearch] = useState('');
  const [classGradeFilter, setClassGradeFilter] = useState('all');
  const [classLimit, setClassLimit] = useState('10');

  const [activitySearch, setActivitySearch] = useState('');
  const [activityTypeFilter, setActivityTypeFilter] = useState('all');
  const [activityLimit, setActivityLimit] = useState(25);

  const [profileSearch, setProfileSearch] = useState('');
  const [profileRoleFilter, setProfileRoleFilter] = useState('all');
  const [profileLimit, setProfileLimit] = useState('25');

  // Grade Goals state
  const [gradeGoalGrade, setGradeGoalGrade] = useState('');
  const [gradeGoalGolden, setGradeGoalGolden] = useState(10);
  const [gradeGoalReward, setGradeGoalReward] = useState('Ice Cream Party');
  const [isSavingGradeGoal, setIsSavingGradeGoal] = useState(false);

  const reasons = { Respectful: 0, Responsible: 0, Determined: 0 };
  tickets.forEach(t => { if (reasons[t.reason] !== undefined) reasons[t.reason]++; });

  // Spendable statistics breakdown
  const spendableStats = useMemo(() => {
    const getSpendable = (name) => Math.max(0, (balances[name]?.earned || 0) - (balances[name]?.spent || 0));
    const totalStudents = students.length;
    const totalSpendable = students.reduce((sum, s) => sum + getSpendable(s.name), 0);
    const totalEarned = students.reduce((sum, s) => sum + (balances[s.name]?.earned || 0), 0);
    const totalSpent = students.reduce((sum, s) => sum + (balances[s.name]?.spent || 0), 0);
    const schoolAvg = totalStudents > 0 ? (totalSpendable / totalStudents) : 0;

    // Grade Level
    const allGrades = [...new Set(students.map(s => s.grade || 'N/A').filter(Boolean))].sort();
    const grades = allGrades.map(g => {
      const gStudents = students.filter(s => (s.grade || 'N/A') === g);
      const count = gStudents.length;
      const spend = gStudents.reduce((sum, s) => sum + getSpendable(s.name), 0);
      const avg = count > 0 ? (spend / count) : 0;
      return { grade: g, studentCount: count, totalSpendable: spend, avgSpendable: avg };
    }).sort((a, b) => b.avgSpendable - a.avgSpendable);

    // Classrooms
    const allHomerooms = [...new Set(students.map(s => s.homeroom || 'Unassigned').filter(Boolean))].sort();
    const classrooms = allHomerooms.map(h => {
      const cStudents = students.filter(s => (s.homeroom || 'Unassigned') === h);
      const count = cStudents.length;
      const gradesInClass = [...new Set(cStudents.map(s => s.grade).filter(Boolean))].join(', ') || 'N/A';
      const spend = cStudents.reduce((sum, s) => sum + getSpendable(s.name), 0);
      const avg = count > 0 ? (spend / count) : 0;
      return { homeroom: h, grades: gradesInClass, studentCount: count, totalSpendable: spend, avgSpendable: avg };
    }).sort((a, b) => b.avgSpendable - a.avgSpendable);

    const topGrade = grades[0] || { grade: 'N/A', avgSpendable: 0, studentCount: 0 };
    const topClass = classrooms[0] || { homeroom: 'N/A', avgSpendable: 0, studentCount: 0 };

    return {
      totalStudents,
      totalSpendable,
      totalEarned,
      totalSpent,
      schoolAvg,
      grades,
      classrooms,
      topGrade,
      topClass
    };
  }, [students, balances]);

  // Spendable Golden Tickets aggregated by grade level
  const goldenByGrade = useMemo(() => {
    const classGradeCounts = new Map();
    const allGradesSet = new Set();
    students.forEach(s => {
      const cls = s.homeroom || 'Unassigned';
      const gr = s.grade || 'Unassigned';
      allGradesSet.add(gr);
      if (!classGradeCounts.has(cls)) classGradeCounts.set(cls, {});
      const counts = classGradeCounts.get(cls);
      counts[gr] = (counts[gr] || 0) + 1;
    });

    const classToGrade = new Map();
    classGradeCounts.forEach((counts, cls) => {
      const topGrade = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Unassigned';
      classToGrade.set(cls, topGrade);
    });

    const allClasses = new Set(classToGrade.keys());
    goldenTickets.forEach(g => { if (g.className) allClasses.add(g.className); });
    (goldenSpending || []).forEach(s => { if (s.className) allClasses.add(s.className); });

    const gradeStats = new Map();
    Array.from(allGradesSet).sort().forEach(g => {
      gradeStats.set(g, { grade: g, classCount: 0, earned: 0, spent: 0, spendable: 0 });
    });

    allClasses.forEach(cls => {
      const earned = goldenTickets.filter(g => g.className === cls).length;
      const spent = (goldenSpending || []).filter(s => s.className === cls).reduce((sum, s) => sum + Number(s.amount || 0), 0);
      const spendable = Math.max(0, earned - spent);
      const gr = classToGrade.get(cls) || 'Clubs / Unassigned';
      if (!gradeStats.has(gr)) {
        if (earned === 0 && spent === 0) return;
        gradeStats.set(gr, { grade: gr, classCount: 0, earned: 0, spent: 0, spendable: 0 });
      }
      const entry = gradeStats.get(gr);
      entry.classCount += 1;
      entry.earned += earned;
      entry.spent += spent;
      entry.spendable += spendable;
    });

    return Array.from(gradeStats.values()).sort((a, b) => b.spendable - a.spendable || a.grade.localeCompare(b.grade));
  }, [students, goldenTickets, goldenSpending]);

  const classes = useMemo(() => {
    const homerooms = students.map(s => s.homeroom).filter(Boolean);
    return [...new Set(homerooms)].sort();
  }, [students]);

  const studentsInClass = useMemo(() => {
    if (!selectedClass) return [];
    if (isGroupActive) {
      if (!activeGroupObj) return [];
      const idSet = new Set((activeGroupObj.studentIds || []).map(String));
      const nameSet = new Set((activeGroupObj.studentNames || []).map(n => (n || '').trim().toLowerCase()));
      const matched = students.filter(s => idSet.has(String(s.id)) || nameSet.has((s.name || '').trim().toLowerCase())).map(s => s.name);
      return sortStudentNames(matched, sortBy, balances);
    }
    const raw = students.filter(s => s.homeroom === selectedClass).map(s => s.name);
    return sortStudentNames(raw, sortBy, balances);
  }, [selectedClass, isGroupActive, activeGroupObj, students, sortBy, balances]);

  const classStudentObjects = useMemo(() => {
    if (!selectedClass) return [];
    if (isGroupActive) {
      if (!activeGroupObj) return [];
      const idSet = new Set((activeGroupObj.studentIds || []).map(String));
      const nameSet = new Set((activeGroupObj.studentNames || []).map(n => (n || '').trim().toLowerCase()));
      const matched = students.filter(s => idSet.has(String(s.id)) || nameSet.has((s.name || '').trim().toLowerCase()));
      return sortStudentObjects(matched, sortBy, balances);
    }
    const raw = students.filter(s => s.homeroom === selectedClass);
    return sortStudentObjects(raw, sortBy, balances);
  }, [selectedClass, isGroupActive, activeGroupObj, students, sortBy, balances]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingFor, setSubmittingFor] = useState(null);

  // Merge students state
  const [mergeSource, setMergeSource] = useState('');
  const [mergeTarget, setMergeTarget] = useState('');
  const [isMerging, setIsMerging] = useState(false);
  const [confirmMerge, setConfirmMerge] = useState(false);

  const handleGiveTicketDirect = async (recipient, reason) => {
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    setIsSubmitting(true);
    setSubmittingFor(recipient);
    try {
      await addDoc(collection(db, 'tickets'), {
        teacherId: user.uid, teacherName: profile.name,
        recipient, recipientType: 'student', reason, timestamp: serverTimestamp()
      });
      showToast(`${reason} ticket awarded to ${recipient}!`);
    } catch (e) {
      console.error("Error saving ticket:", e);
      showToast(`Error saving ticket. Please try again.`);
    } finally {
      setIsSubmitting(false);
      setSubmittingFor(null);
    }
  };

  const handleGiveBonusTickets = async (recipient) => {
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    setIsSubmitting(true);
    setSubmittingFor(recipient);
    try {
      const ticketsToCreate = Array.from({ length: 5 }, () => ({
        teacherId: user.uid,
        teacherName: profile.name,
        recipient,
        recipientType: 'student',
        reason: 'Responsible',
        timestamp: serverTimestamp()
      }));
      await addDocsBatch('tickets', ticketsToCreate);
      showToast(`🏆 Awarded 5 Responsible tickets to ${recipient} for Roadrunner of the Month!`);
    } catch (e) {
      console.error("Error saving bonus tickets:", e);
      showToast(`Error saving Roadrunner of the Month tickets. Please try again.`);
    } finally {
      setIsSubmitting(false);
      setSubmittingFor(null);
    }
  };

  const handleGiveTicket = async (reason) => {
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    if (!modalData) return;
    const { recipient, type } = modalData;
    setIsSubmitting(true);
    try {
      if (type === 'class') {
        const className = recipient.split(' (Whole Class)')[0];
        let classStudents;
        if (isGroupActive && activeGroupObj && className === activeGroupObj.name) {
          const idSet = new Set((activeGroupObj.studentIds || []).map(String));
          const nameSet = new Set((activeGroupObj.studentNames || []).map(n => (n || '').trim().toLowerCase()));
          classStudents = students.filter(s => idSet.has(String(s.id)) || nameSet.has((s.name || '').trim().toLowerCase()));
        } else {
          classStudents = students.filter(s => matchHomeroom(s.homeroom, className));
        }
        const presentStudents = classStudents.filter(s => !absentStudents.has(s.name));
        if (presentStudents.length === 0) {
          showToast("No present students to award tickets to.");
          setModalData(null);
          setIsSubmitting(false);
          return;
        }
        const ticketsToCreate = presentStudents.map(st => ({
          teacherId: user?.uid || profile.name,
          teacherName: profile.name,
          recipient: st.name,
          recipientType: 'student',
          reason
        }));
        await addDocsBatch('tickets', ticketsToCreate);
        showToast(`${reason} tickets awarded to all ${presentStudents.length} present students in ${className}!`);
      } else {
        await addDoc(collection(db, 'tickets'), {
          teacherId: user?.uid || profile.name,
          teacherName: profile.name,
          recipient,
          recipientType: type,
          reason,
          timestamp: serverTimestamp()
        });
        showToast(`Ticket awarded to ${recipient}!`);
      }
      setModalData(null);
    } catch (e) {
      console.error("Error saving ticket:", e);
      showToast(`Error saving ticket. Please try again.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveTicket = async (ticketId, recipient) => {
    try {
      await deleteDoc(doc(db, 'tickets', ticketId));
      showToast(`Removed ticket from ${recipient}.`);
    } catch (e) {
      console.error("Error removing ticket:", e);
      showToast("Error removing ticket.");
    }
  };

  const handleMergeStudents = async () => {
    if (!mergeSource || !mergeTarget || mergeSource === mergeTarget) return;
    setIsMerging(true);
    try {
      await api.fetch('/api/roster/merge', {
        method: 'POST',
        body: JSON.stringify({ sourceName: mergeSource, targetName: mergeTarget })
      });
      const sourceTicketCount = tickets.filter(t => t.recipient === mergeSource).length;
      showToast(`Merged "${mergeSource}" into "${mergeTarget}". ${sourceTicketCount} ticket${sourceTicketCount !== 1 ? 's' : ''} reassigned.`);
      setMergeSource('');
      setMergeTarget('');
      setConfirmMerge(false);
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (e) {
      console.error("Error merging students:", e);
      showToast("Error merging students.");
    }
    setIsMerging(false);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target.result;
      processCSVContent(text);
    };
    reader.readAsText(file);
  };

  const handleGoldenTicket = async (cls) => {
    if (!effectiveUid || !profile) {
      showToast("Your profile isn't fully loaded yet. Please wait a moment and try again.");
      return;
    }
    const targetName = isGroupActive ? (activeGroupObj?.name || cls) : cls;
    try {
      await addDoc(collection(db, 'goldenTickets'), {
        teacherId: user.uid, teacherName: profile.name,
        className: targetName, timestamp: serverTimestamp()
      });
      showToast(`Golden Ticket awarded to ${targetName}!`);
    } catch (e) {
      console.error("Error awarding Golden Ticket:", e);
      showToast("Error awarding Golden Ticket.");
    }
  };

  const handleRemoveGoldenTicket = async (ticketId, className) => {
    try {
      await deleteDoc(doc(db, 'goldenTickets', ticketId));
      showToast(`Removed Golden Ticket from ${className}'s class.`);
    } catch (e) {
      console.error("Error removing Golden Ticket:", e);
      showToast("Error removing Golden Ticket.");
    }
  };

  const handleRemoveGoldenSpend = async (spendId, className) => {
    try {
      await deleteDoc(doc(db, 'goldenSpending', spendId));
      showToast(`Removed golden ticket redemption from ${className}'s class.`);
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (e) {
      console.error("Error removing golden spend:", e);
      showToast("Error removing golden ticket redemption.");
    }
  };

  const mapHeader = (header) => {
    const normalized = header.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (['firstname', 'first', 'givenname', 'fname', 'studentfirstname'].includes(normalized)) return 'firstname';
    if (['lastname', 'last', 'surname', 'familyname', 'lname', 'studentlastname'].includes(normalized)) return 'lastname';
    if (['name', 'fullname', 'studentname', 'student', 'names', 'studentfullname'].includes(normalized)) return 'name';
    if (['homeroom', 'classroom', 'room', 'class', 'teacher', 'homeroomteacher', 'teachername'].includes(normalized)) return 'homeroom';
    if (['grade', 'gradelevel', 'year', 'level', 'studentgrade'].includes(normalized)) return 'grade';
    return null;
  };

  const parseCSVLine = (text, delimiter = ',') => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === delimiter && !inQuotes) {
        result.push(current.trim().replace(/^"|"$/g, ''));
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim().replace(/^"|"$/g, ''));
    return result;
  };

  const processCSVContent = async (text) => {
    setIsProcessing(true);
    const rawLines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
    if (rawLines.length < 2) {
      showToast("CSV must contain a header row and at least one student row.");
      setIsProcessing(false);
      return;
    }

    // Auto-detect delimiter
    const firstLine = rawLines[0];
    const commaCount = (firstLine.match(/,/g) || []).length;
    const semiCount = (firstLine.match(/;/g) || []).length;
    const tabCount = (firstLine.match(/\t/g) || []).length;

    let delimiter = ',';
    if (semiCount > commaCount && semiCount > tabCount) delimiter = ';';
    else if (tabCount > commaCount && tabCount > semiCount) delimiter = '\t';

    const headerRow = parseCSVLine(firstLine, delimiter);
    let nameIndex = -1;
    let firstNameIndex = -1;
    let lastNameIndex = -1;
    let homeroomIndex = -1;
    let gradeIndex = -1;

    headerRow.forEach((h, index) => {
      const mapped = mapHeader(h);
      if (mapped === 'name') nameIndex = index;
      else if (mapped === 'firstname') firstNameIndex = index;
      else if (mapped === 'lastname') lastNameIndex = index;
      else if (mapped === 'homeroom') homeroomIndex = index;
      else if (mapped === 'grade') gradeIndex = index;
    });

    const hasName = nameIndex !== -1 || (firstNameIndex !== -1 || lastNameIndex !== -1);
    if (!hasName || homeroomIndex === -1) {
      showToast(`Missing headers. We need Homeroom and either "Name" or "First Name" / "Last Name" columns. Found headers: [${headerRow.join(', ')}].`);
      setIsProcessing(false);
      return;
    }

    const parsedStudents = [];
    let hasError = false;
    for (let i = 1; i < rawLines.length; i++) {
      const parts = parseCSVLine(rawLines[i], delimiter);
      if (parts.length === 0 || (parts.length === 1 && !parts[0])) continue;

      let name = '';
      if (nameIndex !== -1 && parts[nameIndex]) {
        name = parts[nameIndex].trim();
      } else if (firstNameIndex !== -1 || lastNameIndex !== -1) {
        const first = firstNameIndex !== -1 && parts[firstNameIndex] ? parts[firstNameIndex].trim() : '';
        const last = lastNameIndex !== -1 && parts[lastNameIndex] ? parts[lastNameIndex].trim() : '';
        if (first && last) {
          name = `${first} ${last}`;
        } else {
          name = first || last;
        }
      }

      const homeroom = homeroomIndex !== -1 && parts[homeroomIndex] ? parts[homeroomIndex].trim() : '';
      const grade = gradeIndex !== -1 && parts[gradeIndex] ? parts[gradeIndex].trim() : 'N/A';

      if (!name || !homeroom) {
        showToast(`Line ${i + 1} has missing name or homeroom.`);
        hasError = true;
        break;
      }

      const cleanName = name.trim().replace(/\s+/g, ' ');
      parsedStudents.push({ name: cleanName, homeroom, grade: grade || 'N/A' });
    }

    if (hasError || parsedStudents.length === 0) {
      setIsProcessing(false);
      return;
    }

    try {
      const res = await api.fetch('/api/roster/upload', {
        method: 'POST',
        body: JSON.stringify({ students: parsedStudents })
      });
      setCsvText('');
      const created = res?.createdCount ?? parsedStudents.length;
      const updated = res?.updatedCount ?? 0;
      const moved = res?.movedCount ?? 0;
      if (updated > 0 || moved > 0) {
        showToast(`Roster sync: ${created} new student${created !== 1 ? 's' : ''} added, ${updated} existing updated (${moved} moved to new class/grade). No duplicate accounts created!`);
      } else {
        showToast(`Successfully imported ${created} student${created !== 1 ? 's' : ''}!`);
      }
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (e) {
      console.error(e);
      showToast(e.message || "Error processing CSV.");
    }
    setIsProcessing(false);
  };

  const processCSV = () => {
    if (!csvText.trim()) return;
    processCSVContent(csvText);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target.result;
      processCSVContent(text);
    };
    reader.readAsText(file);
  };

  const teacherTicketCounts = useMemo(() => {
    const counts = {};
    profiles.forEach(p => {
      if (p.email) counts[p.email.toLowerCase()] = 0;
      if (p.name) counts[p.name.toLowerCase()] = 0;
      if (p.id) counts[p.id.toLowerCase()] = 0;
    });
    tickets.forEach(t => {
      const emailKey = (t.teacherEmail || '').toLowerCase();
      const nameKey = (t.teacherName || '').toLowerCase();
      const idKey = (t.teacherId || '').toLowerCase();
      if (emailKey) counts[emailKey] = (counts[emailKey] || 0) + 1;
      if (nameKey && nameKey !== emailKey) counts[nameKey] = (counts[nameKey] || 0) + 1;
      if (idKey && idKey !== emailKey && idKey !== nameKey) counts[idKey] = (counts[idKey] || 0) + 1;
    });
    return counts;
  }, [profiles, tickets]);

  const getProfileTicketCount = (p) => {
    if (!p) return 0;
    const e = (p.email || '').toLowerCase();
    const n = (p.name || '').toLowerCase();
    const i = (p.id || '').toLowerCase();
    return (e && teacherTicketCounts[e]) || (n && teacherTicketCounts[n]) || (i && teacherTicketCounts[i]) || 0;
  };

  const unusedProfiles = useMemo(() =>
    profiles.filter(p => p.name && !p.linkedTo && getProfileTicketCount(p) === 0 && p.id !== effectiveUid && (p.email || '').toLowerCase() !== (profile?.email || '').toLowerCase()),
    [profiles, teacherTicketCounts, effectiveUid, profile]);

  const handleDeleteProfile = async (profileToDelete) => {
    setIsDeletingProfile(true);
    try {
      await deleteDoc(doc(db, 'users', profileToDelete.email || profileToDelete.id));
      showToast(`Deleted profile for ${profileToDelete.name}.`);
      setConfirmDeleteProfile(null);
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (e) {
      console.error("Error deleting profile:", e);
      showToast("Error deleting profile.");
    }
    setIsDeletingProfile(false);
  };

  const clearRoster = async () => {
    setIsClearing(true);
    try {
      await api.fetch('/api/roster/clear', { method: 'POST' });
      showToast(`Cleared ${students.length} students from the roster.`);
      setConfirmClear(false);
      if (window.triggerRefresh) window.triggerRefresh();
    } catch (e) {
      console.error(e);
      showToast("Error clearing roster.");
    }
    setIsClearing(false);
  };

  if (isDisplayMode && selectedClass) {
    return (
      <ClassDisplayMode
        className={isGroupActive ? (activeGroupObj?.name || 'Club Roster') : selectedClass}
        students={studentsInClass}
        balances={balances}
        classGoals={classGoals}
        isSubmitting={isSubmitting}
        handleGiveTicketDirect={handleGiveTicketDirect}
        onClose={() => setIsDisplayMode(false)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Mobile Profile & Role Switch Banner */}
      <div className="sm:hidden flex items-center justify-between bg-white px-4 py-3 rounded-2xl border border-gray-150 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-bold text-navy-950">{profile.name}</span>
          <span className="text-xxs font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-800 text-amber-300">
            {profile.role}
          </span>
        </div>
        {onRoleSwitch && (
          <button
            type="button"
            onClick={onRoleSwitch}
            className="text-xs font-bold text-emerald-800 hover:text-emerald-950 underline flex items-center gap-1 min-h-[36px]"
          >
            <Settings className="w-3.5 h-3.5 text-amber-500" />
            Switch Role
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b pb-4">
        <h1 className="text-3xl font-bold text-gray-900">Admin Controls</h1>
        <div className="flex flex-wrap bg-gray-200 p-1 rounded-lg gap-0.5">
          <button onClick={() => setActiveTab('overview')} className={`px-4 py-2 rounded-md font-medium text-sm transition ${activeTab === 'overview' ? 'bg-white shadow text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}>Overview</button>
          <button onClick={() => setActiveTab('teacherTimeline')} className={`px-4 py-2 rounded-md font-medium text-sm transition flex items-center gap-1.5 ${activeTab === 'teacherTimeline' ? 'bg-white shadow text-emerald-900 font-bold' : 'text-gray-600 hover:text-gray-900'}`}><Calendar className="w-3.5 h-3.5 text-emerald-600" /> Tickets Timeline</button>
          <button onClick={() => setActiveTab('spending')} className={`px-4 py-2 rounded-md font-medium text-sm transition ${activeTab === 'spending' ? 'bg-white shadow text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}>Spending Report</button>
          <button onClick={() => setActiveTab('tickets')} className={`px-4 py-2 rounded-md font-medium text-sm transition ${activeTab === 'tickets' ? 'bg-white shadow text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}>Give Tickets</button>
          <button onClick={() => setActiveTab('merge')} className={`px-4 py-2 rounded-md font-medium text-sm transition ${activeTab === 'merge' ? 'bg-white shadow text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}>Merge Students</button>
          <button onClick={() => setActiveTab('teachers')} className={`px-4 py-2 rounded-md font-medium text-sm transition ${activeTab === 'teachers' ? 'bg-white shadow text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}>Teachers{unusedProfiles.length > 0 && <span className="ml-1.5 bg-red-100 text-red-700 rounded-full px-1.5 py-0.5 text-xs font-bold">{unusedProfiles.length}</span>}</button>
          <button onClick={() => setActiveTab('roster')} className={`px-4 py-2 rounded-md font-medium text-sm transition ${activeTab === 'roster' ? 'bg-white shadow text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}>Roster Sync (CSV)</button>
          <button onClick={() => setActiveTab('gradeGoals')} className={`px-4 py-2 rounded-md font-medium text-sm transition ${activeTab === 'gradeGoals' ? 'bg-white shadow text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}>Grade Goals</button>
          <button type="button" onClick={() => setShowClubsModal(true)} className="px-3.5 py-2 rounded-md font-bold text-sm bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center gap-1.5 cursor-pointer shadow-xs"><Sparkles className="w-3.5 h-3.5 text-amber-300" /> Clubs & Groups ({studentGroups.length})</button>
        </div>
      </div>

      {activeTab === 'tickets' ? (
        <div className="space-y-6">
          {!selectedClass ? (
            <>
              <div className="mb-2">
                <h2 className="text-xl font-bold text-gray-900">Select a Class or Club</h2>
                <p className="text-gray-500 text-sm">Choose a homeroom class or club roster to award tickets or recognize individual students.</p>
              </div>
              <StudentSearch students={students} onSelect={setModalData} />

              {/* Category Toggle Tabs */}
              <div className="flex items-center justify-between flex-wrap gap-3 my-4">
                <div className="flex items-center bg-gray-100 p-1 rounded-xl border border-gray-200 text-xs font-bold shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setTicketsCategory('homerooms')}
                    className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${ticketsCategory === 'homerooms' ? 'bg-white text-navy-950 shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
                  >
                    <Home className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Homerooms ({classes.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTicketsCategory('clubs')}
                    className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${ticketsCategory === 'clubs' ? 'bg-white text-emerald-950 shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Clubs & Groups ({studentGroups.length})</span>
                  </button>
                </div>
                {ticketsCategory === 'clubs' && (
                  <button
                    type="button"
                    onClick={() => setShowClubsModal(true)}
                    className="text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer transition min-h-[36px]"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>+ New Club / Group</span>
                  </button>
                )}
              </div>

              {ticketsCategory === 'clubs' ? (
                studentGroups.length === 0 ? (
                  <div className="bg-white p-8 text-center rounded-2xl border border-gray-200 text-gray-500">
                    <Sparkles className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
                    <h3 className="text-base font-bold text-gray-800">No Clubs or Groups Created Yet</h3>
                    <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
                      Create clubs, choir, safety patrol, or intervention groups that pull students from any homeroom without changing their official classes.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowClubsModal(true)}
                      className="mt-4 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>Create Your First Club</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {studentGroups.map(grp => {
                      const memberCount = grp.studentIds?.length || grp.studentNames?.length || 0;
                      const sponsorsText = Array.isArray(grp.sponsors) && grp.sponsors.length > 0 ? grp.sponsors.join(', ') : 'All Teachers';
                      return (
                        <button
                          key={grp.id}
                          onClick={() => setSelectedClass(`group:${grp.id}`)}
                          className="bg-white p-5 rounded-xl shadow-xs border border-emerald-200 hover:border-emerald-500 hover:shadow-sm transition flex items-center justify-between group text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-3 rounded-xl shadow-2xs group-hover:scale-105 transition flex-shrink-0">
                              <Sparkles className="w-5 h-5 text-amber-200" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-extrabold text-base text-gray-900 truncate">{grp.name}</div>
                              <div className="text-xs text-gray-500 truncate mt-0.5">
                                {memberCount} {memberCount === 1 ? 'student' : 'students'} · <span className="text-emerald-700 font-semibold">{sponsorsText}</span>
                              </div>
                              {grp.description && (
                                <div className="text-xxs text-gray-400 truncate mt-0.5">{grp.description}</div>
                              )}
                            </div>
                          </div>
                          <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-emerald-600 transition flex-shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )
              ) : classes.length === 0 ? (
                <div className="bg-white p-8 text-center rounded-xl border text-gray-500">No classes found. Import a roster first.</div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {classes.map(cls => {
                    const gc = goldenTickets.filter(g => g.className === cls).length;
                    const gs = (goldenSpending || []).filter(s => s.className === cls).reduce((sum, s) => sum + Number(s.amount || 0), 0);
                    const gBal = Math.max(0, gc - gs);
                    return (
                      <button key={cls} onClick={() => setSelectedClass(cls)} className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 hover:border-green-500 transition flex items-center justify-between group cursor-pointer">
                        <div className="flex items-center gap-4">
                          <div className="bg-green-50 p-3 rounded-lg text-green-600 group-hover:bg-green-100"><Users className="w-6 h-6" /></div>
                          <div className="text-left"><div className="font-bold text-lg text-gray-800">{cls}</div><div className="text-sm text-gray-500">{students.filter(s => s.homeroom === cls).length} students</div></div>
                        </div>
                        {gc > 0 && (
                          <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center gap-1 bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-full text-xs font-bold" title={`${gBal} spendable balance, ${gc} lifetime earned`}>
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-600" />
                              <span>{gBal} Golden</span>
                            </div>
                            {gs > 0 && (
                              <span className="text-[10px] text-gray-400 font-semibold">{gc} earned • {gs} spent</span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-2">
                <div className="flex items-center gap-4">
                  <button onClick={() => setSelectedClass(null)} className="p-2 bg-white border rounded-lg hover:bg-gray-50 text-gray-600 cursor-pointer"><ChevronLeft className="w-6 h-6" /></button>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xl font-bold text-gray-900">
                        {isGroupActive ? (activeGroupObj?.name || 'Club Roster') : `${selectedClass}'s Class`}
                      </h2>
                      {isGroupActive && (
                        <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full border border-emerald-200">
                          Club Roster
                        </span>
                      )}
                    </div>
                    <p className="text-gray-500 text-sm">
                      {isGroupActive
                        ? `Multi-homeroom roster · All students remain in their classroom homerooms.${activeGroupObj?.description ? ` — ${activeGroupObj.description}` : ''}`
                        : 'Award the whole class or pick a student.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto justify-end flex-wrap">
                  <div className="flex items-center gap-2 bg-white px-3.5 py-2 rounded-xl border border-gray-200 shadow-2xs">
                    <label htmlFor="admin-sort" className="text-xs font-bold text-gray-500 flex items-center gap-1.5 cursor-pointer">
                      <ArrowUpDown className="w-3.5 h-3.5 text-emerald-600" /> Sort Roster:
                    </label>
                    <select
                      id="admin-sort"
                      value={sortBy}
                      onChange={e => setSortBy(e.target.value)}
                      className="text-xs font-bold text-navy-950 bg-transparent outline-none cursor-pointer"
                    >
                      <option value="lastName">Last Name (A-Z)</option>
                      <option value="firstName">First Name (A-Z)</option>
                      <option value="tickets">Most Tickets Earned</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (classStudentObjects.length === 0) {
                        showToast("No students in this class to print cards for.");
                        return;
                      }
                      onPrintLoginCards(classStudentObjects);
                    }}
                    className="flex items-center gap-2 bg-white hover:bg-gray-50 text-gray-700 font-bold py-2.5 px-4 rounded-xl shadow-sm border border-gray-200 transition text-sm cursor-pointer min-h-[44px]"
                  >
                    <Download className="w-4 h-4 text-gray-500" />
                    <span>Print Login Cards</span>
                  </button>

                  <button
                    onClick={() => setIsDisplayMode(true)}
                    className="bg-brand-600 hover:bg-brand-700 text-white font-bold py-2.5 px-5 rounded-xl transition flex items-center gap-2 shadow-xs text-sm sm:w-auto w-full justify-center min-h-[44px]"
                  >
                    <Tv className="w-4.5 h-4.5" />
                    Class Display Mode
                  </button>
                </div>
              </div>
              {(() => {
                const targetClassName = isGroupActive ? (activeGroupObj?.name || 'Club') : selectedClass;
                const classGoldenEarned = goldenTickets.filter(g => g.className === targetClassName).length;
                const classGoldenSpendingList = (goldenSpending || []).filter(s => s.className === targetClassName);
                const classGoldenSpent = classGoldenSpendingList.reduce((sum, s) => sum + Number(s.amount || 0), 0);
                const classGoldenBalance = Math.max(0, classGoldenEarned - classGoldenSpent);

                return (
                  <>
                    <div className="bg-gradient-to-r from-yellow-400 via-amber-500 to-amber-600 p-5 rounded-2xl shadow-sm mb-4 text-white flex flex-col md:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center flex-shrink-0 border border-white/25 shadow-xs">
                          <Star className="w-7 h-7 text-yellow-100 fill-yellow-200" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-lg font-black tracking-tight">Golden Tickets</h3>
                            <span className="bg-white/20 backdrop-blur-xs px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider border border-white/30 text-white">
                              {classGoldenBalance} Spendable
                            </span>
                          </div>
                          <p className="text-yellow-100 text-xs mt-0.5 font-medium">
                            Reward the group or redeem tickets for celebrations!{' '}
                            <span className="font-bold text-white">({classGoldenEarned} earned • {classGoldenSpent} spent)</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 w-full md:w-auto justify-end flex-wrap">
                        <button
                          onClick={() => handleGoldenTicket(selectedClass)}
                          className="bg-white/15 hover:bg-white/25 text-white border border-white/30 px-4 py-2.5 rounded-xl font-bold text-xs shadow-xs hover:shadow-sm transition flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                        >
                          <Star className="w-4 h-4 fill-white" />
                          <span>Award Golden Ticket</span>
                        </button>
                        <button
                          onClick={() => setSpendGoldenData({ className: targetClassName, spendable: classGoldenBalance })}
                          disabled={classGoldenBalance < 1}
                          title={classGoldenBalance < 1 ? 'No golden tickets available to spend' : `Redeem golden tickets for ${targetClassName}`}
                          className="bg-white text-amber-900 hover:bg-amber-50 px-5 py-2.5 rounded-xl font-black text-xs shadow-md hover:shadow-lg transition flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer min-h-[40px]"
                        >
                          <ShoppingBag className="w-4 h-4 text-amber-700" />
                          <span>Spend Golden Tickets</span>
                        </button>
                      </div>
                    </div>

                    {(classGoldenEarned > 0 || classGoldenSpent > 0) && (
                      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden mb-4">
                        <div className="px-5 py-3 border-b bg-amber-50/70 flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <Star className="w-4 h-4 fill-amber-400 text-amber-600" />
                            <h3 className="font-bold text-amber-950 text-sm">Golden Tickets for {targetClassName}</h3>
                          </div>
                          <div className="flex items-center gap-1 bg-white border border-amber-200 p-0.5 rounded-xl text-xs font-bold shadow-2xs">
                            <button
                              type="button"
                              onClick={() => setActiveGoldenView('earned')}
                              className={`px-3 py-1 rounded-lg transition cursor-pointer ${activeGoldenView === 'earned' ? 'bg-amber-500 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                              Awarded ({classGoldenEarned})
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveGoldenView('spent')}
                              className={`px-3 py-1 rounded-lg transition cursor-pointer ${activeGoldenView === 'spent' ? 'bg-amber-500 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                              Spent Redemptions ({classGoldenSpent})
                            </button>
                          </div>
                        </div>

                        {activeGoldenView === 'earned' ? (
                          <div className="divide-y divide-gray-100 max-h-64 overflow-y-auto">
                            {classGoldenEarned === 0 ? (
                              <div className="p-4 text-center text-xs text-gray-400 italic">No golden tickets awarded to this group yet.</div>
                            ) : (
                              [...goldenTickets].filter(g => g.className === targetClassName).sort((a, b) => {
                                const aTime = a.timestamp?.toMillis ? a.timestamp.toMillis() : (a.timestamp ? new Date(a.timestamp).getTime() : 0);
                                const bTime = b.timestamp?.toMillis ? b.timestamp.toMillis() : (b.timestamp ? new Date(b.timestamp).getTime() : 0);
                                return bTime - aTime;
                              }).map(g => {
                                const d = g.timestamp ? (g.timestamp.toDate ? g.timestamp.toDate() : new Date(g.timestamp)) : null;
                                const dateText = d && !isNaN(d.getTime()) ? d.toLocaleDateString() : 'Now';
                                return (
                                  <div key={g.id} className="flex items-center justify-between px-5 py-2.5 hover:bg-gray-50 transition">
                                    <div className="flex items-center gap-3">
                                      <span className="w-2 h-2 rounded-full bg-yellow-400 flex-shrink-0" />
                                      <span className="font-medium text-gray-800 text-sm">Awarded by {g.teacherName}</span>
                                      <span className="text-xs text-gray-400 flex-shrink-0">{dateText}</span>
                                    </div>
                                    <button onClick={() => handleRemoveGoldenTicket(g.id, g.className)} className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition flex-shrink-0 ml-2 cursor-pointer" title="Remove golden ticket">
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        ) : (
                          <div className="divide-y divide-gray-100 max-h-64 overflow-y-auto">
                            {classGoldenSpendingList.length === 0 ? (
                              <div className="p-4 text-center text-xs text-gray-400 italic">No golden ticket redemptions recorded for this group yet.</div>
                            ) : (
                              classGoldenSpendingList.map(s => {
                                const d = s.timestamp ? new Date(s.timestamp) : null;
                                const dateText = d && !isNaN(d.getTime()) ? d.toLocaleDateString() : 'Recent';
                                return (
                                  <div key={s.id} className="flex items-center justify-between px-5 py-2.5 hover:bg-gray-50 transition">
                                    <div className="flex items-center gap-3">
                                      <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" />
                                      <div>
                                        <div className="font-bold text-gray-900 text-sm flex items-center gap-2">
                                          <span>{s.item}</span>
                                          <span className="px-2 py-0.5 rounded-full text-xxs font-black bg-amber-100 text-amber-900 border border-amber-300">
                                            -{s.amount} Golden
                                          </span>
                                        </div>
                                        <div className="text-xs text-gray-500">
                                          Facilitated by {s.teacherName || 'Admin'} • {dateText}
                                        </div>
                                      </div>
                                    </div>
                                    <button
                                      onClick={() => handleRemoveGoldenSpend(s.id, s.className)}
                                      className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition flex-shrink-0 ml-2 cursor-pointer"
                                      title="Refund / remove redemption"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
              <div className="bg-gradient-to-r from-green-500 to-green-600 p-5 rounded-2xl shadow-sm mb-4 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold">{isGroupActive ? 'Club-Wide Recognition' : 'Class-Wide Recognition'}</h3>
                  <p className="text-green-100 text-sm">Award a regular ticket to the entire {isGroupActive ? 'club roster' : 'class'}.</p>
                </div>
                <button onClick={() => setModalData({ recipient: `${isGroupActive ? (activeGroupObj?.name || 'Club') : selectedClass} (Whole Class)`, type: 'class' })} className="bg-white text-green-700 px-6 py-3 rounded-xl font-bold shadow-sm hover:shadow-md transition w-full sm:w-auto cursor-pointer">
                  Award Whole {isGroupActive ? 'Club' : 'Class'}
                </button>
              </div>
              <h3 className="text-lg font-bold text-gray-800 mb-4 border-b pb-2">Individual Students</h3>
              {studentsInClass.length === 0 ? (
                <p className="text-gray-500 italic">No students found in this roster.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                  {studentsInClass.map(student => (
                    <StudentTicketCard key={student} student={student}
                      onGiveTicket={handleGiveTicketDirect} onGiveBonusTickets={handleGiveBonusTickets} bonusLabel="🏆 Roadrunner of Month (+5)" isSubmitting={isSubmitting} submittingFor={submittingFor}
                      balances={balances} onSpend={(s, spendable) => setSpendData({ student: s, spendable })}
                      students={students} onEditStudent={onEditStudent} isAbsent={absentStudents.has(student)}
                      onToggleAbsent={() => onToggleAbsent(student)} tickets={tickets} teacherEmail={profile.email}
                      showHomeroomBadge={isGroupActive} />
                  ))}
                </div>
              )}
            </>
          )}
          {modalData && (
            <GiveTicketModal
              data={modalData}
              onClose={() => setModalData(null)}
              onSelect={handleGiveTicket}
              onQuickBonus={() => {
                const target = modalData.recipient;
                setModalData(null);
                handleGiveBonusTickets(target);
              }}
              quickBonusLabel="🏆 Roadrunner of Month (+5 Responsible)"
              isSubmitting={isSubmitting}
            />
          )}
        </div>
      ) : activeTab === 'overview' ? (
        <>
          {/* Summary stat cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-150 flex items-center gap-4">
              <div className="p-3 bg-green-100 rounded-2xl text-green-700"><Award className="w-7 h-7" /></div>
              <div><div className="text-xs text-gray-500 font-medium">Total Tickets</div><div className="text-2xl font-black text-navy-950">{tickets.length}</div></div>
            </div>
            {(() => {
              const totalGoldenSpent = (goldenSpending || []).reduce((sum, s) => sum + Number(s.amount || 0), 0);
              const totalGoldenBalance = Math.max(0, goldenTickets.length - totalGoldenSpent);
              return (
                <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-150 flex items-center gap-4">
                  <div className="p-3 bg-amber-100 rounded-2xl text-amber-700"><Star className="w-7 h-7 fill-amber-400" /></div>
                  <div>
                    <div className="text-xs text-gray-500 font-medium">Golden Tickets (Spendable)</div>
                    <div className="text-2xl font-black text-navy-950">
                      {totalGoldenBalance}
                      <span className="text-xs font-semibold text-gray-400 ml-1.5">/ {goldenTickets.length} earned</span>
                    </div>
                  </div>
                </div>
              );
            })()}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-150 flex items-center gap-4">
              <div className="p-3 bg-blue-100 rounded-2xl text-blue-700"><Users className="w-7 h-7" /></div>
              <div><div className="text-xs text-gray-500 font-medium">Active Teachers</div><div className="text-2xl font-black text-navy-950">{new Set(tickets.map(t => (t.teacherEmail || t.teacherName || t.teacherId || '').toLowerCase()).filter(Boolean)).size}</div></div>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-150 flex items-center gap-4">
              <div className="p-3 bg-purple-100 rounded-2xl text-purple-700"><PieChart className="w-7 h-7" /></div>
              <div><div className="text-xs text-gray-500 font-medium">Students in Roster</div><div className="text-2xl font-black text-navy-950">{students.length}</div></div>
            </div>
          </div>

          {/* --- SPENDABLE GOLDEN TICKETS BY GRADE LEVEL --- */}
          {(() => {
            const totalGradeSpendable = goldenByGrade.reduce((sum, g) => sum + g.spendable, 0);
            const maxGradeSpendable = Math.max(1, ...goldenByGrade.map(g => g.spendable));
            return (
              <div className="bg-gradient-to-br from-amber-50 via-yellow-50/70 to-white rounded-3xl p-6 shadow-sm border border-amber-200 space-y-4 mt-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-200/70 pb-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-amber-100 rounded-2xl border border-amber-300 text-amber-700">
                      <Star className="w-6 h-6 fill-amber-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-lg font-black font-display tracking-tight text-amber-950">Spendable Golden Tickets by Grade Level</h2>
                        <span className="bg-amber-200/80 text-amber-950 border border-amber-300 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                          {totalGradeSpendable} Total Spendable
                        </span>
                      </div>
                      <p className="text-xs text-amber-800/80 mt-0.5">
                        Total spendable golden tickets available across all homerooms in each grade level
                      </p>
                    </div>
                  </div>
                </div>

                {goldenByGrade.length === 0 ? (
                  <p className="text-xs text-amber-700 italic text-center py-4">No grade level golden ticket data yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {goldenByGrade.map(g => (
                      <div key={g.grade} className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-2xs flex flex-col justify-between gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-extrabold text-navy-950">{g.grade}</div>
                            <div className="text-[11px] text-gray-500">{g.classCount} {g.classCount === 1 ? 'class' : 'classes'}</div>
                          </div>
                          <div className="text-right">
                            <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 border border-amber-300 text-sm font-black px-2.5 py-1 rounded-xl">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-600" />
                              {g.spendable}
                            </span>
                          </div>
                        </div>
                        <div className="h-2 bg-amber-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-amber-400 to-yellow-500 rounded-full transition-all duration-500"
                            style={{ width: `${(g.spendable / maxGradeSpendable) * 100}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-gray-500 font-medium">
                          <span>{g.earned} earned</span>
                          <span>{g.spent} spent</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* --- AVERAGE SPENDABLE TICKETS SECTION (NEAR TOP) --- */}
          <div className="bg-gradient-to-br from-emerald-900 via-teal-900 to-slate-900 text-white rounded-3xl p-6 shadow-xl border border-emerald-500/30 space-y-5 mt-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-emerald-700/50 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-emerald-500/20 rounded-2xl border border-emerald-400/30 text-emerald-300">
                  <Ticket className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-black font-display tracking-tight text-white">Average Spendable Tickets</h2>
                    <span className="bg-emerald-500/30 text-emerald-200 border border-emerald-400/40 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                      Live Balance Metrics
                    </span>
                  </div>
                  <p className="text-xs text-emerald-200/80 mt-0.5">
                    Live average spendable wallet balances per student across the school, by grade level, and by classroom
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowSpendableModal(true)}
                className="flex items-center justify-center gap-2 bg-emerald-400 hover:bg-emerald-300 text-emerald-950 font-black px-4 py-2.5 rounded-xl text-xs transition shadow-md cursor-pointer flex-shrink-0"
              >
                <BarChart3 className="w-4 h-4" />
                <span>View Detailed Modal & Export</span>
              </button>
            </div>

            {/* 3 KPI Spotlight Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white/10 backdrop-blur-xs p-4 rounded-2xl border border-white/10">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-1">🏫 School-Wide Average</div>
                <div className="text-3xl font-black text-white">{spendableStats.schoolAvg.toFixed(1)} <span className="text-sm font-normal text-emerald-200">tickets/student</span></div>
                <div className="text-xs text-emerald-200/70 mt-1">{spendableStats.totalSpendable} spendable tickets · {spendableStats.totalStudents} students</div>
              </div>
              <div className="bg-white/10 backdrop-blur-xs p-4 rounded-2xl border border-white/10">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-1">🏅 Top Grade Level Average</div>
                <div className="text-3xl font-black text-white">{spendableStats.topGrade.avgSpendable.toFixed(1)} <span className="text-sm font-normal text-amber-200">tickets/student</span></div>
                <div className="text-xs text-amber-200/70 mt-1">{spendableStats.topGrade.grade} ({spendableStats.topGrade.studentCount} students)</div>
              </div>
              <div className="bg-white/10 backdrop-blur-xs p-4 rounded-2xl border border-white/10">
                <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300 mb-1">🏆 Top Classroom Average</div>
                <div className="text-3xl font-black text-white">{spendableStats.topClass.avgSpendable.toFixed(1)} <span className="text-sm font-normal text-teal-200">tickets/student</span></div>
                <div className="text-xs text-teal-200/70 mt-1">{spendableStats.topClass.homeroom} ({spendableStats.topClass.studentCount} students)</div>
              </div>
            </div>

            {/* Comparison Cards Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
              {/* Grade Level Averages Card */}
              <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Grade Level Averages
                  </h4>
                  <span className="text-[11px] text-gray-400">{spendableStats.grades.length} grades</span>
                </div>
                <div className="space-y-2">
                  {spendableStats.grades.map(g => {
                    const maxGradeAvg = Math.max(1, ...spendableStats.grades.map(x => x.avgSpendable));
                    return (
                      <div key={g.grade} className="flex items-center gap-3 bg-white/5 p-2.5 rounded-xl">
                        <span className="text-xs font-bold text-white w-28 truncate">{g.grade}</span>
                        <div className="flex-1 min-w-0">
                          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-emerald-400 to-teal-300 rounded-full transition-all duration-500" style={{ width: `${(g.avgSpendable / maxGradeAvg) * 100}%` }} />
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-black px-2 py-0.5 rounded-md">
                            {g.avgSpendable.toFixed(1)} avg
                          </span>
                          <span className="text-[10px] text-gray-400 block mt-0.5">{g.studentCount} students</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Classroom Averages Card with search & data limit */}
              <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="text-xs font-black uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Classroom Averages
                  </h4>
                  <div className="flex items-center gap-2">
                    <div className="flex bg-white/10 p-0.5 rounded-lg text-[10px] font-bold">
                      {['5', '10', 'all'].map(lim => (
                        <button
                          key={lim}
                          onClick={() => setOverviewSpendableLimit(lim)}
                          className={`px-2 py-0.5 rounded-md transition cursor-pointer ${overviewSpendableLimit === lim ? 'bg-teal-400 text-teal-950 font-black' : 'text-gray-300 hover:text-white'}`}
                        >
                          {lim === 'all' ? 'All' : `Top ${lim}`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  {spendableStats.classrooms.slice(0, overviewSpendableLimit === 'all' ? spendableStats.classrooms.length : Number(overviewSpendableLimit)).map(c => {
                    const maxClassAvg = Math.max(1, ...spendableStats.classrooms.map(x => x.avgSpendable));
                    return (
                      <div key={c.homeroom} className="flex items-center gap-3 bg-white/5 p-2.5 rounded-xl">
                        <div className="w-32 truncate">
                          <span className="text-xs font-bold text-white block truncate">{c.homeroom}</span>
                          <span className="text-[10px] text-gray-400 block truncate">{c.grades}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-teal-400 to-amber-300 rounded-full transition-all duration-500" style={{ width: `${(c.avgSpendable / maxClassAvg) * 100}%` }} />
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <span className="bg-teal-500/20 text-teal-300 border border-teal-500/30 text-xs font-black px-2 py-0.5 rounded-md">
                            {c.avgSpendable.toFixed(1)} avg
                          </span>
                          <span className="text-[10px] text-gray-400 block mt-0.5">{c.studentCount} students</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* --- TICKET SPENDING REPORT & EXPORT SECTION --- */}
          <div className="bg-gradient-to-br from-slate-900 via-emerald-950 to-teal-950 text-white rounded-3xl p-6 shadow-xl border border-emerald-500/30 space-y-4 mt-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-emerald-700/50 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-emerald-500/20 rounded-2xl border border-emerald-400/30 text-emerald-300">
                  <ShoppingBag className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-black font-display tracking-tight text-white">PBIS Ticket Spending Report</h2>
                    <span className="bg-emerald-500/30 text-emerald-200 border border-emerald-400/40 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                      School, Grade & Teacher
                    </span>
                  </div>
                  <p className="text-xs text-emerald-200/80 mt-0.5">
                    Audit and export points spent on rewards across the entire school, broken down by grade levels and teachers.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setActiveTab('spending')}
                  className="flex items-center justify-center gap-2 bg-emerald-400 hover:bg-emerald-300 text-emerald-950 font-black px-4 py-2.5 rounded-xl text-xs transition shadow-md cursor-pointer flex-shrink-0"
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>View Detailed Report</span>
                </button>
                <button
                  onClick={() => setShowSpendingModal(true)}
                  className="flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white font-bold px-3.5 py-2.5 rounded-xl text-xs transition border border-white/20 cursor-pointer flex-shrink-0"
                >
                  <Download className="w-4 h-4 text-emerald-300" />
                  <span>Quick Export (CSV)</span>
                </button>
              </div>
            </div>

            {/* Quick KPI stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white/10 backdrop-blur-xs p-4 rounded-2xl border border-white/10">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-1">🎟️ Total Tickets Redeemed</div>
                <div className="text-3xl font-black text-white">{spending.reduce((acc, s) => acc + Number(s.amount || 0), 0)} <span className="text-sm font-normal text-emerald-200">tickets</span></div>
                <div className="text-xs text-emerald-200/70 mt-1">Across {spending.length} store redemptions</div>
              </div>
              <div className="bg-white/10 backdrop-blur-xs p-4 rounded-2xl border border-white/10">
                <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300 mb-1">🎒 Active Spenders</div>
                <div className="text-3xl font-black text-white">{new Set(spending.map(s => (s.recipient || '').toLowerCase()).filter(Boolean)).size} <span className="text-sm font-normal text-teal-200">students</span></div>
                <div className="text-xs text-teal-200/70 mt-1">
                  {students.length > 0 ? `${((new Set(spending.map(s => (s.recipient || '').toLowerCase()).filter(Boolean)).size / students.length) * 100).toFixed(0)}% participation rate` : 'No roster'}
                </div>
              </div>
              <div className="bg-white/10 backdrop-blur-xs p-4 rounded-2xl border border-white/10">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-1">🏷️ Top Reward Purchased</div>
                <div className="text-xl font-black text-white truncate" title={(() => {
                  const m = {};
                  spending.forEach(s => { m[s.item || 'Reward'] = (m[s.item || 'Reward'] || 0) + Number(s.amount || 0); });
                  const top = Object.entries(m).sort((a, b) => b[1] - a[1])[0];
                  return top ? `${top[0]} (${top[1]} tickets)` : 'None';
                })()}>
                  {(() => {
                    const m = {};
                    spending.forEach(s => { m[s.item || 'Reward'] = (m[s.item || 'Reward'] || 0) + Number(s.amount || 0); });
                    const top = Object.entries(m).sort((a, b) => b[1] - a[1])[0];
                    return top ? top[0] : 'None';
                  })()}
                </div>
                <div className="text-xs text-amber-200/70 mt-1">Most redeemed in school store</div>
              </div>
            </div>
          </div>

          {/* Charts row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
            {/* Ticket Type Breakdown */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-150">
              <h3 className="font-black text-gray-800 text-sm mb-4 flex items-center gap-2"><BarChart3 className="w-4 h-4 text-gray-400" /> Ticket Type Breakdown</h3>
              {tickets.length === 0 ? <p className="text-gray-400 text-sm">No tickets yet.</p> : (
                <>
                  <div className="flex rounded-full overflow-hidden h-8 bg-gray-100 mb-4">
                    {reasons.Respectful > 0 && <div className="bg-blue-500 transition-all duration-500 flex items-center justify-center text-white text-xs font-bold" style={{ width: `${(reasons.Respectful / tickets.length) * 100}%` }}>{reasons.Respectful}</div>}
                    {reasons.Responsible > 0 && <div className="bg-amber-500 transition-all duration-500 flex items-center justify-center text-white text-xs font-bold" style={{ width: `${(reasons.Responsible / tickets.length) * 100}%` }}>{reasons.Responsible}</div>}
                    {reasons.Determined > 0 && <div className="bg-purple-500 transition-all duration-500 flex items-center justify-center text-white text-xs font-bold" style={{ width: `${(reasons.Determined / tickets.length) * 100}%` }}>{reasons.Determined}</div>}
                  </div>
                  <div className="flex justify-between text-xs font-semibold">
                    <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-blue-500" /><span className="text-gray-600">Respectful</span><span className="text-gray-900">{reasons.Respectful} ({tickets.length > 0 ? Math.round(reasons.Respectful / tickets.length * 100) : 0}%)</span></div>
                    <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-amber-500" /><span className="text-gray-600">Responsible</span><span className="text-gray-900">{reasons.Responsible} ({tickets.length > 0 ? Math.round(reasons.Responsible / tickets.length * 100) : 0}%)</span></div>
                    <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-purple-500" /><span className="text-gray-600">Determined</span><span className="text-gray-900">{reasons.Determined} ({tickets.length > 0 ? Math.round(reasons.Determined / tickets.length * 100) : 0}%)</span></div>
                  </div>
                </>
              )}
            </div>

            {/* Top Students (with filters & data limit) */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-150 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-black text-gray-800 text-sm flex items-center gap-2">
                  <Crown className="w-4 h-4 text-yellow-500" /> Top Students (Tickets)
                </h3>
                <button
                  onClick={() => setShowTopStudentsModal(true)}
                  className="text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer"
                >
                  <Crown className="w-3 h-3" />
                  <span>Full Leaderboard</span>
                </button>
              </div>

              {/* Controls bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <div className="relative">
                  <Search className="w-3 h-3 text-gray-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="Search student..."
                    value={topStudentSearch}
                    onChange={e => setTopStudentSearch(e.target.value)}
                    className="w-full pl-7 pr-2 py-1 border border-gray-300 rounded-lg text-[11px] outline-none"
                  />
                </div>
                <div>
                  <select
                    value={topStudentGradeFilter}
                    onChange={e => setTopStudentGradeFilter(e.target.value)}
                    className="w-full p-1 border border-gray-300 rounded-lg text-[11px] outline-none bg-white font-medium"
                  >
                    <option value="all">All Grades</option>
                    {[...new Set(students.map(s => s.grade).filter(Boolean))].sort().map(g => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-end gap-1 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-lg text-[10px] font-bold">
                  <span className="text-gray-400">Show:</span>
                  {['5', '10', '25', '50', 'all'].map(lim => (
                    <button
                      key={lim}
                      onClick={() => setTopStudentLimit(lim)}
                      className={`px-1.5 py-0.5 rounded transition cursor-pointer ${topStudentLimit === lim ? 'bg-amber-500 text-white font-black' : 'text-gray-600 hover:bg-slate-200'}`}
                    >
                      {lim === 'all' ? 'All' : lim}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const studentCounts = {};
                tickets.filter(t => t.recipientType === 'student').forEach(t => { studentCounts[t.recipient] = (studentCounts[t.recipient] || 0) + 1; });

                let list = Object.entries(studentCounts).map(([name, count]) => {
                  const sObj = students.find(s => s.name === name) || {};
                  return { name, count, grade: sObj.grade, homeroom: sObj.homeroom };
                });

                if (topStudentSearch.trim()) {
                  const q = topStudentSearch.trim().toLowerCase();
                  list = list.filter(s => s.name.toLowerCase().includes(q) || (s.homeroom || '').toLowerCase().includes(q));
                }
                if (topStudentGradeFilter !== 'all') {
                  list = list.filter(s => s.grade === topStudentGradeFilter);
                }

                list.sort((a, b) => b.count - a.count);
                const limited = topStudentLimit === 'all' ? list : list.slice(0, Number(topStudentLimit));
                const maxCount = Math.max(1, ...(limited[0]?.count ? [limited[0].count] : [1]));

                if (limited.length === 0) return <p className="text-gray-400 text-xs py-4 text-center">No student tickets found.</p>;
                return (
                  <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                    {limited.map((item, i) => (
                      <div key={item.name} className="flex items-center gap-3">
                        <span className={`w-6 text-xs font-bold text-right ${i < 3 ? 'text-yellow-600' : 'text-gray-400'}`}>{i + 1}.</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5">
                            <span className="text-xs font-bold text-gray-800 truncate">{item.name} <span className="text-[10px] text-gray-400 font-normal">({item.homeroom || '—'})</span></span>
                            <span className="text-xs font-black text-green-700 ml-2">{item.count}</span>
                          </div>
                          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full transition-all duration-500 ${i === 0 ? 'bg-yellow-400' : i === 1 ? 'bg-gray-400' : i === 2 ? 'bg-amber-600' : 'bg-green-400'}`} style={{ width: `${(item.count / maxCount) * 100}%` }} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* Tickets by Teacher (with search & data limit) */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-150 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-black text-gray-800 text-sm flex items-center gap-2"><TrendingUp className="w-4 h-4 text-green-500" /> Tickets by Teacher</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('teacherTimeline')}
                    className="text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 rounded-lg transition flex items-center gap-1 cursor-pointer"
                  >
                    <Calendar className="w-3 h-3 text-emerald-600" />
                    <span>Timeline & Export</span>
                  </button>
                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-lg text-[10px] font-bold">
                    <span className="text-gray-400">Show:</span>
                    {['5', '10', '25', 'all'].map(lim => (
                      <button
                        key={lim}
                        onClick={() => setTeacherLimit(lim)}
                        className={`px-1.5 py-0.5 rounded transition cursor-pointer ${teacherLimit === lim ? 'bg-green-600 text-white font-black' : 'text-gray-600 hover:bg-slate-200'}`}
                      >
                        {lim === 'all' ? 'All' : lim}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div className="relative">
                  <Search className="w-3 h-3 text-gray-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="Search teacher..."
                    value={teacherSearch}
                    onChange={e => setTeacherSearch(e.target.value)}
                    className="w-full pl-7 pr-2 py-1 border border-gray-300 rounded-lg text-[11px] outline-none"
                  />
                </div>
                <div>
                  <select
                    value={teacherSort}
                    onChange={e => setTeacherSort(e.target.value)}
                    className="w-full p-1 border border-gray-300 rounded-lg text-[11px] outline-none bg-white font-medium"
                  >
                    <option value="tickets">Sort: Most Tickets Awarded</option>
                    <option value="name">Sort: Alphabetical (A-Z)</option>
                  </select>
                </div>
              </div>

              {(() => {
                const teacherCounts = {};
                tickets.forEach(t => { teacherCounts[t.teacherName] = (teacherCounts[t.teacherName] || 0) + 1; });
                let list = Object.entries(teacherCounts).map(([name, count]) => ({ name, count }));

                if (teacherSearch.trim()) {
                  const q = teacherSearch.trim().toLowerCase();
                  list = list.filter(t => t.name.toLowerCase().includes(q));
                }

                if (teacherSort === 'tickets') {
                  list.sort((a, b) => b.count - a.count);
                } else {
                  list.sort((a, b) => a.name.localeCompare(b.name));
                }

                const limited = teacherLimit === 'all' ? list : list.slice(0, Number(teacherLimit));
                const maxCount = Math.max(1, ...(limited[0]?.count ? [limited[0].count] : [1]));

                if (limited.length === 0) return <p className="text-gray-400 text-xs py-4 text-center">No teacher tickets yet.</p>;
                return (
                  <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                    {limited.map(({ name, count }) => (
                      <div key={name} className="flex items-center gap-3 group">
                        <div className="w-7 h-7 rounded-full bg-green-100 text-green-700 flex items-center justify-center text-xs font-bold flex-shrink-0">{name.charAt(0).toUpperCase()}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5">
                            <span className="text-xs font-bold text-gray-800 truncate">{name}</span>
                            <div className="flex items-center gap-2">
                              {onOpenTeacherTimeline && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTeacherTimeline(name)}
                                  className="text-[10px] font-bold text-emerald-700 hover:text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded transition cursor-pointer"
                                  title={`View & export ${name}'s tickets by timeline`}
                                >
                                  Timeline
                                </button>
                              )}
                              <span className="text-xs font-black text-green-700">{count}</span>
                            </div>
                          </div>
                          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full rounded-full bg-green-500 transition-all duration-500" style={{ width: `${(count / maxCount) * 100}%` }} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* Tickets by Class (with search & data limit) */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-150 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-black text-gray-800 text-sm flex items-center gap-2"><Users className="w-4 h-4 text-blue-500" /> Tickets by Homeroom Class</h3>
                <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-lg text-[10px] font-bold">
                  <span className="text-gray-400">Show:</span>
                  {['5', '10', '25', 'all'].map(lim => (
                    <button
                      key={lim}
                      onClick={() => setClassLimit(lim)}
                      className={`px-1.5 py-0.5 rounded transition cursor-pointer ${classLimit === lim ? 'bg-blue-600 text-white font-black' : 'text-gray-600 hover:bg-slate-200'}`}
                    >
                      {lim === 'all' ? 'All' : lim}
                    </button>
                  ))}
                </div>
              </div>

              {/* Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div className="relative">
                  <Search className="w-3 h-3 text-gray-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="Search classroom..."
                    value={classSearch}
                    onChange={e => setClassSearch(e.target.value)}
                    className="w-full pl-7 pr-2 py-1 border border-gray-300 rounded-lg text-[11px] outline-none"
                  />
                </div>
                <div>
                  <select
                    value={classGradeFilter}
                    onChange={e => setClassGradeFilter(e.target.value)}
                    className="w-full p-1 border border-gray-300 rounded-lg text-[11px] outline-none bg-white font-medium"
                  >
                    <option value="all">All Grades</option>
                    {[...new Set(students.map(s => s.grade).filter(Boolean))].sort().map(g => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
              </div>

              {(() => {
                const studentHomeroom = {};
                const studentGrade = {};
                students.forEach(s => {
                  studentHomeroom[s.name] = s.homeroom;
                  studentGrade[s.name] = s.grade;
                });
                const classCounts = {};
                const classGrades = {};
                tickets.filter(t => t.recipientType === 'student').forEach(t => {
                  const hr = studentHomeroom[t.recipient] || 'Unknown';
                  const gr = studentGrade[t.recipient] || '';
                  classCounts[hr] = (classCounts[hr] || 0) + 1;
                  if (gr && !classGrades[hr]) classGrades[hr] = gr;
                });

                let list = Object.entries(classCounts).map(([name, count]) => ({
                  name,
                  count,
                  grade: classGrades[name] || ''
                }));

                if (classSearch.trim()) {
                  const q = classSearch.trim().toLowerCase();
                  list = list.filter(c => c.name.toLowerCase().includes(q));
                }
                if (classGradeFilter !== 'all') {
                  list = list.filter(c => c.grade === classGradeFilter);
                }

                list.sort((a, b) => b.count - a.count);
                const limited = classLimit === 'all' ? list : list.slice(0, Number(classLimit));
                const maxCount = Math.max(1, ...(limited[0]?.count ? [limited[0].count] : [1]));

                if (limited.length === 0) return <p className="text-gray-400 text-xs py-4 text-center">No classroom tickets yet.</p>;
                return (
                  <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                    {limited.map(({ name, count, grade }) => (
                      <div key={name} className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold flex-shrink-0">{name.charAt(0).toUpperCase()}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5">
                            <span className="text-xs font-bold text-gray-800 truncate">{name} {grade && <span className="text-[10px] text-gray-400 font-normal">({grade})</span>}</span>
                            <span className="text-xs font-black text-blue-700 ml-2">{count}</span>
                          </div>
                          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full rounded-full bg-blue-500 transition-all duration-500" style={{ width: `${(count / maxCount) * 100}%` }} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* All Activity table (with search, reason filter, and rows per page) */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-150 mt-6 overflow-hidden">
            <div className="px-6 py-4 border-b bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-gray-800 text-sm">All Ticket Activity</h3>
                <span className="text-xs text-gray-500">{tickets.length + goldenTickets.length + (goldenSpending || []).length} total entries recorded</span>
              </div>

              {/* Activity Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3 h-3 text-gray-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="Filter teacher or recipient..."
                    value={activitySearch}
                    onChange={e => { setActivitySearch(e.target.value); setActivityPage(0); }}
                    className="pl-7 pr-2 py-1 border border-gray-300 rounded-lg text-xs outline-none focus:ring-emerald-500"
                  />
                </div>

                <select
                  value={activityTypeFilter}
                  onChange={e => { setActivityTypeFilter(e.target.value); setActivityPage(0); }}
                  className="p-1 border border-gray-300 rounded-lg text-xs outline-none bg-white font-medium"
                >
                  <option value="all">All Types / Reasons</option>
                  <option value="Respectful">Respectful</option>
                  <option value="Responsible">Responsible</option>
                  <option value="Determined">Determined</option>
                  <option value="golden">Golden Tickets Awarded</option>
                  <option value="golden_spend">Class Golden Redemptions</option>
                </select>

                <div className="flex items-center gap-1 bg-white border border-gray-200 px-2 py-0.5 rounded-lg text-xs font-bold">
                  <span className="text-gray-400">Rows:</span>
                  {[10, 25, 50, 100, 'all'].map(lim => (
                    <button
                      key={lim}
                      onClick={() => { setActivityLimit(lim === 'all' ? 999999 : Number(lim)); setActivityPage(0); }}
                      className={`px-1.5 py-0.5 rounded transition cursor-pointer ${(activityLimit === lim || (lim === 'all' && activityLimit >= 999999)) ? 'bg-navy-950 text-white font-black' : 'text-gray-600 hover:bg-gray-100'}`}
                    >
                      {lim === 'all' ? 'All' : lim}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              {(() => {
                let allActivity = [
                  ...tickets.map(t => ({ ...t, _type: 'ticket' })),
                  ...goldenTickets.map(g => ({ ...g, _type: 'golden' })),
                  ...(goldenSpending || []).map(s => ({
                    ...s,
                    _type: 'golden_spend',
                    reason: `Redeemed: ${s.item || 'Class Reward'}`,
                    className: s.className,
                    teacherName: s.teacherName || 'Admin'
                  }))
                ].sort((a, b) => {
                  const aTime = a.timestamp?.toMillis ? a.timestamp.toMillis() : (a.timestamp ? new Date(a.timestamp).getTime() : 0);
                  const bTime = b.timestamp?.toMillis ? b.timestamp.toMillis() : (b.timestamp ? new Date(b.timestamp).getTime() : 0);
                  return bTime - aTime;
                });

                if (activitySearch.trim()) {
                  const q = activitySearch.trim().toLowerCase();
                  allActivity = allActivity.filter(t => {
                    const recipient = (t.recipient || t.className || '').toLowerCase();
                    const teacher = (t.teacherName || '').toLowerCase();
                    return recipient.includes(q) || teacher.includes(q);
                  });
                }

                if (activityTypeFilter !== 'all') {
                  if (activityTypeFilter === 'golden') {
                    allActivity = allActivity.filter(t => t._type === 'golden');
                  } else if (activityTypeFilter === 'golden_spend') {
                    allActivity = allActivity.filter(t => t._type === 'golden_spend');
                  } else {
                    allActivity = allActivity.filter(t => t.reason === activityTypeFilter);
                  }
                }

                const perPage = activityLimit;
                const totalPages = Math.max(1, Math.ceil(allActivity.length / perPage));
                const pageItems = allActivity.slice(activityPage * perPage, (activityPage + 1) * perPage);

                if (allActivity.length === 0) {
                  return <div className="p-8 text-center text-gray-500 italic text-xs">No activity entries match the selected filters.</div>;
                }

                return <>
                  <table className="w-full text-left text-xs text-gray-600">
                    <thead className="bg-gray-50 border-b text-[10px] font-bold uppercase text-gray-500">
                      <tr>
                        <th className="px-6 py-3">Time</th>
                        <th className="px-6 py-3">Teacher</th>
                        <th className="px-6 py-3">Recipient</th>
                        <th className="px-6 py-3">Reason / Details</th>
                        <th className="px-6 py-3 w-12 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {pageItems.map(t => {
                        const d = t.timestamp ? (t.timestamp.toDate ? t.timestamp.toDate() : new Date(t.timestamp)) : null;
                        const dateText = d && !isNaN(d.getTime()) ? d.toLocaleString() : 'Now';
                        return (
                          <tr key={`${t._type}-${t.id}`} className="hover:bg-slate-50/70 transition">
                            <td className="px-6 py-3">{dateText}</td>
                            <td className="px-6 py-3 font-medium text-gray-900">{t.teacherName}</td>
                            <td className="px-6 py-3">
                              {t._type === 'golden' || t._type === 'golden_spend'
                                ? `${t.className} (Class)`
                                : <>{t.recipient} {t.recipientType === 'class' && '(Class)'}</>
                              }
                            </td>
                            <td className="px-6 py-3">
                              {t._type === 'golden' ? (
                                <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-yellow-100 text-yellow-800 inline-flex items-center gap-1"><Star className="w-3 h-3 fill-yellow-500" />Golden Award</span>
                              ) : t._type === 'golden_spend' ? (
                                <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
                                  <ShoppingBag className="w-3 h-3 text-amber-700" />
                                  -{t.amount} Golden: {t.item}
                                </span>
                              ) : (
                                <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${t.reason === 'Respectful' ? 'bg-blue-100 text-blue-800' : t.reason === 'Responsible' ? 'bg-amber-100 text-amber-800' : 'bg-purple-100 text-purple-800'}`}>{t.reason}</span>
                              )}
                            </td>
                            <td className="px-6 py-3 text-right">
                              <button
                                onClick={() => {
                                  if (t._type === 'golden') handleRemoveGoldenTicket(t.id, t.className);
                                  else if (t._type === 'golden_spend') handleRemoveGoldenSpend(t.id, t.className);
                                  else handleRemoveTicket(t.id, t.recipient);
                                }}
                                className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition"
                                title="Delete record"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {totalPages > 1 && (
                    <div className="px-6 py-3 border-t bg-gray-50 flex items-center justify-between text-xs">
                      <button onClick={() => setActivityPage(p => Math.max(0, p - 1))} disabled={activityPage === 0} className="px-3 py-1.5 rounded-lg font-bold bg-white border hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition">
                        Previous
                      </button>
                      <span className="text-gray-600">Page {activityPage + 1} of {totalPages} ({allActivity.length} entries)</span>
                      <button onClick={() => setActivityPage(p => Math.min(totalPages - 1, p + 1))} disabled={activityPage >= totalPages - 1} className="px-3 py-1.5 rounded-lg font-bold bg-white border hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition">
                        Next
                      </button>
                    </div>
                  )}
                </>;
              })()}
            </div>
          </div>
        </>
      ) : activeTab === 'teacherTimeline' ? (
        <TeacherTicketTimelineReport
          tickets={tickets}
          goldenTickets={goldenTickets}
          students={students}
          profile={profile}
          profiles={profiles}
          myUids={myUids}
          user={user}
          effectiveUid={effectiveUid}
          absentStudents={absentStudents}
          showToast={showToast}
          isModal={false}
          defaultHomeroom="all"
          defaultTeacherFilter="all"
          onPrintReport={onPrintTimelineReport}
        />
      ) : activeTab === 'spending' ? (
        <AdminSpendingReport
          spending={spending}
          students={students}
          profiles={profiles}
          showToast={showToast}
          isModal={false}
          goldenTickets={goldenTickets}
          goldenSpending={goldenSpending}
        />
      ) : activeTab === 'merge' ? (
        <div className="max-w-2xl space-y-6">
          <div className="bg-white p-6 rounded-xl shadow-sm border">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-indigo-100 rounded-full text-indigo-600"><GitMerge className="w-6 h-6" /></div>
              <div>
                <h2 className="text-xl font-bold text-gray-900">Merge Student Profiles</h2>
                <p className="text-sm text-gray-500">Combine two student profiles into one. All tickets from the source student will be reassigned to the target, and the source will be removed from the roster.</p>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-6 text-sm text-amber-800">
              <strong>Note:</strong> This action cannot be undone. The source student&apos;s name will be removed and all their tickets transferred to the target student.
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-4 items-end mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Source (will be removed)</label>
                <select value={mergeSource} onChange={e => { setMergeSource(e.target.value); setConfirmMerge(false); }}
                  className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-indigo-500 focus:border-indigo-500">
                  <option value="">Select student...</option>
                  {[...new Set(students.map(s => s.name))].sort().filter(n => n !== mergeTarget).map(name => {
                    const count = tickets.filter(t => t.recipient === name).length;
                    return <option key={name} value={name}>{name} ({count} ticket{count !== 1 ? 's' : ''})</option>;
                  })}
                </select>
              </div>
              <div className="flex items-center justify-center py-2">
                <ArrowRight className="w-6 h-6 text-gray-400" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Target (will keep)</label>
                <select value={mergeTarget} onChange={e => { setMergeTarget(e.target.value); setConfirmMerge(false); }}
                  className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-indigo-500 focus:border-indigo-500">
                  <option value="">Select student...</option>
                  {[...new Set(students.map(s => s.name))].sort().filter(n => n !== mergeSource).map(name => {
                    const count = tickets.filter(t => t.recipient === name).length;
                    return <option key={name} value={name}>{name} ({count} ticket{count !== 1 ? 's' : ''})</option>;
                  })}
                </select>
              </div>
            </div>

            {mergeSource && mergeTarget && (
              <div className="bg-gray-50 rounded-lg p-4 mb-4 text-sm">
                <p className="font-medium text-gray-800 mb-2">Merge Preview:</p>
                <div className="flex items-center gap-2 text-gray-600">
                  <span className="font-bold text-red-600">{mergeSource}</span>
                  <span className="text-gray-400">({tickets.filter(t => t.recipient === mergeSource).length} tickets)</span>
                  <ArrowRight className="w-4 h-4 text-gray-400" />
                  <span className="font-bold text-green-600">{mergeTarget}</span>
                  <span className="text-gray-400">({tickets.filter(t => t.recipient === mergeTarget).length} tickets)</span>
                </div>
                <p className="text-gray-500 mt-1">After merge: <strong className="text-gray-800">{mergeTarget}</strong> will have <strong>{tickets.filter(t => t.recipient === mergeSource || t.recipient === mergeTarget).length}</strong> total tickets.</p>
              </div>
            )}

            {!confirmMerge ? (
              <button onClick={() => setConfirmMerge(true)} disabled={!mergeSource || !mergeTarget || mergeSource === mergeTarget}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-3 px-6 rounded-xl transition flex items-center gap-2">
                <GitMerge className="w-4 h-4" /> Merge Students
              </button>
            ) : (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                <p className="text-red-800 font-medium mb-3">Are you sure? This will permanently merge &quot;{mergeSource}&quot; into &quot;{mergeTarget}&quot; and remove &quot;{mergeSource}&quot; from the roster.</p>
                <div className="flex gap-3">
                  <button onClick={handleMergeStudents} disabled={isMerging} className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold py-2 px-5 rounded-lg transition text-sm">
                    {isMerging ? 'Merging...' : 'Yes, Merge Now'}
                  </button>
                  <button onClick={() => setConfirmMerge(false)} className="bg-white hover:bg-gray-50 text-gray-700 font-bold py-2 px-5 rounded-lg transition border text-sm">
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'teachers' ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-150 max-w-4xl space-y-4 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
            <div>
              <h2 className="text-xl font-black font-display text-navy-950">Teacher Profiles</h2>
              <p className="text-xs text-gray-500 mt-0.5">Manage staff permissions, view awarded ticket counts, and reset passwords.</p>
            </div>
            <span className="text-xs font-bold text-gray-500">{profiles.length} registered profiles</span>
          </div>

          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search teacher name or email..."
                value={profileSearch}
                onChange={e => setProfileSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 border border-gray-300 rounded-xl text-xs outline-none focus:ring-emerald-500"
              />
            </div>

            <div>
              <select
                value={profileRoleFilter}
                onChange={e => setProfileRoleFilter(e.target.value)}
                className="w-full p-1.5 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium"
              >
                <option value="all">All Roles</option>
                <option value="admin">Admin</option>
                <option value="homeroom">Homeroom Teacher</option>
                <option value="specialist">Specialist</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-xl">
              <span className="text-[11px] font-bold text-slate-500">Show:</span>
              {['10', '25', '50', 'all'].map(lim => (
                <button
                  key={lim}
                  onClick={() => setProfileLimit(lim)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-black transition cursor-pointer ${profileLimit === lim ? 'bg-navy-950 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'}`}
                >
                  {lim === 'all' ? 'All' : lim}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-gray-100 max-h-[500px] overflow-y-auto">
            {(() => {
              let list = [...profiles].filter(p => p.name && !p.linkedTo);

              if (profileSearch.trim()) {
                const q = profileSearch.trim().toLowerCase();
                list = list.filter(p => (p.name || '').toLowerCase().includes(q) || (p.email || '').toLowerCase().includes(q));
              }

              if (profileRoleFilter !== 'all') {
                list = list.filter(p => (p.role || '').toLowerCase() === profileRoleFilter.toLowerCase());
              }

              list.sort((a, b) => getProfileTicketCount(b) - getProfileTicketCount(a));
              const limited = profileLimit === 'all' ? list : list.slice(0, Number(profileLimit));

              if (limited.length === 0) {
                return <div className="px-6 py-8 text-center text-gray-500 text-xs italic">No matching teacher profiles found.</div>;
              }

              return limited.map(p => {
                const count = getProfileTicketCount(p);
                const key = (p.email || p.id || p.name || '').toLowerCase();
                const isCurrentUser = (p.email && p.email.toLowerCase() === (profile?.email || '').toLowerCase()) || p.id === effectiveUid;
                const linkedCount = profiles.filter(x => x.linkedTo && (
                  (x.linkedTo || '').toLowerCase() === (p.id || '').toLowerCase() ||
                  (x.linkedTo || '').toLowerCase() === (p.email || '').toLowerCase() ||
                  (x.linkedTo || '').toLowerCase() === key
                )).length;

                return (
                  <div key={p.email || p.id || p.name} className="flex items-center justify-between px-3 py-3.5 hover:bg-gray-50 transition rounded-xl flex-wrap gap-2">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-2xl flex items-center justify-center text-sm font-black ${count === 0 ? 'bg-gray-100 text-gray-400' : 'bg-green-100 text-green-700'}`}>
                        {p.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                      <div>
                        <div className="font-bold text-gray-900 flex items-center gap-2 text-sm">
                          {p.name}
                          {isCurrentUser && <span className="text-[10px] bg-blue-100 text-blue-700 font-black px-2 py-0.5 rounded-full">You</span>}
                          {p.linkedTo && <span className="text-[10px] bg-gray-100 text-gray-500 font-black px-2 py-0.5 rounded-full">Linked device</span>}
                        </div>
                        <div className="text-xs text-gray-500 capitalize">{p.role}{linkedCount > 0 ? ` · ${linkedCount} linked device${linkedCount > 1 ? 's' : ''}` : ''}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-xs font-black mr-1 ${count === 0 ? 'text-gray-400' : 'text-green-700'}`}>{count} ticket{count !== 1 ? 's' : ''}</span>

                      {onOpenTeacherTimeline && (
                        <button
                          type="button"
                          onClick={() => onOpenTeacherTimeline(p.name)}
                          className="text-xs bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 font-bold px-2.5 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer min-h-[34px]"
                          title={`View & export ${p.name}'s tickets by timeline`}
                        >
                          <Calendar className="w-3.5 h-3.5 text-teal-700" /> Timeline & Export
                        </button>
                      )}

                      <button
                        onClick={() => setManageCoTeacherTarget(p)}
                        className="text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold px-2.5 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer min-h-[34px]"
                        title="Manage co-teachers and shared classes"
                      >
                        <Users className="w-3.5 h-3.5 text-emerald-700" /> Co-Teachers
                      </button>

                      <button
                        onClick={() => setResetPasswordTarget(p)}
                        className="text-xs bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold px-2.5 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer min-h-[34px]"
                        title="Reset teacher password"
                      >
                        <Key className="w-3.5 h-3.5" /> Reset Pass
                      </button>

                      {!isCurrentUser && count === 0 && !p.linkedTo && (
                        confirmDeleteProfile?.email === p.email ? (
                          <div className="flex items-center gap-2">
                            <button onClick={() => handleDeleteProfile(p)} disabled={isDeletingProfile} className="text-xs bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold px-3 py-1.5 rounded-lg transition">
                              {isDeletingProfile ? 'Deleting…' : 'Confirm'}
                            </button>
                            <button onClick={() => setConfirmDeleteProfile(null)} className="text-xs bg-white border hover:bg-gray-50 text-gray-700 font-bold px-3 py-1.5 rounded-lg transition">
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button onClick={() => setConfirmDeleteProfile(p)} className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      ) : activeTab === 'roster' ? (
        <div className="bg-white p-6 rounded-xl shadow-sm border max-w-3xl space-y-6">
          <div>
            <h2 className="text-xl font-bold mb-1">Central Roster Import</h2>
            <p className="text-gray-500 text-sm">
              Upload a student roster CSV file to sync the school database. Column headers will be automatically mapped to student details.
            </p>
          </div>

          {/* Drag & Drop File Upload Zone */}
          <div className="border-2 border-dashed border-gray-300 hover:border-green-500 rounded-2xl p-8 text-center transition bg-slate-50/50 cursor-pointer relative group">
            <input
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              disabled={isProcessing}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
            <div className="flex flex-col items-center">
              <Upload className="w-10 h-10 text-gray-400 group-hover:text-green-600 transition mb-3" />
              <p className="text-sm font-bold text-gray-700">
                {isProcessing ? 'Processing File...' : 'Click to Upload Roster CSV or Drag & Drop'}
              </p>
              <p className="text-xs text-gray-400 mt-1">Supports .csv files exported from Excel, StudentVUE, or Google Sheets</p>
            </div>
          </div>

          {/* Toggle Manual Paste Button */}
          <div className="pt-2">
            <button
              onClick={() => setShowManualPaste(!showManualPaste)}
              className="text-xs font-bold text-gray-500 hover:text-gray-800 underline cursor-pointer"
            >
              {showManualPaste ? 'Hide Manual CSV Text Paste' : 'Or Paste CSV Raw Text Manually'}
            </button>
          </div>

          {showManualPaste && (
            <div className="space-y-4 pt-2">
              <textarea
                value={csvText}
                onChange={e => setCsvText(e.target.value)}
                placeholder="Paste CSV text with headers: Student ID, Name, Homeroom, Grade..."
                className="w-full h-48 p-4 border rounded-xl font-mono text-xs focus:ring-2 focus:ring-green-500 outline-none"
              />
              <button
                onClick={handleManualImport}
                disabled={isProcessing || !csvText.trim()}
                className="bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white font-bold py-2.5 px-6 rounded-xl transition shadow-sm text-sm"
              >
                {isProcessing ? 'Importing...' : 'Parse & Update Roster'}
              </button>
            </div>
          )}

          <div className="mt-8 pt-6 border-t">
            <h3 className="font-bold text-gray-800 mb-2">Current Database Status</h3>
            <p className="text-gray-600 mb-4">Total Students in Database: <strong>{students.length}</strong></p>

            {students.length > 0 && (
              !confirmClear ? (
                <button onClick={() => setConfirmClear(true)} className="bg-red-50 hover:bg-red-100 text-red-700 font-bold py-2.5 px-5 rounded-xl transition border border-red-200 hover:border-red-400 text-sm">
                  Clear Entire Roster
                </button>
              ) : (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                  <p className="text-red-800 font-medium mb-3">Are you sure? This will permanently delete all {students.length} students from the roster.</p>
                  <div className="flex gap-3">
                    <button onClick={clearRoster} disabled={isClearing} className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold py-2 px-5 rounded-lg transition text-sm">
                      {isClearing ? 'Clearing...' : 'Yes, Clear All'}
                    </button>
                    <button onClick={() => setConfirmClear(false)} className="bg-white hover:bg-gray-50 text-gray-700 font-bold py-2 px-5 rounded-lg transition border text-sm">
                      Cancel
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      ) : activeTab === 'gradeGoals' ? (
        <div className="max-w-2xl space-y-6">
          <div className="bg-white p-6 rounded-xl shadow-sm border">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-amber-100 rounded-full text-amber-600"><Star className="w-6 h-6" /></div>
              <div>
                <h2 className="text-xl font-bold text-gray-900">Grade-Level Golden Ticket Goals</h2>
                <p className="text-sm text-gray-500">Set grade-wide golden ticket goals visible to students and homeroom teachers.</p>
              </div>
            </div>

            <form onSubmit={async (e) => {
              e.preventDefault();
              if (!gradeGoalGrade) { showToast('Please select a grade.'); return; }
              setIsSavingGradeGoal(true);
              try {
                await api.fetch('/api/grade-goals', {
                  method: 'POST',
                  body: JSON.stringify({
                    grade: gradeGoalGrade,
                    goalGolden: Number(gradeGoalGolden),
                    rewardText: gradeGoalReward
                  })
                });
                showToast(`Grade goal for ${gradeGoalGrade} saved!`);
                if (window.triggerRefresh) window.triggerRefresh();
              } catch (err) {
                console.error(err);
                showToast(err.message || 'Failed to save grade goal.');
              } finally {
                setIsSavingGradeGoal(false);
              }
            }} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Grade</label>
                <select value={gradeGoalGrade} onChange={e => setGradeGoalGrade(e.target.value)} className="w-full p-3 border border-gray-300 rounded-xl focus:ring-amber-500 focus:border-amber-500 outline-none bg-white">
                  <option value="">Select a grade...</option>
                  {[...new Set(students.map(s => s.grade).filter(Boolean))].sort().map(g => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Golden Ticket Goal</label>
                <input type="number" min="1" value={gradeGoalGolden} onChange={e => setGradeGoalGolden(e.target.value)} className="w-full p-3 border border-gray-300 rounded-xl focus:ring-amber-500 focus:border-amber-500 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Reward Description</label>
                <input type="text" value={gradeGoalReward} onChange={e => setGradeGoalReward(e.target.value)} placeholder="e.g. Extra Recess, Ice Cream Party" className="w-full p-3 border border-gray-300 rounded-xl focus:ring-amber-500 focus:border-amber-500 outline-none" />
              </div>
              <button type="submit" disabled={isSavingGradeGoal} className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-xl transition shadow-sm text-sm flex items-center gap-2">
                <Star className="w-4 h-4" /> {isSavingGradeGoal ? 'Saving...' : 'Save Grade Goal'}
              </button>
            </form>
          </div>

          {gradeGoals && gradeGoals.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
              <div className="px-6 py-4 border-b bg-amber-50">
                <h3 className="font-bold text-amber-800 flex items-center gap-2"><Star className="w-4 h-4" /> Current Grade Goals</h3>
              </div>
              <div className="divide-y">
                {gradeGoals.map(g => (
                  <div key={g.id || g.grade} className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition">
                    <div>
                      <div className="font-bold text-gray-900">{g.grade}</div>
                      <div className="text-sm text-gray-500">{g.rewardText} — Goal: {g.goalGolden} golden tickets</div>
                    </div>
                    <button onClick={() => {
                      setGradeGoalGrade(g.grade);
                      setGradeGoalGolden(g.goalGolden || 10);
                      setGradeGoalReward(g.rewardText || '');
                    }} className="text-xs bg-gray-100 hover:bg-gray-200 text-gray-600 font-bold px-3 py-1.5 rounded-lg transition cursor-pointer">Edit</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {showSpendingModal && (
        <AdminSpendingReport
          spending={spending}
          students={students}
          profiles={profiles}
          showToast={showToast}
          isModal={true}
          goldenTickets={goldenTickets}
          goldenSpending={goldenSpending}
          onClose={() => setShowSpendingModal(false)}
        />
      )}

      {showSpendableModal && (
        <SpendableTicketsBreakdownModal
          isOpen={showSpendableModal}
          onClose={() => setShowSpendableModal(false)}
          students={students}
          balances={balances}
          tickets={tickets}
        />
      )}
      {showTopStudentsModal && (
        <TopStudentsLeaderboardModal
          isOpen={showTopStudentsModal}
          onClose={() => setShowTopStudentsModal(false)}
          students={students}
          balances={balances}
          tickets={tickets}
        />
      )}
      {modalData && (
        <GiveTicketModal
          data={modalData}
          onClose={() => setModalData(null)}
          onSelect={handleGiveTicket}
          onQuickBonus={() => {
            const target = modalData.recipient;
            setModalData(null);
            handleGiveBonusTickets(target);
          }}
          quickBonusLabel="🏆 Roadrunner of Month (+5 Responsible)"
          isSubmitting={isSubmitting}
        />
      )}
      {spendData && <SpendPointsModal student={spendData.student} spendable={spendData.spendable} onClose={() => setSpendData(null)} showToast={showToast} />}
      {spendGoldenData && (
        <SpendGoldenTicketsModal
          className={spendGoldenData.className}
          spendable={spendGoldenData.spendable}
          onClose={() => setSpendGoldenData(null)}
          showToast={showToast}
        />
      )}
      <ResetTeacherPasswordModal targetProfile={resetPasswordTarget} onClose={() => setResetPasswordTarget(null)} showToast={showToast} />
      {manageCoTeacherTarget && (
        <AdminManageCoTeachersModal
          isOpen={!!manageCoTeacherTarget}
          targetProfile={manageCoTeacherTarget}
          onClose={() => setManageCoTeacherTarget(null)}
          profiles={profiles}
          allSchoolClasses={[...new Set(students.map(s => s.homeroom).filter(Boolean))].sort()}
          showToast={showToast}
        />
      )}

      <ClubsModal
        isOpen={showClubsModal}
        onClose={() => setShowClubsModal(false)}
        allStudents={students}
        studentGroups={studentGroups}
        onSaveGroup={handleSaveGroup}
        onDeleteGroup={handleDeleteGroup}
        onSelectGroupAsActive={handleSelectGroupAsActive}
        onAwardGroupTickets={handleAwardClubTickets}
        currentUserEmail={profile?.email || ''}
        currentUserName={profile?.name || 'Admin'}
        profiles={profiles}
        isAdmin={true}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}

// --- Shared Modals ---
function HelpModal({ onClose }) {
  const [activeSection, setActiveSection] = useState('quickstart');
  const sections = [
    { id: 'quickstart', label: '📄 Teacher 1-Pager' },
    { id: 'tickets', label: '🎫 Giving Tickets' },
    { id: 'spending', label: '🛍️ Spending & Store' },
    { id: 'coteaching', label: '👥 Co-Teaching & Classes' },
    { id: 'display_print', label: '📺 Display & Cards' },
    { id: 'passwords', label: '🔑 Account & Password' },
    { id: 'roles', label: '🎭 Roles & Access' },
    { id: 'admin', label: '🛡️ Admin Tools' },
  ];

  const handlePrintOnePager = () => {
    setActiveSection('quickstart');
    setTimeout(() => {
      window.print();
    }, 200);
  };

  return (
    <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[88vh] overflow-hidden flex flex-col border border-emerald-100">
        {/* Modal Header */}
        <div className="p-5 border-b flex justify-between items-center bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-800 text-white rounded-t-3xl">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-950/60 rounded-xl border border-amber-300/30">
              <HelpCircle className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h2 className="text-xl font-black font-display tracking-tight text-white">Teacher Help & Quick Reference Guide</h2>
              <p className="text-xs text-emerald-200">Rolling Ridge Elementary PBIS Green Ticket Tracker</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrintOnePager}
              className="flex items-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-emerald-950 px-3 py-1.5 rounded-xl text-xs font-black transition shadow-sm"
              title="Print Teacher 1-Pager Quick Guide"
            >
              <Printer className="w-4 h-4" />
              <span className="hidden sm:inline">Print Guide</span>
            </button>
            <button onClick={onClose} aria-label="Close Help" className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-emerald-700/50 transition">
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex border-b overflow-x-auto flex-shrink-0 bg-emerald-50/70 px-2 py-1 gap-1">
          {sections.map(s => (
            <button
              key={s.id}
              onClick={() => setActiveSection(s.id)}
              className={`px-3.5 py-2 text-xs font-bold whitespace-nowrap rounded-xl transition-all ${activeSection === s.id ? 'bg-emerald-700 text-white shadow-sm' : 'text-emerald-900 hover:bg-emerald-100/70'}`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 text-sm text-gray-700 space-y-4">
          {/* TEACHER 1-PAGER QUICK REFERENCE */}
          {activeSection === 'quickstart' && (
            <div className="space-y-4 text-gray-900">
              <div className="bg-gradient-to-br from-emerald-50 via-teal-50 to-emerald-100/50 p-4 rounded-2xl border border-emerald-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-black text-emerald-950 font-display">🟢 Teacher One-Pager: Daily Workflow Guide</h3>
                  <span className="text-[11px] font-bold uppercase bg-emerald-200 text-emerald-900 px-2.5 py-0.5 rounded-full">Quick Reference</span>
                </div>
                <p className="text-xs text-emerald-900/90 mt-1">Keep this handy for awarding tickets, running class stores, and collaborating with co-teachers.</p>
              </div>

              {/* Step 1: Giving Tickets */}
              <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-black">1</span>
                  <span>How to Award Tickets</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs text-gray-600">
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-150">
                    <div className="font-bold text-gray-900 mb-1 flex items-center gap-1.5">⚡ 1-Tap Quick Award</div>
                    <p>Tap the colored dots on any student card: <span className="text-blue-600 font-bold">Blue = Respectful</span>, <span className="text-amber-600 font-bold">Amber = Responsible</span>, <span className="text-purple-600 font-bold">Purple = Determined</span>.</p>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-150">
                    <div className="font-bold text-gray-900 mb-1 flex items-center gap-1.5">👥 Multi-Select & Groups</div>
                    <p>Click <strong>"Multi-Select"</strong> to select several students or small table groups, pick a core value, and award all of them simultaneously with one click.</p>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-150">
                    <div className="font-bold text-gray-900 mb-1 flex items-center gap-1.5">🎉 Whole Class Reward</div>
                    <p>Click <strong>"Award Whole Class"</strong> to give every present student 1 ticket at once. Toggle attendance (clock icon) to exclude absent students.</p>
                  </div>
                </div>
              </div>

              {/* Step 2: Spending & Store */}
              <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-black">2</span>
                  <span>Spending Points & Class Store</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs text-gray-600">
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-150">
                    <div className="font-bold text-gray-900 mb-1">🛍️ Deducting Spent Tickets</div>
                    <p>Tap the <strong>Shopping Bag 🛍️</strong> icon on a student's card. Enter the ticket cost and item description (e.g. <em>"5 Tickets - Extra Recess"</em> or <em>"10 Tickets - Treasure Box"</em>).</p>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-150">
                    <div className="font-bold text-gray-900 mb-1">🎯 Lifetime Earned vs. Wallet Balance</div>
                    <p>Spending points reduces the student's <strong>Spendable Wallet</strong>, but never reduces their <strong>Lifetime Total</strong> or class goal progress!</p>
                  </div>
                </div>
              </div>

              {/* Step 3: Co-Teaching & Departmentalized */}
              <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-black">3</span>
                  <span>Co-Teaching & Departmentalized Classes</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs text-gray-600">
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-150">
                    <div className="font-bold text-gray-900 mb-1">🤝 Sharing Your Class</div>
                    <p>Click <strong>"Co-Teachers"</strong> on your dashboard. Enter your co-teacher or push-in specialist's email (e.g. <code>specialist@lcps.org</code>) to grant them instant access to your roster.</p>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-150">
                    <div className="font-bold text-gray-900 mb-1">🔄 Switching Classes</div>
                    <p>Use the <strong>"Class Filter"</strong> dropdown at the top of your dashboard to switch between your primary homeroom, co-taught classes, or a combined all-students view.</p>
                  </div>
                </div>
              </div>

              {/* Step 4: Display Mode & Student Cards */}
              <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-black">4</span>
                  <span>Classroom Display Mode & Student Login Cards</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs text-gray-600">
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-150">
                    <div className="font-bold text-gray-900 mb-1">📺 Projector / Smartboard Mode</div>
                    <p>Click <strong>"Class Display Mode"</strong> for a full-screen, clean view ideal for Promethean boards with celebratory ticket sound effects and live class goal meters.</p>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-150">
                    <div className="font-bold text-gray-900 mb-1">🪪 Printable Student Login Badges</div>
                    <p>Click <strong>"Print Login Cards"</strong> to generate a printable grid of student cards containing their 4-digit Student ID and PIN for student portal access.</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* GIVING TICKETS DETAILS */}
          {activeSection === 'tickets' && (
            <div className="space-y-4">
              <h3 className="text-lg font-black text-gray-900">Giving Green Tickets</h3>
              <p>Tickets are awarded to reinforce our three school-wide PBIS positive behavior pillars:</p>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-center">
                  <div className="text-2xl mb-1">🤝</div>
                  <div className="font-bold text-blue-900">Respectful</div>
                  <p className="text-[11px] text-blue-700 mt-1">Kindness, listening, polite behavior</p>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
                  <div className="text-2xl mb-1">📋</div>
                  <div className="font-bold text-amber-900">Responsible</div>
                  <p className="text-[11px] text-amber-700 mt-1">Prepared, on-task, taking ownership</p>
                </div>
                <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 text-center">
                  <div className="text-2xl mb-1">🔥</div>
                  <div className="font-bold text-purple-900">Determined</div>
                  <p className="text-[11px] text-purple-700 mt-1">Grit, effort, overcoming challenges</p>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <div className="border border-gray-200 p-4 rounded-xl space-y-1">
                  <h4 className="font-bold text-gray-900 flex items-center gap-2">⚡ Quick-Tap Awarding</h4>
                  <p className="text-xs text-gray-600">On every student card, click the Respectful (blue), Responsible (orange), or Determined (purple) button for 1-click ticket awarding.</p>
                </div>

                <div className="border border-gray-200 p-4 rounded-xl space-y-1">
                  <h4 className="font-bold text-gray-900 flex items-center gap-2">👥 Custom Groups & Multi-Select</h4>
                  <p className="text-xs text-gray-600">Click <strong>"Multi-Select"</strong> to check off several students. You can also save custom groups (e.g. <em>Table 1</em>, <em>Blue Reading Group</em>) and award all members with one tap.</p>
                </div>

                <div className="border border-gray-200 p-4 rounded-xl space-y-1">
                  <h4 className="font-bold text-gray-900 flex items-center gap-2">📅 Awarding for Yesterday or Custom Dates</h4>
                  <p className="text-xs text-gray-600">Use the date selector next to "Award Whole Class" to backdate tickets if you were unable to log tickets during the school day.</p>
                </div>

                <div className="border border-gray-200 p-4 rounded-xl space-y-1">
                  <h4 className="font-bold text-gray-900 flex items-center gap-2">🚫 Marking Students Absent</h4>
                  <p className="text-xs text-gray-600">Click the attendance icon on any student card to mark them absent. Absent cards are dimmed and skipped during "Award Whole Class".</p>
                </div>
              </div>
            </div>
          )}

          {/* SPENDING & STORE */}
          {activeSection === 'spending' && (
            <div className="space-y-4">
              <h3 className="text-lg font-black text-gray-900">Class Store & Spending Points</h3>
              <p>Students can spend their earned tickets on classroom rewards or school privileges.</p>

              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2 text-xs text-emerald-950">
                <div className="font-bold text-sm text-emerald-900">How to Deduct Points:</div>
                <ol className="list-decimal ml-5 space-y-1.5">
                  <li>Click the <strong>Shopping Bag 🛍️</strong> icon on the student's card.</li>
                  <li>Enter the ticket cost (e.g., 5 points).</li>
                  <li>Enter the reward item description (e.g., "Homework Pass" or "Sit with a Friend").</li>
                  <li>Click <strong>"Deduct Points"</strong>. The student's spendable balance updates instantly.</li>
                </ol>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-blue-900 text-xs">
                <strong>Important Note on Goal Counting:</strong> Deducting points only lowers the student's spendable balance. It does <strong>not</strong> decrease their lifetime earned ticket total or your class goal progress.
              </div>
            </div>
          )}

          {/* CO-TEACHING & CLASSES */}
          {activeSection === 'coteaching' && (
            <div className="space-y-4">
              <h3 className="text-lg font-black text-gray-900">Co-Teaching, Departmentalized Classrooms & Clubs</h3>
              <p>Green Ticket Tracker allows multiple teachers to manage the same homeroom, access shared classrooms, or run multi-grade clubs without altering official student homerooms.</p>

              <div className="space-y-3">
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-1.5">
                  <div className="font-bold text-gray-900">1. Sharing Your Homeroom with a Co-Teacher</div>
                  <p className="text-xs text-gray-600">On your homeroom dashboard, click <strong>"Co-Teachers"</strong>. Enter the LCPS email address of your co-teacher, ELL specialist, or instructional assistant and click <strong>"Add Co-Teacher"</strong>.</p>
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-1.5">
                  <div className="font-bold text-gray-900">2. Accessing Shared Classes</div>
                  <p className="text-xs text-gray-600">Once a class is shared with you, use the <strong>"Class Filter"</strong> dropdown at the top of your homeroom dashboard to select and view that shared class roster.</p>
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-1.5">
                  <div className="font-bold text-gray-900">3. Specialist View</div>
                  <p className="text-xs text-gray-600">Specialist teachers (Art, Music, PE, Library) can use the <strong>Specialist Role</strong> to view and give tickets to all classes across the school with one-click class switching.</p>
                </div>

                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 space-y-1.5">
                  <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-700" /> 4. Clubs & Groups (Without Overwriting Homerooms)
                  </div>
                  <p className="text-xs text-emerald-800">
                    Click <strong>"Clubs & Groups"</strong> on any dashboard to create dedicated rosters for Robotics, Chorus, Safety Patrol, or Intervention Groups. Students remain 100% in their primary classroom homerooms while club sponsors can select the club in their class switcher, award tickets, set goals, and view real-time student homeroom badges.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* DISPLAY MODE & PRINTING CARDS */}
          {activeSection === 'display_print' && (
            <div className="space-y-4">
              <h3 className="text-lg font-black text-gray-900">Display Mode & Student Login Cards</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-gray-200 p-4 rounded-xl space-y-2">
                  <div className="font-bold text-emerald-800 flex items-center gap-1.5"><Tv className="w-5 h-5" /> Class Display Mode</div>
                  <p className="text-xs text-gray-600">Click <strong>"Display Mode"</strong> to project your class roster on your smartboard or projector. Features large buttons, hide-balances toggle, and live sound effects when tickets are awarded.</p>
                </div>

                <div className="border border-gray-200 p-4 rounded-xl space-y-2">
                  <div className="font-bold text-emerald-800 flex items-center gap-1.5"><Download className="w-5 h-5" /> Student Login Badges</div>
                  <p className="text-xs text-gray-600">Click <strong>"Print Login Cards"</strong> to print 2x4 card badges containing each student's name, 4-digit ID, and PIN for logging into the Student Portal.</p>
                </div>
              </div>
            </div>
          )}

          {/* PASSWORDS & ACCOUNT HELP */}
          {activeSection === 'passwords' && (
            <div className="space-y-4">
              <h3 className="text-lg font-black text-gray-900">Password & Account Management</h3>

              <div className="space-y-3">
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-1.5">
                  <div className="font-bold text-gray-900 flex items-center gap-2">🔑 Forgot Your Password?</div>
                  <p className="text-xs text-gray-600">On the login screen under <strong>Teacher Access</strong>, click <strong>"Forgot password?"</strong>. Enter your school email (`teacher@lcps.org`) and your new password to reset it instantly.</p>
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-1.5">
                  <div className="font-bold text-gray-900 flex items-center gap-2">🔄 Changing Password While Logged In</div>
                  <p className="text-xs text-gray-600">Click the <strong>"Password"</strong> button with the key icon in the top green navigation bar (or mobile menu) to change your account password.</p>
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-1.5">
                  <div className="font-bold text-gray-900 flex items-center gap-2">🛡️ Administrator Password Reset</div>
                  <p className="text-xs text-gray-600">School administrators can also reset any teacher's password directly from the <strong>Teachers Tab</strong> in the Admin Dashboard.</p>
                </div>
              </div>
            </div>
          )}

          {/* ROLES OVERVIEW */}
          {activeSection === 'roles' && (
            <div className="space-y-4">
              <h3 className="text-lg font-black text-gray-900">User Roles & Capabilities</h3>
              <div className="space-y-3">
                <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-200">
                  <div className="font-bold text-emerald-900 mb-1">🏠 Homeroom Teacher</div>
                  <p className="text-xs text-emerald-800">Manages homeroom roster, awards tickets, deducts spending, sets class goals, and shares classes with co-teachers.</p>
                </div>
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
                  <div className="font-bold text-blue-900 mb-1">🎨 Specialist</div>
                  <p className="text-xs text-blue-800">Awards tickets and golden tickets across all homerooms with streamlined class switching.</p>
                </div>
                <div className="bg-amber-50 rounded-xl p-4 border border-amber-200">
                  <div className="font-bold text-amber-900 mb-1">🛡️ Administrator</div>
                  <p className="text-xs text-amber-800">School-wide analytics, roster CSV import with deduplication, student merging, and teacher profile management.</p>
                </div>
              </div>
            </div>
          )}

          {/* ADMIN TOOLS */}
          {activeSection === 'admin' && (
            <div className="space-y-4">
              <h3 className="text-lg font-black text-gray-900">Administrator Tools & Roster Management</h3>
              <ul className="list-disc ml-5 space-y-2 text-xs text-gray-600">
                <li><strong>CSV Roster Sync with Auto-Move:</strong> Upload CSV containing <code>name,homeroom,grade</code>. Existing students are moved to new teachers without creating duplicate accounts or losing ticket history.</li>
                <li><strong>Merge Duplicate Students:</strong> Merge two student accounts into one; all ticket and spending history merges automatically.</li>
                <li><strong>School-wide Analytics:</strong> View school-wide statistics, active teacher participation, and ticket breakdowns by value.</li>
                <li><strong>Grade Goals:</strong> Set school-wide golden ticket goals for each grade level.</li>
              </ul>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t bg-gray-50 flex items-center justify-between rounded-b-3xl">
          <div className="text-xs text-gray-500 font-medium">Rolling Ridge PBIS Support</div>
          <button onClick={onClose} className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-2.5 px-6 rounded-xl transition text-sm shadow-sm">
            Close Help Guide
          </button>
        </div>
      </div>
    </div>
  );
}

function GiveTicketModal({ data, onClose, onSelect, onQuickBonus, quickBonusLabel, isSubmitting }) {
  return (
    <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
        <div className="p-6 text-center">
          <div className="flex justify-end mb-2">
            <button onClick={onClose} disabled={isSubmitting} className="text-gray-400 hover:text-gray-600 disabled:opacity-50"><X className="w-6 h-6" /></button>
          </div>
          <h3 className="text-gray-500 font-semibold uppercase tracking-wider text-sm mb-1">Award Ticket To</h3>
          <p className={`font-black text-gray-900 mb-8 break-words [overflow-wrap:anywhere] ${(data.recipient || '').length > 22 ? 'text-xl sm:text-2xl' : 'text-2xl'}`}>{data.recipient}</p>

          <div className="space-y-3">
            <button disabled={isSubmitting} onClick={() => onSelect('Respectful')} className="w-full py-4 px-6 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl font-bold text-lg border-2 border-blue-200 hover:border-blue-400 transition-all text-left flex justify-between disabled:opacity-50 disabled:cursor-not-allowed">
              {isSubmitting ? 'Saving...' : 'Respectful'} <span className="text-blue-400">&#x1F91D;</span>
            </button>
            <button disabled={isSubmitting} onClick={() => onSelect('Responsible')} className="w-full py-4 px-6 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-xl font-bold text-lg border-2 border-amber-200 hover:border-amber-400 transition-all text-left flex justify-between disabled:opacity-50 disabled:cursor-not-allowed">
              {isSubmitting ? 'Saving...' : 'Responsible'} <span className="text-amber-400">&#x1F4CB;</span>
            </button>
            <button disabled={isSubmitting} onClick={() => onSelect('Determined')} className="w-full py-4 px-6 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-xl font-bold text-lg border-2 border-purple-200 hover:border-purple-400 transition-all text-left flex justify-between disabled:opacity-50 disabled:cursor-not-allowed">
              {isSubmitting ? 'Saving...' : 'Determined'} <span className="text-purple-400">&#x1F525;</span>
            </button>
            {data.type === 'student' && onQuickBonus && quickBonusLabel && (
              <div className="pt-2 border-t border-gray-100">
                <button
                  disabled={isSubmitting}
                  onClick={onQuickBonus}
                  className="w-full py-3.5 px-5 bg-gradient-to-r from-amber-100 to-emerald-100 hover:from-amber-200 hover:to-emerald-200 text-emerald-950 rounded-xl font-extrabold text-sm border-2 border-amber-300 transition-all text-center flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                >
                  {isSubmitting ? 'Saving...' : quickBonusLabel}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PrintableLoginCards({ students = [], onClose }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [homeroomFilter, setHomeroomFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [limit, setLimit] = useState('all');

  const homerooms = useMemo(() => [...new Set(students.map(s => s.homeroom).filter(Boolean))].sort(), [students]);
  const grades = useMemo(() => [...new Set(students.map(s => s.grade).filter(Boolean))].sort(), [students]);

  const filteredStudents = useMemo(() => {
    let list = students.filter(s => {
      if (homeroomFilter && s.homeroom !== homeroomFilter) return false;
      if (gradeFilter && s.grade !== gradeFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matchesName = (s.name || '').toLowerCase().includes(q);
        const matchesId = (s.id || '').toLowerCase().includes(q);
        const matchesHr = (s.homeroom || '').toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesHr) return false;
      }
      return true;
    });

    if (limit !== 'all') {
      list = list.slice(0, Number(limit));
    }
    return list;
  }, [students, searchTerm, homeroomFilter, gradeFilter, limit]);

  return (
    <div className="printable-cards-wrapper fixed inset-0 bg-white z-[9999] overflow-y-auto p-8 font-sans text-gray-900">
      <div className="max-w-4xl mx-auto print:max-w-full">
        {/* Control bar (hidden when printing) */}
        <div className="mb-6 border-b pb-4 print:hidden space-y-4">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <div>
              <h2 className="text-xl font-bold text-navy-950">Student Login Cards Preview</h2>
              <p className="text-sm text-gray-500">Each card contains the student's name, ID, PIN, and instructions. Cut them out to distribute.</p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => window.print()}
                className="bg-brand-600 hover:bg-brand-700 text-white font-bold py-2 px-6 rounded-xl transition shadow-sm text-sm cursor-pointer"
              >
                Print {filteredStudents.length} Cards
              </button>
              <button
                onClick={onClose}
                className="bg-gray-100 hover:bg-gray-200 text-gray-750 font-bold py-2 px-6 rounded-xl transition text-sm cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>

          {/* Filters & Limits Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search name or ID..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 border border-gray-300 rounded-xl text-xs outline-none bg-white focus:ring-brand-500"
              />
            </div>

            <div>
              <select
                value={homeroomFilter}
                onChange={e => setHomeroomFilter(e.target.value)}
                className="w-full p-1.5 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium"
              >
                <option value="">All Homerooms</option>
                {homerooms.map(h => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
            </div>

            <div>
              <select
                value={gradeFilter}
                onChange={e => setGradeFilter(e.target.value)}
                className="w-full p-1.5 border border-gray-300 rounded-xl text-xs outline-none bg-white font-medium"
              >
                <option value="">All Grades</option>
                {grades.map(g => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-1.5 bg-white border border-slate-200 px-2.5 py-1 rounded-xl">
              <span className="text-[11px] font-bold text-slate-500">Cards:</span>
              {['12', '24', '48', 'all'].map(lim => (
                <button
                  key={lim}
                  onClick={() => setLimit(lim)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-black transition cursor-pointer ${limit === lim ? 'bg-brand-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {lim === 'all' ? 'All' : lim}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* CSS Print Styles */}
        <style dangerouslySetInnerHTML={{
          __html: `
          @media print {
            /* Hide the main app layouts completely to prevent height clipping and pagination blank space */
            #root > div > nav,
            #root > div > main,
            #root > div > footer,
            .print\\:hidden {
              display: none !important;
            }
            /* Reset the print preview container structure so it functions like a standard flow page document */
            .printable-cards-wrapper {
              position: static !important;
              inset: auto !important;
              width: 100% !important;
              height: auto !important;
              min-height: auto !important;
              overflow: visible !important;
              padding: 0 !important;
              margin: 0 !important;
              background: transparent !important;
            }
            .print\\:break-inside-avoid {
              break-inside: avoid;
              page-break-inside: avoid;
            }
          }
        `}} />

        {/* Cards Grid */}
        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center text-gray-400 italic">No student cards match the selected filters.</div>
        ) : (
          <div className="printable-cards-container grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 print:grid-cols-2 print:gap-4">
            {filteredStudents.map(student => (
              <div key={student.id} className="border-2 border-dashed border-brand-400 p-6 rounded-2xl bg-white shadow-xs flex flex-col justify-between min-h-[180px] print:break-inside-avoid relative overflow-hidden text-navy-950">
                {/* Decorative Corner accent */}
                <div className="absolute top-0 right-0 bg-brand-100 text-brand-700 font-black px-3 py-1 rounded-bl-xl text-[10px] tracking-wider print:border-l print:border-b print:border-brand-350 uppercase">
                  Student Ticket Portal
                </div>

                <div>
                  <span className="text-xxs font-bold text-gray-400 uppercase tracking-widest block mb-1">Student Name</span>
                  <h3 className={`font-black text-navy-950 leading-tight mb-3 break-words [overflow-wrap:anywhere] [word-break:break-word] ${(student.name || '').length > 22 ? 'text-sm' : (student.name || '').length > 15 ? 'text-base' : 'text-lg'
                    }`}>
                    {student.name}
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100 mb-3">
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Student Number</span>
                    <code className="text-xs font-black text-slate-800 font-mono select-all">{student.id}</code>
                  </div>
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">4-Digit PIN</span>
                    <code className="text-xs font-black text-brand-650 font-mono tracking-widest">{student.pinCode}</code>
                  </div>
                </div>

                <div className="text-[9px] text-gray-500 leading-normal border-t pt-2.5">
                  <span className="font-bold text-navy-950 block mb-0.5">How to log in:</span>
                  1. Go to the ticket tracker website.<br />
                  2. Select "Student Portal".<br />
                  3. Enter your Student Number and 4-Digit PIN.
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
