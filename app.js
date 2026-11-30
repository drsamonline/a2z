/* a2z — file tools in the browser. Author details first. */
const AUTHOR_NAME = 'Dr. Sohil Momin';
const AUTHOR_WEBSITE = 'https://drsamonline.github.io';

const input = document.getElementById('file-input');
const dropZone = document.getElementById('drop-zone');
const fileList = document.getElementById('file-list');
const queueWrap = document.getElementById('queue-wrap');
const actionSelect = document.getElementById('action-select');
const formatSelect = document.getElementById('format-select');
const formatWrap = document.getElementById('format-wrap');
const qualityWrap = document.getElementById('quality-wrap');
const qualitySelect = document.getElementById('quality-select');
const levelWrap = document.getElementById('level-wrap');
const audioWrap = document.getElementById('audio-wrap');
const targetWrap = document.getElementById('target-wrap');
const targetSize = document.getElementById('target-size');
const audioSelect = document.getElementById('audio-select');
const processButton = document.getElementById('process-button');
const statusBox = document.getElementById('status');
const results = document.getElementById('results');
const downloadAllButton = document.getElementById('download-all');
const clearButton = document.getElementById('clear-files');
const notice = document.getElementById('notice');
const engineLine = document.getElementById('engine-line');

let files = [];
let outputFiles = [];
let level = 'balanced';
let reproducible = false;
let activeJob = null;

/* D6 — keeping the queue between visits is off by default. The privacy promise is that
 * nothing persists unless you ask, so the switch is the user's and the default is off.
 * What is stored is a name, a size and the last-modified stamp of each queued file —
 * never the bytes, which are re-picked by the browser and cannot be read back anyway. */
const QUEUE_KEY = 'a2z.queue.v1';

function rememberQueue() {
  const toggle = document.getElementById('remember-queue');
  if (!toggle || !toggle.checked) return;
  try {
    const entries = files.map(file => ({ name: file.name, size: file.size, lastModified: file.lastModified }));
    if (entries.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(entries));
    else localStorage.removeItem(QUEUE_KEY);
  } catch (_) { /* a full or blocked localStorage is not an error worth showing */ }
}

function forgetQueue() {
  try { localStorage.removeItem(QUEUE_KEY); } catch (_) { /* nothing to forget */ }
}

function restoreQueue() {
  const toggle = document.getElementById('remember-queue');
  let entries = [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (raw) entries = JSON.parse(raw);
  } catch (_) { entries = []; }
  if (!Array.isArray(entries) || !entries.length) return;
  if (toggle) toggle.checked = true;
  const note = document.getElementById('restore-note');
  if (note) {
    note.textContent = 'Last visit had ' + entries.length + ' file' + (entries.length === 1 ? '' : 's') +
      ' queued: ' + entries.map(entry => entry.name).join(', ') + '. Add them again to continue — the bytes were never stored.';
    note.classList.remove('hidden');
  }
}

/* A3 — progress. The worker reports per entry; the bar and the text both follow it. */
const progressWrap = document.getElementById('progress-wrap');
const progressBar = document.getElementById('progress-bar');
const progressText = document.getElementById('progress-text');
const cancelButton = document.getElementById('cancel-run');

function reportProgress(label) {
  return ({ done, total, label: step }) => {
    if (!progressWrap) return;
    progressWrap.classList.remove('hidden');
    const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
    if (progressBar) {
      progressBar.value = pct;
      progressBar.textContent = pct + '%';
    }
    if (progressText) progressText.textContent = `${label} — ${step || 'working'} (${pct}%)`;
  };
}

function hideProgress() {
  if (progressWrap) progressWrap.classList.add('hidden');
  if (progressBar) progressBar.value = 0;
  if (progressText) progressText.textContent = '';
}

if (cancelButton) {
  cancelButton.addEventListener('click', () => {
    if (activeJob) {
      activeJob.cancel();
      setStatus(I18n.t('st.stopping'), 'info');
    }
  });
}

// compression.js takes `data`; the worker carries `bytes` so buffers can be transferred.
function toZipEntries(entries) {
  return entries.map(entry => ({ name: entry.name, data: entry.bytes, date: entry.date }));
}

/* A1 — stated ceilings. A browser tab has a memory budget, and a page that attempts a
 * 4 GB archive without saying so is a page that dies mid-run and takes the user's work
 * with it. These are the numbers the UI shows and the code enforces; the unpacked total
 * is the one that matters most, because a small archive can expand enormously. */
const LIMITS = {
  file: 250 * 1024 * 1024,
  selection: 750 * 1024 * 1024,
  unpacked: 500 * 1024 * 1024,
  // A count ceiling as well as a size one: 2,000 rows is a DOM nobody can scroll, and a
  // ZIP cannot hold more than 65,535 entries anyway (see Compression.MAX_ENTRIES).
  files: 500
};

/* ---------------------------------------------------------------- file types */

const textExt = new Set(['html', 'htm', 'xhtml', 'css', 'scss', 'less', 'js', 'mjs', 'cjs', 'json', 'jsonl', 'ndjson', 'map', 'txt', 'text', 'xml', 'svg', 'xsl', 'xslt', 'xsd', 'rss', 'atom', 'wsdl', 'plist', 'md', 'markdown', 'mdx', 'rst', 'adoc', 'tex', 'csv', 'tsv', 'yaml', 'yml', 'toml', 'sql', 'ts', 'tsx', 'jsx', 'vue', 'svelte', 'astro', 'graphql', 'gql', 'sh', 'bash', 'zsh', 'py', 'pyw', 'ipynb', 'java', 'c', 'h', 'cpp', 'hpp', 'cc', 'hh', 'cxx', 'hxx', 'go', 'rs', 'php', 'rb', 'erb', 'kt', 'kts', 'swift', 'dart', 'scala', 'sc', 'cs', 'fs', 'fsx', 'vb', 'pl', 'pm', 'lua', 'r', 'jl', 'ex', 'exs', 'clj', 'cljs', 'cljc', 'edn', 'sol', 'move', 'proto', 'thrift', 'prisma', 'ini', 'cfg', 'conf', 'env', 'properties', 'log', 'diff', 'patch', 'lock']);
const imageExt = new Set(['jpg', 'jpeg', 'jpe', 'jfif', 'pjpeg', 'pjp', 'png', 'apng', 'webp', 'avif', 'bmp', 'dib', 'gif', 'svg', 'svgz', 'ico', 'cur', 'tif', 'tiff', 'heic', 'heif', 'jxl', 'jp2', 'j2k', 'jpf', 'jpx', 'jpm', 'mj2', 'psd', 'raw', 'dng', 'cr2', 'cr3', 'nef', 'nrw', 'arw', 'orf', 'rw2', 'raf', 'pef']);
const audioExt = new Set(['wav', 'wave', 'mp3', 'mp2', 'mpga', 'm4a', 'm4b', 'm4p', 'aac', 'adts', 'ogg', 'oga', 'opus', 'flac', 'aiff', 'aif', 'aifc', 'caf', 'amr', '3gp', '3g2', 'mid', 'midi', 'mka', 'wma', 'alac', 'ape', 'wv', 'tta', 'dsf', 'dff', 'mogg']);
const officeExt = new Set(['doc', 'docx', 'docm', 'dot', 'dotx', 'dotm', 'xls', 'xlsx', 'xlsm', 'xlsb', 'xlt', 'xltx', 'xltm', 'xlam', 'ppt', 'pptx', 'pptm', 'pps', 'ppsx', 'ppsm', 'pot', 'potx', 'potm', 'ppam', 'sldx', 'sldm', 'odt', 'ods', 'odp', 'odg', 'odf', 'ott', 'ots', 'otp', 'odm', 'oth', 'rtf']);
const zipContainerExt = new Set(['docx', 'docm', 'dotx', 'dotm', 'xlsx', 'xlsm', 'xlsb', 'xltx', 'xltm', 'xlam', 'pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm', 'ppam', 'sldx', 'sldm', 'odt', 'ods', 'odp', 'odg', 'odf', 'ott', 'ots', 'otp', 'odm', 'oth', 'epub', 'cbz', 'jar', 'war', 'ear', 'apk', 'aab', 'kmz', 'xpi', 'crx', 'vsix', 'whl', 'nupkg']);
const legacyOfficeExt = new Set(['doc', 'xls', 'ppt', 'rtf']);

const extOf = name => (name.split('.').pop() || '').toLowerCase();
const prettySize = bytes => Compression.human(bytes);
const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
} [ch]));

function setStatus(message, kind = 'info') {
  statusBox.classList.remove('hidden', 'bg-red-50', 'text-red-700', 'bg-emerald-50', 'text-emerald-800', 'bg-violet-50', 'text-violet-800');
  const style = kind === 'error' ? ['bg-red-50', 'text-red-700'] : kind === 'success' ? ['bg-emerald-50', 'text-emerald-800'] : ['bg-violet-50', 'text-violet-800'];
  statusBox.classList.add(...style);
  statusBox.textContent = message;
}

function resetResults() {
  outputFiles = [];
  results.innerHTML = '';
  results.classList.add('hidden');
  downloadAllButton.classList.add('hidden');
  statusBox.classList.add('hidden');
}

