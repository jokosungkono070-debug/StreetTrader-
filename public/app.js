'use strict';

const statusText = document.getElementById('connection-status');
const statusDot = document.getElementById('status-dot');

function formatPrice(value) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(value);
}

function displayCandle(card, candle) {
  if (!candle) return;
  const close = card.querySelector('[data-field="close"]');
  close.textContent = formatPrice(candle.close);
  close.classList.remove('empty');

  for (const field of ['open', 'high', 'low']) {
    card.querySelector(`[data-field="${field}"]`).textContent = formatPrice(candle[field]);
  }
  card.querySelector('[data-field="volume"]').textContent =
    candle.volume === null ? '—' : formatPrice(candle.volume);
  const date = new Date(candle.time);
  card.querySelector('[data-field="time"]').textContent =
    `Candle terakhir · ${Number.isNaN(date.getTime()) ? candle.time : date.toLocaleString()}`;
}

async function refresh() {
  try {
    const response = await fetch('/latest', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const latest = await response.json();
    for (const card of document.querySelectorAll('[data-symbol]')) {
      displayCandle(card, latest[card.dataset.symbol]);
    }
    statusText.textContent = 'Terhubung · diperbarui otomatis';
    statusDot.style.background = '#73e0b0';
  } catch {
    statusText.textContent = 'Koneksi terputus · mencoba kembali';
    statusDot.style.background = '#f2a65a';
  }
}

refresh();
window.setInterval(refresh, 5000);
