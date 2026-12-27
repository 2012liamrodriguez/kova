// KOVA's internet on the phone: Wikipedia, world news and the weather, the same as on the PC.
// Everything here is free, needs no account and no server: the phone asks Wikipedia and
// Open-Meteo directly. Only the search words leave the phone, never the chat.

const plain = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const HOME_COUNTRY = "BO"; // when two cities have the same name, KOVA picks the one here

async function getJson(url, seconds = 8) {
  const reply = await fetch(url, { signal: AbortSignal.timeout(seconds * 1000) });
  if (!reply.ok) throw new Error(`${new URL(url).hostname} answered ${reply.status}`);
  return reply.json();
}

function wiki(language, params) {
  const url = new URL(`https://${language}.wikipedia.org/w/api.php`);
  const all = { origin: "*", format: "json", formatversion: 2, action: "query", ...params };
  for (const [name, value] of Object.entries(all)) url.searchParams.set(name, value);
  return getJson(url);
}

// ---------------------------------------------------------------- Wikipedia

// The introduction, plus the paragraphs that talk about the detail
function bestParts(text, detail, room) {
  const cut = text.indexOf("\n==");
  const intro = cut >= 0 ? text.slice(0, cut) : text;
  const rest = cut >= 0 ? text.slice(cut) : "";
  const keys = new Set((plain(detail).match(/[a-z0-9]{4,}/g) || []).map((word) => word.slice(0, 6)));
  const scored = [];
  rest.split(/\n+/).forEach((part, place) => {
    if (part.length > 40 && !part.startsWith("==")) {
      const lower = plain(part);
      const points = [...keys].filter((key) => lower.includes(key)).length;
      if (points) scored.push([-points, place, part.slice(0, 500)]);
    }
  });
  let found = intro.slice(0, Math.min(1800, room));
  for (const [, , part] of scored.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    if (found.length >= room) break;
    found += "\n" + part;
  }
  return found;
}

export async function articles(language, article, detail) {
  const hits = await wiki(language, { list: "search", srlimit: 2, srprop: "", srsearch: article });
  const notes = [], links = [];
  let room = 2600;
  for (const hit of hits.query.search) {
    const page = await wiki(language, { prop: "extracts", explaintext: 1, titles: hit.title });
    const text = (page.query.pages[0] && page.query.pages[0].extract) || "";
    if (!text) continue;
    notes.push(`[${hit.title}]\n${bestParts(text.slice(0, 200000), detail || article, room)}`);
    links.push([hit.title, `https://${language}.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, "_"))}`]);
    room = 1200; // the second page is only a helper
  }
  return { notes: notes.join("\n\n"), links };
}

// ---------------------------------------------------------------- news

function cleanWiki(line) {
  return line
    .replace(/\[https?:\/\/\S+\s*([^\]]*)\]/g, "$1") // [link (Source)] -> (Source)
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1") // [[Page|words]] -> words
    .replace(/\{\{[^}]*\}\}|<[^>]+>|'{2,}/g, "")
    .replace(/\s+/g, " ").replace(/^[\s*]+|[\s*]+$/g, "");
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function newsDays() {
  return [0, 1, 2].map((back) => {
    const day = new Date(Date.now() - back * 864e5);
    return `Portal:Current events/${day.getUTCFullYear()} ${MONTHS[day.getUTCMonth()]} ${day.getUTCDate()}`;
  });
}

export async function news() {
  const titles = newsDays();
  const days = await wiki("en", { prop: "revisions", rvprop: "content", rvslots: "main", titles: titles.join("|") });
  const byTitle = Object.fromEntries(days.query.pages.filter((page) => page.revisions).map((page) => [page.title, page.revisions[0].slots.main.content]));
  const lines = [];
  for (const title of titles) {
    for (const line of (byTitle[title] || "").split("\n")) {
      if (line.startsWith("*") && line.includes("[http")) lines.push(`${title.split("/")[1]}: ${cleanWiki(line).slice(0, 300)}`);
    }
  }
  return {
    notes: lines.length ? "World news, newest first:\n" + lines.slice(0, 18).join("\n") : "",
    links: [["Current events", "https://en.wikipedia.org/wiki/Portal:Current_events"]],
  };
}

