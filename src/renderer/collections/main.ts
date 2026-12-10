import {
  allTags, filterItems, formatTime, normalizeTags,
  type CollectionItem, type CollectionLabels, type CollectionsApi,
} from '../../shared/aiCollections';
import { renderMarkdown } from '../teammate/markdown';

declare global {
  interface Window {
    collectionsApi: CollectionsApi;
  }
}

const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
};

const searchInput = el<HTMLInputElement>('search');
const tagFilters = el('tagFilters');
const statusNote = el('statusNote');
const exportBtn = el<HTMLButtonElement>('exportBtn');
const listPane = el('listPane');
const detailPane = el('detailPane');

let labels: CollectionLabels;
let items: CollectionItem[] = [];
let activeTag: string | null = null;
let query = '';
let selectedId: string | null = null;
const checked = new Set<string>();
const imageCache = new Map<string, string | null>();
let confirmDeleteId: string | null = null;

async function ensureImage(id: string): Promise<string | null> {
  if (imageCache.has(id)) return imageCache.get(id) ?? null;
  const data = await window.collectionsApi.image(id);
  imageCache.set(id, data);
  return data;
}

function showStatus(text: string, error = false): void {
  statusNote.hidden = !text;
  statusNote.textContent = text;
  statusNote.className = error ? 'error' : '';
}

function visibleItems(): CollectionItem[] {
  return filterItems(items, query, activeTag);
}

function updateExportButton(visible: readonly CollectionItem[]): void {
  const count = [...checked].filter((id) => items.some((it) => it.id === id)).length;
  exportBtn.disabled = visible.length === 0 && count === 0;
  exportBtn.textContent = count > 0 ? labels.exportSelected.replace('{n}', String(count)) : labels.export;
}

function renderTagFilters(): void {
  tagFilters.replaceChildren();
  const makePill = (label: string, tag: string | null) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `pill${activeTag === tag ? ' active' : ''}`;
    b.textContent = label;
    b.addEventListener('click', () => {
      activeTag = tag;
      renderAll();
    });
    return b;
  };
  tagFilters.append(makePill(labels.allTags, null));
  for (const t of allTags(items)) tagFilters.append(makePill(`#${t}`, t));
}

function renderList(visible: readonly CollectionItem[]): void {
  listPane.replaceChildren();
  if (visible.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const strong = document.createElement('strong');
    strong.textContent = items.length === 0 ? labels.emptyTitle : labels.noMatch;
    empty.append(strong);
    if (items.length === 0) {
      const p = document.createElement('span');
      p.textContent = labels.emptyHint;
      empty.append(p);
    }
    listPane.append(empty);
    return;
  }

  for (const it of visible) {
    const row = document.createElement('div');
    row.className = `cardRow${selectedId === it.id ? ' selected' : ''}`;
    row.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      selectedId = it.id;
      confirmDeleteId = null;
      renderAll();
    });

    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = checked.has(it.id);
    box.addEventListener('change', () => {
      if (box.checked) checked.add(it.id);
      else checked.delete(it.id);
      updateExportButton(visibleItems());
    });

    const img = document.createElement('img');
    img.className = 'thumb';
    img.alt = '';
    void ensureImage(it.id).then((src) => { if (src) img.src = src; });

    const info = document.createElement('div');
    info.className = 'rowInfo';
    const title = document.createElement('div');
    title.className = 'rowTitle';
    title.textContent = it.title;
    const meta = document.createElement('div');
    meta.className = 'rowMeta';
    meta.textContent = [labels.signalNames[it.signalId], it.sourceWindow, formatTime(it.createdAt)].filter(Boolean).join(' · ');
    info.append(title, meta);

    if (it.tags.length > 0) {
      const tagsRow = document.createElement('div');
      tagsRow.className = 'rowTags';
      for (const tg of it.tags) {
        const chip = document.createElement('span');
        chip.className = 'tagChip';
        chip.textContent = `#${tg}`;
        tagsRow.append(chip);
      }
      info.append(tagsRow);
    }

    row.append(box, img, info);
    listPane.append(row);
  }
}

function makeCopyBtn(text: string, label: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn';
  b.textContent = label;
  b.addEventListener('click', () => {
    window.collectionsApi.copy(text);
    b.textContent = labels.copied;
    window.setTimeout(() => { b.textContent = label; }, 1200);
  });
  return b;
}