function addFiles(list) {
  const refused = [];
  for (const file of list) {
    if (file.size > LIMITS.file) {
      refused.push(`${file.name} is ${prettySize(file.size)} — over the ${prettySize(LIMITS.file)} per-file limit`);
      continue;
    }
    if (files.some(existing => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified)) continue;
    if (files.length >= LIMITS.files) {
      refused.push(`${file.name} was not added — ${LIMITS.files} files is the most this page will queue`);
      continue;
    }
    const projected = files.reduce((sum, existing) => sum + existing.size, 0) + file.size;
    if (projected > LIMITS.selection) {
      refused.push(`adding ${file.name} would take the queue to ${prettySize(projected)} — over the ${prettySize(LIMITS.selection)} selection limit`);
      continue;
    }
    files.push(file);
  }
  resetResults();
  renderFiles();
  rememberQueue();
  if (refused.length) setStatus(refused.join('. ') + '. Nothing was added for those files.', 'error');
}

function renderFiles() {
  fileList.innerHTML = '';
  queueWrap.classList.toggle('hidden', files.length === 0);
  clearButton.classList.toggle('hidden', files.length === 0);
  updateProcessAvailability();
  document.getElementById('file-count').textContent = files.length ? `(${files.length})` : '';
  document.getElementById('total-size').textContent = files.length ? `${prettySize(files.reduce((sum, file) => sum + file.size, 0))} total` : '';
  files.forEach((file, index) => {
    const extension = extOf(file.name) || 'FILE';
    const row = document.createElement('div');
    row.className = 'file-row flex items-center gap-3 rounded-xl border border-[#eeeef4] bg-white px-3 py-3';
    row.innerHTML = `<span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f2f1ff] text-[10px] font-extrabold uppercase tracking-wide text-[#5b4bdb]">${escapeHtml(extension.slice(0, 5))}</span><span class="min-w-0 flex-1"><b class="block truncate text-sm font-semibold text-slate-800">${escapeHtml(file.name)}</b><small class="text-xs text-slate-500">${prettySize(file.size)} · ${escapeHtml(file.type || 'unknown type')}</small></span><button type="button" aria-label="Remove ${escapeHtml(file.name)}" class="remove-file grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"><svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5.3 5.3a1 1 0 0 1 1.4 0L10 8.6l3.3-3.3a1 1 0 1 1 1.4 1.4L11.4 10l3.3 3.3a1 1 0 0 1-1.4 1.4L10 11.4l-3.3 3.3a1 1 0 0 1-1.4-1.4L8.6 10 5.3 6.7a1 1 0 0 1 0-1.4Z"/></svg></button>`;
    row.querySelector('.remove-file').addEventListener('click', () => {
      files.splice(index, 1);
      resetResults();
      renderFiles();
    });
    fileList.appendChild(row);
  });
}

/* --------------------------------------------------------------- drop targets */

function wireDropZone(zone, inputElement, onFiles) {
  // The zone is a <label for>, so a click and a keyboard activation both open the picker
  // natively — one path, no double-open, and no role="button" wrapping a focusable input
  // (which axe flags as nested-interactive).
  inputElement.addEventListener('change', event => {
    onFiles(event.target.files);
    inputElement.value = '';
  });
  ['dragenter', 'dragover'].forEach(type => zone.addEventListener(type, event => {
    event.preventDefault();
    zone.classList.add('drop-active');
  }));
  ['dragleave', 'drop'].forEach(type => zone.addEventListener(type, event => {
    event.preventDefault();
    zone.classList.remove('drop-active');
  }));
  zone.addEventListener('drop', event => onFiles(event.dataTransfer.files));
}

wireDropZone(dropZone, input, addFiles);

clearButton.addEventListener('click', () => {
  files = [];
  resetResults();
  renderFiles();
  forgetQueue();
});

const rememberToggle = document.getElementById('remember-queue');
if (rememberToggle) {
  rememberToggle.addEventListener('change', () => {
    if (rememberToggle.checked) rememberQueue();
    else forgetQueue();
  });
}
restoreQueue();

document.querySelectorAll('.tool-pick').forEach(button => button.addEventListener('click', () => {
  actionSelect.value = button.dataset.tool;
  qualitySelect.value = '';
  formatSelect.value = '';
  updateOptions();
  document.getElementById('tools').scrollIntoView({
    behavior: 'smooth',
    block: 'center'
  });
}));

document.querySelectorAll('.level-pick').forEach(button => button.addEventListener('click', () => {
  level = button.dataset.level;
  updateOptions();
}));

const reproducibleToggle = document.getElementById('reproducible');
if (reproducibleToggle) {
  reproducibleToggle.addEventListener('change', () => {
    reproducible = reproducibleToggle.checked;
  });
}

// A7 — one fixed timestamp for every entry, so two runs over the same files produce the
// same bytes. Without it a ZIP carries the build time and nothing can be hashed or diffed.
const REPRODUCIBLE_DATE = new Date(Date.UTC(1980, 0, 1, 0, 0, 0));
function entryDate() {
  return reproducible ? REPRODUCIBLE_DATE : undefined;
}

/* ------------------------------------------------------------------- options */

const NOTICES = {
  auto: 'Smart optimize picks an action per file from its extension: images convert, audio goes to Opus, text and code minify, PDFs re-save, ZIP-based packages recompress, and anything else is gzipped. If a browser codec is unavailable, the file is preserved rather than lost.',
  image: 'JPG, PNG, WebP, AVIF, BMP, GIF, SVG, TIFF, HEIC/HEIF, JPEG 2000 and camera RAW extensions are recognized. Conversion depends on browser image decoding; unsupported inputs are preserved.',
  audio: 'Common audio formats are decoded and recorded as Opus where supported. Codec availability depends on your browser and the source file.',
  minify: 'Supported markup, JSON, stylesheets and scripts are processed locally. Script minification is conservative; review output before publishing.',
  pdf: 'PDFs are re-saved locally with object streams. This may not reduce file size; scanned pages are not recompressed.',
  office: 'Modern Office, OpenDocument and other ZIP-based packages are unpacked and recompressed entry by entry at the level you chose. Legacy Office files and RTF are preserved inside a ZIP; document contents are not converted.',
  zip: 'Selected files are bundled into one ZIP. Each entry is deflated at your chosen level; entries that are already compressed are stored so the archive does not waste time or bytes on them.',
  gzip: 'Each file becomes its own .gz. This is the format web servers and log pipelines expect, and it keeps the original name and timestamp inside the header.',
  deflate: 'Each file becomes a .zz holding a zlib stream — the same bytes an HTTP body carries. Decompress it here with “Decompress .gz / .zz”, or anywhere that speaks zlib.',
  unzip: 'Every entry in each ZIP is written back out, keeping the folder structure inside the archive. Entry names are sanitised so nothing can be written outside the download.',
  gunzip: 'gzip and zlib streams are detected from their header bytes, not their name, then decompressed. A file that is neither is reported rather than guessed at.',
  dr: 'A .dr file is read by the Ziptastic panel below: header, block table and manifest digest. Payloads are not decoded — that needs the native engine.'
};

const LEVEL_ACTIONS = new Set(['zip', 'gzip', 'deflate', 'office', 'auto']);

function updateOptions() {
  const action = actionSelect.value;
  const needsImageOptions = ['auto', 'image'].includes(action);
  const hasAction = Boolean(action);
  qualityWrap.classList.toggle('hidden', !needsImageOptions);
  formatWrap.classList.toggle('hidden', !needsImageOptions || !qualitySelect.value);
  levelWrap.classList.toggle('hidden', !LEVEL_ACTIONS.has(action));
  if (audioWrap) audioWrap.classList.toggle('hidden', action !== 'audio');
  if (targetWrap) targetWrap.classList.toggle('hidden', action !== 'image');
  notice.classList.toggle('hidden', !hasAction);
  notice.textContent = NOTICES[action] || NOTICES.auto;
  document.querySelectorAll('.level-pick').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.level === level));
  });
  updateProcessAvailability();
}

function updateProcessAvailability() {
  // Only the explicit Image action needs a format and a quality chosen. Smart optimize
  // picks them itself, and requiring them left the Run button disabled with no control on
  // screen that could satisfy it — a dead end with no message.
  const needsImageOptions = actionSelect.value === 'image';
  processButton.disabled = files.length === 0 || !actionSelect.value ||
    (needsImageOptions && (!qualitySelect.value || !formatSelect.value));
}

actionSelect.addEventListener('change', () => {
  qualitySelect.value = '';
  formatSelect.value = '';
  updateOptions();
});
qualitySelect.addEventListener('change', () => {
  formatSelect.value = '';
  updateOptions();
});
formatSelect.addEventListener('change', updateOptions);
updateOptions();

/* ------------------------------------------------------------------ download */