// ---------------------------------------------------------------- weather

const SKY = {
  0: "clear sky", 1: "mostly clear", 2: "partly cloudy", 3: "cloudy", 45: "fog", 48: "fog",
  51: "light drizzle", 53: "drizzle", 55: "strong drizzle", 61: "light rain", 63: "rain",
  65: "heavy rain", 66: "freezing rain", 67: "freezing rain", 71: "light snow", 73: "snow",
  75: "heavy snow", 77: "snow grains", 80: "light showers", 81: "showers", 82: "heavy showers",
  85: "snow showers", 86: "snow showers", 95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with hail",
};

// Where the phone is, if the person allows it (for "what's the weather?" without a city)
function here() {
  return new Promise((done) => {
    if (!navigator.geolocation) return done(null);
    navigator.geolocation.getCurrentPosition(
      (spot) => done({ latitude: spot.coords.latitude, longitude: spot.coords.longitude, name: "your location", country: "" }),
      () => done(null), { timeout: 8000, maximumAge: 30 * 60e3 });
  });
}

export async function weather(city) {
  let place = null;
  const [name, where = ""] = (city || "").split(",").map((part) => part.trim());
  if (name) {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    for (const [key, value] of Object.entries({ name, count: 10, language: "en" })) url.searchParams.set(key, value);
    const places = (await getJson(url)).results || [];
    const fits = (each) => {
      const area = plain(`${each.country || ""} ${each.admin1 || ""}`);
      return (where && area.includes(plain(where)) ? 2 : 0) + (plain(each.name) === plain(name) && each.country_code === HOME_COUNTRY ? 1 : 0);
    };
    place = places.reduce((best, each) => (fits(each) > fits(best) ? each : best), places[0]);
  } else {
    place = await here();
  }
  if (!place) return { notes: "", links: [] };
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  const params = {
    latitude: place.latitude, longitude: place.longitude, timezone: "auto", forecast_days: 4,
    current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  };
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const data = await getJson(url);
  const now = data.current, daily = data.daily;
  const lines = [
    `Weather in ${place.name}${place.country ? ", " + place.country : ""}. Local time ${now.time.replace("T", " ")}.`,
    `Now: ${now.temperature_2m} °C, feels like ${now.apparent_temperature} °C, ${SKY[now.weather_code] || "unknown sky"}, wind ${now.wind_speed_10m} km/h.`,
  ];
  daily.time.forEach((day, at) => lines.push(
    `${day}: ${daily.temperature_2m_min[at]} to ${daily.temperature_2m_max[at]} °C, ${SKY[daily.weather_code[at]] || "unknown sky"}, ` +
    `${daily.precipitation_probability_max[at]}% chance of rain.`));
  return { notes: lines.join("\n"), links: [["Open-Meteo", "https://open-meteo.com/"]] };
}

// ---------------------------------------------------------------- what KOVA chose

// "WIKI es: Bolivia | capital" -> { language: "es", article: "Bolivia", detail: "capital" }
export function splitWiki(choice) {
  const found = choice.match(/^WIKI (en|es)\s*:\s*([^|]+)\|?(.*)/i);
  return found ? { language: found[1].toLowerCase(), article: found[2].trim(), detail: found[3].trim() } : null;
}

export async function lookUp(choice) {
  if (/^NEWS/i.test(choice)) return news();
  const city = choice.match(/^WEATHER\s*:?\s*(.*)/i);
  if (city) return weather(city[1].trim());
  const page = splitWiki(choice);
  if (page) return articles(page.language, page.article, page.detail);
  return { notes: "", links: [] };
}
