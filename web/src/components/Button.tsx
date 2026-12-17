import type { ButtonHTMLAttributes } from "react";
import styles from "./Button.module.css";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean };

export function buttonClass(primary = false): string {
	return [styles.button, primary ? styles.primary : ""].join(" ").trim();
}

export function Button({ primary, type = "button", ...rest }: Props) {
	return <button type={type} {...rest} className={buttonClass(primary)} />;
}
