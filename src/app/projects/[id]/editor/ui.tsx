'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CSSProperties,
  KeyboardEvent,
  PointerEvent as ReactPointerEvent
} from 'react';
import type {
  Deck,
  DeckElement,
  ImageElement,
  ShapeElement,
  Slide,
  TextElement
} from '@/lib/deck/schema';
import {
  addSlideAfter,
  deleteElement,
  deleteSlide,
  duplicateElement,
  duplicateSlide,
  moveSlideById,
  replaceElementWithImage,
  updateElementFrame,
  updateImageElement,
  updateShapeElementStyle,
  updateSlideTitle,
  updateTextElement,
  updateTextElementStyle
} from '@/lib/editor/deck-edit';
import {
  clearFailedDraft,
  persistFailedDraft
} from '@/lib/editor/failed-draft';
import { SLIDE_HEIGHT_IN, SLIDE_WIDTH_IN } from '@/lib/deck/schema';

type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'failed' | 'conflict';
const MAX_HISTORY = 30;

export function EditorClient({
  projectId,
  deckId
}: {
  projectId: string;
  deckId?: string;
}) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [activeSlideId, setActiveSlideId] = useState<string | null>(null);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [status, setStatus] = useState('加载 Deck 中');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState('');
  const [sessionUserId, setSessionUserId] = useState('anonymous');
  const [isExporting, setIsExporting] = useState(false);
  const [undoStack, setUndoStack] = useState<Deck[]>([]);
  const [redoStack, setRedoStack] = useState<Deck[]>([]);
  const lastSavedSnapshotRef = useRef('');

  useEffect(() => {
    void loadDeck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, deckId]);

  useEffect(() => {
    void fetch('/api/auth/session')
      .then((response) => response.json())
      .then((session) => {
        if (session?.user?.id) {
          setSessionUserId(session.user.id);
        }
      })
      .catch(() => undefined);
  }, []);

  const activeSlide = useMemo(
    () => deck?.slides.find((slide) => slide.id === activeSlideId) ?? deck?.slides[0],
    [deck, activeSlideId]
  );
  const selectedTextElement = activeSlide?.elements.find(
    (element): element is TextElement =>
      element.type === 'text' && element.id === selectedElementId
  );
  const selectedElement = activeSlide?.elements.find(
    (element) => element.id === selectedElementId
  );

  const saveStatusText = useMemo(() => {
    if (saveState === 'dirty') {
      return '未保存，自动保存等待中';
    }
    if (saveState === 'saving') {
      return '自动保存中';
    }
    if (saveState === 'saved') {
      return '已保存';
    }
    if (saveState === 'failed') {
      return saveError || '自动保存失败';
    }
    if (saveState === 'conflict') {
      return saveError || '版本冲突，请刷新后重试';
    }

    return status;
  }, [saveError, saveState, status]);

  async function loadDeck() {
    let targetDeckId = deckId;

    if (!targetDeckId) {
      const projectResponse = await fetch(`/api/projects/${projectId}`);
      const projectPayload = await projectResponse.json();
      targetDeckId = projectPayload.project?.currentDeckId;
    }

    if (!targetDeckId) {
      setStatus('项目还没有 Deck');
      return;
    }

    const deckResponse = await fetch(`/api/decks/${targetDeckId}`);
    const deckPayload = await deckResponse.json();

    if (!deckResponse.ok) {
      setStatus(deckPayload.error?.message ?? 'Deck 加载失败');
      setSaveState('failed');
      setSaveError(deckPayload.error?.message ?? 'Deck 加载失败');
      return;
    }

    setDeck(deckPayload.deck);
    lastSavedSnapshotRef.current = createDeckSnapshot(deckPayload.deck);
    setActiveSlideId(deckPayload.deck.slides[0]?.id ?? null);
    setSelectedElementId(
      deckPayload.deck.slides[0]?.elements.find((element: DeckElement) => element.type === 'text')
        ?.id ?? null
    );
    setSaveState('saved');
    setSaveError('');
    setStatus('已加载');
    setUndoStack([]);
    setRedoStack([]);
  }

  function setDirtyDeck(
    nextDeck: Deck,
    message = '未保存',
    options: { recordHistory?: boolean } = {}
  ) {
    if (options.recordHistory !== false) {
      pushUndoSnapshot(deck);
    }

    setDeck(nextDeck);
    if (saveState === 'conflict') {
      const conflictMessage = saveError || '版本冲突，请刷新后重试';
      setStatus(conflictMessage);
      setSaveError(conflictMessage);
      return;
    }

    setSaveState('dirty');
    setSaveError('');
    setStatus(message);
  }

  function pushUndoSnapshot(snapshot: Deck | null) {
    if (!snapshot) {
      return;
    }

    setUndoStack((stack) => [...stack.slice(-(MAX_HISTORY - 1)), snapshot]);
    setRedoStack([]);
  }

  function restoreSelection(nextDeck: Deck, preferredSlideId?: string | null, preferredElementId?: string | null) {
    const nextSlide =
      nextDeck.slides.find((slide) => slide.id === preferredSlideId) ?? nextDeck.slides[0] ?? null;
    const nextElement =
      nextSlide?.elements.find((element) => element.id === preferredElementId) ??
      nextSlide?.elements.find((element) => element.type === 'text') ??
      nextSlide?.elements[0] ??
      null;

    setActiveSlideId(nextSlide?.id ?? null);
    setSelectedElementId(nextElement?.id ?? null);
  }

  function applyHistoryDeck(nextDeck: Deck, message: string) {
    setDeck(nextDeck);
    restoreSelection(nextDeck, activeSlideId, selectedElementId);

    if (createDeckSnapshot(nextDeck) === lastSavedSnapshotRef.current) {
      setSaveState('saved');
      setSaveError('');
      setStatus('已保存');
      return;
    }

    setSaveState('dirty');
    setSaveError('');
    setStatus(message);
  }

  function undoEdit() {
    if (!deck || undoStack.length === 0) {
      return;
    }

    const previousDeck = undoStack[undoStack.length - 1];

    setUndoStack((stack) => stack.slice(0, -1));
    setRedoStack((stack) => [...stack.slice(-(MAX_HISTORY - 1)), deck]);
    applyHistoryDeck(previousDeck, '已撤销，未保存');
  }

  function redoEdit() {
    if (!deck || redoStack.length === 0) {
      return;
    }

    const nextDeck = redoStack[redoStack.length - 1];

    setRedoStack((stack) => stack.slice(0, -1));
    setUndoStack((stack) => [...stack.slice(-(MAX_HISTORY - 1)), deck]);
    applyHistoryDeck(nextDeck, '已重做，未保存');
  }

  function beginInlineTextEdit() {
    pushUndoSnapshot(deck);
  }

  function updateInlineTextElement(slideId: string, elementId: string, text: string) {
    setDeck((currentDeck) =>
      currentDeck ? updateTextElement(currentDeck, slideId, elementId, text) : currentDeck
    );
    setSaveState('dirty');
    setSaveError('');
    setStatus('未保存');
  }

  function updateActiveSlideTitle(title: string) {
    if (!deck || !activeSlide) {
      return;
    }

    setDirtyDeck(updateSlideTitle(deck, activeSlide.id, title));
  }

  function updateSelectedFrame(patch: Parameters<typeof updateElementFrame>[3]) {
    if (!deck || !activeSlide || !selectedElement) {
      return;
    }

    setDirtyDeck(updateElementFrame(deck, activeSlide.id, selectedElement.id, patch));
  }

  function updateSelectedTextStyle(patch: Parameters<typeof updateTextElementStyle>[3]) {
    if (!deck || !activeSlide || !selectedTextElement) {
      return;
    }

    setDirtyDeck(updateTextElementStyle(deck, activeSlide.id, selectedTextElement.id, patch));
  }

  function updateSelectedShapeStyle(
    shapeElement: ShapeElement,
    patch: Parameters<typeof updateShapeElementStyle>[3]
  ) {
    if (!deck || !activeSlide) {
      return;
    }

    setDirtyDeck(updateShapeElementStyle(deck, activeSlide.id, shapeElement.id, patch));
  }

  function updateSelectedImage(
    imageElement: ImageElement,
    patch: Parameters<typeof updateImageElement>[3]
  ) {
    if (!deck || !activeSlide) {
      return;
    }

    setDirtyDeck(updateImageElement(deck, activeSlide.id, imageElement.id, patch));
  }

  async function replaceSelectedWithUploadedImage(file: File) {
    if (!deck || !activeSlide || !selectedElement) {
      return;
    }

    setStatus('正在上传图片');
    const formData = new FormData();
    formData.set('projectId', projectId);
    formData.set('type', 'IMAGE');
    formData.set('file', file);

    const [uploadResponse, dataUrl] = await Promise.all([
      fetch('/api/assets/upload', {
        method: 'POST',
        body: formData
      }),
      readFileAsDataUrl(file)
    ]);
    const uploadPayload = await uploadResponse.json();

    if (!uploadResponse.ok) {
      setStatus(uploadPayload.error?.message ?? '图片上传失败');
      return;
    }

    setDirtyDeck(
      replaceElementWithImage(deck, activeSlide.id, selectedElement.id, {
        assetId: uploadPayload.asset.id,
        src: dataUrl,
        alt: uploadPayload.asset.fileName,
        fit: 'cover'
      }),
      '图片已替换，未保存'
    );
    setSelectedElementId(selectedElement.id);
  }

  function duplicateSelectedElement() {
    if (!deck || !activeSlide || !selectedElement) {
      return;
    }

    const result = duplicateElement(deck, activeSlide.id, selectedElement.id);
    setDirtyDeck(result.deck);
    setSelectedElementId(result.elementId);
  }

  function deleteSelectedElement() {
    if (!deck || !activeSlide || !selectedElement) {
      return;
    }

    const updated = deleteElement(deck, activeSlide.id, selectedElement.id);
    const nextSelected =
      updated.slides
        .find((slide) => slide.id === activeSlide.id)
        ?.elements.find((element) => element.type === 'text')?.id ?? null;

    setDirtyDeck(updated);
    setSelectedElementId(nextSelected);
  }

  function moveSlide(slideId: string, direction: 'up' | 'down') {
    if (!deck) {
      return;
    }

    setDirtyDeck(moveSlideById(deck, slideId, direction));
    setActiveSlideId(slideId);
  }

  function addSlide() {
    if (!deck) {
      return;
    }

    const result = addSlideAfter(deck, activeSlide?.id);
    setDirtyDeck(result.deck, '已新增页面，未保存');
    restoreSelection(result.deck, result.slideId);
  }

  function duplicateActiveSlide() {
    if (!deck || !activeSlide) {
      return;
    }

    const result = duplicateSlide(deck, activeSlide.id);
    setDirtyDeck(result.deck, '已复制页面，未保存');
    restoreSelection(result.deck, result.slideId);
  }

  function deleteActiveSlide() {
    if (!deck || !activeSlide || deck.slides.length <= 1) {
      return;
    }

    const result = deleteSlide(deck, activeSlide.id);
    setDirtyDeck(result.deck, '已删除页面，未保存');
    restoreSelection(result.deck, result.nextSlideId);
  }

  function beginCanvasTransform() {
    pushUndoSnapshot(deck);
  }

  function transformCanvasElement(
    slideId: string,
    elementId: string,
    patch: Parameters<typeof updateElementFrame>[3]
  ) {
    setDeck((currentDeck) =>
      currentDeck ? updateElementFrame(currentDeck, slideId, elementId, patch) : currentDeck
    );
    setSaveState('dirty');
    setSaveError('');
    setStatus('未保存');
  }

  const saveDeck = useCallback(async (
    targetDeck: Deck | null = deck,
  ): Promise<Deck | null> => {
    if (!targetDeck) {
      return null;
    }

    const nextSnapshot = createDeckSnapshot(targetDeck);
    if (nextSnapshot === lastSavedSnapshotRef.current) {
      setSaveState('saved');
      setSaveError('');
      setStatus('已保存');
      return targetDeck;
    }

    setSaveState('saving');
    setSaveError('');
    setStatus('保存中');
    try {
      const response = await fetch(`/api/decks/${targetDeck.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          baseRevision: targetDeck.revision,
          deck: targetDeck
        })
      });
      const payload = await response.json();

      if (!response.ok) {
        const message = payload.error?.message ?? '保存失败';
        const nextState = payload.error?.code === 'REVISION_CONFLICT' ? 'conflict' : 'failed';

        setSaveState(nextState);
        setSaveError(message);
        setStatus(message);
        persistFailedDraftBestEffort(sessionUserId, targetDeck, message);
        return null;
      }

      const savedDeck = {
        ...targetDeck,
        revision: payload.revision,
        updatedAt: payload.savedAt
      };
      setDeck(savedDeck);
      lastSavedSnapshotRef.current = createDeckSnapshot(savedDeck);
      clearFailedDraftBestEffort(sessionUserId, savedDeck.id);
      setSaveState('saved');
      setSaveError('');
      setStatus('已保存');
      return savedDeck;
    } catch (error) {
      const message = error instanceof Error ? error.message : '保存失败';

      setSaveState('failed');
      setSaveError(message);
      setStatus(message);
      persistFailedDraftBestEffort(sessionUserId, targetDeck, message);
      return null;
    }
  }, [deck, sessionUserId]);

  useEffect(() => {
    if (!deck || saveState !== 'dirty') {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      void saveDeck(deck);
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [deck, saveDeck, saveState]);

  useEffect(() => {
    if (!deck || saveState !== 'dirty') {
      return undefined;
    }

    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [deck, saveState]);

  async function exportCurrentDeck(format: 'pptx' | 'pdf') {
    if (!deck || isExporting) {
      return;
    }

    const label = format.toUpperCase();
    setIsExporting(true);
    setStatus(`正在准备导出 ${label}`);

    try {
      const savedDeck = await saveDeck();
      if (!savedDeck) {
        return;
      }

      const exportResponse = await fetch(`/api/export/${format}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deckId: savedDeck.id })
      });
      const exportPayload = await exportResponse.json();

      if (!exportResponse.ok) {
        setStatus(exportPayload.error?.message ?? '导出任务创建失败');
        return;
      }

      const output = await waitForExport(exportPayload.jobId as string);
      if (!output?.url) {
        setStatus('导出未完成');
        return;
      }

      await downloadExport(output.url, output.fileName ?? `${savedDeck.title}.${format}`);
      setStatus(`${label} 已导出`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '导出失败');
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="editor-shell stack">
      <div className="editor-toolbar toolbar">
        <div>
          <h1 style={{ margin: 0 }}>{deck?.title ?? '编辑器'}</h1>
          <p className="status" data-testid="save-status">
            {saveStatusText}
            {deck ? ` · revision ${deck.revision}` : ''}
          </p>
        </div>
        <div className="editor-actions">
          <button
            className="button"
            data-testid="undo-edit"
            disabled={!deck || undoStack.length === 0}
            onClick={undoEdit}
            type="button"
          >
            撤销
          </button>
          <button
            className="button"
            data-testid="redo-edit"
            disabled={!deck || redoStack.length === 0}
            onClick={redoEdit}
            type="button"
          >
            重做
          </button>
          <button
            className="button"
            data-testid="retry-save"
            type="button"
            onClick={() => void saveDeck(deck)}
            disabled={!deck || saveState === 'saving'}
          >
            {saveState === 'failed' ? '重试保存' : '保存'}
          </button>
          <button
            className="button primary"
            data-testid="export-pptx"
            type="button"
            onClick={() => exportCurrentDeck('pptx')}
            disabled={!deck || isExporting}
          >
            {isExporting ? '导出中' : '导出 PPTX'}
          </button>
          <button
            className="button"
            data-testid="export-pdf"
            type="button"
            onClick={() => exportCurrentDeck('pdf')}
            disabled={!deck || isExporting}
          >
            导出 PDF
          </button>
          <a
            className="button"
            data-testid="open-export-page"
            href={`/projects/${projectId}/export${deck ? `?deckId=${deck.id}` : ''}`}
          >
            导出页
          </a>
        </div>
      </div>

      <div className="editor-workspace">
        <aside className="editor-slide-list panel stack">
          <div style={{ display: 'grid', gap: 8 }}>
            <button
              className="button primary"
              data-testid="add-slide"
              disabled={!deck}
              onClick={addSlide}
              type="button"
            >
              新增页面
            </button>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                className="button"
                data-testid="duplicate-slide"
                disabled={!deck || !activeSlide}
                onClick={duplicateActiveSlide}
                type="button"
              >
                复制页面
              </button>
              <button
                className="button danger"
                data-testid="delete-slide"
                disabled={!deck || !activeSlide || deck.slides.length <= 1}
                onClick={deleteActiveSlide}
                type="button"
              >
                删除页面
              </button>
            </div>
          </div>
          {deck?.slides.map((slide) => (
                <SlideThumbnail
                  key={slide.id}
                  slide={slide}
                  isActive={slide.id === activeSlide?.id}
                  onClick={() => {
                    setActiveSlideId(slide.id);
                    setSelectedElementId(
                      slide.elements.find((element) => element.type === 'text')?.id ?? null
                    );
                  }}
                />
              ))}
        </aside>

        <section className="editor-canvas">
          {activeSlide ? (
            <SlidePreview
              selectedElementId={selectedElementId}
              slide={activeSlide}
              onBeginTransform={beginCanvasTransform}
              onBeginTextEdit={beginInlineTextEdit}
              onSelect={setSelectedElementId}
              onTextChange={updateInlineTextElement}
              onTransform={transformCanvasElement}
            />
          ) : null}
        </section>

        <aside className="editor-properties panel stack">
          <h2 style={{ margin: 0, fontSize: 18 }}>属性</h2>
          {activeSlide ? (
            <div className="field">
              <label htmlFor="slide-title">页面标题</label>
              <input
                id="slide-title"
                value={activeSlide.title ?? ''}
                onChange={(event) => updateActiveSlideTitle(event.target.value)}
              />
            </div>
          ) : null}

          {selectedElement ? (
            <>
              <FrameFields element={selectedElement} onChange={updateSelectedFrame} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button className="button" type="button" onClick={duplicateSelectedElement}>
                  复制
                </button>
                <button className="button danger" type="button" onClick={deleteSelectedElement}>
                  删除
                </button>
              </div>
            </>
          ) : null}

          {selectedTextElement ? (
            <TextStyleFields element={selectedTextElement} onChange={updateSelectedTextStyle} />
          ) : null}

          {selectedElement?.type === 'shape' ? (
            <ShapeStyleFields element={selectedElement} onChange={updateSelectedShapeStyle} />
          ) : null}

          {selectedElement ? (
            <ImageReplaceField onReplace={replaceSelectedWithUploadedImage} />
          ) : null}

          {selectedElement?.type === 'image' ? (
            <ImageFields element={selectedElement} onChange={updateSelectedImage} />
          ) : (
            !selectedElement && <p className="status">选择画布元素后编辑。</p>
          )}
        </aside>
      </div>
    </div>
  );
}

