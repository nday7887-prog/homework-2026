import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Eraser,
  FlipHorizontal2,
  ImagePlus,
  PenTool,
  Redo2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  CropRect,
  DEFAULT_SIGNATURE_ADJUSTMENTS,
  SIG_CANVAS_HEIGHT,
  SIG_CANVAS_WIDTH,
  SIG_EXPORT_SCALE,
  SIG_LOGICAL_HEIGHT,
  SIG_LOGICAL_WIDTH,
  SignatureAdjustments,
  applyAdjustmentsToCanvas,
  cropAndReframeCanvas,
  detectContentBounds,
  exportTrimmedSignaturePng,
  hasVisibleInk,
  loadImageElement,
  readFileAsResizedDataUrl,
  renderImageCenteredToWorkingCanvas,
} from '../utils/signatureEditor';

export type SignatureModalMode = 'new' | 'edit';
type EditorTool = 'pen' | 'eraser' | 'crop' | 'adjust';

interface SignaturePadModalProps {
  open: boolean;
  mode: SignatureModalMode;
  initialSignature?: string;
  initialFile?: File | null;
  teacherName?: string;
  signatureHeight?: number;
  onClose: () => void;
  onSaveSignature: (dataUrl: string) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

interface Point {
  x: number;
  y: number;
}

const INK_COLORS = [
  { label: 'ខៀវចាស់', value: '#1e3a8a' },
  { label: 'ខៀវភ្លឺ', value: '#1d4ed8' },
  { label: 'ខ្មៅ', value: '#0f172a' },
  { label: 'ក្រហម', value: '#b91c1c' },
];

const PEN_WIDTHS = [
  { label: 'ស្តើង', value: 2.4 },
  { label: 'មធ្យម', value: 3.8 },
  { label: 'ក្រាស់', value: 5.5 },
  { label: 'ក្រាស់ខ្លាំង', value: 7.5 },
];

const ERASER_WIDTHS = [
  { label: 'តូច', value: 12 },
  { label: 'មធ្យម', value: 22 },
  { label: 'ធំ', value: 36 },
];

const RECOLOR_OPTIONS = [
  { label: 'ពណ៌ដើម', value: 'original', swatch: '' },
  { label: 'ខៀវចាស់', value: '#1e3a8a', swatch: '#1e3a8a' },
  { label: 'ខៀវភ្លឺ', value: '#1d4ed8', swatch: '#1d4ed8' },
  { label: 'ខ្មៅ', value: '#0f172a', swatch: '#0f172a' },
];

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e';

function drawSmoothStroke(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  color: string,
  width: number,
  scale: number,
  isEraser = false
) {
  if (points.length === 0) return;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
  ctx.strokeStyle = isEraser ? 'rgba(0,0,0,1)' : color;
  ctx.fillStyle = isEraser ? 'rgba(0,0,0,1)' : color;
  ctx.lineWidth = width;

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

function checkHasTransparentEdge(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const { width, height } = canvas;
  const corners = [
    ctx.getImageData(2, 2, 1, 1).data[3],
    ctx.getImageData(Math.max(0, width - 3), 2, 1, 1).data[3],
    ctx.getImageData(2, Math.max(0, height - 3), 1, 1).data[3],
    ctx.getImageData(Math.max(0, width - 3), Math.max(0, height - 3), 1, 1).data[3],
  ];
  return corners.some((alpha) => alpha < 220);
}

export const SignaturePadModal: React.FC<SignaturePadModalProps> = ({
  open,
  mode,
  initialSignature,
  initialFile,
  teacherName,
  signatureHeight = 64,
  onClose,
  onSaveSignature,
  onNotify,
}) => {
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropContainerRef = useRef<HTMLDivElement | null>(null);

  const activePointsRef = useRef<Point[]>([]);
  const isDrawingRef = useRef(false);
  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef<number>(-1);
  const adjustSourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const adjustDirtyRef = useRef<boolean>(false);

  const [tool, setTool] = useState<EditorTool>('pen');
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].value);
  const [penWidth, setPenWidth] = useState<number>(PEN_WIDTHS[1].value);
  const [eraserWidth, setEraserWidth] = useState<number>(ERASER_WIDTHS[1].value);
  const [historyMeta, setHistoryMeta] = useState({ index: -1, length: 0 });
  const [hasContent, setHasContent] = useState(false);
  const [previewThumb, setPreviewThumb] = useState<string>('');
  const [adjustments, setAdjustments] = useState<SignatureAdjustments>(
    DEFAULT_SIGNATURE_ADJUSTMENTS
  );