function downloadBlob(blob, filename) {
  // export-kit is the fleet's save path; the anchor below is the fallback for the case
  // where it is missing or refuses the blob.
  if (typeof Export !== 'undefined' && Export.blob) {
    try {
      Export.blob(filename, blob, blob.type || 'application/octet-stream');
      return;
    } catch (_) { /* fall through */ }
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function baseName(name) {
  const clean = String(name).split('/').pop();
  return clean.replace(/\.[^.]+$/, '') || clean;
}

/* Two files can share a name — a photo from each of two folders is the ordinary case. Two
 * outputs sharing one name is not: the second download overwrites the first, and a ZIP with
 * duplicate entries loses one on extraction. Names are made unique per run. */
function uniqueName(name, taken) {
  if (!taken.has(name)) return name;
  // Split at the *first* dot, so photo.txt.gz becomes photo-2.txt.gz rather than
  // photo.txt-2.gz — the number belongs to the name, not to the last extension.
  const dot = name.indexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const suffix = dot > 0 ? name.slice(dot) : '';
  for (let n = 2; n < 10000; n++) {
    const candidate = stem + '-' + n + suffix;
    if (!taken.has(candidate)) return candidate;
  }
  return stem + '-' + Date.now() + suffix;
}

function outputName(name, extension) {
  return `${baseName(name)}.${extension}`;
}

function fileBlob(file) {
  return file.arrayBuffer().then(buffer => new Blob([buffer], {
    type: file.type || 'application/octet-stream'
  }));
}

function bytesBlob(bytes, type) {
  return new Blob([bytes], {
    type: type || 'application/octet-stream'
  });
}

function getAction(file) {
  if (actionSelect.value !== 'auto') return actionSelect.value;
  const ext = extOf(file.name);
  if (ext === 'dr') return 'dr';
  if (imageExt.has(ext)) return 'image';
  if (audioExt.has(ext)) return 'audio';
  if (textExt.has(ext)) return 'minify';
  if (ext === 'pdf') return 'pdf';
  if (zipContainerExt.has(ext)) return 'office';
  if (['zip', 'gz', 'tgz', 'zz'].includes(ext)) return 'unzip';
  return 'gzip';
}

/* ------------------------------------------------------------------ actions */

/* A canvas is not unbounded. Safari clamps it around 16.7 MP and, when it does, the
 * assignment to canvas.width silently yields a smaller canvas — so the "conversion"
 * produces a cropped image and reports it as a success. The clamp is checked rather than
 * assumed, and a ceiling above which browsers are known to be unreliable is stated. */
const MAX_PIXELS = 100000000; // 100 MP: above this, every browser is on its own

/* Loading an image used to be `await image.decode()`, which for a file that is not really
 * an image does not always reject — it can simply never settle. The run then hung with the
 * Run button disabled and no error row, which is the worst of both. `onerror` plus a
 * timeout means a broken file fails as a broken file. */
async function loadImage(url, timeoutMs) {
  const image = new Image();
  const limit = timeoutMs || 20000;
  const settled = new Promise((resolve, reject) => {
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('This file could not be decoded as an image. It may be corrupt, or a format this browser cannot read — the original is untouched.'));
  });
  image.src = url;
  const timedOut = new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error('The browser did not finish decoding this image within ' + Math.round(limit / 1000) + ' seconds. Nothing was written.')), limit);
  });
  await Promise.race([settled, timedOut]);
  // onload already proves it decodes; decode() only sharpens the error where it is supported.
  try { await image.decode(); } catch (_) { /* the load event was enough */ }
  return image;
}

async function convertImage(file) {
  // Smart optimize does not ask for a format or a quality; it uses these.
  const chosenFormat = formatSelect.value || 'jpeg';
  const chosenQuality = Number(qualitySelect.value) || 0.82;
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const natural = image.naturalWidth * image.naturalHeight;
    if (natural > MAX_PIXELS) {
      throw new Error('This image is ' + image.naturalWidth + '×' + image.naturalHeight + ' (' +
        Math.round(natural / 1000000) + ' MP), over the ' + (MAX_PIXELS / 1000000) +
        ' MP this page will draw. Browsers crop silently above their canvas limit, so nothing was written.');
    }
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    // The assignment can be clamped. If it was, the output would be a crop, not a conversion.
    if (canvas.width !== image.naturalWidth || canvas.height !== image.naturalHeight) {
      throw new Error('This browser capped the canvas at ' + canvas.width + '×' + canvas.height +
        ' for a ' + image.naturalWidth + '×' + image.naturalHeight + ' image, so the result would be cropped. Nothing was written.');
    }
    const context = canvas.getContext('2d', {
      alpha: true
    });
    if (!context) throw new Error('Your browser could not create an image canvas.');
    if (chosenFormat === 'jpeg') {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0);
    const mime = `image/${chosenFormat === 'jpeg' ? 'jpeg' : chosenFormat}`;
    const encode = quality => new Promise((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('This image format is not supported by your browser.')), mime, quality));
    const budget = targetSize && targetSize.value ? Number(targetSize.value) * 1024 : 0;
    let blob;
    let usedQuality = chosenQuality;
    let note;
    if (budget > 0) {
      // C2 — the highest quality that still fits. Seven encoder calls at the very worst.
      let low = 0.2;
      let high = 0.95;
      blob = await encode(high);
      usedQuality = high;
      if (blob.size > budget) {
        for (let step = 0; step < 6 && high - low > 0.02; step++) {
          const mid = (low + high) / 2;
          const attempt = await encode(mid);
          if (attempt.size <= budget) {
            blob = attempt;
            usedQuality = mid;
            low = mid;
          } else {
            high = mid;
          }
        }
      }
      note = blob.size <= budget ?
        `fits ${Math.round(budget / 1024)} KB at quality ${Math.round(usedQuality * 100)}%` :
        `could not reach ${Math.round(budget / 1024)} KB — smallest was ${prettySize(blob.size)} at quality ${Math.round(usedQuality * 100)}%`;
    } else {
      blob = await encode(usedQuality);
    }
    if (blob.type !== mime) throw new Error('Your browser cannot create that image format. Try JPEG or PNG.');
    if (!blob.size) throw new Error('The browser produced an empty image — it may have hit its canvas limit. Nothing was written.');
    return {
      blob,
      name: outputName(file.name, chosenFormat === 'jpeg' ? 'jpg' : chosenFormat),
      note: note
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ------------------------------------------------------------------ minify
 *
 * The first version of this collapsed `\s+` across the whole file, which is fine for
 * JSON and wrong for everything else: `content: "a  b"`, a `url()` with spaces, the inside
 * of `<pre>`, and a JS string literal all lost their whitespace. A minifier that changes
 * what the file *means* is worse than no minifier, so this one scans first and only
 * collapses whitespace in the places where whitespace carries no meaning.
 *
 * `protect()` returns the regions that must survive verbatim, as [start, end) pairs. The
 * collapse then runs only between them.
 */

function protectRegions(text, patterns) {
  const regions = [];
  let index = 0;
  while (index < text.length) {
    let matched = null;
    for (const pattern of patterns) {
      pattern.lastIndex = index;
      const match = pattern.exec(text);
      if (match && (!matched || match.index < matched.index)) matched = match;
    }
    if (!matched) break;
    regions.push([matched.index, matched.index + matched[0].length]);
    index = matched.index + matched[0].length;
  }
  return regions;
}

function collapseOutside(text, regions, collapse) {
  let out = '';
  let at = 0;
  for (const [start, end] of regions) {
    out += collapse(text.slice(at, start));
    out += text.slice(start, end);
    at = end;
  }
  out += collapse(text.slice(at));
  return out;
}

const CSS_PROTECTED = [
  /"(?:[^"\\]|\\.)*"/g,          // "…"  — spaces inside are part of the value
  /'(?:[^'\\]|\\.)*'/g,          // '…'
  /url\([^)]*\)/gi               // url( … ) — spaces inside are part of the value
];

const HTML_RAW_BLOCKS = [
  /<pre\b[\s\S]*?<\/pre>/gi,
  /<textarea\b[\s\S]*?<\/textarea>/gi,
  /<script\b[\s\S]*?<\/script>/gi,
  /<style\b[\s\S]*?<\/style>/gi
];

const JS_PROTECTED = [
  /`(?:[^`\\]|\\.)*`/g,          // template literals
  /"(?:[^"\\]|\\.)*"/g,
  /'(?:[^'\\]|\\.)*'/g
];

/* Comments are removed only from the chunks *between* protected regions, so a `//` inside
 * a string and a `/*` inside a CSS value survive. Removing them globally was the bug in the
 * first pass: it stripped the comments and then left the strings alone, which is right, but
 * protecting the comments as well meant they were never removed at all. */

function minifyCss(text) {
  const regions = protectRegions(text, CSS_PROTECTED);
  return collapseOutside(text, regions, chunk =>
    chunk.replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s*([{}:;,>+~])\s*/g, '$1')
  ).replace(/;}/g, '}').trim();
}

function minifyHtml(text) {
  const regions = protectRegions(text, HTML_RAW_BLOCKS);
  return collapseOutside(text, regions, chunk =>
    chunk.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/[\t\r\n]+/g, ' ').trim()
  ).trim();
}

function minifyJs(text) {
  const regions = protectRegions(text, JS_PROTECTED);
  return collapseOutside(text, regions, chunk =>
    chunk.replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/[\t\r]+/g, '')
      .replace(/\n{2,}/g, '\n')
  ).trim();
}

function minifyText(text, ext) {
  if (['json', 'ipynb', 'map'].includes(ext)) return JSON.stringify(JSON.parse(text));
  if (['jsonl', 'ndjson'].includes(ext)) return text.split(/\r?\n/).map(line => line.trim() ? JSON.stringify(JSON.parse(line)) : '').filter(Boolean).join('\n');
  if (['html', 'htm', 'xhtml', 'xml', 'svg', 'xsl', 'xslt', 'xsd', 'rss', 'atom', 'wsdl', 'plist', 'vue', 'svelte'].includes(ext)) return minifyHtml(text);
  if (['css', 'scss', 'less'].includes(ext)) return minifyCss(text);
  if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx'].includes(ext)) return minifyJs(text);
  return text;
}

