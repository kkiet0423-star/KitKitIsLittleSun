import React, { useRef } from 'react';
import {
  CircleDot,
  RotateCw,
  X,
  Move,
  Maximize2,
  Pencil,
} from 'lucide-react';
import {
  GeometryToolsState,
  ViewState,
} from '../types/whiteboard';
import { screenToWorld, worldToScreen } from '../engine/canvasNavigation';

interface GeometryOverlayProps {
  geometryTools: GeometryToolsState;
  view: ViewState;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onChange: (next: GeometryToolsState) => void;
  onDrawCompassCircle: (cx: number, cy: number, radius: number) => void;
  onDrawProtractorAngle: (cx: number, cy: number, baseAngle: number, measureDeg: number, radius: number) => void;
}

export const GeometryOverlay: React.FC<GeometryOverlayProps> = ({
  geometryTools,
  view,
  containerRef,
  onChange,
  onDrawCompassCircle,
  onDrawProtractorAngle,
}) => {
  const dragRef = useRef<{
    tool: 'ruler' | 'compass' | 'protractor';
    mode: 'move' | 'rotate' | 'resize' | 'measure';
    startScreenX: number;
    startScreenY: number;
    origX: number;
    origY: number;
    origAngle: number;
    origSize: number;
    origMeasure: number;
  } | null>(null);

  const getLocalScreenPoint = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: clientX, y: clientY };
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const handlePointerDown = (
    e: React.PointerEvent,
    tool: 'ruler' | 'compass' | 'protractor',
    mode: 'move' | 'rotate' | 'resize' | 'measure'
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const sp = getLocalScreenPoint(e.clientX, e.clientY);
    const target = geometryTools[tool];
    dragRef.current = {
      tool,
      mode,
      startScreenX: sp.x,
      startScreenY: sp.y,
      origX: target.x,
      origY: target.y,
      origAngle: target.angle,
      origSize:
        tool === 'ruler'
          ? geometryTools.ruler.length
          : tool === 'compass'
            ? geometryTools.compass.radius
            : geometryTools.protractor.radius,
      origMeasure: geometryTools.protractor.measureAngle,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.stopPropagation();
    const sp = getLocalScreenPoint(e.clientX, e.clientY);
    const wp = screenToWorld(sp.x, sp.y, view);
    const startWp = screenToWorld(drag.startScreenX, drag.startScreenY, view);

    if (drag.mode === 'move') {
      const nextX = drag.origX + (wp.x - startWp.x);
      const nextY = drag.origY + (wp.y - startWp.y);
      onChange({
        ...geometryTools,
        [drag.tool]: { ...geometryTools[drag.tool], x: nextX, y: nextY },
      });
    } else if (drag.mode === 'rotate') {
      const cx = geometryTools[drag.tool].x;
      const cy = geometryTools[drag.tool].y;
      let nextAngle = Math.atan2(wp.y - cy, wp.x - cx);
      if (e.shiftKey) {
        nextAngle = Math.round(nextAngle / (Math.PI / 12)) * (Math.PI / 12);
      }
      onChange({
        ...geometryTools,
        [drag.tool]: { ...geometryTools[drag.tool], angle: nextAngle },
      });
    } else if (drag.mode === 'resize') {
      const cx = geometryTools[drag.tool].x;
      const cy = geometryTools[drag.tool].y;
      if (drag.tool === 'ruler') {
        const dist = Math.hypot(wp.x - cx, wp.y - cy) * 2;
        const clamped = Math.max(180, Math.min(1400, Math.round(dist)));
        onChange({
          ...geometryTools,
          ruler: { ...geometryTools.ruler, length: clamped },
        });
      } else if (drag.tool === 'compass') {
        const dist = Math.hypot(wp.x - cx, wp.y - cy);
        const angle = Math.atan2(wp.y - cy, wp.x - cx);
        const clamped = Math.max(30, Math.min(600, Math.round(dist)));
        onChange({
          ...geometryTools,
          compass: { ...geometryTools.compass, radius: clamped, angle },
        });
      } else {
        const dist = Math.hypot(wp.x - cx, wp.y - cy);
        const clamped = Math.max(100, Math.min(420, Math.round(dist)));
        onChange({
          ...geometryTools,
          protractor: { ...geometryTools.protractor, radius: clamped },
        });
      }
    } else if (drag.mode === 'measure' && drag.tool === 'protractor') {
      const cx = geometryTools.protractor.x;
      const cy = geometryTools.protractor.y;
      const rawAngle = Math.atan2(wp.y - cy, wp.x - cx) - geometryTools.protractor.angle;
      let deg = (-rawAngle * 180) / Math.PI;
      while (deg < 0) deg += 360;
      deg = Math.max(0, Math.min(180, deg > 180 ? 360 - deg : deg));
      if (e.shiftKey) deg = Math.round(deg / 5) * 5;
      onChange({
        ...geometryTools,
        protractor: { ...geometryTools.protractor, measureAngle: Math.round(deg) },
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    dragRef.current = null;
  };

  const { ruler, compass, protractor } = geometryTools;

  // Screen positions
  const rScreen = worldToScreen(ruler.x, ruler.y, view);
  const rW = ruler.length * view.zoom;
  const rH = Math.max(46, 56 * view.zoom);
  const rDeg = ((ruler.angle * 180) / Math.PI) % 360;

  const cScreen = worldToScreen(compass.x, compass.y, view);
  const cR = compass.radius * view.zoom;

  const pScreen = worldToScreen(protractor.x, protractor.y, view);
  const pR = protractor.radius * view.zoom;
  const pMeasureRad = (-protractor.measureAngle * Math.PI) / 180;

  const pxPerCm = 37.8; // Standard 96dpi ~37.8px/cm

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden z-20"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* Interactive Ruler (Thước thẳng) */}
      {ruler.visible && (
        <div
          className="absolute pointer-events-auto select-none"
          style={{
            left: rScreen.x,
            top: rScreen.y,
            width: rW,
            height: rH,
            transform: `translate(-50%, -50%) rotate(${ruler.angle}rad)`,
            transformOrigin: 'center center',
          }}
        >
          <div
            className="relative w-full h-full rounded-[4px] border border-sky-700/45 bg-white/82 backdrop-blur-[2px] shadow-md cursor-grab active:cursor-grabbing flex flex-col justify-between overflow-hidden"
            onPointerDown={(e) => handlePointerDown(e, 'ruler', 'move')}
          >
            {/* Millimeter & Centimeter ticks along top edge */}
            <svg className="w-full h-8 shrink-0" preserveAspectRatio="none">
              {Array.from({ length: Math.floor(ruler.length / (pxPerCm / 2)) + 1 }).map((_, i) => {
                const worldOffset = i * (pxPerCm / 2);
                const x = worldOffset * view.zoom;
                const isCm = i % 2 === 0;
                const cmVal = i / 2;
                return (
                  <g key={i}>
                    <line
                      x1={x}
                      y1={0}
                      x2={x}
                      y2={isCm ? 14 : 8}
                      stroke="#0f172a"
                      strokeOpacity={isCm ? 0.78 : 0.45}
                      strokeWidth={isCm ? 1.2 : 0.8}
                    />
                    {isCm && cmVal > 0 && x < rW - 18 && (
                      <text
                        x={x}
                        y={25}
                        fontSize={10}
                        fontFamily="IBM Plex Mono, monospace"
                        fill="#0f172a"
                        textAnchor="middle"
                        opacity={0.78}
                      >
                        {cmVal}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Center label */}
            <div className="absolute inset-x-0 bottom-1.5 flex items-center justify-center gap-2 pointer-events-none">
              <span className="text-[10px] font-mono tabular-nums text-slate-700 bg-white/80 px-1.5 rounded">
                {(ruler.length / pxPerCm).toFixed(1)} cm · {((rDeg + 360) % 360).toFixed(0)}°
              </span>
            </div>

            {/* Rotate handle */}
            <button
              type="button"
              title="Kéo để xoay thước (giữ Shift để bắt góc 15°)"
              onPointerDown={(e) => handlePointerDown(e, 'ruler', 'rotate')}
              className="absolute right-9 bottom-1 w-6 h-6 rounded bg-sky-600 text-white flex items-center justify-center shadow-sm hover:bg-sky-700 cursor-grab"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            {/* Resize length handle */}
            <button
              type="button"
              title="Kéo để điều chỉnh chiều dài thước"
              onPointerDown={(e) => handlePointerDown(e, 'ruler', 'resize')}
              className="absolute right-1.5 bottom-1 w-6 h-6 rounded bg-slate-800 text-white flex items-center justify-center shadow-sm hover:bg-slate-900 cursor-ew-resize"
            >
              <Maximize2 className="w-3 h-3" />
            </button>

            {/* Close button */}
            <button
              type="button"
              title="Ẩn thước thẳng"
              onClick={(e) => {
                e.stopPropagation();
                onChange({ ...geometryTools, ruler: { ...ruler, visible: false } });
              }}
              className="absolute left-1.5 bottom-1 w-5 h-5 rounded bg-white/90 text-slate-600 border border-slate-300 flex items-center justify-center hover:text-red-600 hover:border-red-300"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Interactive Compass (Compa) */}
      {compass.visible && (
        <div
          className="absolute pointer-events-none"
          style={{ left: cScreen.x, top: cScreen.y }}
        >
          {/* Dashed preview circle */}
          <svg
            className="absolute overflow-visible pointer-events-none"
            style={{ left: 0, top: 0 }}
          >
            <circle
              cx={0}
              cy={0}
              r={cR}
              fill="rgba(2, 132, 199, 0.04)"
              stroke="#0284c7"
              strokeWidth={1.5}
              strokeDasharray="6 5"
            />
            <line
              x1={0}
              y1={0}
              x2={Math.cos(compass.angle) * cR}
              y2={Math.sin(compass.angle) * cR}
              stroke="#0284c7"
              strokeWidth={2}
            />
          </svg>

          {/* Center pivot */}
          <button
            type="button"
            title="Kéo để di chuyển tâm compa"
            onPointerDown={(e) => handlePointerDown(e, 'compass', 'move')}
            className="absolute pointer-events-auto -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-900 text-white border-2 border-white shadow-md flex items-center justify-center cursor-move hover:bg-slate-800"
          >
            <Move className="w-3.5 h-3.5" />
          </button>

          {/* Radius drag handle */}
          <button
            type="button"
            title="Kéo để chỉnh bán kính và xoay compa"
            onPointerDown={(e) => handlePointerDown(e, 'compass', 'resize')}
            style={{
              left: Math.cos(compass.angle) * cR,
              top: Math.sin(compass.angle) * cR,
            }}
            className="absolute pointer-events-auto -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-sky-600 text-white border-2 border-white shadow-md flex items-center justify-center cursor-grab hover:bg-sky-700"
          >
            <CircleDot className="w-3.5 h-3.5" />
          </button>

          {/* Compact floating action bar next to center */}
          <div className="absolute pointer-events-auto left-6 -top-10 flex items-center gap-1.5 bg-white border border-slate-200 rounded-md shadow-md px-2 py-1 whitespace-nowrap">
            <span className="text-[11px] font-mono tabular-nums text-slate-700">
              R = {(compass.radius / pxPerCm).toFixed(1)} cm
            </span>
            <button
              type="button"
              onClick={() => onDrawCompassCircle(compass.x, compass.y, compass.radius)}
              className="px-2 py-0.5 text-[11px] font-medium bg-sky-600 text-white rounded hover:bg-sky-700 flex items-center gap-1"
            >
              <Pencil className="w-3 h-3" />
              Vẽ đường tròn
            </button>
            <button
              type="button"
              title="Ẩn compa"
              onClick={() => onChange({ ...geometryTools, compass: { ...compass, visible: false } })}
              className="p-0.5 text-slate-500 hover:text-red-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Interactive Protractor (Thước đo góc) */}
      {protractor.visible && (
        <div
          className="absolute pointer-events-none"
          style={{
            left: pScreen.x,
            top: pScreen.y,
            transform: `rotate(${protractor.angle}rad)`,
            transformOrigin: '0 0',
          }}
        >
          <svg
            width={pR * 2 + 24}
            height={pR + 40}
            viewBox={`${-pR - 12} ${-pR - 12} ${pR * 2 + 24} ${pR + 40}`}
            className="absolute overflow-visible"
            style={{ left: -pR - 12, top: -pR - 12 }}
          >
            {/* Semi-circle translucent body */}
            <path
              d={`M ${-pR} 0 A ${pR} ${pR} 0 0 1 ${pR} 0 Z`}
              fill="rgba(255,255,255,0.78)"
              stroke="rgba(3,105,161,0.55)"
              strokeWidth={1.5}
              className="pointer-events-auto cursor-move"
              onPointerDown={(e) => handlePointerDown(e as unknown as React.PointerEvent, 'protractor', 'move')}
            />
            {/* Baseline */}
            <line x1={-pR} y1={0} x2={pR} y2={0} stroke="#0f172a" strokeOpacity={0.75} strokeWidth={1.5} />
            {/* Degree ticks */}
            {Array.from({ length: 37 }).map((_, i) => {
              const deg = i * 5;
              const rad = (-deg * Math.PI) / 180;
              const isMajor = deg % 30 === 0;
              const isMid = deg % 10 === 0;
              const inner = isMajor ? pR - 16 : isMid ? pR - 11 : pR - 7;
              return (
                <g key={deg}>
                  <line
                    x1={Math.cos(rad) * inner}
                    y1={Math.sin(rad) * inner}
                    x2={Math.cos(rad) * pR}
                    y2={Math.sin(rad) * pR}
                    stroke="#0f172a"
                    strokeOpacity={isMajor ? 0.85 : 0.45}
                    strokeWidth={isMajor ? 1.25 : 0.8}
                  />
                  {isMajor && (
                    <text
                      x={Math.cos(rad) * (pR - 27)}
                      y={Math.sin(rad) * (pR - 27) + 3}
                      fontSize={9}
                      fontFamily="IBM Plex Mono, monospace"
                      fill="#0f172a"
                      textAnchor="middle"
                      opacity={0.85}
                    >
                      {deg}°
                    </text>
                  )}
                </g>
              );
            })}
            {/* Angle wedge highlight */}
            <path
              d={`M 0 0 L ${pR * 0.72} 0 A ${pR * 0.72} ${pR * 0.72} 0 0 0 ${Math.cos(pMeasureRad) * pR * 0.72} ${Math.sin(pMeasureRad) * pR * 0.72} Z`}
              fill="rgba(2,132,199,0.16)"
              stroke="#0284c7"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
            {/* Angle ray */}
            <line
              x1={0}
              y1={0}
              x2={Math.cos(pMeasureRad) * (pR + 8)}
              y2={Math.sin(pMeasureRad) * (pR + 8)}
              stroke="#dc2626"
              strokeWidth={2}
            />
            {/* Center crosshair */}
            <circle cx={0} cy={0} r={4} fill="#0f172a" />
          </svg>

          {/* Angle measurement drag knob */}
          <button
            type="button"
            title="Kéo để đo góc (giữ Shift bắt bội số 5°)"
            onPointerDown={(e) => handlePointerDown(e, 'protractor', 'measure')}
            style={{
              left: Math.cos(pMeasureRad) * (pR + 8),
              top: Math.sin(pMeasureRad) * (pR + 8),
            }}
            className="absolute pointer-events-auto -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-red-600 text-white border-2 border-white shadow cursor-grab flex items-center justify-center text-[9px] font-mono"
          >
            °
          </button>

          {/* Rotate handle */}
          <button
            type="button"
            title="Kéo để xoay thước đo góc"
            onPointerDown={(e) => handlePointerDown(e, 'protractor', 'rotate')}
            style={{ left: pR + 10, top: 0 }}
            className="absolute pointer-events-auto -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-sky-600 text-white border-2 border-white shadow cursor-grab flex items-center justify-center"
          >
            <RotateCw className="w-3 h-3" />
          </button>

          {/* Action pill below center */}
          <div
            className="absolute pointer-events-auto flex items-center gap-1.5 bg-white border border-slate-200 rounded-md shadow-md px-2 py-1 whitespace-nowrap"
            style={{ left: -80, top: 12 }}
          >
            <span className="text-[11px] font-mono tabular-nums font-semibold text-red-600">
              {protractor.measureAngle}°
            </span>
            <button
              type="button"
              onClick={() =>
                onDrawProtractorAngle(
                  protractor.x,
                  protractor.y,
                  protractor.angle,
                  protractor.measureAngle,
                  protractor.radius
                )
              }
              className="px-2 py-0.5 text-[11px] font-medium bg-sky-600 text-white rounded hover:bg-sky-700"
            >
              Vẽ góc
            </button>
            <button
              type="button"
              title="Ẩn thước đo góc"
              onClick={() => onChange({ ...geometryTools, protractor: { ...protractor, visible: false } })}
              className="p-0.5 text-slate-500 hover:text-red-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
