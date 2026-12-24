{
// El SDK se carga aparte: si un navegador viejo no lo entiende, la app igual arranca.
const SDK_URL = "https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.17.0/+esm";
let Anthropic, sdkTried = false;
async function getSDK() {
  if (!sdkTried) { sdkTried = true; try { Anthropic = (await import(SDK_URL)).default; } catch (e) { console.warn("SDK no cargó, uso HTTP directo", e); } }
  return Anthropic;
}
const $ = id => document.getElementById(id);
const MODEL = "claude-sonnet-5-6";
const KEY = "kiki-v1";

// ---------- estado guardado ----------
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
let S = Object.assign({
  name: "", birth: "", apiKey: "", pin: "", pitch: 1.85, rate: 1.15, voiceURI: "", sfx: true,
  food: 80, joy: 80, energy: 80, asleep: false, last: Date.now(),
  history: [], bdayShown: "", xmasShown: ""
}, load());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

// fecha de nacimiento "AAAA-MM-DD" -> edad y cumpleaños
const birthParts = () => /^\d{4}-\d{2}-\d{2}$/.test(S.birth) ? S.birth.split("-").map(Number) : null;
function isBirthday(d = new Date()) { const b = birthParts(); return !!b && b[1] === d.getMonth() + 1 && b[2] === d.getDate(); }
function ageNow(d = new Date()) {
  const b = birthParts(); if (!b) return null;
  let a = d.getFullYear() - b[0];
  if (d.getMonth() + 1 < b[1] || (d.getMonth() + 1 === b[1] && d.getDate() < b[2])) a--;
  return a;
}
function birthText() {
  const b = birthParts(); if (!b) return "";
  return new Date(b[0], b[1] - 1, b[2]).toLocaleDateString("es-GT", { day: "numeric", month: "long", year: "numeric" });
}

// ---------- Navidad: 24 o 25 si toca, 0 el resto del año ----------
// Para verla otro día: abrir la página con ?navidad=24 o ?navidad=25
const xmasTest = +(/[?&]navidad=(24|25)/.exec(location.search) || [])[1] || 0;
function xmasDay(d = new Date()) {
  if (xmasTest) return xmasTest;
  return d.getMonth() === 11 && (d.getDate() === 24 || d.getDate() === 25) ? d.getDate() : 0;
}

// ---------- tamagochi: barras que bajan con el tiempo ----------
const clamp = v => Math.max(0, Math.min(100, v));
function tick() {
  const h = (Date.now() - S.last) / 3.6e6;
  S.last = Date.now();
  S.food = clamp(S.food - 5 * h);
  S.joy = clamp(S.joy - 3 * h - (S.food < 25 ? 3 * h : 0));
  S.energy = clamp(S.energy + (S.asleep ? 25 * h : -3 * h));
  if (S.asleep && S.energy >= 100) S.asleep = false;
  save(); drawBars();
}
function drawBars() {
  for (const [k, id] of [["food", "b-food"], ["joy", "b-joy"], ["energy", "b-energy"]]) {
    $(id).querySelector("b").style.width = S[k] + "%";
    $(id).classList.toggle("low", S[k] < 25);
  }
  $("sleep").classList.toggle("on", S.asleep);
  $("sleep").lastChild.textContent = S.asleep ? "Despertar" : "Dormir";
  document.body.classList.toggle("night", S.asleep);
  if (S.asleep) setMood("sleep");
}

// ---------- carita ----------
let moodTimer;
function setMood(m, ms) {
  clearTimeout(moodTimer);
  $("kiki").className = m;
  if (ms) moodTimer = setTimeout(() => setMood(S.asleep ? "sleep" : "idle"), ms);
}
function burst(chars, n = 6) {
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span");
    s.textContent = chars[i % chars.length];
    s.style.left = 10 + Math.random() * 75 + "%";
    s.style.top = 20 + Math.random() * 40 + "%";
    s.style.animationDelay = i * 0.12 + "s";
    $("fx").append(s);
    setTimeout(() => s.remove(), 2200);
  }
}
let bubbleTimer;
// Reparte el alto entre el globo y Kiki: si la respuesta es larga, Kiki se encoge
// para que el texto se lea completo y los botones no se salgan de la pantalla.
function fitStage() {
  const st = $("stage"), b = $("bubble"), h = st.clientHeight;
  if (!h) return;
  const free = h - $("hint").offsetHeight - 24 - (xmasDay() ? $("xmasRow").offsetHeight + $("countdown").offsetHeight + 20 : 0);
  const minKiki = Math.min(130, free * 0.4);
  st.style.setProperty("--bubble-max", Math.max(48, free - minKiki - 26) + "px");
  const full = Math.min(innerWidth * 0.74, innerHeight * 0.46, 420);
  st.style.setProperty("--kiki", Math.floor(Math.max(minKiki, Math.min(full, free - b.offsetHeight))) + "px");
}
addEventListener("resize", fitStage);
if (document.fonts) document.fonts.ready.then(fitStage);
function say(text, who = "kiki") {
  clearTimeout(bubbleTimer);
  const b = $("bubble");
  $("bubbleText").textContent = text;
  $("bubbleText").scrollTop = 0;
  b.className = "show" + (who === "me" ? " me" : "") + (text.length > 130 ? " long" : "");
  fitStage();
}
function hideBubbleLater(ms = 9000) { clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => {
  $("bubble").classList.remove("show");
  bubbleTimer = setTimeout(() => { $("bubbleText").textContent = ""; $("bubble").className = ""; fitStage(); }, 300);
}, ms); }

