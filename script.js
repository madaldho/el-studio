// ─────────────────────────────────────────────────────────────────
// ElevenLabs Studio — Liquid Glass Logic (FULL RESTORATION)
// ─────────────────────────────────────────────────────────────────

const LS_KEY = 'elevenlabs_api_key';
const BASE = 'https://api.elevenlabs.io';

let voices = [];
let generationHistory = [];

const $ = (id) => document.getElementById(id);
const getKey = () => localStorage.getItem(LS_KEY) || '';
const saveKey = (key) => localStorage.setItem(LS_KEY, key);

// ─── Initial State ───
const MUSIC_CATEGORIES = [
  { name: 'Featured', img: 'https://images.unsplash.com/photo-1514525253361-bee8718a74a2?w=400&q=80' },
  { name: 'Chill', img: 'https://images.unsplash.com/photo-1459749411177-042180ce673c?w=400&q=80' },
  { name: 'Travel', img: 'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?w=400&q=80' },
  { name: 'Gaming', img: 'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=400&q=80' },
  { name: 'Moody', img: 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?w=400&q=80' },
  { name: 'Acoustic', img: 'https://images.unsplash.com/photo-1510915228340-29c85a43dcfe?w=400&q=80' }
];

const MOCK_TRACKS = [
  { name: 'Timeless Morning', desc: 'A calm and atmospheric instrumental...', duration: '2m 0s', bpm: '129 BPM', thumb: 'https://images.unsplash.com/photo-1493225255756-d9584f8606e9?w=100&q=80' },
  { name: 'Coastal Breeze', desc: 'A sun-drenched instrumental with...', duration: '2m 0s', bpm: '99 BPM', thumb: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=100&q=80' },
  { name: 'Manhattan Noir', desc: 'City Lights Pop, Moody, Energetic', duration: '4m 45s', bpm: '123 BPM', thumb: 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?w=100&q=80' },
  { name: 'Midnight Manhattan', desc: 'City Lights Pop, Romantic, Latin', duration: '3m 12s', bpm: '105 BPM', thumb: 'https://images.unsplash.com/photo-1444723121867-7a241cacace9?w=100&q=80' }
];

// ─── API FETCH WRAPPERS ───
async function apiFetch(path, options = {}) {
  const key = getKey();
  if (!key) throw new Error('No API key — enter it on Dashboard first.');

  const headers = {
    'xi-api-key': key,
    ...(options.headers || {}),
  };

  if (!options.rawBody) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const err = await response.json();
      message = err?.detail?.message || err?.detail || message;
    } catch {}
    throw new Error(message);
  }
  return response;
}

const apiJson = (p, o) => apiFetch(p, o).then(r => r.json());
const apiBlob = (p, o) => apiFetch(p, o).then(r => r.blob());

// ─── UTILS ───
function toast(message, type = '') {
  const el = $('toast');
  el.textContent = message;
  el.className = `toast ${type}`;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3000);
}

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));

  const tab = $(`tab-${tabName}`);
  if (tab) tab.classList.add('active');
  const navBtn = document.querySelector(`[data-tab="${tabName}"]`);
  if (navBtn) navBtn.classList.add('active');
}
window.switchTab = switchTab;

document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// ─── DASHBOARD & ACCOUNT ───
async function connectAccount() {
  try {
    const user = await apiJson('/v1/user');
    const sub = user.subscription || {};

    $('statTier').textContent = sub.tier || 'free';
    const limit = (sub.character_limit || 0).toLocaleString();
    const remaining = ((sub.character_limit || 0) - (sub.character_count || 0)).toLocaleString();
    $('statCharLimit').textContent = limit;
    $('statCharUsed').textContent = remaining;
    const widget = $('statCharUsedWidget');
    if (widget) widget.textContent = remaining;

    await loadVoices();
    toast('Connected successfully', 'success');
  } catch (error) {
    toast(error.message, 'error');
  }
}

$('saveKey').addEventListener('click', () => {
  const key = $('apiKeyInput').value.trim();
  if (key) {
    saveKey(key);
    connectAccount();
  } else toast('Please enter API Key', 'error');
});

$('toggleApiVis').addEventListener('click', () => {
  const inp = $('apiKeyInput');
  inp.type = inp.type === 'password' ? 'text' : 'password';
});

// Char count
$('ttsText').addEventListener('input', () => {
  const len = $('ttsText').value.length;
  $('charCount').textContent = `${len.toLocaleString()} / 5,000`;
});

