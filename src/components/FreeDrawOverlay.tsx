import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  MousePointer,
  PenTool,
  Highlighter,
  Zap,
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Eye,
  EyeOff,
  Check,
} from 'lucide-react';

export type DrawTool = 'select' | 'pen' | 'highlighter' | 'laser' | 'eraser';

export interface DrawPoint {
  x: number;
  y: number;
  time?: number;
}

export interface DrawStroke {
  id: string;
  tool: 'pen' | 'highlighter';
  color: string;
  width: number;
  points: DrawPoint[];
}

interface FreeDrawOverlayProps {
  isActive: boolean;
  onOpen?: () => void;
  onClose: () => void;
  onToast?: (message: string) => void;
}

const COLORS = [
  { id: 'charcoal', hex: '#1e293b', label: 'Dark' },
  { id: 'blue', hex: '#2563eb', label: 'Blue' },
  { id: 'emerald', hex: '#059669', label: 'Green' },
  { id: 'crimson', hex: '#dc2626', label: 'Red' },
  { id: 'amber', hex: '#d97706', label: 'Orange' },
  { id: 'violet', hex: '#7c3aed', label: 'Purple' },
  { id: 'yellow', hex: '#facc15', label: 'Yellow' },
  { id: 'white', hex: '#ffffff', label: 'White' },
];

const STROKE_WIDTHS = [
  { id: 'thin', value: 2, label: 'Thin (2px)' },
  { id: 'medium', value: 4, label: 'Med (4px)' },
  { id: 'bold', value: 8, label: 'Bold (8px)' },
];

function distanceToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function getStrokeBounds(points: DrawPoint[], padding = 10) {
  if (!points || points.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
  };
}

