import type {
  FieldConfig
} from "../ContentItems/constants/field-config";
import type {
  Binding
} from "../ContentItems/components/BindingAffordance/bindingUtils";

/** One layer, with its place in the stored list — what a write addresses. */
export type BindingLayer = {
  binding: Binding;
  index: number;
};

/** Every layer driving one parameter. */
export type BindingGroup = {
  target: string;
  items: BindingLayer[];
};

/** The bindings grouped by the parameter they drive, in first-seen order. */
export function groupBindings( list: Binding[] ): BindingGroup[] {
  const groups = new Map<string, BindingGroup>();

  list.forEach( (
    binding, index
  ) => {
    const target = binding.target ?? "";
    const group = groups.get( target ) ?? {
      target,
      items: []
    };

    group.items.push( {
      binding,
      index
    } );
    groups.set(
      target,
      group
    );
  } );

  return [
    ...groups.values()
  ];
}

/** A layer the mix silences: muted, or left out by a solo elsewhere. */
export function isLayerSilent(
  binding: Binding, anySolo: boolean
): boolean {
  return binding.enabled === false || ( anySolo && !binding.solo );
}

/**
 * Every control of a sketch's form keyed by its sketch-relative path, in the
 * order the Controls rail lists them. Each branch of a conditional group is
 * walked, not only the selected one: this places and formats a parameter that
 * already has a binding, it does not decide what may have one.
 */
export function fieldsByTarget( config: Record<string, FieldConfig> | undefined ): Map<string, FieldConfig> {
  const fields = new Map<string, FieldConfig>();

  const walk = (
    level: Record<string, FieldConfig>, prefix: string
  ) => {
    for ( const [
      key,
      field
    ] of Object.entries( level ) ) {
      const path = prefix ? `${ prefix }.${ key }` : key;

      if ( field.component === "nested-object" ) {
        walk(
          field.fields,
          path
        );
      } else if ( field.component === "conditional-group" ) {
        Object.values( field.configs ).forEach( ( branch ) => walk(
          branch,
          path
        ) );
      } else if ( !fields.has( path ) ) {
        fields.set(
          path,
          field
        );
      }
    }
  };

  walk(
    config ?? {},
    ""
  );

  return fields;
}

/**
 * The groups in the form's order, so a column of the band sits where the eye
 * already found its control in the rail. A target the form does not know (a
 * list's item, a renamed field) keeps its first-seen place, after the others.
 */
export function orderGroupsByForm(
  groups: BindingGroup[], fields: Map<string, FieldConfig>
): BindingGroup[] {
  const rank = new Map( [
    ...fields.keys()
  ].map( (
    path, index
  ) => [
    path,
    index
  ] ) );
  const rankOf = ( group: BindingGroup ) => rank.get( group.target ) ?? rank.size;

  return [
    ...groups
  ].sort( (
    a, b
  ) => rankOf( a ) - rankOf( b ) );
}