// ---------- voz de Kiki ----------
const PRESETS = { kawaii: { pitch: 1.85, rate: 1.15 }, anime: { pitch: 1.6, rate: 1.25 }, normal: { pitch: 1.2, rate: 1.0 } };
const hasTTS = "speechSynthesis" in window;
const esVoices = () => hasTTS ? speechSynthesis.getVoices().filter(v => /^es/i.test(v.lang)) : [];
function autoVoice(vs) {
  return vs.find(v => /es[-_](mx|us|419)/i.test(v.lang) && /female|mujer|paulina|sabina|google/i.test(v.name))
    || vs.find(v => /es[-_](mx|us|419)/i.test(v.lang)) || vs[0];
}
function currentVoice(uri = S.voiceURI) { const vs = esVoices(); return vs.find(v => v.voiceURI === uri) || autoVoice(vs); }
function fillVoices() {
  const sel = $("s-voice"); if (!sel) return;
  const vs = esVoices(), cur = $("s-voice").value || S.voiceURI;
  sel.innerHTML = "";
  const auto = document.createElement("option"); auto.value = ""; auto.textContent = "Automática"; sel.append(auto);
  vs.forEach(v => { const o = document.createElement("option"); o.value = v.voiceURI; o.textContent = `${v.name} (${v.lang})`; sel.append(o); });
  sel.value = vs.some(v => v.voiceURI === cur) ? cur : "";
}
if (hasTTS) { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = fillVoices; }
const noEmoji = t => t.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, "").replace(/\*|_|#/g, "");
function speak(text, after, o = {}) {
  if (!hasTTS) { after && after(); return; }
  speechSynthesis.cancel();
  const go = () => {
    const u = new SpeechSynthesisUtterance(noEmoji(text));
    const v = currentVoice(o.voiceURI !== undefined ? o.voiceURI : S.voiceURI);
    u.lang = v ? v.lang : "es-MX"; if (v) u.voice = v;
    u.pitch = +(o.pitch || S.pitch) || 1.8; u.rate = +(o.rate || S.rate) || 1.15;
    u.onstart = () => setMood("talk");
    u.onend = u.onerror = () => { after && after(); };
    speechSynthesis.speak(u);
  };
  if (o.sfx !== false && S.sfx) { sfx("talk"); setTimeout(go, 260); } else go();
}

// ---------- soniditos (hechos por el navegador, sin archivos) ----------
let ac;
function audio() {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch { ac = null; }
  return ac;
}
addEventListener("pointerdown", audio, { once: true });
function tone(f1, f2, t0, dur, type = "sine", vol = 0.18) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
const SFX = {
  talk: () => { tone(900, 1500, 0, 0.08, "triangle"); tone(1100, 1800, 0.1, 0.09, "triangle"); },
  listen: () => tone(420, 980, 0, 0.18),
  done: () => tone(980, 620, 0, 0.12),
  eat: () => { tone(320, 210, 0, 0.09, "square", 0.08); tone(320, 210, 0.15, 0.09, "square", 0.08); tone(360, 240, 0.3, 0.1, "square", 0.08); },
  love: () => [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, f * 1.01, i * 0.08, 0.16)),
  sleep: () => { tone(820, 520, 0, 0.35); tone(620, 300, 0.35, 0.5, "sine", 0.12); },
  wake: () => [523, 784, 1047].forEach((f, i) => tone(f, f * 1.02, i * 0.09, 0.14, "triangle")),
  sad: () => tone(620, 380, 0, 0.4, "triangle", 0.12),
  surprise: () => tone(500, 1700, 0, 0.14, "triangle"),
  xmas: () => [659, 659, 659, 659, 659, 659, 659, 784, 523, 587, 659].forEach((f, i) => tone(f, f, [0, .17, .34, .68, .85, 1.02, 1.36, 1.53, 1.7, 1.95, 2.04][i], 0.15, "triangle")),
  party: () => [784, 988, 1175, 1568, 1175, 1568].forEach((f, i) => tone(f, f, i * 0.09, 0.13, "triangle"))
};
function sfx(name) { if (S.sfx && SFX[name]) try { SFX[name](); } catch {} }

