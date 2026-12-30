/** Pages served instead of the site while it is locked. They depend on no other file. */
const STYLE = `    :root {
      --bg-primary: #0a0d14;
      --bg-card: #131926;
      --border-color: #242f45;
      --accent-gold: #d4af37;
      --accent-glow: rgba(212, 175, 55, 0.2);
      --text-main: #f0f4f8;
      --text-muted: #8c9cb0;
      --danger: #ef4444;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body {
      background: radial-gradient(circle at 50% 25%, #162035 0%, var(--bg-primary) 80%);
      color: var(--text-main);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
    }
    .gate-card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: 16px;
      max-width: 420px;
      width: 100%;
      padding: 2.5rem 2rem;
      box-shadow: 0 20px 45px rgba(0, 0, 0, 0.6), 0 0 35px var(--accent-glow);
      text-align: center;
    }
    .gate-icon {
      font-size: 3rem;
      margin-bottom: 0.75rem;
      display: inline-block;
      filter: drop-shadow(0 0 10px var(--accent-gold));
    }
    .magic-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      background: rgba(212, 175, 55, 0.12);
      color: var(--accent-gold);
      border: 1px solid rgba(212, 175, 55, 0.3);
      padding: 0.25rem 0.75rem;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      margin-bottom: 1.25rem;
    }
    h1 {
      font-size: 1.5rem;
      font-weight: 700;
      color: #fff;
      margin-bottom: 0.5rem;
      letter-spacing: -0.02em;
    }
    .tagline {
      color: var(--text-muted);
      font-size: 0.9rem;
      margin-bottom: 1.75rem;
      line-height: 1.45;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      text-align: left;
    }
    label {
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    input {
      width: 100%;
      padding: 0.85rem 1rem;
      background: #090c12;
      border: 1px solid var(--border-color);
      border-radius: 10px;
      color: #fff;
      font-size: 1rem;
      outline: none;
      transition: border-color 0.2s, box-shadow 0.2s;
    }
    input:focus {
      border-color: var(--accent-gold);
      box-shadow: 0 0 0 3px rgba(212, 175, 55, 0.2);
    }
    button[type="submit"] {
      background: linear-gradient(135deg, #d4af37, #b88e14);
      color: #0b0e14;
      font-weight: 700;
      font-size: 0.95rem;
      border: none;
      border-radius: 10px;
      padding: 0.85rem;
      cursor: pointer;
      transition: transform 0.1s, filter 0.2s;
      margin-top: 0.25rem;
    }
    button[type="submit"]:hover {
      filter: brightness(1.1);
    }
    button[type="submit"]:active {
      transform: scale(0.98);
    }
    .error-box {
      display: none;
      color: var(--danger);
      background: rgba(239, 68, 68, 0.12);
      border: 1px solid rgba(239, 68, 68, 0.3);
      padding: 0.75rem;
      border-radius: 8px;
      font-size: 0.85rem;
      text-align: center;
    }
    .footer-note {
      margin-top: 1.75rem;
      font-size: 0.75rem;
      color: #52627a;
    }
    .link-button {
      background: none;
      border: 0;
      color: inherit;
      font-size: 0.9rem;
      text-decoration: underline;
      padding: 0.5rem;
      cursor: pointer;
    }
    .sent-box {
      display: none;
      background: rgba(212, 175, 55, 0.12);
      border: 1px solid rgba(212, 175, 55, 0.3);
      padding: 0.75rem;
      border-radius: 8px;
      font-size: 0.9rem;
    }
`;

/** The password shared by the guild, only while accounts are not required. */
export function getGatekeeperHtml() {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>DraftMaster — Accès Réservé</title>
  <style>
${STYLE}  </style>
</head>
<body>
  <div class="gate-card">
    <div class="gate-icon">⚔️</div>
    <div><span class="magic-badge">✨ Cube des 8 Magiciens</span></div>
    <h1>Accès Réservé</h1>
    <p class="tagline">Ce cube et ses drafts sont réservés aux membres de la guilde. Veuillez saisir votre clé d'accès.</p>

    <form id="gate-form" method="POST" action="/api/auth/login">
      <label for="password">Mot de passe de guilde</label>
      <input type="password" id="password" name="password" required autofocus placeholder="••••••••••••" autocomplete="current-password" />
      <button type="submit" id="btn-unlock">Déverrouiller le Cube 🔓</button>
      <div class="error-box" id="error-msg"></div>
    </form>

    <p class="footer-note">DraftMaster &bull; Privé & Sécurisé</p>
  </div>

  <script>
    const form = document.getElementById("gate-form");
    const pwdInput = document.getElementById("password");
    const errorMsg = document.getElementById("error-msg");
    const btn = document.getElementById("btn-unlock");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errorMsg.style.display = "none";
      btn.disabled = true;
      btn.textContent = "Vérification...";

      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: pwdInput.value })
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          window.location.reload();
        } else {
          errorMsg.textContent = data.error || "Mot de passe de guilde incorrect.";
          errorMsg.style.display = "block";
          btn.disabled = false;
          btn.textContent = "Déverrouiller le Cube 🔓";
          pwdInput.select();
        }
      } catch (err) {
        errorMsg.textContent = "Erreur de communication avec le serveur.";
        errorMsg.style.display = "block";
        btn.disabled = false;
        btn.textContent = "Déverrouiller le Cube 🔓";
      }
    });
  </script>
