// Draws the voices of the pros. YouTube is only contacted once the visitor asks to listen.
import { PRO_PLAYERS, PRO_SOURCES } from "./pro-voices.js";

const STANCES = { for: "Pour", against: "Contre", depends: "Ça dépend" };

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

function player(source, at) {
  const frame = node("iframe", "voice-video");
  frame.src = `https://www.youtube-nocookie.com/embed/${source.video}?${new URLSearchParams({ start: at, autoplay: 1, rel: 0 })}`;
  frame.title = `${PRO_PLAYERS[source.player].name}, ${source.title}`;
  frame.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
  frame.allowFullscreen = true;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  return frame;
}

/** Silences every video, for example when its page or card sheet closes. */
export function stopVoices() {
  for (const video of document.querySelectorAll(".voice-video")) {
    video.closest(".voice").querySelector(".voice-listen").hidden = false;
    video.remove();
  }
}

function externalLink(text, href) {
  const link = node("a", "voice-source", text);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

/** One voice. `about` names the card when the reader cannot guess it. */
function voiceItem(voice, about) {
  const source = PRO_SOURCES[voice.source];
  const { name, alias } = PRO_PLAYERS[source.player];
  const item = node("li", "voice");
  if (voice.stance) item.dataset.stance = voice.stance;
  const head = node("p", "voice-head");
  head.append(node("b", "", name));
  if (about) head.append(` sur ${about}`);
  if (voice.stance) head.append(node("span", "voice-stance", STANCES[voice.stance]));
  item.append(head, node("p", "voice-say", voice.say));

  const foot = node("p", "voice-foot");
  const year = source.date.slice(0, 4);
  if (source.video) {
    const listen = node("button", "voice-listen", `Écouter ${alias} à ${clock(voice.at)}`);
    listen.type = "button";
    listen.addEventListener("click", () => {
      stopVoices(); // One pro speaks at a time.
      listen.hidden = true;
      item.append(player(source, voice.at));
    });
    foot.append(
      listen,
      externalLink(`${source.title}, ${year}`, `https://youtu.be/${source.video}?t=${voice.at}`),
    );
  } else {
    foot.append(externalLink(`Lire l’article : ${source.title}, ${year}`, source.url));
  }
  item.append(foot);
  return item;
}

/** Section listing `entries` ({ voice, about }), the first `limit` of them unfolded. */
export function voicesSection(title, entries, limit = 3) {
  const section = node("section", "voices");
  const list = node("ul");
  section.append(node("h3", "", title), list);
  list.append(...entries.slice(0, limit).map(({ voice, about }) => voiceItem(voice, about)));
  const rest = entries.slice(limit);
  if (rest.length > 0) {
    const more = node(
      "button",
      "btn-quiet",
      rest.length > 1 ? `Voir ${rest.length} autres avis` : "Voir un autre avis",
    );
    more.type = "button";
    more.addEventListener("click", () => {
      const items = rest.map(({ voice, about }) => voiceItem(voice, about));
      list.append(...items);
      more.remove();
      items[0].querySelector("button, a").focus({ preventScroll: true });
    });
    section.append(more);
  }
  section.append(
    node(
      "p",
      "voices-note",
      "Avis résumés en français par la guilde. Ces joueurs ne sont pas associés au site.",
    ),
  );
  return section;
}
