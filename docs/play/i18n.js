/* i18n.js — the interface in English, Hindi and Gujarati.
 *
 * What is translated: everything the app says in its own voice — navigation, headings,
 * the action list, buttons, statuses, the notices above the buttons, and the labels on the
 * report.
 *
 * What is not, deliberately: the format's own vocabulary. `CHCE`, `ZTIX`, `crc32`,
 * `RANS_CTX`, `LZMA2_FALLBACK`, `--parallel` are identifiers, not prose; translating them
 * would make the report disagree with `ziptastic info`. The long diagnostic sentences under
 * each integrity check are English for the same reason — they quote the format spec — and
 * `docs/STATUS.md` says so.
 *
 * No network, no build step, no locale files to fetch: one table, in the page.
 */
(function (root) {
  'use strict';

  var STRINGS = {
    /* ---- chrome ---- */
    'nav.workspace': { en: 'Workspace', hi: 'कार्यक्षेत्र', gu: 'કાર્યક્ષેત્ર' },
    'nav.compression': { en: 'Compression', hi: 'संपीड़न', gu: 'સંકોચન' },
    'nav.ziptastic': { en: 'Ziptastic', hi: 'ज़िप्टैस्टिक', gu: 'ઝિપ્ટાસ્ટિક' },
    'nav.formats': { en: 'Formats', hi: 'फ़ॉर्मैट', gu: 'ફોર્મેટ' },
    'skip': { en: 'Skip to the workspace', hi: 'सीधे कार्यक्षेत्र पर जाएँ', gu: 'સીધા કાર્યક્ષેત્ર પર જાઓ' },

    /* ---- hero ---- */
    'hero.badge': { en: 'Private processing · no account · works offline', hi: 'निजी प्रोसेसिंग · कोई खाता नहीं · ऑफ़लाइन चलता है', gu: 'ખાનગી પ્રોસેસિંગ · ખાતું નહીં · ઓફલાઇન ચાલે છે' },
    'hero.line1': { en: 'File busywork,', hi: 'फ़ाइलों का झंझट,', gu: 'ફાઇલોની ઝંઝટ,' },
    'hero.line2': { en: 'beautifully handled.', hi: 'सलीक़े से निपटाया।', gu: 'સુઘડ રીતે પતાવ્યું.' },
    'hero.body': { en: 'Convert, compress, minify and unpack your files in one calm workspace — and read a ziptastic .dr archive down to its block table. Nothing leaves your device.',
      hi: 'एक ही शांत कार्यक्षेत्र में फ़ाइलें बदलें, संपीड़ित करें, छोटी करें और खोलें — और ziptastic .dr आर्काइव को उसकी ब्लॉक तालिका तक पढ़ें। कुछ भी आपके डिवाइस से बाहर नहीं जाता।',
      gu: 'એક જ શાંત કાર્યક્ષેત્રમાં ફાઇલો બદલો, સંકોચો, નાની કરો અને ખોલો — અને ziptastic .dr આર્કાઇવને તેના બ્લોક ટેબલ સુધી વાંચો. કંઈ પણ તમારા ઉપકરણની બહાર જતું નથી.' },

    /* ---- workspace ---- */
    'ws.label': { en: 'Workspace', hi: 'कार्यक्षेत्र', gu: 'કાર્યક્ષેત્ર' },
    'ws.title': { en: 'Bring your files', hi: 'अपनी फ़ाइलें लाइए', gu: 'તમારી ફાઇલો લાવો' },
    'ws.hint': { en: 'Add one or more files, then choose an action.', hi: 'एक या अधिक फ़ाइलें जोड़ें, फिर क्रिया चुनें।', gu: 'એક કે વધુ ફાઇલો ઉમેરો, પછી ક્રિયા પસંદ કરો.' },
    'ws.clear': { en: 'Clear all', hi: 'सब हटाएँ', gu: 'બધું દૂર કરો' },
    'ws.drop': { en: 'Drop files here, or', hi: 'फ़ाइलें यहाँ छोड़ें, या', gu: 'ફાઇલો અહીં મૂકો, અથવા' },
    'ws.browse': { en: 'browse', hi: 'ब्राउज़ करें', gu: 'બ્રાઉઝ કરો' },
    'ws.drop.hint': { en: 'Images, audio, documents, code, archives — and ziptastic .dr', hi: 'चित्र, ऑडियो, दस्तावेज़, कोड, आर्काइव — और ziptastic .dr', gu: 'ચિત્રો, ઓડિયો, દસ્તાવેજ, કોડ, આર્કાઇવ — અને ziptastic .dr' },
    'ws.limits': { en: 'Up to 250 MB per file · 750 MB per selection · 500 files · 500 MB unpacked', hi: 'प्रति फ़ाइल 250 MB तक · प्रति चयन 750 MB · 500 फ़ाइलें · खोलने पर 500 MB', gu: 'ફાઇલ દીઠ 250 MB સુધી · પસંદગી દીઠ 750 MB · 500 ફાઇલો · ખોલતાં 500 MB' },
    'ws.worker': { en: 'Compression runs in a worker thread, so the page keeps responding.', hi: 'संपीड़न वर्कर थ्रेड में चलता है, इसलिए पेज प्रतिक्रियाशील रहता है।', gu: 'સંકોચન વર્કર થ્રેડમાં ચાલે છે, તેથી પેજ પ્રતિસાદી રહે છે.' },
    'ws.files': { en: 'Files', hi: 'फ़ाइलें', gu: 'ફાઇલો' },
    'ws.total': { en: 'total', hi: 'कुल', gu: 'કુલ' },
    'ws.action': { en: 'Choose an action', hi: 'क्रिया चुनें', gu: 'ક્રિયા પસંદ કરો' },
    'ws.action.placeholder': { en: 'Choose an action…', hi: 'क्रिया चुनें…', gu: 'ક્રિયા પસંદ કરો…' },
    'ws.quality': { en: 'Image quality', hi: 'चित्र गुणवत्ता', gu: 'ચિત્ર ગુણવત્તા' },
    'ws.quality.placeholder': { en: 'Choose image quality…', hi: 'चित्र गुणवत्ता चुनें…', gu: 'ચિત્ર ગુણવત્તા પસંદ કરો…' },
    'ws.quality.balanced': { en: 'Balanced · recommended', hi: 'संतुलित · अनुशंसित', gu: 'સંતુલિત · ભલામણ કરેલ' },
    'ws.quality.smaller': { en: 'Smaller file', hi: 'छोटी फ़ाइल', gu: 'નાની ફાઇલ' },
    'ws.quality.higher': { en: 'Higher quality', hi: 'अधिक गुणवत्ता', gu: 'વધુ ગુણવત્તા' },
    'ws.format': { en: 'Image output format', hi: 'चित्र आउटपुट फ़ॉर्मैट', gu: 'ચિત્ર આઉટપુટ ફોર્મેટ' },
    'ws.format.placeholder': { en: 'Choose output format…', hi: 'आउटपुट फ़ॉर्मैट चुनें…', gu: 'આઉટપુટ ફોર્મેટ પસંદ કરો…' },
    'ws.format.webp': { en: 'WebP · compact images', hi: 'WebP · छोटे चित्र', gu: 'WebP · નાનાં ચિત્રો' },
    'ws.format.jpeg': { en: 'JPEG', hi: 'JPEG', gu: 'JPEG' },
    'ws.format.png': { en: 'PNG · lossless', hi: 'PNG · बिना गुणवत्ता हानि', gu: 'PNG · ગુણવત્તા ન ગુમાવે' },
    'ws.level': { en: 'Compression level', hi: 'संपीड़न स्तर', gu: 'સંકોચન સ્તર' },
    'ws.level.fast': { en: 'Fast', hi: 'तेज़', gu: 'ઝડપી' },
    'ws.level.balanced': { en: 'Balanced', hi: 'संतुलित', gu: 'સંતુલિત' },
    'ws.level.maximum': { en: 'Maximum', hi: 'अधिकतम', gu: 'મહત્તમ' },
    'ws.level.hint': { en: 'Maximum is slowest and smallest. Already-compressed files are stored, not deflated twice.', hi: 'अधिकतम सबसे धीमा और सबसे छोटा है। पहले से संपीड़ित फ़ाइलें दोबारा संपीड़ित नहीं, सीधे रखी जाती हैं।', gu: 'મહત્તમ સૌથી ધીમું અને સૌથી નાનું છે. પહેલેથી સંકોચાયેલી ફાઇલો ફરી સંકોચાતી નથી, સીધી રાખવામાં આવે છે.' },
    'ws.repro': { en: 'Reproducible archive', hi: 'पुनरुत्पाद्य आर्काइव', gu: 'પુનરુત્પાદ્ય આર્કાઇવ' },
    'ws.repro.hint': { en: 'one fixed timestamp for every entry, so two runs over the same files produce the same bytes.', hi: 'हर प्रविष्टि के लिए एक ही समय-चिह्न, ताकि वही फ़ाइलें दोबारा चलाने पर वही बाइट्स बनें।', gu: 'દરેક એન્ટ્રી માટે એક જ સમયચિહ્ન, જેથી એ જ ફાઇલો ફરી ચલાવતાં એ જ બાઇટ્સ બને.' },
    'ws.target': { en: 'Target size (optional)', hi: 'लक्ष्य आकार (वैकल्पिक)', gu: 'લક્ષ્ય કદ (વૈકલ્પિક)' },
    'ws.target.hint': { en: 'Searches the highest quality that still fits. Leave empty to use the quality above.', hi: 'जो गुणवत्ता आकार में फ़िट हो, वही सबसे ऊँची चुनी जाती है। खाली छोड़ें तो ऊपर की गुणवत्ता लगेगी।', gu: 'જે ગુણવત્તા કદમાં બંધ બેસે તે સૌથી ઊંચી પસંદ થાય છે. ખાલી છોડો તો ઉપરની ગુણવત્તા વપરાશે.' },
    'ws.audio.bitrate': { en: 'Audio bitrate', hi: 'ऑडियो बिटरेट', gu: 'ઓડિયો બિટરેટ' },
    'ws.run': { en: 'Run action', hi: 'क्रिया चलाएँ', gu: 'ક્રિયા ચલાવો' },
    'ws.working': { en: 'Working…', hi: 'काम जारी…', gu: 'કામ ચાલુ…' },
    'ws.stop': { en: 'Stop', hi: 'रोकें', gu: 'બંધ કરો' },
    'ws.downloadAll': { en: 'Download all as ZIP', hi: 'सब कुछ ZIP में डाउनलोड करें', gu: 'બધું ZIP માં ડાઉનલોડ કરો' },
    'ws.preparing': { en: 'Preparing ZIP…', hi: 'ZIP तैयार हो रहा है…', gu: 'ZIP તૈયાર થાય છે…' },
    'ws.download': { en: 'Download', hi: 'डाउनलोड', gu: 'ડાઉનલોડ' },
    'ws.results': { en: 'Results', hi: 'परिणाम', gu: 'પરિણામ' },

    /* ---- actions ---- */
    'act.auto': { en: 'Smart optimize', hi: 'स्मार्ट ऑप्टिमाइज़', gu: 'સ્માર્ટ ઓપ્ટિમાઇઝ' },
    'act.image': { en: 'Convert / compress image', hi: 'चित्र बदलें / संपीड़ित करें', gu: 'ચિત્ર બદલો / સંકોચો' },
    'act.audio': { en: 'Convert audio to Opus', hi: 'ऑडियो को Opus में बदलें', gu: 'ઓડિયોને Opus માં બદલો' },
    'act.minify': { en: 'Minify code or text', hi: 'कोड या टेक्स्ट छोटा करें', gu: 'કોડ કે ટેક્સ્ટ નાનું કરો' },
    'act.pdf': { en: 'Optimize PDF', hi: 'PDF ऑप्टिमाइज़ करें', gu: 'PDF ઓપ્ટિમાઇઝ કરો' },
    'act.office': { en: 'Repack Office / OpenDocument', hi: 'Office / OpenDocument पुनः पैक करें', gu: 'Office / OpenDocument ફરી પેક કરો' },
    'act.zip': { en: 'Compress to ZIP', hi: 'ZIP में संपीड़ित करें', gu: 'ZIP માં સંકોચો' },
    'act.gzip': { en: 'Compress to gzip (.gz)', hi: 'gzip (.gz) में संपीड़ित करें', gu: 'gzip (.gz) માં સંકોચો' },
    'act.deflate': { en: 'Compress to deflate (.zz)', hi: 'deflate (.zz) में संपीड़ित करें', gu: 'deflate (.zz) માં સંકોચો' },
    'act.unzip': { en: 'Extract a ZIP', hi: 'ZIP खोलें', gu: 'ZIP ખોલો' },
    'act.gunzip': { en: 'Decompress .gz / .zz', hi: '.gz / .zz खोलें', gu: '.gz / .zz ખોલો' },
    'act.dr': { en: 'Inspect a ziptastic .dr', hi: 'ziptastic .dr देखें', gu: 'ziptastic .dr જુઓ' },


    'hero.chip1': { en: 'Images & graphics', hi: 'चित्र और ग्राफ़िक्स', gu: 'ચિત્રો અને ગ્રાફિક્સ' },
    'hero.chip2': { en: 'Audio & documents', hi: 'ऑडियो और दस्तावेज़', gu: 'ઓડિયો અને દસ્તાવેજ' },
    'hero.chip3': { en: 'gzip · deflate · ZIP', hi: 'gzip · deflate · ZIP', gu: 'gzip · deflate · ZIP' },
    'hero.chip4': { en: 'ziptastic .dr', hi: 'ziptastic .dr', gu: 'ziptastic .dr' },
    'tile.image': { en: 'Images', hi: 'चित्र', gu: 'ચિત્રો' },
    'tile.audio': { en: 'Audio', hi: 'ऑडियो', gu: 'ઓડિયો' },
    'tile.code': { en: 'Code & text', hi: 'कोड और टेक्स्ट', gu: 'કોડ અને ટેક્સ્ટ' },
    'tile.compress': { en: 'Compress', hi: 'संपीड़ित करें', gu: 'સંકોચો' },
    'aside.privacy.body': { en: 'Files are processed locally in your browser. No upload, no account, no telemetry. Every library is vendored in this repository, so the page makes no network request at all — it works from a USB stick.',
      hi: 'फ़ाइलें आपके ब्राउज़र में ही संसाधित होती हैं। कोई अपलोड नहीं, कोई खाता नहीं, कोई टेलीमेट्री नहीं। हर लाइब्रेरी इसी रिपॉज़िटरी में रखी है, इसलिए पेज कोई नेटवर्क अनुरोध नहीं करता — यह पेन ड्राइव से भी चलता है।',
      gu: 'ફાઇલો તમારા બ્રાઉઝરમાં જ પ્રોસેસ થાય છે. અપલોડ નહીં, ખાતું નહીં, ટેલિમેટ્રી નહીં. દરેક લાઇબ્રેરી આ જ રિપોઝિટરીમાં રાખેલી છે, તેથી પેજ કોઈ નેટવર્ક વિનંતી કરતું નથી — તે પેન ડ્રાઇવમાંથી પણ ચાલે છે.' },
    'quick.image': { en: 'Image converter', hi: 'चित्र कन्वर्टर', gu: 'ચિત્ર કન્વર્ટર' },
    'quick.image.hint': { en: 'JPG, PNG, WebP, BMP, GIF*', hi: 'JPG, PNG, WebP, BMP, GIF*', gu: 'JPG, PNG, WebP, BMP, GIF*' },
    'quick.audio': { en: 'Audio to Opus', hi: 'ऑडियो से Opus', gu: 'ઓડિયોથી Opus' },
    'quick.audio.hint': { en: 'Browser-supported audio', hi: 'ब्राउज़र-समर्थित ऑडियो', gu: 'બ્રાઉઝર-સપોર્ટેડ ઓડિયો' },
    'quick.minify': { en: 'Code & text minifier', hi: 'कोड और टेक्स्ट मिनिफ़ायर', gu: 'કોડ અને ટેક્સ્ટ મિનિફાયર' },
    'quick.minify.hint': { en: 'HTML, CSS, JS, JSON, XML…', hi: 'HTML, CSS, JS, JSON, XML…', gu: 'HTML, CSS, JS, JSON, XML…' },
    'quick.zip': { en: 'ZIP compressor', hi: 'ZIP कंप्रेसर', gu: 'ZIP કોમ્પ્રેસર' },
    'quick.zip.hint': { en: 'Bundle files, deflate each entry', hi: 'फ़ाइलें बंडल करें, हर प्रविष्टि संपीड़ित करें', gu: 'ફાઇલો બંડલ કરો, દરેક એન્ટ્રી સંકોચો' },
    'quick.gzip': { en: 'gzip one file', hi: 'एक फ़ाइल gzip करें', gu: 'એક ફાઇલ gzip કરો' },
    'quick.gzip.hint': { en: '.gz, for logs, JSON and text', hi: '.gz, लॉग, JSON और टेक्स्ट के लिए', gu: '.gz, લોગ, JSON અને ટેક્સ્ટ માટે' },

    /* ---- aside ---- */
    'aside.privacy': { en: 'Private by design', hi: 'डिज़ाइन से निजी', gu: 'ડિઝાઇનથી ખાનગી' },
    'aside.quick': { en: 'Quick tools', hi: 'तुरंत औज़ार', gu: 'ઝડપી સાધનો' },

    /* ---- report ---- */
    'dr.title': { en: 'Read a .dr archive without unpacking it.', hi: '.dr आर्काइव को बिना खोले पढ़ें।', gu: '.dr આર્કાઇવ ખોલ્યા વિના વાંચો.' },
    'dr.drop': { en: 'Drop a .dr here, or', hi: '.dr यहाँ छोड़ें, या', gu: '.dr અહીં મૂકો, અથવા' },
    'dr.sound': { en: 'Structurally sound', hi: 'संरचना ठीक है', gu: 'રચના યોગ્ય છે' },
    'dr.checks.passed': { en: 'checks passed', hi: 'जाँचें पास हुईं', gu: 'તપાસ પાસ થઈ' },
    'dr.failed': { en: 'check(s) failed', hi: 'जाँच विफल', gu: 'તપાસ નિષ્ફળ' },
    'dr.blockAccess': { en: 'block access', hi: 'ब्लॉक एक्सेस', gu: 'બ્લોક એક્સેસ' },
    'dr.blockTable': { en: 'Block table', hi: 'ब्लॉक तालिका', gu: 'બ્લોક ટેબલ' },
    'dr.integrity': { en: 'Integrity', hi: 'अखंडता', gu: 'અખંડિતતા' },
    'dr.copy': { en: 'Copy report', hi: 'रिपोर्ट कॉपी करें', gu: 'રિપોર્ટ કૉપી કરો' },
    'dr.markdown': { en: 'Copy as Markdown', hi: 'Markdown में कॉपी करें', gu: 'Markdown માં કૉપી કરો' },
    'dr.saveJson': { en: 'Save as JSON', hi: 'JSON में सहेजें', gu: 'JSON માં સાચવો' },
    'dr.saveManifest': { en: 'Save manifest material', hi: 'मैनिफ़ेस्ट सामग्री सहेजें', gu: 'મેનિફેસ્ટ સામગ્રી સાચવો' },
    'dr.compare': { en: 'Compare…', hi: 'तुलना करें…', gu: 'તુલના કરો…' },
    'dr.copied': { en: 'Copied', hi: 'कॉपी हो गया', gu: 'કૉપી થયું' },


    /* ---- the lower half of the page ---- */
    'brand.tagline': { en: 'Your files, in good hands.', hi: 'आपकी फ़ाइलें, सुरक्षित हाथों में।', gu: 'તમારી ફાઇલો, સુરક્ષિત હાથમાં.' },
    'ws.remember': { en: 'Remember this queue on this device (names and sizes only — off by default)', hi: 'इस डिवाइस पर यह सूची याद रखें (केवल नाम और आकार — डिफ़ॉल्ट रूप से बंद)', gu: 'આ ઉપકરણ પર આ યાદી યાદ રાખો (ફક્ત નામ અને કદ — મૂળભૂત રીતે બંધ)' },
    'audio.64': { en: '64 kbps · speech, smallest', hi: '64 kbps · वाणी, सबसे छोटा', gu: '64 kbps · વાણી, સૌથી નાનું' },
    'audio.96': { en: '96 kbps · balanced', hi: '96 kbps · संतुलित', gu: '96 kbps · સંતુલિત' },
    'audio.128': { en: '128 kbps · music', hi: '128 kbps · संगीत', gu: '128 kbps · સંગીત' },
    'note.title': { en: 'A note on conversions', hi: 'रूपांतरण पर एक बात', gu: 'રૂપાંતરણ વિશે એક વાત' },
    'note.body': { en: 'There is no safe universal converter for every file. Scripts, executables, PDFs and Office documents are not converted into unrelated formats; unsupported files are packaged without changing their contents.',
      hi: 'हर फ़ाइल के लिए कोई सुरक्षित सार्वभौमिक कन्वर्टर नहीं है। स्क्रिप्ट, एक्ज़ीक्यूटेबल, PDF और Office दस्तावेज़ असंबंधित फ़ॉर्मैट में नहीं बदले जाते; असमर्थित फ़ाइलें बिना बदले पैक कर दी जाती हैं।',
      gu: 'દરેક ફાઇલ માટે કોઈ સુરક્ષિત સાર્વત્રિક કન્વર્ટર નથી. સ્ક્રિપ્ટ, એક્ઝિક્યુટેબલ, PDF અને Office દસ્તાવેજ અસંબંધિત ફોર્મેટમાં બદલાતા નથી; અસમર્થિત ફાઇલો બદલ્યા વિના પેક થાય છે.' },

    'comp.label': { en: 'Compression', hi: 'संपीड़न', gu: 'સંકોચન' },
    'comp.title': { en: 'Three formats, one honest ratio.', hi: 'तीन फ़ॉर्मैट, एक ईमानदार अनुपात।', gu: 'ત્રણ ફોર્મેટ, એક પ્રામાણિક ગુણોત્તર.' },
    'comp.body': { en: 'Every result is measured against the input and reported, including when it grew. Nothing is called a win because it finished.',
      hi: 'हर परिणाम इनपुट से नापकर बताया जाता है, बढ़ने पर भी। कोई काम सिर्फ़ पूरा होने से जीत नहीं कहलाता।',
      gu: 'દરેક પરિણામ ઇનપુટ સામે માપીને જણાવાય છે, વધે તો પણ. ફક્ત પૂરું થવાથી કોઈ કામ જીત ગણાતું નથી.' },
    'comp.zip.title': { en: 'One archive, every entry deflated', hi: 'एक आर्काइव, हर प्रविष्टि संपीड़ित', gu: 'એક આર્કાઇવ, દરેક એન્ટ્રી સંકોચાયેલી' },
    'comp.zip.body': { en: 'DEFLATE per entry at the level you pick, store for anything already compressed, and CRC-32 on every file so the archive checks itself.',
      hi: 'हर प्रविष्टि आपके चुने स्तर पर DEFLATE, पहले से संपीड़ित के लिए store, और हर फ़ाइल पर CRC-32 ताकि आर्काइव ख़ुद को जाँच ले।',
      gu: 'દરેક એન્ટ્રી તમે પસંદ કરેલા સ્તરે DEFLATE, પહેલેથી સંકોચાયેલી માટે store, અને દરેક ફાઇલ પર CRC-32 જેથી આર્કાઇવ પોતાને ચકાસે.' },
    'comp.gzip.title': { en: '.gz for a single file', hi: 'एक फ़ाइल के लिए .gz', gu: 'એક ફાઇલ માટે .gz' },
    'comp.gzip.body': { en: 'The format a web server or a log pipeline expects. The original name and modification time are kept inside the header.',
      hi: 'वह फ़ॉर्मैट जो वेब सर्वर या लॉग पाइपलाइन चाहती है। मूल नाम और बदलाव का समय हेडर में रखा जाता है।',
      gu: 'વેબ સર્વર કે લોગ પાઇપલાઇન જે ફોર્મેટ ધારે છે. મૂળ નામ અને બદલાવનો સમય હેડરમાં રાખવામાં આવે છે.' },
    'comp.deflate.title': { en: '.zz, the raw zlib stream', hi: '.zz, कच्चा zlib स्ट्रीम', gu: '.zz, કાચો zlib સ્ટ્રીમ' },
    'comp.deflate.body': { en: 'What an HTTP body carries and what most SDKs call "compress". Unpack it here or anywhere else.',
      hi: 'जो HTTP बॉडी में जाता है और जिसे ज़्यादातर SDK "compress" कहते हैं। इसे यहाँ या कहीं भी खोलें।',
      gu: 'જે HTTP બોડીમાં જાય છે અને જેને મોટા ભાગના SDK "compress" કહે છે. તેને અહીં કે ગમે ત્યાં ખોલો.' },
    'comp.engine': { en: 'The engine is the platform\'s own Compression Streams API where it can be, and the vendored fflate where a level has to be chosen or a ZIP has to be read back. That is the same core the rest of the fleet uses through export-kit.',
      hi: 'इंजन जहाँ संभव हो प्लेटफ़ॉर्म का अपना Compression Streams API है, और जहाँ स्तर चुनना या ZIP वापस पढ़ना हो वहाँ बंडल किया गया fflate। यही कोर बाक़ी फ़्लीट export-kit के ज़रिए इस्तेमाल करती है।',
      gu: 'એન્જિન જ્યાં શક્ય હોય ત્યાં પ્લેટફોર્મનું પોતાનું Compression Streams API છે, અને જ્યાં સ્તર પસંદ કરવું કે ZIP પાછું વાંચવું હોય ત્યાં બંડલ કરેલું fflate. એ જ કોર બાકીની ફ્લીટ export-kit દ્વારા વાપરે છે.' },

    'dr.label': { en: 'Ziptastic · CHCE format v8', hi: 'ज़िप्टैस्टिक · CHCE फ़ॉर्मैट v8', gu: 'ઝિપ્ટાસ્ટિક · CHCE ફોર્મેટ v8' },
    'dr.intro': { en: 'Drop a .dr file produced by ziptastic to see its header, every block header and the offset table — and to check the manifest digest that proves no block was dropped, duplicated or edited.',
      hi: 'ziptastic से बनी .dr फ़ाइल छोड़ें और उसका हेडर, हर ब्लॉक हेडर और ऑफ़सेट तालिका देखें — और वह मैनिफ़ेस्ट डाइजेस्ट जाँचें जो साबित करता है कि कोई ब्लॉक हटा, दोहराया या बदला नहीं गया।',
      gu: 'ziptastic થી બનેલી .dr ફાઇલ મૂકો અને તેનું હેડર, દરેક બ્લોક હેડર અને ઓફસેટ ટેબલ જુઓ — અને એ મેનિફેસ્ટ ડાયજેસ્ટ ચકાસો જે સાબિત કરે છે કે કોઈ બ્લોક કાઢ્યો, પુનરાવર્તિત કે બદલાયો નથી.' },
    'dr.help.title': { en: 'What this can and cannot prove', hi: 'यह क्या साबित कर सकता है और क्या नहीं', gu: 'આ શું સાબિત કરી શકે અને શું નહીં' },
    'dr.can': { en: 'Can:', hi: 'कर सकता है:', gu: 'કરી શકે:' },
    'dr.can.body': { en: 'the file is a CHCE v8 stream, its sizes add up, every block is reachable, and the manifest digest matches the block headers.',
      hi: 'फ़ाइल CHCE v8 स्ट्रीम है, उसके आकार मिलते हैं, हर ब्लॉक पहुँच में है, और मैनिफ़ेस्ट डाइजेस्ट ब्लॉक हेडर से मेल खाता है।',
      gu: 'ફાઇલ CHCE v8 સ્ટ્રીમ છે, તેના કદ મળે છે, દરેક બ્લોક પહોંચમાં છે, અને મેનિફેસ્ટ ડાયજેસ્ટ બ્લોક હેડર સાથે મળે છે.' },
    'dr.cannot': { en: 'Cannot:', hi: 'नहीं कर सकता:', gu: 'કરી શકતું નથી:' },
    'dr.cannot.body': { en: 'that a payload decodes to the right bytes. That needs the rANS, BWT, PPMd and LZMA2 decoders, which are native code.',
      hi: 'यह कि पेलोड सही बाइट्स में खुलेगा। उसके लिए rANS, BWT, PPMd और LZMA2 डिकोडर चाहिए, जो नेटिव कोड हैं।',
      gu: 'કે પેલોડ સાચા બાઇટ્સમાં ખૂલશે. તેના માટે rANS, BWT, PPMd અને LZMA2 ડિકોડર જોઈએ, જે નેટિવ કોડ છે.' },
    'dr.engine': { en: 'To encode or decode, use the engine:', hi: 'एनकोड या डिकोड करने के लिए इंजन इस्तेमाल करें:', gu: 'એનકોડ કે ડિકોડ કરવા માટે એન્જિન વાપરો:' },
    'dr.drop.hint': { en: 'Read in your browser. Drop all parts of a split archive together and they are reassembled in order.',
      hi: 'आपके ब्राउज़र में पढ़ा जाता है। स्प्लिट आर्काइव के सभी हिस्से एक साथ छोड़ें, वे क्रम से जोड़ दिए जाएँगे।',
      gu: 'તમારા બ્રાઉઝરમાં વંચાય છે. સ્પ્લિટ આર્કાઇવના બધા ભાગ એકસાથે મૂકો, તેઓ ક્રમમાં જોડાઈ જશે.' },
    'dr.empty': { en: 'No archive loaded yet. The report appears here: header, verdict, block table, integrity checks and the trailer\'s manifest digest.',
      hi: 'अभी कोई आर्काइव नहीं खुला। रिपोर्ट यहाँ दिखेगी: हेडर, निर्णय, ब्लॉक तालिका, अखंडता जाँचें और ट्रेलर का मैनिफ़ेस्ट डाइजेस्ट।',
      gu: 'હજી કોઈ આર્કાઇવ ખૂલ્યું નથી. રિપોર્ટ અહીં દેખાશે: હેડર, નિર્ણય, બ્લોક ટેબલ, અખંડિતતા તપાસ અને ટ્રેલરનું મેનિફેસ્ટ ડાયજેસ્ટ.' },

    'fmt.label': { en: 'Know what works', hi: 'जानें क्या काम करता है', gu: 'જાણો શું કામ કરે છે' },
    'fmt.title': { en: 'Support, without the guesswork.', hi: 'अनुमान नहीं, स्पष्ट समर्थन।', gu: 'અનુમાન નહીં, સ્પષ્ટ સપોર્ટ.' },
    'fmt.body': { en: 'Available actions depend on file contents and browser capabilities. Unsupported types are kept intact when zipped.',
      hi: 'उपलब्ध क्रियाएँ फ़ाइल की सामग्री और ब्राउज़र पर निर्भर हैं। असमर्थित प्रकार ZIP में बिना बदले रखे जाते हैं।',
      gu: 'ઉપલબ્ધ ક્રિયાઓ ફાઇલની સામગ્રી અને બ્રાઉઝર પર આધાર રાખે છે. અસમર્થિત પ્રકારો ZIP માં બદલ્યા વિના રખાય છે.' },
    'fmt.images': { en: 'Images', hi: 'चित्र', gu: 'ચિત્રો' },
    'fmt.images.body': { en: 'Formats are recognized and conversion is attempted where browser decoding is available. Animated images may become a still frame.',
      hi: 'फ़ॉर्मैट पहचाने जाते हैं और जहाँ ब्राउज़र डिकोड कर सके वहाँ रूपांतरण होता है। एनिमेटेड चित्र एक स्थिर फ़्रेम बन सकते हैं।',
      gu: 'ફોર્મેટ ઓળખાય છે અને જ્યાં બ્રાઉઝર ડિકોડ કરી શકે ત્યાં રૂપાંતરણ થાય છે. એનિમેટેડ ચિત્રો એક સ્થિર ફ્રેમ બની શકે.' },
    'fmt.audio': { en: 'Audio', hi: 'ऑडियो', gu: 'ઓડિયો' },
    'fmt.audio.body': { en: 'Additional audio extensions are recognized. Decode and Opus encoding support depends on your browser.',
      hi: 'अतिरिक्त ऑडियो एक्सटेंशन पहचाने जाते हैं। डिकोड और Opus एनकोडिंग आपके ब्राउज़र पर निर्भर है।',
      gu: 'વધારાના ઓડિયો એક્સ્ટેન્શન ઓળખાય છે. ડિકોડ અને Opus એન્કોડિંગ તમારા બ્રાઉઝર પર આધાર રાખે છે.' },
    'fmt.docs': { en: 'Documents & packages', hi: 'दस्तावेज़ और पैकेज', gu: 'દસ્તાવેજ અને પેકેજ' },
    'fmt.docs.body': { en: 'ZIP-based document and app packages are recompressed entry by entry. PDF re-save may not shrink files; legacy formats are preserved in ZIP.',
      hi: 'ZIP आधारित दस्तावेज़ और ऐप पैकेज प्रविष्टि-दर-प्रविष्टि दोबारा संपीड़ित होते हैं। PDF दोबारा सहेजने से फ़ाइल छोटी हो सकती है या नहीं; पुराने फ़ॉर्मैट ZIP में सुरक्षित रहते हैं।',
      gu: 'ZIP આધારિત દસ્તાવેજ અને એપ પેકેજ એન્ટ્રી-દર-એન્ટ્રી ફરી સંકોચાય છે. PDF ફરી સાચવવાથી ફાઇલ નાની થાય કે નહીં; જૂના ફોર્મેટ ZIP માં સુરક્ષિત રહે છે.' },
    'fmt.text': { en: 'Text & code', hi: 'टेक्स्ट और कोड', gu: 'ટેક્સ્ટ અને કોડ' },
    'fmt.text.body': { en: 'Support includes common markup, data, notebook, config and programming-language extensions. Review output before production use.',
      hi: 'सामान्य मार्कअप, डेटा, नोटबुक, कॉन्फ़िग और प्रोग्रामिंग भाषा एक्सटेंशन शामिल हैं। उत्पादन में इस्तेमाल से पहले आउटपुट देखें।',
      gu: 'સામાન્ય માર્કઅપ, ડેટા, નોટબુક, કોન્ફિગ અને પ્રોગ્રામિંગ ભાષા એક્સ્ટેન્શન સામેલ છે. ઉત્પાદનમાં વાપરતા પહેલાં આઉટપુટ જુઓ.' },
    'fmt.archives': { en: 'Archives & bundles', hi: 'आर्काइव और बंडल', gu: 'આર્કાઇવ અને બંડલ' },
    'fmt.archives.body': { en: 'ZIP-based packages are recompressed and can be extracted. Other archive types are safely kept intact inside a ZIP. .dr is read, not decoded.',
      hi: 'ZIP आधारित पैकेज दोबारा संपीड़ित होते हैं और खोले जा सकते हैं। बाक़ी आर्काइव ZIP में सुरक्षित रखे जाते हैं। .dr पढ़ा जाता है, खोला नहीं जाता।',
      gu: 'ZIP આધારિત પેકેજ ફરી સંકોચાય છે અને ખોલી શકાય છે. બાકીના આર્કાઇવ ZIP માં સુરક્ષિત રખાય છે. .dr વંચાય છે, ખૂલતું નથી.' },

    'steps.label': { en: 'A little less hassle', hi: 'थोड़ी कम परेशानी', gu: 'થોડી ઓછી ઝંઝટ' },
    'steps.title': { en: "Three steps. That's it.", hi: 'तीन कदम। बस इतना।', gu: 'ત્રણ પગલાં. બસ એટલું.' },
    'steps.body': { en: "Browser-based tools for common file jobs. Keep your original files untouched and download results when they're ready.",
      hi: 'आम फ़ाइल कामों के लिए ब्राउज़र औज़ार। मूल फ़ाइलें वैसी ही रहें, परिणाम तैयार होने पर डाउनलोड करें।',
      gu: 'સામાન્ય ફાઇલ કામો માટે બ્રાઉઝર સાધનો. મૂળ ફાઇલો જેમ છે તેમ રહે, પરિણામ તૈયાર થાય ત્યારે ડાઉનલોડ કરો.' },
    'steps.1': { en: 'Choose your files', hi: 'अपनी फ़ाइलें चुनें', gu: 'તમારી ફાઇલો પસંદ કરો' },
    'steps.1.body': { en: 'Drop one or several files into your workspace.', hi: 'एक या कई फ़ाइलें अपने कार्यक्षेत्र में छोड़ें।', gu: 'એક કે ઘણી ફાઇલો તમારા કાર્યક્ષેત્રમાં મૂકો.' },
    'steps.2': { en: 'Pick an action', hi: 'क्रिया चुनें', gu: 'ક્રિયા પસંદ કરો' },
    'steps.2.body': { en: 'Compress, convert, minify, unpack — or inspect a .dr.', hi: 'संपीड़ित करें, बदलें, छोटा करें, खोलें — या .dr देखें।', gu: 'સંકોચો, બદલો, નાનું કરો, ખોલો — અથવા .dr જુઓ.' },
    'steps.3': { en: 'Save your result', hi: 'परिणाम सहेजें', gu: 'પરિણામ સાચવો' },
    'steps.3.body': { en: 'Download a single output or bundle the results.', hi: 'एक परिणाम डाउनलोड करें या सब बंडल करें।', gu: 'એક પરિણામ ડાઉનલોડ કરો અથવા બધું બંડલ કરો.' },
    'foot.tagline': { en: 'Useful file tools, right where you need them.', hi: 'काम के फ़ाइल औज़ार, वहीं जहाँ ज़रूरत हो।', gu: 'કામના ફાઇલ સાધનો, ત્યાં જ જ્યાં જરૂર હોય.' },
    'foot.made': { en: 'Made by', hi: 'बनाने वाले', gu: 'બનાવનાર' },

    /* ---- statuses ---- */
    'st.refused.file': { en: 'is over the 250 MB per-file limit', hi: '250 MB प्रति-फ़ाइल सीमा से बड़ी है', gu: '250 MB પ્રતિ-ફાઇલ મર્યાદા કરતાં મોટી છે' },
    'st.handled': { en: 'handled', hi: 'पूरी हुईं', gu: 'પૂરી થઈ' },
    'st.none': { en: 'No files could be processed. Check the messages below and try another action.', hi: 'कोई फ़ाइल संसाधित नहीं हो सकी। नीचे के संदेश देखें और दूसरी क्रिया आज़माएँ।', gu: 'કોઈ ફાઇલ પ્રોસેસ થઈ શકી નહીં. નીચેના સંદેશા જુઓ અને બીજી ક્રિયા અજમાવો.' },
    'st.stopping': { en: 'Stopping after the current step…', hi: 'मौजूदा चरण के बाद रुक रहे हैं…', gu: 'હાલના પગલા પછી અટકી રહ્યા છીએ…' }
  };

  var current = 'en';
  var listeners = [];

  function normalize(lang) {
    var code = String(lang || 'en').toLowerCase();
    if (code.indexOf('hi') === 0) return 'hi';
    if (code.indexOf('gu') === 0) return 'gu';
    return 'en';
  }

  function t(key, vars) {
    var entry = STRINGS[key];
    if (!entry) return key;
    var text = entry[current] || entry.en;
    if (vars) {
      Object.keys(vars).forEach(function (name) {
        text = text.split('{' + name + '}').join(vars[name]);
      });
    }
    return text;
  }

  /* Static markup: <span data-i18n="key">, and <input data-i18n-placeholder="key">. */
  function apply(rootNode) {
    if (typeof document === 'undefined') return; // node: the table is still usable
    var scope = rootNode || document;
    scope.querySelectorAll('[data-i18n]').forEach(function (node) {
      node.textContent = t(node.getAttribute('data-i18n'));
    });
    scope.querySelectorAll('[data-i18n-placeholder]').forEach(function (node) {
      node.setAttribute('placeholder', t(node.getAttribute('data-i18n-placeholder')));
    });
    scope.querySelectorAll('[data-i18n-label]').forEach(function (node) {
      node.setAttribute('aria-label', t(node.getAttribute('data-i18n-label')));
    });
    if (document.documentElement) document.documentElement.setAttribute('lang', current);
    document.querySelectorAll('[data-lang]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-lang') === current));
    });
  }

  function setLang(lang) {
    current = normalize(lang);
    apply();
    listeners.forEach(function (fn) { try { fn(current); } catch (_) { /* a listener's problem, not the app's */ } });
    return current;
  }

  function onChange(fn) { listeners.push(fn); }

  function detect() {
    var param = null;
    try { param = new URLSearchParams(window.location.search).get('lang'); } catch (_) { /* no URLSearchParams */ }
    if (param) return normalize(param);
    return normalize(navigator.language || 'en');
  }

  root.I18n = {
    t: t,
    setLang: setLang,
    getLang: function () { return current; },
    onChange: onChange,
    apply: apply,
    detect: detect,
    languages: [
      { code: 'en', label: 'English' },
      { code: 'hi', label: 'हिन्दी' },
      { code: 'gu', label: 'ગુજરાતી' }
    ]
  };
})(typeof self !== 'undefined' ? self : this);
