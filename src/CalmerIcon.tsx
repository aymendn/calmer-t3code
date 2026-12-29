import type { SVGProps } from "react";

/** The C's pixels, row by row, on a six by six grid. */
const ROWS = [" #### ", "##  ##", "##    ", "##    ", "##  ##", " #### "];
const COLORS = ["#ffffff", "#e3eeff", "#c2daff", "#9cc3ff", "#78adff", "#5a99ff"];

const PIXELS = ROWS.flatMap((row, y) =>
  [...row].flatMap((pixel, x) => (pixel === "#" ? [{ x, y, color: COLORS[y] }] : [])),
);

/** Calmer's icon for small sizes: no grid and no gaps. The large one is `brand/calmer.svg`. */
export function CalmerIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <rect width="64" height="64" rx="15" fill="#17274a" />
      {PIXELS.map(({ x, y, color }) => (
        <rect key={`${x},${y}`} x={8 + x * 8} y={8 + y * 8} width="8" height="8" fill={color} />
      ))}
    </svg>
  );
}

/** The C alone, in the color of the text around it. */
export function CalmerMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
      <path
        d={PIXELS.map(({ x, y }) => `M${x * 8} ${y * 8}h8v8h-8z`).join("")}
        fill="currentColor"
      />
    </svg>
  );
}