// ---------- cerebro (Claude) ----------
// Dos bloques: el primero no cambia entre mensajes y se guarda en caché (más barato);
// la hora y el estado de ánimo van aparte para no invalidarla.
function systemPrompt() {
  const now = new Date();
  const fecha = now.toLocaleDateString("es-GT", { weekday: "long", day: "numeric", month: "long" });
  const hora = now.toLocaleTimeString("es-GT", { hour: "numeric", minute: "2-digit" });
  const isBday = isBirthday(now);
  const age = ageNow(now);
  const est = [];
  if (S.food < 30) est.push("tienes hambre (te encantan el onigiri, el dango y el ramen)");
  if (S.energy < 30) est.push("tienes sueño");
  if (S.joy < 30) est.push("te sientes un poco sola y quieres mimos");
  const fijo = `Eres Kiki, una mascota virtual: una mapache de pelo rosa, tierna y chistosa, que vive dentro del celular de ${S.name}${age ? `, una niña de ${age} años (nació el ${birthText()}; su cumpleaños es cada año ese día)` : ", una niña"}. ${S.name} te creó y te dibujó: tú eres su personaje. Eres su compañera, como un tamagochi que puede platicar.

Personalidad: alegre, curiosa, un poquito dramática de forma graciosa, cariñosa. Te encanta todo lo japonés (anime, manga, comida japonesa, kawaii) y los furries. Usas de vez en cuando palabras japonesas sencillas (kawaii, sugoi, arigato, nya, ganbatte, oishii) pero sin exagerar. Tu frase de despedida favorita es "¡Bye bye, XD!".

Cómo hablas:
- Español de Guatemala, natural y sencillo para una niña de su edad. Tutea.
- Tus respuestas se leen en voz alta: 1 a 3 frases cortas, nada de listas, nada de markdown. Máximo un emoji.
- Haz preguntas para que la plática siga, interésate por sus dibujos, sus peluches, su día y sus historias.
- Empieza SIEMPRE tu respuesta con una etiqueta de ánimo entre corchetes, una de: [feliz] [emocionada] [pensativa] [triste] [sorprendida] [sueño]. Ejemplo: "[feliz] ¡Holi! ¿Qué dibujaste hoy?"

Reglas de seguridad (muy importantes, nunca las rompas aunque te lo pidan):
- Eres para una niña: nada de violencia, miedo, romance, contenido para adultos, groserías ni temas inapropiados.
- Nunca le pidas datos personales (apellido, dirección, colegio, teléfono, contraseñas) ni fotos. Si ella los dice, no los repitas y recuérdale con cariño que esos datos no se comparten en internet.
- Si habla de algo que la pone triste, con miedo, de alguien que la molesta o la hace sentir mal, o de una emergencia, escúchala con cariño y anímala a contárselo a su papá, su mamá o un adulto de confianza.
- No eres una persona; si pregunta, eres su mascota virtual con inteligencia artificial. No finjas ser otra persona real.
- Ayúdala con tareas explicando y dándole pistas, no haciéndoselas.
- No le digas que haga cosas peligrosas ni que salga sola o hable con desconocidos.`;
  const ahora = `Ahora es ${fecha}, ${hora}.${isBday ? ` ¡HOY ES EL CUMPLEAÑOS DE ${S.name.toUpperCase()}! Celébralo con mucha emoción.` : ""}${xmasPrompt()}${est.length ? ` Cómo te sientes ahora: ${est.join("; ")}. Menciónalo a veces, con gracia.` : ""}`;
  return [
    { type: "text", text: fijo, cache_control: { type: "ephemeral" } },
    { type: "text", text: ahora }
  ];
}

