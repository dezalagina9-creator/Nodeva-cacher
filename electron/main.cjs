const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('path'); const http = require('http'); const os = require('os');
// ===== مستقبل البصمة المحلي (ADMS) داخل البرنامج: الجهاز يبعت لـ IP الكمبيوتر مباشرة، من غير دومين ولا إنترنت للجهاز =====
const PORT = Number(process.env.NODEVA_ADMS_PORT || 8081); let win = null; const queue = []; let ready = false;
const emit = (m) => { if (ready && win && !win.isDestroyed()) win.webContents.send('adms', m); else queue.push(m); };
ipcMain.on('adms-ready', () => { ready = true; while (queue.length) emit(queue.shift()); });
ipcMain.handle('adms-info', () => ({ port: PORT, ips: Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address) }));
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); const sn = u.searchParams.get('SN') || ''; const send = (t) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end(t); };
  if (req.method === 'GET' && u.pathname.endsWith('/cdata')) { if (sn) emit({ sn, hello: true }); return send(`GET OPTION FROM: ${sn}\nStamp=9999\nOPLOGStamp=9999\nErrorDelay=60\nDelay=30\nTransTimes=00:00;14:00\nTransInterval=1\nTransFlag=1111000000\nRealtime=1\nEncrypt=0\n`); }
  if (req.method === 'POST' && u.pathname.endsWith('/cdata')) { let b = ''; req.on('data', (c) => { b += c; if (b.length > 5e6) req.destroy(); }); req.on('end', () => { if ((u.searchParams.get('table') || '').toUpperCase() === 'ATTLOG') { emit({ sn, body: b }); return send('OK: ' + b.split(/\r?\n/).filter(Boolean).length); } send('OK'); }); return; }
  send('OK');
}).on('error', (e) => console.error('ADMS listen', e.message)).listen(PORT, '0.0.0.0');
// واجهات Serial / USB / Bluetooth الخاصة بالمتصفح (للطابعات وقارئات الباركود) محتاجة اختيار الجهاز من نافذة
const pick = (title, items) => { if (!items.length) return -1; if (items.length === 1) return 0; const r = dialog.showMessageBoxSync({ type: 'question', title, message: title, buttons: [...items.slice(0, 8).map((x) => x), 'إلغاء'], cancelId: items.slice(0, 8).length }); return r >= items.slice(0, 8).length ? -1 : r; };
function create() {
  const w = win = new BrowserWindow({ width: 1280, height: 800, autoHideMenuBar: true, icon: path.join(__dirname, '..', 'build', 'icon.png'), title: 'Nodeva One | نوديفا ون', webPreferences: { contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, 'preload.cjs') } });
  const s = w.webContents.session;
  s.setPermissionCheckHandler(() => true); s.setDevicePermissionHandler(() => true); s.setPermissionRequestHandler((_wc, _p, cb) => cb(true));
  w.webContents.on('select-serial-port', (e, list, _wc, cb) => { e.preventDefault(); const i = pick('اختار المنفذ', list.map((p) => p.displayName || p.portName)); cb(i < 0 ? '' : list[i].portId); });
  s.on('select-usb-device', (e, details, cb) => { e.preventDefault(); const l = details.deviceList; const i = pick('اختار جهاز USB', l.map((d) => d.productName || `USB ${d.vendorId}:${d.productId}`)); cb(i < 0 ? undefined : l[i].deviceId); });
  w.webContents.on('select-bluetooth-device', (e, l, cb) => { e.preventDefault(); const i = pick('اختار جهاز بلوتوث', l.map((d) => d.deviceName || d.deviceId)); cb(i < 0 ? '' : l[i].deviceId); });
  w.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}
app.whenReady().then(create); app.on('window-all-closed', () => app.quit());

// دخول جوجل: نفتح متصفح النظام، ونستقبل الرجوع على 127.0.0.1:53682 ونسلّم الكود للبرنامج
ipcMain.handle('google-login', (_e, url) => new Promise((resolve, reject) => {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1:53682'); if (u.pathname !== '/auth') { res.writeHead(404); return res.end(); }
    const code = u.searchParams.get('code'); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<meta charset="utf-8"><body style="font-family:sans-serif;text-align:center;padding:60px"><h2>' + (code ? 'تم تسجيل الدخول ✔' : 'فشل تسجيل الدخول') + '</h2><p>ارجع لبرنامج Nodeva One.</p></body>');
    clearTimeout(timer); srv.close(); if (code) { resolve(code); if (win) { win.show(); win.focus(); } } else reject(new Error(u.searchParams.get('error_description') || 'auth_failed'));
  });
  const timer = setTimeout(() => { srv.close(); reject(new Error('انتهت مهلة الدخول')); }, 180000);
  srv.on('error', (e) => { clearTimeout(timer); reject(e); }); srv.listen(53682, '127.0.0.1', () => shell.openExternal(url));
}));
