import { useId, type SVGProps } from "react";

/** The C's pixels, row by row, on a six by six grid. */
const ROWS = [" #### ", "##  ##", "##    ", "##    ", "##  ##", " #### "];
const GREYS = ["#ffffff", "#f1f1f1", "#dadada", "#c2c2c2", "#a9a7a7", "#918d8d"];
/** The lower right end takes the glass icon's colors, by column and row. */
const TINTS: Record<string, string> = {
  "2,5": "#b9a08f",
  "3,5": "#dca594",
  "4,5": "#f09abb",
  "4,4": "#cb98e4",
  "5,4": "#a095f5",
};

const PIXELS = ROWS.flatMap((row, y) =>
  [...row].flatMap((pixel, x) =>
    pixel === "#" ? [{ x, y, color: TINTS[`${x},${y}`] ?? GREYS[y] }] : [],
  ),
);

/** Calmer's icon for small sizes, the same as `brand/calmer-small.svg`. The glass one is `brand/calmer.png`. */
export function CalmerIcon(props: SVGProps<SVGSVGElement>) {
  const rim = useId();
  return (
    <svg {...props} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={rim} x2="1" y2="1">
          <stop stopColor="#fff" stopOpacity=".7" />
          <stop offset=".3" stopColor="#fff" stopOpacity=".14" />
          <stop offset=".7" stopColor="#fff" stopOpacity=".14" />
          <stop offset="1" stopColor="#e0b4e6" stopOpacity=".7" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="#131010" />
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="14"
        fill="none"
        stroke={`url(#${rim})`}
        strokeWidth="2"
      />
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