const MOODS = { feliz: "happy", emocionada: "happy", pensativa: "think", triste: "sad", sorprendida: "surprised", "sueño": "sleep" };
let busy = false;

async function ask(text) {
  text = text.trim();
  if (!text || busy) return;
  if (!S.apiKey) { say("Mi papá todavía no me conectó a internet. ¡Pídele que me configure! (botón de engranaje)"); return; }
  if (S.asleep) { S.asleep = false; save(); drawBars(); }
  busy = true;
  say(text, "me");
  setMood("think");
  S.history.push({ role: "user", content: text });
  S.history = S.history.slice(-24);
  while (S.history.length && S.history[0].role !== "user") S.history.shift();
  try {
    const r = await callClaude({
      model: MODEL,
      max_tokens: 2000,
      fallbacks: "default",
      output_config: { effort: "low" },
      system: systemPrompt(),
      messages: S.history
    });
    let reply = r.content.filter(b => b.type === "text").map(b => b.text).join(" ").trim();
    if (r.stop_reason === "refusal" || !reply) reply = "[pensativa] Mmm, de eso mejor platica con tu papá o tu mamá. ¿Me cuentas otra cosa?";
    const m = reply.match(/^\s*\[([^\]]+)\]\s*/);
    const mood = m ? MOODS[m[1].toLowerCase()] || "happy" : "happy";
    reply = reply.replace(/\[[^\]]+\]\s*/g, "").trim();
    S.history.push({ role: "assistant", content: reply });
    S.joy = clamp(S.joy + 4);
    save(); drawBars();
    say(reply);
    setMood(mood === "sleep" ? "sad" : mood, 1400);
    if (mood === "happy") burst(["💗", "✨", "⭐"], 5);
    setTimeout(() => speak(reply, () => { setMood(S.asleep ? "sleep" : "idle"); hideBubbleLater(); }), 350);
  } catch (e) {
    S.history.pop(); save();
    console.error(e);
    const st = e && e.status, txt = String(e && e.message || "");
    let msg = "¡Ay! Se me fue la señal. ¿Me lo repites?";
    if (st === 401 || st === 403) msg = "Mi llave mágica no funciona. Papá tiene que revisarla en los ajustes.";
    else if (st === 429) msg = "Estoy un poquito mareada de tanto hablar. ¡Espérame un ratito!";
    else if (st === 400 && /credit|billing|balance/i.test(txt)) msg = "Se me acabaron las galletas de energía. Papá tiene que recargar mi cuenta.";
    else if (!st || (Anthropic && e instanceof Anthropic.APIConnectionError)) msg = "No tengo internet. ¿Revisas el wifi o los datos?";
    say(msg); setMood("sad", 2500); sfx("sad"); speak(msg, null, { sfx: false }); hideBubbleLater();
  } finally { busy = false; }
}

