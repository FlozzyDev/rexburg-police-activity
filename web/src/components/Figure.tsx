import type { ReactNode } from "react";
import { BigFigure } from "./BigFigure";

type Props = { value: number | string; label: ReactNode };

// A figure at display size with what it counts written under it, beside the sentence that states it.
export function Figure({ value, label }: Props) {
	return <BigFigure value={value} size="display" label={label} />;
}