async function minifyFile(file) {
  const ext = extOf(file.name);
  if (!textExt.has(ext)) throw new Error('This file is not a supported text, markup or code format. Choose Smart optimize or ZIP to preserve it.');
  const result = minifyText(await file.text(), ext);
  return {
    blob: new Blob([result], {
      type: file.type || 'text/plain'
    }),
    name: outputName(file.name, ext)
  };
}

async function transcodeAudio(file) {
  const candidates = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus'];
  const mime = candidates.find(type => window.MediaRecorder && MediaRecorder.isTypeSupported(type));
  if (!mime) throw new Error('Opus recording is not supported by this browser. Try Chrome or Firefox, or use ZIP to bundle the original.');
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) throw new Error('This browser does not support audio decoding.');
  const context = new AudioCtx();
  try {
    const decoded = await context.decodeAudioData(await file.arrayBuffer());
    const destination = context.createMediaStreamDestination();
    const source = context.createBufferSource();
    source.buffer = decoded;
    source.connect(destination);
    // C4 — the bitrate is the user's call, not a constant. 96 kbps was hard-coded.
    const bitsPerSecond = Number(audioSelect && audioSelect.value ? audioSelect.value : 96000);
    const recorder = new MediaRecorder(destination.stream, {
      mimeType: mime,
      audioBitsPerSecond: bitsPerSecond
    });
    const chunks = [];
    const finished = new Promise((resolve, reject) => {
      recorder.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => reject(new Error('Audio conversion failed.'));
      recorder.onstop = () => resolve(new Blob(chunks, {
        type: mime
      }));
    });
    recorder.start();
    source.start();
    await new Promise((resolve, reject) => {
      source.onended = resolve;
      source.addEventListener('error', () => reject(new Error('Could not decode this audio file.')), {
        once: true
      });
    });
    recorder.stop();
    const blob = await finished;
    return {
      blob,
      name: outputName(file.name, (mime.startsWith('audio/ogg') ? 'opus' : 'webm')),
      note: `${Math.round(bitsPerSecond / 1000)} kbps Opus`
    };
  } finally {
    await context.close();
  }
}

/* pdf-lib is 517 KB — more than everything else on the page put together. It is fetched
 * when a PDF is actually optimised, not on the way in. `defer` would have downloaded it on
 * every visit and called that lazy, which is why this injects the tag instead. */
let pdfLibLoading = null;

function waitForPdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  if (pdfLibLoading) return pdfLibLoading;
  pdfLibLoading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'vendor/pdf-lib.min.js';
    script.async = true;
    script.onload = () => window.PDFLib ?
      resolve(window.PDFLib) :
      reject(new Error('pdf-lib loaded but did not register. Try ZIP to preserve the original.'));
    script.onerror = () => {
      pdfLibLoading = null;
      reject(new Error('PDF support could not be loaded. Check that vendor/pdf-lib.min.js is present, or choose ZIP to preserve the original.'));
    };
    document.head.appendChild(script);
  });
  return pdfLibLoading;
}

async function optimizePdf(file) {
  const PDFLib = await waitForPdfLib();
  const source = new Uint8Array(await file.arrayBuffer());
  let pdf;
  try {
    pdf = await PDFLib.PDFDocument.load(source);
  } catch (error) {
    throw new Error('This file could not be read as a PDF (' + (error.message || 'parse error') + '). Nothing was written — choose ZIP to keep the original.');
  }
  // pdf-lib is lenient enough to "load" a file that is not a PDF at all and hand back a
  // document with no pages; saving that produces a small, valid, empty PDF and reports a
  // result. An empty document is not the user's document, so it is refused.
  let pageCount = 0;
  try { pageCount = pdf.getPageCount(); } catch (_) { pageCount = 0; }
  if (!pageCount) {
    throw new Error('This PDF has no readable pages, so it is probably corrupt. Nothing was written — choose ZIP to keep the original.');
  }
  const bytes = await pdf.save({
    useObjectStreams: true,
    addDefaultPage: false
  });
  return {
    blob: new Blob([bytes], {
      type: 'application/pdf'
    }),
    name: outputName(file.name, 'pdf')
  };
}

async function repackOffice(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (legacyOfficeExt.has(extOf(file.name))) {
    const archived = await inWorkerOrHere('zip', {
      entries: [{ name: file.name, bytes, date: entryDate() }],
      level,
      smart: true
    }, reportProgress(file.name));
    return {
      blob: bytesBlob(archived, 'application/zip'),
      name: outputName(file.name, 'zip')
    };
  }
  // The worker takes ownership of the buffer it is given (transferables), which detaches
  // this one — so the size is recorded first and a copy goes to the worker. Comparing
  // against a detached view reads 0 and "returns the original unchanged", which is an
  // empty file with a success message.
  const originalSize = bytes.length;
  const repacked = await inWorkerOrHere('repack', { bytes: bytes.slice(), level, smart: true }, reportProgress(file.name));
  // Recompressing a package only helps if it actually got smaller; a package that grew is
  // handed back untouched, so the action never makes a document worse.
  if (repacked.length >= originalSize) {
    return {
      blob: bytesBlob(bytes, file.type || 'application/octet-stream'),
      name: file.name,
      note: 'already at its smallest — returned unchanged'
    };
  }
  return {
    blob: bytesBlob(repacked, file.type || 'application/zip'),
    name: outputName(file.name, extOf(file.name) || 'zip')
  };
}

// A2 — every expensive call goes through the worker when one can be created, and falls
// back to the same function on the main thread when it cannot (`file://` origins).
async function inWorkerOrHere(op, payload, onProgress) {
  const job = Engine.available() ? Engine.submit(op, payload, { onProgress }) : null;
  if (job) {
    activeJob = job;
    try {
      return await job.promise;
    } catch (error) {
      // A cancelled job is the user's choice, not a failure to recover from. Anything else
      // — a worker that failed to load, crashed, or was killed — is retried on the main
      // thread, because the work is still valid and the fallback is the whole point of
      // having one.
      if (error && error.message === 'cancelled') throw error;
    } finally {
      activeJob = null;
    }
  }
  const options = payload.level === undefined ? undefined : { level: payload.level, smart: payload.smart };
  const bytes = op === 'zip' ?
    await Compression.zip(toZipEntries(payload.entries), options) :
    await Compression[op](payload.bytes, options);
  if (onProgress) onProgress({ done: 1, total: 1, label: 'done' });
  return bytes;
}

async function gzipFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const out = await inWorkerOrHere('gzip', { bytes, level, name: file.name, mtime: entryDate() || new Date(file.lastModified) }, reportProgress(file.name));
  return {
    blob: bytesBlob(out, 'application/gzip'),
    name: `${file.name}.gz`
  };
}

async function deflateFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const out = await inWorkerOrHere('deflate', { bytes, level }, reportProgress(file.name));
  return {
    blob: bytesBlob(out, 'application/zlib'),
    name: `${file.name}.zz`
  };
}

async function gunzipFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Detect from the bytes, not the extension: 1f 8b is gzip, 78 is a zlib header.
  const isGzip = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  const isZlib = bytes.length > 2 && (bytes[0] & 0x0f) === 8 && ((bytes[0] << 8) + bytes[1]) % 31 === 0;
  let out;
  if (isGzip) out = await Compression.gunzip(bytes);
  else if (isZlib) out = await Compression.inflate(bytes);
  else throw new Error('Neither a gzip nor a zlib stream: the first bytes are not a header this app recognises.');
  const stripped = file.name.replace(/\.(gz|zz|zlib|deflate)$/i, '');
  return {
    blob: bytesBlob(out, 'application/octet-stream'),
    name: stripped !== file.name ? stripped : `${file.name}.out`
  };
}

async function unzipFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = Engine.available() ?
    await (function () {
      const job = Engine.submit('unzip', { bytes }, { onProgress: reportProgress(file.name) });
      activeJob = job;
      return job.promise.finally(() => { activeJob = null; });
    })() :
    await Compression.unzip(bytes);
  const total = entries.reduce((sum, entry) => sum + entry.data.length, 0);
  if (total > LIMITS.unpacked) {
    throw new Error('This archive unpacks to ' + prettySize(total) + ', over the ' +
      prettySize(LIMITS.unpacked) + ' limit this page will hold in memory. Extract it in parts, or use a desktop tool.');
  }
  const folder = baseName(file.name);
  return entries.map(entry => {
    const safe = Compression.safeEntryName(entry.name) || 'unnamed';
    return {
      blob: bytesBlob(entry.data),
      name: `${folder}/${safe}`
    };
  });
}

async function processFile(file) {
  const action = getAction(file);
  try {
    if (action === 'image') return [await convertImage(file)];
    if (action === 'audio') return [await transcodeAudio(file)];
    if (action === 'minify') return [await minifyFile(file)];
    if (action === 'pdf') return [await optimizePdf(file)];
    if (action === 'office') return [await repackOffice(file)];
    if (action === 'gzip') return [await gzipFile(file)];
    if (action === 'deflate') return [await deflateFile(file)];
    if (action === 'gunzip') return [await gunzipFile(file)];
    if (action === 'unzip') return await unzipFile(file);
    if (action === 'zip') {
      const archived = await Compression.zip([{
        name: file.name,
        data: new Uint8Array(await file.arrayBuffer())
      }], {
        level,
        smart: true
      });
      return [{
        blob: bytesBlob(archived, 'application/zip'),
        name: outputName(file.name, 'zip')
      }];
    }
    if (action === 'dr') {
      await inspectDrFiles([file]);
      return [];
    }
    throw new Error('Choose a supported tool for this file.');
  } catch (error) {
    // Smart optimize never discards a file when a browser codec or parser is unavailable.
    if (actionSelect.value === 'auto' && action !== 'zip') {
      const archived = await Compression.zip([{
        name: file.name,
        data: new Uint8Array(await file.arrayBuffer()),
        date: entryDate()
      }], {
        level: 'balanced',
        smart: true
      });
      return [{
        blob: bytesBlob(archived, 'application/zip'),
        name: outputName(file.name, 'zip'),
        note: 'preserved in a ZIP — ' + (error.message || 'this format could not be processed')
      }];
    }
    throw error;
  }
}

