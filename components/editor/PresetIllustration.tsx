/** Design guides for the blank artboards. These marks never become project layers. */
export function PresetIllustration({ id }: { id: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      fill="none"
      strokeLinejoin="round"
      className="size-9 md:size-[68px]"
    >
      {id === "icon" && (
        <g className="text-sky-600 dark:text-sky-400">
          <g stroke="currentColor" opacity=".48">
            <path d="M14 5v54M50 5v54M5 14h54M5 50h54" />
            <circle cx="32" cy="32" r="22" strokeDasharray="2 3" />
          </g>
          <path
            d="m32 14 5.6 11.5L50 27.3l-9 8.8 2.1 12.4L32 42.6l-11.1 5.9L23 36.1l-9-8.8 12.4-1.8Z"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <path
            d="m32 14 5.6 11.5L50 27.3 32 33l-11.1 15.5L23 36.1l-9-8.8 12.4-1.8Z"
            fill="white"
            opacity=".24"
          />
        </g>
      )}
      {id === "icon-large" && (
        <g className="text-violet-600 dark:text-violet-400">
          <rect x="8" y="9" width="48" height="46" rx="12" fill="currentColor" opacity=".16" />
          <circle cx="41" cy="23" r="6" fill="currentColor" />
          <path d="M8 40 21 24q2-2.5 4 0l23 31H20Q8 55 8 43Z" fill="currentColor" opacity=".6" />
          <path
            d="M12 52 24 39q2-2 4 0l5 5 12-12q2-2 4 0l7 8v3q0 12-12 12H20q-5 0-8-3Z"
            fill="currentColor"
          />
        </g>
      )}
      {id === "adaptive" && (
        <g className="text-teal-600 dark:text-teal-400">
          <rect
            x="8"
            y="8"
            width="48"
            height="48"
            rx="15"
            fill="currentColor"
            opacity=".25"
            transform="rotate(-12 32 32)"
          />
          <rect x="11" y="11" width="42" height="42" rx="13" fill="currentColor" />
          <g transform="translate(16 16)" className="text-white dark:text-teal-950">
            <path d="M21 5 27 11 21 24 5 27 8 11Z" fill="currentColor" />
            <path
              d="m5 27 10-10M18 7l7 7"
              stroke="currentColor"
              className="text-teal-600 dark:text-teal-400"
              strokeWidth="2"
            />
            <circle
              cx="16"
              cy="16"
              r="2.5"
              className="text-teal-600 dark:text-teal-400"
              fill="currentColor"
            />
          </g>
        </g>
      )}
      {id === "custom" && (
        <g className="text-orange-600 dark:text-orange-300" stroke="currentColor" strokeWidth="2">
          <rect
            x="9"
            y="15"
            width="46"
            height="34"
            fill="currentColor"
            fillOpacity=".1"
            strokeDasharray="4 3"
          />
          <path d="M26 38 38 26m-9 0h9v9m-3 3h-9v-9" strokeLinecap="round" strokeWidth="2.5" />
          {[
            [9, 15],
            [55, 15],
            [9, 49],
            [55, 49],
          ].map(([x, y]) => (
            <rect
              key={x + "-" + y}
              x={x! - 3}
              y={y! - 3}
              width="6"
              height="6"
              rx="1"
              className="fill-popover"
            />
          ))}
        </g>
      )}
    </svg>
  );
}
