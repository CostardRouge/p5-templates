import type {
  FieldConfig
} from "../components/ContentItems/constants/field-config";
import {
  childFields, type ReadValue
} from "./liveFields";

/**
 * Find the config of the live field at a sketch-relative dotted path
 * (`"rack.effect"`). Null when any segment is missing, which a caller treats as
 * "nothing to act on" — a path into a leaf (a key inside a json field) included.
 */
export function findFieldConfig(
  config: Record<string, FieldConfig> | null | undefined,
  path: string,
  readValue: ReadValue
): FieldConfig | null {
  let fields = config ?? null;
  let field: FieldConfig | null = null;
  let walked = "";

  for ( const key of path.split( "." ) ) {
    if ( field ) {
      fields = childFields(
        field,
        walked,
        readValue
      );
    }

    field = fields?.[ key ] ?? null;

    if ( !field ) {
      return null;
    }

    walked = walked ? `${ walked }.${ key }` : key;
  }

  return field;
}