/* ------------------------------------------------------------------ results */

function resultRow(output, sourceSize) {
  const size = output.blob.size;
  const saved = sourceSize - size;
  const pct = sourceSize ? Math.round((saved / sourceSize) * 100) : 0;
  const delta = output.note ? output.note : saved > 0 ? `${prettySize(saved)} smaller · ${pct}%` : saved === 0 ? 'same size' : `${prettySize(-saved)} larger`;
  const row = document.createElement('div');
  row.className = 'flex flex-wrap items-center gap-2 rounded-xl border border-[#e7f2ed] bg-[#f7fcf9] px-3.5 py-3';
  row.innerHTML = `<span class="grid h-8 w-8 place-items-center rounded-full bg-[#e4f6ee] text-[var(--color-green)]"><svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.4 7.4a1 1 0 0 1-1.4 0L4.3 10.5a1 1 0 1 1 1.4-1.4l2.9 2.9 6.7-6.7a1 1 0 0 1 1.4 0Z" clip-rule="evenodd"/></svg></span><span class="min-w-0 flex-1"><b class="block truncate text-sm text-slate-800">${escapeHtml(output.name)}</b><small class="text-xs text-slate-500">${prettySize(size)} · ${escapeHtml(delta)}</small></span><button class="save-one rounded-lg px-3 py-2 text-xs font-bold text-[var(--color-primary)] hover:bg-white">Download</button>`;
  row.querySelector('.save-one').addEventListener('click', () => downloadBlob(output.blob, output.name));
  results.appendChild(row);
}

function errorRow(name, message) {
  const row = document.createElement('div');
  row.className = 'rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700';
  row.innerHTML = `<b class="block">${escapeHtml(name)} — could not process</b><span class="text-xs">${escapeHtml(message)}</span>`;
  results.appendChild(row);
}

/* ------------------------------------------------------------------- runner */

processButton.addEventListener('click', async () => {
  if (!files.length) return;
  processButton.disabled = true;
  processButton.querySelector('span').textContent = I18n.t('ws.working');
  results.setAttribute('aria-busy', 'true');
  outputFiles = [];
  results.innerHTML = '';
  results.classList.remove('hidden');
  downloadAllButton.classList.add('hidden');
  const action = actionSelect.value;
  let successes = 0;

  try {
    // One archive for a batch is what "compress to ZIP" means; zipping each file on its
    // own and then bundling the results would be two layers of nothing.
    const usedNames = new Set();

    if (action === 'zip' && files.length > 1) {
      setStatus(`Building one archive from ${files.length} files…`);
      const entries = [];
      const archiveNames = new Set();
      for (const file of files) {
        // Two files can share a name; two entries in one ZIP cannot without losing one.
        const name = uniqueName(file.name, archiveNames);
        archiveNames.add(name);
        entries.push({
          name,
          bytes: new Uint8Array(await file.arrayBuffer()),
          date: entryDate()
        });
      }
      const archived = await inWorkerOrHere('zip', { entries, level, smart: true }, reportProgress('the batch'));
      const total = files.reduce((sum, file) => sum + file.size, 0);
      const output = {
        blob: bytesBlob(archived, 'application/zip'),
        name: 'a2z-files.zip'
      };
      outputFiles.push(output);
      window.__lastOutput = output.blob;
      resultRow(output, total);
      successes = files.length;
    } else {
      // C7 — two files in flight, because there are two workers. Results are collected by
      // index so the list still reads in the order the files were added.
      const CONCURRENCY = Math.max(1, Math.min(2, files.length));
      let cursor = 0;
      const workerLoop = async () => {
        while (cursor < files.length) {
          const index = cursor++;
          const file = files[index];
          setStatus(`Processing ${index + 1} of ${files.length}: ${file.name}`);
          try {
            const outputs = await processFile(file);
            if (!outputs.length) {
              successes++;
              continue; // the .dr inspector renders its own report
            }
            for (const output of outputs) {
              output.name = uniqueName(output.name, usedNames);
              usedNames.add(output.name);
              outputFiles.push(output);
              window.__lastOutput = output.blob;
              resultRow(output, outputs.length > 1 ? 0 : file.size);
            }
            successes++;
          } catch (error) {
            errorRow(file.name, error.message || 'Unsupported file format.');
          }
        }
      };
      await Promise.all(Array.from({ length: CONCURRENCY }, workerLoop));
    }
  } finally {
    updateProcessAvailability();
    processButton.querySelector('span').textContent = I18n.t('ws.run');
  }

  results.removeAttribute('aria-busy');
  hideProgress();
  if (successes) {
    setStatus(`${successes} / ${files.length} ${I18n.t('st.handled')}`, successes === files.length ? 'success' : 'info');
    downloadAllButton.classList.toggle('hidden', outputFiles.length < 2);
  } else if (files.length) setStatus(I18n.t('st.none'), 'error');
  // D3 — a keyboard user has no way to know the run finished. Move focus to the first
  // result so the next Tab lands somewhere useful.
  const firstResult = results.querySelector('.save-one, .bg-red-50');
  if (firstResult) {
    const heading = results.querySelector('[data-results-heading]');
    if (heading) heading.focus();
  }
});

downloadAllButton.addEventListener('click', async () => {
  try {
    downloadAllButton.disabled = true;
    downloadAllButton.textContent = 'Preparing ZIP…';
    const entries = [];
    for (const output of outputFiles) entries.push({
      name: output.name,
      bytes: new Uint8Array(await output.blob.arrayBuffer()),
      date: entryDate()
    });
    const archived = await inWorkerOrHere('zip', { entries, level: 'balanced', smart: true }, reportProgress('the results'));
    downloadBlob(bytesBlob(archived, 'application/zip'), 'a2z-results.zip');
  } catch (error) {
    setStatus(error.message || 'Could not create ZIP.', 'error');
  } finally {
    downloadAllButton.disabled = false;
    downloadAllButton.textContent = 'Download all as ZIP';
  }
});

/* --------------------------------------------------------- ziptastic (.dr) */

const drDrop = document.getElementById('dr-drop');
const drInput = document.getElementById('dr-input');
const drReport = document.getElementById('dr-report');
let drLastReport = null;
let drLastBytes = null;
let drDecoded = null;
let drLastReportName = '';
let drCompareReport = null;
let drSort = { key: 'index', dir: 1 };

const DR_SORTABLE = ['index', 'offset', 'modeName', 'uncompressedSize', 'compressedSize', 'ratio', 'sha256'];

function drSortRows(blocks) {
  const key = drSort.key;
  const dir = drSort.dir;
  return blocks.slice().sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
    return String(x).localeCompare(String(y)) * dir;
  });
}

/* B4 — the distribution is the story a 225-row table hides. */
function drHistogram(report) {
  const counts = new Map();
  report.blocks.forEach(block => {
    const entry = counts.get(block.modeName) || { blocks: 0, payload: 0, plain: 0 };
    entry.blocks++;
    entry.payload += block.compressedSize;
    entry.plain += block.uncompressedSize;
    counts.set(block.modeName, entry);
  });
  const totalBlocks = report.blocks.length || 1;
  const totalPayload = report.summary.payloadBytes || 1;
  return Array.from(counts.entries())
    .sort((a, b) => b[1].payload - a[1].payload)
    .map(([mode, entry]) => ({
      mode: mode,
      blocks: entry.blocks,
      payload: entry.payload,
      blockPct: (entry.blocks / totalBlocks) * 100,
      payloadPct: (entry.payload / totalPayload) * 100
    }));
}

function drHistogramHtml(report) {
  const rows = drHistogram(report);
  if (rows.length < 2) return '';
  return `<div class="mt-3" id="dr-histogram">
    <p class="text-[10px] font-bold uppercase tracking-[.08em] text-slate-500">Backends — share of blocks and of payload bytes</p>
    <div class="mt-1 space-y-1">${rows.map(row => `
      <div class="flex items-center gap-2 text-[11px]">
        <span class="w-28 shrink-0 font-bold text-slate-700">${escapeHtml(row.mode)}</span>
        <span class="relative h-3 flex-1 bg-[#f2f2f2]"><span class="absolute inset-y-0 left-0 bg-[var(--color-primary)]" style="width:${row.payloadPct.toFixed(1)}%"></span></span>
        <span class="w-36 shrink-0 text-right text-slate-500">${row.blocks} blk · ${row.payloadPct.toFixed(1)}% of bytes</span>
      </div>`).join('')}</div>
  </div>`;
}

const DR_HEX = bytes => Array.prototype.map.call(bytes, b => ('0' + b.toString(16)).slice(-2)).join('');

