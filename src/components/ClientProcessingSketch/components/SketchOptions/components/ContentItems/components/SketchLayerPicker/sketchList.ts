// What the sketch-list control does to its list of names. Pure, so the rules
// are held by a test: no name twice, a sketch added comes first.

/** The names of a list as it is stored or was typed: trimmed, none empty, none twice. */
export function cleanNames(names: readonly unknown[]): string[] {
  const seen = new Set<string>();

  return names.flatMap((entry) => {
    const name = typeof entry === "string" ? entry.trim() : "";

    if (!name || seen.has(name)) {
      return [];
    }

    seen.add(name);

    return [name];
  });
}

/**
 * Tick or untick a sketch. One that comes in goes FIRST: it is then in sight
 * whatever the view shows of the list (one sketch, three, a wall of them), and
 * dragging puts it elsewhere.
 */
export function toggleName(names: readonly string[], name: string): string[] {
  return names.includes(name) ? names.filter((entry) => entry !== name) : [name, ...names];
}

/** `name` moved to where `over` stands. */
export function moveName(names: readonly string[], name: string, over: string): string[] {
  const from = names.indexOf(name);
  const to = names.indexOf(over);

  if (from < 0 || to < 0 || from === to) {
    return [...names];
  }

  const next = names.filter((entry) => entry !== name);

  next.splice(to, 0, name);

  return next;
}
