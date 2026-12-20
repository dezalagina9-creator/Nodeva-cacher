const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');
// واجهات Serial / USB / Bluetooth الخاصة بالمتصفح (للطابعات وقارئات الباركود) محتاجة اختيار الجهاز من نافذة
const pick = (title, items) => { if (!items.length) return -1; if (items.length === 1) return 0; const r = dialog.showMessageBoxSync({ type: 'question', title, message: title, buttons: [...items.slice(0, 8).map((x) => x), 'إلغاء'], cancelId: items.slice(0, 8).length }); return r >= items.slice(0, 8).length ? -1 : r; };
function create() {
  const w = new BrowserWindow({ width: 1280, height: 800, autoHideMenuBar: true, icon: path.join(__dirname, '..', 'build', 'icon.png'), title: 'نو ديفا كاشير', webPreferences: { contextIsolation: true, nodeIntegration: false } });
  const s = w.webContents.session;
  s.setPermissionCheckHandler(() => true); s.setDevicePermissionHandler(() => true); s.setPermissionRequestHandler((_wc, _p, cb) => cb(true));
  w.webContents.on('select-serial-port', (e, list, _wc, cb) => { e.preventDefault(); const i = pick('اختار المنفذ', list.map((p) => p.displayName || p.portName)); cb(i < 0 ? '' : list[i].portId); });
  s.on('select-usb-device', (e, details, cb) => { e.preventDefault(); const l = details.deviceList; const i = pick('اختار جهاز USB', l.map((d) => d.productName || `USB ${d.vendorId}:${d.productId}`)); cb(i < 0 ? undefined : l[i].deviceId); });
  w.webContents.on('select-bluetooth-device', (e, l, cb) => { e.preventDefault(); const i = pick('اختار جهاز بلوتوث', l.map((d) => d.deviceName || d.deviceId)); cb(i < 0 ? '' : l[i].deviceId); });
  w.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}
app.whenReady().then(create); app.on('window-all-closed', () => app.quit());
