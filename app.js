/* a2z file tools — author details. */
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
const processButton = document.getElementById('process-button');
const statusBox = document.getElementById('status');
const results = document.getElementById('results');
const downloadAllButton = document.getElementById('download-all');
const clearButton = document.getElementById('clear-files');
const notice = document.getElementById('notice');
let files = [];
let outputFiles = [];

const textExt = new Set(['html', 'htm', 'xhtml', 'css', 'scss', 'less', 'js', 'mjs', 'cjs', 'json', 'jsonl', 'ndjson', 'map', 'txt', 'text', 'xml', 'svg', 'xsl', 'xslt', 'xsd', 'rss', 'atom', 'wsdl', 'plist', 'md', 'markdown', 'mdx', 'rst', 'adoc', 'tex', 'csv', 'tsv', 'yaml', 'yml', 'toml', 'sql', 'ts', 'tsx', 'jsx', 'vue', 'svelte', 'astro', 'graphql', 'gql', 'sh', 'bash', 'zsh', 'py', 'pyw', 'ipynb', 'java', 'class', 'c', 'h', 'cpp', 'hpp', 'cc', 'hh', 'cxx', 'hxx', 'go', 'rs', 'php', 'rb', ' erb', 'kt', 'kts', 'swift', 'dart', 'scala', 'sc', 'cs', 'fs', 'fsx', 'vb', 'pl', 'pm', 'lua', 'r', 'jl', 'ex', 'exs', 'clj', 'cljs', 'cljc', 'edn', 'sol', 'move', 'proto', 'thrift', 'graphqls', 'prisma', 'gql', 'ini', 'cfg', 'conf', 'env', 'properties', 'log', 'diff', 'patch', 'lock']);
const imageExt = new Set(['jpg', 'jpeg', 'jpe', 'jfif', 'pjpeg', 'pjp', 'png', 'apng', 'webp', 'avif', 'bmp', 'dib', 'gif', 'svg', 'svgz', 'ico', 'cur', 'tif', 'tiff', 'heic', 'heif', 'jxl', 'jp2', 'j2k', 'jpf', 'jpx', 'jpm', 'mj2', 'psd', 'raw', 'dng', 'cr2', 'cr3', 'nef', 'nrw', 'arw', 'orf', 'rw2', 'raf', 'pef']);
const audioExt = new Set(['wav', 'wave', 'mp3', 'mp2', 'mpga', 'm4a', 'm4b', 'm4p', 'mp4', 'aac', 'adts', 'ogg', 'oga', 'opus', 'webm', 'flac', 'aiff', 'aif', 'aifc', 'caf', 'amr', '3gp', '3g2', 'mid', 'midi', 'mka', 'wma', 'alac', 'ape', 'wv', 'tta', 'dsf', 'dff', 'mogg']);
const officeExt = new Set(['doc', 'docx', 'docm', 'dot', 'dotx', 'dotm', 'xls', 'xlsx', 'xlsm', 'xlsb', 'xlt', 'xltx', 'xltm', 'xlam', 'ppt', 'pptx', 'pptm', 'pps', 'ppsx', 'ppsm', 'pot', 'potx', 'potm', 'ppam', 'sldx', 'sldm', 'odt', 'ods', 'odp', 'odg', 'odf', 'ott', 'ots', 'otp', 'odm', 'oth', 'rtf']);
const zipContainerExt = new Set(['docx', 'docm', 'dotx', 'dotm', 'xlsx', 'xlsm', 'xlsb', 'xltx', 'xltm', 'xlam', 'pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm', 'ppam', 'sldx', 'sldm', 'odt', 'ods', 'odp', 'odg', 'odf', 'ott', 'ots', 'otp', 'odm', 'oth', 'epub', 'cbz', 'jar', 'war', 'ear', 'apk', 'aab', 'kmz', 'xpi', 'crx', 'vsix', 'whl', 'nupkg', 'doc', 'xls', 'ppt', 'rtf']);
const legacyOfficeExt = new Set(['doc', 'xls', 'ppt', 'rtf']); 
const extOf = name => (name.split('.').pop() || '').toLowerCase();
const prettySize = bytes => {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / (1024 ** i)).toFixed(i ? 1 : 0)} ${units[i]}`;
};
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
  for (const file of list) {
    if (!files.some(existing => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified)) files.push(file);
  }
  resetResults();
  renderFiles();
}

function renderFiles() {
  fileList.innerHTML = '';
  queueWrap.classList.toggle('hidden', files.length === 0);
  clearButton.classList.toggle('hidden', files.length === 0);
  updateProcessAvailability();
  document.getElementById('file-count').textContent = files.length ? `(${files.length})` : '';
  document.getElementById('total-size').textContent = files.length ? `${prettySize(files.reduce((sum,file) => sum + file.size, 0))} total` : '';
  files.forEach((file, index) => {
    const extension = extOf(file.name) || 'FILE';
    const row = document.createElement('div');
    row.className = 'file-row flex items-center gap-3 rounded-xl border border-[#eeeef4] bg-white px-3 py-3';
    row.innerHTML = `<span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f2f1ff] text-[10px] font-extrabold uppercase tracking-wide text-[#5b4bdb]">${escapeHtml(extension.slice(0,5))}</span><span class="min-w-0 flex-1"><b class="block truncate text-sm font-semibold text-slate-800">${escapeHtml(file.name)}</b><small class="text-xs text-slate-500">${prettySize(file.size)} · ${escapeHtml(file.type || 'unknown type')}</small></span><button type="button" aria-label="Remove ${escapeHtml(file.name)}" class="remove-file grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5.3 5.3a1 1 0 0 1 1.4 0L10 8.6l3.3-3.3a1 1 0 1 1 1.4 1.4L11.4 10l3.3 3.3a1 1 0 0 1-1.4 1.4L10 11.4l-3.3 3.3a1 1 0 0 1-1.4-1.4L8.6 10 5.3 6.7a1 1 0 0 1 0-1.4Z"/></svg></button>`;
    row.querySelector('.remove-file').addEventListener('click', () => {
      files.splice(index, 1);
      resetResults();
      renderFiles();
    });
    fileList.appendChild(row);
  });
}