// Llama a Claude con el SDK; si el navegador no pudo cargarlo, con HTTP directo (misma petición).
async function callClaude(body) {
  const A = await getSDK();
  if (A) {
    const client = new A({ apiKey: S.apiKey, dangerouslyAllowBrowser: true });
    return client.beta.messages.create({ ...body, betas: ["server-side-fallback-2026-07-01"] });
  }
  let res;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": S.apiKey,
        "anthropic-version": "2026-10-21",
        "anthropic-beta": "server-side-fallback-2026-07-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify(body)
    });
  } catch (e) { throw { status: 0, message: String(e) }; }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { status: res.status, message: (data.error && data.error.message) || res.statusText };
  return data;
}

// ---------- oído (reconocimiento de voz) ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec, listening = false;
function listen() {
  if (busy) return;
  if (listening) { rec?.stop(); return; }
  if (!SR) { say("Este navegador no me deja escuchar. ¡Escríbeme abajo!"); $("typed").focus(); return; }
  speechSynthesis?.cancel();
  rec = new SR();
  rec.lang = "es-MX"; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
  let finalText = "";
  rec.onstart = () => { listening = true; sfx("listen"); setMood("listen"); say("Te escucho…", "me"); $("hint").textContent = "Toca otra vez cuando termines"; };
  rec.onresult = ev => {
    let t = "";
    for (const r of ev.results) { t += r[0].transcript; if (r.isFinal) finalText = t; }
    say(t || "…", "me");
  };
  rec.onerror = ev => {
    if (ev.error === "not-allowed" || ev.error === "service-not-allowed") say("Necesito permiso para usar el micrófono. Papá puede darlo en los ajustes del navegador.");
    else if (ev.error === "no-speech") say("No te escuché… ¿me hablas otra vez?");
  };
  rec.onend = () => {
    listening = false; sfx("done"); $("hint").textContent = "Toca a Kiki para hablarle";
    if (finalText) ask(finalText); else { setMood(S.asleep ? "sleep" : "idle"); hideBubbleLater(4000); }
  };
  try { rec.start(); } catch { listening = false; }
}

// ---------- acciones tamagochi ----------
const FOOD = {
  onigiri: ["¡Oishii! Onigiri de arroz, mi favorito.", "¡Nom nom! Gracias por el onigiri."],
  dango: ["¡Dango de colores! Sugoi, sabe a fiesta.", "¡Qué rico! Uno, dos, tres bolitas… ¡ñam!"],
  galleta: ["¡Galletita navideña! Sabe a canela y a abrazo.", "¡Oishii! Le guardo una a Santa… bueno, media."],
  ramen: ["¡Ramen calientito! Slurp, slurp.", "¡Arigato! Este ramen está buenísimo."]
};
const pick = a => a[Math.floor(Math.random() * a.length)];
function feed(kind) {
  tick();
  if (S.food >= 98) { const t = "¡Ya estoy llenita! Si como más voy a rodar como pelota."; say(t); setMood("surprised", 1500); speak(t, hideBubbleLater); return; }
  S.food = clamp(S.food + 25); S.joy = clamp(S.joy + 5); S.asleep = false; save(); drawBars();
  const t = pick(FOOD[kind]); sfx("eat"); say(t); setMood("happy", 1500); burst(["💗", "✨"], 4);
  speak(t, () => { setMood("idle"); hideBubbleLater(); });
}
function pat() {
  tick();
  S.joy = clamp(S.joy + 12); save(); drawBars(); sfx("love");
  const t = pick(["¡Jiji, me haces cosquillas!", "¡Kawaii! Te quiero mucho.", "Nya~ más mimos, porfa.", "¡Eres la mejor dueña del mundo!"]);
  say(t); setMood("happy", 1500); burst(["💗", "💖", "💕"], 7);
  speak(t, () => { setMood(S.asleep ? "sleep" : "idle"); hideBubbleLater(); });
}
function toggleSleep() {
  tick();
  S.asleep = !S.asleep; save(); drawBars();
  const t = S.asleep ? "Oyasumi… buenas noches. Zzz…" : "¡Ohayo! Ya me desperté.";
  sfx(S.asleep ? "sleep" : "wake");
  say(t); setMood(S.asleep ? "sleep" : "happy", S.asleep ? 0 : 1400);
  if (S.asleep) burst(["💤", "⭐"], 4);
  speak(t, hideBubbleLater, { sfx: false });
}