function renderDetail(visible: readonly CollectionItem[]): void {
  detailPane.replaceChildren();
  const it = visible.find((x) => x.id === selectedId) ?? visible[0];
  if (!it) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    const span = document.createElement('span');
    span.textContent = items.length === 0 ? labels.emptyHint : labels.pickOne;
    empty.append(span);
    detailPane.append(empty);
    return;
  }
  selectedId = it.id;

  const head = document.createElement('div');
  head.className = 'detailHead';
  const headLeft = document.createElement('div');
  const h2 = document.createElement('h2');
  h2.className = 'detailTitle';
  h2.textContent = it.title;
  const meta = document.createElement('div');
  meta.className = 'detailMeta';
  meta.textContent = [
    `${labels.function}: ${labels.signalNames[it.signalId]}`,
    it.sourceWindow ? `${labels.source}: ${it.sourceWindow}` : '',
    `${labels.savedAt}: ${formatTime(it.createdAt)}`,
  ].filter(Boolean).join(' · ');
  headLeft.append(h2, meta);

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'btn danger';
  const confirming = confirmDeleteId === it.id;
  delBtn.textContent = confirming ? labels.confirmDelete : labels.delete;
  delBtn.addEventListener('click', () => {
    if (confirmDeleteId !== it.id) {
      confirmDeleteId = it.id;
      delBtn.textContent = labels.confirmDelete;
      return;
    }
    confirmDeleteId = null;
    checked.delete(it.id);
    imageCache.delete(it.id);
    void window.collectionsApi.remove(it.id).then(refresh);
  });
  head.append(headLeft, delBtn);
  detailPane.append(head);

  const img = document.createElement('img');
  img.className = 'detailImg';
  img.alt = '';
  void ensureImage(it.id).then((src) => {
    if (src) img.src = src;
    else img.hidden = true;
  });
  detailPane.append(img);

  const tagSec = document.createElement('section');
  tagSec.className = 'sec';
  const tagHead = document.createElement('div');
  tagHead.className = 'secHead';
  const tagLbl = document.createElement('span');
  tagLbl.className = 'secLabel';
  tagLbl.textContent = labels.tags;
  tagHead.append(tagLbl);
  const tagBar = document.createElement('div');
  tagBar.className = 'tagBar';
  const tagInput = document.createElement('input');
  tagInput.className = 'tagInput';
  tagInput.placeholder = labels.tagsPlaceholder;
  tagInput.value = it.tags.join(', ');
  const commitTags = () => {
    const next = normalizeTags(tagInput.value);
    if (JSON.stringify(next) === JSON.stringify(it.tags)) return;
    void window.collectionsApi.setTags(it.id, next).then(refresh);
  };
  tagInput.addEventListener('blur', commitTags);
  tagInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') commitTags(); });
  tagBar.append(tagInput);
  tagSec.append(tagHead, tagBar);
  detailPane.append(tagSec);

  const ocrSec = document.createElement('section');
  ocrSec.className = 'sec';
  const ocrHead = document.createElement('div');
  ocrHead.className = 'secHead';
  const ocrLbl = document.createElement('span');
  ocrLbl.className = 'secLabel';
  ocrLbl.textContent = labels.ocrText;
  ocrHead.append(ocrLbl);
  if (it.ocrText.trim()) ocrHead.append(makeCopyBtn(it.ocrText, labels.copyOcr));
  const ocrBody = document.createElement('p');
  ocrBody.className = 'ocrBox';
  ocrBody.textContent = it.ocrText.trim() || labels.noOcrText;
  ocrSec.append(ocrHead, ocrBody);
  detailPane.append(ocrSec);

  if (it.aiText.trim()) {
    const aiSec = document.createElement('section');
    aiSec.className = 'sec';
    const aiHead = document.createElement('div');
    aiHead.className = 'secHead';
    const aiLbl = document.createElement('span');
    aiLbl.className = 'secLabel';
    aiLbl.textContent = labels.aiResult;
    aiHead.append(aiLbl, makeCopyBtn(it.aiText, labels.copyAi));
    const aiBody = document.createElement('div');
    aiBody.className = 'md';
    aiBody.innerHTML = renderMarkdown(it.aiText); // sanitized: no images, scripts or hrefs
    aiSec.append(aiHead, aiBody);
    detailPane.append(aiSec);
  }
}

function renderAll(): void {
  const visible = visibleItems();
  if (selectedId && !visible.some((x) => x.id === selectedId)) selectedId = visible[0]?.id ?? null;
  renderTagFilters();
  updateExportButton(visible);
  renderList(visible);
  renderDetail(visible);
}

async function refresh(): Promise<void> {
  items = await window.collectionsApi.list();
  if (activeTag && !allTags(items).includes(activeTag)) activeTag = null;
  renderAll();
}

searchInput.addEventListener('input', () => {
  query = searchInput.value;
  renderAll();
});

exportBtn.addEventListener('click', () => {
  const visible = visibleItems();
  const ids = checked.size > 0
    ? [...checked].filter((id) => items.some((it) => it.id === id))
    : visible.map((it) => it.id);
  if (ids.length === 0) return;
  exportBtn.disabled = true;
  void window.collectionsApi.exportItems(ids).then((res) => {
    updateExportButton(visibleItems());
    if (res.ok) showStatus(labels.exportDone.replace('{n}', String(res.count)));
    else if (!res.cancelled && res.message) showStatus(`${labels.exportFailed} ${res.message}`, true);
  });
});

async function init(): Promise<void> {
  labels = await window.collectionsApi.getLabels();
  document.title = labels.title;
  searchInput.placeholder = labels.searchPlaceholder;
  window.collectionsApi.onChanged(() => { void refresh(); });
  await refresh();
}

void init();
