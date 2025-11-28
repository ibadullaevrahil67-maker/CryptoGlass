// ====== CONFIG ======
const API_BASE = "https://api.coingecko.com/api/v3";
const COINS_PER_PAGE = 50;

let vsCurrency = "usd"; // текущая валюта
let coinsCache = [];    // список монет в памяти
let filteredCoins = [];
let currentCoinId = null;
let chartInstance = null;
let refreshIntervalId = null;

// ====== DOM ======
const coinListEl = document.getElementById("coinList");
const searchInput = document.getElementById("searchInput");

const placeholderEl = document.getElementById("placeholder");
const coinDetailsEl = document.getElementById("coinDetails");

const coinIconEl = document.getElementById("coinIcon");
const coinNameEl = document.getElementById("coinName");
const coinSymbolEl = document.getElementById("coinSymbol");
const coinPriceEl = document.getElementById("coinPrice");
const coinChangeEl = document.getElementById("coinChange");
const coinMarketCapEl = document.getElementById("coinMarketCap");
const coinVolumeEl = document.getElementById("coinVolume");
const coinHighEl = document.getElementById("coinHigh");
const coinLowEl = document.getElementById("coinLow");
const chartCurrencyLabelEl = document.getElementById("chartCurrencyLabel");

const currencyDisplayText = document.getElementById("currencyDisplayText");
const currencyMenu = document.getElementById("currencyMenu");

// ====== CURRENCY SELECT ======

const currencies = [
  { code: "usd", label: "USD" },
  { code: "eur", label: "EUR" },
  { code: "rub", label: "RUB" },
];

function initCurrencySelect() {
  currencyMenu.innerHTML = "";
  currencies.forEach((c) => {
    const li = document.createElement("li");
    li.textContent = c.label;
    li.dataset.code = c.code;

    li.addEventListener("click", () => {
      vsCurrency = c.code;
      currencyDisplayText.textContent = c.label;
      chartCurrencyLabelEl.textContent = `vs ${c.label}`;
      currencyMenu.classList.remove("visible");

      // обновляем список и текущую монету
      loadCoins();
      if (currentCoinId) {
        loadCoinDetails(currentCoinId);
      }
    });

    currencyMenu.appendChild(li);
  });

  // открыть/закрыть меню
  const wrapper = document.getElementById("currencySelectWrapper");
  const display = document.getElementById("currencyDisplay");
  display.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = currencyMenu.classList.contains("visible");
    document.querySelectorAll(".select-menu.visible")
      .forEach((m) => m.classList.remove("visible"));
    if (!isOpen) currencyMenu.classList.add("visible");
  });

  document.addEventListener("click", () => {
    currencyMenu.classList.remove("visible");
  });
}

// ====== API HELPERS ======

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("API error");
  return res.json();
}

// Список топ-коинов
async function loadCoins() {
  try {
    coinListEl.innerHTML = `<p style="font-size:12px;color:var(--text-muted)">Loading...</p>`;
    const url = `${API_BASE}/coins/markets?vs_currency=${vsCurrency}&order=market_cap_desc&per_page=${COINS_PER_PAGE}&page=1&sparkline=false&price_change_percentage=24h`;
    const data = await fetchJson(url);
    coinsCache = data;
    filteredCoins = coinsCache;
    renderCoinList();

    // если нет выбранной монеты — выбираем первую
    if (!currentCoinId && coinsCache.length > 0) {
      selectCoin(coinsCache[0].id);
    }
  } catch (err) {
    console.error(err);
    coinListEl.innerHTML =
      `<p style="font-size:12px;color:#ff8080">Error loading coins. Try again later.</p>`;
  }
}

// Детали + график
async function loadCoinDetails(id) {
  try {
    currentCoinId = id;

    // Очищаем автообновление прошлого графика
    if (refreshIntervalId) {
      clearInterval(refreshIntervalId);
      refreshIntervalId = null;
    }

    const [details, chartData] = await Promise.all([
      fetchJson(`${API_BASE}/coins/${id}?localization=false&tickers=false&market_data=true&sparkline=false`),
      fetchJson(`${API_BASE}/coins/${id}/market_chart?vs_currency=${vsCurrency}&days=30&interval=daily`),
    ]);

    renderCoinDetails(details);
    renderChart(chartData);

    // автообновление каждые 60 секунд
    refreshIntervalId = setInterval(async () => {
      try {
        const updatedChart = await fetchJson(
          `${API_BASE}/coins/${id}/market_chart?vs_currency=${vsCurrency}&days=30&interval=daily`
        );
        updateChart(updatedChart);
      } catch (e) {
        console.error("Error refreshing chart", e);
      }
    }, 60000);
  } catch (err) {
    console.error(err);
  }
}

// ====== RENDER ======