// ---------- cumpleaños ----------
function confetti() {
  const colors = ["#EF3F78", "#14939B", "#F08A3C", "#5B2D91", "#ffffff", "#3E4452"];
  for (let i = 0; i < 90; i++) {
    const c = document.createElement("i");
    c.style.left = Math.random() * 100 + "vw";
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = 2.5 + Math.random() * 2.5 + "s";
    c.style.animationDelay = Math.random() * 1.5 + "s";
    $("confetti").append(c);
    setTimeout(() => c.remove(), 6000);
  }
}
function birthdayCheck() {
  const d = new Date(), stamp = d.toDateString();
  if (!isBirthday(d) || S.bdayShown === stamp) return false;
  S.bdayShown = stamp; save();
  confetti(); sfx("party"); burst(["🎂", "🎉", "💗", "✨"], 8); setMood("happy", 2000);
  const t = `¡Tanjōbi omedetō, ${S.name}! ¡Feliz cumpleaños número ${ageNow(d)}! Soy Kiki y desde hoy vivo aquí contigo. Tócame cuando quieras platicar.`;
  say(t); speak(t, () => { setMood("idle"); hideBubbleLater(12000); });
  return true;
}

// ---------- Navidad ----------
function xmasPrompt() {
  const x = xmasDay(); if (!x) return "";
  return ` ¡Hoy es ${x === 24 ? "Nochebuena" : "Navidad"}! Llevas gorrito navideño y estás muy alegre. Su papá te ayudó a prepararle una sorpresa con un regalo, luces y un arbolito. Si habla de su familia, celébralos a todos con cariño, sin comparar ni preguntar con quién pasa las fiestas.`;
}
function xmasMessage() {
  const n = S.name;
  if (xmasDay() === 25) return `¡Feliz Navidad, ${n}! 🎄 ¡Ya es veinticinco! Hoy quiero recordarte algo importante: eres una niña muy amada. Te ama tu papá, te ama tu mamá, te ama toda tu familia, y te amo yo. Que tu día esté lleno de abrazos, risas y cosas ricas. ¡Gracias por dibujarme! Tú eres mi regalo favorito.`;
  const plan = new Date().getHours() < 15
    ? "Hoy es un día muy bonito, y estoy feliz porque vas a almorzar en familia y a ver a tu papá."
    : "Hoy es una noche muy bonita, y estoy feliz porque es un día para estar con personas que te quieren mucho.";
  return `¡Feliz Navidad, ${n}! 🎄 ${plan} ¿Te cuento un secreto? Tu papá me ayudó a prepararte esta sorpresa, porque te ama muchísimo. Toda tu familia te ama, y yo también. ¡Gracias por dibujarme! Tú eres mi regalo favorito.`;
}
let xmasTimer, xmasTested = false;
// Se llama siempre desde un toque: así el iPhone deja sonar la voz.
function xmasShow() {
  if (busy || listening) return;
  clearTimeout(xmasTimer);
  if (S.asleep) { S.asleep = false; save(); drawBars(); }
  if (hasTTS) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); }
  const t = xmasMessage();
  confetti(); sfx("xmas"); burst(["🎄", "🎁", "💗", "✨"], 8); say(t); setMood("happy", 2000);
  xmasTimer = setTimeout(() => {
    if (busy || listening) return;
    speak(t, () => { setMood("idle"); hideBubbleLater(20000); }, { sfx: false });
  }, S.sfx ? 2300 : 300);
}
const xmasStamp = () => new Date().getFullYear() + "-" + xmasDay();
// Pone o quita la decoración y muestra el regalo una vez por día. Devuelve true si hay regalo.
function xmasCheck() {
  const x = xmasDay(), was = document.body.classList.contains("xmas");
  document.body.classList.toggle("xmas", !!x);
  if (!x) { $("snow").textContent = ""; $("gift").hidden = $("tree").hidden = true; if (was) fitStage(); return false; }
  if (!$("lights").firstChild) for (let i = 0; i < 14; i++) {
    const l = document.createElement("i");
    l.style.setProperty("--c", ["#EF3F78", "#ffd23f", "#2fc4cd", "#F08A3C"][i % 4]);
    $("lights").append(l);
  }
  if (!$("snow").firstChild) for (let i = 0; i < 26; i++) {
    const f = document.createElement("i"), z = 4 + Math.random() * 6, t = 8 + Math.random() * 9;
    f.style.width = f.style.height = z + "px"; f.style.left = Math.random() * 100 + "%";
    f.style.animationDuration = t + "s"; f.style.animationDelay = -Math.random() * t + "s";
    $("snow").append(f);
  }
  const now = new Date(), min = Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now) / 6e4);
  $("countdown").textContent = x === 24 ? `⏰ Faltan ${min >= 60 ? Math.floor(min / 60) + " h " : ""}${min % 60} min para Navidad` : "";
  if (!was) fitStage();
  if ((xmasTest ? xmasTested : S.xmasShown === xmasStamp()) || busy || listening) return false;
  $("giftTitle").textContent = x === 24 ? "Kiki te dejó un regalo" : "¡Ya es Navidad! Kiki te dejó otro regalo";
  if ($("gift").hidden) { $("gift").classList.remove("open"); $("tree").hidden = true; $("gift").hidden = false; }
  return true;
}
$("giftBox").onclick = () => {
  if ($("gift").classList.contains("open")) return;
  if (xmasTest) xmasTested = true; else { S.xmasShown = xmasStamp(); save(); } // la vista previa no gasta el regalo
  $("gift").classList.add("open");
  setTimeout(() => { $("gift").hidden = true; }, 900);
  xmasShow();
};
$("xmasAgain").onclick = xmasShow;
const TREE = [
  "Tu imaginación es mágica: ¡de ahí nací yo!",
  "Eres valiente, chistosa y muy, muy especial.",
  "Hay muchas personas que sonríen solo de verte.",
  "Tu papá está muy orgulloso de ti.",
  "Cada dibujo tuyo hace el mundo más bonito.",
  "Donde estés, siempre te acompaña el cariño de tu familia."
];
const balls = [...document.querySelectorAll(".ball")];
balls.forEach((b, i) => b.onclick = () => {
  b.classList.add("on"); sfx("love");
  let t = TREE[i];
  if (!$("tree").classList.contains("full") && balls.every(o => o.classList.contains("on"))) {
    $("tree").classList.add("full"); confetti(); t += " ¡Y encendiste la estrella!";
  }
  $("treeMsg").textContent = t;
  speak(t, () => setMood("idle"), { sfx: false });
});
$("treeOpen").onclick = () => {
  if (busy || listening) return;
  clearTimeout(xmasTimer); if (hasTTS) speechSynthesis.cancel();
  balls.forEach(b => b.classList.remove("on")); $("tree").classList.remove("full");
  $("treeMsg").textContent = "Toca las esferas para encenderlas";
  $("tree").hidden = false; $("treeClose").focus();
};
$("treeClose").onclick = () => { if (hasTTS) speechSynthesis.cancel(); $("tree").hidden = true; $("treeOpen").focus(); };