  const [cropRect, setCropRect] = useState<CropRect>({
    x: 0.1,
    y: 0.1,
    w: 0.8,
    h: 0.8,
  });
  const cropDragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startRect: CropRect;
  } | null>(null);

  const syncPreviewFromCanvas = useCallback(() => {
    const canvas = workCanvasRef.current;
    if (!canvas) return;
    const contentPresent = hasVisibleInk(canvas);
    setHasContent(contentPresent);
    if (contentPresent) {
      setPreviewThumb(exportTrimmedSignaturePng(canvas));
    } else {
      setPreviewThumb('');
    }
  }, []);

  const pushSnapshot = useCallback(() => {
    const canvas = workCanvasRef.current;
    if (!canvas) return;
    const snap = canvas.toDataURL('image/png');
    const truncated = historyRef.current.slice(0, historyIdxRef.current + 1);
    const next = [...truncated, snap].slice(-25);
    historyRef.current = next;
    historyIdxRef.current = next.length - 1;
    setHistoryMeta({ index: historyIdxRef.current, length: next.length });
    syncPreviewFromCanvas();
  }, [syncPreviewFromCanvas]);

  const restoreCanvasFromDataUrl = useCallback(
    async (dataUrl: string) => {
      const canvas = workCanvasRef.current;
      if (!canvas) return;
      if (canvas.width !== SIG_CANVAS_WIDTH || canvas.height !== SIG_CANVAS_HEIGHT) {
        canvas.width = SIG_CANVAS_WIDTH;
        canvas.height = SIG_CANVAS_HEIGHT;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
      if (dataUrl) {
        const img = await loadImageElement(dataUrl);
        ctx.drawImage(img, 0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
      }
      syncPreviewFromCanvas();
    },
    [syncPreviewFromCanvas]
  );

  const commitAdjustmentsIfNeeded = useCallback(() => {
    if (adjustSourceCanvasRef.current && adjustDirtyRef.current) {
      adjustDirtyRef.current = false;
      adjustSourceCanvasRef.current = null;
      setAdjustments(DEFAULT_SIGNATURE_ADJUSTMENTS);
      pushSnapshot();
      return true;
    }
    adjustSourceCanvasRef.current = null;
    adjustDirtyRef.current = false;
    setAdjustments(DEFAULT_SIGNATURE_ADJUSTMENTS);
    return false;
  }, [pushSnapshot]);

  const loadSourceFileIntoEditor = useCallback(
    async (file: File) => {
      try {
        const resizedDataUrl = await readFileAsResizedDataUrl(file, 1400);
        const centeredCanvas = await renderImageCenteredToWorkingCanvas(resizedDataUrl, 0.08);
        const alreadyTransparent = checkHasTransparentEdge(centeredCanvas);
        const initialBgClean = alreadyTransparent ? 0 : 48;

        const workCanvas = workCanvasRef.current;
        if (!workCanvas) return;
        workCanvas.width = SIG_CANVAS_WIDTH;
        workCanvas.height = SIG_CANVAS_HEIGHT;

        const initialAdj: SignatureAdjustments = {
          ...DEFAULT_SIGNATURE_ADJUSTMENTS,
          bgClean: initialBgClean,
        };

        adjustSourceCanvasRef.current = centeredCanvas;
        adjustDirtyRef.current = true;
        applyAdjustmentsToCanvas(centeredCanvas, workCanvas, initialAdj);
        setAdjustments(initialAdj);
        setTool('adjust');

        // Push initial raw-upload baseline so Undo works cleanly
        const snap = workCanvas.toDataURL('image/png');
        historyRef.current = [snap];
        historyIdxRef.current = 0;
        setHistoryMeta({ index: 0, length: 1 });
        syncPreviewFromCanvas();
      } catch {
        onNotify('មិនអាចអានរូបភាពហត្ថលេខាបានទេ!', 'error');
      }
    },
    [onNotify, syncPreviewFromCanvas]
  );

  // Initialize working & live canvases whenever modal opens
  useEffect(() => {
    if (!open) return;

    const workCanvas = workCanvasRef.current;
    const liveCanvas = liveCanvasRef.current;
    if (workCanvas) {
      workCanvas.width = SIG_CANVAS_WIDTH;
      workCanvas.height = SIG_CANVAS_HEIGHT;
      const wCtx = workCanvas.getContext('2d');
      wCtx?.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
    }
    if (liveCanvas) {
      liveCanvas.width = SIG_CANVAS_WIDTH;
      liveCanvas.height = SIG_CANVAS_HEIGHT;
      const lCtx = liveCanvas.getContext('2d');
      lCtx?.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
    }

    adjustSourceCanvasRef.current = null;
    adjustDirtyRef.current = false;
    setAdjustments(DEFAULT_SIGNATURE_ADJUSTMENTS);
    isDrawingRef.current = false;
    activePointsRef.current = [];

    if (initialFile) {
      void loadSourceFileIntoEditor(initialFile);
      return;
    }

    if (mode === 'edit' && initialSignature) {
      setTool('pen');
      void (async () => {
        try {
          const centered = await renderImageCenteredToWorkingCanvas(initialSignature, 0.12);
          const canvas = workCanvasRef.current;
          const ctx = canvas?.getContext('2d');
          if (canvas && ctx) {
            ctx.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
            ctx.drawImage(centered, 0, 0);
            const snap = canvas.toDataURL('image/png');
            historyRef.current = [snap];
            historyIdxRef.current = 0;
            setHistoryMeta({ index: 0, length: 1 });
            syncPreviewFromCanvas();
          }
        } catch {
          historyRef.current = [];
          historyIdxRef.current = -1;
          setHistoryMeta({ index: -1, length: 0 });
          syncPreviewFromCanvas();
        }
      })();
    } else {
      setTool('pen');
      const blankSnap = workCanvas ? workCanvas.toDataURL('image/png') : '';
      historyRef.current = blankSnap ? [blankSnap] : [];
      historyIdxRef.current = blankSnap ? 0 : -1;
      setHistoryMeta({
        index: historyIdxRef.current,
        length: historyRef.current.length,
      });
      syncPreviewFromCanvas();
    }
  }, [open, mode, initialSignature, initialFile, loadSourceFileIntoEditor, syncPreviewFromCanvas]);

  const switchTool = (nextTool: EditorTool) => {
    if (nextTool === tool) return;
    if (tool === 'adjust') {
      commitAdjustmentsIfNeeded();
    }
    if (nextTool === 'adjust') {
      const workCanvas = workCanvasRef.current;
      if (workCanvas) {
        const clone = document.createElement('canvas');
        clone.width = SIG_CANVAS_WIDTH;
        clone.height = SIG_CANVAS_HEIGHT;
        clone.getContext('2d')?.drawImage(workCanvas, 0, 0);
        adjustSourceCanvasRef.current = clone;
        adjustDirtyRef.current = false;
        setAdjustments(DEFAULT_SIGNATURE_ADJUSTMENTS);
      }
    } else if (nextTool === 'crop') {
      const workCanvas = workCanvasRef.current;
      const detected = workCanvas ? detectContentBounds(workCanvas) : null;
      setCropRect(
        detected || {
          x: 0.1,
          y: 0.1,
          w: 0.8,
          h: 0.8,
        }
      );
    }
    setTool(nextTool);
  };

  const updateAdjustment = (patch: Partial<SignatureAdjustments>) => {
    const src = adjustSourceCanvasRef.current;
    const workCanvas = workCanvasRef.current;
    if (!src || !workCanvas) return;
    setAdjustments((prev) => {
      const next = { ...prev, ...patch };
      applyAdjustmentsToCanvas(src, workCanvas, next);
      adjustDirtyRef.current = true;
      syncPreviewFromCanvas();
      return next;
    });
  };

  const handleApplyAdjust = () => {
    commitAdjustmentsIfNeeded();
    setTool('pen');
  };

  const handleDiscardAdjust = () => {
    const src = adjustSourceCanvasRef.current;
    const workCanvas = workCanvasRef.current;
    if (src && workCanvas) {
      const ctx = workCanvas.getContext('2d');
      ctx?.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
      ctx?.drawImage(src, 0, 0);
      syncPreviewFromCanvas();
    }
    adjustSourceCanvasRef.current = null;
    adjustDirtyRef.current = false;
    setAdjustments(DEFAULT_SIGNATURE_ADJUSTMENTS);
    setTool('pen');
  };

  const handleUndo = () => {
    if (tool === 'adjust') {
      handleDiscardAdjust();
      return;
    }
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    setHistoryMeta({
      index: historyIdxRef.current,
      length: historyRef.current.length,
    });
    void restoreCanvasFromDataUrl(historyRef.current[historyIdxRef.current]);
  };

  const handleRedo = () => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    setHistoryMeta({
      index: historyIdxRef.current,
      length: historyRef.current.length,
    });
    void restoreCanvasFromDataUrl(historyRef.current[historyIdxRef.current]);
  };

  const handleClear = () => {
    adjustSourceCanvasRef.current = null;
    adjustDirtyRef.current = false;
    setAdjustments(DEFAULT_SIGNATURE_ADJUSTMENTS);
    const workCanvas = workCanvasRef.current;
    const liveCanvas = liveCanvasRef.current;
    workCanvas?.getContext('2d')?.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
    liveCanvas?.getContext('2d')?.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
    pushSnapshot();
    if (tool === 'crop' || tool === 'adjust') {
      setTool('pen');
    }
  };

  const handleAutoTrim = () => {
    const workCanvas = workCanvasRef.current;
    if (!workCanvas) return;
    const bounds = detectContentBounds(workCanvas);
    if (!bounds) {
      onNotify('មិនទាន់មានហត្ថលេខាសម្រាប់កាត់តម្រឹមទេ!', 'info');
      return;
    }
    setCropRect(bounds);
  };

  const handleApplyCrop = () => {
    const workCanvas = workCanvasRef.current;
    if (!workCanvas) return;
    const croppedCanvas = cropAndReframeCanvas(workCanvas, cropRect, 0.08);
    if (!croppedCanvas) return;
    const ctx = workCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
    ctx.drawImage(croppedCanvas, 0, 0);
    pushSnapshot();
    setTool('pen');
    onNotify('បានកាត់តម្រឹមហត្ថលេខារួចរាល់!');
  };

  // Pointer drawing handlers (Pen & Eraser)
  const getLogicalPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = liveCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * SIG_LOGICAL_WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * SIG_LOGICAL_HEIGHT,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool !== 'pen' && tool !== 'eraser') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getLogicalPoint(e);
    activePointsRef.current = [pt];
    isDrawingRef.current = true;

    if (tool === 'eraser') {
      const workCtx = workCanvasRef.current?.getContext('2d');
      if (workCtx) {
        drawSmoothStroke(workCtx, [pt], '#000000', eraserWidth, SIG_EXPORT_SCALE, true);
      }
    } else {
      const liveCtx = liveCanvasRef.current?.getContext('2d');
      if (liveCtx) {
        liveCtx.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
        drawSmoothStroke(liveCtx, [pt], inkColor, penWidth, SIG_EXPORT_SCALE, false);
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    if (tool !== 'pen' && tool !== 'eraser') return;
    e.preventDefault();

    const pt = getLogicalPoint(e);
    const pts = activePointsRef.current;
    const last = pts[pts.length - 1];
    if (Math.hypot(pt.x - last.x, pt.y - last.y) < 1.1) return;
    pts.push(pt);

    if (tool === 'eraser') {
      const workCtx = workCanvasRef.current?.getContext('2d');
      if (workCtx && pts.length >= 2) {
        const prev = pts[pts.length - 2];
        drawSmoothStroke(
          workCtx,
          [prev, pt],
          '#000000',
          eraserWidth,
          SIG_EXPORT_SCALE,
          true
        );
      }
    } else {
      const liveCtx = liveCanvasRef.current?.getContext('2d');
      if (liveCtx) {
        liveCtx.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
        drawSmoothStroke(liveCtx, pts, inkColor, penWidth, SIG_EXPORT_SCALE, false);
      }
    }
  };

  const handleCanvasPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pts = activePointsRef.current;
    activePointsRef.current = [];

    if (tool === 'pen' && pts.length > 0) {
      const workCtx = workCanvasRef.current?.getContext('2d');
      const liveCtx = liveCanvasRef.current?.getContext('2d');
      if (workCtx) {
        drawSmoothStroke(workCtx, pts, inkColor, penWidth, SIG_EXPORT_SCALE, false);
      }
      liveCtx?.clearRect(0, 0, SIG_CANVAS_WIDTH, SIG_CANVAS_HEIGHT);
    }
    if (pts.length > 0) {
      pushSnapshot();
    }
  };

  // Crop Overlay Drag Handlers
  const startCropDrag = (handle: DragHandle, e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    cropDragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startRect: { ...cropRect },
    };
  };

  const moveCropDrag = (e: React.PointerEvent<HTMLElement>) => {
    const drag = cropDragRef.current;
    const container = cropContainerRef.current;
    if (!drag || !container) return;
    e.preventDefault();
    const bounds = container.getBoundingClientRect();
    const dx = (e.clientX - drag.startX) / Math.max(1, bounds.width);
    const dy = (e.clientY - drag.startY) / Math.max(1, bounds.height);
    const s = drag.startRect;
    const minSize = 0.08;

    let { x, y, w, h } = s;

    if (drag.handle === 'move') {
      x = Math.max(0, Math.min(1 - w, s.x + dx));
      y = Math.max(0, Math.min(1 - h, s.y + dy));
    } else {
      if (drag.handle.includes('w')) {
        const right = s.x + s.w;
        const nextX = Math.max(0, Math.min(right - minSize, s.x + dx));
        w = right - nextX;
        x = nextX;
      }
      if (drag.handle.includes('e')) {
        w = Math.max(minSize, Math.min(1 - x, s.w + dx));
      }
      if (drag.handle.includes('n')) {
        const bottom = s.y + s.h;
        const nextY = Math.max(0, Math.min(bottom - minSize, s.y + dy));
        h = bottom - nextY;
        y = nextY;
      }
      if (drag.handle.includes('s')) {
        h = Math.max(minSize, Math.min(1 - y, s.h + dy));
      }
    }

    setCropRect({ x, y, w, h });
  };

  const endCropDrag = () => {
    cropDragRef.current = null;
  };

  const handleUploadImageInsideModal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await loadSourceFileIntoEditor(file);
  };

  const handleSave = () => {
    if (tool === 'adjust') {
      commitAdjustmentsIfNeeded();
    }
    let targetCanvas = workCanvasRef.current;
    if (!targetCanvas || !hasVisibleInk(targetCanvas)) {
      onNotify('សូមចុះហត្ថលេខា ឬបញ្ចូលរូបភាពជាមុនសិន!', 'error');
      return;
    }
    if (tool === 'crop') {
      const cropped = cropAndReframeCanvas(targetCanvas, cropRect, 0.08);
      if (cropped && hasVisibleInk(cropped)) {
        targetCanvas = cropped;
      }
    }
    const trimmedPng = exportTrimmedSignaturePng(targetCanvas);
    if (!trimmedPng) {
      onNotify('សូមចុះហត្ថលេខាឱ្យបានច្បាស់ជាមុនសិន!', 'error');
      return;
    }
    onSaveSignature(trimmedPng);
    onClose();
  };

  if (!open) return null;

  const canUndo = historyMeta.index > 0 || tool === 'adjust';
  const canRedo = historyMeta.index < historyMeta.length - 1;

  return (
    <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl max-w-2xl w-full max-h-[94dvh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-700 to-indigo-700 px-4 sm:px-5 py-3 flex items-center justify-between text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-white/20 p-2 rounded-xl shrink-0">
              <PenTool className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base truncate">
                {mode === 'edit' || initialFile
                  ? 'កែសម្រួលហត្ថលេខាគ្រូបង្រៀន'
                  : 'ចុះហត្ថលេខាគ្រូបង្រៀនឌីជីថល'}
              </h3>
              <p className="text-[11px] text-blue-100 truncate">
                គូរបន្ថែម · លុបចំណុចលើស · កាត់តម្រឹម · បង្វិល · ប្តូរពណ៌ទឹកប៊ិច
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-white/80 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
            aria-label="បិទ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5">
          {/* Primary Tool Tabs + History Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 overflow-x-auto">
              <button
                type="button"
                onClick={() => switchTool('pen')}
                className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tool === 'pen'
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>ប៊ិចគូរ</span>
              </button>

              <button
                type="button"
                onClick={() => switchTool('eraser')}
                className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tool === 'eraser'
                    ? 'bg-white text-rose-600 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>ជ័រលុប</span>
              </button>

              <button
                type="button"
                onClick={() => switchTool('crop')}
                className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tool === 'crop'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Crop className="w-3.5 h-3.5" />
                <span>កាត់តម្រឹម</span>
              </button>

              <button
                type="button"
                onClick={() => switchTool('adjust')}
                className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tool === 'adjust'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>កែរូប និងពណ៌</span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!canUndo}
                onClick={handleUndo}
                className="min-w-[36px] min-h-[36px] px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                title="ថយក្រោយ (Undo)"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ថយ</span>
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={handleRedo}
                className="min-w-[36px] min-h-[36px] px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                title="ធ្វើវិញ (Redo)"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">វិញ</span>
              </button>
              <button
                type="button"
                disabled={!hasContent}
                onClick={handleClear}
                className="min-h-[36px] px-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-xs font-semibold text-rose-600 flex items-center gap-1 cursor-pointer"
                title="សម្អាតទាំងអស់"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>សម្អាត</span>
              </button>
            </div>
          </div>

          {/* Contextual Sub-toolbar */}
          {tool === 'pen' && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-600 mr-0.5">
                  ទឹកប៊ិច៖
                </span>
                {INK_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setInkColor(c.value)}
                    className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                      inkColor === c.value
                        ? 'bg-white border-indigo-500 text-slate-900 shadow-2xs'
                        : 'bg-transparent border-transparent text-slate-600 hover:bg-white/70'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: c.value }}
                    />
                    <span>{c.label}</span>
                  </button>
                ))}
                <label
                  className="min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                  title="រើសពណ៌ផ្សេង"
                >
                  <input
                    type="color"
                    value={inkColor}
                    onChange={(e) => setInkColor(e.target.value)}
                    className="w-4 h-4 border-0 p-0 bg-transparent cursor-pointer"
                  />
                  <span>ផ្សេង</span>
                </label>
              </div>

              <div className="flex items-center gap-1">
                {PEN_WIDTHS.map((w) => (
                  <button
                    key={w.label}
                    type="button"
                    onClick={() => setPenWidth(w.value)}
                    className={`min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      penWidth === w.value
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tool === 'eraser' && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-rose-50/70 border border-rose-200 rounded-xl p-2.5">
              <div className="flex items-center gap-1.5 text-xs text-rose-700 font-medium">
                <Eraser className="w-4 h-4 shrink-0" />
                <span>អូសលើផ្ទាំងហត្ថលេខាដើម្បីលុបស្នាមលើស ឬផ្នែកដែលមិនត្រូវការ</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-[11px] text-slate-600 mr-1">ទំហំលុប៖</span>
                {ERASER_WIDTHS.map((w) => (
                  <button
                    key={w.label}
                    type="button"
                    onClick={() => setEraserWidth(w.value)}
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      eraserWidth === w.value
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'bg-white border-rose-200 text-slate-700 hover:bg-rose-50'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tool === 'crop' && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/80 border border-indigo-200 rounded-xl p-2.5">
              <span className="text-xs font-medium text-indigo-800">
                ទាញស៊ុមខៀវដើម្បីកាត់យកតែផ្នែកហត្ថលេខាដែលត្រូវការ
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAutoTrim}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-indigo-200 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold cursor-pointer"
                >
                  តម្រឹមស្វ័យប្រវត្តិ
                </button>
                <button
                  type="button"
                  onClick={handleApplyCrop}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>អនុវត្តការកាត់</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTool('pen')}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                >
                  បោះបង់
                </button>
              </div>
            </div>
          )}

          {tool === 'adjust' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-3">
              {/* Rotate / Flip / Recolor row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateAdjustment({ quarterTurns: (adjustments.quarterTurns + 3) % 4 })
                    }
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                    title="បង្វិលឆ្វេង 90°"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>បង្វិល -90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateAdjustment({ quarterTurns: (adjustments.quarterTurns + 1) % 4 })
                    }
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                    title="បង្វិលស្តាំ 90°"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>បង្វិល +90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateAdjustment({ flipX: !adjustments.flipX })}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                      adjustments.flipX
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-700'
                    }`}
                    title="ត្រឡប់ឆ្វេង-ស្តាំ"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    <span>ត្រឡប់</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 mr-1">
                    ពណ៌ទឹកប៊ិច៖
                  </span>
                  {RECOLOR_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateAdjustment({ recolorHex: opt.value })}
                      className={`min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 border cursor-pointer ${
                        adjustments.recolorHex === opt.value
                          ? 'bg-white border-indigo-500 text-slate-900 shadow-2xs'
                          : 'bg-white/60 border-slate-200 text-slate-600 hover:bg-white'
                      }`}
                    >
                      {opt.swatch && (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: opt.swatch }}
                        />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Precision Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1">
                    <span>លុបផ្ទៃខាងក្រោយ (ក្រដាសស)</span>
                    <span className="tabular-nums text-indigo-700">{adjustments.bgClean}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={adjustments.bgClean}
                    onChange={(e) =>
                      updateAdjustment({ bgClean: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1">
                    <span>ភាពច្បាស់ / ដិតទឹកប៊ិច</span>
                    <span className="tabular-nums text-indigo-700">{adjustments.inkContrast}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={adjustments.inkContrast}
                    onChange={(e) =>
                      updateAdjustment({ inkContrast: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1">
                    <span>តម្រង់មុំបង្វិល</span>
                    <span className="tabular-nums text-indigo-700">
                      {adjustments.angleDeg > 0 ? `+${adjustments.angleDeg}°` : `${adjustments.angleDeg}°`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-20}
                    max={20}
                    step={1}
                    value={adjustments.angleDeg}
                    onChange={(e) =>
                      updateAdjustment({ angleDeg: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1">
                    <span>ពង្រីក / បង្រួមហត្ថលេខា</span>
                    <span className="tabular-nums text-indigo-700">{adjustments.scalePct}%</span>
                  </div>
                  <input
                    type="range"
                    min={55}
                    max={145}
                    step={5}
                    value={adjustments.scalePct}
                    onChange={(e) =>
                      updateAdjustment({ scalePct: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleDiscardAdjust}
                  className="min-h-[32px] px-3 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  ត្រឡប់ដើម
                </button>
                <button
                  type="button"
                  onClick={handleApplyAdjust}
                  className="min-h-[32px] px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>អនុវត្តការកែ</span>
                </button>
              </div>
            </div>
          )}

          {/* Main Layered Signature Canvas Stage */}
          <div
            ref={cropContainerRef}
            className="relative rounded-2xl border-2 border-dashed border-slate-300 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px] bg-white overflow-hidden select-none"
          >
            {/* Guide baseline */}
            <div className="pointer-events-none absolute left-6 right-6 bottom-10 border-b border-slate-300/80" />

            {!hasContent && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                ចុះហត្ថលេខានៅទីនេះ ឬបញ្ចូលរូបភាពដើម្បីកែសម្រួល...
              </div>
            )}

            {/* Working Canvas */}
            <canvas
              ref={workCanvasRef}
              className="w-full aspect-[7/3] block touch-none"
            />

            {/* Live Stroke Overlay Canvas (handles pointer capture for pen & eraser) */}
            <canvas
              ref={liveCanvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className={`absolute inset-0 w-full h-full block touch-none ${
                tool === 'eraser'
                  ? 'cursor-cell'
                  : tool === 'pen'
                  ? 'cursor-crosshair'
                  : 'pointer-events-none'
              }`}
            />

            {/* Interactive Crop Box Overlay */}
            {tool === 'crop' && (
              <div className="absolute inset-0 touch-none">
                {/* Darkened outside masks */}
                <div
                  className="absolute bg-slate-900/45 pointer-events-none"
                  style={{ left: 0, top: 0, right: 0, height: `${cropRect.y * 100}%` }}
                />
                <div
                  className="absolute bg-slate-900/45 pointer-events-none"
                  style={{
                    left: 0,
                    top: `${(cropRect.y + cropRect.h) * 100}%`,
                    right: 0,
                    bottom: 0,
                  }}
                />
                <div
                  className="absolute bg-slate-900/45 pointer-events-none"
                  style={{
                    left: 0,
                    top: `${cropRect.y * 100}%`,
                    width: `${cropRect.x * 100}%`,
                    height: `${cropRect.h * 100}%`,
                  }}
                />
                <div
                  className="absolute bg-slate-900/45 pointer-events-none"
                  style={{
                    left: `${(cropRect.x + cropRect.w) * 100}%`,
                    top: `${cropRect.y * 100}%`,
                    right: 0,
                    height: `${cropRect.h * 100}%`,
                  }}
                />

                {/* Draggable Crop Box */}
                <div
                  onPointerDown={(e) => startCropDrag('move', e)}
                  onPointerMove={moveCropDrag}
                  onPointerUp={endCropDrag}
                  onPointerCancel={endCropDrag}
                  className="absolute border-2 border-indigo-500 cursor-move touch-none"
                  style={{
                    left: `${cropRect.x * 100}%`,
                    top: `${cropRect.y * 100}%`,
                    width: `${cropRect.w * 100}%`,
                    height: `${cropRect.h * 100}%`,
                  }}
                >
                  {/* Corner handles */}
                  {(['nw', 'ne', 'sw', 'se'] as const).map((handle) => {
                    const posClass =
                      handle === 'nw'
                        ? '-top-2.5 -left-2.5 cursor-nwse-resize'
                        : handle === 'ne'
                        ? '-top-2.5 -right-2.5 cursor-nesw-resize'
                        : handle === 'sw'
                        ? '-bottom-2.5 -left-2.5 cursor-nesw-resize'
                        : '-bottom-2.5 -right-2.5 cursor-nwse-resize';
                    return (
                      <div
                        key={handle}
                        onPointerDown={(e) => startCropDrag(handle, e)}
                        onPointerMove={moveCropDrag}
                        onPointerUp={endCropDrag}
                        onPointerCancel={endCropDrag}
                        className={`absolute w-5 h-5 rounded-full bg-white border-2 border-indigo-600 shadow-sm touch-none ${posClass}`}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Live A4 Placement Preview Strip (showing teacher name 1/3 below and shifted 1/3 right of signature) */}
          {previewThumb && (() => {
            const clampedH = Math.round(Math.max(36, Math.min(120, signatureHeight)));
            const gapPx = Math.round(clampedH / 3);
            return (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                <div className="text-[11px] font-semibold text-slate-600">
                  ទម្រង់បង្ហាញលើក្រដាស A4
                  {teacherName ? ' (ឈ្មោះនៅខាងក្រោម និងខិតស្តាំ ១/៣)' : ''}៖
                </div>
                <div className="bg-white border border-slate-200 rounded-lg px-8 py-2 flex flex-col items-center justify-end min-w-[200px]">
                  <div className="inline-flex flex-col items-center">
                    <div className="relative inline-block">
                      <img
                        src={previewThumb}
                        alt="ទម្រង់ហត្ថលេខាលើ A4"
                        style={{
                          height: `${clampedH}px`,
                          maxWidth: `${Math.round(clampedH * 2.8)}px`,
                        }}
                        className="block object-contain"
                      />
                      {teacherName && (
                        <div
                          style={{
                            top: `calc(100% + ${gapPx}px)`,
                            left: '83.333%',
                            transform: 'translateX(-50%)',
                          }}
                          className="absolute text-xs font-bold text-slate-900 whitespace-nowrap px-1"
                        >
                          {teacherName}
                        </div>
                      )}
                    </div>
                    {teacherName && (
                      <div
                        aria-hidden="true"
                        style={{ marginTop: `${gapPx}px` }}
                        className="text-xs font-bold whitespace-nowrap px-1 invisible select-none pointer-events-none"
                      >
                        {teacherName}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Footer Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="min-h-[40px] px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-indigo-700 flex items-center gap-1.5 cursor-pointer">
              <ImagePlus className="w-4 h-4" />
              <span>បញ្ចូលរូបភាព</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleUploadImageInsideModal}
                className="hidden"
              />
            </label>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                បោះបង់
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>រក្សាទុកហត្ថលេខា</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