async function waitForExport(jobId: string) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const response = await fetch(`/api/jobs/${jobId}`);
    const payload = await response.json();

    if (payload.job?.status === 'SUCCEEDED') {
      return payload.job.output as { url?: string; fileName?: string };
    }

    if (payload.job?.status === 'FAILED') {
      throw new Error(payload.job.error?.message ?? 'Export failed');
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  return null;
}

async function downloadExport(url: string, fileName: string) {
  const response = await fetch(url);
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.addEventListener('load', () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
        return;
      }

      reject(new Error('图片读取失败'));
    });
    reader.addEventListener('error', () => reject(new Error('图片读取失败')));
    reader.readAsDataURL(file);
  });
}

function createDeckSnapshot(deck: Deck) {
  return JSON.stringify(deck);
}

function persistFailedDraftBestEffort(userId: string, deck: Deck, errorMessage: string) {
  try {
    persistFailedDraft(window.localStorage, userId, deck, errorMessage);
  } catch {
    // Local draft cache is best-effort; the in-memory editor state remains authoritative.
  }
}

function clearFailedDraftBestEffort(userId: string, deckId: string) {
  try {
    clearFailedDraft(window.localStorage, userId, deckId);
  } catch {
    // Ignore storage failures; a stale cache should not block successful saves.
  }
}


