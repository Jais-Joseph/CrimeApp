const CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRcG4vwMfzcXx-L1BubkjtLJbJZUcygBLJd_TNseTX-M0s9oK522gWuLf3_flyydwb6ySFgnlUozBSG/pub?output=csv";

const state = {
  longData: [],
  availableDates: [],
  availableRegions: [],
  availableCategories: [],
  availableSubcategories: [],
  filters: {
    fromDate: "",
    toDate: "",
    regions: [],
    category: "",
    subcategory: "",
    trendMode: "monthly"
  },
  crossFilterRegion: "",
  breakdownLevel: "category",
  breakdownParent: ""
};

const elements = {
  loadingState: document.getElementById("loadingState"),
  errorState: document.getElementById("errorState"),
  errorMessage: document.getElementById("errorMessage"),
  dashboardContent: document.getElementById("dashboardContent"),
  kpiGrid: document.getElementById("kpiGrid"),
  chartsGrid: document.getElementById("chartsGrid"),
  fromDateSelect: document.getElementById("fromDateSelect"),
  toDateSelect: document.getElementById("toDateSelect"),
  regionSelect: document.getElementById("regionSelect"),
  categorySelect: document.getElementById("categorySelect"),
  subcategorySelect: document.getElementById("subcategorySelect"),
  resetFiltersBtn: document.getElementById("resetFiltersBtn"),
  monthlyToggle: document.getElementById("monthlyToggle"),
  yearlyToggle: document.getElementById("yearlyToggle"),
  crossFilterPill: document.getElementById("crossFilterPill"),
  drilldownPill: document.getElementById("drilldownPill"),
  totalIncidentsKpi: document.getElementById("totalIncidentsKpi"),
  topRegionKpi: document.getElementById("topRegionKpi"),
  topRegionMeta: document.getElementById("topRegionMeta"),
  topCategoryKpi: document.getElementById("topCategoryKpi"),
  topCategoryMeta: document.getElementById("topCategoryMeta"),
  regionChart: document.getElementById("regionChart"),
  trendChart: document.getElementById("trendChart"),
  offenceChart: document.getElementById("offenceChart"),
  offenceTitle: document.getElementById("offenceTitle"),
  breakdownBackBtn: document.getElementById("breakdownBackBtn")
};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  bindEvents();
  showLoading();

  try {
    const rows = await loadCsv(CSV_URL);
    const longData = transformRows(rows);

    if (!longData.length) {
      throw new Error("The CSV loaded, but no usable rows were found after transformation.");
    }

    hydrateState(longData);
    populateFilters();
    syncDependentSubcategories();
    renderDashboard();
    showDashboard();
  } catch (error) {
    showError(error.message || "Unexpected error while loading the CSV.");
  }
}

function bindEvents() {
  elements.fromDateSelect.addEventListener("change", handleDateChange);
  elements.toDateSelect.addEventListener("change", handleDateChange);

  elements.regionSelect.addEventListener("change", () => {
    state.filters.regions = getMultiSelectValues(elements.regionSelect);
    renderDashboard();
  });

  elements.categorySelect.addEventListener("change", () => {
    state.filters.category = elements.categorySelect.value;
    state.filters.subcategory = "";
    state.breakdownLevel = "category";
    state.breakdownParent = "";
    syncDependentSubcategories();
    renderDashboard();
  });

  elements.subcategorySelect.addEventListener("change", () => {
    state.filters.subcategory = elements.subcategorySelect.value;
    renderDashboard();
  });

  elements.resetFiltersBtn.addEventListener("click", resetAllFilters);

  elements.monthlyToggle.addEventListener("click", () => {
    state.filters.trendMode = "monthly";
    updateTrendToggle();
    renderTrendChart(getFullyFilteredData());
  });

  elements.yearlyToggle.addEventListener("click", () => {
    state.filters.trendMode = "yearly";
    updateTrendToggle();
    renderTrendChart(getFullyFilteredData());
  });

  elements.breakdownBackBtn.addEventListener("click", () => {
    state.breakdownLevel = "category";
    state.breakdownParent = "";
    renderDashboard();
  });
}