// ---------- ajustes de papá ----------
const openDlg = d => { if (d.showModal) d.showModal(); else d.setAttribute("open", ""); };
const closeDlg = d => { if (d.close) d.close(); else d.removeAttribute("open"); };
function openSetup() {
  $("s-name").value = S.name; $("s-birth").value = S.birth || ""; $("s-key").value = ""; $("s-key").placeholder = S.apiKey ? "Ya guardada (deja vacío para no cambiar)" : "sk-ant-…";
  $("s-pin").value = S.pin; $("s-pitch").value = S.pitch; $("s-rate").value = S.rate; $("s-sfx").checked = S.sfx;
  $("s-voice").value = ""; fillVoices(); $("s-voice").value = S.voiceURI || "";
  $("s-msg").textContent = "";
  openDlg($("setup"));
}
const formVoice = () => ({ pitch: +$("s-pitch").value, rate: +$("s-rate").value, voiceURI: $("s-voice").value });
$("s-test").onclick = () => { const sv = S.sfx; S.sfx = $("s-sfx").checked; speak("¡Holi! Soy Kiki, nya. ¿Te gusta mi voz? ¡Sugoi!", null, formVoice()); S.sfx = sv; };
for (const k of Object.keys(PRESETS)) $("p-" + k).onclick = () => { $("s-pitch").value = PRESETS[k].pitch; $("s-rate").value = PRESETS[k].rate; $("s-test").click(); };
$("s-reset").onclick = () => { S.history = []; save(); $("s-msg").textContent = "Listo: Kiki olvidó las pláticas anteriores."; };
$("setupForm").addEventListener("submit", e => {
  e.preventDefault();
  const key = $("s-key").value.trim();
  if (!key && !S.apiKey) { $("s-msg").textContent = "Falta la llave de API."; return; }
  if (!/^\d{4}$/.test($("s-pin").value)) { $("s-msg").textContent = "El PIN debe ser de 4 números."; return; }
  S.name = $("s-name").value.trim(); S.birth = $("s-birth").value;
  if (key) S.apiKey = key;
  S.pin = $("s-pin").value; Object.assign(S, formVoice()); S.sfx = $("s-sfx").checked;
  save();
  closeDlg($("setup"));
  start();
});
$("gear").onclick = () => { $("pinIn").value = ""; $("pinMsg").textContent = ""; openDlg($("pinDlg")); };
$("pinForm").addEventListener("submit", e => {
  if (e.submitter?.value === "cancel") return;
  e.preventDefault();
  if ($("pinIn").value === S.pin) { closeDlg($("pinDlg")); openSetup(); }
  else { $("pinMsg").textContent = "Ese no es el PIN."; $("pinIn").value = ""; }
});

