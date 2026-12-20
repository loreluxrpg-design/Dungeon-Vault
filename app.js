import OBR, { buildImage, buildItem } from "https://esm.sh/@owlbear-rodeo/sdk";

const STORAGE_KEY = "dungeon_vault_assets_v1";
const statusEl = document.getElementById("status");
const panelEl = document.getElementById("gm-panel");
const listEl = document.getElementById("asset-list");
const nameInput = document.getElementById("asset-name");
const urlInput = document.getElementById("asset-url");
const layerSelect = document.getElementById("asset-layer");
const dpiInput = document.getElementById("asset-dpi");
const brushCheckbox = document.getElementById("brush-mode");
const exportBtn = document.getElementById("export-json");
const importBtn = document.getElementById("import-btn");
const importFileInput = document.getElementById("import-file");

let assets = loadAssets();

function loadAssets() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveAssets() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(assets));
}

function getMediaDimensions(url) {
  return new Promise((resolve, reject) => {
    const isVideo = /\.(mp4|webm|ogg)(\?|#|$)/i.test(url);
    if (isVideo) {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () =>
        resolve({ width: video.videoWidth || 200, height: video.videoHeight || 200 });
      video.onerror = () => reject(new Error("Falha ao ler dimensões do vídeo."));
      video.src = url;
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () =>
      resolve({ width: img.naturalWidth || 200, height: img.naturalHeight || 200 });
    img.onerror = () => reject(new Error("Falha ao carregar imagem ou GIF."));
    img.src = url;
  });
}

async function placeAssetOnScene(asset, dpiOverride) {
  const dpi = Math.max(1, Number(dpiOverride ?? asset.dpi) || 150);
  const { width, height } = await getMediaDimensions(asset.url);
  const scaleFactor = 150 / dpi;

  const item = buildImage(
    {
      url: asset.url,
      mime: /\.(mp4|webm|ogg)(\?|#|$)/i.test(asset.url) ? "video/mp4" : "image/png",
      width,
      height,
    },
    {
      width: width * scaleFactor,
      height: height * scaleFactor,
    }
  )
    .layer(asset.layer || "PROP")
    .name(asset.name || "Ativo Externo")
    .position({ x: 0, y: 0 })
    .build();

  await OBR.scene.items.addItems([buildItem(item).build()]);
}

function renderList() {
  listEl.innerHTML = "";
  for (const asset of assets) {
    const li = document.createElement("li");
    const info = document.createElement("span");
    info.textContent = `${asset.name} (${asset.layer}, ${asset.dpi} DPI)`;

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "6px";

    const placeBtn = document.createElement("button");
    placeBtn.type = "button";
    placeBtn.textContent = "Colocar";
    placeBtn.addEventListener("click", async () => {
      try {
        await placeAssetOnScene(asset, dpiInput.value);
        statusEl.textContent = `Colocado: ${asset.name}`;
      } catch (err) {
        statusEl.textContent = err.message;
      }
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.textContent = "X";
    delBtn.addEventListener("click", () => {
      assets = assets.filter((item) => item.id !== asset.id);
      saveAssets();
      renderList();
    });

    actions.append(placeBtn, delBtn);
    li.append(info, actions);
    listEl.append(li);
  }
}

document.getElementById("save-asset").addEventListener("click", () => {
  const url = urlInput.value.trim();
  if (!url) return;
  const name = nameInput.value.trim() || "Ativo sem nome";
  const layer = layerSelect.value;
  const dpi = Math.max(1, Number(dpiInput.value) || 150);

  const newAsset = {
    id: crypto.randomUUID(),
    name,
    url,
    layer,
    dpi,
  };

  assets.unshift(newAsset);
  saveAssets();
  renderList();

  if (brushCheckbox.checked) {
    placeAssetOnScene(newAsset, dpi).catch((err) => {
      statusEl.textContent = err.message;
    });
  }

  nameInput.value = "";
  urlInput.value = "";
});

exportBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(assets, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "dungeon-vault-backup.json";
  link.click();
  URL.revokeObjectURL(link.href);
});

importBtn.addEventListener("click", () => importFileInput.click());

importFileInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (Array.isArray(parsed)) {
      assets = parsed;
      saveAssets();
      renderList();
      statusEl.textContent = "Cofre importado com sucesso.";
    }
  } catch {
    statusEl.textContent = "Ficheiro JSON inválido.";
  }
  importFileInput.value = "";
});

OBR.onReady(async () => {
  const role = await OBR.player.getRole();
  if (role !== "GM") {
    statusEl.textContent = "Acesso restrito ao GM.";
    panelEl.style.display = "none";
    return;
  }
  statusEl.textContent = "Modo GM ativo.";
  panelEl.style.display = "block";
  renderList();
});