function loadCsv(url) {
  return new Promise((resolve, reject) => {
    Papa.parse(url, {
      download: true,
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors?.length && !results.data?.length) {
          reject(new Error(results.errors[0].message));
          return;
        }
        resolve(results.data || []);
      },
      error: (error) => reject(error)
    });
  });
}

function transformRows(rows) {
  if (!rows.length) {
    return [];
  }

  const headers = Object.keys(rows[0] || {});
  const regionKey = headers.find((key) => {
    const normalized = normalizeKey(key);
    return normalized.includes("nswstatisticalarea") || normalized === "nswstatisticalarea";
  });
  const categoryKey = headers.find((key) => normalizeKey(key).includes("offencecategory"));
  const subcategoryKey = headers.find((key) => normalizeKey(key).includes("subcategory"));

  if (!regionKey || !categoryKey || !subcategoryKey) {
    throw new Error("Required columns were not found in the CSV.");
  }

  const monthColumns = headers.filter((key) => parseMonthLabel(key));

  if (!monthColumns.length) {
    throw new Error("No monthly columns were detected in the CSV.");
  }

  const longRows = [];

  rows.forEach((row) => {
    const region = cleanString(row[regionKey]);
    const category = cleanString(row[categoryKey]);
    const subcategory = cleanString(row[subcategoryKey]);

    if (!region || !category) {
      return;
    }

    monthColumns.forEach((monthColumn) => {
      const parsedDate = parseMonthLabel(monthColumn);

      if (!parsedDate) {
        return;
      }

      const incidentCount = toInt(row[monthColumn]);

      longRows.push({
        region,
        category,
        subcategory,
        date: parsedDate,
        dateKey: formatMonthKey(parsedDate),
        year: parsedDate.getFullYear(),
        count: incidentCount
      });
    });
  });

  return longRows;
}

function hydrateState(longData) {
  state.longData = longData;
  state.availableDates = uniqueSorted(longData.map((item) => item.dateKey));
  state.availableRegions = uniqueSorted(longData.map((item) => item.region));
  state.availableCategories = uniqueSorted(longData.map((item) => item.category));
  state.availableSubcategories = uniqueSorted(longData.map((item) => item.subcategory));
  state.filters.fromDate = state.availableDates[0] || "";
  state.filters.toDate = state.availableDates[state.availableDates.length - 1] || "";
}

function populateFilters() {
  fillSelect(elements.fromDateSelect, state.availableDates, formatMonthKeyLabel);
  fillSelect(elements.toDateSelect, state.availableDates, formatMonthKeyLabel);
  elements.fromDateSelect.value = state.filters.fromDate;
  elements.toDateSelect.value = state.filters.toDate;

  elements.regionSelect.innerHTML = "";
  state.availableRegions.forEach((region) => {
    const option = document.createElement("option");
    option.value = region;
    option.textContent = region;
    elements.regionSelect.appendChild(option);
  });

  const defaultCategoryOption = '<option value="">All categories</option>';
  elements.categorySelect.innerHTML = defaultCategoryOption;
  state.availableCategories.forEach((category) => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    elements.categorySelect.appendChild(option);
  });
}

function syncDependentSubcategories() {
  const baseData = state.filters.category
    ? state.longData.filter((item) => item.category === state.filters.category)
    : state.longData;

  const subcategories = uniqueSorted(baseData.map((item) => item.subcategory));
  elements.subcategorySelect.innerHTML = '<option value="">All subcategories</option>';

  subcategories.forEach((subcategory) => {
    const option = document.createElement("option");
    option.value = subcategory;
    option.textContent = subcategory;
    elements.subcategorySelect.appendChild(option);
  });

  if (!subcategories.includes(state.filters.subcategory)) {
    state.filters.subcategory = "";
  }

  elements.subcategorySelect.value = state.filters.subcategory;
}

