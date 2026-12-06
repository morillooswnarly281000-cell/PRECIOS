const crypto = require("crypto");

const URL = process.env.SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_KEY;

const hash = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

async function supa(path, opciones = {}) {
  const r = await fetch(URL + "/rest/v1/" + path, {
    ...opciones,
    headers: {
      apikey: SERVICE,
      Authorization: "Bearer " + SERVICE,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(opciones.headers || {}),
    },
  });
  const texto = await r.text();
  if (!r.ok) throw new Error("Supabase: " + texto);
  return texto ? JSON.parse(texto) : null;
}

const resp = (statusCode, obj) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(obj),
});

exports.handler = async (event) => {
  try {
    if (event.httpMethod !== "POST") return resp(405, { error: "Método no permitido" });
    if (!URL || !SERVICE) return resp(500, { error: "Faltan las variables de Netlify (SUPABASE_URL / SUPABASE_SERVICE_KEY)" });

    const datos = JSON.parse(event.body || "{}");
    const cfg = (await supa("configuracion?select=*&id=eq.1"))[0];

    // Crear la clave por primera vez (solo si aún no existe)
    if (datos.accion === "crear-clave") {
      if (cfg.clave_admin_hash) return resp(400, { error: "La clave ya existe" });
      if (!datos.claveNueva || datos.claveNueva.length < 4) return resp(400, { error: "La clave debe tener al menos 4 caracteres" });
      await supa("configuracion?id=eq.1", { method: "PATCH", body: JSON.stringify({ clave_admin_hash: hash(datos.claveNueva) }) });
      return resp(200, { ok: true });
    }

    // Todo lo demás exige la clave correcta
    if (!cfg.clave_admin_hash || hash(datos.clave || "") !== cfg.clave_admin_hash) {
      return resp(401, { error: "Clave incorrecta" });
    }

    switch (datos.accion) {
      case "verificar":
        return resp(200, { ok: true });

      case "agregar": {
        if (!datos.marca || !datos.modelo || !(datos.precioDivisa >= 0)) return resp(400, { error: "Faltan datos del teléfono" });
        const nuevo = await supa("telefonos", { method: "POST", body: JSON.stringify({ marca: datos.marca, modelo: datos.modelo, precio_divisa: datos.precioDivisa }) });
        return resp(200, { ok: true, telefono: nuevo[0] });
      }

      case "editar": {
        if (!datos.id) return resp(400, { error: "Falta el id" });
        await supa("telefonos?id=eq." + datos.id, { method: "PATCH", body: JSON.stringify({ marca: datos.marca, modelo: datos.modelo, precio_divisa: datos.precioDivisa }) });
        return resp(200, { ok: true });
      }

      case "borrar": {
        if (!datos.id) return resp(400, { error: "Falta el id" });
        await supa("telefonos?id=eq." + datos.id, { method: "DELETE" });
        return resp(200, { ok: true });
      }

      case "tasa": {
        if (!(datos.tasaPersonalizada > 0)) return resp(400, { error: "Tasa no válida" });
        await supa("configuracion?id=eq.1", { method: "PATCH", body: JSON.stringify({ tasa_personalizada: datos.tasaPersonalizada }) });
        return resp(200, { ok: true });
      }

      default:
        return resp(400, { error: "Acción no reconocida" });
    }
  } catch (e) {
    return resp(500, { error: e.message });
  }
};
