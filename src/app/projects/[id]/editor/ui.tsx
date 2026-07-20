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
  SlideComment,
  TextElement
} from '@/lib/deck/schema';
import {
  addSlideComment,
  addSlideAfter,
  applyDeckTemplate,
  deleteElement,
  deleteSlideComment,
  deleteSlide,
  duplicateElement,
  duplicateSlide,
  moveSlideById,
  replaceElementWithImage,
  setSlideCommentResolved,
  updateElementFrame,
  updateImageElement,
  updateShapeElementStyle,
  updateSlideTitle,
  updateSlideNotes,
  updateTextElement,
  updateTextElementStyle
} from '@/lib/editor/deck-edit';
import {
  clearFailedDraft,
  persistFailedDraft
} from '@/lib/editor/failed-draft';
import { PX_PER_INCH, SLIDE_HEIGHT_IN, SLIDE_WIDTH_IN } from '@/lib/deck/schema';
import { formatTextElementContent } from '@/lib/deck/text';
import {
  builtinTemplates,
  findTemplateByDeckTheme,
  getTemplateById
} from '@/lib/templates';

type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'failed' | 'conflict';
type PropertyTab = 'design' | 'comments';
type SlideAiOperation = 'rewrite' | 'shorten' | 'expand' | 'relayout';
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
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [status, setStatus] = useState('加载 Deck 中');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState('');
  const [sessionUserId, setSessionUserId] = useState('anonymous');
  const [sessionUserName, setSessionUserName] = useState('当前用户');
  const [propertyTab, setPropertyTab] = useState<PropertyTab>('design');
  const [isExporting, setIsExporting] = useState(false);
  const [isSwitchingTemplate, setIsSwitchingTemplate] = useState(false);
  const [slideAiOperation, setSlideAiOperation] = useState<SlideAiOperation>('rewrite');
  const [slideAiInstruction, setSlideAiInstruction] = useState('');
  const [slideAiLayout, setSlideAiLayout] = useState<Slide['layout']>('title-body');
  const [slideAiStatus, setSlideAiStatus] = useState('');
  const [isGeneratingSlide, setIsGeneratingSlide] = useState(false);
  const [undoStack, setUndoStack] = useState<Deck[]>([]);
  const [redoStack, setRedoStack] = useState<Deck[]>([]);
  const deckRef = useRef<Deck | null>(null);
  const lastSavedSnapshotRef = useRef('');

  useEffect(() => {
    void loadDeck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, deckId]);

  useEffect(() => {
    deckRef.current = deck;
  }, [deck]);

  useEffect(() => {
    void fetch('/api/auth/session')
      .then((response) => response.json())
      .then((session) => {
        if (session?.user?.id) {
          setSessionUserId(session.user.id);
        }
        if (session?.user) {
          setSessionUserName(session.user.name || session.user.email || '当前用户');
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
  const activeTemplate = deck
    ? findTemplateByDeckTheme(deck.theme.id)
    : builtinTemplates[0];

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
    setEditingElementId(null);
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
    setEditingElementId(null);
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

  function beginInlineTextEdit(elementId: string) {
    if (editingElementId === elementId) {
      return;
    }

    pushUndoSnapshot(deck);
    setEditingElementId(elementId);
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

  function beginActiveSlideNotesEdit() {
    pushUndoSnapshot(deck);
  }

  function updateActiveSlideNotes(notes: string) {
    if (!activeSlide) {
      return;
    }

    setDeck((currentDeck) =>
      currentDeck ? updateSlideNotes(currentDeck, activeSlide.id, notes) : currentDeck
    );
    setSaveState('dirty');
    setSaveError('');
    setStatus('备注已更新，等待自动保存');
  }

  function createActiveSlideComment(text: string) {
    if (!deck || !activeSlide) {
      return false;
    }

    const result = addSlideComment(deck, activeSlide.id, {
      authorId: sessionUserId === 'anonymous' ? undefined : sessionUserId,
      authorName: sessionUserName,
      text
    });
    if (!result.commentId) {
      return false;
    }

    setDirtyDeck(result.deck, '批注已添加，等待自动保存');
    return true;
  }

  function resolveActiveSlideComment(commentId: string, resolved: boolean) {
    if (!deck || !activeSlide) {
      return;
    }

    setDirtyDeck(
      setSlideCommentResolved(deck, activeSlide.id, commentId, resolved),
      resolved ? '批注已解决，等待自动保存' : '批注已恢复，等待自动保存'
    );
  }

  function removeActiveSlideComment(commentId: string) {
    if (!deck || !activeSlide) {
      return;
    }

    setDirtyDeck(
      deleteSlideComment(deck, activeSlide.id, commentId),
      '批注已删除，等待自动保存'
    );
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

  async function switchTemplate(templateId: string) {
    const currentDeck = deckRef.current;
    if (!currentDeck || currentDeck.theme.id === templateId || isSwitchingTemplate) {
      return;
    }

    setIsSwitchingTemplate(true);
    setStatus('正在切换模板');
    try {
      const template = getTemplateById(templateId);
      const artworkSrc = template.artwork
        ? await loadTemplateArtworkDataUri(template.artwork.path)
        : undefined;
      const latestDeck = deckRef.current;
      if (!latestDeck) {
        return;
      }

      const nextDeck = applyDeckTemplate(latestDeck, template, artworkSrc);
      pushUndoSnapshot(latestDeck);
      deckRef.current = nextDeck;
      setDeck(nextDeck);
      restoreSelection(nextDeck, activeSlideId, selectedElementId);
      setSaveState('dirty');
      setSaveError('');
      setStatus(`已切换为${template.name}，等待自动保存`);
    } catch (error) {
      const message = error instanceof Error ? error.message : '模板切换失败';
      setSaveState('failed');
      setSaveError(message);
      setStatus(message);
    } finally {
      setIsSwitchingTemplate(false);
    }
  }

  async function runSlideAi() {
    const currentDeck = deckRef.current;
    if (!currentDeck || !activeSlide || saveState !== 'saved' || isGeneratingSlide) {
      return;
    }

    setIsGeneratingSlide(true);
    setSlideAiStatus('正在生成当前页');
    try {
      const response = await fetch('/api/ai/slide', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': `slide:${currentDeck.id}:${activeSlide.id}:${Date.now()}`
        },
        body: JSON.stringify({
          deckId: currentDeck.id,
          slideId: activeSlide.id,
          baseRevision: currentDeck.revision,
          operation: slideAiOperation,
          instruction: slideAiInstruction.trim() || undefined,
          targetLayout: slideAiOperation === 'relayout' ? slideAiLayout : undefined
        })
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error?.message ?? '单页生成失败');
      }
      await waitForSlideJob(payload.jobId as string);
      const deckResponse = await fetch(`/api/decks/${currentDeck.id}`);
      const deckPayload = await deckResponse.json();
      if (!deckResponse.ok) {
        throw new Error(deckPayload.error?.message ?? '页面刷新失败');
      }

      const nextDeck = deckPayload.deck as Deck;
      deckRef.current = nextDeck;
      setDeck(nextDeck);
      lastSavedSnapshotRef.current = createDeckSnapshot(nextDeck);
      setActiveSlideId(activeSlide.id);
      setSelectedElementId(
        nextDeck.slides
          .find((slide) => slide.id === activeSlide.id)
          ?.elements.find((element) => element.type === 'text')?.id ?? null
      );
      setEditingElementId(null);
      setSaveState('saved');
      setSaveError('');
      setUndoStack([]);
      setRedoStack([]);
      setSlideAiStatus('当前页已更新');
      setStatus('AI 单页生成完成');
    } catch (error) {
      const message = error instanceof Error ? error.message : '单页生成失败';
      setSlideAiStatus(
        message.includes('REVISION_CONFLICT')
          ? '页面已被修改，请刷新后重试'
          : message
      );
    } finally {
      setIsGeneratingSlide(false);
    }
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
      lastSavedSnapshotRef.current = createDeckSnapshot(savedDeck);
      clearFailedDraftBestEffort(sessionUserId, savedDeck.id);

      const currentDeck = deckRef.current;
      if (currentDeck && createDeckSnapshot(currentDeck) !== nextSnapshot) {
        const rebasedDeck = {
          ...currentDeck,
          revision: payload.revision,
          updatedAt: payload.savedAt
        };
        deckRef.current = rebasedDeck;
        setDeck(rebasedDeck);
        setSaveState('dirty');
        setSaveError('');
        setStatus('保存期间检测到新修改，正在继续保存');
        return null;
      }

      deckRef.current = savedDeck;
      setDeck(savedDeck);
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
            {deck ? ` · ${activeTemplate.name}` : ''}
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
                    setEditingElementId(null);
                    setSelectedElementId(
                      slide.elements.find((element) => element.type === 'text')?.id ?? null
                    );
                  }}
                />
              ))}
        </aside>

        <section className="editor-main-column">
          <section className="editor-canvas">
            {activeSlide ? (
              <SlidePreview
                editingElementId={editingElementId}
                selectedElementId={selectedElementId}
                slide={activeSlide}
                onBeginTransform={beginCanvasTransform}
                onBeginTextEdit={beginInlineTextEdit}
                onFinishTextEdit={() => setEditingElementId(null)}
                onSelect={(elementId) => {
                  setSelectedElementId(elementId);
                  if (editingElementId !== elementId) {
                    setEditingElementId(null);
                  }
                }}
                onTextChange={updateInlineTextElement}
                onTransform={transformCanvasElement}
              />
            ) : null}
          </section>

          {activeSlide ? (
            <SlideNotesPanel
              key={activeSlide.id}
              notes={activeSlide.notes ?? ''}
              onBeginEdit={beginActiveSlideNotesEdit}
              onChange={updateActiveSlideNotes}
            />
          ) : null}
        </section>

        <aside className="editor-properties panel stack">
          <div aria-label="侧边栏功能" className="editor-panel-tabs" role="tablist">
            {([
              ['design', '设计'],
              ['comments', `批注${activeSlide?.comments?.filter((comment) => !comment.resolvedAt).length ? ` (${activeSlide.comments.filter((comment) => !comment.resolvedAt).length})` : ''}`]
            ] as const).map(([tab, label]) => (
              <button
                aria-selected={propertyTab === tab}
                className={propertyTab === tab ? 'active' : ''}
                data-testid={`property-tab-${tab}`}
                key={tab}
                onClick={() => setPropertyTab(tab)}
                role="tab"
                type="button"
              >
                {label}
              </button>
            ))}
          </div>

          {propertyTab === 'design' ? (
            <>
              <h2 style={{ margin: 0, fontSize: 18 }}>属性</h2>
              <div className="field editor-template-field">
                <label htmlFor="editor-template">模板</label>
                <div className="editor-template-control">
                  <span
                    aria-hidden="true"
                    className="editor-template-swatch"
                    style={{ backgroundColor: activeTemplate.theme.primaryColor }}
                  />
                  <select
                    data-testid="editor-template"
                    disabled={!deck || isSwitchingTemplate || saveState === 'conflict'}
                    id="editor-template"
                    onChange={(event) => void switchTemplate(event.target.value)}
                    value={activeTemplate.id}
                  >
                    {builtinTemplates.map((template) => (
                      <option key={template.id} value={template.id}>
                        {template.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {activeSlide ? (
                <section className="ai-slide-panel" aria-labelledby="ai-slide-heading">
                  <h3 id="ai-slide-heading">AI 单页编辑</h3>
                  <div className="ai-slide-operations" role="group" aria-label="单页 AI 操作">
                    {([
                      ['rewrite', '重写'],
                      ['shorten', '精简'],
                      ['expand', '扩写'],
                      ['relayout', '换版式']
                    ] as const).map(([operation, label]) => (
                      <button
                        className={`button${slideAiOperation === operation ? ' active' : ''}`}
                        key={operation}
                        onClick={() => setSlideAiOperation(operation)}
                        type="button"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {slideAiOperation === 'relayout' ? (
                    <div className="field">
                      <label htmlFor="ai-slide-layout">目标版式</label>
                      <select id="ai-slide-layout" value={slideAiLayout} onChange={(event) => setSlideAiLayout(event.target.value as Slide['layout'])}>
                        {(['title-body', 'summary', 'two-column', 'image-text', 'section', 'cover', 'quote'] as const).map((layout) => (
                          <option key={layout} value={layout}>{layout}</option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <textarea
                      aria-label="补充要求"
                      maxLength={500}
                      onChange={(event) => setSlideAiInstruction(event.target.value)}
                      placeholder="补充要求（可选）"
                      value={slideAiInstruction}
                    />
                  )}
                  <button
                    className="button primary"
                    data-testid="generate-slide-ai"
                    disabled={isGeneratingSlide || saveState !== 'saved'}
                    onClick={() => void runSlideAi()}
                    type="button"
                  >
                    {isGeneratingSlide ? '生成中' : '应用到当前页'}
                  </button>
                  {slideAiStatus ? <p className="status" role="status">{slideAiStatus}</p> : null}
                </section>
              ) : null}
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
            </>
          ) : null}

          {propertyTab === 'comments' && activeSlide ? (
            <SlideCommentsPanel
              key={activeSlide.id}
              comments={activeSlide.comments ?? []}
              onAdd={createActiveSlideComment}
              onDelete={removeActiveSlideComment}
              onResolve={resolveActiveSlideComment}
            />
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function SlideNotesPanel({
  notes,
  onBeginEdit,
  onChange
}: {
  notes: string;
  onBeginEdit: () => void;
  onChange: (notes: string) => void;
}) {
  return (
    <section className="editor-notes-panel" aria-labelledby="slide-notes-heading">
      <div className="editor-panel-heading">
        <h2 id="slide-notes-heading">演讲者备注</h2>
        <span>{notes.length} 字</span>
      </div>
      <textarea
        aria-label="演讲者备注"
        data-testid="slide-notes-input"
        onChange={(event) => onChange(event.target.value)}
        onFocus={onBeginEdit}
        placeholder="添加仅演讲者可见的备注"
        spellCheck={false}
        value={notes}
      />
    </section>
  );
}

function SlideCommentsPanel({
  comments,
  onAdd,
  onDelete,
  onResolve
}: {
  comments: SlideComment[];
  onAdd: (text: string) => boolean;
  onDelete: (commentId: string) => void;
  onResolve: (commentId: string, resolved: boolean) => void;
}) {
  const [draft, setDraft] = useState('');
  const [showResolved, setShowResolved] = useState(false);
  const visibleComments = comments.filter((comment) => showResolved || !comment.resolvedAt);
  const unresolvedCount = comments.filter((comment) => !comment.resolvedAt).length;

  function submitComment() {
    if (onAdd(draft)) {
      setDraft('');
    }
  }

  return (
    <section className="editor-comments-panel" aria-labelledby="slide-comments-heading">
      <div className="editor-panel-heading">
        <h2 id="slide-comments-heading">页面批注</h2>
        <span>{unresolvedCount} 条未解决</span>
      </div>

      <div className="comment-composer">
        <textarea
          aria-label="新批注"
          data-testid="comment-draft"
          maxLength={2000}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="输入批注"
          value={draft}
        />
        <div className="comment-composer-actions">
          <span>{draft.trim().length}/2000</span>
          <button
            className="button primary"
            data-testid="add-comment"
            disabled={!draft.trim()}
            onClick={submitComment}
            type="button"
          >
            添加批注
          </button>
        </div>
      </div>

      <div className="comment-filter" role="group" aria-label="批注筛选">
        <button
          className={!showResolved ? 'active' : ''}
          onClick={() => setShowResolved(false)}
          type="button"
        >
          未解决 {unresolvedCount}
        </button>
        <button
          className={showResolved ? 'active' : ''}
          onClick={() => setShowResolved(true)}
          type="button"
        >
          全部 {comments.length}
        </button>
      </div>

      <div className="comment-list" data-testid="comment-list">
        {visibleComments.map((comment) => (
          <article
            className={`comment-item${comment.resolvedAt ? ' resolved' : ''}`}
            data-testid="slide-comment"
            key={comment.id}
          >
            <header>
              <span className="comment-avatar" aria-hidden="true">
                {comment.authorName.trim().slice(0, 1).toUpperCase()}
              </span>
              <div>
                <strong>{comment.authorName}</strong>
                <time dateTime={comment.createdAt}>{formatCommentTime(comment.createdAt)}</time>
              </div>
              <button
                aria-label="删除批注"
                className="comment-delete"
                onClick={() => onDelete(comment.id)}
                title="删除批注"
                type="button"
              >
                ×
              </button>
            </header>
            <p>{comment.text}</p>
            <button
              className="comment-resolve"
              onClick={() => onResolve(comment.id, !comment.resolvedAt)}
              type="button"
            >
              {comment.resolvedAt ? '恢复批注' : '标记为已解决'}
            </button>
          </article>
        ))}
        {visibleComments.length === 0 ? (
          <p className="comment-empty">{showResolved ? '暂无批注' : '没有未解决的批注'}</p>
        ) : null}
      </div>
    </section>
  );
}

function formatCommentTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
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

async function waitForSlideJob(jobId: string) {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    const response = await fetch(`/api/jobs/${jobId}`);
    const payload = await response.json();

    if (payload.job?.status === 'SUCCEEDED') {
      return payload.job.output as { deckId: string; slideId: string; revision: number };
    }
    if (payload.job?.status === 'FAILED') {
      const code = payload.job.error?.code ?? payload.job.errorCode;
      const message = payload.job.error?.message ?? payload.job.errorMessage;
      throw new Error(code === 'REVISION_CONFLICT' ? 'REVISION_CONFLICT' : message ?? '单页生成失败');
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error('单页生成超时');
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

const templateArtworkDataUriCache = new Map<string, string>();

async function loadTemplateArtworkDataUri(path: string) {
  const cached = templateArtworkDataUriCache.get(path);
  if (cached) {
    return cached;
  }

  const response = await fetch(path);
  if (!response.ok) {
    throw new Error('模板插画加载失败');
  }

  const dataUri = await readFileAsDataUrl(await response.blob());
  templateArtworkDataUriCache.set(path, dataUri);
  return dataUri;
}

function readFileAsDataUrl(file: Blob) {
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
  const sw = 320;
  const sh = (sw * SLIDE_HEIGHT_IN) / SLIDE_WIDTH_IN;
  const unresolvedComments = slide.comments?.filter((comment) => !comment.resolvedAt).length ?? 0;
  const scaleX = (x: number) => (x / SLIDE_WIDTH_IN) * sw;
  const scaleY = (y: number) => (y / SLIDE_HEIGHT_IN) * sh;
  const scaleW = (w: number) => (w / SLIDE_WIDTH_IN) * sw;
  const scaleH = (h: number) => (h / SLIDE_HEIGHT_IN) * sh;
  const textScale = sw / (SLIDE_WIDTH_IN * PX_PER_INCH);
  const elements = [...slide.elements].sort((left, right) => left.zIndex - right.zIndex);

  return (
    <button
      className={"slide-thumb" + (isActive ? " slide-thumb-active" : "")}
      data-testid="slide-thumbnail"
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        flexDirection: "column",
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
      {unresolvedComments > 0 ? (
        <span className="slide-comment-count" aria-label={`${unresolvedComments} 条未解决批注`}>
          {unresolvedComments}
        </span>
      ) : null}
      <div className="slide-thumb-viewport">
        <svg
          viewBox={"0 0 " + sw + " " + sh}
          width="100%"
          height="100%"
          aria-hidden="true"
          className="slide-thumb-canvas"
          style={{ display: "block" }}
          preserveAspectRatio="xMidYMid meet"
        >
        <rect width={sw} height={sh} fill={slide.background.type === "solid" ? slide.background.color : "#f9fafb"} />
        {elements.map((el) => {
          const x = scaleX(el.x);
          const y = scaleY(el.y);
          const width = scaleW(el.w);
          const height = scaleH(el.h);
          const centerX = x + width / 2;
          const centerY = y + height / 2;
          const transform = el.rotation ? `rotate(${el.rotation} ${centerX} ${centerY})` : undefined;

          if (el.type === "text") {
            const fontSize = Math.max(2.2, el.fontSize * textScale);
            const lineHeight = Math.max(fontSize * (el.lineHeight ?? 1.2), fontSize + 0.5);
            const maxLines = Math.max(1, Math.floor(height / lineHeight));
            const lines = getThumbnailTextLines(formatTextElementContent(el), width, fontSize, maxLines);
            const textAnchor = el.align === "center" ? "middle" : el.align === "right" ? "end" : "start";
            const textX = el.align === "center" ? centerX : el.align === "right" ? x + width : x;

            return (
              <text
                key={el.id}
                fill={el.color}
                fontFamily={el.fontFamily ?? 'Arial, sans-serif'}
                fontSize={fontSize}
                fontStyle={el.italic ? "italic" : "normal"}
                fontWeight={el.bold ? 700 : 400}
                opacity={el.opacity ?? 1}
                textAnchor={textAnchor}
                transform={transform}
              >
                {lines.map((line, index) => (
                  <tspan key={index} x={textX} y={y + fontSize + index * lineHeight}>
                    {line}
                  </tspan>
                ))}
              </text>
            );
          }
          if (el.type === "shape") {
            const shapeFill = el.fill ?? "transparent";
            const shapeStroke = el.stroke ?? "none";
            const strokeWidth = Math.max(0.35, scaleW(el.strokeWidth ?? 0));
            const rx = el.shape === "roundRect" ? Math.min(width, height, Math.max(2, scaleW(el.radius ?? 0.12))) : 0;
            if (el.shape === "line") {
              return (
                <line
                  key={el.id}
                  x1={x}
                  x2={x + width}
                  y1={y + height / 2}
                  y2={y + height / 2}
                  stroke={el.stroke ?? el.fill ?? "#64748b"}
                  strokeWidth={Math.max(strokeWidth, height)}
                  opacity={el.opacity ?? 1}
                  transform={transform}
                />
              );
            }
            return el.shape === "ellipse" ? (
              <ellipse
                key={el.id}
                cx={centerX}
                cy={centerY}
                rx={width / 2}
                ry={height / 2}
                fill={shapeFill}
                stroke={shapeStroke}
                strokeWidth={strokeWidth}
                opacity={el.opacity ?? 1}
                transform={transform}
              />
            ) : (
              <rect
                key={el.id}
                x={x}
                y={y}
                width={width}
                height={height}
                rx={rx}
                fill={shapeFill}
                stroke={shapeStroke}
                strokeWidth={strokeWidth}
                opacity={el.opacity ?? 1}
                transform={transform}
              />
            );
          }
          const clipId = `slide-thumb-${slide.id}-${el.id}`;
          return (
            <g key={el.id} opacity={el.opacity ?? 1} transform={transform}>
              <defs>
                <clipPath id={clipId}>
                  <rect x={x} y={y} width={width} height={height} />
                </clipPath>
              </defs>
              <rect x={x} y={y} width={width} height={height} fill="#e2e8f0" />
              {el.src.startsWith('data:') ? (
                <image
                  clipPath={`url(#${clipId})`}
                  height={height}
                  href={el.src}
                  preserveAspectRatio={el.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
                  width={width}
                  x={x}
                  y={y}
                />
              ) : null}
            </g>
          );
        })}
        </svg>
      </div>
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

function getThumbnailTextLines(text: string, width: number, fontSize: number, maxLines: number) {
  const maxCharacters = Math.max(1, Math.floor(width / Math.max(fontSize * 0.92, 1)));
  const sourceLines = text.replace(/\r/g, '').split('\n').filter(Boolean);
  const lines: string[] = [];

  for (const sourceLine of sourceLines) {
    for (let offset = 0; offset < sourceLine.length; offset += maxCharacters) {
      if (lines.length === maxLines) {
        return lines;
      }
      lines.push(sourceLine.slice(offset, offset + maxCharacters));
    }
  }

  return lines.slice(0, maxLines);
}

function SlidePreview({
  slide,
  editingElementId,
  selectedElementId,
  onBeginTransform,
  onBeginTextEdit,
  onFinishTextEdit,
  onTransform,
  onTextChange,
  onSelect
}: {
  slide: Slide;
  editingElementId: string | null;
  selectedElementId: string | null;
  onBeginTransform: () => void;
  onBeginTextEdit: (elementId: string) => void;
  onFinishTextEdit: () => void;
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
          isEditing={element.id === editingElementId}
          isSelected={element.id === selectedElementId}
          key={element.id}
          onBeginTransform={onBeginTransform}
          onBeginTextEdit={onBeginTextEdit}
          onFinishTextEdit={onFinishTextEdit}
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
  isEditing,
  isSelected,
  onBeginTransform,
  onBeginTextEdit,
  onFinishTextEdit,
  onTransform,
  onTextChange,
  onSelect
}: {
  element: DeckElement;
  isEditing: boolean;
  isSelected: boolean;
  onBeginTransform: () => void;
  onBeginTextEdit: (elementId: string) => void;
  onFinishTextEdit: () => void;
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
    onDoubleClick: (event: React.MouseEvent<HTMLDivElement>) => {
      if (element.type !== 'text') {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      onSelect(element.id);
      onBeginTextEdit(element.id);
    },
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        onSelect(element.id);
        if (element.type === 'text') {
          onBeginTextEdit(element.id);
        }
      } else if (event.key === ' ') {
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
      fontFamily: element.fontFamily
        ? element.fontFamily + ', "Noto Sans SC", "Noto Sans CJK SC", sans-serif'
        : '"Noto Sans SC", "Noto Sans CJK SC", sans-serif',
      fontWeight: element.bold ? 700 : 400,
      fontStyle: element.italic ? 'italic' : 'normal',
      lineHeight: element.lineHeight,
      textAlign: element.align ?? 'left'
    } as CSSProperties;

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
        {isEditing ? (
          <InlineTextEditor
            element={element}
            onChange={(text) => onTextChange(element.id, text)}
            onFinish={onFinishTextEdit}
            textStyle={textStyle}
          />
        ) : (
          formatTextElementContent(element)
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
  onChange,
  onFinish,
  textStyle
}: {
  element: TextElement;
  onChange: (text: string) => void;
  onFinish: () => void;
  textStyle: CSSProperties;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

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
      onBlur={onFinish}
      onChange={(event) => onChange(event.target.value)}
      onClick={(event) => event.stopPropagation()}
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
        <label>
          <input
            checked={Boolean(element.bullet)}
            onChange={(event) => onChange({ bullet: event.target.checked })}
            type="checkbox"
          />{' '}
          项目符号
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