function SlideThumbnail({ slide, isActive, onClick }: { slide: Slide; isActive: boolean; onClick: () => void }) {
  const sw = 266.66, sh = 150;
  const scaleX = (x: number) => (x / 13.333) * sw;
  const scaleY = (y: number) => (y / 7.5) * sh;
  const scaleW = (w: number) => (w / 13.333) * sw;
  const scaleH = (h: number) => (h / 7.5) * sh;

  return (
    <button
      className={"slide-thumb" + (isActive ? " slide-thumb-active" : "")}
      data-testid="slide-thumbnail"
      type="button"
      onClick={onClick}
      style={{
        display: "block",
        width: "100%",
        padding: 0,
        border: isActive ? "2px solid #2563eb" : "2px solid #e5e7eb",
        borderRadius: 6,
        overflow: "hidden",
        cursor: "pointer",
        background: "#fff",
        transition: "border-color 0.15s",
        marginBottom: 8
      }}
    >
      <svg
        viewBox={"0 0 " + sw + " " + sh}
        width="100%"
        style={{ display: "block" }}
        preserveAspectRatio="xMidYMid meet"
      >
        <rect width={sw} height={sh} fill={slide.background.type === "solid" ? slide.background.color : "#f9fafb"} />
        {slide.elements.map((el) => {
          if (el.type === "text") {
            const fontSize = Math.max(2, el.fontSize * 0.115);
            const textColor = el.color;
            const lines = Math.max(1, Math.round(el.h / (el.fontSize * 1.4)));
            const lineH = Math.max(1.5, scaleH(el.h) / lines);
            const bars = [];
            for (let i = 0; i < lines; i++) {
              const barW = i === 0 ? scaleW(el.w) : scaleW(el.w) * (0.6 + Math.random() * 0.35);
              bars.push(
                <rect
                  key={i}
                  x={scaleX(el.x)}
                  y={scaleY(el.y) + i * lineH + 0.5}
                  width={Math.max(1, barW)}
                  height={Math.max(1, lineH * 0.55)}
                  rx={1}
                  fill={textColor}
                  opacity={el.opacity ?? 1}
                />
              );
            }
            return <g key={el.id}>{bars}</g>;
          }
          if (el.type === "shape") {
            const shapeFill = el.fill ?? "transparent";
            const shapeStroke = el.stroke ?? "none";
            const rx = el.shape === "roundRect" ? 3 : el.shape === "ellipse" ? undefined : 0;
            return el.shape === "ellipse" ? (
              <ellipse
                key={el.id}
                cx={scaleX(el.x) + scaleW(el.w) / 2}
                cy={scaleY(el.y) + scaleH(el.h) / 2}
                rx={scaleW(el.w) / 2}
                ry={scaleH(el.h) / 2}
                fill={shapeFill}
                stroke={shapeStroke}
                strokeWidth={Math.max(0.5, (el.strokeWidth ?? 0) * 0.115)}
                opacity={el.opacity ?? 1}
              />
            ) : (
              <rect
                key={el.id}
                x={scaleX(el.x)}
                y={scaleY(el.y)}
                width={scaleW(el.w)}
                height={scaleH(el.h)}
                rx={rx}
                fill={shapeFill}
                stroke={shapeStroke}
                strokeWidth={Math.max(0.5, (el.strokeWidth ?? 0) * 0.115)}
                opacity={el.opacity ?? 1}
              />
            );
          }
          return null;
        })}
      </svg>
      <div style={{
        fontSize: 11,
        color: isActive ? "#2563eb" : "#6b7280",
        padding: "3px 6px",
        textAlign: "center",
        borderTop: "1px solid #f3f4f6",
        background: isActive ? "#eff6ff" : "#fafafa",
        fontWeight: isActive ? 600 : 400
      }}>
        {slide.index + 1}
      </div>
    </button>
  );
}

