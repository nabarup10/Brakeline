/* ==========================================================================
   BRAKELINE 3.0 — SHARED CLIENT UTILITIES & OPTIONAL LIVE SYNC
   ========================================================================== */

(() => {
  'use strict';

  // Optional live-database hook (leave blank for localStorage-only mode).
  // When you later set up Supabase for cross-device classrooms, fill these in.
  const LIVE_CONFIG = Object.freeze({
    SUPABASE_URL: '',
    SUPABASE_ANON_KEY: '',
    STORAGE_PREFIX: 'brakeline_'
  });

  function normalizeRoomCode(raw) {
    return String(raw || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 16);
  }

  function roomStorageKey(kind, code) {
    const clean = normalizeRoomCode(code) || 'SOLO';
    return `${LIVE_CONFIG.STORAGE_PREFIX}${kind}_${clean}`;
  }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function getRoomConfig(code) {
    const clean = normalizeRoomCode(code) || 'SOLO';
    const data = readJson(roomStorageKey('room', clean), null);
    return {
      code: clean,
      track: (data && data.track) || 'Algebra 1',
      count: Math.min(45, Math.max(5, Number(data && data.count) || 10)),
      questions: Array.isArray(data && data.questions) ? data.questions : []
    };
  }

  function saveRoomConfig(code, config) {
    const clean = normalizeRoomCode(code);
    if (!clean) return false;
    const current = getRoomConfig(clean);
    return writeJson(roomStorageKey('room', clean), {
      track: config.track || current.track,
      count: Math.min(45, Math.max(5, Number(config.count) || current.count)),
      questions: Array.isArray(config.questions) ? config.questions : current.questions
    });
  }

  function getLeaderboard(code) {
    const list = readJson(roomStorageKey('lb', code), []);
    return Array.isArray(list)
      ? [...list].sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))
      : [];
  }

  function recordResult(code, entry) {
    const clean = normalizeRoomCode(code) || 'SOLO';
    const board = getLeaderboard(clean);
    board.push({
      player: String(entry.player || 'Racer').trim().slice(0, 24),
      score: Number(entry.score) || 0,
      correct: Number(entry.correct) || 0,
      total: Number(entry.total) || 0,
      track: String(entry.track || 'Algebra 1'),
      timestamp: Date.now()
    });
    board.sort((a, b) => b.score - a.score);
    writeJson(roomStorageKey('lb', clean), board.slice(0, 50));

    if (Array.isArray(entry.missed) && entry.missed.length > 0) {
      const missKey = roomStorageKey('missed', clean);
      const missMap = readJson(missKey, {});
      for (const item of entry.missed) {
        const prompt = typeof item === 'string' ? item : item && item.prompt;
        if (!prompt) continue;
        missMap[prompt] = (Number(missMap[prompt]) || 0) + 1;
      }
      writeJson(missKey, missMap);
    }

    // Best-effort remote sync hook when Supabase is configured later
    if (LIVE_CONFIG.SUPABASE_URL && LIVE_CONFIG.SUPABASE_ANON_KEY && typeof fetch === 'function') {
      fetch(`${LIVE_CONFIG.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/brake_results`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: LIVE_CONFIG.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${LIVE_CONFIG.SUPABASE_ANON_KEY}`,
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({
          room_code: clean,
          player_name: String(entry.player || 'Racer').slice(0, 24),
          score: Number(entry.score) || 0,
          correct_count: Number(entry.correct) || 0,
          total_count: Number(entry.total) || 0,
          track: String(entry.track || 'Algebra 1')
        })
      }).catch(() => {
        // Keep local result intact if offline or table not created yet.
      });
    }
  }

  function isLiveSyncEnabled() {
    return Boolean(LIVE_CONFIG.SUPABASE_URL && LIVE_CONFIG.SUPABASE_ANON_KEY);
  }

  // Expose a clean global namespace without breaking existing inline scripts
  window.BrakeLine = Object.freeze({
    config: LIVE_CONFIG,
    normalizeRoomCode,
    roomStorageKey,
    escapeHtml,
    getRoomConfig,
    saveRoomConfig,
    getLeaderboard,
    recordResult,
    isLiveSyncEnabled
  });
})();

          