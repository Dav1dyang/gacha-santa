// Draws a QR code for the invite link, so friends in the same room can scan it off the organizer's screen.
// Loaded only when the organizer asks for it. Uses qrcode-generator (MIT License, Kazuhiko Arase).
import qrcode from 'qrcode-generator';

export function drawQr(canvas, text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 3; // blank border, in modules, that scanners need
  const cell = Math.max(4, Math.floor(880 / (n + quiet * 2)));
  canvas.width = canvas.height = cell * (n + quiet * 2);
  const g = canvas.getContext('2d');
  // Always dark on white, in both themes: phone cameras read that most reliably.
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#1F2347';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
}