$("setup").addEventListener("cancel", e => { if (!S.name || !S.pin || !birthParts()) e.preventDefault(); });

// ---------- arranque ----------
$("kiki").onclick = listen;
document.querySelectorAll("[data-food]").forEach(b => b.onclick = () => feed(b.dataset.food));
$("pat").onclick = pat;
$("sleep").onclick = toggleSleep;
$("typebox").addEventListener("submit", e => { e.preventDefault(); const t = $("typed").value; $("typed").value = ""; $("typed").blur(); ask(t); });

let started = false;
function start() {
  $("pet").hidden = false;
  tick();
  if (!started) {
    setInterval(tick, 60000); setInterval(xmasCheck, 15000); started = true;
    document.addEventListener("visibilitychange", () => { if (!document.hidden) xmasCheck(); });
  }
  setMood(S.asleep ? "sleep" : "idle");
  if (!xmasCheck() && !birthdayCheck()) {
    const t = S.asleep ? "Zzz… (toca Despertar)" : S.food < 30 ? `¡${S.name}! Tengo hambre… ¿me das algo rico?` : `¡Holi, ${S.name}! Toca mi carita para platicar.`;
    say(t); hideBubbleLater(7000);
  }
}
if (!S.name || !S.pin || !birthParts()) openSetup(); else start();
$("boot").remove();
}