// Expression tag palette — insert tag at cursor position
document.querySelector('.tag-palette') && document.querySelector('.tag-palette').addEventListener('click', (e) => {
  const btn = e.target.closest('.tag-btn');
  if (!btn) return;
  const tag = btn.dataset.tag;
  const ta = $('ttsText');
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const before = ta.value.slice(0, start);
  const after = ta.value.slice(end);
  // insert tag before selected text (or at cursor)
  const insertion = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n')
    ? ` ${tag} `
    : `${tag} `;
  ta.value = before + insertion + after;
  ta.selectionStart = ta.selectionEnd = start + insertion.length;
  ta.focus();
  const len = ta.value.length;
  $('charCount').textContent = `${len.toLocaleString()} / 5,000`;
});

// ─── VOICE LIBRARY & CLONING ───
async function loadVoices() {
  try {
    const data = await apiJson('/v1/voices');
    voices = data.voices || [];
    $('statVoices').textContent = voices.length;
    filterRenderVoices();
    populateTtsSelect();
  } catch (e) {
    console.error(e);
  }
}

function populateTtsSelect() {
  const select = $('ttsVoiceSelect');
  select.innerHTML = voices.map(v => `<option value="${v.voice_id}">${v.name}</option>`).join('');
}

function filterRenderVoices() {
  const term = ($('voiceSearch').value || '').toLowerCase();
  const cat = $('voiceCategoryFilter').value;
  
  const list = voices.filter(v => {
    const nameMatch = v.name.toLowerCase().includes(term);
    const catMatch = cat ? v.category === cat : true;
    return nameMatch && catMatch;
  });

  const grid = $('voiceGrid');
  if (list.length === 0) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><span style="font-size:40px;opacity:0.3">🎤</span><span>No voices found.</span></div>`;
    return;
  }
  const genderEmoji = (g) => g === 'female' ? '👩' : g === 'male' ? '👨' : '🎙️';
  grid.innerHTML = list.map(v => {
    const accent = v.labels?.accent || '';
    const gender = v.labels?.gender || '';
    const meta = [accent, gender, v.category].filter(Boolean).join(' · ');
    const avatar = genderEmoji(gender);
    const safeId = v.voice_id;
    const safeName = v.name.replace(/'/g, "\\'");
    return `
    <div class="voice-card">
      <div class="vc-top">
        <div class="vc-avatar">${avatar}</div>
        <div>
          <div class="vc-name">${v.name}</div>
        </div>
      </div>
      <div class="vc-meta">${meta}</div>
      <div class="vc-actions">
        <button class="btn ghost small flex1" onclick="previewVoice('${safeId}', '${safeName}')">▶ Preview</button>
        <button class="btn accent small flex1" onclick="useVoiceForTts('${safeId}')">Use in TTS</button>
      </div>
    </div>`;
  }).join('');
}

window.previewVoice = async (id, name) => {
  try {
    const blob = await apiBlob(`/v1/text-to-speech/${id}`, {
      method: 'POST',
      body: JSON.stringify({
        text: `Hi, I am ${name}. This is my voice preview.`,
        model_id: 'eleven_turbo_v2_5'
      })
    });
    const url = URL.createObjectURL(blob);
    new Audio(url).play();
  } catch(e) { toast(e.message, 'error'); }
};

window.useVoiceForTts = (id) => {
  $('ttsVoiceSelect').value = id;
  switchTab('tts');
};

$('voiceSearch').addEventListener('input', filterRenderVoices);
$('voiceCategoryFilter').addEventListener('change', filterRenderVoices);
$('refreshVoicesBtn').addEventListener('click', loadVoices);

// ─── CLONE VOICE LOGIC (RESTORED) ───
$('cloneVoiceBtn').addEventListener('click', async () => {
  const name = $('cloneName').value.trim();
  const desc = $('cloneDescription').value.trim();
  const files = Array.from($('cloneFiles').files || []);

  if (!name || files.length === 0) return toast('Name and files required', 'error');

  const btn = $('cloneVoiceBtn');
  btn.disabled = true;
  btn.textContent = '⏳ Cloning...';

  try {
    const form = new FormData();
    form.append('name', name);
    if (desc) form.append('description', desc);
    files.forEach(f => form.append('files', f));

    await apiFetch('/v1/voices/add', {
      method: 'POST',
      body: form,
      rawBody: true
    });

    toast('Voice cloned successfully!', 'success');
    $('cloneName').value = '';
    $('cloneDescription').value = '';
    $('cloneFiles').value = '';
    loadVoices();
  } catch (e) { toast(e.message, 'error'); }
  finally {
    btn.disabled = false;
    btn.textContent = 'Clone Voice';
  }
});

// ─── SPEECH SYNTHESIS (RESTORED FULL) ───
$('synthesizeBtn').addEventListener('click', async () => {
  const text = $('ttsText').value.trim();
  const voiceId = $('ttsVoiceSelect').value;
  const modelId = $('ttsModel').value;

  if (!text || !voiceId) return toast('Text and Voice required', 'error');

  const btn = $('synthesizeBtn');
  btn.disabled = true;
  btn.textContent = '⏳ Synthesizing...';

  try {
    const blob = await apiBlob(`/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      body: JSON.stringify({
        text,
        model_id: modelId,
        voice_settings: {
          stability: Number($('stability').value),
          similarity_boost: Number($('similarity').value),
          use_speaker_boost: $('speakerBoost').checked
        }
      }),
      headers: { 'Accept': 'audio/mpeg' }
    });

    const url = URL.createObjectURL(blob);
    $('audioPlayer').src = url;
    $('downloadLink').href = url;
    $('audioZone').classList.remove('hidden');
    $('audioPlaceholder').classList.add('hidden');
    
    const vName = $('ttsVoiceSelect').options[$('ttsVoiceSelect').selectedIndex].text;
    $('audioMeta').textContent = `Voice: ${vName} • ${(blob.size / 1024).toFixed(1)} KB`;
    
    addHistory('tts', text, url, blob);
    toast('Synthesis complete', 'success');
  } catch (e) { toast(e.message, 'error'); }
  finally {
    btn.disabled = false;
    btn.textContent = '🎙️ Synthesize Speech';
  }
});