function renderCoinList() {
  coinListEl.innerHTML = "";

  if (!filteredCoins.length) {
    coinListEl.innerHTML =
      `<p style="font-size:12px;color:var(--text-muted)">No coins found.</p>`;
    return;
  }

  filteredCoins.forEach((coin) => {
    const item = document.createElement("div");
    item.className = "coin-item";

    const price = formatCurrency(coin.current_price);
    const change = coin.price_change_percentage_24h || 0;
    const changeClass = change >= 0 ? "positive" : "negative";
    const changeSign = change >= 0 ? "+" : "";

    item.innerHTML = `
      <img class="coin-logo" src="${coin.image}" alt="${escapeHtml(coin.name)}" />
      <div class="coin-item-main">
        <div class="coin-item-name">${escapeHtml(coin.name)}</div>
        <div class="coin-item-symbol">${coin.symbol.toUpperCase()}</div>
      </div>
      <div class="coin-item-price">
        <div class="coin-item-price-value">${price}</div>
        <div class="coin-item-change ${changeClass}">
          ${changeSign}${change.toFixed(2)}%
        </div>
      </div>
    `;

    item.addEventListener("click", () => {
      selectCoin(coin.id);
    });

    coinListEl.appendChild(item);
  });
}

function renderCoinDetails(details) {
  placeholderEl.classList.add("hidden");
  coinDetailsEl.classList.remove("hidden");

  const m = details.market_data || {};

  coinIconEl.src = details.image?.large || details.image?.small || "";
  coinIconEl.alt = details.name || "";

  coinNameEl.textContent = details.name || "";
  coinSymbolEl.textContent = (details.symbol || "").toUpperCase();

  const price = m.current_price?.[vsCurrency] ?? 0;
  coinPriceEl.textContent = formatCurrency(price);

  const change = m.price_change_percentage_24h ?? 0;
  const changeClass = change >= 0 ? "positive" : "negative";
  const changeSign = change >= 0 ? "+" : "";
  coinChangeEl.textContent = `${changeSign}${change.toFixed(2)}% (24h)`;
  coinChangeEl.classList.remove("positive", "negative");
  coinChangeEl.classList.add(changeClass);

  const mc = m.market_cap?.[vsCurrency] ?? 0;
  const vol = m.total_volume?.[vsCurrency] ?? 0;
  const high = m.high_24h?.[vsCurrency] ?? 0;
  const low = m.low_24h?.[vsCurrency] ?? 0;

  coinMarketCapEl.textContent = formatCompact(mc);
  coinVolumeEl.textContent = formatCompact(vol);
  coinHighEl.textContent = formatCurrency(high);
  coinLowEl.textContent = formatCurrency(low);

  const curr = vsCurrency.toUpperCase();
  chartCurrencyLabelEl.textContent = `vs ${curr}`;
}

function renderChart(chartData) {
  const ctx = document.getElementById("priceChart").getContext("2d");
  const prices = chartData.prices || [];

  const labels = prices.map((p) => {
    const d = new Date(p[0]);
    return `${d.getDate()}.${d.getMonth() + 1}`;
  });

  const dataValues = prices.map((p) => p[1]);

  if (chartInstance) {
    chartInstance.destroy();
  }

  chartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: `Price (${vsCurrency.toUpperCase()})`,
          data: dataValues,
          tension: 0.3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: "#e5e7eb",
            font: { size: 11 },
          },
        },
      },
      scales: {
        x: {
          ticks: {
            color: "#9ca3af",
            maxTicksLimit: 8,
          },
          grid: {
            display: false,
          },
        },
        y: {
          ticks: {
            color: "#9ca3af",
          },
          grid: {
            color: "rgba(55,65,81,0.4)",
          },
        },
      },
      elements: {
        point: {
          radius: 0,
        },
      },
    },
  });
}

function updateChart(chartData) {
  if (!chartInstance) return;

  const prices = chartData.prices || [];
  const labels = prices.map((p) => {
    const d = new Date(p[0]);
    return `${d.getDate()}.${d.getMonth() + 1}`;
  });
  const dataValues = prices.map((p) => p[1]);

  chartInstance.data.labels = labels;
  chartInstance.data.datasets[0].data = dataValues;
  chartInstance.update();
}

// ====== SEARCH ======

function filterCoinsByQuery(query) {
  const q = query.trim().toLowerCase();
  if (!q) {
    filteredCoins = coinsCache;
  } else {
    filteredCoins = coinsCache.filter((c) => {
      return (
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q)
      );
    });
  }
  renderCoinList();
}

// ====== UTILS ======

function selectCoin(id) {
  loadCoinDetails(id);
}

function formatCurrency(num) {
  if (num === null || num === undefined) return "—";
  let currencySymbol = "$";

  if (vsCurrency === "eur") currencySymbol = "€";
  if (vsCurrency === "rub") currencySymbol = "₽";

  const abs = Math.abs(num);
  let formatted;

  if (abs >= 1) {
    formatted = num.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  } else {
    formatted = num.toFixed(6);
  }

  return `${currencySymbol}${formatted}`;
}

function formatCompact(num) {
  if (num === null || num === undefined) return "—";
  const abs = Math.abs(num);

  if (abs >= 1_000_000_000) {
    return (num / 1_000_000_000).toFixed(2) + "B";
  } else if (abs >= 1_000_000) {
    return (num / 1_000_000).toFixed(2) + "M";
  } else if (abs >= 1_000) {
    return (num / 1_000).toFixed(2) + "K";
  }
  return num.toFixed(2);
}

function escapeHtml(str) {
  if (!str) return "";
  return str
    .toString()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// ====== INIT ======

document.addEventListener("DOMContentLoaded", () => {
  initCurrencySelect();
  loadCoins();

  searchInput.addEventListener("input", (e) => {
    filterCoinsByQuery(e.target.value);
  });
});