function SlidePreview({
  slide,
  selectedElementId,
  onBeginTransform,
  onBeginTextEdit,
  onTransform,
  onTextChange,
  onSelect
}: {
  slide: Slide;
  selectedElementId: string | null;
  onBeginTransform: () => void;
  onBeginTextEdit: () => void;
  onTransform: (
    slideId: string,
    elementId: string,
    patch: Parameters<typeof updateElementFrame>[3]
  ) => void;
  onTextChange: (slideId: string, elementId: string, text: string) => void;
  onSelect: (elementId: string) => void;
}) {
  return (
    <div
      className="slide-stage"
      data-testid="slide-stage"
      style={{
        background:
          slide.background.type === 'solid' ? slide.background.color : '#ffffff'
      }}
    >
      {slide.elements.map((element) => (
        <ElementPreview
          element={element}
          isSelected={element.id === selectedElementId}
          key={element.id}
          onBeginTransform={onBeginTransform}
          onBeginTextEdit={onBeginTextEdit}
          onSelect={onSelect}
          onTextChange={(elementId, text) => onTextChange(slide.id, elementId, text)}
          onTransform={(elementId, patch) => onTransform(slide.id, elementId, patch)}
        />
      ))}
    </div>
  );
}

function ElementPreview({
  element,
  isSelected,
  onBeginTransform,
  onBeginTextEdit,
  onTransform,
  onTextChange,
  onSelect
}: {
  element: DeckElement;
  isSelected: boolean;
  onBeginTransform: () => void;
  onBeginTextEdit: () => void;
  onTransform: (elementId: string, patch: Parameters<typeof updateElementFrame>[3]) => void;
  onTextChange: (elementId: string, text: string) => void;
  onSelect: (elementId: string) => void;
}) {
  const style = {
    left: `${(element.x / 13.333) * 100}%`,
    top: `${(element.y / 7.5) * 100}%`,
    width: `${(element.w / 13.333) * 100}%`,
    height: `${(element.h / 7.5) * 100}%`,
    zIndex: element.zIndex,
    opacity: element.opacity ?? 1,
    transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined
  };
  const commonProps = {
    className: 'slide-element',
    onClick: () => onSelect(element.id),
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect(element.id);
      }
    },
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) =>
      startElementPointerTransform(event, element, 'move', onBeginTransform, onTransform, onSelect),
    role: 'button',
    tabIndex: 0
  };
  const resizeHandle = isSelected ? (
    <span
      aria-label="缩放元素"
      className="resize-handle"
      data-testid="element-resize-handle"
      onPointerDown={(event) =>
        startElementPointerTransform(event, element, 'resize', onBeginTransform, onTransform, onSelect)
      }
      role="presentation"
    />
  ) : null;

  if (element.type === 'text') {
    const textStyle = {
      color: element.color,
      fontSize: `${element.fontSize}px`,
      fontFamily: element.fontFamily,
      fontWeight: element.bold ? 700 : 400,
      fontStyle: element.italic ? 'italic' : 'normal',
      lineHeight: element.lineHeight,
      textAlign: element.align ?? 'left'
    };

    return (
      <div
        {...commonProps}
        aria-label="文本元素"
        data-testid="slide-element-text"
        style={{
          ...style,
          border: isSelected ? '1px solid #2563eb' : '1px solid transparent',
          background: 'transparent',
          ...textStyle
        }}
      >
        {isSelected ? (
          <span
            aria-label="移动文本元素"
            className="element-drag-handle"
            data-testid="element-drag-handle"
            onPointerDown={(event) =>
              startElementPointerTransform(event, element, 'move', onBeginTransform, onTransform, onSelect)
            }
            role="presentation"
          />
        ) : null}
        {isSelected ? (
          <InlineTextEditor
            element={element}
            onBeginTextEdit={onBeginTextEdit}
            onChange={(text) => onTextChange(element.id, text)}
            textStyle={textStyle}
          />
        ) : (
          element.text
        )}
        {resizeHandle}
      </div>
    );
  }

  if (element.type === 'shape') {
    return (
      <div
        {...commonProps}
        aria-label="形状元素"
        data-testid="slide-element-shape"
        style={{
          ...style,
          background: element.fill,
          border: isSelected
            ? '1px solid #2563eb'
            : `${element.strokeWidth ?? 0}px solid ${element.stroke ?? 'transparent'}`,
          borderRadius: element.shape === 'roundRect' ? 12 : element.shape === 'ellipse' ? '50%' : 0
        }}
      >
        {resizeHandle}
      </div>
    );
  }

  return (
    <div
      {...commonProps}
      aria-label="图片元素"
      data-testid="slide-element-image"
      style={{
        ...style,
        border: isSelected ? '1px solid #2563eb' : '1px solid transparent',
        display: 'grid',
        placeItems: 'center',
        background: '#e2e8f0',
        color: '#64748b',
        padding: 0
      }}
    >
      {element.src.startsWith('data:') ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt={element.alt ?? '图片'}
          data-testid="slide-image-preview"
          src={element.src}
          style={{
            display: 'block',
            height: '100%',
            objectFit: element.fit,
            width: '100%'
          }}
        />
      ) : (
        element.alt ?? '图片'
      )}
      {resizeHandle}
    </div>
  );
}

