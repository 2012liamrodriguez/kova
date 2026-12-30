// KOVA does things on your phone, like it does on your PC: calls, messages, WhatsApp, emails,
// maps, websites, music, alarms, calendar reminders and notes, and other apps with things ready:
// Uber, Waze, calendar events, Amazon, Netflix, the app store, Google Translate, Instagram and TikTok.
// A web app can't do these by itself, so KOVA prepares each one and you tap a button to do it.
// Nothing is sent without your tap.

// Words that mean "do something on my phone". Then KOVA's brain reads the message and fills in the details.
export const PHONE_WORDS = new RegExp([
  String.raw`\b(ll[aá]ma(me|le|r)?|marca(le|r)?|call|ring|phone|dial)\b`,
  String.raw`\b(m[aá]nda(le|me|r)?|env[ií]a(le|me|r)?|escr[ií]be(le)?|send|text|message)\b.{0,40}\b(mensaje|sms|whats ?app|wsp|wpp|correo|e-?mail|mail|texto|message|text)\b`,
  String.raw`\b(whats ?app|wsp|wpp)\b`,
  String.raw`\b(correo|e-?mail|gmail)\b.{0,30}\b(a|para|to)\b`,
  String.raw`\b(abre|[aá]breme|abrir|open|ve a|go to|entra a|ll[eé]vame|navigate|take me)\b`,
  String.raw`\b(c[oó]mo llego|how do i get|direcciones|directions|ruta|route|mapa|map|d[oó]nde (queda|est[aá]))\b`,
  String.raw`\b(pon(me)?|reproduce|play)\b.{0,30}\b(m[uú]sica|canci[oó]n|song|music|spotify|youtube|video)\b`,
  String.raw`\b(alarma|alarm|desp[ií]ertame|wake me)\b`,
  String.raw`\b(recu[eé]rdame|recordatorio|remind me|reminder|agenda(lo|r)?|calendario|calendar|cita|evento|event)\b`,
  String.raw`\b(nota|notas|note|notes|apunta(lo|me)?|anota(lo|me)?|gu[aá]rda(lo|me)? (en|como))\b`,
  String.raw`\b(busca(me)?|b[uú]scame|search|google(a|ar)?)\b.{0,30}\b(en (google|internet|youtube)|on (google|youtube)|online)\b`,
  String.raw`\b(uber|waze|taxi)\b`,
  String.raw`\b(busca(me)?|b[uú]scame|search|find|encuentra(me)?|mira|look up|ve|ver|watch|compra(r)?|buy|shop)\b.{0,40}\b(en|on|in) (amazon|netflix|instagram|insta|tiktok|spotify|la play store|play store|app store|la tienda)\b`,
  String.raw`\b(descarga(me)?|desc[aá]rgame|instala(me)?|inst[aá]lame|bajar|baja(me)?|download|install|get)\b.{0,30}\b(app|apps|aplicaci[oó]n|juego|game)\b`,
  String.raw`\b(google translate|traductor de google|en el traductor|in the translator)\b`,
].join("|"), "i");

