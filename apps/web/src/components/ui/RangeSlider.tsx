import type { InputHTMLAttributes } from "react";

export type RangeSliderProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type"
>;

/** Class 2 Control — Native range input in brass, usable by keyboard and touch. */
export function RangeSlider({ className = "", ...rest }: RangeSliderProps) {
  return (
    <input
      type="range"
      data-ui="range-slider"
      className={`h-6 min-w-0 cursor-pointer accent-accent-brass ${className}`.trim()}
      {...rest}
    />
  );
}