function sha256Bytes(bytes) {
  if (window.crypto && window.crypto.subtle) {
    return window.crypto.subtle.digest('SHA-256', bytes).then(buffer => new Uint8Array(buffer));
  }
  return Promise.reject(new Error('This browser cannot compute SHA-256 (crypto.subtle is unavailable on insecure origins). Serve the page over http://localhost or https:// to verify the manifest.'));
}

function drHeaderRow(label, value, mono) {
  return `<div class="border-b border-[#f0f0f0] px-2 py-1.5"><dt class="text-[10px] font-bold uppercase tracking-[.08em] text-slate-500">${escapeHtml(label)}</dt><dd class="text-sm ${mono ? 'dr-mono text-xs' : ''} text-slate-800">${value}</dd></div>`;
}

function wireDecodeButton(report, filename) {
  const button = document.getElementById('dr-decode');
  if (!button) return;
  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = 'Decoding…';
    try {
      const decoded = await ChceWasm.decode(drLastBytes);
      const expected = report.header.trueSize;
      drDecoded = decoded.length === expected ?
        'Decoded ' + decoded.length.toLocaleString('en-IN') + ' bytes — every block digest and the manifest matched, and the length is exactly the header\'s ' + expected.toLocaleString('en-IN') + '.' :
        'Decoded ' + decoded.length.toLocaleString('en-IN') + ' bytes, but the header says ' + expected.toLocaleString('en-IN') + '. That is a disagreement worth reporting to the engine.';
    } catch (error) {
      drDecoded = 'The engine refused this stream: ' + (error.message || 'unknown error') + '. The structure above is still what the reader proved.';
    }
    renderDrReport(report, filename);
  });
}

function renderDrReport(report, filename) {
  if (!report) {
    drReport.innerHTML = '<p class="text-sm text-slate-500">' + escapeHtml(I18n.t('dr.empty')) + '</p>';
    return;
  }
  if (report.error && report.legacy) {
    const legacy = report.legacy;
    drReport.innerHTML = `<div class="border border-amber-200 bg-amber-50 p-3">
      <p class="text-[11px] font-extrabold uppercase tracking-[.1em] text-amber-800">CHCE v${legacy.version} · header readable, table not</p>
      <p class="mt-1 text-sm font-bold text-amber-900">${escapeHtml(filename)}</p>
      <p class="mt-1 text-sm leading-6 text-amber-800">${escapeHtml(report.error)}</p>
      <dl class="mt-2 grid grid-cols-2 gap-x-3 sm:grid-cols-4">
        ${drHeaderRow('version', 'v' + legacy.version)}
        ${drHeaderRow('original size', legacy.trueSize.toLocaleString() + ' B')}
        ${drHeaderRow('blocks', String(legacy.blockCount))}
        ${drHeaderRow('crc32 of original', '<span class="dr-mono">' + legacy.crc32Hex + '</span>', true)}
      </dl>
    </div>`;
    return;
  }

  if (report.error) {
    drReport.innerHTML = `<div class="border border-red-200 bg-red-50 p-3">
      <p class="text-[11px] font-extrabold uppercase tracking-[.1em] text-red-700">Not readable as CHCE</p>
      <p class="mt-1 text-sm font-bold text-red-800">${escapeHtml(filename)}</p>
      <p class="mt-1 text-sm leading-6 text-red-700">${escapeHtml(report.error)}</p>
      <p class="mt-2 text-xs leading-5 text-red-700/80">${report.byteLength} bytes read. ziptastic refuses a non-CHCE stream the same way, by magic rather than by name.</p>
    </div>`;
    return;
  }

  const h = report.header;
  const s = report.summary;
  const failed = report.checks.filter(c => !c.ok);
  const decoderLoaded = decoderIsLoaded();
  const decoderLine = decoderLoaded ?
    'A decoder module is loaded, so the payloads can be decoded here.' :
    'The payloads themselves need <code class="bg-white px-1">ziptastic d</code> to decode — no decoder module is loaded (<a class="underline" href="https://github.com/drsamonline/a2z/blob/main/docs/WASM.md">docs/WASM.md</a>).';

  const verdict = failed.length === 0 ?
    `<div class="border border-emerald-200 bg-emerald-50 p-3"><p class="text-sm font-extrabold text-emerald-800">${escapeHtml(I18n.t('dr.sound'))} — ${report.checks.length} ${escapeHtml(I18n.t('dr.checks.passed'))}</p><p class="mt-1 text-xs leading-5 text-emerald-700">Header, block table, sizes and manifest digest all agree. ${decoderLine}</p></div>` :
    `<div class="border border-amber-200 bg-amber-50 p-3"><p class="text-sm font-extrabold text-amber-800">${failed.length} ${escapeHtml(I18n.t('dr.failed'))}</p><p class="mt-1 text-xs leading-5 text-amber-700">${escapeHtml(failed.map(c => c.name).join(', '))}. A stream that fails these is refused by ziptastic too.</p></div>`;

  // P8 — the decoder module is 2.1 MB, so it is fetched only when someone asks. Until then
  // the panel offers the action and says what it costs.
  const canDecode = report.ok && drLastBytes;
  const decodePanel = canDecode ? `<div class="mt-3 border border-[#e3e3e3] bg-[#fbfbfb] p-3" id="dr-decode-panel">
    <p class="text-[11px] font-extrabold uppercase tracking-[.1em] text-slate-500">Payloads</p>
    ${drDecoded ? `<p class="mt-1 text-sm leading-6 text-emerald-800">${escapeHtml(drDecoded)}</p>` :
      `<p class="mt-1 text-xs leading-5 text-slate-600">The reader proves the structure. Decoding proves the bytes: the engine checks every block digest and the manifest. That needs the 2.1 MB WebAssembly module, fetched only now.</p>
       <button id="dr-decode" class="mt-2 rounded-sm bg-[var(--color-primary)] px-3 py-2 text-xs font-bold text-white hover:bg-[#00508f]">Decode and verify payloads</button>`}
  </div>` : '';

  const transformList = h.layerList.length ?
    h.layerList.map(l => `<span title="${escapeHtml(l.detail)}" class="inline-block border border-[#dcdcdc] bg-[#fafafa] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">${escapeHtml(l.name)}</span>`).join(' ') :
    '<span class="text-xs text-slate-500">none — the input was compressed as it arrived</span>';

  const flagList = h.flagList.length ?
    h.flagList.map(f => `<span class="inline-block border border-[#dcdcdc] bg-[#fafafa] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600" title="${escapeHtml(f.detail)}">${escapeHtml(f.name)}</span>`).join(' ') :
    '<span class="text-xs text-slate-500">none set</span>';

  const rows = drSortRows(report.blocks).map(b => `<tr>
      <td class="mono" data-label="#">${b.index}</td>
      <td class="mono" data-label="offset">${b.offset}</td>
      <td data-label="backend"><b>${escapeHtml(b.modeName)}</b></td>
      <td class="mono" data-label="plain">${b.uncompressedSize}</td>
      <td class="mono" data-label="payload">${b.compressedSize}</td>
      <td class="mono" data-label="ratio">${(b.ratio * 100).toFixed(1)}%</td>
      <td class="mono" data-label="sha-256" title="${escapeHtml(b.sha256)}">${escapeHtml(b.sha256.slice(0, 12))}…</td>
    </tr>`).join('');

  const checks = report.checks.map(c => `<div class="dr-check"><span class="${c.ok ? 'dr-pass' : 'dr-fail'} font-bold">${c.ok ? '✓' : '✕'}</span><span><b class="text-slate-700">${escapeHtml(c.name)}</b><br><span class="text-slate-500">${escapeHtml(c.detail)}</span></span></div>`).join('');

  drReport.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="min-w-0">
        <p class="truncate text-sm font-extrabold text-slate-900">${escapeHtml(filename)}</p>
        <p class="text-xs text-slate-500">${prettySize(report.byteLength)} · ${h.blockCount} block${h.blockCount === 1 ? '' : 's'} · dominant backend <b>${escapeHtml(s.dominantMode || '—')}</b>${report.stubBytes ? ` · ${report.stubBytes}-byte stub in front` : ''}${report.splitJoined ? ` · ${report.splitJoined.parts} parts reassembled` : ''}</p>
      </div>
      <div class="flex gap-1.5">
        <button id="dr-copy" type="button" class="border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[var(--color-primary)]">Copy report</button>
        <button id="dr-markdown" type="button" class="border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[var(--color-primary)]">Copy as Markdown</button>
        <button id="dr-manifest" type="button" class="border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[var(--color-primary)]">Save manifest material</button>
        <button id="dr-compare" type="button" class="border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[var(--color-primary)]">Compare…</button>
        <button id="dr-save" type="button" class="border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[var(--color-primary)]">Save as JSON</button>
      </div>
    </div>
    <div class="mt-2">${verdict}</div>
    ${decodePanel}
    <dl class="mt-2 grid grid-cols-2 gap-x-3 sm:grid-cols-4">
      ${drHeaderRow('format', 'v' + h.version + (h.version === 8 ? ' · current' : ' · older'))}
      ${drHeaderRow('original size', prettySize(h.trueSize) + ' <span class="text-slate-500">(' + h.trueSize.toLocaleString() + ' B)</span>')}
      ${drHeaderRow('after layer 0', prettySize(h.originalSize) + ' <span class="text-slate-500">(' + h.originalSize.toLocaleString() + ' B)</span>')}
      ${drHeaderRow('archive size', prettySize(report.byteLength))}
      ${drHeaderRow('ratio', s.ratio ? (s.ratio * 100).toFixed(1) + '% of original · ' + (s.saving >= 0 ? (s.saving * 100).toFixed(1) + '% saved' : (Math.abs(s.saving) * 100).toFixed(1) + '% larger') : '—')}
      ${drHeaderRow('payload bytes', s.payloadBytes.toLocaleString() + ' B')}
      ${drHeaderRow('framing overhead', s.overheadBytes.toLocaleString() + ' B')}
      ${drHeaderRow('crc32 of original', '<span class="dr-mono">' + h.crc32Hex + '</span>', true)}
      ${drHeaderRow(I18n.t('dr.blockAccess'), escapeHtml(h.blockAccessText))}
    </dl>
    <div class="mt-2 grid gap-2 sm:grid-cols-2">
      <div class="border border-[#ececec] bg-[#fbfbfb] p-2">
        <p class="text-[10px] font-bold uppercase tracking-[.08em] text-slate-500">Layer 0 transforms applied</p>
        <div class="mt-1 flex flex-wrap gap-1">${transformList}</div>
      </div>
      <div class="border border-[#ececec] bg-[#fbfbfb] p-2">
        <p class="text-[10px] font-bold uppercase tracking-[.08em] text-slate-500">Stream flags</p>
        <div class="mt-1 flex flex-wrap gap-1">${flagList}</div>
      </div>
    </div>
    <p class="mt-3 text-[10px] font-bold uppercase tracking-[.08em] text-slate-500">${escapeHtml(I18n.t('dr.blockTable'))} — ${report.blocks.length}, v8</p>
    <div class="mt-1 overflow-x-auto border border-[#ececec]">
      <table class="dr-table">
        <caption class="sr-only">Block table: ${report.blocks.length} blocks, with the offset, backend, plaintext size, payload size, ratio and per-block SHA-256 of each</caption>
        <thead><tr>${[
          ['index', '#'], ['offset', 'offset'], ['modeName', 'backend'],
          ['uncompressedSize', 'plain'], ['compressedSize', 'payload'],
          ['ratio', 'ratio'], ['sha256', 'sha-256']
        ].map(([key, label]) => `<th scope="col"><button type="button" class="dr-sort font-bold uppercase tracking-[.06em] hover:text-[var(--color-primary)]" data-sort="${key}">${label}${drSort.key === key ? (drSort.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    ${drHistogramHtml(report)}
    <p class="mt-3 text-[10px] font-bold uppercase tracking-[.08em] text-slate-500">${escapeHtml(I18n.t('dr.integrity'))}</p>
    <div class="mt-1 border border-[#ececec] px-2 py-1">${checks}</div>
    <p class="mt-2 text-xs leading-5 text-slate-500">Trailer at byte ${report.trailer.offset.toLocaleString()}, manifest <span class="dr-mono" title="${escapeHtml(report.trailer.manifestSha256)}">${escapeHtml(report.trailer.manifestSha256.slice(0, 24))}…</span>. The manifest is SHA-256 over every block header in order: mode, both sizes, digest.</p>`;

  // B5 — sorting re-renders from the same report; no re-parse, no re-verify.
  document.querySelectorAll('.dr-sort').forEach(button => button.addEventListener('click', () => {
    const key = button.dataset.sort;
    if (!DR_SORTABLE.includes(key)) return;
    drSort = { key: key, dir: drSort.key === key ? -drSort.dir : 1 };
    renderDrReport(report, filename);
  }));

  // B3 — the exact bytes the manifest digest covers, so a native tool can re-verify
  // without trusting this page.
  const manifestButton = document.getElementById('dr-manifest');
  if (manifestButton) manifestButton.addEventListener('click', () => {
    const material = DrInspect.manifestBytes(report.blocks);
    downloadBlob(new Blob([material], { type: 'application/octet-stream' }), baseName(filename) + '.manifest.bin');
    const note = document.getElementById('dr-manifest-note');
    if (note) {
      note.textContent = material.length + ' bytes saved — sha256 of this file is the manifest digest in the trailer (' + report.trailer.manifestSha256.slice(0, 16) + '…).';
      note.classList.remove('hidden');
    }
  });

  const compareButton = document.getElementById('dr-compare');
  if (compareButton) compareButton.addEventListener('click', () => {
    const picker = document.getElementById('dr-compare-input');
    if (picker) picker.click();
  });

  wireDecodeButton(report, filename);
  const copyButton = document.getElementById('dr-copy');
  const saveButton = document.getElementById('dr-save');
  if (copyButton) copyButton.addEventListener('click', () => {
    const text = drTextReport(report, filename);
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error('no clipboard')))
      .then(() => { copyButton.textContent = 'Copied'; setTimeout(() => { copyButton.textContent = 'Copy report'; }, 1600); })
      .catch(() => { copyButton.textContent = 'Copy failed'; });
  });
  const markdownButton = document.getElementById('dr-markdown');
  if (markdownButton) markdownButton.addEventListener('click', () => {
    const text = drMarkdownReport(report, filename);
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error('no clipboard')))
      .then(() => { markdownButton.textContent = 'Copied'; setTimeout(() => { markdownButton.textContent = 'Copy as Markdown'; }, 1600); })
      .catch(() => { markdownButton.textContent = 'Copy failed'; });
  });
  if (saveButton) saveButton.addEventListener('click', () => {
    const json = JSON.stringify(Object.assign({ file: filename }, report), null, 2);
    downloadBlob(new Blob([json], { type: 'application/json' }), baseName(filename) + '.dr-report.json');
  });
}

