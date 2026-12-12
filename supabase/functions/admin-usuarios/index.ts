// Función de Supabase (Edge Function) para que el ADMIN gestione usuarios.
// Corre en el servidor: usa la clave secreta (service_role), que nunca va en la página.
// Acciones: crear, cambiar_password, activar, editar.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    // clave secreta del servidor: proyectos nuevos usan SUPABASE_SECRET_KEYS; los viejos, SUPABASE_SERVICE_ROLE_KEY
    let secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    try { const ks = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); secret = ks.default || Object.values(ks)[0] as string || secret } catch (_) { /* usa la legacy */ }
    const admin = createClient(url, secret);

    // ¿quién llama? tiene que ser un admin activo
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: who, error: whoErr } = await admin.auth.getUser(token);
    if (whoErr || !who?.user) return json({ error: "Tenés que iniciar sesión." }, 401);
    const { data: yo } = await admin.from("perfiles").select("rol, activo, nombre, usuario").eq("id", who.user.id).single();
    if (!yo || !yo.activo || yo.rol !== "admin") return json({ error: "Solo un administrador puede hacer esto." }, 403);
    const firma = yo.nombre || yo.usuario;

    const b = await req.json();
    const log = (texto: string) => admin.from("eventos").insert({ envio_id: null, usuario: firma, origen: "usuarios", texto });

    if (b.accion === "crear") {
      const usuario = String(b.usuario || "").trim().toLowerCase().replace(/\s+/g, "");
      const rol = ["admin", "operador", "cliente"].includes(b.rol) ? b.rol : "operador";
      if (rol === "cliente" && !String(b.cliente_nombre || "").trim()) return json({ error: "Para un usuario cliente indicá la empresa tal como figura en Cardinal." }, 400);
      if (!usuario || String(b.password || "").length < 6) return json({ error: "Falta el usuario o la contraseña (mínimo 6)." }, 400);
      // si no tiene mail real, se le arma uno interno (no podrá recuperar por mail)
      const email = String(b.email || "").trim() || `${usuario}@usuarios.local`;
      const { data, error } = await admin.auth.admin.createUser({
        email, password: b.password, email_confirm: true,
        user_metadata: { usuario, nombre: b.nombre || "", rol, tel: b.tel || "" },
      });
      if (error) return json({ error: error.message.includes("already") ? "Ese mail ya está usado." : error.message }, 400);
      await admin.from("perfiles").update({ rol, nombre: b.nombre || "", tel: b.tel || "", usuario, cliente_nombre: rol === "cliente" ? String(b.cliente_nombre).trim() : "" })
        .eq("id", data.user.id);
      await log(`Creó el usuario ${usuario}`);
      return json({ ok: true, id: data.user.id, email });
    }

    if (b.accion === "cambiar_password") {
      if (String(b.password || "").length < 6) return json({ error: "Mínimo 6 caracteres." }, 400);
      const { error } = await admin.auth.admin.updateUserById(b.id, { password: b.password });
      if (error) return json({ error: error.message }, 400);
      const { data: p } = await admin.from("perfiles").update({ pidio_reset: null }).eq("id", b.id).select("usuario").single();
      await log(`Cambió la contraseña de ${p?.usuario || b.id}`);
      return json({ ok: true });
    }

    if (b.accion === "activar") {
      if (b.id === who.user.id) return json({ error: "No podés desactivarte a vos mismo." }, 400);
      const activo = !!b.activo;
      const { error } = await admin.auth.admin.updateUserById(b.id, { ban_duration: activo ? "none" : "876000h" });
      if (error) return json({ error: error.message }, 400);
      const { data: p } = await admin.from("perfiles").update({ activo }).eq("id", b.id).select("usuario").single();
      await log(`${activo ? "Activó" : "Desactivó"} al usuario ${p?.usuario || b.id}`);
      return json({ ok: true });
    }

    if (b.accion === "editar") {
      const cambios: Record<string, unknown> = {};
      for (const k of ["nombre", "tel", "rol", "cliente_nombre"]) if (k in b) cambios[k] = k === "rol" ? (["admin", "operador", "cliente"].includes(b.rol) ? b.rol : "operador") : b[k];
      if (b.id === who.user.id && cambios.rol === "operador") return json({ error: "No podés sacarte el rol de admin a vos mismo." }, 400);
      if (b.email) {
        const { error } = await admin.auth.admin.updateUserById(b.id, { email: b.email, email_confirm: true });
        if (error) return json({ error: error.message }, 400);
        cambios.email = b.email;
      }
      const { data: p, error } = await admin.from("perfiles").update(cambios).eq("id", b.id).select("usuario").single();
      if (error) return json({ error: error.message }, 400);
      await log(`Editó el usuario ${p?.usuario || b.id}`);
      return json({ ok: true });
    }

    return json({ error: "Acción desconocida." }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