dropZone.addEventListener('click', () => input.click());
input.addEventListener('change', event => {
  addFiles(event.target.files);
  input.value = '';
});
['dragenter', 'dragover'].forEach(type => dropZone.addEventListener(type, event => {
  event.preventDefault();
  dropZone.classList.add('drop-active');
}));
['dragleave', 'drop'].forEach(type => dropZone.addEventListener(type, event => {
  event.preventDefault();
  dropZone.classList.remove('drop-active');
}));
dropZone.addEventListener('drop', event => addFiles(event.dataTransfer.files));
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

function updateOptions() {
  const action = actionSelect.value;
  const needsImageOptions = ['auto', 'image'].includes(action);
  const hasAction = Boolean(action);
  qualityWrap.classList.toggle('hidden', !needsImageOptions);
  formatWrap.classList.toggle('hidden', !needsImageOptions || !qualitySelect.value);
  notice.classList.toggle('hidden', !hasAction);
  const labels = {
    auto: 'Smart optimize tries the best available browser action for each file. If a format or codec is unavailable, it safely packages the untouched original in a ZIP.',
          image: 'JPG, PNG, WebP, AVIF, BMP, GIF, SVG, TIFF, HEIC/HEIF, JPEG 2000 and camera RAW extensions are recognized. Conversion still depends on browser image decoding; unsupported inputs can be packaged with ZIP.',
      audio: 'Common audio formats are decoded and recorded as Opus where supported. Codec availability depends on your browser and the source file.',
      minify: 'Supported markup, JSON, stylesheets and scripts are processed locally. Script minification is conservative; review output before publishing.',
      pdf: 'PDFs are re-saved locally where supported. This may not reduce file size; scanned pages are not recompressed.',
      office: 'Modern Office, OpenDocument and other ZIP-based packages can be recompressed. Legacy Office files and RTF are preserved inside ZIP; document contents are not converted.',
    zip: 'Selected files are bundled into one ZIP archive. Already-compressed formats may not get smaller.'
  };
  notice.textContent = labels[action] || labels.auto;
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

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function outputName(name, extension) {
  return `${name.replace(/\.[^.]+$/, '')}.${extension}`;
}

function fileBlob(file) {
  return file.arrayBuffer().then(buffer => new Blob([buffer], {
    type: file.type || 'application/octet-stream'
  }));
}

function getAction(file) {
  if (actionSelect.value !== 'auto') return actionSelect.value;
  const ext = extOf(file.name);
  if (imageExt.has(ext)) return 'image';
  if (audioExt.has(ext)) return 'audio';
  if (textExt.has(ext)) return 'minify';
  if (ext === 'pdf') return 'pdf';
  if (zipContainerExt.has(ext)) return 'office';
  if (officeExt.has(ext)) return 'zip';
  return 'zip';
}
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
  if (ext === 'json') return JSON.stringify(JSON.parse(text));
  if (['jsonl', 'ndjson'].includes(ext)) return text.split(/\r?\n/).map(line => line.trim() ? JSON.stringify(JSON.parse(line)) : '').filter(Boolean).join('\n');
  if (ext === 'ipynb') return JSON.stringify(JSON.parse(text));
  if (['html', 'htm', 'xhtml', 'xml', 'svg', 'xsl', 'xslt', 'xsd', 'rss', 'atom', 'wsdl', 'plist', 'vue', 'svelte'].includes(ext)) return text.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/[\t\r\n]+/g, ' ').trim();
  if (['css', 'scss', 'less'].includes(ext)) return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{}:;,>+~])\s*/g, '$1').replace(/;}/g, '}').trim();
  if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx'].includes(ext)) return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/[\t\r]+/g, '').replace(/\n{2,}/g, '\n').trim();
  if (ext === 'json' || ext === 'map') return JSON.stringify(JSON.parse(text));
  return text;
}
async function minifyFile(file) {
  const ext = extOf(file.name);
  if (!textExt.has(ext)) throw new Error('This file is not a supported text, markup, or code format. Choose Smart optimize or ZIP to preserve it.');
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
async function optimizePdf(file) {
  if (!window.PDFLib) throw new Error('PDF support could not be loaded. Check your internet connection, or choose ZIP to preserve the original.');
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
  if (legacyOfficeExt.has(extOf(file.name))) {
    return makeZip([{
      name: file.name,
      blob: await fileBlob(file)
    }], outputName(file.name, 'zip'));
  }
  const zip = await JSZip.loadAsync(file);
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: {
      level: 9
    }
  });
  return {
    blob,
    name: outputName(file.name, 'zip')
  };
}
async function makeZip(list, filename = 'a2z-files.zip') {
  const zip = new JSZip();
  for (const item of list) zip.file(item.name, item.blob);
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: {
      level: 6
    }
  });
  return {
    blob,
    name: filename
  };
}
async function processFile(file) {
  const action = getAction(file);
  const preserveOriginal = () => makeZip([{
    name: file.name,
    blob: fileBlob(file)
  }], outputName(file.name, 'zip'));
  try {
    if (action === 'image') return await convertImage(file);
    if (action === 'audio') return await transcodeAudio(file);
    if (action === 'minify') return await minifyFile(file);
    if (action === 'pdf') return await optimizePdf(file);
    if (action === 'office') return await repackOffice(file);
    if (action === 'zip') return await preserveOriginal();
    throw new Error('Choose a supported tool for this file.');
  } catch (error) {
    // Smart optimize never discards a file when a browser codec or parser is unavailable.
    if (actionSelect.value === 'auto' && action !== 'zip') return preserveOriginal();
    throw error;
  }
}
processButton.addEventListener('click', async () => {
  if (!files.length) return;
  processButton.disabled = true;
  processButton.querySelector('span').textContent = 'Working…';
  outputFiles = [];
  results.innerHTML = '';
  results.classList.remove('hidden');
  downloadAllButton.classList.add('hidden');
  let successes = 0;
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    setStatus(`Processing ${i + 1} of ${files.length}: ${file.name}`);
    try {
      const output = await processFile(file);
      outputFiles.push(output);
      successes++;
      const saved = file.size - output.blob.size;
      const delta = saved > 0 ? `${prettySize(saved)} smaller` : output.blob.size === file.size ? 'same size' : `${prettySize(-saved)} larger`;
      const row = document.createElement('div');
      row.className = 'flex flex-wrap items-center gap-2 rounded-xl border border-[#e7f2ed] bg-[#f7fcf9] px-3.5 py-3';
      row.innerHTML = `<span class="grid h-8 w-8 place-items-center rounded-full bg-[#e4f6ee] text-[var(--color-green)]"><svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.4 7.4a1 1 0 0 1-1.4 0L4.3 10.5a1 1 0 1 1 1.4-1.4l2.9 2.9 6.7-6.7a1 1 0 0 1 1.4 0Z" clip-rule="evenodd"/></svg></span><span class="min-w-0 flex-1"><b class="block truncate text-sm text-slate-800">${escapeHtml(output.name)}</b><small class="text-xs text-slate-500">${prettySize(output.blob.size)} · ${delta}</small></span><button class="save-one rounded-lg px-3 py-2 text-xs font-bold text-[var(--color-primary)] hover:bg-white">Download</button>`;
      row.querySelector('.save-one').addEventListener('click', () => downloadBlob(output.blob, output.name));
      results.appendChild(row);
    } catch (error) {
      const row = document.createElement('div');
      row.className = 'rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700';
      row.innerHTML = `<b class="block">${escapeHtml(file.name)} — could not process</b><span class="text-xs">${escapeHtml(error.message || 'Unsupported file format.')}</span>`;
      results.appendChild(row);
    }
  }
  updateProcessAvailability();
  processButton.querySelector('span').textContent = 'Optimize files';
  if (successes) {
    setStatus(`${successes} of ${files.length} file${files.length === 1 ? '' : 's'} ready to download.`, successes === files.length ? 'success' : 'info');
    downloadAllButton.classList.toggle('hidden', outputFiles.length < 2);
  } else setStatus('No files could be processed. Check the messages below and try another tool.', 'error');
});
downloadAllButton.addEventListener('click', async () => {
  try {
    downloadAllButton.disabled = true;
    downloadAllButton.textContent = 'Preparing ZIP…';
    const result = await makeZip(outputFiles);
    downloadBlob(result.blob, result.name);
  } catch (error) {
    setStatus(error.message || 'Could not create ZIP.', 'error');
  } finally {
    downloadAllButton.disabled = false;
    downloadAllButton.textContent = 'Download all as ZIP';
  }
});