// ─── SFX LOGIC (RESTORED) ───
$('generateSfxBtn').addEventListener('click', async () => {
  const prompt = $('sfxPrompt').value.trim();
  if (!prompt) return toast('Prompt required', 'error');

  const btn = $('generateSfxBtn');
  btn.disabled = true;
  btn.textContent = '⏳ Generating...';

  try {
    const blob = await apiBlob('/v1/sound-generation', {
      method: 'POST',
      body: JSON.stringify({
        text: prompt,
        duration_seconds: Number($('sfxDuration').value),
        prompt_influence: Number($('sfxInfluence').value)
      }),
      headers: { 'Accept': 'audio/mpeg' }
    });

    const url = URL.createObjectURL(blob);
    $('sfxPlayer').src = url;
    $('sfxResult').classList.remove('hidden');
    addHistory('sfx', prompt, url, blob);
    toast('SFX ready', 'success');
  } catch (e) { toast(e.message, 'error'); }
  finally {
    btn.disabled = false;
    btn.textContent = '🔊 Generate SFX';
  }
});

// ─── MUSIC LOGIC (RESTORED & ENHANCED) ───
let musicLyricsMode = 'instrumental';
let musicDuration = 30;

function initMusicUI() {
  const grid = $('musicCategories');
  grid.innerHTML = MUSIC_CATEGORIES.map(c => `
    <div class="category-card" onclick="$('musicPrompt').value='${c.name} style music, '">
      <img src="${c.img}">
      <div class="category-name">${c.name}</div>
    </div>
  `).join('');

  // Segmented Controls - Lyrics Mode
  document.querySelectorAll('.seg-btn:not(.duration-btn)').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.seg-btn:not(.duration-btn)').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      musicLyricsMode = e.target.dataset.val;
      
      if (musicLyricsMode === 'custom') {
        $('customLyricsContainer').classList.remove('hidden');
      } else {
        $('customLyricsContainer').classList.add('hidden');
      }
    });
  });

  // Segmented Controls - Duration
  document.querySelectorAll('.duration-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.duration-btn').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      musicDuration = parseInt(e.target.dataset.val, 10);
      const input = $('musicDurationInput');
      if (input) input.value = musicDuration;
      
      // Update cost estimate (15 credits per second)
      $('musicCost').textContent = musicDuration * 15;
    });
  });

  const durationInput = $('musicDurationInput');
  if (durationInput) {
    durationInput.addEventListener('input', (e) => {
      const raw = parseInt(e.target.value, 10);
      const safe = Number.isFinite(raw) ? Math.min(Math.max(raw, 3), 600) : 30;
      musicDuration = safe;
      durationInput.value = safe;
      document.querySelectorAll('.duration-btn').forEach(b => b.classList.remove('active'));
      $('musicCost').textContent = musicDuration * 15;
    });
  }
}