function handleDateChange() {
  const fromValue = elements.fromDateSelect.value;
  const toValue = elements.toDateSelect.value;

  if (fromValue > toValue) {
    state.filters.fromDate = toValue;
    state.filters.toDate = fromValue;
  } else {
    state.filters.fromDate = fromValue;
    state.filters.toDate = toValue;
  }

  elements.fromDateSelect.value = state.filters.fromDate;
  elements.toDateSelect.value = state.filters.toDate;
  renderDashboard();
}

function resetAllFilters() {
  state.filters.fromDate = state.availableDates[0] || "";
  state.filters.toDate = state.availableDates[state.availableDates.length - 1] || "";
  state.filters.regions = [];
  state.filters.category = "";
  state.filters.subcategory = "";
  state.filters.trendMode = "monthly";
  state.crossFilterRegion = "";
  state.breakdownLevel = "category";
  state.breakdownParent = "";

  elements.fromDateSelect.value = state.filters.fromDate;
  elements.toDateSelect.value = state.filters.toDate;
  elements.categorySelect.value = "";

  Array.from(elements.regionSelect.options).forEach((option) => {
    option.selected = false;
  });

  syncDependentSubcategories();
  updateTrendToggle();
  renderDashboard();
}

function renderDashboard() {
  const fullyFiltered = getFullyFilteredData();

  updateActivePills();
  updateTrendToggle();
  renderKpis(fullyFiltered);
  renderRegionChart(fullyFiltered);
  renderTrendChart(fullyFiltered);
  renderOffenceChart(fullyFiltered);
}

function getFullyFilteredData() {
  return state.longData.filter((item) => {
    if (state.filters.fromDate && item.dateKey < state.filters.fromDate) {
      return false;
    }

    if (state.filters.toDate && item.dateKey > state.filters.toDate) {
      return false;
    }

    if (state.filters.regions.length && !state.filters.regions.includes(item.region)) {
      return false;
    }

    if (state.crossFilterRegion && item.region !== state.crossFilterRegion) {
      return false;
    }

    if (state.filters.category && item.category !== state.filters.category) {
      return false;
    }

    if (state.filters.subcategory && item.subcategory !== state.filters.subcategory) {
      return false;
    }

    return true;
  });
}

function renderKpis(data) {
  const totalIncidents = data.reduce((sum, item) => sum + item.count, 0);
  const regionTotals = aggregateBy(data, (item) => item.region);
  const categoryTotals = aggregateBy(data, (item) => item.category);
  const topRegionEntry = getTopEntry(regionTotals);
  const topCategoryEntry = getTopEntry(categoryTotals);

  elements.totalIncidentsKpi.textContent = formatNumber(totalIncidents);
  elements.topRegionKpi.textContent = topRegionEntry?.label || "-";
  elements.topRegionMeta.textContent = topRegionEntry ? `${formatNumber(topRegionEntry.value)} incidents` : "No data";
  elements.topCategoryKpi.textContent = topCategoryEntry?.label || "-";
  elements.topCategoryMeta.textContent = topCategoryEntry ? `${formatNumber(topCategoryEntry.value)} incidents` : "No data";
}

function renderRegionChart(data) {
  const regionTotalsMap = aggregateBy(data, (item) => item.region);
  const entries = Array.from(regionTotalsMap.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);

  if (!entries.length) {
    Plotly.react(elements.regionChart, [], emptyChartLayout("No regional data for the current filters."), chartConfig());
    return;
  }

  const hoverTexts = entries.map((entry) => buildRegionHover(data, entry.label, entry.value));
  const selectedRegion = state.crossFilterRegion;

  Plotly.react(elements.regionChart, [
    {
      type: "bar",
      orientation: "h",
      x: entries.map((entry) => entry.value).reverse(),
      y: entries.map((entry) => entry.label).reverse(),
      text: entries.map((entry) => formatNumber(entry.value)).reverse(),
      textposition: "auto",
      marker: {
        color: entries.map((entry) => entry.label === selectedRegion ? "#203a8f" : "#4c6fff").reverse(),
        line: { color: "#d7def0", width: 1 }
      },
      customdata: hoverTexts.reverse(),
      hovertemplate: "%{customdata}<extra></extra>"
    }
  ], chartLayout({ margin: { l: 150, r: 20, t: 10, b: 40 } }), chartConfig());

  elements.regionChart.on("plotly_click", (event) => {
    const clickedRegion = event.points?.[0]?.y;

    if (!clickedRegion) {
      return;
    }

    state.crossFilterRegion = state.crossFilterRegion === clickedRegion ? "" : clickedRegion;
    renderDashboard();
  });
}