export const FreeDrawOverlay: React.FC<FreeDrawOverlayProps> = ({
  isActive,
  onOpen,
  onClose,
  onToast,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Tools & State
  const [currentTool, setCurrentTool] = useState<DrawTool>('pen');
  const [currentColor, setCurrentColor] = useState<string>('#2563eb');
  const [currentWidth, setCurrentWidth] = useState<number>(4);
  const [isVisible, setIsVisible] = useState<boolean>(true);
  const [selectedStrokeId, setSelectedStrokeId] = useState<string | null>(null);
  const [isHoveringStroke, setIsHoveringStroke] = useState<boolean>(false);

  // Stroke history for Undo/Redo
  const [strokes, setStrokes] = useState<DrawStroke[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const historyRef = useRef<DrawStroke[][]>([]);

  // Dragging / Moving state
  const isDraggingStrokeRef = useRef<boolean>(false);
  const dragStartPosRef = useRef<{ x: number; y: number } | null>(null);

  // Active stroke in progress
  const isDrawingRef = useRef<boolean>(false);
  const activeStrokeRef = useRef<DrawStroke | null>(null);

  // Laser pointer trail
  const laserPointsRef = useRef<DrawPoint[]>([]);
  const laserAnimFrameRef = useRef<number | null>(null);

  // Push new state to undo/redo history
  const pushToHistory = useCallback((newStrokes: DrawStroke[]) => {
    setHistoryIndex((prevIndex) => {
      const updated = historyRef.current.slice(0, prevIndex + 1);
      updated.push(JSON.parse(JSON.stringify(newStrokes)));
      historyRef.current = updated;
      return updated.length - 1;
    });
  }, []);

  // Quadratic curve smoothing
  const drawSmoothStroke = (ctx: CanvasRenderingContext2D, stroke: DrawStroke) => {
    const { points, tool, color, width } = stroke;
    if (!points || points.length === 0) return;

    ctx.save();

    if (tool === 'highlighter') {
      ctx.globalAlpha = 0.35;
      ctx.lineCap = 'square';
      ctx.lineJoin = 'miter';
      ctx.strokeStyle = color;
      ctx.lineWidth = width * 4.5;
    } else {
      ctx.globalAlpha = 1.0;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
    }

    ctx.beginPath();

    if (points.length === 1) {
      ctx.arc(points[0].x, points[0].y, width / 2, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
      return;
    }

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
  };

  // Draw selection bounding box with resize/move handles
  const drawSelectionBox = (ctx: CanvasRenderingContext2D, stroke: DrawStroke) => {
    const bounds = getStrokeBounds(stroke.points, 12);
    ctx.save();
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);

    // Corner handles
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 1.5;

    const corners = [
      { x: bounds.x, y: bounds.y },
      { x: bounds.x + bounds.width, y: bounds.y },
      { x: bounds.x, y: bounds.y + bounds.height },
      { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
    ];

    for (const c of corners) {
      ctx.fillRect(c.x - 4, c.y - 4, 8, 8);
      ctx.strokeRect(c.x - 4, c.y - 4, 8, 8);
    }

    ctx.restore();
  };

  // Redraw all strokes
  const redrawAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);

    if (!isVisible) return;

    // Draw all completed strokes
    for (const stroke of strokes) {
      drawSmoothStroke(ctx, stroke);
    }

    // Draw active stroke
    if (activeStrokeRef.current) {
      drawSmoothStroke(ctx, activeStrokeRef.current);
    }

    // Highlight selected stroke (only when toolbar is active)
    if (isActive && selectedStrokeId) {
      const selected = strokes.find((s) => s.id === selectedStrokeId);
      if (selected) {
        drawSelectionBox(ctx, selected);
      }
    }
  }, [strokes, isVisible, selectedStrokeId, isActive]);

  // Ensure canvas internal pixel buffer precisely tracks client dimensions and DPR
  const updateCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    if (rect.width > 0 && rect.height > 0) {
      const newWidth = Math.round(rect.width * dpr);
      const newHeight = Math.round(rect.height * dpr);
      if (canvas.width !== newWidth || canvas.height !== newHeight) {
        canvas.width = newWidth;
        canvas.height = newHeight;
        redrawAll();
      }
    }
  }, [redrawAll]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    updateCanvasSize();
    const ro = new ResizeObserver(() => {
      updateCanvasSize();
    });
    ro.observe(canvas);

    window.addEventListener('resize', updateCanvasSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateCanvasSize);
    };
  }, [updateCanvasSize]);

  useEffect(() => {
    redrawAll();
  }, [redrawAll]);

  // Laser Pointer Animation Loop
  const renderLaserTrail = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const now = performance.now();
    const TRAIL_DURATION = 650;

    laserPointsRef.current = laserPointsRef.current.filter(
      (p) => now - (p.time || 0) < TRAIL_DURATION
    );

    redrawAll();

    const points = laserPointsRef.current;
    if (points.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 1; i < points.length; i++) {
        const p1 = points[i - 1];
        const p2 = points[i];
        const age = now - (p2.time || 0);
        const opacity = Math.max(0, 1 - age / TRAIL_DURATION);

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineWidth = 6 * opacity;
        ctx.strokeStyle = `rgba(239, 68, 68, ${opacity * 0.9})`;
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 10;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineWidth = 2 * opacity;
        ctx.strokeStyle = `rgba(255, 255, 255, ${opacity})`;
        ctx.stroke();
      }

      ctx.restore();
    }

    if (points.length > 0) {
      laserAnimFrameRef.current = requestAnimationFrame(renderLaserTrail);
    }
  }, [redrawAll]);

  // Robust hit test for stroke selection
  const findStrokeAt = (x: number, y: number): DrawStroke | null => {
    for (let i = strokes.length - 1; i >= 0; i--) {
      const stroke = strokes[i];
      const bounds = getStrokeBounds(stroke.points, 18);
      if (
        x >= bounds.x &&
        x <= bounds.x + bounds.width &&
        y >= bounds.y &&
        y <= bounds.y + bounds.height
      ) {
        // 1. Point proximity check (generous 24px)
        const hitRadius = Math.max(24, stroke.width * 2 + 10);
        for (const pt of stroke.points) {
          if (Math.hypot(x - pt.x, y - pt.y) <= hitRadius) {
            return stroke;
          }
        }

        // 2. Line segment proximity check
        for (let j = 0; j < stroke.points.length - 1; j++) {
          const p1 = stroke.points[j];
          const p2 = stroke.points[j + 1];
          if (distanceToSegment(x, y, p1.x, p1.y, p2.x, p2.y) <= hitRadius) {
            return stroke;
          }
        }

        // 3. Compact bounded shape (circle, scribble, loop, checkmark < 350px)
        if (bounds.width < 350 && bounds.height < 350) {
          return stroke;
        }
      }
    }
    return null;
  };

  // Pointer Events
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isActive) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // 1. SELECT TOOL: Click to select, drag to move
    if (currentTool === 'select') {
      const clickedStroke = findStrokeAt(x, y);
      if (clickedStroke) {
        setSelectedStrokeId(clickedStroke.id);
        isDraggingStrokeRef.current = true;
        dragStartPosRef.current = { x, y };
        try {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
        } catch {}
      } else {
        setSelectedStrokeId(null);
      }
      return;
    }

    // 2. ERASER TOOL: Click/drag to remove strokes selectively
    if (currentTool === 'eraser') {
      eraseStrokesAt(x, y);
      isDrawingRef.current = true;
      try {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
      } catch {}
      return;
    }

    // 3. LASER POINTER
    if (currentTool === 'laser') {
      laserPointsRef.current = [{ x, y, time: performance.now() }];
      if (laserAnimFrameRef.current) cancelAnimationFrame(laserAnimFrameRef.current);
      laserAnimFrameRef.current = requestAnimationFrame(renderLaserTrail);
      isDrawingRef.current = true;
      return;
    }

    // 4. DRAWING: Pen or Highlighter
    setSelectedStrokeId(null);
    isDrawingRef.current = true;
    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}

    const newStroke: DrawStroke = {
      id: `stroke_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      tool: currentTool === 'highlighter' ? 'highlighter' : 'pen',
      color: currentColor,
      width: currentWidth,
      points: [{ x, y }],
    };
    activeStrokeRef.current = newStroke;
    redrawAll();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isActive) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Hover feedback in Select mode
    if (currentTool === 'select' && !isDraggingStrokeRef.current) {
      const hit = findStrokeAt(x, y);
      setIsHoveringStroke(!!hit);
    }

    // Moving a selected stroke
    if (currentTool === 'select' && isDraggingStrokeRef.current && selectedStrokeId && dragStartPosRef.current) {
      const dx = x - dragStartPosRef.current.x;
      const dy = y - dragStartPosRef.current.y;
      dragStartPosRef.current = { x, y };

      setStrokes((prev) =>
        prev.map((s) => {
          if (s.id !== selectedStrokeId) return s;
          return {
            ...s,
            points: s.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
          };
        })
      );
      return;
    }

    if (currentTool === 'laser') {
      laserPointsRef.current.push({ x, y, time: performance.now() });
      if (!laserAnimFrameRef.current) {
        laserAnimFrameRef.current = requestAnimationFrame(renderLaserTrail);
      }
      return;
    }

    if (!isDrawingRef.current) return;

    if (currentTool === 'eraser') {
      eraseStrokesAt(x, y);
      return;
    }

    if (activeStrokeRef.current) {
      activeStrokeRef.current.points.push({ x, y });
      redrawAll();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}

    // Finished moving selected stroke
    if (currentTool === 'select' && isDraggingStrokeRef.current) {
      isDraggingStrokeRef.current = false;
      dragStartPosRef.current = null;
      pushToHistory(strokes);
      return;
    }

    if (currentTool === 'laser') {
      isDrawingRef.current = false;
      return;
    }

    if (isDrawingRef.current && activeStrokeRef.current) {
      const finishedStroke = activeStrokeRef.current;
      if (finishedStroke.points.length > 0) {
        setStrokes((prev) => {
          const next = [...prev, finishedStroke];
          pushToHistory(next);
          return next;
        });
      }
      activeStrokeRef.current = null;
    }
    isDrawingRef.current = false;
  };

  // Erase strokes intersecting (x, y) selectively
  const eraseStrokesAt = (x: number, y: number, radius = 22) => {
    const remaining = strokes.filter((stroke) => {
      return !stroke.points.some((p) => {
        const dx = p.x - x;
        const dy = p.y - y;
        return Math.sqrt(dx * dx + dy * dy) < radius;
      });
    });

    if (remaining.length !== strokes.length) {
      setStrokes(remaining);
      pushToHistory(remaining);
      setSelectedStrokeId(null);
    }
  };

  // Undo / Redo
  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      const targetIndex = historyIndex - 1;
      const targetStrokes = historyRef.current[targetIndex] || [];
      setHistoryIndex(targetIndex);
      setStrokes(targetStrokes);
      setSelectedStrokeId(null);
    } else if (historyIndex === 0) {
      setHistoryIndex(-1);
      setStrokes([]);
      setSelectedStrokeId(null);
    }
  }, [historyIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndex < historyRef.current.length - 1) {
      const targetIndex = historyIndex + 1;
      const targetStrokes = historyRef.current[targetIndex] || [];
      setHistoryIndex(targetIndex);
      setStrokes(targetStrokes);
      setSelectedStrokeId(null);
    }
  }, [historyIndex]);

  // Selective stroke deletion
  const handleDeleteSelected = useCallback(() => {
    if (!selectedStrokeId) return;
    const remaining = strokes.filter((s) => s.id !== selectedStrokeId);
    setStrokes(remaining);
    pushToHistory(remaining);
    setSelectedStrokeId(null);
    onToast?.('Deleted selected drawing');
  }, [selectedStrokeId, strokes, pushToHistory, onToast]);

  const handleClearAll = () => {
    if (strokes.length === 0) return;
    setStrokes([]);
    pushToHistory([]);
    setSelectedStrokeId(null);
    onToast?.('Cleared all drawings');
  };

  // Keyboard Shortcuts: V (Select), P (Pen), H (Highlighter), K (Laser), E (Eraser), Backspace/Del (Delete), Esc (Close)
  useEffect(() => {
    if (!isActive) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;

      if (e.key === 'v' || e.key === 'V' || e.key === '1') setCurrentTool('select');
      if (e.key === 'p' || e.key === 'P' || e.key === '2') setCurrentTool('pen');
      if (e.key === 'h' || e.key === 'H' || e.key === '3') setCurrentTool('highlighter');
      if (e.key === 'k' || e.key === 'K' || e.key === '4') setCurrentTool('laser');
      if (e.key === 'e' || e.key === 'E' || e.key === '5') setCurrentTool('eraser');

      if (e.key === 'Backspace' || e.key === 'Delete') {
        handleDeleteSelected();
      }

      if (e.key === 'Escape') onClose();

      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, onClose, handleUndo, handleRedo, handleDeleteSelected]);

  // Selected stroke details for floating action pill
  const selectedStroke = selectedStrokeId ? strokes.find((s) => s.id === selectedStrokeId) : null;
  const selectedBounds = selectedStroke ? getStrokeBounds(selectedStroke.points, 12) : null;

  return (
    <div
      className={`absolute inset-0 z-30 select-none overflow-hidden ${
        isActive ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {/* HTML5 Canvas Surface */}
      <canvas
        ref={canvasRef}
        style={{ touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`w-full h-full ${
          !isActive
            ? 'pointer-events-none'
            : currentTool === 'select'
            ? selectedStrokeId
              ? 'cursor-move pointer-events-auto'
              : isHoveringStroke
              ? 'cursor-pointer pointer-events-auto'
              : 'cursor-default pointer-events-auto'
            : currentTool === 'laser'
            ? 'cursor-crosshair pointer-events-auto'
            : currentTool === 'eraser'
            ? 'cursor-cell pointer-events-auto'
            : 'cursor-crosshair pointer-events-auto'
        }`}
      />

      {/* Floating Excalidraw-Style Glass Toolbar (Only visible when isActive is true) */}
      {isActive && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 pointer-events-auto flex items-center gap-2 p-1.5 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-2xl animate-in fade-in slide-in-from-top-4 duration-200">
          {/* Tool Mode Buttons */}
          <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200">
            <button
              type="button"
              onClick={() => setCurrentTool('select')}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                currentTool === 'select'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Select & Move Tool (V / 1) - Click on any drawing to move or delete"
            >
              <MousePointer className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTool('pen');
                setSelectedStrokeId(null);
              }}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                currentTool === 'pen'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Pen Tool (P / 2) - Smooth vector sketch"
            >
              <PenTool className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTool('highlighter');
                setSelectedStrokeId(null);
              }}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                currentTool === 'highlighter'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Highlighter Tool (H / 3) - Semi-transparent markup"
            >
              <Highlighter className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTool('laser');
                setSelectedStrokeId(null);
              }}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                currentTool === 'laser'
                  ? 'bg-rose-600 text-white shadow-xs animate-pulse'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Laser Pointer (K / 4) - Glowing trail for presentations"
            >
              <Zap className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentTool('eraser');
                setSelectedStrokeId(null);
              }}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                currentTool === 'eraser'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Eraser (E / 5) - Drag over strokes to remove selectively"
            >
              <Eraser className="w-4 h-4" />
            </button>
          </div>

          {/* Color Palette (Active for Pen & Highlighter) */}
          {currentTool !== 'eraser' && currentTool !== 'laser' && (
            <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200">
              {COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCurrentColor(c.hex);
                    if (selectedStrokeId) {
                      setStrokes((prev) =>
                        prev.map((s) => (s.id === selectedStrokeId ? { ...s, color: c.hex } : s))
                      );
                      pushToHistory(strokes);
                    }
                  }}
                  className={`w-5 h-5 rounded-full border transition-all cursor-pointer ${
                    currentColor === c.hex
                      ? 'scale-125 ring-2 ring-indigo-500 ring-offset-1 border-white'
                      : 'border-slate-300 hover:scale-110'
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={c.label}
                />
              ))}
            </div>
          )}

          {/* Stroke Thickness */}
          {currentTool !== 'eraser' && currentTool !== 'laser' && (
            <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200">
              {STROKE_WIDTHS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    setCurrentWidth(w.value);
                    if (selectedStrokeId) {
                      setStrokes((prev) =>
                        prev.map((s) => (s.id === selectedStrokeId ? { ...s, width: w.value } : s))
                      );
                      pushToHistory(strokes);
                    }
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                    currentWidth === w.value
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                  title={w.label}
                >
                  {w.value}px
                </button>
              ))}
            </div>
          )}

          {/* History: Undo / Redo */}
          <div className="flex items-center gap-0.5 pr-1.5 border-r border-slate-200">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyIndex < 0}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer"
              title="Undo (⌘Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyIndex >= historyRef.current.length - 1}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer"
              title="Redo (⇧⌘Z)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            {/* Clear All */}
            <button
              type="button"
              onClick={handleClearAll}
              disabled={strokes.length === 0}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer"
              title="Clear All Drawings"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Visibility */}
          <div className="flex items-center gap-1 pr-1 border-r border-slate-200">
            <button
              type="button"
              onClick={() => setIsVisible(!isVisible)}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                isVisible ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-400 bg-slate-100'
              }`}
              title={isVisible ? 'Hide Drawings' : 'Show Drawings'}
            >
              {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Done / Close Toolbar Button */}
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
            title="Done (Drawings remain visible on diagram)"
          >
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span>Done</span>
          </button>
        </div>
      )}

      {/* Floating Selected Stroke Action Badge */}
      {isActive && selectedStroke && selectedBounds && (
        <div
          style={{
            position: 'absolute',
            left: `${Math.max(10, selectedBounds.x + selectedBounds.width / 2)}px`,
            top: `${Math.max(65, selectedBounds.y - 38)}px`,
            transform: 'translateX(-50%)',
          }}
          className="pointer-events-auto z-40 flex items-center gap-2 px-2.5 py-1 bg-white/95 backdrop-blur-md rounded-xl border border-indigo-200 shadow-xl text-slate-800 text-[11px] animate-in fade-in zoom-in-95 duration-100 select-none"
        >
          <span className="font-bold text-indigo-700 text-[10px] px-1.5 py-0.5 bg-indigo-50 rounded">
            Selected
          </span>
          <span className="text-slate-400 text-[10px]">Drag to move</span>
          <div className="w-[1px] h-3.5 bg-slate-200" />
          <button
            type="button"
            onClick={handleDeleteSelected}
            className="px-1.5 py-0.5 rounded text-rose-600 hover:bg-rose-50 font-bold flex items-center gap-1 transition-colors cursor-pointer"
            title="Delete this stroke (Backspace)"
          >
            <Trash2 className="w-3 h-3" />
            <span>Delete</span>
          </button>
        </div>
      )}

      {/* Floating Status Pill (when toolbar is active) */}
      {isActive && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 pointer-events-none px-3 py-1 bg-black/60 backdrop-blur-md rounded-full text-white text-[11px] font-medium shadow-lg flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>
            {currentTool === 'select'
              ? selectedStrokeId
                ? 'Selected: Drag to move, Backspace to delete'
                : 'Select tool (V) — click any drawing to move or delete selectively'
              : currentTool === 'laser'
              ? 'Laser Pointer (K) — move cursor to guide audience'
              : currentTool === 'highlighter'
              ? 'Highlighter mode (H) — annotate key services'
              : currentTool === 'eraser'
              ? 'Eraser mode (E) — drag over drawings to remove selectively'
              : 'Pencil mode (P) — sketch freely over your architecture'}
          </span>
          <span className="text-slate-300 text-[10px] pl-1 border-l border-white/20">
            Esc to exit
          </span>
        </div>
      )}

      {/* Persistent Drawing Layer Badge (When toolbar is closed, but drawings exist) */}
      {!isActive && strokes.length > 0 && isVisible && (
        <div className="absolute bottom-4 left-4 pointer-events-auto z-40">
          <button
            type="button"
            onClick={onOpen}
            className="flex items-center gap-2 px-3 py-1.5 bg-white/95 backdrop-blur-md hover:bg-white text-slate-700 hover:text-indigo-600 rounded-full border border-slate-200 shadow-lg text-[11px] font-bold transition-all hover:scale-105 cursor-pointer"
            title="Open drawing tools to add, move, or selectively erase drawings"
          >
            <PenTool className="w-3.5 h-3.5 text-indigo-600" />
            <span>Drawing Layer ({strokes.length})</span>
            <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-indigo-50 text-indigo-700">Edit</span>
          </button>
        </div>
      )}
    </div>
  );
};
