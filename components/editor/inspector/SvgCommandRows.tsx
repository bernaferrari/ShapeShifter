"use client";

import { useId, useMemo, type ReactNode } from "react";
import { materializeSmoothCommands } from "@/lib/pathshift/path/commandNormalization";
import {
  getCommandDescription,
  getPathDataBounds,
  pathToString,
} from "@/lib/pathshift/path/pathDataIO";
import type { PointAddress } from "@/lib/pathshift/path/pointPresentation";
import type { Command, PathData } from "@/lib/pathshift/types";
import { cn } from "@/lib/utils";
import type { PathHighlight } from "../pathPointHighlight";

interface Props {
  path: PathData;
  active: PathHighlight | null;
  selected?: PointAddress;
  fields: (address: PointAddress, label: string) => ReactNode;
  preview: (address: PointAddress) => void;
  select: (address: PointAddress) => void;
  previewEdge: (shape: number, command: number) => void;
}

function serialize(command: Command) {
  return pathToString({ subPaths: [{ commands: [command] }] });
}

// Resolve reflected handles for isolated segments only. Show the original command in the row.
function diagrams(path: PathData) {
  const bounds = getPathDataBounds(path) ?? { x: 0, y: 0, w: 1, h: 1 };
  const size = Math.max(bounds.w, bounds.h, 0.001) * 1.28;
  const viewBox = [
    bounds.x + (bounds.w - size) / 2,
    bounds.y + (bounds.h - size) / 2,
    size,
    size,
  ].join(" ");
  const shapes = path.subPaths.map(({ commands }) => {
    const resolved = materializeSmoothCommands(commands);
    return commands.map((command, index) => {
      const start = resolved[index - 1]?.points.at(-1) ?? resolved[0]?.points[0];
      const end = command.type === "Z" ? resolved[0]?.points[0] : command.points.at(-1);
      const line = command.type === "Z" && end ? `L${end.x} ${end.y}` : serialize(resolved[index]);
      return {
        end,
        segment: start && command.type !== "M" ? `M${start.x} ${start.y} ${line}` : "",
        label: getCommandDescription(command).label,
        code: serialize(command),
      };
    });
  });
  return { shapes, viewBox, size, outline: pathToString(path) };
}

export function SvgCommandRows({
  path,
  active,
  selected,
  preview,
  previewEdge,
  select,
  fields,
}: Props) {
  const id = useId();
  const { shapes, viewBox, size, outline } = useMemo(() => diagrams(path), [path]);
  const hovered = active?.kind === "point" ? active.point : active;
  return (
    <>
      <svg className="absolute size-0" aria-hidden>
        <defs>
          <path id={id} d={outline} />
        </defs>
      </svg>
      {path.subPaths.map(({ commands }, subPathIndex) => (
        <div key={subPathIndex}>
          {path.subPaths.length > 1 && (
            <div className="sticky top-0 z-10 bg-sidebar px-2 py-1 text-[11px] text-muted-foreground">
              Shape {subPathIndex + 1}
            </div>
          )}
          {commands.map((command, commandIndex) => {
            const { end, segment, label, code } = shapes[subPathIndex][commandIndex];
            const address = { subPathIndex, commandIndex, pointIndex: command.points.length - 1 };
            const highlighted =
              hovered?.subPathIndex === subPathIndex && hovered.commandIndex === commandIndex;
            const expanded =
              selected?.subPathIndex === subPathIndex && selected.commandIndex === commandIndex;
            const trace = () =>
              command.type === "M" ? preview(address) : previewEdge(subPathIndex, commandIndex);
            const number = commandIndex + 1;
            const tokens = code.slice(1).trim().split(" ");
            const pairStart =
              highlighted && active?.kind === "point"
                ? tokens.length - 2 * (command.points.length - active.point.pointIndex)
                : -2;
            return (
              <div
                key={commandIndex}
                data-svg-command={`${subPathIndex}:${commandIndex}`}
                data-hovered={highlighted || undefined}
                className={cn(
                  "my-0.5 rounded-lg",
                  expanded
                    ? "bg-primary/10"
                    : highlighted
                      ? "bg-accent"
                      : "hover:bg-foreground/[0.035]",
                )}
              >
                <button
                  type="button"
                  aria-expanded={command.type === "Z" ? undefined : expanded}
                  aria-label={`Command ${number}, ${label}, ${code}${path.subPaths.length > 1 ? `, shape ${subPathIndex + 1}` : ""}`}
                  className="flex w-full touch-manipulation items-center gap-2.5 rounded-lg px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-ring"
                  onPointerEnter={(e) => {
                    if (!e.buttons && e.pointerType !== "touch") trace();
                  }}
                  onFocus={trace}
                  onClick={() => {
                    if (command.points.length) select(address);
                    trace();
                  }}
                >
                  <svg
                    aria-hidden
                    viewBox={viewBox}
                    className="size-9 shrink-0 overflow-visible"
                    fill="none"
                  >
                    <use
                      href={`#${id}`}
                      stroke="currentColor"
                      strokeOpacity=".38"
                      strokeWidth={size / 28}
                    />
                    {segment && (
                      <path
                        d={segment}
                        stroke="var(--primary)"
                        strokeWidth={size / 12}
                        strokeLinecap="round"
                      />
                    )}
                    {end && (
                      <circle
                        cx={end.x}
                        cy={end.y}
                        r={size / 16}
                        fill="var(--primary)"
                        stroke="var(--sidebar)"
                        strokeWidth={size / 40}
                      />
                    )}
                  </svg>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
                      <span className="first-letter:uppercase">{label}</span>
                      <span className="tabular-nums">{number}</span>
                    </span>
                    <code className="block break-words font-mono text-[11px] leading-4">
                      <strong className="text-primary">{command.type}</strong>
                      {tokens.map((token, index) => (
                        <span
                          key={index}
                          className={cn(
                            (index === pairStart || index === pairStart + 1) &&
                              "text-primary underline decoration-primary/50 underline-offset-2",
                          )}
                        >
                          {token && " "}
                          {token}
                        </span>
                      ))}
                    </code>
                  </span>
                </button>
                {expanded && command.points.length > 0 && (
                  <div className="space-y-1 px-2 pb-2">
                    <div
                      aria-hidden
                      className="grid grid-cols-[1fr_3.5rem_3.5rem] gap-1 text-right text-[10px] text-muted-foreground"
                    >
                      <span />
                      <span className="pr-2">X</span>
                      <span className="pr-2">Y</span>
                    </div>
                    {command.points.map((_, pointIndex) => {
                      const point = { ...address, pointIndex };
                      const role =
                        pointIndex === address.pointIndex
                          ? command.type === "M"
                            ? "Start"
                            : "End"
                          : command.type === "Q"
                            ? "Control"
                            : command.type === "S" || pointIndex === 1
                              ? "Incoming"
                              : "Outgoing";
                      return (
                        <div
                          key={pointIndex}
                          className="grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem] items-center gap-1"
                          onFocus={() => preview(point)}
                          onPointerEnter={(e) => {
                            if (!e.buttons) preview(point);
                          }}
                        >
                          <button
                            type="button"
                            className="min-h-7 truncate text-left text-[11px] text-muted-foreground hover:text-primary pointer-coarse:min-h-11"
                            onClick={() => select(point)}
                          >
                            {role}
                          </button>
                          {fields(point, `Command ${number} ${role.toLowerCase()}`)}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}