function drTextReport(report, filename) {
  const lines = [];
  lines.push('a2z — ziptastic .dr report');
  lines.push('file: ' + filename);
  lines.push('bytes: ' + report.byteLength);
  if (report.error) { lines.push('error: ' + report.error); return lines.join('\n'); }
  const h = report.header;
  lines.push('format: v' + h.version + '  blocks: ' + h.blockCount + '  true size: ' + h.trueSize + '  after layer 0: ' + h.originalSize);
  lines.push('crc32: ' + h.crc32Hex + '  ratio: ' + (report.summary.ratio * 100).toFixed(1) + '% of original');
  lines.push('block access: ' + h.blockAccessText);
  lines.push('layers: ' + (h.layerList.map(l => l.name).join(', ') || 'none'));
  lines.push('');
  lines.push('checks:');
  report.checks.forEach(c => lines.push('  [' + (c.ok ? 'pass' : 'FAIL') + '] ' + c.name + ' — ' + c.detail));
  lines.push('');
  lines.push('blocks:');
  lines.push('  #  offset  mode  plain  payload  ratio  sha256');
  report.blocks.forEach(b => lines.push('  ' + b.index + '  ' + b.offset + '  ' + b.modeName + '  ' + b.uncompressedSize + '  ' + b.compressedSize + '  ' + (b.ratio * 100).toFixed(1) + '%  ' + b.sha256));
  lines.push('');
  lines.push('manifest sha256: ' + report.trailer.manifestSha256);
  return lines.join('\n');
}

/* D7 — the same report as Markdown, for pasting into an issue. */
/* A decoder module is optional and, today, absent (docs/WASM.md). Checked by global, so
 * asking costs no request and the "makes no network request" property survives. */
function decoderIsLoaded() {
  return typeof window.CHCEWasm !== 'undefined';
}

function drMarkdownReport(report, filename) {
  const lines = [];
  lines.push('# a2z — ziptastic report');
  lines.push('');
  lines.push('`' + filename + '` · ' + report.byteLength + ' bytes');
  lines.push('');
  if (report.error) {
    lines.push('**Not readable as CHCE.** ' + report.error);
    return lines.join('\n');
  }
  const h = report.header;
  const failed = report.checks.filter(c => !c.ok);
  lines.push(failed.length ?
    '**' + failed.length + ' check(s) failed:** ' + failed.map(c => c.name).join(', ') :
    '**Structurally sound** — ' + report.checks.length + ' checks passed. ' +
    (decoderIsLoaded() ? 'Payloads decoded by the loaded module.' : 'Payloads need `ziptastic d` to decode; no decoder module is loaded.'));
  lines.push('');
  lines.push('| field | value |');
  lines.push('|---|---|');
  lines.push('| format | v' + h.version + ' |');
  lines.push('| original size | ' + h.trueSize + ' |');
  lines.push('| after layer 0 | ' + h.originalSize + ' |');
  lines.push('| archive size | ' + report.byteLength + ' |');
  lines.push('| crc32 | `' + h.crc32Hex + '` |');
  lines.push('| block access | ' + h.blockAccessText + ' |');
  lines.push('| layers | ' + (h.layerList.map(l => l.name).join(', ') || 'none') + ' |');
  lines.push('');
  lines.push('| # | offset | backend | plain | payload | ratio |');
  lines.push('|---|---|---|---|---|---|');
  report.blocks.forEach(b => lines.push('| ' + b.index + ' | ' + b.offset + ' | ' + b.modeName + ' | ' +
    b.uncompressedSize + ' | ' + b.compressedSize + ' | ' + (b.ratio * 100).toFixed(1) + '% |'));
  lines.push('');
  lines.push('manifest sha256: `' + report.trailer.manifestSha256 + '`');
  return lines.join('\n');
}

