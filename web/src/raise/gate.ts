// Below this width the raised view is not offered: its columns would be a few pixels wide and
// orbiting by touch fights the page's own scrolling.
export const MIN_WIDTH = 600;

export type Conditions = { reducedMotion: boolean; webgl: boolean; width: number };

export function raiseOffered(c: Conditions): boolean {
	return !c.reducedMotion && c.webgl && c.width >= MIN_WIDTH;
}

// Whether the browser has WebGL at all, without creating a context; one that has it can still
// fail to start, which the view handles by staying flat.
export function hasWebGL(scope: object): boolean {
	return "WebGL2RenderingContext" in scope || "WebGLRenderingContext" in scope;
}
