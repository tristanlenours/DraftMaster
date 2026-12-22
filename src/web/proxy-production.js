import { sheetPdf } from "./proxy-pdf.js";
const el = (id) => document.getElementById(id);
const fields = {
  marginMm: ["Marge minimale (mm)", 0, 30, 3],
  gapMm: ["Espace (mm)", 0, 12, 0],
  bleedMm: ["Fond perdu (mm)", 0, 5, 0],
  backX: ["Verso horizontal (mm)", -10, 10, 0],
  backY: ["Verso vertical (mm)", -10, 10, 0],
  brightness: ["Luminosité (%)", 50, 160, 100],
  contrast: ["Contraste (%)", 50, 160, 100],
  saturation: ["Saturation (%)", 0, 200, 100],
  sharpness: ["Netteté (%)", 0, 100, 0],
  guideWidthMm: ["Épaisseur des repères de carte (mm)", 0.1, 1, 0.2],
};
const controls = {
  pageFormat: "opt-page-format",
  paperWidthMm: "paper-width",
  paperHeightMm: "paper-height",
  exportScale: "export-dpi-select",
  duplex: "opt-duplex",
  includeBackFaces: "opt-back-faces",
  cropMarks: "opt-crop-marks",
  cardBack: "opt-card-back",
  cardGuides: "opt-card-guides",
  guideColor: "opt-guide-color",
  losslessPdf: "opt-lossless-pdf",
  frEngine: "fr-engine-select",
  renderMode: "render-mode-select",
};
export function settings(s) {
  return Object.fromEntries(
    [...Object.keys(fields), ...Object.keys(controls)].map((k) => [k, s[k]]),
  );
}
export function restore(s, profile) {
  for (const [k, id] of Object.entries(controls)) {
    const node = el("proxy-" + id),
      v = profile[k];
    if (node.type === "checkbox") {
      if (typeof v === "boolean") s[k] = node.checked = v;
    } else if (node.tagName === "SELECT") {
      if ([...node.options].some((o) => o.value === String(v))) {
        node.value = String(v);
        s[k] = k === "exportScale" ? Number(v) : String(v);
      }
    } else if (node.type === "color") {
      if (/^#[0-9a-f]{6}$/iu.test(v)) s[k] = node.value = v;
    } else if (Number.isInteger(v) && v >= Number(node.min) && v <= Number(node.max)) {
      s[k] = v;
      node.value = v;
    }
  }
  for (const [k, [, min, max]] of Object.entries(fields)) {
    const v = profile[k];
    if (Number.isFinite(v) && v >= min && v <= max) s[k] = v;
    el("print-" + k).value = s[k];
  }
  el("proxy-opt-gap").checked = s.gapMm === 2;
  el("proxy-opt-gap").indeterminate = s.gapMm !== 0 && s.gapMm !== 2;
  const bleed = el("proxy-opt-bleed");
  bleed.querySelector("[data-custom]")?.remove();
  if (![0, 1, 2].includes(s.bleedMm)) {
    const opt = new Option(s.bleedMm + " mm", String(s.bleedMm));
    opt.dataset.custom = "1";
    bleed.add(opt);
  }
  el("proxy-btn-print-sheets").textContent =
    "Planches " + el("proxy-opt-page-format").selectedOptions[0].textContent + " (PDF)";
  el("proxy-opt-bleed").value = String(s.bleedMm);
  el("proxy-paper-dimensions").hidden = s.pageFormat !== "custom";
  syncCardBack(s);
}
/** The back only matters on duplex sheets, and the file only for the member's own back. */
export function syncCardBack(s) {
  el("proxy-card-back-group").hidden = !s.duplex;
  el("proxy-card-back-choose").hidden = s.cardBack !== "custom";
}
export function production(s, redraw, notify) {
  for (const [key, [title, min, max, defaultValue]] of Object.entries(fields)) {
    const label = document.createElement("label");
    label.textContent = title;
    const input = document.createElement("input");
    Object.assign(input, {
      id: "print-" + key,
      type: "number",
      min,
      max,
      step: key.endsWith("Mm") || key.startsWith("back") ? 0.1 : 1,
      value: defaultValue,
    });
    s[key] = defaultValue;
    input.onchange = () => {
      if (!input.value || !input.checkValidity()) {
        input.value = s[key];
        return;
      }
      restore(s, { [key]: input.valueAsNumber });
      redraw();
    };
    label.append(input);
    el("print-fields").append(label);
  }
  el("print-max").onclick = () => {
    restore(s, { exportScale: 4 });
    redraw();
    notify("1200 ppp pour les compositions. Les scans bruts conservent leurs pixels natifs.");
  };
  el("print-light").onclick = () => {
    restore(s, { brightness: 112, contrast: 104 });
    redraw();
  };
  const key = () => "dm-printer:" + el("printer-name").value.trim();
  el("print-save-profile").onclick = () => {
    try {
      localStorage.setItem(key(), JSON.stringify(settings(s)));
      notify("Profil enregistré sur cet appareil.");
    } catch {
      notify("Stockage indisponible.", "error");
    }
  };
  el("print-load-profile").onclick = () => {
    try {
      const profile = JSON.parse(localStorage.getItem(key()));
      if (!profile) throw Error();
      restore(s, profile);
      redraw();
      notify("Profil chargé.");
    } catch {
      notify("Profil introuvable.", "error");
    }
  };
}
export function adjustSheets(container, layout, pages, s, notify, guide) {
  const sheets = [...container.children],
    dx = el("print-dx"),
    dy = el("print-dy");
  let active;
  dx.disabled = dy.disabled = true;
  const offsets = s.offsets;
  const valid = () =>
    sheets.every((sheet) => {
      const boxes = [...sheet.querySelectorAll(".proxy-a4-cell")].map((c) => [
        parseFloat(c.style.left),
        parseFloat(c.style.top),
      ]);
      return boxes.every(
        ([x, y], i) =>
          x >= 0 &&
          y >= 0 &&
          x + layout.cellWidthMm <= layout.page.widthMm + 0.001 &&
          y + layout.cellHeightMm <= layout.page.heightMm + 0.001 &&
          !boxes
            .slice(0, i)
            .some(
              ([a, b]) =>
                Math.abs(a - x) < layout.cellWidthMm - 0.001 &&
                Math.abs(b - y) < layout.cellHeightMm - 0.001,
            ),
      );
    });
  const check = () => {
    const ok = valid();
    el("print-pdf").disabled = el("proxy-btn-trigger-print").disabled = !ok;
    el("print-warning").textContent = ok
      ? Object.keys(offsets).length
        ? "Décalage manuel · repères de grille fixes."
        : ""
      : "Chevauchement ou carte hors page. Ajustez les décalages.";
  };
  sheets.forEach((sheet, i) => {
    const back = pages[i].side === "back";
    if (back)
      for (const line of sheet.querySelectorAll("line"))
        for (const attr of ["x1", "x2", "y1", "y2"])
          line.setAttribute(
            attr,
            Number(line.getAttribute(attr)) + (attr.startsWith("x") ? s.backX : s.backY),
          );
    for (const cell of sheet.querySelectorAll(".proxy-a4-cell")) {
      const index = Number(cell.dataset.index),
        slot = pages[i].cells[index],
        base = layout.cells[index],
        key = slot.id;
      if (
        key.startsWith("custom-") &&
        key.endsWith("-front") &&
        !offsets[key] &&
        offsets[key.slice(0, -6)]
      )
        offsets[key] = offsets[key.slice(0, -6)];
      const move = () => {
        const [x, y] = offsets[key] || [0, 0];
        cell.style.left = base.xMm + x + (back ? s.backX : 0) + "mm";
        cell.style.top = base.yMm + y + (back ? s.backY : 0) + "mm";
      };
      move();
      cell.tabIndex = 0;
      cell.setAttribute("role", "button");
      cell.setAttribute("aria-label", "Déplacer " + slot.label + (back ? " verso" : " recto"));
      cell.setAttribute("aria-pressed", "false");
      cell.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          cell.click();
        }
      };
      cell.onclick = () => {
        active?.classList.remove("adjusting");
        active?.setAttribute("aria-pressed", "false");
        cell.setAttribute("aria-pressed", "true");
        active = cell;
        cell.classList.add("adjusting");
        dx.disabled = dy.disabled = false;
        [dx.value, dy.value] = offsets[key] || [0, 0];
        dx.oninput = dy.oninput = () => {
          if (![dx, dy].every((n) => n.value && n.checkValidity())) return;
          offsets[key] = [dx.valueAsNumber, dy.valueAsNumber];
          move();
          check();
        };
      };
    }
  });
  check();
  const button = el("print-pdf");
  button.onclick = async () => {
    button.disabled = true;
    button.textContent = "Création du PDF…";
    try {
      const blob = await sheetPdf(sheets, layout, { lossless: s.losslessPdf, guide });
      const link = document.createElement("a");
      link.download = "DraftMaster-" + layout.page.id + ".pdf";
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch {
      notify("PDF impossible · vérifiez les images et la mémoire disponible.", "error");
    } finally {
      button.textContent = "Télécharger le PDF";
      check();
    }
  };
}