function InlineTextEditor({
  element,
  onBeginTextEdit,
  onChange,
  textStyle
}: {
  element: TextElement;
  onBeginTextEdit: () => void;
  onChange: (text: string) => void;
  textStyle: CSSProperties;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hasStartedEditingRef = useRef(false);

  useEffect(() => {
    const textarea = textareaRef.current;

    if (!textarea) {
      return;
    }

    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  }, [element.id]);

  return (
    <textarea
      ref={textareaRef}
      aria-label="直接编辑文本"
      className="inline-text-editor"
      data-testid="inline-text-editor"
      onChange={(event) => onChange(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onFocus={() => {
        if (hasStartedEditingRef.current) {
          return;
        }

        hasStartedEditingRef.current = true;
        onBeginTextEdit();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();

        if (event.key === 'Escape') {
          event.currentTarget.blur();
        }
      }}
      onPointerDown={(event: ReactPointerEvent<HTMLTextAreaElement>) => {
        event.stopPropagation();
      }}
      spellCheck={false}
      style={textStyle}
      value={element.text}
    />
  );
}

function startElementPointerTransform(
  event: ReactPointerEvent<HTMLElement>,
  element: DeckElement,
  mode: 'move' | 'resize',
  onBeginTransform: () => void,
  onTransform: (elementId: string, patch: Parameters<typeof updateElementFrame>[3]) => void,
  onSelect: (elementId: string) => void
) {
  if (event.button !== 0) {
    return;
  }

  const stage = event.currentTarget.closest<HTMLElement>('.slide-stage');

  if (!stage) {
    return;
  }

  const target = event.currentTarget;

  event.preventDefault();
  event.stopPropagation();
  onSelect(element.id);
  onBeginTransform();

  const rect = stage.getBoundingClientRect();
  const startX = event.clientX;
  const startY = event.clientY;
  const startFrame = {
    x: element.x,
    y: element.y,
    w: element.w,
    h: element.h
  };
  const pointerId = event.pointerId;

  target.setPointerCapture(pointerId);

  const handlePointerMove = (moveEvent: PointerEvent) => {
    const dx = ((moveEvent.clientX - startX) / rect.width) * SLIDE_WIDTH_IN;
    const dy = ((moveEvent.clientY - startY) / rect.height) * SLIDE_HEIGHT_IN;

    if (mode === 'resize') {
      onTransform(element.id, {
        w: startFrame.w + dx,
        h: startFrame.h + dy
      });
      return;
    }

    onTransform(element.id, {
      x: startFrame.x + dx,
      y: startFrame.y + dy
    });
  };
  const handlePointerUp = () => {
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    try {
      target.releasePointerCapture(pointerId);
    } catch {
      // The pointer can already be released when the browser cancels a drag.
    }
  };

  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp, { once: true });
}

function FrameFields({
  element,
  onChange
}: {
  element: DeckElement;
  onChange: (patch: Parameters<typeof updateElementFrame>[3]) => void;
}) {
  return (
    <div className="stack" style={{ gap: 10 }}>
      <h3 style={{ fontSize: 15, margin: 0 }}>位置与尺寸</h3>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <NumberField label="X" value={element.x} onChange={(x) => onChange({ x })} />
        <NumberField label="Y" value={element.y} onChange={(y) => onChange({ y })} />
        <NumberField label="宽" value={element.w} onChange={(w) => onChange({ w })} />
        <NumberField label="高" value={element.h} onChange={(h) => onChange({ h })} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <NumberField
          label="旋转"
          value={element.rotation ?? 0}
          onChange={(rotation) => onChange({ rotation })}
        />
        <NumberField
          label="透明度"
          max={1}
          min={0}
          step={0.05}
          value={element.opacity ?? 1}
          onChange={(opacity) => onChange({ opacity })}
        />
      </div>
    </div>
  );
}

function TextStyleFields({
  element,
  onChange
}: {
  element: TextElement;
  onChange: (patch: Parameters<typeof updateTextElementStyle>[3]) => void;
}) {
  return (
    <div className="stack" style={{ gap: 10 }}>
      <h3 style={{ fontSize: 15, margin: 0 }}>文字样式</h3>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <NumberField
          label="字号"
          min={8}
          step={1}
          value={element.fontSize}
          onChange={(fontSize) => onChange({ fontSize })}
        />
        <ColorField label="颜色" value={element.color} onChange={(color) => onChange({ color })} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <label>
          <input
            checked={Boolean(element.bold)}
            onChange={(event) => onChange({ bold: event.target.checked })}
            type="checkbox"
          />{' '}
          加粗
        </label>
        <label>
          <input
            checked={Boolean(element.italic)}
            onChange={(event) => onChange({ italic: event.target.checked })}
            type="checkbox"
          />{' '}
          斜体
        </label>
      </div>
      <div className="field">
        <label htmlFor="text-align">对齐</label>
        <select
          id="text-align"
          value={element.align ?? 'left'}
          onChange={(event) =>
            onChange({ align: event.target.value as TextElement['align'] })
          }
        >
          <option value="left">左对齐</option>
          <option value="center">居中</option>
          <option value="right">右对齐</option>
        </select>
      </div>
    </div>
  );
}

function ShapeStyleFields({
  element,
  onChange
}: {
  element: ShapeElement;
  onChange: (
    element: ShapeElement,
    patch: Parameters<typeof updateShapeElementStyle>[3]
  ) => void;
}) {
  return (
    <div className="stack" style={{ gap: 10 }}>
      <h3 style={{ fontSize: 15, margin: 0 }}>形状样式</h3>
      <div className="field">
        <label htmlFor="shape-kind">形状</label>
        <select
          id="shape-kind"
          value={element.shape}
          onChange={(event) =>
            onChange(element, { shape: event.target.value as ShapeElement['shape'] })
          }
        >
          <option value="rect">矩形</option>
          <option value="roundRect">圆角矩形</option>
          <option value="ellipse">椭圆</option>
          <option value="line">线条</option>
        </select>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <ColorField
          label="填充"
          value={element.fill ?? '#ffffff'}
          onChange={(fill) => onChange(element, { fill })}
        />
        <ColorField
          label="描边"
          value={element.stroke ?? '#000000'}
          onChange={(stroke) => onChange(element, { stroke })}
        />
      </div>
      <NumberField
        label="线宽"
        min={0}
        step={0.5}
        value={element.strokeWidth ?? 0}
        onChange={(strokeWidth) => onChange(element, { strokeWidth })}
      />
    </div>
  );
}

function ImageFields({
  element,
  onChange
}: {
  element: ImageElement;
  onChange: (element: ImageElement, patch: Parameters<typeof updateImageElement>[3]) => void;
}) {
  return (
    <div className="stack" style={{ gap: 10 }}>
      <h3 style={{ fontSize: 15, margin: 0 }}>图片</h3>
      <div className="field">
        <label htmlFor="image-alt">说明</label>
        <input
          id="image-alt"
          value={element.alt ?? ''}
          onChange={(event) => onChange(element, { alt: event.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="image-fit">适配</label>
        <select
          id="image-fit"
          value={element.fit}
          onChange={(event) =>
            onChange(element, { fit: event.target.value as ImageElement['fit'] })
          }
        >
          <option value="cover">填满</option>
          <option value="contain">完整显示</option>
        </select>
      </div>
    </div>
  );
}

function ImageReplaceField({
  onReplace
}: {
  onReplace: (file: File) => void;
}) {
  return (
    <div className="field">
      <label htmlFor="image-replace">替换为图片</label>
      <input
        accept="image/png,image/jpeg,image/webp"
        data-testid="image-replace-input"
        id="image-replace"
        onChange={(event) => {
          const file = event.target.files?.[0];

          if (file) {
            onReplace(file);
          }

          event.currentTarget.value = '';
        }}
        type="file"
      />
    </div>
  );
}

function NumberField({
  label,
  max,
  min = 0,
  step = 0.1,
  value,
  onChange
}: {
  label: string;
  max?: number;
  min?: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="field">
      <label>{label}</label>
      <input
        max={max}
        min={min}
        step={step}
        type="number"
        value={Number.isFinite(value) ? value : 0}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

function ColorField({
  label,
  value,
  onChange
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="field">
      <label>{label}</label>
      <input type="color" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}