$('generateMusicBtn').addEventListener('click', async () => {
  const prompt = $('musicPrompt').value.trim();
  if (!prompt) return toast('Please describe the music you want', 'error');

  const lyrics = $('musicLyrics').value.trim();
  if (musicLyricsMode === 'custom' && !lyrics) {
    return toast('Please enter custom lyrics', 'error');
  }

  const btn = $('generateMusicBtn');
  btn.disabled = true;
  btn.innerHTML = '⏳ Generating...';

  try {
    const safeDuration = Math.min(Math.max(musicDuration, 3), 600);
    const promptWithLyrics = musicLyricsMode === 'custom'
      ? `${prompt}\nLyrics:\n${lyrics}`
      : musicLyricsMode === 'auto'
        ? `${prompt}\nInclude vocals with coherent lyrics.`
        : prompt;

    const payload = {
      prompt: promptWithLyrics,
      music_length_ms: safeDuration * 1000,
      model_id: 'music_v1',
      force_instrumental: musicLyricsMode === 'instrumental'
    };

    const blob = await apiBlob('/v1/music?output_format=mp3_44100_128', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Accept': 'audio/mpeg' }
    });

    const url = URL.createObjectURL(blob);
    $('musicPlayer').src = url;
    $('musicDownloadLink').href = url;
    
    // Update UI
    $('musicOutTitle').textContent = prompt.split(' ').slice(0, 4).join(' ') + '...';
    $('musicOutDesc').textContent = `${musicLyricsMode.charAt(0).toUpperCase() + musicLyricsMode.slice(1)} • ${safeDuration}s`;
    
    $('musicZone').classList.remove('hidden');
    $('musicPlaceholder').classList.add('hidden');
    
    addHistory('music', prompt, url, blob);
    toast('Music generated successfully!', 'success');
  } catch (e) { 
    toast(e.message, 'error'); 
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span style="font-size:18px; margin-right:8px">🎵</span> Generate Music';
  }
});

// ─── HISTORY & OTHER ───
function addHistory(type, text, url, blob) {
  const entry = { type, text, url, size: blob.size, ts: new Date() };
  generationHistory.unshift(entry);
  $('historyCount').textContent = generationHistory.length;
  renderHistory();
}

function renderHistory() {
  const list = $('historyList');
  if (generationHistory.length === 0) return;
  list.innerHTML = generationHistory.map(h => `
    <div class="card glass-panel mb-3">
      <div class="row space-between mb-2">
        <span class="micro">${h.type.toUpperCase()} • ${h.ts.toLocaleTimeString()}</span>
        <span class="micro">${(h.size / 1024).toFixed(1)} KB</span>
      </div>
      <div class="mb-3 micro" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis">${h.text}</div>
      <audio src="${h.url}" controls style="width:100%; height:32px"></audio>
    </div>
  `).join('');
}

// Sliders val update
['stability', 'similarity', 'sfxInfluence'].forEach(id => {
  const input = $(id);
  if (input) input.addEventListener('input', () => $(id + 'Val').textContent = Number(input.value).toFixed(2));
});

$('enhanceNowBtn').addEventListener('click', () => {
  const ta = $('ttsText');
  const text = ta.value.trim();
  if (!text) return toast('Enter some text first', 'error');

  // Split into sentences and assign varied expressive tags
  const emotionTags = ['[energetic]', '[excited]', '[happy]', '[curious]', '[thoughtful]', '[confident]'];
  const sentences = text
    .replace(/([.!?])\s+/g, '$1\n')
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);

  const enhanced = sentences.map((s, i) => {
    const tag = emotionTags[i % emotionTags.length];
    // Don't double-tag if sentence already starts with a tag
    if (/^\[[\w\s]+\]/.test(s)) return s;
    return `${tag} ${s}`;
  }).join(' ');

  ta.value = enhanced;
  const len = ta.value.length;
  $('charCount').textContent = `${len.toLocaleString()} / 5,000`;
  toast('Text enhanced with expression tags ✨', 'success');
});

// Init
(function init() {
  initMusicUI();
  if (getKey()) connectAccount();
  switchTab('dashboard');
})();