export const PROMPT = `

(Don't answer the message above. The user wants you to do something on their phone. Reply with one line, in one of these forms:
CALL: phone number or contact name
SMS: phone number or contact name | the message
WHATSAPP: phone number or contact name | the message
EMAIL: email address or name | subject | the message
MAP: place or address
ROUTE: place or address to go to
WEB: website
SEARCH: words to search on Google
YOUTUBE: words to search on YouTube
MUSIC: song, artist or playlist for Spotify
UBER: place to go
WAZE: place to go
EVENT: YYYY-MM-DD HH:MM | how many minutes | title | place (the place is optional)
AMAZON: what to look for
NETFLIX: movie or show
STORE: name of the app or game
TRANSLATE: language code to translate to (en, es, fr, pt, it, de, ja...) | the text
INSTAGRAM: @username, or words to look for
TIKTOK: @username, or words to look for
ALARM: HH:MM | label
REMIND: YYYY-MM-DD HH:MM | what to remember
NOTE: short title | the text to save
READ NOTES
DELETE NOTE: title
NONE = it is not one of these
Now it is {now}. Write the messages and notes in the user's language, as the user would send them.
Examples:
llama a mi mamá -> CALL: mamá
call 71234567 -> CALL: 71234567
mándale un whatsapp a juan que llego tarde -> WHATSAPP: juan | Llego tarde
text 555 1234 i'm on my way -> SMS: 555 1234 | I'm on my way
escríbele un correo a ana@gmail.com para la reunión del lunes -> EMAIL: ana@gmail.com | Reunión del lunes | Hola Ana, te escribo por la reunión del lunes.
cómo llego al estadio hernando siles -> ROUTE: Estadio Hernando Siles, La Paz
dónde queda el cristo de la concordia -> MAP: Cristo de la Concordia, Cochabamba
abre youtube -> WEB: youtube.com
pon música de bad bunny -> MUSIC: Bad Bunny
pídeme un uber al aeropuerto -> UBER: aeropuerto
take me to walmart with waze -> WAZE: Walmart
agenda mañana a las 10 la reunión con el profe, por una hora, en la escuela -> EVENT: {tomorrow} 10:00 | 60 | Reunión con el profe | escuela
busca audífonos baratos en amazon -> AMAZON: audífonos baratos
quiero ver stranger things en netflix -> NETFLIX: Stranger Things
descárgame la app de duolingo -> STORE: Duolingo
abre el traductor y pon good morning my friend en español -> TRANSLATE: es | good morning my friend
busca a badbunnypr en instagram -> INSTAGRAM: @badbunnypr
busca recetas fáciles en tiktok -> TIKTOK: recetas fáciles
despiértame a las 6:30 -> ALARM: 06:30 | Despertar
recuérdame mañana a las 5 de la tarde ir al dentista -> REMIND: {tomorrow} 17:00 | Ir al dentista
anota que tengo que comprar leche y pan -> NOTE: Compras | Comprar leche y pan
qué notas tengo -> READ NOTES
borra la nota de compras -> DELETE NOTE: Compras)`;

// Websites people ask for by name
const SITES = {
  youtube: "https://www.youtube.com", facebook: "https://www.facebook.com", instagram: "https://www.instagram.com",
  tiktok: "https://www.tiktok.com", twitter: "https://x.com", x: "https://x.com", netflix: "https://www.netflix.com",
  spotify: "https://open.spotify.com", gmail: "https://mail.google.com", google: "https://www.google.com",
  whatsapp: "https://web.whatsapp.com", maps: "https://www.google.com/maps", "google maps": "https://www.google.com/maps",
  wikipedia: "https://www.wikipedia.org", github: "https://github.com", chatgpt: "https://chatgpt.com", roblox: "https://www.roblox.com",
  amazon: "https://www.amazon.com", twitch: "https://www.twitch.tv", discord: "https://discord.com/app", reddit: "https://www.reddit.com",
  pinterest: "https://www.pinterest.com", linkedin: "https://www.linkedin.com", outlook: "https://outlook.live.com", telegram: "https://web.telegram.org",
};

const isNumber = (who) => /^\+?[\d\s().-]{5,}$/.test(who || "");
const digits = (who) => (who || "").replace(/[^\d+]/g, "");
const isEmail = (who) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who || "");
const iphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const canPickContacts = () => "contacts" in navigator && "ContactsManager" in window;