function renderTrendChart(data) {
  const grouped = new Map();

  data.forEach((item) => {
    const bucketKey = state.filters.trendMode === "yearly" ? String(item.year) : item.dateKey;
    const current = grouped.get(bucketKey) || 0;
    grouped.set(bucketKey, current + item.count);
  });

  const sortedEntries = Array.from(grouped.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const xValues = sortedEntries.map(([key]) => state.filters.trendMode === "yearly" ? key : monthKeyToDate(key));
  const yValues = sortedEntries.map(([, value]) => value);

  if (!sortedEntries.length) {
    Plotly.react(elements.trendChart, [], emptyChartLayout("No trend data for the current filters."), chartConfig());
    return;
  }

  Plotly.react(elements.trendChart, [
    {
      type: "scatter",
      mode: "lines",
      x: xValues,
      y: yValues,
      line: { color: "#4c6fff", width: 3 },
      fill: "tozeroy",
      fillcolor: "rgba(76, 111, 255, 0.12)",
      hovertemplate: state.filters.trendMode === "yearly"
        ? "Year %{x}<br>Incidents %{y:,}<extra></extra>"
        : "%{x|%b %Y}<br>Incidents %{y:,}<extra></extra>"
    }
  ], chartLayout({
    margin: { l: 50, r: 20, t: 10, b: 40 },
    xaxis: state.filters.trendMode === "yearly" ? { title: "Year" } : { title: "Month" },
    yaxis: { title: "Incident count", rangemode: "tozero" }
  }), chartConfig());
}

function renderOffenceChart(data) {
  const isDrilled = state.breakdownLevel === "subcategory" && state.breakdownParent;
  const scopedData = isDrilled ? data.filter((item) => item.category === state.breakdownParent) : data;
  const breakdownMap = aggregateBy(scopedData, (item) => isDrilled ? item.subcategory : item.category);
  const entries = Array.from(breakdownMap.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);

  elements.offenceTitle.textContent = isDrilled
    ? `${state.breakdownParent} subcategories`
    : "Offence categories";
  elements.breakdownBackBtn.classList.toggle("hidden", !isDrilled);

  if (!entries.length) {
    Plotly.react(elements.offenceChart, [], emptyChartLayout("No offence data for the current filters."), chartConfig());
    return;
  }

  Plotly.react(elements.offenceChart, [
    {
      type: "treemap",
      labels: entries.map((entry) => entry.label),
      parents: entries.map(() => ""),
      values: entries.map((entry) => entry.value),
      textinfo: "label+value",
      marker: {
        colors: entries.map((_, index) => `rgba(76, 111, 255, ${Math.max(0.3, 0.95 - index * 0.06)})`)
      },
      hovertemplate: "%{label}<br>Incidents %{value:,}<extra></extra>"
    }
  ], chartLayout({ margin: { l: 10, r: 10, t: 10, b: 10 } }), chartConfig());

  elements.offenceChart.on("plotly_click", (event) => {
    if (isDrilled) {
      return;
    }

    const clickedCategory = event.points?.[0]?.label;

    if (!clickedCategory) {
      return;
    }

    state.breakdownLevel = "subcategory";
    state.breakdownParent = clickedCategory;
    renderDashboard();
  });
}

function updateActivePills() {
  if (state.crossFilterRegion) {
    elements.crossFilterPill.textContent = `Region focus: ${state.crossFilterRegion}`;
    elements.crossFilterPill.classList.remove("hidden");
  } else {
    elements.crossFilterPill.classList.add("hidden");
  }

  if (state.breakdownLevel === "subcategory" && state.breakdownParent) {
    elements.drilldownPill.textContent = `Breakdown drill-down: ${state.breakdownParent}`;
    elements.drilldownPill.classList.remove("hidden");
  } else {
    elements.drilldownPill.classList.add("hidden");
  }
}

function updateTrendToggle() {
  elements.monthlyToggle.classList.toggle("active", state.filters.trendMode === "monthly");
  elements.yearlyToggle.classList.toggle("active", state.filters.trendMode === "yearly");
}

function showLoading() {
  elements.loadingState.classList.remove("hidden");
  elements.errorState.classList.add("hidden");
  elements.dashboardContent.classList.add("hidden");
  elements.kpiGrid.classList.add("hidden");
  elements.chartsGrid.classList.add("hidden");
}

function showDashboard() {
  elements.loadingState.classList.add("hidden");
  elements.errorState.classList.add("hidden");
  elements.dashboardContent.classList.remove("hidden");
  elements.kpiGrid.classList.remove("hidden");
  elements.chartsGrid.classList.remove("hidden");
}

function showError(message) {
  elements.loadingState.classList.add("hidden");
  elements.errorState.classList.remove("hidden");
  elements.dashboardContent.classList.add("hidden");
  elements.kpiGrid.classList.add("hidden");
  elements.chartsGrid.classList.add("hidden");
  elements.errorMessage.textContent = message;
}

function fillSelect(selectElement, values, formatter = (value) => value) {
  selectElement.innerHTML = "";
  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = formatter(value);
    selectElement.appendChild(option);
  });
}

