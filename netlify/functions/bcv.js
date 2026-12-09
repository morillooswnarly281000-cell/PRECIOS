const https = require("https");

const URL = process.env.SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_KEY;

// Fuente principal: DolarAPI Venezuela (refleja la tasa oficial del BCV en JSON).
// El 5 dic 2026 su «promedio» coincidía exacto con el BCV del sistema: 935,4819.
async function traerDeDolarApi() {
  const r = await fetch("https://ve.dolarapi.com/v1/dolares/oficial", { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error("DolarAPI respondió " + r.status);
  const j = await r.json();
  const tasa = Number(j.promedio);
  if (!(tasa > 0)) throw new Error("DolarAPI sin promedio válido");
  return tasa;
}

function traerDeBcvDirecto() {
  return new Promise((resolve, reject) => {
    const req = https.get(
      "https://www.bcv.org.ve/",
      { headers: { "User-Agent": "Mozilla/5.0" }, rejectUnauthorized: false, timeout: 20000 },
      (res) => {
        let html = "";
        res.on("data", (d) => (html += d));
        res.on("end", () => {
          // La página del BCV muestra el dólar en el bloque id="dolar"
          const bloque = html.match(/id="dolar"[\s\S]{0,600}/);
          const texto = bloque ? bloque[0] : html;
          const m = texto.match(/(\d{1,3}(?:\.\d{3})*,\d{2,4})/);
          if (!m) return reject(new Error("No se encontró la tasa en la página del BCV"));
          resolve(parseFloat(m[1].replace(/\./g, "").replace(",", ".")));
        });
      }
    );
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(new Error("Tiempo agotado leyendo el BCV")); });
  });
}

exports.handler = async () => {
  try {
    if (!URL || !SERVICE) throw new Error("Faltan las variables de Netlify");
    let tasa;
    try { tasa = await traerDeDolarApi(); }
    catch { tasa = await traerDeBcvDirecto(); }
    if (!(tasa > 0)) throw new Error("Tasa leída no válida");
    const hoy = new Date().toISOString().slice(0, 10);
    const r = await fetch(URL + "/rest/v1/configuracion?id=eq.1", {
      method: "PATCH",
      headers: {
        apikey: SERVICE,
        Authorization: "Bearer " + SERVICE,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ tasa_bcv: tasa, bcv_fecha_valor: hoy, bcv_actualizada_en: new Date().toISOString() }),
    });
    if (!r.ok) throw new Error("Supabase respondió " + r.status);
    return { statusCode: 200, body: JSON.stringify({ ok: true, tasa_bcv: tasa }) };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};

// Horario: todos los días a las 22:34 UTC (18:34 hora de Venezuela)

  exports.config = { schedule: "30 17,22 * * *" };