/* B6 — two archives, compared by what the format actually promises: per-block plaintext
 * digests. A block whose SHA-256 appears in both streams carries the same bytes, whatever
 * the backends chose to do with it. */
function renderDrCompare(a, b, nameA, nameB) {
  const holder = document.getElementById('dr-compare-report');
  if (!holder) return;
  if (!a || a.error || !b || b.error) {
    holder.innerHTML = `<p class="text-xs text-red-700">${escapeHtml((a && a.error) || (b && b.error) || 'one of the streams did not parse')}</p>`;
    holder.classList.remove('hidden');
    return;
  }
  const digestSet = new Set(a.blocks.map(block => block.sha256));
  const shared = b.blocks.filter(block => digestSet.has(block.sha256)).length;
  const onlyA = a.blocks.length - shared;
  const onlyB = b.blocks.length - shared;
  const fields = [
    ['blocks', a.blocks.length, b.blocks.length],
    ['true size', a.header.trueSize, b.header.trueSize],
    ['after layer 0', a.header.originalSize, b.header.originalSize],
    ['archive size', a.byteLength, b.byteLength],
    ['crc32 of original', a.header.crc32Hex, b.header.crc32Hex],
    ['block access', a.header.blockAccess, b.header.blockAccess],
    ['layers', a.header.layers.map(x => x.toString(16)).join(' '), b.header.layers.map(x => x.toString(16)).join(' ')]
  ];
  holder.innerHTML = `
    <div class="border border-[#ececec] bg-[#fbfbfb] p-2">
      <p class="text-[10px] font-bold uppercase tracking-[.08em] text-slate-500">Comparison</p>
      <p class="mt-1 text-xs text-slate-600"><b>${escapeHtml(nameA)}</b> vs <b>${escapeHtml(nameB)}</b> — <b>${shared}</b> block${shared === 1 ? '' : 's'} carry identical plaintext, ${onlyA} only in the first, ${onlyB} only in the second.</p>
      <table class="dr-table mt-2">
        <thead><tr><th scope="col">field</th><th scope="col">${escapeHtml(nameA)}</th><th scope="col">${escapeHtml(nameB)}</th></tr></thead>
        <tbody>${fields.map(([label, x, y]) => `<tr><td>${escapeHtml(label)}</td><td class="mono ${String(x) === String(y) ? '' : 'font-bold text-amber-700'}">${escapeHtml(String(x))}</td><td class="mono ${String(x) === String(y) ? '' : 'font-bold text-amber-700'}">${escapeHtml(String(y))}</td></tr>`).join('')}</tbody>
      </table>
    </div>`;
  holder.classList.remove('hidden');
}

async function inspectDrFiles(list) {
  const chosen = Array.from(list || []);
  if (!chosen.length) return null;
  // A new archive means a new decode: the previous result belongs to the previous stream.
  drDecoded = null;
  // B2 — a split archive arrives as several files. If any of them carries a ZS01 footer,
  // they are reassembled rather than read one at a time.
  const parts = chosen.filter(file => file.name.match(/\.\d{3}$/) || file.size > 16);
  let report;
  let label = chosen[0].name;
  if (chosen.length > 1 || /\.\d{3}$/.test(chosen[0].name)) {
    const buffers = [];
    for (const file of chosen) buffers.push(new Uint8Array(await file.arrayBuffer()));
    const joined = DrInspect.reassemble(buffers);
    if (joined.ok) {
      label = chosen.length + ' parts of ' + (chosen[0].name.replace(/\.\d{3}$/, '') || 'a split archive');
      report = DrInspect.parse(joined.bytes);
      report.splitJoined = { parts: joined.count, bytes: joined.bytes.length };
      drLastBytes = joined.bytes;
    } else if (joined.reason && /part \d+ of \d+ is missing|appears twice|disagree/.test(joined.reason)) {
      drReport.innerHTML = `<div class="border border-amber-200 bg-amber-50 p-3">
        <p class="text-[11px] font-extrabold uppercase tracking-[.1em] text-amber-800">Split archive, incomplete</p>
        <p class="mt-1 text-sm leading-6 text-amber-800">${escapeHtml(joined.reason)}</p>
        <p class="mt-1 text-xs leading-6 text-amber-700">Drop every part at once. Do not join them with <code class="bg-white px-1">cat</code> — each part ends with a 16-byte ZS01 footer that would land in the middle of the stream.</p>
      </div>`;
      return null;
    }
  }
  if (!report) {
    const bytes = new Uint8Array(await chosen[0].arrayBuffer());
    report = DrInspect.parse(bytes);
    drLastBytes = bytes;
  }
  drLastReport = report;
  drLastReportName = label;
  window.__lastDrReport = report;
  renderDrReport(report, label);
  if (!report.error && report.ok) {
    try {
      await DrInspect.verify(report, sha256Bytes);
      renderDrReport(report, label);
    } catch (error) {
      report.checks.push({ name: 'manifest digest', ok: false, detail: error.message });
      renderDrReport(report, label);
    }
  }
  return report;
}

async function inspectDrFile(file) {
  const stale = document.getElementById('dr-compare-report');
  if (stale) { stale.classList.add('hidden'); stale.innerHTML = ''; }
  drCompareReport = null;
  drReport.innerHTML = '<p class="text-sm text-slate-500">Reading ' + escapeHtml(file.name) + '…</p>';
  const bytes = new Uint8Array(await file.arrayBuffer());
  const report = DrInspect.parse(bytes);
  drLastReport = report;
  drLastReportName = file.name;
  window.__lastDrReport = report;
  renderDrReport(report, file.name);
  if (!report.error && report.ok) {
    try {
      const verification = await DrInspect.verify(report, sha256Bytes);
      drLastReport = report;
      renderDrReport(report, file.name);
      return verification;
    } catch (error) {
      report.checks.push({ name: 'manifest digest', ok: false, detail: error.message });
      renderDrReport(report, file.name);
    }
  }
  return report;
}

wireDropZone(drDrop, drInput, list => {
  if (list && list.length) inspectDrFiles(list);
});

const drCompareInput = document.getElementById('dr-compare-input');
if (drCompareInput) {
  drCompareInput.addEventListener('change', async event => {
    const file = event.target.files && event.target.files[0];
    drCompareInput.value = '';
    if (!file || !drLastReport) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const other = DrInspect.parse(bytes);
    if (!other.error) {
      try { await DrInspect.verify(other, sha256Bytes); } catch (_) { /* the diff still works */ }
    }
    drCompareReport = other;
    renderDrCompare(drLastReport, other, drLastReportName || 'first', file.name);
  });
}

/* ------------------------------------------------------------------- i18n */

function applyLanguage() {
  I18n.apply();
  // The action list is rebuilt rather than patched: options carry their key in a data
  // attribute, and a re-render is cheaper than walking them on every switch.
  const options = [
    ['', 'ws.action.placeholder', true],
    ['auto', 'act.auto'], ['image', 'act.image'], ['audio', 'act.audio'],
    ['minify', 'act.minify'], ['pdf', 'act.pdf'], ['office', 'act.office'],
    ['zip', 'act.zip'], ['gzip', 'act.gzip'], ['deflate', 'act.deflate'],
    ['unzip', 'act.unzip'], ['gunzip', 'act.gunzip'], ['dr', 'act.dr']
  ];
  const selected = actionSelect.value;
  actionSelect.innerHTML = options.map(([value, key, disabled]) =>
    `<option value="${value}"${disabled ? ' disabled' : ''}${value === selected ? ' selected' : ''}>${escapeHtml(I18n.t(key))}</option>`).join('');
  processButton.querySelector('span').textContent = I18n.t('ws.run');
  if (downloadAllButton) downloadAllButton.textContent = I18n.t('ws.downloadAll');
  const clear = document.getElementById('clear-files');
  if (clear) clear.textContent = I18n.t('ws.clear');
  updateOptions();
}

document.querySelectorAll('[data-lang]').forEach(button => button.addEventListener('click', () => {
  I18n.setLang(button.dataset.lang);
  applyLanguage();
}));

I18n.onChange(() => {
  // A report on screen was rendered in the previous language; render it again.
  if (drLastReport) renderDrReport(drLastReport, drLastReportName);
});

/* -------------------------------------------------------------- phase 7: offline */

// A service worker is what makes a *reload* work with no network. It caches the app's own
// files and nothing else; see sw.js and PRIVACY.md. Registration is skipped on file://
// (where there is no scope to register in) and failure is not an error the user needs.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* the app works without it */ });
  });
}

/* ---------------------------------------------------------------- start-up */

I18n.setLang(I18n.detect());
applyLanguage();

if (engineLine) {
  engineLine.textContent = 'Compression engine: ' + Compression.describe() + ' · PDF: pdf-lib, loaded only when a PDF is optimised · every library vendored, no network requests.';
}

if (AUTHOR_NAME && AUTHOR_NAME !== 'Your Name') {
  const nameLink = document.getElementById('author-name');
  if (nameLink) {
    nameLink.textContent = AUTHOR_NAME;
    nameLink.href = AUTHOR_WEBSITE;
  }
}
if (AUTHOR_WEBSITE && AUTHOR_WEBSITE !== 'https://yourwebsite.com') {
  const website = document.getElementById('author-site');
  try {
    website.href = new URL(AUTHOR_WEBSITE).href;
    website.textContent = new URL(AUTHOR_WEBSITE).hostname;
  } catch (_) { /* leave the default link */ }
}