function getMultiSelectValues(selectElement) {
  return Array.from(selectElement.selectedOptions).map((option) => option.value);
}

function aggregateBy(data, getKey) {
  const map = new Map();
  data.forEach((item) => {
    const key = getKey(item);
    const current = map.get(key) || 0;
    map.set(key, current + item.count);
  });
  return map;
}

function getTopEntry(map) {
  let top = null;
  map.forEach((value, label) => {
    if (!top || value > top.value) {
      top = { label, value };
    }
  });
  return top;
}

function buildRegionHover(data, region, total) {
  const topOffences = Array.from(aggregateBy(data.filter((item) => item.region === region), (item) => item.category).entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([label, value]) => `${label} (${formatNumber(value)})`)
    .join("<br>");

  return `<b>${region}</b><br>Total incidents ${formatNumber(total)}<br><br>Top offences<br>${topOffences || "No offence data"}`;
}

function parseMonthLabel(label) {
  const cleaned = cleanString(label);
  const match = cleaned.match(/^([A-Za-z]{3})\s+(\d{4})$/);

  if (!match) {
    return null;
  }

  const monthIndex = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].indexOf(match[1]);

  if (monthIndex === -1) {
    return null;
  }

  return new Date(Number(match[2]), monthIndex, 1);
}

function monthKeyToDate(monthKey) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(year, month - 1, 1);
}

function formatMonthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthKeyLabel(monthKey) {
  const date = monthKeyToDate(monthKey);
  return date.toLocaleString("en-AU", { month: "short", year: "numeric" });
}

function normalizeKey(value) {
  return cleanString(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function cleanString(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function toInt(value) {
  const cleaned = cleanString(value).replace(/,/g, "");
  if (!cleaned) {
    return 0;
  }
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function uniqueSorted(values) {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-AU").format(value || 0);
}

function chartLayout(overrides = {}) {
  return {
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "rgba(0,0,0,0)",
    font: {
      family: "Inter, system-ui, sans-serif",
      color: "#142033"
    },
    margin: { l: 40, r: 20, t: 20, b: 40 },
    ...overrides
  };
}

function emptyChartLayout(message) {
  return chartLayout({
    xaxis: { visible: false },
    yaxis: { visible: false },
    annotations: [
      {
        text: message,
        x: 0.5,
        y: 0.5,
        xref: "paper",
        yref: "paper",
        showarrow: false,
        font: { size: 14, color: "#61708a" }
      }
    ]
  });
}

function chartConfig() {
  return {
    responsive: true,
    displayModeBar: false
  };
}