function website(text) {
  const name = text.trim().toLowerCase().replace(/^(the|el|la)\s+/, "").replace(/\.com$/, "");
  if (SITES[name]) return SITES[name];
  const address = text.trim().replace(/\s+/g, "");
  if (/^https?:\/\//i.test(address)) return address;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(address)) return "https://" + address;
  return null;
}

const pad = (n) => String(n).padStart(2, "0");
const LANGUAGE_CODES = { english: "en", inglés: "en", ingles: "en", spanish: "es", español: "es", espanol: "es", french: "fr", francés: "fr", frances: "fr",
  portuguese: "pt", portugués: "pt", portugues: "pt", italian: "it", italiano: "it", german: "de", alemán: "de", aleman: "de", japanese: "ja", japonés: "ja", japones: "ja",
  chinese: "zh-CN", chino: "zh-CN", korean: "ko", coreano: "ko" };
const LANGUAGE_NAMES = { en: ["English", "inglés"], es: ["Spanish", "español"], fr: ["French", "francés"], pt: ["Portuguese", "portugués"], it: ["Italian", "italiano"],
  de: ["German", "alemán"], ja: ["Japanese", "japonés"], "zh-cn": ["Chinese", "chino"], ko: ["Korean", "coreano"] };
const handle = (words) => (/^@?[\w.]{2,30}$/.test(words.trim()) && (words.trim().startsWith("@") || !/\s/.test(words.trim())) ? words.trim().replace(/^@/, "") : "");

// One line from KOVA's brain -> what to do, or null
export function parse(line) {
  line = (line || "").trim().replace(/^[`*"]+|[`*"]+$/g, "").split("\n")[0];
  const found = line.match(/^(CALL|SMS|WHATSAPP|EMAIL|MAP|ROUTE|WEB|SEARCH|YOUTUBE|MUSIC|UBER|WAZE|EVENT|AMAZON|NETFLIX|STORE|TRANSLATE|INSTAGRAM|TIKTOK|ALARM|REMIND|NOTE|READ NOTES|DELETE NOTE)\s*:?\s*(.*)$/i);
  if (!found) return null;
  const kind = found[1].toUpperCase();
  const parts = found[2].split("|").map((part) => part.trim());
  const [first = "", second = "", third = ""] = parts;
  if (kind === "READ NOTES") return { kind: "notes" };
  if (!first) return null;
  switch (kind) {
    case "CALL": return { kind: "call", who: first };
    case "SMS": return { kind: "sms", who: first, text: parts.slice(1).join(" | ") };
    case "WHATSAPP": return { kind: "whatsapp", who: first, text: parts.slice(1).join(" | ") };
    case "EMAIL": return { kind: "email", who: first, subject: second, text: parts.slice(2).join(" | ") || third };
    case "MAP": return { kind: "map", place: first };
    case "ROUTE": return { kind: "route", place: first };
    case "WEB": { const url = website(first); return url ? { kind: "web", url, name: first } : { kind: "search", words: first }; }
    case "SEARCH": return { kind: "search", words: first };
    case "YOUTUBE": return { kind: "youtube", words: first };
    case "MUSIC": return { kind: "music", words: first };
    case "UBER": return { kind: "uber", place: first };
    case "WAZE": return { kind: "waze", place: first };
    case "EVENT": {
      const when = first.match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
      if (!when) return null;
      const minutes = Math.min(Math.max(parseInt(second, 10) || 60, 5), 24 * 60);
      return { kind: "event", date: `${when[1]}-${when[2]}-${when[3]}`, time: when[4] ? `${pad(when[4])}:${when[5]}` : "09:00", minutes,
        what: third || second || "KOVA", place: parts.slice(3).join(" | ") };
    }
    case "AMAZON": return { kind: "amazon", words: first };
    case "NETFLIX": return { kind: "netflix", words: first };
    case "STORE": return { kind: "store", words: first };
    case "TRANSLATE": {
      const code = first.toLowerCase().match(/^[a-z]{2}(-[a-z]{2})?$/) ? first.toLowerCase() : (LANGUAGE_CODES[first.toLowerCase()] || "");
      if (!code) return { kind: "translate", to: "en", text: parts.join(" | ") };
      return { kind: "translate", to: code, text: parts.slice(1).join(" | ") };
    }
    case "INSTAGRAM": return { kind: "instagram", words: first };
    case "TIKTOK": return { kind: "tiktok", words: first };
    case "ALARM": {
      const time = first.match(/(\d{1,2})[:.h](\d{2})/) || first.match(/^(\d{1,2})$/);
      if (!time || +time[1] > 23) return null;
      return { kind: "alarm", hour: +time[1], minute: +(time[2] || 0), label: second };
    }
    case "REMIND": {
      const when = first.match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
      if (!when) return null;
      return { kind: "remind", date: `${when[1]}-${when[2]}-${when[3]}`, time: when[4] ? `${pad(when[4])}:${when[5]}` : "09:00", what: second || first };
    }
    case "NOTE": return { kind: "note", title: parts.length > 1 ? first : first.split(/\s+/).slice(0, 4).join(" "), text: parts.length > 1 ? parts.slice(1).join(" | ") : first };
    case "DELETE NOTE": return { kind: "delete-note", title: first };
  }
  return null;
}

// The words KOVA says, in the user's language
export function say(action, spanish) {
  const es = spanish;
  const who = action.who && !isNumber(action.who) ? action.who : action.who ? digits(action.who) : "";
  switch (action.kind) {
    case "call": return es ? `Listo para llamar a **${who}**. Toca el botón para llamar.` : `Ready to call **${who}**. Tap the button to call.`;
    case "sms": return es ? `Preparé el mensaje para **${who}**:\n\n*"${action.text}"*\n\nToca el botón para abrirlo en Mensajes.` : `I wrote the text for **${who}**:\n\n*"${action.text}"*\n\nTap the button to open it in Messages.`;
    case "whatsapp": return es ? `Preparé el WhatsApp para **${who}**:\n\n*"${action.text}"*\n\nToca el botón para abrirlo y enviarlo.` : `I wrote the WhatsApp for **${who}**:\n\n*"${action.text}"*\n\nTap the button to open it and send it.`;
    case "email": return es ? `Preparé el correo${who ? ` para **${who}**` : ""}.\n\n**${action.subject || "(sin asunto)"}**\n${action.text}\n\nToca el botón para abrirlo en tu app de correo.` : `I wrote the email${who ? ` for **${who}**` : ""}.\n\n**${action.subject || "(no subject)"}**\n${action.text}\n\nTap the button to open it in your email app.`;
    case "map": return es ? `Aquí está **${action.place}** en el mapa.` : `Here is **${action.place}** on the map.`;
    case "route": return es ? `Te llevo a **${action.place}**. Toca el botón para ver la ruta.` : `Let's go to **${action.place}**. Tap the button for directions.`;
    case "web": return es ? `Toca el botón para abrir **${action.name}**.` : `Tap the button to open **${action.name}**.`;
    case "search": return es ? `Busco **${action.words}** en Google.` : `Searching Google for **${action.words}**.`;
    case "youtube": return es ? `Busco **${action.words}** en YouTube.` : `Searching YouTube for **${action.words}**.`;
    case "music": return es ? `Pongo **${action.words}** en Spotify.` : `Playing **${action.words}** on Spotify.`;
    case "uber": return es ? `Preparé tu viaje a **${action.place}** en Uber. Toca el botón: Uber se abre con el destino puesto, y tú confirmas el viaje.` : `I set up your Uber to **${action.place}**. Tap the button: Uber opens with the destination set, and you confirm the ride.`;
    case "waze": return es ? `Te llevo a **${action.place}** con Waze. Toca el botón para empezar.` : `Let's go to **${action.place}** with Waze. Tap the button to start.`;
    case "event": return es ? `Evento: **${action.what}**, el ${action.date} a las ${action.time} (${action.minutes} minutos)${action.place ? `, en ${action.place}` : ""}. Toca el botón para agregarlo a tu calendario.`
      : `Event: **${action.what}**, on ${action.date} at ${action.time} (${action.minutes} minutes)${action.place ? `, at ${action.place}` : ""}. Tap the button to add it to your calendar.`;
    case "amazon": return es ? `Busco **${action.words}** en Amazon. Tú eliges y compras, si quieres.` : `Searching Amazon for **${action.words}**. You choose and buy, if you want.`;
    case "netflix": return es ? `Busco **${action.words}** en Netflix.` : `Looking for **${action.words}** on Netflix.`;
    case "store": return es ? `Busco **${action.words}** en ${iphone() ? "la App Store" : "la Play Store"}. Toca el botón y luego Instalar.` : `Looking for **${action.words}** in the ${iphone() ? "App Store" : "Play Store"}. Tap the button, then Install.`;
    case "translate": {
      const name = (LANGUAGE_NAMES[action.to.toLowerCase()] || [action.to, action.to])[es ? 1 : 0];
      return es ? `Abro Google Translate para pasar *"${action.text}"* al ${name}.` : `Opening Google Translate to put *"${action.text}"* into ${name}.`;
    }
    case "instagram": return handle(action.words) ? (es ? `Abro **@${handle(action.words)}** en Instagram.` : `Opening **@${handle(action.words)}** on Instagram.`) : (es ? `Busco **${action.words}** en Instagram.` : `Searching Instagram for **${action.words}**.`);
    case "tiktok": return handle(action.words) ? (es ? `Abro **@${handle(action.words)}** en TikTok.` : `Opening **@${handle(action.words)}** on TikTok.`) : (es ? `Busco **${action.words}** en TikTok.` : `Searching TikTok for **${action.words}**.`);
    case "alarm": {
      const time = `${pad(action.hour)}:${pad(action.minute)}`;
      if (iphone()) return es ? `En iPhone no puedo poner alarmas, pero puedo agregarte un recordatorio a las **${time}** en tu calendario, con aviso.` : `On iPhone I can't set alarms, but I can add a reminder at **${time}** to your calendar, with an alert.`;
      return es ? `Alarma lista para las **${time}**${action.label ? ` (${action.label})` : ""}. Toca el botón para ponerla en tu reloj.` : `Alarm ready for **${time}**${action.label ? ` (${action.label})` : ""}. Tap the button to set it in your clock.`;
    }
    case "remind": return es ? `Recordatorio: **${action.what}**, el ${action.date} a las ${action.time}. Toca el botón para agregarlo a tu calendario.` : `Reminder: **${action.what}**, on ${action.date} at ${action.time}. Tap the button to add it to your calendar.`;
  }
  return "";
}

export function buttonLabel(action, spanish) {
  const es = spanish;
  const needsContact = ["call", "sms", "whatsapp"].includes(action.kind) && !isNumber(action.who);
  if (needsContact && action.kind === "call" && canPickContacts()) return es ? `Elegir a ${action.who} y llamar` : `Choose ${action.who} and call`;
  return {
    call: es ? "Llamar" : "Call", sms: es ? "Abrir en Mensajes" : "Open in Messages", whatsapp: es ? "Abrir WhatsApp" : "Open WhatsApp",
    email: es ? "Abrir el correo" : "Open the email", map: es ? "Abrir el mapa" : "Open the map", route: es ? "Ver la ruta" : "Get directions",
    web: es ? "Abrir" : "Open", search: es ? "Buscar en Google" : "Search on Google", youtube: es ? "Abrir YouTube" : "Open YouTube",
    music: es ? "Abrir Spotify" : "Open Spotify", alarm: iphone() ? (es ? "Agregar al calendario" : "Add to calendar") : (es ? "Poner la alarma" : "Set the alarm"),
    remind: es ? "Agregar al calendario" : "Add to calendar", event: es ? "Agregar al calendario" : "Add to calendar",
    uber: es ? "Abrir Uber" : "Open Uber", waze: es ? "Abrir Waze" : "Open Waze", amazon: es ? "Abrir Amazon" : "Open Amazon",
    netflix: es ? "Abrir Netflix" : "Open Netflix", store: iphone() ? (es ? "Abrir la App Store" : "Open the App Store") : (es ? "Abrir la Play Store" : "Open the Play Store"),
    translate: es ? "Abrir Google Translate" : "Open Google Translate", instagram: es ? "Abrir Instagram" : "Open Instagram", tiktok: es ? "Abrir TikTok" : "Open TikTok",
  }[action.kind] || (es ? "Hacerlo" : "Do it");
}

// What a call can't do on an iPhone without a number
export function needsNumber(action) {
  return action.kind === "call" && !isNumber(action.who) && !canPickContacts();
}

async function pickNumber() {
  const [person] = await navigator.contacts.select(["name", "tel"], { multiple: false });
  return person && person.tel && person.tel[0] ? digits(person.tel[0]) : "";
}

function calendarFile(title, start, minutes = 30, place = "") {
  const stamp = (date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const end = new Date(start.getTime() + minutes * 60e3);
  const clean = (text) => text.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//KOVA//Mobile//EN", "BEGIN:VEVENT",
    `UID:${Date.now()}@kova`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${clean(title)}`, ...(place ? [`LOCATION:${clean(place)}`] : []),
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${clean(title)}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"];
  return new Blob([lines.join("\r\n")], { type: "text/calendar" });
}

function openCalendar(title, start, minutes = 30, place = "") {
  if (iphone()) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(calendarFile(title, start, minutes, place));
    link.download = "KOVA reminder.ics";
    link.click(); // Safari asks "Add to Calendar"
    setTimeout(() => URL.revokeObjectURL(link.href), 60e3);
    return;
  }
  const stamp = (date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const end = new Date(start.getTime() + minutes * 60e3);
  open(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${stamp(start)}/${stamp(end)}` +
    (place ? `&location=${encodeURIComponent(place)}` : ""), "_blank");
}

function go(url) {
  if (/^https?:/.test(url)) open(url, "_blank", "noopener");
  else location.href = url; // tel:, sms:, mailto:, intent: open the phone's own apps
}

// Does it, after your tap
export async function perform(action) {
  let number = isNumber(action.who) ? digits(action.who) : "";
  if (["call", "sms", "whatsapp"].includes(action.kind) && !number && canPickContacts()) {
    number = await pickNumber();
    if (!number && action.kind === "call") return false;
  }
  const text = encodeURIComponent(action.text || "");
  switch (action.kind) {
    case "call": if (number) go(`tel:${number}`); return !!number;
    case "sms": go(iphone() ? `sms:${number}&body=${text}` : `sms:${number}?body=${text}`); return true;
    case "whatsapp": go(`https://wa.me/${number.replace(/^\+/, "")}?text=${text}`); return true;
    case "email": go(`mailto:${isEmail(action.who) ? action.who : ""}?subject=${encodeURIComponent(action.subject || "")}&body=${text}`); return true;
    case "map": go(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(action.place)}`); return true;
    case "route": go(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(action.place)}`); return true;
    case "web": go(action.url); return true;
    case "search": go(`https://www.google.com/search?q=${encodeURIComponent(action.words)}`); return true;
    case "youtube": go(`https://www.youtube.com/results?search_query=${encodeURIComponent(action.words)}`); return true;
    case "music": go(`https://open.spotify.com/search/${encodeURIComponent(action.words)}`); return true;
    case "uber": go(`https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[formatted_address]=${encodeURIComponent(action.place)}`); return true;
    case "waze": go(`https://waze.com/ul?q=${encodeURIComponent(action.place)}&navigate=yes`); return true;
    case "event": {
      const [year, month, day] = action.date.split("-").map(Number);
      const [hour, minute] = action.time.split(":").map(Number);
      openCalendar(action.what, new Date(year, month - 1, day, hour, minute), action.minutes, action.place);
      return true;
    }
    case "amazon": go(`https://www.amazon.com/s?k=${encodeURIComponent(action.words)}`); return true;
    case "netflix": go(`https://www.netflix.com/search?q=${encodeURIComponent(action.words)}`); return true;
    case "store": go(iphone() ? `https://apps.apple.com/us/search?term=${encodeURIComponent(action.words)}` : `https://play.google.com/store/search?q=${encodeURIComponent(action.words)}&c=apps`); return true;
    case "translate": go(`https://translate.google.com/?sl=auto&tl=${encodeURIComponent(action.to)}&text=${encodeURIComponent(action.text)}&op=translate`); return true;
    case "instagram": go(handle(action.words) ? `https://www.instagram.com/${encodeURIComponent(handle(action.words))}/` : `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(action.words)}`); return true;
    case "tiktok": go(handle(action.words) ? `https://www.tiktok.com/@${encodeURIComponent(handle(action.words))}` : `https://www.tiktok.com/search?q=${encodeURIComponent(action.words)}`); return true;
    case "alarm": {
      if (iphone()) {
        const start = new Date();
        start.setHours(action.hour, action.minute, 0, 0);
        if (start < new Date()) start.setDate(start.getDate() + 1);
        openCalendar(action.label || "KOVA", start);
        return true;
      }
      const label = action.label ? `S.android.intent.extra.alarm.MESSAGE=${encodeURIComponent(action.label)};` : "";
      go(`intent:#Intent;action=android.intent.action.SET_ALARM;i.android.intent.extra.alarm.HOUR=${action.hour};i.android.intent.extra.alarm.MINUTES=${action.minute};${label}end`);
      return true;
    }
    case "remind": {
      const [year, month, day] = action.date.split("-").map(Number);
      const [hour, minute] = action.time.split(":").map(Number);
      openCalendar(action.what, new Date(year, month - 1, day, hour, minute));
      return true;
    }
  }
  return false;
}
