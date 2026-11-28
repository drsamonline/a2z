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
      setStatus('Stopping after the current step…', 'info');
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
  unpacked: 500 * 1024 * 1024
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
    const projected = files.reduce((sum, existing) => sum + existing.size, 0) + file.size;
    if (projected > LIMITS.selection) {
      refused.push(`adding ${file.name} would take the queue to ${prettySize(projected)} — over the ${prettySize(LIMITS.selection)} selection limit`);
      continue;
    }
    files.push(file);
  }
  resetResults();
  renderFiles();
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
    row.innerHTML = `<span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f2f1ff] text-[10px] font-extrabold uppercase tracking-wide text-[#5b4bdb]">${escapeHtml(extension.slice(0, 5))}</span><span class="min-w-0 flex-1"><b class="block truncate text-sm font-semibold text-slate-800">${escapeHtml(file.name)}</b><small class="text-xs text-slate-500">${prettySize(file.size)} · ${escapeHtml(file.type || 'unknown type')}</small></span><button type="button" aria-label="Remove ${escapeHtml(file.name)}" class="remove-file grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5.3 5.3a1 1 0 0 1 1.4 0L10 8.6l3.3-3.3a1 1 0 1 1 1.4 1.4L11.4 10l3.3 3.3a1 1 0 0 1-1.4 1.4L10 11.4l-3.3 3.3a1 1 0 0 1-1.4-1.4L8.6 10 5.3 6.7a1 1 0 0 1 0-1.4Z"/></svg></button>`;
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
  zone.addEventListener('click', () => inputElement.click());
  zone.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      inputElement.click();
    }
  });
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
});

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
  notice.classList.toggle('hidden', !hasAction);
  notice.textContent = NOTICES[action] || NOTICES.auto;
  document.querySelectorAll('.level-pick').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.level === level));
  });
  updateProcessAvailability();
}

function updateProcessAvailability() {
  const needsImageOptions = ['auto', 'image'].includes(actionSelect.value);
  processButton.disabled = files.length === 0 || !actionSelect.value || (needsImageOptions && (!qualitySelect.value || !formatSelect.value));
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

async function convertImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', {
      alpha: true
    });
    if (!context) throw new Error('Your browser could not create an image canvas.');
    if (formatSelect.value === 'jpeg') {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0);
    const mime = `image/${formatSelect.value === 'jpeg' ? 'jpeg' : formatSelect.value}`;
    const blob = await new Promise((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('This image format is not supported by your browser.')), mime, Number(qualitySelect.value)));
    if (blob.type !== mime) throw new Error('Your browser cannot create that image format. Try JPEG or PNG.');
    return {
      blob,
      name: outputName(file.name, formatSelect.value === 'jpeg' ? 'jpg' : formatSelect.value)
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function minifyText(text, ext) {
  if (['json', 'ipynb', 'map'].includes(ext)) return JSON.stringify(JSON.parse(text));
  if (['jsonl', 'ndjson'].includes(ext)) return text.split(/\r?\n/).map(line => line.trim() ? JSON.stringify(JSON.parse(line)) : '').filter(Boolean).join('\n');
  if (['html', 'htm', 'xhtml', 'xml', 'svg', 'xsl', 'xslt', 'xsd', 'rss', 'atom', 'wsdl', 'plist', 'vue', 'svelte'].includes(ext)) return text.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/[\t\r\n]+/g, ' ').trim();
  if (['css', 'scss', 'less'].includes(ext)) return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{}:;,>+~])\s*/g, '$1').replace(/;}/g, '}').trim();
  if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx'].includes(ext)) return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/[\t\r]+/g, '').replace(/\n{2,}/g, '\n').trim();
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
    const recorder = new MediaRecorder(destination.stream, {
      mimeType: mime,
      audioBitsPerSecond: 96000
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
      name: outputName(file.name, mime.startsWith('audio/ogg') ? 'opus' : 'webm')
    };
  } finally {
    await context.close();
  }
}

function waitForPdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 10000;
    (function poll() {
      if (window.PDFLib) return resolve(window.PDFLib);
      if (Date.now() > deadline) return reject(new Error('PDF support could not be loaded. Reload the page, or choose ZIP to preserve the original.'));
      setTimeout(poll, 120);
    })();
  });
}

async function optimizePdf(file) {
  const PDFLib = await waitForPdfLib();
  const pdf = await PDFLib.PDFDocument.load(await file.arrayBuffer());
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
  const repacked = await inWorkerOrHere('repack', { bytes, level, smart: true }, reportProgress(file.name));
  // Recompressing a package only helps if it actually got smaller; a package that grew is
  // handed back untouched, so the action never makes a document worse.
  if (repacked.length >= bytes.length) {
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
      await inspectDrFile(file);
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
  processButton.querySelector('span').textContent = 'Working…';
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
    if (action === 'zip' && files.length > 1) {
      setStatus(`Building one archive from ${files.length} files…`);
      const entries = [];
      for (const file of files) entries.push({
        name: file.name,
        bytes: new Uint8Array(await file.arrayBuffer()),
        date: entryDate()
      });
      const archived = await inWorkerOrHere('zip', { entries, level, smart: true }, reportProgress('the batch'));
      const total = files.reduce((sum, file) => sum + file.size, 0);
      const output = {
        blob: bytesBlob(archived, 'application/zip'),
        name: 'a2z-files.zip'
      };
      outputFiles.push(output);
      resultRow(output, total);
      successes = files.length;
    } else {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setStatus(`Processing ${i + 1} of ${files.length}: ${file.name}`);
        try {
          const outputs = await processFile(file);
          if (!outputs.length) {
            successes++;
            continue; // the .dr inspector renders its own report
          }
          for (const output of outputs) {
            outputFiles.push(output);
            resultRow(output, outputs.length > 1 ? 0 : file.size);
          }
          successes++;
        } catch (error) {
          errorRow(file.name, error.message || 'Unsupported file format.');
        }
      }
    }
  } finally {
    updateProcessAvailability();
    processButton.querySelector('span').textContent = 'Run action';
  }

  results.removeAttribute('aria-busy');
  hideProgress();
  if (successes) {
    setStatus(`${successes} of ${files.length} file${files.length === 1 ? '' : 's'} handled.`, successes === files.length ? 'success' : 'info');
    downloadAllButton.classList.toggle('hidden', outputFiles.length < 2);
  } else if (files.length) setStatus('No files could be processed. Check the messages below and try another action.', 'error');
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

const DR_HEX = bytes => Array.prototype.map.call(bytes, b => ('0' + b.toString(16)).slice(-2)).join('');

function sha256Bytes(bytes) {
  if (window.crypto && window.crypto.subtle) {
    return window.crypto.subtle.digest('SHA-256', bytes).then(buffer => new Uint8Array(buffer));
  }
  return Promise.reject(new Error('This browser cannot compute SHA-256 (crypto.subtle is unavailable on insecure origins). Serve the page over http://localhost or https:// to verify the manifest.'));
}

function drHeaderRow(label, value, mono) {
  return `<div class="border-b border-[#f0f0f0] px-2 py-1.5"><dt class="text-[10px] font-bold uppercase tracking-[.08em] text-slate-400">${escapeHtml(label)}</dt><dd class="text-sm ${mono ? 'dr-mono text-xs' : ''} text-slate-800">${value}</dd></div>`;
}

