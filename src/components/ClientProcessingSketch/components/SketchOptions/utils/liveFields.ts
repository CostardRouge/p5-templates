import type {
  FieldConfig
} from "../components/ContentItems/constants/field-config";

/** Reads a form value at a sketch-relative path; only discriminants are asked for. */
export type ReadValue = ( path: string ) => unknown;

type Fields = Record<string, FieldConfig>;

/**
 * The fields nested under a group, or null for a leaf. A `conditional-group`
 * answers the branch that is LIVE: a field on a branch that is not selected does
 * not exist for the form, and walking every branch would let two of them claim
 * the same control.
 */
export function childFields(
  field: FieldConfig, path: string, readValue: ReadValue
): Fields | null {
  if ( field.component === "nested-object" ) {
    return field.fields;
  }

  if ( field.component === "conditional-group" ) {
    const active = readValue( `${ path }.${ field.conditionalOn }` );

    return typeof active === "string" || typeof active === "number"
      ? field.configs[ String( active ) ] ?? null
      : null;
  }

  return null;
}

/**
 * Visit every live field of a sketch's form, groups included, with its
 * sketch-relative path (`"noise.speed"`).
 */
export function walkLiveFields(
  config: Fields | null | undefined,
  readValue: ReadValue,
  visit: ( field: FieldConfig, path: string ) => void,
  basePath = ""
): void {
  for ( const [
    key,
    field
  ] of Object.entries( config ?? {} ) ) {
    const path = basePath ? `${ basePath }.${ key }` : key;

    visit(
      field,
      path
    );
    walkLiveFields(
      childFields(
        field,
        path,
        readValue
      ),
      readValue,
      visit,
      path
    );
  }
}

/**
 * Whether a field holds no value: a button. Nothing may seed one, list it as a
 * parameter, or copy it to another slide.
 */
export function isValueless( field: { component?: string } | null | undefined ): boolean {
  return field?.component === "button";
}