</body>
</html>`;
}

/**
 * The player's own account. `step` is "email" until they sign in, then
 * "name" until they choose the name shown at the tables.
 */
export function getAccountHtml(step) {
  const naming = step === "name";
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>DraftMaster — ${naming ? "Votre nom de joueur" : "Connexion"}</title>
  <style>
${STYLE}  </style>
</head>
<body>
  <main class="gate-card">
    <div class="gate-icon" aria-hidden="true">⚔️</div>
    <div><span class="magic-badge">✨ Cube des 8 Magiciens</span></div>
    <h1>${naming ? "Votre nom de joueur" : "Connexion"}</h1>
    <p class="tagline">${
      naming
        ? "Il s’affiche aux tables de draft, dans les tournois et dans le palmarès."
        : "Il sert à drafter à plusieurs, à garder vos résultats et à connecter Lumen. Pas encore de compte ? Demandez-le à l’hôte."
    }</p>
    <form id="account-form">
      ${
        naming
          ? `<label for="account-field">Nom</label>
      <input type="text" id="account-field" required maxlength="40" autofocus autocomplete="nickname" />
      <button type="submit">Entrer</button>`
          : `<label for="account-field">Adresse e-mail</label>
      <input type="email" id="account-field" required autofocus autocomplete="username" />
      <label for="account-password">Mot de passe</label>
      <input type="password" id="account-password" required autocomplete="current-password" />
      <button type="submit">Se connecter</button>
      <button type="button" class="link-button" id="account-link">Recevoir un lien par e-mail</button>`
      }
      <p class="error-box" id="account-error" role="alert"></p>
      <p class="sent-box" id="account-sent" role="status"></p>
    </form>
  </main>
  <script>
    const naming = ${String(naming)};
    const form = document.getElementById("account-form");
    const field = document.getElementById("account-field");
    const password = document.getElementById("account-password");
    const buttons = form.querySelectorAll("button");
    const enable = (enabled) => { for (const button of buttons) button.disabled = !enabled; };
    const errorBox = document.getElementById("account-error");
    const sentBox = document.getElementById("account-sent");
    const say = (box, text) => { box.textContent = text; box.style.display = text ? "block" : "none"; };

    async function send(path, body) {
      let response;
      try {
        response = await fetch("/api/lumen/site" + path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } catch {
        throw new Error("Connexion impossible. Vérifiez votre réseau.");
      }
      const answer = await response.json().catch(() => null);
      if (!response.ok || !answer?.ok)
        throw new Error(answer?.error ?? "Service indisponible. Réessayez dans un instant.");
    }
    async function attempt(action) {
      enable(false);
      say(errorBox, "");
      say(sentBox, "");
      try {
        await action();
      } catch (error) {
        say(errorBox, error.message);
      }
      enable(true);
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void attempt(async () => {
        if (naming) {
          await send("/profile", { displayName: field.value });
          location.reload();
          return;
        }
        await send("/session", { email: field.value, password: password.value });
        location.reload();
      });
    });
    document.getElementById("account-link")?.addEventListener("click", () => {
      if (!field.reportValidity()) return;
      void attempt(async () => {
        await send("/email", { email: field.value });
        say(sentBox, "Si ce compte existe, un lien vient de partir. Rien reçu ? Demandez un nouveau mot de passe à l’hôte.");
      });
    });

    // Back from the e-mail: the proof leaves the address bar before it is used.
    const proof = new URLSearchParams(location.hash.slice(1));
    if (!naming && (proof.has("access_token") || proof.has("error") || proof.has("error_code"))) {
      history.replaceState(null, "", location.pathname + location.search);
      if (proof.has("access_token"))
        void attempt(async () => {
          await send("/session", { accessToken: proof.get("access_token") });
          location.reload();
        });
      else say(errorBox, "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.");
    }
  </script>
</body>
</html>`;
}