function renderDrReport(report, filename) {
  if (!report) {
    drReport.innerHTML = '<p class="text-sm text-slate-500">No archive loaded yet. The report appears here: header, verdict, block table, integrity checks and the trailer\'s manifest digest.</p>';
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
  const verdict = failed.length === 0 ?
    `<div class="border border-emerald-200 bg-emerald-50 p-3"><p class="text-sm font-extrabold text-emerald-800">Structurally sound — ${report.checks.length} checks passed</p><p class="mt-1 text-xs leading-5 text-emerald-700">Header, block table, sizes and manifest digest all agree. The payloads themselves need <code class="bg-white px-1">ziptastic d</code> to decode.</p></div>` :
    `<div class="border border-amber-200 bg-amber-50 p-3"><p class="text-sm font-extrabold text-amber-800">${failed.length} check${failed.length === 1 ? '' : 's'} failed</p><p class="mt-1 text-xs leading-5 text-amber-700">${escapeHtml(failed.map(c => c.name).join(', '))}. A stream that fails these is refused by ziptastic too.</p></div>`;

  const transformList = h.layerList.length ?
    h.layerList.map(l => `<span title="${escapeHtml(l.detail)}" class="inline-block border border-[#dcdcdc] bg-[#fafafa] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">${escapeHtml(l.name)}</span>`).join(' ') :
    '<span class="text-xs text-slate-500">none — the input was compressed as it arrived</span>';

  const flagList = h.flagList.length ?
    h.flagList.map(f => `<span class="inline-block border border-[#dcdcdc] bg-[#fafafa] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600" title="${escapeHtml(f.detail)}">${escapeHtml(f.name)}</span>`).join(' ') :
    '<span class="text-xs text-slate-500">none set</span>';

  const rows = report.blocks.map(b => `<tr>
      <td class="mono">${b.index}</td>
      <td class="mono">${b.offset}</td>
      <td><b>${escapeHtml(b.modeName)}</b></td>
      <td class="mono">${b.uncompressedSize}</td>
      <td class="mono">${b.compressedSize}</td>
      <td class="mono">${(b.ratio * 100).toFixed(1)}%</td>
      <td class="mono" title="${escapeHtml(b.sha256)}">${escapeHtml(b.sha256.slice(0, 12))}…</td>
    </tr>`).join('');

  const checks = report.checks.map(c => `<div class="dr-check"><span class="${c.ok ? 'dr-pass' : 'dr-fail'} font-bold">${c.ok ? '✓' : '✕'}</span><span><b class="text-slate-700">${escapeHtml(c.name)}</b><br><span class="text-slate-500">${escapeHtml(c.detail)}</span></span></div>`).join('');

  drReport.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="min-w-0">
        <p class="truncate text-sm font-extrabold text-slate-900">${escapeHtml(filename)}</p>
        <p class="text-xs text-slate-500">${prettySize(report.byteLength)} · ${h.blockCount} block${h.blockCount === 1 ? '' : 's'} · dominant backend <b>${escapeHtml(s.dominantMode || '—')}</b>${report.stubBytes ? ` · ${report.stubBytes}-byte stub in front` : ''}</p>
      </div>
      <div class="flex gap-1.5">
        <button id="dr-copy" type="button" class="border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[var(--color-primary)]">Copy report</button>
        <button id="dr-markdown" type="button" class="border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[var(--color-primary)]">Copy as Markdown</button>
        <button id="dr-save" type="button" class="border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[var(--color-primary)]">Save as JSON</button>
      </div>
    </div>
    <div class="mt-2">${verdict}</div>
    <dl class="mt-2 grid grid-cols-2 gap-x-3 sm:grid-cols-4">
      ${drHeaderRow('format', 'v' + h.version + (h.version === 8 ? ' · current' : ' · older'))}
      ${drHeaderRow('original size', prettySize(h.trueSize) + ' <span class="text-slate-400">(' + h.trueSize.toLocaleString() + ' B)</span>')}
      ${drHeaderRow('after layer 0', prettySize(h.originalSize) + ' <span class="text-slate-400">(' + h.originalSize.toLocaleString() + ' B)</span>')}
      ${drHeaderRow('archive size', prettySize(report.byteLength))}
      ${drHeaderRow('ratio', s.ratio ? (s.ratio * 100).toFixed(1) + '% of original · ' + (s.saving >= 0 ? (s.saving * 100).toFixed(1) + '% saved' : (Math.abs(s.saving) * 100).toFixed(1) + '% larger') : '—')}
      ${drHeaderRow('payload bytes', s.payloadBytes.toLocaleString() + ' B')}
      ${drHeaderRow('framing overhead', s.overheadBytes.toLocaleString() + ' B')}
      ${drHeaderRow('crc32 of original', '<span class="dr-mono">' + h.crc32Hex + '</span>', true)}
      ${drHeaderRow('block access', escapeHtml(h.blockAccessText))}
    </dl>
    <div class="mt-2 grid gap-2 sm:grid-cols-2">
      <div class="border border-[#ececec] bg-[#fbfbfb] p-2">
        <p class="text-[10px] font-bold uppercase tracking-[.08em] text-slate-400">Layer 0 transforms applied</p>
        <div class="mt-1 flex flex-wrap gap-1">${transformList}</div>
      </div>
      <div class="border border-[#ececec] bg-[#fbfbfb] p-2">
        <p class="text-[10px] font-bold uppercase tracking-[.08em] text-slate-400">Stream flags</p>
        <div class="mt-1 flex flex-wrap gap-1">${flagList}</div>
      </div>
    </div>
    <p class="mt-3 text-[10px] font-bold uppercase tracking-[.08em] text-slate-400">Block table — ${report.blocks.length} entries, from the v8 offset table</p>
    <div class="mt-1 overflow-x-auto border border-[#ececec]">
      <table class="dr-table">
        <caption class="sr-only">Block table: ${report.blocks.length} blocks, with the offset, backend, plaintext size, payload size, ratio and per-block SHA-256 of each</caption>
        <thead><tr><th scope="col">#</th><th scope="col">offset</th><th scope="col">backend</th><th scope="col">plain</th><th scope="col">payload</th><th scope="col">ratio</th><th scope="col">sha-256</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="mt-3 text-[10px] font-bold uppercase tracking-[.08em] text-slate-400">Integrity</p>
    <div class="mt-1 border border-[#ececec] px-2 py-1">${checks}</div>
    <p class="mt-2 text-xs leading-5 text-slate-500">Trailer at byte ${report.trailer.offset.toLocaleString()}, manifest <span class="dr-mono" title="${escapeHtml(report.trailer.manifestSha256)}">${escapeHtml(report.trailer.manifestSha256.slice(0, 24))}…</span>. The manifest is SHA-256 over every block header in order: mode, both sizes, digest.</p>`;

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
    '**Structurally sound** — ' + report.checks.length + ' checks passed. Payloads need `ziptastic d` to decode.');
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

async function inspectDrFile(file) {
  drReport.innerHTML = '<p class="text-sm text-slate-500">Reading ' + escapeHtml(file.name) + '…</p>';
  const bytes = new Uint8Array(await file.arrayBuffer());
  const report = DrInspect.parse(bytes);
  drLastReport = report;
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
  const file = list[0];
  if (file) inspectDrFile(file);
});

/* ------------------------------------------------------- project download */

const PROJECT_FILES = [
  'index.html', 'theme.css', 'app.js', 'compression.js', 'dr-inspect.js',
  'styles/app.css', 'README.md', 'LICENSE', 'VERSION',
  'vendor/export-kit.js', 'vendor/fflate.min.js', 'vendor/pdf-lib.min.js',
  'assets/fonts/dm-sans-var.woff2', 'assets/fonts/manrope-var.woff2', 'assets/icon.svg'
];

document.getElementById('project-download').addEventListener('click', async event => {
  event.preventDefault();
  const link = event.currentTarget;
  const original = link.innerHTML;
  link.innerHTML = '<span>Preparing project…</span>';
  try {
    const entries = [];
    for (const path of PROJECT_FILES) {
      const response = await fetch(path);
      if (!response.ok) continue; // a file that is not served is skipped, not fatal
      entries.push({ name: path, data: new Uint8Array(await response.arrayBuffer()) });
    }
    if (!entries.length) throw new Error('nothing could be read');
    const archived = await Compression.zip(entries, { level: 'maximum', smart: false });
    downloadBlob(bytesBlob(archived, 'application/zip'), 'a2z-project.zip');
  } catch (_) {
    setStatus('Project ZIP could not be created. Make sure the site is served from a web server, not opened as a file.', 'error');
  } finally {
    link.innerHTML = original;
  }
});

/* ---------------------------------------------------------------- start-up */

if (engineLine) {
  engineLine.textContent = 'Compression engine: ' + Compression.describe() + ' · PDF: pdf-lib · every library vendored, no network requests.';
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
