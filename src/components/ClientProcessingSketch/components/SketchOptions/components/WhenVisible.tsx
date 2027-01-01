import type { ReactNode } from "react";
import { useWatch } from "react-hook-form";
import type { FieldConfig, VisibleWhen } from "./ContentItems/constants/field-config";

/** Whether the siblings of a field hold what each of its conditions asks for. */
export function useConditions(basePath: string, conditions: readonly VisibleWhen[]): boolean {
  const values = useWatch({
    name: conditions.map((condition) => (basePath ? `${basePath}.${condition.field}` : condition.field)),
  });

  // A sibling a document does not hold hides nothing.
  return conditions.every((condition, index) => values[index] === undefined || condition.in.includes(values[index]));
}

function Conditional({
  basePath,
  conditions,
  children,
}: {
  basePath: string;
  conditions: readonly VisibleWhen[];
  children: ReactNode;
}) {
  return useConditions(basePath, conditions) ? children : null;
}

/**
 * `visibleWhen` in a sketch's own form and in its groups: a field that only
 * means something for some values of a sibling (the recap's month, for the
 * month view) is not drawn otherwise. Hiding never clears the value.
 */
export default function WhenVisible({
  basePath,
  config,
  children,
}: {
  basePath: string;
  config: FieldConfig;
  children: ReactNode;
}) {
  if (!config.visibleWhen) {
    return children;
  }

  return (
    <Conditional basePath={basePath} conditions={([] as VisibleWhen[]).concat(config.visibleWhen)}>
      {children}
    </Conditional>
  );
}
