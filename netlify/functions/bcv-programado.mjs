// Funcion programada: Netlify la ejecuta segun el horario de netlify.toml.
// Reutiliza la funcion bcv, que sigue disponible tambien para actualizar al abrir el sistema.
export default async () => {
  const base = process.env.URL || "https://precios-hi0w.netlify.app";
  const r = await fetch(base + "/.netlify/functions/bcv", {
    signal: AbortSignal.timeout(20000),
  });
  const texto = await r.text();
  if (!r.ok) throw new Error("La funcion BCV respondio " + r.status + ": " + texto);
  console.log("Tasa BCV actualizada:", texto);
};
