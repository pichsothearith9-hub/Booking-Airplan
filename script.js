"use strict";
/* =====================================================================
   Triply Air – front-end booking demo
   Flights are generated deterministically from route + date (no backend).
   Bookings and accounts live in localStorage on this device only.
   Card details are validated but NEVER stored.
   ===================================================================== */

/* ---------- Helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n) =>
  "$" +
  Number(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const money0 = (n) => "$" + Math.round(n).toLocaleString("en-US");
const pad = (n) => String(n).padStart(2, "0");

const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* storage unavailable */
    }
  },
};
const KEYS = {
  bookings: "triply_bookings",
  users: "triply_users",
  session: "triply_session",
};

const toISO = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => toISO(new Date());
const parseISO = (iso) => new Date(iso + "T00:00:00");
const addDays = (iso, n) => {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
const fmtDate = (iso) =>
  parseISO(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const fmtShort = (iso) =>
  parseISO(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const fmtWeekday = (iso) =>
  parseISO(iso).toLocaleDateString("en-GB", { weekday: "short" });
const fmtTime = (m) => {
  m = ((m % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};
const fmtDur = (m) => `${Math.floor(m / 60)}h ${pad(m % 60)}m`;

function hash(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}
function rng(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toast(msg, type = "") {
  const el = document.createElement("div");
  el.className = "toast " + type;
  el.textContent = msg;
  $("#toastWrap").appendChild(el);
  setTimeout(() => el.remove(), 3800);
}
function showError(id, msg) {
  const el = $("#" + id);
  if (!el) return;
  el.textContent = msg || "";
  el.hidden = !msg;
}

/* ---------- Data ---------- */
const AIRPORTS = {
  KTI: {
    city: "Phnom Penh",
    name: "Techo International",
    country: "Cambodia",
    lat: 11.55,
    lon: 104.84,
    tz: 7,
  },
  SAI: {
    city: "Siem Reap",
    name: "Siem Reap Angkor",
    country: "Cambodia",
    lat: 13.37,
    lon: 103.81,
    tz: 7,
  },
  KOS: {
    city: "Sihanoukville",
    name: "Sihanouk International",
    country: "Cambodia",
    lat: 10.58,
    lon: 103.64,
    tz: 7,
  },
  BKK: {
    city: "Bangkok",
    name: "Suvarnabhumi",
    country: "Thailand",
    lat: 13.69,
    lon: 100.75,
    tz: 7,
  },
  SIN: {
    city: "Singapore",
    name: "Changi",
    country: "Singapore",
    lat: 1.36,
    lon: 103.99,
    tz: 8,
  },
  KUL: {
    city: "Kuala Lumpur",
    name: "KLIA",
    country: "Malaysia",
    lat: 2.75,
    lon: 101.71,
    tz: 8,
  },
  SGN: {
    city: "Ho Chi Minh",
    name: "Tan Son Nhat",
    country: "Vietnam",
    lat: 10.82,
    lon: 106.65,
    tz: 7,
  },
  HAN: {
    city: "Hanoi",
    name: "Noi Bai",
    country: "Vietnam",
    lat: 21.22,
    lon: 105.81,
    tz: 7,
  },
  ICN: {
    city: "Seoul",
    name: "Incheon",
    country: "South Korea",
    lat: 37.46,
    lon: 126.44,
    tz: 9,
  },
  NRT: {
    city: "Tokyo",
    name: "Narita",
    country: "Japan",
    lat: 35.77,
    lon: 140.39,
    tz: 9,
  },
  DXB: {
    city: "Dubai",
    name: "Dubai International",
    country: "UAE",
    lat: 25.25,
    lon: 55.36,
    tz: 4,
  },
  CDG: {
    city: "Paris",
    name: "Charles de Gaulle",
    country: "France",
    lat: 49.01,
    lon: 2.55,
    tz: 1,
  },
};
const AIRLINES = [
  { code: "TA", name: "Triply Air", color: "#0b1b3a" },
  { code: "AC", name: "Angkor Connect", color: "#b4232a" },
  { code: "MJ", name: "Mekong Jet", color: "#0e7c66" },
  { code: "SK", name: "Skyline Asia", color: "#5b3fd1" },
];
const CLASS_MULT = { Economy: 1, Business: 2.6, "First Class": 4.2 };
const CLASS_BAGS = { Economy: 20, Business: 40, "First Class": 50 };
const PRICES = { bag: 28, meal: 12, insurance: 9, service: 3.5, taxRate: 0.12 };
const DESTINATIONS = [
  {
    code: "BKK",
    country: "THAILAND",
    blurb: "Street food, temples and vibrant nightlife.",
    img: "https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=900",
  },
  {
    code: "SIN",
    country: "SINGAPORE",
    blurb: "A futuristic garden city on the equator.",
    img: "https://images.unsplash.com/photo-1525625293386-3f8f99389edd?w=900",
  },
  {
    code: "NRT",
    country: "JAPAN",
    blurb: "Tradition and technology side by side.",
    img: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?w=900",
  },
  {
    code: "ICN",
    country: "SOUTH KOREA",
    blurb: "Palaces, cafés and K-culture.",
    img: "https://images.unsplash.com/photo-1517154421773-0529f29ea451?w=900",
  },
  {
    code: "DXB",
    country: "UAE",
    blurb: "Record-breaking skylines and desert adventures.",
    img: "https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=900",
  },
  {
    code: "CDG",
    country: "FRANCE",
    blurb: "Art, cuisine and timeless romance.",
    img: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=900",
  },
];

const toRad = (d) => (d * Math.PI) / 180;
function distKm(a, b) {
  const R = 6371,
    dLat = toRad(b.lat - a.lat),
    dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/* ---------- Flight generation ---------- */
function generateFlights(fromC, toC, date, cls) {
  const A = AIRPORTS[fromC],
    B = AIRPORTS[toC];
  const km = distKm(A, B);
  const r = rng(hash(`${fromC}-${toC}-${date}`));
  const pool = [330, 420, 510, 615, 735, 840, 960, 1080, 1215, 1320];
  const count = 6 + Math.floor(r() * 2);
  const picks = [];
  while (picks.length < count && pool.length)
    picks.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  picks.sort((x, y) => x - y);

  const daysOut = Math.round((parseISO(date) - parseISO(todayISO())) / 864e5);
  const dow = parseISO(date).getDay();
  const weekend = dow === 5 || dow === 0 ? 1.08 : 1;
  const urgency =
    daysOut < 3 ? 1.35 : daysOut < 7 ? 1.2 : daysOut > 45 ? 0.92 : 1;
  const long = km > 3500;
  const aircraftPool = long
    ? ["Airbus A330-300", "Boeing 787-9"]
    : km > 1200
      ? ["Airbus A321", "Boeing 737-800"]
      : ["Airbus A320", "ATR 72-600"];
  const hubs = ["BKK", "SIN", "KUL", "DXB", "ICN"].filter(
    (h) => h !== fromC && h !== toC,
  );

  let flights = picks.map((dep) => {
    const airline = AIRLINES[Math.floor(r() * AIRLINES.length)];
    const number = `${airline.code}${100 + Math.floor(r() * 880)}`;
    const stops = km > 7000 ? 1 : km > 2500 && r() < 0.4 ? 1 : 0;
    const via = stops ? hubs[Math.floor(r() * hubs.length)] : null;
    const dur = Math.round(
      (km / (long ? 850 : 720)) * 60 + 40 + stops * (80 + r() * 80),
    );
    const arrAbs = dep + dur + (B.tz - A.tz) * 60;
    const peak =
      (dep >= 420 && dep <= 540) || (dep >= 1080 && dep <= 1215) ? 1.06 : 1;
    const price = Math.round(
      (38 + km * 0.078) *
        (stops ? 0.87 : 1) *
        (0.88 + r() * 0.4) *
        weekend *
        urgency *
        CLASS_MULT[cls] *
        peak,
    );
    return {
      id: `${number}-${date}`,
      airline: airline.name,
      airlineCode: airline.code,
      color: airline.color,
      number,
      from: fromC,
      to: toC,
      date,
      dep,
      arr: ((arrAbs % 1440) + 1440) % 1440,
      dayOffset: Math.floor(arrAbs / 1440),
      dur,
      stops,
      via,
      aircraft: aircraftPool[Math.floor(r() * aircraftPool.length)],
      price,
      cls,
      seatsLeft: 2 + Math.floor(r() * 18),
      bags: CLASS_BAGS[cls],
    };
  });

  if (date === todayISO()) {
    const now = new Date();
    const limit = now.getHours() * 60 + now.getMinutes() + 120;
    flights = flights.filter((f) => f.dep > limit);
  }
  return flights;
}

/* ---------- State ---------- */
const state = {
  search: null,
  leg: "out",
  flights: [],
  selOut: null,
  legs: [],
  passengers: [],
  contact: {},
  seats: [],
  extras: [],
  activeLeg: 0,
  activePax: 0,
  filters: { nonstop: false, airlines: new Set(), maxPrice: Infinity },
  user: store.get(KEYS.session, null),
  khqrRef: "",
};

/* ---------- Modals ---------- */
let lastFocus = null;
function openModal(id) {
  const el = $("#" + id);
  lastFocus = document.activeElement;
  el.classList.add("open");
  document.body.classList.add("no-scroll");
  el.scrollTop = 0;
  setTimeout(() => {
    const f = $(
      "input:not([type=hidden]):not([type=radio]), select, .primary-btn",
      el,
    );
    if (f) f.focus({ preventScroll: true });
  }, 60);
}
function closeModal(id) {
  $("#" + id).classList.remove("open");
  if (!$(".overlay.open")) document.body.classList.remove("no-scroll");
  if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
}

/* ---------- Search form ---------- */
function populateAirports() {
  const opts = Object.entries(AIRPORTS)
    .map(([c, a]) => `<option value="${c}">${a.city} (${c})</option>`)
    .join("");
  $("#fromCity").innerHTML = opts;
  $("#toCity").innerHTML = opts;
  $("#fromCity").value = "KTI";
  $("#toCity").value = "BKK";
}
function initDates() {
  const t = todayISO();
  $("#departureDate").min = t;
  $("#departureDate").value = addDays(t, 7);
  $("#returnDate").min = $("#departureDate").value;
  $("#returnDate").value = addDays(t, 14);
}
function tripType() {
  return $('input[name="tripType"]:checked').value;
}
function readSearch() {
  return {
    trip: tripType(),
    from: $("#fromCity").value,
    to: $("#toCity").value,
    date: $("#departureDate").value,
    ret: $("#returnDate").value,
    pax: parseInt($("#passengers").value, 10),
    cls: $("#travelClass").value,
  };
}
function validateSearch(s) {
  if (s.from === s.to) return "Origin and destination must be different.";
  if (!s.date) return "Please choose a departure date.";
  if (s.date < todayISO()) return "Departure date cannot be in the past.";
  if (s.trip === "round") {
    if (!s.ret) return "Please choose a return date.";
    if (s.ret < s.date)
      return "Return date cannot be before the departure date.";
  }
  return null;
}

function startSearch(s) {
  state.search = s;
  state.leg = "out";
  state.selOut = null;
  loadLeg();
  const sec = $("#results");
  sec.hidden = false;
  sec.scrollIntoView({ behavior: "smooth", block: "start" });
}

function currentLegInfo() {
  const s = state.search,
    out = state.leg === "out";
  return {
    from: out ? s.from : s.to,
    to: out ? s.to : s.from,
    date: out ? s.date : s.ret,
  };
}

function loadLeg() {
  const s = state.search,
    { from, to, date } = currentLegInfo();
  let flights = generateFlights(from, to, date, s.cls);
  if (state.leg === "ret" && s.ret === s.date && state.selOut) {
    const o = state.selOut;
    flights = flights.filter((f) => f.dep > o.arr + o.dayOffset * 1440 + 60);
  }
  state.flights = flights;

  const prices = flights.map((f) => f.price);
  const max = prices.length ? Math.max(...prices) : 1000;
  const min = prices.length ? Math.min(...prices) : 0;
  state.filters = {
    nonstop: false,
    airlines: new Set(flights.map((f) => f.airlineCode)),
    maxPrice: max,
  };
  $("#filterNonstop").checked = false;
  const slider = $("#filterPrice");
  slider.min = Math.floor(min);
  slider.max = Math.ceil(max);
  slider.value = Math.ceil(max);

  const airlines = [
    ...new Map(flights.map((f) => [f.airlineCode, f.airline])).entries(),
  ];
  $("#airlineFilters").innerHTML = airlines
    .map(
      ([c, n]) =>
        `<label class="check"><input type="checkbox" value="${c}" checked> ${esc(n)}</label>`,
    )
    .join("");

  $("#legEyebrow").textContent =
    state.leg === "out" ? "SELECT OUTBOUND FLIGHT" : "SELECT RETURN FLIGHT";
  $("#resultTitle").textContent =
    `${AIRPORTS[from].city} → ${AIRPORTS[to].city}`;

  const banner = $("#selectedBanner");
  if (state.leg === "ret" && state.selOut) {
    const o = state.selOut;
    banner.hidden = false;
    banner.innerHTML = `<span><i class="fa-solid fa-circle-check"></i> Outbound: ${esc(o.airline)} ${esc(o.number)} · ${fmtDate(o.date)} · ${fmtTime(o.dep)} · ${money0(o.price)} per passenger</span>
            <button type="button" id="changeOutbound">Change outbound flight</button>`;
  } else banner.hidden = true;

  renderDateStrip();
  renderResults();
}

function renderDateStrip() {
  const s = state.search,
    { from, to, date } = currentLegInfo();
  const minDate = state.leg === "ret" ? s.date : todayISO();
  let html = "";
  for (let off = -3; off <= 3; off++) {
    const d = addDays(date, off);
    if (d < minDate) {
      html += `<div class="date-chip" style="opacity:.35"><small>${fmtWeekday(d)}</small><b>${fmtShort(d)}</b></div>`;
      continue;
    }
    const fl = generateFlights(from, to, d, s.cls);
    const low = fl.length ? money0(Math.min(...fl.map((f) => f.price))) : "—";
    html += `<button type="button" class="date-chip ${d === date ? "active" : ""}" data-date="${d}"><small>${fmtWeekday(d)} · ${fmtShort(d)}</small><b>${low}</b></button>`;
  }
  $("#dateStrip").innerHTML = html;
}

function renderResults() {
  const s = state.search,
    f = state.filters;
  let list = state.flights.filter(
    (x) =>
      (!f.nonstop || x.stops === 0) &&
      x.price <= f.maxPrice &&
      f.airlines.has(x.airlineCode),
  );
  const sort = $("#sortFlights").value;
  const score = (x) => x.price + x.dur * 0.35 + x.stops * 40;
  list.sort((a, b) =>
    sort === "price"
      ? a.price - b.price
      : sort === "duration"
        ? a.dur - b.dur
        : sort === "departure"
          ? a.dep - b.dep
          : score(a) - score(b),
  );

  $("#priceLabel").textContent = isFinite(f.maxPrice) ? money0(f.maxPrice) : "";
  const { date } = currentLegInfo();
  $("#resultCount").textContent =
    `${list.length} flight${list.length === 1 ? "" : "s"} · ${fmtDate(date)} · ${s.pax} passenger${s.pax > 1 ? "s" : ""} · ${s.cls} · prices per passenger`;
  $("#emptyState").hidden = list.length > 0;

  $("#flightList").innerHTML = list
    .map((x) => {
      const A = AIRPORTS[x.from],
        B = AIRPORTS[x.to];
      return `<article class="flight-card">
            <div class="flight-main">
                <div class="airline">
                    <span class="airline-logo" style="background:${x.color}">${x.airlineCode}</span>
                    <div><b>${esc(x.airline)}</b><small>${esc(x.number)} · ${esc(x.aircraft)}</small></div>
                </div>
                <div class="timeline">
                    <div><div class="t-time">${fmtTime(x.dep)}</div><div class="t-code">${x.from} · ${esc(A.city)}</div></div>
                    <div class="t-line">${fmtDur(x.dur)}<div class="bar"></div>
                        <span class="stops ${x.stops ? "has" : ""}">${x.stops ? "1 stop · " + x.via : "Non-stop"}</span></div>
                    <div><div class="t-time">${fmtTime(x.arr)}${x.dayOffset > 0 ? `<sup>+${x.dayOffset}</sup>` : ""}</div><div class="t-code">${x.to} · ${esc(B.city)}</div></div>
                </div>
                <div class="flight-meta">
                    <span class="tag"><i class="fa-solid fa-suitcase"></i> ${x.bags} kg included</span>
                    <span class="tag">${esc(x.cls)}</span>
                    ${x.seatsLeft <= 5 ? `<span class="tag warn">Only ${x.seatsLeft} seats left</span>` : ""}
                </div>
            </div>
            <div class="flight-buy">
                <div class="price">${money0(x.price)}</div>
                <small>per passenger</small>
                <button class="primary-btn" type="button" data-select="${esc(x.id)}">Select</button>
            </div>
        </article>`;
    })
    .join("");
}

function selectFlight(id) {
  const f = state.flights.find((x) => x.id === id);
  if (!f) return;
  if (state.leg === "out") {
    state.selOut = f;
    if (state.search.trip === "round") {
      state.leg = "ret";
      loadLeg();
      $("#results").scrollIntoView({ behavior: "smooth", block: "start" });
      toast(
        "Outbound flight selected. Now choose your return flight.",
        "success",
      );
      return;
    }
    state.legs = [f];
  } else {
    state.legs = [state.selOut, f];
  }
  openBooking();
}

/* ---------- Booking flow ---------- */
function lastTravelDate() {
  return state.legs[state.legs.length - 1].date;
}

function openBooking() {
  const n = state.search.pax;
  state.passengers = [];
  state.seats = state.legs.map(() => Array(n).fill(null));
  state.extras = Array.from({ length: n }, () => ({
    bags: 0,
    meal: false,
    ins: false,
  }));
  state.activeLeg = 0;
  state.activePax = 0;
  renderPassengerFields();
  $("#contactEmail").value = state.user ? state.user.email : "";
  $("#contactPhone").value = "";
  showError("passengerError", "");
  showError("paymentError", "");
  $("#acceptTerms").checked = false;
  goToStep(1);
  openModal("bookingOverlay");
}

function paxBlock(i, p = {}) {
  const v = (k) => esc(p[k] || "");
  const today = todayISO();
  return `<fieldset class="pax-block" style="border:1.5px solid var(--line)">
        <h3>Passenger ${i + 1}</h3>
        <div class="form-grid">
            <label>Title<select id="p${i}-title">${["Mr", "Ms", "Mrs"].map((t) => `<option${p.title === t ? " selected" : ""}>${t}</option>`).join("")}</select></label>
            <label>First name<input type="text" id="p${i}-first" required pattern="[A-Za-z][A-Za-z' \\-]{0,49}" value="${v("first")}" placeholder="As on passport" autocomplete="off"></label>
            <label>Last name<input type="text" id="p${i}-last" required pattern="[A-Za-z][A-Za-z' \\-]{0,49}" value="${v("last")}" placeholder="As on passport" autocomplete="off"></label>
            <label>Date of birth<input type="date" id="p${i}-dob" required max="${today}" value="${v("dob")}"></label>
            <label>Nationality<input type="text" id="p${i}-nat" required value="${v("nat")}" placeholder="Cambodian" autocomplete="off"></label>
            <label>Passport number<input type="text" id="p${i}-passport" required pattern="[A-Za-z0-9]{6,12}" value="${v("passport")}" placeholder="e.g. N1234567" autocomplete="off"></label>
            <label>Passport expiry<input type="date" id="p${i}-exp" required min="${today}" value="${v("exp")}"></label>
        </div>
    </fieldset>`;
}
function renderPassengerFields() {
  const n = state.search.pax;
  $("#passengerFields").innerHTML = Array.from({ length: n }, (_, i) => {
    const p = state.passengers[i] || {};
    if (i === 0 && !p.first && state.user) {
      const parts = state.user.name.split(" ");
      p.first = parts[0] || "";
      p.last = parts.slice(1).join(" ");
    }
    return paxBlock(i, p);
  }).join("");
}

function collectPassengers() {
  const n = state.search.pax,
    out = [];
  for (let i = 0; i < n; i++) {
    const g = (k) => $(`#p${i}-${k}`).value.trim();
    out.push({
      title: g("title"),
      first: g("first"),
      last: g("last"),
      dob: g("dob"),
      nat: g("nat"),
      passport: g("passport").toUpperCase(),
      exp: g("exp"),
    });
  }
  return out;
}

function goToStep(n) {
  $$(".step-panel").forEach((p) => (p.hidden = p.dataset.panel !== String(n)));
  $$("#bookingSteps li").forEach((li) => {
    const s = +li.dataset.step;
    li.classList.toggle("active", s === n);
    li.classList.toggle("done", s < n);
  });
  if (n === 2) {
    renderLegTabs();
    renderPaxChips();
    renderSeats();
    renderExtras();
  }
  if (n === 3) {
    updatePayPanels();
  }
  renderSummary();
  const modal = $("#bookingOverlay .modal");
  if (modal) $("#bookingOverlay").scrollTo({ top: 0, behavior: "smooth" });
}

/* Seats */
const seatCache = new Map();
function takenSeats(leg) {
  const key = leg.id;
  if (seatCache.has(key)) return seatCache.get(key);
  const r = rng(hash("seats-" + key)),
    taken = new Set();
  for (let row = 1; row <= 18; row++)
    for (const c of "ABCDEF") if (r() < 0.38) taken.add(row + c);
  seatCache.set(key, taken);
  return taken;
}
function seatFee(seat) {
  if (state.search.cls !== "Economy") return 0;
  const row = parseInt(seat, 10);
  return row <= 3 ? 20 : row === 9 || row === 10 ? 10 : 0;
}
function renderLegTabs() {
  $("#legTabs").innerHTML = state.legs
    .map(
      (l, i) =>
        `<button type="button" class="leg-tab ${i === state.activeLeg ? "active" : ""}" data-leg="${i}">${l.from} → ${l.to} · ${fmtShort(l.date)}</button>`,
    )
    .join("");
}
function renderPaxChips() {
  $("#paxChips").innerHTML = state.passengers
    .map((p, i) => {
      const seat = state.seats[state.activeLeg][i];
      return `<button type="button" class="pax-chip ${i === state.activePax ? "active" : ""}" data-pax="${i}">${esc(p.first)} ${esc(p.last)}${seat ? `<em>${seat}</em>` : ""}</button>`;
    })
    .join("");
}
function renderSeats() {
  const leg = state.legs[state.activeLeg],
    taken = takenSeats(leg),
    chosen = state.seats[state.activeLeg];
  let html = "";
  for (let row = 1; row <= 18; row++) {
    const cell = (c) => {
      const id = row + c,
        fee = seatFee(id);
      const sel = chosen.includes(id),
        isTaken = taken.has(id);
      return `<button type="button" class="seat-btn ${sel ? "selected" : ""} ${fee ? "premium" : ""}" data-seat="${id}" ${isTaken ? "disabled" : ""}
                title="Seat ${id}${fee ? " – " + money0(fee) : ""}${isTaken ? " (taken)" : ""}" aria-label="Seat ${id}${isTaken ? " taken" : ""}${sel ? " selected" : ""}">${c}</button>`;
    };
    html += `<div class="seat-row"><span class="rn">${row}</span>${[..."ABC"].map(cell).join("")}<span class="aisle"></span>${[..."DEF"].map(cell).join("")}</div>`;
  }
  $("#seatMap").innerHTML = html;
}
function renderExtras() {
  const legs = state.legs.length;
  $("#extrasList").innerHTML =
    state.passengers
      .map((p, i) => {
        const e = state.extras[i];
        return `<div class="extra-row">
            <b>${esc(p.first)} ${esc(p.last)}</b>
            <label>Extra bag (23 kg) ${money0(PRICES.bag)}/leg
                <select data-extra="bags" data-i="${i}">${[0, 1, 2].map((n) => `<option value="${n}"${e.bags === n ? " selected" : ""}>${n}</option>`).join("")}</select></label>
            <label><input type="checkbox" data-extra="meal" data-i="${i}" ${e.meal ? "checked" : ""}> Meal ${money0(PRICES.meal)}/leg</label>
            <label><input type="checkbox" data-extra="ins" data-i="${i}" ${e.ins ? "checked" : ""}> Insurance ${money0(PRICES.insurance)}</label>
        </div>`;
      })
      .join("") +
    (legs > 1
      ? '<p class="hint">Bags and meals apply to every flight in your booking.</p>'
      : "");
}

/* Totals + summary */
function computeTotals() {
  const n = state.search.pax,
    legs = state.legs;
  const fare = legs.reduce((a, l) => a + l.price * n, 0);
  const taxes = Math.round(fare * PRICES.taxRate * 100) / 100;
  const service = PRICES.service * n * legs.length;
  let seatFees = 0;
  state.seats.forEach((arr) =>
    arr.forEach((s) => {
      if (s) seatFees += seatFee(s);
    }),
  );
  let bags = 0,
    meals = 0,
    ins = 0;
  state.extras.forEach((e) => {
    bags += e.bags * PRICES.bag * legs.length;
    if (e.meal) meals += PRICES.meal * legs.length;
    if (e.ins) ins += PRICES.insurance;
  });
  const total =
    Math.round((fare + taxes + service + seatFees + bags + meals + ins) * 100) /
    100;
  return { fare, taxes, service, seatFees, bags, meals, ins, total };
}
function renderSummary() {
  if (!state.legs.length) return;
  const t = computeTotals(),
    n = state.search.pax;
  const row = (l, v) =>
    v
      ? `<div class="sum-row"><span>${l}</span><span>${money(v)}</span></div>`
      : "";
  $("#bookingSummary").innerHTML =
    `<h3>Your trip</h3>` +
    state.legs
      .map(
        (l) =>
          `<div class="sum-leg"><b>${l.from} → ${l.to}</b><small>${fmtDate(l.date)}</small><small>${fmtTime(l.dep)} – ${fmtTime(l.arr)}${l.dayOffset > 0 ? " +" + l.dayOffset : ""} · ${esc(l.airline)} ${esc(l.number)}</small></div>`,
      )
      .join("") +
    `<h3 style="margin-top:14px">Price details</h3>` +
    row(
      `Fare (${n} × ${state.legs.length} flight${state.legs.length > 1 ? "s" : ""})`,
      t.fare,
    ) +
    row("Taxes &amp; airport fees", t.taxes) +
    row("Service fee", t.service) +
    row("Seat selection", t.seatFees) +
    row("Extra baggage", t.bags) +
    row("Meals", t.meals) +
    row("Travel insurance", t.ins) +
    `<div class="sum-row total"><span>Total</span><span>${money(t.total)}</span></div>`;
}

/* Payment */
function luhn(num) {
  let sum = 0,
    alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = +num[i];
    if (alt) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    alt = !alt;
  }
  return sum % 10 === 0;
}
function selectedMethod() {
  return $('input[name="paymentMethod"]:checked').value;
}
function updatePayPanels() {
  const m = selectedMethod();
  $("#payCard").hidden = m !== "Card";
  $("#payKhqr").hidden = m !== "ABA KHQR";
  $("#payCash").hidden = m !== "Cash";
  if (m === "ABA KHQR") {
    state.khqrRef =
      state.khqrRef ||
      "REF" + Math.random().toString(36).slice(2, 8).toUpperCase();
    makeQR(
      $("#khqrCode"),
      `TRIPLY-DEMO-KHQR|${computeTotals().total.toFixed(2)}|${state.khqrRef}`,
      170,
    );
  }
  $("#payNowBtn").textContent =
    m === "Cash"
      ? "Reserve booking"
      : "Confirm & pay " + money(computeTotals().total);
}
function validateCard() {
  const name = $("#cardName").value.trim();
  const num = $("#cardNumber").value.replace(/\s/g, "");
  const exp = $("#cardExpiry").value;
  const cvc = $("#cardCvc").value;
  if (name.length < 2) return "Enter the name on the card.";
  if (!/^\d{13,19}$/.test(num) || !luhn(num))
    return "The card number is not valid.";
  const m = /^(\d{2})\/(\d{2})$/.exec(exp);
  if (!m || +m[1] < 1 || +m[1] > 12) return "Enter the expiry date as MM/YY.";
  const end = new Date(2000 + +m[2], +m[1], 0, 23, 59, 59);
  if (end < new Date()) return "This card has expired.";
  if (!/^\d{3,4}$/.test(cvc)) return "Enter the 3 or 4 digit security code.";
  return null;
}

function newBookingCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const existing = new Set(store.get(KEYS.bookings, []).map((b) => b.code));
  let code;
  do {
    const bytes = new Uint8Array(6);
    crypto && crypto.getRandomValues
      ? crypto.getRandomValues(bytes)
      : bytes.forEach((_, i) => (bytes[i] = Math.floor(Math.random() * 256)));
    code =
      "TRP-" + [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
  } while (existing.has(code));
  return code;
}

function createBooking(method) {
  // Auto-assign free seats to anyone who did not choose one
  state.legs.forEach((leg, li) => {
    const taken = takenSeats(leg),
      arr = state.seats[li];
    arr.forEach((s, pi) => {
      if (s) return;
      outer: for (let row = 4; row <= 18; row++)
        for (const c of "ABCDEF") {
          const id = row + c;
          if (!taken.has(id) && !arr.includes(id) && seatFee(id) === 0) {
            arr[pi] = id;
            break outer;
          }
        }
      if (!arr[pi])
        for (let row = 1; row <= 18 && !arr[pi]; row++)
          for (const c of "ABCDEF") {
            const id = row + c;
            if (!taken.has(id) && !arr.includes(id)) {
              arr[pi] = id;
              break;
            }
          }
    });
  });
  const totals = computeTotals();
  const booking = {
    code: newBookingCode(),
    createdAt: Date.now(),
    status: method === "Cash" ? "pending" : "paid",
    method,
    checkedIn: false,
    search: { ...state.search },
    legs: state.legs.map((l) => ({ ...l })),
    passengers: state.passengers.map((p) => ({ ...p })),
    contact: { ...state.contact },
    seats: state.seats.map((a) => [...a]),
    extras: state.extras.map((e) => ({ ...e })),
    totals,
    owner: state.user ? state.user.email : null,
  };
  const all = store.get(KEYS.bookings, []);
  all.unshift(booking);
  store.set(KEYS.bookings, all);
  return booking;
}

/* ---------- QR ---------- */
function makeQR(el, text, size = 132) {
  el.innerHTML = "";
  if (typeof QRCode === "undefined") {
    el.textContent = text;
    return;
  }
  try {
    new QRCode(el, {
      text,
      width: size,
      height: size,
      correctLevel: QRCode.CorrectLevel.M,
    });
  } catch {
    el.textContent = text;
  }
}

/* ---------- Tickets & bookings ---------- */
function statusInfo(b) {
  if (b.status === "cancelled") return { cls: "cancelled", text: "Cancelled" };
  if (b.checkedIn) return { cls: "checked", text: "Checked in" };
  if (b.status === "pending")
    return { cls: "pending", text: "Payment pending" };
  return { cls: "paid", text: "Confirmed" };
}
const paxName = (p) => `${p.title} ${p.first} ${p.last}`.toUpperCase();

function renderTicket(b) {
  const st = statusInfo(b),
    pending = b.status === "pending",
    cancelled = b.status === "cancelled";
  const icon = cancelled
    ? "fa-circle-xmark"
    : pending
      ? "fa-clock"
      : "fa-circle-check";
  const head = `<div class="ticket-success ${pending ? "pending" : ""}">
        <i class="fa-solid ${icon}" ${cancelled ? 'style="color:var(--red)"' : ""}></i>
        <div><span class="eyebrow">${cancelled ? "BOOKING CANCELLED" : pending ? "PAYMENT PENDING" : "BOOKING CONFIRMED"}</span></div>
        <h2>${cancelled ? "This booking was cancelled" : pending ? "Your seats are reserved" : "Your flight is booked!"}</h2>
        <p>${pending ? "Pay at our office within 24 hours to confirm your tickets." : "Keep this digital ticket for check-in. Booking code: <b>" + esc(b.code) + "</b>"}</p>
    </div>`;

  const legs = b.legs
    .map((l, li) => {
      const A = AIRPORTS[l.from],
        B = AIRPORTS[l.to];
      const rows = b.passengers
        .map(
          (p, pi) =>
            `<tr><td>${esc(paxName(p))}</td><td>${esc(b.seats[li][pi])}</td><td>${l.bags + b.extras[pi].bags * 23} kg</td></tr>`,
        )
        .join("");
      return `<div class="ticket-card">
            <div class="ticket-brand"><span style="color:#fff"><i class="fa-solid fa-plane"></i> TRIPLY AIR</span><span>${li === 0 ? "OUTBOUND" : "RETURN"} · BOARDING PASS</span></div>
            <div class="ticket-body">
                <div class="ticket-info">
                    <div class="ticket-route">
                        <div><small>FROM</small><h3>${l.from}</h3><p>${esc(A.city)}</p></div>
                        <i class="fa-solid fa-plane"></i>
                        <div><small>TO</small><h3>${l.to}</h3><p>${esc(B.city)}</p></div>
                    </div>
                    <div class="ticket-details">
                        <div><small>Flight</small><b>${esc(l.number)}</b></div>
                        <div><small>Date</small><b>${fmtDate(l.date)}</b></div>
                        <div><small>Class</small><b>${esc(l.cls)}</b></div>
                        <div><small>Departs</small><b>${fmtTime(l.dep)}</b></div>
                        <div><small>Arrives</small><b>${fmtTime(l.arr)}${l.dayOffset > 0 ? " +" + l.dayOffset : ""}</b></div>
                        <div><small>Stops</small><b>${l.stops ? "1 via " + l.via : "Non-stop"}</b></div>
                    </div>
                    <table class="ticket-pax"><thead><tr><th>Passenger</th><th>Seat</th><th>Baggage</th></tr></thead><tbody>${rows}</tbody></table>
                </div>
                <div class="ticket-stub">
                    <div class="ticket-qr" data-qr="TRIPLY|${esc(b.code)}|${li + 1}"></div>
                    <strong class="booking-code">${esc(b.code)}</strong>
                    <span class="status ${st.cls}">${st.text}</span>
                </div>
            </div>
        </div>`;
    })
    .join("");

  const t = b.totals;
  const foot = `<p class="hint" style="text-align:center">Paid by ${esc(b.method)} · Total ${money(t.total)} · Booked ${new Date(b.createdAt).toLocaleString("en-GB")} · Please bring your passport to check-in.</p>`;
  $("#ticketContent").innerHTML = head + legs + foot;
  $$("#ticketContent [data-qr]").forEach((el) => makeQR(el, el.dataset.qr));
}
function showTicket(code) {
  const b = store.get(KEYS.bookings, []).find((x) => x.code === code);
  if (!b) return toast("Booking not found.", "error");
  renderTicket(b);
  openModal("ticketOverlay");
}

function renderBookings(filterCode = "") {
  let list = store.get(KEYS.bookings, []);
  if (filterCode)
    list = list.filter((b) => b.code === filterCode.trim().toUpperCase());
  if (!list.length) {
    $("#myTicketsList").innerHTML =
      `<div class="no-bookings"><i class="fa-solid fa-ticket"></i>${filterCode ? "No booking found with that code on this device." : "You have no bookings yet. Search for a flight to get started."}</div>`;
    return;
  }
  const today = todayISO();
  $("#myTicketsList").innerHTML = list
    .map((b) => {
      const st = statusInfo(b),
        first = b.legs[0],
        last = b.legs[b.legs.length - 1];
      const canCancel =
        b.status !== "cancelled" && !b.checkedIn && first.date >= today;
      return `<div class="booking-item">
            <div>
                <h3>${first.from} ${b.legs.length > 1 ? "⇄" : "→"} ${first.to}</h3>
                <p>${fmtDate(first.date)}${b.legs.length > 1 ? " – " + fmtDate(last.date) : ""} · ${b.passengers.length} passenger${b.passengers.length > 1 ? "s" : ""} · ${money(b.totals.total)}<br>Code: <b>${esc(b.code)}</b></p>
                <span class="status ${st.cls}">${st.text}</span>
            </div>
            <div class="actions">
                <button class="secondary-btn" data-view="${esc(b.code)}"><i class="fa-solid fa-qrcode"></i> View ticket</button>
                ${canCancel ? `<button class="danger-btn" data-cancel="${esc(b.code)}">Cancel</button>` : ""}
            </div>
        </div>`;
    })
    .join("");
}
function updateBooking(code, patch) {
  const all = store.get(KEYS.bookings, []);
  const b = all.find((x) => x.code === code);
  if (!b) return null;
  Object.assign(b, patch);
  store.set(KEYS.bookings, all);
  return b;
}

/* ---------- Staff check ---------- */
function verifyCode(code) {
  code = (code || "").trim().toUpperCase();
  const box = $("#scanResult");
  if (!code) {
    box.innerHTML = "";
    return;
  }
  const b = store.get(KEYS.bookings, []).find((x) => x.code === code);
  if (!b) {
    box.innerHTML = `<div class="scan-bad"><i class="fa-solid fa-circle-xmark"></i> No booking found for ${esc(code)} on this device.</div>`;
    return;
  }
  const st = statusInfo(b);
  const f = b.legs[0];
  box.innerHTML = `<div class="${b.status === "cancelled" ? "scan-bad" : "scan-ok"}">
        <h3>${esc(b.code)} <span class="status ${st.cls}">${st.text}</span></h3>
        <p style="margin:6px 0">${f.from} → ${f.to} · ${fmtDate(f.date)} · ${esc(f.number)}<br>
        ${b.passengers.map((p) => esc(paxName(p))).join("<br>")}</p>
        <div class="btn-row">
            ${b.status === "pending" ? `<button class="primary-btn" data-confirm-pay="${esc(b.code)}">Confirm payment received</button>` : ""}
            ${b.status === "paid" && !b.checkedIn ? `<button class="primary-btn" data-checkin="${esc(b.code)}">Check in passengers</button>` : ""}
        </div>
    </div>`;
}

/* ---------- Auth (demo: stored locally) ---------- */
const enc = (s) => new TextEncoder().encode(s);
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => pad2(b)).join("");
const pad2 = (b) => b.toString(16).padStart(2, "0");
async function hashPw(pw, salt) {
  if (window.crypto && crypto.subtle) {
    const key = await crypto.subtle.importKey("raw", enc(pw), "PBKDF2", false, [
      "deriveBits",
    ]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: enc(salt), iterations: 150000, hash: "SHA-256" },
      key,
      256,
    );
    return toHex(bits);
  }
  return "f" + hash(salt + pw);
}
function randomSalt() {
  const b = new Uint8Array(16);
  window.crypto && crypto.getRandomValues
    ? crypto.getRandomValues(b)
    : b.forEach((_, i) => (b[i] = Math.floor(Math.random() * 256)));
  return toHex(b);
}
function updateAuthUI() {
  $("#loginBtnText").textContent = state.user
    ? state.user.name.split(" ")[0]
    : "Sign In";
}

/* ---------- Destinations ---------- */
function renderDestinations() {
  const t = todayISO();
  $("#destinationGrid").innerHTML = DESTINATIONS.map((d) => {
    let low = Infinity;
    for (let i = 1; i <= 14; i++) {
      const fl = generateFlights("KTI", d.code, addDays(t, i), "Economy");
      fl.forEach((f) => {
        if (f.price < low) low = f.price;
      });
    }
    const a = AIRPORTS[d.code];
    return `<button type="button" class="destination-card" data-dest="${d.code}" aria-label="Search flights to ${esc(a.city)}">
            <img src="${d.img}" alt="${esc(a.city)}" loading="lazy">
            <div class="destination-info">
                <span>${d.country}</span><h3>${esc(a.city)}</h3><p>${esc(d.blurb)}</p>
                <span class="from">From ${money0(low)}</span>
            </div></button>`;
  }).join("");
  $$("#destinationGrid img").forEach((img) =>
    img.addEventListener("error", () => img.remove()),
  );
}

/* ---------- Event wiring ---------- */
function init() {
  populateAirports();
  initDates();
  updateAuthUI();
  renderDestinations();

  // Header
  window.addEventListener(
    "scroll",
    () => $("#topbar").classList.toggle("scrolled", window.scrollY > 10),
    { passive: true },
  );
  $("#menuToggle").addEventListener("click", () => {
    const open = $("#mainNav").classList.toggle("open");
    $("#menuToggle").setAttribute("aria-expanded", open);
  });
  $("#mainNav").addEventListener("click", (e) => {
    if (e.target.closest("a")) $("#mainNav").classList.remove("open");
  });

  // Search form
  $$('input[name="tripType"]').forEach((r) =>
    r.addEventListener("change", () => {
      $("#returnField").hidden = tripType() === "oneway";
    }),
  );
  $("#swapCities").addEventListener("click", () => {
    const f = $("#fromCity").value;
    $("#fromCity").value = $("#toCity").value;
    $("#toCity").value = f;
  });
  $("#departureDate").addEventListener("change", () => {
    const d = $("#departureDate").value;
    $("#returnDate").min = d || todayISO();
    if (d && $("#returnDate").value < d) $("#returnDate").value = addDays(d, 7);
  });
  $("#searchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const s = readSearch(),
      err = validateSearch(s);
    showError("searchError", err);
    if (!err) startSearch(s);
  });

  // Results
  $("#sortFlights").addEventListener("change", renderResults);
  $("#filterNonstop").addEventListener("change", (e) => {
    state.filters.nonstop = e.target.checked;
    renderResults();
  });
  $("#filterPrice").addEventListener("input", (e) => {
    state.filters.maxPrice = +e.target.value;
    renderResults();
  });
  $("#airlineFilters").addEventListener("change", (e) => {
    if (!e.target.value) return;
    e.target.checked
      ? state.filters.airlines.add(e.target.value)
      : state.filters.airlines.delete(e.target.value);
    renderResults();
  });
  $("#resetFilters").addEventListener("click", () => {
    if (state.search) {
      const keep = $("#sortFlights").value;
      loadLeg();
      $("#sortFlights").value = keep;
    }
  });
  $("#flightList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-select]");
    if (b) selectFlight(b.dataset.select);
  });
  $("#selectedBanner").addEventListener("click", (e) => {
    if (e.target.id === "changeOutbound") {
      state.leg = "out";
      state.selOut = null;
      loadLeg();
    }
  });
  $("#dateStrip").addEventListener("click", (e) => {
    const c = e.target.closest("[data-date]");
    if (!c) return;
    const d = c.dataset.date;
    if (state.leg === "out") {
      state.search.date = d;
      if (state.search.trip === "round" && state.search.ret < d)
        state.search.ret = d;
      $("#departureDate").value = d;
      $("#returnDate").min = d;
      $("#returnDate").value = state.search.ret || $("#returnDate").value;
    } else {
      state.search.ret = d;
      $("#returnDate").value = d;
    }
    loadLeg();
  });

  // Destinations
  $("#destinationGrid").addEventListener("click", (e) => {
    const c = e.target.closest("[data-dest]");
    if (!c) return;
    $("#fromCity").value = "KTI";
    $("#toCity").value = c.dataset.dest;
    $("#searchPanel").scrollIntoView({ behavior: "smooth" });
    toast(
      `Destination set to ${AIRPORTS[c.dataset.dest].city}. Choose your dates and search.`,
    );
  });

  // Newsletter
  $("#newsletterForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("#newsletterEmail");
    if (!input.checkValidity() || !input.value.trim())
      return toast("Please enter a valid email address.", "error");
    input.value = "";
    toast("Thanks! You are subscribed to fare alerts.", "success");
  });

  // Modal chrome
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-close]");
    if (c) closeModal(c.dataset.close);
    if (
      e.target.classList.contains("overlay") &&
      e.target.id !== "bookingOverlay"
    )
      closeModal(e.target.id);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = $$(".overlay.open");
    if (open.length) closeModal(open[open.length - 1].id);
  });

  // Booking: step 1
  $("#passengerForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const pax = collectPassengers(),
      last = lastTravelDate();
    const minDob = (() => {
      const d = parseISO(last);
      d.setFullYear(d.getFullYear() - 2);
      return toISO(d);
    })();
    for (let i = 0; i < pax.length; i++) {
      const p = pax[i];
      if (p.dob > minDob)
        return showError(
          "passengerError",
          `Passenger ${i + 1}: passengers must be at least 2 years old (infant fares are not available online).`,
        );
      if (p.dob < "1900-01-01")
        return showError(
          "passengerError",
          `Passenger ${i + 1}: please check the date of birth.`,
        );
      if (p.exp <= last)
        return showError(
          "passengerError",
          `Passenger ${i + 1}: the passport must be valid after the travel date.`,
        );
    }
    const names = pax.map((p) => (p.first + p.last + p.passport).toLowerCase());
    if (new Set(names).size !== names.length)
      return showError(
        "passengerError",
        "Two passengers have identical details. Please check the names and passport numbers.",
      );
    showError("passengerError", "");
    state.passengers = pax;
    state.contact = {
      email: $("#contactEmail").value.trim(),
      phone: $("#contactPhone").value.trim(),
    };
    state.activePax = 0;
    goToStep(2);
  });

  // Booking: step 2
  $("#legTabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-leg]");
    if (!b) return;
    state.activeLeg = +b.dataset.leg;
    state.activePax = Math.max(
      0,
      state.seats[state.activeLeg].findIndex((s) => !s),
    );
    renderLegTabs();
    renderPaxChips();
    renderSeats();
  });
  $("#paxChips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pax]");
    if (!b) return;
    state.activePax = +b.dataset.pax;
    renderPaxChips();
  });
  $("#seatMap").addEventListener("click", (e) => {
    const b = e.target.closest("[data-seat]");
    if (!b || b.disabled) return;
    const seat = b.dataset.seat,
      arr = state.seats[state.activeLeg],
      holder = arr.indexOf(seat);
    if (holder === state.activePax) arr[state.activePax] = null;
    else if (holder !== -1)
      return toast(
        "That seat is already chosen for another passenger.",
        "error",
      );
    else {
      arr[state.activePax] = seat;
      const next = arr.findIndex((s) => !s);
      if (next !== -1) state.activePax = next;
    }
    renderSeats();
    renderPaxChips();
    renderSummary();
  });
  $("#extrasList").addEventListener("change", (e) => {
    const t = e.target,
      i = +t.dataset.i,
      k = t.dataset.extra;
    if (k === undefined) return;
    state.extras[i][k] = k === "bags" ? +t.value : t.checked;
    renderSummary();
  });
  $("#toPaymentBtn").addEventListener("click", () => goToStep(3));
  $$("[data-back]").forEach((b) =>
    b.addEventListener("click", () => goToStep(+b.dataset.back)),
  );

  // Booking: step 3
  $$('input[name="paymentMethod"]').forEach((r) =>
    r.addEventListener("change", updatePayPanels),
  );
  $("#cardNumber").addEventListener("input", (e) => {
    const d = e.target.value.replace(/\D/g, "").slice(0, 19);
    e.target.value = d.replace(/(.{4})/g, "$1 ").trim();
  });
  $("#cardExpiry").addEventListener("input", (e) => {
    let d = e.target.value.replace(/\D/g, "").slice(0, 4);
    if (d.length >= 3) d = d.slice(0, 2) + "/" + d.slice(2);
    e.target.value = d;
  });
  $("#cardCvc").addEventListener("input", (e) => {
    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4);
  });
  $("#paymentForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const method = selectedMethod();
    if (!$("#acceptTerms").checked)
      return showError(
        "paymentError",
        "Please accept the fare conditions to continue.",
      );
    if (method === "Card") {
      const err = validateCard();
      if (err) return showError("paymentError", err);
    }
    showError("paymentError", "");
    const btn = $("#payNowBtn");
    btn.disabled = true;
    btn.textContent = "Processing…";
    setTimeout(() => {
      const booking = createBooking(method);
      ["cardName", "cardNumber", "cardExpiry", "cardCvc"].forEach(
        (id) => ($("#" + id).value = ""),
      );
      state.khqrRef = "";
      btn.disabled = false;
      closeModal("bookingOverlay");
      renderTicket(booking);
      openModal("ticketOverlay");
      toast(
        booking.status === "paid"
          ? "Payment successful. Booking confirmed!"
          : "Booking reserved. Pay within 24 hours.",
        "success",
      );
    }, 900);
  });

  // Ticket
  $("#downloadTicketBtn").addEventListener("click", () => window.print());
  $("#doneTicketBtn").addEventListener("click", () =>
    closeModal("ticketOverlay"),
  );

  // My bookings
  const openBookings = () => {
    $("#findCode").value = "";
    renderBookings();
    openModal("myTicketsOverlay");
  };
  $("#myTicketsBtn").addEventListener("click", openBookings);
  $("#findCodeBtn").addEventListener("click", () => {
    const v = $("#findCode").value;
    v.trim() ? renderBookings(v) : renderBookings();
  });
  $("#findCode").addEventListener("keydown", (e) => {
    if (e.key === "Enter") $("#findCodeBtn").click();
  });
  $("#myTicketsList").addEventListener("click", (e) => {
    const v = e.target.closest("[data-view]"),
      c = e.target.closest("[data-cancel]");
    if (v) {
      closeModal("myTicketsOverlay");
      showTicket(v.dataset.view);
    }
    if (
      c &&
      confirm(`Cancel booking ${c.dataset.cancel}? This cannot be undone.`)
    ) {
      updateBooking(c.dataset.cancel, { status: "cancelled" });
      renderBookings($("#findCode").value);
      toast("Booking cancelled.");
    }
  });

  // Staff
  $("#staffScanBtn").addEventListener("click", () => {
    $("#manualCode").value = "";
    $("#scanResult").innerHTML = "";
    openModal("scannerOverlay");
  });
  $("#manualScanBtn").addEventListener("click", () =>
    verifyCode($("#manualCode").value),
  );
  $("#manualCode").addEventListener("keydown", (e) => {
    if (e.key === "Enter") verifyCode($("#manualCode").value);
  });
  $("#scanResult").addEventListener("click", (e) => {
    const ci = e.target.closest("[data-checkin]"),
      cp = e.target.closest("[data-confirm-pay]");
    if (ci) {
      updateBooking(ci.dataset.checkin, { checkedIn: true });
      verifyCode(ci.dataset.checkin);
      toast("Passengers checked in.", "success");
    }
    if (cp) {
      updateBooking(cp.dataset.confirmPay, { status: "paid" });
      verifyCode(cp.dataset.confirmPay);
      toast("Payment confirmed.", "success");
    }
  });

  // Auth
  $("#loginBtn").addEventListener("click", () => {
    if (state.user) {
      $("#accountTitle").textContent =
        "Hello, " + state.user.name.split(" ")[0];
      $("#accountEmail").textContent = state.user.email;
      openModal("accountOverlay");
    } else {
      showError("loginError", "");
      openModal("loginOverlay");
    }
  });
  $("#openRegister").addEventListener("click", (e) => {
    e.preventDefault();
    closeModal("loginOverlay");
    showError("registerError", "");
    openModal("registerOverlay");
  });
  $("#backToLogin").addEventListener("click", (e) => {
    e.preventDefault();
    closeModal("registerOverlay");
    openModal("loginOverlay");
  });
  $("#accountBookingsBtn").addEventListener("click", () => {
    closeModal("accountOverlay");
    openBookings();
  });
  $("#logoutBtn").addEventListener("click", () => {
    state.user = null;
    store.set(KEYS.session, null);
    updateAuthUI();
    closeModal("accountOverlay");
    toast("You have been signed out.");
  });
  $("#registerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("#registerName").value.trim(),
      email = $("#registerEmail").value.trim().toLowerCase();
    const pw = $("#registerPassword").value;
    if (pw.length < 8)
      return showError(
        "registerError",
        "Password must be at least 8 characters.",
      );
    if (pw !== $("#confirmPassword").value)
      return showError("registerError", "Passwords do not match.");
    const users = store.get(KEYS.users, {});
    if (users[email])
      return showError(
        "registerError",
        "An account with this email already exists.",
      );
    const salt = randomSalt();
    users[email] = { name, salt, hash: await hashPw(pw, salt) };
    store.set(KEYS.users, users);
    state.user = { name, email };
    store.set(KEYS.session, state.user);
    e.target.reset();
    showError("registerError", "");
    updateAuthUI();
    closeModal("registerOverlay");
    toast(`Welcome, ${name.split(" ")[0]}! Your account is ready.`, "success");
  });
  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("#loginEmail").value.trim().toLowerCase(),
      pw = $("#loginPassword").value;
    const u = store.get(KEYS.users, {})[email];
    if (!u || (await hashPw(pw, u.salt)) !== u.hash)
      return showError("loginError", "Incorrect email or password.");
    state.user = { name: u.name, email };
    store.set(KEYS.session, state.user);
    e.target.reset();
    showError("loginError", "");
    updateAuthUI();
    closeModal("loginOverlay");
    toast(`Welcome back, ${u.name.split(" ")[0]}!`, "success");
  });
}

document.addEventListener("DOMContentLoaded", init);