// Build a downloadable copy of the static project files.
document.getElementById('project-download').addEventListener('click', async event => {
  event.preventDefault();
  if (!window.JSZip) {
    setStatus('ZIP library is not available. Check your internet connection and try again.', 'error');
    return;
  }
  const link = event.currentTarget;
  const original = link.innerHTML;
  link.innerHTML = '<span>Preparing project…</span>';
  try {
    const project = new JSZip();
    for (const path of ['/index.html', '/theme.css', '/app.js']) {
      const response = await fetch(path);
      if (!response.ok) throw new Error(`Could not load ${path}`);
      project.file(path.slice(1), await response.text());
    }
    project.file('README.txt', 'a2z — File tools, made simple\n\nOpen index.html from a local web server or publish these static files. Tailwind CSS, JSZip and fonts load from public CDNs.\n\nEdit AUTHOR_NAME and AUTHOR_WEBSITE at the top of app.js with your details.\n');
    const blob = await project.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: {
        level: 7
      }
    });
    downloadBlob(blob, 'a2z-project.zip');
  } catch (_) {
    setStatus('Project ZIP could not be created. Make sure the site is hosted from a web server.', 'error');
  } finally {
    link.innerHTML = original;
  }
});

// Load PDF support lazily; other tools work without it.
const pdfScript = document.createElement('script');
pdfScript.src = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
pdfScript.async = true;
document.head.appendChild(pdfScript);

if (AUTHOR_NAME !== 'Your Name') {
  const nameLink = document.getElementById('author-name');
  nameLink.textContent = AUTHOR_NAME;
  nameLink.href = AUTHOR_WEBSITE;
}
if (AUTHOR_WEBSITE !== 'https://yourwebsite.com') {
  const website = document.getElementById('author-site');
  try {
    website.href = new URL(AUTHOR_WEBSITE).href;
    website.textContent = new URL(AUTHOR_WEBSITE).hostname;
  } catch (_) {}
}
