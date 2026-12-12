import nodemailer from "nodemailer";

// Envoi d'e-mails (vérification de l'adresse, mot de passe oublié...). Trois façons, dans cet ordre :
// 1. BREVO_API_KEY : envoi par l'API web de Brevo (HTTPS). C'est celle à utiliser en ligne : l'hébergeur (Railway,
//    hors offre Pro) bloque les connexions SMTP sortantes.
// 2. SMTP_HOST (+ SMTP_PORT, 587 par défaut, SMTP_USER, SMTP_PASS) : envoi SMTP classique (Zoho...).
// 3. Rien (développement) : l'e-mail n'est pas envoyé, son contenu est écrit dans la console du serveur.
// L'expéditrice est MAIL_FROM (« SOREA <contact@sorea-sea.com> »), à défaut SMTP_USER.

interface Email {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

// « SOREA <contact@sorea-sea.com> » → { name: "SOREA", email: "contact@sorea-sea.com" }
function expeditrice(): { name?: string; email: string } | null {
  const brut = (process.env.MAIL_FROM || process.env.SMTP_USER || "").trim().replace(/^"|"$/g, "");
  const m = brut.match(/^(.*?)\s*<\s*([^<>\s]+@[^<>\s]+)\s*>$/);
  if (m) return { ...(m[1] && { name: m[1].replace(/^"|"$/g, "") }), email: m[2] };
  return /^[^\s@]+@[^\s@]+$/.test(brut) ? { email: brut } : null;
}

async function envoyerParBrevo(cle: string, { to, subject, text, html }: Email) {
  const sender = expeditrice();
  if (!sender) throw new Error("MAIL_FROM manquant ou invalide : impossible d'envoyer par Brevo");
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": cle, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender, to: [{ email: to }], subject, textContent: text, ...(html && { htmlContent: html }) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`Brevo a refusé l'envoi (${r.status}) : ${(await r.text()).slice(0, 300)}`);
  // Trace dans les journaux (sans l'adresse) : le numéro permet de retrouver l'e-mail dans Brevo → Logs
  const { messageId } = (await r.json().catch(() => ({}))) as { messageId?: string };
  console.log(`[e-mail] accepté par Brevo : « ${subject} » (${messageId ?? "sans numéro"})`);
}

export async function envoyerEmail(email: Email): Promise<boolean> {
  const cleBrevo = process.env.BREVO_API_KEY?.trim();
  if (cleBrevo) {
    await envoyerParBrevo(cleBrevo, email);
    return true;
  }

  const { to, subject, text, html } = email;
  const host = process.env.SMTP_HOST?.trim();
  // Absent ou encore à la valeur d'exemple « ... » : pas d'envoi
  if (!host || /^\.*$/.test(host)) {
    console.log(`\n[e-mail non envoyé : ni BREVO_API_KEY ni SMTP_HOST]\nÀ : ${to}\nObjet : ${subject}\n${text}\n`);
    return false;
  }
  const port = Number(process.env.SMTP_PORT) || 587;
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  await transport.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    html,
  });
  return true;
}
